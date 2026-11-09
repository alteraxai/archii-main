import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Automatic backups of the Money book. The book lives only in the browser, so after every change the page sends it here
 * and it is written next to the ARCHII-MAIN folder (outside git: it holds customer names):
 * "ARCHII money latest.json" always, plus one file per day ("ARCHII money 2026-11-08.json", the day's last save), the last 30 days kept.
 */
export const KEEP_DAYS = 30
const DAY_FILE = /^ARCHII money \d{4}-\d{2}-\d{2}\.json$/

/** Checks that `text` is a money file. Returns an error message, or undefined when it is fine. */
export function badMoneyFile(text: string): string | undefined {
  try {
    const data = JSON.parse(text) as { app?: unknown; book?: { entries?: unknown } }
    if (data.app !== 'archii-money' || !Array.isArray(data.book?.entries)) return 'Not an ARCHII money file.'
  } catch {
    return 'Not JSON.'
  }
  return undefined
}

/** Writes the backup and removes day files beyond the last KEEP_DAYS. Returns the day file's name. */
export function saveMoneyBackup(dir: string, text: string, now = new Date()): string {
  mkdirSync(dir, { recursive: true })
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const name = `ARCHII money ${day}.json`
  writeFileSync(path.join(dir, name), text)
  writeFileSync(path.join(dir, 'ARCHII money latest.json'), text)
  const days = readdirSync(dir).filter((f) => DAY_FILE.test(f)).sort()
  for (const old of days.slice(0, Math.max(0, days.length - KEEP_DAYS))) unlinkSync(path.join(dir, old))
  return name
}
