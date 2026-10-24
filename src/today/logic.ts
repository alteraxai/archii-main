/** The rules behind the Today page: no React, no styling, so they can be tested on their own. */
import type {
  ContainerRecord, ContainerStop, MarkTone, PackageRecord, PackageState, PictureName, ShipGroup, StopState, Tone,
  TimelineEvent, TrackingAlert, VehicleName, VendorOrder, EventSource,
} from '../domain/tracking'
import type { IconName } from '../shell/Icon'

/** USA = packages on the way to Portland, World = containers, Thailand = the last mile. */
export type MapView = 'us' | 'world' | 'th'
export type ShipFilter = 'all' | ShipGroup

// ---------- dates ----------

export function dayNum(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}

/** "4 days", "1 day", "today", or empty when the date is missing or past. */
export function daysTo(iso: string | undefined, today: string): string {
  if (!iso) return ''
  const n = dayNum(iso) - dayNum(today)
  return n > 1 ? `${n} days` : n === 1 ? '1 day' : n === 0 ? 'today' : ''
}

// ---------- shipments ----------

interface PackageStateInfo {
  label: string
  chip: Tone
  tone: MarkTone
  etaLabel: string
  group: ShipGroup
  note?: string
}

const PACKAGE_STATES: Record<PackageState, PackageStateInfo> = {
  ordered: { label: 'Waiting for confirmation', chip: 'medium', tone: 'me', etaLabel: 'Ordered', group: 'moving', note: 'Waiting for the shop’s confirmation email' },
  confirmed: { label: 'Confirmed', chip: 'transit', tone: 'ok', etaLabel: 'Ordered', group: 'moving', note: '' },
  transit: { label: 'In transit', chip: 'transit', tone: 'ok', etaLabel: 'ETA', group: 'moving' },
  scheduled: { label: 'Delivery booked', chip: 'transit', tone: 'ok', etaLabel: 'Delivery', group: 'moving' },
  appt: { label: 'Book delivery', chip: 'medium', tone: 'me', etaLabel: 'ETA', group: 'problem', note: 'Carrier needs a delivery appointment' },
  label: { label: 'No movement', chip: 'medium', tone: 'me', etaLabel: 'Last scan', group: 'problem', note: 'No tracking update for 15 days' },
  delivered: { label: 'Not confirmed', chip: 'high', tone: 'hi', etaLabel: 'Delivered', group: 'problem', note: 'Forwarder has not confirmed after 7 days' },
  received: { label: 'At forwarder', chip: 'ok', tone: 'ok', etaLabel: 'Arrived', group: 'arrived' },
}

const ORIGIN_CODE: Record<string, string> = {
  'West Elm': 'MEM', 'Pottery Barn': 'MEM', 'Williams-Sonoma': 'MEM', 'Crate & Barrel': 'CHI', CB2: 'CHI', RH: 'BAL', Rejuvenation: 'PDX',
}
const CITY: Record<string, string> = {
  MEM: 'Memphis, TN', CHI: 'Chicago area, IL', BAL: 'Baltimore, MD', PDX: 'Portland, OR', BKK: 'Bangkok, Thailand',
}

const SOURCE_LABEL: Record<EventSource, string> = { mail: 'Email', bolt: 'Rule', truck: 'Carrier', warehouse: 'Forwarder' }

export interface DocRow { icon: IconName; name: string; from: string }

/** One tracked thing: a package on its way to the Portland forwarder, or a container on its way to Thailand. */
export interface Shipment {
  id: string
  kind: 'package' | 'container'
  state?: PackageState
  status: string
  chip: Tone
  tone: MarkTone
  group: ShipGroup
  /** Share of the current leg that is done (0 to 1). */
  progress: number
  /** Which of the three legs (USA, ocean, Thailand) it is on. */
  legIndex: 0 | 1 | 2
  fromCity: string
  toCity: string
  what: string
  picture: PictureName
  vehicle: VehicleName
  carrier: string
  service: string
  etaText: string
  etaDate?: string
  /** Containers only: the day it sails, while it is still loading. */
  sailDate?: string
  etaLabel: string
  note: string
  legText: string
  thaiText: string
  fromWho: string
  project: string
  quote: string
  items: { picture: PictureName; name: string; photo?: string }[]
  events: TimelineEvent[]
  docs: DocRow[]
  /** A real order from your quotes (not demo data), its photo, and where it came from (to mark it confirmed). */
  real?: boolean
  photo?: string
  quoteId?: string
  itemIds?: string[]
  /** Real orders: a readable name ("RH · 3 items") and a second line (the shop's order number) instead of the id. */
  title?: string
  subtitle?: string
  /** Real orders: how many pieces, and how the shop's confirmation was recorded. */
  pieces?: number
  confirmedBy?: 'manual' | 'email'
  orderDate?: string
  vendorOrderNo?: string
  tracking?: string
  shipDate?: string
  containerStops?: ContainerStop[]
  /** Marker ids on the live map (used from the map step on). */
  mapId: string
  mapThId: string
}

