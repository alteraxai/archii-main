/**
 * Your real orders on Today: every item marked ordered on the To order page becomes a card in the tracking list,
 * one card per shop order (items bought from the same shop under the same order number), waiting for the shop's
 * confirmation email. No email after CONFIRM_DAYS days makes it a problem. No React here.
 */
import type { Quote } from '../domain/types'
import type { PipeStage, Shipment } from './logic'
import { dayNum } from './logic'
import { dayAndTime, shortDate } from './extras'
import { orderCases, type ToOrderItem } from '../orders/orders'

/** Days to wait for a shop's confirmation email before it counts as a problem. */
export const CONFIRM_DAYS = 3

interface Bundle {
  key: string
  quoteId: string
  number: string
  customer: string
  brand: string
  orderNo?: string
  items: ToOrderItem[]
}

/**
 * Items bought from the same shop on the same day, for the same quote, are one order and one card.
 * If different order numbers were typed for that shop and day, each number is its own order; an item with no number
 * joins the order when there is exactly one number that day, otherwise it forms a "no number" order of its own.
 */
function bundles(quotes: Quote[]): Bundle[] {
  const out: Bundle[] = []
  for (const c of orderCases(quotes)) {
    const byShopDay = new Map<string, ToOrderItem[]>()
    for (const it of c.ordered) {
      const key = `${(it.brand || 'Shop').toLowerCase()}|${it.orderedOn ?? ''}`
      byShopDay.set(key, [...(byShopDay.get(key) ?? []), it])
    }
    for (const items of byShopDay.values()) {
      const brand = items[0].brand || 'Shop'
      const numbers = [...new Set(items.map((i) => i.vendorOrderNo?.trim()).filter((n): n is string => Boolean(n)))]
      const groups = new Map<string, ToOrderItem[]>()
      for (const it of items) {
        const no = it.vendorOrderNo?.trim() || (numbers.length === 1 ? numbers[0] : '')
        groups.set(no, [...(groups.get(no) ?? []), it])
      }
      for (const [no, group] of groups) {
        out.push({ key: `${c.quoteId}|${brand}|${group[0].orderedOn}|${no}`, quoteId: c.quoteId, number: c.number, customer: c.customer, brand, orderNo: no || undefined, items: group })
      }
    }
  }
  return out
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

function shipmentOf(b: Bundle, today: string, id: string): Shipment {
  const orderedOn = b.items.map((i) => i.orderedOn ?? today).sort()[0]
  // the time of the last item marked in this order, when it was kept
  const last = [...b.items].sort((x, y) => (x.orderedAt ?? x.orderedOn ?? '').localeCompare(y.orderedAt ?? y.orderedOn ?? '')).slice(-1)[0]
  const orderedText = dayAndTime(last?.orderedOn ?? orderedOn, last?.orderedAt)
  const confirmedOn = b.items.every((i) => i.confirmedOn) ? b.items.map((i) => i.confirmedOn as string).sort().slice(-1)[0] : undefined
  const byEmail = b.items.every((i) => i.confirmedBy === 'email')
  const waited = dayNum(today) - dayNum(orderedOn)
  const late = !confirmedOn && waited >= CONFIRM_DAYS
  const what = b.items.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`).join(', ')
  const photo = b.items.find((i) => i.imageDataUrl)?.imageDataUrl
  return {
    id,
    kind: 'package',
    state: confirmedOn ? 'confirmed' : 'ordered',
    status: confirmedOn ? 'Confirmed' : late ? 'No confirmation' : 'Waiting for confirmation',
    chip: confirmedOn ? 'transit' : late ? 'high' : 'medium',
    tone: confirmedOn ? 'ok' : late ? 'hi' : 'me',
    group: late ? 'problem' : 'moving',
    progress: 0,
    legIndex: 0,
    fromCity: b.brand,
    toCity: 'Portland, OR',
    what: `${what} · ${b.brand}`,
    picture: 'container',
    vehicle: 'van',
    carrier: b.brand,
    service: confirmedOn ? (byEmail ? 'Confirmed by the shop’s email' : 'Confirmed by hand') : b.orderNo ? `Order #${b.orderNo}` : 'Order no. not added',
    title: `${b.brand} · ${plural(b.items.length, 'item')}`,
    subtitle: b.orderNo ? `Order #${b.orderNo}` : 'Order no. not added',
    etaText: orderedText,
    etaLabel: 'Ordered',
    note: confirmedOn ? '' : late ? `No confirmation email after ${plural(waited, 'day')}. Check with ${b.brand}.` : 'Waiting for the shop’s confirmation email',
    legText: confirmedOn ? `${b.brand} · waiting to ship` : `${b.brand} · waiting for the confirmation email`,
    thaiText: '',
    fromWho: b.brand,
    project: b.customer,
    quote: b.number,
    items: b.items.map((i) => ({ picture: 'container' as const, name: `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`, photo: i.imageDataUrl })),
    events: [
      ...(confirmedOn ? [{ date: shortDate(confirmedOn), text: byEmail ? 'Order confirmed by the shop’s email' : 'Order marked confirmed', sourceLabel: byEmail ? 'Email' : 'You', icon: 'mail' as const }] : []),
      { date: orderedText, text: `Ordered from ${b.brand}${b.orderNo ? ` · order ${b.orderNo}` : ''}`, sourceLabel: 'You', icon: 'mail' as const },
    ],
    docs: [{ icon: 'receipt', name: 'Signed quote', from: `To order page · ${b.number}` }],
    orderDate: orderedText,
    vendorOrderNo: b.orderNo,
    shipDate: confirmedOn ? shortDate(confirmedOn) : '',
    mapId: '',
    mapThId: '',
    real: true,
    photo,
    quoteId: b.quoteId,
    itemIds: b.items.map((i) => i.id),
    pieces: b.items.reduce((n, i) => n + i.quantity, 0),
    confirmedBy: confirmedOn ? (byEmail ? 'email' : 'manual') : undefined,
  }
}

