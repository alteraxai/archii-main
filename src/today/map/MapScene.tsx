import type { CSSProperties, ReactNode } from 'react'
import type { HubLabel, HubLabels, MapMarker } from '../../domain/tracking'
import { Icon, type IconName } from '../../shell/Icon'
import type { MapView } from '../logic'
import { cssPosition, PACIFIC_ROUTE, pathOf, splitLine, tipPlacementIn, WORLD_HUBS } from './geometry'
import { fitPanZoom, transformOf } from './panZoom'
import { usePanZoom } from './usePanZoom'
import type { Label, MapData, Point } from './mapData'

const VIEW_BUTTONS: { id: MapView; label: string; icon: IconName }[] = [
  { id: 'us', label: 'USA', icon: 'truck' },
  { id: 'world', label: 'World', icon: 'ship' },
  { id: 'th', label: 'Thailand', icon: 'home' },
]

/** One word for the colour of a marker, shown on its card. */
const TONE_WORD = { ok: 'On track', me: 'Check', hi: 'Problem' } as const

/** Where the map is centred, as a share of its height, when no marker is selected. */
const DEFAULT_FOCUS: Record<MapView, number> = { us: 0.4, world: 0.4, th: 0.58 }

export interface MapSceneProps {
  data: MapData
  view: MapView
  onView: (v: MapView) => void
  markers: MapMarker[]
  hubs: HubLabels
  /** Id of the selected marker, or empty. */
  focusId: string
  onSelect: (markerId: string) => void
  /** Called when the empty map is clicked. Today leaves it out, so a click on empty map keeps the selection. */
  onClear?: () => void
  /** Pixels at the bottom covered by the detail panel; the selection is centred in the space above it. */
  inset: number
  /** Optional extras (see today/extras.ts). All off by default, which gives the original map. */
  showBadges?: boolean
  showRings?: boolean
  /** Packages under each USA marker, and how full each marker's late ring is (0 to 1). */
  counts?: Record<string, number>
  pressure?: Record<string, number>
  /** Extra controls: in the middle of the top edge, and next to the view buttons. */
  topCenter?: ReactNode
  rightExtra?: ReactNode
  /** Drag to move, scroll or pinch to zoom, with + / - / Fit buttons. Off by default, which gives the original fixed map. */
  panZoom?: boolean
}

interface Layers {
  W: number
  H: number
  svg: ReactNode
  labels: ReactNode
  hubs: { point: Point; label: HubLabel }[]
  /** Where each marker of this view sits. */
  place: (m: MapMarker) => Point
}

const front = (markers: MapMarker[], match: (m: MapMarker) => boolean) =>
  Math.max(0, ...markers.filter((m) => m.tone === 'ok' && match(m)).map((m) => m.share))

function labelSpans(list: Label[], W: number, H: number, className: string) {
  return list.map((l) => <span key={l.n} className={className} style={cssPosition(l.p, W, H)}>{l.n}</span>)
}

function usLayers(data: MapData, markers: MapMarker[], hubs: HubLabels): Layers {
  const u = data.us
  const routeOf = (m: MapMarker) => u.routes[m.route ?? 'memphis']
  return {
    W: u.W, H: u.H,
    svg: (
      <>
        <path className="lm-land" d={u.land} />
        <path className="lm-lake" d={u.lakes} />
        <path className="lm-state" d={u.states} />
        <path className="lm-border" d={u.borders} />
        <path className="lm-minor" d={u.minor} />
        <path className="lm-town" d={u.towns} />
        <path className="lm-road" d={u.roads} />
        <path className="lm-plan" d={pathOf(u.routes.baltimore)} />
        {(['memphis', 'naperville'] as const).map((k) => {
          const cut = splitLine(u.routes[k], front(markers, (m) => m.route === k))
          return (
            <g key={k}>
              <path className="lm-done" d={cut.done} />
              <path className="lm-rest" d={cut.rest} />
            </g>
          )
        })}
      </>
    ),
    labels: (
      <>
        {labelSpans(u.cities, u.W, u.H, 'lm-city')}
        {labelSpans(u.shields, u.W, u.H, 'lm-shield')}
      </>
    ),
    hubs: (['portland', 'memphis', 'naperville', 'baltimore'] as const).map((k) => ({ point: u.hubs[k], label: hubs.us[k] })),
    place: (m) => splitLine(routeOf(m), m.share).at,
  }
}

