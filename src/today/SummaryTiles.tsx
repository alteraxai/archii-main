import { Icon } from '../shell/Icon'
import type { Tile } from './logic'

const TONE_CLASS: Record<Tile['tone'], string> = { high: 'k-high', transit: 'k-transit', gold: 'k-gold', ok: 'k-ok' }

export function SummaryTiles({ tiles }: { tiles: Tile[] }) {
  return (
    <div className="tiles">
      {tiles.map((t) => (
        <div key={t.label} className="card tile">
          <span className={TONE_CLASS[t.tone]}><Icon name={t.icon} size={22} /></span>
          <span className="tile-text">
            <span className="blk small strong">{t.label}</span>
            <span className="blk muted tiny">{t.sub}</span>
          </span>
          <span className="tile-value num">{t.value}</span>
        </div>
      ))}
    </div>
  )
}
