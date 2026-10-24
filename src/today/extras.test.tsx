import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEMO_HUBS, DEMO_MARKERS } from '../demo/demoMap'
import { DEMO_CONTAINERS, DEMO_CUTOFF, DEMO_ORDERS, DEMO_TODAY } from '../demo/demoTracking'
import { Chain, ExtrasMenu, ForecastBar } from './ExtrasUi'
import {
  addDaysIso, ALL_OFF, ALL_ON, DEFAULT_EXTRAS, writeExtras, chainNodes, lateDays, markerCounts, markerPressure, pressureOf, projectMarkers, readExtras,
  receivedThisMonth, shareAt, shortDate,
} from './extras'
import { buildShipments, pipeline } from './logic'
import { TodayPage } from './TodayPage'
import { MapScene } from './map/MapScene'
import mapData from './map/archii-map.json'

const ships = buildShipments(DEMO_ORDERS, DEMO_CONTAINERS)
const marker = (id: string) => DEMO_MARKERS.find((m) => m.id === id)!
const shipOf = (id: string) => ships.find((s) => s.mapId === id)

describe('which extras are on', () => {
  it('starts with everything on, and survives bad saved data', () => {
    expect(readExtras(null)).toEqual(DEFAULT_EXTRAS)
    expect(DEFAULT_EXTRAS).toEqual({ ...ALL_ON, panzoom: false })
    expect(readExtras('not json')).toEqual(DEFAULT_EXTRAS)
    expect(readExtras(JSON.stringify({ badges: false, ring: 'yes' }))).toEqual({ ...DEFAULT_EXTRAS, badges: false })
    expect(readExtras(writeExtras(ALL_OFF))).toEqual(ALL_OFF)
    expect(readExtras(writeExtras(ALL_ON))).toEqual(ALL_ON)
    // a choice saved while zoom was on by default does not turn it back on
    expect(readExtras(JSON.stringify(ALL_ON))).toEqual(DEFAULT_EXTRAS)
  })
})

describe('dates', () => {
  it('adds days and writes short dates', () => {
    expect(addDaysIso('2026-10-23', 22)).toBe('2026-11-14')
    expect(addDaysIso('2026-12-30', 3)).toBe('2027-01-02')
    expect(shortDate('2026-11-14')).toBe('Nov 14')
  })
})

describe('late rings', () => {
  it('reads days from the note, and fills the ring over two weeks', () => {
    expect(lateDays(shipOf('v6')!, DEMO_TODAY)).toBe(7) // delivered, not confirmed for 7 days
    expect(lateDays(shipOf('v5')!, DEMO_TODAY)).toBe(15) // no tracking update for 15 days
    expect(lateDays(shipOf('v1')!, DEMO_TODAY)).toBe(0) // on its way, not late
    expect(pressureOf(7)).toBe(0.5)
    expect(pressureOf(15)).toBe(1)
    expect(pressureOf(-3)).toBe(0)
  })

  it('gives each marker the worst of its shipments', () => {
    const p = markerPressure(ships, DEMO_TODAY)
    expect(p.v6).toBe(0.5)
    expect(p.v5).toBe(1)
    expect(p.v1).toBe(0)
  })
})

describe('package badges', () => {
  it('counts the packages under each marker', () => {
    const c = markerCounts(ships)
    expect(c.v1).toBe(2)
    expect(Object.values(c).every((n) => n >= 1)).toBe(true)
  })
})

