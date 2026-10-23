import { useEffect, useState } from 'react'
import { MapScene, type MapSceneProps } from './MapScene'
import { loadMapData, type MapData } from './mapData'

/** Loads the map shapes the first time the map is shown, then draws it. */
export default function LiveMap(props: Omit<MapSceneProps, 'data'>) {
  const [data, setData] = useState<MapData | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    loadMapData().then(
      (d) => { if (alive) setData(d) },
      () => { if (alive) setFailed(true) },
    )
    return () => { alive = false }
  }, [])

  if (data) return <MapScene data={data} {...props} />
  return <div className="lm-wait">{failed ? 'The map could not be loaded.' : 'Loading map…'}</div>
}
