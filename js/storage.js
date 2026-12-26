/* =====================================================================
   storage.js : sauvegarde locale sur le téléphone (localStorage).
   Rien n'est envoyé sur internet. Seul le scan interroge Open Food Facts
   avec le code-barres du produit.
   ===================================================================== */
import { HISTORY_KEEP_DAYS, DEFAULT_PROFILE } from './config.js';

const KEYS = {
  entries: 'chol.entries.v1',     // journal des repas
  profile: 'chol.profile.v1',     // profil
  words: 'chol.words.v1',         // mots-clés ajoutés par toi
  habits: 'chol.habits.v1',       // habitudes cochées par jour
  draft: 'chol.draft.v1',         // repas en cours de saisie
  accepted: 'chol.accepted.v1',   // avertissement médical lu
  lastExport: 'chol.lastExport.v1', // date de la dernière sauvegarde
  favorites: 'chol.favorites.v1',  // repas favoris
  bilans: 'chol.bilans.v1',        // bilans sanguins
  synthSeen: 'chol.synthSeen.v1',  // dernière synthèse hebdomadaire lue
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

/* Repas valide : identifiant, date numérique, liste d'aliments. */
function cleanEntry(e) {
  if (!e || typeof e !== 'object' || !Number.isFinite(e.ts) || !Array.isArray(e.items)) return null;
  const items = e.items
    .filter(it => it && typeof it === 'object')
    .map(it => ({
      label: String(it.label ?? ''), cat: typeof it.cat === 'string' ? it.cat : null,
      portions: Number.isFinite(Number(it.portions)) && Number(it.portions) > 0 ? Number(it.portions) : 1,
      satRich: Boolean(it.satRich), source: String(it.source || 'texte'),
      ...(Array.isArray(it.mods) ? { mods: it.mods.filter(m => typeof m === 'string') } : {}),
      ...(typeof it.dish === 'string' ? { dish: it.dish } : {}),
      ...(Number.isFinite(it.perDish) ? { perDish: it.perDish } : {}),
      ...(Number.isFinite(it.dishQty) ? { dishQty: it.dishQty } : {}),
      ...(['excellent', 'bon', 'neutre', 'occasionnel', 'limiter'].includes(it.fixedLevel) ? { fixedLevel: it.fixedLevel } : {}),
      ...(Number.isInteger(it.nutriPenalty) && it.nutriPenalty > 0 && it.nutriPenalty < 5 ? { nutriPenalty: it.nutriPenalty } : {}),
    }));
  return { id: String(e.id ?? `${e.ts}-${Math.random().toString(36).slice(2, 7)}`), ts: e.ts, mealType: String(e.mealType || ''), text: String(e.text || ''), items };
}

export const store = {
  entries() {
    const keepFrom = Date.now() - HISTORY_KEEP_DAYS * 86400000;
    return read(KEYS.entries, []).filter(e => e && e.ts >= keepFrom).sort((a, b) => b.ts - a.ts);
  },
  saveEntries: list => write(KEYS.entries, list),
  addEntry(entry) { const l = store.entries(); l.push(entry); return write(KEYS.entries, l); },
  removeEntry(id) { return write(KEYS.entries, store.entries().filter(e => e.id !== id)); },
  updateEntryItems(id, items) { return write(KEYS.entries, store.entries().map(e => (e.id === id ? { ...e, items } : e))); },

  profile: () => ({ ...DEFAULT_PROFILE, ...read(KEYS.profile, {}) }),
  saveProfile: p => write(KEYS.profile, p),

  words: () => read(KEYS.words, []),
  addWord(kw, cat) {
    const l = store.words().filter(w => w.kw !== kw);
    l.push({ kw, cat });
    return write(KEYS.words, l);
  },
  removeWord(kw) { return write(KEYS.words, store.words().filter(w => w.kw !== kw)); },

  habits: () => read(KEYS.habits, {}),
  toggleHabit(day, id) {
    const h = store.habits();
    const set = new Set(h[day] || []);
    set.has(id) ? set.delete(id) : set.add(id);
    h[day] = [...set];
    return write(KEYS.habits, h);
  },

  draft: () => read(KEYS.draft, { text: '', scanned: [] }),
  saveDraft: d => write(KEYS.draft, d),

  accepted: () => read(KEYS.accepted, false),
  accept: () => write(KEYS.accepted, true),

  favorites: () => read(KEYS.favorites, []),
  addFavorite(fav) {
    const l = store.favorites().filter(f => f.text !== fav.text || JSON.stringify(f.scanned || []) !== JSON.stringify(fav.scanned || []));
    l.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...fav });
    return write(KEYS.favorites, l);
  },
  removeFavorite(id) { return write(KEYS.favorites, store.favorites().filter(f => f.id !== id)); },

  bilans: () => read(KEYS.bilans, []),
  addBilan(b) {
    const l = store.bilans();
    l.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...b });
    return write(KEYS.bilans, l);
  },
  removeBilan(id) { return write(KEYS.bilans, store.bilans().filter(b => b.id !== id)); },

  synthSeen: () => read(KEYS.synthSeen, ''),
  markSynthSeen: key => write(KEYS.synthSeen, key),

  lastExport: () => read(KEYS.lastExport, 0),
  markExported: () => write(KEYS.lastExport, Date.now()),

  exportAll: () => JSON.stringify({
    app: 'cholesterol-coach', version: 1, exportedAt: new Date().toISOString(),
    entries: read(KEYS.entries, []), profile: read(KEYS.profile, {}),
    words: store.words(), habits: store.habits(),
    favorites: store.favorites(), bilans: store.bilans(),
  }, null, 2),
  /* Import : seuls les repas bien formés sont repris, le reste est écarté
     et compté. Un fichier abîmé ne peut donc pas casser l'onglet Semaine. */
  importAll(json) {
    let d;
    try { d = JSON.parse(json); } catch { throw new Error('Fichier illisible (JSON invalide).'); }
    if (!d || d.app !== 'cholesterol-coach' || !Array.isArray(d.entries)) throw new Error('Fichier non reconnu.');
    const entries = d.entries.map(cleanEntry).filter(Boolean);
    write(KEYS.entries, entries);
    if (d.profile && typeof d.profile === 'object') write(KEYS.profile, d.profile);
    if (Array.isArray(d.words)) write(KEYS.words, d.words.filter(w => w && typeof w.kw === 'string' && typeof w.cat === 'string'));
    if (d.habits && typeof d.habits === 'object') write(KEYS.habits, d.habits);
    if (Array.isArray(d.favorites)) write(KEYS.favorites, d.favorites.filter(f => f && typeof f.text === 'string' && typeof f.name === 'string'));
    if (Array.isArray(d.bilans)) write(KEYS.bilans, d.bilans.filter(b => b && /^\d{4}-\d{2}-\d{2}$/.test(String(b.date))));
    return { kept: entries.length, rejected: d.entries.length - entries.length };
  },
  wipe() { Object.values(KEYS).forEach(k => { try { localStorage.removeItem(k); } catch {} }); },
};