function worldLayers(data: MapData, markers: MapMarker[], hubs: HubLabels): Layers {
  const w = data.world
  const sea = splitLine(PACIFIC_ROUTE, front(markers, () => true))
  const feeders = (['memphis', 'naperville', 'baltimore'] as const).map((k) => `M${WORLD_HUBS[k][0]} ${WORLD_HUBS[k][1]}L${WORLD_HUBS.portland[0]} ${WORLD_HUBS.portland[1]}`).join('')
  return {
    W: w.W, H: w.H,
    svg: (
      <>
        <path className="lm-land" d={w.land} />
        <path className="lm-lake" d={w.lakes} />
        <path className="lm-state" d={w.borders} />
        <path className="lm-plan" d={feeders} />
        <path className="lm-done" d={sea.done} />
        <path className="lm-rest" d={sea.rest} />
      </>
    ),
    labels: null,
    hubs: (['portland', 'bangkok', 'memphis', 'naperville', 'baltimore'] as const).map((k) => ({ point: WORLD_HUBS[k], label: hubs.world[k] })),
    place: (m) => splitLine(PACIFIC_ROUTE, m.share).at,
  }
}

function thLayers(data: MapData, markers: MapMarker[], hubs: HubLabels): Layers {
  const t = data.th
  const approach = splitLine(t.routes.approach, front(markers, () => true))
  return {
    W: t.W, H: t.H,
    svg: (
      <>
        <path className="lm-land" d={t.land} />
        <path className="lm-lake" d={t.lakes} />
        <path className="lm-border" d={t.borders} />
        <path className="lm-road" d={t.roads} />
        <path className="lm-plan" d={pathOf(t.routes.huahin)} />
        <path className="lm-done" d={approach.done} />
        <path className="lm-rest" d={approach.rest} />
        <path className="lm-rest" d={pathOf(t.routes.delivery)} />
      </>
    ),
    labels: (
      <>
        {labelSpans(t.regions, t.W, t.H, 'lm-region')}
        {labelSpans(t.cities, t.W, t.H, 'lm-city')}
        {labelSpans(t.shields, t.W, t.H, 'lm-shield')}
      </>
    ),
    hubs: (['port', 'bangkok', 'thonglor', 'huahin'] as const).map((k) => ({ point: t.hubs[k], label: hubs.th[k] })),
    place: (m) => splitLine(t.routes.approach, m.share).at,
  }
}

/**
 * The live map for one view: land, routes, hubs, markers and the tooltip of the selected marker.
 * It fills the area it is placed in and slides up or down so the selected marker sits in the part that is not
 * covered by the detail panel.
 */
