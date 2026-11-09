import type { Side } from './money'

/** "฿1,203,247" / "$15,000" / "$283.40": decimals only when the amount has cents. */
export function money(n: number, side: Side, opts: { sign?: boolean; whole?: boolean } = {}): string {
  const abs = Math.abs(n)
  const cents = !opts.whole && Math.round(abs * 100) % 100 !== 0
  const digits = abs.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })
  const sign = n < 0 ? '−' : opts.sign && n > 0 ? '+' : ''
  return `${sign}${side === 'th' ? '฿' : '$'}${digits}`
}

/** The same amount in the other currency, at `rate` THB per USD: "≈ $10,088" under a THB figure, "≈ ฿335,526" under a USD one. */
export function inOther(n: number, side: Side, rate: number): string {
  if (!(rate > 0)) return ''
  return '≈ ' + money(side === 'th' ? n / rate : n * rate, side === 'th' ? 'us' : 'th', { whole: true })
}

/** Every amount is shown in US dollars (the user's choice). A Thai amount is converted at `rate` THB per USD. */
export function usd(n: number, side: Side, rate: number, opts: { sign?: boolean; whole?: boolean } = {}): string {
  return money(side === 'us' || !(rate > 0) ? n : n / rate, 'us', opts)
}

/** The small baht figure under a dollar amount: the real amount for Thailand, "≈" a conversion for the USA. */
export function thbSmall(n: number, side: Side, rate: number, opts: { sign?: boolean } = {}): string {
  if (side === 'th') return money(n, 'th', { whole: true, ...opts })
  return rate > 0 ? '≈ ' + money(n * rate, 'th', { whole: true, ...opts }) : ''
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Jun 12" this year, "Jun 12, 2025" other years. */
export function shortDate(iso: string, thisYear = new Date().getFullYear()): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return `${MONTHS[m - 1]} ${d}${y === thisYear ? '' : ', ' + y}`
}
