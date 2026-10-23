/**
 * DEMO DATA. Invented orders used to build and judge the Today page before any real shipment exists.
 * Vendor order numbers contain "DEMO". Nothing here comes from a real vendor, carrier or customer.
 * Replace with real data (Gmail, carriers, forwarder emails) later; the screens only read the shapes in domain/tracking.ts.
 */
import type { ContainerRecord, TrackingAlert, VendorOrder } from '../domain/tracking'

/** The pretend "today" and container dates, so the demo does not drift. */
export const DEMO_TODAY = '2026-10-23'
export const DEMO_CUTOFF = '2026-11-14'

export const DEMO_ORDERS: VendorOrder[] = [
  {
    id: 'ARC-00101', vendor: 'West Elm', vendorOrderNo: 'WE-DEMO-48213', project: 'Bangkok Living Room', quote: 'AS-2026-101', dateText: 'Oct 2', date: '2026-10-02',
    lines: [
      { name: 'Dining Chair', picture: 'chair', options: 'Oak · Velvet, Dusty Blush', qty: 4, shipped: 4, delivered: 0, received: 0, etaText: 'Oct 27', etaDate: '2026-10-27', etaTone: 'transit' },
      { name: 'Dining Table', picture: 'table', options: '72" · Walnut', qty: 1, shipped: 0, delivered: 0, received: 0, backordered: 1, problemStage: 0, problemCount: 1, flag: 'Backordered', etaText: 'Nov 18', etaDate: '2026-11-18', etaTone: 'high' },
      { name: 'Pendant Light', picture: 'pendant', options: 'Large · Antique Brass', qty: 2, shipped: 2, delivered: 2, received: 2, etaText: 'Oct 16', receivedDate: '2026-10-16' },
    ],
    packages: [
      { picture: 'chair', carrier: 'UPS', tracking: '1Z-DEMO-0001', contents: 'Dining Chair ×2', state: 'transit', dateText: 'Oct 27', etaDate: '2026-10-27', mapId: 'v1', progress: 0.55 },
      { picture: 'chair', carrier: 'UPS', tracking: '1Z-DEMO-0002', contents: 'Dining Chair ×2', state: 'transit', dateText: 'Oct 28', etaDate: '2026-10-28', mapId: 'v1', progress: 0.55 },
      { picture: 'pendant', carrier: 'UPS', tracking: '1Z-DEMO-0003', contents: 'Pendant Light ×2', state: 'received', dateText: 'Oct 16' },
    ],
    events: [
      { date: 'Oct 21', source: 'mail', text: 'Table backordered: Nov 2 → Nov 18' },
      { date: 'Oct 20', source: 'mail', text: '2 boxes shipped (UPS)' },
      { date: 'Oct 17', source: 'warehouse', text: 'Pendants received, good' },
      { date: 'Oct 2', source: 'mail', text: 'Order confirmed' },
    ],
  },
  {
    id: 'ARC-00102', vendor: 'Pottery Barn', vendorOrderNo: 'PB-DEMO-77301', project: 'Sukhumvit Residence', quote: 'AS-2026-102', dateText: 'Sep 28', date: '2026-09-28',
    lines: [
      { name: 'Sofa', picture: 'sofa', options: '3-seat · Linen, Oatmeal', qty: 1, shipped: 1, delivered: 0, received: 0, etaText: 'Oct 30', etaDate: '2026-10-30', etaTone: 'transit' },
      { name: 'Wool Rug', picture: 'rug', options: '9′ × 12′ · Ivory', qty: 1, shipped: 1, delivered: 1, received: 0, problemStage: 2, problemCount: 1, flag: 'Not confirmed', etaText: 'Oct 16', etaDate: '2026-10-16', etaTone: 'high' },
    ],
    packages: [
      { picture: 'sofa', carrier: 'White-glove', tracking: 'no tracking', contents: 'Sofa', state: 'scheduled', dateText: 'Oct 30', etaDate: '2026-10-30', mapId: 'v2', progress: 0.22 },
      { picture: 'rug', carrier: 'FedEx', tracking: 'DEMO-7781-0002', contents: 'Wool Rug', state: 'delivered', dateText: 'Oct 16', mapId: 'v6', progress: 1 },
    ],
    events: [
      { date: 'Oct 23', source: 'bolt', text: 'Rug: 7 days, no forwarder confirmation' },
      { date: 'Oct 19', source: 'mail', text: 'Sofa delivery booked Oct 30' },
      { date: 'Oct 16', source: 'truck', text: 'Rug delivered (FedEx)' },
      { date: 'Sep 28', source: 'mail', text: 'Order confirmed' },
    ],
  },
  {
    id: 'ARC-00103', vendor: 'RH', vendorOrderNo: 'RH-DEMO-55102', project: 'Sukhumvit Residence', quote: 'AS-2026-102', dateText: 'Sep 20', date: '2026-09-20',
    lines: [
      { name: 'Modular Sofa', picture: 'sofa2', options: '3-piece · Belgian Linen, Fog', qty: 1, shipped: 0, delivered: 0, received: 0, flag: 'Special order, after cutoff', etaText: 'Jan 12', etaDate: '2027-01-12', etaTone: 'high' },
      { name: 'Coffee Table', picture: 'coffee', options: 'Weathered Oak', qty: 1, shipped: 0, delivered: 0, received: 0, cancelled: true, problemStage: 0, problemCount: 1, flag: 'Cancelled', etaText: '—' },
    ],
    packages: [],
    events: [
      { date: 'Oct 22', source: 'mail', text: 'Coffee table cancelled' },
      { date: 'Sep 20', source: 'mail', text: 'Order confirmed' },
    ],
  },
  {
    id: 'ARC-00104', vendor: 'Crate & Barrel', vendorOrderNo: 'CB-DEMO-22917', project: 'Hua Hin Villa', quote: 'AS-2026-103', dateText: 'Oct 5', date: '2026-10-05',
    lines: [
      { name: 'Bed, King', picture: 'bed', options: 'Natural Oak · 2 boxes', qty: 1, shipped: 1, delivered: 0, received: 0, problemStage: 1, problemCount: 1, flag: 'Book delivery', etaText: 'Not booked' },
      { name: 'Nightstand', picture: 'nightstand', options: 'Natural Oak', qty: 2, shipped: 2, delivered: 0, received: 0, etaText: 'Oct 26', etaDate: '2026-10-26', etaTone: 'transit' },
    ],
    packages: [
      { picture: 'bed', carrier: 'LTL freight', tracking: 'PRO DEMO-4410-A', contents: 'Bed · headboard', state: 'appt', dateText: 'Not booked', mapId: 'v4', progress: 0 },
      { picture: 'bed', carrier: 'LTL freight', tracking: 'PRO DEMO-4410-B', contents: 'Bed · frame', state: 'appt', dateText: 'Not booked', mapId: 'v4', progress: 0 },
      { picture: 'nightstand', carrier: 'FedEx', tracking: 'DEMO-5521-0003', contents: 'Nightstand ×2', state: 'transit', dateText: 'Oct 26', etaDate: '2026-10-26', mapId: 'v3', progress: 0.7 },
    ],
    events: [
      { date: 'Oct 22', source: 'mail', text: 'Carrier: book bed delivery' },
      { date: 'Oct 18', source: 'mail', text: 'Bed + nightstands shipped' },
      { date: 'Oct 5', source: 'mail', text: 'Order confirmed' },
    ],
  },
  {
    id: 'ARC-00105', vendor: 'CB2', vendorOrderNo: 'CB2-DEMO-90114', project: 'Bangkok Living Room', quote: 'AS-2026-101', dateText: 'Oct 22', date: '2026-10-22',
    lines: [{ name: 'Side Table', picture: 'sidetable', options: 'Round 18″ · Marble', qty: 2, shipped: 0, delivered: 0, received: 0, etaText: 'Nov 5', etaDate: '2026-11-05', etaTone: 'transit' }],
    packages: [],
    events: [{ date: 'Oct 22', source: 'mail', text: 'Order found in Gmail' }],
  },
  {
    id: 'ARC-00106', vendor: 'Rejuvenation', vendorOrderNo: 'RJ-DEMO-33840', project: 'Sukhumvit Residence', quote: 'AS-2026-102', dateText: 'Oct 1', date: '2026-10-01',
    lines: [
      { name: 'Wall Sconce', picture: 'sconce', options: 'Aged Brass · Opal Glass', qty: 6, shipped: 4, delivered: 4, received: 4, backordered: 2, problemStage: 0, problemCount: 2, flag: '2 backordered', etaText: 'Dec 1 (last 2)', etaDate: '2026-12-01', receivedDate: '2026-10-20', etaTone: 'high' },
    ],
    packages: [{ picture: 'sconce', carrier: 'USPS', tracking: 'DEMO-9400-0001', contents: 'Wall Sconce ×4', state: 'received', dateText: 'Oct 20' }],
    events: [
      { date: 'Oct 20', source: 'warehouse', text: '4 sconces received, good' },
      { date: 'Oct 14', source: 'mail', text: '4 of 6 shipped, 2 → Dec 1' },
      { date: 'Oct 1', source: 'mail', text: 'Order confirmed' },
    ],
  },
  {
    id: 'ARC-00107', vendor: 'Williams-Sonoma', vendorOrderNo: 'WS-DEMO-12077', project: 'Hua Hin Villa', quote: 'AS-2026-103', dateText: 'Sep 30', date: '2026-09-30',
    lines: [{ name: 'Cookware Set', picture: 'cookware', options: '10-piece · Stainless', qty: 1, shipped: 1, delivered: 0, received: 0, problemStage: 1, problemCount: 1, flag: 'No movement', etaText: 'Unknown' }],
    packages: [{ picture: 'cookware', carrier: 'UPS', tracking: '1Z-DEMO-0077', contents: 'Cookware Set', state: 'label', dateText: 'Oct 8', mapId: 'v5', progress: 0 }],
    events: [
      { date: 'Oct 23', source: 'bolt', text: 'No tracking update for 15 days' },
      { date: 'Oct 8', source: 'mail', text: 'Shipped, UPS label created' },
      { date: 'Sep 30', source: 'mail', text: 'Order confirmed' },
    ],
  },
]

