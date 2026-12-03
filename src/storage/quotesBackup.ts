import { createStore, entries, get, set, values } from 'idb-keyval'
import { withStatusDefaults } from '../domain/status'
import type { PricingSettings, Quote, QuoteDefaults } from '../domain/types'

/**
 * One file with everything the Quotes side keeps in this browser: all quotes, the signed copies and deposit slips,
 * the saved pricing and the quote defaults (bank details, signatory). Used to move quotes to another computer or
 * browser, or as a backup until the shared database arrives. The file holds real bank details: keep it private.
 */
export interface QuotesBackupFile {
  app: 'archii-quotes-backup'
  version: 1
  savedAt: string
  quotes: Quote[]
  /** Signed copies (key = quote id) and deposit slips (key = "receipt:..."), as base64. */
  files: { key: string; type: string; base64: string }[]
  pricing?: PricingSettings
  quoteDefaults?: QuoteDefaults
}

// The same stores the app uses (see browserRepository.ts and signedFiles.ts).
const quoteStore = createStore('archii-quote-db', 'quotes')
const settingsStore = createStore('archii-quote-settings-db', 'settings')
const fileStore = createStore('archii-signed-db', 'files')

export function parseQuotesBackup(text: string): QuotesBackupFile {
  const data = JSON.parse(text) as Partial<QuotesBackupFile>
  if (data.app !== 'archii-quotes-backup' || !Array.isArray(data.quotes)) throw new Error('This is not an ARCHII quotes backup file.')
  return { ...data, files: Array.isArray(data.files) ? data.files : [] } as QuotesBackupFile
}

export interface MergePlan {
  /** Quotes to write: new here, or newer in the file than here. */
  write: Quote[]
  added: number
  updated: number
  /** Same quote already here and at least as new: left alone. */
  kept: number
}

/** Merge, never wipe: a quote only replaces the one here when the file's copy was saved later. */
export function planQuoteMerge(here: Quote[], incoming: Quote[]): MergePlan {
  const byId = new Map(here.map((q) => [q.id, q]))
  const plan: MergePlan = { write: [], added: 0, updated: 0, kept: 0 }
  for (const q of incoming) {
    const mine = byId.get(q.id)
    if (!mine) { plan.write.push(q); plan.added++ }
    else if ((q.updatedAt ?? '') > (mine.updatedAt ?? '')) { plan.write.push(q); plan.updated++ }
    else plan.kept++
  }
  return plan
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

function base64ToBlob(base64: string, type: string): Blob {
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

export async function buildQuotesBackup(): Promise<{ text: string; quotes: number; files: number }> {
  const [quotes, fileEntries, pricing, quoteDefaults] = await Promise.all([
    values<Quote>(quoteStore),
    entries<string, Blob>(fileStore),
    get<PricingSettings>('pricing', settingsStore),
    get<QuoteDefaults>('quoteDefaults', settingsStore),
  ])
  const files = await Promise.all(
    fileEntries.filter(([, b]) => b instanceof Blob).map(async ([key, b]) => ({ key: String(key), type: b.type, base64: await blobToBase64(b) })),
  )
  const file: QuotesBackupFile = { app: 'archii-quotes-backup', version: 1, savedAt: new Date().toISOString(), quotes, files, pricing, quoteDefaults }
  return { text: JSON.stringify(file), quotes: quotes.length, files: files.length }
}

/** Adds what is missing here and updates older quotes. Files and settings already here are never overwritten. */
export async function restoreQuotesBackup(text: string): Promise<string> {
  const data = parseQuotesBackup(text)
  const here = await values<Quote>(quoteStore)
  const plan = planQuoteMerge(here, data.quotes)
  // Written as they are (not through browserQuotes.save), so each quote keeps its own "last saved" time.
  for (const q of plan.write) await set(q.id, withStatusDefaults(q), quoteStore)

  const haveKeys = new Set((await entries(fileStore)).map(([k]) => String(k)))
  let filesAdded = 0
  for (const f of data.files) {
    if (haveKeys.has(f.key)) continue
    await set(f.key, base64ToBlob(f.base64, f.type), fileStore)
    filesAdded++
  }

  const settings: string[] = []
  if (data.pricing && !(await get('pricing', settingsStore))) { await set('pricing', data.pricing, settingsStore); settings.push('pricing') }
  if (data.quoteDefaults && !(await get('quoteDefaults', settingsStore))) { await set('quoteDefaults', data.quoteDefaults, settingsStore); settings.push('bank and signature defaults') }

  const parts = [`${plan.added} quotes added`, `${plan.updated} updated`]
  if (plan.kept) parts.push(`${plan.kept} already here`)
  parts.push(`${filesAdded} signed copies / slips added`)
  if (settings.length) parts.push(settings.join(' and ') + ' restored')
  return 'Backup restored: ' + parts.join(', ') + '.'
}
