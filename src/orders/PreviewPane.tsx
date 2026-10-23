import { useEffect, useState } from 'react'
import type { Quote } from '../domain/types'
import { Icon } from '../shell/Icon'
import { signedFiles } from '../storage/signedFiles'
import { useQuotePreview } from '../ui/useQuotePreview'

/**
 * The middle column of the To order page: the customer's signed copy once it has been uploaded, otherwise the quote
 * itself, built exactly like the PDF download. Loaded on its own because the PDF builder is large.
 */
export default function PreviewPane({ quote }: { quote: Quote }) {
  const [showSent, setShowSent] = useState(false)
  const signed = quote.signedCopy
  const showingSigned = Boolean(signed) && !showSent

  return (
    <section className="card to-preview" aria-label="Preview">
      <div className="to-preview-bar">
        <span className="to-preview-title">
          <h2>{showingSigned ? 'Signed copy' : 'Original quote'}</h2>
          <span className="muted ellipsis">{showingSigned ? signed?.name : 'As sent to the customer'}</span>
        </span>
        {signed ? (
          <button type="button" className="btn btn-sm" onClick={() => setShowSent((v) => !v)}>
            {showingSigned ? 'Show original quote' : 'Show signed copy'}
          </button>
        ) : null}
      </div>
      {showingSigned ? <SignedView quoteId={quote.id} uploadedOn={signed?.uploadedOn ?? ''} /> : <QuoteView quote={quote} />}
    </section>
  )
}

function QuoteView({ quote }: { quote: Quote }) {
  const preview = useQuotePreview(quote, 300)
  if (preview.error) return <p className="to-preview-empty">The quote could not be shown: {preview.error}</p>
  if (!preview.url) return <p className="to-preview-empty muted">Building the quote…</p>
  return <iframe className="to-preview-frame" title="Quote PDF" src={`${preview.url}#toolbar=0&navpanes=0&view=FitH`} />
}

function SignedView({ quoteId, uploadedOn }: { quoteId: string; uploadedOn: string }) {
  const [file, setFile] = useState<{ url: string; type: string } | null | 'missing'>(null)

  // read the file kept in this browser; re-read when another copy is uploaded (the upload day or the quote changes)
  useEffect(() => {
    let url: string | null = null
    let live = true
    void signedFiles.get(quoteId).then((blob) => {
      if (!live) return
      if (!blob) { setFile('missing'); return }
      url = URL.createObjectURL(blob)
      setFile({ url, type: blob.type })
    })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [quoteId, uploadedOn])

  if (file === null) return <p className="to-preview-empty muted">Opening the signed copy…</p>
  if (file === 'missing') return <p className="to-preview-empty muted"><Icon name="alert" size={16} /> The signed file is not in this browser any more. Upload it again.</p>
  if (file.type.startsWith('image/')) return <div className="to-preview-image"><img src={file.url} alt="Signed quote" /></div>
  return <iframe className="to-preview-frame" title="Signed quote" src={`${file.url}#toolbar=0&navpanes=0&view=FitH`} />
}
