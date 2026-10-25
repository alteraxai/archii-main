import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { cloneAsNew, newItem, newQuote, reviseQuote } from '../data/factory'
import { withStatusDefaults } from '../domain/status'
import type { Quote, SignedCopy } from '../domain/types'
import { ToOrderPage } from './ToOrderPage'
import {
  buyLink, optionsOf, orderCases, otherQuoteInFileName, quickAmounts, searchCases, sessionsFor, setOrdered, sortForPicker, splitDone, STAGE_LABEL, toOrderCounts, toOrderProjects, withDepositPaid, withDepositReceipt, withoutSignedCopy, withSignedCopy,
} from './orders'

const SIGNED: SignedCopy = { name: 'AS-signed.pdf', type: 'application/pdf', size: 120000, uploadedOn: '2026-10-02' }

function quote(number: string, extra: Partial<Quote> = {}): Quote {
  const q = newQuote()
  q.quoteNumber = number
  q.client.name = 'Customer ' + number
  q.items = [
    newItem({ name: 'Sofa', brand: 'RH', quantity: 1, unitPrice: 100000, sourceUrl: 'https://www.rh.com/sofa' }),
    newItem({ name: 'Rug', brand: 'West Elm', quantity: 2, unitPrice: 50000 }),
  ]
  return { ...q, ...extra }
}
// net 200,000 at 50% -> deposit 100,000 required
const ready = (number: string, extra: Partial<Quote> = {}) =>
  quote(number, { status: 'accepted', acceptedOn: '2026-10-01', depositPaid: 100000, signedCopy: SIGNED, ...extra })
const one = (q: Quote) => orderCases([q])[0]

describe('which stage a quote is at', () => {
  it('waits for the signed copy first, then the deposit, then the items', () => {
    expect(one(quote('AS-2026-101', { status: 'sent' })).stage).toBe('sign')
    expect(one(ready('AS-2026-101', { signedCopy: undefined })).stage).toBe('sign') // paid but not signed is still "sign"
    expect(one(ready('AS-2026-101', { depositPaid: 0 })).stage).toBe('deposit')
    expect(one(ready('AS-2026-101', { depositPaid: 99999 })).stage).toBe('deposit') // part paid
    expect(one(ready('AS-2026-101')).stage).toBe('ready')
  })

  it('asks for no deposit when the quote has none', () => {
    expect(one(ready('AS-2026-102', { depositPercent: 0, depositPaid: 0 })).stage).toBe('ready')
  })

  it('is done once every item has been ordered', () => {
    let q = ready('AS-2026-103')
    for (const i of q.items) q = setOrdered(q, i.id, true, '2026-10-23')
    expect(one(q).stage).toBe('done')
  })

  it('includes a Draft quote, because the status is set by hand and a signed quote may never have been marked Sent', () => {
    expect(one(quote('AS-2026-104'))).toMatchObject({ stage: 'sign', status: 'draft' })
  })

  it('leaves out blank quotes, rejected, closed and revised-away quotes', () => {
    expect(orderCases([{ ...quote('AS-2026-104'), items: [newItem()] }])).toHaveLength(0) // nothing to order yet
    expect(orderCases([ready('AS-2026-104', { status: 'rejected' })])).toHaveLength(0)
    expect(orderCases([ready('AS-2026-104', { closed: true })])).toHaveLength(0)
  })

  it('names the stages and lists ready quotes first', () => {
    const cases = orderCases([quote('AS-2026-105', { status: 'sent' }), ready('AS-2026-106', { depositPaid: 0 }), ready('AS-2026-107')])
    expect(sortForPicker(cases).map((c) => c.stage)).toEqual(['ready', 'deposit', 'sign'])
    expect(STAGE_LABEL.sign).toBe('Needs signed copy')
  })
})

