import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import type { InboxSubmission } from '../src/import/types.ts'
import { downloadImage } from './importProduct.ts'
import { addToInbox, listInbox, readSubmission, removeFromInbox } from './inbox.ts'
import { ackEvent, addOrderedEvent, getSession, listEvents, putSessions } from './orders.ts'
import { importProduct } from './importProduct.ts'
import { badMoneyFile, saveMoneyBackup } from './moneyBackup.ts'

function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > limit) {
        reject(new Error('Request too large.'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v)
  res.end(JSON.stringify(body))
}

/** The app itself calls with no cross-site origin. Other websites in the browser are refused. */
function isSameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin
  if (origin) {
    try {
      return new URL(origin).host === req.headers.host
    } catch {
      return false
    }
  }
  const site = req.headers['sec-fetch-site']
  return !site || site === 'same-origin' || site === 'none'
}

/** Only our browser extension may send products. A web page cannot forge a chrome-extension origin. */
function extensionOrigin(req: IncomingMessage): string | undefined {
  const origin = req.headers.origin
  return origin && /^chrome-extension:\/\/[a-p]{32}$/.test(origin) ? origin : undefined
}

/**
 * Local-only API for the dev server:
 *   POST   /api/import-product  { url }        read a link on the server (works for few shops)
 *   POST   /api/inbox/add        (extension)   a page the user opened and clicked "Add to ARCHII" on
 *   GET    /api/inbox                           products waiting to be added to a quote
 *   DELETE /api/inbox/<id>                      remove one after adding or dismissing it
 *   GET    /api/ping             (extension)   lets the extension check the app is running
 *   POST   /api/orders/sessions  (app)         what to choose for each item that can be bought now
 *   GET    /api/orders/session/<id> (extension) one item's choices, shown on the shop page
 *   POST   /api/orders/ordered   (extension)   "I ordered it" pressed on the shop page
 *   GET    /api/orders/events    (app)         those presses, waiting to be applied;  DELETE /api/orders/events/<id> acknowledges one
 * It is open to anything that can reach this server, so it must not be exposed beyond localhost.
 * A real deployment needs login, per-user inboxes, rate limiting and an isolated network.
 */
