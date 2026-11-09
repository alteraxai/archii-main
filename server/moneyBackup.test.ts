import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { badMoneyFile, KEEP_DAYS, saveMoneyBackup } from './moneyBackup.ts'

let dir = ''
afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }) })

const file = JSON.stringify({ app: 'archii-money', version: 1, book: { entries: [] } })

describe('money backup', () => {
  it('accepts only money files', () => {
    expect(badMoneyFile(file)).toBeUndefined()
    expect(badMoneyFile('{"app":"archii-quote"}')).toBeTruthy()
    expect(badMoneyFile('nope')).toBeTruthy()
  })

  it('writes the latest file and one file per day, keeping the last 30 days', () => {
    dir = mkdtempSync(path.join(tmpdir(), 'money-backup-'))
    writeFileSync(path.join(dir, 'notes.txt'), 'not a backup')
    for (let d = 1; d <= KEEP_DAYS + 3; d++) saveMoneyBackup(dir, file, new Date(2026, 0, d, 12))
    const name = saveMoneyBackup(dir, file.replace('[]', '[1]'), new Date(2026, 1, 2, 9))
    expect(name).toBe('ARCHII money 2026-02-02.json')
    expect(readFileSync(path.join(dir, 'ARCHII money latest.json'), 'utf8')).toContain('[1]')
    const days = readdirSync(dir).filter((f) => /\d{4}-\d{2}-\d{2}/.test(f))
    expect(days).toHaveLength(KEEP_DAYS)
    // 33 days written (Jan 1 to Feb 2): the three oldest are gone
    expect(existsSync(path.join(dir, 'ARCHII money 2026-01-03.json'))).toBe(false)
    expect(existsSync(path.join(dir, 'ARCHII money 2026-01-04.json'))).toBe(true)
    expect(existsSync(path.join(dir, 'notes.txt'))).toBe(true)
  })
})