describe('what Today counts', () => {
  it('counts only items that can be ordered now, signed and paid', () => {
    expect(toOrderProjects([ready('AS-2026-110')])).toHaveLength(1)
    expect(toOrderProjects([ready('AS-2026-110', { signedCopy: undefined })])).toHaveLength(0)
    expect(toOrderProjects([ready('AS-2026-110', { depositPaid: 0 })])).toHaveLength(0)
    expect(toOrderCounts(toOrderProjects([ready('AS-2026-110'), ready('AS-2026-111')]))).toEqual({ items: 4, quotes: 2 })
  })

  it('keeps a row that has no name but has something else in it, and calls it "Unnamed item"', () => {
    const q = ready('AS-2026-114')
    q.items.push(newItem({ brand: 'RH', sourceUrl: 'https://www.rh.com/x' }))
    const [p] = toOrderProjects([q])
    expect(p.pending.map((i) => i.name)).toEqual(['Sofa', 'Rug', 'Unnamed item'])
  })

  it('lists the items to order without prices, and skips blank rows', () => {
    const q = ready('AS-2026-112')
    q.items.push(newItem())
    const [p] = toOrderProjects([q])
    expect(p.pending.map((i) => `${i.name} x${i.quantity}`)).toEqual(['Sofa x1', 'Rug x2'])
    expect(JSON.stringify(p.pending)).not.toMatch(/unitPrice|100000|50000/) // the items carry no prices; only the deposit step shows its amount
  })

  it('stops counting a quote once everything is ordered', () => {
    let q = ready('AS-2026-113')
    for (const i of q.items) q = setOrdered(q, i.id, true, '2026-10-23')
    expect(toOrderCounts(toOrderProjects([q]))).toEqual({ items: 0, quotes: 0 })
  })
})

describe('signed copy and deposit', () => {
  it('uploading the signed copy marks a Sent quote Accepted, and keeps an earlier accepted date', () => {
    const sent = quote('AS-2026-120', { status: 'sent' })
    expect(withSignedCopy(sent, SIGNED)).toMatchObject({ status: 'accepted', acceptedOn: '2026-10-02', signedCopy: SIGNED })
    const earlier = ready('AS-2026-121', { signedCopy: undefined, acceptedOn: '2026-09-15' })
    expect(withSignedCopy(earlier, SIGNED).acceptedOn).toBe('2026-09-15')
  })

  it('the deposit slip is optional: added or taken off without changing the stage, and kept by a revision', () => {
    const slip = { key: 'receipt:x:1', name: 'slip.jpg', type: 'image/jpeg', size: 2000, uploadedOn: '2026-10-03' }
    const partly = quote('AS-2026-125', { status: 'accepted', acceptedOn: '2026-10-01', signedCopy: SIGNED, depositPaid: 0 })
    const withSlip = withDepositReceipt(partly, slip)
    expect(withSlip.depositReceipt).toEqual(slip)
    expect(one(withSlip).stage).toBe(one(partly).stage)
    expect(withDepositReceipt(withSlip, undefined).depositReceipt).toBeUndefined()
    expect(reviseQuote(withSlip).next.depositReceipt).toEqual(slip)
    expect(cloneAsNew(withSlip).depositReceipt).toBeUndefined()
  })

  it('removing the signed copy sends the quote back to "needs signed copy"', () => {
    expect(one(withoutSignedCopy(ready('AS-2026-122'))).stage).toBe('sign')
  })

  it('marking the deposit paid moves a quote on, and an amount of zero clears the date', () => {
    const waiting = ready('AS-2026-123', { depositPaid: 0 })
    expect(one(waiting).stage).toBe('deposit')
    const paid = withDepositPaid(waiting, 100000, '2026-10-20')
    expect(paid).toMatchObject({ depositPaid: 100000, depositPaidDate: '2026-10-20' })
    expect(one(paid).stage).toBe('ready')
    expect(withDepositPaid(paid, 0, '2026-10-21')).toMatchObject({ depositPaid: 0, depositPaidDate: '' })
  })

  it('offers quick amounts: the deposit percent, what is left of it, and the whole quote', () => {
    // net 200,000 at 50% -> 100,000
    const c = one(ready('AS-2026-125', { depositPaid: 0 }))
    expect(quickAmounts(c)).toEqual([{ key: 'deposit', label: '50%', amount: 100000 }, { key: 'full', label: '100%', amount: 200000 }])
    const part = one(ready('AS-2026-126', { depositPaid: 40000 }))
    expect(quickAmounts(part).map((q) => [q.key, q.amount])).toEqual([['deposit', 100000], ['rest', 60000], ['full', 200000]])
    // a quote whose deposit is the whole price has no separate 100% button; no deposit asked means no deposit button
    expect(quickAmounts(one(ready('AS-2026-127', { depositPercent: 100, depositPaid: 0 }))).map((q) => q.key)).toEqual(['deposit'])
    expect(quickAmounts(one(ready('AS-2026-128', { depositPercent: 0, depositPaid: 0 }))).map((q) => q.key)).toEqual(['full'])
    expect(quickAmounts(one(ready('AS-2026-129', { depositPercent: 33.5, depositPaid: 0 })))[0].label).toBe('33.5%')
  })

  it('older accepted quotes with no signed copy are asked for one', () => {
    const { signedCopy, ...old } = ready('AS-2026-124')
    void signedCopy
    expect(one(withStatusDefaults({ ...old, updatedAt: '2026-09-30T10:00:00.000Z' })).stage).toBe('sign')
  })
})

