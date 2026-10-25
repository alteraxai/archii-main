import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { todayIso } from '../data/factory'
import { dayAndTime } from '../today/extras'
import { ReceiptBox } from './ReceiptBox'
import { formatThb } from '../domain/money'
import type { Quote } from '../domain/types'
import { Icon } from '../shell/Icon'
import { browserQuotes } from '../storage/browserRepository'
import { announceQuotesChanged, QUOTES_CHANGED_EVENT } from '../storage/handoff'
import { checkSignedFile, signedFiles } from '../storage/signedFiles'
import { thumbnailOf } from '../ui/imageUtils'
import { MoneyInput } from '../ui/MoneyInput'
import '../today/today.css'
import './orders.css'
import {
  buyLink, orderCases, otherQuoteInFileName, quickAmounts, searchCases, sessionsFor, setOrdered, sortForPicker, splitDone, STAGE_LABEL, withDepositPaid, withoutSignedCopy, withSignedCopy,
  type OrderCase, type OrderSession, type OrderStage, type ToOrderItem,
} from './orders'

/** The PDF builder is large, so the preview loads only when this page is open. */
const PreviewPane = lazy(() => import('./PreviewPane'))

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return y && m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : iso
}

/** What share of the whole quote has been paid, as "50%" (one decimal only when needed). */
const paidShare = (paid: number, total: number) => {
  const pct = Math.round((paid / total) * 1000) / 10
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`
}

const STAGE_CHIP: Record<OrderStage, string> = { sign: 'c-high', deposit: 'c-medium', ready: 'c-ok', done: 'c-muted' }

const kb = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** The quote's date as it reads on the quote: "Oct 23, 2026". */
const quoteDate = (iso: string) => {
  const d = new Date(iso + 'T00:00:00Z')
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** One quote in the list on the left. */
function CaseButton({ c, on, onPick }: { c: OrderCase; on: boolean; onPick: (id: string) => void }) {
  return (
    <button type="button" className={'to-case' + (on ? ' to-case-on' : '') + (c.stage === 'done' ? ' to-case-done' : '')} onClick={() => onPick(c.quoteId)}>
      <span className="row between">
        <span className="strong mono">{c.number}</span>
        <span className={'chip chip-sm ' + STAGE_CHIP[c.stage]}>{STAGE_LABEL[c.stage]}</span>
      </span>
      <span className="muted small ellipsis">{c.customer}{c.status === 'draft' ? ' · still a Draft' : c.status === 'sent' ? ' · Sent' : ''}</span>
      <span className="row between small muted">
        <span className="num">{quoteDate(c.issueDate)}</span>
        {c.stage === 'ready' || c.stage === 'done' ? <span>{c.ordered.length} of {c.ordered.length + c.pending.length} ordered</span> : null}
      </span>
    </button>
  )
}

/**
 * To order: pick a quote, upload the customer's signed copy, mark the deposit paid, then buy each item from its shop.
 * Items unlock only when both steps are done. Marking an item as ordered moves it to the folded "Ordered" list.
 */
export function ToOrderPage() {
  const [quotes, setQuotes] = useState<Quote[] | null>(null)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [askingFor, setAskingFor] = useState<string | null>(null)
  const [orderNo, setOrderNo] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const reload = useCallback(() => { void browserQuotes.list().then(setQuotes) }, [])
  useEffect(() => {
    reload()
    window.addEventListener(QUOTES_CHANGED_EVENT, reload)
    return () => window.removeEventListener(QUOTES_CHANGED_EVENT, reload)
  }, [reload])

  const cases = useMemo(() => sortForPicker(orderCases(quotes ?? [])), [quotes])
  const current = cases.find((c) => c.quoteId === pickedId) ?? cases[0]
  const { open: openCases, done: doneCases } = splitDone(searchCases(cases, search))
  const quote = quotes?.find((q) => q.id === current?.quoteId)

  /** Saves a changed quote and tells the Quotes page, so it never overwrites it later. */
  const save = useCallback(async (next: Quote) => {
    setQuotes((list) => (list ?? []).map((q) => (q.id === next.id ? next : q)))
    await browserQuotes.save(next)
    announceQuotesChanged(next.id)
  }, [])

  // Tell the browser extension what to show on the shop page for each item that can be bought now.
  const sessions = useMemo(() => sessionsFor(cases), [cases])
  const sessionsKey = JSON.stringify(sessions)
  const photos = useMemo(() => {
    const out: Record<string, string> = {}
    for (const c of cases) if (c.stage === 'ready') for (const i of c.pending) if (i.imageDataUrl) out[i.id] = i.imageDataUrl
    return out
  }, [cases])
  const thumbs = useRef(new Map<string, string>())
  useEffect(() => {
    if (sessionsKey === '[]') return
    let live = true
    void (async () => {
      const items = JSON.parse(sessionsKey) as OrderSession[]
      for (const it of items) {
        const photo = photos[it.id]
        if (!photo) continue
        const key = it.id + ':' + photo.length
        let thumb = thumbs.current.get(key)
        if (!thumb) {
          try { thumb = await thumbnailOf(photo); thumbs.current.set(key, thumb) } catch { thumb = undefined }
        }
        if (thumb) it.thumb = thumb
      }
      if (!live) return
      await fetch('/api/orders/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) }).catch(() => undefined)
    })()
    return () => { live = false }
  }, [sessionsKey, photos])

  // "I ordered it" pressed in the extension panel on the shop page comes back here and marks the item.
  const quotesRef = useRef(quotes)
  useEffect(() => { quotesRef.current = quotes })
  useEffect(() => {
    const pickUp = async () => {
      try {
        const data = (await (await fetch('/api/orders/events')).json()) as { events?: { eventId: string; id: string; orderNo: string }[] }
        for (const ev of data.events ?? []) {
          const q = quotesRef.current?.find((x) => x.items.some((i) => i.id === ev.id))
          const item = q?.items.find((i) => i.id === ev.id)
          if (q && item && !item.orderedOn) {
            await save(setOrdered(q, ev.id, true, todayIso(), ev.orderNo))
            setNotice(`${item.name} was marked as ordered from the shop page.`)
          }
          await fetch('/api/orders/events/' + encodeURIComponent(ev.eventId), { method: 'DELETE' })
        }
      } catch {
        // the local server is not running, or nothing to pick up
      }
    }
    void pickUp()
    const timer = window.setInterval(() => void pickUp(), 3000)
    return () => window.clearInterval(timer)
  }, [save])

  async function upload(file: File | undefined) {
    if (!file || !quote) return
    const problem = checkSignedFile(file)
    if (problem) { setNotice(problem); return }
    await signedFiles.put(quote.id, file)
    await save(withSignedCopy(quote, { name: file.name, type: file.type, size: file.size, uploadedOn: todayIso() }))
    setNotice('Signed quote saved. The quote is now marked Accepted.')
  }

  async function viewSigned() {
    if (!quote) return
    const blob = await signedFiles.get(quote.id)
    if (!blob) { setNotice('The file is not in this browser any more. Please upload it again.'); return }
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener')
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  async function removeSigned() {
    if (!quote || !window.confirm('Remove the signed copy from this quote?')) return
    await signedFiles.remove(quote.id)
    await save(withoutSignedCopy(quote))
  }

  const markOrdered = async (item: ToOrderItem, ordered: boolean) => {
    if (!quote) return
    await save(setOrdered(quote, item.id, ordered, todayIso(), orderNo))
    setAskingFor(null)
    setOrderNo('')
  }

  /** The deposit step folds to one line once it is paid; Edit opens it again (for this quote). */
  const [editingDeposit, setEditingDeposit] = useState<string | null>(null)
  const [paid, setPaid] = useState<{ id: string; amount: number; date: string } | null>(null)
  const depositForm = paid && quote && paid.id === quote.id ? paid : quote ? { id: quote.id, amount: quote.depositPaid, date: quote.depositPaidDate || todayIso() } : null

  return (
    <div className="today to-page">
      <div className="to-layout">
        <aside className="card to-picker" aria-label="Quotes to work on">
          <div className="trk-title"><h2>Quotes</h2><span className="chip c-muted">{cases.length}</span></div>
          <p className="small muted">Pick the quote to work on. Every quote you have made is here: upload the customer's signed copy to start.</p>
          <div className="to-search">
            <label htmlFor="to-search" className="sr-only">Search quotes</label>
            <span className="to-search-icon muted"><Icon name="search" size={15} /></span>
            <input id="to-search" type="search" placeholder="Search number, customer, item" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="to-picker-list">
            {quotes === null ? <p className="muted to-empty">Loading your quotes…</p> : null}
            {quotes !== null && cases.length === 0 ? <p className="muted to-empty">No quotes yet. Make a quote in Quotes and it appears here.</p> : null}
            {cases.length > 0 && openCases.length + doneCases.length === 0 ? <p className="muted to-empty">No quote matches “{search}”.</p> : null}
            {openCases.length > 0 ? <span className="to-divider to-list-head">In progress ({openCases.length})</span> : null}
            {openCases.map((c) => <CaseButton key={c.quoteId} c={c} on={c.quoteId === current?.quoteId} onPick={setPickedId} />)}
            {doneCases.length > 0 ? <span className="to-divider to-list-head">Done ({doneCases.length})</span> : null}
            {doneCases.map((c) => <CaseButton key={c.quoteId} c={c} on={c.quoteId === current?.quoteId} onPick={setPickedId} />)}
          </div>
        </aside>

        {quote ? (
          <Suspense fallback={<section className="card to-preview"><p className="to-preview-empty muted">Loading the preview…</p></section>}>
            <PreviewPane key={quote.id} quote={quote} />
          </Suspense>
        ) : null}

        <section className="card to-work">
          {!current || !quote ? (
            <div className="to-blank"><span className="muted"><Icon name="box" size={30} /></span><span className="strong">Nothing to work on yet</span><span className="muted small">Make a quote in Quotes, send it, then come back here once the customer signs it.</span></div>
          ) : (
            <>
              <div className="to-top">
                <div className="to-title">
                  <h2 className="mono">{current.number}</h2>
                  <span className="muted">{current.customer}</span>
                  {current.revision > 0 ? <span className="chip chip-sm c-muted">R{current.revision}</span> : null}
                  {current.revisionInProgress !== undefined ? <span className="chip chip-sm c-medium" title="A newer revision is being worked on. The accepted version is still the one to order.">R{current.revisionInProgress} in progress</span> : null}
                </div>
              </div>
              {notice ? <p className="to-notice" role="status">{notice} <button type="button" className="link" onClick={() => setNotice('')} aria-label="Dismiss">×</button></p> : null}

              {/* step 1 */}
              <div className={'to-step' + (current.signed ? ' to-step-done' : '')}>
                <span className="to-step-no">{current.signed ? <Icon name="check" size={16} /> : '1'}</span>
                <div className="to-step-body">
                  <span className="strong">Signed quote</span>
                  {current.signed ? (
                    <>
                      <span className="small muted">{current.signed.name} · {kb(current.signed.size)} · uploaded {current.signed.uploadedOn}</span>
                      {otherQuoteInFileName(current.signed.name, current.number) ? (
                        <span className="to-warn" role="alert">
                          <Icon name="alert" size={14} />This file is named for {otherQuoteInFileName(current.signed.name, current.number)}, not {current.number}. Check it is the right signed copy, and press Replace if not.
                        </span>
                      ) : null}
                      <span className="row wrap">
                        <button type="button" className="btn btn-sm" onClick={() => void viewSigned()}><Icon name="external" size={14} />View</button>
                        <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>Replace</button>
                        <button type="button" className="btn btn-sm" onClick={() => void removeSigned()}>Remove</button>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="small muted">Upload the quote signed by the customer (PDF or photo). This marks the quote Accepted.</span>
                      <span className="row"><button type="button" className="btn btn-sm to-primary" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} />Upload signed quote</button></span>
                    </>
                  )}
                  <input ref={fileRef} type="file" accept="application/pdf,image/*,.pdf" hidden aria-label="Signed quote file" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
                </div>
              </div>

              {/* step 2 */}
              <div className={'to-step' + (current.deposit.state === 'paid' || current.deposit.state === 'none' ? ' to-step-done' : '') + (!current.signed ? ' to-step-locked' : '')}>
                <span className="to-step-no">{current.deposit.state === 'paid' || current.deposit.state === 'none' ? <Icon name="check" size={16} /> : '2'}</span>
                <div className="to-step-body">
                  <span className="strong">Deposit</span>
                  {!current.signed ? <span className="small muted">Upload the signed quote first.</span> : current.deposit.state === 'none' ? <span className="small muted">This quote asks for no deposit.</span> : (
                    <>
                      {current.deposit.state === 'paid' && editingDeposit !== current.quoteId ? null : <span className="small muted">Required {formatThb(current.deposit.required)} THB · paid {formatThb(current.deposit.paid)} THB{current.deposit.state === 'partial' ? ` · still ${formatThb(current.deposit.shortfall)}` : ''}</span>}
                      {current.deposit.state === 'paid' && editingDeposit !== current.quoteId ? (
                        <span className="row wrap to-dep-done">
                          <span>Paid <span className="strong num">{formatThb(current.deposit.paid)} THB</span>{current.netTotal > 0 ? <> <span className="chip chip-sm c-ok to-pct">{paidShare(current.deposit.paid, current.netTotal)} of the total</span></> : null}{quote.depositPaidDate ? <> on <span className="strong">{longDate(quote.depositPaidDate)}</span></> : null}</span>
                          <button type="button" className="btn btn-sm" onClick={() => { setPaid(null); setEditingDeposit(current.quoteId) }}>Edit</button>
                          <ReceiptBox quote={quote} onSave={save} onNotice={setNotice} />
                        </span>
                      ) : null}
                      {depositForm && !(current.deposit.state === 'paid' && editingDeposit !== current.quoteId) ? (
                        <span className="row wrap to-field">
                          <label>Amount paid (THB)<MoneyInput ariaLabel="Deposit amount paid" decimals={2} value={depositForm.amount} onChange={(v) => setPaid({ ...depositForm, amount: v })} /></label>
                          <label>Paid on<input type="date" value={depositForm.date} onChange={(e) => setPaid({ ...depositForm, date: e.target.value })} /></label>
                          <button type="button" className="btn btn-sm to-primary" onClick={() => { setEditingDeposit(null); void save(withDepositPaid(quote, depositForm.amount, depositForm.date)) }}>Save amount</button>
                        </span>
                      ) : null}
                      {depositForm && !(current.deposit.state === 'paid' && editingDeposit !== current.quoteId) ? (
                        <span className="row wrap to-quick" aria-label="Quick amounts">
                          <span className="small muted">Quick:</span>
                          {quickAmounts(current).map((q) => (
                            <button key={q.key} type="button" className="btn to-quick-btn" title={`Fill in ${formatThb(q.amount)} THB and save`}
                              onClick={() => { const f = { ...depositForm, amount: q.amount }; setPaid(f); setEditingDeposit(null); void save(withDepositPaid(quote, f.amount, f.date)) }}>
                              <span className="to-quick-label">{q.label}</span>
                              <span className="to-quick-amount num">{formatThb(q.amount)}</span>
                            </button>
                          ))}
                          <ReceiptBox quote={quote} onSave={save} onNotice={setNotice} />
                        </span>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              {/* step 3 */}
              <div className={'to-step' + (current.stage === 'ready' || current.stage === 'done' ? '' : ' to-step-locked') + (current.stage === 'done' ? ' to-step-done' : '')}>
                <span className="to-step-no">{current.stage === 'done' ? <Icon name="check" size={16} /> : '3'}</span>
                <div className="to-step-body to-step-wide">
                  <div className="to-step-head">
                    <span className="to-step-head-text">
                      <span className="strong">Order the items{current.stage === 'ready' ? ` · ${current.pending.length} to go` : ''}{current.ordered.length > 0 ? ` · ${current.ordered.length} ordered` : ''}</span>
                      {current.stage === 'sign' || current.stage === 'deposit' ? <span className="small muted">Unlocks when the signed quote is uploaded and the deposit is paid.</span> : null}
                      {current.stage === 'done' ? <span className="small muted">Everything is ordered. The shops' confirmation emails come next, then the shipments show up on Today.</span> : null}
                    </span>
                    {current.stage === 'done' ? (
                      <button type="button" className="btn to-primary to-big" onClick={() => { window.location.hash = '#/today' }}><Icon name="home" size={18} />Go to main page</button>
                    ) : null}
                  </div>
                  {current.stage === 'ready' ? current.pending.map((it) => <ItemRow key={it.id} item={it} asking={askingFor === it.id} orderNo={orderNo} onOrderNo={setOrderNo} onAsk={() => { setAskingFor(it.id); setOrderNo('') }} onCancel={() => setAskingFor(null)} onConfirm={() => void markOrdered(it, true)} />) : null}
                  {(current.stage === 'ready' || current.stage === 'done') && current.ordered.length > 0 ? <span className="to-divider">Ordered ({current.ordered.length})</span> : null}
                  {current.stage === 'ready' || current.stage === 'done' ? current.ordered.map((it) => <OrderedRow key={it.id} item={it} onUndo={() => void markOrdered(it, false)} />) : null}
                </div>
              </div>

            </>
          )}
        </section>
      </div>
    </div>
  )
}

function Thumb({ item }: { item: ToOrderItem }) {
  return item.imageDataUrl ? <img className="to-img" src={item.imageDataUrl} alt="" /> : <span className="to-img to-noimg muted"><Icon name="box" size={22} /></span>
}

/** An item already ordered: greyed out, below the ones still to order, with the day, the shop order number and Undo. */
function OrderedRow({ item, onUndo }: { item: ToOrderItem; onUndo: () => void }) {
  return (
    <div className="to-item to-item-done">
      <Thumb item={item} />
      <div className="to-main">
        <span className="strong">{item.name}</span>
        <span className="small muted">{[item.brand, `ordered ${item.orderedOn ? dayAndTime(item.orderedOn, item.orderedAt) : ''}`, item.vendorOrderNo ? `order ${item.vendorOrderNo}` : ''].filter(Boolean).join(' · ')} · waiting for the confirmation email</span>
      </div>
      <span className="to-qty nowrap muted">Quantity <span className="num">{item.quantity}</span></span>
      <span className="to-actions">
        <span className="chip chip-sm c-muted"><Icon name="check" size={12} />Ordered</span>
        <button type="button" className="btn btn-sm" onClick={onUndo} title="Put back in the list to order"><Icon name="undo" size={14} />Undo</button>
      </span>
    </div>
  )
}

interface RowProps {
  item: ToOrderItem
  asking: boolean
  orderNo: string
  onOrderNo: (v: string) => void
  onAsk: () => void
  onCancel: () => void
  onConfirm: () => void
}

/** One item to buy. Clicking anywhere on it opens the shop page; "Mark as ordered" on the right records it. */
function ItemRow({ item, asking, orderNo, onOrderNo, onAsk, onCancel, onConfirm }: RowProps) {
  const link = buyLink(item)
  const open = () => { if (link) window.open(link, '_blank', 'noopener') }
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <div
      className={'to-item' + (link ? ' to-item-link' : '')}
      role={link ? 'link' : undefined}
      tabIndex={link ? 0 : undefined}
      title={link ? 'Open the shop page to buy it' : 'This item has no product link. Open the quote and add one.'}
      onClick={open}
      onKeyDown={(e) => { if (link && e.key === 'Enter' && e.target === e.currentTarget) open() }}
    >
      <Thumb item={item} />
      <div className="to-main">
        <span className="strong">{item.name}</span>
        <span className="small muted">{[item.brand, item.spec, item.finish].filter(Boolean).join(' · ') || 'No details'}{link ? '' : ' · no product link'}</span>
        {asking ? (
          <span className="row wrap to-ask" onClick={stop}>
            <input className="to-orderno" placeholder="Shop's order number (optional)" aria-label="Shop's order number" value={orderNo} autoFocus onChange={(e) => onOrderNo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onConfirm() }} />
            <button type="button" className="btn btn-sm to-primary" onClick={onConfirm}><Icon name="check" size={14} />Confirm ordered</button>
            <button type="button" className="btn btn-sm" onClick={onCancel}>Cancel</button>
          </span>
        ) : null}
      </div>
      <span className="to-qty nowrap"><span className="muted">Quantity</span> <span className="num strong">{item.quantity}</span></span>
      <span className="to-actions" onClick={stop}>
        <button type="button" className="btn btn-sm to-primary" onClick={onAsk} disabled={asking}><Icon name="check" size={14} />Mark as ordered</button>
      </span>
    </div>
  )
}
