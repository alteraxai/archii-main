/**
 * A picture of a shipment made from its items' photos. Square (`size` px): one photo fills it, several are tiled 2 x 2.
 * Wide (`wide`): fills its column at 16:10, up to 3 across and 2 down. "+N" sits on the last tile when there are more.
 */
export function PhotoCollage({ photos, size, wide = false, className = '' }: { photos: string[]; size?: number; wide?: boolean; className?: string }) {
  const max = wide ? 6 : 4
  const shown = photos.slice(0, max)
  const more = photos.length - shown.length
  const n = shown.length
  const cols = n === 1 ? 1 : wide ? (n === 4 ? 2 : Math.min(n, 3)) : 2
  const rows = Math.ceil(n / cols)
  const style = wide
    ? { width: '100%', aspectRatio: '16 / 10', gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }
    : { width: size, height: size, gridTemplateColumns: `repeat(${cols}, 1fr)` }
  return (
    <span className={'collage ' + className} style={style} aria-hidden="true">
      {shown.map((p, i) => (
        <span key={i} className={'collage-tile' + (!wide && n === 3 && i === 0 ? ' collage-tall' : '') + (wide && n === 5 && i === 0 ? ' collage-tall' : '')}>
          <img src={p} alt="" />
          {more > 0 && i === n - 1 ? <span className="collage-more">+{more}</span> : null}
        </span>
      ))}
    </span>
  )
}
