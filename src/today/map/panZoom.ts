/**
 * The maths of moving and zooming the live map. No React here, so it can be tested on its own.
 *
 * The map is drawn at the width of its frame (zoom 1) and is taller than the frame. `tx` and `ty` are how far the
 * zoomed map is shifted from the frame's top-left corner, in pixels (0 or negative). `inset` is the height at the bottom
 * of the frame covered by the detail panel, so the map can always be moved until its bottom edge is above that panel.
 */

export interface PanZoom {
  z: number
  tx: number
  ty: number
}

export interface Frame {
  w: number
  h: number
}

export const MIN_ZOOM = 1
/** Beyond this the map shapes (drawn about 1,000 px wide) start to look angular. */
export const MAX_ZOOM = 2.5
/** How much one press of + or - zooms. */
export const ZOOM_STEP = 1.4

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** Keeps the map inside its frame: no empty space beside it, and its bottom no higher than the detail panel. */
export function clampPanZoom(pz: PanZoom, frame: Frame, ar: number, inset: number): PanZoom {
  const z = clamp(pz.z, MIN_ZOOM, MAX_ZOOM)
  const width = frame.w * z
  const height = (frame.w / ar) * z
  const visible = frame.h - inset
  return {
    z,
    tx: width <= frame.w ? 0 : clamp(pz.tx, frame.w - width, 0),
    ty: height <= visible ? 0 : clamp(pz.ty, visible - height, 0),
  }
}

/** Puts a point of the map (as shares of its width and height) in the middle of the part of the frame the panel does not cover. */
export function centerOn(point: { x: number; y: number }, z: number, frame: Frame, ar: number, inset: number): PanZoom {
  const stageH = frame.w / ar
  return clampPanZoom({ z, tx: frame.w / 2 - point.x * frame.w * z, ty: (frame.h - inset) / 2 - point.y * stageH * z }, frame, ar, inset)
}

/** The starting view: whole width, centred on `fy` (a share of the map's height). */
export function fitPanZoom(frame: Frame, ar: number, inset: number, fy: number): PanZoom {
  return centerOn({ x: 0.5, y: fy }, MIN_ZOOM, frame, ar, inset)
}

/** Zooms by `factor`, keeping the map point under (px, py) where it is. */
export function zoomAt(pz: PanZoom, factor: number, px: number, py: number, frame: Frame, ar: number, inset: number): PanZoom {
  const z = clamp(pz.z * factor, MIN_ZOOM, MAX_ZOOM)
  const k = z / pz.z
  return clampPanZoom({ z, tx: px - (px - pz.tx) * k, ty: py - (py - pz.ty) * k }, frame, ar, inset)
}

export function panBy(pz: PanZoom, dx: number, dy: number, frame: Frame, ar: number, inset: number): PanZoom {
  return clampPanZoom({ ...pz, tx: pz.tx + dx, ty: pz.ty + dy }, frame, ar, inset)
}

/** The CSS transform for a view. */
export const transformOf = (pz: PanZoom): string => `translate(${pz.tx.toFixed(1)}px, ${pz.ty.toFixed(1)}px) scale(${pz.z.toFixed(4)})`

/** A pinch: the distance between two fingers now and a moment ago gives the zoom factor. */
export const pinchFactor = (before: number, now: number): number => (before > 0 ? now / before : 1)

/** A press that moved less than this many pixels is a click, not a drag. */
export const DRAG_THRESHOLD = 4
