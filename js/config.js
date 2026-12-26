/* =====================================================================
   config.js : TOUS les réglages modifiables de l'application.
   ---------------------------------------------------------------------
   Règle d'or : aucun seuil n'est caché ailleurs dans le code.
   Chaque valeur chiffrée porte une mention de fiabilité :
     [ADMIS]      principe ou valeur largement repris par les
                  recommandations de santé publique / sociétés savantes ;
     [INDICATIF]  ordre de grandeur raisonnable mais choisi pour l'app,
                  sans source unique : à ajuster avec ton médecin ;
     [INCERTAIN]  sujet discuté dans la littérature : valeur prudente,
                  à valider avec ton médecin ou ton diététicien.
   ===================================================================== */

/* ---------- 1. Fenêtre de calcul de la fréquence ---------- */
export const WINDOW_DAYS = 7;          // période glissante (jours) servant à juger la fréquence
export const HISTORY_KEEP_DAYS = 90;   // durée de conservation du journal sur le téléphone

/* ---------- 2. Niveaux de verdict (du meilleur au pire) ---------- */
// score : sert aux calculs de moyenne d'un repas. Ne change que les libellés
// et couleurs si tu veux, l'ordre et les scores doivent rester cohérents.
export const LEVELS = {
  excellent:   { score:  2, label: 'Excellent choix',                 short: 'Excellent',  color: '#1b7a43' },
  bon:         { score:  1, label: 'Bon choix',                       short: 'Bon',        color: '#3d7d2f' },
  neutre:      { score:  0, label: 'Neutre',                          short: 'Neutre',     color: '#6b7280' },
  occasionnel: { score: -1, label: 'Acceptable occasionnellement',    short: 'Occasionnel',color: '#a35f00' },
  limiter:     { score: -2, label: 'À limiter',                       short: 'À limiter',  color: '#c0352b' },
};
export const LEVEL_ORDER = ['limiter', 'occasionnel', 'neutre', 'bon', 'excellent'];

/* ---------- 3. Règles de fréquence (logique explicite) ----------
   Pour chaque aliment d'une catégorie :
     dejaMange = portions de cette catégorie sur les WINDOW_DAYS derniers jours
     total     = dejaMange + portions du repas évalué
   - total <= maxPerWeek             -> niveau "withinLimit" de la catégorie
   - total >  maxPerWeek             -> niveau "overLimit"
   - total >  maxPerWeek * HEAVY_FACTOR -> niveau "limiter" + message renforcé
   Budget global "graisses saturées" : si la somme des portions de toutes les
   catégories marquées satRich dépasse SAT_BUDGET_PER_WEEK, chaque aliment
   satRich du repas perd encore un niveau (sans descendre sous "limiter").    */
export const FREQ = {
  HEAVY_FACTOR: 2,            // [INDICATIF] au-delà du double du seuil : alerte forte
  SAT_BUDGET_PER_WEEK: 6,     // [INDICATIF] portions cumulées d'aliments riches en graisses saturées par semaine
};

/* ---------- 4. Combinaison des aliments d'un repas ----------
   Verdict du repas = moyenne des scores des aliments (pondérée par les portions),
   arrondie au niveau le plus proche, MAIS plafonnée : le repas ne peut pas être
   meilleur que (score du pire aliment + MEAL_CAP_GAP).
   Les catégories avec mealWeight: 0 (eau, café, thé, condiments) ne
   comptent ni dans la moyenne ni dans le plafond : ajouter un verre d'eau
   ne doit pas améliorer un repas.
   Exemple : saucisson (occasionnel, -1) + 4 crudités (excellent, +2)
   -> moyenne 1,4, plafond -1 + 1 = 0 -> "Neutre", et non "Bon".            */
export const MEAL = {
  MEAL_CAP_GAP: 1,            // [INDICATIF] écart maximal au-dessus du pire aliment
  // Un aliment en conflit avec ton traitement (pamplemousse, levure de riz
  // rouge) fait passer tout le repas en "À limiter".
  TREATMENT_ALERT_FORCES_LIMITER: true,
};

