// Builds the detailed live-map data: land, lakes, state borders, interstates, cities, truck routes.
// Usage: node geo2.js <world-atlas dir> <us-atlas dir> <lakes geojson> <out.json>
const fs = require('fs');
const path = require('path');
const [, , WA, UA, LAKES, OUT] = process.argv;

const VIEWS = {
  us: { lon0: -126, lon1: -66, lat0: 23, lat1: 50, W: 1000, cosK: Math.cos((37 * Math.PI) / 180), offsets: [0] },
  world: { lon0: 40, lon1: 320, lat0: -45, lat1: 72, W: 1000, offsets: [0, 360] },
  th: { lon0: 89.0, lon1: 113.8, lat0: 8.5, lat1: 20.5, W: 1000, cosK: Math.cos((14.5 * Math.PI) / 180), offsets: [0] }
};
for (const v of Object.values(VIEWS)) v.H = Math.round(((v.lat1 - v.lat0) * (v.W / (v.lon1 - v.lon0))) / (v.cosK || 1));
const px = (v, lon, lat, off = 0) => [((lon + off - v.lon0) / (v.lon1 - v.lon0)) * v.W, ((v.lat1 - lat) / (v.lat1 - v.lat0)) * v.H];
const pt = (v, lon, lat) => { const L = v === VIEWS.world && lon < v.lon0 ? lon + 360 : lon; return px(v, L, lat).map((n) => +n.toFixed(1)); };

function topoArcs(topo) {
  const { scale, translate } = topo.transform;
  return topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
}
function polysOf(topo, objName) {
  const arcs = topoArcs(topo);
  const ringOf = (idxs) => { const o = []; idxs.forEach((i, k) => { const a = i >= 0 ? arcs[i] : arcs[~i].slice().reverse(); o.push(...(k ? a.slice(1) : a)); }); return o; };
  const polys = [];
  const add = (g) => {
    if (g.type === 'Polygon') polys.push(g.arcs.map(ringOf));
    else if (g.type === 'MultiPolygon') g.arcs.forEach((p) => polys.push(p.map(ringOf)));
    else if (g.type === 'GeometryCollection') g.geometries.forEach(add);
  };
  add(topo.objects[objName]);
  return polys;
}
// Arcs shared by two geometries = interior borders.
function interiorArcs(topo, objName) {
  const arcs = topoArcs(topo);
  const owners = new Map();
  topo.objects[objName].geometries.forEach((g, gi) => {
    const walk = (a) => (Array.isArray(a) ? a.forEach(walk) : (() => { const k = a >= 0 ? a : ~a; if (!owners.has(k)) owners.set(k, new Set()); owners.get(k).add(gi); })());
    walk(g.arcs || []);
  });
  return [...owners].filter(([, s]) => s.size > 1).map(([k]) => arcs[k]);
}

// Compact relative path; drops points closer than minStep px; skips shapes fully outside the view.
function pathOf(v, lines, { closed, minStep = 1.5, minSize = 0 }) {
  const out = [];
  for (const off of v.offsets) {
    for (const line of lines) {
      const pts = line.map(([lon, lat]) => px(v, lon, lat, off));
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      pts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      if (x1 < -40 || x0 > v.W + 40 || y1 < -40 || y0 > v.H + 40) continue;
      if (Math.max(x1 - x0, y1 - y0) < minSize) continue;
      let lx = null, ly = null, s = '', n = 0;
      for (const [fx, fy] of pts) {
        const x = Math.round(Math.max(-30, Math.min(v.W + 30, fx))), y = Math.round(Math.max(-30, Math.min(v.H + 30, fy)));
        if (lx === null) { s = 'M' + x + ' ' + y + 'l'; lx = x; ly = y; continue; }
        const dx = x - lx, dy = y - ly;
        if (Math.abs(dx) + Math.abs(dy) < minStep) continue;
        s += dx + ' ' + dy + ' '; lx = x; ly = y; n++;
      }
      if (n >= (closed ? 3 : 1)) out.push(s.trim().replace(/ -/g, '-') + (closed ? 'z' : ''));
    }
  }
  return out.join('');
}

const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const land110 = polysOf(read(path.join(WA, 'land-110m.json')), 'land').flat();
const land50 = polysOf(read(path.join(WA, 'land-50m.json')), 'land').flat();
const countries110 = read(path.join(WA, 'countries-110m.json'));
const countries50 = read(path.join(WA, 'countries-50m.json'));
const states = read(path.join(UA, 'states-10m.json'));

