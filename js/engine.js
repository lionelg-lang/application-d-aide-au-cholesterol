/* =====================================================================
   engine.js : moteur de décision (fonctions pures, sans interface).
   ---------------------------------------------------------------------
   1. parseMeal(texte)            texte libre -> liste d'aliments
   2. productToItem(produitOFF)   produit scanné -> aliment évaluable
   3. evaluateMeal(aliments, journal, profil, date)
                                   verdict par aliment + verdict du repas,
                                   en tenant compte des WINDOW_DAYS derniers jours
   4. weekSummary(journal, profil, date)   bilan de la période
   5. suggestions(journal, profil, date)   habitudes personnalisées
   Tous les seuils viennent de config.js et foods.js.
   ===================================================================== */
import { WINDOW_DAYS, LEVELS, LEVEL_ORDER, FREQ, MEAL, PARSE, PROFILE_RULES, SCAN, SOLUBLE_FIBER, ALCOHOL } from './config.js';
import { CATEGORIES, KEYWORDS, DISHES, MODIFIERS, OFF_CATEGORY_MAP, CARRIERS, FLOUR_CATS, FLOUR_OVERRIDE } from './foods.js';

const DAY_MS = 86400000;

/* ---------------------------------------------------------------------
   Normalisation du texte
   Même traitement pour le texte saisi et pour les mots-clés, ce qui rend
   la recherche insensible aux accents, à la casse et au pluriel.
   Astuce : un "é" final devient "ee" pour distinguer pâté / pâte,
   thé / the, pané / pane.
   --------------------------------------------------------------------- */
