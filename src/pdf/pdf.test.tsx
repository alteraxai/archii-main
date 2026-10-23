// @vitest-environment node
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pdf, type DocumentProps } from '@react-pdf/renderer'
import { createElement, type ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { newItem, sampleQuote } from '../data/factory'
import { calculateTotals } from '../domain/calculate'
import type { Quote } from '../domain/types'
import { registerPdfFonts } from './fonts'
import { QuotePdf } from './QuotePdf'

/** A valid 1x1 red PNG so the image path is exercised without needing a file. */
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

async function render(quote: Quote): Promise<Buffer> {
  registerPdfFonts(path.resolve(__dirname, '../../public/fonts') + path.sep)
  const doc = createElement(QuotePdf, { quote, totals: calculateTotals(quote) }) as unknown as ReactElement<DocumentProps>
  const blob = await pdf(doc).toBlob()
  return Buffer.from(await blob.arrayBuffer())
}

function save(name: string, buf: Buffer) {
  const dir = process.env.PDF_OUT_DIR
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, name), buf)
}

function pageCount(buf: Buffer): number {
  return (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length
}

describe('quotation PDF', () => {
  it('renders the sample quotation as a 2-page PDF', async () => {
    const buf = await render(sampleQuote())
    expect(buf.subarray(0, 4).toString()).toBe('%PDF')
    expect(pageCount(buf)).toBe(2)
    save('sample.pdf', buf)
  }, 30000)

  it('renders Thai and English text with photos', async () => {
    const q = sampleQuote()
    q.client.name = 'คุณสมชาย ตัวอย่าง'
    q.client.address = '99 ถนนตัวอย่าง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพฯ 10000'
    q.items[1].leadTime = 'สินค้าพร้อมส่งจากต้นทาง กลางเดือนสิงหาคม'
    q.items.forEach((i) => (i.imageDataUrl = TINY_PNG))
    const buf = await render(q)
    expect(pageCount(buf)).toBe(2)
    save('thai.pdf', buf)
  }, 30000)

  it('keeps up to 8 products, with discounts, on one sheet plus the terms page', async () => {
    const q = sampleQuote()
    q.items = Array.from({ length: 8 }, (_, i) =>
      newItem({
        brand: 'Crate & Barrel',
        name: `Lakin Teak Wood Dining Chair ${i + 1}`,
        spec: 'H32 x W18 x D20.6"',
        finish: 'Teak / Night fabric',
        stock: 'In stock',
        quantity: 2,
        unitPrice: 19700 * (i + 1),
        imageDataUrl: TINY_PNG,
        discount: i % 3 === 0 ? { kind: 'percent', value: 5 } : { kind: 'percent', value: 0 },
      }),
    )
    const buf = await render(q)
    expect(pageCount(buf)).toBe(2)
    save('eight.pdf', buf)
  }, 30000)

  it('repeats the table heading across pages for a long quote', async () => {
    const q = sampleQuote()
    q.items = Array.from({ length: 11 }, (_, i) =>
      newItem({ brand: 'RH', name: `Product number ${i + 1} with a fairly long descriptive name`, spec: '12x15', finish: 'Sand', quantity: 1, unitPrice: 10000 * (i + 1) }),
    )
    const buf = await render(q)
    expect(pageCount(buf)).toBeGreaterThanOrEqual(3)
    save('long.pdf', buf)
  }, 30000)
})
