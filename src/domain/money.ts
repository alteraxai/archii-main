/** Money helpers. Amounts are THB numbers rounded to 2 decimals at each calculation step. */

export function round2(n: number): number {
  // The epsilon corrects values like 1.005 that sit just below the half-way point in binary.
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function roundUpTo(n: number, step: number): number {
  if (!(step > 0)) return n
  return Math.ceil(n / step - 1e-9) * step
}

export function formatThb(n: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
