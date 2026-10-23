import { todayIso } from '../data/factory'
import { roundUpTo } from '../domain/money'
import { calculateSuggestedPrice } from '../domain/pricing'
import type { PricingInputs, PricingSettings, QuoteItem } from '../domain/types'
import { RUG_THICKNESS_IN, sizeFromSpec } from './size'
import type { ImportedProduct } from './types'

/**
 * Copies what the importer found into a product row. Quantity, lead time and discount are never
 * touched. The unit price is only filled in when it is still 0, so a typed price is never replaced.
 */
export function applyImport(
  item: QuoteItem,
  imp: ImportedProduct,
  settings: PricingSettings,
  opts: { onlyEmpty?: boolean } = {},
): { item: QuoteItem; notes: string[] } {
  const notes = [...imp.notes]
  const next: QuoteItem = { ...item, sourceUrl: imp.sourceUrl }

  // onlyEmpty is used for guesses taken from the link alone, so they never replace typed text.
  const canSet = (current: string | undefined) => !opts.onlyEmpty || !current
  if (imp.brand && canSet(item.brand)) next.brand = imp.brand
  if (imp.name && canSet(item.name)) next.name = imp.name
  if (imp.finish && canSet(item.finish)) next.finish = imp.finish
  if (imp.spec && canSet(item.spec)) next.spec = imp.spec
  if (imp.imageDataUrl && canSet(item.imageDataUrl)) next.imageDataUrl = imp.imageDataUrl
  if (imp.choices?.length && (!opts.onlyEmpty || !item.options?.length)) next.options = imp.choices
  if (imp.stock) next.stock = imp.stock
  if (imp.priceCurrency === 'USD' && imp.regularPrice) next.regularUsd = imp.regularPrice

  const pricing: PricingInputs = { ...(item.pricing ?? { retailUsd: 0, widthIn: 0, depthIn: 0, heightIn: 0 }) }
  if (imp.priceAmount !== undefined) {
    if (imp.priceCurrency === 'USD') {
      pricing.retailUsd = imp.priceAmount
      next.pricedOn = todayIso()
      // A price read from the screen already reflects the finish the shopper chose.
      if (imp.method !== 'extension') {
        notes.push('The page shows the price of the finish it opens with. Check it matches the finish you are quoting.')
      }
    } else {
      notes.push(
        `The page price is ${imp.priceAmount.toLocaleString('en-US')} ${imp.priceCurrency ?? '(currency unknown)'}, not USD. Enter the USD retail price in the cost calculator.`,
      )
    }
  }
  // The workbook's W/D/H are the product's own size (rugs lie flat, 0.5 in thick), so the size the
  // page gives is used for the cost calculator. A size already typed in the row is never replaced.
  const hasSize = (p: PricingInputs) => p.widthIn > 0 && p.depthIn > 0 && p.heightIn > 0
  if (!hasSize(pricing)) {
    const found = imp.dimensionsIn ?? sizeFromSpec(next.spec)
    if (found) {
      pricing.widthIn = found.widthIn
      pricing.depthIn = found.depthIn
      pricing.heightIn = found.heightIn
      const gone = notes.findIndex((n) => n.startsWith('No size was found'))
      if (gone >= 0) notes.splice(gone, 1)
      notes.push(
        `Calculator size taken from the product size, as in your workbook: W${found.widthIn} x D${found.depthIn} x H${found.heightIn} in${found.heightIn === RUG_THICKNESS_IN ? ' (rug, 0.5 in thick)' : ''}. Check it.`,
      )
    }
  }
  if (pricing.retailUsd > 0 || pricing.widthIn > 0) next.pricing = pricing
  if (pricing.retailUsd > 0 && !hasSize(pricing)) {
    notes.push('Enter width, depth and height (in inches) in the cost calculator to get a suggested unit price.')
  }

  if (next.unitPrice === 0 && pricing.retailUsd > 0 && hasSize(pricing)) {
    const suggested = calculateSuggestedPrice(pricing, settings).suggestedPrice
    next.unitPrice = roundUpTo(suggested, settings.roundUpStepThb)
    next.priceAuto = true
    notes.push('The unit price was suggested by the workbook cost formula from the product size. Review it before sending the quote.')
  }
  return { item: next, notes: [...new Set(notes)] }
}