/** Every real order as a Today shipment, the one ordered last first (late ones show in red wherever they are). The card title is the shop's order number when there is one. */
export function realShipments(quotes: Quote[], today: string): Shipment[] {
  const seen = new Set<string>()
  const list = bundles(quotes)
  const out = list.map((b, i) => {
    let id = b.orderNo ? `${b.orderNo}` : `${b.number}-${b.brand.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase()}-${i + 1}`
    while (seen.has(id)) id += '*'
    seen.add(id)
    return shipmentOf(b, today, id)
  })
  // the moment of the newest item in each order. Items marked before the time was kept only have the day: they count as
  // the start of that day (so anything with a time that day is newer), and between those the higher quote number is newer.
  const when = new Map(list.map((b, i) => [out[i].id, b.items.map((it) => it.orderedAt ?? it.orderedOn ?? today).sort().slice(-1)[0]]))
  return out.sort((a, b) => (when.get(b.id) ?? '').localeCompare(when.get(a.id) ?? '') || b.quote.localeCompare(a.quote, 'en', { numeric: true }))
}

/** The bottom status bar with your real orders added to its first step ("Ordered · waiting to ship"). */
export function withRealOrders(stages: PipeStage[], ships: Shipment[]): PipeStage[] {
  if (ships.length === 0) return stages
  const pieces = ships.reduce((n, s) => n + (s.pieces ?? s.items.length), 0)
  const late = ships.filter((s) => s.group === 'problem').reduce((n, s) => n + (s.pieces ?? s.items.length), 0)
  return stages.map((st, i) => {
    if (i !== 0) return st
    const problems = late > 0 ? [...st.problems, { label: 'No confirmation', n: late }] : st.problems
    return { ...st, count: st.count + pieces, problems, state: problems.length ? 'warn' : 'here' }
  })
}
