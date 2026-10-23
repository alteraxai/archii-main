import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Orders sessions for the browser extension, kept on this computer only (phase 1, like the inbox):
 * - sessions: what to choose for each item that can be bought now. The To order page sends them; the extension
 *   panel on the shop page asks for one by its id (the id is the only thing put after the # of the shop link).
 * - events: "I ordered it" clicks made in that panel, waiting for the To order page to pick them up.
 * A team launch replaces this with the shared database.
 */
const FILE = path.resolve(process.cwd(), '.data', 'orders.json')
const MAX_SESSIONS = 500
const MAX_EVENTS = 200

export interface Session {
  id: string
  quoteId: string
  number: string
  name: string
  brand: string
  quantity: number
  options: { label: string; value: string }[]
  quotedUsd?: number
  regularUsd?: number
  /** ISO dates (YYYY-MM-DD): when the price was read, and when the quote was made. */
  pricedOn?: string
  madeOn?: string
  /** A small picture as a data URL (a few KB). */
  thumb?: string
}

export interface OrderedEvent {
  eventId: string
  /** The item's id (same as its session id). */
  id: string
  orderNo: string
  at: string
}

interface Store {
  sessions: Session[]
  events: OrderedEvent[]
}

function load(file: string): Store {
  try {
    if (!existsSync(file)) return { sessions: [], events: [] }
    const data = JSON.parse(readFileSync(file, 'utf8')) as Partial<Store>
    return { sessions: Array.isArray(data.sessions) ? data.sessions : [], events: Array.isArray(data.events) ? data.events : [] }
  } catch {
    return { sessions: [], events: [] }
  }
}

function save(file: string, store: Store): void {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(store))
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
const day = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined)
const image = (v: unknown): string | undefined => (typeof v === 'string' && v.length <= 60_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined)
const usd = (v: unknown): number | undefined => (typeof v === 'number' && v > 0 && v < 100_000_000 ? v : undefined)

/** Accepts whatever the page sent and keeps only well-formed sessions (an id of letters, digits and dashes, short texts). */
export function cleanSessions(input: unknown): Session[] {
  if (!Array.isArray(input)) return []
  const out: Session[] = []
  for (const raw of input.slice(0, MAX_SESSIONS)) {
    if (typeof raw !== 'object' || raw === null) continue
    const r = raw as Record<string, unknown>
    const id = text(r.id, 64)
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) continue
    const options = Array.isArray(r.options)
      ? r.options
          .filter((o): o is Record<string, unknown> => typeof o === 'object' && o !== null)
          .slice(0, 20)
          .map((o) => ({ label: text(o.label, 60), value: text(o.value, 200) }))
          .filter((o) => o.value)
      : []
    out.push({
      id, quoteId: text(r.quoteId, 64), number: text(r.number, 40), name: text(r.name, 200), brand: text(r.brand, 80),
      quantity: typeof r.quantity === 'number' && r.quantity > 0 && r.quantity < 100000 ? r.quantity : 1,
      options, quotedUsd: usd(r.quotedUsd), regularUsd: usd(r.regularUsd), pricedOn: day(r.pricedOn), madeOn: day(r.madeOn), thumb: image(r.thumb),
    })
  }
  return out
}

/** Adds or replaces sessions by id; the newest are kept when there are too many. */
export function putSessions(input: unknown, file = FILE): number {
  const incoming = cleanSessions(input)
  const store = load(file)
  const byId = new Map(store.sessions.map((s) => [s.id, s]))
  for (const s of incoming) byId.set(s.id, s)
  store.sessions = [...byId.values()].slice(-MAX_SESSIONS)
  save(file, store)
  return incoming.length
}

export function getSession(id: string, file = FILE): Session | undefined {
  return load(file).sessions.find((s) => s.id === id)
}

/** "I ordered it" from the shop page. Only items that have a session can be marked. */
export function addOrderedEvent(id: string, orderNo: unknown, file = FILE): OrderedEvent | undefined {
  const store = load(file)
  if (!store.sessions.some((s) => s.id === id)) return undefined
  const event: OrderedEvent = { eventId: randomUUID(), id, orderNo: text(orderNo, 60).trim(), at: new Date().toISOString() }
  store.events = [...store.events, event].slice(-MAX_EVENTS)
  save(file, store)
  return event
}

export function listEvents(file = FILE): OrderedEvent[] {
  return load(file).events
}

export function ackEvent(eventId: string, file = FILE): boolean {
  const store = load(file)
  const next = store.events.filter((e) => e.eventId !== eventId)
  if (next.length === store.events.length) return false
  store.events = next
  save(file, store)
  return true
}
