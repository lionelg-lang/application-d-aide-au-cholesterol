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
import { WINDOW_DAYS, LEVELS, LEVEL_ORDER, FREQ, MEAL, PARSE, PROFILE_RULES, SCAN } from './config.js';
import { CATEGORIES, KEYWORDS, DISHES, MODIFIERS, OFF_CATEGORY_MAP } from './foods.js';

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
function closeEnough(t, k) {
  if (t.length < PARSE.FUZZY_MIN_LENGTH || t[0] !== k[0]) return false;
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
    if (e.toks.length !== 1 || e.toks[0][0] !== tok[0] || Math.abs(e.toks[0].length - tok.length) > max) continue;
    const d = editDistance(tok, e.toks[0], max);
    if (d < bestD) { best = e; bestD = d; tie = false; }
    else if (d === bestD && best && best.comps[0].cat !== e.comps[0].cat) tie = true;
  }
  return best && !tie ? best : null;   // deux candidats différents : on ne devine pas
}

/* Transforme une entrée du dictionnaire en aliments évaluables. */
function entryItems(entry, portions, extra = {}) {
  return entry.comps.map(c => ({
    label: entry.kw, cat: c.cat, portions: clampPortions(portions * c.p), source: 'texte',
    ...(entry.kind === 'dish' ? { dish: entry.kw } : {}), ...extra,
  }));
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

    // 1) mots-clés contenant "sans" ("compote sans sucre"), 2) négation :
    // ce qui suit "sans" n'est pas mangé ("café sans sucre"), 3) le reste.
    const SANS = tokens('sans')[0];
    const ordered = [...dict.filter(e => e.toks.includes(SANS)), null, ...dict.filter(e => !e.toks.includes(SANS))];
    for (const entry of ordered) {
      if (entry === null) {
        const k = toks.findIndex((t, i) => t === SANS && !used[i]);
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
        items.push(...entryItems(entry, portionsBefore(toks, i, used), typo ? { typo } : {}));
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
      items.push(...entryItems(guess, portionsBefore(toks, i, used), { typo: t }));
      found++;
    });
    dropFormWords(items, segStart);
    applyModifiers(items, segStart, toks);
    const rest = toks.filter((t, i) => significant(i));
    // key : mots significatifs déjà normalisés (servent de mot-clé perso).
    // partial : le segment contenait aussi des aliments reconnus.
    if (rest.length) unknown.push({ label: found ? rest.join(' ') : seg, key: rest.join(' '), partial: found > 0 });
  }
  return { items: mergeSame(items), unknown };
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

/* Retire "flocons" / "farine" seuls quand le segment nomme aussi l'aliment. */
function dropFormWords(items, start) {
  const seg = items.slice(start);
  const isForm = it => !it.dish && FORM_WORDS.has(tokens(it.label).join(' '));
  if (seg.some(isForm) && seg.some(it => !isForm(it))) {
    const keep = seg.filter(it => !isForm(it));
    items.splice(start, seg.length, ...keep);
  }
}

/* Cherche une quantité juste avant l'aliment : "2 tranches de jambon". */
function portionsBefore(toks, start, used) {
  for (let k = start - 1, steps = 0; k >= 0 && steps < 4; k--, steps++) {
    const t = toks[k];
    if (UNITS.has(t)) return 1;                       // "200 g de saumon" : une portion
    if (/^\d+([.,]\d+)?$/.test(t)) {
      if (toks[k + 1] && UNITS.has(toks[k + 1])) return 1;
      return clampPortions(parseFloat(t.replace(',', '.')));
    }
    if (NUM_WORDS[t]) return clampPortions(NUM_WORDS[t]);
    if (!LOOKBACK_SKIP.has(t)) return 1;
  }
  return 1;
}
const clampPortions = n => Math.max(0.5, Math.min(PARSE.MAX_PORTIONS_PER_ITEM, n || 1));

/* Fusionne deux mentions identiques ("pain... pain"). */
function mergeSame(items) {
  const out = [];
  for (const it of items) {
    const same = out.find(o => o.cat === it.cat && o.label === it.label);
    if (same) same.portions = clampPortions(same.portions + it.portions);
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
    // Composition nettement moins bonne que la catégorie : un niveau de moins.
    const catBase = CATEGORIES[cat].withinLimit;
    if (known && LEVELS[catBase].score - LEVELS[nutriLevel].score >= 2) penalty++;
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
  if (profile.tgHigh && c.tgSensitive) return Math.floor(c.maxPerWeek * PROFILE_RULES.TG_FACTOR);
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
  let sum = 0, weight = 0, worst = 2;
  for (const r of results) {
    const s = LEVELS[r.level].score;
    const w = Number(r.portions) || 1;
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
  return { limits, goals, other, sat, satBudget: FREQ.SAT_BUDGET_PER_WEEK };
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
    for (const r of s.goals) {
      if (r.count < r.min && IDEAS[r.id]) out.push({ kind: 'go', text: `${CATEGORIES[r.id].label} : ${fmt(r.count)} sur ${fmt(r.min)} visées. Idée : ${IDEAS[r.id]}.` });
    }
  }
  return out;
}

/* Petite aide pour l'interface. */
export const levelInfo = id => LEVELS[id];
