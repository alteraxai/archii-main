import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  centerOn, clampPanZoom, DRAG_THRESHOLD, fitPanZoom, panBy, pinchFactor, ZOOM_STEP, zoomAt, type Frame, type PanZoom,
} from './panZoom'

interface Options {
  enabled: boolean
  /** The map's width / height. */
  ar: number
  /** Pixels at the bottom covered by the detail panel. */
  inset: number
  /** Where the selected marker is, as shares of the map's width and height, or null. */
  focus: { x: number; y: number } | null
  /** Changes whenever a different marker is selected, so the map moves to it. */
  focusKey: string
  /** Changes with the view (USA, World, Thailand): the map starts again from the whole view. */
  viewKey: string
  /** Where the view is centred, as a share of the map's height, when nothing is selected. */
  defaultFy: number
}

export interface PanZoomApi {
  pz: PanZoom
  /** The size of the map frame in pixels, once measured. */
  frame: Frame | null
  /** True for moves made by buttons and selections (smooth), false while you drag or scroll (immediate). */
  smooth: boolean
  dragging: boolean
  attachFrame: (el: HTMLDivElement | null) => void
  stageHandlers: {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void
    onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => void
    onClickCapture: (e: React.MouseEvent<HTMLDivElement>) => void
  }
  zoomIn: () => void
  zoomOut: () => void
  fit: () => void
}

const IDENTITY: PanZoom = { z: 1, tx: 0, ty: 0 }

/** Drag, scroll and pinch to move and zoom the map; buttons and selections move it smoothly. */
export function usePanZoom({ enabled, ar, inset, focus, focusKey, viewKey, defaultFy }: Options): PanZoomApi {
  const [frame, setFrame] = useState<Frame | null>(null)
  const [pz, setPz] = useState<PanZoom>(IDENTITY)
  const [smooth, setSmooth] = useState(true)
  const [dragging, setDragging] = useState(false)
  const el = useRef<HTMLDivElement | null>(null)
  const latest = useRef({ pz, frame, ar, inset })
  useEffect(() => { latest.current = { pz, frame, ar, inset } })

  const attachFrame = useCallback((node: HTMLDivElement | null) => { el.current = node }, [])

  // measure the frame
  useLayoutEffect(() => {
    const node = el.current
    if (!node) return
    const measure = () => setFrame({ w: node.clientWidth, h: node.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  // a new view starts from the whole map
  useEffect(() => {
    if (!enabled || !frame) return
    setSmooth(false)
    setPz(focus ? centerOn(focus, 1, frame, ar, inset) : fitPanZoom(frame, ar, inset, defaultFy))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, viewKey, frame?.w, frame?.h])

  // a selected marker slides to the middle of the free part of the map (the zoom stays as it is)
  useEffect(() => {
    if (!enabled || !frame || !focus) return
    setSmooth(true)
    setPz((cur) => centerOn(focus, cur.z, frame, ar, inset))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey])

  // the detail panel opened or closed: keep the map inside its frame
  useEffect(() => {
    if (!enabled || !frame) return
    setSmooth(true)
    setPz((cur) => clampPanZoom(cur, frame, ar, inset))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inset])

  // mouse wheel zooms around the pointer (needs a non-passive listener to stop the page from scrolling)
  useEffect(() => {
    const node = el.current
    if (!node || !enabled) return
    const onWheel = (e: WheelEvent) => {
      const { frame: f, ar: a, inset: i } = latest.current
      if (!f) return
      e.preventDefault()
      const rect = node.getBoundingClientRect()
      setSmooth(false)
      setPz((cur) => zoomAt(cur, Math.exp(-e.deltaY * 0.0016), e.clientX - rect.left, e.clientY - rect.top, f, a, i))
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [enabled])

  // pointers (mouse, pen, fingers): one moves the map, two pinch it
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef({ moved: false, suppressClick: false, startX: 0, startY: 0, pinchDist: 0 })

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabled) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (pointers.current.size === 1) { g.moved = false; g.suppressClick = false; g.startX = e.clientX; g.startY = e.clientY }
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      g.pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
      g.moved = true
      g.suppressClick = true
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabled) return
    const prev = pointers.current.get(e.pointerId)
    const { frame: f, ar: a, inset: i } = latest.current
    if (!prev || !f) return
    const g = gesture.current
    const next = { x: e.clientX, y: e.clientY }
    pointers.current.set(e.pointerId, next)

    if (pointers.current.size === 2) {
      const [p, q] = [...pointers.current.values()]
      const dist = Math.hypot(p.x - q.x, p.y - q.y)
      const rect = el.current!.getBoundingClientRect()
      const factor = pinchFactor(g.pinchDist, dist)
      g.pinchDist = dist
      setSmooth(false)
      setPz((cur) => zoomAt(cur, factor, (p.x + q.x) / 2 - rect.left, (p.y + q.y) / 2 - rect.top, f, a, i))
      return
    }
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < DRAG_THRESHOLD) return
      g.moved = true
      g.suppressClick = true
      setDragging(true)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    setSmooth(false)
    setPz((cur) => panBy(cur, next.x - prev.x, next.y - prev.y, f, a, i))
  }

  const release = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size === 0) setDragging(false)
  }

  // a press that turned into a drag or a pinch must not also count as a click on a marker or on the empty map
  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!enabled || !gesture.current.suppressClick) return
    gesture.current.suppressClick = false
    e.stopPropagation()
    e.preventDefault()
  }

  const step = (factor: number) => {
    const { frame: f, ar: a, inset: i } = latest.current
    if (!f) return
    setSmooth(true)
    setPz((cur) => zoomAt(cur, factor, f.w / 2, (f.h - i) / 2, f, a, i))
  }

  return {
    pz: enabled ? pz : IDENTITY,
    frame,
    smooth,
    dragging,
    attachFrame,
    stageHandlers: { onPointerDown, onPointerMove, onPointerUp: release, onPointerCancel: release, onClickCapture },
    zoomIn: () => step(ZOOM_STEP),
    zoomOut: () => step(1 / ZOOM_STEP),
    fit: () => {
      const { frame: f, ar: a, inset: i } = latest.current
      if (!f) return
      setSmooth(true)
      setPz(fitPanZoom(f, a, i, defaultFy))
    },
  }
}
