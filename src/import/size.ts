/** Size used by the workbook's cost formula: the product's own size in inches (rugs lie flat). */
export interface FormulaSize {
  widthIn: number
  depthIn: number
  heightIn: number
}

/** The workbook enters rugs as width x length with this thickness. */
export const RUG_THICKNESS_IN = 0.5

const FEET = /(\d+(?:\.\d+)?)\s*'\s*[x\u00d7]\s*(\d+(?:\.\d+)?)\s*'/i

/**
 * Reads a size written in the specification text. Understands rugs in feet ("12' x 15'", "12'x15'")
 * and "H32 x W18 x D20.6"" style text. Anything else returns undefined, so nothing is guessed.
 */
export function sizeFromSpec(spec: string | undefined): FormulaSize | undefined {
  if (!spec) return undefined
  const text = spec.replace(/[\u2032\u2019\u2018]/g, "'").replace(/[\u2033\u201C\u201D]/g, '"')

  // Rug: two dimensions in feet, e.g. 12' x 15'.
  const feet = text.match(FEET)
  if (feet) return { widthIn: Number(feet[1]) * 12, depthIn: Number(feet[2]) * 12, heightIn: RUG_THICKNESS_IN }

  // Furniture: H, W and D each labelled, in any order.
  const pick = (letter: string): number | undefined => {
    const m = text.match(new RegExp('(?:^|[^A-Za-z])' + letter + ' *([0-9]+(?:[.][0-9]+)?)', 'i'))
    return m ? Number(m[1]) : undefined
  }
  const h = pick('H')
  const w = pick('W')
  const d = pick('D')
  if (h && w && d) return { widthIn: w, depthIn: d, heightIn: h }
  return undefined
}


const FRACTIONS: Record<string, string> = { '\u00bd': '.5', '\u00bc': '.25', '\u00be': '.75', '\u2153': '.33', '\u2154': '.67', '\u215b': '.125' }

/** Visible text of a page: tags, scripts and styles removed, spaces collapsed, fractions made decimal. */
export function pageText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/(\d)\s*([\u00bd\u00bc\u00be\u2153\u2154\u215b])/g, (_m, n: string, f: string) => n + (FRACTIONS[f] ?? ''))
    .replace(/\s+/g, ' ')
}

const STOP = new Set(['finish', 'size', 'color', 'colour', 'base', 'fabric', 'options', 'option', 'the', 'and'])

interface Candidate {
  size: FormulaSize
  /** How the size is written on the page, kept as the specification text. */
  text: string
  /** The words just before it, such as "Classic Modular 3-Piece Sofa" or "96" Table:". */
  context: string
  /** Where it was found, so the first one on the page wins a tie. */
  at: number
}


/**
 * Finds sizes in the visible text of a product page, such as:
 *   Overall Dimensions Width: 79" Depth: 14.5" Height: 17.5"      (Crate & Barrel)
 *   96" Table: 96"L x 54"W x 29.5"H                               (RH, length x width x height)
 *   Classic Modular Sofa Overall: 135.5"W x 43"D x 32.5"H         (RH)
 *   18" Table: 18" diam., 20"H                                    (RH, round)
 * Pages list one entry per size or version, so the entry that mentions the selected choices
 * (for example "96" Oval", "Classic 43"") is used. With only one entry on the page, that one is used.
 * Returns undefined when nothing clear is found or the choice cannot be matched.
 */
export function sizeFromPageText(html: string, selected: (string | undefined)[] = []): (FormulaSize & { text: string }) | undefined {
  // Only look just after the word "Dimensions": sizes elsewhere on the page belong to other products
  // (recommendation carousels list sizes too), so they must not be mistaken for this product's.
  const full = pageText(html)
  const parts: string[] = []
  let last = -1
  for (const m of full.matchAll(/dimensions/gi)) {
    const at = m.index ?? 0
    if (at < last) continue
    parts.push(full.slice(Math.max(0, at - 10), at + 1400))
    last = at + 1400
  }
  const text = parts.join(' | ')
  const found: Candidate[] = []
  const n = '([0-9]+(?:[.][0-9]+)?)'
  const q = '["\u2033\u201D]?'
  const add = (m: RegExpMatchArray, size: FormulaSize, shown: string) => {
    const at = m.index ?? 0
    // A size followed by a price, reviews or a SKU is a product card for some other item.
    if (/[$]|review|sku/i.test(text.slice(at + m[0].length, at + m[0].length + 60))) return
    found.push({ size, text: shown, context: text.slice(Math.max(0, at - 70), at + m[0].length), at })
  }

  for (const m of text.matchAll(new RegExp(n + q + ' *(?:diam[.]?|diameter|dia[.]?) *,? *' + n + q + ' *H(?![A-Za-z])', 'gi'))) {
    add(m, { widthIn: Number(m[1]), depthIn: Number(m[1]), heightIn: Number(m[2]) }, m[0].trim())
  }
  // length x width x height, or width x depth x height, written with L/W/D/H letters
  for (const m of text.matchAll(new RegExp(n + q + ' *([LWD]) *[x×] *' + n + q + ' *([LWD]) *[x×] *' + n + q + ' *H(?![A-Za-z])', 'gi'))) {
    const letters = (m[2] + m[4]).toUpperCase()
    // The first two numbers are the two floor dimensions, whichever way round the shop names them.
    if (letters === 'WD' || letters === 'LW' || letters === 'LD') {
      add(m, { widthIn: Number(m[1]), depthIn: Number(m[3]), heightIn: Number(m[5]) }, m[0].trim())
    } else if (letters === 'DW') {
      add(m, { widthIn: Number(m[3]), depthIn: Number(m[1]), heightIn: Number(m[5]) }, m[0].trim())
    }
  }
  for (const m of text.matchAll(new RegExp('Overall Dimensions *Width: *' + n + q + ' *Depth: *' + n + q + ' *Height: *' + n, 'gi'))) {
    add(m, { widthIn: Number(m[1]), depthIn: Number(m[2]), heightIn: Number(m[3]) }, m[0].trim())
  }
  if (found.length === 0) return undefined

  const unique = found.filter((c, i) => found.findIndex((o) => o.size.widthIn === c.size.widthIn && o.size.depthIn === c.size.depthIn && o.size.heightIn === c.size.heightIn) === i)
  if (unique.length === 1) return { ...unique[0].size, text: unique[0].text }

  // Several entries: choose the one whose surrounding words match what the shopper selected.
  const tokens = selected
    .join(' ')
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter((t) => (t.length >= 3 && !STOP.has(t)) || /^[0-9]{2,}$/.test(t))
  const score = (c: Candidate) => tokens.filter((t) => c.context.toLowerCase().includes(t)).length
  const ranked = unique.map((c) => ({ c, s: score(c) })).sort((a, b) => b.s - a.s || a.c.at - b.c.at)
  const best = ranked[0]
  if (!best || best.s === 0) return undefined
  return { ...best.c.size, text: best.c.text }
}

/** The specification text shown on the quote for a size: H x W x D in inches. */
export function specFromSize(size: FormulaSize): string {
  const r = (v: number) => String(Math.round(v * 100) / 100)
  return 'H' + r(size.heightIn) + ' x W' + r(size.widthIn) + ' x D' + r(size.depthIn) + '"'
}
