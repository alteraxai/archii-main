import { useCallback, useState } from 'react'
import { EXTRAS_KEY, readExtras, type Extras } from './extras'

/** Which extras are on, remembered in this browser. */
export function useExtras(): [Extras, (next: Extras) => void] {
  const [extras, setExtras] = useState<Extras>(() => {
    try { return readExtras(window.localStorage.getItem(EXTRAS_KEY)) } catch { return readExtras(null) }
  })
  const save = useCallback((next: Extras) => {
    setExtras(next)
    try { window.localStorage.setItem(EXTRAS_KEY, JSON.stringify(next)) } catch { /* private window: the choice just is not remembered */ }
  }, [])
  return [extras, save]
}
