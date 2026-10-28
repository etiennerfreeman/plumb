// Project site: location, true north, hardiness zone, real sun positions, and plant needs (sun + cold hardiness).
import * as THREE from 'three';

const D2R = Math.PI / 180, R2D = 180 / Math.PI;

export const WV_PLACES = [
  ['Portland', 45.5152, -122.6784], ['Beaverton', 45.4871, -122.8037], ['Hillsboro', 45.5229, -122.9898], ['Forest Grove', 45.5198, -123.1107], ['Tigard', 45.4312, -122.7715],
  ['Lake Oswego', 45.4207, -122.6706], ['West Linn', 45.3657, -122.6123], ['Oregon City', 45.3573, -122.6068], ['Sherwood', 45.3565, -122.8401], ['Wilsonville', 45.2998, -122.7737],
  ['Newberg', 45.3001, -122.9732], ['Dundee', 45.2779, -123.0101], ['Carlton', 45.2943, -123.1765], ['McMinnville', 45.2101, -123.1987], ['Sheridan', 45.0993, -123.3948],
  ['Canby', 45.2629, -122.6926], ['Woodburn', 45.1437, -122.8554], ['Mt. Angel', 45.0679, -122.8001], ['Silverton', 45.0051, -122.7834], ['Keizer', 44.9901, -123.0262],
  ['Salem', 44.9429, -123.0351], ['Dallas', 44.9193, -123.3170], ['Monmouth', 44.8485, -123.2340], ['Independence', 44.8512, -123.1868], ['Stayton', 44.8007, -122.7940],
  ['Albany', 44.6365, -123.1059], ['Corvallis', 44.5646, -123.2620], ['Philomath', 44.5401, -123.3676], ['Lebanon', 44.5365, -122.9060], ['Sweet Home', 44.3976, -122.7359],
  ['Junction City', 44.2190, -123.2056], ['Eugene', 44.0521, -123.0868], ['Springfield', 44.0462, -123.0220], ['Cottage Grove', 43.7976, -123.0595],
];
export const ZONES = ['4a', '4b', '5a', '5b', '6a', '6b', '7a', '7b', '8a', '8b', '9a', '9b', '10a', '10b'];
export const zoneNum = (z) => { if (z == null || z === '') return null; if (typeof z === 'number') return z; const m = String(z).match(/^(\d+)([ab])?$/); return m ? +m[1] + (m[2] === 'b' ? 0.5 : 0) : null; };

export const siteOf = (model) => model.settings.site || null;

// ---------- sun position (NOAA solar calculator) ----------
function isDST(y, m, d) { // US rules: second Sunday of March to first Sunday of November
  const nth = (mon, n) => { const first = new Date(Date.UTC(y, mon, 1)).getUTCDay(); return 1 + ((7 - first) % 7) + (n - 1) * 7; };
  if (m < 2 || m > 10) return false; if (m > 2 && m < 10) return true;
  return m === 2 ? d >= nth(2, 2) : d < nth(10, 1);
}
export function tzOffset(site, y, m, d) { const std = site.tz ?? Math.round(site.lon / 15); return std + (site.dst !== false && isDST(y, m, d) ? 1 : 0); }
// clock time (local, hours) on a date → { az (deg from north, clockwise), el (deg) }
export function solarPosition(lat, lon, y, m, d, hours, tz) {
  const t0 = Date.UTC(y, m, d) / 86400000 + 2440587.5 + (hours - tz) / 24; // Julian day
  const T = (t0 - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const Mg = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(Mg * D2R) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mg * D2R) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mg * D2R) * 0.000289;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * T) * D2R);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos((125.04 - 1934.136 * T) * D2R);
  const dec = Math.asin(Math.sin(eps * D2R) * Math.sin(lam * D2R));
  const yv = Math.tan((eps / 2) * D2R) ** 2;
  const eqt = 4 * R2D * (yv * Math.sin(2 * L0 * D2R) - 2 * e * Math.sin(Mg * D2R) + 4 * e * yv * Math.sin(Mg * D2R) * Math.cos(2 * L0 * D2R) - 0.5 * yv * yv * Math.sin(4 * L0 * D2R) - 1.25 * e * e * Math.sin(2 * Mg * D2R));
  const tst = (((hours * 60 + eqt + 4 * lon - 60 * tz) % 1440) + 1440) % 1440;
  const ha = tst / 4 < 0 ? tst / 4 + 180 : tst / 4 - 180;
  const phi = lat * D2R;
  const cosZ = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha * D2R);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZ)));
  let az = Math.acos(Math.max(-1, Math.min(1, (Math.sin(phi) * Math.cos(zen) - Math.sin(dec)) / (Math.cos(phi) * Math.sin(zen))))) * R2D;
  az = ha > 0 ? (az + 180) % 360 : (540 - az) % 360;
  return { az, el: 90 - zen * R2D };
}
// direction toward the sun in model coordinates (+x east, +y north unless the site says north is rotated)
export function sunDir(site, az, el) {
  const a = (az - (site?.north || 0)) * D2R; const c = Math.cos(el * D2R);
  return new THREE.Vector3(Math.sin(a) * c, Math.cos(a) * c, Math.sin(el * D2R)).normalize();
}
export function sunAt(site, month, day, hours) {
  const y = new Date().getFullYear(); const tz = tzOffset(site, y, month - 1, day);
  const p = solarPosition(site.lat, site.lon, y, month - 1, day, hours, tz);
  return { ...p, dir: sunDir(site, p.az, p.el) };
}