function containerShipment(c: ContainerRecord): Shipment {
  return {
    id: c.id, kind: 'container', status: c.status, chip: c.chip, tone: c.tone, group: 'moving', progress: c.progress, legIndex: 1,
    fromCity: CITY.PDX, toCity: CITY.BKK, what: c.what, picture: c.items[0]?.picture ?? 'container', vehicle: 'ship',
    carrier: c.carrier, service: c.service, etaText: c.etaText, etaDate: c.etaDate, sailDate: c.sailDate, etaLabel: 'ETA', note: c.note ?? '',
    legText: c.progress > 0 ? 'Portland → Bangkok (Laem Chabang)' : 'Loading at Portland · sails Nov 21',
    thaiText: c.progress > 0 ? `Arriving Laem Chabang ${c.etaText} · then customs` : 'Still loading in Portland · sails Nov 21',
    fromWho: 'Portland forwarder', project: c.project, quote: c.quote, items: c.items, events: c.events,
    docs: [
      { icon: 'receipt', name: 'Packing list', from: 'Forwarder email' },
      { icon: 'receipt', name: 'Bill of lading', from: c.progress > 0 ? 'Forwarder email, Oct 9' : 'Comes when the container sails' },
    ],
    containerStops: c.stops, mapId: c.mapId, mapThId: c.mapThId ?? '',
  }
}

function packageShipment(o: VendorOrder, p: PackageRecord, index: number): Shipment {
  const info = PACKAGE_STATES[p.state]
  const freight = p.carrier === 'LTL freight'
  const glove = p.carrier === 'White-glove'
  const originCode = ORIGIN_CODE[o.vendor] ?? 'MEM'
  const arrived = info.group === 'arrived'
  const shippedEvent = o.events.find((e) => /shipped/i.test(e.text))
  return {
    id: `${o.id}-P0${index + 1}`, kind: 'package', state: p.state, status: info.label, chip: info.chip, tone: info.tone, group: info.group,
    progress: arrived ? 1 : p.progress ?? 0, legIndex: 0,
    fromCity: CITY[originCode], toCity: CITY.PDX, what: `${p.contents} · ${o.vendor}`, picture: p.picture, vehicle: freight ? 'truck' : 'van',
    carrier: freight ? 'Freight carrier' : glove ? 'Vendor home delivery' : p.carrier,
    service: freight ? `LTL freight · ${p.tracking}` : glove ? 'White-glove · no tracking number' : `Parcel · ${p.tracking}`,
    etaText: p.dateText, etaDate: p.etaDate, etaLabel: info.etaLabel, note: info.note ?? '',
    legText: arrived ? 'At Portland forwarder · waiting for TH-C01' : `${CITY[originCode].split(',')[0]} → Portland forwarder`,
    thaiText: '',
    fromWho: o.vendor, project: o.project, quote: o.quote, items: [{ picture: p.picture, name: p.contents }],
    events: o.events.map((e) => ({ date: e.date, text: e.text, sourceLabel: SOURCE_LABEL[e.source], icon: e.source })),
    docs: [
      { icon: 'mail', name: 'Shipping email', from: o.vendor },
      { icon: 'receipt', name: 'Order confirmation', from: `${o.vendor} · ${o.dateText}` },
    ],
    orderDate: o.dateText, vendorOrderNo: o.vendorOrderNo, tracking: p.tracking, shipDate: shippedEvent?.date ?? '',
    mapId: p.mapId ?? '', mapThId: '',
  }
}

