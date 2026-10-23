import { useCallback, useEffect, useState } from 'react'
import { routeFromHash, type RouteId } from './routes'

/** The current page, kept in the address (`#/quotes`) so the back button and bookmarks work. */
export function useRoute(): [RouteId, (id: RouteId) => void] {
  const [route, setRoute] = useState<RouteId>(() => routeFromHash(window.location.hash))

  useEffect(() => {
    const onChange = () => setRoute(routeFromHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const go = useCallback((id: RouteId) => {
    window.location.hash = '#/' + id
  }, [])

  return [route, go]
}
