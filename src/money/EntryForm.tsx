import { useEffect, useRef, useState } from 'react'
import { todayIso } from '../data/factory'
import { Icon } from '../shell/Icon'
import { checkSignedFile } from '../storage/signedFiles'
import { moneySlips } from '../storage/moneyStore'
import { MoneyInput } from '../ui/MoneyInput'
import { KIND_ICON, KINDS, USUAL } from './entryDefaults'
import { money } from './format'
import {
  CURRENCY, KIND_LABEL, PURPOSE_LABEL, quoteForOrder, rate2, SIDE_LABEL, transferRate,
  type EntryKind, type MoneyEntry, type OrderLink, type QuoteShare, type Side, type TransferPurpose,
} from './money'

const TITLE: Record<EntryKind, string> = {
  customer: 'Customer paid',
  transfer: 'Send money to USA',
  purchase: 'Shop purchase',
  shipping: 'Shipping & receiving',
  customs: 'Customs & clearance',
  startup: 'Startup money',
  other: 'Other (not ARCHII)',
}

interface Props {
  entry: MoneyEntry
  isNew: boolean
  quoteNos: string[]
  links: OrderLink[]
  onSave: (e: MoneyEntry) => void
  onDelete: (id: string) => void
  onClose: () => void
}

/** Add or change one entry. The form changes with the kind: a transfer asks for both amounts, the rest for one side and one amount. */
export function EntryForm({ entry, isNew, quoteNos, links, onSave, onDelete, onClose }: Props) {
  const [e, setE] = useState<MoneyEntry>(entry)
  const [incoming, setIncoming] = useState(entry.amount > 0 || (entry.amount === 0 && entry.kind !== 'transfer' && USUAL[entry.kind].in))
  const [abs, setAbs] = useState(Math.abs(entry.amount))
  const [problem, setProblem] = useState('')
  // an entry that is already saved opens to look at; changing it takes a press on Edit
  const [locked, setLocked] = useState(!isNew)
  const fileRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    dialogRef.current?.querySelector<HTMLElement>('input, select, button.mf-kind-on')?.focus()
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const up = (p: Partial<MoneyEntry>) => setE((x) => ({ ...x, ...p }))

  function pickKind(kind: EntryKind) {
    if (kind === e.kind) return
    if (kind === 'transfer') { up({ kind, side: 'th', thbSent: e.thbSent ?? 0, usdReceived: e.usdReceived ?? 0, feeThb: e.feeThb ?? 0, purpose: e.purpose ?? 'orders' }); return }
    up({ kind, side: USUAL[kind].side })
    setIncoming(USUAL[kind].in)
  }

  function setOrderNo(orderNo: string) {
    const q = quoteForOrder(links, orderNo)
    up({ orderNo, ...(q && e.quotes.length === 0 ? { quotes: [{ no: q }] } : {}) })
  }

  const setShare = (i: number, p: Partial<QuoteShare>) => up({ quotes: e.quotes.map((q, j) => (j === i ? { ...q, ...p } : q)) })

  async function addSlip(file: File | undefined) {
    if (!file) return
    const bad = checkSignedFile(file)
    if (bad) { setProblem(bad.replace('the signed quote', 'the slip')); return }
    const key = moneySlips.newKey(e.id)
    await moneySlips.put(key, file)
    up({ slip: { key, name: file.name, type: file.type, size: file.size, uploadedOn: todayIso() } })
  }

  function save() {
    const out: MoneyEntry = { ...e, who: e.who.trim(), note: e.note.trim(), orderNo: e.orderNo?.trim() || undefined, quotes: e.quotes.filter((q) => q.no.trim()).map((q) => ({ ...q, no: q.no.trim() })) }
    if (!out.date) { setProblem('Please add the date.'); return }
    if (out.kind === 'transfer') {
      if (!(out.thbSent! > 0) || !(out.usdReceived! > 0)) { setProblem('Please add both amounts: THB sent and USD received.'); return }
      out.amount = 0
    } else {
      if (!(abs > 0)) { setProblem('Please add the amount.'); return }
      out.amount = incoming ? abs : -abs
      delete out.thbSent; delete out.usdReceived; delete out.feeThb; delete out.purpose
    }
    onSave(out)
  }

  const rate = e.kind === 'transfer' ? transferRate(e) : undefined
  const cur = CURRENCY[e.side]
  const multi = e.quotes.length > 1
  // a customer always pays Thailand, a shop is always paid from the USA: no need to ask
  const fixed = (e.kind === 'customer' && e.side === 'th' && incoming) || (e.kind === 'purchase' && e.side === 'us' && !incoming)

  return (
    <div className="mf-back" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) onClose() }}>
      <div className={'mf card' + (locked ? ' mf-locked' : '')} role="dialog" aria-modal="true" aria-label={isNew ? 'Add money entry' : locked ? 'Money entry' : 'Change money entry'} ref={dialogRef}>
        <div className="row between">
          <h2 className="mf-title"><Icon name={KIND_ICON[e.kind]} size={20} /> {e.kind === 'startup' && !incoming ? 'Pay back startup money' : TITLE[e.kind]}</h2>
          <span className="row">
            {locked ? <span className="chip chip-sm c-muted">View only</span> : null}
            <select className="mf-type" value={e.kind} aria-label="Type" disabled={locked} onChange={(ev) => pickKind(ev.target.value as EntryKind)}>
              {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
            <button type="button" className="btn btn-sm btn-icon" onClick={onClose} aria-label="Close" title="Close"><Icon name="x" size={16} /></button>
          </span>
        </div>

        <fieldset className="mf-fields" disabled={locked}>
        {e.kind === 'transfer' ? (
          <div className="mf-transfer">
            <label><span>THB sent from Thailand</span><MoneyInput value={e.thbSent ?? 0} onChange={(v) => up({ thbSent: v })} decimals={2} ariaLabel="THB sent" /></label>
            <span className="mf-arrow" aria-hidden="true"><Icon name="arrow" size={20} /></span>
            <label><span>USD arrived in the USA</span><MoneyInput value={e.usdReceived ?? 0} onChange={(v) => up({ usdReceived: v })} decimals={2} ariaLabel="USD received" /></label>
            <label><span>Bank fee (THB)</span><MoneyInput value={e.feeThb ?? 0} onChange={(v) => up({ feeThb: v })} decimals={2} ariaLabel="Bank fee" /></label>
            <span className="mf-rate">{rate ? <>Rate <b className="num">{rate2(rate).toFixed(2)}</b> THB/USD</> : <span className="muted">Rate shows here</span>}</span>
          </div>
        ) : (
          <div className="mf-grid">
            {fixed ? null : (<>
            <div className="mf-field">
              <span>Account</span>
              <div className="mf-seg">
                {(['th', 'us'] as Side[]).map((s) => (
                  <button key={s} type="button" className={'mf-seg-btn' + (e.side === s ? ' on' : '')} aria-pressed={e.side === s} onClick={() => up({ side: s })}>{SIDE_LABEL[s]} {s === 'th' ? '฿' : '$'}</button>
                ))}
              </div>
            </div>
            <div className="mf-field">
              <span>Money</span>
              <div className="mf-seg">
                <button type="button" className={'mf-seg-btn' + (incoming ? ' on in' : '')} aria-pressed={incoming} onClick={() => setIncoming(true)}>In</button>
                <button type="button" className={'mf-seg-btn' + (!incoming ? ' on out' : '')} aria-pressed={!incoming} onClick={() => setIncoming(false)}>Out</button>
              </div>
            </div>
            </>)}
            <label className="mf-field mf-amount"><span>{fixed ? (e.kind === 'customer' ? 'Received in Thailand' : 'Paid from the USA') : 'Amount'} ({cur})</span><MoneyInput value={abs} onChange={setAbs} decimals={2} ariaLabel={`Amount in ${cur}`} /></label>
          </div>
        )}

        <div className="mf-grid">
          <label className="mf-field"><span>Date</span><input type="date" value={e.date} onChange={(ev) => up({ date: ev.target.value })} /></label>
          <label className="mf-field mf-wide">
            <span>{e.kind === 'customer' ? 'Customer' : e.kind === 'purchase' ? 'Shop' : e.kind === 'transfer' ? 'Sent by' : 'From / to'}</span>
            <input type="text" value={e.who} onChange={(ev) => up({ who: ev.target.value })} />
          </label>
          {e.kind === 'transfer' ? (
            <label className="mf-field">
              <span>For</span>
              <select value={e.purpose ?? 'orders'} onChange={(ev) => up({ purpose: ev.target.value as TransferPurpose })}>
                {(Object.keys(PURPOSE_LABEL) as TransferPurpose[]).map((p) => <option key={p} value={p}>{PURPOSE_LABEL[p]}</option>)}
              </select>
            </label>
          ) : null}
          {e.kind === 'purchase' ? (
            <label className="mf-field"><span>Shop order no.</span><input type="text" value={e.orderNo ?? ''} onChange={(ev) => setOrderNo(ev.target.value)} /></label>
          ) : null}
        </div>

        {e.kind !== 'startup' && e.kind !== 'other' ? (
          <div className="mf-field">
            <span>Quote{multi ? 's (type each part)' : ''}</span>
            <div className="mf-quotes">
              {e.quotes.map((q, i) => (
                <span key={i} className="mf-quote">
                  <input type="text" list="mf-quote-nos" value={q.no} placeholder="AS-2026-…" aria-label="Quote number" onChange={(ev) => setShare(i, { no: ev.target.value })} />
                  {multi ? <MoneyInput value={q.amount ?? 0} onChange={(v) => setShare(i, { amount: v || undefined })} decimals={2} ariaLabel={`Part for ${q.no}`} /> : null}
                  <button type="button" className="btn btn-sm btn-icon" aria-label="Remove quote" title="Remove" onClick={() => up({ quotes: e.quotes.filter((_, j) => j !== i) })}><Icon name="x" size={14} /></button>
                </span>
              ))}
              <button type="button" className="btn btn-sm" onClick={() => up({ quotes: [...e.quotes, { no: '' }] })}><Icon name="plus" size={14} /> {e.quotes.length ? 'Split' : 'Quote'}</button>
              <datalist id="mf-quote-nos">{quoteNos.map((n) => <option key={n} value={n} />)}</datalist>
            </div>
          </div>
        ) : null}

        <label className="mf-field"><span>Note</span><input type="text" value={e.note} onChange={(ev) => up({ note: ev.target.value })} /></label>

        <div className="row wrap">
          {e.slip ? (
            <span className="row small"><Icon name="receipt" size={16} /> {e.slip.name}
              <button type="button" className="mo-link" onClick={() => up({ slip: undefined })}>Remove</button>
            </span>
          ) : (
            <button type="button" className="mf-slip" onClick={() => fileRef.current?.click()}><Icon name="plus" size={14} /> Slip <span className="muted">optional</span></button>
          )}
          <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf" hidden aria-label="Slip file" onChange={(ev) => { void addSlip(ev.target.files?.[0]); ev.target.value = '' }} />
        </div>
        </fieldset>

        {problem ? <p className="mf-problem" role="alert">{problem}</p> : null}

        {locked ? (
          <div className="row between">
            <span className="tiny muted">Saved. Press Edit to change or delete it.</span>
            <span className="row">
              <button type="button" className="btn" onClick={onClose}>Close</button>
              <button type="button" className="btn" onClick={() => setLocked(false)}>Edit</button>
            </span>
          </div>
        ) : (
        <div className="row between">
          {!isNew ? (
            <button type="button" className="btn btn-sm mf-delete" onClick={() => { if (window.confirm('Delete this entry?')) onDelete(e.id) }}>Delete</button>
          ) : <span />}
          <span className="row">
            {e.kind !== 'transfer' && abs > 0 ? <span className={'num strong ' + (incoming ? 'k-ok' : '')}>{money(incoming ? abs : -abs, e.side, { sign: true })}</span> : null}
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="button" className="btn mo-primary" onClick={save}><Icon name="check" size={16} /> Save</button>
          </span>
        </div>
        )}
      </div>
    </div>
  )
}
