import type { ImportedProduct, ScreenData } from './types.ts'

/**
 * Reads product details out of a retailer page. Pure text processing, no network and no DOM,
 * so it runs the same on the server and in tests. Order of trust:
 *   1. schema.org JSON-LD "Product" data (most shops publish it)
 *   2. Open Graph / meta tags
 *   3. the page <title> and the link itself
 */

const BRAND_BY_DOMAIN: Array<[RegExp, string]> = [
  [/(^|\.)waterworks\.com$/, 'Waterworks'],
  [/(^|\.)rh\.com$/, 'RH'],
  [/(^|\.)cb2\.com$/, 'CB2'],
  [/(^|\.)sohohome\.com$/, 'SOHO'],
  [/(^|\.)rejuvenation\.com$/, 'Rejuvenation'],
  [/(^|\.)classicbrass\.com$/, 'Classic Brass'],
  [/(^|\.)westelm\.com$/, 'West Elm'],
  [/(^|\.)potterybarn\.com$/, 'Pottery Barn'],
  [/(^|\.)crateandbarrel\.com$/, 'Crate & Barrel'],
  [/(^|\.)arhaus\.com$/, 'Arhaus'],
  [/(^|\.)williams-sonoma\.com$/, 'Williams-Sonoma'],
  [/(^|\.)article\.com$/, 'Article'],
]

type Json = unknown
type JsonObject = Record<string, Json>

const isObject = (v: Json): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v)

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function clean(s: string | undefined): string | undefined {
  if (!s) return undefined
  const t = decodeEntities(s).replace(/\s+/g, ' ').trim()
  return t || undefined
}

/** Collects <meta> tags regardless of attribute order. The first value for each key wins. */
function readMeta(html: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs: Record<string, string> = {}
    for (const m of tag.matchAll(/([a-zA-Z:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? ''
    }
    const key = (attrs.property ?? attrs.name ?? attrs.itemprop ?? '').toLowerCase()
    if (key && attrs.content !== undefined && !map.has(key)) map.set(key, attrs.content)
  }
  return map
}

function readJsonLd(html: string): JsonObject[] {
  const out: JsonObject[] = []
  const visit = (node: Json) => {
    if (Array.isArray(node)) node.forEach(visit)
    else if (isObject(node)) {
      out.push(node)
      if (node['@graph']) visit(node['@graph'])
      if (node.hasVariant) visit(node.hasVariant)
    }
  }
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const text = m[1].replace(/^\s*<!--/, '').replace(/-->\s*$/, '').trim()
    try {
      visit(JSON.parse(text))
    } catch {
      // Some shops publish slightly broken JSON-LD. Skip that block and use the other sources.
    }
  }
  return out
}

function hasType(node: JsonObject, type: string): boolean {
  const t = node['@type']
  return Array.isArray(t) ? t.includes(type) : t === type
}

function text(v: Json): string | undefined {
  if (typeof v === 'string') return clean(v)
  if (typeof v === 'number') return String(v)
  if (isObject(v)) return text(v.name ?? v.value)
  return undefined
}

function firstImage(v: Json): string | undefined {
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return v.map(firstImage).find(Boolean)
  if (isObject(v)) return firstImage(v.url ?? v.contentUrl)
  return undefined
}

function toNumber(v: Json): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number(v.replace(/[^0-9.]/g, ''))
    return Number.isFinite(n) && n > 0 ? n : undefined
  }
  return undefined
}

function readOffer(offers: Json): { amount?: number; currency?: string; availability?: string } {
  const list = Array.isArray(offers) ? offers : [offers]
  for (const o of list) {
    if (!isObject(o)) continue
    const spec = isObject(o.priceSpecification) ? o.priceSpecification : undefined
    const amount = toNumber(o.price) ?? toNumber(o.lowPrice) ?? toNumber(spec?.price)
    if (amount !== undefined) {
      const currency = text(o.priceCurrency) ?? text(spec?.priceCurrency)
      return { amount, currency: currency?.toUpperCase(), availability: text(o.availability) }
    }
  }
  return {}
}

/** Turns schema.org availability ("https://schema.org/InStock") or page wording into a label and a yes/no. */
export function stockFrom(raw: string | undefined): { stock?: string; inStock?: boolean } {
  if (!raw) return {}
  const t = raw.toLowerCase().replace(/[^a-z]/g, '')
  if (/outofstock|soldout|unavailable|discontinued/.test(t)) return { stock: 'Out of stock', inStock: false }
  if (/backorder/.test(t)) return { stock: 'Backorder', inStock: false }
  if (/preorder/.test(t)) return { stock: 'Pre-order' }
  if (/specialorder|madetoorder/.test(t)) return { stock: 'Special order' }
  if (/readyfordelivery/.test(t)) return { stock: 'Ready for delivery', inStock: true }
  if (/limitedavailability/.test(t)) return { stock: 'Limited availability', inStock: true }
  if (/instock|readytoship|availablenow/.test(t)) return { stock: 'In stock', inStock: true }
  return {}
}

