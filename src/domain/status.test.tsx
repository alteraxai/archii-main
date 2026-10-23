import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { cloneAsNew, newItem, newQuote, reviseQuote } from '../data/factory'
import { QuotesRegister } from '../ui/QuotesRegister'
import { acceptedTotals, depositInfo, filterRegister, registerCounts, registerRows, revisionLabel, withStatusDefaults } from './status'
import type { Quote } from './types'

function quote(number: string, customer: string, price: number, extra: Partial<Quote> = {}): Quote {
  const q = newQuote()
  q.quoteNumber = number
  q.client.name = customer
  q.items = [newItem({ name: 'Item', unitPrice: price })]
  return { ...q, ...extra }
}

describe('deposit', () => {
  it('is the deposit percent of the net total, and says where payment stands', () => {
    const q = quote('AS-2026-101', 'A', 100000) // 50% = 50,000
    expect(depositInfo(q)).toMatchObject({ required: 50000, paid: 0, shortfall: 50000, state: 'unpaid' })
    expect(depositInfo({ ...q, depositPaid: 20000 })).toMatchObject({ shortfall: 30000, state: 'partial' })
    expect(depositInfo({ ...q, depositPaid: 50000 })).toMatchObject({ shortfall: 0, state: 'paid' })
    expect(depositInfo({ ...q, depositPaid: 80000 }).state).toBe('paid') // more than required still counts as paid
  })

  it('treats a quote with no deposit as needing none', () => {
    expect(depositInfo({ ...quote('AS-2026-102', 'B', 100000), depositPercent: 0 }).state).toBe('none')
  })
})

describe('older quotes', () => {
  it('load as Draft, R0, nothing paid, open', () => {
    const { status, revision, depositPaid, depositPaidDate, closed, ...old } = quote('AS-2026-103', 'C', 1)
    void [status, revision, depositPaid, depositPaidDate, closed]
    expect(withStatusDefaults(old)).toMatchObject({ status: 'draft', revision: 0, depositPaid: 0, depositPaidDate: '', closed: false })
  })

  it('keeps values that are already there and repairs bad ones', () => {
    const q = quote('AS-2026-104', 'D', 1, { status: 'accepted', revision: 2, depositPaid: 500, closed: true })
    expect(withStatusDefaults(q)).toMatchObject({ status: 'accepted', revision: 2, depositPaid: 500, closed: true })
    expect(withStatusDefaults({ ...q, status: 'nonsense' as never, depositPaid: -5 })).toMatchObject({ status: 'draft', depositPaid: 0 })
  })
})

describe('revisions and copies', () => {
  const accepted = quote('AS-2026-105', 'E', 100000, { status: 'accepted', depositPaid: 50000, depositPaidDate: '2026-10-01' })

  it('a new revision keeps the number and the deposit, bumps R, starts as Draft, and marks the old one Revised', () => {
    const { old, next } = reviseQuote(accepted)
    expect(old.status).toBe('revised')
    expect(old.id).toBe(accepted.id)
    expect(next).toMatchObject({ quoteNumber: 'AS-2026-105', revision: 1, status: 'draft', depositPaid: 50000, depositPaidDate: '2026-10-01', closed: false })
    expect(next.id).not.toBe(accepted.id)
    expect(next.items[0].id).not.toBe(accepted.items[0].id)
    expect(revisionLabel(next.revision)).toBe('R1')
  })

  it('a plain copy starts clean: no number, Draft, R0, nothing paid', () => {
    expect(cloneAsNew(accepted)).toMatchObject({ quoteNumber: '', status: 'draft', revision: 0, depositPaid: 0, depositPaidDate: '', closed: false })
  })
})

describe('register', () => {
  const quotes = [
    quote('AS-2026-101', 'Alpha', 100000, { status: 'accepted', depositPaid: 50000 }),
    quote('AS-2026-102', 'Beta', 200000, { status: 'sent' }),
    quote('AS-2026-103', 'Gamma', 80000, { status: 'revised' }),
    quote('AS-2026-103', 'Gamma', 90000, { status: 'accepted', revision: 1, depositPaid: 10000 }),
    quote('AS-2026-009', 'Delta', 10000, { status: 'accepted', closed: true, depositPaid: 5000 }),
  ]
  const rows = registerRows(quotes)

  it('lists the newest order first and the latest revision first within a number', () => {
    expect(rows.map((r) => `${r.orderNo} R${r.revision}`)).toEqual(['AS-2026-103 R1', 'AS-2026-103 R0', 'AS-2026-102 R0', 'AS-2026-101 R0', 'AS-2026-009 R0'])
  })

  it('shows value, deposited and what is still to be paid', () => {
    const alpha = rows.find((r) => r.customer === 'Alpha')
    expect(alpha).toMatchObject({ value: 100000, toBePaid: 50000 })
    expect(alpha?.deposit.paid).toBe(50000)
  })

  it('filters by status and by text, and counts each status', () => {
    expect(filterRegister(rows, 'accepted', '').map((r) => r.customer)).toEqual(['Gamma', 'Alpha', 'Delta'])
    expect(filterRegister(rows, 'all', 'beta').map((r) => r.orderNo)).toEqual(['AS-2026-102'])
    expect(filterRegister(rows, 'all', '103')).toHaveLength(2)
    expect(registerCounts(rows)).toEqual({ all: 5, draft: 0, sent: 1, accepted: 3, rejected: 0, revised: 1 })
  })

  it('sums only accepted quotes that are still open', () => {
    expect(acceptedTotals(rows)).toEqual({ count: 2, value: 190000, deposited: 60000, toBePaid: 130000 })
  })

  it('renders the register, including with no quotes', () => {
    const html = renderToString(<QuotesRegister quotes={quotes} currentId={quotes[0].id} onOpen={() => undefined} />)
    expect(html).toContain('AS-2026-103')
    expect(html).toContain('Awaiting deposit')
    expect(html).toContain('Closed')
    expect(renderToString(<QuotesRegister quotes={[]} currentId="" onOpen={() => undefined} />)).toContain('No quotes yet.')
  })
})
