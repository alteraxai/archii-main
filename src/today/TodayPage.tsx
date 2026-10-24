import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { DEMO_HUBS, DEMO_MARKERS } from '../demo/demoMap'
import { DEMO_ALERTS, DEMO_CONTAINERS, DEMO_CUTOFF, DEMO_ORDERS, DEMO_TODAY } from '../demo/demoTracking'
import { DetailEmpty, DetailPanel, type DetailTab } from './DetailPanel'
import { browserQuotes } from '../storage/browserRepository'
import type { Quote } from '../domain/types'
import { Chain, ExtrasMenu, ForecastBar } from './ExtrasUi'
import { useExtras, useHideDemo } from './useExtras'
import { realShipments, withRealOrders } from './realOrders'
import { announceQuotesChanged } from '../storage/handoff'
import { todayIso } from '../data/factory'
import { setConfirmed } from '../orders/orders'
import type { Shipment } from './logic'
import { addDaysIso, markerCounts, markerPressure, projectMarkers, receivedThisMonth } from './extras'
import { orderCases, toOrderCounts, toOrderProjects } from '../orders/orders'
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

  // Real quotes from this browser: what is left to order, and what has been ordered (shown in the tracking list).
  const [quotes, setQuotes] = useState<Quote[] | null>(null)
  useEffect(() => {
    let on = true
    void browserQuotes.list().then((list) => { if (on) setQuotes(list) })
    return () => { on = false }
  }, [])
  const [hideDemo, setHideDemo] = useHideDemo()
  const demoOrders = useMemo(() => (hideDemo ? [] : DEMO_ORDERS), [hideDemo])
  const realShips = useMemo(() => realShipments(quotes ?? [], todayIso()), [quotes])
  const ships = useMemo(() => [...realShips, ...(hideDemo ? [] : buildShipments(DEMO_ORDERS, DEMO_CONTAINERS))], [realShips, hideDemo])
  const lateReal = realShips.filter((s) => s.group === 'problem').length
  const tiles = useMemo(() => {
    const t = summaryTiles(demoOrders, hideDemo ? [] : DEMO_ALERTS, today, DEMO_CUTOFF)
    return [{ ...t[0], value: String(Number(t[0].value) + lateReal) }, ...t.slice(1)]
  }, [demoOrders, hideDemo, today, lateReal])
  const stages = useMemo(() => withRealOrders(pipeline(demoOrders), realShips), [demoOrders, realShips])

  /** "Mark confirmed" on a real order (until Gmail reads the shop's email and does it by itself). */
  const confirm = async (ship: Shipment, confirmed: boolean) => {
    const source = quotes?.find((q) => q.id === ship.quoteId)
    if (!source || !ship.itemIds) return
    const next = setConfirmed(source, ship.itemIds, confirmed, todayIso())
    setQuotes((list) => (list ?? []).map((q) => (q.id === next.id ? next : q)))
    await browserQuotes.save(next)
    announceQuotesChanged(next.id)
  }

  // Optional extras (View menu). With all of them off the page is the original one.
  const [extras, setExtras] = useExtras()
  const [forecastDays, setForecastDays] = useState(0)
  const days = extras.forecast ? forecastDays : 0
  const packageCounts = useMemo(() => markerCounts(ships), [ships])
  const pressure = useMemo(() => markerPressure(ships, today), [ships, today])
  const baseMarkers = useMemo(() => (hideDemo ? [] : DEMO_MARKERS), [hideDemo])
  const markers = useMemo(() => (days > 0 ? projectMarkers(baseMarkers, ships, today, addDaysIso(today, days)) : baseMarkers), [days, ships, today, baseMarkers])
  const received = receivedThisMonth(demoOrders, today)
  const counter = extras.counter ? `${received} pieces received this month` : undefined
  const cutoffDays = Math.round((Date.UTC(+DEMO_CUTOFF.slice(0, 4), +DEMO_CUTOFF.slice(5, 7) - 1, +DEMO_CUTOFF.slice(8, 10)) - Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))) / 86400000)

  const [view, setView] = useState<MapView>('us')
  const [filter, setFilter] = useState<ShipFilter>('all')
  const [query, setQuery] = useState('')
  /** undefined = the first item of the current view, null = nothing selected. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [tab, setTab] = useState<DetailTab>('overview')
  const [tallDock, setTallDock] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const projects = useMemo(() => toOrderProjects(quotes ?? []), [quotes])
  const toOrderTotal = toOrderCounts(projects).items
  const toOrderQuotes = toOrderCounts(projects).quotes
  // "To order" is the second tile; pressing it opens the To order page
  const waiting = orderCases(quotes ?? []).filter((c) => c.stage === 'sign' || c.stage === 'deposit').length
  const allTiles = [
    tiles[0],
    {
      icon: 'receipt' as const,
      tone: 'gold' as const,
      label: 'To order',
      sub: toOrderTotal > 0 ? `from ${toOrderQuotes} ${toOrderQuotes === 1 ? 'quote' : 'quotes'}` : waiting > 0 ? `${waiting} ${waiting === 1 ? 'quote needs' : 'quotes need'} signing or deposit` : 'signed and deposit paid',
      value: String(toOrderTotal),
      onClick: () => { window.location.hash = '#/toorder' },
    },
    ...tiles.slice(1),
  ]

  const inThisView = ships.filter((s) => inView(s, view))
  // nothing picked yet: the card at the top of the tracking list (the newest real order comes first)
  const topId = groupCards(inThisView.map((s) => cardOf(s, view, today)), view).find((g) => g.cards.length > 0)?.cards[0].id
  const selected = picked === null ? null : ships.find((s) => s.id === (picked ?? topId)) ?? null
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
      <SummaryTiles tiles={allTiles} />

      <div className="ws-row">
        <TrackingList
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
          onClear={() => setPicked(null)}
          onPick={(id) => {
            const ship = ships.find((s) => s.id === id)
            if (ship) pick(ship)
          }}
          usNote={view === 'us' ? null : { text: `${usCount} packages still in the USA`, onZoom: () => changeView('us') }}
        />

        <div className="card ws-map">
          <Suspense fallback={<div className="lm-wait">Loading map…</div>}>
            <LiveMap
              view={view}
              onView={changeView}
              markers={markers}
              showBadges={extras.badges}
              panZoom={extras.panzoom}
              showRings={extras.ring}
              counts={packageCounts}
              pressure={pressure}
              rightExtra={
                <>
                  {extras.forecast ? <ForecastBar today={today} days={days} onDays={setForecastDays} cutoffDays={cutoffDays} /> : null}
                  <ExtrasMenu extras={extras} onChange={setExtras} hideDemo={hideDemo} onHideDemo={(h) => { setHideDemo(h); setPicked(undefined) }} />
                </>
              }
              hubs={DEMO_HUBS}
              onClear={() => setPicked(null)}
              focusId={selected ? markerIdFor(selected, view) : ''}
              onSelect={(markerId) => {
                const ship = shipmentForMarker(ships, markerId)
                if (ship) pick(ship)
              }}
              inset={DOCK_INSET}
            />
          </Suspense>
          {selected ? <DetailPanel ship={selected} view={view} today={today} tab={tab} onTab={setTab} onConfirm={(s, c) => void confirm(s, c)} tall={tallDock} onTall={setTallDock} /> : <DetailEmpty tab={tab} onTab={setTab} />}
        </div>
      </div>

      {extras.chain ? <Chain stages={stages} counter={counter} /> : <Pipeline stages={stages} counter={counter} />}
    </div>
  )
}
