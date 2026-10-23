import { Icon } from '../shell/Icon'
import type { Tile } from './logic'

const TONE_CLASS: Record<Tile['tone'], string> = { high: 'k-high', transit: 'k-transit', gold: 'k-gold', ok: 'k-ok' }

export function SummaryTiles({ tiles }: { tiles: Tile[] }) {
  return (
    <div className="tiles">
      {tiles.map((t) => {
        const inside = (
          <>
            <span className={TONE_CLASS[t.tone]}><Icon name={t.icon} size={22} /></span>
            <span className="tile-text">
              <span className="blk small strong">{t.label}</span>
              <span className="blk muted tiny">{t.sub}</span>
            </span>
            <span className={'tile-value num' + (t.value === '0' ? ' tile-zero' : '')}>{t.value}</span>
          </>
        )
        return t.onClick ? (
          <button key={t.label} type="button" className={'card tile tile-btn' + (t.active ? ' tile-on' : '')} aria-pressed={t.active} onClick={t.onClick}>
            {inside}
          </button>
        ) : (
          <div key={t.label} className="card tile">{inside}</div>
        )
      })}
    </div>
  )
}
