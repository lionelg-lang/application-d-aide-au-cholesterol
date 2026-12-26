/* Tests du moteur de décision. Lancer : node tests/engine.test.js (Node 18+). */
import assert from 'node:assert/strict';
import { parseMeal, evaluateMeal, productToItem, weekSummary, suggestions, searchFoods, tokens } from '../js/engine.js';
import { KEYWORDS, DISHES, CATEGORIES } from '../js/foods.js';

const DAY = 86400000;
const NOW = new Date(2026, 11, 19, 12, 0).getTime();
const entry = (daysAgo, items, id = `e${Math.random()}`) => ({ id, ts: NOW - daysAgo * DAY, items });
const steak = { label: 'steak', cat: 'viande_rouge', portions: 1 };
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok -', name); };

test('lecture du texte libre, pluriels, quantités, mots composés', () => {
  const { items, unknown } = parseMeal('2 œufs, pain complet et jus de pamplemousse');
  assert.deepEqual(items.map(i => i.cat).sort(), ['cereales_completes', 'oeufs', 'pamplemousse']);
  assert.equal(items.find(i => i.cat === 'oeufs').portions, 2);
  assert.equal(unknown.length, 0);
  assert.equal(parseMeal('200 g de saumon').items[0].portions, 1, '200 g = une portion, pas 200');
  assert.deepEqual(parseMeal('pâtes au pâté').items.map(i => i.cat).sort(), ['cereales_raffinees', 'charcuterie']);
});

test('aliment inconnu signalé, puis appris via un mot perso', () => {
  const r1 = parseMeal('un truc bizarre');
  assert.equal(r1.items.length, 0);
  assert.equal(r1.unknown[0].key, 'truc bizarre');
  const r2 = parseMeal('un truc bizarre', [{ kw: r1.unknown[0].key, cat: 'legumes' }]);
  assert.equal(r2.items[0].cat, 'legumes');
});

test('viande rouge : une fois = occasionnel, tous les jours = à limiter', () => {
  const once = evaluateMeal([steak], [], {}, NOW);
  assert.equal(once.items[0].level, 'occasionnel');
  const daily = [1, 2, 3, 4, 5, 6].map(d => entry(d, [steak]));
  const r = evaluateMeal([steak], daily, {}, NOW);
  assert.equal(r.items[0].level, 'limiter');
  assert.equal(r.items[0].heavy, true);
});

test('seuil juste dépassé : un cran (overLimit)', () => {
  const r = evaluateMeal([steak], [entry(2, [steak]), entry(4, [steak])], {}, NOW);
  assert.equal(r.items[0].level, 'limiter'); // overLimit de la viande rouge = limiter
  const eggs = { label: 'oeuf', cat: 'oeufs', portions: 2 };
  assert.equal(evaluateMeal([eggs], [entry(1, [eggs])], {}, NOW).items[0].level, 'neutre');       // 4 <= 4
  assert.equal(evaluateMeal([eggs], [entry(1, [eggs]), entry(2, [eggs])], {}, NOW).items[0].level, 'occasionnel'); // 6 > 4
});

test('les repas de plus de 7 jours ne comptent plus', () => {
  const old = [8, 9, 10, 11].map(d => entry(d, [steak]));
  assert.equal(evaluateMeal([steak], old, {}, NOW).items[0].level, 'occasionnel');
});

test('budget global graisses saturées', () => {
  const sat = [
    entry(1, [{ cat: 'fromage', portions: 2 }]), entry(2, [{ cat: 'beurre_creme', portions: 2 }]),
    entry(3, [{ cat: 'charcuterie', portions: 1 }]), entry(4, [{ cat: 'friture', portions: 1 }]),
  ]; // 6 portions saturées
  const r = evaluateMeal([{ label: 'fromage', cat: 'fromage', portions: 1 }], sat, {}, NOW);
  assert.equal(r.satOver, true);
  assert.equal(r.items[0].level, 'limiter'); // occasionnel (3 <= 3) puis budget dépassé : -1
});

test('verdict du repas : moyenne plafonnée par le pire aliment', () => {
  const items = [
    { label: 'salade', cat: 'legumes', portions: 1 },
    { label: 'lentille', cat: 'legumineuses', portions: 1 },
    { label: 'saucisson', cat: 'charcuterie', portions: 1 },
  ];
  const hist = [entry(1, [{ cat: 'charcuterie', portions: 1 }])]; // charcuterie hors seuil -> limiter (-2)
  const r = evaluateMeal(items, hist, {}, NOW);
  assert.equal(r.items[2].level, 'limiter');
  assert.equal(r.meal.level, 'neutre'); // moyenne 0,67 -> 1, plafond -2 + 2 = 0
});

