import { calculateTotals } from '../domain/calculate'
import { formatThb } from '../domain/money'
import { revisionLabel, STATUS_LABEL } from '../domain/status'
import type { Quote } from '../domain/types'

interface Props {
  drafts: Quote[]
  currentId: string
  onOpen: (q: Quote) => void
  onDuplicate: (q: Quote) => void
  onDelete: (q: Quote) => void
}

export function DraftsPanel({ drafts, currentId, onOpen, onDuplicate, onDelete }: Props) {
  return (
    <details className="panel">
      <summary>Saved drafts ({drafts.length})</summary>
      <p className="muted">
        Drafts are stored in this browser on this computer only (IndexedDB). They are not shared, not backed up, and are
        lost if you clear site data. Use Export draft to keep a copy.
      </p>
      {drafts.length === 0 ? <p className="muted">No drafts yet. Your work saves automatically after you edit.</p> : null}
      <ul className="drafts">
        {drafts.map((d) => (
          <li key={d.id} className={d.id === currentId ? 'current' : ''}>
            <div>
              <strong>{d.quoteNumber || 'No number'}</strong> <span className="chip rev">{revisionLabel(d.revision)}</span> <span className={'chip st-' + d.status}>{STATUS_LABEL[d.status]}</span> · {d.client.name || 'No client'}
              <div className="muted">
                {formatThb(calculateTotals(d).netTotal)} THB · edited {new Date(d.updatedAt).toLocaleString()}
              </div>
            </div>
            <div className="row">
              <button type="button" onClick={() => onOpen(d)} disabled={d.id === currentId}>Open</button>
              <button type="button" onClick={() => onDuplicate(d)}>Duplicate</button>
              <button type="button" className="danger" onClick={() => onDelete(d)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </details>
  )
}
