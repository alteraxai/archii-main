import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEMO_ALERTS, DEMO_CONTAINERS, DEMO_CUTOFF, DEMO_ORDERS, DEMO_TODAY } from '../demo/demoTracking'
import { DetailEmpty, DetailPanel, type DetailTab } from './DetailPanel'
import { Pipeline } from './Pipeline'
import { SummaryTiles } from './SummaryTiles'
import { TrackingList } from './TrackingList'
import { TodayPage } from './TodayPage'
import { buildShipments, cardOf, filterShipments, groupCards, inView, markerIdFor, pipeline, shipmentForMarker, summaryTiles, type MapView, type ShipFilter } from './logic'
import { DEMO_HUBS, DEMO_MARKERS } from '../demo/demoMap'
import { MapScene } from './map/MapScene'
import mapData from './map/archii-map.json'

const ships = buildShipments(DEMO_ORDERS, DEMO_CONTAINERS)
const VIEWS: MapView[] = ['us', 'world', 'th']
const TABS: DetailTab[] = ['overview', 'timeline', 'docs']
const FILTERS: ShipFilter[] = ['all', 'problem', 'moving', 'arrived']

describe('Today page renders without errors', () => {
  it('renders the whole page with its first selection', () => {
    const html = renderToString(<TodayPage />)
    expect(html).toContain('Tracking list')
    expect(html).toContain('Where everything is')
    expect(html).toContain('ARC-00102-P02') // the first problem is selected by default
    expect(html).toContain('AS-2026-103')
  })

  it('renders the summary tiles and the status bar', () => {
    const tiles = renderToString(<SummaryTiles tiles={summaryTiles(DEMO_ORDERS, DEMO_ALERTS, DEMO_TODAY, DEMO_CUTOFF)} />)
    expect(tiles).toContain('22 days')
    expect(renderToString(<Pipeline stages={pipeline(DEMO_ORDERS)} />)).toContain('Backordered')
  })

  it('renders the detail panel for every shipment, view and tab', () => {
    for (const view of VIEWS) {
      for (const ship of ships.filter((s) => inView(s, view))) {
        for (const tab of TABS) {
          const html = renderToString(<DetailPanel ship={ship} view={view} today={DEMO_TODAY} tab={tab} onTab={() => undefined} />)
          expect(html).toContain(ship.id)
        }
      }
    }
  })

  it('renders the list for every view and filter, including empty results', () => {
    for (const view of VIEWS) {
      for (const filter of FILTERS) {
        for (const query of ['', 'zzz-nothing']) {
          const cards = filterShipments(ships, view, filter, query).map((s) => cardOf(s, view, DEMO_TODAY))
          const html = renderToString(
            <TrackingList
              groups={groupCards(cards, view)} total={cards.length} unit="items" counts={{ all: 0, problem: 0, moving: 0, arrived: 0 }}
              filter={filter} onFilter={() => undefined} query={query} onQuery={() => undefined} collapsed={{}} onToggle={() => undefined}
              selectedId={null} onPick={() => undefined} onClear={() => undefined} usNote={null}
            />,
          )
          expect(html).toContain('Tracking list')
        }
      }
    }
  })

  it('draws the map for every view, with and without a selected marker', () => {
    for (const view of VIEWS) {
      const own = DEMO_MARKERS.filter((m) => m.view === view)
      for (const focusId of ['', own[0].id]) {
        const html = renderToString(
          <MapScene data={mapData} view={view} onView={() => undefined} markers={DEMO_MARKERS} hubs={DEMO_HUBS} focusId={focusId} onSelect={() => undefined} onClear={() => undefined} inset={384} />,
        )
        expect(html).toContain('lm-stage')
        expect(html).toContain(`lm-veh`)
        expect(html.includes('lm-tip')).toBe(focusId !== '')
        // the buttons offer the two views you are not in
        expect(html).not.toContain(`>${{ us: 'USA', world: 'World', th: 'Thailand' }[view]}</button>`)
      }
    }
  })

  it('names the hubs and shows the selected marker in the tooltip', () => {
    const us = renderToString(<MapScene data={mapData} view="us" onView={() => undefined} markers={DEMO_MARKERS} hubs={DEMO_HUBS} focusId="v6" onSelect={() => undefined} onClear={() => undefined} inset={0} />)
    expect(us).toContain('Portland forwarder')
    expect(us).toContain('Delivered, not confirmed')
    expect(us).toContain('Pottery Barn · Wool Rug')
    const th = renderToString(<MapScene data={mapData} view="th" onView={() => undefined} markers={DEMO_MARKERS} hubs={DEMO_HUBS} focusId="" onSelect={() => undefined} onClear={() => undefined} inset={0} />)
    expect(th).toContain('Laem Chabang port')
    expect(th).toContain('Hua Hin')
  })

  it('links every marker to a shipment and back', () => {
    for (const m of DEMO_MARKERS) {
      const ship = shipmentForMarker(ships, m.id)
      expect(ship, `marker ${m.id}`).toBeDefined()
      if (ship) expect(markerIdFor(ship, m.view)).toBe(m.id)
    }
  })

  it('hides the cards of a folded group but keeps its header', () => {
    const cards = filterShipments(ships, 'us', 'all', '').map((s) => cardOf(s, 'us', DEMO_TODAY))
    const html = renderToString(
      <TrackingList
        groups={groupCards(cards, 'us')} total={cards.length} unit="packages" counts={{ all: 10, problem: 4, moving: 4, arrived: 2 }}
        filter="all" onFilter={() => undefined} query="" onQuery={() => undefined} collapsed={{ 'AS-2026-103': true }} onToggle={() => undefined}
        selectedId={null} onPick={() => undefined} onClear={() => undefined} usNote={null}
      />,
    )
    expect(html).toContain('AS-2026-103')
    expect(html).not.toContain('ARC-00104-P01')
    expect(html).toContain('ARC-00102-P02')
  })
})

describe('nothing selected', () => {
  it('keeps the detail panel and its tabs, with a short note instead of information', () => {
    const html = renderToString(<DetailEmpty tab="overview" onTab={() => undefined} />)
    expect(html).toContain('detail-dock')
    expect(html).toContain('Overview')
    expect(html).toContain('Nothing selected')
  })
})