export function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[’'`]/g, ' ')
    .replace(/(\d)(\p{L})/gu, '$1 $2')      // "300g" -> "300 g"
    .replace(/[^\p{L}\p{N}%]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
    .map(t => t.replace(/é$/, 'ee'))
    .map(t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
}
function singular(t) {
  return t.length > 3 && /[sx]$/.test(t) ? t.slice(0, -1) : t;
}
export const normalizeKey = text => tokens(text).join(' ');

/* Mots ignorés quand on cherche un aliment non reconnu. */
const STOP = new Set(tokens(
  'de du des la le les l d un une au aux a à avec et en sur sans pour mon ma mes un peu beaucoup petit petite grand grande gros bol verre tasse tranche part portion assiette morceau poignée cuillère cuillere carré filet ' +
  'g gr gramme kg cl ml litre l midi soir matin repas déjeuner dîner diner goûter collation hier ce cet cette maison fait sauce plat ' +
  // Mots de cuisson et qualificatifs : sans effet sur le verdict.
  'grillé grillée rôti rôtie vapeur four cuit cuite cru crue frais fraîche nature poêlé poêlée sauté sautée mijoté mijotée braisé braisée ' +
  'bouilli bouillie bio léger légère tranché tranchée émincé émincée chaud chaude froid froide tiède entier entière moitié reste restes ' +
  'gros grosse fin fine bon bonne petit-déjeuner brunch apéritif dessert entrée accompagnement garniture façon style recette menu ' +
  'complément gélule capsule comprimé ampoule cure rose ' +
  'complet complète mondé mondée instantané instantanée ' +
  'salé salée sucré sucrée mariné marinée vanille vanillé râpé râpée flambé flambée fumé fumée farci farcie gratiné gratinée caramélisé ' +
  'bleu saignant point ton ta tes son sa ses notre votre leur ' +
  'aux à la au aneth thym laurier romarin origan estragon mixte assorti assortie variés variées vert verte rouge blanc blanche noir noire'
));
const UNITS = new Set(tokens('g gr gramme grammes kg cl ml l litre litres'));
const NUM_WORDS = Object.fromEntries(
  Object.entries({ un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, demi: 0.5 })
    .map(([w, n]) => [tokens(w)[0], n])
);
/* Mots de négation : ce qui suit dans le segment n'est pas compté. */
const NEGATIONS = new Set(tokens('sans pas ni zéro aucun aucune'));

/* Mots de forme : "flocons de X", "farine de X" sont jugés comme X.
   Le mot de forme seul ("des flocons") garde sa propre catégorie.        */
const FORM_WORDS = new Set(tokens('flocon farine'));
const LOOKBACK_SKIP = new Set(tokens('de d des du tranche part portion bol verre tasse morceau poignée cuillère carré assiette petit petite grand grande gros'));

/* Prépare le dictionnaire : mots perso, plats composés, mots simples.
   Ordre de recherche : le plus de mots d'abord, puis le plus long ;
   à égalité, mot perso > plat composé > mot simple. Un même nom ne
   garde que l'entrée la plus prioritaire.                               */
const PRIORITY = { custom: 3, dish: 2, simple: 1 };
let baseCache = null;
function baseEntries() {
  if (baseCache) return baseCache;
  const dishes = DISHES.map(([kw, comps]) => ({
    kw, kind: 'dish',
    comps: comps.map(c => (Array.isArray(c) ? { cat: c[0], p: c[1] } : { cat: c, p: 1 })).filter(c => CATEGORIES[c.cat]),
  }));
  const simple = KEYWORDS.filter(e => CATEGORIES[e.cat]).map(e => ({ kw: e.kw, kind: 'simple', comps: [{ cat: e.cat, p: 1 }] }));
  baseCache = [...dishes, ...simple].map(e => ({ ...e, toks: tokens(e.kw) })).filter(e => e.toks.length);
  return baseCache;
}
function buildDictionary(customWords = []) {
  const custom = customWords
    .filter(w => CATEGORIES[w.cat])
    // Les mots perso sont stockés déjà normalisés : on ne les retraite pas.
    .map(w => ({ kw: w.kw, kind: 'custom', comps: [{ cat: w.cat, p: 1 }], toks: String(w.kw).split(' ').filter(Boolean) }))
    .filter(e => e.toks.length);
  const byKey = new Map();
  for (const e of [...custom, ...baseEntries()]) {
    const key = e.toks.join(' ');
    const prev = byKey.get(key);
    if (!prev || PRIORITY[e.kind] > PRIORITY[prev.kind]) byKey.set(key, e);
  }
  return [...byKey.values()].sort((a, b) =>
    b.toks.length - a.toks.length || b.kw.length - a.kw.length || PRIORITY[b.kind] - PRIORITY[a.kind]);
}

/* Distance d'édition (fautes de frappe) entre deux mots courts. */
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
/* Deux mots assez proches pour être une faute de frappe (même initiale). */
/* Mots dérivés (métiers, lieux) : "fromager" n'est pas une faute pour "fromage". */
const DERIVED = /(ier|iere|eur|euse|erie|er)$/;
const derivedWord = (t, k) => { const m = t.match(DERIVED); return Boolean(m) && !k.endsWith(m[1]); };
function closeEnough(t, k) {
  if (t.length < PARSE.FUZZY_MIN_LENGTH || t[0] !== k[0] || derivedWord(t, k)) return false;
  const max = t.length >= PARSE.FUZZY_TWO_TYPOS_LENGTH ? 2 : 1;
  return editDistance(t, k, max) <= max;
}

/* Tolérance : 1 faute dès 5 lettres, 2 fautes dès 9 lettres (PARSE dans config.js),
   jamais sur la première lettre. */
function fuzzyFind(tok, dict) {
  if (tok.length < PARSE.FUZZY_MIN_LENGTH) return null;
  const max = tok.length >= PARSE.FUZZY_TWO_TYPOS_LENGTH ? 2 : 1;
  let best = null, bestD = max + 1, tie = false;
  for (const e of dict) {
    // Un seul mot, longueur proche, même première lettre (les fautes portent
    // rarement sur l'initiale : "verrine" ne devient pas "terrine").
    if (e.toks.length !== 1 || e.toks[0][0] !== tok[0] || Math.abs(e.toks[0].length - tok.length) > max || derivedWord(tok, e.toks[0])) continue;
    const d = editDistance(tok, e.toks[0], max);
    if (d < bestD) { best = e; bestD = d; tie = false; }
    else if (d === bestD && best && best.comps[0].cat !== e.comps[0].cat) tie = true;
  }
  return best && !tie ? best : null;   // deux candidats différents : on ne devine pas
}

/* Transforme une entrée du dictionnaire en aliments évaluables.
   q = { n: nombre lu ou null, grams: poids lu ou null, mult: taille }.   */
function entryItems(entry, q, extra = {}) {
  const ref = PARSE.REF_PORTION_G;
  const base = cat => {
    if (q.grams) return q.grams / (entry.kind === 'dish' ? ref.plat : (ref[cat] || ref.default));
    return q.n ?? 1;
  };
  // Plat composé : on garde la quantité du plat (dishQty) et le poids de
  // chaque composant (perDish), pour pouvoir régler le plat d'un seul geste.
  const dishQty = clampPortions((q.grams ? q.grams / ref.plat : (q.n ?? 1)) * q.mult);
  return entry.comps.map(c => ({
    label: entry.kw, cat: c.cat,
    portions: c.cat === 'alcool' && q.cl
      ? clampPortions((q.cl / alcoholRefCl(entry.kw)) * q.mult, ALCOHOL.MAX_PORTIONS)
      : clampPortions(base(c.cat) * c.p * q.mult, c.cat === 'alcool' ? ALCOHOL.MAX_PORTIONS : undefined),
    source: 'texte',
    ...(entry.kind === 'dish' ? { dish: entry.kw, perDish: c.p, dishQty } : {}), ...extra,
  }));
}

/* Change le nombre de portions : d'un aliment (index) ou d'un plat entier
   (tous ses composants, proportionnellement). Renvoie la nouvelle liste. */
export function setPortions(items, target, value) {
  return items.map((it, i) => {
    if (target.dish ? it.dish === target.dish : i === target.index) {
      const max = it.cat === 'alcool' ? ALCOHOL.MAX_PORTIONS : undefined;
      const v = clampPortions(value, max);
      if (target.dish) return { ...it, dishQty: v, portions: clampPortions(v * (it.perDish ?? 1), max) };
      return { ...it, portions: v };
    }
    return it;
  });
}

/* ---------------------------------------------------------------------
   1. parseMeal : "2 œufs, pain complet et café" ->
      [{label:'œufs', cat:'oeufs', portions:2}, ...] + aliments inconnus
   --------------------------------------------------------------------- */
export function parseMeal(text, customWords = []) {
  const dict = buildDictionary(customWords);
  const segments = String(text || '')
    .split(/[,;\n+\/]|\s(?:et|avec|puis|plus|ainsi que)\s/i)
    .map(s => s.trim())
    .filter(Boolean);

  const items = [];
  const unknown = [];

  for (const seg of segments) {
    const segStart = items.length;
    const toks = tokens(seg);
    const used = new Array(toks.length).fill(false);
    const negated = new Array(toks.length).fill(false);
    let found = 0;

    // 1) mots-clés contenant une négation ("compote sans sucre", "coca zéro"),
    // 2) négation : ce qui suit "sans", "pas de", "ni", "zéro", "aucun"
    //    n'est pas mangé ("pas de dessert", "ni beurre ni crème"), 3) le reste.
    const hasNeg = e => e.toks.some(t => NEGATIONS.has(t));
    const ordered = [...dict.filter(hasNeg), null, ...dict.filter(e => !hasNeg(e))];
    for (const entry of ordered) {
      if (entry === null) {
        const k = toks.findIndex((t, i) => NEGATIONS.has(t) && !used[i]);
        if (k >= 0) for (let i = k; i < toks.length; i++) { used[i] = true; negated[i] = true; }
        continue;
      }
      const n = entry.toks.length;
      for (let i = 0; i + n <= toks.length; i++) {
        // Expression de plusieurs mots : une faute tolérée sur un seul mot
        // ("flocon d'epautre" = "flocon d'épeautre").
        let ok = true, typo = null;
        for (let j = 0; j < n; j++) {
          const t = toks[i + j];
          if (used[i + j]) { ok = false; break; }
          if (t === entry.toks[j]) continue;
          if (n >= 2 && !typo && closeEnough(t, entry.toks[j])) { typo = t; continue; }
          ok = false; break;
        }
        if (!ok) continue;
        for (let j = 0; j < n; j++) used[i + j] = true;
        items.push(...entryItems(entry, quantityBefore(toks, i, used), { ...(typo ? { typo } : {}), _s: i, _e: i + n, _kind: entry.kind }));
        found++;
      }
    }

    dropFormWords(items, segStart);

    // Mots restants : faute de frappe probable ? sinon, aliment inconnu.
    const significant = i => !used[i] && !STOP.has(toks[i]) && !/^\d+([.,]\d+)?$/.test(toks[i]) && !NUM_WORDS[toks[i]];
    toks.forEach((t, i) => {
      if (!significant(i)) return;
      const guess = fuzzyFind(t, dict);
      if (!guess) return;
      used[i] = true;
      items.push(...entryItems(guess, quantityBefore(toks, i, used), { typo: t, _s: i, _e: i + 1, _kind: guess.kind }));
      found++;
    });
    dropFormWords(items, segStart);
    applyCarriers(items, segStart, toks);
    applyModifiers(items, segStart, toks);
    const rest = toks.filter((t, i) => significant(i));
    // key : mots significatifs déjà normalisés (servent de mot-clé perso).
    // partial : le segment contenait aussi des aliments reconnus.
    if (rest.length) unknown.push({ label: found ? rest.join(' ') : seg, key: rest.join(' '), partial: found > 0 });
  }
  // Positions internes retirées avant de rendre le résultat.
  return { items: mergeSame(items.map(({ _s, _e, _kind, ...it }) => it)), unknown };
}

/* Recherche dans les aliments reconnus (onglet Profil). */
export function searchFoods(query, customWords = [], limit = 30) {
  const q = tokens(query).join(' ');
  if (q.length < 2) return [];
  const dict = buildDictionary(customWords);
  const hits = dict.filter(e => e.toks.join(' ').includes(q));
  hits.sort((a, b) => (b.toks.join(' ').startsWith(q) ? 1 : 0) - (a.toks.join(' ').startsWith(q) ? 1 : 0) || a.kw.localeCompare(b.kw, 'fr'));
  if (!hits.length && !q.includes(' ')) {
    const guess = fuzzyFind(q, dict);
    if (guess) hits.push(guess);
  }
  return hits.slice(0, limit).map(e => ({
    kw: e.kw, kind: e.kind,
    parts: e.comps.map(c => ({ cat: c.cat, label: CATEGORIES[c.cat].label, level: CATEGORIES[c.cat].withinLimit, p: c.p })),
  }));
}

/* Qualificatifs (MODIFIERS dans foods.js) : repérés dans le segment,
   ils changent la catégorie (recat) ou s'attachent aux aliments (mods). */
const MOD_TOKENS = Object.fromEntries(Object.entries(MODIFIERS).map(([id, m]) => [id, {
  words: m.words.map(w => tokens(w)), blockedBy: (m.blockedBy || []).map(w => tokens(w)),
}]));
const hasPhrase = (toks, phrase) => toks.some((_, i) => phrase.every((p, j) => toks[i + j] === p));
function applyModifiers(items, start, toks) {
  const present = Object.keys(MODIFIERS).filter(id =>
    MOD_TOKENS[id].words.some(w => hasPhrase(toks, w)) && !MOD_TOKENS[id].blockedBy.some(w => hasPhrase(toks, w)));
  if (!present.length) return;
  for (const it of items.slice(start)) {
    for (const id of present) {
      const m = MODIFIERS[id];
      if (m.recat && m.recat[it.cat]) { it.cat = m.recat[it.cat]; it.mods = [...(it.mods || []), id]; }
      else if (m.appliesTo && m.appliesTo.includes(it.cat)) it.mods = [...(it.mods || []), id];
    }
  }
}

/* Aliments "support" (CARRIERS dans foods.js) : "pain de maïs" est un seul
   aliment, "pain aux noix" ne compte pas les noix à part, "pâtes au saumon"
   garde les deux. */
const CARRIER_RULES = Object.fromEntries(Object.entries(CARRIERS).map(([w, r]) => [tokens(w)[0], r]));
const OVERRIDES = Object.fromEntries(Object.entries(FLOUR_OVERRIDE).map(([w, c]) => [tokens(w).join(' '), c]));
const DE = new Set(tokens('de d du des'));
const AUX = new Set(tokens('au aux à la l'));
function applyCarriers(items, start, toks) {
  const seg = items.slice(start);
  const drop = new Set();
  for (const c of seg) {
    if (c._kind !== 'simple' || drop.has(c)) continue;
    const rule = CARRIER_RULES[tokens(c.label)[0]];
    if (!rule) continue;
    // Mots de liaison juste après le support : "de", "d'", "aux", "à la"...
    let k = c._e, link = null;
    while (k < toks.length && (DE.has(toks[k]) || AUX.has(toks[k]))) { link = link || (DE.has(toks[k]) ? 'de' : 'aux'); k++; }
    if (!link) continue;
    const xs = seg.filter(x => x !== c && x._s === k);
    if (!xs.length || xs.some(x => CATEGORIES[x.cat]?.treatmentAlert)) continue;
    const mode = rule[link];
    if (link === 'de' && mode === 'flour') {
      const x = xs[0];
      const flourCat = OVERRIDES[tokens(x.label).join(' ')] || x.cat;
      if (xs.length === 1 && FLOUR_CATS.includes(flourCat)) {
        // Un seul aliment : le support, dans la catégorie de la farine.
        c.cat = flourCat;
        c.label = `${c.label} ${toks[c._e] === tokens("d'")[0] ? "d'" : 'de '}${x.label}`.replace("d' ", "d'");
        drop.add(x);
      } else {
        drop.add(c);                         // "pain de viande" : seule la viande compte
      }
    } else if (mode === 'drop') {
      xs.forEach(x => drop.add(x));          // garniture ou ingrédient : pas de portion à part
    }
  }
  if (drop.size) items.splice(start, seg.length, ...seg.filter(x => !drop.has(x)));
}

/* Retire "flocons" / "farine" seuls quand le segment nomme aussi l'aliment. */
function dropFormWords(items, start) {
  const seg = items.slice(start);
  const isForm = it => !it.dish && FORM_WORDS.has(tokens(it.label).join(' '));
  if (seg.some(isForm) && seg.some(it => !isForm(it))) {
    const keep = seg.filter(it => !isForm(it));
    items.splice(start, seg.length, ...keep);
  }
}

/* Cherche la quantité juste avant l'aliment :
   "2 tranches de jambon" (nombre), "300 g de steak" (poids converti en
   portions), "double cheeseburger", "un peu de fromage" (taille).        */
const GRAM_UNITS = { g: 1, gr: 1, gramme: 1, kg: 1000 };
const VOLUME_CL = { cl: 1, centilitre: 1, ml: 0.1, l: 100, litre: 100 };
const CONTAINERS = Object.fromEntries(Object.entries(ALCOHOL.CONTAINERS_CL).map(([w, v]) => [tokens(w)[0], v]));
const SIZE = Object.fromEntries(Object.entries(PARSE.SIZE_WORDS).map(([w, v]) => [tokens(w)[0], v]));
function quantityBefore(toks, start, used) {
  const q = { n: null, grams: null, cl: null, mult: 1 };
  let container = null;                               // "une bouteille de vin"
  for (let k = start - 1, steps = 0; k >= 0 && steps < 5; k--, steps++) {
    const t = toks[k];
    if (used[k]) break;                               // appartient à l'aliment précédent
    if (/^\d+([.,]\d+)?$/.test(t)) {
      const v = parseFloat(t.replace(',', '.'));
      const unit = toks[k + 1];
      if (GRAM_UNITS[unit]) q.grams = v * GRAM_UNITS[unit];
      else if (VOLUME_CL[unit]) q.cl = v * VOLUME_CL[unit];   // converti en verres pour l'alcool
      else if (container) q.cl = v * container;
      else if (!UNITS.has(unit)) q.n = v;
      break;
    }
    if (UNITS.has(t)) continue;
    if (CONTAINERS[t]) { container = CONTAINERS[t]; continue; }
    if (NUM_WORDS[t]) { if (container) q.cl = NUM_WORDS[t] * container; else q.n = NUM_WORDS[t]; break; }
    if (SIZE[t] && toks[k + 1] !== FLOCON) { q.mult *= SIZE[t]; continue; }
    if (!LOOKBACK_SKIP.has(t)) break;
  }
  if (container && q.cl === null && q.n === null) q.cl = container;
  return q;
}

/* Verres standard pour un volume d'alcool : bière, vin ou spiritueux. */
const BEER_TOKS = new Set(ALCOHOL.BEERS.map(w => tokens(w).join(' ')));
const SPIRIT_TOKS = new Set(ALCOHOL.SPIRITS.map(w => tokens(w).join(' ')));
function alcoholRefCl(kw) {
  const t = tokens(kw);
  if (t.some(x => BEER_TOKS.has(x))) return ALCOHOL.REF_CL.biere;
  if (t.some(x => SPIRIT_TOKS.has(x)) || SPIRIT_TOKS.has(t.join(' '))) return ALCOHOL.REF_CL.spiritueux;
  return ALCOHOL.REF_CL.vin;
}
const FLOCON = tokens('flocon')[0];
/* Bornes : 0,5 à MAX_PORTIONS_PER_ITEM, arrondi à la demi-portion. */
const clampPortions = (n, max = PARSE.MAX_PORTIONS_PER_ITEM) => Math.max(0.5, Math.min(max, Math.round((Number.isFinite(n) ? n : 1) * 2) / 2));

/* Fusionne deux mentions identiques ("pain... pain"). */
function mergeSame(items) {
  const out = [];
  for (const it of items) {
    const same = out.find(o => o.cat === it.cat && o.label === it.label);
    if (same) {
      same.portions = clampPortions(same.portions + it.portions, same.cat === 'alcool' ? ALCOHOL.MAX_PORTIONS : undefined);
      if (same.dish) same.dishQty = clampPortions((same.dishQty ?? 1) + (it.dishQty ?? 1));
    }
    else out.push({ ...it });
  }
  return out;
}

/* ---------------------------------------------------------------------
   2. productToItem : produit Open Food Facts -> aliment évaluable.
   Si la catégorie du produit est reconnue, la règle de fréquence de cette
   catégorie s'applique ; la composition peut aggraver le verdict.
   Sinon, verdict calculé sur la composition seule (SCAN dans config.js).
   --------------------------------------------------------------------- */
export function productToItem(product, code = '') {
  const p = product || {};
  const n = p.nutriments || {};
  const tags = (p.categories_tags || []).map(t => String(t).replace(/^\w\w:/, ''));
  const isDrink = tags.some(t => /(^|-)beverages?($|-)|(^|-)drinks?($|-)/.test(t));
  const ingr = String(p.ingredients_text_fr || p.ingredients_text || '').toLowerCase();
  const analysis = p.ingredients_analysis_tags || [];

  const num = v => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v));
  const sat = num(n['saturated-fat_100g']);
  const fiber = num(n['fiber_100g']);
  const sugars = num(n['sugars_100g']);
  const trans = num(n['trans-fat_100g']);

  const notes = [];
  const P = SCAN.POINTS;
  let score = 0;
  let known = false;

  const satLow = isDrink ? SCAN.SAT_LOW_DRINK : SCAN.SAT_LOW;
  const satHigh = isDrink ? SCAN.SAT_HIGH_DRINK : SCAN.SAT_HIGH;
  const sugarHigh = isDrink ? SCAN.SUGAR_HIGH_DRINK : SCAN.SUGAR_HIGH;
  const unit = isDrink ? '100 ml' : '100 g';

  if (sat !== null) {
    known = true;
    if (sat <= satLow) { score += P.satLow; notes.push(`Graisses saturées faibles (${fmt(sat)} g / ${unit}).`); }
    else if (sat > satHigh) { score += P.satHigh; notes.push(`Graisses saturées élevées (${fmt(sat)} g / ${unit}).`); }
    else { score += P.satMid; notes.push(`Graisses saturées moyennes (${fmt(sat)} g / ${unit}).`); }
  }
  if (fiber !== null) {
    known = true;
    if (fiber >= SCAN.FIBER_RICH) { score += P.fiberRich; notes.push(`Riche en fibres (${fmt(fiber)} g / ${unit}).`); }
    else if (fiber >= SCAN.FIBER_SOURCE) { score += P.fiberSource; notes.push(`Source de fibres (${fmt(fiber)} g / ${unit}).`); }
  }
  if (sugars !== null && sugars > sugarHigh) {
    known = true; score += P.sugarHigh; notes.push(`Très sucré (${fmt(sugars)} g de sucres / ${unit}).`);
  }
  const palm = analysis.includes('en:palm-oil') || /palme|palmiste|coprah|huile de coco/.test(ingr);
  const hydro = /hydrog[eé]n/.test(ingr) || (trans !== null && trans > 0);
  let penalty = 0;
  if (palm) { score += P.palmOil; penalty++; notes.push('Contient de l\'huile de palme ou de coco (graisses saturées).'); }
  if (hydro) { score += P.hydrogenated; penalty++; notes.push('Graisses hydrogénées ou acides gras trans : à éviter.'); }

  const cat = mapOffCategory(tags);
  const nutriLevel = scoreToLevel(Math.max(-2, Math.min(2, score)));
  const name = p.product_name_fr || p.product_name || 'Produit scanné';
  const label = p.brands ? `${name} (${String(p.brands).split(',')[0].trim()})` : name;

  const item = {
    label, portions: 1, source: 'scan', code, notes,
    nutri: { sat, fiber, sugars, isDrink },
    satRich: sat !== null && sat > satHigh,
  };
  if (cat) {
    item.cat = cat;
    // Composition moins bonne que la catégorie : la composition réelle abaisse
    // le verdict (1 cran par tranche de 2 niveaux d'écart, arrondi au-dessus).
    // Pas pour les catégories déjà riches en graisses saturées (fromage...),
    // dont le niveau tient déjà compte : la fréquence fait le reste.
    const catBase = CATEGORIES[cat].withinLimit;
    const gap = LEVELS[catBase].score - LEVELS[nutriLevel].score;
    if (known && gap > 0 && !CATEGORIES[cat].satRich) {
      penalty += Math.ceil(gap / 2);
      notes.push('Composition moins bonne que la moyenne de sa catégorie.');
    }
    item.nutriPenalty = penalty;
  } else {
    item.cat = null;
    item.fixedLevel = known || palm || hydro ? nutriLevel : 'neutre';
    if (!known) notes.push('Valeurs nutritionnelles absentes dans Open Food Facts : verdict peu fiable.');
  }
  return item;
}
function mapOffCategory(tags) {
  for (const [pattern, cat] of OFF_CATEGORY_MAP) {
    if (tags.some(t => `-${t}-`.includes(`-${pattern}-`))) return cat;
  }
  return null;
}
const fmt = x => String(Math.round(x * 10) / 10).replace('.', ',');

