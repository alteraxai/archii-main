import { describe, expect, it } from 'vitest'
import { newItem } from '../data/factory'
import { estimateProfit } from './profit'
import { DEFAULT_PRICING_SETTINGS, calculateSuggestedPrice } from './pricing'

const s = DEFAULT_PRICING_SETTINGS

describe('estimateProfit', () => {
  const pricing = { retailUsd: 349, widthIn: 18, depthIn: 20.6, heightIn: 32 }
  const b = calculateSuggestedPrice(pricing, s)

  it('has no estimate without cost inputs or a price', () => {
    expect(estimateProfit(newItem({ unitPrice: 23500 }), s)).toBeUndefined()
    expect(estimateProfit(newItem({ pricing }), s)).toBeUndefined()
  })

  it('equals the handling charge when sold at exactly the suggested price', () => {
    const p = estimateProfit(newItem({ pricing, unitPrice: b.suggestedPrice }), s)!
    expect(p.profit).toBeCloseTo(b.handlingThb, 1)
  })

  it('scales with quantity, grows when rounded up, shrinks with a discount and can be negative', () => {
    const two = estimateProfit(newItem({ pricing, unitPrice: b.suggestedPrice, quantity: 2 }), s)!
    expect(two.profit).toBeCloseTo(b.handlingThb * 2, 1)
    const rounded = estimateProfit(newItem({ pricing, unitPrice: 23500 }), s)!
    expect(rounded.profit).toBeGreaterThan(b.handlingThb)
    const off = estimateProfit(newItem({ pricing, unitPrice: 23500, discount: { kind: 'percent', value: 50 } }), s)!
    expect(off.profit).toBeLessThan(rounded.profit)
    expect(estimateProfit(newItem({ pricing, unitPrice: 5000 }), s)!.profit).toBeLessThan(0)
  })
})
