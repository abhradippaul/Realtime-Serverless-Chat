export const MESSAGE_LIMIT = 1000
export const HISTORY_LIMIT = 300

export type Guest = {
  id: string
  name: string
}

export type Message = {
  id: string
  sender: Guest
  recipient: Guest | null
  text: string
  sentAt: string
}

export type ChatEvent =
  | { type: 'snapshot'; guest: Guest; online: Guest[]; messages: Message[] }
  | { type: 'presence'; online: Guest[] }
  | { type: 'message'; message: Message }
