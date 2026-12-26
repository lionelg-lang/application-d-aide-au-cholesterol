/* Tests du moteur de décision. Lancer : node tests/engine.test.js (Node 18+). */
import assert from 'node:assert/strict';
import { parseMeal, evaluateMeal, productToItem, weekSummary, suggestions, searchFoods, tokens } from '../js/engine.js';
import { KEYWORDS, DISHES, CATEGORIES } from '../js/foods.js';
import { swapHints, fiberCount, setPortions } from '../js/engine.js';
import { doctorReport, ldlTrend, luDate, weeklyStats } from '../js/report.js';
import { weekBounds, synthesisDue, weeklySynthesis } from '../js/synthesis.js';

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
  assert.equal(parseMeal('200 g de saumon').items[0].portions, 1.5, '200 g = 1,5 portion de 150 g, pas 200');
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
  assert.equal(r.meal.level, 'occasionnel'); // moyenne 0,67 -> 1, plafond -2 + 1 = -1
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

/* ===== Red-teaming, priorité 1 : chaque test reproduit une faille trouvée ===== */
const mealLevel = (t, hist = [], prof = {}) => evaluateMeal(parseMeal(t).items, hist, prof, NOW).meal.level;

test('C1 alertes traitement : variantes reconnues, pas de faux "foie"', () => {
  for (const t of ['levure riz rouge', 'complément de levure rouge', 'red yeast rice', 'monacolines', 'millepertuis']) {
    const it = parseMeal(t).items;
    assert.ok(it.some(i => ['levure_riz_rouge', 'millepertuis'].includes(i.cat)), t);
    assert.equal(mealLevel(t), 'limiter', t);
  }
  assert.deepEqual(parseMeal('huile de foie de morue').items.map(i => i.cat), ['complement_omega3']);
  assert.deepEqual(parseMeal('riz rouge de camargue').items.map(i => i.cat), ['cereales_completes']);
  assert.deepEqual(parseMeal('psyllium').items.map(i => i.cat), ['psyllium']);
});

test('C2 négations : « pas de », « ni », « zéro », « aucun »', () => {
  assert.equal(parseMeal('pas de dessert').items.length, 0);
  assert.deepEqual(parseMeal('salade, pas de fromage').items.map(i => i.cat), ['legumes']);
  assert.deepEqual(parseMeal('légumes vapeur ni beurre ni crème').items.map(i => i.cat), ['legumes']);
  assert.equal(parseMeal('zéro sucre').items.length, 0);
  assert.deepEqual(parseMeal('coca zéro').items.map(i => i.cat), ['boisson_neutre'], 'mot-clé contenant zéro');
  assert.equal(parseMeal('aucun dessert').items.length, 0);
});

test('C3 eau, café, condiments ne gonflent plus le verdict', () => {
  assert.equal(mealLevel('steak frites, eau, café, sel, poivre, moutarde'), mealLevel('steak frites'));
  assert.equal(mealLevel('saucisson, tomate, radis, concombre, carotte'), 'neutre');
  assert.equal(mealLevel('eau'), 'bon', 'un repas fait seulement d\'eau reste évaluable');
  assert.equal(mealLevel('saumon, brocoli, sel'), 'excellent', 'le sel ne plafonne pas un bon repas');
});

test('M1 quantités : grammes, double, gros, un peu', () => {
  const p = t => parseMeal(t).items.map(i => i.portions);
  assert.deepEqual(p('300 g de steak'), [2]);
  assert.deepEqual(p('300g de steak'), [2], 'unité collée');
  assert.deepEqual(p('90 g de fromage'), [3]);
  assert.deepEqual(p('double cheeseburger'), [2, 2, 2]);
  assert.deepEqual(p('une grosse entrecôte'), [1.5]);
  assert.deepEqual(p('un peu de fromage'), [0.5]);
  assert.deepEqual(p('petits flocons d\'avoine'), [1], 'petits flocons : une forme, pas une taille');
  assert.deepEqual(p('petit pain'), [1], 'mot-clé composé');
  assert.deepEqual(p('25 cl de vin'), [2.5], 'alcool : 25 cl de vin = 2,5 verres standard');
  assert.deepEqual(p('33 cl de coca'), [1], 'autres volumes : une portion');
});

test('M4 pas de fausse correction sur les mots dérivés', () => {
  for (const t of ['fromager', 'charcutier', 'boulanger', 'poissonnier']) assert.equal(parseMeal(t).items.length, 0, t);
  assert.ok(parseMeal('brocolli').items.length === 1, 'les vraies fautes restent corrigées');
});

test('M3 scan : la composition abaisse le verdict de la catégorie', () => {
  const lv = prod => evaluateMeal([productToItem(prod)], [], {}, NOW).items[0].level;
  assert.equal(lv({ product_name: 'Yaourt grec', categories_tags: ['en:yogurts'], nutriments: { 'saturated-fat_100g': 6.5 } }), 'occasionnel');
  assert.equal(lv({ product_name: 'Yaourt entier', categories_tags: ['en:yogurts'], nutriments: { 'saturated-fat_100g': 2.4 } }), 'neutre');
  assert.equal(lv({ product_name: 'Yaourt 0%', categories_tags: ['en:yogurts'], nutriments: { 'saturated-fat_100g': 0.1 } }), 'bon');
  assert.equal(lv({ product_name: 'Comté', categories_tags: ['en:cheeses'], nutriments: { 'saturated-fat_100g': 20 } }), 'occasionnel', 'fromage : la fréquence décide');
});

