// Plant form: a species "profile" (crown silhouette, branching, texture, flowers, bark) and the crown model built from it.
// One crown model per species drives the 3D plant, the plan symbol outline and the marker rendering, so they always agree.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(seed) { let s = seed || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export { hashStr };

// ---------- character (from the plant record) ----------
const FORM_CHAR = {
  round: { habit: 'mound', tex: 'medium', open: false, stems: 1 }, spreading: { habit: 'layered', tex: 'fine', open: true, stems: 1 },
  columnar: { habit: 'column', tex: 'fine', open: false, stems: 1, evergreen: true }, conifer: { habit: 'tiered', tex: 'needle', open: false, evergreen: true },
  palm: { habit: 'fronds', tex: 'coarse', open: true }, shrub: { habit: 'mound', tex: 'medium', open: false, stems: 1 },
  grass: { habit: 'clump', tex: 'fine' }, spiky: { habit: 'rosette', tex: 'coarse' }, groundcover: { habit: 'mat', tex: 'fine' },
};
export function plantChar(pl) { return { stems: 1, bloomAmt: 0.45, ...(FORM_CHAR[pl.form] || FORM_CHAR.round), ...(pl.char || {}), bloom: pl.bloom || null }; }
export const isTree = (pl) => ['Tree', 'Conifer', 'Palm'].includes(pl.type) || ['round', 'spreading', 'columnar', 'conifer', 'palm'].includes(pl.form);

