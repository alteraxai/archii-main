import { createStore, del, get, set } from 'idb-keyval'

/**
 * The signed quotations (PDF or photo) are kept in this browser's IndexedDB, apart from the quotes, so exporting a quote
 * draft stays small. Like the quotes they live on this computer only until the shared database arrives.
 */
const store = createStore('archii-signed-db', 'files')

/** The biggest file accepted. A scanned page is usually well under this. */
export const MAX_SIGNED_BYTES = 15 * 1024 * 1024

export function checkSignedFile(file: { name: string; type: string; size: number }): string | null {
  const ok = file.type === 'application/pdf' || file.type.startsWith('image/') || /\.(pdf|png|jpe?g|webp|heic)$/i.test(file.name)
  if (!ok) return 'Please choose a PDF or a photo of the signed quote.'
  if (file.size > MAX_SIGNED_BYTES) return 'That file is larger than 15 MB. Please send a smaller scan.'
  return null
}

/** Deposit slips, in the same store under their own keys ("receipt:<quote id>:<time>"), so a revision can keep pointing at one. */
export const receiptFiles = {
  newKey: (quoteId: string) => `receipt:${quoteId}:${Date.now()}`,
  put: (key: string, file: Blob) => set(key, file, store),
  get: (key: string) => get<Blob>(key, store),
  remove: (key: string) => del(key, store),
}

export const signedFiles = {
  put: (quoteId: string, file: Blob) => set(quoteId, file, store),
  get: (quoteId: string) => get<Blob>(quoteId, store),
  remove: (quoteId: string) => del(quoteId, store),
}
