import { describe, expect, it } from 'vitest'
import { assertPublicUrl, isPrivateAddress } from '../../server/safeFetch.ts'
import { newItem } from '../data/factory'
import { calculateSuggestedPrice, DEFAULT_PRICING_SETTINGS } from '../domain/pricing'
import { applyImport } from './apply'
import { sizeFromPageText, sizeFromSpec } from './size'
import { mergeScreenData, parseProductHtml, productFromUrl, stockFrom } from './parseProduct.ts'

// Shaped like the real SOHO page: GBP price, sizes in cm, meta tags with content before property.
const SOHO_HTML = `<html><head><title>Avery Bedside Table, Bordeaux</title>
<meta content="Avery Bedside Table, Bordeaux" property="og:title">
<script type="application/ld+json">{"@context":"https:\\/\\/schema.org","@type":"Product","name":"Avery Bedside Table, Bordeaux","brand":{"@type":"Brand","name":"Soho Home"},"image":"https:\\/\\/assets.example.com\\/a.jpg","offers":{"@type":"Offer","price":995,"priceCurrency":"GBP"},"height":{"@type":"QuantitativeValue","value":60,"unitText":"cm","unitCode":"CMT"},"width":{"@type":"QuantitativeValue","value":38,"unitCode":"CMT"},"depth":{"@type":"QuantitativeValue","value":43,"unitCode":"CMT"},"color":"Bordeaux"}</script></head></html>`

// Shaped like the real Waterworks page: USD price, image list, no size.
const WATERWORKS_HTML = `<html><head><title>Discover Aero Wall Mounted Towel Ring Online</title>
<script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[]}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Aero Wall Mounted Towel Ring","brand":{"@type":"Brand","name":"Waterworks"},"image":["https://assets.example.com/1.jpg","https://assets.example.com/2.jpg"],"description":"Aero collection.","offers":{"@type":"Offer","price":750,"priceCurrency":"USD"}}</script></head></html>`

describe('parseProductHtml', () => {
  it('reads a SOHO-style page: brand name, cm to inches, GBP flagged', () => {
    const p = parseProductHtml(SOHO_HTML, 'https://www.sohohome.com/products/avery-bedside-table-bordeaux/78129745')
    expect(p.brand).toBe('SOHO')
    expect(p.name).toBe('Avery Bedside Table, Bordeaux')
    expect(p.finish).toBe('Bordeaux')
    expect(p.imageUrl).toBe('https://assets.example.com/a.jpg')
    expect(p.priceAmount).toBe(995)
    expect(p.priceCurrency).toBe('GBP')
    expect(p.dimensionsIn).toEqual({ widthIn: 15, depthIn: 16.9, heightIn: 23.6 })
    expect(p.spec).toBe('H23.6 x W15 x D16.9"')
  })

  it('reads a Waterworks-style page: skips the breadcrumb, takes the first image', () => {
    const p = parseProductHtml(WATERWORKS_HTML, 'https://www.waterworks.com/us_en/aero-wall-mounted-towel-ring-aetb04')
    expect(p.brand).toBe('Waterworks')
    expect(p.name).toBe('Aero Wall Mounted Towel Ring')
    expect(p.imageUrl).toBe('https://assets.example.com/1.jpg')
    expect(p.priceAmount).toBe(750)
    expect(p.priceCurrency).toBe('USD')
    expect(p.dimensionsIn).toBeUndefined()
    expect(p.notes.join(' ')).toMatch(/No size was found/)
  })

  it('falls back to Open Graph tags and resolves relative image links', () => {
    const html = `<title>Lamp | Shop</title><meta property="og:title" content="Brass &amp; Oak Lamp"><meta property="og:image" content="/img/lamp.jpg"><meta property="product:price:amount" content="1,200.50"><meta property="product:price:currency" content="usd">`
    const p = parseProductHtml(html, 'https://shop.example.com/p/lamp')
    expect(p.name).toBe('Brass & Oak Lamp')
    expect(p.imageUrl).toBe('https://shop.example.com/img/lamp.jpg')
    expect(p.priceAmount).toBe(1200.5)
    expect(p.priceCurrency).toBe('USD')
  })

  it('reads sizes written in text, but only with a clear unit', () => {
    const withUnit = parseProductHtml(
      `<script type="application/ld+json">{"@type":"Product","name":"Bench","description":"Size: W 60 x D 18 x H 20 in."}</script>`,
      'https://shop.example.com/bench',
    )
    expect(withUnit.dimensionsIn).toEqual({ widthIn: 60, depthIn: 18, heightIn: 20 })
    const noUnit = parseProductHtml(
      `<script type="application/ld+json">{"@type":"Product","name":"Bench","description":"W 60 x D 18 x H 20"}</script>`,
      'https://shop.example.com/bench',
    )
    expect(noUnit.dimensionsIn).toBeUndefined()
  })

  it('drops the shop name from the end of a title', () => {
    const p = parseProductHtml('<meta property="og:title" content="1852 - Classic Brass">', 'https://classicbrass.com/cabinet-hardware/1852/')
    expect(p.name).toBe('1852')
    expect(p.brand).toBe('Classic Brass')
    const q = parseProductHtml('<title>Oak Table | West Elm</title>', 'https://www.westelm.com/products/oak-table/')
    expect(q.name).toBe('Oak Table')
  })

  it('survives broken JSON-LD and empty pages', () => {
    const p = parseProductHtml(`<script type="application/ld+json">{ not json </script><title>Oak Table - Shop</title>`, 'https://shop.example.com/oak-table')
    expect(p.name).toBe('Oak Table')
    expect(parseProductHtml('', 'https://shop.example.com/x').notes.length).toBeGreaterThan(0)
  })
})