describe('a signed copy named for another quote', () => {
  it('is noticed from the file name', () => {
    expect(otherQuoteInFileName('ARCHII Quotation AS-2026-103 (2).pdf', 'AS-2026-101')).toBe('AS-2026-103')
    expect(otherQuoteInFileName('ARCHII Quotation AS-2026-101 signed.pdf', 'AS-2026-101')).toBeUndefined()
    expect(otherQuoteInFileName('as-2026-101.jpg', 'AS-2026-101')).toBeUndefined()
    expect(otherQuoteInFileName('scan 0042.pdf', 'AS-2026-101')).toBeUndefined()
  })
})

describe('revisions', () => {
  const accepted = ready('AS-2026-130')

  it('keeps ordering from the accepted version while a new revision is still a Draft, and says so', () => {
    const { old, next } = reviseQuote(accepted)
    expect(orderCases([old, next])[0]).toMatchObject({ quoteId: accepted.id, revision: 0, revisionInProgress: 1, stage: 'ready' })
  })

  it('needs the new revision to be signed again once it is Accepted', () => {
    const { old, next } = reviseQuote(accepted)
    const c = orderCases([old, { ...next, status: 'accepted', acceptedOn: '2026-10-20' }])[0]
    expect(c).toMatchObject({ quoteId: next.id, revision: 1, stage: 'sign' })
  })

  it('keeps "ordered" marks and order numbers on a revision, but not on a plain copy', () => {
    const marked = setOrdered(accepted, accepted.items[0].id, true, '2026-10-22', 'WE-123')
    expect(reviseQuote(marked).next.items[0]).toMatchObject({ orderedOn: '2026-10-22', vendorOrderNo: 'WE-123' })
    expect(cloneAsNew(marked).items[0]).toMatchObject({ orderedOn: undefined, vendorOrderNo: undefined })
    expect(cloneAsNew(marked).signedCopy).toBeUndefined()
  })

  it('shows nothing when the newest revision was rejected or closed', () => {
    const { old, next } = reviseQuote(accepted)
    expect(orderCases([old, { ...next, status: 'rejected' }])).toHaveLength(0)
    expect(orderCases([old, { ...next, closed: true }])).toHaveLength(0)
  })
})

describe('marking items ordered', () => {
  it('moves an item to ordered with the shop order number, and back', () => {
    const q = ready('AS-2026-140')
    const marked = setOrdered(q, q.items[0].id, true, '2026-10-23', '  RH-4411 ')
    const [p] = toOrderProjects([marked])
    expect(p.pending.map((i) => i.name)).toEqual(['Rug'])
    expect(p.ordered[0]).toMatchObject({ name: 'Sofa', orderedOn: '2026-10-23', vendorOrderNo: 'RH-4411' })
    const undone = setOrdered(marked, q.items[0].id, false, '2026-10-23', 'ignored')
    expect(toOrderProjects([undone])[0].pending).toHaveLength(2)
    expect(undone.items[0].vendorOrderNo).toBeUndefined()
  })

  it('the Buy button opens the saved product link with the item id after the #, or nothing when there is none', () => {
    const [p] = toOrderProjects([ready('AS-2026-141')])
    expect(buyLink(p.pending[0])).toBe(`https://www.rh.com/sofa#archii=${p.pending[0].id}`)
    expect(buyLink(p.pending[1])).toBeUndefined()
    // a link that already has a # part keeps only its own address
    expect(buyLink({ ...p.pending[0], sourceUrl: 'https://www.rh.com/sofa?x=1#reviews' })).toBe(`https://www.rh.com/sofa?x=1#archii=${p.pending[0].id}`)
  })
})

