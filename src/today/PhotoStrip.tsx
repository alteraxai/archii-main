import { useEffect, useRef, useState } from 'react'
import { stripFit } from './stripFit'

/** The items' photos side by side on a tracking card, as many as fit the card's width. */
export function PhotoStrip({ photos, label }: { photos: string[]; label: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState<number | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const { shown, more } = width === null ? { shown: photos.length, more: 0 } : stripFit(photos.length, width)
  return (
    <span ref={ref} className="strip" title={label} aria-label={label}>
      {photos.slice(0, shown).map((p, i) => (
        <span key={i} className="strip-tile">
          <img src={p} alt="" />
          {more > 0 && i === shown - 1 ? <span className="collage-more">+{more}</span> : null}
        </span>
      ))}
    </span>
  )
}
