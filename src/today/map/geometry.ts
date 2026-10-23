import type { Point } from './mapData'

/** Positions on the world map (1000 x 418), worked out once from longitude and latitude. */
export const WORLD_HUBS = {
  portland: [704.7, 94.6],
  memphis: [821.2, 131.7],
  naperville: [828, 108.1],
  baltimore: [869.3, 116.9],
  bangkok: [217.4, 210.5],
} as const satisfies Record<string, Point>

/** The sea route from Portland across the Pacific to Laem Chabang, as points on the world map. */
export const PACIFIC_ROUTE: Point[] = [
  [704.7, 94.6], [699.3, 92], [660.7, 87.5], [589.3, 89.3], [517.9, 98.2], [446.4, 114.3], [385.7, 132.2],
  [339.3, 153.6], [300, 176.8], [264.3, 210.8], [235.7, 226.9], [219.6, 216.1], [217.4, 210.5],
]

const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const fmt = (p: Point) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`

/** An SVG path through the points, or nothing when there is no line to draw. */
export function pathOf(points: Point[]): string {
  return points.length > 1 ? 'M' + points.map(fmt).join('L') : ''
}

/**
 * Cuts a route at a share `t` (0 to 1) of its length: the part already travelled, the part still to go,
 * and the point where it was cut (where the marker sits).
 */
export function splitLine(points: Point[], t: number): { done: string; rest: string; at: Point } {
  if (points.length < 2) return { done: '', rest: '', at: points[0] ?? [0, 0] }
  const share = Math.max(0, Math.min(1, t))
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]))
  const goal = lengths.reduce((a, b) => a + b, 0) * share
  let walked = 0
  let k = 1
  let at = points[points.length - 1]
  const done: Point[] = [points[0]]
  for (; k < points.length; k++) {
    const len = lengths[k - 1]
    if (walked + len >= goal) {
      at = lerp(points[k - 1], points[k], len ? (goal - walked) / len : 0)
      break
    }
    walked += len
    done.push(points[k])
  }
  done.push(at)
  // when the cut falls exactly on a corner, that corner is already the start of the rest
  const onCorner = k < points.length && at[0] === points[k][0] && at[1] === points[k][1]
  const tail = points.slice(onCorner ? k + 1 : k)
  return { done: share > 0 ? pathOf(done) : '', rest: share < 1 ? pathOf([at, ...tail]) : '', at }
}

/** A point on a canvas of the given size, as CSS percentages, plus an optional pixel nudge. */
export function cssPosition(p: Point, W: number, H: number, dx = 0, dy = 0): { left: string; top: string } {
  const left = `${((p[0] / W) * 100).toFixed(2)}%`
  const top = `${((p[1] / H) * 100).toFixed(2)}%`
  return { left: dx ? `calc(${left} + ${dx}px)` : left, top: dy ? `calc(${top} + ${dy}px)` : top }
}

/** Width of a marker's card plus the gap between it and the marker. */
export const CARD_REACH = 290

/**
 * Where a marker's card opens, from the marker's place in the visible frame (pixels): to the right of the marker, to the left
 * when there is no room on the right, and lined up with the marker's top edge when it is close to the top of the frame.
 */
export function tipPlacementIn(frame: { w: number }, x: number, y: number): string {
  return (x > frame.w - CARD_REACH ? 'tip-l' : 'tip-r') + (y < 90 ? ' tip-t' : '')
}