// Lakes: keep big ones only.
const lakeRings = [];
(function walk(g) {
  if (!g) return;
  if (g.type === 'FeatureCollection') g.features.forEach(walk);
  else if (g.type === 'Feature') walk(g.geometry);
  else if (g.type === 'GeometryCollection') g.geometries.forEach(walk);
  else if (g.type === 'Polygon') lakeRings.push(g.coordinates[0]);
  else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => lakeRings.push(p[0]));
})(read(LAKES));

const C = {
  Seattle: [-122.33, 47.61], Portland: [-122.68, 45.52], Salem: [-123.03, 44.94], Eugene: [-123.09, 44.05], Medford: [-122.87, 42.33], Redding: [-122.39, 40.59],
  Sacramento: [-121.49, 38.58], SanFrancisco: [-122.42, 37.77], Bakersfield: [-119.02, 35.37], LosAngeles: [-118.24, 34.05], SanDiego: [-117.16, 32.72],
  Bellingham: [-122.48, 48.75], Barstow: [-117.02, 34.9], LasVegas: [-115.14, 36.17], SaltLakeCity: [-111.89, 40.76], Ogden: [-111.97, 41.22], Echo: [-111.43, 40.97],
  Tremonton: [-112.17, 41.71], TwinFalls: [-114.46, 42.56], IdahoFalls: [-112.03, 43.49], Butte: [-112.53, 46.0], GreatFalls: [-111.3, 47.5], Boise: [-116.2, 43.62],
  OntarioOR: [-116.96, 44.03], BakerCity: [-117.83, 44.77], LaGrande: [-118.09, 45.32], Pendleton: [-118.79, 45.67], Hermiston: [-119.29, 45.84], TheDalles: [-121.18, 45.6],
  Spokane: [-117.43, 47.66], CoeurDAlene: [-116.78, 47.68], Ritzville: [-118.38, 47.13], Pasco: [-119.1, 46.24], Missoula: [-114.0, 46.87], Bozeman: [-111.04, 45.68],
  Billings: [-108.5, 45.78], MilesCity: [-105.84, 46.41], Glendive: [-104.71, 47.1], Dickinson: [-102.79, 46.88], Bismarck: [-100.78, 46.81], Fargo: [-96.79, 46.88],
  StCloud: [-94.16, 45.56], Minneapolis: [-93.27, 44.98], EauClaire: [-91.5, 44.81], Tomah: [-90.5, 43.98], Duluth: [-92.1, 46.79], Madison: [-89.4, 43.07],
  Rockford: [-89.09, 42.27], Milwaukee: [-87.91, 43.04], Chicago: [-87.63, 41.88], Naperville: [-88.15, 41.75], Gary: [-87.35, 41.6], Detroit: [-83.05, 42.33],
  Toledo: [-83.54, 41.65], Cleveland: [-81.69, 41.5], Erie: [-80.09, 42.13], Buffalo: [-78.88, 42.89], Syracuse: [-76.15, 43.05], Albany: [-73.76, 42.65],
  Boston: [-71.06, 42.36], NewYork: [-74.0, 40.71], Philadelphia: [-75.17, 39.95], Baltimore: [-76.61, 39.29], Washington: [-77.04, 38.9], Richmond: [-77.44, 37.54],
  Fayetteville: [-78.88, 35.05], Florence: [-79.76, 34.2], Savannah: [-81.1, 32.08], Jacksonville: [-81.66, 30.33], Miami: [-80.19, 25.76], Orlando: [-81.38, 28.54],
  Tampa: [-82.46, 27.95], Tallahassee: [-84.28, 30.44], Mobile: [-88.04, 30.69], NewOrleans: [-90.07, 29.95], BatonRouge: [-91.15, 30.45], Houston: [-95.37, 29.76],
  SanAntonio: [-98.49, 29.42], Austin: [-97.74, 30.27], Laredo: [-99.51, 27.53], Dallas: [-96.8, 32.78], Shreveport: [-93.75, 32.52], Jackson: [-90.18, 32.3],
  Birmingham: [-86.8, 33.52], Montgomery: [-86.3, 32.37], Atlanta: [-84.39, 33.75], ColumbiaSC: [-81.03, 34.0], Chattanooga: [-85.31, 35.05], Knoxville: [-83.92, 35.96],
  Nashville: [-86.78, 36.16], Asheville: [-82.55, 35.6], Raleigh: [-78.64, 35.78], Wilmington: [-77.94, 34.23], Louisville: [-85.76, 38.25], Lexington: [-84.5, 38.04],
  Cincinnati: [-84.51, 39.1], Indianapolis: [-86.16, 39.77], Columbus: [-83.0, 39.96], Pittsburgh: [-79.99, 40.44], Breezewood: [-78.24, 40.0], StLouis: [-90.2, 38.63],
  KansasCity: [-94.58, 39.1], Topeka: [-95.68, 39.05], Salina: [-97.61, 38.84], Hays: [-99.33, 38.88], Goodland: [-101.71, 39.35], Limon: [-103.69, 39.26],
  Wichita: [-97.34, 37.69], OklahomaCity: [-97.52, 35.47], Amarillo: [-101.83, 35.22], Albuquerque: [-106.65, 35.08], Flagstaff: [-111.65, 35.2], Phoenix: [-112.07, 33.45],
  Tucson: [-110.97, 32.22], ElPaso: [-106.49, 31.76], Denver: [-104.99, 39.74], Cheyenne: [-104.82, 41.14], Laramie: [-105.59, 41.31], Rawlins: [-107.24, 41.79],
  RockSprings: [-109.2, 41.59], Casper: [-106.31, 42.87], BuffaloWY: [-106.7, 44.35], GrandJunction: [-108.55, 39.06], CoveFort: [-112.58, 38.6], Reno: [-119.81, 39.53],
  Winnemucca: [-117.74, 40.97], Elko: [-115.76, 40.83], Omaha: [-95.94, 41.26], Lincoln: [-96.7, 40.81], NorthPlatte: [-100.77, 41.12], DesMoines: [-93.6, 41.59],
  SiouxFalls: [-96.73, 43.55], RapidCity: [-103.23, 44.08], FortSmith: [-94.4, 35.39], LittleRock: [-92.29, 34.75], Memphis: [-90.05, 35.15], StJohnsbury: [-72.0, 44.4]
};
const I = {
  'I-5': ['SanDiego', 'LosAngeles', 'Bakersfield', 'Sacramento', 'Redding', 'Medford', 'Eugene', 'Salem', 'Portland', 'Seattle', 'Bellingham'],
  'I-10': ['LosAngeles', 'Phoenix', 'Tucson', 'ElPaso', 'SanAntonio', 'Houston', 'BatonRouge', 'NewOrleans', 'Mobile', 'Tallahassee', 'Jacksonville'],
  'I-15': ['SanDiego', 'Barstow', 'LasVegas', 'CoveFort', 'SaltLakeCity', 'Ogden', 'IdahoFalls', 'Butte', 'GreatFalls'],
  'I-20': ['Dallas', 'Shreveport', 'Jackson', 'Birmingham', 'Atlanta', 'ColumbiaSC', 'Florence'],
  'I-25': ['ElPaso', 'Albuquerque', 'Denver', 'Cheyenne', 'Casper', 'BuffaloWY'],
  'I-35': ['Laredo', 'SanAntonio', 'Austin', 'Dallas', 'OklahomaCity', 'Wichita', 'KansasCity', 'DesMoines', 'Minneapolis', 'Duluth'],
  'I-40': ['Barstow', 'Flagstaff', 'Albuquerque', 'Amarillo', 'OklahomaCity', 'FortSmith', 'LittleRock', 'Memphis', 'Nashville', 'Knoxville', 'Asheville', 'Raleigh', 'Wilmington'],
  'I-55': ['NewOrleans', 'Jackson', 'Memphis', 'StLouis', 'Chicago'],
  'I-65': ['Mobile', 'Montgomery', 'Birmingham', 'Nashville', 'Louisville', 'Indianapolis', 'Gary'],
  'I-70': ['CoveFort', 'GrandJunction', 'Denver', 'Limon', 'Goodland', 'Hays', 'Salina', 'Topeka', 'KansasCity', 'StLouis', 'Indianapolis', 'Columbus', 'Breezewood', 'Baltimore'],
  'I-75': ['Miami', 'Tampa', 'Atlanta', 'Chattanooga', 'Knoxville', 'Lexington', 'Cincinnati', 'Toledo', 'Detroit'],
  'I-80': ['SanFrancisco', 'Sacramento', 'Reno', 'Winnemucca', 'Elko', 'SaltLakeCity', 'Echo', 'RockSprings', 'Rawlins', 'Laramie', 'Cheyenne', 'NorthPlatte', 'Lincoln', 'Omaha', 'DesMoines', 'Chicago', 'Toledo', 'Cleveland', 'NewYork'],
  'I-84': ['Portland', 'TheDalles', 'Hermiston', 'Pendleton', 'LaGrande', 'BakerCity', 'OntarioOR', 'Boise', 'TwinFalls', 'Tremonton', 'Ogden', 'Echo'],
  'I-90': ['Seattle', 'Ritzville', 'Spokane', 'CoeurDAlene', 'Missoula', 'Butte', 'Bozeman', 'Billings', 'BuffaloWY', 'RapidCity', 'SiouxFalls', 'Madison', 'Rockford', 'Chicago', 'Toledo', 'Cleveland', 'Erie', 'Buffalo', 'Syracuse', 'Albany', 'Boston'],
  'I-94': ['Billings', 'MilesCity', 'Glendive', 'Dickinson', 'Bismarck', 'Fargo', 'StCloud', 'Minneapolis', 'EauClaire', 'Tomah', 'Madison', 'Milwaukee', 'Chicago', 'Detroit'],
  'I-95': ['Miami', 'Orlando', 'Jacksonville', 'Savannah', 'Florence', 'Fayetteville', 'Richmond', 'Washington', 'Baltimore', 'Philadelphia', 'NewYork', 'Boston'],
  'I-82': ['Ritzville', 'Pasco', 'Hermiston'],
  'I-29': ['KansasCity', 'Omaha', 'SiouxFalls', 'Fargo']
};
const SHIELDS = [['I-5', 'Medford', 'Redding'], ['I-80', 'Elko', 'Winnemucca'], ['I-90', 'RapidCity', 'BuffaloWY'], ['I-94', 'Bismarck', 'Dickinson'], ['I-84', 'Boise', 'TwinFalls'],
  ['I-40', 'Amarillo', 'Albuquerque'], ['I-70', 'Hays', 'Goodland'], ['I-10', 'ElPaso', 'Tucson'], ['I-95', 'Richmond', 'Fayetteville'], ['I-35', 'Wichita', 'OklahomaCity'], ['I-25', 'Casper', 'Cheyenne'], ['I-15', 'IdahoFalls', 'Butte']];
