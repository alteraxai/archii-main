import { calculateTotals } from '../domain/calculate'
import { round2 } from '../domain/money'
import { depositInfo, type DepositInfo } from '../domain/status'
import type { DepositReceipt, Quote, QuoteItem, QuoteStatus, SignedCopy } from '../domain/types'

/**
 * The link between Quotes and ordering: which quotes are waiting for a signed copy, for the deposit, or are ready to be
 * ordered from the shops, and the items to buy. Only what is needed to place the order is kept here: no prices, costs or profit.
 */

export interface ToOrderItem {
  id: string
  name: string
  brand: string
  spec: string
  finish: string
  quantity: number
  imageDataUrl?: string
  /** The product page the item was captured from; the Buy button opens it. */
  sourceUrl?: string
  /** The choices to make on the shop's page (Fabric, Finish, Size ...). */
  options?: { label: string; value: string }[]
  /** The shop's price in USD when the product was captured, for a quick comparison on the shop page, and the day it was read. */
  quotedUsd?: number
  pricedOn?: string
  /** The shop's regular (before sale) price, when the page showed one. */
  regularUsd?: number
  orderedOn?: string
  orderedAt?: string
  vendorOrderNo?: string
  confirmedOn?: string
  confirmedBy?: 'manual' | 'email'
}

/** sign = waiting for the signed copy, deposit = signed but the deposit is not in, ready = items can be ordered, done = everything ordered. */
export type OrderStage = 'sign' | 'deposit' | 'ready' | 'done'

export interface OrderCase {
  /** The quote version the items come from. */
  quoteId: string
  number: string
  customer: string
  revision: number
  /** Set when a newer revision is being worked on, so the accepted version is still what gets ordered. */
  revisionInProgress?: number
  stage: OrderStage
  /** The status of the quote version the items come from (a Draft or Sent one is still waiting for its signed copy). */
  status: QuoteStatus
  signed?: SignedCopy
  /** The day the quote was made (a fallback for the price date of items captured before dates were saved). */
  madeOn: string
  /** The date printed on the quote (ISO), shown in the list of quotes. */
  issueDate: string
  deposit: DepositInfo
  /** The deposit percentage on the quote, and what the whole quote comes to (THB), for the quick amount buttons. */
  depositPercent: number
  netTotal: number
  pending: ToOrderItem[]
  ordered: ToOrderItem[]
}

/** What Today needs: the cases whose items can be ordered. */
export type ToOrderProject = OrderCase

const toItem = (i: QuoteItem): ToOrderItem => ({
  id: i.id, name: i.name.trim() || 'Unnamed item', brand: i.brand.trim(), spec: i.spec.trim(), finish: i.finish.trim(), quantity: i.quantity,
  imageDataUrl: i.imageDataUrl, sourceUrl: i.sourceUrl?.trim() || undefined, options: i.options, quotedUsd: i.pricing?.retailUsd || undefined, pricedOn: i.pricedOn, regularUsd: i.regularUsd,
  orderedOn: i.orderedOn, orderedAt: i.orderedAt, vendorOrderNo: i.vendorOrderNo, confirmedOn: i.confirmedOn, confirmedBy: i.confirmedBy,
})

/** A quote row with something in it: a name, a brand, a link, a photo or a price. */
const hasContent = (i: QuoteItem): boolean =>
  Boolean(i.name.trim() || i.brand.trim() || i.sourceUrl?.trim() || i.imageDataUrl || i.unitPrice > 0)

/**
 * Per quote number, the version that is being worked on:
 * - the newest revision, when it is Accepted, Sent or Draft (the last two are waiting for their signed copy; the status is
 *   set by hand, so a quote that was signed without ever being marked Sent must still be findable);
 * - otherwise, while a newer revision is still a Draft or Sent, the newest earlier version that was accepted;
 * - nothing when the newest revision is Rejected, Revised-away or Closed, or it has no products yet.
 * The stage then follows the signed copy and the deposit.
 */
