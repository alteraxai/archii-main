import { resizeImageBlob } from '../ui/imageUtils'
import type { ImportResponse, ImportedProduct } from './types'

export interface ImportOutcome {
  /** Details to apply to the row. Present on success and, partly, on failure. */
  product?: ImportedProduct
  error?: string
}

/** Asks the local server to read a product link, then shrinks the photo so drafts stay small. */
export async function importFromLink(url: string): Promise<ImportOutcome> {
  let data: ImportResponse
  try {
    const res = await fetch('/api/import-product', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    })
    data = (await res.json()) as ImportResponse
  } catch {
    return { error: 'Could not reach the import service. Is the app running with npm run dev?' }
  }
  if (!data.ok) return { error: data.error, product: data.partial }

  return { product: await shrinkPhoto(data.product) }
}

/**
 * Re-encodes the downloaded photo as a small JPEG/PNG. Shops often serve WebP or AVIF, which a browser
 * shows but the PDF cannot draw, so every photo goes through this before it is stored.
 */
export async function shrinkPhoto(product: ImportedProduct): Promise<ImportedProduct> {
  if (!product.imageDataUrl) return product
  try {
    const blob = await (await fetch(product.imageDataUrl)).blob()
    return { ...product, imageDataUrl: await resizeImageBlob(blob) }
  } catch {
    return { ...product, imageDataUrl: undefined, notes: [...product.notes, 'The photo could not be processed. Upload one.'] }
  }
}
