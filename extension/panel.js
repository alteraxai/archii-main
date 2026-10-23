'use strict'

/**
 * The "order this exact item" panel. It appears on a shop page opened from the ARCHII To order page, whose address ends
 * in #archii=<item id>. It is small on purpose: the photo with the quantity on it, the name, what to choose, the price and
 * the day it was read, and an "I ordered it" button. The text after # is never sent to the shop.
 * Pages opened any other way are left alone.
 */
;(function () {
  const KEY = 'archii-order-item'
  const found = /[#&]archii=([A-Za-z0-9-]{8,64})/.exec(location.hash)
  let id = found ? found[1] : null
  try {
    if (id) sessionStorage.setItem(KEY, id)
    else id = sessionStorage.getItem(KEY)
  } catch {
    // the shop blocks page storage: the panel then only shows for the page that was opened from the app
  }
  if (!id || window.top !== window) return
  if (document.getElementById('archii-order-panel')) return

  const host = document.createElement('div')
  host.id = 'archii-order-panel'
  host.style.cssText = 'all:initial;position:fixed;top:12px;right:12px;z-index:2147483647;'
  const root = host.attachShadow({ mode: window.__ARCHII_PANEL_TEST ? 'open' : 'closed' }) // open only when a test sets the flag (a shop page cannot reach this script's world)
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: system-ui, 'Segoe UI', Sarabun, sans-serif; }
      /* Same look as the ARCHII quote popup: warm paper, ink text, gold button, thin lines, small corners. */
      .card { width: 320px; max-height: calc(100vh - 24px); overflow: auto; background: #faf9f6; color: #2a2723; border: 1px solid #d9d5cc; border-radius: 4px; box-shadow: 0 10px 28px rgba(42,39,35,.22); font-size: 12px; line-height: 1.4; }
      .bar { display: flex; align-items: center; gap: 8px; padding: 5px 10px; background: #fff; border-bottom: 1px solid #d9d5cc; border-radius: 4px 4px 0 0; }
      .bar strong { letter-spacing: .16em; font-size: 12px; flex: 1; }
      .bar button { all: unset; cursor: pointer; font-size: 16px; line-height: 1; padding: 2px 5px; color: #6f6a63; }
      .bar button:hover { color: #2a2723; }
      .body { padding: 10px; display: flex; flex-direction: column; gap: 8px; }
      .item { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 10px; align-items: start; }
      .pic { position: relative; width: 72px; height: 72px; border: 1px solid #d9d5cc; border-radius: 3px; background: #fff; }
      .pic img { display: block; width: 100%; height: 100%; object-fit: contain; border-radius: 3px; }
      .pic .none { display: grid; place-items: center; width: 100%; height: 100%; color: #b9b3a8; font-size: 22px; }
      .qty { position: absolute; right: -6px; bottom: -6px; min-width: 30px; padding: 1px 7px; border-radius: 12px; background: #a67c3a; color: #fff; font-size: 15px; font-weight: 700; text-align: center; border: 2px solid #faf9f6; }
      h1 { margin: 0; font-size: 12.5px; line-height: 1.25; text-transform: uppercase; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .sub { color: #6f6a63; font-size: 11px; margin: 1px 0 4px; }
      .line { word-break: break-word; }
      .lab { color: #6f6a63; margin-right: 6px; }
      .val { font-weight: 600; }
      .price { margin-top: 4px; padding-top: 4px; border-top: 1px solid #ece9e2; }
      .price .lab { margin: 0 0 0 6px; }
      .row { display: flex; gap: 6px; }
      .btn { all: unset; box-sizing: border-box; cursor: pointer; text-align: center; padding: 6px 10px; border: 1px solid #a67c3a; border-radius: 3px; font-size: 12px; font-weight: 600; background: #a67c3a; color: #fff; white-space: nowrap; }
      .btn:hover:not([disabled]) { background: #8f6a2f; border-color: #8f6a2f; }
      .btn[disabled] { opacity: .5; cursor: not-allowed; }
      input.no { all: unset; box-sizing: border-box; flex: 1; min-width: 0; padding: 5px 8px; border: 1px solid #d9d5cc; border-radius: 3px; background: #fff; color: #2a2723; font-size: 12px; }
      input.no:focus, .btn:focus-visible, .tab:focus-visible { outline: 2px solid #a67c3a; outline-offset: 1px; }
      .msg { margin: 0; font-size: 11.5px; }
      .msg.err { color: #a33a2e; }
      .msg.ok { color: #3b6b3b; }
      .tab { all: unset; cursor: pointer; display: none; padding: 7px 12px; border-radius: 4px; background: #a67c3a; color: #fff; font-size: 12px; font-weight: 700; box-shadow: 0 6px 18px rgba(42,39,35,.28); }
      .small .card { display: none; }
      .small .tab { display: block; }
    </style>
    <div id="wrap">
      <div class="card" role="complementary" aria-label="ARCHII: order this exact item">
        <div class="bar"><strong>ARCHII</strong><button type="button" id="min" aria-label="Make smaller" title="Make smaller">–</button><button type="button" id="close" aria-label="Close" title="Close">×</button></div>
        <div class="body" id="body"><span class="sub">Loading…</span></div>
      </div>
      <button type="button" class="tab" id="tab" aria-label="Open the ARCHII order panel">ARCHII</button>
    </div>`
  const $ = (sel) => root.querySelector(sel)
  const body = $('#body')
  const wrap = $('#wrap')
  const tab = $('#tab')
  $('#close').addEventListener('click', () => {
    try { sessionStorage.removeItem(KEY) } catch { /* ignore */ }
    host.remove()
  })
  $('#min').addEventListener('click', () => wrap.classList.add('small'))
  tab.addEventListener('click', () => wrap.classList.remove('small'))

  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag)
    Object.assign(n, props || {})
    for (const k of kids) n.append(k)
    return n
  }
  const message = (kind, text) => {
    const old = body.querySelector('.msg')
    if (old) old.remove()
    body.append(el('p', { className: 'msg ' + kind, textContent: text }))
  }

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const shortDate = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
    return m ? MONTHS[Number(m[2]) - 1] + ' ' + Number(m[3]) + ', ' + m[1] : iso
  }

  function render(s) {
    body.textContent = ''
    tab.textContent = 'ARCHII · ×' + s.quantity

    const pic = el('div', { className: 'pic' })
    if (typeof s.thumb === 'string' && s.thumb.startsWith('data:image/')) pic.append(el('img', { src: s.thumb, alt: '' }))
    else pic.append(el('span', { className: 'none', textContent: '▢' }))
    pic.append(el('span', { className: 'qty', textContent: '×' + s.quantity, title: s.quantity === 1 ? '1 piece to order' : s.quantity + ' pieces to order' }))

    const info = el('div', null, el('h1', { textContent: s.name }), el('div', { className: 'sub', textContent: [s.brand, s.number].filter(Boolean).join(' · ') }))
    if (s.options.length === 0) info.append(el('div', { className: 'line sub', textContent: 'No choices were saved. Check the quote.' }))
    for (const o of s.options) info.append(el('div', { className: 'line' }, el('span', { className: 'lab', textContent: o.label }), el('span', { className: 'val', textContent: o.value })))
    if (s.quotedUsd) {
      const day = s.pricedOn ? shortDate(s.pricedOn) : s.madeOn ? 'quote made ' + shortDate(s.madeOn) : ''
      info.append(el('div', { className: 'price' }, el('span', { className: 'val', textContent: '$' + Number(s.quotedUsd).toLocaleString('en-US') + ' USD' }), el('span', { className: 'lab', textContent: day })))
    }
    body.append(el('div', { className: 'item' }, pic, info))

    const orderNo = el('input', { className: 'no', placeholder: 'Shop order no. (optional)', ariaLabel: "Shop's order number" })
    const done = el('button', { className: 'btn', type: 'button', textContent: 'I ordered it' })
    body.append(el('div', { className: 'row' }, orderNo, done))
    done.addEventListener('click', () => {
      done.disabled = true
      chrome.runtime.sendMessage({ type: 'archii:ordered', id, orderNo: orderNo.value.trim() }, (res) => {
        if (chrome.runtime.lastError || !res || !res.ok) {
          done.disabled = false
          message('err', (res && res.error) || 'Could not tell the app. You can also press Ordered on the To order page.')
          return
        }
        done.textContent = 'Ordered ✓'
        message('ok', 'The app now shows this item as ordered. Wait for the shop’s confirmation email.')
      })
    })
  }

  chrome.runtime.sendMessage({ type: 'archii:getSession', id }, (res) => {
    if (chrome.runtime.lastError || !res) {
      body.textContent = ''
      message('err', 'The ARCHII extension could not reach the app. Start it with npm run dev.')
      return
    }
    if (!res.ok) {
      body.textContent = ''
      message('err', res.error || 'This item is not waiting to be ordered.')
      return
    }
    render(res.session)
  })

  const mount = () => (document.body || document.documentElement).append(host)
  if (document.body) mount()
  else document.addEventListener('DOMContentLoaded', mount, { once: true })
})()