test('m7 triglycérides : une pâtisserie reste occasionnelle', () => {
  assert.equal(mealLevel('croissant', [], { tgHigh: true }), 'occasionnel');
  assert.equal(mealLevel('vin', [{ id: 'a', ts: NOW - DAY, items: [{ cat: 'alcool', portions: 1 }] }], { tgHigh: true }), 'limiter');
});

/* ===== Priorité 3 ===== */
test('remplacements proposés : seulement pour les aliments occasionnels ou à limiter', () => {
  const hist = [entry(1, [steak]), entry(2, [steak])];
  const h = swapHints(evaluateMeal(parseMeal('entrecôte, brocoli, riz complet').items, hist, {}, NOW));
  assert.equal(h.length, 1);
  assert.equal(h[0].cat, 'viande_rouge');
  assert.ok(h[0].swap.includes('Poisson gras'));
  assert.equal(swapHints(evaluateMeal(parseMeal('saumon, brocoli').items, [], {}, NOW)).length, 0);
});

test('fibres solubles : avoine + orge + légumineuses + psyllium', () => {
  assert.equal(fiberCount({ avoine_orge: 3, legumineuses: 2, psyllium: 1, fruits: 9 }), 6);
  const s = weekSummary([entry(1, [{ cat: 'avoine_orge', portions: 2 }, { cat: 'legumineuses', portions: 1 }])], {}, NOW);
  assert.equal(s.fiber.count, 3);
  assert.equal(s.fiber.min, 10);
  assert.ok(suggestions([entry(1, [steak])], {}, NOW).some(t => t.text.startsWith('Fibres solubles')));
});

test('rapport médecin : semaines, saisie, interactions, bilans', () => {
  const hist = [
    entry(1, [steak]), entry(3, [steak, { cat: 'pamplemousse', portions: 1 }]),
    entry(10, [{ cat: 'avoine_orge', portions: 1 }]), entry(40, [steak]),
  ];
  const bilans = [{ date: '2026-06-01', ldl: '1,60', unit: 'g/L' }, { date: '2026-11-15', ldl: '1,20', hdl: '0,50', unit: 'g/L' }];
  const { text, weeks } = doctorReport(hist, { treatment: 'Mon traitement' }, bilans, NOW);
  assert.equal(weeks.length, 4);
  assert.equal(weeks[3].counts.viande_rouge, 2, 'S0 = 7 derniers jours');
  assert.equal(weeks[2].counts.avoine_orge, 1);
  assert.ok(text.includes('Traitement déclaré : Mon traitement'));
  assert.ok(text.includes('Pamplemousse, pomelo'), 'interaction listée');
  assert.ok(text.includes('1,60 -> 1,20 (-25 %)'), 'évolution du LDL, deux décimales');
  assert.ok(text.split('\n').filter(l => /\s{2,}\d+$/.test(l) && /\[\d+\]/.test(l)).every(l => l.length === text.split('\n').find(x => x.includes('Viande rouge')).length), 'colonnes alignées');
  assert.ok(text.includes('Saisie incomplète'), 'saisie lacunaire signalée');
  assert.ok(!text.includes('40'), 'repas hors période exclu des comptes');
  assert.match(luDate(new Date(2026, 11, 5).getTime()), /^05\.12\.2026$/);
  assert.equal(ldlTrend([{ date: '2026-01-01', ldl: '1,5' }]), null);
});

test('portions réglables : un aliment, ou un plat entier proportionnellement', () => {
  const items = parseMeal('raclette, 2 œufs').items;
  const rac = items.filter(i => i.dish === 'raclette');
  assert.ok(rac.every(i => i.dishQty === 1));
  assert.equal(rac.find(i => i.cat === 'fromage').perDish, 2);
  const more = setPortions(items, { dish: 'raclette' }, 1.5);
  assert.equal(more.find(i => i.cat === 'fromage').portions, 3, 'fromage : 2 × 1,5');
  assert.equal(more.find(i => i.cat === 'pommes_de_terre').portions, 1.5);
  assert.equal(more.find(i => i.cat === 'oeufs').portions, 2, 'les autres aliments ne bougent pas');
  const idx = items.findIndex(i => i.cat === 'oeufs');
  assert.equal(setPortions(items, { index: idx }, 3)[idx].portions, 3);
  assert.equal(setPortions(items, { index: idx }, 0)[idx].portions, 0.5, 'minimum une demi-portion');
  assert.equal(parseMeal('2 raclettes').items[0].dishQty, 2);
  // Se resservir change le verdict selon la fréquence
  const hist = [entry(2, [{ cat: 'fromage', portions: 2 }])];
  const once = evaluateMeal(parseMeal('fromage').items, hist, {}, NOW).items[0].level;
  const twice = evaluateMeal(setPortions(parseMeal('fromage').items, { index: 0 }, 2), hist, {}, NOW).items[0].level;
  assert.equal(once, 'occasionnel');
  assert.equal(twice, 'limiter', '2 + 2 portions dépassent le seuil de 3');
});

