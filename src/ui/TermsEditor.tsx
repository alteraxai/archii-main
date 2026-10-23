import { uid } from '../data/factory'
import { DEFAULT_TERMS } from '../data/defaultTerms'
import type { TermClause } from '../domain/types'

export function TermsEditor({ terms, onChange }: { terms: TermClause[]; onChange: (t: TermClause[]) => void }) {
  const update = (i: number, patch: Partial<TermClause>) =>
    onChange(terms.map((t, idx) => (idx === i ? { ...t, ...patch } : t)))
  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= terms.length) return
    const next = terms.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  return (
    <details className="panel">
      <summary>Terms &amp; Conditions ({terms.length} clauses)</summary>
      <p className="muted">Standard wording from the reference quotation. Changes here apply to this quote only.</p>
      {terms.map((t, i) => (
        <div className="clause" key={t.id}>
          <div className="clause-head">
            <input aria-label="Clause title" value={t.title} onChange={(e) => update(i, { title: e.target.value })} />
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move clause up">↑</button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === terms.length - 1} aria-label="Move clause down">↓</button>
            <button type="button" className="danger" onClick={() => onChange(terms.filter((_, idx) => idx !== i))}>Remove</button>
          </div>
          <textarea aria-label="Clause text" rows={3} value={t.body} onChange={(e) => update(i, { body: e.target.value })} />
          <label>Sub-points (one per line)
            <textarea rows={2} value={t.bullets.join('\n')} onChange={(e) => update(i, { bullets: e.target.value.split('\n').filter((l) => l.trim() !== '') })} />
          </label>
        </div>
      ))}
      <div className="row">
        <button type="button" onClick={() => onChange([...terms, { id: uid(), title: 'New clause', body: '', bullets: [] }])}>Add clause</button>
        <button type="button" onClick={() => onChange(DEFAULT_TERMS.map((t) => ({ ...t, bullets: [...t.bullets] })))}>Restore standard terms</button>
      </div>
    </details>
  )
}
