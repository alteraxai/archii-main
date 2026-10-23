import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { ackEvent, addOrderedEvent, cleanSessions, getSession, listEvents, putSessions } from './orders.ts'

const dir = mkdtempSync(path.join(tmpdir(), 'archii-orders-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const file = (name: string) => path.join(dir, name + '.json')

const session = (id: string) => ({
  id, quoteId: 'q-1', number: 'AS-2026-101', name: 'Dining Chair', brand: 'West Elm', quantity: 4,
  options: [{ label: 'Fabric', value: 'Dusty Blush' }, { label: 'Finish', value: 'Oak' }], quotedUsd: 399, regularUsd: 499, pricedOn: '2026-10-12', madeOn: '2026-10-10',
})

describe('order sessions for the extension', () => {
  it('keeps well-formed sessions and drops the rest', () => {
    const clean = cleanSessions([session('11111111-aaaa'), { id: 'short' }, { id: '../../etc/passwd-xx' }, null, 'x', { ...session('22222222-bbbb'), quantity: -3, options: [{ label: 'A', value: '' }, { label: 'B', value: 'ok' }] }])
    expect(clean.map((s) => s.id)).toEqual(['11111111-aaaa', '22222222-bbbb'])
    expect(clean[1]).toMatchObject({ quantity: 1, options: [{ label: 'B', value: 'ok' }] })
    expect(cleanSessions('nonsense')).toEqual([])
  })

  it('keeps the price, its date and the quote date, and drops badly formed ones', () => {
    const [ok] = cleanSessions([session('77777777-aaaa')])
    expect(ok).toMatchObject({ quotedUsd: 399, regularUsd: 499, pricedOn: '2026-10-12', madeOn: '2026-10-10' })
    const [bad] = cleanSessions([{ ...session('88888888-bbbb'), quotedUsd: -5, regularUsd: 'x', pricedOn: '12/10/2026', madeOn: 7 }])
    expect(bad).toMatchObject({ quotedUsd: undefined, regularUsd: undefined, pricedOn: undefined, madeOn: undefined })
  })

  it('keeps a small picture, and drops anything that is not a small image data URL', () => {
    const tiny = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
    expect(cleanSessions([{ ...session('99999999-aaaa'), thumb: tiny }])[0].thumb).toBe(tiny)
    expect(cleanSessions([{ ...session('99999999-bbbb'), thumb: 'https://evil.example/x.jpg' }])[0].thumb).toBeUndefined()
    expect(cleanSessions([{ ...session('99999999-cccc'), thumb: 'data:text/html;base64,PHNjcmlwdD4=' }])[0].thumb).toBeUndefined()
    expect(cleanSessions([{ ...session('99999999-dddd'), thumb: 'data:image/jpeg;base64,' + 'A'.repeat(70000) }])[0].thumb).toBeUndefined()
  })

  it('stores a session and gives it back by its id; a new one with the same id replaces it', () => {
    const f = file('sessions')
    expect(putSessions([session('33333333-cccc')], f)).toBe(1)
    expect(getSession('33333333-cccc', f)).toMatchObject({ name: 'Dining Chair', quantity: 4 })
    putSessions([{ ...session('33333333-cccc'), quantity: 6 }], f)
    expect(getSession('33333333-cccc', f)?.quantity).toBe(6)
    expect(getSession('44444444-dddd', f)).toBeUndefined()
  })
})

describe('"I ordered it" from the shop page', () => {
  it('is queued for the app, only for known items, and goes away once acknowledged', () => {
    const f = file('events')
    putSessions([session('55555555-eeee')], f)
    expect(addOrderedEvent('66666666-ffff', 'X', f)).toBeUndefined() // unknown item
    const ev = addOrderedEvent('55555555-eeee', '  WE-48213  ', f)
    expect(ev).toMatchObject({ id: '55555555-eeee', orderNo: 'WE-48213' })
    expect(listEvents(f)).toHaveLength(1)
    expect(ackEvent('nope', f)).toBe(false)
    expect(ackEvent(ev!.eventId, f)).toBe(true)
    expect(listEvents(f)).toEqual([])
  })
})
