import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { cloneAsNew, newItem, newQuote, reviseQuote } from '../data/factory'
import { withStatusDefaults } from '../domain/status'
import type { Quote } from '../domain/types'
import { ListTabs, ToOrderPanel } from './ToOrderPanel'
import { setOrdered, toOrderCounts, toOrderProjects } from './toOrder'

function quote(number: string, extra: Partial<Quote> = {}): Quote {
  const q = newQuote()
  q.quoteNumber = number
  q.client.name = 'Customer ' + number
  q.items = [newItem({ name: 'Sofa', brand: 'RH', quantity: 1, unitPrice: 100000 }), newItem({ name: 'Rug', brand: 'West Elm', quantity: 2, unitPrice: 50000 })]
  return { ...q, ...extra }
}
// net 200,000 at 50% -> deposit 100,000 required
const ready = (number: string, extra: Partial<Quote> = {}) => quote(number, { status: 'accepted', acceptedOn: '2026-10-01', depositPaid: 100000, ...extra })

describe('what is ready to order', () => {
  it('needs Accepted and a deposit paid in full', () => {
    expect(toOrderProjects([ready('AS-2026-101')])).toHaveLength(1)
    expect(toOrderProjects([ready('AS-2026-101', { depositPaid: 99999 })])).toHaveLength(0) // part paid
    expect(toOrderProjects([ready('AS-2026-101', { depositPaid: 0 })])).toHaveLength(0) // awaiting deposit
    expect(toOrderProjects([ready('AS-2026-101', { status: 'sent' })])).toHaveLength(0)
    expect(toOrderProjects([ready('AS-2026-101', { status: 'rejected' })])).toHaveLength(0)
    expect(toOrderProjects([ready('AS-2026-101', { closed: true })])).toHaveLength(0)
  })

  it('takes a quote that asks for no deposit as soon as it is Accepted', () => {
    expect(toOrderProjects([ready('AS-2026-102', { depositPercent: 0, depositPaid: 0 })])).toHaveLength(1)
  })

  it('lists the items to order without prices, and skips blank rows', () => {
    const q = ready('AS-2026-103')
    q.items.push(newItem())
    const [p] = toOrderProjects([q])
    expect(p.pending.map((i) => `${i.name} x${i.quantity}`)).toEqual(['Sofa x1', 'Rug x2'])
    expect(JSON.stringify(p)).not.toMatch(/unitPrice|100000|50000/)
    expect(p).toMatchObject({ number: 'AS-2026-103', customer: 'Customer AS-2026-103' })
  })

  it('sorts by quote number, oldest first', () => {
    expect(toOrderProjects([ready('AS-2026-110'), ready('AS-2026-102'), ready('AS-2026-101')]).map((p) => p.number)).toEqual(['AS-2026-101', 'AS-2026-102', 'AS-2026-110'])
  })
})

describe('revisions', () => {
  const accepted = ready('AS-2026-120')

  it('keeps ordering from the accepted version while a new revision is still a Draft, and says so', () => {
    const { old, next } = reviseQuote(accepted)
    const [p] = toOrderProjects([old, next])
    expect(p).toMatchObject({ quoteId: accepted.id, revision: 0, revisionInProgress: 1 })
  })

  it('swaps to the new revision once it is Accepted', () => {
    const { old, next } = reviseQuote(accepted)
    const [p] = toOrderProjects([old, { ...next, status: 'accepted', acceptedOn: '2026-10-20' }])
    expect(p).toMatchObject({ quoteId: next.id, revision: 1 })
    expect(p.revisionInProgress).toBeUndefined()
  })

  it('shows nothing when the newest revision was rejected or closed', () => {
    const { old, next } = reviseQuote(accepted)
    expect(toOrderProjects([old, { ...next, status: 'rejected' }])).toHaveLength(0)
    expect(toOrderProjects([old, { ...next, closed: true }])).toHaveLength(0)
  })

  it('does not order from an earlier version that was never accepted', () => {
    const draftOnly = quote('AS-2026-121', { status: 'revised', depositPaid: 100000 })
    const { next } = reviseQuote(draftOnly)
    expect(toOrderProjects([draftOnly, next])).toHaveLength(0)
  })

  it('counts the deposit received on the newest version', () => {
    const { old, next } = reviseQuote({ ...accepted, depositPaid: 0 })
    expect(toOrderProjects([old, { ...next, depositPaid: 100000 }])).toHaveLength(1)
  })

  it('keeps "ordered" marks on a revision, but not on a plain copy', () => {
    const marked = setOrdered(accepted, accepted.items[0].id, true, '2026-10-22')
    expect(reviseQuote(marked).next.items[0].orderedOn).toBe('2026-10-22')
    expect(cloneAsNew(marked).items[0].orderedOn).toBeUndefined()
  })
})

describe('marking items ordered', () => {
  it('moves an item from to-order to ordered, and back', () => {
    const q = ready('AS-2026-130')
    const marked = setOrdered(q, q.items[0].id, true, '2026-10-23')
    const [p] = toOrderProjects([marked])
    expect(p.pending.map((i) => i.name)).toEqual(['Rug'])
    expect(p.ordered.map((i) => i.name)).toEqual(['Sofa'])
    expect(toOrderCounts([p])).toEqual({ items: 1, quotes: 1 })
    const undone = setOrdered(marked, q.items[0].id, false, '2026-10-23')
    expect(toOrderProjects([undone])[0].pending).toHaveLength(2)
  })

  it('stops counting a quote once everything is ordered', () => {
    let q = ready('AS-2026-131')
    for (const i of q.items) q = setOrdered(q, i.id, true, '2026-10-23')
    expect(toOrderCounts(toOrderProjects([q]))).toEqual({ items: 0, quotes: 0 })
  })
})

describe('older quotes', () => {
  it('that were Accepted before the accepted-date existed still count', () => {
    const { acceptedOn, ...old } = ready('AS-2026-140')
    void acceptedOn
    const loaded = withStatusDefaults({ ...old, updatedAt: '2026-09-30T10:00:00.000Z' })
    expect(loaded.acceptedOn).toBe('2026-09-30')
    expect(toOrderProjects([loaded])).toHaveLength(1)
  })
})

describe('To order panel', () => {
  const tabs = <ListTabs tab="toorder" onTab={() => undefined} toOrder={2} />
  const none = () => undefined

  it('shows the items, the quote and the buttons', () => {
    let q = ready('AS-2026-150')
    q = setOrdered(q, q.items[1].id, true, '2026-10-22')
    const html = renderToString(<ToOrderPanel projects={toOrderProjects([q])} tabs={tabs} loaded onMark={none} onOpenQuote={none} />)
    expect(html).toContain('AS-2026-150')
    expect(html).toContain('Sofa')
    expect(html).toContain('Open quote')
    expect(html).toContain('to-done')
    expect(html).toContain('ordered 2026-10-22')
    expect(html).not.toContain('100,000')
  })

  it('explains an empty list', () => {
    expect(renderToString(<ToOrderPanel projects={[]} tabs={tabs} loaded onMark={none} onOpenQuote={none} />)).toContain('Nothing to order yet')
    expect(renderToString(<ToOrderPanel projects={[]} tabs={tabs} loaded={false} onMark={none} onOpenQuote={none} />)).toContain('Loading your quotes')
  })
})
