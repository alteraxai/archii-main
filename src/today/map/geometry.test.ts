import { describe, expect, it } from 'vitest'
import { DEMO_MARKERS } from '../../demo/demoMap'
import { cssPosition, PACIFIC_ROUTE, pathOf, splitLine, tipPlacementIn, WORLD_HUBS } from './geometry'
import type { Point } from './mapData'

const line: Point[] = [[0, 0], [10, 0], [10, 10]] // 20 long: 10 across, then 10 down

describe('splitLine', () => {
  it('cuts a route at a share of its length', () => {
    const half = splitLine(line, 0.5)
    expect(half.at).toEqual([10, 0])
    expect(half.done).toBe('M0.0 0.0L10.0 0.0')
    expect(half.rest).toBe('M10.0 0.0L10.0 10.0')
  })

  it('cuts inside a segment', () => {
    const quarter = splitLine(line, 0.25)
    expect(quarter.at).toEqual([5, 0])
    expect(quarter.done).toBe('M0.0 0.0L5.0 0.0')
    expect(quarter.rest).toBe('M5.0 0.0L10.0 0.0L10.0 10.0')
  })

  it('has nothing travelled at the start and nothing to go at the end', () => {
    expect(splitLine(line, 0)).toMatchObject({ done: '', at: [0, 0] })
    expect(splitLine(line, 0).rest).not.toBe('')
    expect(splitLine(line, 1)).toMatchObject({ rest: '', at: [10, 10] })
    expect(splitLine(line, 1).done).not.toBe('')
  })

  it('keeps a share outside 0 to 1 on the route', () => {
    expect(splitLine(line, -3).at).toEqual([0, 0])
    expect(splitLine(line, 7).at).toEqual([10, 10])
  })

  it('does not break on a route that is too short to draw', () => {
    expect(splitLine([[3, 4]], 0.5)).toEqual({ done: '', rest: '', at: [3, 4] })
    expect(splitLine([], 0.5).at).toEqual([0, 0])
  })
})

describe('map positions', () => {
  it('turns a point into percentages, with an optional pixel nudge', () => {
    expect(cssPosition([500, 250], 1000, 500)).toEqual({ left: '50.00%', top: '50.00%' })
    expect(cssPosition([100, 100], 1000, 500, -30, 12)).toEqual({ left: 'calc(10.00% + -30px)', top: 'calc(20.00% + 12px)' })
  })

  it('draws no path for a single point', () => {
    expect(pathOf([[1, 2]])).toBe('')
    expect(pathOf([[1, 2], [3, 4]])).toBe('M1.0 2.0L3.0 4.0')
  })

  it('starts the sea route at Portland and ends it at Bangkok', () => {
    expect(PACIFIC_ROUTE[0]).toEqual(WORLD_HUBS.portland)
    expect(PACIFIC_ROUTE[PACIFIC_ROUTE.length - 1]).toEqual(WORLD_HUBS.bangkok)
  })
})

describe('demo markers', () => {
  it('have unique ids and every share on its route', () => {
    expect(new Set(DEMO_MARKERS.map((m) => m.id)).size).toBe(DEMO_MARKERS.length)
    for (const m of DEMO_MARKERS) expect(m.share >= 0 && m.share <= 1).toBe(true)
  })

  it('are all USA markers on a truck route', () => {
    for (const m of DEMO_MARKERS.filter((x) => x.view === 'us')) expect(m.route).toBeDefined()
  })
})

describe('tipPlacementIn', () => {
  const frame = { w: 1000 }
  it('opens to the right of the marker, flips left near the right edge, and lines up with the top near the top', () => {
    expect(tipPlacementIn(frame, 300, 300)).toBe('tip-r')
    expect(tipPlacementIn(frame, 800, 300)).toBe('tip-l')
    expect(tipPlacementIn(frame, 300, 50)).toBe('tip-r tip-t')
    expect(tipPlacementIn(frame, 900, 50)).toBe('tip-l tip-t')
  })
})