const GROUP_RANK: Record<ShipGroup, number> = { problem: 0, moving: 1, arrived: 2 }

/** Every container and package, problems first. */
export function buildShipments(orders: VendorOrder[], containers: ContainerRecord[]): Shipment[] {
  const all: Shipment[] = containers.map(containerShipment)
  for (const o of orders) o.packages.forEach((p, i) => all.push(packageShipment(o, p, i)))
  return all.sort((a, b) => GROUP_RANK[a.group] - GROUP_RANK[b.group])
}

/** USA shows packages only; World and Thailand show containers only. */
export function inView(s: Shipment, view: MapView): boolean {
  return (view === 'us') === (s.kind === 'package')
}

export function filterShipments(list: Shipment[], view: MapView, filter: ShipFilter, query: string): Shipment[] {
  const q = query.trim().toLowerCase()
  return list.filter((s) => {
    if (!inView(s, view)) return false
    if (filter !== 'all' && s.group !== filter) return false
    return !q || [s.id, s.what, s.fromCity, s.toCity, s.status].join(' ').toLowerCase().includes(q)
  })
}

/** The map marker that stands for a shipment in this view, or empty when it has none (for example, received packages). */
export function markerIdFor(s: Shipment, view: MapView): string {
  return view === 'th' ? s.mapThId : s.mapId
}

/** The shipment a map marker stands for. One marker can stand for several packages; the first one is used. */
export function shipmentForMarker(list: Shipment[], markerId: string): Shipment | undefined {
  return list.find((s) => s.mapId === markerId || s.mapThId === markerId)
}

// ---------- journey bars ----------

export type LegState = 'done' | 'now' | 'todo'
export interface Leg {
  icon: IconName
  label: string
  /** How much of this step's bar is filled, as a percentage string. */
  width: string
  state: LegState
  tone: MarkTone
}
export interface Bar { legs: Leg[]; columns: 3 | 4; aria: string }

type LegDef = readonly [IconName, string]
const US_LEGS: LegDef[] = [['receipt', 'To ship'], ['truck', 'In transit'], ['box', 'Delivered'], ['warehouse', 'At forwarder']]
const WORLD_LEGS: LegDef[] = [['truck', 'USA'], ['ship', 'Ocean'], ['home', 'Thailand']]
const TH_LEGS: LegDef[] = [['ship', 'Arriving'], ['shield', 'Customs'], ['truck', 'Delivery'], ['home', 'Installed']]

/** For a package: [step, share of that step done]. null = use the tracked share of the trip. */
const US_POSITION: Record<PackageState, readonly [number, number | null]> = {
  ordered: [0, 0.15], confirmed: [0, 0.45], label: [1, 0.04], appt: [1, 0.04], transit: [1, null], scheduled: [1, null], delivered: [2, 0.5], received: [3, 1],
}

function legBar(defs: LegDef[], index: number, progress: number, tone: MarkTone): Leg[] {
  return defs.map(([icon, label], i) => {
    const state: LegState = i === index ? 'now' : i < index ? 'done' : 'todo'
    const width = i < index ? 100 : i === index ? Math.round(progress * 100) : 0
    return { icon, label, width: `${width}%`, state, tone: state === 'now' ? tone : 'ok' }
  })
}

/** The same journey is drawn differently depending on how far the map is zoomed out. */
export function barFor(s: Shipment, view: MapView): Bar {
  const tone: MarkTone = s.group === 'arrived' ? 'ok' : s.tone
  if (view === 'us' && s.kind === 'package' && s.state) {
    const [step, share] = US_POSITION[s.state]
    return { legs: legBar(US_LEGS, step, share ?? s.progress, tone), columns: 4, aria: `Step ${step + 1} of 4, ${US_LEGS[step][1]}` }
  }
  if (view === 'th' && s.kind === 'container') {
    return { legs: legBar(TH_LEGS, 0, s.progress, tone), columns: 4, aria: `Thailand step 1 of 4, arriving, ${Math.round(s.progress * 100)}% of the sea trip done` }
  }
  return {
    legs: legBar(WORLD_LEGS, s.legIndex, s.progress, tone), columns: 3,
    aria: `Leg ${s.legIndex + 1} of 3, ${WORLD_LEGS[s.legIndex][1]}, ${Math.round(s.progress * 100)}% done`,
  }
}