describe('forecast', () => {
  const later = (days: number) => addDaysIso(DEMO_TODAY, days)

  it('moves a package that is on its way toward its arrival date, and stops at the end', () => {
    const v1 = marker('v1')
    const ship = shipOf('v1')
    expect(shareAt(v1, ship, DEMO_TODAY, DEMO_TODAY)).toBe(v1.share) // today: where it is
    const half = shareAt(v1, ship, DEMO_TODAY, later(2)) // arrives Oct 27, 4 days out
    expect(half).toBeGreaterThan(v1.share)
    expect(half).toBeLessThan(1)
    expect(shareAt(v1, ship, DEMO_TODAY, later(10))).toBe(1)
  })

  it('leaves late and waiting shipments where they are', () => {
    for (const id of ['v4', 'v5', 'v6']) expect(shareAt(marker(id), shipOf(id), DEMO_TODAY, later(30))).toBe(marker(id).share)
  })

  it('starts a loading container only on its sailing day', () => {
    const w2 = marker('w2')
    const ship = shipOf('w2')
    expect(shareAt(w2, ship, DEMO_TODAY, '2026-11-14')).toBe(0) // cutoff day: still loading
    expect(shareAt(w2, ship, DEMO_TODAY, '2026-11-21')).toBe(0) // sails today
    expect(shareAt(w2, ship, DEMO_TODAY, '2026-12-01')).toBeGreaterThan(0)
    expect(shareAt(w2, ship, DEMO_TODAY, '2026-12-20')).toBe(1)
  })

  it('relabels markers: forecast on the way, "arrives by then" at the end', () => {
    const [v1] = projectMarkers([marker('v1')], ships, DEMO_TODAY, later(2))
    expect(v1.when).toBe('forecast · Oct 25')
    const [arrived] = projectMarkers([marker('v1')], ships, DEMO_TODAY, later(10))
    expect(arrived).toMatchObject({ status: 'Arrives by then', icon: 'warehouse', share: 1 })
    expect(projectMarkers(DEMO_MARKERS, ships, DEMO_TODAY, DEMO_TODAY)).toEqual(DEMO_MARKERS)
  })
})

describe('chain and counter', () => {
  const nodes = chainNodes(pipeline(DEMO_ORDERS))

  it('folds the 8 steps into 5 places without losing a piece or a problem', () => {
    const stages = pipeline(DEMO_ORDERS)
    expect(nodes.map((n) => n.label)).toEqual(['Vendors', 'Portland', 'At sea', 'Thailand', 'Customer'])
    expect(nodes.reduce((n, x) => n + x.count, 0)).toBe(stages.reduce((n, s) => n + s.count, 0))
    expect(nodes.reduce((n, x) => n + x.problems, 0)).toBe(stages.reduce((n, s) => n + s.problems.reduce((m, p) => m + p.n, 0), 0))
  })

  it('counts pieces received this month', () => {
    expect(receivedThisMonth(DEMO_ORDERS, DEMO_TODAY)).toBeGreaterThan(0)
    expect(receivedThisMonth(DEMO_ORDERS, '2027-03-05')).toBe(0)
  })
})

describe('pieces on screen', () => {
  const scene = (over: Partial<Parameters<typeof MapScene>[0]> = {}) =>
    renderToString(
      <MapScene data={mapData} view="us" onView={() => undefined} markers={DEMO_MARKERS} hubs={DEMO_HUBS} focusId="" onSelect={() => undefined} onClear={() => undefined} inset={0} {...over} />,
    )

  it('draws nothing extra when the extras are off (the original map)', () => {
    const html = scene({ counts: markerCounts(ships), pressure: markerPressure(ships, DEMO_TODAY) })
    expect(html).not.toContain('lm-ring')
    expect(html).not.toContain('lm-badge')
  })

  it('draws badges and rings when they are on, and no dots', () => {
    const html = scene({ showBadges: true, showRings: true, counts: markerCounts(ships), pressure: markerPressure(ships, DEMO_TODAY) })
    expect(html).not.toContain('lm-pkg')
    expect(html).toContain('lm-badge')
    expect(html).toContain('lm-ring-fill')
  })

  it('places the extra controls', () => {
    const html = scene({ topCenter: <span>MIDDLE</span>, rightExtra: <span>RIGHT</span> })
    expect(html).toContain('MIDDLE')
    expect(html).toContain('RIGHT')
  })

  it('renders the View menu, the forecast bar and the chain', () => {
    expect(renderToString(<ExtrasMenu extras={ALL_ON} onChange={() => undefined} />)).toContain('Original look')
    const fc = renderToString(<ForecastBar today={DEMO_TODAY} days={22} onDays={() => undefined} cutoffDays={22} />)
    expect(fc).toContain('Nov 14')
    expect(fc).toContain('Cutoff')
    expect(renderToString(<ForecastBar today={DEMO_TODAY} days={0} onDays={() => undefined} />)).toContain('Today')
    const chain = renderToString(<Chain stages={pipeline(DEMO_ORDERS)} counter="2 pieces received this month" />)
    expect(chain).toContain('Where everything is')
    expect(chain).toContain('2 pieces received this month')
    expect(chain).toContain('chain-flow')
  })

  it('shows the chain instead of the 8-step bar on the page by default (the map is lazy, so its menu is checked above)', () => {
    const html = renderToString(<TodayPage />)
    expect(html).toContain('chain-row')
    expect(DEMO_CUTOFF).toBe('2026-11-14')
  })
})
