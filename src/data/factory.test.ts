import { describe, expect, it } from 'vitest'
import { quoteFileName, suggestQuoteNumber } from './factory'

describe('suggestQuoteNumber', () => {
  it('starts at 101 and counts up, ignoring numbers typed by hand', () => {
    expect(suggestQuoteNumber([], '2026-10-18')).toBe('AS-2026-101')
    expect(suggestQuoteNumber(['AS-2026-006', 'AS-2026-099'], '2026-10-18')).toBe('AS-2026-101')
    expect(suggestQuoteNumber(['AS-2026-101'], '2026-10-18')).toBe('AS-2026-102')
    expect(suggestQuoteNumber(['AS-2026-101', 'AS-2026-107', 'AS-2025-130', ''], '2026-10-18')).toBe('AS-2026-108')
  })

  it('starts again at 101 in a new year', () => {
    expect(suggestQuoteNumber(['AS-2026-140'], '2027-01-05')).toBe('AS-2027-101')
  })
})

describe('quoteFileName', () => {
  it('is ARCHII Quotation and the number', () => {
    expect(quoteFileName('AS-2026-101')).toBe('ARCHII Quotation AS-2026-101.pdf')
    expect(quoteFileName('')).toBe('ARCHII Quotation DRAFT.pdf')
    expect(quoteFileName('AS/2026:101')).toBe('ARCHII Quotation AS2026101.pdf')
  })
})
