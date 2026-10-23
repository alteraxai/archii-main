'use strict'

/**
 * Talks to the ARCHII app on this computer for the panel that appears on shop pages (panel.js).
 * It runs here, not in the page, so the shop's own scripts can never see these requests.
 */
const DEFAULT_APP = 'http://localhost:5173'

async function appBase() {
  const stored = await chrome.storage.local.get('appBase')
  return (stored.appBase || DEFAULT_APP).replace(/\/+$/, '')
}

async function call(path, options) {
  const base = await appBase()
  let res
  try {
    res = await fetch(base + path, options)
  } catch {
    return { ok: false, error: 'The ARCHII app is not running at ' + base + '. Start it with npm run dev.' }
  }
  try {
    return await res.json()
  } catch {
    return { ok: false, error: 'The app answered something unexpected.' }
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || typeof msg.type !== 'string') return false
  if (msg.type === 'archii:getSession' && /^[A-Za-z0-9-]{8,64}$/.test(String(msg.id))) {
    call('/api/orders/session/' + msg.id).then(reply)
    return true
  }
  if (msg.type === 'archii:ordered' && /^[A-Za-z0-9-]{8,64}$/.test(String(msg.id))) {
    call('/api/orders/ordered', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: msg.id, orderNo: typeof msg.orderNo === 'string' ? msg.orderNo.slice(0, 60) : '' }),
    }).then(reply)
    return true
  }
  return false
})
