import { parseProductHtml, productFromUrl } from '../src/import/parseProduct.ts'
import type { ImportResponse, ImportedProduct } from '../src/import/types.ts'
import { fetchWithBrowser } from './browserFetch.ts'
import { getBytes, UrlRejectedError } from './safeFetch.ts'

/** Does the parsed page contain enough to be worth using? */
function hasUsefulData(p: ImportedProduct): boolean {
  return p.imageUrl !== undefined || p.priceAmount !== undefined || p.notes.every((n) => !n.includes('structured product data'))
}

export async function downloadImage(imageUrl: string, pageUrl: string): Promise<string | undefined> {
  try {
    const res = await getBytes(imageUrl, {
      maxBytes: 8_000_000,
      timeoutMs: 20_000,
      accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      referer: pageUrl,
    })
    const type = res.contentType.split(';')[0].trim().toLowerCase()
    if (res.status !== 200 || !type.startsWith('image/')) return undefined
    return `data:${type};base64,${res.body.toString('base64')}`
  } catch {
    return undefined
  }
}

export async function importProduct(url: string): Promise<ImportResponse> {
  const link = url.trim()
  let product: ImportedProduct | undefined
  let method: ImportedProduct['method'] = 'direct'
  let directError = ''
  // Page that loaded but had no usable product data. Its title is still a better guess than the link.
  let weakParse: ImportedProduct | undefined

  try {
    const res = await getBytes(link)
    if (res.status === 200) {
      product = parseProductHtml(res.body.toString('utf8'), res.finalUrl)
      if (!hasUsefulData(product)) weakParse = product
    } else {
      directError = `The website refused the request (error ${res.status}).`
    }
  } catch (e) {
    if (e instanceof UrlRejectedError) return { ok: false, error: e.message }
    directError = e instanceof Error ? e.message : 'Could not reach the website.'
  }

  if (!product || !hasUsefulData(product)) {
    try {
      const html = await fetchWithBrowser(link)
      const viaBrowser = parseProductHtml(html, link)
      if (hasUsefulData(viaBrowser)) {
        product = viaBrowser
        method = 'browser'
      }
    } catch (e) {
      directError ||= e instanceof Error ? e.message : 'The browser could not open the page.'
    }
  }

  if (!product || !hasUsefulData(product)) {
    const fromLink = productFromUrl(link)
    const partial: ImportedProduct = weakParse
      ? { ...fromLink, name: weakParse.name ?? fromLink.name, notes: [] }
      : fromLink
    partial.notes.push('Name and brand were guessed. Add the photo, size and price by hand.')
    return {
      ok: false,
      error: `${directError || 'This website did not return product details.'} Many large shops block automatic readers. Name and brand were guessed from the link.`,
      partial,
    }
  }

  product.method = method
  if (product.imageUrl) {
    product.imageDataUrl = await downloadImage(product.imageUrl, product.sourceUrl)
    if (!product.imageDataUrl) product.notes.push('The photo was found but could not be downloaded. Upload one.')
  }
  return { ok: true, product }
}
