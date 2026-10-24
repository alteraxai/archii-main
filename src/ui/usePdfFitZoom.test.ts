import { describe, expect, it } from 'vitest'
import { zoomForWidth } from './usePdfFitZoom'

describe('PDF preview zoom', () => {
  it('makes the page 10% narrower than a full fit, so there is a small gap on both sides', () => {
    // a 900 px pane: full fit is (900 - 24) / 794 = 110%, so 90% of that is 99%
    expect(zoomForWidth(900)).toBe(99)
    expect(zoomForWidth(1200)).toBe(Math.floor(((1200 - 24) / 794) * 90))
  })

  it('never goes below 25% on a tiny pane', () => {
    expect(zoomForWidth(100)).toBe(25)
  })
})
