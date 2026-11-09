import { round2 } from '../domain/money'

/**
 * The money of both sides of ARCHII: the Thai account (THB) and the US account (USD), in one book.
 * Every entry belongs to one side and is kept in that side's own currency. A transfer is one entry that both sides see:
 * Thailand sends THB, the USA receives USD, and the real exchange rate comes from the two amounts.
 * Rules only, no UI. Replaces the workbook sheets "Cash In/Outflow - TH" and "Cash In/Outflow - US".
 */

export type Side = 'th' | 'us'

/** customer = a payment from a customer, purchase = paid to a shop, shipping = freight, receiving, storage,
 *  customs = clearance, duty, import VAT, startup = money the partners put in, other = not ARCHII business. */
export type EntryKind = 'customer' | 'transfer' | 'purchase' | 'shipping' | 'customs' | 'startup' | 'other'

/** What a transfer to the USA was for. */
export type TransferPurpose = 'orders' | 'shipping' | 'startup'

export interface QuoteShare {
  /** Quote number, for example AS-2026-004 (no revision suffix). */
  no: string
  /** This quote's part of the entry, in the entry's currency, as a positive number. Leave it out when one quote takes all. */
  amount?: number
}

export interface MoneySlip {
  key: string
  name: string
  type: string
  size: number
  uploadedOn: string
}

export interface MoneyEntry {
  id: string
  /** ISO date (YYYY-MM-DD). */
  date: string
  kind: EntryKind
  /** Which account. A transfer is always Thailand to USA and is stored with side 'th'. */
  side: Side
  /** In the side's own currency (THB for Thailand, USD for the USA). Positive = money in, negative = money out. 0 for a transfer. */
  amount: number
  /** Transfers only: THB that left Thailand (without the bank fee), USD that arrived in the USA, the bank fee in THB, what it was for. */
  thbSent?: number
  usdReceived?: number
  feeThb?: number
  purpose?: TransferPurpose
  /** Who paid or was paid: the customer, the shop, the person who sent the transfer. */
  who: string
  note: string
  quotes: QuoteShare[]
  /** The shop's order number, for purchases. */
  orderNo?: string
  slip?: MoneySlip
}

/** A quote and what it is worth (THB), so the book knows what customers still owe. */
export interface QuoteRecord {
  no: string
  customer: string
  valueThb: number
}

/** One shop order and the quote it was for, from the Order Tracking sheet or from items marked ordered in To order. */
export interface OrderLink {
  orderNo: string
  /** Empty when the order has no quote number (for example Chaam House). */
  quoteNo: string
  customer: string
  shop: string
  lines: number
}

/** An expected amount that is not real money yet (THB). Kept apart from the entries. */
export interface PlannedItem {
  id: string
  label: string
  amountThb: number
}

export interface MoneyBook {
  entries: MoneyEntry[]
  /** Quotes that are not in the quote generator (the ones from the workbook). Quotes from the generator are added when shown. */
  quotes: QuoteRecord[]
  orderLinks: OrderLink[]
  planned: PlannedItem[]
  /** Quote numbers from the quote generator that are only tests: Money leaves them out. Unset until the page first sees the
   *  generator's quotes; then every quote already there is marked as a test (the user's rule: only the workbook data is real). */
  testQuotes?: string[]
  /** One-time repairs already made to this book (see repairBook), so a deleted entry does not come back. */
  repairs?: string[]
}

export const EMPTY_BOOK: MoneyBook = { entries: [], quotes: [], orderLinks: [], planned: [] }

/** Backup and import file. */
export interface MoneyFile {
  app: 'archii-money'
  version: 1
  book: MoneyBook
}

export function toMoneyFile(book: MoneyBook): string {
  const file: MoneyFile = { app: 'archii-money', version: 1, book }
  return JSON.stringify(file, null, 2)
}

export function parseMoneyFile(text: string): MoneyBook {
  const data = JSON.parse(text) as Partial<MoneyFile>
  if (data.app !== 'archii-money' || !data.book || !Array.isArray(data.book.entries)) throw new Error('This is not an ARCHII money file.')
  return withBookDefaults(data.book)
}

