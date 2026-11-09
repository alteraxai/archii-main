import { describe, expect, it } from 'vitest'
import { newItem, newQuote } from '../data/factory'
import type { Quote } from '../domain/types'
import { fromQuotes } from './fromQuotes'

/** A signed, accepted quote with its deposit paid: net 100,000 THB, one item at $1,000 not ordered yet. */
function signed(number: string): Quote {
  const q = newQuote()
  return {
    ...q,
    quoteNumber: number,
    client: { ...q.client, name: 'Customer ' + number },
    items: [newItem({ name: 'Sofa', brand: 'RH', quantity: 1, unitPrice: 100000, pricing: { retailUsd: 1000, widthIn: 0, depthIn: 0, heightIn: 0 } })],
    status: 'accepted',
    acceptedOn: '2026-10-01',
    depositPaid: 50000,
    signedCopy: { name: 's.pdf', type: 'application/pdf', size: 1, uploadedOn: '2026-10-01' },
  }
}

describe('money from the quote generator', () => {
  it('counts signed quotes: value, deposit and what the next orders cost in USD', () => {
    const r = fromQuotes([signed('AS-2026-108')], 0.1)
    expect(r.quotes).toEqual([{ no: 'AS-2026-108', customer: 'Customer AS-2026-108', valueThb: 100000 }])
    expect(r.deposits.map((d) => d.paidThb)).toEqual([50000])
    expect(r.neededUsd).toBe(1100)
  })

  it('leaves test quotes out completely', () => {
    const r = fromQuotes([signed('AS-2026-101'), signed('AS-2026-108')], 0.1, ['AS-2026-101'])
    expect(r.quotes.map((q) => q.no)).toEqual(['AS-2026-108'])
    expect(r.deposits).toHaveLength(1)
    expect(r.neededUsd).toBe(1100)
  })
})
