import type { ReactNode } from 'react'
import type { PictureName, VehicleName } from '../domain/tracking'
import { Icon } from '../shell/Icon'

/** Simple line drawings of the furniture, standing in until real product photos come from the quotes. 48 x 48 grid. */
const PICTURES: Record<Exclude<PictureName, 'container'>, ReactNode> = {
  chair: (
    <>
      <path d="M15 6h18v18H15z" />
      <path d="M13 24h22v6H13z" />
      <path d="M15 30v12M33 30v12" />
    </>
  ),
  table: (
    <>
      <path d="M5 16h38v5H5z" />
      <path d="M9 21v21M39 21v21" />
      <path d="M9 30h30" />
    </>
  ),
  pendant: (
    <>
      <path d="M24 4v12" />
      <path d="M10 31a14 14 0 0 1 28 0z" />
      <path d="M20 35a4 4 0 0 0 8 0" />
    </>
  ),
  sofa: (
    <>
      <path d="M10 13h28a3 3 0 0 1 3 3v7H7v-7a3 3 0 0 1 3-3z" />
      <path d="M4 22a3 3 0 0 1 6 0v6h28v-6a3 3 0 0 1 6 0v11H4z" />
      <path d="M8 33v5M40 33v5" />
    </>
  ),
  sofa2: (
    <>
      <path d="M4 16h40v17H4z" />
      <path d="M4 25h40" />
      <path d="M17.5 16v17M30.5 16v17" />
      <path d="M8 33v5M40 33v5" />
    </>
  ),
  rug: (
    <>
      <rect x="9" y="9" width="30" height="30" rx="1" />
      <rect x="15" y="15" width="18" height="18" />
      <path d="M9 13H5M9 19H5M9 25H5M9 31H5M9 37H5M43 13h-4M43 19h-4M43 25h-4M43 31h-4M43 37h-4" />
    </>
  ),
  coffee: (
    <>
      <path d="M5 22h38v5H5z" />
      <path d="M10 27v11M38 27v11" />
      <path d="M10 33h28" />
    </>
  ),
  bed: (
    <>
      <path d="M6 10v30M42 22v18" />
      <path d="M6 22h36v9H6" />
      <path d="M6 36h36" />
      <rect x="10" y="16" width="10" height="6" rx="2" />
    </>
  ),
  nightstand: (
    <>
      <rect x="10" y="11" width="28" height="27" rx="1.5" />
      <path d="M10 24.5h28" />
      <path d="M21 18h6M21 31h6" />
      <path d="M13 38v4M35 38v4" />
    </>
  ),
  sidetable: (
    <>
      <ellipse cx="24" cy="13" rx="15" ry="4.5" />
      <path d="M24 17.5V36" />
      <path d="M24 36l-8 6M24 36l8 6" />
    </>
  ),
  sconce: (
    <>
      <path d="M10 8v32" />
      <path d="M10 28h14v-6" />
      <path d="M16 22h16l-3-12H19z" />
    </>
  ),
  cookware: (
    <>
      <path d="M9 21h28v11a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6z" />
      <path d="M37 25h7M4 25h5" />
      <path d="M15 21v-4h16v4" />
      <path d="M23 17v-3" />
    </>
  ),
}

/** A picture of an item, drawn in the current text colour. Fills the box it is placed in. */
export function Picture({ name }: { name: PictureName }) {
  if (name === 'container') return <Icon name="container" size="100%" />
  return (
    <svg width="100%" height="100%" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PICTURES[name]}
    </svg>
  )
}

const SURFACE = { fill: 'var(--surface, #ffffff)' }
const INK = { fill: 'var(--ink, #2a2723)' }

/** Delivery vehicles on a 160 x 80 grid. */
const VEHICLES: Record<VehicleName, ReactNode> = {
  truck: (
    <>
      <rect x="2" y="66" width="156" height="3" rx="1.5" fill="currentColor" opacity=".25" />
      <rect x="6" y="12" width="98" height="46" rx="3" fill="currentColor" opacity=".9" />
      <rect x="16" y="30" width="60" height="4" rx="2" style={SURFACE} opacity=".45" />
      <path d="M108 24h26l18 18v16h-44z" fill="currentColor" opacity=".7" />
      <path d="M114 29h18l12 13h-30z" style={SURFACE} opacity=".75" />
      <rect x="104" y="56" width="50" height="4" fill="currentColor" opacity=".9" />
      {[28, 50, 130].map((x) => (
        <g key={x}>
          <circle cx={x} cy="61" r="8" style={INK} />
          <circle cx={x} cy="61" r="3" style={SURFACE} />
        </g>
      ))}
    </>
  ),
  van: (
    <>
      <rect x="8" y="66" width="144" height="3" rx="1.5" fill="currentColor" opacity=".25" />
      <path d="M14 20a4 4 0 0 1 4-4h82v42H14z" fill="currentColor" opacity=".9" />
      <path d="M100 26h22l22 16v16h-44z" fill="currentColor" opacity=".7" />
      <path d="M106 31h14l15 11h-29z" style={SURFACE} opacity=".75" />
      <rect x="26" y="34" width="50" height="4" rx="2" style={SURFACE} opacity=".45" />
      {[38, 122].map((x) => (
        <g key={x}>
          <circle cx={x} cy="60" r="8" style={INK} />
          <circle cx={x} cy="60" r="3" style={SURFACE} />
        </g>
      ))}
    </>
  ),
  ship: (
    <>
      <path d="M2 70c10-3 20 3 30 0s20 3 30 0 20 3 30 0 20 3 30 0 20 3 28 0" fill="none" stroke="currentColor" strokeWidth="2" opacity=".35" />
      <path d="M6 48h150l-16 18H22z" fill="currentColor" opacity=".95" />
      <rect x="122" y="16" width="20" height="32" fill="currentColor" opacity=".7" />
      <rect x="126" y="21" width="12" height="5" style={SURFACE} opacity=".75" />
      {[
        [20, 36, 0.55], [37, 36, 0.8], [54, 36, 0.45], [71, 36, 0.7], [88, 36, 0.5], [105, 36, 0.8],
        [28, 24, 0.75], [45, 24, 0.45], [62, 24, 0.85], [79, 24, 0.55], [96, 24, 0.7],
      ].map(([x, y, o]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="15" height="12" fill="currentColor" opacity={o} />
      ))}
    </>
  ),
}

export function Vehicle({ name }: { name: VehicleName }) {
  return (
    <svg width="100%" height="100%" viewBox="0 0 160 80" aria-hidden="true">
      {VEHICLES[name]}
    </svg>
  )
}