// ---------- list cards and groups ----------

export interface Card {
  id: string
  status: string
  chip: Tone
  what: string
  picture: PictureName
  etaText: string
  etaLabel: string
  duration: string
  legs: Leg[]
  columns: 3 | 4
  legAria: string
  legText: string
  quote: string
  project: string
  arrived: boolean
  problem: boolean
  /** Which section of the World view it belongs to: 0 waiting in Portland, 1 on the ocean, 2 in Thailand. */
  worldSection: number
  real: boolean
  /** What the card is called, and the line under it (real orders); demo cards use their id. */
  title: string
  subtitle?: string
  photo?: string
  /** Photos of every item in it (real orders), for the collage. */
  photos: string[]
}

export function cardOf(s: Shipment, view: MapView, today: string): Card {
  const bar = barFor(s, view)
  return {
    id: s.id, status: s.status, chip: s.chip, what: s.what, picture: s.picture, etaText: s.etaText, etaLabel: s.etaLabel,
    duration: s.group === 'arrived' ? '' : daysTo(s.etaDate, today),
    legs: bar.legs, columns: bar.columns, legAria: bar.aria, legText: view === 'th' && s.thaiText ? s.thaiText : s.legText,
    quote: s.quote, project: s.project, arrived: s.group === 'arrived', problem: s.group === 'problem',
    worldSection: s.kind === 'container' ? (s.progress === 0 && s.legIndex === 1 ? 0 : s.legIndex) : 0,
    real: Boolean(s.real), title: s.title ?? s.id, subtitle: s.subtitle, photo: s.photo, photos: s.items.map((i) => i.photo).filter((p): p is string => Boolean(p)),
  }
}

export interface CardGroup {
  key: string
  title: string
  sub: string
  icon: IconName
  tone: 'gold' | 'transit' | 'medium' | 'ok'
  problems: number
  stat: string
  emptyText: string
  cards: Card[]
}

function group(partial: Partial<CardGroup> & Pick<CardGroup, 'key' | 'title' | 'cards'>): CardGroup {
  return {
    sub: '', icon: 'folder', tone: 'gold', problems: 0, stat: `${partial.cards.length} ${partial.cards.length === 1 ? 'item' : 'items'}`,
    emptyText: 'Nothing here', ...partial,
  }
}

/**
 * USA view: one section per quote number, quotes with problems first.
 * World view: where each container is. Thailand view: containers on their way in.
 */
export function groupCards(cards: Card[], view: MapView): CardGroup[] {
  if (view === 'th') {
    const defs: [string, IconName, CardGroup['tone'], string][] = [
      ['On the way to Thailand', 'ship', 'transit', 'Nothing on the way'],
      ['At port · customs', 'shield', 'medium', 'Nothing at the port yet'],
      ['Delivering to customers', 'truck', 'ok', 'No deliveries yet'],
    ]
    return defs.map(([title, icon, tone, emptyText], i) => group({ key: title, title, icon, tone, emptyText, cards: i === 0 ? cards : [] }))
  }
  if (view === 'us') {
    const byQuote = new Map<string, Card[]>()
    for (const c of cards) byQuote.set(c.quote, [...(byQuote.get(c.quote) ?? []), c])
    const groups = [...byQuote.entries()].map(([quote, items]) =>
      group({
        key: quote, title: quote, sub: items[0].project, cards: items, problems: items.filter((c) => c.problem).length,
        stat: `${items.filter((c) => c.arrived).length} of ${items.length} at forwarder`,
      }),
    )
    // your real orders first, in the order they come (late ones, then the newest), then the demo quotes with the most problems
    const real = (g: CardGroup) => (g.cards.some((c) => c.real) ? 1 : 0)
    groups.sort((a, b) => real(b) - real(a) || (real(a) ? 0 : b.problems - a.problems))
    return groups.length ? groups : [group({ key: 'none', title: 'In the USA', cards: [], emptyText: 'Nothing matches' })]
  }
  const defs: [string, IconName, CardGroup['tone'], string][] = [
    ['Waiting in Portland', 'container', 'medium', 'No container loading'],
    ['On the ocean', 'ship', 'transit', 'No container at sea'],
    ['In Thailand', 'home', 'ok', 'Nothing in Thailand yet'],
  ]
  return defs.map(([title, icon, tone, emptyText], i) => group({ key: title, title, icon, tone, emptyText, cards: cards.filter((c) => c.worldSection === i) }))
}

