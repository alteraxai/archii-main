import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { addDays, cloneAsNew, DEFAULT_ACCEPTANCE_TEXT, newItem, newQuote, OLD_ACCEPTANCE_TEXTS, quoteFileName, reviseQuote, sampleQuote, suggestQuoteNumber, todayIso, uid } from './data/factory'
import { calculateTotals } from './domain/calculate'
import { formatThb } from './domain/money'
import { DEFAULT_PRICING_SETTINGS } from './domain/pricing'
import { DEPOSIT_LABEL, depositInfo, revisionLabel, STATUS_LABEL, STATUSES } from './domain/status'
import type { PricingSettings, Quote, QuoteItem, QuoteDefaults, QuoteStatus } from './domain/types'
import { browserQuotes, browserSettings, parseDraftFile, toDraftFile } from './storage/browserRepository'
import { buildQuotesBackup, restoreQuotesBackup } from './storage/quotesBackup'
import { OPEN_QUOTE_EVENT, PRICING_CHANGED_EVENT, QUOTES_CHANGED_EVENT, takeOpenQuote } from './storage/handoff'
import { DraftsPanel } from './ui/DraftsPanel'
import { MoneyInput } from './ui/MoneyInput'
import { QuotesRegister } from './ui/QuotesRegister'
import { applyImport } from './import/apply'
import { importFromLink, shrinkPhoto } from './import/client'
import type { InboxEntry } from './import/types'
import { generateSignature, signatureFromFile } from './ui/signature'
import { InboxPanel } from './ui/InboxPanel'
import { ItemCard, type ImportStatus } from './ui/ItemCard'
import { PricingSettingsPanel } from './ui/PricingSettingsPanel'
import { TermsEditor } from './ui/TermsEditor'
import { usePdfFitZoom } from './ui/usePdfFitZoom'
import { useQuotePreview } from './ui/useQuotePreview'

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** `active` is false while another page is showing; the PDF preview then waits instead of being rebuilt in the background. */
export default function App({ active = true }: { active?: boolean }) {
  const [quote, setQuote] = useState<Quote>(() => newQuote())
  const [drafts, setDrafts] = useState<Quote[]>([])
  const [defaults, setDefaults] = useState<QuoteDefaults | undefined>(undefined)
  const usedNumbers = [...drafts.map((d) => d.quoteNumber), quote.quoteNumber]
  const suggestedNumber = suggestQuoteNumber(usedNumbers, quote.issueDate)
  const [pricing, setPricing] = useState<PricingSettings>(DEFAULT_PRICING_SETTINGS)
  const [dirty, setDirty] = useState(false)
  const [status, setStatus] = useState('Not saved yet')
  const [notice, setNotice] = useState('')
  const importRef = useRef<HTMLInputElement>(null)
  const restoreRef = useRef<HTMLInputElement>(null)
  const sigFileRef = useRef<HTMLInputElement>(null)
  const [imports, setImports] = useState<Record<string, ImportStatus>>({})
  const [bulkLinks, setBulkLinks] = useState('')
  const [view, setView] = useState<'edit' | 'register'>('edit')

  const totals = useMemo(() => calculateTotals(quote), [quote])
  const preview = useQuotePreview(quote, 700, active)
  const { paneRef, zoomParam } = usePdfFitZoom<HTMLElement>()

  const refreshDrafts = useCallback(async () => setDrafts(await browserQuotes.list()), [])

  // Load saved drafts and settings once. Reopen the most recent draft if there is one.
  useEffect(() => {
    void (async () => {
      const [list, saved, savedDefaults] = await Promise.all([browserQuotes.list(), browserSettings.getPricing(), browserSettings.getQuoteDefaults()])
      setDrafts(list)
      // First run with these details: the payment and signature details already on the latest draft
      // become the default for new quotes, so they only ever need to be typed once.
      let startDefaults = savedDefaults
      if (!startDefaults && list.length > 0) {
        const blank = newQuote()
        const d = list[0]
        if (d.payment.accountNumber !== blank.payment.accountNumber || d.payment.bankName !== blank.payment.bankName) {
          startDefaults = { payment: d.payment, acceptanceText: d.acceptanceText, companySignatory: d.companySignatory }
          await browserSettings.saveQuoteDefaults(startDefaults)
        }
      }
      // Every new quote carries the ARCHII signature: make one from the name the first time it is missing.
      if (startDefaults && startDefaults.companySignatory.name && !startDefaults.companySignatory.signatureDataUrl) {
        try {
          const url = await generateSignature(startDefaults.companySignatory.name)
          startDefaults = { ...startDefaults, companySignatory: { ...startDefaults.companySignatory, signatureDataUrl: url, signatureAuto: true } }
          await browserSettings.saveQuoteDefaults(startDefaults)
        } catch {
          // The font may not be available; the signature can still be made by hand with the button.
        }
      }
      // The acceptance text now asks only for the delivery address, since the rest is already on the quote.
      if (startDefaults && OLD_ACCEPTANCE_TEXTS.includes(startDefaults.acceptanceText)) {
        startDefaults = { ...startDefaults, acceptanceText: DEFAULT_ACCEPTANCE_TEXT }
        await browserSettings.saveQuoteDefaults(startDefaults)
      }
      setDefaults(startDefaults)
      if (saved) setPricing({ ...DEFAULT_PRICING_SETTINGS, ...saved })
      if (list.length > 0) {
        const first = OLD_ACCEPTANCE_TEXTS.includes(list[0].acceptanceText) ? { ...list[0], acceptanceText: DEFAULT_ACCEPTANCE_TEXT } : list[0]
        const missing = first.quoteNumber.trim() === ''
        setQuote(missing ? { ...first, quoteNumber: suggestQuoteNumber(list.map((d) => d.quoteNumber), first.issueDate) } : first)
        if (missing || first !== list[0]) setDirty(true)
        setStatus(`Opened latest draft, saved ${new Date(first.updatedAt).toLocaleString()}`)
        const want = takeOpenQuote()
        const wanted = want ? list.find((d) => d.id === want) : undefined
        if (wanted) {
          setQuote(wanted)
          setDirty(false)
          setStatus('Quote opened from Today')
        }
      } else {
        setQuote((q) => ({ ...q, ...(startDefaults ?? {}), quoteNumber: q.quoteNumber || suggestQuoteNumber([], q.issueDate) }))
        setDirty(true)
      }
    })()
  }, [])

  // The Today page can ask for a quote to be opened, and can save a quote itself (an item marked ordered).
  const live = useRef({ id: quote.id, dirty })
  useEffect(() => { live.current = { id: quote.id, dirty } })
  useEffect(() => {
    const open = async () => {
      const id = takeOpenQuote()
      if (!id) return
      const q = await browserQuotes.get(id)
      if (!q) return
      await refreshDrafts()
      setQuote(q)
      setDirty(false)
      setView('edit')
      setStatus('Quote opened from Today')
    }
    const changed = async (e: Event) => {
      await refreshDrafts()
      const id = (e as CustomEvent<string>).detail
      if (id === live.current.id && !live.current.dirty) {
        const q = await browserQuotes.get(id)
        if (q) setQuote(q)
      }
    }
    // Money can set the calculator's exchange rate to the real one
    const pricingChanged = async () => {
      const saved = await browserSettings.getPricing()
      if (saved) setPricing({ ...DEFAULT_PRICING_SETTINGS, ...saved })
    }
    window.addEventListener(OPEN_QUOTE_EVENT, open)
    window.addEventListener(QUOTES_CHANGED_EVENT, changed)
    window.addEventListener(PRICING_CHANGED_EVENT, pricingChanged)
    return () => {
      window.removeEventListener(OPEN_QUOTE_EVENT, open)
      window.removeEventListener(QUOTES_CHANGED_EVENT, changed)
      window.removeEventListener(PRICING_CHANGED_EVENT, pricingChanged)
    }
  }, [refreshDrafts])

  // Autosave 1.2 s after the last edit.
  useEffect(() => {
    if (!dirty) return
    const t = window.setTimeout(async () => {
      await browserQuotes.save(quote)
      setDirty(false)
      setStatus(`Saved in this browser at ${new Date().toLocaleTimeString()}`)
      void refreshDrafts()
    }, 1200)
    return () => window.clearTimeout(t)
  }, [quote, dirty, refreshDrafts])

  const edit = (fn: (q: Quote) => Quote) => {
    setQuote((q) => fn(q))
    setDirty(true)
  }
  /** Opens a quote. One with no number gets the next automatic number straight away. */
  const openQuote = (q: Quote) => {
    setView('edit')
    const missing = q.quoteNumber.trim() === ''
    setQuote(missing ? { ...q, quoteNumber: suggestQuoteNumber(drafts.map((d) => d.quoteNumber), q.issueDate) } : q)
    setDirty(missing)
    setStatus('Draft opened')
  }
  /** Opens a blank quote that already has the next number, and saves it so the number counts as used. */
  const startNewQuote = (used: string[]) => {
    openQuote({ ...newQuote(), ...(defaults ?? {}), quoteNumber: suggestQuoteNumber(used) })
    setDirty(true)
  }
  /** Remembers the payment details, acceptance text and ARCHII signatory for every new quote. */
  const saveDefaults = async () => {
    const d: QuoteDefaults = { payment: quote.payment, acceptanceText: quote.acceptanceText, companySignatory: quote.companySignatory }
    await browserSettings.saveQuoteDefaults(d)
    setDefaults(d)
    setNotice('Saved as the default for new quotes.')
  }
  /** Puts the saved default (or the original placeholder details) back into this quote. */
  const revertToDefaults = () => {
    const d = defaults ?? newQuote()
    edit((q) => ({ ...q, payment: { ...d.payment }, acceptanceText: d.acceptanceText, companySignatory: { ...d.companySignatory } }))
    setNotice('Payment and signature details reset to the default.')
  }
  /** The person who quotes is a company setting, so a new name or signature becomes the default for new quotes. */
  const rememberSignatory = async (sig: Quote['companySignatory']) => {
    const base = defaults ?? { payment: quote.payment, acceptanceText: quote.acceptanceText, companySignatory: sig }
    const next: QuoteDefaults = { ...base, companySignatory: sig }
    await browserSettings.saveQuoteDefaults(next)
    setDefaults(next)
  }
  const signatureError = (e: unknown) => setNotice(e instanceof Error ? e.message : 'Could not make the signature.')
  const makeSignature = async () => {
    try {
      const url = await generateSignature(quote.companySignatory.name)
      const sig = { ...quote.companySignatory, signatureDataUrl: url, signatureAuto: true }
      edit((q) => ({ ...q, companySignatory: sig }))
      await rememberSignatory(sig)
    } catch (e) {
      signatureError(e)
    }
  }
  /** Redraws a generated signature after the name is edited. A pictured signature you uploaded is left alone. */
  const refreshGeneratedSignature = async () => {
    if (!quote.companySignatory.name.trim()) return
    if (quote.companySignatory.signatureAuto) await makeSignature()
    else await rememberSignatory(quote.companySignatory)
  }
  const uploadSignature = async (file: File | undefined) => {
    if (!file) return
    try {
      const url = await signatureFromFile(file)
      const sig = { ...quote.companySignatory, signatureDataUrl: url, signatureAuto: false }
      edit((q) => ({ ...q, companySignatory: sig }))
      await rememberSignatory(sig)
    } catch (e) {
      signatureError(e)
    }
  }
  const updateItem = (item: QuoteItem) => edit((q) => ({ ...q, items: q.items.map((i) => (i.id === item.id ? item : i)) }))

  /** Reads one product link and fills the row. Safe to run for several rows at once. */
  const runImport = async (itemId: string, url: string) => {
    setImports((m) => ({ ...m, [itemId]: { busy: true, notes: [] } }))
    const out = await importFromLink(url)
    let notes: string[] = []
    if (out.product) {
      const failed = Boolean(out.error)
      setQuote((q) => ({
        ...q,
        items: q.items.map((it) => {
          if (it.id !== itemId) return it
          const applied = applyImport(it, out.product!, pricing, { onlyEmpty: failed })
          notes = applied.notes
          return applied.item
        }),
      }))
      setDirty(true)
    }
    setImports((m) => ({ ...m, [itemId]: { busy: false, error: out.error, notes } }))
  }

  const addFromLinks = () => {
    const urls = bulkLinks.split(/\s+/).map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u))
    if (urls.length === 0) return
    const created = urls.map((u) => newItem({ sourceUrl: u }))
    edit((q) => {
      const blank = (i: QuoteItem) => !i.name && !i.brand && i.unitPrice === 0 && !i.sourceUrl
      const kept = q.items.length === 1 && blank(q.items[0]) ? [] : q.items
      return { ...q, items: [...kept, ...created] }
    })
    setBulkLinks('')
    // Fetch one at a time so shops that limit requests are not hit all at once.
    void (async () => {
      for (const it of created) await runImport(it.id, it.sourceUrl ?? '')
    })()
  }

  /** Adds products sent by the browser extension as new rows. */
  const addFromInbox = async (entries: InboxEntry[]) => {
    const created: { item: QuoteItem; notes: string[] }[] = []
    for (const entry of entries) {
      const applied = applyImport(newItem(), await shrinkPhoto(entry.product), pricing)
      created.push({ item: applied.item, notes: applied.notes })
    }
    edit((q) => {
      const blank = (i: QuoteItem) => !i.name && !i.brand && i.unitPrice === 0 && !i.sourceUrl
      const kept = q.items.length === 1 && blank(q.items[0]) ? [] : q.items
      return { ...q, items: [...kept, ...created.map((c) => c.item)] }
    })
    setImports((m) => {
      const next = { ...m }
      for (const c of created) next[c.item.id] = { busy: false, notes: c.notes }
      return next
    })
  }

  const saveNow = async () => {
    await browserQuotes.save(quote)
    setDirty(false)
    setStatus(`Saved in this browser at ${new Date().toLocaleTimeString()}`)
    await refreshDrafts()
  }

  const duplicateDraft = async (q: Quote) => {
    const copy = { ...cloneAsNew(q), quoteNumber: suggestQuoteNumber(usedNumbers) }
    await browserQuotes.save(copy)
    await refreshDrafts()
    openQuote(copy)
    setNotice(`Duplicated as ${copy.quoteNumber}.`)
  }

  const deleteDraft = async (q: Quote) => {
    if (!window.confirm(`Delete draft ${q.quoteNumber || '(no number)'} for ${q.client.name || 'no client'}? This cannot be undone.`)) return
    await browserQuotes.remove(q.id)
    await refreshDrafts()
    if (q.id === quote.id) startNewQuote(drafts.filter((d) => d.id !== q.id).map((d) => d.quoteNumber))
  }

  /** Makes the next revision of this quote (same number, R+1). The current version stays, marked Revised. */
  const startRevision = async () => {
    if (!window.confirm(`Make revision ${revisionLabel(quote.revision + 1)} of ${quote.quoteNumber}? The current version is kept and marked Revised.`)) return
    const { old, next } = reviseQuote(quote)
    await browserQuotes.save(old)
    await browserQuotes.save(next)
    await refreshDrafts()
    openQuote(next)
    setNotice(`Revision ${revisionLabel(next.revision)} started. The earlier version is marked Revised.`)
  }

  const deposit = depositInfo(quote)
  const registerQuotes = [quote, ...drafts.filter((d) => d.id !== quote.id)]

  const moveItem = (i: number, d: -1 | 1) =>
    edit((q) => {
      const j = i + d
      if (j < 0 || j >= q.items.length) return q
      const items = q.items.slice()
      ;[items[i], items[j]] = [items[j], items[i]]
      return { ...q, items }
    })

  const onImport = async (file: File | undefined) => {
    if (!file) return
    try {
      const imported = parseDraftFile(await file.text())
      const copy = { ...imported, id: uid() }
      await browserQuotes.save(copy)
      await refreshDrafts()
      openQuote(copy)
      setNotice('Draft imported.')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Import failed.')
    }
  }

  // All quotes + signed copies + defaults in one file, to move them to another computer or keep a backup.
  const backupAll = async () => {
    try {
      const b = await buildQuotesBackup()
      download(`ARCHII quotes backup ${todayIso()}.json`, new Blob([b.text], { type: 'application/json' }))
      setNotice(`Backed up ${b.quotes} quotes and ${b.files} signed copies / slips. The file holds your bank details: keep it private.`)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Backup failed.')
    }
  }

  const restoreAll = async (file: File | undefined) => {
    if (!file) return
    try {
      const message = await restoreQuotesBackup(await file.text())
      // Reload so Quotes, Today, To order and Money all read the restored quotes and defaults.
      window.alert(message)
      window.location.reload()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Restore failed.')
    }
  }

  const exportDraft = () =>
    download(`DRAFT-${quote.quoteNumber || 'unnumbered'}.json`, new Blob([toDraftFile(quote)], { type: 'application/json' }))

  const downloadPdf = () => {
    if (preview.blob) download(quoteFileName(quote.quoteNumber), preview.blob)
  }

  const missing: string[] = []
  if (!quote.quoteNumber.trim()) missing.push('quote number')
  if (!quote.client.name.trim()) missing.push('client name')
  if (!quote.client.address.trim()) missing.push('client address')
  if (!quote.client.contact.trim()) missing.push('client contact')
  if (quote.items.some((i) => !i.name.trim())) missing.push('a product name')

  return (
    <div className="app">
      <header className="topbar">
        <div className="seg" role="tablist" aria-label="Quotes view">
          <button type="button" role="tab" aria-selected={view === 'edit'} className={view === 'edit' ? 'on' : ''} onClick={() => setView('edit')}>Editor</button>
          <button type="button" role="tab" aria-selected={view === 'register'} className={view === 'register' ? 'on' : ''} onClick={() => setView('register')}>Register ({registerQuotes.length})</button>
        </div>
        <div className="top-actions">
          <button type="button" onClick={() => startNewQuote(usedNumbers)}>New quote</button>
          {view === 'edit' ? <>
          <button type="button" onClick={saveNow}>Save</button>
          <button type="button" onClick={() => duplicateDraft(quote)}>Duplicate</button>
          <button type="button" onClick={exportDraft}>Export draft</button>
          <button type="button" onClick={() => importRef.current?.click()}>Import draft</button>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(e) => { void onImport(e.target.files?.[0]); e.target.value = '' }} />
          <button type="button" onClick={() => openQuote(sampleQuote())}>Load sample</button>
          <button type="button" className="primary" onClick={downloadPdf} disabled={!preview.blob || preview.busy}>Download PDF</button>
          </> : <>
          <button type="button" onClick={() => void backupAll()} title="Download one file with every quote, signed copy and saved default">Back up all quotes</button>
          <button type="button" onClick={() => restoreRef.current?.click()} title="Add the quotes from a backup file. Nothing here is deleted.">Restore from backup</button>
          <input ref={restoreRef} type="file" accept="application/json,.json" hidden onChange={(e) => { void restoreAll(e.target.files?.[0]); e.target.value = '' }} />
          </>}
        </div>
      </header>
      <div className="statusbar" role="status">
        <span>{dirty ? 'Unsaved changes…' : status}</span>
        {notice ? <span className="notice">{notice} <button type="button" onClick={() => setNotice('')} aria-label="Dismiss">×</button></span> : null}
      </div>

      {view === 'register' ? <QuotesRegister quotes={registerQuotes} currentId={quote.id} onOpen={openQuote} /> : null}
      <div className="layout" hidden={view !== 'edit'}>
        <main className="editor">
          <section className="panel">
            <h2>Quote</h2>
            <div className="grid3">
              <label>Quote number<input placeholder={suggestedNumber} value={quote.quoteNumber} onChange={(e) => edit((q) => ({ ...q, quoteNumber: e.target.value }))} onBlur={() => { if (quote.quoteNumber.trim() === '') edit((q) => ({ ...q, quoteNumber: suggestedNumber })) }} /></label>
              <label>Issue date<input type="date" value={quote.issueDate} onChange={(e) => edit((q) => ({ ...q, issueDate: e.target.value, expiryDate: addDays(e.target.value, 30) }))} /></label>
              <label>Valid until<input type="date" value={quote.expiryDate} onChange={(e) => edit((q) => ({ ...q, expiryDate: e.target.value }))} /></label>
            </div>
          </section>

          <section className="panel status-panel">
            <div className="section-head">
              <h2>Status</h2>
              <span className="row">
                <span className={'chip st-' + quote.status}>{STATUS_LABEL[quote.status]}</span>
                <span className="chip rev">{revisionLabel(quote.revision)}</span>
                {quote.closed ? <span className="chip st-closed">Closed</span> : null}
              </span>
            </div>
            <div className="grid3">
              <label>Status
                <select value={quote.status} onChange={(e) => edit((q) => { const status = e.target.value as QuoteStatus; return { ...q, status, acceptedOn: status === 'accepted' && !q.acceptedOn ? todayIso() : q.acceptedOn } })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </label>
              <label>Deposit paid (THB)
                <MoneyInput ariaLabel="Deposit paid" decimals={2} value={quote.depositPaid} onChange={(v) => edit((q) => ({ ...q, depositPaid: v, depositPaidDate: v > 0 && !q.depositPaidDate ? todayIso() : q.depositPaidDate }))} />
              </label>
              <label>Paid on<input type="date" value={quote.depositPaidDate} onChange={(e) => edit((q) => ({ ...q, depositPaidDate: e.target.value }))} /></label>
            </div>
            <div className="status-foot">
              <span className={'dep dep-' + deposit.state}>
                {DEPOSIT_LABEL[deposit.state]}: required {formatThb(deposit.required)} · paid {formatThb(deposit.paid)}
                {deposit.state === 'partial' ? ' · still ' + formatThb(deposit.shortfall) : ''}
              </span>
              <span className="row">
                <label className="inline check"><input type="checkbox" checked={quote.closed} onChange={(e) => edit((q) => ({ ...q, closed: e.target.checked }))} /> Closed</label>
                <button type="button" onClick={() => void startRevision()} disabled={!quote.quoteNumber.trim()}>New revision</button>
              </span>
            </div>
          </section>

          <section className="panel">
            <h2>Prepared for</h2>
            <div className="client-row">
              <label>Client name<input value={quote.client.name} onChange={(e) => edit((q) => ({ ...q, client: { ...q.client, name: e.target.value } }))} /></label>
              <label>Contact (phone / email)<input value={quote.client.contact} onChange={(e) => edit((q) => ({ ...q, client: { ...q.client, contact: e.target.value } }))} /></label>
              <label>Address<textarea rows={1} value={quote.client.address} onChange={(e) => edit((q) => ({ ...q, client: { ...q.client, address: e.target.value } }))} /></label>
            </div>
          </section>

          <InboxPanel onAdd={addFromInbox} />

          <section className="panel">
            <div className="section-head">
              <h2>Products</h2>
              <button type="button" onClick={() => edit((q) => ({ ...q, items: [...q.items, newItem()] }))}>Add product</button>
            </div>
            <details className="bulk">
              <summary>Add products from links</summary>
              <p className="muted">Paste one link per line. Photo, brand, name, size and price are fetched for you. Then set the quantity.</p>
              <textarea rows={3} placeholder="https://www.waterworks.com/…" value={bulkLinks} onChange={(e) => setBulkLinks(e.target.value)} aria-label="Product links" />
              <div className="row"><button type="button" className="primary" onClick={addFromLinks} disabled={!bulkLinks.trim()}>Add and fetch</button></div>
            </details>
            {quote.items.map((item, i) => (
              <ItemCard
                key={item.id}
                item={item}
                index={i}
                count={quote.items.length}
                lineNet={totals.lines[i]?.lineNet ?? 0}
                pricingSettings={pricing}
                importStatus={imports[item.id]}
                onChange={updateItem}
                onRemove={() => edit((q) => ({ ...q, items: q.items.length === 1 ? [newItem()] : q.items.filter((x) => x.id !== item.id) }))}
                onDuplicate={() => edit((q) => {
                  const items = q.items.slice()
                  items.splice(i + 1, 0, { ...item, id: uid(), discount: { ...item.discount }, pricing: item.pricing ? { ...item.pricing } : undefined })
                  return { ...q, items }
                })}
                onMove={(d) => moveItem(i, d)}
              />
            ))}
          </section>

          <section className="panel">
            <h2>Totals</h2>
            <label className="inline">Deposit %
              <input type="number" min={0} max={100} step="any" value={quote.depositPercent} onChange={(e) => edit((q) => ({ ...q, depositPercent: Number(e.target.value) || 0 }))} />
            </label>
            <dl className="totals">
              <dt>Subtotal</dt><dd>{formatThb(totals.subtotal)}</dd>
              <dt>Discounts</dt><dd>-{formatThb(totals.totalDiscount)}</dd>
              <dt className="strong">Net total (THB, VAT included)</dt><dd className="strong">{formatThb(totals.netTotal)}</dd>
              <dt>Deposit ({quote.depositPercent}%)</dt><dd>{formatThb(totals.deposit)}</dd>
              <dt>Remaining balance</dt><dd>{formatThb(totals.balance)}</dd>
            </dl>
            {totals.warnings.map((w) => <p className="error" key={w}>{w}</p>)}
            {missing.length > 0 ? <p className="hint">Before sending, fill in: {missing.join(', ')}.</p> : null}
          </section>

          <details className="panel">
            <summary>Payment and signatures</summary>
            <div className="default-bar">
              <span className="muted">New quotes start with the saved default for this section.</span>
              <button type="button" onClick={saveDefaults}>Save as default</button>
              <button type="button" onClick={revertToDefaults}>Revert to default</button>
            </div>
            <div className="grid2">
              <label>Bank<input value={quote.payment.bankName} onChange={(e) => edit((q) => ({ ...q, payment: { ...q.payment, bankName: e.target.value } }))} /></label>
              <label>Account type<input value={quote.payment.accountType} onChange={(e) => edit((q) => ({ ...q, payment: { ...q.payment, accountType: e.target.value } }))} /></label>
              <label>Account number<input value={quote.payment.accountNumber} onChange={(e) => edit((q) => ({ ...q, payment: { ...q.payment, accountNumber: e.target.value } }))} /></label>
              <label>Account name<input value={quote.payment.accountName} onChange={(e) => edit((q) => ({ ...q, payment: { ...q.payment, accountName: e.target.value } }))} /></label>
              <label className="full">Acceptance text<textarea rows={3} value={quote.acceptanceText} onChange={(e) => edit((q) => ({ ...q, acceptanceText: e.target.value }))} /></label>
              <label>Client signatory<input placeholder={quote.client.name || 'Uses the client name above'} value={quote.clientSignatory.name} onChange={(e) => edit((q) => ({ ...q, clientSignatory: { ...q.clientSignatory, name: e.target.value } }))} /></label>
              <label>ARCHII signatory<input value={quote.companySignatory.name} onChange={(e) => edit((q) => ({ ...q, companySignatory: { ...q.companySignatory, name: e.target.value } }))} onBlur={() => void refreshGeneratedSignature()} /></label>
              <div className="full signature-box">
                <span className="muted">ARCHII signature (printed above the signature line, so you don't have to sign by hand)</span>
                <div className="signature-actions">
                  <button type="button" onClick={() => void makeSignature()}>Generate from name</button>
                  <button type="button" onClick={() => sigFileRef.current?.click()}>Upload signature image</button>
                  {quote.companySignatory.signatureDataUrl ? (
                    <button type="button" onClick={() => edit((q) => ({ ...q, companySignatory: { ...q.companySignatory, signatureDataUrl: undefined } }))}>Remove</button>
                  ) : null}
                  <input ref={sigFileRef} type="file" accept="image/*" hidden onChange={(e) => { void uploadSignature(e.target.files?.[0]); e.target.value = '' }} />
                </div>
                {quote.companySignatory.signatureDataUrl ? <img className="signature-preview" src={quote.companySignatory.signatureDataUrl} alt="ARCHII signature" /> : null}
              </div>
            </div>
          </details>

          <TermsEditor terms={quote.terms} onChange={(terms) => edit((q) => ({ ...q, terms }))} />
          <PricingSettingsPanel value={pricing} onChange={(s) => { setPricing(s); void browserSettings.savePricing(s) }} />
          <DraftsPanel drafts={drafts} currentId={quote.id} onOpen={openQuote} onDuplicate={duplicateDraft} onDelete={deleteDraft} />
        </main>

        <aside className="preview" aria-label="Live PDF preview" ref={paneRef}>
          <div className="preview-bar">
            <strong>Live preview</strong>
            <span className="muted">{preview.busy ? 'Updating…' : 'Matches the PDF download'}</span>
          </div>
          {preview.error ? <p className="error">{preview.error}</p> : null}
          {preview.url && zoomParam ? <iframe key={preview.url + zoomParam} title="Quotation PDF preview" src={`${preview.url}#toolbar=0&navpanes=0&${zoomParam}`} /> : <div className="preview-empty">Building preview…</div>}
        </aside>
      </div>
    </div>
  )
}
