import { Icon, type IconName } from '../shell/Icon'
import { JourneyBar } from './JourneyBar'
import { Picture } from './Pictures'
import { PhotoCollage } from './PhotoCollage'
import type { Card, CardGroup, ShipFilter } from './logic'

const FILTERS: { id: ShipFilter; label: string; icon: IconName; tone: string }[] = [
  { id: 'all', label: 'All', icon: 'list', tone: 'k-gold' },
  { id: 'problem', label: 'Problems', icon: 'alert', tone: 'k-high' },
  { id: 'moving', label: 'Moving', icon: 'truck', tone: 'k-transit' },
  { id: 'arrived', label: 'Arrived', icon: 'warehouse', tone: 'k-ok' },
]

const GROUP_TONE: Record<CardGroup['tone'], string> = { gold: 'k-gold', transit: 'k-transit', medium: 'k-medium', ok: 'k-ok' }

interface Props {
  groups: CardGroup[]
  /** How many things there are in this view, and what to call them. */
  total: number
  unit: string
  counts: Record<ShipFilter, number>
  filter: ShipFilter
  onFilter: (f: ShipFilter) => void
  query: string
  onQuery: (q: string) => void
  collapsed: Record<string, boolean>
  onToggle: (key: string) => void
  selectedId: string | null
  onPick: (id: string) => void
  /** Shown in the World and Thailand views: how many packages are still in the USA. */
  usNote: { text: string; onZoom: () => void } | null
}

export function TrackingList({ groups, total, unit, counts, filter, onFilter, query, onQuery, collapsed, onToggle, selectedId, onPick, usNote }: Props) {
  return (
    <section className="card trk-panel">
      <div className="trk-title">
        <h2>Tracking list</h2>
        <span className="chip c-muted"><Icon name="box" size={14} />{total} {unit}</span>
      </div>

      <div className="searchbox">
        <label htmlFor="trk-search" className="sr-only">Search shipments</label>
        <span className="searchbox-icon muted"><Icon name="search" size={16} /></span>
        <input id="trk-search" className="input" type="search" placeholder="Search ID, item, vendor, city" value={query} onChange={(e) => onQuery(e.target.value)} />
      </div>

      <div className="filters">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={'pill' + (filter === f.id ? ' pill-on' : '')} aria-pressed={filter === f.id} aria-label={`${f.label} ${counts[f.id]}`} title={f.label} onClick={() => onFilter(f.id)}>
            <span className={filter === f.id ? '' : f.tone}><Icon name={f.icon} size={16} /></span>
            <span className="pill-label">{f.label}</span>
            <span className="num pill-count">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      {usNote ? (
        <button type="button" className="trk-item note-btn" onClick={usNote.onZoom}>
          <span className="k-gold"><Icon name="truck" size={18} /></span>
          <span className="small strong grow">{usNote.text}</span>
          <span className="small accent">Zoom in: USA →</span>
        </button>
      ) : null}

      <div className="trk-scroll-wrap">
        <div className="trk-scroll">
          {groups.map((g) => {
            const open = !collapsed[g.key]
            return (
              <div key={g.key} className="grp">
                <button type="button" className="grp-head" aria-expanded={open} onClick={() => onToggle(g.key)}>
                  <span className="muted"><Icon name={open ? 'down' : 'right'} size={14} /></span>
                  <span className={GROUP_TONE[g.tone]}><Icon name={g.icon} size={16} /></span>
                  <span className={'strong nowrap' + (g.sub ? ' mono' : '')}>{g.title}</span>
                  {g.sub ? <span className="muted ellipsis">{g.sub}</span> : null}
                  <span className="grow" />
                  {g.problems > 0 ? (
                    <span className="chip c-high chip-sm"><Icon name="alert" size={12} />{g.problems}</span>
                  ) : null}
                  <span className="muted num nowrap">{g.stat}</span>
                </button>
                {open && g.cards.length === 0 ? <p className="muted tiny empty">{g.emptyText}</p> : null}
                {open ? g.cards.map((c) => <TrackingCard key={c.id} card={c} selected={c.id === selectedId} onPick={onPick} />) : null}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function TrackingCard({ card: c, selected, onPick }: { card: Card; selected: boolean; onPick: (id: string) => void }) {
  return (
    <button id={'trk-' + c.id} type="button" className={'trk-item' + (selected ? ' trk-on' : '')} aria-pressed={selected} onClick={() => onPick(c.id)}>
      <span className="row between">
        <span className="row trk-idrow"><span className={c.real ? 'trk-id trk-title' : 'mono trk-id'}>{c.title}</span>{c.real ? <span className="chip chip-sm c-ok trk-real" title="A real order from your quotes, not demo data">Real</span> : null}</span>
        <span className={'stat c-' + c.chip}>{c.status}</span>
      </span>
      {c.subtitle ? <span className={'small trk-sub' + (c.subtitle.startsWith('Order #') ? '' : ' muted')}>{c.subtitle}</span> : null}
      <JourneyBar legs={c.legs} columns={c.columns} aria={c.legAria} />
      <span className="row between trk-line">
        <span>{c.legText}</span>
        {c.duration ? <span className="muted small nowrap">{c.duration}</span> : null}
      </span>
      <span className="row between small">
        <span className="muted what">
          {c.photos.length > 0 ? <PhotoCollage photos={c.photos} size={34} /> : <span className="mini k-gold"><Picture name={c.picture} /></span>}
          {c.what}
        </span>
        <span className="nowrap"><span className="muted">{c.etaLabel}</span> <strong>{c.etaText}</strong></span>
      </span>
    </button>
  )
}