// ---------- what plants need ----------
// sun: F full sun (6+ h), FP sun to part shade (4+ h), P part shade (2–6 h, afternoon shade), PS part shade to shade (≤5 h), S shade (≤3 h), A adaptable
export const SUN_NEEDS = { F: 'Full sun', FP: 'Sun to part shade', P: 'Part shade', PS: 'Part shade to shade', S: 'Shade', A: 'Sun or shade' };
const G = {
  Albizia: 'F6', Alnus: 'F4', Amelanchier: 'FP4', Arbutus: 'F7', Carpinus: 'FP5', Cercidiphyllum: 'FP4', Cercis: 'FP5', Chionanthus: 'FP4', Chitalpa: 'F6', Cladrastis: 'F4', Cornus: 'FP5', Crataegus: 'F4', Fagus: 'FP4', Fraxinus: 'F4', Ginkgo: 'F3', Gymnocladus: 'F4', Liquidambar: 'F5', Magnolia: 'FP5', Malus: 'F4', Morus: 'F5', Nyssa: 'F4', Oxydendrum: 'FP5', Parrotia: 'FP5', Pistacia: 'F6', Populus: 'F3', Prunus: 'F5', Pyrus: 'F5', Quercus: 'F5', Rhamnus: 'FP6', Salix: 'F4', Sequoiadendron: 'F6', Styrax: 'FP5', Syringa: 'F3', Tilia: 'F3', Zelkova: 'F5', Eucalyptus: 'F8', Olea: 'F8.5', Myrica: 'FP7', Lagerstroemia: 'F7', Hamamelis: 'FP5', Acer: 'F4',
  Abies: 'F5', Araucaria: 'F7', Calocedrus: 'F5', Cedrus: 'F6', Chamaecyparis: 'FP5', Cryptomeria: 'FP6', Cupressus: 'F7', Juniperus: 'F4', Picea: 'F3', Pinus: 'F4', Podocarpus: 'FP7', Pseudotsuga: 'F5', Sciadopitys: 'FP5', Sequoia: 'F7', Taxus: 'A5', Thuja: 'FP4', Tsuga: 'PS4', Cephalotaxus: 'PS6',
  Trachycarpus: 'FP7', Chamaerops: 'F8', Musa: 'FP5',
  Callicarpa: 'FP5', Chaenomeles: 'F5', Cotinus: 'F5', Diervilla: 'FP4', Euonymus: 'FP5', Forsythia: 'F5', Fothergilla: 'FP5', Fuchsia: 'P7', Holodiscus: 'FP5', Hydrangea: 'P5', Hibiscus: 'F5', Oemleria: 'PS6', Philadelphus: 'FP4', Physocarpus: 'F3', Potentilla: 'F3', Rhododendron: 'P5', Ribes: 'FP6', Rosa: 'F5', Rubus: 'FP5', Sambucus: 'FP4', Spiraea: 'F4', Symphoricarpos: 'A3', Vaccinium: 'F4', Viburnum: 'FP5', Weigela: 'F5', Buddleja: 'F6', Berberis: 'F5',
  Abelia: 'FP6', Arctostaphylos: 'F7', Aucuba: 'PS7', Azalea: 'P6', Buxus: 'FP5', Calluna: 'F5', Camellia: 'P7', Carpenteria: 'F8', Ceanothus: 'F8', Choisya: 'FP8', Cistus: 'F8', Cotoneaster: 'F5', Daphne: 'P6', Elaeagnus: 'F7', Erica: 'F6', Escallonia: 'F7', Feijoa: 'F8', Gardenia: 'P8', Gaultheria: 'PS6', Genista: 'F7', Ilex: 'FP5', Kalmia: 'P5', Leucothoe: 'PS5', Ligustrum: 'F6', Lonicera: 'FP6', Loropetalum: 'FP7', Mahonia: 'FP5', Nandina: 'FP6', Osmanthus: 'FP7', Pieris: 'P5', Photinia: 'F7', Pittosporum: 'F8', Rosmarinus: 'F7', Sarcococca: 'S6', Skimmia: 'S7', Teucrium: 'F5', Phlomis: 'F7', Lavandula: 'F5',
  Acanthus: 'FP7', Achillea: 'F3', Agapanthus: 'F7.5', Agastache: 'F6', Alstroemeria: 'FP7', Anemone: 'FP5', Aquilegia: 'FP3', Armeria: 'F4', Asarum: 'S4', Aspidistra: 'S7', Aster: 'F4', Symphyotrichum: 'F4', Astilbe: 'P4', Bergenia: 'FP4', Campanula: 'FP4', Camassia: 'F4', Canna: 'F8', Convallaria: 'PS3', Coreopsis: 'F4', Crocosmia: 'F6', Dianthus: 'F4', Dicentra: 'PS3', Lamprocapnos: 'PS3', Digitalis: 'P4', Echinacea: 'F3', Erigeron: 'F5', Eriophyllum: 'F5', Euphorbia: 'F6', Fragaria: 'F5', Gaura: 'F6', Geranium: 'FP4', Helenium: 'F4', Helianthemum: 'F5', Hemerocallis: 'F3', Heuchera: 'P4', Hosta: 'PS3', Iris: 'F4', Kniphofia: 'F6', Liatris: 'F3', Ligularia: 'PS4', Lithodora: 'FP7', Lupinus: 'F4', Monarda: 'F4', Nepeta: 'F3', Oxalis: 'S7', Paeonia: 'F3', Penstemon: 'F6', Perovskia: 'F5', Phlox: 'F3', Rudbeckia: 'F4', Salvia: 'F6', Scabiosa: 'F4', Leucanthemum: 'F5', Sidalcea: 'F5', Solidago: 'F4', Stachys: 'F4', Tellima: 'PS4', Tolmiea: 'S7', Tradescantia: 'FP4', Trillium: 'S5', Vancouveria: 'S5', Verbena: 'F7', Achlys: 'S6', Maianthemum: 'S4', Zantedeschia: 'FP8', Allium: 'F4', Rheum: 'F3',
  Acorus: 'FP6', Calamagrostis: 'F4', Carex: 'A5', Cortaderia: 'F7', Danthonia: 'F5', Deschampsia: 'FP4', Elymus: 'F4', Equisetum: 'A4', Festuca: 'F4', Hakonechloa: 'P5', Helictotrichon: 'F4', Juncus: 'FP4', Liriope: 'FP6', Miscanthus: 'F5', Ophiopogon: 'FP6', Panicum: 'F4', Pennisetum: 'F6', Schoenoplectus: 'F5', Sesleria: 'FP5', Nassella: 'F7', Cymbopogon: 'F10',
  Polystichum: 'S5', Blechnum: 'S5', Athyrium: 'S4', Adiantum: 'S3', Polypodium: 'S5', Matteuccia: 'PS3',
  Ajuga: 'PS4', Delosperma: 'F6', Isotoma: 'FP6', Mentha: 'FP4', Muehlenbeckia: 'FP7', Pachysandra: 'S5', Sagina: 'FP4', Sedum: 'F4', Sempervivum: 'F4', Thymus: 'F5', Vinca: 'PS5', Viola: 'PS5',
  Clematis: 'F4', Parthenocissus: 'A4', Fallopia: 'F4', Trachelospermum: 'FP8', Vitis: 'F5', Wisteria: 'F5',
  Agave: 'F8', Hesperaloe: 'F6', Phormium: 'FP8', Yucca: 'F5', Fargesia: 'P5', Ficus: 'F7', Diospyros: 'F6', Citrus: 'F9',
};
const SPECIES = {
  'Acer palmatum': 'FP5', 'Acer circinatum': 'FP6', 'Acer macrophyllum': 'F5', 'Acer griseum': 'FP4', 'Magnolia grandiflora': 'F7', 'Prunus laurocerasus': 'FP6', 'Prunus lusitanica': 'FP7',
  'Vaccinium ovatum': 'PS7', 'Vaccinium parvifolium': 'PS6', 'Gaultheria procumbens': 'PS3', 'Mahonia nervosa': 'PS5', 'Polystichum munitum': 'S5', 'Arctostaphylos uva-ursi': 'F2',
  'Hydrangea anomala': 'PS4', 'Hydrangea petiolaris': 'PS4', 'Hydrangea paniculata': 'FP3', 'Hydrangea quercifolia': 'FP5', 'Lonicera nitida': 'FP7', 'Lonicera ciliosa': 'FP5', 'Cornus sericea': 'FP3', 'Cornus nuttallii': 'P7',
  'Rubus calycinoides': 'FP7', 'Rubus parviflorus': 'PS3', 'Rubus spectabilis': 'PS4', 'Ribes sanguineum': 'FP6', 'Symphoricarpos albus': 'A3', 'Taxus brevifolia': 'PS6', 'Thuja plicata': 'FP5',
  'Fuchsia magellanica': 'P6.5', 'Euonymus alatus': 'FP4', 'Yucca filamentosa': 'F4', 'Agave americana': 'F8.5', 'Cistus × purpureus': 'F8',
};
const parseNeed = (s) => { const m = String(s).match(/^([A-Z]+)([\d.]+)$/); return m ? { sun: m[1], zmin: +m[2] } : null; };
// what a plant needs (your card's values win over Plumb's defaults)
export function plantNeeds(pl, info = {}) {
  const bot = (pl.bot || '').replace(/['‘’].*$/, '').trim(); const words = bot.split(/\s+/);
  let n = parseNeed(SPECIES[words.slice(0, 2).join(' ')] || '') || parseNeed(G[words[0]] || '');
  if (pl.cat === 'SD' && words[0] === 'Rhododendron' && n) n = { ...n, sun: 'FP' };
  if (/Arp/.test(pl.bot || '') && words[0] === 'Rosmarinus') n = { sun: 'F', zmin: 6 };
  if (!n) n = { sun: { FE: 'S', GC: 'FP' }[pl.cat] || 'FP', zmin: null, guess: true };
  return { sun: info.sun || n.sun, zmin: info.zmin != null && info.zmin !== '' ? zoneNum(info.zmin) : n.zmin, guess: !!n.guess && !info.sun };
}
const H_RULES = { F: [6, 99], FP: [4, 99], P: [2, 7], PS: [0, 6], S: [0, 4], A: [0, 99] };
// verdict for measured sun hours and the site's zone
export function judge(needs, hours, siteZone) {
  const out = []; const [lo, hi] = H_RULES[needs.sun] || [0, 99];
  if (hours != null) { if (hours < lo - 0.5) out.push({ kind: 'shady', text: `${hours.toFixed(1)} h sun; wants ${lo}+ h` }); else if (hours > hi + 0.5) out.push({ kind: 'sunny', text: `${hours.toFixed(1)} h sun; wants ${hi} h or less` }); }
  const z = zoneNum(siteZone); if (z != null && needs.zmin != null && needs.zmin > z) out.push({ kind: 'cold', text: `Hardy to zone ${needs.zmin % 1 ? Math.floor(needs.zmin) + 'b' : needs.zmin + 'a'}; site is ${siteZone}` });
  return out;
}

// ---------- online lookups (Mac app or online browser) ----------
export async function geocode(q) {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&countrycodes=us&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('Address search is unavailable right now.');
  return (await r.json()).map((x) => ({ name: x.display_name, lat: +x.lat, lon: +x.lon, zip: x.address?.postcode || '' }));
}
export async function reverseZip(lat, lon) {
  try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=16&addressdetails=1`); const j = await r.json(); return { zip: (j.address?.postcode || '').slice(0, 5), name: [j.address?.road, j.address?.city || j.address?.town || j.address?.village].filter(Boolean).join(', ') }; } catch (e) { return { zip: '', name: '' }; }
}
export async function zoneForZip(zip) {
  if (!/^\d{5}$/.test(zip || '')) return null;
  try { const r = await fetch(`https://phzmapi.org/${zip}.json`); if (!r.ok) return null; const j = await r.json(); return j.zone || null; } catch (e) { return null; }
}
