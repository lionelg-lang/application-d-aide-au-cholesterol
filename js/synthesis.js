/* =====================================================================
   synthesis.js : synthèse de la semaine écoulée (affichée le dimanche).
   Semaine = les 7 jours qui précèdent le dimanche 0 h (du dimanche
   précédent au samedi). Fonctions pures : tout est passé en argument.
   ===================================================================== */
import { ALCOHOL, FREQ, SOLUBLE_FIBER, SYNTHESIS, LEVELS } from './config.js';
import { CATEGORIES } from './foods.js';
import { evaluateMeal, effectiveMax, fiberCount, alcoholDays } from './engine.js';

const pad2 = n => String(n).padStart(2, '0');
const num = x => String(Math.round(x * 10) / 10).replace('.', ',');
const luDate = ts => { const d = new Date(ts); return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`; };
const weekday = ts => new Date(ts).toLocaleDateString('fr-LU', { weekday: 'long' });
const plural = (n, w) => `${num(n)} ${w}${n > 1 ? 's' : ''}`;
const SUGAR_CATS = ['sucre', 'boisson_sucree', 'patisserie', 'chocolat_lait'];

/* Bornes de la semaine écoulée : dimanche 0 h le plus récent (aujourd'hui
   si l'on est dimanche) et les 7 jours qui le précèdent. */
export function weekBounds(now = Date.now()) {
  const to = new Date(now);
  to.setHours(0, 0, 0, 0);
  to.setDate(to.getDate() - ((to.getDay() - SYNTHESIS.WEEKDAY + 7) % 7));
  const from = new Date(to);
  from.setDate(from.getDate() - 7);
  return { from: from.getTime(), to: to.getTime(), key: luDate(to.getTime()) };
}

/* La synthèse doit-elle s'afficher d'elle-même ? (dimanche, après FROM_HOUR) */
export function synthesisDue(now = Date.now()) {
  const d = new Date(now);
  return d.getDay() === SYNTHESIS.WEEKDAY && d.getHours() >= SYNTHESIS.FROM_HOUR;
}

/* Chiffres d'une semaine [from, to[. */
export function weekStats(entries, profile, from, to) {
  const list = (entries || []).filter(e => e.ts >= from && e.ts < to);
  const counts = {}, verdicts = {}, alerts = [];
  const days = new Set();
  let sat = 0, scoreSum = 0, scored = 0;
  for (const e of list) {
    days.add(new Date(e.ts).toDateString());
    for (const it of e.items || []) {
      const p = Number(it.portions) || 1;
      if (it.cat) counts[it.cat] = (counts[it.cat] || 0) + p;
      if ((it.cat && CATEGORIES[it.cat]?.satRich) || it.satRich) sat += p;
      if (it.cat && CATEGORIES[it.cat]?.treatmentAlert) alerts.push({ ts: e.ts, label: CATEGORIES[it.cat].label });
    }
    const meal = evaluateMeal(e.items || [], entries, profile, e.ts, e.id).meal;
    if (meal) { verdicts[meal.level] = (verdicts[meal.level] || 0) + 1; scoreSum += LEVELS[meal.level].score; scored++; }
  }
  return {
    meals: list.length, days: days.size, counts, sat, verdicts, alerts,
    mean: scored ? scoreSum / scored : null,
    fiber: fiberCount(counts),
    sugars: SUGAR_CATS.reduce((n, c) => n + (counts[c] || 0), 0),
    alcohol: alcoholDays(entries, from, to),
  };
}

/* Synthèse complète : titre, sections (ton : go / warn / stop / info), texte. */
export function weeklySynthesis(entries, profile = {}, now = Date.now()) {
  const { from, to, key } = weekBounds(now);
  const cur = weekStats(entries, profile, from, to);
  const prev = weekStats(entries, profile, from - 7 * 86400000, from);
  const period = `du ${weekday(from)} ${luDate(from)} au ${weekday(to - 1)} ${luDate(to - 1)}`;
  const sections = [];

  if (!cur.meals) {
    return {
      key, from, to, period, cur, prev, sections: [],
      headline: 'Aucun repas noté cette semaine',
      intro: 'Sans repas notés, pas de synthèse possible. Note tes repas cette semaine : dimanche prochain, tu auras ton bilan.',
      text: `Synthèse de ta semaine ${period}\nAucun repas noté.`,
    };
  }

  // Titre et tendance
  const m = cur.mean;
  const headline = m >= 0.5 ? 'Semaine plutôt favorable' : m >= -0.25 ? 'Semaine mitigée' : 'Semaine à redresser';
  let trend = 'Pas de semaine précédente à comparer.';
  if (prev.mean !== null) {
    const d = m - prev.mean;
    trend = d >= 0.25 ? 'En progrès par rapport à la semaine précédente.' : d <= -0.25 ? 'En recul par rapport à la semaine précédente.' : 'Stable par rapport à la semaine précédente.';
  }
  const v = cur.verdicts;
  const good = (v.excellent || 0) + (v.bon || 0), mid = v.neutre || 0, occ = v.occasionnel || 0, bad = v.limiter || 0;
  const intro = `${cur.meals} repas noté${cur.meals > 1 ? 's' : ''} : ${good} bon${good > 1 ? 's' : ''} ou excellent${good > 1 ? 's' : ''}, ${mid} neutre${mid > 1 ? 's' : ''}, ${occ} occasionnel${occ > 1 ? 's' : ''}, ${bad} à limiter. ${trend}`;

  // Alcool (en premier : triglycérides)
  const a = cur.alcohol;
  const maxAlc = effectiveMax('alcool', profile);
  const alcLines = [
    `${plural(a.total, 'verre')} standard sur la semaine (seuil indicatif : ${maxAlc}${profile.tgHigh ? ', réduit car triglycérides élevés' : ''}).`,
    `${a.freeDays} jour${a.freeDays > 1 ? 's' : ''} sans alcool sur 7 (objectif : au moins ${ALCOHOL.FREE_DAYS_MIN}).`,
    ...a.heavy.map(h => `Plus de ${ALCOHOL.DAILY_MAX} verres le ${weekday(new Date(h.day + 'T12:00').getTime())} ${luDate(new Date(h.day + 'T12:00').getTime())} : ${plural(h.n, 'verre')}.`),
  ];
  if (prev.meals) alcLines.push(`Semaine précédente : ${plural(prev.alcohol.total, 'verre')}.`);
  const alcTone = a.heavy.length || a.total > maxAlc ? 'stop' : a.freeDays < ALCOHOL.FREE_DAYS_MIN ? 'warn' : 'go';
  sections.push({ title: 'Alcool', tone: alcTone, lines: a.total ? alcLines : ['Aucun alcool noté cette semaine.'] });

  // Sucres (triglycérides)
  if (profile.tgHigh || cur.sugars) {
    const detail = SUGAR_CATS.filter(c => cur.counts[c]).map(c => `${CATEGORIES[c].label.toLowerCase()} ${num(cur.counts[c])}`).join(', ');
    const over = SUGAR_CATS.filter(c => { const mx = effectiveMax(c, profile); return mx !== null && (cur.counts[c] || 0) > mx; });
    sections.push({
      title: 'Sucres ajoutés', tone: over.length ? 'warn' : 'go',
      lines: [cur.sugars ? `${plural(cur.sugars, 'portion')} : ${detail}.` : 'Aucune portion sucrée notée.', ...(profile.tgHigh ? ['Avec tes triglycérides, sucres et alcool sont les deux leviers prioritaires.'] : [])],
    });
  }

  // Graisses saturées
  const satTop = Object.entries(cur.counts).filter(([c]) => CATEGORIES[c]?.satRich).sort((x, y) => y[1] - x[1]).slice(0, 3)
    .map(([c, n]) => `${CATEGORIES[c].label.toLowerCase()} ${num(n)}`).join(', ');
  sections.push({
    title: 'Graisses saturées', tone: cur.sat > FREQ.SAT_BUDGET_PER_WEEK ? 'stop' : cur.sat === FREQ.SAT_BUDGET_PER_WEEK ? 'warn' : 'go',
    lines: [`${plural(cur.sat, 'portion')} riche${cur.sat > 1 ? 's' : ''} sur un budget indicatif de ${FREQ.SAT_BUDGET_PER_WEEK}${satTop ? ` (${satTop})` : ''}.`],
  });

  // Points forts / à surveiller
  const strengths = [], watch = [];
  if (cur.fiber >= SOLUBLE_FIBER.minPerWeek) strengths.push(`Fibres solubles : ${num(cur.fiber)} portions, objectif atteint.`);
  for (const [c, cat] of Object.entries(CATEGORIES)) {
    if (cat.minPerWeek && cat.minPerWeek <= 7 && (cur.counts[c] || 0) >= cat.minPerWeek) strengths.push(`${cat.label} : ${num(cur.counts[c])} sur ${cat.minPerWeek} visées.`);
    const mx = effectiveMax(c, profile);
    if (c !== 'alcool' && mx !== null && !cat.minPerWeek && (cur.counts[c] || 0) > mx) watch.push(`${cat.label} : ${num(cur.counts[c])} pour un seuil de ${mx}.`);
  }
  if (!watch.length) strengths.push('Aucun seuil dépassé hors alcool.');
  sections.push({ title: 'Points forts', tone: 'go', lines: strengths.length ? strengths : ['Rien de marquant cette semaine : les objectifs ci-dessous t\'aideront.'] });
  if (watch.length) sections.push({ title: 'À surveiller', tone: 'warn', lines: watch });

  // Objectifs pour la semaine qui vient (3 au plus, du plus utile au moins)
  const goals = [];
  if (a.heavy.length) goals.push(`Pas plus de ${ALCOHOL.DAILY_MAX} verres sur une même journée.`);
  if (a.total && a.freeDays < ALCOHOL.FREE_DAYS_MIN) goals.push(`Au moins ${ALCOHOL.FREE_DAYS_MIN} jours sans alcool.`);
  else if (a.total > maxAlc) goals.push(`Rester sous ${maxAlc} verre${maxAlc > 1 ? 's' : ''} standard sur la semaine.`);
  const worst = Object.entries(CATEGORIES)
    .filter(([c, cat]) => c !== 'alcool' && cat.swap && effectiveMax(c, profile) !== null && (cur.counts[c] || 0) > effectiveMax(c, profile))
    .sort((x, y) => (cur.counts[y[0]] - effectiveMax(y[0], profile)) - (cur.counts[x[0]] - effectiveMax(x[0], profile)))[0];
  if (worst) goals.push(`${worst[1].label} : remplacer par ${worst[1].swap.replace(/\.$/, '').toLowerCase()}.`);
  if (cur.fiber < SOLUBLE_FIBER.minPerWeek) goals.push(`Fibres solubles : passer de ${num(cur.fiber)} à ${SOLUBLE_FIBER.minPerWeek} portions (avoine le matin, légumineuses, orge).`);
  if ((cur.counts.poisson_gras || 0) < 1) goals.push('Un repas de poisson gras (sardines, maquereau, saumon).');
  sections.push({ title: 'Pour la semaine qui vient', tone: 'info', lines: goals.slice(0, 3) });

  // Saisie et interactions
  const saisie = [`${cur.days} jour${cur.days > 1 ? 's' : ''} sur 7 avec au moins un repas noté.`];
  if (cur.days < 5) saisie.push('Saisie incomplète : la synthèse est probablement trop indulgente.');
  sections.push({ title: 'Qualité de la saisie', tone: cur.days < 5 ? 'warn' : 'info', lines: saisie });
  if (cur.alerts.length) sections.push({ title: 'Interactions avec le traitement', tone: 'stop', lines: cur.alerts.map(x => `${luDate(x.ts)} : ${x.label}`) });

  const text = [`SYNTHÈSE DE TA SEMAINE ${period.toUpperCase()}`, `${headline}. ${intro}`, '',
    ...sections.flatMap(s => [s.title.toUpperCase(), ...s.lines.map(l => `  ${l}`), '']),
    'Aide à la décision : ne remplace pas l\'avis de ton médecin.'].join('\n');
  return { key, from, to, period, cur, prev, headline, intro, sections, text };
}
