/* =====================================================================
   app.js : interface. Toute la logique de verdict est dans engine.js.
   ===================================================================== */
import { LEVELS, LEVEL_ORDER, WINDOW_DAYS, FREQ, MEAL, PROFILE_RULES, TREATMENT, ALCOHOL } from './config.js';
import { CATEGORIES } from './foods.js';
import { HABITS } from './habits.js';
import { store } from './storage.js';
import { parseMeal, productToItem, evaluateMeal, weekSummary, suggestions, effectiveMax, searchFoods, swapHints, setPortions, alcoholDays } from './engine.js';
import { doctorReport, sortedBilans, ldlTrend, luDate, lab } from './report.js';
import { weeklySynthesis, synthesisDue, weekBounds } from './synthesis.js';
import { startScan, fetchProduct, cameraAvailable } from './scanner.js';

{
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = x => String(Math.round(x * 10) / 10).replace('.', ',');
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const localInput = d => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const fmtDay = ts => new Date(ts).toLocaleDateString('fr-LU', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmtTime = ts => new Date(ts).toLocaleTimeString('fr-LU', { hour: '2-digit', minute: '2-digit' });
  const relLabel = { ADMIS: 'repère admis', INDICATIF: 'seuil indicatif', INCERTAIN: 'sujet incertain' };

  let draft = store.draft();
  let lastEval = null;

  /* ---------------- Navigation par onglets (#evaluer, #semaine...) ---------------- */
  const VIEWS = ['evaluer', 'semaine', 'habitudes', 'profil'];
  function route() {
    const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'evaluer';
    VIEWS.forEach(id => { $(`v-${id}`).hidden = id !== v; });
    document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
    if (v === 'evaluer') { renderReminders(); renderSynthesisCard(); }
    if (v === 'semaine') renderWeek();
    if (v === 'habitudes') renderHabits();
    if (v === 'profil') renderProfile();
    window.scrollTo(0, 0);
  }
  addEventListener('hashchange', route);

  /* ---------------- 1. Évaluer ---------------- */
  function renderScanned() {
    $('scanned').innerHTML = draft.scanned.map((it, i) =>
      `<li>${esc(it.label)}<button type="button" data-rm="${i}" aria-label="Retirer ${esc(it.label)}">✕</button></li>`).join('');
  }
  $('scanned').addEventListener('click', e => {
    const i = e.target.dataset.rm;
    if (i === undefined) return;
    draft.scanned.splice(Number(i), 1);
    store.saveDraft(draft);
    renderScanned();
  });
  $('meal-text').addEventListener('input', e => {
    draft.text = e.target.value;
    store.saveDraft(draft);
    clearTimeout(hintTimer);
    hintTimer = setTimeout(renderLiveHints, 350);
  });

  /* Remplacements proposés pendant la saisie (avant même d'évaluer). */
  let hintTimer = null;
  function renderLiveHints() {
    const items = parseMeal(draft.text, store.words()).items;
    const at = new Date($('meal-when').value || Date.now()).getTime();
    const hints = items.length ? swapHints(evaluateMeal(items, store.entries(), store.profile(), at)) : [];
    $('live-hints').innerHTML = hints.map(h => `<li class="${h.level === 'limiter' ? 'stop' : 'warn'}"><strong>${esc(h.label)}</strong> : ${esc(LEVELS[h.level].label.toLowerCase())}${h.treatment ? '' : ' cette semaine'}. Et si c'était : ${esc(h.swap.replace(/\.$/, ''))} ?</li>`).join('');
  }

  /* Favoris : un appui remplit le repas et l'enregistre (annulable). */
  function renderFavorites() {
    const favs = store.favorites();
    $('favs-wrap').hidden = !favs.length;
    $('favorites').innerHTML = favs.map(f => `<li><button type="button" class="fav" data-fav="${esc(f.id)}">${esc(f.name)}</button><button type="button" data-unfav="${esc(f.id)}" aria-label="Retirer le favori ${esc(f.name)}">✕</button></li>`).join('');
  }
  $('favorites').addEventListener('click', e => {
    const id = e.target.dataset.fav, un = e.target.dataset.unfav;
    if (un) {
      if (e.target.dataset.armed) { store.removeFavorite(un); renderFavorites(); }
      else { e.target.dataset.armed = '1'; e.target.textContent = 'Retirer ?'; }
      return;
    }
    const f = store.favorites().find(x => x.id === id);
    if (!f) return;
    draft = { text: f.text, scanned: f.scanned || [] };
    store.saveDraft(draft);
    $('meal-text').value = f.text;
    renderScanned();
    $('meal-when').value = localInput(new Date());
    evaluate('log');
  });

  function defaultMealType(d = new Date()) {
    const h = d.getHours();
    return h < 10 ? 'Petit-déjeuner' : h < 15 ? 'Déjeuner' : h < 18 ? 'Collation' : 'Dîner';
  }

  /* mode 'log' : évalue et enregistre ; 'test' : évalue seulement. */
  function evaluate(mode = 'test') {
    const { items, unknown } = parseMeal(draft.text, store.words());
    const all = [...items, ...draft.scanned];
    if (!all.length && !unknown.length) {
      $('result').innerHTML = '<p class="msg">Écris ce que tu manges ou scanne un produit.</p>';
      return;
    }
    const at = new Date($('meal-when').value || Date.now()).getTime();
    if (at > Date.now() + 5 * 60000) {
      $('result').innerHTML = '<p class="msg err">La date du repas est dans le futur : corrige le champ « Quand ».</p>';
      return;
    }
    const ev = all.length ? evaluateMeal(all, store.entries(), store.profile(), at) : { items: [], meal: null };
    lastEval = { ev, all, at, unknown, mode, loggedId: null, saved: null };
    // Enregistrement direct seulement si tout est reconnu : sinon on laisse
    // d'abord classer les aliments inconnus.
    if (mode === 'log' && all.length && !unknown.length) logMeal();
    renderResult();
  }

  /* Ce qu'on garde d'un aliment dans le journal : le nécessaire pour
     recalculer la fréquence et pour régler les portions plus tard. */
  function toStored(it) {
    return {
      label: it.dish || it.label, cat: it.cat || null, portions: it.portions || 1, satRich: Boolean(it.satRich), source: it.source || 'texte',
      ...(it.mods ? { mods: it.mods } : {}),
      ...(it.dish ? { dish: it.dish, perDish: it.perDish ?? 1, dishQty: it.dishQty ?? 1 } : {}),
      // Produit scanné : verdict tiré de l'étiquette, conservé tel quel.
      ...(it.fixedLevel ? { fixedLevel: it.fixedLevel } : {}),
      ...(it.nutriPenalty ? { nutriPenalty: it.nutriPenalty } : {}),
    };
  }

  /* Réévalue le repas affiché (après un changement de portions). Un repas
     déjà enregistré est exclu de son propre historique, puis mis à jour. */
  function recompute() {
    const { all, at, loggedId } = lastEval;
    lastEval.ev = evaluateMeal(all, store.entries(), store.profile(), at, loggedId);
    if (loggedId) store.updateEntryItems(loggedId, all.map(toStored));
    renderResult();
  }

  function logMeal() {
    const { all, at } = lastEval;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    store.addEntry({
      id, ts: at, mealType: $('meal-type').value, text: draft.text,
      items: all.map(toStored),
    });
    lastEval.loggedId = id;
    lastEval.saved = { draft, when: $('meal-when').value };
    draft = { text: '', scanned: [] };
    store.saveDraft(draft);
    $('meal-text').value = '';
    renderScanned();
    $('meal-when').value = localInput(new Date());
    renderReminders();
  }

  /* Liste des catégories, regroupées par niveau puis par ordre alphabétique. */
  function categoryOptions() {
    const groups = [
      ['Favorables', ['excellent', 'bon']],
      ['Neutres', ['neutre']],
      ['À modérer', ['occasionnel', 'limiter']],
    ];
    return groups.map(([name, levels]) => {
      const list = Object.entries(CATEGORIES)
        .filter(([, c]) => levels.includes(c.withinLimit) && !c.treatmentAlert)
        .sort((a, b) => a[1].label.localeCompare(b[1].label, 'fr'));
      return `<optgroup label="${name}">${list.map(([id, c]) => `<option value="${id}">${esc(c.label)}</option>`).join('')}</optgroup>`;
    }).join('') + `<optgroup label="Interaction avec un traitement">${Object.entries(CATEGORIES).filter(([, c]) => c.treatmentAlert).map(([id, c]) => `<option value="${id}">${esc(c.label)}</option>`).join('')}</optgroup>`;
  }

  function stepperHtml(label, value, target) {
    return `<div class="stepper"><span>${esc(label)}</span>
      <button type="button" ${target} data-step="-1" aria-label="Une demi-portion de moins">−</button>
      <output aria-live="polite">${num(value)}</output>
      <button type="button" ${target} data-step="1" aria-label="Une demi-portion de plus">+</button></div>`;
  }

  function scaleHtml(level) {
    const pos = LEVEL_ORDER.indexOf(level);
    return `<div class="scale" aria-hidden="true">${LEVEL_ORDER.map((_, i) => `<span class="${i <= pos ? 'on' : ''}"></span>`).join('')}</div>`;
  }

  function renderResult() {
    const { ev, unknown } = lastEval;
    const parts = [];
    if (ev.meal) {
      const L = LEVELS[ev.meal.level];
      parts.push(`<div class="head" style="background:${L.color}">
        <div class="lvl">${esc(L.label)}</div>
        <p>Verdict du repas, compte tenu de tes ${WINDOW_DAYS} derniers jours. ${esc(ev.meal.reasons.join(' '))}</p>
        ${scaleHtml(ev.meal.level)}
      </div>`);
    }
    const alerts = [...new Set(ev.items.map(r => r.alert).filter(Boolean))];
    alerts.forEach(a => parts.push(`<div class="alert" role="alert">${esc(a)}</div>`));
    const advices = [...new Set(ev.items.map(r => r.advice).filter(Boolean))];
    advices.forEach(a => parts.push(`<div class="advice">${esc(a)}</div>`));

    if (ev.items.length) {
      const shownDish = new Set();
      parts.push(`<ul class="items">${ev.items.map((r, i) => {
        const L = LEVELS[r.level];
        // Un sélecteur par aliment ; pour un plat, un seul (sur son premier composant).
        let stepper = '';
        if (r.dish && !shownDish.has(r.dish)) {
          shownDish.add(r.dish);
          stepper = stepperHtml(`Portions du plat « ${r.dish} »`, r.dishQty ?? 1, `data-dish="${esc(r.dish)}"`);
        } else if (!r.dish) {
          stepper = stepperHtml('Portions', r.portions, `data-index="${i}"`);
        }
        return `<li>
          <div class="name"><strong>${esc(r.dish ? `${r.dish} : ${r.catLabel.toLowerCase()}` : r.label)}${r.portions !== 1 ? ` × ${num(r.portions)}` : ''}</strong>
          <span class="tag" style="background:${L.color}">${esc(L.short)}</span></div>
          <div class="cat">${esc(r.dish ? 'Composition typique du plat' : r.catLabel)}${r.reliability ? ` · <span class="rel">${esc(relLabel[r.reliability] || '')}</span>` : ''}</div>
          ${r.typo ? `<div class="cat">Compris comme « ${esc(r.label)} » (tu as écrit « ${esc(r.typo)} »).</div>` : ''}
          ${stepper}
          <ul>${r.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
        </li>`;
      }).join('')}</ul>`);
    }

    if (unknown.length) {
      const opts = categoryOptions();
      parts.push(unknown.map((u, i) => `<div class="unknown">
        <p>${u.partial
          ? `<strong>Je n'ai pas pris en compte « ${esc(u.label)} ».</strong> Si c'est un aliment, classe-le : je m'en souviendrai.`
          : `<strong>Je ne connais pas « ${esc(u.label)} ».</strong> Dis-moi à quoi ça ressemble, je m'en souviendrai.`}</p>
        <div class="row"><select id="unk-${i}" aria-label="Catégorie pour ${esc(u.label)}"><option value="">Choisir une catégorie</option>${opts}</select>
        <button type="button" class="ghost" data-learn="${i}">Classer</button></div>
      </div>`).join(''));
    }

    if (lastEval.loggedId && lastEval.editing) {
      parts.push(`<div class="actions">
        <p><strong>Repas du ${esc(fmtDay(lastEval.at))} à ${fmtTime(lastEval.at)}.</strong> Règle les portions si tu t'es resservi : chaque changement est enregistré aussitôt.</p>
        <button type="button" class="ghost" id="btn-edit-done">Terminé</button>
      </div>`);
    } else if (lastEval.loggedId) {
      parts.push(`<div class="actions">
        <p><strong>Ajouté au journal.</strong> Il compte désormais dans ta semaine. Resservi ? Ajuste les portions ci-dessus.</p>
        <button type="button" class="ghost" id="btn-undo">Annuler l'ajout</button>
        ${favButton()}
      </div>`);
    } else if (ev.items.length) {
      parts.push(`<div class="actions">
        <button type="button" class="primary" id="btn-log">${unknown.length ? 'Je l\'ai mangé (sans les aliments non classés)' : 'Je l\'ai mangé : ajouter au journal'}</button>
        <p class="hint">${unknown.length ? 'Classe d\'abord les aliments inconnus pour qu\'ils comptent.' : 'Pas encore enregistré : sans cet ajout, ce repas ne compte pas pour la semaine.'}</p>
        ${favButton()}
      </div>`);
    }
    $('result').innerHTML = `<div class="verdict">${parts.join('')}</div>`;
  }

  /* Le repas évalué peut devenir un favori (texte + produits scannés). */
  function currentMealSource() {
    if (lastEval.editing) return { text: lastEval.text || '', scanned: [] };
    return lastEval.loggedId ? lastEval.saved.draft : draft;
  }
  function favButton() {
    const src = currentMealSource();
    if (!src.text && !src.scanned?.length) return '';
    const exists = store.favorites().some(f => f.text === src.text && JSON.stringify(f.scanned || []) === JSON.stringify(src.scanned || []));
    return exists ? '<p class="hint">Ce repas est dans tes favoris.</p>' : '<button type="button" class="ghost" id="btn-fav">Ajouter aux favoris</button>';
  }

  $('result').addEventListener('click', e => {
    const step = e.target.dataset.step;
    if (step) {
      const { dish, index } = e.target.dataset;
      const cur = dish ? (lastEval.all.find(it => it.dish === dish)?.dishQty ?? 1) : lastEval.all[Number(index)].portions;
      lastEval.all = setPortions(lastEval.all, dish ? { dish } : { index: Number(index) }, cur + 0.5 * Number(step));
      recompute();
      return;
    }
    if (e.target.id === 'btn-fav') {
      const src = currentMealSource();
      const name = (src.text || src.scanned.map(s => s.label).join(', ')).trim();
      store.addFavorite({ name: name.length > 40 ? `${name.slice(0, 38)}…` : name, text: src.text || '', scanned: src.scanned || [], mealType: $('meal-type').value });
      renderFavorites();
      renderResult();
      return;
    }
    const learn = e.target.dataset.learn;
    if (learn !== undefined) {
      const u = lastEval.unknown[Number(learn)];
      const cat = $(`unk-${learn}`).value;
      if (!cat) return;
      store.addWord(u.key, cat);
      evaluate();
      return;
    }
    if (e.target.id === 'btn-log') { logMeal(); renderResult(); return; }
    if (e.target.id === 'btn-edit-done') { lastEval = null; $('result').innerHTML = '<p class="msg">Modifications enregistrées.</p>'; return; }
    if (e.target.id === 'btn-undo') {
      store.removeEntry(lastEval.loggedId);
      draft = lastEval.saved.draft;
      store.saveDraft(draft);
      $('meal-text').value = draft.text || '';
      $('meal-when').value = lastEval.saved.when;
      renderScanned();
      lastEval.loggedId = null;
      renderResult();
      renderReminders();
    }
  });

  $('meal-form').addEventListener('submit', e => {
    e.preventDefault();
    evaluate(e.submitter?.value === 'test' ? 'test' : 'log');
  });
  // Dates futures : refusées par evaluate() (pas d'attribut max, qui se
  // périmerait si l'app reste ouverte des heures et bloquerait l'envoi).

  /* Synthèse hebdomadaire : carte HTML commune (onglet Évaluer le dimanche,
     onglet Semaine à tout moment). */
  function synthesisHtml(syn, withDismiss) {
    return `<article class="synth">
      <div class="head"><h3>${esc(syn.headline)}</h3><p>Ta semaine ${esc(syn.period)}</p><p>${esc(syn.intro)}</p></div>
      ${syn.sections.map(s => `<section class="${s.tone}"><h4>${esc(s.title)}</h4><ul>${s.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section>`).join('')}
      <div class="actions">
        <button type="button" class="ghost" data-synth-copy>Copier</button>
        ${withDismiss ? '<button type="button" class="ghost" data-synth-seen>J\'ai lu</button>' : ''}
      </div>
      <p class="hint" style="padding:0 18px 12px">Aide à la décision : ne remplace pas l'avis de ton médecin.</p>
    </article>`;
  }
  function renderSynthesisCard() {
    const { key } = weekBounds();
    if (!synthesisDue() || store.synthSeen() === key || !store.entries().length) { $('synthesis-card').innerHTML = ''; return; }
    $('synthesis-card').innerHTML = synthesisHtml(weeklySynthesis(store.entries(), store.profile()), true);
  }
  document.addEventListener('click', async e => {
    if (e.target.matches('[data-synth-copy]')) {
      try { await navigator.clipboard.writeText(weeklySynthesis(store.entries(), store.profile()).text); e.target.textContent = 'Copié'; }
      catch { e.target.textContent = 'Copie impossible'; }
    }
    if (e.target.matches('[data-synth-seen]')) { store.markSynthSeen(weekBounds().key); renderSynthesisCard(); }
  });
  $('btn-synth').addEventListener('click', () => {
    $('synthesis-full').innerHTML = synthesisHtml(weeklySynthesis(store.entries(), store.profile()), false);
  });

  /* Rappels : repas non notés, sauvegarde ancienne. */
  function renderReminders() {
    const entries = store.entries();
    const out = [];
    if (entries.length) {
      const hours = (Date.now() - entries[0].ts) / 3600000;
      if (hours > 24) out.push(`<div class="reminder" role="status">Rien noté depuis ${Math.floor(hours / 24)} jour${hours >= 48 ? 's' : ''}. Un repas oublié rend les verdicts plus indulgents.</div>`);
      const last = store.lastExport();
      const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
      if (entries.length >= 3 && (days === null || days >= 7)) {
        out.push(`<div class="reminder" role="status"><span>Dernière sauvegarde : ${days === null ? 'jamais' : `il y a ${days} jours`}. Tes repas ne sont que sur ce téléphone.</span><a href="#semaine">Sauvegarder</a></div>`);
      }
    }
    $('reminders').innerHTML = out.join('');
  }

  /* ---------------- Scan ---------------- */
  let stopScan = null;
  const scanMsg = (t, err = false) => { $('scan-msg').textContent = t; $('scan-msg').classList.toggle('err', err); };

  async function addProduct(code) {
    scanMsg(`Recherche du produit ${code}…`);
    try {
      const { code: c, product } = await fetchProduct(code);
      const item = productToItem(product, c);
      draft.scanned.push(item);
      store.saveDraft(draft);
      renderScanned();
      scanMsg(`Ajouté : ${item.label}. Appuie sur Évaluer.`);
      $('barcode').value = '';
    } catch (err) {
      scanMsg(err.message, true);
    }
  }
  $('btn-code').addEventListener('click', () => { if ($('barcode').value) addProduct($('barcode').value); });
  $('barcode').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('btn-code').click(); } });

  $('btn-scan').addEventListener('click', async () => {
    if (!cameraAvailable() || !isSecureContext) {
      scanMsg('Caméra indisponible ici (la page doit être en HTTPS et l\'accès caméra autorisé). Tape le code-barres à la place.', true);
      return;
    }
    $('scanner').hidden = false;
    stopScan = await startScan($('video'),
      code => { $('scanner').hidden = true; addProduct(code); },
      err => { $('scanner').hidden = true; scanMsg(`Caméra : ${err.message || 'accès refusé'}. Tape le code-barres à la place.`, true); });
  });
  $('btn-scan-close').addEventListener('click', () => { stopScan?.(); $('scanner').hidden = true; });

  /* ---------------- 2. Semaine ---------------- */
  function barHtml(r, kind) {
    const ref = kind === 'goal' ? r.min : r.max;
    const scaleMax = Math.max(ref || 1, r.count) * 1.15;
    const pct = Math.min(100, (r.count / scaleMax) * 100);
    const markPct = ref ? (ref / scaleMax) * 100 : null;
    let color = '#1b7a43';
    if (kind === 'limit') color = r.count > (r.max ?? Infinity) ? LEVELS.limiter.color : r.count === r.max ? LEVELS.occasionnel.color : '#3d7d2f';
    if (kind === 'goal') color = r.count >= r.min ? '#1b7a43' : LEVELS.occasionnel.color;
    const txt = kind === 'goal' ? `${num(r.count)} / ${num(r.min)} visées` : r.max !== null ? `${num(r.count)} / ${num(r.max)} max` : num(r.count);
    return `<div class="bar"><span>${esc(r.label)}</span><span>${txt}</span>
      <div class="track"><div class="fill" style="width:${pct}%;background:${color}"></div>${markPct !== null ? `<div class="mark" style="left:${markPct}%"></div>` : ''}</div></div>`;
  }

  function renderWeek() {
    const entries = store.entries();
    const s = weekSummary(entries, store.profile());
    const satColor = s.sat > s.satBudget ? LEVELS.limiter.color : s.sat === s.satBudget ? LEVELS.occasionnel.color : '#1b7a43';
    const alc = alcoholDays(entries, Date.now() - WINDOW_DAYS * 86400000, Date.now() + 1);
    const maxAlc = effectiveMax('alcool', store.profile());
    const alcColor = alc.heavy.length || alc.total > maxAlc ? LEVELS.limiter.color : alc.freeDays < ALCOHOL.FREE_DAYS_MIN ? LEVELS.occasionnel.color : '#1b7a43';
    $('week-alcohol').innerHTML = `<div class="satbox"><div class="num" style="color:${alcColor}">${num(alc.total)} / ${maxAlc}</div>
      <p>verres standard d'alcool sur 7 jours (seuil indicatif${store.profile().tgHigh ? ', réduit car triglycérides élevés' : ''}). ${alc.freeDays} jour${alc.freeDays > 1 ? 's' : ''} sans alcool, objectif au moins ${ALCOHOL.FREE_DAYS_MIN}.${alc.heavy.length ? ` Plus de ${ALCOHOL.DAILY_MAX} verres en une journée : ${alc.heavy.length} fois.` : ''}</p></div>`;
    $('week-sat').innerHTML = `<div class="satbox"><div class="num" style="color:${satColor}">${num(s.sat)} / ${s.satBudget}</div>
      <p>portions riches en graisses saturées (viande rouge, charcuterie, fromage, beurre, fritures, pâtisseries…). Budget indicatif réglable.</p></div>`;
    $('week-limits').innerHTML = s.limits.filter(r => r.count > 0 || CATEGORIES[r.id].satRich).map(r => barHtml(r, 'limit')).join('') || '<p class="hint">Rien à signaler.</p>';
    $('week-goals').innerHTML = barHtml(s.fiber, 'goal') + s.goals.map(r => barHtml(r, 'goal')).join('');

    // Journal groupé par jour
    const byDay = new Map();
    entries.forEach(e => {
      const k = dayKey(new Date(e.ts));
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k).push(e);
    });
    const profile = store.profile();
    $('journal').innerHTML = [...byDay.values()].slice(0, 14).map(list => `<div class="day"><h4>${esc(fmtDay(list[0].ts))}</h4>${
      list.map(e => {
        const ev = evaluateMeal(e.items, entries, profile, e.ts, e.id);
        const L = LEVELS[ev.meal?.level || 'neutre'];
        return `<div class="entry"><span class="dot" style="background:${L.color}" title="${esc(L.label)}"></span>
          <div class="txt">${esc([...new Set(e.items.map(i => i.label))].join(', ') || e.text)}<small>${esc(e.mealType)} · ${fmtTime(e.ts)} · ${esc(L.label)}</small></div>
          <button type="button" class="ghost small" data-edit="${esc(e.id)}">Modifier</button>
          <button type="button" class="ghost small" data-redo="${esc(e.id)}">Refaire</button>
          <button type="button" class="ghost small" data-del="${esc(e.id)}">Supprimer</button></div>`;
      }).join('')}</div>`).join('') || '<p class="hint">Aucun repas noté pour l\'instant.</p>';
  }

  $('journal').addEventListener('click', e => {
    const edit = e.target.dataset.edit;
    if (edit) {
      const en = store.entries().find(x => x.id === edit);
      if (!en) return;
      const all = en.items.map(it => ({ ...it }));
      lastEval = { all, at: en.ts, unknown: [], mode: 'edit', loggedId: en.id, saved: null, editing: true, text: en.text };
      location.hash = '#evaluer';
      lastEval.ev = evaluateMeal(all, store.entries(), store.profile(), en.ts, en.id);
      renderResult();
      setTimeout(() => $('result').scrollIntoView({ block: 'start' }), 60);
      return;
    }
    const redo = e.target.dataset.redo;
    if (redo) {
      const en = store.entries().find(x => x.id === redo);
      if (!en) return;
      draft = { text: en.text || [...new Set(en.items.map(i => i.label))].join(', '), scanned: [] };
      store.saveDraft(draft);
      $('meal-text').value = draft.text;
      $('meal-type').value = en.mealType || defaultMealType();
      renderScanned();
      $('meal-when').value = localInput(new Date());
      location.hash = '#evaluer';
      return;
    }
    const id = e.target.dataset.del;
    if (!id) return;
    if (e.target.dataset.armed) { store.removeEntry(id); renderWeek(); }
    else { e.target.dataset.armed = '1'; e.target.textContent = 'Confirmer'; }
  });

  /* Rapport pour le médecin */
  $('btn-report').addEventListener('click', () => {
    const { text } = doctorReport(store.entries(), store.profile(), store.bilans());
    $('report').textContent = text;
    $('report-box').hidden = false;
    $('report-msg').textContent = '';
  });
  $('btn-report-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('report').textContent); $('report-msg').textContent = 'Rapport copié.'; }
    catch { $('report-msg').textContent = 'Copie impossible ici : sélectionne le texte et copie-le à la main.'; }
  });
  $('btn-report-print').addEventListener('click', () => {
    document.body.classList.add('print-report');
    try { window.print(); } catch { $('report-msg').textContent = 'Impression indisponible ici.'; }
    setTimeout(() => document.body.classList.remove('print-report'), 500);
  });

  $('btn-export').addEventListener('click', async () => {
    const json = store.exportAll();
    let ok = false;
    try { await navigator.clipboard.writeText(json); ok = true; } catch {}
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = `cholesterol-${dayKey(new Date())}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {}
    store.markExported();
    renderReminders();
    $('io-msg').textContent = ok ? 'Données copiées (et téléchargées si ton navigateur le permet).' : 'Téléchargement lancé si ton navigateur le permet.';
  });
  $('file-import').addEventListener('change', async e => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const r = store.importAll(await f.text());
      $('io-msg').textContent = `Import réussi : ${r.kept} repas repris${r.rejected ? `, ${r.rejected} écarté${r.rejected > 1 ? 's' : ''} car mal formé${r.rejected > 1 ? 's' : ''}` : ''}.`;
      renderWeek();
      renderReminders();
    }
    catch (err) { $('io-msg').textContent = `Import impossible : ${err.message}`; }
    e.target.value = '';
  });

  /* ---------------- 3. Habitudes ---------------- */
  function bmiText(p) {
    const w = Number(p.weightKg), h = Number(p.heightCm) / 100;
    if (!w || !h) return 'Indique ton poids et ta taille dans Profil pour calculer ton IMC.';
    const bmi = w / (h * h);
    const cls = bmi < 18.5 ? 'insuffisance pondérale' : bmi < 25 ? 'poids normal' : bmi < 30 ? 'surpoids' : 'obésité';
    return `Ton IMC : ${num(bmi)} (${cls}).`;
  }

  function renderHabits() {
    const tips = suggestions(store.entries(), store.profile());
    $('tips').innerHTML = tips.map(t => `<li class="${t.kind}">${esc(t.text)}</li>`).join('') || '<li class="go">Ta semaine est équilibrée au regard des seuils. Continue.</li>';

    const log = store.habits();
    const today = new Date();
    const days = [...Array(7)].map((_, i) => { const d = new Date(today); d.setDate(d.getDate() - (6 - i)); return dayKey(d); });
    const profile = store.profile();
    $('habits').innerHTML = HABITS.map(h => {
      const checked = (log[days[6]] || []).includes(h.id);
      const detail = h.detail.replace('{IMC}', bmiText(profile));
      return `<li><label><input type="checkbox" data-habit="${h.id}" ${checked ? 'checked' : ''}> ${esc(h.title)}</label>
        <details><summary>Pourquoi ? <span class="rel">(${esc(relLabel[h.reliability])})</span></summary>${esc(detail)}</details>
        <div class="dots" aria-label="7 derniers jours">${days.map(d => `<span class="${(log[d] || []).includes(h.id) ? 'on' : ''}" title="${d}"></span>`).join('')}</div></li>`;
    }).join('');
  }
  $('habits').addEventListener('change', e => {
    const id = e.target.dataset.habit;
    if (!id) return;
    store.toggleHabit(dayKey(new Date()), id);
    renderHabits();
  });

  /* Nom du traitement dans les avertissements : profil, sinon config.js, sinon "traitement". */
  function showTreatment() {
    const t = store.profile().treatment || TREATMENT.name;
    document.querySelectorAll('.tt-name').forEach(el => { el.textContent = t ? `traitement (${t})` : 'traitement'; });
  }

  /* ---------------- 4. Profil ---------------- */
  const PF = { age: 'p-age', sex: 'p-sex', weightKg: 'p-weight', heightCm: 'p-height', treatment: 'p-treatment', cholType: 'p-choltype', ldl: 'p-ldl', ldlTarget: 'p-ldltarget', doctorNotes: 'p-notes' };

  function renderProfile() {
    renderBilans();
    const p = store.profile();
    Object.entries(PF).forEach(([k, id]) => { $(id).value = p[k] ?? ''; });
    $('p-tg').checked = Boolean(p.tgHigh);
    $('p-bmi').textContent = bmiText(p);

    const words = store.words();
    $('words').innerHTML = words.map(w => `<li>${esc(w.kw)} → ${esc(CATEGORIES[w.cat]?.label || w.cat)}<button type="button" data-word="${esc(w.kw)}" aria-label="Oublier">✕</button></li>`).join('') || '<li>Aucun pour l\'instant.</li>';

    $('rules').innerHTML = Object.entries(CATEGORIES).map(([id, c]) => {
      const max = effectiveMax(id, p);
      return `<tr><td>${esc(c.label)}</td><td>${esc(LEVELS[c.withinLimit].short)}</td><td>${max === null ? '' : esc(LEVELS[c.overLimit].short)}</td>
        <td>${max === null ? 'aucun' : num(max)}</td><td>${c.minPerWeek ? num(c.minPerWeek) : ''}</td><td>${esc((c.reliability || '').toLowerCase())}</td></tr>`;
    }).join('');
    // Libellés des cellules pour l'affichage empilé sur téléphone
    const heads = [...document.querySelectorAll('.rules thead th')].map(th => th.textContent);
    document.querySelectorAll('#rules td').forEach(td => { td.dataset.l = heads[td.cellIndex]; });

    $('rules-extra').textContent =
      `Au-delà de ${FREQ.HEAVY_FACTOR} fois le seuil : « À limiter ». Budget global graisses saturées : ${FREQ.SAT_BUDGET_PER_WEEK} portions par ${WINDOW_DAYS} jours, au-delà un cran de moins. ` +
      `Repas : moyenne des aliments, jamais plus de ${MEAL.MEAL_CAP_GAP} crans au-dessus du pire aliment. Triglycérides élevés : seuils sucres et alcool × ${num(PROFILE_RULES.TG_FACTOR)}.`;
  }
  /* Recherche « Aliments reconnus » */
  $('food-search').addEventListener('input', e => {
    const res = searchFoods(e.target.value, store.words());
    const q = e.target.value.trim();
    $('food-results').innerHTML = res.map(r => `<li><strong>${esc(r.kw)}</strong>${r.kind === 'dish' ? ' <span class="rel">(plat composé)</span>' : r.kind === 'custom' ? ' <span class="rel">(ton mot)</span>' : ''}<br>${r.parts.map(p =>
      `<span class="tag" style="background:${LEVELS[p.level].color}">${esc(p.label)}${p.p !== 1 ? ` × ${num(p.p)}` : ''}</span>`).join(' ')}</li>`).join('')
      || (q.length >= 2 ? `<li>Aucun aliment trouvé. Écris-le dans Évaluer : l'app te proposera de le classer.</li>` : '');
  });

  /* Bilans sanguins */
  function renderBilans() {
    const list = sortedBilans(store.bilans()).reverse();
    const tr = ldlTrend(store.bilans());
    $('bilans').innerHTML = (tr ? `<li><strong>LDL : ${lab(tr.from)} → ${lab(tr.to)} ${esc(tr.unit)}</strong>${tr.pct !== null ? ` (${tr.pct > 0 ? '+' : ''}${num(tr.pct)} % depuis le bilan précédent)` : ''}</li>` : '') +
      list.map(b => `<li><strong>${esc(luDate(new Date(b.date + 'T12:00').getTime()))}</strong> · ${
        [['LDL', b.ldl], ['HDL', b.hdl], ['TG', b.tg], ['Total', b.total]].filter(([, v]) => v).map(([k, v]) => `${k} ${esc(v)}`).join(' · ')} ${esc(b.unit || '')}
        <button type="button" class="ghost small" data-bdel="${esc(b.id)}">Supprimer</button></li>`).join('');
  }
  $('bilan-form').addEventListener('submit', e => {
    e.preventDefault();
    const date = $('b-date').value;
    const vals = { ldl: $('b-ldl').value.trim(), hdl: $('b-hdl').value.trim(), tg: $('b-tg').value.trim(), total: $('b-total').value.trim() };
    if (!date) { $('b-msg').textContent = 'Indique la date du bilan.'; return; }
    if (date > dayKey(new Date())) { $('b-msg').textContent = 'La date est dans le futur.'; return; }
    if (!Object.values(vals).some(Boolean)) { $('b-msg').textContent = 'Saisis au moins une valeur.'; return; }
    if (Object.values(vals).some(v => v && !/^\d+([.,]\d+)?$/.test(v))) { $('b-msg').textContent = 'Les valeurs doivent être des nombres (ex. 1,30).'; return; }
    store.addBilan({ date, unit: $('b-unit').value, ...vals });
    ['b-ldl', 'b-hdl', 'b-tg', 'b-total'].forEach(id => { $(id).value = ''; });
    $('b-msg').textContent = 'Bilan ajouté.';
    renderBilans();
  });
  $('bilans').addEventListener('click', e => {
    const id = e.target.dataset.bdel;
    if (!id) return;
    if (e.target.dataset.armed) { store.removeBilan(id); renderBilans(); }
    else { e.target.dataset.armed = '1'; e.target.textContent = 'Confirmer'; }
  });

  $('words').addEventListener('click', e => {
    const kw = e.target.dataset.word;
    if (kw) { store.removeWord(kw); renderProfile(); }
  });
  // Triglycérides élevés choisis comme anomalie : la case correspondante est cochée.
  $('p-choltype').addEventListener('change', e => {
    if (e.target.value === 'Triglycérides élevés' && !$('p-tg').checked) {
      $('p-tg').checked = true;
      $('p-msg').textContent = 'Case « triglycérides élevés » cochée : seuils sucres et alcool réduits. Pense à enregistrer.';
    }
  });

  $('profile-form').addEventListener('submit', e => {
    e.preventDefault();
    const p = store.profile();
    Object.entries(PF).forEach(([k, id]) => { p[k] = $(id).value.trim(); });
    p.tgHigh = $('p-tg').checked;
    store.saveProfile(p);
    $('p-msg').textContent = 'Profil enregistré.';
    showTreatment();
    renderProfile();
  });
  $('btn-wipe').addEventListener('click', e => {
    if (!e.target.dataset.armed) { e.target.dataset.armed = '1'; e.target.textContent = 'Appuie encore pour tout effacer'; return; }
    store.wipe();
    location.reload();
  });

  /* ---------------- Démarrage ---------------- */
  showTreatment();
  $('meal-text').value = draft.text || '';
  $('meal-when').value = localInput(new Date());
  $('meal-type').value = defaultMealType();
  renderScanned();
  renderFavorites();
  renderLiveHints();
  if (!store.accepted()) $('welcome').hidden = false;
  $('btn-accept').addEventListener('click', () => { store.accept(); $('welcome').hidden = true; });
  route();

  // Mode hors ligne (ignoré si le navigateur ou l'hébergement ne le permet pas)
  if ('serviceWorker' in navigator && isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
