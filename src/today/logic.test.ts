import { describe, expect, it } from 'vitest'
import { DEMO_ALERTS, DEMO_CONTAINERS, DEMO_CUTOFF, DEMO_ORDERS, DEMO_TODAY } from '../demo/demoTracking'
import { barFor, buildShipments, cardOf, dayNum, daysTo, estimateFor, filterShipments, groupCards, pipeline, splitStops, stopsFor, summaryTiles } from './logic'

const ships = buildShipments(DEMO_ORDERS, DEMO_CONTAINERS)
const byId = (id: string) => {
  const s = ships.find((x) => x.id === id)
  if (!s) throw new Error('no shipment ' + id)
  return s
}

describe('dates', () => {
  it('counts days', () => {
    expect(dayNum('2026-10-24') - dayNum('2026-10-23')).toBe(1)
    expect(daysTo('2026-10-27', DEMO_TODAY)).toBe('4 days')
    expect(daysTo('2026-10-24', DEMO_TODAY)).toBe('1 day')
    expect(daysTo('2026-10-23', DEMO_TODAY)).toBe('today')
    expect(daysTo('2026-10-16', DEMO_TODAY)).toBe('')
    expect(daysTo(undefined, DEMO_TODAY)).toBe('')
  })
})

describe('summary tiles (same numbers as the design preview)', () => {
  it('shows attention, arrivals, cutoff and received pieces', () => {
    const tiles = summaryTiles(DEMO_ORDERS, DEMO_ALERTS, DEMO_TODAY, DEMO_CUTOFF)
    expect(tiles.map((t) => t.value)).toEqual(['6', '3', '22 days', '6/22'])
  })
})

describe('where everything is', () => {
  const stages = pipeline(DEMO_ORDERS)
  it('counts pieces at each step', () => {
    expect(stages.map((s) => s.count)).toEqual([6, 9, 1, 6, 0, 0, 0, 0])
  })
  it('puts each problem at the step where it happens', () => {
    expect(stages[0].problems).toEqual(expect.arrayContaining([{ label: 'Backordered', n: 3 }, { label: 'Cancelled', n: 1 }]))
    expect(stages[1].problems.map((p) => p.label).sort()).toEqual(['Book delivery', 'No movement'])
    expect(stages[2].problems).toEqual([{ label: 'Not confirmed', n: 1 }])
    expect(stages.map((s) => s.state)).toEqual(['warn', 'warn', 'warn', 'here', 'todo', 'todo', 'todo', 'todo'])
  })
})

describe('shipments', () => {
  it('lists 10 packages and 2 containers, problems first', () => {
    expect(ships).toHaveLength(12)
    const rank = ships.map((s) => s.group)
    expect(rank.indexOf('moving')).toBeGreaterThan(rank.lastIndexOf('problem'))
    expect(rank.indexOf('arrived')).toBeGreaterThan(rank.lastIndexOf('moving'))
  })

  it('USA view shows packages only, World and Thailand show containers only', () => {
    expect(filterShipments(ships, 'us', 'all', '')).toHaveLength(10)
    expect(filterShipments(ships, 'world', 'all', '')).toHaveLength(2)
    expect(filterShipments(ships, 'th', 'all', '').every((s) => s.kind === 'container')).toBe(true)
  })

  it('filters by group and counts like the filter buttons', () => {
    const count = (f: 'problem' | 'moving' | 'arrived') => filterShipments(ships, 'us', f, '').length
    expect([count('problem'), count('moving'), count('arrived')]).toEqual([4, 4, 2])
  })

  it('searches id, contents, city and status', () => {
    expect(filterShipments(ships, 'us', 'all', 'rug').map((s) => s.id)).toEqual(['ARC-00102-P02'])
    expect(filterShipments(ships, 'us', 'all', 'memphis')).toHaveLength(6)
    expect(filterShipments(ships, 'us', 'all', 'book delivery')).toHaveLength(2)
    expect(filterShipments(ships, 'us', 'all', 'zzz')).toHaveLength(0)
  })
})

