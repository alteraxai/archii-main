import type { PaymentDetails, Quote, QuoteItem } from '../domain/types'
import { DEFAULT_TERMS } from './defaultTerms'

export const uid = (): string => crypto.randomUUID()

/** Placeholder bank details for development only. Replace in the app before real use. */
export const PLACEHOLDER_PAYMENT: PaymentDetails = {
  bankName: 'Example Bank',
  accountType: 'Savings Account',
  accountNumber: '000-0-00000-0',
  accountName: 'Example Account Name',
}

/** Earlier wordings. Saved defaults and open quotes still using one of them are updated when the app starts. */
export const OLD_ACCEPTANCE_TEXTS: string[] = [
  'To accept this quotation, please sign and return this document along with your shipping address, contact name, and phone number. Production and procurement will be initiated upon receipt of the deposit.',
  'To accept this quotation, please sign and return this document. Production and procurement will be initiated upon receipt of the deposit.',
]

export const DEFAULT_ACCEPTANCE_TEXT =
  'To accept this quotation, please sign and return this document and confirm the delivery address. Production and procurement will be initiated upon receipt of the deposit.'

export function todayIso(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Adds days to an ISO date without time zone drift. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

export function newItem(partial: Partial<QuoteItem> = {}): QuoteItem {
  return {
    id: uid(),
    brand: '',
    name: '',
    spec: '',
    finish: '',
    leadTime: '12-24 weeks',
    quantity: 1,
    unitPrice: 0,
    discount: { kind: 'none', value: 0 },
    ...partial,
  }
}

export function newQuote(): Quote {
  const now = new Date().toISOString()
  const issueDate = todayIso()
  return {
    id: uid(),
    quoteNumber: '',
    issueDate,
    expiryDate: addDays(issueDate, 30),
    client: { name: '', address: '', contact: '' },
    items: [newItem()],
    depositPercent: 50,
    payment: { ...PLACEHOLDER_PAYMENT },
    acceptanceText: DEFAULT_ACCEPTANCE_TEXT,
    terms: DEFAULT_TERMS.map((t) => ({ ...t, bullets: [...t.bullets] })),
    clientSignatory: { name: '', role: 'Client' },
    companySignatory: { name: 'Authorized Signatory', role: 'ARCHII' },
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    revision: 0,
    depositPaid: 0,
    depositPaidDate: '',
    closed: false,
    acceptedOn: '',
  }
}

/** A copy of a quote as a fresh draft: new ids, today's dates, no number, nothing paid. */
export function cloneAsNew(q: Quote): Quote {
  const now = new Date().toISOString()
  const issueDate = todayIso()
  return {
    ...q,
    id: uid(),
    quoteNumber: '',
    issueDate,
    expiryDate: addDays(issueDate, 30),
    items: q.items.map((i) => ({ ...i, id: uid(), orderedOn: undefined, orderedAt: undefined, vendorOrderNo: undefined, confirmedOn: undefined, confirmedBy: undefined })),
    signedCopy: undefined,
    depositReceipt: undefined,
    terms: q.terms.map((t) => ({ ...t, id: uid(), bullets: [...t.bullets] })),
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    revision: 0,
    depositPaid: 0,
    depositPaidDate: '',
    closed: false,
    acceptedOn: '',
  }
}

/**
 * A new revision of a quote: same quote number, revision + 1, a fresh draft. The deposit already received stays,
 * because it belongs to the order, and so do the items already marked as ordered. The version it came from is returned marked Revised.
 */
export function reviseQuote(q: Quote): { old: Quote; next: Quote } {
  const copy = cloneAsNew(q)
  return {
    old: { ...q, status: 'revised' },
    next: {
      ...copy,
      items: copy.items.map((it, i) => ({
        ...it, orderedOn: q.items[i]?.orderedOn, orderedAt: q.items[i]?.orderedAt, vendorOrderNo: q.items[i]?.vendorOrderNo, confirmedOn: q.items[i]?.confirmedOn, confirmedBy: q.items[i]?.confirmedBy,
      })),
      quoteNumber: q.quoteNumber,
      revision: q.revision + 1,
      depositPaid: q.depositPaid,
      depositPaidDate: q.depositPaidDate,
      depositReceipt: q.depositReceipt,
    },
  }
}

/** The calculation test from the reference quotation, with a fictional client. */
export function sampleQuote(): Quote {
  const q = newQuote()
  q.quoteNumber = 'AS-2026-000'
  q.client = {
    name: 'K. Somchai Example',
    address: '99 Example Road, Sample District, Bangkok 10000',
    contact: '+66 00 000 0000',
  }
  q.items = [
    newItem({
      brand: 'Waterworks',
      name: 'Aero Wall Mounted Towel Ring',
      spec: '7-1/2"',
      finish: 'Nickel',
      quantity: 2,
      unitPrice: 36500,
      discount: { kind: 'percent', value: 15 },
    }),
    newItem({
      brand: 'RH',
      name: 'Sabiri Rug',
      spec: "12'x15'",
      finish: 'Sand',
      leadTime: 'Ready to ship from origin mid-August',
      quantity: 1,
      unitPrice: 727000,
    }),
    newItem({
      brand: 'SOHO',
      name: 'Avery Bedside Table, Bordeaux',
      spec: 'H23.6 x W15 x D16.9"',
      finish: 'Bordeaux',
      quantity: 2,
      unitPrice: 71000,
      discount: { kind: 'percent', value: 5 },
    }),
  ]
  q.clientSignatory = { name: 'K. Somchai Example', role: 'Client' }
  return q
}

/** Auto-generated numbers start here, so they never collide with numbers typed by hand (below 100). */
export const FIRST_AUTO_QUOTE_NUMBER = 101

/**
 * The next automatic quote number, as AS-YYYY-NNN. Automatic numbers start at 101 each year and count up,
 * so a number from 101 up means "made by the app". Numbers typed by hand (such as AS-2026-006) are
 * left alone and never counted. The year comes from the issue date (YYYY-MM-DD).
 */
export function suggestQuoteNumber(used: string[], isoDate = todayIso()): string {
  const year = isoDate.slice(0, 4)
  let next = FIRST_AUTO_QUOTE_NUMBER
  for (const n of used) {
    const m = n.trim().match(/^AS-([0-9]{4})-([0-9]+)$/i)
    if (m && m[1] === year && Number(m[2]) >= FIRST_AUTO_QUOTE_NUMBER) next = Math.max(next, Number(m[2]) + 1)
  }
  return `AS-${year}-${next}`
}

/** File name for the PDF: "ARCHII Quotation AS-2026-101.pdf", with characters Windows does not allow removed. */
export function quoteFileName(quoteNumber: string): string {
  const number = quoteNumber.replace(/[\u005C/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim() || 'DRAFT'
  return `ARCHII Quotation ${number}.pdf`
}
