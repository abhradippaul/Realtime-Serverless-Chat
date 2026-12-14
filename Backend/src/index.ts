import { randomUUID } from 'node:crypto'
import { ApiGatewayManagementApiClient, GoneException, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand } from '@aws-sdk/lib-dynamodb'
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs'
import type { APIGatewayProxyResultV2, APIGatewayProxyWebsocketEventV2 } from 'aws-lambda'

const CONNECTIONS_TABLE = process.env.CONNECTIONS_TABLE ?? 'realtime-serverless-chat-dev-connections'
const MESSAGES_TABLE = process.env.MESSAGES_TABLE ?? ''
const MESSAGE_LIMIT = Number(process.env.MESSAGE_LIMIT ?? 1000)
const SNAPSHOT_THREAD_LIMIT = Number(process.env.SNAPSHOT_THREAD_LIMIT ?? 50)
const SNAPSHOT_MAX_MESSAGES = Number(process.env.SNAPSHOT_MAX_MESSAGES ?? 200)
const DELIVERED_MESSAGES_QUEUE_URL = process.env.DELIVERED_MESSAGES_QUEUE_URL ?? ''

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
})
const sqs = DELIVERED_MESSAGES_QUEUE_URL ? new SQSClient({}) : null

type Guest = { id: string; name: string }
type MessageStatus = 'sent' | 'delivered' | 'seen'
type Message = { id: string; sender: Guest; recipient: Guest | null; text: string; sentAt: string; status?: MessageStatus }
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

function dmThreadId(a: string, b: string): string {
  const [first, second] = [a, b].sort()
  return `dm:${first}:${second}`
}

function toMessage(item: Record<string, unknown>): Message {
  return {
    id: String(item.messageId),
    sender: { id: String(item.senderId), name: String(item.senderName) },
    recipient: item.recipientId
      ? { id: String(item.recipientId), name: String(item.recipientName ?? item.recipientId) }
      : null,
    text: String(item.text),
    sentAt: String(item.sentAt),
    status: (item.status as MessageStatus | undefined) ?? 'delivered',
  }
}

async function queryThreadMessages(threadId: string, limit = SNAPSHOT_THREAD_LIMIT): Promise<Message[]> {
  if (!MESSAGES_TABLE) return []
  try {
    const res = await db.send(new QueryCommand({
      TableName: MESSAGES_TABLE,
      IndexName: 'ThreadIndex',
      KeyConditionExpression: 'threadId = :threadId',
      ExpressionAttributeValues: { ':threadId': threadId },
      ScanIndexForward: false,
      Limit: Math.max(1, Math.min(limit, 100)),
    }))
    return ((res.Items as Record<string, unknown>[] | undefined) ?? []).map(toMessage).reverse()
  } catch (err) {
    console.error(`Failed to query messages for thread ${threadId}`, err)
    return []
  }
}

async function send(endpoint: string, connectionId: string, data: unknown): Promise<boolean> {
  const ws = new ApiGatewayManagementApiClient({ endpoint })
  try {
    await ws.send(new PostToConnectionCommand({ ConnectionId: connectionId, Data: Buffer.from(JSON.stringify(data)) }))
    return true
  } catch (err) {
    const code = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode
    if (err instanceof GoneException || code === 410) {
      await db.send(new DeleteCommand({ TableName: CONNECTIONS_TABLE, Key: { connectionId } }))
    }
    return false
  }
}

async function broadcast(endpoint: string, connectionIds: string[], data: unknown): Promise<number> {
  const results = await Promise.all(connectionIds.map((id) => send(endpoint, id, data)))
  return results.filter(Boolean).length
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
    const connections = await getConnections()
    const online = onlineGuests(connections)
    const threadIds = ['general', ...online.filter((g) => g.id !== current.guestId).map((g) => dmThreadId(current.guestId, g.id))]
    const threadMessages = await Promise.all(threadIds.map((id) => queryThreadMessages(id)))
    const messages = threadMessages
      .flat()
      .sort((a, b) => a.sentAt.localeCompare(b.sentAt))
      .slice(-SNAPSHOT_MAX_MESSAGES)

    await send(endpoint, connectionId, {
      type: 'snapshot',
      guest: { id: current.guestId, name: current.guestName },
      online,
      messages,
    })
    return { statusCode: 200, body: 'OK' }
  }

  if (routeKey === 'getMessages') {
    let body: { peerId?: unknown; limit?: unknown } = {}
    try {
      body = JSON.parse(event.body ?? '{}')
    } catch {
      await send(endpoint, connectionId, { type: 'error', error: 'Invalid JSON.' })
      return { statusCode: 400, body: 'Invalid JSON' }
    }

    const peerId = typeof body.peerId === 'string' ? body.peerId.trim() : ''
    const limit = typeof body.limit === 'number' && Number.isFinite(body.limit) ? body.limit : SNAPSHOT_THREAD_LIMIT
    const threadId = peerId ? dmThreadId(current.guestId, peerId) : 'general'
    const messages = await queryThreadMessages(threadId, limit)

    await send(endpoint, connectionId, {
      type: 'messages',
      threadId,
      messages,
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
      status: 'sent',
    }

    const targets = recipientId
      ? [...new Set([...recipientConns, ...connections.filter((c) => c.guestId === current.guestId)].map((c) => c.connectionId))]
      : connections.map((c) => c.connectionId)

    const deliveredCount = await broadcast(endpoint, targets, { type: 'message', message })
    if (sqs && DELIVERED_MESSAGES_QUEUE_URL && deliveredCount > 0) {
      try {
        await sqs.send(new SendMessageCommand({
          QueueUrl: DELIVERED_MESSAGES_QUEUE_URL,
          MessageBody: JSON.stringify({
            ...message,
            deliveredConnections: deliveredCount,
            deliveredAt: new Date().toISOString(),
          }),
        }))
      } catch (err) {
        console.error('Failed to push delivered message to SQS', err)
      }
    }
    return { statusCode: 200, body: 'Sent' }
  }

  if (routeKey === 'markDelivered' || routeKey === 'markSeen') {
    let body: { messageIds?: unknown; senderId?: unknown } = {}
    try {
      body = JSON.parse(event.body ?? '{}')
    } catch {
      await send(endpoint, connectionId, { type: 'error', error: 'Invalid JSON.' })
      return { statusCode: 400, body: 'Invalid JSON' }
    }

    const senderId = typeof body.senderId === 'string' ? body.senderId.trim() : ''
    const messageIds = Array.isArray(body.messageIds)
      ? [...new Set(body.messageIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))].slice(0, 100)
      : []

    if (!senderId || messageIds.length === 0) {
      await send(endpoint, connectionId, { type: 'error', error: 'Invalid receipt payload.' })
      return { statusCode: 400, body: 'Invalid receipt' }
    }

    if (senderId === current.guestId) {
      return { statusCode: 200, body: 'OK' }
    }

    const connections = await getConnections()
    const senderConns = connections.filter((c) => c.guestId === senderId).map((c) => c.connectionId)
    if (senderConns.length > 0) {
      await broadcast(endpoint, senderConns, {
        type: 'receipt',
        status: routeKey === 'markSeen' ? 'seen' : 'delivered',
        messageIds,
        by: { id: current.guestId, name: current.guestName },
      })
    }
    return { statusCode: 200, body: 'OK' }
  }

  await send(endpoint, connectionId, { type: 'error', error: 'Unsupported action.' })
  return { statusCode: 400, body: 'Unsupported action' }
}
