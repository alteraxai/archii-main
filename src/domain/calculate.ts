import { round2 } from './money'
import type { LineResult, Quote, QuoteItem, QuoteTotals } from './types'

/**
 * Quote rules:
 * - line total = quantity x unit price (VAT included)
 * - a discount applies to the line total, either a percentage or a fixed THB amount
 * - net total = subtotal - all discounts
 * - deposit = net total x deposit percent, balance = net total - deposit
 */
export function calculateLine(item: QuoteItem, warnings: string[] = []): LineResult {
  const lineTotal = round2(item.quantity * item.unitPrice)
  const label = item.name || 'Unnamed item'
  let discountAmount = 0

  if (item.discount.kind === 'percent') {
    if (item.discount.value < 0 || item.discount.value > 100) {
      warnings.push(`${label}: discount percentage must be between 0 and 100.`)
    }
    const pct = Math.min(Math.max(item.discount.value, 0), 100)
    discountAmount = round2((lineTotal * pct) / 100)
  } else if (item.discount.kind === 'amount') {
    if (item.discount.value < 0) warnings.push(`${label}: discount amount cannot be negative.`)
    if (item.discount.value > lineTotal) {
      warnings.push(`${label}: discount is larger than the line total, so it was limited to the line total.`)
    }
    discountAmount = round2(Math.min(Math.max(item.discount.value, 0), lineTotal))
  }

  return { itemId: item.id, lineTotal, discountAmount, lineNet: round2(lineTotal - discountAmount) }
}

export function calculateTotals(quote: Pick<Quote, 'items' | 'depositPercent'>): QuoteTotals {
  const warnings: string[] = []
  const lines = quote.items.map((item) => calculateLine(item, warnings))

  const subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0))
  const totalDiscount = round2(lines.reduce((sum, l) => sum + l.discountAmount, 0))
  const netTotal = round2(subtotal - totalDiscount)

  if (quote.depositPercent < 0 || quote.depositPercent > 100) {
    warnings.push('Deposit percentage must be between 0 and 100.')
  }
  const pct = Math.min(Math.max(quote.depositPercent, 0), 100)
  const deposit = round2((netTotal * pct) / 100)
  const balance = round2(netTotal - deposit)

  return { lines, subtotal, totalDiscount, netTotal, deposit, balance, warnings }
}
