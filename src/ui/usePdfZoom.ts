import { useEffect, useRef, useState } from 'react'

/** A4 is 794 CSS px wide at 100%, so a pane at least this wide shows the whole page width with margins. */
const FULL_SIZE_MIN_PANE_PX = 830

/**
 * Sets how the browser's PDF viewer opens the live preview. The preview is rebuilt after every edit and the
 * viewer forgets its zoom each time, so the size is set in the address instead of by hand.
 * Wide pane: the page at 100% (actual A4 size). Narrow pane: the page fitted to the width.
 */
export function usePdfZoom() {
  const paneRef = useRef<HTMLElement>(null)
  const [full, setFull] = useState(true)

  useEffect(() => {
    const el = paneRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setFull(el.clientWidth >= FULL_SIZE_MIN_PANE_PX))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return { paneRef, zoomParam: full ? 'zoom=100' : 'view=FitH' }
}
