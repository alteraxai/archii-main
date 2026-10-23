import { useCallback, useEffect, useRef, useState } from 'react'
import type { InboxEntry } from '../import/types'

interface Props {
  /** Adds the entries to the quote. */
  onAdd: (entries: InboxEntry[]) => void | Promise<void>
}

/**
 * Products sent by the browser extension. They are added to the quote on their own as soon as they arrive,
 * so this panel only reports what happened.
 */
export function InboxPanel({ onAdd }: Props) {
  const [reachable, setReachable] = useState(true)
  const [lastAdded, setLastAdded] = useState<string[]>([])
  const [total, setTotal] = useState(0)
  const onAddRef = useRef(onAdd)
  const busy = useRef(false)

  useEffect(() => {
    onAddRef.current = onAdd
  }, [onAdd])

  const check = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      const res = await fetch('/api/inbox')
      const data = (await res.json()) as { ok: boolean; entries?: InboxEntry[] }
      setReachable(true)
      const waiting = data.entries ?? []
      if (waiting.length === 0) return
      // Take each entry out of the inbox first, so two open tabs never add the same product twice.
      const taken: InboxEntry[] = []
      for (const entry of waiting.slice().reverse()) {
        const r = await fetch(`/api/inbox/${encodeURIComponent(entry.id)}`, { method: 'DELETE' })
        const d = (await r.json()) as { ok: boolean }
        if (d.ok) taken.push(entry)
      }
      if (taken.length > 0) {
        await onAddRef.current(taken)
        setLastAdded(taken.map((e) => e.product.name ?? 'Unnamed product'))
        setTotal((n) => n + taken.length)
      }
    } catch {
      setReachable(false)
    } finally {
      busy.current = false
    }
  }, [])

  // Check every 3 seconds while this tab is visible, and straight away when you come back to it.
  useEffect(() => {
    const first = window.setTimeout(() => void check(), 0)
    const timer = window.setInterval(() => { if (!document.hidden) void check() }, 3000)
    const onVisible = () => { if (!document.hidden) void check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [check])

  return (
    <details className="panel">
      <summary>Products from the browser extension{total > 0 ? ` (${total} added)` : ''}</summary>
      {!reachable ? <p className="error">The extension inbox cannot be reached. Is the app running with npm run dev?</p> : null}
      <p className="muted">
        Click the ARCHII extension on a shop's product page and choose <strong>Add to ARCHII</strong>. The product is added to this quote
        automatically, within a few seconds. Install steps are in <code>extension/README.md</code>.
      </p>
      {lastAdded.length > 0 ? <p className="muted">Just added: {lastAdded.join(', ')}</p> : null}
    </details>
  )
}
