import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { MESSAGE_LIMIT } from './chatProtocol'
import type { Guest, MessageStatus } from './chatProtocol'
import { useChat } from './useChat'
import './App.css'

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const calendar = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const iconPaths = {
  chat: 'M20.5 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4.4A8.5 8.5 0 1 1 20.5 11.5ZM8.5 11.5h7',
  room: 'M10 4 7 20m10-16-3 16M4 9h16M3 15h16',
  send: 'M12 19V5m-6 6 6-6 6 6',
  people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M17 3.13a4 4 0 0 1 0 7.75M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
}

function Icon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[name]} />
    </svg>
  )
}

function ReceiptIndicator({ status = 'sent' }: { status?: MessageStatus }) {
  const label = status === 'seen' ? 'Seen' : status === 'delivered' ? 'Delivered' : 'Sent'
  return (
    <span className={`message-receipt${status === 'seen' ? ' is-seen' : ''}`} title={label} aria-label={label}>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 18 14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1.5 7.5 5 11l6.5-8" />
        {status !== 'sent' && <path d="M6.5 7.5 10 11l6.5-8" />}
      </svg>
    </span>
  )
}

function Avatar({ guest }: { guest: Guest }) {
  const tone = Number.parseInt(guest.id[0], 16) % 4
  return <span aria-hidden="true" className={`avatar tone-${tone}`}>{guest.name.slice(-2)}</span>
}

