/**
 * Small messages between the Today page and the Quotes page, which are separate screens in the same app.
 * - Today asks Quotes to open a quote.
 * - Today tells Quotes that it saved a quote (an item was marked ordered), so Quotes does not overwrite it later.
 */

const OPEN_KEY = 'archii-open-quote'
export const OPEN_QUOTE_EVENT = 'archii-open-quote'
export const QUOTES_CHANGED_EVENT = 'archii-quotes-changed'
/** Money changed the exchange rate of the cost calculator, so Quotes reloads its pricing settings. */
export const PRICING_CHANGED_EVENT = 'archii-pricing-changed'

export function announcePricingChanged(): void {
  window.dispatchEvent(new Event(PRICING_CHANGED_EVENT))
}

/** Asks Quotes to open this quote, and goes to Quotes. Works even if Quotes has not been opened yet. */
export function requestOpenQuote(id: string): void {
  try { sessionStorage.setItem(OPEN_KEY, id) } catch { /* private window: the quote just will not be pre-opened */ }
  window.dispatchEvent(new Event(OPEN_QUOTE_EVENT))
  window.location.hash = '#/quotes'
}

/** The quote Today asked for, once. */
export function takeOpenQuote(): string | undefined {
  try {
    const id = sessionStorage.getItem(OPEN_KEY) ?? undefined
    sessionStorage.removeItem(OPEN_KEY)
    return id
  } catch {
    return undefined
  }
}

export function announceQuotesChanged(id: string): void {
  window.dispatchEvent(new CustomEvent<string>(QUOTES_CHANGED_EVENT, { detail: id }))
}