describe('productFromUrl', () => {
  it('guesses brand and name from the link', () => {
    const p = productFromUrl('https://www.waterworks.com/us_en/aero-wall-mounted-towel-ring-aetb04')
    expect(p.brand).toBe('Waterworks')
    expect(p.name).toBe('Aero Wall Mounted Towel Ring Aetb04')
  })
})

describe('applyImport', () => {
  const s = DEFAULT_PRICING_SETTINGS

  const imp = parseProductHtml(WATERWORKS_HTML, 'https://www.waterworks.com/us_en/x')

  it('fills the row and keeps quantity; with no size on the page the calculator size stays empty', () => {
    const { item, notes } = applyImport(newItem({ quantity: 2 }), imp, s)
    expect(item.quantity).toBe(2)
    expect(item.brand).toBe('Waterworks')
    expect(item.pricing?.retailUsd).toBe(750)
    expect(item.pricing?.widthIn).toBe(0)
    expect(item.unitPrice).toBe(0)
    expect(notes.join(' ')).toMatch(/Enter width, depth and height/)
  })

  it('suggests a price only when a box size is already entered and the price is still 0', () => {
    const withBox = newItem({ pricing: { retailUsd: 0, widthIn: 7.5, depthIn: 3.3125, heightIn: 5.375 } })
    const { item, notes } = applyImport(withBox, imp, s)
    expect(item.unitPrice).toBeGreaterThan(0)
    expect(notes.join(' ')).toMatch(/suggested by the workbook/)
    const typed = applyImport({ ...withBox, unitPrice: 36500 }, imp, s).item
    expect(typed.unitPrice).toBe(36500)
  })

  it('fills the calculator size from the product size, as the workbook does', () => {
    const chair = parseProductHtml(`<script type="application/ld+json">{"@type":"Product","name":"Chair","description":"Size: W 18 x D 20.6 x H 32 in.","offers":{"price":349,"priceCurrency":"USD"}}</script>`, 'https://shop.example.com/chair')
    const { item, notes } = applyImport(newItem(), chair, s)
    expect(item.pricing).toMatchObject({ retailUsd: 349, widthIn: 18, depthIn: 20.6, heightIn: 32 })
    expect(item.unitPrice).toBeGreaterThan(0)
    expect(notes.join(' ')).toMatch(/from the product size/)
  })

  it('reads H, W and D from the specification text', () => {
    expect(sizeFromSpec('H32 x W18 x D20.6"')).toEqual({ widthIn: 18, depthIn: 20.6, heightIn: 32 })
    expect(sizeFromSpec("12'x15'")).toEqual({ widthIn: 144, depthIn: 180, heightIn: 0.5 })
    expect(sizeFromSpec('18" Diameter')).toBeUndefined()
  })

  it('finds the size for the selected option in a Dimensions block', () => {
    const html = '<h3>Dimensions</h3><li>18" Table: 18" diam., 20"H Weight: 36 lbs.</li><li>22" Table: 22" diam., 24"H Weight: 44 lbs.</li>'
    expect(sizeFromPageText(html, ['22" diam.'])).toMatchObject({ widthIn: 22, depthIn: 22, heightIn: 24 })
    expect(sizeFromPageText(html, ['18" diam.'])).toMatchObject({ widthIn: 18, heightIn: 20 })
    expect(sizeFromPageText(html, [])).toBeUndefined()
    // sizes of other products elsewhere on the page are ignored
    expect(sizeFromPageText('<p>Lakin Chair 18"Wx21.25"Dx32"H</p>')).toBeUndefined()
    expect(sizeFromPageText('<h3>Overall Dimensions</h3><p>Width: 79" Depth: 14.5" Height: 17.5"</p>')).toMatchObject({ widthIn: 79, depthIn: 14.5, heightIn: 17.5 })
    expect(sizeFromPageText('<p>Dimensions Sofa 84"W x 36"D x 32"H</p>')).toMatchObject({ widthIn: 84, depthIn: 36, heightIn: 32 })
  })

  it('treats a rug size in feet as flat, 0.5 in thick, like the workbook', () => {
    const rug = { ...parseProductHtml('<meta property="og:title" content="Azore Silk Rug">', 'https://rh.com/x'), spec: "12' x 15'", priceAmount: 13489, priceCurrency: 'USD' }
    const { item } = applyImport(newItem(), rug, s)
    expect(item.pricing).toMatchObject({ widthIn: 144, depthIn: 180, heightIn: 0.5 })
    expect(calculateSuggestedPrice(item.pricing!, s).cbm).toBeCloseTo(0.212, 3)
  })

  it('does not treat a GBP price as USD', () => {
    const imp = parseProductHtml(SOHO_HTML, 'https://www.sohohome.com/products/x')
    const { item, notes } = applyImport(newItem(), imp, s)
    expect(item.pricing?.retailUsd ?? 0).toBe(0)
    expect(item.unitPrice).toBe(0)
    expect(notes.join(' ')).toMatch(/995 GBP, not USD/)
  })

  it('guesses from the link never replace typed text', () => {
    const imp = productFromUrl('https://www.waterworks.com/us_en/aero-wall-mounted-towel-ring-aetb04')
    const { item } = applyImport(newItem({ name: 'My own name' }), imp, s, { onlyEmpty: true })
    expect(item.name).toBe('My own name')
    expect(item.brand).toBe('Waterworks')
  })
})

