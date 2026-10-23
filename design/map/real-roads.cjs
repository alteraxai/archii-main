// Real US road shapes from Natural Earth (ne_10m_roads.geojson, public domain) for the live map's USA view.
// Gives: interstates (by number), other major / secondary highways (faint layer), a way to snap a city-to-city
// route onto the real highway network, and the spot on a given interstate nearest to a point (for shields).
const fs = require('fs');

const KEY = (lon, lat) => Math.round(lon * 50) + ',' + Math.round(lat * 50); // ~2 km grid, joins road ends
const dist = (a, b) => {
  const dx = (a[0] - b[0]) * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  return Math.hypot(dx, a[1] - b[1]) * 111; // km
};

// The interstates the trucks use or the map labels stay clear; every other primary interstate is drawn very faint.
const CORRIDORS = new Set(['5', '10', '15', '20', '25', '35', '40', '55', '65', '70', '75', '80', '84', '90', '94', '95']);

function lonLatInView(p) {
  return p[0] > -130 && p[0] < -62 && p[1] > 21 && p[1] < 52;
}

function loadRoads(file) {
  const g = JSON.parse(fs.readFileSync(file, 'utf8'));
  const interstates = []; // { name, line }: every interstate, for finding shield spots
  const main = []; // corridor interstates: drawn clear
  const minor = []; // other primary interstates: drawn very faint
  const graphLines = [];
  for (const f of g.features) {
    const p = f.properties;
    if (p.sov_a3 !== 'USA' || !f.geometry) continue;
    const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [];
    for (const line of lines) {
      if (!line.some(lonLatInView)) continue;
      if (p.featurecla === 'Ferry Route' || p.type === 'Ferry Route') continue;
      if (p.type === 'Major Highway' && p.level === 'Interstate') {
        const name = String(p.name);
        interstates.push({ name, line });
        graphLines.push(line);
        if (CORRIDORS.has(name)) main.push(line);
        else if (/^[0-9]{1,2}$/.test(name)) minor.push(line); // three-digit loops and spurs are left out
      } else if (p.type === 'Major Highway') {
        graphLines.push(line); // used only to follow roads with the truck routes, not drawn
      }
      // secondary highways, beltways, US and state highways are not drawn on purpose: they made the map too busy
    }
  }

  // graph for snapping routes
  const nodes = new Map(); // key -> { p, edges: [[key, km]] }
  const node = (p) => {
    const k = KEY(p[0], p[1]);
    let n = nodes.get(k);
    if (!n) { n = { k, p, edges: [] }; nodes.set(k, n); }
    return n;
  };
  for (const line of graphLines) {
    for (let i = 1; i < line.length; i++) {
      const a = node(line[i - 1]), b = node(line[i]);
      if (a === b) continue;
      const d = dist(a.p, b.p);
      a.edges.push([b, d]);
      b.edges.push([a, d]);
    }
  }
  const nodeList = [...nodes.values()];
  // the data has small gaps where one road meets another: join dead ends to the closest other road point within 25 km
  for (const n of nodeList) {
    if (n.edges.length !== 1) continue;
    let best = null, bd = 25;
    for (const m of nodeList) {
      if (m === n || n.edges[0][0] === m) continue;
      const d = dist(n.p, m.p);
      if (d < bd) { bd = d; best = m; }
    }
    if (best) { n.edges.push([best, bd]); best.edges.push([n, bd]); }
  }
  const nearest = (p, maxKm = 60) => {
    let best = null, bd = maxKm;
    for (const n of nodeList) { const d = dist(n.p, p); if (d < bd) { bd = d; best = n; } }
    return best;
  };

  // Dijkstra with a simple binary heap
  function shortest(a, b) {
    const D = new Map([[a, 0]]), prev = new Map();
    const heap = [[0, a]];
    const push = (it) => { heap.push(it); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    while (heap.length) {
      const [d, n] = pop();
      if (n === b) break;
      if (d > D.get(n)) continue;
      for (const [m, w] of n.edges) {
        const nd = d + w;
        if (nd < (D.get(m) ?? Infinity)) { D.set(m, nd); prev.set(m, n); push([nd, m]); }
      }
    }
    if (!D.has(b)) return null;
    const path = [];
    for (let n = b; n; n = prev.get(n)) path.push(n);
    return { km: D.get(b), points: path.reverse().map((n) => n.p) };
  }

  /** Follows real highways between consecutive waypoints [lon, lat]; falls back to a straight hop when there is no sensible path. */
  function snapRoute(waypoints) {
    const out = [waypoints[0]];
    let fallbacks = 0;
    for (let i = 1; i < waypoints.length; i++) {
      const A = waypoints[i - 1], B = waypoints[i];
      const na = nearest(A), nb = nearest(B);
      const straight = dist(A, B);
      const found = na && nb ? shortest(na, nb) : null;
      if (found && found.km <= Math.max(straight * 1.7, straight + 40)) out.push(...found.points, B);
      else { out.push(B); fallbacks++; if (process.env.DEBUG_ROUTE) console.log('  straight hop', A, '->', B, found ? Math.round(found.km) + ' vs ' + Math.round(straight) : (na ? '' : 'no road near A') + (nb ? '' : ' no road near B')); }
    }
    return { points: out, fallbacks };
  }

  /** The vertex of interstate `name` ("5", "90") nearest a point. */
  function onInterstate(name, p) {
    let best = null, bd = Infinity;
    for (const r of interstates) {
      if (r.name !== name) continue;
      for (const q of r.line) { const d = dist(q, p); if (d < bd) { bd = d; best = q; } }
    }
    return best ?? p;
  }

  return { interstates: main, minor, snapRoute, onInterstate };
}

module.exports = { loadRoads };
