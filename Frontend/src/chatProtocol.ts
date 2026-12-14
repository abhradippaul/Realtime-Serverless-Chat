export const MESSAGE_LIMIT = 1000
export const HISTORY_LIMIT = 300

export type Guest = {
  id: string
  name: string
}

export type MessageStatus = 'sent' | 'delivered' | 'seen'

export type Message = {
  id: string
  sender: Guest
  recipient: Guest | null
  text: string
  sentAt: string
  status?: MessageStatus
}

export type ChatEvent =
  | { type: 'snapshot'; guest: Guest; online: Guest[]; messages: Message[] }
  | { type: 'presence'; online: Guest[] }
  | { type: 'message'; message: Message }
  | { type: 'receipt'; status: 'delivered' | 'seen'; messageIds: string[]; by: Guest }
  | { type: 'error'; error: string }