/* ---------- 4 bis. Lecture du texte libre ---------- */
export const PARSE = {
  MAX_PORTIONS_PER_ITEM: 5,   // "12 biscuits" compte pour 5 portions au plus
  FUZZY_MIN_LENGTH: 5,        // fautes de frappe tolérées à partir de 5 lettres (1 faute)
  FUZZY_TWO_TYPOS_LENGTH: 9,  // 2 fautes tolérées à partir de 9 lettres
  // Multiplicateurs de taille lus juste avant l'aliment. [INDICATIF]
  SIZE_WORDS: { double: 2, triple: 3, gros: 1.5, grosse: 1.5, grand: 1.5, grande: 1.5, copieux: 1.5, copieuse: 1.5,
    énorme: 2, beaucoup: 1.5, petit: 0.5, petite: 0.5, mini: 0.5, peu: 0.5 },
  // Poids d'une portion de référence (g), pour convertir "300 g de steak".
  // [INDICATIF] ordres de grandeur courants, aliment cuit et prêt à manger.
  REF_PORTION_G: {
    default: 150, plat: 300,
    viande_rouge: 150, volaille: 150, poisson_gras: 150, poisson_maigre: 150, fruits_mer: 150,
    charcuterie: 50, charcuterie_maigre: 50, fromage: 30, beurre_creme: 15, oeufs: 60,
    huile_insaturee: 10, huile_indeterminee: 10, huile_tropicale: 10, matiere_grasse_vegetale: 10,
    fruits_coque: 30, avoine_orge: 40, chocolat_noir: 20, chocolat_lait: 20, patisserie: 70, sucre: 50,
    sauce: 30, condiment: 10, laitier_maigre: 125, pommes_de_terre: 200, friture: 150, plat_industriel: 300,
    cereales_completes: 150, cereales_raffinees: 150, legumes: 150, fruits: 150, legumineuses: 150,
  },
};

/* ---------- 4 ter. Fibres solubles (compteur regroupé) ----------
   Les fibres solubles (bêta-glucanes de l'avoine et de l'orge, fibres des
   légumineuses, psyllium) sont un levier alimentaire reconnu de baisse du
   LDL [ADMIS]. L'objectif hebdomadaire en portions est [INDICATIF].        */
export const SOLUBLE_FIBER = {
  label: 'Fibres solubles (avoine, orge, légumineuses, psyllium)',
  cats: ['avoine_orge', 'legumineuses', 'psyllium'],
  minPerWeek: 10,
};

/* ---------- 4 quinquies. Alcool (verres standard) ----------
   Un verre standard contient environ 10 g d'alcool pur : 10 cl de vin,
   25 cl de bière, 3 cl de spiritueux. [ADMIS comme convention]
   Repère de santé publique en France (Santé publique France, 2017) : pas
   plus de 10 verres standard par semaine, pas plus de 2 par jour, et des
   jours sans alcool. [ADMIS, source à vérifier] Avec des triglycérides
   élevés, ton médecin peut conseiller moins, voire rien.                  */
export const ALCOHOL = {
  REF_CL: { biere: 25, vin: 10, spiritueux: 3 },
  BEERS: ['bière', 'pils', 'pinte', 'cidre', 'blonde', 'brune', 'ambrée', 'panaché'],
  SPIRITS: ['whisky', 'whiskey', 'vodka', 'rhum', 'gin', 'cognac', 'armagnac', 'calvados', 'eau-de-vie', 'pastis', 'ricard',
    'liqueur', 'digestif', 'quetsch', 'grappa', 'limoncello', 'téquila', 'amaretto', 'baileys', 'mirabelle', 'schnaps'],
  CONTAINERS_CL: { bouteille: 75, canette: 33, magnum: 150 },
  DAILY_MAX: 2,               // verres standard par jour au-delà desquels la journée est signalée
  FREE_DAYS_MIN: 3,           // [INDICATIF] jours sans alcool visés par semaine
  MAX_PORTIONS: 10,           // plafond de saisie par mention (une bouteille de vin = 7,5)
};

/* ---------- 4 sexies. Synthèse hebdomadaire ----------
   Affichée d'elle-même le dimanche à partir de FROM_HOUR, pour les 7 jours
   écoulés (du dimanche précédent au samedi). Consultable à tout moment
   depuis l'onglet Semaine.                                                 */
export const SYNTHESIS = {
  WEEKDAY: 0,                 // 0 = dimanche
  FROM_HOUR: 6,
};

