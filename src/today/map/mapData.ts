/** The map shapes (land, lakes, borders, roads, cities, routes) for the three views, drawn on a 1000-wide canvas. */
export type Point = readonly number[]

export interface Label { n: string; p: Point }

export interface UsMap {
  W: number
  H: number
  land: string
  lakes: string
  states: string
  borders: string
  roads: string
  /** Faint minor roads and town dots (the dots are zero-length segments drawn with round caps). */
  minor: string
  towns: string
  cities: Label[]
  shields: Label[]
  routes: Record<'memphis' | 'naperville' | 'baltimore', Point[]>
  hubs: Record<'portland' | 'memphis' | 'naperville' | 'baltimore', Point>
}

export interface WorldMap {
  W: number
  H: number
  land: string
  lakes: string
  borders: string
}

export interface ThMap {
  W: number
  H: number
  land: string
  lakes: string
  borders: string
  roads: string
  regions: Label[]
  cities: Label[]
  shields: Label[]
  routes: Record<'approach' | 'delivery' | 'huahin', Point[]>
  hubs: Record<'port' | 'bangkok' | 'thonglor' | 'huahin', Point>
}

export interface MapData { us: UsMap; world: WorldMap; th: ThMap }

let cached: Promise<MapData> | undefined

/**
 * Loads the map shapes once, on first use. They are about 110 KB, so they are fetched only when the live map is
 * shown. archii-map.json is built by design/map/geo2.js from public Natural Earth and US Census data.
 */
export function loadMapData(): Promise<MapData> {
  cached ??= import('./archii-map.json').then((m) => m.default)
  return cached
}