export const DEMO_CONTAINERS: ContainerRecord[] = [
  {
    id: 'TH-C00', status: 'At sea', chip: 'transit', tone: 'ok', progress: 0.56, etaText: 'Nov 5', etaDate: '2026-11-05', mapId: 'w1', mapThId: 't1',
    what: 'Earlier shipment (demo)', carrier: 'Ocean freight', service: '40 ft container · Portland → Laem Chabang',
    project: 'Thonglor Condo (demo)', quote: 'AS-2026-0xx', items: [{ picture: 'container', name: '24 pieces' }],
    stops: [
      { name: 'Loaded in Portland', sub: '24 pieces · sealed', date: 'Oct 7', state: 'done' },
      { name: 'Sailed from Portland', sub: 'Ocean freight · 40 ft container', date: 'Oct 9', state: 'done' },
      { name: 'Arrives Laem Chabang', sub: 'ETA · 13 days from today', date: 'Nov 5', state: 'now' },
      { name: 'Customs cleared', sub: 'Thai customs, Laem Chabang', date: '—', state: 'todo' },
      { name: 'Delivered to customer', sub: 'Thonglor Condo (demo)', date: '—', state: 'todo' },
    ],
    events: [
      { date: 'Oct 9', text: 'Sailed from Portland', sourceLabel: 'Forwarder', icon: 'ship' },
      { date: 'Oct 7', text: 'Loaded and sealed', sourceLabel: 'Forwarder', icon: 'container' },
    ],
  },
  {
    id: 'TH-C01', status: 'Loading', chip: 'medium', tone: 'me', progress: 0, etaText: 'Dec 20', etaDate: '2026-12-20', sailDate: '2026-11-21', mapId: 'w2',
    what: '6 of 18 pieces in', carrier: 'Ocean freight', service: '40 ft container · cutoff Nov 14 · sails Nov 21',
    project: 'Bangkok Living Room + Sukhumvit Residence', quote: 'AS-2026-101/102',
    items: [{ picture: 'pendant', name: 'Pendant Light ×2' }, { picture: 'sconce', name: 'Wall Sconce ×4' }],
    stops: [
      { name: 'Loading in Portland', sub: '6 of 18 pieces in · 4 may miss the cutoff', date: 'Nov 14', state: 'check' },
      { name: 'Sails from Portland', sub: 'Planned', date: 'Nov 21', state: 'todo' },
      { name: 'Arrives Laem Chabang', sub: 'Planned', date: 'Dec 20', state: 'todo' },
      { name: 'Customs cleared', sub: 'Thai customs, Laem Chabang', date: '—', state: 'todo' },
      { name: 'Delivered to customers', sub: 'Bangkok Living Room · Sukhumvit Residence', date: '—', state: 'todo' },
    ],
    note: '4 items may miss the Nov 14 cutoff',
    events: [
      { date: 'Oct 20', text: '4 sconces added', sourceLabel: 'Forwarder', icon: 'warehouse' },
      { date: 'Oct 17', text: '2 pendants added', sourceLabel: 'Forwarder', icon: 'warehouse' },
    ],
  },
]

