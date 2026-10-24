import { useEffect, useRef, useState } from 'react'

/** An A4 page is 794 CSS px wide at 100% in the browser's PDF viewer. */
const A4_WIDTH_PX = 794
/** Room the viewer itself takes across: its scrollbar and a little margin. */
const VIEWER_CHROME_PX = 24

/** The zoom that makes the page `share` of the pane's width (0.9 = 10% smaller than a full fit, a small gap on both sides). */
export function zoomForWidth(paneWidth: number, share = 0.9): number {
  const fit = ((paneWidth - VIEWER_CHROME_PX) / A4_WIDTH_PX) * 100
  return Math.max(25, Math.floor(fit * share))
}

/**
 * Sets the PDF preview's zoom from the width of its pane, so the page sits with a small gap on both sides.
 * The viewer forgets its zoom whenever the PDF is rebuilt, so the zoom goes in the address (#zoom=NN).
 */
export function usePdfFitZoom<T extends HTMLElement>(share = 0.9) {
  const paneRef = useRef<T>(null)
  const [zoom, setZoom] = useState<number | null>(null)

  useEffect(() => {
    const el = paneRef.current
    if (!el) return
    const measure = () => { if (el.clientWidth > 0) setZoom(zoomForWidth(el.clientWidth, share)) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [share])

  // Until the pane is measured there is no zoom yet: the PDF is only shown once it is known. Use zoomParam as the
  // frame's key too, so a new zoom loads the PDF afresh (the viewer can fail when only the # part of its address changes).
  return { paneRef, zoomParam: zoom === null ? null : `zoom=${zoom}` }
}
