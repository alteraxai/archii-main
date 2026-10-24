import { useRef, useState } from 'react'
import { formatThb, round2, roundUpTo } from '../domain/money'
import { calculateSuggestedPrice } from '../domain/pricing'
import { estimateProfit } from '../domain/profit'
import type { DiscountKind, PricingInputs, PricingSettings, QuoteItem } from '../domain/types'
import { fileToResizedDataUrl } from './imageUtils'
import { MoneyInput } from './MoneyInput'

export interface ImportStatus {
  busy: boolean
  error?: string
  notes: string[]
}

interface Props {
  item: QuoteItem
  index: number
  count: number
  lineNet: number
  pricingSettings: PricingSettings
  importStatus?: ImportStatus
  onChange: (item: QuoteItem) => void
  onRemove: () => void
  onDuplicate: () => void
  onMove: (direction: -1 | 1) => void
}

const EMPTY_PRICING: PricingInputs = { retailUsd: 0, widthIn: 0, depthIn: 0, heightIn: 0 }
const num = (v: string): number => (v === '' ? 0 : Number(v) || 0)

export function ItemCard({ item, index, count, lineNet, pricingSettings, importStatus, onChange, onRemove, onDuplicate, onMove }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [imageError, setImageError] = useState('')
  const set = <K extends keyof QuoteItem>(key: K, value: QuoteItem[K]) => onChange({ ...item, [key]: value })
  const pricing = item.pricing ?? EMPTY_PRICING
  /**
   * Saves a calculator input. While the unit price is empty (0) or was filled in by the calculator, it follows
   * the calculator: complete inputs give the rounded suggested price. A price you typed is never replaced.
   */
  const setPricing = (patch: Partial<PricingInputs>) => {
    const next = { ...pricing, ...patch }
    const complete = next.retailUsd > 0 && next.widthIn > 0 && next.depthIn > 0 && next.heightIn > 0
    if (complete && (item.unitPrice === 0 || item.priceAuto)) {
      const price = roundUpTo(calculateSuggestedPrice(next, pricingSettings).suggestedPrice, pricingSettings.roundUpStepThb)
      onChange({ ...item, pricing: next, unitPrice: price, priceAuto: true })
    } else {
      onChange({ ...item, pricing: next })
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    try {
      setImageError('')
      set('imageDataUrl', await fileToResizedDataUrl(file))
    } catch (e) {
      setImageError(e instanceof Error ? e.message : 'Could not read the image.')
    }
  }

  const hasPricing = pricing.retailUsd > 0
  const breakdown = hasPricing ? calculateSuggestedPrice(pricing, pricingSettings) : null
  const rounded = breakdown ? roundUpTo(breakdown.suggestedPrice, pricingSettings.roundUpStepThb) : 0

  const profit = estimateProfit(item, pricingSettings)
  const profitText = profit
    ? `${profit.profit.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} (${(profit.margin * 100).toFixed(1)}%)`
    : 'Needs price, size and USD price'

  return (
    <article className="item-card">
      <header className="item-head">
        <strong>Item {index + 1}</strong>
        <span className="muted">
          {item.pricing?.retailUsd ? (
            <>
              Sale ${item.pricing.retailUsd.toLocaleString('en-US')} · ฿{Math.round(item.pricing.retailUsd * pricingSettings.exchangeRateThbPerUsd).toLocaleString('en-US')}
              {item.regularUsd ? <span className="regular-price">(Regular ${item.regularUsd.toLocaleString('en-US')})</span> : null}
            </>
          ) : (
            `Line total after discount: ${formatThb(lineNet)} THB`
          )}
        </span>
        <div className="item-actions">
          {item.sourceUrl && /^https?:\/\//i.test(item.sourceUrl) ? (
            <a className="button-link" href={item.sourceUrl} target="_blank" rel="noreferrer">Product link</a>
          ) : null}
          <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move up">↑</button>
          <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Move down">↓</button>
          <button type="button" onClick={onDuplicate}>Duplicate</button>
          <button type="button" className="danger" onClick={onRemove}>{count === 1 ? 'Clear' : 'Remove'}</button>
        </div>
      </header>

      {importStatus?.error ? <p className="error">{importStatus.error}</p> : null}

      <div className="item-body">
        <div className="photo">
          {/* click the photo to choose another one (the Replace and Remove buttons were taken away to keep the row tidy) */}
          {item.imageDataUrl ? (
            <img src={item.imageDataUrl} alt="" className="photo-pick" title="Click to choose another photo" onClick={() => fileRef.current?.click()} />
          ) : (
            <button type="button" className="photo-empty photo-pick" title="Click to add a photo" onClick={() => fileRef.current?.click()}>No photo · add</button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          {imageError ? <p className="error">{imageError}</p> : null}
        </div>

        <div className="fields">
          <label>Brand<input value={item.brand} onChange={(e) => set('brand', e.target.value)} /></label>
          <label className="wide">Product name<input value={item.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label>Specification<input value={item.spec} onChange={(e) => set('spec', e.target.value)} /></label>
          <label className="wide">Finish & options<input value={item.finish} onChange={(e) => set('finish', e.target.value)} /></label>
          <label>Quantity
            <input type="number" min={1} step={1} value={item.quantity} onChange={(e) => set('quantity', num(e.target.value))} />
          </label>
          <label>Unit price (THB, VAT incl.)
            <MoneyInput value={item.unitPrice} onChange={(v) => onChange({ ...item, unitPrice: v, priceAuto: false })} decimals={2} />
          </label>
          <label>Discount
            <select
              value={item.discount.kind}
              onChange={(e) => set('discount', { kind: e.target.value as DiscountKind, value: e.target.value === 'none' ? 0 : item.discount.value })}
            >
              <option value="none">None</option>
              <option value="percent">Percent (%)</option>
              <option value="amount">Amount (THB)</option>
            </select>
          </label>
          {item.discount.kind !== 'none' ? (
            <label>{item.discount.kind === 'percent' ? 'Discount %' : 'Discount THB'}
              {item.discount.kind === 'amount' ? (
                <MoneyInput value={item.discount.value} onChange={(v) => set('discount', { ...item.discount, value: v })} decimals={2} />
              ) : (
                <input type="number" min={0} step="any" value={item.discount.value} onChange={(e) => set('discount', { ...item.discount, value: num(e.target.value) })} />
              )}
            </label>
          ) : null}
          {item.discount.kind !== 'none' && item.discount.value > 0 && item.quantity > 0 ? (
            <button
              type="button"
              className="apply-discount"
              title="Use the price after discount as the unit price and clear the discount, so the quote shows one price"
              onClick={() => onChange({ ...item, unitPrice: round2(lineNet / item.quantity), priceAuto: false, discount: { kind: 'none', value: 0 } })}
            >
              Apply {formatThb(round2(lineNet / item.quantity))}
            </button>
          ) : null}
          <label title="The handling charge in your workbook (30% of ex-work) is the profit. Profit here = line total after discount minus the landed cost (ex-work, freight, insurance, duty, VAT, local charge). At exactly the suggested price it equals the handling charge.">Estimated profit (THB)
            <input readOnly className="profit-box" value={profitText} />
          </label>
          <label>Availability<input value={item.stock ?? ''} placeholder="e.g. In stock" onChange={(e) => set('stock', e.target.value)} /></label>
        </div>
      </div>

      <details className="calc">
        <summary>Cost calculator (suggested price from the workbook formula)</summary>
        <p className="muted">Size in inches, as in your workbook: the product's own size. Rugs lie flat: feet x 12, 0.5 in thick.</p>
        <div className="calc-grid">
          <label>Retail price (USD)<MoneyInput value={pricing.retailUsd} onChange={(v) => setPricing({ retailUsd: v })} decimals={2} /></label>
          <label>Height (in)<input type="number" min={0} step="any" value={pricing.heightIn} onChange={(e) => setPricing({ heightIn: num(e.target.value) })} /></label>
          <label>Width (in)<input type="number" min={0} step="any" value={pricing.widthIn} onChange={(e) => setPricing({ widthIn: num(e.target.value) })} /></label>
          <label>Depth (in)<input type="number" min={0} step="any" value={pricing.depthIn} onChange={(e) => setPricing({ depthIn: num(e.target.value) })} /></label>
        </div>
        {breakdown ? (
          <>
            <table className="breakdown">
              <tbody>
                <tr><td>Ex-work (retail + US tax) × exchange rate</td><td>{formatThb(breakdown.exworkThb)}</td></tr>
                <tr><td>Volume</td><td>{breakdown.cbm.toFixed(5)} CBM</td></tr>
                <tr><td>Freight allocated</td><td>{formatThb(breakdown.freightThb)}</td></tr>
                <tr><td>Insurance</td><td>{formatThb(breakdown.insuranceThb)}</td></tr>
                <tr><td>Import duty</td><td>{formatThb(breakdown.dutyThb)}</td></tr>
                <tr><td>VAT</td><td>{formatThb(breakdown.vatThb)}</td></tr>
                <tr><td>TH local charge</td><td>{formatThb(breakdown.localChargeThb)}</td></tr>
                <tr><td>Handling charge</td><td>{formatThb(breakdown.handlingThb)}</td></tr>
                <tr className="sum"><td>Suggested unit price (THB, VAT incl.)</td><td>{formatThb(breakdown.suggestedPrice)}</td></tr>
              </tbody>
            </table>
            <div className="calc-actions">
              <button type="button" onClick={() => onChange({ ...item, unitPrice: rounded, priceAuto: false })}>
                Set unit price: {formatThb(rounded)} (rounded up to {pricingSettings.roundUpStepThb})
              </button>
              <button type="button" onClick={() => onChange({ ...item, unitPrice: Math.round(breakdown.suggestedPrice * 100) / 100, priceAuto: false })}>
                Set unit price: {formatThb(breakdown.suggestedPrice)} (exact)
              </button>
            </div>
          </>
        ) : (
          <p className="muted">Enter the USD retail price and the product size to see a suggested price.</p>
        )}
      </details>
    </article>
  )
}
