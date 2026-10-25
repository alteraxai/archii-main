/** Data shapes shared by calculation rules, storage and the PDF template. No UI code here. */

export type DiscountKind = 'none' | 'percent' | 'amount'

export interface Discount {
  kind: DiscountKind
  /** Percent (0-100) when kind is 'percent', THB when kind is 'amount'. */
  value: number
}

/** Optional inputs for the cost calculator (see pricing.ts). Dimensions in inches. */
export interface PricingInputs {
  retailUsd: number
  widthIn: number
  depthIn: number
  heightIn: number
}

export interface QuoteItem {
  id: string
  /** Resized photo as a data URL, kept inside the draft. */
  imageDataUrl?: string
  brand: string
  name: string
  spec: string
  finish: string
  leadTime: string
  quantity: number
  /** THB selling price per unit, VAT included. */
  unitPrice: number
  discount: Discount
  pricing?: PricingInputs
  /** Product page the details were imported from. Kept for reference, not printed on the PDF. */
  sourceUrl?: string
  /** True while the unit price is filled in by the cost calculator, so it follows changes to the calculator. Typing a price turns it off. */
  priceAuto?: boolean
  /** Regular (before sale) USD price on the shop page, for reference. Not printed on the PDF. */
  regularUsd?: number
  /** Availability on the shop page when it was imported, for example "In stock". Not printed on the PDF. */
  stock?: string
  /** The choices that were selected on the shop's page when the product was captured, one per line (Fabric, Finish, Size ...). Shown to you when you buy. */
  options?: { label: string; value: string }[]
  /** ISO date the shop price in `pricing.retailUsd` was read from the page. */
  pricedOn?: string
  /** ISO date this item was marked as ordered from the shop (set on the To order page). */
  orderedOn?: string
  /** The moment it was marked as ordered (ISO date and time), so the newest order can come first on Today. */
  orderedAt?: string
  /** The shop's own order number, typed in when the item is marked as ordered. Used later to match the confirmation email. */
  vendorOrderNo?: string
  /** ISO date the shop confirmed the order, and how we know: pressed by hand, or read from the shop's email (Gmail, later). */
  confirmedOn?: string
  confirmedBy?: 'manual' | 'email'
}

/** What a new quote starts with for payment and signature: set once, reused for every new quote. */
export interface QuoteDefaults {
  payment: PaymentDetails
  acceptanceText: string
  companySignatory: Signatory
}

export interface ClientInfo {
  name: string
  address: string
  contact: string
}

export interface PaymentDetails {
  bankName: string
  accountType: string
  accountNumber: string
  accountName: string
}

export interface TermClause {
  id: string
  title: string
  body: string
  /** Optional indented sub-points. */
  bullets: string[]
}

export interface Signatory {
  name: string
  role: string
  /** Signature picture (transparent PNG) printed above the signature line. Optional. */
  signatureDataUrl?: string
  /** True when the picture was generated from the name, so it is redrawn when the name changes. */
  signatureAuto?: boolean
}

/** The quote signed by the customer. The file itself is kept apart from the quote (see storage/signedFiles.ts). */
export interface SignedCopy {
  name: string
  type: string
  size: number
  /** ISO date it was uploaded. */
  uploadedOn: string
}

/** A photo (or PDF) of the bank slip for the deposit. Optional. The file is kept apart under `key` (see storage/signedFiles.ts). */
export interface DepositReceipt extends SignedCopy {
  key: string
}

/** Where a quote stands. Set by hand; nothing changes it automatically. */
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'revised'

export interface Quote {
  id: string
  /** Entered manually, for example AS-2026-006. No revision suffix is shown on the quote. */
  quoteNumber: string
  /** ISO dates (YYYY-MM-DD). */
  issueDate: string
  expiryDate: string
  client: ClientInfo
  items: QuoteItem[]
  /** Deposit as a percentage of the net total. */
  depositPercent: number
  payment: PaymentDetails
  acceptanceText: string
  terms: TermClause[]
  clientSignatory: Signatory
  companySignatory: Signatory
  createdAt: string
  updatedAt: string
  status: QuoteStatus
  /** 0 for the first version, then 1, 2, ... (shown as R1, R2). The quote number stays the same. Not printed on the PDF. */
  revision: number
  /** THB received so far toward the deposit. */
  depositPaid: number
  /** ISO date the deposit was received, or an empty string. */
  depositPaidDate: string
  /** True once the quote is finished or abandoned. */
  closed: boolean
  /** ISO date the quote was first marked Accepted, or an empty string. Kept when a later revision replaces it. */
  acceptedOn: string
  /** Set once the signed copy has been uploaded on the To order page. */
  signedCopy?: SignedCopy
  /** The customer's transfer slip for the deposit, when one was added. */
  depositReceipt?: DepositReceipt
}

export interface LineResult {
  itemId: string
  lineTotal: number
  discountAmount: number
  lineNet: number
}

export interface QuoteTotals {
  lines: LineResult[]
  subtotal: number
  totalDiscount: number
  netTotal: number
  deposit: number
  balance: number
  /** Human-readable problems, for example a discount larger than its line. */
  warnings: string[]
}

/** Cost assumptions, copied from the Assumption sheet of ARCHII WORKING SHEET.xlsx. */
export interface PricingSettings {
  haulageThb: number
  customsClearanceThb: number
  originChargeUsd: number
  usSalesTax: number
  oceanFreightUsd: number
  insuranceRate: number
  containerCapacityCbm: number
  loadingFactor: number
  /** Duty rate applied to ex-work + freight + insurance. Set to 30% for now. */
  importDutyRate: number
  vatRate: number
  handlingRate: number
  cubicInchesPerCbm: number
  exchangeRateThbPerUsd: number
  /** Suggested prices are rounded up to this step when applied to a line. */
  roundUpStepThb: number
}

export interface PricingBreakdown {
  retailUsd: number
  salesTaxUsd: number
  exworkThb: number
  cbm: number
  freightThb: number
  insuranceThb: number
  dutyThb: number
  vatThb: number
  localChargeThb: number
  handlingThb: number
  suggestedPrice: number
}
