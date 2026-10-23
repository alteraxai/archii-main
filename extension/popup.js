'use strict'

const DEFAULT_APP = 'http://localhost:5173'
const $ = (id) => document.getElementById(id)

/**
 * Runs inside the product page (injected by chrome.scripting). It must be self-contained:
 * it can only use what is defined in its own body. It returns the page's HTML plus what the
 * shopper can see on screen, because the HTML alone often shows the default finish and price.
 */
function pageSnapshot() {
  const MONEY = /\$\s?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/

  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
  }

  // Prices: look at each dollar amount in price-like elements, and judge it by the words right
  // around it ("reg.", "was", "save" before; "off", "/mo" after), so "Sale $349 $100 Off reg. $449"
  // gives 349 only. Prices are ranked by closeness to the product's main heading, so the
  // "you may also like" carousels above and below are ignored.
  const BEFORE_BAD = /(was|reg(ular)?\.?|list|msrp|save|saving|member|from|starting at|shipping|tax|financ\w*)\s*:?\s*$/i
  const AFTER_BAD = /^\s*(off\b|regular\b|\/\s*mo|per month|a month|monthly|each month|savings?)/i
  const h1 = [...document.querySelectorAll('h1')].find(visible) || null
  const h1Top = h1 ? h1.getBoundingClientRect().top + window.scrollY : null
  const found = []
  const regulars = []
  const seen = new Set()
  // Elements with a dollar amount in the product's own column (just right of / below the heading),
  // whatever their class is called, come first; then anything that is labelled as a price.
  const mainEls = []
  if (h1) {
    const hr = h1.getBoundingClientRect()
    for (const el of document.body.querySelectorAll('span,div,p,strong,b,ins,li,dd,dt,h2,h3')) {
      if (el.children.length > 0 || el.closest('a')) continue
      const t = el.textContent || ''
      if (t.length > 60 || t.indexOf('$') < 0) continue
      const r = el.getBoundingClientRect()
      const top = r.top + window.scrollY
      if (top < h1Top - 40 || top > h1Top + 700 || r.left < hr.left - 150) continue
      mainEls.push(el)
    }
  }
  const priceEls = new Set(mainEls)
  for (const el of document.querySelectorAll('[itemprop="price"], [class*="price" i], [id*="price" i], [data-testid*="price" i], [data-test*="price" i], [data-qa*="price" i], [aria-label*="price" i]')) priceEls.add(el)
  for (const el of priceEls) {
    if (found.length >= 30) break
    const text = el.getAttribute('content') && el.getAttribute('itemprop') === 'price' ? '$' + el.getAttribute('content') : (el.innerText || '').trim()
    if (!text || text.length > 120) continue
    if (!visible(el) && el.getAttribute('itemprop') !== 'price') continue
    const top = el.getBoundingClientRect().top + window.scrollY
    const strong = /(sale|current|final|now|product-price|pdp)/i.test(el.className + ' ' + el.id)
    const re = new RegExp(MONEY.source, 'g')
    let m
    while ((m = re.exec(text))) {
      // A bare "$15,735" says nothing alone, so read the words around it from the surrounding blocks.
      let ctx = text
      let at = m.index
      for (let node = el, up = 0; text.length <= 16 && node.parentElement && up < 3; up++) {
        node = node.parentElement
        const t = (node.innerText || '').replace(/\s+/g, ' ')
        if (t.length > 220) break
        ctx = t
        at = t.indexOf(m[0])
        if (at >= 14) break
      }
      if (at < 0) at = 0
      const before = ctx.slice(Math.max(0, at - 24), at)
      const after = ctx.slice(at + m[0].length, at + m[0].length + 14)
      if (BEFORE_BAD.test(before) || AFTER_BAD.test(after)) {
        // A crossed-out regular price next to a sale price is worth keeping for reference.
        if (/(reg(ular)?\.?|was|list|msrp)\s*:?\s*$/i.test(before) || /^\s*regular\b/i.test(after)) {
          const rv = Number(m[1].replace(/,/g, ''))
          if (rv > 0) regulars.push({ amount: rv, top })
        }
        continue
      }
      // Add-ons offered next to the product ("Add Deluxe Rug Pad ... Configured price $510") are not the product.
      if (/\badd\b/i.test(ctx.slice(0, at))) continue
      let addon = false
      for (let node = el, up = 0; node && up < 9 && !addon; up++, node = node.parentElement) {
        const t = (node.innerText || '').trim()
        if (t.length > 400 || (t.match(/\$/g) || []).length > 3) break
        if (/^add\b/i.test(t) || node.querySelector('input[type="checkbox"]')) addon = true
      }
      if (addon) continue
      const amount = Number(m[1].replace(/,/g, ''))
      if (!(amount > 0) || seen.has(amount)) continue
      seen.add(amount)
      found.push({ amount, top, strong, configured: /(configured|your|total) price\s*:?\s*$/i.test(before), sale: /sale|now/i.test(before.slice(-10)) })
    }
  }
  // Shops that write "Configured price" as a label next to the figure (RH): that figure is the price
  // for the finish and size chosen, so it wins. Add-ons with a checkbox ("Add Rug Pad") are skipped.
  for (const lab of document.body.querySelectorAll('span,div,p,strong,b,label')) {
    if (lab.children.length > 0 || !visible(lab)) continue
    if (!/^(configured|your|total) price\s*:?$/i.test((lab.textContent || '').trim())) continue
    for (let node = lab, up = 0; node.parentElement && up < 5; up++) {
      node = node.parentElement
      const t = (node.innerText || '').replace(/\s+/g, ' ')
      if (t.length > 260) break
      const mm = t.match(MONEY)
      if (!mm) continue
      const amount = Number(mm[1].replace(/,/g, ''))
      let addon = false
      for (let n = lab, u = 0; n && u < 9 && !addon; u++, n = n.parentElement) {
        const tt = (n.innerText || '').trim()
        if (tt.length > 400 || (tt.match(/\$/g) || []).length > 3) break
        if (/^add\b/i.test(tt) || n.querySelector('input[type="checkbox"]')) addon = true
      }
      if (addon || !(amount > 0)) break
      const top = lab.getBoundingClientRect().top + window.scrollY
      const hit = found.find((f) => f.amount === amount)
      if (hit) { hit.configured = true; hit.top = Math.min(hit.top, top) } else found.push({ amount, top, strong: true, configured: true, sale: true })
      break
    }
  }
  const inMain = (f) => h1Top !== null && f.top >= h1Top - 40 && f.top <= h1Top + 900
  const rank = (f) => (inMain(f) ? Math.abs(f.top - h1Top) : 1e6 + f.top) - (f.sale ? 30 : 0) - (f.configured ? 1e7 : 0)
  found.sort((x, y) => rank(x) - rank(y) || Number(y.strong) - Number(x.strong))

  // Options: things that look selected inside swatch, finish, colour, size or variant groups.
  const options = []
  const addOption = (label) => {
    const t = (label || '').replace(/\s+/g, ' ').trim()
    if (t && t.length <= 40 && !options.includes(t)) options.push(t)
  }
  const GROUP = /swatch|finish|colou?r|size|variant|option|material|fabric/i
  const selectors = '[aria-checked="true"], [aria-selected="true"], [aria-pressed="true"], input:checked, [class*="selected" i], [class*="active" i], [class*="checked" i]'
  for (const el of document.querySelectorAll(selectors)) {
    if (options.length >= 8) break
    if (!visible(el)) continue
    if (h1) {
      const r = el.getBoundingClientRect()
      const hr = h1.getBoundingClientRect()
      if (r.top + window.scrollY < h1Top - 40 || r.top + window.scrollY > h1Top + 1800 || r.left < hr.left - 150) continue
    }
    let inGroup = false
    for (let p = el, i = 0; p && i < 5; p = p.parentElement, i++) {
      if (GROUP.test((p.className && p.className.toString()) + ' ' + (p.id || '') + ' ' + (p.getAttribute('aria-label') || '') + ' ' + (p.getAttribute('role') || ''))) { inGroup = true; break }
    }
    if (!inGroup) continue
    addOption(el.getAttribute('aria-label') || el.getAttribute('title') || (el.querySelector('img') && el.querySelector('img').alt) || el.value || el.innerText)
  }

  // Choices the page spells out as "Finish: Teak" or "Fabric: Night" (selection summaries).
  const labelled = []
  const LABEL = /^(finish|fabric|colou?r|material|wood|frame|upholstery|leg|top|base|stone|metal|glass|hardware)\s*:\s*(.{1,40})$/i
  if (h1) {
    const hr = h1.getBoundingClientRect()
    for (const el of document.body.querySelectorAll('span,div,p,li,dt,dd,strong,b,label')) {
      if (labelled.length >= 8) break
      if (el.children.length > 4) continue
      const t = (el.innerText || '').replace(/\s+/g, ' ').replace(/\s*(edit|change)$/i, '').trim()
      const m = t.match(LABEL)
      if (!m || !visible(el)) continue
      // Use the innermost element that carries the label, not a wrapper around it.
      if ([...el.children].some((c) => LABEL.test((c.innerText || '').replace(/\s+/g, ' ').trim()))) continue
      const r = el.getBoundingClientRect()
      const y = r.top + window.scrollY
      if (y < h1Top - 40 || y > h1Top + 1800 || r.left < hr.left - 150) continue
      if (!labelled.some((x) => x.label.toLowerCase() === m[1].toLowerCase())) labelled.push({ label: m[1], value: m[2].trim(), y })
    }
  }

  // Numbered steps such as "1. Color Black & Natural Buffalo Check   24 options" (Crate & Barrel).
  const STEP = /^(?:step\s*)?\d+\.\s*(size|colou?r|finish|fabric|material|wood|frame|upholstery|leg|top|base|stone|metal|glass|hardware|configuration)\s+(.{1,60}?)(?:\s+\d+\s+options?)?$/i
  if (h1) {
    const hr = h1.getBoundingClientRect()
    const steps = []
    for (const el of document.body.querySelectorAll('h2,h3,h4,div,span,button,legend')) {
      if (steps.length >= 40) break
      if (el.children.length > 4) continue
      const t = (el.innerText || '').replace(/\s+/g, ' ').trim()
      if (t.length > 90) continue
      const m = t.match(STEP)
      if (!m || !visible(el) || /options?/i.test(m[2]) || m[2].length > 45) continue
      const r = el.getBoundingClientRect()
      const y = r.top + window.scrollY
      if (y < h1Top - 40 || y > h1Top + 1800 || r.left < hr.left - 150) continue
      steps.push({ y, label: m[1], value: m[2].trim() })
    }
    // The steps of one product sit close together. Keep the tightest group and ignore stray ones elsewhere.
    let best = null
    for (const st of steps) {
      const group = steps.filter((o) => o.y >= st.y - 20 && o.y <= st.y + 900)
      const labels = new Set(group.map((g) => g.label.toLowerCase()))
      if (!best || labels.size > best.size) best = { size: labels.size, from: st.y }
    }
    for (const st of steps) {
      if (!best || st.y < best.from - 20 || st.y > best.from + 900) continue
      if (labelled.length >= 10) break
      if (!labelled.some((x) => x.label.toLowerCase() === st.label.toLowerCase())) labelled.push({ label: st.label, value: st.value, y: st.y })
    }
  }

  // Drop-down choices that are currently selected (Size, Color...), read from real selects and from
  // custom ones that expose role="combobox".
  const CHOICE_LABEL = /^(depth|fill|size|colou?r|finish|fabric|material|wood|frame|upholstery|leg|top|base|stone|metal|glass|hardware|style|configuration)$/i
  const labelOf = (el) => {
    const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
    for (const id of ids) {
      const t = ((document.getElementById(id) || {}).innerText || '').trim()
      if (CHOICE_LABEL.test(t)) return t
    }
    const al = (el.getAttribute('aria-label') || '').trim()
    if (CHOICE_LABEL.test(al)) return al
    const tail = (el.id || '').split(/[-_:]/).pop()
    if (CHOICE_LABEL.test(tail)) return tail
    const lab = el.id && document.querySelector('label[for="' + el.id + '"]')
    if (lab && CHOICE_LABEL.test(lab.innerText.trim())) return lab.innerText.trim()
    return ''
  }
  if (h1) {
    for (const el of document.querySelectorAll('select, [role="combobox"]')) {
      if (labelled.length >= 10) break
      if (!visible(el)) continue
      const r = el.getBoundingClientRect()
      // Drop-downs often sit in a configuration bar below or left of the title, so only the height is checked.
      if (r.top + window.scrollY < h1Top - 40) continue
      const label = labelOf(el)
      const value = (el.tagName === 'SELECT' ? (el.selectedOptions[0] || {}).text : el.innerText || '').replace(/\s+/g, ' ').trim()
      if (!label || !value || value.length > 60) continue
      if (!labelled.some((x) => x.label.toLowerCase() === label.toLowerCase())) labelled.push({ label, value, y: r.top + window.scrollY })
    }
  }

  // Regular price: the one shown beside the chosen price (the nearest one that is higher).
  let regularPrice
  if (found.length) {
    const ref = found[0]
    const higher = regulars.filter((r) => r.amount > ref.amount).sort((a, b) => Math.abs(a.top - ref.top) - Math.abs(b.top - ref.top))
    if (higher.length) regularPrice = higher[0].amount
  }

  // Availability wording near the product: the most specific statement wins (out of stock before in stock).
  function stockText() {
    if (!h1) return ''
    const hr = h1.getBoundingClientRect()
    const RULES = [
      [/\b(out of stock|sold out|currently unavailable|temporarily unavailable)\b/i, 'Out of stock'],
      [/\bback-?order(ed)?\b/i, 'Backorder'],
      [/\bpre-?order\b/i, 'Pre-order'],
      [/\bspecial order\b/i, 'Special order'],
      [/\bin stock\b|\bready to ship\b|\bavailable now\b/i, 'In stock'],
      [/\bready for delivery\b/i, 'Ready for delivery'],
    ]
    const hits = []
    for (const el of document.body.querySelectorAll('div,span,p,li,strong,b,button')) {
      if (el.children.length > 3) continue
      const t = (el.innerText || '').replace(/\s+/g, ' ').trim()
      if (!t || t.length > 140) continue
      for (let i = 0; i < RULES.length; i++) {
        if (!RULES[i][0].test(t)) continue
        if (!visible(el)) break
        const y = el.getBoundingClientRect().top + window.scrollY
        const x = el.getBoundingClientRect().left
        if (y < h1Top - 40 || y > h1Top + 2600 || x < hr.left - 150) break
        hits.push({ i, y, label: RULES[i][1] })
        break
      }
    }
    hits.sort((a, b) => a.i - b.i || a.y - b.y)
    return hits.length ? hits[0].label : ''
  }

  // Show the choices in the order the page lists them (top to bottom), one line per choice.
  {
    const ordered = labelled.slice().sort((a, b) => (a.y ?? 1e9) - (b.y ?? 1e9))
    const uniq = []
    for (const e of ordered) if (!uniq.some((u) => u.label.toLowerCase() === e.label.toLowerCase())) uniq.push(e)
    labelled.length = 0
    labelled.push(...uniq)
  }

  // The visible text of the Dimensions section. Closed accordions keep stale text from an earlier
  // selection in the page source, so only what is actually showing is sent.
  function dimensionsText() {
    for (const el of document.body.querySelectorAll('h2,h3,h4,button,div,span,p,summary,dt')) {
      if (el.children.length > 2) continue
      if ((el.innerText || '').replace(/\s+/g, ' ').trim().toLowerCase() !== 'dimensions' || !visible(el)) continue
      let node = el
      for (let up = 0; up < 6 && node.parentElement; up++) {
        node = node.parentElement
        if ((node.innerText || '').length > 350) break
      }
      return (node.innerText || '').replace(/\s+/g, ' ').slice(0, 3000)
    }
    return ''
  }

  return {
    url: location.href,
    html: document.documentElement.outerHTML,
    screen: { prices: found.map((f) => f.amount), options, labelled, dimensionsText: dimensionsText(), regularPrice, stock: stockText(), configuredPrice: (found.find((f) => f.configured) || {}).amount, heading: h1 ? h1.innerText.trim() : '' },
  }
}