// ---------- the route in the detail panel ----------

export interface Stop { name: string; sub: string; date: string; state: StopState }

/** Checkpoints of a shipment's route, in order, each with its date and state. */
export function stopsFor(s: Shipment, today: string): Stop[] {
  if (s.kind === 'container') return (s.containerStops ?? []).map((c) => ({ ...c }))
  if (s.state === 'ordered' || s.state === 'confirmed') {
    const confirmed = s.state === 'confirmed'
    return [
      { name: 'Ordered', sub: `${s.fromWho}${s.vendorOrderNo ? ` · order ${s.vendorOrderNo}` : ''}`, date: s.orderDate ?? '', state: 'done' },
      {
        name: 'Confirmed by the shop',
        sub: confirmed ? s.service : s.tone === 'hi' ? s.note : 'Waiting for the confirmation email',
        date: confirmed ? s.shipDate || '' : s.tone === 'hi' ? 'Overdue' : '—',
        state: confirmed ? 'done' : s.tone === 'hi' ? 'warn' : 'now',
      },
      { name: 'Shipped', sub: 'The shipping email brings the carrier and tracking number', date: '—', state: 'todo' },
      { name: 'Delivered to Portland', sub: 'Forwarder warehouse, Portland OR', date: '—', state: 'todo' },
      { name: 'Confirmed by forwarder', sub: 'Waits for the forwarder’s email', date: '—', state: 'todo' },
    ]
  }
  const state = s.state
  const received = s.group === 'arrived'
  const delivered = state === 'delivered'
  const moving = state === 'transit' || state === 'scheduled'
  const wait = daysTo(s.etaDate, today)
  const track = s.tracking && s.tracking !== 'no tracking' ? ` · ${s.tracking}` : ''
  return [
    { name: 'Ordered', sub: `${s.fromWho} · ${s.vendorOrderNo ?? ''}`, date: s.orderDate ?? '', state: 'done' },
    {
      name: 'Shipped',
      sub: state === 'label' ? 'Label created, no carrier scans yet' : state === 'appt' ? 'Freight carrier waiting for an appointment' : `${s.carrier}${track}`,
      date: s.shipDate || '—', state: state === 'label' || state === 'appt' ? 'check' : 'done',
    },
    {
      name: 'Delivered to Portland',
      sub: received || delivered ? 'Forwarder warehouse, Portland OR' : moving ? `Expected${wait ? ` in ${wait}` : ''}` : 'Not on the way yet',
      date: received || delivered || moving ? s.etaText : '—', state: received || delivered ? 'done' : moving ? 'now' : 'todo',
    },
    {
      name: 'Confirmed by forwarder',
      sub: received ? 'Received in good condition' : delivered ? 'No confirmation after 7 days' : 'Waits for the forwarder’s email',
      date: received ? s.etaText : delivered ? 'Overdue' : '—', state: received ? 'done' : delivered ? 'warn' : 'todo',
    },
  ]
}

/** Newest first, like a parcel tracker: what has happened (latest on top), then what is still to come. */
export function splitStops(stops: Stop[]): { history: Stop[]; upcoming: Stop[] } {
  const history = stops.filter((s) => s.state !== 'todo').reverse()
  const upcoming = stops.filter((s) => s.state === 'todo')
  return { history, upcoming }
}

export interface Estimate { tag: string; tone: MarkTone }

export function estimateFor(s: Shipment): Estimate {
  if (s.group === 'arrived') return { tag: 'Arrived', tone: 'ok' }
  if (s.tone === 'hi') return { tag: 'Problem', tone: 'hi' }
  if (s.tone === 'me') return { tag: 'Check', tone: 'me' }
  return { tag: 'On time', tone: 'ok' }
}

/** Heading above the route bar in the detail panel, for example "On the way: 4 days". */
export function progressNote(s: Shipment, today: string): { label: string; value: string } {
  if (s.group === 'arrived') return { label: 'Arrived:', value: s.etaText }
  if (s.progress >= 1) return { label: 'Delivered:', value: s.etaText }
  if (s.progress > 0) return { label: 'On the way:', value: daysTo(s.etaDate, today) || s.etaText }
  return { label: 'Not moving yet', value: '' }
}

