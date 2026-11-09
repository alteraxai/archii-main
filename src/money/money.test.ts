import { describe, expect, it } from 'vitest'
import {
  amountOn, balances, checks, entriesFor, flow, mergeOrderLinks, mergeQuotes, outlook, parseMoneyFile, quoteForOrder, quoteKey, quoteMoney,
  partners, rate2, realRate, repairBook, roundEnd, runningBalances, sendHint, shareFor, toMoneyFile, transferRate,
  type MoneyBook, type MoneyEntry, type OrderLink,
} from './money'

const e = (p: Partial<MoneyEntry> & Pick<MoneyEntry, 'id' | 'kind'>): MoneyEntry => ({ date: '2026-06-01', side: 'th', amount: 0, who: '', note: '', quotes: [], ...p })

// A small copy of the workbook: two deposits, two transfers, shop purchases, startup money, one side job.
const entries: MoneyEntry[] = [
  e({ id: 'a', date: '2026-06-10', kind: 'customer', amount: 368390.3, quotes: [{ no: 'AS-2026-002' }] }),
  e({ id: 'b', date: '2026-06-12', kind: 'transfer', thbSent: 493200, usdReceived: 15000, purpose: 'startup' }),
  e({ id: 'c', date: '2026-09-17', kind: 'transfer', thbSent: 434610, usdReceived: 13000, purpose: 'orders' }),
  e({ id: 'd', date: '2026-05-30', kind: 'startup', side: 'us', amount: 15000 }),
  e({ id: 'f', date: '2026-06-14', kind: 'purchase', side: 'us', amount: -1573, who: 'RH', orderNo: '27313611', quotes: [{ no: 'AS-2026-002' }] }),
  e({ id: 'g', date: '2026-06-15', kind: 'purchase', side: 'us', amount: -283.4, who: 'CB2', orderNo: '147546916', quotes: [{ no: 'AS-2026-002' }, { no: 'AS-2026-003' }] }),
  e({ id: 'h', date: '2026-06-18', kind: 'other', side: 'us', amount: 400, who: 'Kik' }),
  e({ id: 'i', date: '2026-11-05', kind: 'shipping', side: 'us', amount: -400, who: 'Bew', quotes: [{ no: 'AS-2026-002' }] }),
]

