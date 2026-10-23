import { useState } from 'react'

interface Props {
  value: number
  onChange: (value: number) => void
  /** Digits after the decimal point shown when not editing. */
  decimals?: number
  ariaLabel?: string
}

/**
 * Number field that shows thousands separators (23,500) while you are not typing, and plain digits
 * while you are, so editing stays predictable. Commas typed or pasted in are ignored.
 */
export function MoneyInput({ value, onChange, decimals = 0, ariaLabel }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown =
    draft ??
    (value === 0
      ? '0'
      : value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: Math.max(decimals, 2) }))
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={shown}
      onFocus={(e) => {
        setDraft(value === 0 ? '' : String(value))
        e.target.select()
      }}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/,/g, '').replace(/[^0-9.]/g, '')
        setDraft(cleaned)
        onChange(cleaned === '' || cleaned === '.' ? 0 : Number(cleaned) || 0)
      }}
      onBlur={() => setDraft(null)}
    />
  )
}
