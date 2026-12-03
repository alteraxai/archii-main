import { describe, expect, it } from 'vitest'
import type { Quote } from '../domain/types'
import { parseQuotesBackup, planQuoteMerge } from './quotesBackup'

const q = (id: string, updatedAt: string) => ({ id, updatedAt }) as Quote

describe('quotes backup', () => {
  it('adds new quotes, updates older ones and keeps newer ones here', () => {
    const here = [q('a', '2026-11-01T00:00:00Z'), q('b', '2026-11-05T00:00:00Z')]
    const file = [q('a', '2026-11-03T00:00:00Z'), q('b', '2026-11-02T00:00:00Z'), q('c', '2026-10-01T00:00:00Z')]
    const plan = planQuoteMerge(here, file)
    expect(plan.write.map((x) => x.id)).toEqual(['a', 'c'])
    expect([plan.added, plan.updated, plan.kept]).toEqual([1, 1, 1])
  })

  it('reads a backup file and refuses other files', () => {
    const ok = parseQuotesBackup(JSON.stringify({ app: 'archii-quotes-backup', version: 1, savedAt: 'x', quotes: [] }))
    expect(ok.files).toEqual([])
    expect(() => parseQuotesBackup(JSON.stringify({ app: 'archii-money', book: {} }))).toThrow(/not an ARCHII quotes backup/)
  })
})