describe('money book', () => {
  it('a transfer takes THB (and the fee) from Thailand and adds USD to the USA', () => {
    const t = e({ id: 't', kind: 'transfer', thbSent: 33000, usdReceived: 1000, feeThb: 300 })
    expect(amountOn(t, 'th')).toBe(-33300)
    expect(amountOn(t, 'us')).toBe(1000)
    expect(transferRate(t)).toBeCloseTo(33.3)
  })

  it('balances each side in its own currency and shows the part that is not ARCHII', () => {
    expect(balances(entries)).toEqual({ thb: 368390.3 - 493200 - 434610, usd: 15000 + 15000 + 13000 - 1573 - 283.4 + 400 - 400, otherThb: 0, otherUsd: 400 })
  })

  it('real rate = all THB that left / all USD that arrived', () => {
    expect(rate2(realRate(entries)!)).toBe(rate2((493200 + 434610) / 28000))
    expect(realRate([])).toBeUndefined()
  })

  it('flow totals each arrow', () => {
    const f = flow(entries)
    expect(f.customersThb).toBe(368390.3)
    expect(f.sentThb).toBe(927810)
    expect(f.receivedUsd).toBe(28000)
    expect(f.transfers).toBe(2)
    expect(f.shopsUsd).toBe(1856.4)
    expect(f.startupThUsd).toBe(15000)
    expect(f.startupUsUsd).toBe(15000)
    expect(f.shippingUsd).toBe(400)
  })

  it('an order for two quotes is split evenly until amounts are typed', () => {
    expect(shareFor(entries[5], 'AS-2026-003')).toBeCloseTo(141.7)
    const split = { ...entries[5], quotes: [{ no: 'AS-2026-002', amount: 200 }, { no: 'AS-2026-003', amount: 83.4 }] }
    expect(shareFor(split, 'AS-2026-003')).toBe(83.4)
    expect(shareFor(entries[0], 'AS-2026-002-1')).toBe(368390.3)
    expect(shareFor(entries[0], 'AS-2026-004')).toBe(0)
  })

  it('per quote: received, still to collect, cost at the real rate, margin', () => {
    const [q] = quoteMoney(entries, [{ no: 'AS-2026-002', customer: 'P', valueThb: 738920.6 }], 33)
    expect(q.receivedThb).toBe(368390.3)
    expect(q.toCollectThb).toBe(370530.3)
    expect(q.shopsUsd).toBe(1714.7)
    expect(q.shippingThb).toBe(13200)
    expect(q.costThb).toBe(Math.round((1714.7 * 33 + 13200) * 100) / 100)
    expect(q.marginThb).toBeCloseTo(738920.6 - q.costThb)
  })

  it('quote numbers ignore the revision suffix', () => {
    expect(quoteKey(' as-2026-005-0 ')).toBe('AS-2026-005')
    expect(quoteKey('Chaam House')).toBe('Chaam House')
    expect(mergeQuotes([{ no: 'AS-2026-002', customer: 'old', valueThb: 1 }], [{ no: 'AS-2026-002', customer: 'new', valueThb: 2 }])).toEqual([{ no: 'AS-2026-002', customer: 'new', valueThb: 2 }])
  })

  it('send hint rounds up to the next 100 USD, and is 0 when the USA has enough', () => {
    expect(sendHint(5230, 1000, 33)).toEqual({ neededUsd: 5230, haveUsd: 1000, sendUsd: 4300, sendThb: 141900 })
    expect(sendHint(500, 1000, 33).sendUsd).toBe(0)
  })

  it('finds the quote of a shop order only when there is exactly one', () => {
    const links: OrderLink[] = [
      { orderNo: '147546916', quoteNo: 'AS-2026-002', customer: '', shop: 'CB2', lines: 1 },
      { orderNo: '147546916', quoteNo: 'AS-2026-003', customer: '', shop: 'CB2', lines: 2 },
      { orderNo: 'MBH-18656', quoteNo: 'AS-2026-009', customer: '', shop: 'Haven', lines: 1 },
    ]
    expect(quoteForOrder(links, 'mbh 18656')).toBe('AS-2026-009')
    expect(quoteForOrder(links, '147546916')).toBeUndefined()
    expect(mergeOrderLinks(links, [{ orderNo: 'MBH18656', quoteNo: 'AS-2026-009-1', customer: '', shop: 'Haven', lines: 2 }]).find((l) => l.shop === 'Haven')?.lines).toBe(3)
  })

  it('check list: missing quote, unsplit order, unknown order, unpaid order, deposit not recorded, low calculator rate', () => {
    const book: MoneyBook = {
      entries: [
        ...entries,
        e({ id: 'x', kind: 'purchase', side: 'us', amount: -17119, who: 'RH', orderNo: 'H0357' }),
        e({ id: 'y', kind: 'customer', amount: 5000, who: 'Someone' }),
      ],
      quotes: [], orderLinks: [], planned: [],
    }
    const links: OrderLink[] = [
      { orderNo: '27313611', quoteNo: 'AS-2026-002', customer: '', shop: 'RH', lines: 1 },
      { orderNo: '147546916', quoteNo: 'AS-2026-002', customer: '', shop: 'CB2', lines: 1 },
      { orderNo: '358800692', quoteNo: '', customer: 'Chaam House', shop: 'Crate and Barrel', lines: 5 },
    ]
    const ids = checks(book, links, [{ no: 'AS-2026-101', customer: 'C', paidThb: 1000, date: '2026-11-01' }, { no: 'AS-2026-002', customer: 'P', paidThb: 1, date: '' }], 32.34).map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining(['noquote:x', 'split:g', 'unknown:x', 'unpaid:358800692', 'cust:y', 'deposit:AS-2026-101', 'rate']))
    expect(ids).not.toContain('deposit:AS-2026-002')
    expect(ids).not.toContain('unpaid:27313611')
  })

  it('each side sees its own entries plus every transfer, newest first, with a running balance', () => {
    expect(entriesFor(entries, 'us').map((x) => x.id)).toEqual(['i', 'c', 'h', 'g', 'f', 'b', 'd'])
    expect(entriesFor(entries, 'th').map((x) => x.id)).toEqual(['c', 'b', 'a'])
    const run = runningBalances(entries, 'th')
    expect(run.get('c')).toBe(balances(entries).thb)
    expect(run.has('d')).toBe(false)
  })

  it('outlook adds what customers owe to the planned items', () => {
    expect(outlook(1306823.8, [{ id: '1', label: '', amountThb: 120000 }, { id: '2', label: '', amountThb: -450000 }])).toBe(976823.8)
  })

  it('backup file round trip', () => {
    const book: MoneyBook = { entries, quotes: [], orderLinks: [], planned: [] }
    expect(parseMoneyFile(toMoneyFile(book))).toEqual(book)
    expect(() => parseMoneyFile('{"app":"archii-quote"}')).toThrow()
  })

  it('startup money per partner: put in, paid back, still owed', () => {
    const list = [
      e({ id: 's1', kind: 'startup', side: 'th', amount: 493200, who: 'A' }),
      e({ id: 's2', kind: 'startup', side: 'us', amount: 15000, who: 'B' }),
      e({ id: 's3', kind: 'startup', side: 'us', amount: -5000, who: 'B' }),
    ]
    expect(partners(list)).toEqual([
      { who: 'A', side: 'th', putIn: 493200, paidBack: 0, owed: 493200 },
      { who: 'B', side: 'us', putIn: 15000, paidBack: 5000, owed: 10000 },
    ])
  })

  it('end of the round: cash now + still to collect + planned, minus startup money owed = profit', () => {
    const list = [
      e({ id: 's1', kind: 'startup', side: 'th', amount: 100000 }),
      e({ id: 'c1', kind: 'customer', side: 'th', amount: 50000 }),
      e({ id: 's2', kind: 'startup', side: 'us', amount: 3000, who: 'B' }),
      e({ id: 'p1', kind: 'purchase', side: 'us', amount: -1000 }),
      e({ id: 'o1', kind: 'other', side: 'us', amount: 500 }),
    ]
    const r = roundEnd(list, [{ id: 'x', label: 'Ship', amountThb: -40000 }], 70000, 120000, 30)
    // cash 150,000 + 2,000 × 30 (the side job left out) = 210,000; end = 210,000 + 70,000 − 40,000; owed = 100,000 + 90,000
    expect(r).toEqual({ cashThb: 210000, toCollectThb: 70000, plannedThb: -40000, endThb: 240000, owedThb: 190000, profitThb: 50000, salesThb: 120000, profitPct: 41.7, freeNowThb: 170000 })
  })

  it('repairs the workbook book once: the startup money into Thailand and the shipping line', () => {
    const book: MoneyBook = { entries, quotes: [], orderLinks: [], planned: [{ id: 'wb-plan-1', label: 'US left after shipping cost', amountThb: 120000 }] }
    const { book: fixed, notes } = repairBook(book)
    expect(notes).toHaveLength(3) // startup money, shipping line, TH team (no RH H035… payment in this small book)
    const added = fixed.entries.find((x) => x.id === 'b-in')!
    expect(added).toMatchObject({ kind: 'startup', side: 'th', amount: 493200, date: '2026-06-12', who: 'TH team' })
    expect(balances(fixed.entries).thb).toBeCloseTo(368390.3 - 434610, 2)
    expect(fixed.planned[0].amountThb).toBe(-215500)
    // a second run changes nothing, even after the added entry is deleted
    const again = repairBook({ ...fixed, entries: fixed.entries.filter((x) => x.id !== 'b-in') })
    expect(again.notes).toEqual([])
    expect(again.book.entries.some((x) => x.id === 'b-in')).toBe(false)
  })

  it('on the same day money in counts before money out, so the balance does not dip', () => {
    const list = [
      e({ id: 'a', date: '2026-06-12', kind: 'transfer', thbSent: 493200, usdReceived: 15000 }),
      e({ id: 'a-in', date: '2026-06-12', kind: 'startup', amount: 493200 }),
    ]
    expect(runningBalances(list, 'th').get('a-in')).toBe(493200)
    expect(runningBalances(list, 'th').get('a')).toBe(0)
    expect(entriesFor(list, 'th').map((x) => x.id)).toEqual(['a', 'a-in'])
  })

  it('links the RH payment H03575529128807 to order 27507604 and AS-2026-005', () => {
    const rh = e({ id: 'r', kind: 'purchase', side: 'us', amount: -17119, who: 'RH', orderNo: 'H03575529128807' })
    const { book } = repairBook({ entries: [rh], quotes: [], orderLinks: [], planned: [] })
    expect(book.entries[0]).toMatchObject({ orderNo: '27507604', quotes: [{ no: 'AS-2026-005' }], note: 'RH ref H03575529128807' })
  })
})