export function importApi(): Plugin {
  return {
    name: 'archii-import-api',
    configureServer(server) {
      server.middlewares.use('/api/import-product', async (req, res) => {
        if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' })
        if (!isSameOrigin(req)) return send(res, 403, { ok: false, error: 'Not allowed.' })
        try {
          const { url } = JSON.parse(await readBody(req, 10_000)) as { url?: unknown }
          if (typeof url !== 'string' || url.length > 2000) return send(res, 400, { ok: false, error: 'Send a product link.' })
          return send(res, 200, await importProduct(url))
        } catch {
          return send(res, 400, { ok: false, error: 'The request could not be read.' })
        }
      })

      // The workbook's money, converted once into ../ARCHII MONEY IMPORT.json (kept outside git: it has customer names).
      // The Money page offers it when its book is empty. Only this app's own pages may read it.
      server.middlewares.use('/api/money/workbook', async (req, res) => {
        if (!isSameOrigin(req)) return send(res, 403, { ok: false })
        try {
          const text = await readFile(resolve(server.config.root, '..', 'ARCHII MONEY IMPORT.json'), 'utf8')
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
          res.end(text)
        } catch {
          send(res, 404, { ok: false, error: 'ARCHII MONEY IMPORT.json was not found next to the ARCHII-MAIN folder.' })
        }
      })

      // Automatic backup of the Money book after every change, into ../ARCHII money backups/ (outside git).
      server.middlewares.use('/api/money/backup', async (req, res) => {
        if (!isSameOrigin(req)) return send(res, 403, { ok: false })
        if (req.method !== 'POST') return send(res, 405, { ok: false })
        try {
          const text = await readBody(req, 20_000_000)
          const bad = badMoneyFile(text)
          if (bad) return send(res, 400, { ok: false, error: bad })
          const name = saveMoneyBackup(resolve(server.config.root, '..', 'ARCHII money backups'), text)
          send(res, 200, { ok: true, name })
        } catch (err) {
          send(res, 500, { ok: false, error: err instanceof Error ? err.message : 'The backup could not be written.' })
        }
      })

      server.middlewares.use('/api/ping', (req, res) => {
        const ext = extensionOrigin(req)
        if (!ext && !isSameOrigin(req)) return send(res, 403, { ok: false })
        send(res, 200, { ok: true, app: 'archii-quote' }, ext ? { 'Access-Control-Allow-Origin': ext } : {})
      })

      server.middlewares.use('/api/orders', async (req, res) => {
        const ext = extensionOrigin(req)
        const url = new URL(req.url ?? '/', 'http://local')
        const cors: Record<string, string> = ext
          ? { 'Access-Control-Allow-Origin': ext, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' }
          : {}
        if (req.method === 'OPTIONS') return send(res, ext ? 204 : 403, {}, cors)

        // The extension on a shop page.
        const one = /^\/session\/([A-Za-z0-9-]{8,64})$/.exec(url.pathname)
        if (one && req.method === 'GET') {
          // A request from the extension's background worker carries its chrome-extension address, or none at all; a web page does not get through.
          if (!ext && !isSameOrigin(req)) return send(res, 403, { ok: false, error: 'Only the ARCHII browser extension can do this.' })
          const session = getSession(one[1])
          return session ? send(res, 200, { ok: true, session }, cors) : send(res, 404, { ok: false, error: 'This item is not waiting to be ordered. Open the To order page in the app first.' }, cors)
        }
        if (url.pathname === '/ordered' && req.method === 'POST') {
          if (!ext && !isSameOrigin(req)) return send(res, 403, { ok: false, error: 'Only the ARCHII browser extension can do this.' })
          try {
            const { id, orderNo } = JSON.parse(await readBody(req, 5_000)) as { id?: unknown; orderNo?: unknown }
            const event = typeof id === 'string' ? addOrderedEvent(id, orderNo) : undefined
            return event ? send(res, 200, { ok: true }, cors) : send(res, 404, { ok: false, error: 'This item is not waiting to be ordered.' }, cors)
          } catch {
            return send(res, 400, { ok: false, error: 'The request could not be read.' }, cors)
          }
        }

        // The app.
        if (!isSameOrigin(req)) return send(res, 403, { ok: false, error: 'Not allowed.' })
        if (url.pathname === '/sessions' && req.method === 'POST') {
          try {
            const { items } = JSON.parse(await readBody(req, 2_000_000)) as { items?: unknown }
            return send(res, 200, { ok: true, saved: putSessions(items) })
          } catch {
            return send(res, 400, { ok: false, error: 'The request could not be read.' })
          }
        }
        if (url.pathname === '/events' && req.method === 'GET') return send(res, 200, { ok: true, events: listEvents() })
        if (req.method === 'DELETE' && url.pathname.startsWith('/events/')) return send(res, 200, { ok: ackEvent(decodeURIComponent(url.pathname.slice('/events/'.length))) })
        return send(res, 404, { ok: false, error: 'Not found.' })
      })

      server.middlewares.use('/api/inbox', async (req, res) => {
        const ext = extensionOrigin(req)
        const url = new URL(req.url ?? '/', 'http://local')

        // The extension adds products.
        if (url.pathname === '/add') {
          const cors: Record<string, string> = ext
            ? { 'Access-Control-Allow-Origin': ext, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }
            : {}
          if (req.method === 'OPTIONS') return send(res, ext ? 204 : 403, {}, cors)
          if (!ext) return send(res, 403, { ok: false, error: 'Only the ARCHII browser extension can add products.' })
          if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' }, cors)
          try {
            const sub = JSON.parse(await readBody(req, 25_000_000)) as Partial<InboxSubmission>
            if (typeof sub.url !== 'string' || typeof sub.html !== 'string' || sub.url.length > 2000) {
              return send(res, 400, { ok: false, error: 'The page details were incomplete.' }, cors)
            }
            const screen = sub.screen ?? { prices: [], options: [] }
            const entry = await addToInbox({ url: sub.url, html: sub.html, screen })
            return send(res, 200, { ok: true, id: entry.id, name: entry.product.name, notes: entry.product.notes }, cors)
          } catch (e) {
            return send(res, 400, { ok: false, error: e instanceof Error ? e.message : 'Could not read the page details.' }, cors)
          }
        }

        // The extension asks how a page would be read, before adding it.
        if (url.pathname === '/preview') {
          const cors: Record<string, string> = ext
            ? { 'Access-Control-Allow-Origin': ext, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }
            : {}
          if (req.method === 'OPTIONS') return send(res, ext ? 204 : 403, {}, cors)
          if (!ext) return send(res, 403, { ok: false, error: 'Only the ARCHII browser extension can do this.' })
          if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' }, cors)
          try {
            const sub = JSON.parse(await readBody(req, 25_000_000)) as Partial<InboxSubmission>
            if (typeof sub.url !== 'string' || typeof sub.html !== 'string' || sub.url.length > 2000) {
              return send(res, 400, { ok: false, error: 'The page details were incomplete.' }, cors)
            }
            const p = readSubmission({ url: sub.url, html: sub.html, screen: sub.screen ?? { prices: [], options: [] } })
            const imageDataUrl = p.imageUrl ? await downloadImage(p.imageUrl, sub.url) : undefined
            return send(
              res,
              200,
              { ok: true, product: { name: p.name, brand: p.brand, finish: p.finish, spec: p.spec, priceAmount: p.priceAmount, priceCurrency: p.priceCurrency, regularPrice: p.regularPrice, stock: p.stock, dimensionsIn: p.dimensionsIn, imageDataUrl, notes: p.notes } },
              cors,
            )
          } catch (e) {
            return send(res, 400, { ok: false, error: e instanceof Error ? e.message : 'Could not read the page details.' }, cors)
          }
        }

        // The app lists and removes entries.
        if (!isSameOrigin(req)) return send(res, 403, { ok: false, error: 'Not allowed.' })
        if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '')) {
          return send(res, 200, { ok: true, entries: listInbox() })
        }
        if (req.method === 'DELETE') {
          const id = decodeURIComponent(url.pathname.replace(/^\//, ''))
          return send(res, 200, { ok: removeFromInbox(id) })
        }
        return send(res, 404, { ok: false, error: 'Not found.' })
      })
    },
  }
}