export function MapScene({ data, view, onView, markers, hubs, focusId, onSelect, onClear, inset, showBadges = false, showRings = false, counts = {}, pressure = {}, topCenter, rightExtra, panZoom = false }: MapSceneProps) {
  const own = markers.filter((m) => m.view === view)
  const layers = view === 'us' ? usLayers(data, own, hubs) : view === 'th' ? thLayers(data, own, hubs) : worldLayers(data, own, hubs)
  const { W, H } = layers

  const placed = own.map((m) => {
    const p = layers.place(m)
    return { marker: m, pos: cssPosition(p, W, H, m.dx, m.dy), xShare: p[0] / W, yShare: p[1] / H }
  })
  const focus = placed.find((p) => p.marker.id === focusId)
  const { pz, frame, smooth, dragging, attachFrame, stageHandlers, zoomIn, zoomOut, fit } = usePanZoom({
    enabled: panZoom, ar: W / H, inset, focus: focus ? { x: focus.xShare, y: focus.yShare } : null, focusKey: focusId, viewKey: view, defaultFy: DEFAULT_FOCUS[view],
  })
  // where the clicked marker's card opens: judged from where the marker really is in the visible frame
  let tipSide = 'tip-r'
  if (focus && frame) {
    const at = panZoom ? pz : fitPanZoom(frame, W / H, inset, focus.yShare)
    tipSide = tipPlacementIn(frame, at.tx + focus.xShare * frame.w * at.z, at.ty + focus.yShare * (frame.w / (W / H)) * at.z)
  }
  const stageVars = { '--ar': W / H, '--fy': (focus ? focus.yShare : DEFAULT_FOCUS[view]).toFixed(3), '--z': pz.z.toFixed(4) } as CSSProperties

  return (
    <div className="lm" style={{ '--inset': `${inset}px` } as CSSProperties}>
      <div className="lm-frame" ref={attachFrame}>
        <div className="lm-over lm-over-left">
          <div className="lm-chipbar">
            <span className="lm-key"><span className="lm-sw lm-sw-ok" />Moving</span>
            <span className="lm-key"><span className="lm-sw lm-sw-me" />Waiting</span>
            <span className="lm-key"><span className="lm-sw lm-sw-hi" />Problem</span>
          </div>
        </div>
        {topCenter ? <div className="lm-over lm-over-mid">{topCenter}</div> : null}
        <div className="lm-over lm-over-right">
          {rightExtra}
          {VIEW_BUTTONS.filter((b) => b.id !== view).map((b) => (
            <button key={b.id} type="button" className="btn" onClick={() => onView(b.id)}>
              <Icon name={b.icon} size={16} />
              {b.label}
            </button>
          ))}
        </div>

        {panZoom ? (
          <div className="lm-over lm-zoombar">
            <button type="button" className="btn" aria-label="Zoom in" title="Zoom in" onClick={() => zoomIn()}>+</button>
            <button type="button" className="btn" aria-label="Zoom out" title="Zoom out" onClick={() => zoomOut()}>−</button>
            <button type="button" className="btn" aria-label="Fit the whole map" title="Fit the whole map" onClick={() => fit()}><Icon name="fit" size={18} /></button>
          </div>
        ) : null}

        <div
          key={view}
          className={'lm-stage ' + (view === 'world' ? 'lm-zoom-out' : 'lm-zoom-in') + (panZoom ? ' lm-pz' : '') + (dragging ? ' lm-drag' : '')}
          style={stageVars}
          role="presentation"
          onClick={onClear}
          {...(panZoom ? stageHandlers : {})}
        >
          <div className={panZoom ? 'lm-pan' + (smooth ? ' lm-smooth' : '') : 'lm-pan-off'} style={panZoom ? { transform: transformOf(pz) } : undefined}>
          <svg className="lm-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <rect className="lm-water" x="0" y="0" width={W} height={H} />
            {layers.svg}
          </svg>
          {layers.labels}
          {layers.hubs.map(({ point, label }) => (
            <div key={`${point[0]}-${point[1]}`} className={'lm-hub' + (label.side === 'left' ? ' lm-hub-left' : '')} style={cssPosition(point, W, H)}>
              <span className={'lm-dot' + (label.big ? '' : ' lm-dot-sm')} />
              {label.name ? (
                <span className="lm-hublabel">
                  {label.name}
                  {label.sub ? <span className="lm-hubsub">{label.sub}</span> : null}
                </span>
              ) : null}
            </div>
          ))}
          {placed.map(({ marker: m, pos }) => {
            const ring = showRings ? pressure[m.id] ?? 0 : 0
            const count = showBadges ? counts[m.id] ?? 0 : 0
            return (
            <button
              key={m.id}
              type="button"
              className={'lm-veh v-' + m.tone + (m.id === focusId ? ' v-sel' : '')}
              style={pos}
              aria-label={`${m.status}, ${m.item}`}
              title={`${m.status}, ${m.item}`}
              onClick={(e) => {
                e.stopPropagation()
                onSelect(m.id)
              }}
            >
              <Icon name={m.icon} size={18} />
              {ring > 0 ? (
                <svg className="lm-ring" viewBox="0 0 44 44" aria-hidden="true">
                  <circle className="lm-ring-track" cx="22" cy="22" r="19" />
                  <circle className="lm-ring-fill" cx="22" cy="22" r="19" strokeDasharray={`${(ring * 119.4).toFixed(1)} 119.4`} transform="rotate(-90 22 22)" />
                </svg>
              ) : null}
              {count > 1 ? <span className="lm-badge">×{count}</span> : null}
            </button>
            )
          })}
          {focus ? (
            <div key={focus.marker.id} className={'lm-tip ' + tipSide} style={focus.pos} role="status" onClick={(e) => e.stopPropagation()}>
              <div className={'lm-card lm-card-' + focus.marker.tone}>
                <div className="lm-card-top">
                  <span className="lm-card-label">{focus.marker.status}</span>
                  <span className="lm-card-icon"><Icon name={focus.marker.icon} size={16} /></span>
                </div>
                <div className="lm-card-big">
                  <span className="lm-card-when">{focus.marker.when}</span>
                  <span className="lm-card-chip">{TONE_WORD[focus.marker.tone]}</span>
                </div>
                <p className="lm-card-item">{focus.marker.item}</p>
              </div>
            </div>
          ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
