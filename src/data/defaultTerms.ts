import type { TermClause } from '../domain/types'

/** Standard terms, copied from the reference quotation. Editable per quote in the app. */
export const DEFAULT_TERMS: TermClause[] = [
  {
    id: 'order-finalization',
    title: 'Order Finalization',
    body: 'An order is considered finalized only when 1.) the Customer signs the official Quotation and Proforma Invoice; 2.) The required initial deposit clearance is verified by the Company’s bank.',
    bullets: [],
  },
  {
    id: 'manufacturer-specification',
    title: 'Manufacturer Specification',
    body: 'Minor variations in color, wood grain, leather texture, and fabric dye lots are natural characteristics of premium furniture and shall not be deemed as product defects or grounds for rejection.',
    bullets: [],
  },
  {
    id: 'payment-terms',
    title: 'Payment Terms',
    body: 'Initial Deposit of 50% of total order value is required to initiate the order with the manufacturer. The remaining 50% is due upon arrival of goods at the designated destination.',
    bullets: [],
  },
  {
    id: 'currency',
    title: 'Currency Fluctuation Protection',
    body: 'Quotations are provided in Thai Baht (THB) based on the prevailing United States Dollar (USD) exchange rate at the time of quotation. The Company reserves the right to adjust the final balance payment if the THB fluctuates against the USD by more than +/- 3% between the deposit date and the final invoicing date.',
    bullets: [],
  },
  {
    id: 'lead-time',
    title: 'Lead Time',
    body: 'Estimated lead times provided by the Company (typically 12 to 24 weeks) are approximations based on factory manufacturing queues, items availability, international ocean freight schedules, and Thai customs processing timelines.',
    bullets: [],
  },
  {
    id: 'liability',
    title: 'Exclusions from Liability',
    body: 'The company shall not be held financially liable or responsible for delays caused by: material shortages; ocean freight delays, port congestion, or carrier re-routing; Thai Customs Department inspections, tariff re-classifications, or regulatory delays.',
    bullets: [],
  },
  {
    id: 'site-access',
    title: 'Delivery Site Access',
    body: 'The customer must verify that all ordered items can successfully clear doorways, hallways, service elevators, stairwells, and tight corners. If a crane, specialized rigging, or window removal is required to move furniture into the property, all associated risks, logistical arrangements, and costs shall be borne exclusively by the Customer.',
    bullets: [],
  },
  {
    id: 'installation',
    title: 'Professional Installation Services',
    body: 'The company provides professional unboxing, assembly, placement, and structural anchoring (where applicable) by certified technicians.',
    bullets: [],
  },
  {
    id: 'structural',
    title: 'Structural and Wall Disclaimers',
    body: 'For items requiring wall-mounting or anchoring (such as heavy shelving units, headboards, or massive mirrors), the Customer must explicitly confirm the structural integrity of the walls.',
    bullets: [
      'The Company accepts no liability for damage to hidden utilities (water pipes, electrical wiring) if architectural schematics were not provided by the Customer prior to drilling.',
      'The Company will not perform structural modifications to the building or electrical wiring connections beyond standard furniture assembly.',
    ],
  },
  {
    id: 'inspection',
    title: 'On-site Inspection',
    body: 'Immediately upon completion of the installation, the Customer (or an authorized representative) must thoroughly inspect the furniture alongside the Company\'s installation supervisor.',
    bullets: [
      'Any visible damages, tears, scratches, or manufacturing discrepancies must be noted immediately on the Delivery & Installation Sign-off Sheet.',
      'Claims made after the installation team leaves the premises will be heavily evaluated and may not be covered under transit insurance policies.',
    ],
  },
  {
    id: 'warranty',
    title: 'Manufacturer Warranties',
    body: 'The Company will facilitate and manage warranty claims directly with the US manufacturer on behalf of the Customer according to the manufacturer’s specific warranty terms. International shipping costs for replacement parts or items may apply depending on the manufacturer\'s cross-border policy.',
    bullets: [],
  },
  {
    id: 'cancellation',
    title: 'Non-Cancellability and Forfeiture',
    body: 'Because all items are specifically procured, shipped across international borders for the Customer, orders cannot be cancelled, modified, or refunded once the order has been confirmed by the Manufacturer.',
    bullets: [
      'Failure by the Customer to pay the remaining 50% balance within thirty (30) days of the product arriving in Thailand will result in a daily storage fee of 500 THB per CBM.',
      'After sixty (60) days of non-payment, the Company reserves the right to terminate the contract, retain the 50% deposit, and liquidate the goods to recover logistics costs.',
    ],
  },
  {
    id: 'governing-law',
    title: 'Governing Law and Dispute Resolution',
    body: 'This agreement, its validity, performance, and enforcement shall be governed by, construed, and enforced in accordance with the laws of the Kingdom of Thailand. Any legal disputes arising directly from this contract shall be brought before the exclusive jurisdiction of the courts in Bangkok, Thailand.',
    bullets: [],
  },
]