export function orderCases(quotes: Quote[]): OrderCase[] {
  const byNumber = new Map<string, Quote[]>()
  for (const q of quotes) {
    const n = q.quoteNumber.trim()
    if (n) byNumber.set(n, [...(byNumber.get(n) ?? []), q])
  }
  const out: OrderCase[] = []
  for (const [number, versions] of byNumber) {
    const sorted = [...versions].sort((a, b) => b.revision - a.revision)
    const newest = sorted[0]
    if (newest.closed) continue
    let source: Quote | undefined
    if (newest.status === 'accepted') source = newest
    else if (newest.status === 'draft' || newest.status === 'sent') {
      source = sorted.slice(1).find((v) => v.acceptedOn !== '' && v.status === 'revised')
      if (!source) source = newest
    }
    if (!source) continue
    // every row of the quote that has anything in it is ordered; only completely empty rows are left out
    const items = source.items.filter(hasContent).map(toItem)
    if (items.length === 0) continue
    // the deposit is received once for the order, so the newest version's figure counts
    const deposit = depositInfo({ ...source, depositPaid: newest.depositPaid })
    const depositIn = deposit.state === 'none' || deposit.state === 'paid'
    const pending = items.filter((i) => !i.orderedOn)
    const stage: OrderStage = !source.signedCopy ? 'sign' : !depositIn ? 'deposit' : pending.length > 0 ? 'ready' : 'done'
    out.push({
      quoteId: source.id,
      number,
      customer: source.client.name.trim() || 'No client',
      revision: source.revision,
      revisionInProgress: source === newest ? undefined : newest.revision,
      stage,
      status: source.status,
      signed: source.signedCopy,
      madeOn: source.createdAt.slice(0, 10),
      issueDate: source.issueDate || source.createdAt.slice(0, 10),
      deposit,
      depositPercent: source.depositPercent,
      netTotal: calculateTotals(source).netTotal,
      pending,
      ordered: items.filter((i) => i.orderedOn),
    })
  }
  return out.sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }))
}

/** The cases whose items can be ordered (or already were), for the Today tile. */
export const toOrderProjects = (quotes: Quote[]): OrderCase[] => orderCases(quotes).filter((c) => c.stage === 'ready' || c.stage === 'done')

/** How many item lines still have to be ordered, and in how many quotes. */
export function toOrderCounts(projects: OrderCase[]): { items: number; quotes: number } {
  const open = projects.filter((p) => p.stage === 'ready' && p.pending.length > 0)
  return { items: open.reduce((n, p) => n + p.pending.length, 0), quotes: open.length }
}

const STAGE_RANK: Record<OrderStage, number> = { ready: 0, deposit: 1, sign: 2, done: 3 }

/** The list on the To order page: quotes ready to order first, then those waiting for the deposit, then the signed copy. */
export const sortForPicker = (cases: OrderCase[]): OrderCase[] =>
  [...cases].sort((a, b) => STAGE_RANK[a.stage] - STAGE_RANK[b.stage] || a.number.localeCompare(b.number, 'en', { numeric: true }))

