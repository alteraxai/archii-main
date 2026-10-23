import { round2 } from './money'
import { calculateLine } from './calculate'
import { calculateSuggestedPrice } from './pricing'
import type { PricingSettings, QuoteItem } from './types'

export interface ProfitEstimate {
  /** Selling price for the line after discount, as on the quote (VAT included). */
  revenue: number
  /** Landed cost for the line: everything in the workbook price build-up except the handling charge. */
  cost: number
  profit: number
  /** Profit as a share of the selling price, 0 to 1 (can be negative). */
  margin: number
}

/**
 * Predicts the profit on one quote line, the way the workbook builds its price: the handling charge
 * (30% of the ex-work price) is the profit that sits on top of the landed cost.
 *
 *   landed cost = ex-work + freight + insurance + duty + VAT + local charge     (per unit)
 *   profit      = line total after discount - quantity x landed cost
 *
 * So at exactly the suggested price the profit equals the handling charge. Rounding the price up adds to
 * it, a discount takes from it, and a low price can make it negative. Returns undefined when the row has
 * no cost inputs yet.
 */
export function estimateProfit(item: QuoteItem, settings: PricingSettings): ProfitEstimate | undefined {
  const p = item.pricing
  if (!p || !(p.retailUsd > 0) || !(p.widthIn > 0 && p.depthIn > 0 && p.heightIn > 0)) return undefined
  if (!(item.unitPrice > 0) || !(item.quantity > 0)) return undefined
  const b = calculateSuggestedPrice(p, settings)
  const unitCost = b.exworkThb + b.freightThb + b.insuranceThb + b.dutyThb + b.vatThb + b.localChargeThb
  const cost = round2(unitCost * item.quantity)
  const revenue = calculateLine(item).lineNet
  const profit = round2(revenue - cost)
  return { revenue, cost, profit, margin: revenue > 0 ? profit / revenue : 0 }
}