/* ---------------------------------------------------------------------
   Outils de niveaux
   --------------------------------------------------------------------- */
export function scoreToLevel(score) {
  const r = Math.max(-2, Math.min(2, Math.round(score)));
  return LEVEL_ORDER.find(id => LEVELS[id].score === r);
}
function downgrade(level, steps = 1) {
  const i = LEVEL_ORDER.indexOf(level);
  return LEVEL_ORDER[Math.max(0, i - steps)];
}

/* Seuil effectif d'une catégorie, selon le profil. */
export function effectiveMax(catId, profile = {}) {
  const c = CATEGORIES[catId];
  if (!c || c.maxPerWeek === null || c.maxPerWeek === undefined) return null;
  if (profile.tgHigh && c.tgSensitive) return Math.max(c.maxPerWeek >= 1 ? 1 : 0, Math.floor(c.maxPerWeek * PROFILE_RULES.TG_FACTOR));
  return c.maxPerWeek;
}

/* Portions consommées par catégorie dans la fenêtre [at - WINDOW_DAYS, at[. */
export function windowCounts(entries, at = Date.now(), excludeId = null) {
  const from = at - WINDOW_DAYS * DAY_MS;
  const counts = {};
  let sat = 0;
  for (const e of entries || []) {
    if (e.id === excludeId || e.ts < from || e.ts >= at) continue;
    for (const it of e.items || []) {
      const p = Number(it.portions) || 1;
      if (it.cat) counts[it.cat] = (counts[it.cat] || 0) + p;
      if (isSatRich(it)) sat += p;
    }
  }
  return { counts, sat };
}
const isSatRich = it => Boolean((it.cat && CATEGORIES[it.cat]?.satRich) || it.satRich);
const plural = (n, w) => `${fmt(n)} ${w}${n > 1 ? 's' : ''}`;

