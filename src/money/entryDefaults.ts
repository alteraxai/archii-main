import { todayIso, uid } from '../data/factory'
import type { IconName } from '../shell/Icon'
import type { EntryKind, MoneyEntry, Side, TransferPurpose } from './money'

export const KIND_ICON: Record<EntryKind, IconName> = {
  customer: 'receipt', transfer: 'arrow', purchase: 'box', shipping: 'ship', customs: 'shield', startup: 'bolt', other: 'pluscircle',
}

export const KINDS: EntryKind[] = ['customer', 'transfer', 'purchase', 'shipping', 'customs', 'startup', 'other']

/** Where each kind usually happens and whether money comes in, so a new entry starts the right way round. */
export const USUAL: Record<Exclude<EntryKind, 'transfer'>, { side: Side; in: boolean }> = {
  customer: { side: 'th', in: true },
  purchase: { side: 'us', in: false },
  shipping: { side: 'us', in: false },
  customs: { side: 'th', in: false },
  startup: { side: 'us', in: true },
  other: { side: 'us', in: true },
}

export function blankEntry(kind: EntryKind = 'customer'): MoneyEntry {
  const u = kind === 'transfer' ? { side: 'th' as Side } : USUAL[kind]
  return { id: uid(), date: todayIso(), kind, side: u.side, amount: 0, who: '', note: '', quotes: [], ...(kind === 'transfer' ? { thbSent: 0, usdReceived: 0, feeThb: 0, purpose: 'orders' as TransferPurpose } : {}) }
}
