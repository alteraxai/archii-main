import { createStore, del, get, set } from 'idb-keyval'
import { EMPTY_BOOK, withBookDefaults, type MoneyBook } from '../money/money'

/**
 * The money book lives in this browser's IndexedDB, on this computer only, like the quotes, until the shared database
 * arrives. Use Backup on the Money page to keep a copy. Slips (photos of bank transfers) are kept apart under their own keys.
 */
const store = createStore('archii-money-db', 'book')
const slipStore = createStore('archii-money-slips-db', 'files')

export const moneyStore = {
  async load(): Promise<MoneyBook> {
    const saved = await get<MoneyBook>('book', store)
    return saved ? withBookDefaults(saved) : { ...EMPTY_BOOK }
  },
  save: (book: MoneyBook) => set('book', book, store),
}

export const moneySlips = {
  newKey: (entryId: string) => `slip:${entryId}:${Date.now()}`,
  put: (key: string, file: Blob) => set(key, file, slipStore),
  get: (key: string) => get<Blob>(key, slipStore),
  remove: (key: string) => del(key, slipStore),
}
