import { useEffect, useRef, useState } from 'react'
import { todayIso } from '../data/factory'
import type { Quote } from '../domain/types'
import { Icon } from '../shell/Icon'
import { checkSignedFile, receiptFiles } from '../storage/signedFiles'
import { withDepositReceipt } from './orders'

/** A preview of the slip: the photo itself, or nothing for a PDF. Made from the file kept in this browser. */
function useReceiptUrl(key: string | undefined, isImage: boolean) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!key || !isImage) return
    let made: string | null = null
    let live = true
    void receiptFiles.get(key).then((blob) => {
      if (!live || !blob) return
      made = URL.createObjectURL(blob)
      setUrl(made)
    })
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [key, isImage])
  return url
}

/**
 * The deposit slip (optional): a dashed box to add a photo of the customer's transfer, then a small preview that opens it,
 * with Replace and Remove. The deposit counts with or without it.
 */
export function ReceiptBox({ quote, onSave, onNotice }: { quote: Quote; onSave: (next: Quote) => Promise<void>; onNotice: (text: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const receipt = quote.depositReceipt
  const thumb = useReceiptUrl(receipt?.key, Boolean(receipt?.type.startsWith('image/')))

  async function add(file: File | undefined) {
    if (!file) return
    const problem = checkSignedFile(file)
    if (problem) { onNotice(problem.replace('signed quote', 'deposit slip').replace('scan', 'photo')); return }
    const key = receiptFiles.newKey(quote.id)
    await receiptFiles.put(key, file)
    if (receipt) await receiptFiles.remove(receipt.key)
    await onSave(withDepositReceipt(quote, { key, name: file.name, type: file.type, size: file.size, uploadedOn: todayIso() }))
  }

  async function open() {
    if (!receipt) return
    const blob = await receiptFiles.get(receipt.key)
    if (!blob) { onNotice('The slip is not in this browser any more. Please add it again.'); return }
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener')
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  async function remove() {
    if (!receipt || !window.confirm('Remove the deposit slip?')) return
    await receiptFiles.remove(receipt.key)
    await onSave(withDepositReceipt(quote, undefined))
  }

  const input = <input ref={inputRef} type="file" accept="image/*,application/pdf,.pdf" hidden aria-label="Deposit slip file" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = '' }} />

  if (!receipt) {
    return (
      <>
        <button type="button" className="to-receipt-add" onClick={() => inputRef.current?.click()}>
          <Icon name="plus" size={16} />
          <span className="to-receipt-text"><span className="strong small">Add slip</span><span className="small muted to-receipt-opt">optional</span></span>
        </button>
        {input}
      </>
    )
  }
  return (
    <span className="to-receipt">
      <button type="button" className="to-receipt-thumb" onClick={() => void open()} title={`Open ${receipt.name}`}>
        {thumb ? <img src={thumb} alt="Deposit slip" /> : <Icon name="receipt" size={20} />}
      </button>
      <span className="to-receipt-text">
        <span className="strong small">Deposit slip</span>
        <span className="row to-receipt-acts">
          <button type="button" className="to-link" onClick={() => inputRef.current?.click()}>Replace</button>
          <button type="button" className="to-link" onClick={() => void remove()}>Remove</button>
        </span>
      </span>
      {input}
    </span>
  )
}