let snapshot = null
let appBase = DEFAULT_APP

function setStatus(text, kind) {
  const el = $('status')
  el.textContent = text
  el.className = 'status' + (kind ? ' ' + kind : '')
  el.hidden = !text
}

function showResult(text, kind) {
  const el = $('result')
  el.textContent = text
  el.className = 'result ' + kind
  el.hidden = false
}

async function activeTab() {
  // The tabId parameter lets automated tests point the popup at a page; real use never sets it.
  const forced = new URLSearchParams(location.search).get('tabId')
  if (forced) return chrome.tabs.get(Number(forced))
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

async function appIsRunning() {
  try {
    const res = await fetch(appBase + '/api/ping')
    return res.ok && (await res.json()).app === 'archii-quote'
  } catch {
    return false
  }
}

async function readPage() {
  setStatus('Reading this page…')
  $('preview').hidden = true
  $('result').hidden = true
  let tab
  try {
    tab = await activeTab()
  } catch {
    tab = undefined
  }
  if (!tab || !tab.id || !/^https?:/i.test(tab.url || '')) {
    setStatus('Open a product page on a shop website first.', 'error')
    return
  }
  if (!(await appIsRunning())) {
    setStatus('The ARCHII app is not running at ' + appBase + '. Start it with npm run dev, then open this again.', 'error')
    return
  }
  try {
    const [out] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageSnapshot })
    snapshot = out.result
  } catch (e) {
    setStatus('This page cannot be read by the extension (' + (e && e.message ? e.message : 'blocked') + ').', 'error')
    return
  }
  const s = snapshot.screen
  $('heading').textContent = s.heading || tab.title || snapshot.url
  // Ask the app how it will read this page, so the preview shows exactly what will be added.
  let read = null
  try {
    const res = await fetch(appBase + '/api/inbox/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot) })
    const data = await res.json()
    if (data.ok) read = data.product
  } catch {
    read = null
  }
  const usd = (n) => '$' + Number(n).toLocaleString('en-US')
  const num = (n) => String(Math.round(n * 100) / 100)
  const rows = []
  if (read) {
    if (read.name) $('heading').textContent = read.name
    const pic = $('pic')
    if (read.imageDataUrl) { pic.src = read.imageDataUrl; pic.hidden = false } else { pic.hidden = true }
    const priceText = read.priceAmount !== undefined ? (read.priceCurrency && read.priceCurrency !== 'USD' ? read.priceAmount + ' ' + read.priceCurrency + ' (not USD)' : usd(read.priceAmount)) : 'not found'
    rows.push(['Sale price', priceText])
    if (read.regularPrice) rows.push(['Regular price', usd(read.regularPrice)])
    rows.push(['Availability', read.stock || 'not stated'])
    // Every choice the page offers, one line each, so each can be checked before adding.
    const choices = (s.labelled || []).filter((c) => c.value)
    if (choices.length) for (const c of choices) rows.push([c.label.charAt(0).toUpperCase() + c.label.slice(1).toLowerCase(), c.value])
    else rows.push(['Finish / options', read.finish || 'not found'])
    const d = read.dimensionsIn
    rows.push(['Dimensions (W x D x H)', d ? num(d.widthIn) + ' x ' + num(d.depthIn) + ' x ' + num(d.heightIn) + ' in' : 'not found'])
    const hint = $('sizeHint')
    hint.textContent = d ? '' : 'No size for this version was found. Open the Dimensions section on the page, then open this again.'
    hint.hidden = !hint.textContent
  } else {
    rows.push(['Price', s.prices.length ? usd(s.prices[0]) : 'not found'])
    rows.push(['Options', s.options.length ? s.options.join(', ') : 'not found'])
    rows.push(['Dimensions', 'not checked'])
    $('sizeHint').hidden = true
  }
  const dl = $('rows')
  dl.textContent = ''
  for (const [k, v] of rows) {
    const dt = document.createElement('dt')
    dt.textContent = k
    const dd = document.createElement('dd')
    dd.textContent = v
    dl.append(dt, dd)
  }
  setStatus('')
  $('preview').hidden = false
}