/** The quotes whose number, customer or one of whose items matches the search (all of them for an empty search). */
export function searchCases(cases: OrderCase[], query: string): OrderCase[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return cases
  return cases.filter((c) => {
    const text = [c.number, c.customer, ...[...c.pending, ...c.ordered].map((i) => `${i.name} ${i.brand}`)].join(' ').toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

/** The list split in two: quotes still being worked on (signing, deposit, ordering) and quotes with everything ordered, newest first. */
export function splitDone(cases: OrderCase[]): { open: OrderCase[]; done: OrderCase[] } {
  return {
    open: cases.filter((c) => c.stage !== 'done'),
    done: cases.filter((c) => c.stage === 'done').sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.number.localeCompare(a.number, 'en', { numeric: true })),
  }
}

export const STAGE_LABEL: Record<OrderStage, string> = {
  sign: 'Needs signed copy',
  deposit: 'Needs deposit',
  ready: 'Ready to order',
  done: 'All ordered',
}

/**
 * The quote number written in a file name ("ARCHII Quotation AS-2026-103 (2).pdf" -> "AS-2026-103"), when it is not the
 * quote it was uploaded to. Catches the easy mistake of uploading another customer's signed copy.
 */
export function otherQuoteInFileName(fileName: string, quoteNumber: string): string | undefined {
  const found = /AS-\d{4}-\d{2,4}/i.exec(fileName)?.[0]?.toUpperCase()
  return found && found !== quoteNumber.trim().toUpperCase() ? found : undefined
}

/** The quote with a signed copy recorded. Uploading it also marks the quote Accepted (still changeable by hand). */
export function withSignedCopy(quote: Quote, signed: SignedCopy): Quote {
  const accept = quote.status === 'draft' || quote.status === 'sent'
  return { ...quote, signedCopy: signed, status: accept ? 'accepted' : quote.status, acceptedOn: quote.acceptedOn || signed.uploadedOn }
}

export const withoutSignedCopy = (quote: Quote): Quote => ({ ...quote, signedCopy: undefined })

/** The quote with the deposit slip attached, or taken off (undefined). Optional: the deposit counts without one. */
export const withDepositReceipt = (quote: Quote, receipt: DepositReceipt | undefined): Quote => ({ ...quote, depositReceipt: receipt })

/** A quick button for the deposit step: what it is called and the amount it fills in. */
export interface QuickAmount {
  key: string
  label: string
  amount: number
}

/** The usual amounts to press instead of typing: the deposit (for example 50%), what is left of it, and the whole quote. */
export function quickAmounts(c: Pick<OrderCase, 'deposit' | 'depositPercent' | 'netTotal'>): QuickAmount[] {
  const out: QuickAmount[] = []
  const pct = Number.isInteger(c.depositPercent) ? String(c.depositPercent) : c.depositPercent.toFixed(1)
  if (c.deposit.required > 0) out.push({ key: 'deposit', label: `${pct}%`, amount: c.deposit.required })
  if (c.deposit.state === 'partial') out.push({ key: 'rest', label: 'Rest of deposit', amount: c.deposit.shortfall })
  if (c.netTotal > 0 && round2(c.netTotal) !== round2(c.deposit.required)) out.push({ key: 'full', label: '100%', amount: c.netTotal })
  return out
}

/** The quote with the deposit received (an amount and the day). */
export function withDepositPaid(quote: Quote, amount: number, date: string): Quote {
  const paid = Math.max(0, amount)
  return { ...quote, depositPaid: paid, depositPaidDate: paid > 0 ? date : '' }
}

/**
 * The quote with one item marked ordered (on a date, with the shop's order number if known) or put back to be ordered.
 * `at` is the moment it happened (ISO date and time), so the newest order comes first on Today.
 */
export function setOrdered(quote: Quote, itemId: string, ordered: boolean, onDate: string, vendorOrderNo?: string, at = new Date().toISOString()): Quote {
  return {
    ...quote,
    items: quote.items.map((i) =>
      i.id === itemId
        ? { ...i, orderedOn: ordered ? onDate : undefined, orderedAt: ordered ? at : undefined, vendorOrderNo: ordered ? vendorOrderNo?.trim() || undefined : undefined }
        : i,
    ),
  }
}

/** The quote with these items marked as confirmed by the shop (by hand now; by the shop's email once Gmail is connected), or not. */
export function setConfirmed(quote: Quote, itemIds: string[], confirmed: boolean, onDate: string, by: 'manual' | 'email' = 'manual'): Quote {
  const ids = new Set(itemIds)
  return {
    ...quote,
    items: quote.items.map((i) => (ids.has(i.id) ? { ...i, confirmedOn: confirmed ? onDate : undefined, confirmedBy: confirmed ? by : undefined } : i)),
  }
}

/**
 * The address the Buy button opens: the saved product page with the item's id after the #. The part after # is never sent
 * to the shop, and the browser extension uses it to show what to choose (see extension/panel.js).
 */
export function buyLink(item: ToOrderItem): string | undefined {
  if (!item.sourceUrl) return undefined
  const base = item.sourceUrl.split('#')[0]
  return `${base}#archii=${item.id}`
}

/** What the browser extension shows on the shop page for one item. No customer name, no THB prices. */
export interface OrderSession {
  id: string
  quoteId: string
  number: string
  name: string
  brand: string
  quantity: number
  /** One entry per choice: "Fabric", "Dusty Blush". Older items with no saved choices get theirs from the finish and size text. */
  options: { label: string; value: string }[]
  /** The shop price when quoted (USD), the day it was read (ISO date) or, when that was not saved, the day the quote was made. */
  quotedUsd?: number
  regularUsd?: number
  pricedOn?: string
  madeOn?: string
  /** A small picture of the item (a data URL), added by the page just before it is sent. */
  thumb?: string
}

/** The choices to show for an item: the saved ones, or the old finish and size text split into lines. */
export function optionsOf(item: Pick<ToOrderItem, 'options' | 'finish' | 'spec'>): { label: string; value: string }[] {
  if (item.options?.length) return item.options
  const out: { label: string; value: string }[] = []
  if (item.finish) for (const part of item.finish.split(' / ')) if (part.trim()) out.push({ label: 'Finish', value: part.trim() })
  if (item.spec) out.push({ label: 'Size', value: item.spec })
  return out
}

/** The items that can be bought now, as the extension needs them. */
export function sessionsFor(cases: OrderCase[]): OrderSession[] {
  return cases
    .filter((c) => c.stage === 'ready')
    .flatMap((c) =>
      c.pending.map((i) => ({
        id: i.id, quoteId: c.quoteId, number: c.number, name: i.name, brand: i.brand, quantity: i.quantity, options: optionsOf(i), quotedUsd: i.quotedUsd, regularUsd: i.regularUsd, pricedOn: i.pricedOn, madeOn: c.madeOn,
      })),
    )
}
