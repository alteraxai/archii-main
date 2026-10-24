import { createElement, useEffect, useRef, useState, type ReactElement } from 'react'
import { pdf, type DocumentProps } from '@react-pdf/renderer'
import { calculateTotals } from '../domain/calculate'
import type { Quote } from '../domain/types'
import { QuotePdf } from '../pdf/QuotePdf'
import { registerPdfFonts } from '../pdf/fonts'

export interface PreviewState {
  url: string | null
  blob: Blob | null
  busy: boolean
  error: string | null
}

interface Built {
  forQuote: Quote | null
  url: string | null
  blob: Blob | null
  error: string | null
}

/**
 * Builds the real PDF after a short pause in typing, so the preview is exactly the download.
 * With `enabled` false (the page is hidden) nothing is built; the preview catches up when it is shown again.
 */
export function useQuotePreview(quote: Quote, delayMs = 700, enabled = true): PreviewState {
  const [built, setBuilt] = useState<Built>({ forQuote: null, url: null, blob: null, error: null })
  const urlRef = useRef<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        registerPdfFonts()
        const totals = calculateTotals(quote)
        // QuotePdf renders a <Document>, which the typings cannot see through a function component.
        const doc = createElement(QuotePdf, { quote, totals }) as unknown as ReactElement<DocumentProps>
        const blob = await pdf(doc).toBlob()
        if (cancelled) return
        const url = URL.createObjectURL(blob)
        if (urlRef.current) URL.revokeObjectURL(urlRef.current)
        urlRef.current = url
        setBuilt({ forQuote: quote, url, blob, error: null })
      } catch (e) {
        if (cancelled) return
        setBuilt((b) => ({ ...b, forQuote: quote, error: e instanceof Error ? e.message : 'PDF failed.' }))
      }
    }, delayMs)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [quote, delayMs, enabled])

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    },
    [],
  )

  return { url: built.url, blob: built.blob, error: built.error, busy: built.forQuote !== quote }
}