/* ---------------------------------------------------------------------
   3. evaluateMeal : cœur de la logique contextuelle
   --------------------------------------------------------------------- */
export function evaluateMeal(items, entries, profile = {}, at = Date.now(), excludeId = null) {
  const { counts, sat: satPrior } = windowCounts(entries, at, excludeId);

  // Portions du repas lui-même, par catégorie et pour le budget saturé.
  const mealCounts = {};
  let satMeal = 0;
  for (const it of items) {
    const p = Number(it.portions) || 1;
    if (it.cat) mealCounts[it.cat] = (mealCounts[it.cat] || 0) + p;
    if (isSatRich(it)) satMeal += p;
  }
  const satTotal = satPrior + satMeal;
  const satOver = satTotal > FREQ.SAT_BUDGET_PER_WEEK;

  const results = items.map(it => {
    const c = it.cat ? CATEGORIES[it.cat] : null;
    const lines = [];
    let level;
    let heavy = false;

    if (c) {
      const prior = counts[it.cat] || 0;
      const total = prior + mealCounts[it.cat];
      const max = effectiveMax(it.cat, profile);
      level = c.withinLimit;
      lines.push(c.why);

      if (max !== null) {
        const tgNote = profile.tgHigh && c.tgSensitive ? ' (réduit car triglycérides élevés)' : '';
        if (max > 0) lines.push(`Ces ${WINDOW_DAYS} derniers jours : ${plural(prior, 'portion')} déjà. Avec ce repas : ${fmt(total)} pour un seuil indicatif de ${fmt(max)}${tgNote}.`);
        if (total > max) {
          level = c.overLimit;
          if (max > 0 && total > max * FREQ.HEAVY_FACTOR) {
            level = 'limiter'; heavy = true;
            lines.push('Tu dépasses largement le seuil : c\'est la répétition qui pèse sur ton cholestérol.');
          } else if (max > 0) {
            lines.push('Seuil dépassé : le verdict baisse d\'un cran.');
          }
          if (c.swap) lines.push(`À la place : ${c.swap}`);
        } else if (max > 0 && c.withinLimit !== c.overLimit) {
          lines.push(`Encore dans ton seuil : ${c.overLimit === 'limiter' ? 'garde-le pour une occasion.' : 'pas d\'inquiétude.'}`);
        }
      }
      if (c.minPerWeek && (counts[it.cat] || 0) < c.minPerWeek) {
        lines.push(`Bon point : ça t'aide à atteindre ton objectif de ${fmt(c.minPerWeek)} portions par semaine (${fmt(counts[it.cat] || 0)} pour l'instant).`);
      }
    } else {
      level = it.fixedLevel || 'neutre';
    }

    // Composition du produit scanné (huile de palme, trans...).
    // Qualificatifs : instantané, soufflé, sucré... (MODIFIERS dans foods.js)
    for (const id of it.mods || []) {
      const m = MODIFIERS[id];
      if (!m) continue;
      if (m.downgrade) level = downgrade(level, m.downgrade);
      if (m.note) lines.push(`${m.note}${m.reliability === 'INCERTAIN' ? ' (sujet incertain)' : ''}${m.downgrade ? ` Un cran de moins.` : ''}`);
    }

    if (it.nutriPenalty) {
      level = downgrade(level, it.nutriPenalty);
      lines.push(`Composition défavorable : ${it.nutriPenalty > 1 ? `${it.nutriPenalty} crans` : 'un cran'} de moins.`);
    }

    // Budget global "graisses saturées".
    if (isSatRich(it) && satOver && level !== 'limiter') {
      level = downgrade(level);
      lines.push(`Budget graisses saturées de la semaine dépassé (${fmt(satTotal)} portions sur ${FREQ.SAT_BUDGET_PER_WEEK}) : un cran de moins.`);
    }

    if (it.notes?.length) lines.push(...it.notes);
    return {
      ...it,
      catLabel: c ? c.label : 'Produit non classé',
      level, heavy, lines,
      alert: c?.alert || null,
      treatmentAlert: Boolean(c?.treatmentAlert),
      advice: c?.advice || null,
      reliability: c?.reliability || (it.source === 'scan' ? 'INDICATIF' : null),
    };
  });

  return { items: results, meal: combineMeal(results), satTotal, satOver };
}

