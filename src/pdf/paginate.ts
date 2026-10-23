/** Up to this many products use roomy rows; more use tighter rows. */
export const ROWS_ROOMY_MAX = 5
/** Up to this many products (tight rows) fit on one A4 sheet with the totals, payment and signatures. */
export const ROWS_ON_ONE_SHEET = 8
/** Rows on a continuation sheet that has no totals block, and on the last sheet that does. */
export const ROWS_PER_FULL_PAGE = 11
export const ROWS_ON_LAST_PAGE = 6

/**
 * Puts up to ROWS_ON_ONE_SHEET products on one sheet. Beyond that, rows are split into sheets so the
 * table heading repeats and the totals, payment and signature block sits on the last sheet with at
 * least one product row.
 */
export function paginateRows<T>(rows: T[]): T[][] {
  if (rows.length <= ROWS_ON_ONE_SHEET) return [rows]
  const pages: T[][] = []
  let rest = rows.slice()
  while (rest.length > ROWS_ON_LAST_PAGE) {
    const take = Math.min(ROWS_PER_FULL_PAGE, rest.length - 1)
    pages.push(rest.slice(0, take))
    rest = rest.slice(take)
  }
  pages.push(rest)
  return pages
}

/** Splits clauses into two columns of similar length. */
export function splitColumns<T>(items: T[], weight: (item: T) => number): [T[], T[]] {
  const total = items.reduce((s, i) => s + weight(i), 0)
  const left: T[] = []
  let acc = 0
  let i = 0
  while (i < items.length && acc + weight(items[i]) / 2 < total / 2) {
    acc += weight(items[i])
    left.push(items[i])
    i++
  }
  return [left, items.slice(i)]
}
