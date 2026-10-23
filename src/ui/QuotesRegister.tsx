import { useState } from 'react'
import { formatThb } from '../domain/money'
import {
  acceptedTotals, DEPOSIT_LABEL, filterRegister, registerCounts, registerRows, revisionLabel, STATUS_LABEL, STATUSES,
  type RegisterFilter,
} from '../domain/status'
import type { Quote } from '../domain/types'

interface Props {
  quotes: Quote[]
  currentId: string
  onOpen: (q: Quote) => void
}

const FILTERS: RegisterFilter[] = ['all', ...STATUSES]

/** One line per quote, like the workbook's Quotation Control sheet: Order No., Customer, Value, Status, Deposited, To be paid. */
export function QuotesRegister({ quotes, currentId, onOpen }: Props) {
  const [filter, setFilter] = useState<RegisterFilter>('all')
  const [query, setQuery] = useState('')
  const rows = registerRows(quotes)
  const counts = registerCounts(rows)
  const shown = filterRegister(rows, filter, query)
  const sums = acceptedTotals(rows)

  return (
    <section className="register">
      <div className="reg-head">
        <div className="reg-sum" aria-label="Accepted quotes still open">
          <strong>{sums.count} accepted</strong>
          <span>value {formatThb(sums.value)}</span>
          <span>deposited {formatThb(sums.deposited)}</span>
          <span>to be paid {formatThb(sums.toBePaid)}</span>
        </div>
        <input className="reg-search" placeholder="Search order no. or customer" aria-label="Search quotes" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="reg-pills" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button key={f} type="button" className={'pill' + (filter === f ? ' on' : '')} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : STATUS_LABEL[f]} <span className="count">{counts[f]}</span>
          </button>
        ))}
      </div>
      <div className="reg-scroll">
        <table className="reg-table">
          <thead>
            <tr>
              <th>Order No.</th><th>Customer</th><th className="num">Value (THB)</th><th>Status</th><th className="num">Deposited</th><th className="num">To be paid</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const q = quotes.find((x) => x.id === r.id)
              return (
                <tr key={r.id} className={(r.id === currentId ? 'current ' : '') + (r.closed || r.status === 'revised' || r.status === 'rejected' ? 'dim' : '')} onClick={() => q && onOpen(q)}>
                  <td>
                    <button type="button" className="link" onClick={(e) => { e.stopPropagation(); if (q) onOpen(q) }}>{r.orderNo}</button>
                    <span className="chip rev">{revisionLabel(r.revision)}</span>
                  </td>
                  <td>{r.customer}</td>
                  <td className="num">{formatThb(r.value)}</td>
                  <td>
                    <span className={'chip st-' + r.status}>{STATUS_LABEL[r.status]}</span>
                    {r.closed ? <span className="chip st-closed">Closed</span> : null}
                  </td>
                  <td className="num">
                    {formatThb(r.deposit.paid)}
                    <span className={'dep dep-' + r.deposit.state}>{DEPOSIT_LABEL[r.deposit.state]}</span>
                  </td>
                  <td className="num">{formatThb(r.toBePaid)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {shown.length === 0 ? <p className="muted reg-empty">{rows.length === 0 ? 'No quotes yet.' : 'No quotes match this filter.'}</p> : null}
      </div>
    </section>
  )
}
