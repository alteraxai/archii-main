/** Shapes for vendor orders, packages and containers. No UI code here; the demo data and the screens both use these. */

export type PictureName =
  | 'chair' | 'table' | 'pendant' | 'sofa' | 'sofa2' | 'rug' | 'coffee' | 'bed' | 'nightstand' | 'sidetable' | 'sconce' | 'cookware' | 'container'

export type VehicleName = 'van' | 'truck' | 'ship'

/** Where a package is on its way from the vendor to the Portland forwarder. */
/** ordered = bought, waiting for the shop's confirmation email; confirmed = the shop confirmed, nothing shipped yet. */
export type PackageState = 'ordered' | 'confirmed' | 'label' | 'appt' | 'transit' | 'scheduled' | 'delivered' | 'received'

/** Where a piece of news came from. */
export type EventSource = 'mail' | 'bolt' | 'truck' | 'warehouse'
export type EventIcon = EventSource | 'ship' | 'container'

/** Colour of a status label. */
export type Tone = 'ok' | 'transit' | 'medium' | 'high'
/** Colour of a progress bar or marker: fine, needs a check, problem. */
export type MarkTone = 'ok' | 'me' | 'hi'
/** Which of the three list filters a shipment belongs to. */
export type ShipGroup = 'problem' | 'moving' | 'arrived'
/** State of one checkpoint in a shipment's route. */
export type StopState = 'done' | 'now' | 'check' | 'warn' | 'todo'

export interface OrderLine {
  name: string
  picture: PictureName
  options: string
  qty: number
  shipped: number
  delivered: number
  received: number
  backordered?: number
  cancelled?: boolean
  /** Stage (0 to 7 on the status bar) where this line's problem is counted, and how many pieces. */
  problemStage?: number
  problemCount?: number
  /** Short reason shown for a problem, for example "Backordered". */
  flag?: string
  etaText: string
  etaDate?: string
  receivedDate?: string
  /** Colour of the expected date on the calendar. */
  etaTone?: 'transit' | 'high'
}

export interface PackageRecord {
  picture: PictureName
  carrier: string
  tracking: string
  contents: string
  state: PackageState
  /** Date as shown, for example "Oct 27". */
  dateText: string
  etaDate?: string
  /** Share of the trip from the vendor to Portland that is done (0 to 1). */
  progress?: number
  /** Id of its marker on the live map. */
  mapId?: string
}

export interface OrderEvent {
  date: string
  source: EventSource
  text: string
}

export interface VendorOrder {
  /** ARCHII's own id, for example ARC-00102. The vendor's order number is kept separately. */
  id: string
  vendor: string
  vendorOrderNo: string
  project: string
  /** Quote number, for example AS-2026-102. The quote is the project. */
  quote: string
  dateText: string
  date: string
  lines: OrderLine[]
  packages: PackageRecord[]
  events: OrderEvent[]
}

export interface ContainerStop {
  name: string
  sub: string
  date: string
  state: StopState
}

export interface TimelineEvent {
  date: string
  text: string
  sourceLabel: string
  icon: EventIcon
}

export interface ContainerRecord {
  id: string
  status: string
  chip: Tone
  tone: MarkTone
  /** Share of the sea trip done (0 to 1). */
  progress: number
  etaText: string
  etaDate: string
  /** Day the container sails from Portland, while it is still loading. */
  sailDate?: string
  mapId: string
  mapThId?: string
  what: string
  carrier: string
  service: string
  project: string
  quote: string
  items: { picture: PictureName; name: string }[]
  stops: ContainerStop[]
  note?: string
  events: TimelineEvent[]
}

/** Icons used for a marker on the live map. */
export type MarkerIcon = 'truck' | 'calendar' | 'pause' | 'alert' | 'ship' | 'container' | 'warehouse'

/** One marker on the live map: where a shipment is along its route, and what to say about it. */
export interface MapMarker {
  /** Matches `mapId` / `mapThId` on the shipments it stands for. One marker can stand for several packages. */
  id: string
  view: 'us' | 'world' | 'th'
  /** USA view only: which truck route it is on. */
  route?: 'memphis' | 'naperville'
  /** How far along its route it is (0 = at the start, 1 = at the end). */
  share: number
  tone: MarkTone
  icon: MarkerIcon
  status: string
  when: string
  item: string
  /** Pixel nudge, so markers that share a spot do not hide each other or a label. */
  dx?: number
  dy?: number
}

/** The name shown next to a hub dot on the map. A dot without a name is drawn small and plain. */
export interface HubLabel {
  name?: string
  sub?: string
  /** Drawn larger. */
  big?: boolean
  /** Put the label on the left of the dot instead of the right. */
  side?: 'left'
}

export interface HubLabels {
  us: Record<'portland' | 'memphis' | 'naperville' | 'baltimore', HubLabel>
  world: Record<'portland' | 'bangkok' | 'memphis' | 'naperville' | 'baltimore', HubLabel>
  th: Record<'port' | 'bangkok' | 'thonglor' | 'huahin', HubLabel>
}

export type Severity = 'high' | 'medium' | 'info'

export interface TrackingAlert {
  id: string
  severity: Severity
  /** Two-word label, for example "Backordered". */
  label: string
  orderId: string
  item: string
  detail: string
  impact: string
  action: string
  evidence: string
}
