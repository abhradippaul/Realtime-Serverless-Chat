import { useEffect, useReducer, useState } from 'react'
import { HISTORY_LIMIT } from './chatProtocol'
import type { ChatEvent, Guest, Message } from './chatProtocol'

const chatApiUrl = (import.meta.env.VITE_CHAT_API_URL?.trim() || '/api/chat').replace(/\/+$/, '')

type State = {
  status: 'connecting' | 'connected' | 'reconnecting'
  guest: Guest | null
  online: Guest[]
  messages: Message[]
  selected: Guest | null
  unread: Record<string, number>
}

type Action = ChatEvent | { type: 'disconnect' } | { type: 'select'; guest: Guest | null }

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
  }
}

export function useChat() {
  const [token] = useState(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join(''),
  )
  const [state, dispatch] = useReducer(chatReducer, initialState)

  useEffect(() => {
    let active = true
    let connection: AbortController
    let retry: number
    let watchdog: number
    let delay = 500

    async function connect() {
      connection = new AbortController()
      const resetWatchdog = () => {
        window.clearTimeout(watchdog)
        watchdog = window.setTimeout(() => connection.abort(), 45_000)
      }

      try {
        resetWatchdog()
        const response = await fetch(`${chatApiUrl}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: connection.signal,
        })
        if (!response.ok || !response.body) throw new Error('Chat connection failed.')

        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = ''
        while (active) {
          const { value, done } = await reader.read()
          if (done || !active) break
          resetWatchdog()
          buffer += value
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            if (!line) continue
            const event: ChatEvent = JSON.parse(line)
            if (event.type === 'snapshot') delay = 500
            dispatch(event)
          }
        }
      } catch {
        connection.abort()
      } finally {
        window.clearTimeout(watchdog)
        if (active) {
          dispatch({ type: 'disconnect' })
          retry = window.setTimeout(connect, delay)
          delay = Math.min(delay * 2, 10_000)
        }
      }
    }

    void connect()
    return () => {
      active = false
      connection.abort()
      window.clearTimeout(retry)
      window.clearTimeout(watchdog)
    }
  }, [token])

  async function sendMessage(text: string, recipientId: string | null) {
    let response: Response
    try {
      response = await fetch(`${chatApiUrl}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, recipientId }),
      })
    } catch {
      throw new Error('Message could not be sent. Check your connection and try again.')
    }

    if (!response.ok) {
      const body = await response.json().catch(() => null)
      throw new Error(body?.error ?? 'Message could not be sent. Try again.')
    }
  }

  return { ...state, sendMessage, select: (guest: Guest | null) => dispatch({ type: 'select', guest }) }
}
