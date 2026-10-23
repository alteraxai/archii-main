import { describe, expect, it } from 'vitest'
import { calculateLine, calculateTotals } from './calculate'
import { round2, roundUpTo } from './money'
import { calculateSuggestedPrice, DEFAULT_PRICING_SETTINGS } from './pricing'
import type { QuoteItem } from './types'

function item(partial: Partial<QuoteItem>): QuoteItem {
  return {
    id: 'x',
    brand: '',
    name: 'Test item',
    spec: '',
    finish: '',
    leadTime: '',
    quantity: 1,
    unitPrice: 0,
    discount: { kind: 'none', value: 0 },
    ...partial,
  }
}

describe('sample quotation AS-2026-004', () => {
  const items = [
    item({ id: 'towel', name: 'Towel ring', quantity: 2, unitPrice: 36500, discount: { kind: 'percent', value: 15 } }),
    item({ id: 'rug', name: 'Rug', quantity: 1, unitPrice: 727000 }),
    item({ id: 'table', name: 'Bedside table', quantity: 2, unitPrice: 71000, discount: { kind: 'percent', value: 5 } }),
  ]

  it('matches the reference totals', () => {
    const t = calculateTotals({ items, depositPercent: 50 })
    expect(t.subtotal).toBe(942000)
    expect(t.lines[0].discountAmount).toBe(10950)
    expect(t.lines[2].discountAmount).toBe(7100)
    expect(t.totalDiscount).toBe(18050)
    expect(t.netTotal).toBe(923950)
    expect(t.deposit).toBe(461975)
    expect(t.balance).toBe(461975)
    expect(t.warnings).toEqual([])
  })
})

describe('discounts', () => {
  it('applies a fixed amount to the line total', () => {
    const l = calculateLine(item({ quantity: 3, unitPrice: 1000, discount: { kind: 'amount', value: 500 } }))
    expect(l.lineTotal).toBe(3000)
    expect(l.lineNet).toBe(2500)
  })

  it('limits a discount larger than the line and warns', () => {
    const w: string[] = []
    const l = calculateLine(item({ quantity: 1, unitPrice: 1000, discount: { kind: 'amount', value: 5000 } }), w)
    expect(l.lineNet).toBe(0)
    expect(w).toHaveLength(1)
  })

  it('warns about a percentage above 100', () => {
    const w: string[] = []
    const l = calculateLine(item({ unitPrice: 100, discount: { kind: 'percent', value: 150 } }), w)
    expect(l.lineNet).toBe(0)
    expect(w).toHaveLength(1)
  })
})

describe('deposit', () => {
  it('supports other percentages and zero', () => {
    const items = [item({ unitPrice: 10000 })]
    expect(calculateTotals({ items, depositPercent: 30 }).deposit).toBe(3000)
    const zero = calculateTotals({ items, depositPercent: 0 })
    expect(zero.deposit).toBe(0)
    expect(zero.balance).toBe(10000)
  })

  it('rounds to 2 decimals and deposit + balance equals net', () => {
    const t = calculateTotals({ items: [item({ unitPrice: 1000.01 })], depositPercent: 33.33 })
    expect(round2(t.deposit + t.balance)).toBe(t.netTotal)
  })

  it('handles an empty quote', () => {
    const t = calculateTotals({ items: [], depositPercent: 50 })
    expect(t.netTotal).toBe(0)
    expect(t.deposit).toBe(0)
  })
})

describe('rounding helpers', () => {
  it('rounds half-way values up', () => {
    expect(round2(1.005)).toBe(1.01)
  })
  it('rounds up to a step', () => {
    expect(roundUpTo(726555, 1000)).toBe(727000)
    expect(roundUpTo(727000, 1000)).toBe(727000)
    expect(roundUpTo(34540.77, 100)).toBe(34600)
  })
})

describe('pricing calculator matches ARCHII WORKING SHEET.xlsx', () => {
  const s = DEFAULT_PRICING_SETTINGS

  it('Kyoto Round Side Table (row 2): every column', () => {
    const r = calculateSuggestedPrice({ retailUsd: 1190, widthIn: 18, depthIn: 18, heightIn: 20 }, s)
    expect(r.exworkThb).toBeCloseTo(42333.06, 4)
    expect(r.cbm).toBeCloseTo(0.10618825144984655, 10)
    expect(r.freightThb).toBeCloseTo(710.1594198882204, 6)
    expect(r.insuranceThb).toBeCloseTo(1269.9918, 6)
    expect(r.dutyThb).toBeCloseTo(13293.963365966469, 5)
    expect(r.vatThb).toBeCloseTo(4032.5022210098296, 5)
    expect(r.localChargeThb).toBeCloseTo(94.11071029528497, 6)
    expect(r.handlingThb).toBeCloseTo(12699.918, 5)
    expect(r.suggestedPrice).toBeCloseTo(74433.70551715982, 4)
  })

  it('Aero towel ring (row 17): the sheet shows 0 local charge, this adds the correct amount', () => {
    const r = calculateSuggestedPrice({ retailUsd: 560, widthIn: 7.5, depthIn: 3.3125, heightIn: 5.375 }, s)
    const sheetValue = 34538.83325396145 // local charge was 0 there
    const localCharge = (0.002188250732911967 / 33.85) * 30000
    expect(r.suggestedPrice).toBeCloseTo(sheetValue + localCharge, 4)
  })

  it('Sabiri rug 12x15 (row 23)', () => {
    const r = calculateSuggestedPrice({ retailUsd: 11755, widthIn: 144, depthIn: 180, heightIn: 0.5 }, s)
    const sheetValue = 726555.4741762291
    const localCharge = (0.2123765028996931 / 33.85) * 30000
    expect(r.suggestedPrice).toBeCloseTo(sheetValue + localCharge, 3)
    expect(roundUpTo(r.suggestedPrice, 1000)).toBe(727000)
  })

  it('handles zero dimensions without NaN', () => {
    const r = calculateSuggestedPrice({ retailUsd: 100, widthIn: 0, depthIn: 0, heightIn: 0 }, s)
    expect(Number.isFinite(r.suggestedPrice)).toBe(true)
  })
})
