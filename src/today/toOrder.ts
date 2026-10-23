import { depositInfo } from '../domain/status'
import type { Quote, QuoteItem } from '../domain/types'

/**
 * The link between Quotes and Today: which accepted quotes are ready to be ordered from the shops.
 * Only what is needed to place the order is kept here: no prices, costs or profit.
 */

export interface ToOrderItem {
  id: string
  name: string
  brand: string
  spec: string
  finish: string
  quantity: number
  imageDataUrl?: string
  orderedOn?: string
}

export interface ToOrderProject {
  /** The quote version the items come from (the one that was accepted). */
  quoteId: string
  number: string
  customer: string
  revision: number
  /** Set when a newer revision is being worked on, so the accepted version is still what gets ordered. */
  revisionInProgress?: number
  pending: ToOrderItem[]
  ordered: ToOrderItem[]
}

const toItem = (i: QuoteItem): ToOrderItem => ({
  id: i.id, name: i.name.trim(), brand: i.brand.trim(), spec: i.spec.trim(), finish: i.finish.trim(), quantity: i.quantity,
  imageDataUrl: i.imageDataUrl, orderedOn: i.orderedOn,
})

/**
 * Per quote number, the version that should be ordered from:
 * - the newest revision, when it is Accepted;
 * - otherwise, while a newer revision is still a Draft or Sent, the newest earlier version that was accepted;
 * - nothing when the newest revision is Rejected or Closed, or nothing was ever accepted.
 * It is ready once the deposit paid reaches the deposit required (or no deposit is asked).
 */
export function toOrderProjects(quotes: Quote[]): ToOrderProject[] {
  const byNumber = new Map<string, Quote[]>()
  for (const q of quotes) {
    const n = q.quoteNumber.trim()
    if (n) byNumber.set(n, [...(byNumber.get(n) ?? []), q])
  }
  const out: ToOrderProject[] = []
  for (const [number, versions] of byNumber) {
    const sorted = [...versions].sort((a, b) => b.revision - a.revision)
    const newest = sorted[0]
    if (newest.closed) continue
    let source: Quote | undefined
    if (newest.status === 'accepted') source = newest
    else if (newest.status === 'draft' || newest.status === 'sent') source = sorted.slice(1).find((v) => v.acceptedOn !== '' && v.status === 'revised')
    if (!source) continue
    // the deposit is received once for the order, so the newest version's figure counts
    const deposit = depositInfo({ ...source, depositPaid: newest.depositPaid })
    if (deposit.state === 'unpaid' || deposit.state === 'partial') continue
    const items = source.items.filter((i) => i.name.trim() !== '').map(toItem)
    if (items.length === 0) continue
    out.push({
      quoteId: source.id,
      number,
      customer: source.client.name.trim() || 'No client',
      revision: source.revision,
      revisionInProgress: source === newest ? undefined : newest.revision,
      pending: items.filter((i) => !i.orderedOn),
      ordered: items.filter((i) => i.orderedOn),
    })
  }
  return out.sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }))
}

/** How many item lines still have to be ordered, and in how many quotes. */
export function toOrderCounts(projects: ToOrderProject[]): { items: number; quotes: number } {
  const open = projects.filter((p) => p.pending.length > 0)
  return { items: open.reduce((n, p) => n + p.pending.length, 0), quotes: open.length }
}

/** The quote with one item marked ordered (on a date) or put back to be ordered. */
export function setOrdered(quote: Quote, itemId: string, ordered: boolean, onDate: string): Quote {
  return { ...quote, items: quote.items.map((i) => (i.id === itemId ? { ...i, orderedOn: ordered ? onDate : undefined } : i)) }
}
