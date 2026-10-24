import { Icon } from '../shell/Icon'
import { JourneyBar } from './JourneyBar'
import { Picture, Vehicle } from './Pictures'
import { PhotoCollage } from './PhotoCollage'
import { barFor, estimateFor, progressNote, splitStops, stopsFor, type MapView, type Shipment, type Stop } from './logic'

export type DetailTab = 'overview' | 'timeline' | 'docs'

const TABS: { id: DetailTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'docs', label: 'Documents' },
]

const EST_CLASS = { ok: 'k-ok', me: 'k-medium', hi: 'k-high' } as const

function StopRow({ stop }: { stop: Stop }) {
  return (
    <div className={'stop sp-' + stop.state}>
      <span className="stop-dot" />
      <span className="minw0">
        <span className="blk stop-name">{stop.name}</span>
        <span className="blk muted tiny">{stop.sub}</span>
      </span>
      <span className="stop-date num">{stop.date}</span>
    </div>
  )
}

function Tabs({ tab, onTab }: { tab: DetailTab; onTab: (t: DetailTab) => void }) {
  return (
    <div className="tabs" role="tablist">
      {TABS.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={'tab' + (tab === t.id ? ' tab-on' : '')} onClick={() => onTab(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

/** The same panel with nothing selected: the tabs stay, there is just no information until something is clicked. */
export function DetailEmpty({ tab, onTab }: { tab: DetailTab; onTab: (t: DetailTab) => void }) {
  return (
    <section className="detail-dock" aria-label="Details">
      <Tabs tab={tab} onTab={onTab} />
      <div className="dock-body detail-empty">
        <span className="muted"><Icon name="box" size={28} /></span>
        <span className="strong">Nothing selected</span>
        <span className="muted small">Click a marker on the map or a card in the list to see its details here.</span>
      </div>
    </section>
  )
}

interface Props {
  ship: Shipment
  view: MapView
  today: string
  tab: DetailTab
  onTab: (t: DetailTab) => void
  /** Real orders: mark the shop's confirmation by hand (true) or take it back (false). */
  onConfirm?: (ship: Shipment, confirmed: boolean) => void
}

/** The panel under the map: what the selected shipment is, where it is, what happened and what comes next. */
export function DetailPanel({ ship, view, today, tab, onTab, onConfirm }: Props) {
  const bar = barFor(ship, view)
  const note = progressNote(ship, today)
  const est = estimateFor(ship)
  const { history, upcoming } = splitStops(stopsFor(ship, today))
  const thai = view === 'th' && ship.thaiText

  return (
    <section className="detail-dock" aria-label={`Details of ${ship.id}`}>
      <Tabs tab={tab} onTab={onTab} />

      <div className="row detail-head">
        <h2 className={ship.real ? 'detail-id' : 'mono detail-id'}>{ship.title ?? ship.id}</h2>
        {ship.subtitle ? <span className="muted small">{ship.subtitle}</span> : null}
        <span className={'stat stat-lg c-' + ship.chip}>{ship.status}</span>
        {ship.real ? <span className="chip chip-sm c-ok">Real</span> : null}
        <span className="grow" />
        {ship.real && onConfirm && ship.state === 'ordered' ? (
          <button type="button" className="btn btn-sm to-confirm" onClick={() => onConfirm(ship, true)} title="The shop confirmed the order (Gmail will do this by itself later)"><Icon name="check" size={14} />Mark confirmed</button>
        ) : null}
        {ship.real && onConfirm && ship.state === 'confirmed' && ship.confirmedBy === 'manual' ? (
          <button type="button" className="btn btn-sm" onClick={() => onConfirm(ship, false)}><Icon name="undo" size={14} />Undo confirmed</button>
        ) : null}
      </div>

      <div className="dock-body">
        {tab === 'overview' ? (
          <>
            <div className="ov">
              <div className="ov-vehicle">
                {ship.items.some((i) => i.photo) ? <PhotoCollage photos={ship.items.map((i) => i.photo).filter((p): p is string => Boolean(p))} size={120} /> : <span className="vehicle k-gold"><Vehicle name={ship.vehicle} /></span>}
                <p className="strong ov-carrier">{ship.carrier}</p>
                <p className="muted small">{ship.service}</p>
              </div>

              <div className="ov-route">
                <span className="strong">Route</span>
                <JourneyBar legs={bar.legs} columns={bar.columns} aria={bar.aria} big />
                <p className="small strong">{thai ? ship.thaiText : ship.legText}</p>
                <div className="stops">{history.map((s) => <StopRow key={s.name} stop={s} />)}</div>
                {upcoming.length > 0 ? (
                  <>
                    <span className="muted tiny upper strong upcoming">Upcoming</span>
                    <div className="stops">{upcoming.map((s) => <StopRow key={s.name} stop={s} />)}</div>
                  </>
                ) : null}
              </div>

              <div className="ov-side">
                <span className="muted tiny upper ov-note">{note.label} <strong className="ink">{note.value}</strong></span>
                <div className="tile-box">
                  <span className="row between"><span className="muted"><Icon name="clock" size={16} /></span><span className={'strong small ' + EST_CLASS[est.tone]}>{est.tag}</span></span>
                  <span className="small strong">Estimate</span>
                  <span className="muted small num">{ship.etaText}</span>
                </div>
                <div className="tile-box">
                  <span className="row between"><span className="muted"><Icon name="folder" size={16} /></span><span className="muted mono tiny">{ship.quote}</span></span>
                  <span className="small strong">Project</span>
                  <span className="muted small">{ship.project}</span>
                </div>
              </div>
            </div>

            <div className="row wrap items-row">
              <span className="muted small strong">In this shipment</span>
              {ship.items.map((it) => (
                <span key={it.name} className="chip c-muted chip-item">
                  {it.photo ? <img className="thumb thumb-sm thumb-photo" src={it.photo} alt="" /> : <span className="thumb thumb-sm k-gold"><Picture name={it.picture} /></span>}
                  {it.name}
                </span>
              ))}
            </div>

            {ship.note ? (
              <div className={'banner ' + (ship.tone === 'hi' ? 'c-high' : 'c-medium')}>
                <Icon name="alert" size={16} />
                {ship.note}
              </div>
            ) : null}
          </>
        ) : null}

        {tab === 'timeline' ? (
          <div className="timeline">
            {ship.events.map((e) => (
              <div key={e.date + e.text} className="tl-row">
                <span className="num muted tl-date">{e.date}</span>
                <span className="grow">{e.text}</span>
                <span className="chip c-muted chip-sm"><Icon name={e.icon} size={12} />{e.sourceLabel}</span>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'docs' ? (
          <div className="docs">
            {ship.docs.map((d) => (
              <div key={d.name} className="doc-row">
                <span className="thumb thumb-doc k-gold"><Icon name={d.icon} size={20} /></span>
                <span>
                  <span className="blk strong small">{d.name}</span>
                  <span className="blk muted small">{d.from}</span>
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}