test('pamplemousse : alerte traitement et repas entier à limiter', () => {
  const r = evaluateMeal([{ label: 'pomme', cat: 'fruits', portions: 3 }, { label: 'pamplemousse', cat: 'pamplemousse', portions: 1 }], [], {}, NOW);
  assert.ok(r.items[1].alert.includes('simvastatine'));
  assert.equal(r.meal.level, 'limiter');
});

test('triglycérides élevés : seuils sucres et alcool réduits', () => {
  const wine = { label: 'vin', cat: 'alcool', portions: 1 };
  const hist = [entry(1, [wine])];
  assert.equal(evaluateMeal([wine], hist, {}, NOW).items[0].level, 'occasionnel'); // 2 <= 3
  assert.equal(evaluateMeal([wine], hist, { tgHigh: true }, NOW).items[0].level, 'limiter'); // 2 > 1
});

test('produit scanné : catégorie reconnue + huile de palme', () => {
  const it = productToItem({
    product_name: 'Biscuits', categories_tags: ['en:snacks', 'en:biscuits'],
    nutriments: { 'saturated-fat_100g': 9, 'sugars_100g': 30 }, ingredients_analysis_tags: ['en:palm-oil'],
  }, '123');
  assert.equal(it.cat, 'patisserie');
  assert.ok(it.nutriPenalty >= 1);
  assert.equal(evaluateMeal([it], [], {}, NOW).items[0].level, 'limiter');
});

test('produit scanné sans catégorie : verdict sur la composition', () => {
  const good = productToItem({ product_name: 'X', categories_tags: [], nutriments: { 'saturated-fat_100g': 0.5, 'fiber_100g': 8 } });
  assert.equal(good.fixedLevel, 'excellent');
  const bad = productToItem({ product_name: 'Y', categories_tags: [], nutriments: { 'saturated-fat_100g': 12 } });
  assert.equal(bad.fixedLevel, 'limiter');
  assert.equal(bad.satRich, true);
  const none = productToItem({ product_name: 'Z' });
  assert.equal(none.fixedLevel, 'neutre');
  assert.equal(productToItem({ categories_tags: ['en:goat-cheeses', 'en:cheeses'] }).cat, 'fromage');
});

test('bilan et suggestions de la semaine', () => {
  const hist = [1, 2, 3].map(d => entry(d, [steak]));
  const s = weekSummary(hist, {}, NOW);
  assert.equal(s.limits.find(r => r.id === 'viande_rouge').count, 3);
  const tips = suggestions(hist, {}, NOW);
  assert.ok(tips.some(t => t.kind === 'stop' && t.text.startsWith('Viande rouge')));
  assert.ok(tips.some(t => t.kind === 'go' && t.text.startsWith('Poisson gras')));
});

test('corrections : pâte à tartiner, huile, gratin', () => {
  assert.equal(parseMeal('pâte à tartiner').items[0].cat, 'chocolat_lait');
  assert.equal(parseMeal('huile').items[0].cat, 'huile_indeterminee');
  assert.equal(parseMeal('huile de colza').items[0].cat, 'huile_insaturee');
  assert.equal(parseMeal('huile de friture').items[0].cat, 'friture');
  assert.deepEqual(parseMeal('gratin de courgettes').items.map(i => i.cat), ['legumes']);
  assert.equal(parseMeal('gratin dauphinois').items[0].cat, 'beurre_creme');
  assert.equal(parseMeal('gratin').unknown.length, 1);
});

test('plats composés : plusieurs aliments, quantité appliquée à chacun', () => {
  const cats = t => parseMeal(t).items.map(i => i.cat).sort();
  assert.deepEqual(cats('croque-monsieur'), ['cereales_raffinees', 'charcuterie_maigre', 'fromage'].sort());
  assert.deepEqual(cats('couscous royal'), ['cereales_raffinees', 'charcuterie', 'legumes', 'legumineuses', 'volaille'].sort());
  assert.ok(parseMeal('2 croque-monsieur').items.every(i => i.portions === 2));
  assert.equal(parseMeal('raclette').items.find(i => i.cat === 'fromage').portions, 2);
  assert.deepEqual(cats('poisson pané'), ['friture', 'poisson_maigre']);
});

test('fautes de frappe : corrigées, sans fausse correction', () => {
  const r = parseMeal('brocolli et tartiflete');
  assert.ok(r.items.some(i => i.cat === 'legumes' && i.typo === 'brocolli'));
  assert.ok(r.items.some(i => i.dish === 'tartiflette'));
  assert.equal(parseMeal('verrine').items.length, 0, 'verrine ne doit pas devenir terrine');
  assert.equal(parseMeal('son repas').items.length + parseMeal('son repas').unknown.length, 0);
});

test('mots non reconnus signalés même au milieu d\'aliments connus', () => {
  const r = parseMeal('poulet grillé au zaatar');
  assert.ok(r.items.some(i => i.cat === 'volaille'));
  assert.equal(r.unknown[0].label, 'zaatar');
  assert.equal(r.unknown[0].partial, true);
  assert.equal(parseMeal('saumon grillé vapeur maison').unknown.length, 0, 'les mots de cuisson sont ignorés');
});