function App() {
  const { guest, status, online, messages, selected, unread, select, sendMessage, resetGuestId } = useChat()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<{ thread: string; text: string } | null>(null)
  const [showPeople, setShowPeople] = useState(false)
  const feed = useRef<HTMLDivElement>(null)

  const thread = selected?.id ?? 'room'
  const draft = drafts[thread] ?? ''
  const statusText = { connecting: 'Connecting', connected: 'Connected', reconnecting: 'Reconnecting' }[status]
  const peers = online.filter(({ id }) => id !== guest?.id)
  const totalUnread = Object.values(unread).reduce((total, count) => total + count, 0)
  const onlineIds = new Set(online.map(({ id }) => id))
  const recent = new Map<string, Guest>()
  const visibleMessages = messages.filter(({ sender, recipient }) => {
    if (!recipient) return selected === null
    const peer = sender.id === guest?.id ? recipient : sender
    if (!onlineIds.has(peer.id)) recent.set(peer.id, peer)
    return peer.id === selected?.id
  })
  const lastMessage = visibleMessages.at(-1)
  const recipientOnline = !selected || onlineIds.has(selected.id)
  const canSend = status === 'connected' && recipientOnline
  const canCompose = canSend && !sending

  useEffect(() => {
    if (feed.current && (thread === 'room' || lastMessage)) {
      feed.current.scrollTop = feed.current.scrollHeight
    }
  }, [thread, lastMessage])

  function openChat(person: Guest | null) {
    select(person)
    setShowPeople(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canCompose || !draft.trim()) return

    setSending(true)
    setError(null)
    try {
      await sendMessage(draft, selected?.id ?? null)
      setDrafts((current) => ({ ...current, [thread]: '' }))
    } catch (failure) {
      setError({ thread, text: failure instanceof Error ? failure.message : 'Message could not be sent.' })
    } finally {
      setSending(false)
    }
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  function guestRow(person: Guest, isOnline: boolean) {
    const count = unread[person.id] ?? 0
    return (
      <li key={person.id}>
        <button className="nav-item" type="button" aria-current={selected?.id === person.id ? 'true' : undefined} onClick={() => openChat(person)}>
          <span className={`avatar-wrap${isOnline ? ' is-online' : ''}`}><Avatar guest={person} /></span>
          <span className="guest-name">{person.name}</span>
          {count > 0 && <span className="unread" aria-label={`${count} unread messages`}>{count}</span>}
        </button>
      </li>
    )
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-icon"><Icon name="chat" /></span>
          <span>Guest Chat</span>
        </div>
        <div className="connection" role="status" data-status={status}>
          <span className="status-dot" />{statusText}
        </div>
      </header>

      <main className={`workspace${showPeople ? ' people-open' : ''}`}>
        <aside className="sidebar" id="people-panel" aria-label="Chats and online guests">
          <div className="directory">
            <nav aria-label="Rooms">
              <h2>Rooms</h2>
              <button className="nav-item room-item" type="button" aria-current={selected === null ? 'true' : undefined} onClick={() => openChat(null)}>
                <Icon name="room" /> General
              </button>
            </nav>
            <section className="presence" aria-labelledby="online-heading">
              <div className="section-heading">
                <h2 id="online-heading">Online now</h2>
                <span className="online-count" aria-label={`${online.length} online`}>{online.length}</span>
              </div>
              <ul className="guest-list">
                {guest && status === 'connected' && <li className="self nav-item"><span className="avatar-wrap is-online"><Avatar guest={guest} /></span><span className="guest-name">{guest.name}</span><span className="you">You</span></li>}
                {peers.map((person) => guestRow(person, true))}
              </ul>
              {status !== 'connected' && <p className="sidebar-note">Waiting for live presence…</p>}
            </section>
            {recent.size > 0 && (
              <section className="presence" aria-labelledby="recent-heading">
                <h2 id="recent-heading">Recent chats</h2>
                <ul className="guest-list">{Array.from(recent.values()).reverse().map((person) => guestRow(person, false))}</ul>
              </section>
            )}
          </div>
          {guest && (
            <div className="sidebar-footer">
              <Icon name="chat" />
              <span>Joined as a guest</span>
              <button className="reset-guest-button" type="button" onClick={resetGuestId}>New ID</button>
            </div>
          )}
        </aside>

        <section className="conversation" aria-labelledby="chat-heading">
          <header className="thread-header">
            {selected ? <Avatar guest={selected} /> : <span className="room-icon"><Icon name="room" /></span>}
            <div className="thread-title">
              <h1 id="chat-heading">{selected?.name ?? 'General'}</h1>
              <p>{selected ? `Direct message · ${recipientOnline ? 'Online' : 'Offline'}` : 'Public room'}</p>
            </div>
            <button className="people-button" type="button" aria-expanded={showPeople} aria-controls="people-panel" aria-label={totalUnread ? `Chats and online guests, ${totalUnread} unread messages` : 'Chats and online guests'} onClick={() => setShowPeople(!showPeople)}>
              <Icon name="people" /><span>{online.length}</span>
              {totalUnread > 0 && <span className="unread" aria-hidden="true">{totalUnread}</span>}
            </button>
          </header>

          <div ref={feed} className="feed" role="log" aria-label="Messages" tabIndex={0}>
            {visibleMessages.length === 0 ? (
              <div className="empty">
                <span className="empty-icon"><Icon name="chat" /></span>
                <h2>{status === 'connected' ? 'Start the conversation' : 'Connecting to chat'}</h2>
                {status === 'connected' && <p>{selected ? `Send a message to ${selected.name}.` : 'Say hello to everyone in the room.'}</p>}
              </div>
            ) : (
              <ol className="messages">
                {visibleMessages.map((message, index) => {
                  const own = message.sender.id === guest?.id
                  const date = new Date(message.sentAt)
                  const day = calendar.format(date)
                  const previous = visibleMessages[index - 1]
                  const firstOfDay = !previous || calendar.format(new Date(previous.sentAt)) !== day
                  return (
                    <li key={message.id}>
                      {firstOfDay && <div className="date-marker">{day}</div>}
                      <article className={`message${own ? ' own' : ''}`}>
                        {!own && <Avatar guest={message.sender} />}
                        <div className="message-body">
                          <div className="message-meta">
                            <strong>{own ? 'You' : message.sender.name}</strong>
                            <time dateTime={message.sentAt}>{clock.format(date)}</time>
                            {own && <ReceiptIndicator status={message.status} />}
                          </div>
                          <p>{message.text}</p>
                        </div>
                      </article>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>

          <footer className="composer-area">
            {error?.thread === thread && <p className="send-error" role="alert">{error.text}</p>}
            <form className="composer" onSubmit={submit}>
              <textarea
                aria-label={selected ? `Message ${selected.name}` : 'Message General'}
                value={draft}
                onChange={(event) => setDrafts({ ...drafts, [thread]: event.target.value })}
                onKeyDown={handleComposerKey}
                placeholder={status !== 'connected' ? 'Waiting for connection…' : recipientOnline ? `Message ${selected?.name ?? 'General'}` : 'Guest is offline'}
                rows={1}
                maxLength={MESSAGE_LIMIT}
                disabled={!canSend}
                readOnly={sending}
              />
              <button className="send-button" type="submit" disabled={!canCompose || !draft.trim()} aria-label="Send message" title="Send message"><Icon name="send" /></button>
            </form>
            <p className="composer-hint"><kbd>Enter</kbd> to send <span>·</span> <kbd>Shift + Enter</kbd> for a new line</p>
          </footer>
        </section>
      </main>
    </div>
  )
}

export default App