export function withBookDefaults(b: Partial<MoneyBook>): MoneyBook {
  return {
    entries: (b.entries ?? []).map((e) => ({ ...e, quotes: e.quotes ?? [], note: e.note ?? '', who: e.who ?? '' })),
    quotes: b.quotes ?? [],
    orderLinks: b.orderLinks ?? [],
    planned: b.planned ?? [],
    ...(b.testQuotes ? { testQuotes: b.testQuotes } : {}),
    ...(b.repairs ? { repairs: b.repairs } : {}),
  }
}

export const KIND_LABEL: Record<EntryKind, string> = {
  customer: 'Customer payment',
  transfer: 'Transfer TH → US',
  purchase: 'Shop purchase',
  shipping: 'Shipping & receiving',
  customs: 'Customs & clearance',
  startup: 'Startup money',
  other: 'Other (not ARCHII)',
}

export const PURPOSE_LABEL: Record<TransferPurpose, string> = { orders: 'For orders', shipping: 'For shipping', startup: 'Startup money' }

export const SIDE_LABEL: Record<Side, string> = { th: 'Thailand', us: 'USA' }
export const CURRENCY: Record<Side, string> = { th: 'THB', us: 'USD' }

/** "AS-2026-002-1" and " as-2026-002 " both mean quote AS-2026-002. */
export function quoteKey(no: string): string {
  const m = no.trim().toUpperCase().match(/^(AS-\d{4}-\d+)(?:-\d+)?$/)
  return m ? m[1] : no.trim()
}

/** Order numbers compare without spaces, dashes or case. */
export const orderKey = (no: string | undefined): string => (no ?? '').replace(/[^0-9a-z]/gi, '').toUpperCase()

export const isTransfer = (e: MoneyEntry): boolean => e.kind === 'transfer'

/** What leaves Thailand for a transfer: the THB sent plus the bank fee. */
export const transferCostThb = (e: MoneyEntry): number => (e.thbSent ?? 0) + (e.feeThb ?? 0)

/** THB per USD that a transfer really cost (fee included), or undefined when an amount is missing. */
export function transferRate(e: MoneyEntry): number | undefined {
  const usd = e.usdReceived ?? 0
  return usd > 0 && (e.thbSent ?? 0) > 0 ? transferCostThb(e) / usd : undefined
}

/** The amount this entry adds to (or takes from) one side, in that side's currency. */
export function amountOn(e: MoneyEntry, side: Side): number {
  if (isTransfer(e)) return side === 'th' ? -transferCostThb(e) : e.usdReceived ?? 0
  return e.side === side ? e.amount : 0
}

export interface Balances {
  thb: number
  usd: number
  /** The part of each balance that is not ARCHII business (kind 'other'). */
  otherThb: number
  otherUsd: number
}

export function balances(entries: MoneyEntry[]): Balances {
  let thb = 0, usd = 0, otherThb = 0, otherUsd = 0
  for (const e of entries) {
    thb += amountOn(e, 'th')
    usd += amountOn(e, 'us')
    if (e.kind === 'other') { if (e.side === 'th') otherThb += e.amount; else otherUsd += e.amount }
  }
  return { thb: round2(thb), usd: round2(usd), otherThb: round2(otherThb), otherUsd: round2(otherUsd) }
}

/** The average real rate over all transfers (total THB that left, fees included, / total USD that arrived). */
export function realRate(entries: MoneyEntry[]): number | undefined {
  let thb = 0, usd = 0
  for (const e of entries) {
    if (!isTransfer(e) || transferRate(e) === undefined) continue
    thb += transferCostThb(e)
    usd += e.usdReceived ?? 0
  }
  return usd > 0 ? thb / usd : undefined
}

/** The rate as people read it: 33.26. */
export const rate2 = (r: number): number => Math.round(r * 100) / 100

export interface Flow {
  customersThb: number
  sentThb: number
  receivedUsd: number
  transfers: number
  shopsUsd: number
  /** Shipping, receiving, customs, on both sides. */
  shippingThb: number
  shippingUsd: number
  startupThUsd: number
  startupUsUsd: number
  startupThb: number
}

