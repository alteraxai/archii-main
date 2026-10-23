import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { DEMO_HUBS, DEMO_MARKERS } from '../demo/demoMap'
import { DEMO_ALERTS, DEMO_CONTAINERS, DEMO_CUTOFF, DEMO_ORDERS, DEMO_TODAY } from '../demo/demoTracking'
import { DetailPanel, type DetailTab } from './DetailPanel'
import { browserQuotes } from '../storage/browserRepository'
import { announceQuotesChanged, requestOpenQuote } from '../storage/handoff'
import { todayIso } from '../data/factory'
import type { Quote } from '../domain/types'
import { ListTabs, ToOrderPanel, type ListTab } from './ToOrderPanel'
import { setOrdered, toOrderCounts, toOrderProjects, type ToOrderItem, type ToOrderProject } from './toOrder'
import { Pipeline } from './Pipeline'
import { SummaryTiles } from './SummaryTiles'
import { TrackingList } from './TrackingList'
import { buildShipments, cardOf, filterShipments, groupCards, inView, markerIdFor, pipeline, shipmentForMarker, summaryTiles, type MapView, type ShipFilter } from './logic'
import './today.css'

/** The map (and its shapes, about 110 KB) loads only once Today is open. */
const LiveMap = lazy(() => import('./map/LiveMap'))

/** Height reserved at the bottom of the map area for the detail panel (its height plus margin). */
const DOCK_INSET = 384

/**
 * Today: what needs you, where everything is, and the selected shipment in detail.
 * It shows labelled demo data until real orders are connected.
 */
export function TodayPage() {
  const today = DEMO_TODAY
  const ships = useMemo(() => buildShipments(DEMO_ORDERS, DEMO_CONTAINERS), [])
  const tiles = useMemo(() => summaryTiles(DEMO_ORDERS, DEMO_ALERTS, today, DEMO_CUTOFF), [today])
  const stages = useMemo(() => pipeline(DEMO_ORDERS), [])

  const [view, setView] = useState<MapView>('us')
  const [filter, setFilter] = useState<ShipFilter>('all')
  const [query, setQuery] = useState('')
  /** undefined = the first item of the current view, null = nothing selected. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [tab, setTab] = useState<DetailTab>('overview')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [listTab, setListTab] = useState<ListTab>('tracking')

  // Real quotes from this browser: Accepted ones with the deposit paid are what is left to order.
  const [quotes, setQuotes] = useState<Quote[] | null>(null)
  useEffect(() => {
    let on = true
    void browserQuotes.list().then((list) => { if (on) setQuotes(list) })
    return () => { on = false }
  }, [])
  const projects = useMemo(() => toOrderProjects(quotes ?? []), [quotes])
  const toOrderTotal = toOrderCounts(projects).items
  const mark = async (project: ToOrderProject, item: ToOrderItem, ordered: boolean) => {
    const source = quotes?.find((q) => q.id === project.quoteId)
    if (!source) return
    const next = setOrdered(source, item.id, ordered, todayIso())
    setQuotes((list) => (list ?? []).map((q) => (q.id === next.id ? next : q)))
    await browserQuotes.save(next)
    announceQuotesChanged(next.id)
  }
  const tabs = <ListTabs tab={listTab} onTab={setListTab} toOrder={toOrderTotal} />

  const inThisView = ships.filter((s) => inView(s, view))
  const selected = picked === null ? null : ships.find((s) => s.id === (picked ?? inThisView[0]?.id)) ?? null
  const selectedId = selected?.id ?? null

  const shown = filterShipments(ships, view, filter, query)
  const groups = groupCards(shown.map((s) => cardOf(s, view, today)), view)
  const counts: Record<ShipFilter, number> = {
    all: inThisView.length,
    problem: inThisView.filter((s) => s.group === 'problem').length,
    moving: inThisView.filter((s) => s.group === 'moving').length,
    arrived: inThisView.filter((s) => s.group === 'arrived').length,
  }

  function changeView(next: MapView) {
    setView(next)
    setPicked(undefined)
  }

  /** Select a shipment, from the list or from a map marker; its quote section opens if it was folded away. */
  function pick(ship: { id: string; quote: string }) {
    setPicked(ship.id)
    setCollapsed((c) => ({ ...c, [ship.quote]: false }))
  }

  // When the selection is changed on purpose (not by the page opening or the view switching), bring its card into view.
  useEffect(() => {
    if (typeof picked === 'string') document.getElementById('trk-' + picked)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [picked])

  const usCount = ships.filter((s) => s.kind === 'package').length

  return (
    <div className="today">
      <SummaryTiles tiles={tiles} />

      <div className="ws-row">
        {listTab === 'toorder' ? (
          <ToOrderPanel projects={projects} tabs={tabs} loaded={quotes !== null} onMark={(pr, it, on) => void mark(pr, it, on)} onOpenQuote={requestOpenQuote} />
        ) : (
        <TrackingList
          tabs={tabs}
          groups={groups}
          total={inThisView.length}
          unit={view === 'us' ? 'packages' : 'containers'}
          counts={counts}
          filter={filter}
          onFilter={setFilter}
          query={query}
          onQuery={setQuery}
          collapsed={collapsed}
          onToggle={(key) => setCollapsed((c) => ({ ...c, [key]: !c[key] }))}
          selectedId={selectedId}
          onPick={(id) => {
            const ship = ships.find((s) => s.id === id)
            if (ship) pick(ship)
          }}
          usNote={view === 'us' ? null : { text: `${usCount} packages still in the USA`, onZoom: () => changeView('us') }}
        />
        )}

        <div className="card ws-map">
          <Suspense fallback={<div className="lm-wait">Loading map…</div>}>
            <LiveMap
              view={view}
              onView={changeView}
              markers={DEMO_MARKERS}
              hubs={DEMO_HUBS}
              focusId={selected ? markerIdFor(selected, view) : ''}
              onSelect={(markerId) => {
                const ship = shipmentForMarker(ships, markerId)
                if (ship) pick(ship)
              }}
              onClear={() => setPicked(null)}
              inset={selected ? DOCK_INSET : 0}
            />
          </Suspense>
          {selected ? <DetailPanel ship={selected} view={view} today={today} tab={tab} onTab={setTab} /> : null}
        </div>
      </div>

      <Pipeline stages={stages} />
    </div>
  )
}
