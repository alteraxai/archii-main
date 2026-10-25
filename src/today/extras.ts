/**
 * Rules for the optional "extras" on Today (ideas borrowed from Mini Motorways): ×2 package badges, pressure rings,
 * the forecast slider, the chain diagram and the monthly counter. No React here, so they can be tested on their own.
 * Every extra can be switched off from the View menu; with all of them off the page looks exactly as before.
 */
import type { MapMarker, VendorOrder } from '../domain/tracking'
import type { PipeStage, Shipment } from './logic'
import { dayNum, markerIdFor } from './logic'

// ---------- which extras are on ----------

export interface Extras {
  /** A "×2" badge on a marker where several packages travel together. */
  badges: boolean
  /** A ring around a marker that fills up as the shipment gets later. */
  ring: boolean
  /** A slider under the map that shows where everything should be on a later day. */
  forecast: boolean
  /** The 5-step chain with flowing dots instead of the 8-step bar. */
  chain: boolean
  /** One running number: pieces received this month. */
  counter: boolean
  /** Drag to move the map, scroll or pinch to zoom. */
  panzoom: boolean
}

export const ALL_ON: Extras = { badges: true, ring: true, forecast: true, chain: true, counter: true, panzoom: true }
export const ALL_OFF: Extras = { badges: false, ring: false, forecast: false, chain: false, counter: false, panzoom: false }
export const EXTRAS_KEY = 'archii-today-extras'
/** What Today starts with: every extra on except pan & zoom (the map stays still until it is turned on in View). */
export const DEFAULT_EXTRAS: Extras = { ...ALL_ON, panzoom: false }

/**
 * Reads the saved choice. Anything missing or unreadable falls back to the default, so new extras show up on.
 * Pan & zoom is saved as "zoom": an older "panzoom" value is ignored, because it was saved while zoom was on by default.
 */
export function readExtras(raw: string | null): Extras {
  if (!raw) return DEFAULT_EXTRAS
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof Extras | 'zoom', unknown>>
    const pick = (k: keyof Extras, saved: keyof Extras | 'zoom' = k) => (typeof data[saved] === 'boolean' ? (data[saved] as boolean) : DEFAULT_EXTRAS[k])
    return { badges: pick('badges'), ring: pick('ring'), forecast: pick('forecast'), chain: pick('chain'), counter: pick('counter'), panzoom: pick('panzoom', 'zoom') }
  } catch {
    return DEFAULT_EXTRAS
  }
}

/** The choice as it is saved (see readExtras). */
export function writeExtras(e: Extras): string {
  const { panzoom, ...rest } = e
  return JSON.stringify({ ...rest, zoom: panzoom })
}

// ---------- dates ----------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function addDaysIso(iso: string, days: number): string {
  return new Date((dayNum(iso) + days) * 86400000).toISOString().slice(0, 10)
}

/** "Nov 14" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}`
}

/** The shops are in the USA, so order times read in US Pacific time (the forwarder is in Portland). */
const US_TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/**
 * A day and, when it is known, the time in US Pacific time: "Oct 23 · 6:32 PM PT" (the date is the US date then too).
 * `at` is an ISO date and time; orders marked before the time was kept only have the day: "Oct 23".
 */
export function dayAndTime(day: string, at?: string): string {
  const d = at ? new Date(at) : null
  if (!d || Number.isNaN(d.getTime())) return shortDate(day)
  const part = (type: string) => US_TIME.formatToParts(d).find((p) => p.type === type)?.value ?? ''
  return `${part('month')} ${part('day')} · ${part('hour')}:${part('minute')} ${part('dayPeriod')} PT`
}

// ---------- idea 2: pressure ring ----------

/** A shipment that is this many days late (or stuck) fills its ring completely. */
export const RING_FULL_DAYS = 14

/** Days a shipment is late or stuck: "7 days" in its note, otherwise days past its expected date. */
export function lateDays(s: Shipment, today: string): number {
  const fromNote = /(\d+) days/.exec(s.note)?.[1]
  if (fromNote) return Number(fromNote)
  if (s.etaDate && s.group !== 'arrived') return Math.max(0, dayNum(today) - dayNum(s.etaDate))
  return 0
}