/** The money path: customers -> Thailand -> USA -> shops, with the totals on each arrow. */
export function flow(entries: MoneyEntry[]): Flow {
  const f: Flow = { customersThb: 0, sentThb: 0, receivedUsd: 0, transfers: 0, shopsUsd: 0, shippingThb: 0, shippingUsd: 0, startupThUsd: 0, startupUsUsd: 0, startupThb: 0 }
  for (const e of entries) {
    if (isTransfer(e)) {
      f.transfers++
      f.sentThb += transferCostThb(e)
      f.receivedUsd += e.usdReceived ?? 0
      if (e.purpose === 'startup') f.startupThUsd += e.usdReceived ?? 0
    } else if (e.kind === 'customer') {
      f.customersThb += e.side === 'th' ? e.amount : 0
    } else if (e.kind === 'purchase') {
      if (e.side === 'us') f.shopsUsd -= e.amount
    } else if (e.kind === 'shipping' || e.kind === 'customs') {
      if (e.side === 'us') f.shippingUsd -= e.amount
      else f.shippingThb -= e.amount
    } else if (e.kind === 'startup') {
      if (e.side === 'us') f.startupUsUsd += e.amount
      else f.startupThb += e.amount
    }
  }
  for (const k of Object.keys(f) as (keyof Flow)[]) f[k] = round2(f[k])
  return f
}

/** This entry's part for one quote, as a positive number in the entry's currency (0 when it is not linked to it). */
export function shareFor(e: MoneyEntry, no: string): number {
  const key = quoteKey(no)
  const linked = e.quotes.filter((q) => quoteKey(q.no) === key)
  if (linked.length === 0) return 0
  const whole = Math.abs(isTransfer(e) ? e.usdReceived ?? 0 : e.amount)
  if (e.quotes.length === 1) return linked[0].amount ?? whole
  const given = linked.reduce((s, q) => s + (q.amount ?? 0), 0)
  if (given > 0) return given
  // several quotes and no amounts typed: split evenly until someone splits it (the check list asks for that)
  return whole / e.quotes.length
}

export interface QuoteMoney {
  no: string
  customer: string
  valueThb: number
  receivedThb: number
  toCollectThb: number
  /** Paid to shops in the USA for this quote. */
  shopsUsd: number
  /** Shipping, receiving and customs linked to this quote, in THB (US amounts converted at the real rate). */
  shippingThb: number
  /** Everything spent for the quote, in THB. */
  costThb: number
  /** Value minus cost so far. Only final once every item is bought and shipped. */
  marginThb: number
  marginPct: number
}

/** Per quote: what it is worth, what came in, what is still to collect, what was spent, and what is left. */
export function quoteMoney(entries: MoneyEntry[], quotes: QuoteRecord[], rate: number): QuoteMoney[] {
  return quotes.map((q) => {
    let received = 0, shopsUsd = 0, shippingThb = 0, otherCostThb = 0
    for (const e of entries) {
      const part = shareFor(e, q.no)
      if (part === 0 || isTransfer(e)) continue
      const thb = e.side === 'th' ? part : part * rate
      if (e.kind === 'customer') received += thb
      else if (e.kind === 'purchase') { if (e.side === 'us') shopsUsd += part; else otherCostThb += thb }
      else if (e.kind === 'shipping' || e.kind === 'customs') shippingThb += thb
    }
    const costThb = shopsUsd * rate + shippingThb + otherCostThb
    const margin = q.valueThb - costThb
    return {
      no: q.no,
      customer: q.customer,
      valueThb: round2(q.valueThb),
      receivedThb: round2(received),
      toCollectThb: round2(Math.max(0, q.valueThb - received)),
      shopsUsd: round2(shopsUsd),
      shippingThb: round2(shippingThb),
      costThb: round2(costThb),
      marginThb: round2(margin),
      marginPct: q.valueThb > 0 ? Math.round((margin / q.valueThb) * 1000) / 10 : 0,
    }
  })
}

/** The book's own quotes plus the quote generator's (the generator wins when a number is in both). */
export function mergeQuotes(own: QuoteRecord[], fromApp: QuoteRecord[]): QuoteRecord[] {
  const map = new Map<string, QuoteRecord>()
  for (const q of own) map.set(quoteKey(q.no), { ...q, no: quoteKey(q.no) })
  for (const q of fromApp) map.set(quoteKey(q.no), { ...q, no: quoteKey(q.no) })
  return [...map.values()].sort((a, b) => a.no.localeCompare(b.no, 'en', { numeric: true }))
}

export interface SendHint {
  /** USD still needed for items that are not bought yet. */
  neededUsd: number
  haveUsd: number
  /** How much to send (USD, rounded up to the next 100) and roughly what it costs in THB; 0 when the USA has enough. */
  sendUsd: number
  sendThb: number
}