test('dictionnaire cohérent : aucun mot simple dans deux catégories', () => {
  const seen = new Map();
  for (const e of KEYWORDS) {
    const k = tokens(e.kw).join(' ');
    if (seen.has(k)) assert.equal(seen.get(k), e.cat, `"${e.kw}" est dans ${seen.get(k)} et ${e.cat}`);
    seen.set(k, e.cat);
  }
  for (const [name, comps] of DISHES) {
    for (const c of comps) assert.ok(CATEGORIES[Array.isArray(c) ? c[0] : c], `catégorie inconnue dans ${name}`);
  }
});

test('recherche dans les aliments reconnus', () => {
  assert.ok(searchFoods('tartif').some(r => r.kw === 'tartiflette' && r.kind === 'dish'));
  assert.equal(searchFoods('houmou')[0].parts[0].cat, 'legumineuses');
  assert.ok(searchFoods('brocolli').length > 0, 'faute tolérée');
});

test('flocons : seule l\'avoine ou l\'orge donne le bonus bêta-glucanes', () => {
  const cats = t => parseMeal(t).items.map(i => i.cat);
  assert.deepEqual(cats("flocon d'epautre"), ['cereales_completes'], 'faute comprise, pas d\'avoine');
  assert.deepEqual(cats("flocons d'épeautre"), ['cereales_completes']);
  assert.deepEqual(cats("flocons d'avoine"), ['avoine_orge']);
  assert.deepEqual(cats("flocons d'orge"), ['avoine_orge']);
  assert.deepEqual(cats('flocons de maïs'), ['cereales_raffinees']);
  assert.deepEqual(cats("porridge d'épeautre"), ['cereales_completes']);
  assert.deepEqual(cats('flocons'), ['cereales_completes'], 'flocons sans précision : pas de bonus avoine');
});

test('flocons de X jugés comme X, sans double comptage', () => {
  const one = (t, cat) => assert.deepEqual(parseMeal(t).items.map(i => i.cat), [cat], t);
  one('flocons avoine', 'avoine_orge');
  one('flocons de kamut', 'cereales_completes');
  one('flocons de teff', 'cereales_completes');
  one('flocons de sarrasin', 'cereales_completes');
  one('flocons de pois chiche', 'legumineuses');
  one('flocons de lentilles', 'legumineuses');
  one('flocons de pomme de terre', 'pommes_de_terre');
  one('flocons de noix de coco', 'huile_tropicale');
  one('flocons de riz complet', 'cereales_completes');
  one('flocons de riz', 'cereales_raffinees');
  one('flocons de maïs', 'cereales_raffinees');
  one("flocons d'orge mondé", 'avoine_orge');
  one('flocons 5 céréales', 'cereales_completes');
  one('farine de pois chiche', 'legumineuses');
  assert.equal(parseMeal('flocons 5 céréales').items[0].portions, 1, '5 céréales n\'est pas une quantité');
});

test('degré de transformation des flocons et céréales', () => {
  const lvl = t => evaluateMeal(parseMeal(t).items, [], {}, NOW).items.map(i => i.level);
  assert.deepEqual(lvl("gros flocons d'avoine"), ['excellent']);
  assert.deepEqual(lvl("flocons d'avoine instantanés"), ['bon']);
  assert.deepEqual(lvl("flocons d'avoine sucrés"), ['bon']);
  assert.deepEqual(lvl("flocons d'avoine sans sucre"), ['excellent'], 'sans sucre annule sucré');
  assert.deepEqual(lvl('riz soufflé'), ['occasionnel']);
  assert.deepEqual(lvl("muesli croustillant"), ['bon']);
  assert.deepEqual(lvl('semoule complète'), ['bon'], 'complet : raffiné -> complet');
  assert.equal(parseMeal('couscous complet').items[0].cat, 'cereales_completes');
  assert.deepEqual(lvl('saumon fumé'), ['excellent'], 'fumé ne touche pas le poisson');
});

test('négation : « sans sucre » n\'ajoute pas de sucre', () => {
  assert.deepEqual(parseMeal('café sans sucre').items.map(i => i.cat), ['boisson_neutre']);
  assert.deepEqual(parseMeal('yaourt nature sans sucre').items.map(i => i.cat), ['laitier_maigre']);
  assert.deepEqual(parseMeal('compote sans sucre').items.map(i => i.cat), ['fruits']);
  assert.deepEqual(parseMeal('salade sans vinaigrette').items.map(i => i.cat), ['legumes']);
  assert.equal(parseMeal('pain sans gluten').unknown.length, 0);
});

console.log(`\n${n} tests réussis.`);