// ---------- species profiles: how real plants grow, by genus / species / cultivar ----------
// shape: crown silhouette in elevation. conifer: needle conifer type. flower: how blooms show. grass: blade habit.
const RULES = [
  [/acer palmatum dissectum/, { shape: 'cascade', base: 0, tex: 'fine', stems: 3, limbs: 'twisted' }],
  [/acer palmatum.*(sango|seiryu)/, { shape: 'vase', base: 0.15, tex: 'fine', stems: 3, bark: '#c4553d' }],
  [/acer palmatum.*(crimson sentry|shishigashira)/, { shape: 'column', base: 0.08 }],
  [/acer palmatum/, { shape: 'broad', base: 0.15, tex: 'fine', stems: 3, density: 0.85, layered: true }],
  [/acer circinatum/, { shape: 'irregular', base: 0.12, stems: 4, density: 0.6, tex: 'fine' }],
  [/acer macrophyllum/, { shape: 'broad', base: 0.28, tex: 'coarse', density: 0.85 }],
  [/acer griseum/, { shape: 'oval', base: 0.3, density: 0.75, bark: '#a5532f' }],
  [/acer (rubrum|x freemanii|saccharum)/, { shape: 'oval', base: 0.3 }],
  [/acer tataricum/, { shape: 'round', base: 0.2, stems: 3 }],
  [/acer (platanoides|truncatum)/, { shape: 'round', base: 0.3 }],
  [/quercus (garryana|kelloggii)/, { shape: 'broad', base: 0.3, density: 0.66, tex: 'medium', gnarled: true, limbs: 'crooked' }],
  [/quercus palustris/, { shape: 'pyramid', base: 0.18, droop: true }],
  [/quercus rubra/, { shape: 'broad', base: 0.3, tex: 'coarse' }],
  [/cercis.*(ruby falls|lavender twist|heartbreaker)/, { shape: 'weeping', base: 0.25, flower: 'cover' }],
  [/cercis/, { shape: 'umbrella', base: 0.22, stems: 3, flower: 'cover', density: 0.8 }],
  [/cornus (kousa|x rutgersensis|florida|nuttallii)|eddie/, { shape: 'broad', base: 0.18, stems: 2, layered: true, flower: 'cover' }],
  [/cornus kousa.*snow towers/, { shape: 'column', flower: 'cover' }],
  [/cornus (sericea|alba)/, { shape: 'vase', stems: 6, bark: '#a33a2c', twiggy: true }],
  [/cornus sericea.*flaviramea/, { bark: '#b8a23a' }],
  [/magnolia grandiflora/, { shape: 'oval', base: 0.03, tex: 'coarse', flower: 'cluster' }],
  [/magnolia macrophylla/, { shape: 'umbrella', base: 0.3, tex: 'coarse', density: 0.6 }],
  [/^magnolia/, { shape: 'vase', base: 0.15, stems: 3, flower: 'cover', density: 0.8 }],
  [/prunus.*(snow fountain|weeping|pendula)/, { shape: 'weeping', base: 0.35, flower: 'cover' }],
  [/prunus (serrulata|x yedoensis|sargentii)|prunus okame/, { shape: 'umbrella', base: 0.28, flower: 'cover', limbs: 'ascending', bark: '#5a3b33' }],
  [/prunus emarginata/, { shape: 'oval', base: 0.3, density: 0.6, flower: 'cluster' }],
  [/prunus cerasifera/, { shape: 'round', base: 0.25, flower: 'cover' }],
  [/prunus (laurocerasus|lusitanica)/, { shape: 'round', base: 0, tex: 'coarse' }],
  [/pyrus calleryana.*chanticleer/, { shape: 'column', flower: 'cover' }],
  [/pyrus calleryana/, { shape: 'oval', base: 0.25, flower: 'cover' }],
  [/ginkgo/, { shape: 'pyramid', base: 0.22, density: 0.8, tex: 'medium' }],
  [/liquidambar|nyssa|cercidiphyllum|alnus/, { shape: 'pyramid', base: 0.25 }],
  [/tilia/, { shape: 'pyramid', base: 0.25, tex: 'medium' }],
  [/zelkova/, { shape: 'vase', base: 0.3 }],
  [/styrax.*weeping|styrax.*marley/, { shape: 'weeping', base: 0.25, flower: 'cover' }],
  [/styrax/, { shape: 'tiers', tiers: 3, base: 0.2, flower: 'cover' }],
  [/lagerstroemia/, { shape: 'oval', base: 0.4, stems: 5, bark: '#b48463', flower: 'cover', limbs: 'ascending' }],
  [/lagerstroemia.*natchez/, { bark: '#c4865a' }],
  [/fraxinus/, { shape: 'oval', base: 0.3, density: 0.75, tex: 'fine' }],
  [/(parrotia|fagus|carpinus|populus tremula erecta)/, { shape: 'column', base: 0.06 }],
  [/gymnocladus/, { shape: 'irregular', base: 0.35, density: 0.45, tex: 'coarse' }],
  [/oxydendrum/, { shape: 'pyramid', base: 0.2, flower: 'cluster' }],
  [/amelanchier/, { shape: 'vase', base: 0.1, stems: 5, flower: 'cover' }],
  [/malus/, { shape: 'round', base: 0.25, flower: 'cover' }],
  [/syringa reticulata/, { shape: 'round', base: 0.25, flower: 'cluster' }],
  [/albizia/, { shape: 'umbrella', base: 0.35, tex: 'fine', flower: 'cover', flat: true }],
  [/salix babylonica/, { shape: 'weeping', base: 0.25, tex: 'fine', curtain: true, limbs: 'crooked' }],
  [/populus tremuloides/, { shape: 'oval', base: 0.35, density: 0.6, bark: '#d8d4c4' }],
  [/arbutus menziesii/, { shape: 'irregular', base: 0.3, density: 0.7, bark: '#9c3b22', stems: 2 }],
  [/olea/, { shape: 'irregular', base: 0.25, density: 0.55, stems: 2, gnarled: true }],
  [/eucalyptus/, { shape: 'irregular', base: 0.3, density: 0.5, bark: '#c9c2b0' }],
  [/chitalpa|chionanthus|cladrastis/, { shape: 'broad', base: 0.22, flower: 'cover' }],
  [/crataegus|morus|diospyros|rhamnus|malus fusca/, { shape: 'round', base: 0.25 }],
  [/ficus carica/, { shape: 'broad', base: 0.1, stems: 3, tex: 'coarse' }],
  // conifers
  [/pseudotsuga/, { shape: 'pyramid', conifer: 'douglas', base: 0.02 }],
  [/abies/, { shape: 'spire', conifer: 'fir', base: 0.05 }],
  [/picea.*(nidiformis|globosa)/, { shape: 'flatdome', conifer: 'spruce', base: 0 }],
  [/picea glauca conica/, { shape: 'spire', conifer: 'scale', base: 0 }],
  [/picea/, { shape: 'pyramid', conifer: 'spruce', base: 0.04 }],
  [/^tsuga/, { shape: 'pyramid', conifer: 'hemlock', base: 0.08 }],
  [/(thuja|calocedrus|cupressus x leylandii|chamaecyparis nootkatensis|chamaecyparis lawsoniana)/, { shape: 'pyramid', conifer: 'scale', base: 0.03 }],
  [/^thuja plicata *$|chamaecyparis nootkatensis *$/, { shape: 'pyramid', conifer: 'redcedar', base: 0.04 }],
  [/thuja occidentalis.*(rheingold|tom thumb)/, { shape: 'round', conifer: 'scale', base: 0 }],
  [/chamaecyparis obtusa.*(nana|compacta|kosteri|hage)/, { shape: 'flatdome', conifer: 'fan', base: 0 }],
  [/chamaecyparis obtusa/, { shape: 'pyramid', conifer: 'fan', base: 0.05 }],
  [/chamaecyparis pisifera/, { shape: 'round', conifer: 'mop', base: 0 }],
  [/cedrus.*(pendula|weeping)/, { shape: 'weeping', conifer: 'cedar', base: 0.05 }],
  [/cedrus/, { shape: 'pyramid', conifer: 'cedar', base: 0.06 }],
  [/sequoia/, { shape: 'spire', conifer: 'scale', base: 0.08, bark: '#8a4a30' }],
  [/sequoiadendron.*pendul/, { shape: 'column', conifer: 'scale', base: 0.02, bark: '#8a4a30' }],
  [/pinus ponderosa/, { shape: 'oval', conifer: 'pine', base: 0.5, bark: '#a8693e' }],
  [/pinus (strobus fastigiata|flexilis)/, { shape: 'pyramid', conifer: 'pine', base: 0.08 }],
  [/pinus strobus pendula/, { shape: 'weeping', conifer: 'pine', base: 0.05 }],
  [/pinus mugo/, { shape: 'flatdome', conifer: 'pine', base: 0 }],
  [/pinus/, { shape: 'irregular', conifer: 'pine', base: 0.3, density: 0.7 }],
  [/araucaria/, { shape: 'pyramid', conifer: 'arms', base: 0.15 }],
  [/cryptomeria japonica (compressa|mushroom)/, { shape: 'round', conifer: 'scale', base: 0 }],
  [/cryptomeria|sciadopitys|cephalotaxus.*fastigiata/, { shape: 'pyramid', conifer: 'scale', base: 0.05 }],
  [/taxus brevifolia/, { shape: 'irregular', conifer: 'scale', base: 0.2, density: 0.6 }],
  [/juniperus chinensis torulosa/, { shape: 'irregular', conifer: 'tufts', base: 0.05 }],
  [/juniperus (scopulorum|chinensis pencil)|cupressus sempervirens|cupressus macrocarpa|cupressus arizonica|taxus baccata/, { shape: 'column', conifer: 'scale', base: 0.02 }],
  // shrubs
  [/(buxus|ilex crenata|euonymus japonicus microphyllus|taxus x media densiformis|pittosporum tenuifolium|lonicera nitida)/, { shape: 'round', tex: 'fine', clipped: true }],
  [/(azalea|rhododendron.*pjm)/, { shape: 'round', tex: 'fine', flower: 'cover' }],
  [/rhododendron occidentale/, { shape: 'vase', tex: 'medium', density: 0.6, flower: 'cover' }],
  [/rhododendron/, { shape: 'round', tex: 'coarse', density: 0.85, flower: 'cover' }],
  [/(kalmia|pieris|camellia|leucothoe|skimmia|sarcococca|daphne)/, { shape: 'round', tex: 'medium', flower: 'cluster' }],
  [/hydrangea (macrophylla|arborescens)/, { shape: 'round', tex: 'coarse', flower: 'ball' }],
  [/hydrangea (paniculata|quercifolia)/, { shape: 'vase', tex: 'coarse', flower: 'cone' }],
  [/hydrangea anomala/, { shape: 'round', tex: 'coarse', flower: 'cover' }],
  [/(lavandula|perovskia|salvia nemorosa|liatris|lupinus|digitalis|kniphofia|astilbe|agastache|penstemon|veronica|acanthus|solidago|sidalcea|camassia)/, { flower: 'spike', spikes: true }],
  [/(hosta|bergenia|ligularia|zantedeschia|rheum|aspidistra|tolmiea|asarum|heuchera|tellima)/, { leafy: true }],
  [/(canna|musa)/, { leafy: true, tall: true }],
  [/(echinacea|rudbeckia|coreopsis|leucanthemum|helenium|aster|symphyotrichum|achillea|scabiosa|erigeron|eriophyllum|gaura|anemone x hybrida)/, { daisy: true }],
  [/(phormium|yucca|hesperaloe)/, { strap: true }],
  [/(nandina|mahonia aquifolium|mahonia x media)/, { shape: 'vase', canes: true }],
  [/(spiraea|potentilla|abelia|berberis|ribes alpinum|symphoricarpos|cistus|erica|calluna|genista|teucrium|helianthemum|rosmarinus)/, { shape: 'round', tex: 'fine', twiggy: true }],
  [/(callicarpa|forsythia|weigela|syringa|philadelphus|holodiscus|physocarpus|ribes sanguineum|rosa|sambucus|oemleria|rubus spectabilis|buddleja|hibiscus syriacus|chaenomeles|cotinus|fothergilla|diervilla|vaccinium)/, { shape: 'vase', density: 0.85, arching: true }],
  [/viburnum plicatum/, { shape: 'tiers', tiers: 3, base: 0, flower: 'cover' }],
  [/cotoneaster horizontalis|lonicera pileata/, { shape: 'flatdome', tex: 'fine' }],
  [/(prunus laurocerasus (mount vernon|otto|nana))/, { shape: 'flatdome' }],
  // grasses and grass-like
  [/(calamagrostis|panicum|schoenoplectus|equisetum|elymus|juncus effusus|fargesia)/, { grass: 'upright' }],
  [/(miscanthus|pennisetum|cortaderia|nassella|deschampsia|helictotrichon|cymbopogon|carex obnupta)/, { grass: 'fountain' }],
  [/(festuca|carex|liriope|ophiopogon|sesleria|acorus|armeria|danthonia|juncus patens|iris|hemerocallis|crocosmia|tradescantia|agapanthus|allium)/, { grass: 'tuft' }],
  [/hakonechloa/, { grass: 'cascade' }],
  [/(calamagrostis|miscanthus|pennisetum|cortaderia|deschampsia|panicum)/, { plume: true }],
];
const PLUME = { calamagrostis: '#d6bf86', miscanthus: '#dccaa6', pennisetum: '#e2d2b4', cortaderia: '#f0e8d6', deschampsia: '#d9c48f', panicum: '#b99a86' };
const pcache = new Map();
export function profileOf(pl) {
  const key = pl.id + '|' + JSON.stringify(pl.char || {}) + (pl.bloom || '') + pl.d + pl.h;
  if (pcache.has(key)) return pcache.get(key);
  const ch = plantChar(pl); const tree = isTree(pl); const name = `${pl.bot || ''} ${pl.cultivar || ''}`.toLowerCase();
  // defaults from the habit
  const base = { mound: ['round', tree ? 0.33 : 0], layered: ['tiers', 0.22], vase: ['vase', tree ? 0.32 : 0], open: ['irregular', 0.3], weeping: ['weeping', 0.1], column: ['column', 0.04], tiered: ['pyramid', 0.08] }[ch.habit] || ['round', 0];
  const pr = { ...ch, shape: base[0], base: base[1], density: ch.open ? 0.7 : 1, tree, tiers: 3, conifer: ch.habit === 'tiered' ? 'fir' : null, flower: ch.bloom ? 'cluster' : null, bark: '#6e5a46', grass: ch.habit === 'clump' ? 'fountain' : null };
  for (const [re, o] of RULES) if (re.test(name)) Object.assign(pr, o);
  if (ch.habit === 'column') pr.shape = 'column';
  if (ch.habit === 'weeping') pr.shape = 'weeping';
  if (!tree && pr.base > 0.2) pr.base = 0.05;
  if (!tree && pr.shape === 'vase') pr.shape = 'fountain';
  if (pr.plume) pr.plumeColor = Object.entries(PLUME).find(([g]) => name.includes(g))?.[1] || '#d9c48f';
  if (!ch.bloom && pr.flower) pr.flower = null;
  pr.aspect = (pl.d || 60) / (pl.h || 60);
  pcache.set(key, pr); return pr;
}