/** Compares what the next shop orders will cost with what the US account holds. */
export function sendHint(neededUsd: number, haveUsd: number, rate: number): SendHint {
  const short = neededUsd - haveUsd
  const sendUsd = short > 0 ? Math.ceil(short / 100) * 100 : 0
  return { neededUsd: round2(neededUsd), haveUsd: round2(haveUsd), sendUsd, sendThb: round2(sendUsd * rate) }
}

/** The quote a shop order belongs to, when the order list knows exactly one. */
export function quoteForOrder(links: OrderLink[], orderNo: string | undefined): string | undefined {
  const key = orderKey(orderNo)
  if (!key) return undefined
  const quotes = new Set(links.filter((l) => orderKey(l.orderNo) === key && l.quoteNo).map((l) => quoteKey(l.quoteNo)))
  return quotes.size === 1 ? [...quotes][0] : undefined
}

/** The book's own order list plus the orders typed in To order (one link per order number and quote). */
export function mergeOrderLinks(own: OrderLink[], fromApp: OrderLink[]): OrderLink[] {
  const map = new Map<string, OrderLink>()
  for (const l of [...own, ...fromApp]) {
    const k = orderKey(l.orderNo) + '|' + quoteKey(l.quoteNo)
    if (!orderKey(l.orderNo)) continue
    const had = map.get(k)
    map.set(k, had ? { ...had, lines: had.lines + l.lines } : { ...l, quoteNo: l.quoteNo ? quoteKey(l.quoteNo) : '' })
  }
  return [...map.values()]
}

export type CheckLevel = 'high' | 'medium'

export interface Check {
  id: string
  level: CheckLevel
  text: string
  /** The entry to open when the check is pressed. */
  entryId?: string
  /** A quote whose deposit is marked paid in To order but has no customer payment here yet. */
  addDeposit?: { no: string; customer: string; amountThb: number; date: string }
}

export interface AppDeposit {
  no: string
  customer: string
  paidThb: number
  date: string
}

const fmt = (n: number, decimals = 0) => n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

/** Things to sort out, most serious first. */
export function checks(book: MoneyBook, links: OrderLink[], deposits: AppDeposit[], calculatorRate: number): Check[] {
  const out: Check[] = []
  const paidOrders = new Set<string>()
  for (const e of book.entries) {
    if (e.kind !== 'purchase') continue
    const key = orderKey(e.orderNo)
    if (key) paidOrders.add(key)
    const label = `${e.who || 'Shop'}${e.orderNo ? ' ' + e.orderNo : ''}`
    if (e.quotes.length === 0) out.push({ id: 'noquote:' + e.id, level: 'high', text: `${label}: which quote is it for?`, entryId: e.id })
    else if (e.quotes.length > 1 && e.quotes.every((q) => q.amount === undefined)) {
      out.push({ id: 'split:' + e.id, level: 'medium', text: `${label} is for ${e.quotes.map((q) => q.no).join(' and ')}: split the amount`, entryId: e.id })
    }
    if (key && !links.some((l) => orderKey(l.orderNo) === key)) {
      out.push({ id: 'unknown:' + e.id, level: 'medium', text: `${label}: order not found in the order list`, entryId: e.id })
    }
  }
  // shop orders with no payment
  const seen = new Set<string>()
  for (const l of links) {
    const key = orderKey(l.orderNo)
    if (!key || seen.has(key) || paidOrders.has(key)) continue
    seen.add(key)
    const forWho = l.quoteNo || l.customer
    out.push({ id: 'unpaid:' + key, level: 'high', text: `${l.shop} order ${l.orderNo}${forWho ? ' (' + forWho + ')' : ''}: payment not recorded` })
  }
  for (const e of book.entries) {
    if (e.kind === 'customer' && e.quotes.length === 0) out.push({ id: 'cust:' + e.id, level: 'high', text: `Payment from ${e.who || 'a customer'}: which quote?`, entryId: e.id })
  }
  for (const d of deposits) {
    if (d.paidThb <= 0) continue
    const got = book.entries.some((e) => e.kind === 'customer' && shareFor(e, d.no) > 0)
    if (!got) out.push({ id: 'deposit:' + d.no, level: 'medium', text: `${d.no}: deposit ${fmt(d.paidThb)} THB marked paid in To order, not in Money`, addDeposit: { no: d.no, customer: d.customer, amountThb: d.paidThb, date: d.date } })
  }
  const rate = realRate(book.entries)
  if (rate !== undefined && calculatorRate > 0 && rate > calculatorRate * 1.01) {
    out.push({ id: 'rate', level: 'medium', text: `Calculator uses ${fmt(calculatorRate, 2)}, real rate is ${fmt(rate2(rate), 2)}: quotes price US goods too cheap` })
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'high' ? -1 : 1))
}