export const DEMO_ALERTS: TrackingAlert[] = [
  { id: 'A1', severity: 'high', label: 'Backordered', orderId: 'ARC-00101', item: 'Dining Table', detail: 'West Elm moved the date: Nov 2 → Nov 18.', impact: 'Misses container TH-C01 (cutoff Nov 14).', action: 'Ask for an earlier date or move to the next container.', evidence: 'West Elm email, Oct 21' },
  { id: 'A2', severity: 'high', label: 'Cancelled', orderId: 'ARC-00103', item: 'Coffee Table', detail: 'RH cancelled 1 of 1. Refund not stated.', impact: 'In customer quote AS-2026-102.', action: 'Tell the customer, pick a replacement.', evidence: 'RH email, Oct 22' },
  { id: 'A3', severity: 'high', label: 'Not confirmed', orderId: 'ARC-00102', item: 'Wool Rug', detail: 'FedEx says delivered Oct 16; the forwarder has not confirmed (limit 5 days).', impact: 'Could be lost or misdelivered.', action: 'Email the forwarder with the tracking number.', evidence: 'FedEx tracking, Oct 16' },
  { id: 'A4', severity: 'medium', label: 'No movement', orderId: 'ARC-00107', item: 'Cookware Set', detail: 'Only "Label created", last scan Oct 8.', impact: 'May not have left the vendor.', action: 'Ask Williams-Sonoma if it shipped.', evidence: 'UPS tracking, Oct 8' },
  { id: 'A5', severity: 'medium', label: 'Partial', orderId: 'ARC-00106', item: 'Wall Sconce', detail: '4 of 6 received, 2 backordered to Dec 1.', impact: 'The last 2 miss the Nov 14 cutoff.', action: 'Wait, or send 4 now and 2 later.', evidence: 'Rejuvenation email, Oct 14' },
  { id: 'A6', severity: 'medium', label: 'Book delivery', orderId: 'ARC-00104', item: 'Bed, King', detail: 'The freight carrier needs a delivery appointment.', impact: 'Nothing moves until it is booked.', action: 'Agree a time with the forwarder.', evidence: 'Crate & Barrel email, Oct 22' },
  { id: 'A7', severity: 'info', label: 'New order', orderId: 'ARC-00105', item: 'Side Table ×2', detail: 'Order confirmation read automatically from Gmail.', impact: '', action: 'Check the project link.', evidence: 'CB2 email, Oct 22' },
  { id: 'A8', severity: 'info', label: 'Received', orderId: 'ARC-00106', item: 'Wall Sconce ×4', detail: 'The forwarder confirmed 4 pieces in good condition.', impact: '', action: '', evidence: 'Forwarder email, Oct 20' },
]
