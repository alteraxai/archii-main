import { useEffect, useRef } from 'react'
import { Icon } from '../shell/Icon'
import { addDaysIso, ALL_OFF, ALL_ON, chainNodes, FORECAST_MAX_DAYS, shortDate, type Extras } from './extras'
import type { PipeStage } from './logic'

const OPTIONS: { key: keyof Extras; label: string; hint: string }[] = [
  { key: 'badges', label: 'Package badges', hint: '×2 on a marker where several packages travel together' },
  { key: 'ring', label: 'Late rings', hint: 'A ring around a marker that fills as it gets later' },
  { key: 'forecast', label: 'Forecast slider', hint: 'Slide forward to see where everything should be' },
  { key: 'chain', label: 'Chain diagram', hint: '5 places with flowing dots, instead of the 8-step bar' },
  { key: 'counter', label: 'Monthly counter', hint: 'Pieces received this month' },
  { key: 'panzoom', label: 'Pan & zoom', hint: 'Drag the map, scroll or pinch to zoom, + / − / Fit buttons' },
]

/** The View menu: switch each extra on or off, or go back to the original look. */
export function ExtrasMenu({ extras, onChange, hideDemo, onHideDemo }: { extras: Extras; onChange: (e: Extras) => void; hideDemo?: boolean; onHideDemo?: (hide: boolean) => void }) {
  const allOff = OPTIONS.every((o) => !extras[o.key])
  const box = useRef<HTMLDetailsElement>(null)

  // the menu closes when you click anywhere else, or press Escape
  useEffect(() => {
    // The click that closes the menu must not also deselect on the map: it is swallowed when it lands on empty map.
    const swallowEmptyMapClick = (e: Event) => {
      const t = e.target as Element | null
      if (t?.closest('.lm-stage') && !t.closest('button')) {
        e.stopPropagation()
        e.preventDefault()
      }
    }
    const away = (e: Event) => {
      const el = box.current
      if (!el?.open || el.contains(e.target as Node)) return
      el.open = false
      document.addEventListener('click', swallowEmptyMapClick, true)
      document.addEventListener('pointerup', () => window.setTimeout(() => document.removeEventListener('click', swallowEmptyMapClick, true), 60), { once: true, capture: true })
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && box.current?.open) box.current.open = false
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', esc)
    }
  }, [])

  return (
    <details className="extras" ref={box}>
      <summary className="btn btn-icon" title="View options: choose what the map and page show" aria-label="View options">
        <Icon name="gear" size={18} />
      </summary>
      <div className="extras-pop" role="group" aria-label="View options">
        {OPTIONS.map((o) => (
          <label key={o.key} className="extras-opt">
            <input type="checkbox" checked={extras[o.key]} onChange={(e) => onChange({ ...extras, [o.key]: e.target.checked })} />
            <span className="extras-text"><span className="strong">{o.label}</span><span className="small muted">{o.hint}</span></span>
          </label>
        ))}
        {onHideDemo ? (
          <label className="extras-opt extras-data">
            <input type="checkbox" checked={Boolean(hideDemo)} onChange={(e) => onHideDemo(e.target.checked)} />
            <span className="extras-text"><span className="strong">Hide demo data</span><span className="small muted">Show only your real orders from the To order page</span></span>
          </label>
        ) : null}
        <div className="extras-actions">
          <button type="button" className="btn btn-sm" disabled={allOff} onClick={() => onChange(ALL_OFF)}>Original look</button>
          <button type="button" className="btn btn-sm" onClick={() => onChange(ALL_ON)}>All on</button>
        </div>
      </div>
    </details>
  )
}

interface ForecastProps {
  today: string
  days: number
  onDays: (n: number) => void
  /** Days from today to the next container cutoff, shown as a quick jump. */
  cutoffDays?: number
}

/** Slide forward from today to see where each shipment should be on a later day. */
export function ForecastBar({ today, days, onDays, cutoffDays }: ForecastProps) {
  const date = addDaysIso(today, days)
  return (
    <div className={'fc' + (days > 0 ? ' fc-on' : '')} onClick={(e) => e.stopPropagation()}>
      <Icon name="clock" size={15} />
      <span className="fc-label nowrap">{days === 0 ? 'Today' : `${shortDate(date)} · +${days}d`}</span>
      <input type="range" min={0} max={FORECAST_MAX_DAYS} step={1} value={days} aria-label="Forecast: days from today" onChange={(e) => onDays(Number(e.target.value))} />
      {cutoffDays && cutoffDays > 0 && cutoffDays <= FORECAST_MAX_DAYS ? (
        <button type="button" className="btn btn-sm" onClick={() => onDays(cutoffDays)} title="Jump to the container cutoff">Cutoff</button>
      ) : null}
      {days > 0 ? <button type="button" className="btn btn-sm" onClick={() => onDays(0)}>Today</button> : null}
    </div>
  )
}

/** The whole journey as 5 places, with dots flowing from each place to the next while something is there to move. */
export function Chain({ stages, counter }: { stages: PipeStage[]; counter?: string }) {
  const nodes = chainNodes(stages)
  return (
    <section className="card chain">
      <div className="chain-title">
        <h2 className="chain-h">Where everything is</h2>
        <span className="muted tiny">{counter ? <span className="strong">{counter}</span> : 'pieces in each place'} · red = problem</span>
      </div>
      <div className="chain-row">
        {nodes.map((n, i) => (
          <div key={n.key} className="chain-cell">
            <div className={'chain-node chain-' + n.state}>
              <Icon name={n.icon} size={16} />
              <span className="chain-count num">{n.count}</span>
              {n.problems > 0 ? <span className="chain-bad num" title={`${n.problems} with a problem`}>{n.problems}</span> : null}
            </div>
            <span className="chain-text">
              <span className="strong small">{n.label}</span>
              <span className="muted tiny">{n.sub}</span>
            </span>
            {i < nodes.length - 1 ? (
              <span className={'chain-link' + (n.count > 0 ? ' chain-flow' : '')} aria-hidden="true">
                <i /><i /><i />
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}
