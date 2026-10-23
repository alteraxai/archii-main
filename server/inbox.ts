import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { mergeScreenData, parseProductHtml } from '../src/import/parseProduct.ts'
import { sizeFromPageText, specFromSize } from '../src/import/size.ts'
import type { ImportedProduct, InboxEntry, InboxSubmission } from '../src/import/types.ts'
import { downloadImage } from './importProduct.ts'

/**
 * Products sent by the browser extension wait here until someone adds them to a quote.
 * Kept in a local JSON file so a server restart does not lose them. This is phase 1 only:
 * a team launch replaces it with a shared database and per-user inboxes.
 */
const FILE = path.resolve(process.cwd(), '.data', 'inbox.json')
const MAX_ENTRIES = 200

function load(): InboxEntry[] {
  try {
    return existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as InboxEntry[]) : []
  } catch {
    return []
  }
}

function save(entries: InboxEntry[]): void {
  mkdirSync(path.dirname(FILE), { recursive: true })
  writeFileSync(FILE, JSON.stringify(entries))
}

export function listInbox(): InboxEntry[] {
  return load()
}

export function removeFromInbox(id: string): boolean {
  const all = load()
  const next = all.filter((e) => e.id !== id)
  if (next.length === all.length) return false
  save(next)
  return true
}

/**
 * Reads what a page sent by the extension says about the product (no photo download, nothing saved).
 * The popup shows this same reading as a preview, so what it shows is what will be added.
 */
export function readSubmission(sub: InboxSubmission): ImportedProduct {
  const parsed = mergeScreenData(parseProductHtml(sub.html, sub.url), sub.screen)
  // The size written in the page's open Dimensions section is for the version the shopper selected, so
  // it wins over the size in the page data, which often belongs to the first version of the product.
  // Only the size-like choices help to pick the right entry; finishes and fabrics would match unrelated text.
  const chosen = [parsed.spec, ...(sub.screen.labelled ?? []).filter((l) => /^(size|depth|configuration)$/i.test(l.label)).map((l) => l.value)]
  // The extension sends the text of the Dimensions section as it is showing. The page source can hold
  // stale text from an earlier selection, so it is only used when the extension did not send any.
  const found = sizeFromPageText(sub.screen.dimensionsText !== undefined ? 'Dimensions ' + sub.screen.dimensionsText : sub.html, chosen)
  if (found) {
    parsed.dimensionsIn = { widthIn: found.widthIn, depthIn: found.depthIn, heightIn: found.heightIn }
    parsed.spec = /dia/i.test(found.text) ? found.text : specFromSize(found)
    parsed.notes = parsed.notes.filter((n) => !n.startsWith('No size was found'))
  } else if (parsed.dimensionsIn) {
    // The page data usually describes the first version. If a Size is selected and it does not agree
    // with the page data's size, the page data is for another version, so it is not used.
    const size = (sub.screen.labelled ?? []).find((l) => /^size$/i.test(l.label))
    const wanted = (size?.value.match(/[0-9]+(?:[.][0-9]+)?/g) ?? []).map(Number)
    const d = parsed.dimensionsIn
    const agrees = wanted.length === 0 || wanted.some((n) => [d.widthIn, d.depthIn, d.heightIn].some((v) => Math.abs(v - n) < 0.6))
    if (!agrees) {
      parsed.dimensionsIn = undefined
      parsed.spec = size?.value
      parsed.notes.push('The page data has the size of another version, so it was not used. Open the Dimensions section on the page and add it again.')
    }
  }
  return parsed
}

export async function addToInbox(sub: InboxSubmission): Promise<InboxEntry> {
  // Local debugging aid: keep a copy of every page received (newest 60), so a wrong reading can be
  // examined offline and rules can be tuned per shop.
  try {
    const dir = path.join(path.dirname(FILE), 'snapshots')
    mkdirSync(dir, { recursive: true })
    const host = (() => {
      try {
        return new URL(sub.url).hostname.replace(/^www\./, '').replace(/[^a-z0-9.-]/gi, '')
      } catch {
        return 'page'
      }
    })()
    writeFileSync(path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}_${host}.json`), JSON.stringify(sub))
    const old = readdirSync(dir).sort().slice(0, -60)
    for (const f of old) unlinkSync(path.join(dir, f))
  } catch {
    // not important
  }
  const parsed = readSubmission(sub)
  if (parsed.imageUrl) {
    parsed.imageDataUrl = await downloadImage(parsed.imageUrl, sub.url)
    if (!parsed.imageDataUrl) parsed.notes.push('The photo was found but could not be downloaded. Upload one.')
  }
  const entry: InboxEntry = { id: randomUUID(), receivedAt: new Date().toISOString(), product: parsed }
  save([entry, ...load()].slice(0, MAX_ENTRIES))
  return entry
}
