import type { IconName } from './Icon'

export type RouteId = 'today' | 'toorder' | 'money' | 'alerts' | 'calendar' | 'orders' | 'quotes' | 'review' | 'projects' | 'sources' | 'settings'

export interface RouteDef {
  id: RouteId
  label: string
  /** The heading in the top bar, when it differs from the label on the side rail. */
  title?: string
  icon: IconName
  /** One line shown on pages that are not built yet. */
  blurb: string
  /** True while the page shows invented demo data; the top bar then says so. */
  demo?: boolean
}

export const ROUTES: RouteDef[] = [
  { id: 'today', label: 'Today', title: 'ARCHII Dashboard', icon: 'home', blurb: 'The tracking list, live map and the shipments that need you.', demo: true },
  { id: 'quotes', label: 'Quotation generator', icon: 'doc', blurb: 'Create and download quotations.' },
  { id: 'toorder', label: 'To order', icon: 'box', blurb: 'Upload the signed quote, mark the deposit paid, then order each item from its shop.' },
  { id: 'money', label: 'Money', icon: 'coin', blurb: 'Both accounts, Thailand (THB) and USA (USD): customer payments, transfers, shop purchases.' },
  { id: 'alerts', label: 'Alerts', icon: 'bell', blurb: 'Problems that need action: cancelled, backordered, late or unconfirmed items.' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar', blurb: 'Arrivals, container cutoff and sailing dates, as a month view and a timeline.' },
  { id: 'orders', label: 'Orders', icon: 'list', blurb: 'Every vendor order with its items and packages.' },
  { id: 'review', label: 'Review', icon: 'inbox', blurb: 'Vendor emails the system was not sure about, for you to confirm.' },
  { id: 'projects', label: 'Projects', icon: 'folder', blurb: 'One card per quote: progress, items and open problems.' },
  { id: 'sources', label: 'Sources', icon: 'plug', blurb: 'Gmail, vendor email readers and carrier tracking, with honest sync status.' },
  { id: 'settings', label: 'Settings', icon: 'gear', blurb: 'Alert rules and the daily digest.' },
]

/** The app opens on Today. */
export const DEFAULT_ROUTE: RouteId = 'today'

/** Addresses look like `#/quotes`. Anything unknown opens the default page. */
export function routeFromHash(hash: string): RouteId {
  const id = hash.replace(/^#\/?/, '').split(/[/?]/)[0]
  const found = ROUTES.find((r) => r.id === id)
  return found ? found.id : DEFAULT_ROUTE
}
