/** A photo on the tracking card strip is 44 px square, 6 px apart (see .strip-tile in today.css). */
const THUMB = 44
const GAP = 6

/** How many photos fit across `width` px; when not all fit, the last place shows "+N" on its photo. */
export function stripFit(count: number, width: number): { shown: number; more: number } {
  const fit = Math.max(1, Math.floor((width + GAP) / (THUMB + GAP)))
  return count <= fit ? { shown: count, more: 0 } : { shown: fit, more: count - fit + 1 }
}
