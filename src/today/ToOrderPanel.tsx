import type { ReactNode } from 'react'
import { Icon } from '../shell/Icon'
import type { ToOrderItem, ToOrderProject } from './toOrder'
import { toOrderCounts } from './toOrder'

export type ListTab = 'tracking' | 'toorder'

/** Switch at the top of the left column: the tracking list, or the items waiting to be ordered. */
export function ListTabs({ tab, onTab, toOrder }: { tab: ListTab; onTab: (t: ListTab) => void; toOrder: number }) {
  return (
    <div className="list-tabs" role="tablist" aria-label="List">
      <button type="button" role="tab" aria-selected={tab === 'tracking'} className={tab === 'tracking' ? 'on' : ''} onClick={() => onTab('tracking')}>
        <Icon name="truck" size={15} />Tracking
      </button>
      <button type="button" role="tab" aria-selected={tab === 'toorder'} className={tab === 'toorder' ? 'on' : ''} onClick={() => onTab('toorder')}>
        <Icon name="receipt" size={15} />To order <span className="num pill-count">{toOrder}</span>
      </button>
    </div>
  )
}

interface Props {
  projects: ToOrderProject[]
  tabs: ReactNode
  loaded: boolean
  onMark: (project: ToOrderProject, item: ToOrderItem, ordered: boolean) => void
  onOpenQuote: (quoteId: string) => void
}

function Thumb({ item }: { item: ToOrderItem }) {
  return item.imageDataUrl ? (
    <img className="to-img" src={item.imageDataUrl} alt="" />
  ) : (
    <span className="to-img to-noimg muted"><Icon name="box" size={22} /></span>
  )
}

/** Items from accepted quotes whose deposit has been paid: what ARCHII now has to order from the shops. Real quote data. */
export function ToOrderPanel({ projects, tabs, loaded, onMark, onOpenQuote }: Props) {
  const counts = toOrderCounts(projects)
  const open = projects.filter((p) => p.pending.length > 0)
  const done = projects.filter((p) => p.ordered.length > 0)
  const doneCount = done.reduce((n, p) => n + p.ordered.length, 0)

  return (
    <section className="card trk-panel">
      <div className="trk-title">
        <h2>To order</h2>
        <span className="chip c-muted"><Icon name="box" size={14} />{counts.items} items · {counts.quotes} {counts.quotes === 1 ? 'quote' : 'quotes'}</span>
      </div>
      {tabs}
      <p className="small muted to-note">From your quotes: Accepted, with the deposit paid. This tab shows your real quotes, not demo data.</p>

      <div className="trk-scroll-wrap">
        <div className="trk-scroll">
          {open.map((p) => (
            <div key={p.quoteId} className="grp to-group">
              <div className="to-head">
                <span className="strong mono nowrap">{p.number}</span>
                <span className="muted ellipsis">{p.customer}</span>
                {p.revisionInProgress !== undefined ? (
                  <span className="chip c-medium chip-sm" title="A newer revision is being worked on. The accepted version is still the one to order.">R{p.revisionInProgress} in progress</span>
                ) : null}
                <span className="grow" />
                <button type="button" className="btn btn-sm" onClick={() => onOpenQuote(p.quoteId)}>Open quote</button>
              </div>
              {p.pending.map((it) => (
                <div key={it.id} className="to-item">
                  <Thumb item={it} />
                  <div className="to-main">
                    <span className="strong">{it.name}</span>
                    <span className="small muted">{[it.brand, it.spec, it.finish].filter(Boolean).join(' · ') || 'No details'}</span>
                  </div>
                  <span className="num strong nowrap">×{it.quantity}</span>
                  <button type="button" className="btn btn-sm" onClick={() => onMark(p, it, true)} title="Mark as ordered from the shop">
                    <Icon name="check" size={14} />Ordered
                  </button>
                </div>
              ))}
            </div>
          ))}

          {loaded && open.length === 0 ? (
            <p className="muted to-empty">
              {doneCount > 0 ? 'Everything from your accepted quotes has been ordered.' : 'Nothing to order yet. A quote shows up here once it is Accepted and its deposit is paid.'}
            </p>
          ) : null}
          {!loaded ? <p className="muted to-empty">Loading your quotes…</p> : null}

          {doneCount > 0 ? (
            <details className="to-done">
              <summary>Ordered ({doneCount})</summary>
              {done.map((p) => (
                <div key={p.quoteId} className="grp to-group">
                  <div className="to-head">
                    <span className="strong mono nowrap">{p.number}</span>
                    <span className="muted ellipsis">{p.customer}</span>
                  </div>
                  {p.ordered.map((it) => (
                    <div key={it.id} className="to-item to-item-done">
                      <Thumb item={it} />
                      <div className="to-main">
                        <span className="strong">{it.name}</span>
                        <span className="small muted">{[it.brand, `ordered ${it.orderedOn ?? ''}`].filter(Boolean).join(' · ')}</span>
                      </div>
                      <span className="num nowrap muted">×{it.quantity}</span>
                      <button type="button" className="btn btn-sm" onClick={() => onMark(p, it, false)} title="Put back in the list to order">
                        <Icon name="undo" size={14} />Undo
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </details>
          ) : null}
        </div>
      </div>
    </section>
  )
}
