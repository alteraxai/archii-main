import { round2 } from '../domain/money'
import type { Quote } from '../domain/types'
import { orderCases } from '../orders/orders'
import { quoteKey, type AppDeposit, type OrderLink, type QuoteRecord } from './money'

export interface FromQuotes {
  /** Signed quotes from the quote generator and what they are worth. */
  quotes: QuoteRecord[]
  /** Deposits marked paid on the To order page. */
  deposits: AppDeposit[]
  /** Shop order numbers typed when items were marked ordered. */
  links: OrderLink[]
  /** USD the items still to order will cost at the shop (quoted price x quantity, plus US sales tax). */
  neededUsd: number
}

/** What the Money page needs from the quote generator, leaving out test quotes. Selling prices stay with the quotes; only totals come across. */
export function fromQuotes(all: Quote[], usSalesTax: number, testQuotes: string[] = []): FromQuotes {
  const test = new Set(testQuotes.map(quoteKey))
  const out: FromQuotes = { quotes: [], deposits: [], links: [], neededUsd: 0 }
  for (const c of orderCases(all)) {
    if (c.stage === 'sign' || test.has(quoteKey(c.number))) continue
    out.quotes.push({ no: c.number, customer: c.customer, valueThb: c.netTotal })
    const newest = all.filter((q) => q.quoteNumber.trim() === c.number).sort((a, b) => b.revision - a.revision)[0]
    if (c.deposit.paid > 0) out.deposits.push({ no: c.number, customer: c.customer, paidThb: c.deposit.paid, date: newest?.depositPaidDate || '' })
    if (c.stage === 'ready') {
      for (const i of c.pending) out.neededUsd += (i.quotedUsd ?? 0) * i.quantity * (1 + usSalesTax)
    }
    for (const i of c.ordered) {
      if (i.vendorOrderNo?.trim()) out.links.push({ orderNo: i.vendorOrderNo.trim(), quoteNo: c.number, customer: c.customer, shop: i.brand || 'Shop', lines: 1 })
    }
  }
  out.neededUsd = round2(out.neededUsd)
  return out
}
