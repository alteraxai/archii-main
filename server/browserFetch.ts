import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { assertPublicUrl, BROWSER_USER_AGENT, FetchError } from './safeFetch.ts'

/**
 * Fallback for shops that refuse plain requests: load the page in a real, headless Chrome and read
 * the finished page. Needs Chrome or Edge installed (or CHROME_PATH). Works for some shops only;
 * others still detect and block automated browsers.
 *
 * Limits for production: Chrome follows redirects and loads resources on its own, so this must run
 * in an isolated, network-restricted service before any team deployment.
 */

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

export function findBrowser(): string | undefined {
  return CANDIDATES.find((p): p is string => !!p && existsSync(p))
}

export async function fetchWithBrowser(rawUrl: string, timeoutMs = 45_000): Promise<string> {
  const exe = findBrowser()
  if (!exe) throw new FetchError('No Chrome or Edge was found to open this page.')
  const url = await assertPublicUrl(rawUrl)
  const profile = mkdtempSync(path.join(tmpdir(), 'archii-chrome-'))
  try {
    return await new Promise<string>((resolve, reject) => {
      const child = spawn(
        exe,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-first-run',
          // Headless Chrome announces itself by default, which many shops block. Look like a normal Chrome.
          `--user-agent=${BROWSER_USER_AGENT}`,
          '--disable-blink-features=AutomationControlled',
          `--user-data-dir=${profile}`,
          '--virtual-time-budget=12000',
          '--dump-dom',
          url.toString(),
        ],
        { stdio: ['ignore', 'pipe', 'ignore'] },
      )
      const chunks: Buffer[] = []
      let size = 0
      const timer = setTimeout(() => {
        child.kill()
        reject(new FetchError('The browser took too long to load the page.'))
      }, timeoutMs)
      child.stdout.on('data', (c: Buffer) => {
        size += c.length
        if (size > 8_000_000) child.kill()
        else chunks.push(c)
      })
      child.on('error', (e) => {
        clearTimeout(timer)
        reject(new FetchError(`Could not start the browser (${e.message}).`))
      })
      child.on('close', () => {
        clearTimeout(timer)
        resolve(Buffer.concat(chunks).toString('utf8'))
      })
    })
  } finally {
    try {
      rmSync(profile, { recursive: true, force: true })
    } catch {
      // The temp profile is cleaned up by the OS later if Chrome still holds a file.
    }
  }
}
