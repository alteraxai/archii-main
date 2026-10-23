import { describe, expect, it } from 'vitest'
import { DEFAULT_ROUTE, ROUTES, routeFromHash } from './routes'

describe('routeFromHash', () => {
  it('opens the default page when there is no address', () => {
    expect(routeFromHash('')).toBe(DEFAULT_ROUTE)
    expect(routeFromHash('#')).toBe(DEFAULT_ROUTE)
    expect(routeFromHash('#/')).toBe(DEFAULT_ROUTE)
  })

  it('finds every page by its address', () => {
    for (const r of ROUTES) expect(routeFromHash('#/' + r.id)).toBe(r.id)
  })

  it('also accepts an address without the slash', () => {
    expect(routeFromHash('#orders')).toBe('orders')
  })

  it('ignores anything after the page name', () => {
    expect(routeFromHash('#/quotes/AS-2026-101')).toBe('quotes')
    expect(routeFromHash('#/orders?q=chair')).toBe('orders')
  })

  it('falls back to the default page for an unknown address', () => {
    expect(routeFromHash('#/nowhere')).toBe(DEFAULT_ROUTE)
  })
})