test('alcool : volumes convertis en verres standard', () => {
  const p = t => parseMeal(t).items.map(i => i.portions);
  assert.deepEqual(p('une bouteille de vin'), [7.5]);
  assert.deepEqual(p('50 cl de bière'), [2]);
  assert.deepEqual(p('une pinte de bière'), [2]);
  assert.deepEqual(p('4 cl de whisky'), [1.5]);
  assert.deepEqual(p('2 bouteilles de vin'), [10], 'plafond alcool : 10');
  assert.deepEqual(p('un demi steak'), [0.5], '« demi » reste une quantité');
});

test('synthèse : bornes de la semaine et affichage du dimanche', () => {
  const sun = new Date(2026, 11, 27, 8, 0).getTime();   // dimanche 27.12.2026, 8 h
  const wed = new Date(2026, 11, 23, 20, 0).getTime();  // mercredi
  const b = weekBounds(sun);
  assert.equal(new Date(b.to).getDay(), 0);
  assert.equal(new Date(b.to).getDate(), 27);
  assert.equal(new Date(b.from).getDate(), 20);
  assert.equal(new Date(weekBounds(wed).to).getDate(), 20, 'en semaine : la dernière semaine complète');
  assert.equal(synthesisDue(sun), true);
  assert.equal(synthesisDue(new Date(2026, 11, 27, 5, 0).getTime()), false, 'pas avant 6 h');
  assert.equal(synthesisDue(wed), false);
});

test('synthèse : alcool, jours chargés, objectifs, triglycérides', () => {
  const sun = new Date(2026, 11, 27, 8, 0).getTime(), D = 86400000;
  const at = d => new Date(2026, 11, d, 20, 0).getTime();
  const e = (d, items) => ({ id: `s${d}${Math.random()}`, ts: at(d), items });
  const wine = n => ({ cat: 'alcool', label: 'vin', portions: n });
  const hist = [e(21, [wine(1), steak]), e(24, [wine(3)]), e(25, [wine(1)]), e(26, [wine(2), { cat: 'patisserie', portions: 1 }]), e(14, [wine(1)])];
  const syn = weeklySynthesis(hist, { tgHigh: true }, sun);
  const alc = syn.sections.find(s => s.title === 'Alcool');
  assert.equal(syn.cur.alcohol.total, 7);
  assert.equal(syn.cur.alcohol.freeDays, 3);
  assert.equal(syn.cur.alcohol.heavy.length, 1, 'le 24 : 3 verres');
  assert.equal(alc.tone, 'stop');
  assert.ok(alc.lines[0].includes('réduit car triglycérides élevés'));
  assert.ok(syn.sections.some(s => s.title === 'Sucres ajoutés'));
  assert.ok(syn.sections.find(s => s.title === 'Pour la semaine qui vient').lines[0].startsWith('Pas plus de 2 verres'));
  assert.ok(syn.text.includes('SYNTHÈSE DE TA SEMAINE'));
  assert.ok(syn.intro.startsWith('4 repas notés'), '« repas » invariable');
  assert.equal(weeklySynthesis([], {}, sun).headline, 'Aucun repas noté cette semaine');
});

test('aliments support : « pain de maïs » est un seul pain', () => {
  const r = t => parseMeal(t).items.map(i => i.cat);
  assert.deepEqual(r('pain de maïs'), ['cereales_raffinees']);
  assert.equal(parseMeal('pain de maïs').items[0].label, 'pain de maïs');
  assert.deepEqual(r('pain de sarrasin'), ['cereales_completes']);
  assert.deepEqual(r('pâtes de lentilles'), ['legumineuses'], 'pâtes de légumineuses');
  assert.deepEqual(r('crêpe de sarrasin'), ['cereales_completes']);
  assert.deepEqual(r('pain de viande'), ['viande_rouge'], 'pain de viande = viande');
  assert.deepEqual(r('pain aux noix'), ['cereales_raffinees'], 'garniture du pain : pas de portion à part');
  assert.deepEqual(r('gâteau aux carottes'), ['patisserie']);
  assert.deepEqual(r('pâtes au saumon').sort(), ['cereales_raffinees', 'poisson_gras'], 'garniture des pâtes : vraie portion');
  assert.deepEqual(r('galette au jambon').sort(), ['cereales_completes', 'charcuterie_maigre']);
  assert.ok(r('tarte au pamplemousse').includes('pamplemousse'), 'alerte traitement jamais retirée');
  assert.equal(parseMeal('2 tranches de pain de maïs').items[0].portions, 2);
  assert.deepEqual(r('pain et fromage').sort(), ['cereales_raffinees', 'fromage'], 'liaison « et » : deux aliments');
});

console.log(`\n${n} tests réussis.`);