export const pressureOf = (days: number): number => Math.max(0, Math.min(1, days / RING_FULL_DAYS))

/** How full each marker's ring is (0 to 1): the worst of the shipments it stands for. */
export function markerPressure(ships: Shipment[], today: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of ships) {
    for (const id of [s.mapId, s.mapThId]) {
      if (id) out[id] = Math.max(out[id] ?? 0, pressureOf(lateDays(s, today)))
    }
  }
  return out
}

// ---------- idea 1: how many packages travel together ----------

/** How many packages travel under each USA marker. */
export function markerCounts(ships: Shipment[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of ships) if (s.kind === 'package' && s.mapId) out[s.mapId] = (out[s.mapId] ?? 0) + 1
  return out
}

// ---------- idea 3: forecast ----------

export const FORECAST_MAX_DAYS = 60

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

/** Where a marker should be on `date`, as a share of its route, given what is known today. Late or waiting shipments stay put. */
export function shareAt(marker: MapMarker, ship: Shipment | undefined, today: string, date: string): number {
  if (!ship || marker.share >= 1) return marker.share
  const days = dayNum(date) - dayNum(today)
  if (days <= 0 || !ship.etaDate) return marker.share
  const moving = ship.kind === 'container' ? true : ship.state === 'transit' || ship.state === 'scheduled'
  if (!moving) return marker.share
  const sailing = ship.kind === 'container' && ship.progress === 0 && ship.sailDate && marker.view === 'world'
  const start = sailing ? ship.sailDate! : today
  const total = dayNum(ship.etaDate) - dayNum(start)
  if (total <= 0) return marker.share
  const t = clamp01((dayNum(date) - dayNum(start)) / total)
  return marker.share + (1 - marker.share) * t
}

/** The markers as they should look on `date`. Ones that have reached the end of their route say so. */
export function projectMarkers(markers: MapMarker[], ships: Shipment[], today: string, date: string): MapMarker[] {
  return markers.map((m) => {
    const ship = ships.find((s) => markerIdFor(s, m.view) === m.id)
    const share = shareAt(m, ship, today, date)
    if (share === m.share) return m
    if (share >= 1) return { ...m, share, icon: 'warehouse', status: 'Arrives by then', when: `forecast · ${shortDate(date)}` }
    return { ...m, share, when: `forecast · ${shortDate(date)}` }
  })
}

// ---------- idea 4: the chain ----------

export interface ChainNode {
  key: string
  label: string
  sub: string
  icon: PipeStage['icon']
  count: number
  problems: number
  state: PipeStage['state']
}

const CHAIN: { key: string; label: string; sub: string; stages: number[] }[] = [
  { key: 'vendors', label: 'Vendors', sub: 'ordered · on the way', stages: [0, 1, 2] },
  { key: 'portland', label: 'Portland', sub: 'forwarder · container', stages: [3, 4] },
  { key: 'sea', label: 'At sea', sub: 'to Bangkok', stages: [5] },
  { key: 'thailand', label: 'Thailand', sub: 'customs', stages: [6] },
  { key: 'customer', label: 'Customer', sub: 'delivered', stages: [7] },
]

/** The 8 steps folded into 5 places, keeping the counts and the problems. */
export function chainNodes(stages: PipeStage[]): ChainNode[] {
  return CHAIN.map((c) => {
    const parts = c.stages.map((i) => stages[i]).filter(Boolean)
    const count = parts.reduce((n, s) => n + s.count, 0)
    const problems = parts.reduce((n, s) => n + s.problems.reduce((m, p) => m + p.n, 0), 0)
    return { key: c.key, label: c.label, sub: c.sub, icon: parts[parts.length - 1]?.icon ?? 'box', count, problems, state: problems > 0 ? 'warn' : count > 0 ? 'here' : 'todo' }
  })
}

// ---------- idea 5: the counter ----------

/** Pieces that reached the forwarder this month. */
export function receivedThisMonth(orders: VendorOrder[], today: string): number {
  const month = today.slice(0, 7)
  let n = 0
  for (const o of orders) for (const l of o.lines) if (l.receivedDate?.startsWith(month)) n += l.received
  return n
}