// crown envelope: radius (0..0.5 of the canopy width) at height t (0 = bottom of the crown, 1 = top)
function envelope(shape, t) {
  const c = Math.max(0, Math.min(1, t));
  switch (shape) {
    case 'oval': return 0.5 * Math.sqrt(Math.max(0, 1 - (2 * c - 1) ** 2)) * (c < 0.5 ? 0.92 + c * 0.16 : 1);
    case 'pyramid': return 0.5 * Math.pow(1 - c, 0.9) * Math.min(1, 0.55 + c * 4);
    case 'spire': return 0.5 * Math.pow(1 - c, 1.2) * Math.min(1, 0.6 + c * 5);
    case 'broad': return 0.5 * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * c)), 0.55);
    case 'umbrella': return 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.25 + 0.8 * c)), 0.45) * (0.75 + 0.25 * c);
    case 'vase': return 0.5 * (0.3 + 0.7 * Math.pow(c, 0.7)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, c - 0.75) / 0.25, 2)));
    case 'column': return 0.5 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * c - 1, 6)));
    case 'fountain': return 0.5 * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, c * 1.1))) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, c - 0.7) / 0.3, 2)));
    case 'flatdome': case 'cascade': return 0.5 * Math.sqrt(Math.max(0, 1 - c * c));
    case 'flat': return 0.5 * Math.sqrt(Math.max(0, 1 - Math.pow((c - 0.65) / 0.35, 2))) * (c > 0.3 ? 1 : 0);
    case 'weeping': return 0.5 * (c > 0.55 ? Math.sqrt(Math.max(0, 1 - ((c - 0.55) / 0.45) ** 2)) : 0.92 + 0.08 * c);
    default: return 0.5 * Math.sqrt(Math.max(0, 1 - (2 * c - 1) ** 2));
  }
}