/* ---------- 4 quater. Rapport pour le médecin ---------- */
export const REPORT = {
  WEEKS: 4,                   // nombre de semaines couvertes
  // Catégories détaillées dans le rapport, dans cet ordre.
  WATCH: ['viande_rouge', 'charcuterie', 'fromage', 'beurre_creme', 'friture', 'patisserie', 'plat_industriel', 'sucre', 'boisson_sucree', 'alcool'],
  GOALS: ['legumes', 'fruits', 'poisson_gras', 'fruits_coque', 'cereales_completes'],
  // Libellés courts du tableau (lisible sur un écran de téléphone).
  SHORT: {
    viande_rouge: 'Viande rouge', charcuterie: 'Charcuterie', fromage: 'Fromage', beurre_creme: 'Beurre, crème',
    friture: 'Fritures, fast-food', patisserie: 'Pâtisseries, biscuits', plat_industriel: 'Plats préparés gras',
    sucre: 'Sucreries', boisson_sucree: 'Boissons sucrées', alcool: 'Alcool', legumes: 'Légumes', fruits: 'Fruits',
    poisson_gras: 'Poisson gras', fruits_coque: 'Fruits à coque', cereales_completes: 'Céréales complètes',
    sat: 'Total graisses saturées', fiber: 'Fibres solubles',
  },
};

/* ---------- 5. Profil : effets des réglages ---------- */
export const PROFILE_RULES = {
  // Si tu indiques des triglycérides élevés (selon ton bilan), les seuils des
  // catégories marquées tgSensitive (sucres, boissons sucrées, alcool) sont
  // multipliés par ce facteur (arrondi inférieur, minimum 1 si le seuil
  // d'origine est d'au moins 1 : une seule pâtisserie reste "occasionnelle").
  TG_FACTOR: 0.5,             // [INDICATIF]
};

/* ---------- 6. Produits scannés (valeurs pour 100 g) ----------
   Seuils "feux tricolores" de l'agence britannique des aliments (FSA),
   repris ici comme repères pratiques. [ADMIS comme repère d'étiquetage,
   source : FSA, guide front-of-pack, à vérifier sur food.gov.uk]
   Fibres : allégations "source de fibres" (>= 3 g/100 g) et "riche en fibres"
   (>= 6 g/100 g) du règlement (CE) n° 1924/2006 [ADMIS].                      */
export const SCAN = {
  SAT_LOW: 1.5,       // g de graisses saturées / 100 g : faible
  SAT_HIGH: 5,        // g / 100 g : élevé
  SAT_LOW_DRINK: 0.75,// boissons, g / 100 ml
  SAT_HIGH_DRINK: 2.5,
  SUGAR_HIGH: 22.5,   // g de sucres / 100 g : élevé
  SUGAR_HIGH_DRINK: 11.25,
  FIBER_SOURCE: 3,    // g / 100 g
  FIBER_RICH: 6,      // g / 100 g
  // Points de score (même échelle que LEVELS) :
  POINTS: {
    satLow: +1, satHigh: -2, satMid: -0.5,
    fiberSource: +0.5, fiberRich: +1,
    sugarHigh: -1,
    palmOil: -1,               // huile de palme ou de coprah : riche en graisses saturées [ADMIS]
    hydrogenated: -2,          // huile partiellement hydrogénée : source d'acides gras trans [ADMIS]
  },
  API_URL: 'https://world.openfoodfacts.org/api/v2/product/',
  API_FIELDS: 'product_name,product_name_fr,brands,nutriments,categories_tags,ingredients_text_fr,ingredients_text,ingredients_analysis_tags,quantity',
};

/* ---------- 7. Objectifs hebdomadaires "positifs" ----------
   Utilisés par le tableau de la semaine et les suggestions d'habitudes.
   (Définis par catégorie dans foods.js via minPerWeek.)                       */

/* ---------- 8. Traitement ----------
   Laissé vide volontairement : ce code est public. Saisis ton traitement
   dans l'onglet Profil de l'app ; il reste sur ton téléphone et s'affiche
   dans les avertissements. Les alertes d'interaction (pamplemousse, levure
   de riz rouge, stérols) sont définies dans foods.js.                        */
export const TREATMENT = {
  name: '',            // nom affiché si le profil ne précise rien
};

/* ---------- 9. Profil par défaut ----------
   Tout est vide : ce code est public. Tes données se saisissent dans
   l'onglet Profil et restent sur ton téléphone (localStorage).             */
export const DEFAULT_PROFILE = {
  age: '',
  sex: '',
  weightKg: '',
  heightCm: '',
  treatment: TREATMENT.name,
  cholType: '',        // LDL, HDL bas, total, triglycérides... (non précisé)
  ldl: '',             // dernière valeur de LDL (g/L ou mmol/L)
  ldlTarget: '',       // objectif fixé par ton médecin
  tgHigh: false,       // triglycérides élevés selon ton bilan ?
  doctorNotes: '',     // consignes particulières de ton médecin
};
