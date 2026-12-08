import { randomUUID } from 'node:crypto'
import { ApiGatewayManagementApiClient, GoneException, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand } from '@aws-sdk/lib-dynamodb'
import type { APIGatewayProxyResultV2, APIGatewayProxyWebsocketEventV2 } from 'aws-lambda'

const CONNECTIONS_TABLE = process.env.CONNECTIONS_TABLE ?? 'realtime-serverless-chat-dev-connections'
const MESSAGES_TABLE = process.env.MESSAGES_TABLE ?? 'realtime-serverless-chat-dev-messages'
const HISTORY_LIMIT = Number(process.env.HISTORY_LIMIT ?? 300)
const MESSAGE_LIMIT = Number(process.env.MESSAGE_LIMIT ?? 1000)

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
})

type Guest = { id: string; name: string }
type Message = { id: string; sender: Guest; recipient: Guest | null; text: string; sentAt: string }
type Connection = { connectionId: string; guestId: string; guestName: string; ttl: number }
type WebSocketEvent = APIGatewayProxyWebsocketEventV2 & { queryStringParameters?: Record<string, string | undefined> }

const ttl = (seconds: number) => Math.floor(Date.now() / 1000) + seconds

async function getConnections(): Promise<Connection[]> {
  const res = await db.send(new ScanCommand({ TableName: CONNECTIONS_TABLE }))
  return (res.Items as Connection[] | undefined) ?? []
}

function onlineGuests(connections: Connection[]): Guest[] {
  const seen = new Map<string, Guest>()
  for (const c of connections) seen.set(c.guestId, { id: c.guestId, name: c.guestName })
  return [...seen.values()]
}

async function send(endpoint: string, connectionId: string, data: unknown) {
  const ws = new ApiGatewayManagementApiClient({ endpoint })
  try {
    await ws.send(new PostToConnectionCommand({ ConnectionId: connectionId, Data: Buffer.from(JSON.stringify(data)) }))
  } catch (err) {
    const code = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode
    if (err instanceof GoneException || code === 410) {
      await db.send(new DeleteCommand({ TableName: CONNECTIONS_TABLE, Key: { connectionId } }))
    }
  }
}

async function broadcast(endpoint: string, connectionIds: string[], data: unknown) {
  await Promise.allSettled(connectionIds.map((id) => send(endpoint, id, data)))
}

export async function handler(event: WebSocketEvent): Promise<APIGatewayProxyResultV2> {
  const { connectionId, routeKey, domainName, stage } = event.requestContext
  const endpoint = `https://${domainName}/${stage}`

  if (routeKey === '$connect') {
    const guestId = event.queryStringParameters?.guestId?.trim() || randomUUID()
    const guestName = event.queryStringParameters?.name?.trim().slice(0, 40) || `Guest-${guestId.slice(0, 6)}`

    await db.send(new PutCommand({
      TableName: CONNECTIONS_TABLE,
      Item: { connectionId, guestId, guestName, ttl: ttl(86400) },
    }))

    const connections = await getConnections()
    const others = connections.map((c) => c.connectionId).filter((id) => id !== connectionId)
    await broadcast(endpoint, others, { type: 'presence', online: onlineGuests(connections) })
    return { statusCode: 200, body: 'Connected' }
  }

  if (routeKey === '$disconnect') {
    await db.send(new DeleteCommand({ TableName: CONNECTIONS_TABLE, Key: { connectionId } }))
    const connections = await getConnections()
    await broadcast(endpoint, connections.map((c) => c.connectionId), {
      type: 'presence',
      online: onlineGuests(connections),
    })
    return { statusCode: 200, body: 'Disconnected' }
  }

  const currentRes = await db.send(new GetCommand({ TableName: CONNECTIONS_TABLE, Key: { connectionId } }))
  const current = currentRes.Item as Connection | undefined
  if (!current) return { statusCode: 404, body: 'Connection not found' }

  if (routeKey === 'getSnapshot') {
    const [connections, msgRes] = await Promise.all([
      getConnections(),
      db.send(new QueryCommand({
        TableName: MESSAGES_TABLE,
        KeyConditionExpression: 'room = :room',
        ExpressionAttributeValues: { ':room': 'global' },
        ScanIndexForward: false,
        Limit: HISTORY_LIMIT,
      })),
    ])

    const allMessages = ((msgRes.Items as Message[] | undefined) ?? []).reverse()
    const visible = allMessages.filter(
      (m) => !m.recipient || m.recipient.id === current.guestId || m.sender.id === current.guestId,
    )

    await send(endpoint, connectionId, {
      type: 'snapshot',
      guest: { id: current.guestId, name: current.guestName },
      online: onlineGuests(connections),
      messages: visible,
    })
    return { statusCode: 200, body: 'OK' }
  }

  if (routeKey === 'sendMessage') {
    let body: { text?: unknown; recipientId?: unknown } = {}
    try {
      body = JSON.parse(event.body ?? '{}')
    } catch {
      await send(endpoint, connectionId, { type: 'error', error: 'Invalid JSON.' })
      return { statusCode: 400, body: 'Invalid JSON' }
    }

    const text = typeof body.text === 'string' ? body.text.trim() : ''
    if (!text || text.length > MESSAGE_LIMIT) {
      await send(endpoint, connectionId, { type: 'error', error: `Message must be 1-${MESSAGE_LIMIT} chars.` })
      return { statusCode: 400, body: 'Invalid message' }
    }

    const connections = await getConnections()
    const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : ''
    const recipientConns = recipientId ? connections.filter((c) => c.guestId === recipientId) : []
    if (recipientId && recipientConns.length === 0) {
      await send(endpoint, connectionId, { type: 'error', error: 'Recipient is offline.' })
      return { statusCode: 404, body: 'Recipient offline' }
    }

    const message: Message = {
      id: randomUUID(),
      sender: { id: current.guestId, name: current.guestName },
      recipient: recipientId ? { id: recipientConns[0].guestId, name: recipientConns[0].guestName } : null,
      text,
      sentAt: new Date().toISOString(),
    }

    await db.send(new PutCommand({
      TableName: MESSAGES_TABLE,
      Item: { ...message, room: 'global', sentAtId: `${message.sentAt}#${message.id}`, ttl: ttl(604800) },
    }))

    const targets = recipientId
      ? [...new Set([...recipientConns, ...connections.filter((c) => c.guestId === current.guestId)].map((c) => c.connectionId))]
      : connections.map((c) => c.connectionId)

    await broadcast(endpoint, targets, { type: 'message', message })
    return { statusCode: 200, body: 'Sent' }
  }

  await send(endpoint, connectionId, { type: 'error', error: 'Unsupported action.' })
  return { statusCode: 400, body: 'Unsupported action' }
}
