import { createStore, del, get, set, values } from 'idb-keyval'
import { withStatusDefaults } from '../domain/status'
import type { PricingSettings, Quote, QuoteDefaults } from '../domain/types'
import type { DraftFile, QuoteRepository, SettingsRepository } from './repository'

/**
 * Drafts live in this browser's IndexedDB, on this computer only. Clearing site data deletes them,
 * and other people or devices cannot see them. Use Export draft to keep a backup file.
 */
const quoteStore = createStore('archii-quote-db', 'quotes')
const settingsStore = createStore('archii-quote-settings-db', 'settings')

export const browserQuotes: QuoteRepository = {
  async list() {
    const all = (await values<Quote>(quoteStore)).map(withStatusDefaults)
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  },
  async get(id) {
    const q = await get<Quote>(id, quoteStore)
    return q ? withStatusDefaults(q) : undefined
  },
  async save(quote) {
    await set(quote.id, { ...quote, updatedAt: new Date().toISOString() }, quoteStore)
  },
  remove: (id) => del(id, quoteStore),
}

export const browserSettings: SettingsRepository = {
  getPricing: () => get<PricingSettings>('pricing', settingsStore),
  savePricing: (s) => set('pricing', s, settingsStore),
  getQuoteDefaults: () => get<QuoteDefaults>('quoteDefaults', settingsStore),
  saveQuoteDefaults: (d) => set('quoteDefaults', d, settingsStore),
}

export function toDraftFile(quote: Quote): string {
  const file: DraftFile = { app: 'archii-quote', version: 1, quote }
  return JSON.stringify(file, null, 2)
}

export function parseDraftFile(text: string): Quote {
  const data = JSON.parse(text) as Partial<DraftFile>
  if (data.app !== 'archii-quote' || !data.quote || !Array.isArray(data.quote.items)) {
    throw new Error('This is not an ARCHII quote draft file.')
  }
  return withStatusDefaults(data.quote)
}