export type SideView = 'both' | Side

/** The side an entry is seen from in a view (a transfer in the Both view counts from Thailand). */
const side = (view: SideView, e: MoneyEntry): Side => (view === 'both' ? e.side : view)

/** The entries one side sees: its own plus every transfer. Newest first. */
export function entriesFor(entries: MoneyEntry[], view: SideView): MoneyEntry[] {
  const list = view === 'both' ? entries : entries.filter((e) => isTransfer(e) || e.side === view)
  // newest first; on the same day the money out is above the money in, matching the running balance
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || amountOn(a, side(view, a)) - amountOn(b, side(view, b)) || b.id.localeCompare(a.id))
}

export function searchEntries(entries: MoneyEntry[], query: string): MoneyEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return entries
  return entries.filter((e) =>
    [e.who, e.note, e.orderNo ?? '', KIND_LABEL[e.kind], ...e.quotes.map((s) => s.no)].some((t) => t.toLowerCase().includes(q)),
  )
}

/** The running balance of one side after each entry, oldest to newest, keyed by entry id. */
export function runningBalances(entries: MoneyEntry[], side: Side): Map<string, number> {
  // on the same day, money in comes before money out, so a balance does not dip below zero for a moment
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || amountOn(b, side) - amountOn(a, side) || a.id.localeCompare(b.id))
  const out = new Map<string, number>()
  let sum = 0
  for (const e of sorted) {
    const a = amountOn(e, side)
    if (a === 0 && !(isTransfer(e) || e.side === side)) continue
    sum += a
    out.set(e.id, round2(sum))
  }
  return out
}

/** Planned items plus what customers still owe: where the money should end up. */
export function outlook(toCollectThb: number, planned: PlannedItem[]): number {
  return round2(toCollectThb + planned.reduce((s, p) => s + p.amountThb, 0))
}

/** Startup money of one partner on one account, in that account's currency: put in from their own pocket, paid back, still owed. */
export interface PartnerMoney {
  who: string
  side: Side
  putIn: number
  paidBack: number
  owed: number
}

/** The partners' startup money: 'startup' entries, money in = put in, money out = paid back. Grouped by who and account. */
export function partners(entries: MoneyEntry[]): PartnerMoney[] {
  const map = new Map<string, PartnerMoney>()
  for (const e of entries) {
    if (e.kind !== 'startup') continue
    const who = e.who.trim() || 'Partner'
    const k = e.side + '|' + who
    const p = map.get(k) ?? { who, side: e.side, putIn: 0, paidBack: 0, owed: 0 }
    if (e.amount > 0) p.putIn += e.amount
    else p.paidBack -= e.amount
    map.set(k, p)
  }
  return [...map.values()].map((p) => ({ ...p, putIn: round2(p.putIn), paidBack: round2(p.paidBack), owed: round2(p.putIn - p.paidBack) }))
}

/** Where the money ends up once every customer has paid and every bill is paid, all in THB (USD at `rate`). */
export interface RoundEnd {
  /** ARCHII money in both banks now (money that is not ARCHII business left out). */
  cashThb: number
  toCollectThb: number
  /** The planned lines: bills still to pay (minus) and other money still coming (plus). */
  plannedThb: number
  endThb: number
  /** Startup money still to give back to the partners. */
  owedThb: number
  profitThb: number
  salesThb: number
  profitPct: number
  /** What could be paid back to the partners today without leaving too little for the bills: cash now minus bills still to pay. */
  freeNowThb: number
}