/* Verdict global du repas (règles MEAL dans config.js). */
export function combineMeal(results) {
  if (!results.length) return null;
  // mealWeight 0 (eau, café, condiments) : ignoré, sauf si le repas ne
  // contient que cela.
  const weightOf = r => (r.cat && CATEGORIES[r.cat]?.mealWeight !== undefined ? CATEGORIES[r.cat].mealWeight : 1);
  const counted = results.some(r => weightOf(r) > 0) ? results.filter(r => weightOf(r) > 0) : results;
  let sum = 0, weight = 0, worst = 2;
  for (const r of counted) {
    const s = LEVELS[r.level].score;
    const w = (Number(r.portions) || 1) * (weightOf(r) || 1);
    sum += s * w; weight += w;
    worst = Math.min(worst, s);
  }
  const mean = sum / weight;
  const capped = Math.min(Math.round(mean), worst + MEAL.MEAL_CAP_GAP);
  let level = scoreToLevel(capped);
  const reasons = [`Moyenne des aliments : ${fmt(mean)} sur une échelle de -2 à +2.`];
  if (Math.round(mean) > worst + MEAL.MEAL_CAP_GAP) reasons.push('Plafonné par l\'aliment le moins favorable.');
  if (MEAL.TREATMENT_ALERT_FORCES_LIMITER && results.some(r => r.treatmentAlert)) {
    level = 'limiter';
    reasons.push('Un aliment interagit avec ton traitement.');
  }
  return { level, mean, reasons };
}