// ---------- the crown model (unit space: x, y in -0.5..0.5, z in 0..1) ----------
const mcache = new Map();
export function crownModel(pl) {
  const pr = profileOf(pl); const key = pl.id + '|' + JSON.stringify(pr);
  if (mcache.has(key)) return mcache.get(key);
  const r = rng(hashStr('crown' + pl.id)); const a = pr.aspect; const base = pr.base; const band = 1 - base;
  const clumps = []; const tiers = []; const stems = []; const branches = []; const blooms = [];
  const nStems = Math.max(1, pr.stems || 1);
  for (let i = 0; i < nStems; i++) { const ang = (i / nStems) * Math.PI * 2 + r(); const d = nStems > 1 ? 0.03 + r() * 0.04 : 0; stems.push({ x: Math.cos(ang) * d, y: Math.sin(ang) * d }); }
  const add = (x, y, z, rx, rz) => clumps.push({ x, y, z, rx, rz: Math.min(rz, band * 0.6 + 0.05) });
  const texK = { fine: 0.1, medium: 0.12, coarse: 0.15, needle: 0.11 }[pr.tex] || 0.12;
  if (pr.conifer && ['fir', 'spruce', 'hemlock', 'cedar', 'arms', 'douglas', 'redcedar'].includes(pr.conifer)) {
    // whorled tiers of branches; hemlock droops, cedar is broad and flat, spruce is stiff and dense
    const hft = (pl.h || 360) / 12; const n = pr.conifer === 'arms' ? 7 : Math.max(9, Math.min(24, Math.round((pr.conifer === 'cedar' ? 7 : 8) + hft / 9)));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.35) / n; const z = base + band * t; const rad = envelope(pr.shape, t) * (0.85 + r() * 0.25);
      tiers.push({ z, rad, h: (band / n) * (pr.conifer === 'cedar' ? 0.55 : pr.conifer === 'hemlock' ? 1.7 : 1.35), droop: pr.conifer === 'hemlock' || pr.conifer === 'redcedar' ? 0.75 : pr.conifer === 'cedar' ? 0.55 : pr.conifer === 'spruce' ? 0.05 : pr.conifer === 'douglas' ? 0.2 : 0.3, jag: pr.conifer === 'spruce' ? 9 : 12, sparse: pr.conifer === 'arms', type: pr.conifer });
    }
  } else if (pr.shape === 'tiers') {
    const n = pr.tiers || 3;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n; const z = base + band * (0.15 + t * 0.75); const rad = envelope('broad', t) * (i === n - 1 ? 0.55 : 1);
      const k = Math.max(4, Math.round(rad * 22)); const ph = r() * 6;
      for (let j = 0; j < k; j++) { if (r() > 0.85) continue; const ang = ph + (j / k) * Math.PI * 2; const d = rad * (0.55 + r() * 0.3); const rx = Math.max(0.06, rad * 0.32 * (0.8 + r() * 0.4)); add(Math.cos(ang) * d, Math.sin(ang) * d, z, rx, rx * a * 0.38); }
      add(0, 0, z, rad * 0.4, rad * 0.4 * a * 0.35);
    }
  } else if (pr.conifer === 'pine' || pr.conifer === 'tufts') {
    // pines: tufts of needles at the ends of irregular branches
    const n = pr.shape === 'flatdome' ? 12 : 22 + Math.floor(r() * 8);
    for (let i = 0; i < n; i++) {
      const t = pr.shape === 'flat' ? 0.45 + r() * 0.55 : r(); const ang = r() * Math.PI * 2; const e = envelope(pr.shape === 'irregular' ? 'oval' : pr.shape, t); const d = e * (0.45 + r() * 0.5);
      const rx = 0.12 + r() * 0.1; const z = base + band * t;
      add(Math.cos(ang) * d, Math.sin(ang) * d, z, rx, rx * a * 0.7); branches.push([{ x: 0, y: 0, z: Math.max(base * 0.8, z - 0.15) }, { x: Math.cos(ang) * d * 0.9, y: Math.sin(ang) * d * 0.9, z }]);
    }
  } else {
    // broadleaf crowns: clumps over the envelope surface, with an inner core unless the crown is open
    const n = Math.round((pr.tex === 'fine' ? 50 : pr.tex === 'coarse' ? 30 : 40) * (pr.sparse ? 0.7 : 1));
    if (pr.density >= 0.7 && pr.shape !== 'weeping') { const tc = pr.shape === 'vase' || pr.shape === 'umbrella' ? 0.62 : 0.5; const e = envelope(pr.shape, tc); add(0, 0, base + band * tc, e * 0.85, Math.max(e * 0.85 * a, band * 0.4)); }
    for (let i = 0; i < n; i++) {
      if (r() > pr.density + 0.15) continue;
      let t = Math.pow(r(), pr.shape === 'umbrella' || pr.shape === 'vase' || pr.shape === 'flat' ? 0.55 : 1); if (pr.shape === 'weeping') t = 0.1 + r() * 0.9;
      const e = envelope(pr.shape, t); if (e < 0.03) continue;
      const ang = r() * Math.PI * 2; const d = e * (pr.density < 0.8 ? 0.35 + r() * 0.55 : 0.62 + r() * 0.3);
      const rx = Math.min(e * 0.9, texK * (0.75 + r() * 0.5) * (pr.clipped ? 1.35 : 1)); const z = base + band * t;
      add(Math.cos(ang) * d, Math.sin(ang) * d, z, rx, rx * a * (pr.shape === 'tiers' ? 0.5 : 0.9));
      if (pr.tree && pr.density < 0.85) branches.push([stems[i % stems.length] && { x: stems[i % stems.length].x, y: stems[i % stems.length].y, z: base * 0.85 }, { x: Math.cos(ang) * d * 0.85, y: Math.sin(ang) * d * 0.85, z }]);
    }
    if (pr.shape === 'weeping' && pr.curtain) for (let i = 0; i < 16; i++) { const ang = (i / 16) * Math.PI * 2; add(Math.cos(ang) * 0.42, Math.sin(ang) * 0.42, base + band * 0.28, 0.1, band * 0.3); }
  }
  // flowers sit on the outside of the crown
  if (pr.flower) {
    const src = clumps.length ? clumps : tiers.map((t) => ({ x: 0, y: 0, z: t.z, rx: t.rad, rz: t.h }));
    const per = { cover: 13, cluster: 3, ball: 1.4, cone: 1.4, spike: 3 }[pr.flower] || 2; const amt = pr.bloomAmt ?? 0.45;
    for (const k of src) {
      const m = Math.round(per * amt * 2 * (0.5 + k.rx * 4) * (r() * 0.6 + 0.7));
      for (let j = 0; j < m; j++) { const ang = r() * Math.PI * 2; const up = 0.25 + r() * 0.75; const s = Math.sqrt(1 - up * up); blooms.push({ x: k.x + Math.cos(ang) * k.rx * s * 0.95, y: k.y + Math.sin(ang) * k.rx * s * 0.95, z: k.z + k.rz * up * 0.95 }); }
    }
  }
  // fit the crown to the plant's true spread and height
  let mxy = 0.01, mz = 0.01;
  for (const k of clumps) { mxy = Math.max(mxy, Math.hypot(k.x, k.y) + k.rx); mz = Math.max(mz, k.z + k.rz); }
  for (const t of tiers) { mxy = Math.max(mxy, t.rad); mz = Math.max(mz, t.z + t.h); }
  const sx = 0.5 / mxy, sz = 1 / mz;
  for (const k of clumps) { k.x *= sx; k.y *= sx; k.rx *= sx; k.z *= sz; k.rz *= sz; }
  for (const t of tiers) { t.rad *= sx; t.z *= sz; t.h *= sz; }
  for (const b of blooms) { b.x *= sx; b.y *= sx; b.z *= sz; }
  for (const br of branches) for (const q of br) if (q) { q.x *= sx; q.y *= sx; q.z *= sz; }
  const out = { pr, clumps, tiers, stems, branches, blooms };
  mcache.set(key, out); return out;
}

// plan footprint of the crown: circles in units of the canopy radius (top-most clumps last)
export function planClumps(pl) {
  const m = crownModel(pl);
  if (m.tiers.length) return m.tiers.map((t) => ({ x: 0, y: 0, r: t.rad * 2, z: t.z }));
  return m.clumps.slice().sort((p, q) => p.z + p.rz - (q.z + q.rz)).map((k) => ({ x: k.x * 2, y: k.y * 2, r: k.rx * 2, z: k.z }));
}

