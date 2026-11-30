export type InboxReplay = {
  mode: "prefix" | "address"
  prefix: string
  domain: string
  address: string
}

export type InboxHistoryItem = {
  id: string
  address: string
  domain: string
  prefix: string
  mode: "prefix" | "address"
  count: number
  at: string
}

type Listener = (replay: InboxReplay) => void

const listeners = new Set<Listener>()
let pending: InboxReplay | null = null

export function requestInboxReplay(replay: InboxReplay) {
  if (listeners.size === 0) {
    pending = replay
    return
  }
  pending = null
  listeners.forEach((listener) => listener(replay))
}

export function onInboxReplay(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function takeInboxReplay(): InboxReplay | null {
  const replay = pending
  pending = null
  return replay
}

export function publishInboxHistory(detail: { history: InboxHistoryItem[]; hours: number }) {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent("inbox-history", { detail }))
}