export function roundEnd(entries: MoneyEntry[], planned: PlannedItem[], toCollectThb: number, salesThb: number, rate: number): RoundEnd {
  const b = balances(entries)
  const cash = b.thb - b.otherThb + (b.usd - b.otherUsd) * rate
  const plannedThb = planned.reduce((s, p) => s + p.amountThb, 0)
  const bills = planned.reduce((s, p) => s + Math.min(0, p.amountThb), 0)
  const owed = partners(entries).reduce((s, p) => s + Math.max(0, p.owed) * (p.side === 'th' ? 1 : rate), 0)
  const end = cash + toCollectThb + plannedThb
  const profit = end - owed
  return {
    cashThb: round2(cash),
    toCollectThb: round2(toCollectThb),
    plannedThb: round2(plannedThb),
    endThb: round2(end),
    owedThb: round2(owed),
    profitThb: round2(profit),
    salesThb: round2(salesThb),
    profitPct: salesThb > 0 ? Math.round((profit / salesThb) * 1000) / 10 : 0,
    freeNowThb: round2(Math.max(0, Math.min(cash + bills, owed))),
  }
}

/**
 * One-time repairs to a book that came from the workbook, each made once (kept in `repairs`):
 * - startup-th: a startup transfer to the USA was the partner's own money, but the Thai sheet never shows it coming in.
 *   Add it as startup money put into Thailand on the same day, so Thailand does not look short by that amount.
 * - shipping-plan: the workbook's planned line "US left after shipping cost +฿120,000" becomes the bill it stands for:
 *   sea shipping to Thailand ≈ ฿215,500 (the US money now, ≈ ฿335,500, minus the ฿120,000 left).
 * - rh-005: the RH payment of $17,119 on Aug 31 (RH's payment reference H03575529128807) is order 27507604 for AS-2026-005
 *   (the user, 2026-11-08). The reference moves to the note.
 * - th-team: the Thai partner's startup money (added by startup-th) is shown as "TH team", like "US team" (the user, 2026-11-08).
 */
export function repairBook(book: MoneyBook): { book: MoneyBook; notes: string[] } {
  const done = new Set(book.repairs ?? [])
  const notes: string[] = []
  let entries = book.entries
  let planned = book.planned
  if (!done.has('startup-th')) {
    done.add('startup-th')
    const hasThStartup = entries.some((e) => e.kind === 'startup' && e.side === 'th' && e.amount > 0)
    const sent = entries.filter((e) => isTransfer(e) && e.purpose === 'startup')
    if (!hasThStartup && sent.length > 0) {
      entries = [...entries, ...sent.map((t): MoneyEntry => ({
        id: t.id + '-in', date: t.date, kind: 'startup', side: 'th', amount: transferCostThb(t), who: t.who,
        note: 'Own money put in to start ARCHII, sent on to the USA', quotes: [],
      }))]
      notes.push(`Added the startup money put into Thailand (${sent.map((t) => fmt(transferCostThb(t)) + ' THB').join(', ')}): the Thai sheet did not show it coming in.`)
    }
  }
  if (!done.has('shipping-plan')) {
    done.add('shipping-plan')
    const i = planned.findIndex((p) => p.id === 'wb-plan-1' && p.amountThb === 120000)
    if (i >= 0) {
      planned = planned.map((p, j) => (j === i ? { ...p, label: 'Sea shipping US → Thailand (estimate)', amountThb: -215500 } : p))
      notes.push('The planned line "US left after shipping +120,000" is now the shipping bill itself (−215,500 THB).')
    }
  }
  if (!done.has('rh-005')) {
    done.add('rh-005')
    const ref = 'H03575529128807'
    if (entries.some((e) => e.kind === 'purchase' && orderKey(e.orderNo) === ref)) {
      entries = entries.map((e) => (e.kind === 'purchase' && orderKey(e.orderNo) === ref
        ? { ...e, orderNo: '27507604', quotes: e.quotes.length ? e.quotes : [{ no: 'AS-2026-005' }], note: [e.note, 'RH ref ' + ref].filter(Boolean).join(' · ') }
        : e))
      notes.push('RH $17,119 (Aug 31) is now order 27507604 for AS-2026-005.')
    }
  }
  if (!done.has('th-team')) {
    done.add('th-team')
    const sentIds = new Set(entries.filter((e) => isTransfer(e) && e.purpose === 'startup').map((e) => e.id + '-in'))
    if (entries.some((e) => sentIds.has(e.id) && e.who !== 'TH team')) {
      entries = entries.map((e) => (sentIds.has(e.id) ? { ...e, who: 'TH team' } : e))
      notes.push('The Thai partner startup money is now under "TH team".')
    }
  }
  return { book: { ...book, entries, planned, repairs: [...done] }, notes }
}