/* ---------------------------------------------------------------------
   4. weekSummary : où en es-tu sur la période ?
   --------------------------------------------------------------------- */
export function weekSummary(entries, profile = {}, at = Date.now()) {
  const { counts, sat } = windowCounts(entries, at + 1);
  const rows = Object.entries(CATEGORIES)
    .map(([id, c]) => ({
      id, label: c.label, count: counts[id] || 0,
      max: effectiveMax(id, profile), min: c.minPerWeek || null,
    }))
    .filter(r => r.count > 0 || r.min || (r.max !== null && r.max > 0 && CATEGORIES[r.id].satRich));
  const limits = rows.filter(r => r.max !== null && !r.min).sort((a, b) => ratio(b) - ratio(a));
  const goals = rows.filter(r => r.min).sort((a, b) => a.count / a.min - b.count / b.min);
  const other = rows.filter(r => !limits.includes(r) && !goals.includes(r));
  const fiber = { label: SOLUBLE_FIBER.label, count: fiberCount(counts), min: SOLUBLE_FIBER.minPerWeek };
  return { limits, goals, other, sat, satBudget: FREQ.SAT_BUDGET_PER_WEEK, fiber };
}
/* Alcool jour par jour sur [from, to[ : verres standard par jour (date
   locale), jours avec alcool, jours sans, jours au-delà de DAILY_MAX. */
