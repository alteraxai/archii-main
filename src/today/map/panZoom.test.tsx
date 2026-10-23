import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEMO_HUBS, DEMO_MARKERS } from '../../demo/demoMap'
import { MapScene } from './MapScene'
import mapData from './archii-map.json'
import { centerOn, clampPanZoom, fitPanZoom, MAX_ZOOM, MIN_ZOOM, panBy, pinchFactor, transformOf, zoomAt } from './panZoom'

// a 1000 px wide frame, 600 px high, showing a map that is 2:1 (so 500 px high at zoom 1), with no panel
const frame = { w: 1000, h: 600 }
const AR = 2

describe('keeping the map in its frame', () => {
  it('lets a map that is smaller than the frame stay put at the top', () => {
    expect(clampPanZoom({ z: 1, tx: 120, ty: 40 }, frame, AR, 0)).toEqual({ z: 1, tx: 0, ty: 0 })
  })

  it('stops zoom at the limits', () => {
    expect(clampPanZoom({ z: 0.2, tx: 0, ty: 0 }, frame, AR, 0).z).toBe(MIN_ZOOM)
    expect(clampPanZoom({ z: 9, tx: 0, ty: 0 }, frame, AR, 0).z).toBe(MAX_ZOOM)
  })

  it('never shows empty space beside the zoomed map', () => {
    const at2 = clampPanZoom({ z: 2, tx: 500, ty: 500 }, frame, AR, 0)
    expect(at2.tx).toBe(0)
    expect(at2.ty).toBe(0)
    const far = clampPanZoom({ z: 2, tx: -5000, ty: -5000 }, frame, AR, 0)
    expect(far.tx).toBe(1000 - 2000) // right edge of the map at the right edge of the frame
    expect(far.ty).toBe(600 - 1000) // bottom edge at the bottom of the frame
  })

  it('stops the map bottom above the detail panel', () => {
    expect(clampPanZoom({ z: 2, tx: 0, ty: -5000 }, frame, AR, 200).ty).toBe(600 - 200 - 1000)
  })
})

describe('moving and zooming', () => {
  it('zooms around the point under the pointer', () => {
    const start = { z: 1, tx: 0, ty: 0 }
    const out = zoomAt(start, 2, 400, 200, frame, AR, 0)
    expect(out.z).toBe(2)
    // the map point that was under (400, 200) is still there: (400 - tx) / z = 400 / 1
    expect((400 - out.tx) / out.z).toBeCloseTo(400)
    expect((200 - out.ty) / out.z).toBeCloseTo(200)
  })

  it('keeps zoom inside its limits however far you scroll', () => {
    let pz = { z: 1, tx: 0, ty: 0 }
    for (let i = 0; i < 20; i++) pz = zoomAt(pz, 1.5, 500, 300, frame, AR, 0)
    expect(pz.z).toBe(MAX_ZOOM)
    for (let i = 0; i < 20; i++) pz = zoomAt(pz, 1 / 1.5, 500, 300, frame, AR, 0)
    expect(pz).toEqual({ z: 1, tx: 0, ty: 0 })
  })

  it('drags the map and stops at the edges', () => {
    const zoomed = { z: 2, tx: 0, ty: 0 }
    expect(panBy(zoomed, -300, -100, frame, AR, 0)).toEqual({ z: 2, tx: -300, ty: -100 })
    expect(panBy(zoomed, 300, 100, frame, AR, 0)).toEqual({ z: 2, tx: 0, ty: 0 })
  })

  it('turns a pinch into a zoom factor', () => {
    expect(pinchFactor(100, 150)).toBe(1.5)
    expect(pinchFactor(0, 150)).toBe(1)
  })
})

describe('centring', () => {
  it('puts a marker in the middle of the free part of the frame', () => {
    const at = centerOn({ x: 0.5, y: 0.5 }, 2, frame, AR, 200)
    // marker at (500, 250) * 2 = (1000, 500); free area centre (500, 200) -> shift (-500, -300)
    expect(at).toEqual({ z: 2, tx: -500, ty: -300 })
  })

  it('does not pan sideways when the whole width is showing', () => {
    expect(centerOn({ x: 0.9, y: 0.2 }, 1, frame, AR, 0).tx).toBe(0)
  })

  it('starts the fit view the way the fixed map always did (slide up so the focus is centred)', () => {
    const tall = { w: 1000, h: 400 } // map is 500 high at zoom 1, the frame only 400
    expect(fitPanZoom(tall, AR, 0, 0.5)).toEqual({ z: 1, tx: 0, ty: -50 })
    expect(fitPanZoom(tall, AR, 0, 0)).toEqual({ z: 1, tx: 0, ty: 0 })
    expect(fitPanZoom(tall, AR, 0, 1).ty).toBe(400 - 500)
  })

  it('writes the CSS transform', () => {
    expect(transformOf({ z: 1.5, tx: -20, ty: 7.25 })).toBe('translate(-20.0px, 7.3px) scale(1.5000)')
  })
})

describe('the map with pan and zoom', () => {
  const scene = (panZoom: boolean) =>
    renderToString(
      <MapScene data={mapData} view="us" onView={() => undefined} markers={DEMO_MARKERS} hubs={DEMO_HUBS} focusId="" onSelect={() => undefined} onClear={() => undefined} inset={0} panZoom={panZoom} />,
    )

  it('adds the buttons and the moving layer when on', () => {
    const html = scene(true)
    expect(html).toContain('Zoom in')
    expect(html).toContain('Zoom out')
    expect(html).toContain('Fit the whole map')
    expect(html).toContain('lm-pan')
    expect(html).toContain('lm-pz')
  })

  it('is the original fixed map when off', () => {
    const html = scene(false)
    expect(html).not.toContain('Zoom in')
    expect(html).not.toContain('lm-pz')
    expect(html).toContain('lm-pan-off')
  })
})
