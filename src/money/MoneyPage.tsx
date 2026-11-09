import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_PRICING_SETTINGS } from '../domain/pricing'
import type { PricingSettings, Quote } from '../domain/types'
import { uid } from '../data/factory'
import { Icon } from '../shell/Icon'
import { browserQuotes, browserSettings } from '../storage/browserRepository'
import { announcePricingChanged, QUOTES_CHANGED_EVENT } from '../storage/handoff'
import { moneySlips, moneyStore } from '../storage/moneyStore'
import { MoneyInput } from '../ui/MoneyInput'
import { EntryForm } from './EntryForm'
import { blankEntry, KIND_ICON } from './entryDefaults'
import { inOther, money, shortDate, thbSmall, usd } from './format'
import { fromQuotes } from './fromQuotes'
import {
  amountOn, balances, checks, entriesFor, flow, isTransfer, KIND_LABEL, mergeOrderLinks, mergeQuotes, parseMoneyFile, partners, PURPOSE_LABEL,
  quoteMoney, rate2, realRate, repairBook, roundEnd, runningBalances, searchEntries, sendHint, toMoneyFile, transferCostThb, transferRate,
  type Check, type EntryKind, type MoneyBook, type MoneyEntry, type Side, type SideView,
} from './money'
import '../today/today.css'
import './money.css'

type KindFilter = 'all' | 'customer' | 'transfer' | 'purchase' | 'shipping' | 'other'
const FILTERS: { id: KindFilter; label: string; kinds: EntryKind[] }[] = [
  { id: 'all', label: 'All', kinds: [] },
  { id: 'customer', label: 'Customers', kinds: ['customer'] },
  { id: 'transfer', label: 'Transfers', kinds: ['transfer'] },
  { id: 'purchase', label: 'Shops', kinds: ['purchase'] },
  { id: 'shipping', label: 'Shipping', kinds: ['shipping', 'customs'] },
  { id: 'other', label: 'Other', kinds: ['startup', 'other'] },
]

const VIEW_KEY = 'archii-money-view'
const readView = (): SideView => {
  try { const v = localStorage.getItem(VIEW_KEY); return v === 'th' || v === 'us' ? v : 'both' } catch { return 'both' }
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}