export function alcoholDays(entries, from, to) {
  const perDay = {};
  for (const e of entries || []) {
    if (e.ts < from || e.ts >= to) continue;
    const n = (e.items || []).filter(it => it.cat === 'alcool').reduce((s, it) => s + (Number(it.portions) || 1), 0);
    if (!n) continue;
    const d = new Date(e.ts);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    perDay[key] = (perDay[key] || 0) + n;
  }
  const nbDays = Math.round((to - from) / 86400000);
  const total = Object.values(perDay).reduce((s, n) => s + n, 0);
  const drinkDays = Object.keys(perDay).length;
  const heavy = Object.entries(perDay).filter(([, n]) => n > ALCOHOL.DAILY_MAX).map(([day, n]) => ({ day, n })).sort((a, b) => a.day.localeCompare(b.day));
  return { total, perDay, drinkDays, freeDays: Math.max(0, nbDays - drinkDays), heavy };
}

/* Portions de fibres solubles : somme des catégories de SOLUBLE_FIBER. */
export const fiberCount = counts => SOLUBLE_FIBER.cats.reduce((n, c) => n + (counts[c] || 0), 0);

/* ---------------------------------------------------------------------
   Remplacements proposés pendant la saisie : pour chaque aliment jugé
   "occasionnel" ou "à limiter" compte tenu de la semaine, l'alternative
   de sa catégorie (champ swap de foods.js).
   --------------------------------------------------------------------- */
