import { useCallback, useState } from 'react'
import { EXTRAS_KEY, readExtras, writeExtras, type Extras } from './extras'

/** Which extras are on, remembered in this browser. */
export function useExtras(): [Extras, (next: Extras) => void] {
  const [extras, setExtras] = useState<Extras>(() => {
    try { return readExtras(window.localStorage.getItem(EXTRAS_KEY)) } catch { return readExtras(null) }
  })
  const save = useCallback((next: Extras) => {
    setExtras(next)
    try { window.localStorage.setItem(EXTRAS_KEY, writeExtras(next)) } catch { /* private window: the choice just is not remembered */ }
  }, [])
  return [extras, save]
}

const HIDE_DEMO_KEY = 'archii-hide-demo'

/** Whether Today hides its demo data and shows only your real orders, remembered in this browser. */
export function useHideDemo(): [boolean, (hide: boolean) => void] {
  const [hide, setHide] = useState<boolean>(() => {
    try { return window.localStorage.getItem(HIDE_DEMO_KEY) === '1' } catch { return false }
  })
  const save = useCallback((next: boolean) => {
    setHide(next)
    try { window.localStorage.setItem(HIDE_DEMO_KEY, next ? '1' : '0') } catch { /* private window: not remembered */ }
  }, [])
  return [hide, save]
}
