import { Icon } from '../shell/Icon'
import type { PipeStage } from './logic'

const ICON_CLASS = { warn: 'k-high', here: 'k-gold', todo: 'k-muted' } as const

/** "Where everything is": how many pieces are at each of the 8 steps, with problems in red at the step where they happen. */
export function Pipeline({ stages, counter }: { stages: PipeStage[]; counter?: string }) {
  return (
    <section className="card pipe">
      <div className="row between baseline">
        <h2 className="h2">Where everything is</h2>
        <span className="muted small">{counter ? <span className="strong">{counter} · </span> : null}pieces at each step · red = problem</span>
      </div>
      <div className="pipe-scroll">
        <div className="pipe-grid">
          {stages.map((s) => (
            <div key={s.label} className="pipe-col">
              <div className={'pipe-seg pipe-' + s.state} />
              <span className={ICON_CLASS[s.state]}><Icon name={s.icon} size={22} /></span>
              <span className="strong">{s.label}</span>
              <span className="pipe-count num">{s.count}</span>
              <span className="muted tiny">{s.sub}</span>
              {s.problems.map((p) => (
                <span key={p.label} className="chip c-high chip-sm">{p.label} {p.n}</span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
