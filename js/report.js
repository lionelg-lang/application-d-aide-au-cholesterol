/* =====================================================================
   report.js : rapport pour le médecin (texte brut, à copier ou imprimer).
   Fonctions pures : aucune lecture du stockage, tout est passé en argument.
   ===================================================================== */
import { REPORT, FREQ, SOLUBLE_FIBER, WINDOW_DAYS } from './config.js';
import { CATEGORIES } from './foods.js';
import { evaluateMeal, effectiveMax, fiberCount } from './engine.js';

const DAY = 86400000;
const pad2 = n => String(n).padStart(2, '0');
/* Date au format luxembourgeois : 26.12.2026 */
export const luDate = ts => { const d = new Date(ts); return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`; };
const num = x => String(Math.round(x * 10) / 10).replace('.', ',');
/* Valeurs de laboratoire : deux décimales, jamais d'arrondi trompeur (1,25 reste 1,25). */
export const lab = x => x.toFixed(2).replace('.', ',');
const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };

/* Bilans sanguins : valeurs saisies comme texte ("1,60"), triées par date. */
export function sortedBilans(bilans = []) {
  return [...bilans].filter(b => b && b.date).sort((a, b) => a.date.localeCompare(b.date));
}
const parseNum = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
export function ldlTrend(bilans = []) {
  const list = sortedBilans(bilans).filter(b => parseNum(b.ldl) !== null);
  if (list.length < 2) return null;
  const a = parseNum(list[list.length - 2].ldl), b = parseNum(list[list.length - 1].ldl);
  return { from: a, to: b, diff: b - a, pct: a ? ((b - a) / a) * 100 : null, unit: list[list.length - 1].unit || '' };
}

/* Statistiques par semaine (semaine 0 = les 7 derniers jours). */
export function weeklyStats(entries, profile = {}, now = Date.now(), weeks = REPORT.WEEKS) {
  const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const to = now - w * WINDOW_DAYS * DAY, from = to - WINDOW_DAYS * DAY;
    const list = (entries || []).filter(e => e.ts >= from && e.ts < to + (w === 0 ? 1 : 0));
    const counts = {};
    let sat = 0;
    const days = new Set(), alerts = [], verdicts = {};
    for (const e of list) {
      days.add(dayKey(e.ts));
      for (const it of e.items || []) {
        const p = Number(it.portions) || 1;
        if (it.cat) counts[it.cat] = (counts[it.cat] || 0) + p;
        if ((it.cat && CATEGORIES[it.cat]?.satRich) || it.satRich) sat += p;
        if (it.cat && CATEGORIES[it.cat]?.treatmentAlert) alerts.push({ ts: e.ts, label: CATEGORIES[it.cat].label });
      }
      const lvl = evaluateMeal(e.items || [], entries, profile, e.ts, e.id).meal?.level;
      if (lvl) verdicts[lvl] = (verdicts[lvl] || 0) + 1;
    }
    out.push({ from, to, meals: list.length, days: days.size, counts, sat, fiber: fiberCount(counts), alerts, verdicts });
  }
  return out;
}

/* Rapport texte complet. */
export function doctorReport(entries, profile = {}, bilans = [], now = Date.now()) {
  const weeks = weeklyStats(entries, profile, now);
  const start = weeks[0].from, totalDays = weeks.length * WINDOW_DAYS;
  const meals = weeks.reduce((n, w) => n + w.meals, 0);
  const activeDays = weeks.reduce((n, w) => n + w.days, 0);
  const L = [];
  L.push('RAPPORT ALIMENTAIRE (aide à la décision, ne remplace pas un avis médical)');
  L.push(`Période : du ${luDate(start)} au ${luDate(now)} (${weeks.length} semaines)`);
  if (profile.treatment) L.push(`Traitement déclaré : ${profile.treatment}`);
  if (profile.cholType) L.push(`Anomalie déclarée : ${profile.cholType}`);
  if (profile.ldlTarget) L.push(`Objectif LDL indiqué : ${profile.ldlTarget}`);
  L.push('');

  const bl = sortedBilans(bilans);
  L.push('BILANS SANGUINS SAISIS');
  if (!bl.length) L.push('  Aucun bilan saisi.');
  for (const b of bl) {
    const parts = [['LDL', b.ldl], ['HDL', b.hdl], ['Triglycérides', b.tg], ['Total', b.total]].filter(([, v]) => v !== undefined && v !== '');
    L.push(`  ${luDate(new Date(b.date + 'T12:00').getTime())} : ${parts.map(([k, v]) => `${k} ${v}`).join(', ')}${b.unit ? ` (${b.unit})` : ''}`);
  }
  const tr = ldlTrend(bilans);
  if (tr) L.push(`  Évolution du LDL entre les deux derniers bilans : ${lab(tr.from)} -> ${lab(tr.to)}${tr.pct !== null ? ` (${tr.pct > 0 ? '+' : ''}${num(tr.pct)} %)` : ''}`);
  L.push('');

  L.push('QUALITÉ DE LA SAISIE');
  L.push(`  ${meals} repas notés ; ${activeDays} jours sur ${totalDays} avec au moins un repas.`);
  if (activeDays < totalDays * 0.7) L.push('  Saisie incomplète : les fréquences ci-dessous sont probablement sous-estimées.');
  L.push('');

  const head = weeks.map((w, i) => (i === weeks.length - 1 ? 'S0' : `S-${weeks.length - 1 - i}`).padStart(5)).join('');
  const W = 30;   // largeur de la colonne des libellés
  const short = k => REPORT.SHORT[k] || CATEGORIES[k]?.label || k;
  // Libellé tronqué si besoin pour laisser la place au seuil "[2]".
  const row = (label, vals, ref = '') => {
    const room = W - ref.length;
    const text = label.length > room ? `${label.slice(0, room - 1)}…` : label;
    return `  ${(text + ref).padEnd(W)}${vals.map(v => num(v).padStart(5)).join('')}`;
  };
  L.push(`PORTIONS PAR SEMAINE (S0 = 7 derniers jours)`);
  L.push(`  ${''.padEnd(W)}${head}`);
  L.push('  À modérer [seuil indicatif / semaine]');
  for (const c of REPORT.WATCH) {
    const max = effectiveMax(c, profile);
    L.push(row(short(c), weeks.map(w => w.counts[c] || 0), max !== null ? ` [${max}]` : ''));
  }
  L.push(row(short('sat'), weeks.map(w => w.sat), ` [${FREQ.SAT_BUDGET_PER_WEEK}]`));
  L.push('  À favoriser [objectif / semaine]');
  L.push(row(short('fiber'), weeks.map(w => w.fiber), ` [${SOLUBLE_FIBER.minPerWeek}]`));
  for (const c of REPORT.GOALS) {
    L.push(row(short(c), weeks.map(w => w.counts[c] || 0), CATEGORIES[c].minPerWeek ? ` [${CATEGORIES[c].minPerWeek}]` : ''));
  }
  L.push('');

  const alerts = weeks.flatMap(w => w.alerts);
  L.push('INTERACTIONS AVEC LE TRAITEMENT SIGNALÉES');
  L.push(alerts.length ? alerts.map(a => `  ${luDate(a.ts)} : ${a.label}`).join('\n') : '  Aucune.');
  L.push('');
  L.push('Fibres solubles = avoine, orge, légumineuses, psyllium.');
  L.push('Méthode : une portion = une prise ordinaire ; seuils et objectifs indicatifs, réglables dans l\'application.');
  return { text: L.join('\n'), weeks };
}