describe('mergeScreenData', () => {
  it('prefers the price shown on screen and reports the difference', () => {
    const base = parseProductHtml(WATERWORKS_HTML, 'https://www.waterworks.com/us_en/x')
    const merged = mergeScreenData(base, { prices: [560], options: ['Nickel'], heading: 'Aero Wall Mounted Towel Ring' })
    expect(merged.priceAmount).toBe(560)
    expect(merged.priceCurrency).toBe('USD')
    expect(merged.method).toBe('extension')
    expect(merged.selectedOptions).toEqual(['Nickel'])
    expect(merged.notes.join(' ')).toMatch(/on screen is \$560/)
    expect(merged.finish).toBe('Nickel')
  })

  it('uses the first price found on screen, since the page data may describe another version', () => {
    const base = parseProductHtml(WATERWORKS_HTML, 'https://www.waterworks.com/us_en/x')
    const merged = mergeScreenData(base, { prices: [1999, 750, 449], options: [], heading: 'Lakin 61"-99" Table' })
    expect(merged.priceAmount).toBe(1999)
    expect(merged.name).toBe('Lakin 61"-99" Table')
  })

  it('builds the finish from "Label: value" choices on the page', () => {
    const base = parseProductHtml(WATERWORKS_HTML, 'https://www.waterworks.com/us_en/x')
    const merged = mergeScreenData(base, { prices: [], options: ['Night', 'Teak'], labelled: [{ label: 'Fabric', value: 'Night' }, { label: 'Finish', value: 'Teak' }] })
    expect(merged.finish).toBe('Teak / Night fabric')
  })

  it('uses the configured price and the selected size from drop-downs', () => {
    const base = parseProductHtml('<meta property="og:title" content="Azore Silk Rug">', 'https://rh.com/us/en/catalog/product/x')
    const merged = mergeScreenData(base, { prices: [4899, 9345, 15735], options: [], configuredPrice: 15735, labelled: [{ label: 'Size', value: "12' x 15'" }, { label: 'Color', value: 'Bisque/Truffle' }] })
    expect(merged.priceAmount).toBe(15735)
    expect(merged.spec).toBe("12' x 15'")
    expect(merged.finish).toBe('Bisque/Truffle')
  })

  it('keeps the regular price and the availability shown on the page', () => {
    const base = parseProductHtml('<meta property="og:title" content="Bench">', 'https://shop.example.com/bench')
    const merged = mergeScreenData(base, { prices: [719], options: [], regularPrice: 899, stock: 'In stock' })
    expect(merged).toMatchObject({ priceAmount: 719, regularPrice: 899, stock: 'In stock', inStock: true })
    expect(mergeScreenData(base, { prices: [719], options: [], regularPrice: 500 }).regularPrice).toBeUndefined()
    expect(stockFrom('https://schema.org/OutOfStock')).toEqual({ stock: 'Out of stock', inStock: false })
    expect(stockFrom('Special order')).toEqual({ stock: 'Special order' })
  })

  it('does not guess a finish when several options are selected', () => {
    const base = parseProductHtml(WATERWORKS_HTML, 'https://www.waterworks.com/us_en/x')
    const merged = mergeScreenData(base, { prices: [], options: ['Nickel', '7-1/2"'] })
    expect(merged.finish).toBeUndefined()
    expect(merged.notes.join(' ')).toMatch(/Enter the finish/)
  })

  it('uses the screen price when the page data has none, and drops the "no price" note', () => {
    const base = parseProductHtml('<meta property="og:title" content="Chair">', 'https://shop.example.com/chair')
    const merged = mergeScreenData(base, { prices: [1200], options: [] })
    expect(merged.priceAmount).toBe(1200)
    expect(merged.notes.join(' ')).not.toMatch(/No price was found/)
  })
})

