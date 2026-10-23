import dns from 'node:dns'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'

/**
 * Fetching a URL that a user typed is a classic way to reach internal services (SSRF). This
 * module only allows public web addresses and checks the resolved IP at connection time, so a
 * hostname that later points at a private address is refused too.
 */

export class FetchError extends Error {}

/** The link itself is not allowed, so there is no point trying another way to open it. */
export class UrlRejectedError extends FetchError {}

export const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'

const BROWSER_HEADERS = {
  'User-Agent': BROWSER_USER_AGENT,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
}

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return (
      a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || a >= 224
    )
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase()
    if (lower === '::' || lower === '::1') return true
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    return mapped ? isPrivateAddress(mapped[1]) : false
  }
  return true
}

/** Throws unless the address is a public http(s) URL on a standard port. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new UrlRejectedError('That is not a valid web address.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UrlRejectedError('Only http and https links are allowed.')
  if (url.username || url.password) throw new UrlRejectedError('Links with a username or password are not allowed.')
  if (url.port && url.port !== '80' && url.port !== '443') throw new UrlRejectedError('Only standard web ports are allowed.')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new UrlRejectedError('That address is not a public website.')
  } else {
    let addresses: dns.LookupAddress[]
    try {
      addresses = await dns.promises.lookup(host, { all: true })
    } catch {
      throw new UrlRejectedError('Could not find that website.')
    }
    if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
      throw new UrlRejectedError('That address is not a public website.')
    }
  }
  return url
}

const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, options, (err, address, family) => {
    if (err) return callback(err, address as never, family as never)
    const list = Array.isArray(address) ? address : [{ address: address as string, family: family as number }]
    if (list.some((a) => isPrivateAddress(a.address))) {
      return callback(new FetchError('That address is not a public website.'), '' as never, 0 as never)
    }
    return callback(null, address as never, family as never)
  })
}

interface RawResponse {
  status: number
  headers: http.IncomingHttpHeaders
  body: Buffer
}

function request(url: URL, headers: Record<string, string>, maxBytes: number, timeoutMs: number): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'https:' ? https : http
    const req = lib.request(url, { method: 'GET', headers, lookup: guardedLookup, timeout: timeoutMs }, (res) => {
      const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase()
      const stream =
        encoding === 'gzip' ? res.pipe(zlib.createGunzip())
        : encoding === 'br' ? res.pipe(zlib.createBrotliDecompress())
        : encoding === 'deflate' ? res.pipe(zlib.createInflate())
        : res
      const chunks: Buffer[] = []
      let size = 0
      stream.on('data', (c: Buffer) => {
        size += c.length
        if (size > maxBytes) {
          req.destroy(new FetchError('The page is too large.'))
          return
        }
        chunks.push(c)
      })
      stream.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }))
      stream.on('error', reject)
    })
    req.on('timeout', () => req.destroy(new FetchError('The website took too long to answer.')))
    req.on('error', reject)
    req.end()
  })
}

/** GET with manual redirects (each hop re-checked), size and time limits. */
export async function safeGet(
  rawUrl: string,
  opts: { maxBytes?: number; timeoutMs?: number; accept?: string; referer?: string } = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer; finalUrl: string }> {
  const maxBytes = opts.maxBytes ?? 4_000_000
  const timeoutMs = opts.timeoutMs ?? 20_000
  let url = await assertPublicUrl(rawUrl)
  for (let hop = 0; hop < 5; hop++) {
    const headers: Record<string, string> = { ...BROWSER_HEADERS }
    if (opts.accept) headers.Accept = opts.accept
    if (opts.referer) headers.Referer = opts.referer
    let res: RawResponse
    try {
      res = await request(url, headers, maxBytes, timeoutMs)
    } catch (e) {
      if (e instanceof FetchError) throw e
      throw new FetchError(e instanceof Error ? `Could not reach the website (${e.message}).` : 'Could not reach the website.')
    }
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      url = await assertPublicUrl(new URL(String(res.headers.location), url).toString())
      continue
    }
    return { ...res, finalUrl: url.toString() }
  }
  throw new FetchError('The link redirects too many times.')
}

