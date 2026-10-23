/** What the product-link importer found on a page. Every field is optional: pages differ a lot. */
export interface ImportedProduct {
  sourceUrl: string
  brand?: string
  name?: string
  finish?: string
  /** Formatted for the quote, for example H23.6 x W15 x D16.9" */
  spec?: string
  /** Absolute URL of the product photo on the retailer's site. */
  imageUrl?: string
  /** Same photo downloaded by the server, as a data URL (set by the server, not the parser). */
  imageDataUrl?: string
  priceAmount?: number
  priceCurrency?: string
  /** The crossed-out regular price shown next to a sale price, when the page shows one. */
  regularPrice?: number
  /** Availability as the page states it, for example "In stock" or "Backorder". */
  stock?: string
  inStock?: boolean
  /** Size in inches, only when width, depth and height were all found with a clear unit. */
  dimensionsIn?: { widthIn: number; depthIn: number; heightIn: number }
  /** Plain-language notes about what is missing or needs checking. */
  notes: string[]
  /** How the page was read. */
  method?: 'direct' | 'browser' | 'extension'
  /** Options that looked selected on the page (finish, colour, size), as shown to the shopper. */
  selectedOptions?: string[]
  /** The page's choices as "Label: value" pairs (Fabric, Finish, Size ...), kept so they can be shown again when buying. */
  choices?: { label: string; value: string }[]
}

/** What the browser extension saw on screen, which the page's hidden data may not reflect. */
export interface ScreenData {
  /** Dollar amounts found in price elements, most likely first. */
  prices: number[]
  /** Labels of options that looked selected (swatches, sizes). */
  options: string[]
  /** "Label: value" pairs shown in the product's own area, e.g. Finish: Teak. */
  labelled?: { label: string; value: string }[]
  /** A price the page labels "Configured price", i.e. for the finish and size chosen. Wins over any other. */
  configuredPrice?: number
  /** The regular (before sale) price shown near the price, when there is one. */
  regularPrice?: number
  /** Availability wording found near the price or delivery information. */
  stock?: string
  /** Text of the open, visible Dimensions section of the page (empty when it is closed or absent). */
  dimensionsText?: string
  heading?: string
}

/** What the extension sends to the local app. */
export interface InboxSubmission {
  url: string
  html: string
  screen: ScreenData
}

export interface InboxEntry {
  id: string
  receivedAt: string
  product: ImportedProduct
}

export interface ImportRequest {
  url: string
}

export type ImportResponse =
  | { ok: true; product: ImportedProduct }
  | { ok: false; error: string; /** Best-effort details taken from the link itself. */ partial?: ImportedProduct }