describe('journey bars', () => {
  it('draws the four US steps for a package, filling the one it is on', () => {
    const bar = barFor(byId('ARC-00101-P01'), 'us')
    expect(bar.columns).toBe(4)
    expect(bar.legs.map((l) => l.state)).toEqual(['done', 'now', 'todo', 'todo'])
    expect(bar.legs[1].width).toBe('55%')
  })

  it('shows a problem only at the step where it happens', () => {
    const rug = barFor(byId('ARC-00102-P02'), 'us')
    expect(rug.legs.map((l) => l.state)).toEqual(['done', 'done', 'now', 'todo'])
    expect(rug.legs[2].tone).toBe('hi')
    expect(rug.legs[1].tone).toBe('ok')
  })

  it('shows a received package as complete', () => {
    const bar = barFor(byId('ARC-00101-P03'), 'us')
    expect(bar.legs.map((l) => l.state)).toEqual(['done', 'done', 'done', 'now'])
    expect(bar.legs[3].width).toBe('100%')
    expect(bar.legs[3].tone).toBe('ok')
  })

  it('uses three legs (USA, Ocean, Thailand) for a container', () => {
    const bar = barFor(byId('TH-C00'), 'world')
    expect(bar.legs.map((l) => l.label)).toEqual(['USA', 'Ocean', 'Thailand'])
    expect(bar.legs.map((l) => l.state)).toEqual(['done', 'now', 'todo'])
    expect(bar.legs[1].width).toBe('56%')
  })

  it('uses the four Thailand steps in the Thailand view', () => {
    const bar = barFor(byId('TH-C00'), 'th')
    expect(bar.legs.map((l) => l.label)).toEqual(['Arriving', 'Customs', 'Delivery', 'Installed'])
  })
})

describe('list groups', () => {
  const cards = filterShipments(ships, 'us', 'all', '').map((s) => cardOf(s, 'us', DEMO_TODAY))

  it('groups packages by quote number, quotes with problems first', () => {
    const groups = groupCards(cards, 'us')
    expect(groups.map((g) => g.title)).toEqual(['AS-2026-103', 'AS-2026-102', 'AS-2026-101'])
    expect(groups.map((g) => g.problems)).toEqual([3, 1, 0])
    expect(groups[0].sub).toBe('Hua Hin Villa')
    expect(groups.map((g) => g.stat)).toEqual(['0 of 4 at forwarder', '1 of 3 at forwarder', '1 of 3 at forwarder'])
  })

  it('puts containers in the right section of the World view', () => {
    const world = filterShipments(ships, 'world', 'all', '').map((s) => cardOf(s, 'world', DEMO_TODAY))
    const groups = groupCards(world, 'world')
    expect(groups.map((g) => g.cards.map((c) => c.id))).toEqual([['TH-C01'], ['TH-C00'], []])
  })

  it('keeps a section even when nothing matches, so the page never goes blank', () => {
    expect(groupCards([], 'us')).toHaveLength(1)
    expect(groupCards([], 'world')).toHaveLength(3)
  })
})

describe('route in the detail panel', () => {
  it('puts the latest step on top and the steps still to come under Upcoming', () => {
    const chair = splitStops(stopsFor(byId('ARC-00101-P01'), DEMO_TODAY))
    expect(chair.history.map((s) => s.name)).toEqual(['Delivered to Portland', 'Shipped', 'Ordered'])
    expect(chair.upcoming.map((s) => s.name)).toEqual(['Confirmed by forwarder'])
    expect(chair.history[0].sub).toBe('Expected in 4 days')
  })

  it('keeps a problem step in the history, on top', () => {
    const rug = splitStops(stopsFor(byId('ARC-00102-P02'), DEMO_TODAY))
    expect(rug.history[0]).toMatchObject({ name: 'Confirmed by forwarder', state: 'warn', date: 'Overdue' })
    expect(rug.upcoming).toEqual([])
  })

  it('uses the container checkpoints as given', () => {
    const c = splitStops(stopsFor(byId('TH-C01'), DEMO_TODAY))
    expect(c.history.map((s) => s.name)).toEqual(['Loading in Portland'])
    expect(c.upcoming).toHaveLength(4)
  })

  it('rates a shipment', () => {
    expect(estimateFor(byId('ARC-00102-P02'))).toEqual({ tag: 'Problem', tone: 'hi' })
    expect(estimateFor(byId('ARC-00101-P01'))).toEqual({ tag: 'On time', tone: 'ok' })
    expect(estimateFor(byId('ARC-00104-P01'))).toEqual({ tag: 'Check', tone: 'me' })
    expect(estimateFor(byId('ARC-00101-P03'))).toEqual({ tag: 'Arrived', tone: 'ok' })
  })
})