// ---------- 3D geometry ----------
// Canopies are built the way they look in photos: one mass made of many small leaf clusters with light tops and
// dark interiors (vertex colors), structural limbs showing through, conifers as whorls of drooping branch sprays.
const gcache = new Map();
const WHITE = 1;
function prep(g, shade = WHITE) {
  let n = g.index ? g.toNonIndexed() : g;
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  if (!n.attributes.normal) n.computeVertexNormals();
  if (!n.attributes.color) { const c = new Float32Array(n.attributes.position.count * 3).fill(shade); n.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  return n;
}
const merge = (parts) => (parts.length ? mergeGeometries(parts) : null);
const ICO0 = new THREE.OctahedronGeometry(1, 0).toNonIndexed(); const ICO20 = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(); const ICO1 = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
// a small leaf cluster: a jittered icosahedron, shaded by how high and how far out it sits
function cluster(x, y, z, sx, sy, sz, shade, r, detail = 0) {
  const g = (detail ? ICO20 : ICO0).clone(); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.82 + r() * 0.3; p.setXYZ(i, x + p.getX(i) * sx * k, y + p.getY(i) * sy * k, z + p.getZ(i) * sz * k); }
  g.computeVertexNormals(); return prep(g, shade);
}
// an elongated spray pointing along an angle (conifer branches, willow strands)
function spray(cx, cy, cz, ang, len, wid, thick, droop, shade, r) {
  const g = ICO0.clone(); const p = g.attributes.position; const ca = Math.cos(ang), sa = Math.sin(ang);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * len * (0.85 + r() * 0.3), v = p.getY(i) * wid, w = p.getZ(i) * thick; const t = (u / len + 1) / 2;
    const z = w - droop * t * t * len;
    p.setXYZ(i, cx + ca * u - sa * v, cy + sa * u + ca * v, cz + z);
  }
  g.computeVertexNormals(); return prep(g, shade);
}
function stick(A, B, r0, r1 = r0 * 0.6, shade = WHITE) {
  const a = new THREE.Vector3(A.x, A.y, A.z), b = new THREE.Vector3(B.x, B.y, B.z); const d = new THREE.Vector3().subVectors(b, a); const L = d.length(); if (L < 1e-4) return null;
  const g = new THREE.CylinderGeometry(r1, r0, L, 6, 1, true); g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return prep(g, shade);
}
// a limb that bends through a midpoint (crooked oaks, ascending cherries)
function limb(out, A, B, r0, r1, kink, r) {
  const M = { x: (A.x + B.x) / 2 + (r() - 0.5) * kink, y: (A.y + B.y) / 2 + (r() - 0.5) * kink, z: (A.z + B.z) / 2 + (r() - 0.3) * kink * 0.5 };
  const g1 = stick(A, M, r0, (r0 + r1) / 2), g2 = stick(M, B, (r0 + r1) / 2, r1); g1 && out.push(g1); g2 && out.push(g2);
}
function blade(ang, len, wid, rise, droop, seg = 4, ox = 0, oy = 0, oz = 0, shade = WHITE) {
  const pos = []; const pt = (t, side) => { const s2 = t * len; const z = Math.sin(rise) * s2 - droop * t * t * len; const rr = Math.cos(rise) * s2; const w = wid * (1 - t * 0.85) * 0.5 * side; return [ox + Math.cos(ang) * rr - Math.sin(ang) * w, oy + Math.sin(ang) * rr + Math.cos(ang) * w, oz + z]; };
  for (let i = 0; i < seg; i++) { const t0 = i / seg, t1 = (i + 1) / seg; const A = pt(t0, -1), B = pt(t0, 1), C = pt(t1, -1), D = pt(t1, 1); pos.push(...A, ...B, ...D, ...A, ...D, ...C); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return prep(g, shade);
}
// a fern frond: an arching rachis with alternating pinnae that shorten toward the tip
function frond(ang, len, rise, droop, wid, shade) {
  const pos = []; const ca = Math.cos(ang), sa = Math.sin(ang);
  const P = (t) => { const s2 = t * len; return [Math.cos(rise) * s2, Math.sin(rise) * s2 - droop * t * t * len]; };
  const n = 14;
  for (let i = 1; i < n; i++) {
    const t = i / n; const [rr, z] = P(t); const w = wid * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (1 - t * 0.4);
    for (const side of [-1, 1]) {
      const bx = rr, by = 0; const tx = rr + w * 0.35, ty = side * w; const [rr2, z2] = P(Math.min(1, t + 0.05));
      const p0 = [bx, by, z], p1 = [tx, ty, z - w * 0.15], p2 = [rr2, 0, z2];
      for (const q of [p0, p1, p2]) pos.push(q[0] * ca - q[1] * sa, q[0] * sa + q[1] * ca, q[2]);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return prep(g, shade);
}
// a conifer branch: a flat strip of foliage from the trunk outward, dark at the trunk and light at the tip
function branchStrip(ang, z0, len, wid, droop, lift, a, s0, s1, r, seg = 5) {
  const pos = [], col = []; const ca = Math.cos(ang), sa = Math.sin(ang); const tw = (r() - 0.5) * 0.5;
  const P = (u, side) => { const x = len * u; const z = z0 + (-droop * u * u + lift * Math.max(0, u - 0.6) * 2.5) * len * a; const w = wid * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.85))) * 0.5 * side; return [x * ca - w * sa, x * sa + w * ca, z + side * w * tw * a]; };
  for (let i = 0; i < seg; i++) {
    const u0 = i / seg, u1 = (i + 1) / seg; const A = P(u0, -1), B = P(u0, 1), C = P(u1, -1), D = P(u1, 1); const c0 = s0 + (s1 - s0) * u0, c1 = s0 + (s1 - s0) * u1;
    pos.push(...A, ...B, ...D, ...A, ...D, ...C); col.push(c0, c0, c0, c0, c0, c0, c1, c1, c1, c0, c0, c0, c1, c1, c1, c1, c1, c1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return prep(g);
}
function broadLeaf(ang, len, wid, rise, ox = 0, oy = 0, shade = WHITE) {
  // a petiole rising from the crown, then a broad blade that arches over and tips down
  const pos = [], col = []; const n = 7; const stalk = 0.18;
  const C = (u) => { const s2 = len * u; const z = len * (Math.sin(rise) * u - 0.8 * Math.max(0, u - stalk) ** 2); return [Math.cos(rise) * s2, z]; };
  const pt = (t, side) => { const u = stalk + (1 - stalk) * t; const [rr, z] = C(u); const w = wid * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)) * 0.5 * side; return [ox + Math.cos(ang) * rr - Math.sin(ang) * w, oy + Math.sin(ang) * rr + Math.cos(ang) * w, z - Math.abs(w) * 0.25]; };
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n; const A = pt(t0, -1), B = pt(t0, 1), Cc = pt(t1, -1), D = pt(t1, 1); pos.push(...A, ...B, ...D, ...A, ...D, ...Cc); const c0 = shade * (0.85 + 0.2 * t0), c1 = shade * (0.85 + 0.2 * t1); col.push(c0, c0, c0, c0, c0, c0, c1, c1, c1, c0, c0, c0, c1, c1, c1, c1, c1, c1); }
  const [sr, sz] = C(stalk); const st = [ox, oy, 0, ox + Math.cos(ang) * sr, oy + Math.sin(ang) * sr, sz, ox + Math.cos(ang + 0.05) * sr, oy + Math.sin(ang + 0.05) * sr, sz];
  pos.push(...st); col.push(0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return prep(g);
}
// fill the outside of an ellipsoid with leaf clusters (plus a dark core so you can't see through dense crowns)
function foliage(out, k, size, a, r, opts = {}) {
  const bl = opts.bloomTo; const bp = opts.bloomPart || 0;
  const area = Math.max(0.02, k.rx * k.rx * 4); const n = Math.max(4, Math.min(opts.max || 160, Math.round((area / (size * size)) * (opts.dens ?? 1.1))));
  if (opts.core !== false) out.push(cluster(k.x, k.y, k.z, k.rx * 0.86, k.rx * 0.86, k.rz * 0.86, 0.6, r, 1));
  for (let i = 0; i < n; i++) {
    let u = r() * 2 - 1; if (opts.top) u = Math.abs(u) * 0.9 + 0.1 * u; const th = r() * Math.PI * 2; const s2 = Math.sqrt(1 - u * u);
    const nx = s2 * Math.cos(th), ny = s2 * Math.sin(th), nz = u;
    const x = k.x + nx * k.rx * 0.92, y = k.y + ny * k.rx * 0.92, z = k.z + nz * k.rz * 0.92;
    const sz = size * (0.7 + r() * 0.6); const shade = Math.min(1.18, 0.7 + 0.3 * (nz * 0.5 + 0.5) + 0.12 * Math.hypot(nx, ny) * (opts.out ?? 1) + (r() - 0.5) * 0.14);
    if (bl && nz > -0.2 && r() < bp) bl.push(cluster(x, y, z, sz * 0.9, sz * 0.9, sz * 0.9 * a, 0.9 + r() * 0.2, r)); else out.push(cluster(x, y, z, sz, sz, sz * a, shade, r));
  }
}
// returns { canopy, trunk, bloom, plume, bark, plumeColor } (vertex-colored geometries)
export function buildPlantGeometry(pl) {
  const pr = profileOf(pl); const key = pl.id + '|v3|' + JSON.stringify(pr);
  if (gcache.has(key)) return gcache.get(key);
  const r = rng(hashStr('g' + pl.id)); const a = pr.aspect;
  const can = [], trk = [], blo = [], plu = [];
  const habit = pr.habit; const leafSize = { fine: 0.024, medium: 0.032, coarse: 0.042, needle: 0.026 }[pr.tex] || 0.032;
  if (habit === 'fronds') {
    const g0 = stick({ x: 0, y: 0, z: 0 }, { x: 0.03, y: 0, z: 0.82 }, 0.035, 0.03); g0 && trk.push(g0);
    const n = 16; for (let i = 0; i < n; i++) { const up = i % 3; can.push(blade((i / n) * Math.PI * 2 + r() * 0.3, 0.5, pr.tex === 'coarse' ? 0.24 : 0.14, 0.7 - up * 0.45, 0.35, 6, 0.03, 0, 0.82, 0.8 + up * 0.12)); }
    for (let i = 0; i < 6; i++) can.push(blade(r() * Math.PI * 2, 0.35, 0.18, -0.9, 0.05, 3, 0.03, 0, 0.8, 0.55)); // old drooping skirt
  } else if (habit === 'fern') {
    const n = 20; for (let i = 0; i < n; i++) { const inner = i % 3 === 0; can.push(frond((i / n) * Math.PI * 2 + r() * 0.4, inner ? 0.9 : 1.0, inner ? 1.1 : 0.75 + r() * 0.2, inner ? 0.4 : 0.6, 0.17, inner ? 1.05 : 0.85)); }
  } else if (habit === 'clump' || pr.grass) {
    const type = pr.grass || 'fountain'; const n = type === 'tuft' ? 70 : type === 'upright' ? 70 : 90;
    const fol = pr.plume ? (type === 'upright' ? 0.5 : 0.72) : 1; // plumes rise above the foliage
    for (let i = 0; i < n; i++) {
      const ang = type === 'cascade' ? r() * Math.PI * 2 * 0.7 - 0.3 : r() * Math.PI * 2;
      const rise = type === 'upright' ? 1.38 + r() * 0.14 : type === 'tuft' ? 1.05 + r() * 0.4 : type === 'cascade' ? 0.85 + r() * 0.35 : 1.15 + r() * 0.3;
      const droop = type === 'upright' ? 0.08 : type === 'tuft' ? 0.35 : 0.55 + r() * 0.35;
      can.push(blade(ang, fol * (type === 'tuft' ? 0.95 : 1.05) * (0.8 + r() * 0.25), pr.tex === 'coarse' ? 0.08 : type === 'fountain' ? 0.05 : 0.04, rise, droop * fol, 4, (r() - 0.5) * 0.1, (r() - 0.5) * 0.1, 0, 0.75 + r() * 0.35));
    }
    if (pr.plume) {
      const m = type === 'upright' ? 26 : 16;
      for (let i = 0; i < m; i++) {
        const ang = r() * Math.PI * 2; const d0 = r() * 0.06; const lean = type === 'upright' ? 0.05 + r() * 0.08 : 0.15 + r() * 0.2; const top = 0.92 + r() * 0.1;
        const tx = Math.cos(ang) * (d0 + lean), ty = Math.sin(ang) * (d0 + lean);
        const g0 = stick({ x: Math.cos(ang) * d0, y: Math.sin(ang) * d0, z: 0.1 }, { x: tx * 0.85, y: ty * 0.85, z: top - 0.2 }, 0.006, 0.004, 1); g0 && plu.push(g0);
        if (type === 'upright') plu.push(cluster(tx, ty, top - 0.1, 0.014, 0.014, 0.11, 0.9 + r() * 0.2, r));
        else for (let q = 0; q < 5; q++) { const sa = ang + (q - 2) * 0.18; plu.push(blade(sa, 0.14 + r() * 0.05, 0.022, -0.35 - r() * 0.4, 0.05, 2, tx * 0.95, ty * 0.95, top - 0.06, 0.95 + r() * 0.15)); }
      }
    }
    if (pr.flower && !pr.plume) for (let i = 0; i < 9; i++) { const ang = r() * Math.PI * 2; const d = r() * 0.3; const g0 = stick({ x: 0, y: 0, z: 0.2 }, { x: Math.cos(ang) * d, y: Math.sin(ang) * d, z: 0.95 }, 0.008, 0.005); g0 && trk.push(g0); blo.push(cluster(Math.cos(ang) * d, Math.sin(ang) * d, 0.98 + r() * 0.1, 0.05, 0.05, 0.05 * a + 0.02, 1, r)); }
  } else if (habit === 'rosette' || pr.strap) {
    const n = pr.strap ? 20 : 14;
    for (let i = 0; i < n; i++) {
      if (pr.strap) { const inner = i % 2; can.push(blade((i / n) * Math.PI * 2 + r() * 0.2, inner ? 1.0 : 0.85, 0.12, inner ? 1.35 : 1.1 + r() * 0.15, inner ? 0.15 : 0.35, 5, 0, 0, 0, inner ? 1.05 : 0.8)); }
      else { const c = new THREE.ConeGeometry(pr.tex === 'fine' ? 0.035 : 0.075, 0.62, 4); c.translate(0, 0.31, 0); c.rotateX(0.75 + (i % 3) * 0.25); c.rotateZ((i / n) * Math.PI * 2 + r() * 0.2); can.push(prep(c, 0.8 + (i % 3) * 0.12)); }
    }
    if (pr.flower) for (let i = 0; i < 4; i++) { const g0 = stick({ x: (r() - 0.5) * 0.1, y: (r() - 0.5) * 0.1, z: 0.4 }, { x: (r() - 0.5) * 0.2, y: (r() - 0.5) * 0.2, z: 1.25 }, 0.012); g0 && trk.push(g0); blo.push(cluster(0, 0, 1.2, 0.04, 0.04, 0.1, 1, r)); }
  } else if (habit === 'mat') {
    foliage(can, { x: 0, y: 0, z: 0.0, rx: 0.5, rz: 1.0 }, leafSize * 0.9, a, r, { top: true, max: 60 });
    if (pr.flower) for (let i = 0; i < 26; i++) { const ang = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.45; blo.push(cluster(Math.cos(ang) * d, Math.sin(ang) * d, 0.8 + r() * 0.15, 0.03, 0.03, 0.03 * a, 1, r)); }
  } else if (pr.leafy) {
    // overlapping leaves on arching stalks: a dome of broad blades, the inner ones held higher
    const n = pr.tall ? 0 : 30;
    if (pr.tall) for (let st = 0; st < 6; st++) { const sa = r() * Math.PI * 2, sd = r() * 0.08; const sx = Math.cos(sa) * sd, sy = Math.sin(sa) * sd; const H = 0.7 + r() * 0.3; const g0 = stick({ x: sx, y: sy, z: 0 }, { x: sx, y: sy, z: H }, 0.012, 0.01); g0 && trk.push(g0);
      for (let k = 0; k < 4; k++) { const L = broadLeaf(sa + k * 2.2 + r() * 0.4, 0.42 + 0.1 * (3 - k) / 3, 0.3, 1.2, 0, 0, 0.85 + k * 0.07); const p = L.attributes.position; const z0 = H * (0.25 + k * 0.2); for (let q = 0; q < p.count; q++) p.setXYZ(q, p.getX(q) + sx, p.getY(q) + sy, p.getZ(q) * a * 0.9 + z0); L.computeVertexNormals(); can.push(L); } }
    for (let i = 0; i < n; i++) {
      const ring = i < 10 ? 0 : i < 20 ? 1 : 2; const ang = (i / 10) * Math.PI * 2 + ring * 0.33 + r() * 0.25; const len = [0.42, 0.5, 0.56][ring]; const rise = [1.35, 1.1, 0.8][ring] * (0.9 + r() * 0.2);
      const L = broadLeaf(ang, len, 0.36, rise, (r() - 0.5) * 0.04, (r() - 0.5) * 0.04, [1.08, 0.95, 0.82][ring]);
      const p = L.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) * a + [0.06, 0.03, 0][ring]); L.computeVertexNormals(); can.push(L);
    }
    if (pr.flower) {
      let top = 0; for (const g of can) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) top = Math.max(top, p.getZ(i)); }
      for (let i = 0; i < 6; i++) { const ang = r() * Math.PI * 2; const d = r() * 0.12; const zt = top * (1.3 + r() * 0.15); const g0 = stick({ x: Math.cos(ang) * d, y: Math.sin(ang) * d, z: top * 0.5 }, { x: Math.cos(ang) * d * 1.6, y: Math.sin(ang) * d * 1.6, z: zt }, 0.006); g0 && trk.push(g0); blo.push(cluster(Math.cos(ang) * d * 1.6, Math.sin(ang) * d * 1.6, zt - top * 0.1, 0.018, 0.018, top * 0.12, 1, r)); }
    }
  } else {
    const m = crownModel(pl);
    // spiky perennials: a low foliage mound with flower spikes standing well above it
    const spiky = (pr.spikes || pr.daisy) && !pr.tree; const zs = spiky ? (pr.daisy ? 0.45 : 0.55) : 1;
    // --- trunk and limbs ---
    if (pr.conifer === 'pine' && pr.tree && m.stems.length === 1) {
      const topz = Math.max(...m.clumps.map((k) => k.z)) * zs; const g0 = stick({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: topz }, 0.045, 0.015); g0 && trk.push(g0);
      for (const k of m.clumps) { const z0 = Math.max(pr.base * 0.9, k.z - 0.06); limb(trk, { x: 0, y: 0, z: z0 }, { x: k.x * 0.85, y: k.y * 0.85, z: k.z }, 0.016, 0.008, 0.03, r); }
    } else if (pr.tree || pr.stems > 1 || pr.twiggy || pr.canes) {
      const tr = pr.tree ? (m.stems.length > 1 ? 0.024 : 0.04) : 0.012; const top = pr.base * zs;
      const targets = m.clumps.filter((k) => k.rx > 0.06).sort((p, q) => q.rx - p.rx).slice(0, pr.tree ? 7 : 4);
      if (m.stems.length > 1 || !pr.tree) {
        m.stems.forEach((s0, i) => { const k = targets[i % Math.max(1, targets.length)] || { x: s0.x * 4, y: s0.y * 4, z: 0.6 }; limb(trk, { x: s0.x * 0.5, y: s0.y * 0.5, z: 0 }, { x: k.x * 0.6, y: k.y * 0.6, z: Math.min(k.z * zs, top + 0.25) }, tr, tr * 0.55, pr.limbs === 'twisted' ? 0.12 : 0.04, r); });
      } else {
        const split = pr.limbs === 'crooked' ? top * 0.75 : pr.limbs === 'ascending' ? top * 0.85 : top;
        const g0 = stick({ x: 0, y: 0, z: 0 }, { x: (r() - 0.5) * 0.02, y: (r() - 0.5) * 0.02, z: split + 0.02 }, tr * 1.15, tr * 0.9); g0 && trk.push(g0);
        for (const k of targets) limb(trk, { x: 0, y: 0, z: split }, { x: k.x * 0.7, y: k.y * 0.7, z: k.z * zs }, tr * (pr.limbs === 'crooked' ? 0.85 : 0.6), tr * 0.25, pr.limbs === 'crooked' ? 0.18 : 0.06, r);
      }
      if (pr.conifer !== 'pine') for (const [A, B] of m.branches) { if (!A) continue; const g0 = stick({ ...A, z: A.z * zs }, { ...B, z: B.z * zs }, pr.tree ? 0.014 : 0.007, 0.005); g0 && trk.push(g0); }
    }
    // --- conifer whorls: overlapping branch strips radiating from the leader (drooping, or upswept at the tips) ---
    if (m.tiers.length) {
      const pts = []; const N = 12; const zb = m.tiers[0].z, zt = m.tiers[m.tiers.length - 1].z + m.tiers[m.tiers.length - 1].h;
      for (let i = 0; i <= N; i++) { const u = i / N; const z = zb + (zt - zb) * u; let rad = 0; for (const t of m.tiers) if (Math.abs(t.z - z) < 0.12) rad = Math.max(rad, t.rad); pts.push(new THREE.Vector2(Math.max(0.003, rad * 0.4 * (1 - u * 0.4)), z)); }
      const lathe = new THREE.LatheGeometry(pts, 12); lathe.rotateX(Math.PI / 2); can.push(prep(lathe, 0.48));
    }
    for (const t of m.tiers) {
      const T = t.type; const n = T === 'cedar' ? 16 : T === 'spruce' ? 22 : 20; const ph = r() * 6;
      const droop = T === 'hemlock' || T === 'redcedar' ? 0.55 : T === 'cedar' ? 0.42 : T === 'spruce' ? 0.12 : T === 'arms' ? 0.05 : 0.28;
      const lift = T === 'douglas' || T === 'spruce' || T === 'fir' || T === 'redcedar' ? 0.14 : 0;
      const top = t.z > 0.75; const base = 0.42 + 0.25 * t.z;
      for (let i = 0; i < n; i++) {
        const ang = ph + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.35; const L = t.rad * (0.72 + r() * 0.4); const W = L * (T === 'cedar' ? 0.75 : T === 'spruce' ? 0.6 : 0.65);
        const z0 = t.z + t.h * (0.35 + r() * 0.5);
        can.push(branchStrip(ang, z0, L, W, droop * (0.8 + r() * 0.4), lift, a, base, Math.min(1.15, base + 0.45 + (r() - 0.5) * 0.1), r));
        if (!top && r() < 0.7) can.push(branchStrip(ang + 0.18, z0 - t.h * 0.25, L * 0.8, W * 0.8, droop, lift * 0.5, a, base * 0.85, base + 0.3, r)); // under layer
        if ((T === 'redcedar' || T === 'hemlock') && r() < 0.6) { const x = Math.cos(ang) * L * 0.8, y = Math.sin(ang) * L * 0.8; can.push(cluster(x, y, z0 - droop * 0.64 * L * a - t.h * 0.12, L * 0.08, L * 0.08, t.h * 0.18, base + 0.35, r)); }
      }
    }
    if (m.tiers.length) {
      const top = m.tiers[m.tiers.length - 1]; const nod = m.pr.conifer === 'cedar' || m.pr.conifer === 'hemlock' ? 0.04 : 0;
      can.push(cluster(nod * 0.5, 0, top.z + top.h * 0.6, 0.02, 0.02, Math.min(0.04, top.h * 0.6), 1.05, r));
      const g0 = stick({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: Math.min(0.95, top.z) }, 0.045, 0.01); g0 && trk.push(g0);
    }
    // --- dense forms (arborvitae, cypress, clipped shrubs, columns): a solid body of the true silhouette, leafed over ---
    const solid = !m.tiers.length && (pr.conifer === 'scale' || pr.conifer === 'fan' || pr.conifer === 'mop' || pr.clipped || pr.shape === 'column');
    if (solid) {
      const base = pr.base * zs, top = zs; const pts = []; const N = 18;
      for (let i = 0; i <= N; i++) { const t = i / N; pts.push(new THREE.Vector2(Math.max(0.002, envelope(pr.shape, t) * (0.97 + (i % 2) * 0.04)), base + (top - base) * t)); }
      const lathe = new THREE.LatheGeometry(pts, 20); lathe.rotateX(Math.PI / 2);
      const lp = lathe.attributes.position; for (let i = 0; i < lp.count; i++) { const k = 0.93 + r() * 0.12; lp.setXYZ(i, lp.getX(i) * k, lp.getY(i) * k, lp.getZ(i)); }
      lathe.computeVertexNormals(); can.push(prep(lathe, 0.72));
      const n = Math.round(pr.shape === 'column' ? 360 : 300);
      for (let i = 0; i < n; i++) {
        const t = Math.pow(r(), 0.9); const e = envelope(pr.shape, t); if (e < 0.02) continue; const ang = r() * Math.PI * 2;
        const x = Math.cos(ang) * e * 0.95, y = Math.sin(ang) * e * 0.95, z = base + (top - base) * t; const sz = Math.max(e * 0.18, 0.03) * (0.7 + r() * 0.6);
        can.push(cluster(x, y, z, sz, sz, sz * a * (pr.conifer ? 1.6 : 1.1), 0.78 + 0.3 * t + (r() - 0.5) * 0.15, r));
      }
      if (pr.conifer === 'mop') for (let i = 0; i < 40; i++) { const ang = r() * Math.PI * 2; can.push(spray(Math.cos(ang) * 0.35, Math.sin(ang) * 0.35, 0.3 + r() * 0.5, ang, 0.12, 0.02, 0.03, 0.8 * a, 1.05, r)); }
    }
    // --- broadleaf and scale-leaf crowns: leaf clusters over each clump ---
    const clumps = m.clumps.map((k) => ({ ...k, z: k.z * zs, rz: k.rz * zs }));
    const isPineTuft = pr.conifer === 'pine' || pr.conifer === 'tufts';
    for (const k of solid ? [] : clumps) {
      if (isPineTuft) { // pine tufts: bursts of needle sprays around the branch end
        can.push(cluster(k.x, k.y, k.z, k.rx * 0.7, k.rx * 0.7, k.rz * 0.6, 0.6, r));
        for (let i = 0; i < 9; i++) { const ang = r() * Math.PI * 2; can.push(spray(k.x + Math.cos(ang) * k.rx * 0.4, k.y + Math.sin(ang) * k.rx * 0.4, k.z + (r() - 0.3) * k.rz * 0.6, ang, k.rx * 0.55, k.rx * 0.2, k.rz * 0.35, -0.15, 0.8 + r() * 0.3, r)); }
        continue;
      }
      foliage(can, k, pr.conifer === 'scale' ? leafSize * 0.85 : leafSize * (pr.layered ? 1.1 : 1), a, r, { max: Math.max(12, Math.ceil(1100 / Math.max(1, clumps.length))), dens: pr.density < 0.8 ? 0.8 : 1.15, core: pr.density >= 0.6, bloomTo: pl.bloom && pr.flower === 'cover' ? blo : null, bloomPart: 0.5 * Math.min(1.6, (pr.bloomAmt ?? 0.45) / 0.45) });
      if (pr.layered) can.push(cluster(k.x, k.y, k.z - k.rz * 0.25, k.rx * 1.05, k.rx * 1.05, k.rz * 0.35, 0.78, r)); // flat leafy pads
    }
    // weeping curtains: strands hanging from the crown edge
    if (pr.shape === 'weeping' || pr.curtain) {
      // hanging strands: thin ribbons falling from the crown edge, light at the top, darker toward the tips
      const n = pr.curtain ? 360 : 120; const low = pr.curtain ? 0.05 : Math.max(0.02, pr.base * 0.5);
      const pos = [], col = [];
      for (let i = 0; i < n; i++) {
        const ang = r() * Math.PI * 2; const rr = 0.3 + r() * 0.19; const t0 = 0.45 + r() * 0.4; const top = pr.base + (1 - pr.base) * t0;
        const e = envelope(pr.shape, t0); const rad = Math.min(rr, e + 0.02); const len = (top - low) * (0.55 + r() * 0.45); const w = 0.006 + r() * 0.01;
        const cx = Math.cos(ang) * rad, cy = Math.sin(ang) * rad; const tx = -Math.sin(ang) * w, ty = Math.cos(ang) * w; const out = 0.03 + r() * 0.04;
        const P0 = [cx - tx, cy - ty, top], P1 = [cx + tx, cy + ty, top], P2 = [cx * (1 + out) + tx * 0.4, cy * (1 + out) + ty * 0.4, top - len], P3 = [cx * (1 + out) - tx * 0.4, cy * (1 + out) - ty * 0.4, top - len];
        pos.push(...P0, ...P1, ...P2, ...P0, ...P2, ...P3); const s0 = 1.0 + (r() - 0.5) * 0.15, s1 = 0.72; col.push(s0, s0, s0, s0, s0, s0, s1, s1, s1, s0, s0, s0, s1, s1, s1, s1, s1, s1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); can.push(prep(g));
    }
    // --- flowers ---
    for (const b of m.blooms) {
      const bz = b.z * zs;
      if (spiky) continue;
      if (pr.flower === 'cone') blo.push(cluster(b.x, b.y, bz + 0.05, 0.045, 0.045, 0.1 * a + 0.04, 1, r));
      else if (pr.flower === 'ball') blo.push(cluster(b.x, b.y, bz, 0.075, 0.075, 0.075 * a, 0.95 + r() * 0.15, r, 1));
      else if (pr.flower === 'spike') blo.push(cluster(b.x, b.y, bz + 0.04, 0.015, 0.015, 0.09 * a + 0.03, 1, r));
      else blo.push(cluster(b.x, b.y, bz, pr.flower === 'cover' ? 0.03 : 0.035, pr.flower === 'cover' ? 0.03 : 0.035, 0.03 * a, 0.9 + r() * 0.2, r));
    }
    if (spiky) {
      const n = Math.round((pr.daisy ? 14 : 30) + (pr.bloomAmt ?? 0.45) * (pr.daisy ? 22 : 40));
      for (let i = 0; i < n; i++) {
        const ang = r() * Math.PI * 2; const d = Math.sqrt(r()) * 0.32; const lean = 0.08 + r() * 0.1; const top = 0.82 + r() * 0.18;
        const tx = Math.cos(ang) * (d + lean), ty = Math.sin(ang) * (d + lean);
        const g0 = stick({ x: Math.cos(ang) * d * 0.5, y: Math.sin(ang) * d * 0.5, z: 0.3 }, { x: tx * 0.9, y: ty * 0.9, z: top - 0.12 }, 0.006, 0.004); g0 && trk.push(g0);
        if (pr.daisy) { if (pr.bloom) blo.push(cluster(tx, ty, top - 0.02, 0.055, 0.055, 0.02, 0.95 + r() * 0.1, r)); const c0 = cluster(tx, ty, top, 0.022, 0.022, 0.022, 0.5, r); trk.push(c0); }
        else if (pr.bloom) blo.push(cluster(tx, ty, top - 0.06, 0.02, 0.02, 0.08, 0.9 + r() * 0.2, r));
      }
    }
  }
  const res = { canopy: merge(can), trunk: merge(trk.filter(Boolean)), bloom: merge(blo), plume: merge(plu), bark: pr.bark, plumeColor: pr.plumeColor };
  // leafy, frond, strap and grass forms: fit the whole plant to its true spread and height
  if (['fronds', 'fern', 'clump', 'rosette', 'mat'].includes(habit) || pr.grass || pr.strap || pr.leafy) {
    let R = 0.001, Z = 0.001; const gs = [res.canopy, res.trunk, res.bloom, res.plume].filter(Boolean);
    const sizing = pr.grass || habit === 'clump' ? gs : [res.canopy].filter(Boolean); const topK = pr.leafy && pr.flower ? 0.78 : pr.strap && pr.flower ? 0.85 : 1;
    for (const g of sizing) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { R = Math.max(R, Math.hypot(p.getX(i), p.getY(i))); Z = Math.max(Z, p.getZ(i)); } }
    const sx = 0.5 / R, sz = topK / Z;
    for (const g of gs) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * sx, p.getY(i) * sx, Math.max(0, p.getZ(i)) * sz); g.computeVertexNormals(); }
  }
  gcache.set(key, res); return res;
}
