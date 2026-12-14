import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { HISTORY_LIMIT } from './chatProtocol'
import type { ChatEvent, Guest, Message, MessageStatus } from './chatProtocol'

const websocketUrl = (import.meta.env.VITE_WEBSOCKET_URL?.trim() || '').replace(/\/+$/, '')
const GUEST_ID_STORAGE_KEY = 'guest-chat-id'
const STATUS_RANK: Record<MessageStatus, number> = { sent: 0, delivered: 1, seen: 2 }

function createGuestId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function loadOrCreateGuestId(): string {
  try {
    const stored = window.localStorage.getItem(GUEST_ID_STORAGE_KEY)?.trim()
    if (stored) return stored
    const created = createGuestId()
    window.localStorage.setItem(GUEST_ID_STORAGE_KEY, created)
    return created
  } catch {
    return createGuestId()
  }
}

type State = {
  status: 'connecting' | 'connected' | 'reconnecting'
  guest: Guest | null
  online: Guest[]
  messages: Message[]
  selected: Guest | null
  unread: Record<string, number>
}

type Action = Exclude<ChatEvent, { type: 'error' }> | { type: 'disconnect' } | { type: 'reset' } | { type: 'select'; guest: Guest | null }

const initialState: State = {
  status: 'connecting',
  guest: null,
  online: [],
  messages: [],
  selected: null,
  unread: {},
}

function chatReducer(state: State, action: Action): State {
  switch (action.type) {
    case 'disconnect':
      return { ...state, status: 'reconnecting', online: [] }
    case 'reset':
      return initialState
    case 'snapshot': {
      const seen = new Set(state.messages.map(({ id }) => id))
      const unread = { ...state.unread }
      for (const message of action.messages) {
        const { sender, recipient } = message
        if (recipient?.id === action.guest.id && sender.id !== state.selected?.id && !seen.has(message.id)) {
          unread[sender.id] = (unread[sender.id] ?? 0) + 1
        }
      }
      return { ...state, status: 'connected', guest: action.guest, online: action.online, messages: action.messages, unread }
    }
    case 'presence':
      return { ...state, online: action.online }
    case 'select':
      return {
        ...state,
        selected: action.guest,
        unread: action.guest ? { ...state.unread, [action.guest.id]: 0 } : state.unread,
      }
    case 'message': {
      const { sender, recipient } = action.message
      const newDirectMessage = recipient?.id === state.guest?.id && sender.id !== state.selected?.id
      return {
        ...state,
        messages: [...state.messages, action.message].slice(-HISTORY_LIMIT),
        unread: newDirectMessage ? { ...state.unread, [sender.id]: (state.unread[sender.id] ?? 0) + 1 } : state.unread,
      }
    }
    case 'receipt': {
      const ids = new Set(action.messageIds)
      const nextRank = STATUS_RANK[action.status]
      return {
        ...state,
        messages: state.messages.map((message) => {
          if (!ids.has(message.id)) return message
          const currentRank = STATUS_RANK[message.status ?? 'sent']
          return nextRank > currentRank ? { ...message, status: action.status } : message
        }),
      }
    }
  }
}

export function useChat() {
  const [guestId, setGuestId] = useState<string>(loadOrCreateGuestId)
  const [state, dispatch] = useReducer(chatReducer, initialState)
  const socketRef = useRef<WebSocket | null>(null)
  const deliveredAckedRef = useRef(new Set<string>())
  const seenAckedRef = useRef(new Set<string>())

  const sendReceipt = useCallback((action: 'markDelivered' | 'markSeen', senderId: string, messageIds: string[]) => {
    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN || messageIds.length === 0) return
    socket.send(JSON.stringify({ action, senderId, messageIds }))
  }, [])

  useEffect(() => {
    if (!websocketUrl) return

    let active = true
    let socket: WebSocket | null = null
    let retry: number | undefined
    let delay = 500

    function connect() {
      const separator = websocketUrl.includes('?') ? '&' : '?'
      socket = new WebSocket(`${websocketUrl}${separator}guestId=${encodeURIComponent(guestId)}`)
      socketRef.current = socket

      socket.onopen = () => {
        if (!active || !socket) return
        delay = 500
        socket.send(JSON.stringify({ action: 'getSnapshot' }))
      }

      socket.onmessage = (raw) => {
        if (!active) return
        try {
          const event: ChatEvent = JSON.parse(String(raw.data))
          if (event.type === 'error') return
          if (event.type === 'snapshot') delay = 500
          if (event.type === 'message' && event.message.sender.id !== guestId && !deliveredAckedRef.current.has(event.message.id)) {
            deliveredAckedRef.current.add(event.message.id)
            sendReceipt('markDelivered', event.message.sender.id, [event.message.id])
          }
          dispatch(event)
        } catch {
          // Ignore malformed payloads
        }
      }

      socket.onerror = () => {
        socket?.close()
      }

      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null
        if (!active) return
        dispatch({ type: 'disconnect' })
        retry = window.setTimeout(connect, delay)
        delay = Math.min(delay * 2, 10_000)
      }
    }

    connect()
    return () => {
      active = false
      window.clearTimeout(retry)
      socket?.close()
      socketRef.current = null
    }
  }, [guestId, sendReceipt])

  useEffect(() => {
    function markVisibleMessagesSeen() {
      if (state.status !== 'connected' || !state.guest || document.visibilityState !== 'visible') return

      const bySender = new Map<string, string[]>()
      for (const message of state.messages) {
        if (message.sender.id === state.guest.id || seenAckedRef.current.has(message.id)) continue
        const inActiveThread = state.selected
          ? message.recipient !== null && message.sender.id === state.selected.id
          : message.recipient === null
        if (!inActiveThread) continue

        seenAckedRef.current.add(message.id)
        const list = bySender.get(message.sender.id) ?? []
        list.push(message.id)
        bySender.set(message.sender.id, list)
      }

      for (const [senderId, messageIds] of bySender) {
        sendReceipt('markSeen', senderId, messageIds)
      }
    }

    markVisibleMessagesSeen()
    document.addEventListener('visibilitychange', markVisibleMessagesSeen)
    window.addEventListener('focus', markVisibleMessagesSeen)
    return () => {
      document.removeEventListener('visibilitychange', markVisibleMessagesSeen)
      window.removeEventListener('focus', markVisibleMessagesSeen)
    }
  }, [state.messages, state.selected, state.status, state.guest, sendReceipt])

  async function sendMessage(text: string, recipientId: string | null) {
    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      throw new Error('Message could not be sent. Check your connection and try again.')
    }

    socket.send(JSON.stringify({ action: 'sendMessage', text, recipientId }))
  }

  function resetGuestId() {
    const nextId = createGuestId()
    try {
      window.localStorage.setItem(GUEST_ID_STORAGE_KEY, nextId)
    } catch {
      // Ignore storage errors
    }
    deliveredAckedRef.current.clear()
    seenAckedRef.current.clear()
    dispatch({ type: 'reset' })
    setGuestId(nextId)
  }

  return { ...state, sendMessage, resetGuestId, select: (guest: Guest | null) => dispatch({ type: 'select', guest }) }
}