// ---------- "Where everything is" ----------

export const STAGES: { icon: IconName; label: string; sub: string }[] = [
  { icon: 'receipt', label: 'Ordered', sub: 'waiting to ship' },
  { icon: 'truck', label: 'Shipped', sub: 'on the way' },
  { icon: 'box', label: 'Delivered', sub: 'not yet confirmed' },
  { icon: 'warehouse', label: 'At forwarder', sub: 'in Portland' },
  { icon: 'container', label: 'Container', sub: 'loading' },
  { icon: 'ship', label: 'At sea', sub: 'to Bangkok' },
  { icon: 'shield', label: 'Customs', sub: 'Thailand' },
  { icon: 'home', label: 'Customer', sub: 'delivered' },
]

export interface PipeStage {
  icon: IconName
  label: string
  sub: string
  count: number
  problems: { label: string; n: number }[]
  state: 'warn' | 'here' | 'todo'
}

const capitalise = (t: string) => t.replace(/^./, (c) => c.toUpperCase())

/** How many pieces are at each of the 8 steps, and which problems sit at which step. */
export function pipeline(orders: VendorOrder[]): PipeStage[] {
  const counts = Array<number>(STAGES.length).fill(0)
  const problems = STAGES.map(() => new Map<string, number>())
  for (const o of orders) {
    for (const l of o.lines) {
      if (!l.cancelled) {
        counts[0] += l.qty - l.shipped
        counts[1] += l.shipped - l.delivered
        counts[2] += l.delivered - l.received
        counts[3] += l.received
      }
      if (l.problemStage !== undefined) {
        const key = l.cancelled ? 'Cancelled' : capitalise((l.flag ?? 'Problem').replace(/^\d+ /, ''))
        problems[l.problemStage].set(key, (problems[l.problemStage].get(key) ?? 0) + (l.problemCount ?? 1))
      }
    }
  }
  return STAGES.map((st, i) => {
    const list = [...problems[i].entries()].map(([label, n]) => ({ label, n }))
    return { ...st, count: counts[i], problems: list, state: list.length ? 'warn' : counts[i] > 0 ? 'here' : 'todo' }
  })
}

// ---------- summary tiles ----------

export interface Tile {
  icon: IconName
  tone: 'high' | 'transit' | 'gold' | 'ok'
  label: string
  sub: string
  value: string
  /** A tile that can be pressed (it opens something) and whether that something is open now. */
  onClick?: () => void
  active?: boolean
}

function livePieces(orders: VendorOrder[]): { total: number; received: number } {
  let total = 0
  let received = 0
  for (const o of orders) for (const l of o.lines) if (!l.cancelled) { total += l.qty; received += l.received }
  return { total, received }
}

/** Expected arrivals within the next 7 days that are not already late or received. */
export function arrivingThisWeek(orders: VendorOrder[], today: string): number {
  const start = dayNum(today)
  let n = 0
  for (const o of orders) {
    for (const l of o.lines) {
      if (l.cancelled || l.qty - l.received <= 0 || !l.etaDate) continue
      const d = dayNum(l.etaDate)
      if (d >= start && d <= start + 7) n++
    }
  }
  return n
}

export function summaryTiles(orders: VendorOrder[], alerts: TrackingAlert[], today: string, cutoff: string): Tile[] {
  const { total, received } = livePieces(orders)
  return [
    { icon: 'alert', tone: 'high', label: 'Need attention', sub: 'problems not yet done', value: String(alerts.filter((a) => a.severity !== 'info').length) },
    { icon: 'truck', tone: 'transit', label: 'Arriving this week', sub: 'deliveries to Portland', value: String(arrivingThisWeek(orders, today)) },
    { icon: 'container', tone: 'gold', label: 'Container cutoff', sub: 'TH-C01 · Nov 14', value: `${dayNum(cutoff) - dayNum(today)} days` },
    { icon: 'warehouse', tone: 'ok', label: 'At forwarder', sub: 'pieces received', value: `${received}/${total}` },
  ]
}