/** Resolves a hostname and returns one public address to connect to (all addresses must be public). */
async function pickPublicAddress(url: URL): Promise<string | undefined> {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (net.isIP(host)) return host
  const all = await dns.promises.lookup(host, { all: true })
  if (all.some((a) => isPrivateAddress(a.address))) throw new UrlRejectedError('That address is not a public website.')
  return (all.find((a) => a.family === 4) ?? all[0])?.address
}

interface CurlResult {
  status: number
  body: Buffer
  contentType: string
  redirectUrl: string
}

function runCurl(url: URL, address: string, opts: { maxBytes: number; timeoutMs: number; accept?: string; referer?: string }): Promise<CurlResult> {
  const dir = mkdtempSync(path.join(tmpdir(), 'archii-curl-'))
  const out = path.join(dir, 'body')
  const port = url.port || (url.protocol === 'https:' ? '443' : '80')
  const ip = net.isIPv6(address) ? `[${address}]` : address
  const args = [
    '-sS', '--compressed', '--max-time', String(Math.ceil(opts.timeoutMs / 1000)), '--max-filesize', String(opts.maxBytes),
    '--proto', '=http,https', '--resolve', `${url.hostname.replace(/^\[|\]$/g, '')}:${port}:${ip}`,
    '-A', BROWSER_USER_AGENT,
    '-H', `Accept: ${opts.accept ?? BROWSER_HEADERS.Accept}`,
    '-H', 'Accept-Language: en-US,en;q=0.9',
    ...(opts.referer ? ['-e', opts.referer] : []),
    '-o', out, '-w', '%{http_code}\n%{redirect_url}\n%{content_type}', url.toString(),
  ]
  return new Promise((resolve, reject) => {
    execFile('curl', args, { timeout: opts.timeoutMs + 5000, windowsHide: true }, (err, stdout) => {
      try {
        if (err) return reject(new FetchError(`curl failed (${err.message.split('\n')[0]}).`))
        const [code, redirectUrl = '', contentType = ''] = stdout.split('\n')
        resolve({ status: Number(code) || 0, body: readFileSync(out), contentType, redirectUrl })
      } catch (e) {
        reject(e)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
  })
}

/** Same checks as safeGet, but the transfer is done by curl, which some shops accept when they refuse Node. */
async function curlGet(
  rawUrl: string,
  opts: { maxBytes: number; timeoutMs: number; accept?: string; referer?: string },
): Promise<{ status: number; contentType: string; body: Buffer; finalUrl: string }> {
  let url = await assertPublicUrl(rawUrl)
  for (let hop = 0; hop < 5; hop++) {
    const address = await pickPublicAddress(url)
    if (!address) throw new FetchError('Could not find that website.')
    const res = await runCurl(url, address, opts)
    if (res.status >= 300 && res.status < 400 && res.redirectUrl) {
      url = await assertPublicUrl(new URL(res.redirectUrl, url).toString())
      continue
    }
    return { status: res.status, contentType: res.contentType, body: res.body, finalUrl: url.toString() }
  }
  throw new FetchError('The link redirects too many times.')
}

export interface Fetched {
  status: number
  contentType: string
  body: Buffer
  finalUrl: string
}

/**
 * Downloads a page or file. Tries Node first, then curl if the shop answers 403, 429 or 503
 * (typical bot checks). Returns whichever answer was best.
 */
export async function getBytes(
  rawUrl: string,
  opts: { maxBytes?: number; timeoutMs?: number; accept?: string; referer?: string } = {},
): Promise<Fetched> {
  const full = { maxBytes: opts.maxBytes ?? 4_000_000, timeoutMs: opts.timeoutMs ?? 20_000, accept: opts.accept, referer: opts.referer }
  let first: Fetched | undefined
  try {
    const r = await safeGet(rawUrl, full)
    first = { status: r.status, contentType: String(r.headers['content-type'] ?? ''), body: r.body, finalUrl: r.finalUrl }
    if (![403, 429, 503].includes(r.status)) return first
  } catch (e) {
    if (e instanceof UrlRejectedError) throw e
    first = undefined
  }
  try {
    return await curlGet(rawUrl, full)
  } catch (e) {
    if (e instanceof UrlRejectedError) throw e
    if (first) return first
    throw e
  }
}