const CITY_LABELS = ['Seattle', 'SanFrancisco', 'LosAngeles', 'LasVegas', 'Phoenix', 'SaltLakeCity', 'Denver', 'Dallas', 'Houston', 'KansasCity', 'Minneapolis', 'StLouis', 'Atlanta', 'Miami', 'NewYork', 'Boston', 'Detroit', 'Boise', 'Billings', 'Nashville'];
const NICE = { SanFrancisco: 'San Francisco', LosAngeles: 'Los Angeles', LasVegas: 'Las Vegas', SaltLakeCity: 'Salt Lake City', KansasCity: 'Kansas City', StLouis: 'St. Louis', NewYork: 'New York' };

// Truck routes along interstates (city sequences), vendor -> Portland forwarder.
const ROUTES = {
  memphis: ['Memphis', 'LittleRock', 'FortSmith', 'OklahomaCity', 'Wichita', 'Salina', 'Hays', 'Goodland', 'Limon', 'Denver', 'Cheyenne', 'Laramie', 'Rawlins', 'RockSprings', 'Echo', 'Ogden', 'Tremonton', 'TwinFalls', 'Boise', 'OntarioOR', 'BakerCity', 'LaGrande', 'Pendleton', 'Hermiston', 'TheDalles', 'Portland'],
  naperville: ['Naperville', 'Rockford', 'Madison', 'Tomah', 'EauClaire', 'Minneapolis', 'StCloud', 'Fargo', 'Bismarck', 'Dickinson', 'Glendive', 'MilesCity', 'Billings', 'Bozeman', 'Butte', 'Missoula', 'CoeurDAlene', 'Spokane', 'Ritzville', 'Pasco', 'Hermiston', 'TheDalles', 'Portland'],
  baltimore: ['Baltimore', 'Breezewood', 'Columbus', 'Indianapolis', 'StLouis', 'KansasCity', 'Topeka', 'Salina', 'Hays', 'Goodland', 'Limon', 'Denver', 'Cheyenne', 'Laramie', 'Rawlins', 'RockSprings', 'Echo', 'Ogden', 'Tremonton', 'TwinFalls', 'Boise', 'OntarioOR', 'BakerCity', 'LaGrande', 'Pendleton', 'Hermiston', 'TheDalles', 'Portland']
};