/** Sends the book to the dev server, which writes it to ../ARCHII money backups/. Returns the time, or '' when it failed. */
async function autoBackup(book: MoneyBook): Promise<string> {
  try {
    const res = await fetch('/api/money/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: toMoneyFile(book) })
    if (!res.ok) return ''
    return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

async function openSlip(key: string) {
  const blob = await moneySlips.get(key)
  if (!blob) { window.alert('The slip is not in this browser any more.'); return }
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener')
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}

/**
 * Money: both accounts of ARCHII on one page. Thailand holds THB (customer payments in, transfers out), the USA holds USD
 * (transfers in, shop purchases out). The side switch shows one side in its own currency, or both.
 */
export function MoneyPage() {
  const [book, setBook] = useState<MoneyBook | null>(null)
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [pricing, setPricing] = useState<PricingSettings>(DEFAULT_PRICING_SETTINGS)
  const [view, setViewState] = useState<SideView>(readView)
  const [filter, setFilter] = useState<KindFilter>('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<{ entry: MoneyEntry; isNew: boolean } | null>(null)
  const [notice, setNotice] = useState('')
  const [fixOpen, setFixOpen] = useState(false)
  /** Last automatic backup: the time, 'failed', or '' before the first one. */
  const [backedUp, setBackedUp] = useState('')
  const backupTimer = useRef<number | undefined>(undefined)
  /** The transfer under the pointer: its row lights up on both sides. */
  const [hot, setHot] = useState('')
  /** The bills under End of this round: folded to one line until opened. */
  const [billsOpen, setBillsOpen] = useState(false)
  /** The money strip's animation: it runs once when the page opens, once along one arrow when money moves that way, and on hover.
   *  `id` changes to start it again; `legs` is 'all' or the arrow (0 customers → Thailand, 1 Thailand → USA, 2 USA → shops). */
  const [flowRun, setFlowRun] = useState<{ id: number; legs: 'all' | 0 | 1 | 2 }>({ id: 0, legs: 'all' })
  const flowRunAt = useRef(0)
  const runFlow = (legs: 'all' | 0 | 1 | 2) => {
    flowRunAt.current = Date.now()
    setFlowRun((r) => ({ id: r.id + 1, legs }))
  }
  const importRef = useRef<HTMLInputElement>(null)

  const loadQuotes = useCallback(async () => {
    const [list, saved] = await Promise.all([browserQuotes.list(), browserSettings.getPricing()])
    setQuotes(list)
    setPricing({ ...DEFAULT_PRICING_SETTINGS, ...saved })
  }, [])

  useEffect(() => {
    void (async () => {
      const [loaded, list] = await Promise.all([moneyStore.load(), browserQuotes.list()])
      // the one-time repairs happen quietly (the user does not want a notice for them)
      const saved = loaded.entries.length > 0 ? repairBook(loaded).book : loaded
      // The first time: every quote already in the generator is a test, so none of it counts as real money.
      if (saved.testQuotes === undefined) saved.testQuotes = appNumbers(list)
      if (saved !== loaded || loaded.testQuotes === undefined) await moneyStore.save(saved)
      setBook(saved)
      if (saved.entries.length > 0) setBackedUp((await autoBackup(saved)) || 'failed')
    })()
    const changed = () => void loadQuotes()
    changed()
    window.addEventListener(QUOTES_CHANGED_EVENT, changed)
    return () => window.removeEventListener(QUOTES_CHANGED_EVENT, changed)
  }, [loadQuotes])

  const setView = (v: SideView) => {
    setViewState(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* private window: the view is just not remembered */ }
  }

  const commit = useCallback(async (next: MoneyBook) => {
    setBook(next)
    await moneyStore.save(next)
    // typing in a planned line saves on every key: back up once the typing stops
    window.clearTimeout(backupTimer.current)
    backupTimer.current = window.setTimeout(() => void autoBackup(next).then((t) => setBackedUp(t || 'failed')), 1500)
  }, [])

  const app = useMemo(() => fromQuotes(quotes, pricing.usSalesTax, book?.testQuotes), [quotes, pricing.usSalesTax, book?.testQuotes])

  const calc = useMemo(() => {
    if (!book) return null
    const entries = book.entries
    const rate = realRate(entries)
    const useRate = rate ?? pricing.exchangeRateThbPerUsd
    const allQuotes = mergeQuotes(book.quotes, app.quotes)
    const links = mergeOrderLinks(book.orderLinks, app.links)
    const perQuote = quoteMoney(entries, allQuotes, useRate)
    const toCollect = perQuote.reduce((s, q) => s + q.toCollectThb, 0)
    const bal = balances(entries)
    const sales = perQuote.reduce((s, q) => s + q.valueThb, 0)
    return {
      rate, useRate, bal, perQuote, toCollect, links,
      partners: partners(entries),
      end: roundEnd(entries, book.planned, toCollect, sales, useRate),
      flow: flow(entries),
      checks: checks(book, links, app.deposits, pricing.exchangeRateThbPerUsd),
      hint: sendHint(app.neededUsd, bal.usd, useRate),
      quoteNos: allQuotes.map((q) => q.no),
    }
  }, [book, app, pricing.exchangeRateThbPerUsd])

  const shownFor = useCallback((side: Side) => {
    if (!book) return []
    const kinds = FILTERS.find((f) => f.id === filter)!.kinds
    const list = entriesFor(book.entries, side).filter((e) => kinds.length === 0 || kinds.includes(e.kind))
    return searchEntries(list, query)
  }, [book, filter, query])

  const running = useMemo(() => ({ th: runningBalances(book?.entries ?? [], 'th'), us: runningBalances(book?.entries ?? [], 'us') }), [book])

  if (!book || !calc) return <div className="today mo-page"><p className="muted">Loading money…</p></div>

  async function saveEntry(entry: MoneyEntry) {
    const had = book!.entries.find((x) => x.id === entry.id)
    if (had?.slip && had.slip.key !== entry.slip?.key) await moneySlips.remove(had.slip.key)
    const entries = had ? book!.entries.map((x) => (x.id === entry.id ? entry : x)) : [...book!.entries, entry]
    await commit({ ...book!, entries })
    setEditing(null)
    // new money moving along the strip: show it on its arrow
    if (!had) {
      if (entry.kind === 'customer' && entry.side === 'th') runFlow(0)
      else if (entry.kind === 'transfer') runFlow(1)
      else if (entry.kind === 'purchase' && entry.side === 'us') runFlow(2)
    }
  }

  async function deleteEntry(id: string) {
    const had = book!.entries.find((x) => x.id === id)
    if (had?.slip) await moneySlips.remove(had.slip.key)
    await commit({ ...book!, entries: book!.entries.filter((x) => x.id !== id) })
    setEditing(null)
  }

  async function importFile(file: File | undefined) {
    if (!file) return
    try {
      const next = parseMoneyFile(await file.text())
      next.testQuotes ??= book!.testQuotes
      if (book!.entries.length > 0 && !window.confirm(`Replace the ${book!.entries.length} entries here with the ${next.entries.length} in this file?`)) return
      await commit(next)
      setNotice(`Imported ${next.entries.length} entries.`)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'That file could not be read.')
    }
  }

  async function applyRealRate() {
    if (!calc?.rate) return
    const saved = { ...DEFAULT_PRICING_SETTINGS, ...(await browserSettings.getPricing()) }
    const next = { ...saved, exchangeRateThbPerUsd: rate2(calc.rate) }
    await browserSettings.savePricing(next)
    setPricing(next)
    announcePricingChanged()
    setNotice(`The cost calculator now uses ${rate2(calc.rate).toFixed(2)} THB/USD for new prices.`)
  }

  const add = (kind: EntryKind) => setEditing({ entry: blankEntry(kind), isNew: true })

  function onCheck(c: Check) {
    if (c.entryId) {
      const entry = book!.entries.find((x) => x.id === c.entryId)
      if (entry) setEditing({ entry, isNew: false })
    } else if (c.addDeposit) {
      const d = c.addDeposit
      setEditing({ entry: { ...blankEntry('customer'), amount: d.amountThb, who: d.customer, date: d.date || blankEntry().date, quotes: [{ no: d.no }], note: 'Deposit' }, isNew: true })
    } else if (c.id === 'rate') {
      void applyRealRate()
    } else if (c.id.startsWith('unpaid:')) {
      const l = calc!.links.find((x) => 'unpaid:' + x.orderNo.replace(/[^0-9a-z]/gi, '').toUpperCase() === c.id)
      setEditing({ entry: { ...blankEntry('purchase'), who: l?.shop ?? '', orderNo: l?.orderNo, quotes: l?.quoteNo ? [{ no: l.quoteNo }] : [], note: l && !l.quoteNo ? l.customer : '' }, isNew: true })
    }
  }

  const setPlanned = (planned: MoneyBook['planned']) => void commit({ ...book, planned })

  const { bal, flow: f, hint } = calc
  const bills = -book.planned.reduce((s, p) => s + Math.min(0, p.amountThb), 0)
  const plannedTotal = book.planned.reduce((s, p) => s + p.amountThb, 0)
  const empty = book.entries.length === 0

  async function loadWorkbook() {
    try {
      const res = await fetch('/api/money/workbook')
      if (!res.ok) throw new Error('The workbook file was not found.')
      const next = repairBook(parseMoneyFile(await res.text())).book
      next.testQuotes ??= book!.testQuotes
      await commit(next)
      setNotice(`Loaded ${next.entries.length} entries from ARCHII WORKING SHEET.`)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'The workbook could not be loaded.')
    }
  }

  // Nothing in the book yet: only say what the page is and offer the workbook, so the empty boxes do not confuse.
  if (empty) {
    return (
      <div className="today mo-page">
        {notice ? <p className="mo-notice" role="status">{notice}</p> : null}
        <div className="card mo-empty">
          <Icon name="coin" size={32} />
          <h2>Money: Thailand and USA in one place</h2>
          <p className="muted mo-empty-text">
            Customer payments come in to Thailand (฿). Thailand sends money to the USA ($). The USA pays the shops.
            This page shows both accounts, every transfer, and what each quote has received and spent.
          </p>
          <button type="button" className="btn mo-primary mo-big-btn" onClick={() => void loadWorkbook()}><Icon name="upload" size={18} /> Load my workbook money</button>
          <p className="tiny muted">From ARCHII WORKING SHEET-FULL.xlsx (the two Cash In/Outflow sheets).</p>
          <span className="row small">
            <button type="button" className="mo-link" onClick={() => importRef.current?.click()}>Use a backup file</button>
            <span className="muted">·</span>
            <button type="button" className="mo-link" onClick={() => setEditing({ entry: blankEntry('customer'), isNew: true })}>Start empty</button>
          </span>
          <input ref={importRef} type="file" accept=".json,application/json" hidden aria-label="Money file" onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        {editing ? (
          <EntryForm entry={editing.entry} isNew={editing.isNew} quoteNos={calc.quoteNos} links={calc.links} onSave={(e) => void saveEntry(e)} onDelete={(id) => void deleteEntry(id)} onClose={() => setEditing(null)} />
        ) : null}
      </div>
    )
  }

  // the head of each side's list: its balance and its add button
  const thCard = (
    <section className="mo-acct mo-acct-th mo-col-acct" aria-label="Thailand account">
    <span className="mo-acct-name"><span className="mo-flag th">TH</span> Thailand</span>
    <span className={'mo-acct-bal num' + (bal.thb < 0 ? ' k-high' : '')}>{usd(bal.thb, 'th', calc.useRate, { whole: true })}</span>
    <span className="mo-acct-alt num">{thbSmall(bal.thb, 'th', calc.useRate)} <span className="tiny">in the Thai bank</span></span>
    <span className="mo-acct-acts">
      <button type="button" className="mo-act-other mo-act-other-th" onClick={() => add('customs')} title="Something else in Thailand: customs, clearance, other"><Icon name="plus" size={14} /><span>Other</span></button>
      <button type="button" className="mo-act mo-act-th" onClick={() => add('customer')}><span className="mo-act-ic"><Icon name="plus" size={20} /></span><span className="mo-act-t">Customer paid</span><span className="mo-act-s">Into Thailand ฿</span></button>
    </span>
  </section>
  )
  const usCard = (
    <section className="mo-acct mo-acct-us mo-col-acct" aria-label="USA account">
    <span className="mo-acct-name"><span className="mo-flag us">US</span> USA</span>
    <span className={'mo-acct-bal num' + (bal.usd < 0 ? ' k-high' : '')}>{money(bal.usd, 'us', { whole: true })}</span>
    <span className="mo-acct-alt num">{thbSmall(bal.usd, 'us', calc.useRate)}</span>
    <span className="mo-acct-acts">
      <button type="button" className="mo-act mo-act-us" onClick={() => add('purchase')}><span className="mo-act-ic"><Icon name="plus" size={20} /></span><span className="mo-act-t">Shop purchase</span><span className="mo-act-s">Paid from the USA $</span></button>
      <button type="button" className="mo-act-other mo-act-other-us" onClick={() => add('shipping')} title="Something else in the USA: shipping, receiving, other"><Icon name="plus" size={14} /><span>Other</span></button>
    </span>
  </section>
  )

  return (
    <div className="today mo-page">
      {notice ? <p className="mo-notice" role="status">{notice} <button type="button" className="mo-x" onClick={() => setNotice('')} aria-label="Dismiss">×</button></p> : null}

      {/* left: where the money went and the startup money; right: the end of this round. The two accounts head their own lists below. */}
      <div className="mo-top">
      <div className="mo-top-main">
        <div key={flowRun.id} className={'card mo-flow ' + (flowRun.legs === 'all' ? 'mo-run-all mo-run-0 mo-run-1 mo-run-2' : 'mo-run-' + flowRun.legs)} aria-label="Where the money went"
          onMouseEnter={() => { if (Date.now() - flowRunAt.current > 3800) runFlow('all') }}>
          <h3 className="mo-h mo-flow-h"><Icon name="arrow" size={16} /> Where the money went <span className="muted small">since the start</span></h3>
          <div className="mo-node"><Icon name="receipt" size={20} /><span className="strong">Customers</span></div>
          <div className="mo-arrow"><span className="num strong">{money(f.customersThb, 'th', { whole: true })}</span><span className="mo-line" /><span className="tiny muted num">paid · {inOther(f.customersThb, 'th', calc.useRate)}</span></div>
          <div className="mo-node mo-node-th"><span className="strong">Thailand</span><span className="tiny muted">{f.startupThb ? `start ${money(f.startupThb, 'th', { whole: true })}` : ''}</span></div>
          <div className="mo-arrow mo-arrow-x">
            <span className="num strong">{money(f.sentThb, 'th', { whole: true })} → {money(f.receivedUsd, 'us', { whole: true })}</span>
            <span className="mo-line" />
            <span className="tiny muted">{f.transfers} transfers{f.startupThUsd ? ` · ${money(f.startupThUsd, 'us', { whole: true })} startup` : ''}</span>
          </div>

          <div className="mo-node mo-node-us"><span className="strong">USA</span><span className="tiny muted">{f.startupUsUsd ? `start ${money(f.startupUsUsd, 'us', { whole: true })}` : ''}</span></div>
          <div className="mo-arrow"><span className="num strong">{money(f.shopsUsd, 'us', { whole: true })} <span className="muted small">{inOther(f.shopsUsd, 'us', calc.useRate)}</span></span><span className="mo-line" /><span className="tiny muted">{f.shippingUsd ? `+ ${money(f.shippingUsd, 'us', { whole: true })} shipping` : 'bought'}</span></div>
          <div className="mo-node"><Icon name="box" size={20} /><span className="strong">Shops</span></div>
        </div>

        <section className="card mo-card" aria-label="Startup money">
          <div className="mo-card-head">
            <h3 className="mo-h"><Icon name="bolt" size={16} /> Startup money <span className="muted small">from your own pockets, paid back first</span></h3>
            {calc.end.owedThb > 0 ? (
              <span className={'mo-free' + (calc.end.freeNowThb > 0 ? ' k-ok' : ' muted')}>
                {calc.end.freeNowThb > 0
                  ? <>Free to pay back now: <b className="num">{money(calc.end.freeNowThb, 'th', { whole: true })}</b> <span className="num">({inOther(calc.end.freeNowThb, 'th', calc.useRate)})</span>, after keeping enough for the bills.</>
                  : <>Pay back once customers pay: the bills still to pay ({money(bills, 'th', { whole: true })}) are more than the cash now ({money(calc.end.cashThb, 'th', { whole: true })}).</>}
              </span>
            ) : null}
          </div>
          {calc.partners.length === 0 ? <p className="small muted">No startup money recorded.</p> : null}
          {/* the partners side by side, so the box stays short */}
          <div className="mo-partners">
          {calc.partners.map((p) => (
            <div key={p.side + p.who} className="mo-partner" title={`Put in ${money(p.putIn, p.side, { whole: true })} · paid back ${money(p.paidBack, p.side, { whole: true })}`}>
              <span className="row minw0"><span className={'mo-flag ' + p.side}>{p.side.toUpperCase()}</span><span className="strong ellipsis">{p.who}</span></span>
              <span className={'num strong' + (p.owed > 0 ? ' k-medium' : ' k-ok')}>{p.owed > 0 ? money(p.owed, p.side, { whole: true }) : 'Paid back'}</span>
              {p.owed > 0 ? (
                <button type="button" className="btn btn-sm" onClick={() => setEditing({ entry: { ...blankEntry('startup'), side: p.side, amount: -p.owed, who: p.who, note: 'Startup money paid back' }, isNew: true })}>Pay back</button>
              ) : <span />}
            </div>
          ))}
          </div>
        </section>
      </div>

      <div className="mo-top-side">
        <section className="card mo-card mo-end" aria-label="End of this round">
          <h3 className="mo-h"><Icon name="calendar" size={16} /> End of this round <span className="muted small">(estimate, once everything is paid)</span></h3>
          <div className="mo-plan">
            <span className="small">Cash now, both banks</span><span className="num small mo-r">{money(calc.end.cashThb, 'th', { whole: true })}</span><span />
            <span className="small">Customers still owe</span><span className="num small mo-r">+{money(calc.end.toCollectThb, 'th', { whole: true })}</span><span />
            <button type="button" className="mo-bills" aria-expanded={billsOpen} onClick={() => setBillsOpen(!billsOpen)}>
              <Icon name={billsOpen ? 'up' : 'down'} size={14} /> Bills still to pay <span className="muted">({book.planned.length})</span>
            </button>
            <span className="num small mo-r">{money(plannedTotal, 'th', { whole: true, sign: true })}</span><span />
            {billsOpen ? (<>
              {book.planned.map((p) => (
                <PlanRow key={p.id} label={p.label} amount={p.amountThb}
                  onChange={(label, amountThb) => setPlanned(book.planned.map((x) => (x.id === p.id ? { ...x, label, amountThb } : x)))}
                  onRemove={() => setPlanned(book.planned.filter((x) => x.id !== p.id))} />
              ))}
              <button type="button" className="mo-link small mo-plan-add" onClick={() => setPlanned([...book.planned, { id: uid(), label: '', amountThb: 0 }])}>+ Bill still to pay</button><span /><span />
            </>) : null}
            <span className="strong mo-sum">Cash at the end</span><span className="mo-r mo-dual mo-sum"><span className="num strong">{money(calc.end.endThb, 'th', { whole: true })}</span><span className="num tiny muted">{inOther(calc.end.endThb, 'th', calc.useRate)}</span></span><span className="mo-sum" />
            <span className="small">Startup money back to partners</span><span className="num small mo-r">{money(-calc.end.owedThb, 'th', { whole: true })}</span><span />
            <span className="strong mo-sum">Profit</span><span className="mo-r mo-dual mo-sum"><span className={'num mo-profit' + (calc.end.profitThb < 0 ? ' k-high' : ' k-ok')}>{money(calc.end.profitThb, 'th', { whole: true })}</span><span className="num tiny muted">{inOther(calc.end.profitThb, 'th', calc.useRate)}</span></span><span className="mo-sum" />
          </div>
          <p className="tiny muted">
            {calc.end.profitPct}% of sales ({money(calc.end.salesThb, 'th', { whole: true })}).
            {calc.partners.length > 1 ? <> Split {calc.partners.length} ways: <b className="ink num">{money(calc.end.profitThb / calc.partners.length, 'th', { whole: true })}</b> ({inOther(calc.end.profitThb / calc.partners.length, 'th', calc.useRate)}) each.</> : null}
            {' '}US money at the real rate {rate2(calc.useRate).toFixed(2)}.
          </p>
        </section>
      </div>
      </div>

      <div className="mo-layout">
        <section className="card mo-ledger" aria-label="Money list">
          <div className="row wrap mo-bar-line">
            <div className="mo-sides" role="radiogroup" aria-label="Side">
              {([['both', 'Both sides'], ['th', 'Thailand ฿'], ['us', 'USA $']] as [SideView, string][]).map(([v, label]) => (
                <button key={v} type="button" role="radio" aria-checked={view === v} className={'mo-side' + (view === v ? ' on' : '')} onClick={() => setView(v)}>{label}</button>
              ))}
            </div>
            <div className="row wrap mo-filters">
              {FILTERS.map((x) => (
                <button key={x.id} type="button" className={'pill mo-pill' + (filter === x.id ? ' pill-on' : '')} aria-pressed={filter === x.id} onClick={() => setFilter(x.id)}>{x.label}</button>
              ))}
            </div>
            <span className="mo-grow" />
            <label className="mo-search">
              <span className="sr-only">Search</span>
              <Icon name="search" size={14} />
              <input type="search" value={query} placeholder="Search" onChange={(e) => setQuery(e.target.value)} />
            </label>
            <span className="row mo-file">
              {backedUp ? (
                <span className={'tiny ' + (backedUp === 'failed' ? 'k-high' : 'muted')} title="Every change is saved to the folder ARCHII money backups, next to ARCHII-MAIN">
                  {backedUp === 'failed' ? 'Auto backup failed: press Backup' : <><Icon name="check" size={12} /> Backed up {backedUp}</>}
                </span>
              ) : null}
              <button type="button" className="mo-link muted" onClick={() => download(`ARCHII money ${new Date().toISOString().slice(0, 10)}.json`, toMoneyFile(book))} title="Save a backup file of all the money">Backup</button>
              <button type="button" className="mo-link muted" onClick={() => importRef.current?.click()} title="Bring back a backup file">Import</button>
              <input ref={importRef} type="file" accept=".json,application/json" hidden aria-label="Money file" onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = '' }} />
            </span>
          </div>

          {view === 'both' ? (
            <div className="mo-cols">
              <button type="button" className={'mo-act mo-act-send mo-send-mid' + (hint.sendUsd > 0 ? ' mo-act-due' : '')} onClick={() => add('transfer')}
                title={hint.sendUsd > 0 ? `Next orders need ${money(hint.neededUsd, 'us', { whole: true })}: send ${money(hint.sendUsd, 'us')}` : 'Record money sent from Thailand to the USA'}>
                <span className="mo-act-ic"><Icon name="arrow" size={20} /></span>
                <span className="mo-act-t">Send to USA</span>
                <span className="mo-act-s num">{hint.sendUsd > 0 ? `send ${money(hint.sendUsd, 'us')}` : calc.rate ? `rate ${rate2(calc.rate).toFixed(2)}` : ''}</span>
              </button>
              <div className="mo-col mo-col-th">
                {thCard}
                <Rows list={shownFor('th')} side="th" rate={calc.useRate} compact running={running.th} hot={hot} onHot={setHot} onOpen={(entry) => setEditing({ entry, isNew: false })} />
              </div>
              <div className="mo-col mo-col-us">
                {usCard}
                <Rows list={shownFor('us')} side="us" rate={calc.useRate} compact running={running.us} hot={hot} onHot={setHot} onOpen={(entry) => setEditing({ entry, isNew: false })} />
              </div>
            </div>
          ) : (
            <div className={'mo-col mo-col-' + view}>
              {view === 'th' ? thCard : usCard}
              <Rows list={shownFor(view)} side={view} rate={calc.useRate} running={running[view]} hot={hot} onHot={setHot} onOpen={(entry) => setEditing({ entry, isNew: false })} />
              <p className="tiny muted mo-foot">{view === 'th' ? 'Thailand' : 'USA'} sees its own entries and every transfer, in {view === 'th' ? 'THB' : 'USD'}.</p>
            </div>
          )}
        </section>

        <aside className="mo-side-col">
          <section className="card mo-card">
            <h3 className="mo-h mo-quotes-h"><Icon name="doc" size={16} /> Quotes
              <span className="mo-owe small">Customers still owe <b className="ink num">{money(calc.toCollect, 'th', { whole: true })}</b> <span className="muted num">{inOther(calc.toCollect, 'th', calc.useRate)}</span></span>
            </h3>
            <div className="mo-quotes">
              {calc.perQuote.map((q) => {
                const got = q.valueThb > 0 ? Math.min(100, (q.receivedThb / q.valueThb) * 100) : 0
                return (
                  <button key={q.no} type="button" className={'mo-quote' + (query === q.no ? ' on' : '')} onClick={() => setQuery(query === q.no ? '' : q.no)} title="Show this quote's money">
                    <span className="row between"><span className="strong mono">{q.no}</span><span className="num small">{money(q.valueThb, 'th', { whole: true })}</span></span>
                    <span className="tiny muted ellipsis blk">{q.customer}</span>
                    <span className="mo-bar" aria-hidden="true"><span style={{ width: `${got}%` }} /></span>
                    <span className="row between tiny">
                      <span className="k-ok">Got {money(q.receivedThb, 'th', { whole: true })}</span>
                      <span className={q.toCollectThb > 0 ? 'k-medium' : 'muted'}>{q.toCollectThb > 0 ? `Owes ${money(q.toCollectThb, 'th', { whole: true })}` : 'Paid in full'}</span>
                    </span>
                  </button>
                )
              })}
              {calc.perQuote.length === 0 ? <p className="small muted">No signed quotes yet.</p> : null}
            </div>
            <TestQuotes all={appNumbers(quotes)} test={book.testQuotes ?? []} onChange={(testQuotes) => void commit({ ...book, testQuotes })} />
          </section>

          {/* problems, folded into one line, under the quotes */}
          {calc.checks.length > 0 ? (
            <div className="card mo-fix">
              <button type="button" className="mo-fix-head" aria-expanded={fixOpen} onClick={() => setFixOpen(!fixOpen)}>
                <Icon name="alert" size={16} />
                <span className="strong">{calc.checks.length} {calc.checks.length === 1 ? 'thing' : 'things'} to fix</span>
                <Icon name={fixOpen ? 'up' : 'down'} size={16} />
              </button>
              {fixOpen ? (
                <ul className="mo-checks">
                  {calc.checks.map((c) => {
                    const can = Boolean(c.entryId || c.addDeposit || c.id === 'rate' || c.id.startsWith('unpaid:'))
                    return (
                      <li key={c.id}>
                        <button type="button" className="mo-check" onClick={() => onCheck(c)} disabled={!can}>
                          <span className={'mo-dot ' + c.level} aria-hidden="true" />
                          <span>{c.text}</span>
                          {can ? <span className="mo-link">{c.entryId ? 'Open' : c.id === 'rate' ? 'Fix' : 'Add'}</span> : <span />}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
        </aside>
      </div>

      {editing ? (
        <EntryForm entry={editing.entry} isNew={editing.isNew} quoteNos={calc.quoteNos} links={calc.links} onSave={(e) => void saveEntry(e)} onDelete={(id) => void deleteEntry(id)} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  )
}

/** One expected amount: a label and a THB figure (minus for a cost). */
function PlanRow({ label, amount, onChange, onRemove }: { label: string; amount: number; onChange: (label: string, amount: number) => void; onRemove: () => void }) {
  // the sign follows the amount; the button only decides it while the amount is still 0
  const [zeroOut, setZeroOut] = useState(amount < 0)
  const out = amount < 0 || (amount === 0 && zeroOut)
  return (
    <>
      <input className="mo-plan-label" type="text" value={label} placeholder="What" aria-label="What" onChange={(e) => onChange(e.target.value, amount)} />
      <span className="mo-plan-amt">
        <button type="button" className={'mo-sign' + (out ? ' out' : '')} onClick={() => { setZeroOut(!out); onChange(label, -amount) }} title={out ? 'A cost (press for money in)' : 'Money in (press for a cost)'}>{out ? '−' : '+'}</button>
        <MoneyInput value={Math.abs(amount)} onChange={(v) => onChange(label, out ? -v : v)} ariaLabel={`${label} amount`} />
      </span>
      <button type="button" className="btn btn-sm btn-icon" onClick={onRemove} aria-label="Remove line" title="Remove"><Icon name="x" size={12} /></button>
    </>
  )
}

/** One side's list, newest first, in that side's currency, with the balance after each entry. `compact` is for the two-column view. */
function Rows({ list, side, rate: avgRate, running, compact, hot, onHot, onOpen }: {
  list: MoneyEntry[]; side: Side; rate: number; running: Map<string, number>; compact?: boolean; hot: string; onHot: (id: string) => void; onOpen: (e: MoneyEntry) => void
}) {
  return (
    <div className={'mo-rows' + (compact ? ' mo-rows-compact' : ' mo-rows-run')}>
      <div className="mo-row mo-row-head tiny muted">
        <span>Date</span>{compact ? null : <span>What</span>}<span>{compact ? 'What · who' : 'Who · note'}</span><span>Quote</span><span className="mo-r">Amount</span><span className="mo-r">Balance</span>
      </div>
      {list.map((e) => {
        const rate = transferRate(e)
        const amount = amountOn(e, side)
        const kindText = isTransfer(e) ? (side === 'th' ? 'Sent to USA' : 'From Thailand') + (e.purpose === 'startup' ? ' · startup' : '') : KIND_LABEL[e.kind]
        const sub = isTransfer(e)
          ? [PURPOSE_LABEL[e.purpose ?? 'orders'], rate ? `rate ${rate2(rate).toFixed(2)}` : '', e.note].filter(Boolean).join(' · ')
          : e.note
        return (
          <button key={e.id} type="button" className={'mo-row' + (e.kind === 'other' ? ' mo-row-other' : '') + (isTransfer(e) ? ' mo-row-xfer' : '') + (hot === e.id ? ' mo-row-hot' : '')} onClick={() => onOpen(e)}
            {...(isTransfer(e) ? { onMouseEnter: () => onHot(e.id), onMouseLeave: () => onHot(''), onFocus: () => onHot(e.id), onBlur: () => onHot('') } : {})}>
            <span className="num small">{shortDate(e.date)}</span>
            {compact ? null : (
              <span className={'mo-kind mo-kind-' + e.kind}><Icon name={KIND_ICON[e.kind]} size={14} /><span>{kindText}</span></span>
            )}
            <span className="minw0">
              {compact ? (
                <span className={'blk ellipsis tiny strong mo-kind mo-kind-' + e.kind}><Icon name={KIND_ICON[e.kind]} size={12} /><span>{kindText}</span></span>
              ) : null}
              <span className="blk ellipsis small strong">{e.who || '—'}{e.orderNo ? <span className="muted mono"> · {e.orderNo}</span> : null}</span>
              {sub ? <span className="blk ellipsis tiny muted">{sub}</span> : null}
            </span>
            <span className="mo-qs">
              {e.quotes.map((q) => <span key={q.no} className="chip chip-sm c-muted mono">{q.no.replace(/^AS-\d{4}-/, '')}</span>)}
              {e.slip ? <span role="button" tabIndex={0} className="mo-slip" title={e.slip.name} onClick={(ev) => { ev.stopPropagation(); void openSlip(e.slip!.key) }} onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.stopPropagation(); void openSlip(e.slip!.key) } }}><Icon name="receipt" size={14} /></span> : null}
            </span>
            <span className="mo-r mo-dual">
              <span className={'num strong' + (amount > 0 ? ' k-ok' : '')}>{money(amount, side, { sign: true })}</span>
              {/* a transfer has both real amounts; anything else is converted at the average real rate */}
              <span className="num tiny muted">{isTransfer(e) ? (side === 'th' ? money(e.usdReceived ?? 0, 'us') : money(transferCostThb(e), 'th')) : inOther(amount, side, avgRate)}</span>
            </span>
            <span className="mo-r mo-dual">
              <span className={'num small' + ((running.get(e.id) ?? 0) < 0 ? ' k-high' : ' muted')}>{money(running.get(e.id) ?? 0, side, { whole: true })}</span>
              <span className="num tiny muted">{inOther(running.get(e.id) ?? 0, side, avgRate)}</span>
            </span>
          </button>
        )
      })}
      {list.length === 0 ? <p className="muted small mo-none">Nothing here.</p> : null}
    </div>
  )
}

/** Every quote number in the quote generator. */
function appNumbers(list: Quote[]): string[] {
  return [...new Set(list.map((q) => q.quoteNumber.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
}

/** Quotes from the quote generator: which are tests (left out of Money) and which count as real. Press one to switch it. */
function TestQuotes({ all, test, onChange }: { all: string[]; test: string[]; onChange: (test: string[]) => void }) {
  if (all.length === 0) return null
  const isTest = (n: string) => test.includes(n)
  return (
    <div className="mo-tests">
      <span className="tiny muted">From the quote generator · press to switch Test / Real</span>
      <span className="row wrap mo-tests-list">
        {all.map((n) => (
          <button key={n} type="button" className={'chip chip-sm mono ' + (isTest(n) ? 'c-muted mo-test' : 'c-ok')} aria-pressed={!isTest(n)}
            title={isTest(n) ? 'Test: not counted. Press to count it as real.' : 'Real: counted. Press to mark it as a test.'}
            onClick={() => onChange(isTest(n) ? test.filter((x) => x !== n) : [...test, n])}>
            {n.replace(/^AS-\d{4}-/, '')} · {isTest(n) ? 'Test' : 'Real'}
          </button>
        ))}
      </span>
    </div>
  )
}