describe('what the extension shows on the shop page', () => {
  it('uses the saved choices, or splits the old finish and size text into lines', () => {
    expect(optionsOf({ options: [{ label: 'Fabric', value: 'Dusty Blush' }], finish: 'ignored', spec: 'ignored' })).toEqual([{ label: 'Fabric', value: 'Dusty Blush' }])
    expect(optionsOf({ finish: 'Oak / Dusty Blush fabric', spec: 'H30 x W72"' })).toEqual([
      { label: 'Finish', value: 'Oak' },
      { label: 'Finish', value: 'Dusty Blush fabric' },
      { label: 'Size', value: 'H30 x W72"' },
    ])
    expect(optionsOf({ finish: '', spec: '' })).toEqual([])
  })

  it('makes one session per item that can be bought now, with no customer name and no THB prices', () => {
    const q = ready('AS-2026-150')
    q.items[0].options = [{ label: 'Finish', value: 'Walnut' }]
    q.items[0].pricing = { retailUsd: 1899, widthIn: 0, depthIn: 0, heightIn: 0 }
    q.items[0].pricedOn = '2026-10-12'
    q.items[0].regularUsd = 2499
    const waiting = quote('AS-2026-151', { status: 'sent' })
    const sessions = sessionsFor(orderCases([q, waiting]))
    expect(sessions.map((s) => s.name)).toEqual(['Sofa', 'Rug']) // nothing from the quote that is still waiting for its signature
    expect(sessions[0]).toMatchObject({ number: 'AS-2026-150', quantity: 1, options: [{ label: 'Finish', value: 'Walnut' }], quotedUsd: 1899, regularUsd: 2499, pricedOn: '2026-10-12', madeOn: q.createdAt.slice(0, 10) })
    expect(JSON.stringify(sessions)).not.toMatch(/Customer|unitPrice|100000/)
  })
})

describe('the list of quotes', () => {
  const allOrdered = (q: Quote) => q.items.reduce((acc, it) => setOrdered(acc, it.id, true, '2026-10-05'), q)
  const cases = orderCases([
    quote('AS-2026-201', { issueDate: '2026-10-20' }),
    ready('AS-2026-202', { issueDate: '2026-10-21' }),
    allOrdered(ready('AS-2026-203', { issueDate: '2026-10-01' })),
    allOrdered(ready('AS-2026-204', { issueDate: '2026-10-15' })),
  ])

  it('keeps the date printed on the quote', () => {
    expect(cases.find((c) => c.number === 'AS-2026-201')?.issueDate).toBe('2026-10-20')
  })

  it('puts quotes with everything ordered apart, newest first', () => {
    const { open, done } = splitDone(cases)
    expect(open.map((c) => c.number)).toEqual(['AS-2026-201', 'AS-2026-202'])
    expect(done.map((c) => c.number)).toEqual(['AS-2026-204', 'AS-2026-203'])
  })

  it('finds quotes by number, customer or item, every word counting', () => {
    expect(searchCases(cases, '').length).toBe(4)
    expect(searchCases(cases, 'as-2026-202').map((c) => c.number)).toEqual(['AS-2026-202'])
    expect(searchCases(cases, 'customer as-2026-203').map((c) => c.number)).toEqual(['AS-2026-203'])
    expect(searchCases(cases, 'west elm rug').length).toBe(4)
    expect(searchCases(cases, 'nothing like this')).toEqual([])
  })
})

describe('the page', () => {
  it('renders before any quote is loaded', () => {
    const html = renderToString(<ToOrderPage />)
    expect(html).toContain('Quotes')
    expect(html).toContain('Loading your quotes')
  })
})
