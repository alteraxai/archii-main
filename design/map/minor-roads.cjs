// Extra waypoints and the faint town dots for the live map's USA view. Used by geo2.cjs.
const EXTRA_CITIES = {
  Charleston_WV: [-81.63, 38.35], Huntington: [-82.45, 38.42], Roanoke: [-79.94, 37.27], Charlotte: [-80.84, 35.23], Greensboro: [-79.79, 36.07], GreenvilleSC: [-82.4, 34.85],
  Macon: [-83.63, 32.84], Ocala: [-82.14, 29.19], Gainesville: [-82.32, 29.65], Daytona: [-81.02, 29.21], Hattiesburg: [-89.29, 31.33], Meridian: [-88.7, 32.36], Tupelo: [-88.7, 34.26],
  Paducah: [-88.6, 37.08], CapeGirardeau: [-89.52, 37.31], SpringfieldMO: [-93.29, 37.21], Joplin: [-94.51, 37.08], Tulsa: [-95.99, 36.15], FortWorth: [-97.33, 32.75],
  WichitaFalls: [-98.49, 33.91], Abilene: [-99.73, 32.45], Midland: [-102.08, 32.0], Pecos: [-103.5, 31.42], Lubbock: [-101.86, 33.58], CorpusChristi: [-97.4, 27.8],
  Texarkana: [-94.05, 33.43], Alexandria: [-92.45, 31.31], Lafayette: [-92.02, 30.22], DodgeCity: [-100.02, 37.76], Pueblo: [-104.61, 38.27], ColoradoSprings: [-104.82, 38.83],
  SantaFe: [-105.94, 35.69], Yuma: [-114.62, 32.69], Kingman: [-114.05, 35.19], JacksonWY: [-110.76, 43.48], Cody: [-109.06, 44.53],
  Havre: [-109.68, 48.55], Kalispell: [-114.31, 48.2], Helena: [-112.04, 46.59], Minot: [-101.29, 48.23], GrandForks: [-97.03, 47.93], Aberdeen: [-98.49, 45.46],
  Pierre: [-100.35, 44.37], SiouxCity: [-96.4, 42.5], CedarRapids: [-91.67, 41.98], Davenport: [-90.58, 41.52], Peoria: [-89.59, 40.69], Champaign: [-88.24, 40.12],
  FortWayne: [-85.14, 41.08], GrandRapids: [-85.67, 42.96], Lansing: [-84.56, 42.73], TraverseCity: [-85.62, 44.76], GreenBay: [-88.02, 44.51], Wausau: [-89.63, 44.96],
  Akron: [-81.52, 41.08], Harrisburg: [-76.88, 40.27], Scranton: [-75.66, 41.41], Hartford: [-72.68, 41.76], Providence: [-71.41, 41.82],
  PortlandME: [-70.26, 43.66], Bangor: [-68.77, 44.8], Manchester: [-71.46, 43.0], Burlington: [-73.21, 44.48], Yakima: [-120.51, 46.6], Bend: [-121.31, 44.06],
  KlamathFalls: [-121.78, 42.22], Fresno: [-119.79, 36.74], SantaBarbara: [-119.7, 34.42], Bishop: [-118.4, 37.36], Tonopah: [-117.23, 38.07], Lewiston: [-117.02, 46.42],
  Pocatello: [-112.45, 42.87], Roswell: [-104.52, 33.39], Norfolk: [-76.29, 36.85], CharlestonSC: [-79.93, 32.78], Olympia: [-122.9, 47.04],
  Eureka: [-124.16, 40.8], Gallup: [-108.74, 35.53], Sheridan: [-106.96, 44.8], Waco: [-97.15, 31.55], Valdosta: [-83.28, 30.83], LasCruces: [-106.78, 32.32],
  Pensacola: [-87.22, 30.42], Huntsville: [-86.59, 34.73], Evansville: [-87.57, 37.97], Beaumont: [-94.1, 30.08], Tyler: [-95.3, 32.35], Augusta: [-81.97, 33.47], GreenvilleMS: [-91.06, 33.41]
};

// Towns: small faint dots with no names.
const TOWNS = ['Bellingham', 'Spokane', 'Yakima', 'Bend', 'KlamathFalls', 'Eureka', 'Fresno', 'Reno', 'Tonopah', 'Kingman', 'Yuma', 'Flagstaff', 'Albuquerque', 'SantaFe', 'Roswell', 'Lubbock', 'Midland', 'Abilene',
  'Waco', 'CorpusChristi', 'Tulsa', 'Wichita', 'DodgeCity', 'Pueblo', 'ColoradoSprings', 'Cheyenne', 'Casper', 'Bismarck', 'Fargo', 'Minot', 'GrandForks', 'Aberdeen', 'Pierre', 'SiouxFalls', 'Omaha', 'DesMoines',
  'CedarRapids', 'Madison', 'GreenBay', 'GrandRapids', 'FortWayne', 'Indianapolis', 'Columbus', 'Pittsburgh', 'Harrisburg', 'Albany', 'Hartford', 'Providence', 'PortlandME', 'Richmond', 'Charlotte', 'Greensboro',
  'CharlestonSC', 'Savannah', 'Jacksonville', 'Orlando', 'Tallahassee', 'Montgomery', 'Birmingham', 'Jackson', 'NewOrleans', 'BatonRouge', 'LittleRock', 'Memphis', 'Louisville', 'Knoxville', 'Cincinnati', 'Cleveland'];

module.exports = { EXTRA_CITIES, TOWNS };