describe('address safety', () => {
  it('flags private and local addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
      expect(isPrivateAddress(ip), ip).toBe(true)
    }
    for (const ip of ['8.8.8.8', '104.18.0.1', '172.32.0.1', '2606:4700::1111']) {
      expect(isPrivateAddress(ip), ip).toBe(false)
    }
  })

  it('refuses unsafe links before any request is made', async () => {
    for (const url of ['http://localhost:5173/', 'http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data/', 'file:///C:/secret.txt', 'ftp://example.com/', 'https://user:pw@example.com/', 'https://example.com:8080/', 'not a url', 'http://[::1]/']) {
      await expect(assertPublicUrl(url), url).rejects.toThrow()
    }
  })
})

describe('choices kept for buying later', () => {
  const base = parseProductHtml(WATERWORKS_HTML, 'https://www.waterworks.com/us_en/aero-wall-mounted-towel-ring')
  const screen = { prices: [560], options: [], labelled: [{ label: 'Finish', value: 'Nickel' }, { label: 'Fabric', value: ' Dusty Blush ' }, { label: 'Size', value: '' }] }

  it('keeps the page choices with a value, one per line, trimmed', () => {
    expect(mergeScreenData(base, screen).choices).toEqual([{ label: 'Finish', value: 'Nickel' }, { label: 'Fabric', value: 'Dusty Blush' }])
    expect(mergeScreenData(base, { prices: [560], options: [] }).choices).toBeUndefined()
  })

  it('stores them on the quote row, and never replaces them with guesses from the link alone', () => {
    const imported = mergeScreenData(base, screen)
    const row = applyImport(newItem(), imported, DEFAULT_PRICING_SETTINGS).item
    expect(row.options).toEqual(imported.choices)
    const guess = { ...imported, choices: [{ label: 'Finish', value: 'Guess' }] }
    expect(applyImport(row, guess, DEFAULT_PRICING_SETTINGS, { onlyEmpty: true }).item.options).toEqual(imported.choices)
  })
})

describe('price date', () => {
  it('records the day a USD price was read, and nothing when there is no USD price', () => {
    const base = parseProductHtml(WATERWORKS_HTML, 'https://www.waterworks.com/us_en/aero-wall-mounted-towel-ring')
    expect(applyImport(newItem(), base, DEFAULT_PRICING_SETTINGS).item.pricedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const gbp = parseProductHtml(SOHO_HTML, 'https://www.sohohome.com/products/avery-bedside-table-bordeaux/78129745')
    expect(applyImport(newItem(), gbp, DEFAULT_PRICING_SETTINGS).item.pricedOn).toBeUndefined()
  })
})
