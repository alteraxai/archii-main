import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { newItem, newQuote } from '../data/factory'
import type { Quote, SignedCopy } from '../domain/types'
import { setConfirmed, setOrdered } from '../orders/orders'
import { DetailPanel } from './DetailPanel'
import { cardOf, groupCards, pipeline, stopsFor } from './logic'
import { CONFIRM_DAYS, realShipments, withRealOrders } from './realOrders'
import { dayAndTime } from './extras'
import { DEMO_ORDERS } from '../demo/demoTracking'

const SIGNED: SignedCopy = { name: 'signed.pdf', type: 'application/pdf', size: 1000, uploadedOn: '2026-10-01' }

function readyQuote(): Quote {
  const q = newQuote()
  q.quoteNumber = 'AS-2026-101'
  q.client.name = 'K. Bhurit'
  q.items = [
    newItem({ name: 'Lugano Sofa', brand: 'RH', quantity: 1, unitPrice: 600000 }),
    newItem({ name: 'Azore Rug', brand: 'RH', quantity: 2, unitPrice: 100000 }),
    newItem({ name: 'Frame Ottoman', brand: 'Crate & Barrel', quantity: 1, unitPrice: 44200 }),
  ]
  return { ...q, status: 'accepted', acceptedOn: '2026-10-01', depositPaid: 1_000_000, signedCopy: SIGNED }
}