const us = VIEWS.us, world = VIEWS.world;
const usLand = pathOf(us, land50, { closed: true, minStep: 2.5 });
const usLakes = pathOf(us, lakeRings, { closed: true, minStep: 1.5, minSize: 5 });
const usStates = pathOf(us, interiorArcs(states, 'states'), { closed: false, minStep: 1.5 });
const usBorders = pathOf(us, interiorArcs(countries50, 'countries'), { closed: false, minStep: 1.5 });
const usRoads = pathOf(us, Object.values(I).map((seq) => seq.map((c) => C[c])), { closed: false, minStep: 0.5 });
const result = {
  us: {
    W: us.W, H: us.H, land: usLand, lakes: usLakes, states: usStates, borders: usBorders, roads: usRoads,
    cities: CITY_LABELS.map((c) => ({ n: NICE[c] || c, p: pt(us, ...C[c]) })),
    shields: SHIELDS.map(([n, a, b]) => ({ n, p: pt(us, (C[a][0] + C[b][0]) / 2, (C[a][1] + C[b][1]) / 2) })),
    routes: Object.fromEntries(Object.entries(ROUTES).map(([k, seq]) => [k, seq.map((c) => pt(us, ...C[c]))])),
    hubs: { portland: pt(us, ...C.Portland), memphis: pt(us, ...C.Memphis), naperville: pt(us, ...C.Naperville), baltimore: pt(us, ...C.Baltimore) }
  },
  world: {
    W: world.W, H: world.H,
    land: pathOf(world, land110, { closed: true, minStep: 2 }),
    lakes: pathOf(world, lakeRings, { closed: true, minStep: 1.5, minSize: 6 }),
    borders: pathOf(world, interiorArcs(countries110, 'countries'), { closed: false, minStep: 1.5 })
  }
};
// Thailand last mile: port, customs, project sites, main highways.
const T = {
  Bangkok: [100.5, 13.75], Thonglor: [100.585, 13.732], Ayutthaya: [100.57, 14.35], Saraburi: [100.91, 14.53], NakhonRatchasima: [102.1, 14.97],
  Chonburi: [100.98, 13.36], LaemChabang: [100.88, 13.08], Pattaya: [100.88, 12.93], Sattahip: [100.92, 12.66], Rayong: [101.28, 12.68],
  Chanthaburi: [102.1, 12.61], Trat: [102.51, 12.24], SamutPrakan: [100.6, 13.6], NakhonPathom: [100.06, 13.82], Ratchaburi: [99.81, 13.54],
  Phetchaburi: [99.95, 13.11], HuaHin: [99.96, 12.57], Prachuap: [99.8, 11.81], Kanchanaburi: [99.53, 14.0], Suphanburi: [100.12, 14.47],
  NakhonSawan: [100.12, 15.7], Prachinburi: [101.37, 14.05], Aranyaprathet: [102.5, 13.69],
  Tak: [99.13, 16.87], Lampang: [99.49, 18.29], ChiangMai: [98.99, 18.79], ChiangRai: [99.83, 19.91], Phitsanulok: [100.26, 16.82],
  KhonKaen: [102.83, 16.44], UdonThani: [102.79, 17.41], NongKhai: [102.74, 17.88], Ubon: [104.86, 15.24], Chumphon: [99.18, 10.49], SuratThani: [99.32, 9.14],
  GulfEntry: [103.6, 8.7], GulfMid: [101.7, 11.0]
};
const TH_ROADS = [
  ['Bangkok', 'Ayutthaya', 'Saraburi'], ['Saraburi', 'NakhonRatchasima', 'KhonKaen', 'UdonThani', 'NongKhai'], ['Ayutthaya', 'NakhonSawan', 'Tak', 'Lampang', 'ChiangMai'],
  ['Lampang', 'ChiangRai'], ['NakhonSawan', 'Phitsanulok'], ['NakhonRatchasima', 'Ubon'],
  ['Bangkok', 'Chonburi', 'LaemChabang', 'Pattaya'], ['Bangkok', 'SamutPrakan', 'Chonburi', 'Pattaya', 'Sattahip', 'Rayong', 'Chanthaburi', 'Trat'],
  ['Bangkok', 'NakhonPathom', 'Ratchaburi', 'Phetchaburi', 'HuaHin', 'Prachuap', 'Chumphon', 'SuratThani'], ['NakhonPathom', 'Kanchanaburi'], ['Bangkok', 'Prachinburi', 'Aranyaprathet']
];
const TH_SHIELDS = [['1', 'NakhonSawan', 'Tak'], ['2', 'KhonKaen', 'UdonThani'], ['4', 'Prachuap', 'Chumphon'], ['3', 'Rayong', 'Chanthaburi'], ['24', 'NakhonRatchasima', 'Ubon']];
const TH_CITIES = [['ChiangMai', 'Chiang Mai'], ['ChiangRai', 'Chiang Rai'], ['Phitsanulok', 'Phitsanulok'], ['KhonKaen', 'Khon Kaen'], ['UdonThani', 'Udon Thani'],
  ['NakhonRatchasima', 'Nakhon Ratchasima'], ['Ubon', 'Ubon Ratchathani'], ['NakhonSawan', 'Nakhon Sawan'], ['Pattaya', 'Pattaya'], ['Chumphon', 'Chumphon'], ['SuratThani', 'Surat Thani'], ['Kanchanaburi', 'Kanchanaburi']];