const INCHES_PER_UNIT: Record<string, number> = {
  inh: 1, in: 1, inch: 1, inches: 1, '"': 1,
  cmt: 1 / 2.54, cm: 1 / 2.54,
  mmt: 1 / 25.4, mm: 1 / 25.4,
  mtr: 100 / 2.54, m: 100 / 2.54,
  fot: 12, ft: 12,
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function quantitative(v: Json): number | undefined {
  if (!isObject(v)) return undefined
  const value = toNumber(v.value)
  const unit = String(v.unitCode ?? v.unitText ?? '').toLowerCase()
  const factor = INCHES_PER_UNIT[unit]
  return value !== undefined && factor !== undefined ? value * factor : undefined
}

/** Looks for "H23.6 x W15 x D16.9" or "W 38 x D 43 x H 60 cm" style text. Needs a clear unit. */
function dimensionsFromText(source: string): { w: number; d: number; h: number } | undefined {
  const t = decodeEntities(source).replace(/[“”″]/g, '"')
  const found: Record<string, number> = {}
  let unit: string | undefined
  for (const m of t.matchAll(/\b([WDH])\s*:?\s*(\d+(?:\.\d+)?)\s*(cm|mm|in(?:ch(?:es)?)?\b|")?/gi)) {
    const axis = m[1].toUpperCase()
    if (found[axis] === undefined) found[axis] = Number(m[2])
    if (m[3] && !unit) unit = m[3].toLowerCase()
  }
  const factor = unit ? INCHES_PER_UNIT[unit] : undefined
  if (found.W === undefined || found.D === undefined || found.H === undefined || factor === undefined) return undefined
  return { w: found.W * factor, d: found.D * factor, h: found.H * factor }
}

function brandFromHost(host: string): string | undefined {
  for (const [re, name] of BRAND_BY_DOMAIN) if (re.test(host)) return name
  return undefined
}

function titleCase(s: string): string {
  return s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Best guess from the link alone, used when the page cannot be read at all. */
export function productFromUrl(rawUrl: string): ImportedProduct {
  const notes: string[] = []
  let host = ''
  let name: string | undefined
  try {
    const u = new URL(rawUrl)
    host = u.hostname.replace(/^www\./, '')
    const slug = u.pathname
      .split('/')
      .filter((p) => p && !/^(products?|catalog|us|en|us_en|prod\d+|product\.jsp|\d+)$/i.test(p))
      .pop()
    if (slug && /[a-z]{3}/i.test(slug)) name = titleCase(decodeURIComponent(slug).replace(/\.\w+$/, ''))
  } catch {
    notes.push('The link is not a valid web address.')
  }
  return {
    sourceUrl: rawUrl,
    brand: brandFromHost(host) ?? (host ? titleCase(host.split('.')[0]) : undefined),
    name,
    notes,
  }
}

export function parseProductHtml(html: string, pageUrl: string): ImportedProduct {
  const notes: string[] = []
  const fromUrl = productFromUrl(pageUrl)
  const meta = readMeta(html)
  const nodes = readJsonLd(html)
  const product = nodes.find((n) => hasType(n, 'Product')) ?? nodes.find((n) => hasType(n, 'ProductGroup'))
  const variantOffer = product ? undefined : nodes.find((n) => n.offers !== undefined)

  let host = ''
  try {
    host = new URL(pageUrl).hostname.replace(/^www\./, '')
  } catch {
    // productFromUrl already noted the bad link.
  }

  // Name
  let name = text(product?.name) ?? clean(meta.get('og:title'))
  if (!name) {
    const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])
    name = title?.split(/\s[|–—-]\s/)[0]
  }
  name = name ?? fromUrl.name

  // Brand: the shop's own name wins so the quote is consistent (for example "SOHO", not "Soho Home").
  const brand =
    brandFromHost(host) ?? text(product?.brand) ?? clean(meta.get('og:site_name')) ?? fromUrl.brand

  // "1852 - Classic Brass" becomes "1852": drop the shop's own name from the end of a title.
  if (name) {
    const shopNames = [brand, clean(meta.get('og:site_name')), host.split('.')[0]].filter((n): n is string => !!n)
    for (const shop of shopNames) {
      const escaped = shop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const stripped: string = (name as string).replace(new RegExp(`\\s*[|\\u2013\\u2014-]\\s*${escaped}\\s*$`, 'i'), '')
      if (stripped && stripped !== name) {
        name = stripped
        break
      }
    }
  }

  // Photo
  const rawImage = firstImage(product?.image) ?? meta.get('og:image') ?? meta.get('twitter:image')
  let imageUrl: string | undefined
  if (rawImage) {
    try {
      imageUrl = new URL(decodeEntities(rawImage), pageUrl).toString()
    } catch {
      notes.push('The photo link on the page could not be read.')
    }
  }

  // Price
  const offer = readOffer(product?.offers ?? variantOffer?.offers)
  const priceAmount = offer.amount ?? toNumber(meta.get('product:price:amount') ?? meta.get('og:price:amount'))
  const priceCurrency =
    offer.currency ?? clean(meta.get('product:price:currency') ?? meta.get('og:price:currency'))?.toUpperCase()

  // Finish
  let finish = text(product?.color)
  const props = Array.isArray(product?.additionalProperty) ? (product.additionalProperty as Json[]) : []
  if (!finish) {
    for (const p of props) {
      if (isObject(p) && /finish|colou?r/i.test(String(p.name ?? ''))) {
        finish = text(p.value)
        if (finish) break
      }
    }
  }

  // Size
  let dimensionsIn: ImportedProduct['dimensionsIn']
  if (product) {
    const w = quantitative(product.width)
    const d = quantitative(product.depth)
    const h = quantitative(product.height)
    if (w && d && h) dimensionsIn = { widthIn: round1(w), depthIn: round1(d), heightIn: round1(h) }
  }
  if (!dimensionsIn) {
    const sources = [
      text(product?.description),
      clean(meta.get('og:description')),
      clean(meta.get('description')),
      ...props.filter((p) => isObject(p) && /dimension|size/i.test(String(p.name ?? ''))).map((p) => text(p)),
    ]
    for (const s of sources) {
      const dims = s ? dimensionsFromText(s) : undefined
      if (dims) {
        dimensionsIn = { widthIn: round1(dims.w), depthIn: round1(dims.d), heightIn: round1(dims.h) }
        break
      }
    }
  }
  const spec = dimensionsIn
    ? `H${dimensionsIn.heightIn} x W${dimensionsIn.widthIn} x D${dimensionsIn.depthIn}"`
    : undefined

  if (!product) notes.push('This page does not publish structured product data, so details were guessed from its title.')
  if (!imageUrl) notes.push('No product photo was found. Upload one.')
  if (priceAmount === undefined) notes.push('No price was found on the page.')
  if (!dimensionsIn) notes.push('No size was found. Enter width, depth and height to use the cost calculator.')

  const { stock, inStock } = stockFrom(offer.availability)
  return { sourceUrl: pageUrl, brand, name, finish, spec, imageUrl, priceAmount, priceCurrency, dimensionsIn, stock, inStock, notes }
}

/**
 * Combines what the page's data says with what the shopper saw on screen. The price on screen
 * wins because it reflects the chosen finish and size, but both are reported when they differ.
 */
export function mergeScreenData(product: ImportedProduct, screen: ScreenData | undefined): ImportedProduct {
  if (!screen) return product
  const notes = [...product.notes]
  const next: ImportedProduct = { ...product }
  // When the page data's price is also visible on screen, the two agree and the page data is the
  // safer choice: the first price found on screen can be a stray one (a bundle, a reward, another item).
  const shown = screen.configuredPrice ?? screen.prices.find((n) => n > 0)
  if (shown !== undefined) {
    if (product.priceAmount !== undefined && product.priceAmount !== shown) {
      notes.push(`The price on screen is $${shown.toLocaleString('en-US')}, but the page data says ${product.priceAmount.toLocaleString('en-US')}. The on-screen price was used.`)
    }
    if (product.priceAmount === undefined) {
      const i = notes.findIndex((n) => n.startsWith('No price was found'))
      if (i >= 0) notes.splice(i, 1)
    }
    next.priceAmount = shown
    next.priceCurrency = 'USD'
  }
  const seen = stockFrom(screen.stock)
  if (seen.stock) {
    next.stock = seen.stock
    next.inStock = seen.inStock
  }
  if (screen.regularPrice !== undefined && next.priceAmount !== undefined && screen.regularPrice > next.priceAmount) next.regularPrice = screen.regularPrice
  if (screen.options.length > 0) next.selectedOptions = screen.options
  const sizeChoice = (screen.labelled ?? []).find((l) => /^size$/i.test(l.label) && l.value)
  if (sizeChoice && !next.spec) next.spec = sizeChoice.value
  const choices = (screen.labelled ?? []).filter((l) => l.value).map((l) => ({ label: l.label.trim(), value: l.value.trim() }))
  if (choices.length > 0) next.choices = choices
  const chosen = (screen.labelled ?? []).filter((l) => l.value && !/^(size|depth|fill)$/i.test(l.label))
  if (!next.finish && chosen.length > 0) {
    // "Finish: Teak" + "Fabric: Night" becomes "Teak / Night fabric". Check it.
    const main = /^(finish|colou?r|material|wood)$/i
    next.finish = [...chosen.filter((l) => main.test(l.label)), ...chosen.filter((l) => !main.test(l.label))]
      .map((l) => (main.test(l.label) ? l.value : `${l.value} ${l.label.toLowerCase()}`))
      .join(' / ')
    notes.push(`The finish "${next.finish}" was read from the choices shown on the page. Check it.`)
  } else if (!next.finish && screen.options.length === 1) {
    next.finish = screen.options[0]
    notes.push(`The finish "${next.finish}" was taken from the option selected on the page. Check it.`)
  } else if (!next.finish && screen.options.length > 1) {
    notes.push(`Options selected on the page: ${screen.options.join(', ')}. Enter the finish.`)
  }
  // The page's main heading names the version the shopper selected; the page data often names the first one.
  if (screen.heading) next.name = clean(screen.heading)
  next.notes = notes
  next.method = 'extension'
  return next
}
