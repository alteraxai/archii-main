/** A square picture of a shipment: one photo fills it; several are tiled 2 x 2, with "+N" on the last tile when there are more. */
export function PhotoCollage({ photos, size, className = '' }: { photos: string[]; size: number; className?: string }) {
  const shown = photos.slice(0, 4)
  const more = photos.length - shown.length
  const tiles = shown.length === 1 ? 1 : 2
  return (
    <span className={'collage ' + className} style={{ width: size, height: size, gridTemplateColumns: `repeat(${tiles}, 1fr)` }} aria-hidden="true">
      {shown.map((p, i) => (
        <span key={i} className={'collage-tile' + (shown.length === 3 && i === 0 ? ' collage-tall' : '')}>
          <img src={p} alt="" />
          {more > 0 && i === shown.length - 1 ? <span className="collage-more">+{more}</span> : null}
        </span>
      ))}
    </span>
  )
}