describe('real orders on Today', () => {
  it('makes one card per shop and day: same shop, same day = one order', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-22') // RH, no number
    q = setOrdered(q, q.items[1].id, true, '2026-10-22') // RH, no number, same day
    q = setOrdered(q, q.items[2].id, true, '2026-10-22') // Crate & Barrel
    const ships = realShipments([q], '2026-10-23')
    expect(ships).toHaveLength(2)
    const rh = ships.find((s) => s.carrier === 'RH')!
    expect(rh).toMatchObject({ real: true, quote: 'AS-2026-101', project: 'K. Bhurit', pieces: 3, state: 'ordered', status: 'Waiting for confirmation', group: 'moving' })
    expect(rh.itemIds).toEqual([q.items[0].id, q.items[1].id])
  })

  it('gives a number typed for one item to the others from that shop and day, and keeps different numbers apart', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-22', 'RH-1001')
    q = setOrdered(q, q.items[1].id, true, '2026-10-22')
    expect(realShipments([q], '2026-10-23').filter((s) => s.carrier === 'RH').map((s) => s.id)).toEqual(['RH-1001'])
    q = setOrdered(q, q.items[1].id, true, '2026-10-22', 'RH-2002')
    expect(realShipments([q], '2026-10-23').filter((s) => s.carrier === 'RH').map((s) => s.id).sort()).toEqual(['RH-1001', 'RH-2002'])
  })

  it('keeps orders from the same shop on different days apart', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-20')
    q = setOrdered(q, q.items[1].id, true, '2026-10-22')
    expect(realShipments([q], '2026-10-23').filter((s) => s.carrier === 'RH')).toHaveLength(2)
  })

  it(`becomes a problem after ${CONFIRM_DAYS} days without the confirmation email`, () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-20', 'RH-1')
    expect(realShipments([q], '2026-10-22')[0]).toMatchObject({ group: 'moving', tone: 'me' })
    const late = realShipments([q], '2026-10-23')[0]
    expect(late).toMatchObject({ group: 'problem', tone: 'hi', status: 'No confirmation' })
    expect(late.note).toContain('3 days')
  })

  it('shows as confirmed once marked by hand or by the email, and can be taken back', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-15', 'RH-2')
    const byHand = setConfirmed(q, [q.items[0].id], true, '2026-10-16')
    expect(realShipments([byHand], '2026-10-23')[0]).toMatchObject({ state: 'confirmed', status: 'Confirmed', group: 'moving', confirmedBy: 'manual' })
    const byEmail = setConfirmed(q, [q.items[0].id], true, '2026-10-16', 'email')
    expect(realShipments([byEmail], '2026-10-23')[0]).toMatchObject({ confirmedBy: 'email', service: 'Confirmed by the shop’s email' })
    const undone = setConfirmed(byHand, [q.items[0].id], false, '2026-10-23')
    expect(realShipments([undone], '2026-10-23')[0].state).toBe('ordered')
  })

  it('draws the route with the shop confirmation as the step in progress', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-22', 'RH-3')
    const stops = stopsFor(realShipments([q], '2026-10-23')[0], '2026-10-23')
    expect(stops.map((s) => `${s.name}:${s.state}`)).toEqual(['Ordered:done', 'Confirmed by the shop:now', 'Shipped:todo', 'Delivered to Portland:todo', 'Confirmed by forwarder:todo'])
  })

  it('puts the newest order first, so Today opens on it', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-21', 'RH-OLD', '2026-10-21T09:00:00.000Z')
    q = setOrdered(q, q.items[2].id, true, '2026-10-22', 'CB-NEW', '2026-10-22T09:00:00.000Z')
    expect(realShipments([q], '2026-10-22').map((s) => s.id)).toEqual(['CB-NEW', 'RH-OLD'])
    // on the same day, the one ordered later comes first, even from a lower quote number
    let a = { ...readyQuote(), id: 'qa', quoteNumber: 'AS-2026-103' }
    let b = { ...readyQuote(), id: 'qb', quoteNumber: 'AS-2026-104' }
    a = setOrdered(a, a.items[0].id, true, '2026-10-23', 'A-1', '2026-10-23T08:00:00.000Z')
    b = setOrdered(b, b.items[0].id, true, '2026-10-23', 'B-1', '2026-10-23T15:30:00.000Z')
    const ships = realShipments([a, b], '2026-10-23')
    expect(ships.map((s) => s.id)).toEqual(['B-1', 'A-1'])
    expect(groupCards(ships.map((s) => cardOf(s, 'us', '2026-10-23')), 'us')[0].title).toBe('AS-2026-104')
    // older orders with only the day: anything with a time that day is newer, then the higher quote number
    let c = { ...readyQuote(), id: 'qc', quoteNumber: 'AS-2026-105' }
    c = { ...c, items: c.items.map((it, i) => (i === 0 ? { ...it, orderedOn: '2026-10-23', vendorOrderNo: 'C-1' } : it)) }
    expect(realShipments([a, c], '2026-10-23').map((s) => s.id)).toEqual(['A-1', 'C-1'])
    const oldA = { ...a, items: a.items.map((it) => ({ ...it, orderedAt: undefined })) }
    expect(realShipments([oldA, c], '2026-10-23').map((s) => s.id)).toEqual(['C-1', 'A-1'])
  })

  it('shows the time an order was marked in US Pacific time, when it was kept', () => {
    // 08:05 on Oct 24 in Thailand is 6:05 PM on Oct 23 in California (daylight time, UTC-7)
    const at = '2026-10-24T01:05:00.000Z'
    expect(dayAndTime('2026-10-24', at)).toBe('Oct 23 · 6:05 PM PT')
    expect(dayAndTime('2026-12-01', '2026-12-01T20:00:00.000Z')).toBe('Dec 1 · 12:00 PM PT')
    expect(dayAndTime('2026-10-23')).toBe('Oct 23')
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-24', 'RH-T', at)
    const ship = realShipments([q], '2026-10-24')[0]
    expect(ship.etaText).toBe('Oct 23 · 6:05 PM PT')
    expect(ship.orderDate).toBe('Oct 23 · 6:05 PM PT')
    expect(ship.events.at(-1)?.date).toBe('Oct 23 · 6:05 PM PT')
  })

  it('puts the real quote group first in the list, tagged as real', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-22', 'RH-4')
    const real = realShipments([q], '2026-10-23').map((s) => cardOf(s, 'us', '2026-10-23'))
    const groups = groupCards(real, 'us')
    expect(groups[0].title).toBe('AS-2026-101')
    expect(groups[0].cards[0].real).toBe(true)
  })

  it('adds the real pieces (and late ones as problems) to the first step of the bottom bar', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[1].id, true, '2026-10-15', 'RH-5') // 2 pieces, late
    const stages = withRealOrders(pipeline(DEMO_ORDERS), realShipments([q], '2026-10-23'))
    expect(stages[0].count).toBe(pipeline(DEMO_ORDERS)[0].count + 2)
    expect(stages[0].problems).toContainEqual({ label: 'No confirmation', n: 2 })
    expect(withRealOrders(pipeline([]), [])).toEqual(pipeline([]))
  })

  it('offers "Mark confirmed" in the detail panel only for real orders still waiting', () => {
    let q = readyQuote()
    q = setOrdered(q, q.items[0].id, true, '2026-10-22', 'RH-6')
    const ship = realShipments([q], '2026-10-23')[0]
    const html = renderToString(<DetailPanel ship={ship} view="us" today="2026-10-23" tab="overview" onTab={() => undefined} onConfirm={() => undefined} />)
    expect(html).toContain('Mark confirmed')
    expect(html).toContain('Real')
    const confirmed = realShipments([setConfirmed(q, [q.items[0].id], true, '2026-10-23')], '2026-10-23')[0]
    const after = renderToString(<DetailPanel ship={confirmed} view="us" today="2026-10-23" tab="overview" onTab={() => undefined} onConfirm={() => undefined} />)
    expect(after).not.toContain('Mark confirmed')
    expect(after).toContain('Undo confirmed')
  })
})
