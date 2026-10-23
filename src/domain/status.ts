import { calculateTotals } from './calculate'
import { round2 } from './money'
import type { Quote, QuoteStatus } from './types'

/** Quote status, revision and deposit rules, plus the rows of the Quotes register. No UI code here. */

export const STATUSES: QuoteStatus[] = ['draft', 'sent', 'accepted', 'rejected', 'revised']

export const STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  accepted: 'Accepted',
  rejected: 'Rejected',
  revised: 'Revised',
}

type StatusKeys = 'status' | 'revision' | 'depositPaid' | 'depositPaidDate' | 'closed' | 'acceptedOn'

/** Quotes saved before status existed load as Draft, R0, nothing paid, open. */
export function withStatusDefaults(q: Omit<Quote, StatusKeys> & Partial<Pick<Quote, StatusKeys>>): Quote {
  return {
    ...q,
    status: q.status && STATUSES.includes(q.status) ? q.status : 'draft',
    revision: Number.isFinite(q.revision) ? Math.max(0, Math.floor(q.revision as number)) : 0,
    depositPaid: Number.isFinite(q.depositPaid) ? Math.max(0, q.depositPaid as number) : 0,
    depositPaidDate: q.depositPaidDate ?? '',
    closed: q.closed === true,
    // quotes accepted before this field existed count as accepted on the day they were last saved
    acceptedOn: q.acceptedOn ?? (q.status === 'accepted' ? (q.updatedAt ?? '').slice(0, 10) : ''),
  }
}

export const revisionLabel = (revision: number): string => `R${revision}`

export type DepositState = 'none' | 'unpaid' | 'partial' | 'paid'

export interface DepositInfo {
  /** THB the quote asks for as a deposit (deposit % of the net total). */
  required: number
  paid: number
  /** What is still missing to reach the required deposit. */
  shortfall: number
  /** none = no deposit asked, unpaid = nothing received, partial = some received, paid = required amount reached. */
  state: DepositState
}

export function depositInfo(q: Pick<Quote, 'items' | 'depositPercent' | 'depositPaid'>): DepositInfo {
  const required = calculateTotals(q).deposit
  const paid = round2(Math.max(0, q.depositPaid || 0))
  const shortfall = round2(Math.max(0, required - paid))
  const state: DepositState = required <= 0 ? 'none' : paid <= 0 ? 'unpaid' : shortfall > 0 ? 'partial' : 'paid'
  return { required, paid, shortfall, state }
}

export const DEPOSIT_LABEL: Record<DepositState, string> = {
  none: 'No deposit',
  unpaid: 'Awaiting deposit',
  partial: 'Part paid',
  paid: 'Deposit paid',
}

export interface RegisterRow {
  id: string
  /** Order No. is the quote number. */
  orderNo: string
  revision: number
  customer: string
  /** Net total, THB, VAT included. */
  value: number
  status: QuoteStatus
  closed: boolean
  deposit: DepositInfo
  /** Net total minus what has been received. */
  toBePaid: number
}

/** Newest order number first; within one number, the latest revision first. */
export function registerRows(quotes: Quote[]): RegisterRow[] {
  return quotes
    .map((q): RegisterRow => {
      const value = calculateTotals(q).netTotal
      const deposit = depositInfo(q)
      return {
        id: q.id,
        orderNo: q.quoteNumber.trim() || 'No number',
        revision: q.revision,
        customer: q.client.name.trim() || 'No client',
        value,
        status: q.status,
        closed: q.closed,
        deposit,
        toBePaid: round2(Math.max(0, value - deposit.paid)),
      }
    })
    .sort((a, b) => b.orderNo.localeCompare(a.orderNo, 'en', { numeric: true }) || b.revision - a.revision)
}

export type RegisterFilter = 'all' | QuoteStatus

export function filterRegister(rows: RegisterRow[], filter: RegisterFilter, query: string): RegisterRow[] {
  const q = query.trim().toLowerCase()
  return rows.filter((r) => (filter === 'all' || r.status === filter) && (!q || `${r.orderNo} ${r.customer}`.toLowerCase().includes(q)))
}

export function registerCounts(rows: RegisterRow[]): Record<RegisterFilter, number> {
  const counts = { all: rows.length, draft: 0, sent: 0, accepted: 0, rejected: 0, revised: 0 }
  for (const r of rows) counts[r.status]++
  return counts
}

/** Totals over accepted quotes that are still open: what they are worth, what was deposited, what is still to collect. */
export function acceptedTotals(rows: RegisterRow[]): { count: number; value: number; deposited: number; toBePaid: number } {
  const open = rows.filter((r) => r.status === 'accepted' && !r.closed)
  return {
    count: open.length,
    value: round2(open.reduce((s, r) => s + r.value, 0)),
    deposited: round2(open.reduce((s, r) => s + r.deposit.paid, 0)),
    toBePaid: round2(open.reduce((s, r) => s + r.toBePaid, 0)),
  }
}
