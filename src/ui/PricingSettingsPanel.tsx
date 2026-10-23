import { DEFAULT_PRICING_SETTINGS } from '../domain/pricing'
import type { PricingSettings } from '../domain/types'

interface Field {
  key: keyof PricingSettings
  label: string
  unit: string
  percent?: boolean
}

const FIELDS: Field[] = [
  { key: 'exchangeRateThbPerUsd', label: 'Exchange rate', unit: 'THB/USD' },
  { key: 'usSalesTax', label: 'US sales tax', unit: '%', percent: true },
  { key: 'originChargeUsd', label: 'Origin charge', unit: 'USD' },
  { key: 'oceanFreightUsd', label: 'Ocean freight (USA-TH)', unit: 'USD' },
  { key: 'insuranceRate', label: 'Insurance (of shipment value)', unit: '%', percent: true },
  { key: 'containerCapacityCbm', label: "40'FT container capacity", unit: 'CBM' },
  { key: 'loadingFactor', label: 'Loading factor', unit: '×' },
  { key: 'importDutyRate', label: 'Import duty', unit: '%', percent: true },
  { key: 'vatRate', label: 'TH VAT rate', unit: '%', percent: true },
  { key: 'handlingRate', label: 'Handling charge', unit: '%', percent: true },
  { key: 'haulageThb', label: 'Haulage charge', unit: 'THB' },
  { key: 'customsClearanceThb', label: 'Customs clearance', unit: 'THB' },
  { key: 'cubicInchesPerCbm', label: '1 CBM', unit: 'inches³' },
  { key: 'roundUpStepThb', label: 'Round suggested price up to', unit: 'THB' },
]

const num = (v: string): number => (v === '' ? 0 : Number(v) || 0)

export function PricingSettingsPanel({ value, onChange }: { value: PricingSettings; onChange: (s: PricingSettings) => void }) {
  return (
    <details className="panel">
      <summary>Pricing assumptions (cost calculator)</summary>
      <p className="muted">Copied from the Assumption sheet of ARCHII WORKING SHEET.xlsx. They apply to every quote on this computer.</p>
      <div className="settings-grid">
        {FIELDS.map((f) => (
          <label key={f.key}>
            {f.label} <span className="unit">({f.unit})</span>
            <input
              type="number"
              step="any"
              min={0}
              value={f.percent ? Number((value[f.key] * 100).toFixed(4)) : value[f.key]}
              onChange={(e) => onChange({ ...value, [f.key]: f.percent ? num(e.target.value) / 100 : num(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <button type="button" onClick={() => onChange({ ...DEFAULT_PRICING_SETTINGS })}>Reset to workbook values</button>
    </details>
  )
}
