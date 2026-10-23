/**
 * DEMO DATA for the live map: invented marker positions and hub captions. Real positions will come from carrier
 * tracking (last scan) and the forwarder's emails; the map only reads the shapes in domain/tracking.ts.
 */
import type { HubLabels, MapMarker } from '../domain/tracking'

export const DEMO_MARKERS: MapMarker[] = [
  { id: 'v1', view: 'us', route: 'memphis', share: 0.55, tone: 'ok', icon: 'truck', status: 'In transit', when: 'ETA Oct 27', item: 'West Elm · Dining Chair ×4 (2 boxes)' },
  { id: 'v2', view: 'us', route: 'memphis', share: 0.22, tone: 'ok', icon: 'truck', status: 'Delivery booked', when: 'Oct 30', item: 'Pottery Barn · Sofa (white-glove)' },
  { id: 'v3', view: 'us', route: 'naperville', share: 0.7, tone: 'ok', icon: 'truck', status: 'In transit', when: 'ETA Oct 26', item: 'Crate & Barrel · Nightstand ×2' },
  { id: 'v4', view: 'us', route: 'naperville', share: 0, tone: 'me', icon: 'calendar', status: 'Waiting', when: 'book delivery', item: 'Crate & Barrel · Bed, King (2 boxes)', dx: -30, dy: -22 },
  { id: 'v5', view: 'us', route: 'memphis', share: 0, tone: 'me', icon: 'pause', status: 'No movement', when: 'since Oct 8', item: 'Williams-Sonoma · Cookware Set', dx: -30, dy: -22 },
  { id: 'v6', view: 'us', route: 'memphis', share: 1, tone: 'hi', icon: 'alert', status: 'Delivered, not confirmed', when: '7 days', item: 'Pottery Barn · Wool Rug', dx: 4, dy: 34 },
  { id: 'w1', view: 'world', share: 0.56, tone: 'ok', icon: 'ship', status: 'At sea', when: 'ETA Bangkok Nov 5', item: 'Container TH-C00 · earlier shipment (demo)' },
  { id: 'w2', view: 'world', share: 0, tone: 'me', icon: 'container', status: 'Loading', when: 'cutoff Nov 14 · sails Nov 21', item: 'Container TH-C01 · 6 of 18 pieces in', dx: -4, dy: 34 },
  { id: 't1', view: 'th', share: 0.3, tone: 'ok', icon: 'ship', status: 'On the way', when: 'arrives Laem Chabang Nov 5', item: 'Container TH-C00 · Thonglor Condo (demo)' },
]

export const DEMO_HUBS: HubLabels = {
  us: {
    portland: { name: 'Portland forwarder', sub: 'Main hub · 6 pieces in', big: true },
    memphis: { name: 'Memphis', sub: 'West Elm · Pottery Barn · Williams-Sonoma' },
    naperville: { name: 'Chicago area', sub: 'Crate & Barrel · CB2' },
    baltimore: { name: 'Baltimore', sub: 'RH · nothing shipped yet' },
  },
  world: {
    portland: { name: 'Portland', sub: 'Forwarder', big: true },
    bangkok: { name: 'Bangkok', sub: 'Laem Chabang port', big: true },
    memphis: {},
    naperville: {},
    baltimore: {},
  },
  th: {
    port: { name: 'Laem Chabang port', sub: 'Customs clearance', big: true },
    bangkok: { name: 'Bangkok', sub: '3 project sites', big: true, side: 'left' },
    thonglor: {},
    huahin: { name: 'Hua Hin', sub: 'Hua Hin Villa', big: true, side: 'left' },
  },
}