async function add() {
  const btn = $('add')
  btn.disabled = true
  btn.textContent = 'Adding…'
  try {
    const res = await fetch(appBase + '/api/inbox/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    })
    const data = await res.json()
    if (!data.ok) throw new Error(data.error || 'The app refused the product.')
    btn.textContent = 'Added'
    showResult('✓ Added to your quote. It appears in the app in a few seconds.', 'ok')
  } catch (e) {
    showResult('Could not add: ' + (e && e.message ? e.message : 'unknown error'), 'error')
    btn.disabled = false
    btn.textContent = 'Add to ARCHII'
  }
}

async function init() {
  // Never leave the popup stuck on "Reading…" if something unexpected fails.
  window.addEventListener('unhandledrejection', (e) => setStatus('Something went wrong: ' + (e.reason && e.reason.message ? e.reason.message : 'unknown error'), 'error'))
  const stored = await chrome.storage.local.get('appBase')
  appBase = (stored.appBase || DEFAULT_APP).replace(/\/+$/, '')
  $('app').value = appBase
  $('app').addEventListener('change', async () => {
    appBase = $('app').value.trim().replace(/\/+$/, '') || DEFAULT_APP
    $('app').value = appBase
    await chrome.storage.local.set({ appBase })
    readPage()
  })
  $('add').addEventListener('click', add)
  $('open').addEventListener('click', () => chrome.tabs.create({ url: appBase }))
  readPage()
}

init()
