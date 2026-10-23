import { Icon } from '../shell/Icon'
import type { Leg } from './logic'

/**
 * A shipment's journey as labelled steps. Finished steps are filled, the current one is filled up to a dot,
 * the rest are dashed. A problem colours only the step where it happens.
 */
export function JourneyBar({ legs, columns, aria, big = false }: { legs: Leg[]; columns: 3 | 4; aria: string; big?: boolean }) {
  return (
    <span className={'legs' + (columns === 4 ? ' legs-4' : '') + (big ? ' legs-big' : '')} role="img" aria-label={aria}>
      {legs.map((leg) => (
        <span key={leg.label} className="blk">
          <span className={'leg-lab' + (leg.state === 'now' ? ' leg-now' : leg.state === 'done' ? ' leg-done' : '')}>
            <Icon name={leg.icon} size={big ? 14 : 12} />
            {leg.label}
          </span>
          <span className="leg-track">
            <span className={'leg-fill lf-' + leg.tone} style={{ width: leg.width }} />
            {leg.state === 'now' ? <span className={'leg-dot ld-' + leg.tone} style={{ left: leg.width }} /> : null}
          </span>
        </span>
      ))}
    </span>
  )
}
