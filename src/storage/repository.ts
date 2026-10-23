import type { PricingSettings, Quote, QuoteDefaults } from '../domain/types'

/**
 * Storage contract. The app only talks to this interface, so a shared database with team login
 * can replace the browser version without touching the UI, calculations or PDF template.
 */
export interface QuoteRepository {
  list(): Promise<Quote[]>
  get(id: string): Promise<Quote | undefined>
  save(quote: Quote): Promise<void>
  remove(id: string): Promise<void>
}

export interface SettingsRepository {
  getPricing(): Promise<PricingSettings | undefined>
  savePricing(settings: PricingSettings): Promise<void>
  getQuoteDefaults(): Promise<QuoteDefaults | undefined>
  saveQuoteDefaults(defaults: QuoteDefaults): Promise<void>
}

/** Draft file format used by Export and Import. */
export interface DraftFile {
  app: 'archii-quote'
  version: 1
  quote: Quote
}
