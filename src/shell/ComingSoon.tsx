import { Icon } from './Icon'
import type { RouteDef } from './routes'

/** Placeholder for pages that are not built yet. Says so plainly and shows no made-up data. */
export function ComingSoon({ page }: { page: RouteDef }) {
  return (
    <section className="sh-soon">
      <span className="sh-soon-icon"><Icon name={page.icon} size={28} /></span>
      <h2>{page.label}</h2>
      <p>{page.blurb}</p>
      <p className="sh-soon-note">Not built yet. Quotes works today.</p>
    </section>
  )
}