export function swapHints(evaluation, max = 3) {
  const seen = new Set();
  const out = [];
  for (const r of evaluation?.items || []) {
    const c = r.cat && CATEGORIES[r.cat];
    if (!c || !c.swap || seen.has(r.cat) || LEVELS[r.level].score > LEVELS.occasionnel.score) continue;
    seen.add(r.cat);
    out.push({ label: r.dish || r.label, cat: r.cat, level: r.level, swap: c.swap, treatment: Boolean(r.treatmentAlert) });
    if (out.length >= max) break;
  }
  return out;
}
const ratio = r => (r.max ? r.count / r.max : r.count ? 99 : 0);

/* ---------------------------------------------------------------------
   5. suggestions : habitudes adaptées à ta semaine
   --------------------------------------------------------------------- */
const IDEAS = {
  legumes: 'une crudité en entrée et une moitié d\'assiette de légumes cuits',
  fruits: 'un fruit au petit-déjeuner et un en collation',
  legumineuses: 'une salade de lentilles, un houmous ou un chili sin carne',
  avoine_orge: 'des flocons d\'avoine au petit-déjeuner (porridge ou muesli sans sucre)',
  fruits_coque: 'une petite poignée de noix ou d\'amandes nature (environ 30 g)',
  poisson_gras: 'des sardines, du maquereau ou du saumon',
  cereales_completes: 'pain complet ou riz complet à la place de la version blanche',
};

export function suggestions(entries, profile = {}, at = Date.now()) {
  const s = weekSummary(entries, profile, at);
  const out = [];
  const hasData = (entries || []).some(e => e.ts >= at - WINDOW_DAYS * DAY_MS);
  if (!hasData) {
    out.push({ kind: 'info', text: 'Note tes repas quelques jours : les conseils s\'adapteront à ce que tu manges vraiment.' });
  }
  for (const r of s.limits) {
    if (r.max === null) continue;
    const c = CATEGORIES[r.id];
    if (r.count > r.max) out.push({ kind: 'stop', text: `${c.label} : ${fmt(r.count)} portions pour un seuil de ${fmt(r.max)}. Les prochains jours, choisis plutôt : ${(c.swap || 'une alternative végétale').replace(/\.$/, '')}.` });
    else if (r.max > 0 && r.count === r.max) out.push({ kind: 'warn', text: `${c.label} : seuil atteint (${fmt(r.count)} sur ${fmt(r.max)}). Fais une pause jusqu'à la fin de la période.` });
  }
  if (s.sat > s.satBudget) out.push({ kind: 'stop', text: `Graisses saturées : ${fmt(s.sat)} portions riches sur ${s.satBudget} cette semaine. Prochains repas : poisson, légumineuses, huile de colza ou d'olive.` });
  if (hasData) {
    const alc = alcoholDays(entries, at - WINDOW_DAYS * DAY_MS, at + 1);
    if (alc.heavy.length) out.push({ kind: 'stop', text: `Alcool : plus de ${ALCOHOL.DAILY_MAX} verres en une journée ${alc.heavy.length} fois cette semaine. C'est ce qui pèse le plus sur les triglycérides.` });
    else if (alc.drinkDays && alc.freeDays < ALCOHOL.FREE_DAYS_MIN) out.push({ kind: 'warn', text: `Alcool : ${alc.freeDays} jour${alc.freeDays > 1 ? 's' : ''} sans alcool sur 7. Vise au moins ${ALCOHOL.FREE_DAYS_MIN} jours sans.` });
  }
  if (hasData && s.fiber.count < s.fiber.min) {
    out.push({ kind: 'go', text: `Fibres solubles : ${fmt(s.fiber.count)} portions sur ${fmt(s.fiber.min)} visées. Idée : flocons d'avoine le matin, un plat de légumineuses, ou de l'orge à la place du riz.` });
  }
  if (hasData) {
    for (const r of s.goals) {
      if (r.count < r.min && IDEAS[r.id]) out.push({ kind: 'go', text: `${CATEGORIES[r.id].label} : ${fmt(r.count)} sur ${fmt(r.min)} visées. Idée : ${IDEAS[r.id]}.` });
    }
  }
  return out;
}

/* Petite aide pour l'interface. */
export const levelInfo = id => LEVELS[id];