const TH_COUNTRIES = [['Myanmar', 96.6, 17.5], ['Laos', 103.6, 19.6], ['Cambodia', 104.8, 12.8], ['Vietnam', 107.6, 15.3], ['Gulf of Thailand', 101.4, 10.3], ['Andaman Sea', 96.2, 11.5]];
const th = VIEWS.th;
const land10 = polysOf(read(path.join(WA, 'land-10m.json')), 'land').flat();
result.th = {
  W: th.W, H: th.H,
  land: pathOf(th, land10, { closed: true, minStep: 1.8, minSize: 3 }),
  lakes: pathOf(th, lakeRings, { closed: true, minStep: 1.5, minSize: 4 }),
  borders: pathOf(th, interiorArcs(countries50, 'countries'), { closed: false, minStep: 1.5 }),
  roads: pathOf(th, TH_ROADS.map((seq) => seq.map((c) => T[c])), { closed: false, minStep: 0.5 }),
  cities: TH_CITIES.map(([k, n]) => ({ n, p: pt(th, ...T[k]) })),
  regions: TH_COUNTRIES.map(([n, lon, lat]) => ({ n, p: pt(th, lon, lat) })),
  shields: TH_SHIELDS.map(([n, a, b]) => ({ n, p: pt(th, (T[a][0] + T[b][0]) / 2, (T[a][1] + T[b][1]) / 2) })),
  hubs: { port: pt(th, ...T.LaemChabang), bangkok: pt(th, ...T.Bangkok), thonglor: pt(th, ...T.Thonglor), huahin: pt(th, ...T.HuaHin) },
  routes: {
    approach: ['GulfEntry', 'GulfMid', 'LaemChabang'].map((c) => pt(th, ...T[c])),
    delivery: ['LaemChabang', 'Chonburi', 'Bangkok', 'Thonglor'].map((c) => pt(th, ...T[c])),
    huahin: ['LaemChabang', 'Chonburi', 'Bangkok', 'NakhonPathom', 'Ratchaburi', 'Phetchaburi', 'HuaHin'].map((c) => pt(th, ...T[c]))
  }
};
console.log('th', th.H, 'land', result.th.land.length, 'borders', result.th.borders.length, JSON.stringify(result.th.hubs));
fs.writeFileSync(OUT, JSON.stringify(result));
const kb = (s) => (s.length / 1024).toFixed(0) + 'KB';
console.log('us', us.H, 'land', kb(usLand), 'lakes', kb(usLakes), 'states', kb(usStates), 'borders', kb(usBorders), 'roads', kb(usRoads));
console.log('world land', kb(result.world.land), 'lakes', kb(result.world.lakes), 'borders', kb(result.world.borders));
console.log('total', (fs.statSync(OUT).size / 1024).toFixed(0) + 'KB');
console.log(JSON.stringify(result.us.hubs));
