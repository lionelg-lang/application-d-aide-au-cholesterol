/* =====================================================================
   foods.js : catégories d'aliments et dictionnaire de mots-clés.
   ---------------------------------------------------------------------
   Catégorie :
     withinLimit : niveau tant que la fréquence hebdo est respectée
     overLimit   : niveau si le seuil hebdomadaire est dépassé
     maxPerWeek  : seuil (portions / WINDOW_DAYS jours) ; null = pas de limite
     minPerWeek  : objectif positif (portions / semaine) ; null = aucun
     satRich     : compte dans le budget global "graisses saturées"
     tgSensitive : seuil réduit si triglycérides élevés (voir config.js)
     alert       : message lié au traitement (affiché en rouge, prioritaire)
     treatmentAlert : true = le repas entier passe en "À limiter"
     advice      : conseil à demander au médecin (affiché en encadré)
     why         : explication courte affichée avec le verdict
     swap        : alternative proposée
     reliability : ADMIS / INDICATIF / INCERTAIN (voir config.js)
     mealWeight  : poids dans le verdict du repas (1 par défaut ; 0 = ignoré)
   Une "portion" = une prise ordinaire (une assiette, un verre, une tranche
   de fromage de 30 g environ...). L'app ne pèse rien : hypothèse assumée.
   ===================================================================== */

export const CATEGORIES = {
  /* ----- Favorables ----- */
  legumes: {
    label: 'Légumes', withinLimit: 'excellent', overLimit: 'excellent',
    maxPerWeek: null, minPerWeek: 21, reliability: 'ADMIS',
    why: 'Fibres, peu de graisses saturées : base d\'une alimentation qui fait baisser le LDL.',
    swap: null,
  },
  fruits: {
    label: 'Fruits', withinLimit: 'excellent', overLimit: 'excellent',
    maxPerWeek: null, minPerWeek: 14, reliability: 'ADMIS',
    why: 'Fibres solubles (pectines) et quasi pas de graisses saturées.',
    swap: null,
  },
  legumineuses: {
    label: 'Légumineuses', withinLimit: 'excellent', overLimit: 'excellent',
    maxPerWeek: null, minPerWeek: 3, reliability: 'ADMIS',
    why: 'Riches en fibres solubles et en protéines végétales : elles remplacent avantageusement la viande.',
    swap: null,
  },
  avoine_orge: {
    label: 'Avoine, orge (bêta-glucanes)', withinLimit: 'excellent', overLimit: 'excellent',
    maxPerWeek: null, minPerWeek: 5, reliability: 'ADMIS',
    // Seules l'avoine et l'orge : l'épeautre, le blé ou le seigle n'ont pas
    // cette allégation (ils vont dans "Céréales complètes").
    why: 'Les bêta-glucanes d\'avoine et d\'orge contribuent à réduire le cholestérol sanguin (allégation de santé autorisée dans l\'UE, à partir d\'environ 3 g de bêta-glucanes par jour).',
    swap: null,
  },
  fruits_coque: {
    label: 'Fruits à coque nature', withinLimit: 'excellent', overLimit: 'bon',
    maxPerWeek: 10, minPerWeek: 5, reliability: 'INDICATIF',
    why: 'Graisses insaturées et fibres. Une petite poignée (environ 30 g) suffit : ils sont caloriques.',
    swap: null,
  },
  poisson_gras: {
    label: 'Poisson gras', withinLimit: 'excellent', overLimit: 'bon',
    maxPerWeek: 4, minPerWeek: 1, reliability: 'ADMIS',
    why: 'Oméga-3 et peu de graisses saturées ; remplace utilement la viande rouge. Les recommandations courantes visent 1 à 2 portions de poisson par semaine, dont du poisson gras.',
    swap: null,
  },
  huile_insaturee: {
    label: 'Huiles végétales (olive, colza, noix)', withinLimit: 'excellent', overLimit: 'excellent',
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Remplacer le beurre par ces huiles (graisses insaturées) fait partie des leviers les mieux établis pour baisser le LDL.',
    swap: null,
  },
  huile_indeterminee: {
    label: 'Huile non précisée', withinLimit: 'neutre', overLimit: 'neutre',
    maxPerWeek: null, minPerWeek: null, reliability: 'INDICATIF',
    why: 'Précise laquelle : olive, colza ou noix en assaisonnement ou en cuisson douce, c\'est excellent ; en friture, c\'est à limiter.',
    swap: 'Écris par exemple « huile d\'olive » ou « huile de colza ».',
  },
  matiere_grasse_vegetale: {
    label: 'Margarine végétale (non enrichie)', withinLimit: 'bon', overLimit: 'bon',
    maxPerWeek: null, minPerWeek: null, reliability: 'INDICATIF',
    why: 'Les margarines molles à base d\'huiles végétales contiennent en général bien moins de graisses saturées que le beurre. Vérifie l\'étiquette : évite les "huiles partiellement hydrogénées".',
    swap: null,
  },
  avocat: {
    label: 'Avocat, olives', withinLimit: 'excellent', overLimit: 'bon',
    maxPerWeek: 7, minPerWeek: null, reliability: 'INDICATIF',
    why: 'Graisses mono-insaturées et fibres.',
    swap: null,
  },
  soja: {
    label: 'Soja, tofu', withinLimit: 'excellent', overLimit: 'excellent',
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Protéine végétale qui remplace la viande ; peu de graisses saturées.',
    swap: null,
  },
  sterols: {
    label: 'Produits enrichis en stérols / stanols végétaux', withinLimit: 'bon', overLimit: 'bon',
    maxPerWeek: null, minPerWeek: null, reliability: 'INCERTAIN',
    why: 'Les stérols végétaux réduisent l\'absorption du cholestérol. Si ton traitement contient de l\'ézétimibe, qui agit sur la même étape, le bénéfice supplémentaire est incertain.',
    swap: null,
    advice: 'Parles-en à ton médecin avant d\'en consommer chaque jour : ton traitement agit déjà sur l\'absorption du cholestérol.',
  },
  cereales_completes: {
    label: 'Céréales complètes', withinLimit: 'bon', overLimit: 'bon',
    maxPerWeek: null, minPerWeek: 7, reliability: 'ADMIS',
    why: 'Plus de fibres que les versions raffinées.',
    swap: null,
  },
  volaille: {
    label: 'Volaille sans peau, lapin', withinLimit: 'bon', overLimit: 'neutre',
    maxPerWeek: 5, minPerWeek: null, reliability: 'INDICATIF',
    why: 'Viande maigre si tu retires la peau : bonne alternative à la viande rouge.',
    swap: 'Alterne avec du poisson ou des légumineuses.',
  },
  poisson_maigre: {
    label: 'Poisson maigre', withinLimit: 'bon', overLimit: 'bon',
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Protéines, très peu de graisses saturées.',
    swap: null,
  },
  fruits_mer: {
    label: 'Fruits de mer', withinLimit: 'bon', overLimit: 'neutre',
    maxPerWeek: 3, minPerWeek: null, reliability: 'INCERTAIN',
    why: 'Pauvres en graisses saturées. Certains (crevettes) contiennent du cholestérol alimentaire, dont l\'effet sur le cholestérol sanguin est jugé modeste chez la plupart des gens.',
    swap: null,
  },
  laitier_maigre: {
    label: 'Laitages écrémés ou nature', withinLimit: 'bon', overLimit: 'bon',
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Calcium et protéines avec peu de graisses saturées.',
    swap: null,
  },
  chocolat_noir: {
    label: 'Chocolat noir', withinLimit: 'neutre', overLimit: 'occasionnel',
    maxPerWeek: 4, minPerWeek: null, satRich: false, reliability: 'INCERTAIN',
    why: 'Le beurre de cacao contient surtout de l\'acide stéarique, peu défavorable au LDL selon les études ; reste calorique. Un ou deux carrés.',
    swap: null,
  },
  boisson_neutre: {
    // mealWeight 0 : ne compte pas dans le verdict du repas (voir config.js > MEAL).
    label: 'Eau, thé, café filtre', withinLimit: 'bon', overLimit: 'bon', mealWeight: 0,
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Sans effet défavorable sur le cholestérol (sans sucre ni crème).',
    swap: null,
  },

  /* ----- Neutres ----- */
  cereales_raffinees: {
    label: 'Féculents raffinés', withinLimit: 'neutre', overLimit: 'neutre',
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Peu de fibres. Pas défavorable en soi pour le LDL, mais la version complète est meilleure.',
    swap: 'Version complète (pain, pâtes, riz complets).',
  },
  pommes_de_terre: {
    label: 'Pommes de terre (hors friture)', withinLimit: 'neutre', overLimit: 'neutre',
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Neutre pour le cholestérol si elles ne sont ni frites ni au beurre ou à la crème.',
    swap: null,
  },
  condiment: {
    label: 'Condiments, épices, herbes', withinLimit: 'neutre', overLimit: 'neutre', mealWeight: 0,
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Sans effet notable sur le cholestérol aux quantités habituelles. Attention au sel (sauce soja, cornichons) pour la tension.',
    swap: null,
  },
  sauce: {
    label: 'Sauces froides (mayonnaise, ketchup...)', withinLimit: 'neutre', overLimit: 'occasionnel',
    maxPerWeek: 4, minPerWeek: null, reliability: 'INDICATIF',
    why: 'Mayonnaise : surtout des graisses insaturées mais très calorique. Ketchup et sauces barbecue : sucres ajoutés. À doser.',
    swap: 'Moutarde, yaourt nature aux herbes, filet d\'huile d\'olive et citron.',
  },
  oeufs: {
    label: 'Œufs', withinLimit: 'neutre', overLimit: 'occasionnel',
    maxPerWeek: 4, minPerWeek: null, reliability: 'INCERTAIN',
    why: 'Le jaune contient du cholestérol. L\'effet des œufs sur le LDL est discuté et varie selon les personnes ; seuil prudent, à valider avec ton médecin.',
    swap: 'Omelette avec un seul jaune, ou blancs d\'œufs.',
  },
  cafe_non_filtre: {
    label: 'Café non filtré (piston, turc, bouilli)', withinLimit: 'neutre', overLimit: 'occasionnel',
    maxPerWeek: 7, minPerWeek: null, reliability: 'INCERTAIN',
    why: 'Le café non filtré contient du cafestol, une substance qui augmente le LDL. L\'ampleur dépend de la quantité ; l\'expresso en contient moins que le café bouilli.',
    swap: 'Café filtre (le filtre papier retient le cafestol).',
  },

  /* ----- À modérer : fréquence décisive ----- */
  viande_rouge: {
    // Inclut le porc (classé viande rouge par l'OMS), le gibier et, par
    // approximation, le canard gras (magret, confit) et les abats.
    label: 'Viande rouge', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 2, minPerWeek: null, satRich: true, reliability: 'INDICATIF',
    why: 'Source importante de graisses saturées, qui élèvent le LDL. Une ou deux fois par semaine n\'a pas le même effet qu\'une consommation quotidienne.',
    swap: 'Poisson gras, volaille sans peau ou plat de légumineuses.',
  },
  charcuterie: {
    label: 'Charcuterie', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 1, minPerWeek: null, satRich: true, reliability: 'INDICATIF',
    why: 'Graisses saturées et sel en quantité. Les recommandations de santé publique conseillent d\'en manger le moins possible.',
    swap: 'Blanc de volaille, houmous, sardines.',
  },
  charcuterie_maigre: {
    label: 'Jambon blanc, blanc de volaille', withinLimit: 'neutre', overLimit: 'occasionnel',
    maxPerWeek: 3, minPerWeek: null, reliability: 'INDICATIF',
    why: 'Moins gras que la charcuterie classique, mais reste une viande transformée et salée.',
    swap: 'Restes de volaille cuite maison, œuf, houmous.',
  },
  fromage: {
    label: 'Fromage', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 3, minPerWeek: null, satRich: true, reliability: 'INDICATIF',
    why: 'Riche en graisses saturées. Une portion d\'environ 30 g de temps en temps reste compatible.',
    swap: 'Fromage blanc ou yaourt nature, ou fromage allégé en petite quantité.',
  },
  beurre_creme: {
    label: 'Beurre, crème, lait entier', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 2, minPerWeek: null, satRich: true, reliability: 'ADMIS',
    why: 'Graisses laitières très riches en acides gras saturés.',
    swap: 'Huile d\'olive ou de colza, crème végétale, lait demi-écrémé ou écrémé.',
  },
  huile_tropicale: {
    label: 'Huile de palme, coco, coprah', withinLimit: 'limiter', overLimit: 'limiter',
    maxPerWeek: 0, minPerWeek: null, satRich: true, reliability: 'ADMIS',
    why: 'Graisses végétales très riches en acides gras saturés.',
    swap: 'Huile de colza ou d\'olive.',
  },
  friture: {
    label: 'Fritures, panés, fast-food', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 1, minPerWeek: null, satRich: true, reliability: 'INDICATIF',
    why: 'Graisses de cuisson souvent saturées, parfois des acides gras trans ; beaucoup de calories.',
    swap: 'Cuisson au four ou à la vapeur, frites au four avec un filet d\'huile de colza.',
  },
  patisserie: {
    label: 'Viennoiseries, pâtisseries, biscuits', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 1, minPerWeek: null, satRich: true, tgSensitive: true, reliability: 'INDICATIF',
    why: 'Beurre ou graisses végétales saturées, sucres ajoutés ; parfois des graisses hydrogénées (trans).',
    swap: 'Fruit, yaourt nature, pain complet, poignée de noix.',
  },
  plat_industriel: {
    label: 'Plats préparés gras (pizza, quiche, lasagnes)', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 1, minPerWeek: null, satRich: true, reliability: 'INDICATIF',
    why: 'Souvent riches en fromage, crème ou charcuterie, donc en graisses saturées.',
    swap: 'Version maison avec légumes, peu de fromage, pâte complète.',
  },
  chocolat_lait: {
    label: 'Chocolat au lait, confiseries chocolatées', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 2, minPerWeek: null, satRich: true, tgSensitive: true, reliability: 'INDICATIF',
    why: 'Graisses saturées et sucres ajoutés.',
    swap: 'Deux carrés de chocolat noir, ou un fruit.',
  },
  sucre: {
    label: 'Sucreries, desserts sucrés', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 3, minPerWeek: null, tgSensitive: true, reliability: 'INDICATIF',
    why: 'Peu d\'effet direct sur le LDL, mais les sucres ajoutés favorisent la prise de poids et l\'élévation des triglycérides.',
    swap: 'Fruit frais, yaourt nature avec cannelle.',
  },
  boisson_sucree: {
    label: 'Boissons sucrées, jus de fruits', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 2, minPerWeek: null, tgSensitive: true, reliability: 'INDICATIF',
    why: 'Sucres rapidement absorbés : défavorables aux triglycérides et au poids.',
    swap: 'Eau, eau gazeuse avec citron, thé ou infusion sans sucre.',
  },
  alcool: {
    label: 'Alcool', withinLimit: 'occasionnel', overLimit: 'limiter',
    maxPerWeek: 3, minPerWeek: null, tgSensitive: true, reliability: 'INDICATIF',
    why: 'L\'alcool élève les triglycérides. Il peut augmenter un peu le HDL, mais sans bénéfice cardiovasculaire démontré. Moins c\'est mieux.',
    swap: 'Eau gazeuse, bière ou vin sans alcool.',
  },

  psyllium: {
    label: 'Psyllium (fibre soluble)', withinLimit: 'excellent', overLimit: 'excellent',
    maxPerWeek: null, minPerWeek: null, reliability: 'ADMIS',
    why: 'Fibre soluble dont l\'effet de baisse du LDL est documenté.',
    swap: null,
    advice: 'Le psyllium peut gêner l\'absorption de certains médicaments : demande à ton pharmacien combien de temps espacer sa prise de celle de ton traitement.',
  },
  complement_omega3: {
    label: 'Compléments d\'oméga-3, huile de poisson', withinLimit: 'neutre', overLimit: 'neutre',
    maxPerWeek: null, minPerWeek: null, reliability: 'INCERTAIN', mealWeight: 0,
    why: 'Les compléments d\'oméga-3 baissent surtout les triglycérides ; leur effet sur le LDL est faible ou nul. Le poisson gras reste préférable.',
    swap: null,
    advice: 'À discuter avec ton médecin, surtout à forte dose.',
  },

  /* ----- Alertes traitement (prioritaires) ----- */
  pamplemousse: {
    label: 'Pamplemousse, pomelo', withinLimit: 'limiter', overLimit: 'limiter',
    maxPerWeek: 0, minPerWeek: null, reliability: 'ADMIS',
    why: 'Le pamplemousse inhibe une enzyme (CYP3A4) qui élimine la simvastatine : le taux de médicament dans le sang peut augmenter, avec un risque accru d\'effets indésirables musculaires.',
    swap: 'Orange, clémentine, kiwi.',
    treatmentAlert: true,
    alert: 'TRAITEMENT : si ton traitement contient de la simvastatine, évite le jus de pamplemousse. Vérifie la notice de ton médicament et demande à ton pharmacien.',
  },
  levure_riz_rouge: {
    label: 'Levure de riz rouge (complément)', withinLimit: 'limiter', overLimit: 'limiter',
    maxPerWeek: 0, minPerWeek: null, reliability: 'ADMIS',
    why: 'Contient de la monacoline K, molécule identique à la lovastatine (une statine). Combinée à la simvastatine, elle cumule les effets et les risques.',
    swap: null,
    treatmentAlert: true,
    alert: 'TRAITEMENT : si tu prends une statine, ne prends pas de levure de riz rouge en plus sans l\'accord de ton médecin.',
  },
  millepertuis: {
    label: 'Millepertuis (complément)', withinLimit: 'limiter', overLimit: 'limiter',
    maxPerWeek: 0, minPerWeek: null, reliability: 'ADMIS', mealWeight: 0,
    why: 'Le millepertuis accélère l\'élimination de nombreux médicaments, dont la simvastatine, et peut en réduire l\'efficacité.',
    swap: null,
    treatmentAlert: true,
    alert: 'TRAITEMENT : le millepertuis peut diminuer l\'efficacité de la simvastatine. Demande l\'avis de ton pharmacien avant d\'en prendre.',
  },
};

/* ---------------------------------------------------------------------
   Dictionnaire : mot-clé (en minuscules, accents permis) -> catégorie.
   La recherche prend le mot-clé le plus long en premier : "jus de
   pamplemousse" passe avant "jus", "huile d'olive" avant "olive".
   Singulier ou pluriel : indifférent (normalisation automatique).
   Ajoute librement tes propres mots ici, ou directement depuis l'app
   (bouton "classer" sur un aliment non reconnu).
   --------------------------------------------------------------------- */
const D = {
  legumes: ['légume', 'salade', 'tomate', 'carotte', 'courgette', 'aubergine', 'poivron', 'brocoli', 'chou', 'chou-fleur', 'épinard', 'haricot vert', 'poireau', 'oignon', 'ail', 'champignon', 'concombre', 'radis', 'betterave', 'céleri', 'fenouil', 'asperge', 'artichaut', 'potiron', 'courge', 'potage', 'soupe de légumes', 'ratatouille', 'crudité', 'endive', 'navet', 'petit pois', 'mâche', 'roquette', 'haricot', 'chou de bruxelles', 'blette', 'cresson', 'salsifis', 'panais', 'topinambour', 'butternut', 'maïs', 'gaspacho', 'velouté', 'légumes grillés', 'poêlée de légumes', 'wok de légumes', 'jus de tomate', 'jus de légumes', 'pousse d\'épinard', 'salade verte', 'laitue', 'chicorée', 'pak choï', 'gombo', 'pâtisson', 'soupe', 'minestrone', 'légumes vapeur', 'chou rouge', 'chou blanc', 'chou frisé', 'brocolis vapeur', 'germe de soja', 'tomate cerise', 'macédoine', 'carotte râpée', 'céleri rémoulade'],
  fruits: ['fruit', 'pomme', 'poire', 'banane', 'orange', 'clémentine', 'mandarine', 'kiwi', 'fraise', 'framboise', 'myrtille', 'cerise', 'abricot', 'pêche', 'prune', 'quetsche', 'raisin', 'ananas', 'mangue', 'melon', 'pastèque', 'compote sans sucre', 'figue', 'citron', 'grenade', 'fruits rouges', 'mûre', 'cassis', 'groseille', 'nectarine', 'litchi', 'papaye', 'fruit de la passion', 'kaki', 'datte', 'pruneau', 'abricot sec', 'fruits secs', 'salade de fruits', 'rhubarbe', 'airelle', 'canneberge', 'mirabelle', 'coing', 'pomme au four', 'agrume'],
  legumineuses: ['lentille', 'pois chiche', 'haricot rouge', 'haricot blanc', 'haricot sec', 'fève', 'gaardebounen', 'flageolet', 'pois cassé', 'houmous', 'falafel au four', 'dal', 'haricot noir', 'haricot coco', 'lingot', 'mogette', 'pois', 'lentille corail', 'lentille verte', 'soupe de lentilles', 'haricot azuki', 'haricot mungo'],
  avoine_orge: ['avoine', 'flocon d\'avoine', 'porridge', 'son d\'avoine', 'muesli sans sucre', 'orge', 'boulgour d\'orge', 'muesli', 'galette d\'avoine', 'pain à l\'avoine', 'flocon d\'orge', 'flocon d\'avoine complet', 'porridge d\'avoine', 'orge mondé', 'avoine complète'],
  fruits_coque: ['noix', 'amande', 'noisette', 'pistache', 'noix de cajou', 'cacahuète nature', 'noix du brésil', 'noix de pécan', 'graine de lin', 'graine de chia', 'graine de courge', 'beurre de cacahuète', 'purée d\'amande', 'cacahuète', 'noix de macadamia', 'graine de tournesol', 'graine', 'mélange de noix', 'cerneau', 'noix de cajou nature', 'tahini', 'tahin', 'purée de sésame', 'sésame'],
  poisson_gras: ['saumon', 'maquereau', 'sardine', 'hareng', 'truite', 'anchois', 'thon frais', 'steak de thon', 'flétan', 'saumon fumé', 'rollmops', 'sprat', 'anguille', 'hareng fumé', 'truite fumée', 'pilchard', 'espadon', 'rillettes de sardine', 'rillettes de thon', 'sardine à l\'huile', 'maquereau au vin blanc', 'filet de maquereau', 'hareng mariné'],
  poisson_maigre: ['poisson', 'cabillaud', 'colin', 'merlu', 'lieu', 'sole', 'dorade', 'bar', 'loup', 'églefin', 'thon en boîte', 'thon au naturel', 'thon', 'sandre', 'perche', 'brochet', 'lotte', 'merlan', 'limande', 'turbot', 'raie', 'rouget', 'tilapia', 'panga', 'morue', 'bacalhau', 'haddock', 'surimi', 'carrelet', 'saint-pierre', 'julienne', 'filet de poisson', 'brandade', 'poisson blanc', 'poisson grillé', 'poisson vapeur', 'thon à l\'huile'],
  fruits_mer: ['crevette', 'moule', 'huître', 'calamar', 'seiche', 'poulpe', 'coquille saint-jacques', 'saint-jacques', 'crabe', 'homard', 'langoustine', 'scampi', 'bulot', 'bigorneau', 'palourde', 'coque', 'gambas', 'crevette grise', 'tourteau', 'écrevisse', 'fruits de mer', 'plateau de fruits de mer', 'escargot'],
  huile_insaturee: ['huile d\'olive', 'huile de colza', 'huile de noix', 'huile de lin', 'huile de tournesol', 'vinaigrette maison', 'vinaigrette', 'pesto', 'huile d\'arachide', 'huile de sésame'],
  huile_indeterminee: ['huile'],
  matiere_grasse_vegetale: ['margarine', 'matière grasse végétale', 'beurre végétal', 'margarine allégée'],
  avocat: ['avocat', 'guacamole', 'olive', 'tapenade'],
  soja: ['tofu', 'soja', 'tempeh', 'edamame', 'boisson au soja', 'lait de soja', 'yaourt au soja', 'tofu soyeux', 'protéine de soja', 'steak de soja', 'seitan', 'steak végétal', 'galette végétale', 'boulette végétale', 'haché végétal', 'miso', 'flocon de soja'],
  sterols: ['stérol', 'stanol', 'margarine enrichie', 'pro-activ', 'proactiv', 'benecol'],
  cereales_completes: ['pain complet', 'pain aux céréales', 'pain de seigle', 'pain noir', 'riz complet', 'pâtes complètes', 'quinoa', 'sarrasin', 'boulgour', 'épeautre', 'pain intégral', 'céréales complètes', 'millet', 'pain multicéréale', 'pain au levain complet', 'galette de sarrasin', 'riz sauvage', 'pop-corn', 'châtaigne', 'marron', 'pain suédois', 'polenta complète', 'pâtes au blé complet', 'farine complète', 'pain d\'épeautre', 'riz noir', 'orge perlé complet', 'flocons de quinoa', 'flocon', 'flocon d\'épeautre', 'flocon de blé', 'flocon de blé complet', 'flocon de seigle', 'flocon de millet', 'flocon de céréales', 'seigle', 'porridge d\'épeautre', 'porridge de sarrasin', 'porridge de quinoa', 'muesli d\'épeautre', 'kamut', 'blé khorasan', 'amarante', 'teff', 'sorgho', 'fonio', 'multicéréale', '5 céréales', '3 céréales', 'riz rouge de camargue', 'galette', 'froment'],
  volaille: ['poulet', 'dinde', 'volaille', 'pintade', 'blanc de poulet', 'escalope de dinde', 'filet de poulet', 'lapin', 'escalope', 'cuisse de poulet', 'aiguillette de poulet', 'poulet rôti', 'poulet grillé', 'caille', 'frango', 'coquelet', 'chapon', 'poule', 'viande blanche', 'dinde aux marrons', 'émincé de poulet', 'brochette de poulet', 'poulet tandoori', 'poulet basquaise', 'poulet curry', 'poulet au curry', 'grenouille', 'cuisse de grenouille'],
  laitier_maigre: ['yaourt nature', 'yaourt', 'fromage blanc', 'skyr', 'lait écrémé', 'lait demi-écrémé', 'faisselle', 'yaourt 0%', 'kéfir', 'lait', 'fromage blanc 0%', 'cottage cheese', 'petit-suisse', 'lait fermenté', 'boisson à l\'avoine', 'lait d\'avoine', 'boisson aux amandes', 'lait d\'amande', 'boisson végétale', 'yaourt grec 0%', 'quark', 'yaourt brassé', 'café au lait', 'cappuccino', 'latte', 'café crème', 'lait ribot', 'babeurre'],
  chocolat_noir: ['chocolat noir', 'cacao', 'chocolat noir 70%', 'chocolat 85%'],
  boisson_neutre: ['eau', 'thé', 'tisane', 'infusion', 'café filtre', 'café', 'expresso', 'espresso', 'eau gazeuse', 'eau plate', 'eau pétillante', 'kombucha', 'bière sans alcool', 'vin sans alcool', 'café noir', 'café allongé', 'ristretto', 'thé vert', 'rooibos', 'maté', 'soda zéro', 'coca zéro', 'boisson light', 'eau minérale'],

  cereales_raffinees: ['pain', 'baguette', 'pain blanc', 'pâte', 'spaghetti', 'riz', 'semoule', 'couscous', 'tagliatelle', 'gnocchi', 'nouille', 'biscotte', 'céréales du petit déjeuner', 'cornflakes', 'wrap', 'tortilla', 'sandwich', 'pain de mie', 'pain grillé', 'toast', 'tartine', 'bretzel', 'brezel', 'bagel', 'naan', 'pain pita', 'pita', 'focaccia', 'ciabatta', 'riz blanc', 'riz basmati', 'penne', 'fusilli', 'macaroni', 'ravioli', 'tortellini', 'vermicelle', 'polenta', 'blé', 'céréales', 'cracotte', 'galette de riz', 'nouilles chinoises', 'nouilles de riz', 'udon', 'ramen', 'crackers', 'farine', 'pain de campagne', 'petit pain', 'pistolet', 'risotto nature', 'pâtes au pesto', 'flocon de maïs'],
  pommes_de_terre: ['pomme de terre', 'patate', 'purée', 'gromper', 'pomme vapeur', 'patate douce', 'pdt', 'pomme de terre au four', 'pomme de terre à l\'eau', 'potatoes au four', 'purée de pommes de terre', 'gromperen', 'pomme de terre en robe des champs', 'pommes de terre rissolées au four', 'pomme duchesse', 'pomme de terre vapeur', 'pommes vapeur'],
  condiment: ['moutarde', 'cornichon', 'câpre', 'épice', 'herbe', 'fines herbes', 'persil', 'ciboulette', 'basilic', 'coriandre', 'curcuma', 'cumin', 'paprika', 'piment', 'harissa', 'vinaigre', 'vinaigre balsamique', 'sel', 'poivre', 'sauce soja', 'citron pressé', 'gingembre', 'cannelle', 'levure', 'bouillon', 'cube de bouillon', 'wasabi', 'tabasco', 'sauce piquante', 'sauce tomate', 'coulis de tomate', 'concentré de tomate', 'sauce worcestershire', 'ail en poudre', 'échalote', 'pickles'],
  sauce: ['mayonnaise', 'mayo', 'ketchup', 'sauce barbecue', 'sauce bbq', 'sauce samouraï', 'sauce andalouse', 'sauce cocktail', 'sauce tartare', 'aïoli', 'sauce burger', 'sauce blanche', 'sauce kebab', 'sauce algérienne', 'sauce aigre-douce', 'sauce teriyaki', 'sauce césar', 'sauce caesar'],
  oeufs: ['œuf', 'oeuf', 'omelette', 'œuf dur', 'oeuf dur', 'œuf au plat', 'quiche sans lardons', 'œuf brouillé', 'oeuf brouillé', 'œuf à la coque', 'oeuf à la coque', 'œuf poché', 'oeuf poché', 'œuf mollet', 'oeuf mollet', 'blanc d\'œuf', 'jaune d\'œuf', 'œuf cocotte'],
  cafe_non_filtre: ['café piston', 'café turc', 'café bouilli', 'cafetière à piston', 'french press', 'café à la turque', 'cafetière italienne', 'moka'],

  viande_rouge: ['bœuf', 'boeuf', 'steak', 'entrecôte', 'côte de bœuf', 'bavette', 'rumsteck', 'viande rouge', 'viande hachée', 'steak haché', 'agneau', 'mouton', 'veau', 'porc', 'côte de porc', 'rôti de porc', 'filet mignon', 'cheval', 'gibier', 'chevreuil', 'sanglier', 'bolognaise', 'tartare', 'carpaccio', 'goulasch', 'côtelette', 'jarret', 'rôti de bœuf', 'rosbif', 'roast-beef', 'joue de bœuf', 'onglet', 'faux-filet', 'paleron', 'basse côte', 'tournedos', 'châteaubriand', 'côte de veau', 'escalope de veau', 'gigot', 'souris d\'agneau', 'travers de porc', 'échine', 'filet de porc', 'spare ribs', 'boulette', 'boulette de viande', 'boulet', 'boulets liégeois', 'carbonade', 'carbonnade', 'magret', 'magret de canard', 'canard', 'confit de canard', 'cuisse de canard', 'abats', 'foie', 'foie de veau', 'rognon', 'tripes', 'langue de bœuf', 'huesenziwwi', 'civet', 'lièvre', 'biche', 'cerf', 'bifana', 'viande', 'émincé de bœuf', 'bœuf haché', 'chair à saucisse', 'fondue bourguignonne', 'blanquette', 'rôti de veau', 'sauté de veau', 'navarin', 'couscous agneau', 'steak tartare'],
  charcuterie: ['charcuterie', 'saucisson', 'salami', 'chorizo', 'pâté', 'terrine', 'rillette', 'lardon', 'bacon', 'saucisse', 'merguez', 'chipolata', 'boudin', 'andouillette', 'jambon cru', 'jambon fumé', 'mortadelle', 'knack', 'judd', 'mettwurscht', 'lard', 'foie gras', 'rillons', 'grattons', 'jambon de parme', 'jambon serrano', 'prosciutto', 'coppa', 'pancetta', 'saucisse de strasbourg', 'saucisse de francfort', 'saucisse de toulouse', 'saucisse de volaille', 'cervelas', 'pâté en croûte', 'chouriço', 'presunto', 'fierkelsjhelli', 'wäinzoossiss', 'grillwurscht', 'bierwurscht', 'lyoner', 'leberwurst', 'jambonneau', 'andouille', 'museau', 'tête de veau', 'salaison', 'saucisse sèche', 'jambon sec'],
  charcuterie_maigre: ['jambon blanc', 'jambon', 'blanc de dinde', 'filet de dinde fumé', 'bacon de dinde', 'jambon cuit', 'jambon de dinde', 'jambon de poulet', 'bresaola', 'viande des grisons', 'filet de bacon'],
  fromage: ['fromage', 'camembert', 'brie', 'comté', 'gruyère', 'emmental', 'roquefort', 'chèvre', 'mozzarella', 'parmesan', 'cheddar', 'gouda', 'reblochon', 'feta', 'mascarpone', 'burrata', 'munster', 'maroilles', 'mont d\'or', 'tomme', 'cantal', 'saint-nectaire', 'beaufort', 'morbier', 'vacherin', 'bleu d\'auvergne', 'fromage bleu', 'gorgonzola', 'manchego', 'halloumi', 'fromage râpé', 'fromage fondu', 'fromage frais', 'ricotta', 'pecorino', 'edam', 'maasdam', 'leerdammer', 'abondance', 'ossau-iraty', 'saint-marcellin', 'coulommiers', 'pont-l\'évêque', 'livarot', 'époisses', 'fromage à raclette', 'cancoillotte', 'chaource', 'fromage de chèvre', 'bûche de chèvre', 'crottin', 'boulette d\'avesnes', 'herve', 'fromage allégé', 'parmigiano', 'grana padano', 'stilton', 'fourme d\'ambert', 'fromage à pâte dure', 'fromage à pâte molle'],
  beurre_creme: ['beurre', 'crème', 'crème fraîche', 'à la crème', 'au beurre', 'lait entier', 'sauce béarnaise', 'béchamel', 'chantilly', 'sauce hollandaise', 'beurre blanc', 'ghee', 'beurre salé', 'beurre doux', 'crème liquide', 'crème entière', 'crème épaisse', 'crème aigre', 'sauce au poivre', 'sauce au roquefort', 'sauce crème', 'sauce aux champignons', 'yaourt grec', 'yaourt entier', 'panna cotta', 'crème anglaise', 'sauce normande', 'sauce à la crème', 'beurre persillé', 'beurre d\'escargot', 'gratin dauphinois'],
  huile_tropicale: ['huile de palme', 'huile de coco', 'graisse de coco', 'huile de coprah', 'lait de coco', 'saindoux', 'graisse de bœuf', 'blanc de bœuf', 'végétaline', 'beurre de cacao', 'graisse végétale', 'huile de palmiste', 'crème de coco', 'noix de coco', 'coco râpée', 'coco'],
  friture: ['frite', 'friture', 'frit', 'pané', 'panure', 'beignet', 'chips', 'tempura', 'huile de friture', 'bain de friture', 'croquette', 'samoussa', 'fast-food', 'mcdo', 'pomme frite', 'frites maison', 'potatoes', 'pomme dauphine', 'onion rings', 'aile de poulet frite', 'churros', 'accras', 'arancini', 'rösti', 'galette de pomme de terre', 'fricadelle', 'frikandel', 'grompekichelcher', 'pomme sautée', 'pommes sautées', 'pomme de terre sautée', 'pomme allumette', 'pomme noisette', 'pomme paillasson'],
  patisserie: ['croissant', 'pain au chocolat', 'viennoiserie', 'brioche', 'pâtisserie', 'gâteau', 'tarte', 'éclair', 'mille-feuille', 'biscuit', 'cookie', 'gaufre', 'crêpe', 'donut', 'muffin', 'madeleine', 'cake', 'pâte feuilletée', 'chausson aux pommes', 'pain aux raisins', 'kouign-amann', 'financier', 'macaron', 'brownie', 'flan pâtissier', 'baba au rhum', 'religieuse', 'paris-brest', 'galette des rois', 'bûche', 'bûche de noël', 'stollen', 'spéculoos', 'speculoos', 'pancake', 'chouquette', 'palmier', 'sablé', 'petit-beurre', 'biscuit sec', 'barre de céréales', 'pâte brisée', 'pâte sablée', 'tarte aux pommes', 'tarte au citron', 'tarte aux fruits', 'clafoutis', 'far breton', 'cannelé', 'pastel de nata', 'cramique', 'craquelin', 'gaufre de liège', 'gaufre de bruxelles', 'tarte au riz', 'pain au lait', 'boxemännchen', 'krapfen', 'apfelstrudel', 'strudel', 'forêt-noire', 'fraisier', 'opéra', 'mille feuille', 'cheesecake', 'brioche tressée', 'kugelhopf', 'kougelhopf'],
  plat_industriel: ['pizza', 'quiche', 'plat préparé', 'feuilleté', 'pizza margherita', 'pizza reine', 'feuilleté au fromage', 'friand', 'tourte', 'empanada', 'plat cuisiné', 'plat surgelé', 'nouilles instantanées', 'quiche aux légumes'],
  chocolat_lait: ['chocolat au lait', 'chocolat blanc', 'barre chocolatée', 'chocolat', 'praline', 'nutella', 'pâte à tartiner', 'chocolat praliné', 'rocher', 'œuf en chocolat', 'chocolat noisette', 'truffe en chocolat', 'mendiant', 'chocolat chaud'],
  sucre: ['bonbon', 'dessert', 'glace', 'sorbet', 'crème dessert', 'confiture', 'miel', 'sucre', 'mousse au chocolat', 'tiramisu', 'flan', 'compote', 'crème glacée', 'esquimau', 'cornet de glace', 'riz au lait', 'semoule au lait', 'crème brûlée', 'île flottante', 'gelée', 'pâte de fruits', 'nougat', 'caramel', 'guimauve', 'marshmallow', 'sirop d\'érable', 'sirop d\'agave', 'pain d\'épices', 'granola', 'céréales chocolatées', 'céréales sucrées', 'céréales au miel', 'yaourt aux fruits', 'yaourt sucré', 'dessert lacté', 'liégeois', 'compote sucrée', 'fruits au sirop', 'confiserie', 'pâte d\'amande', 'massepain', 'calisson', 'meringue', 'chewing-gum', 'pâtes de fruits', 'marmelade', 'gelée de fruits'],
  boisson_sucree: ['soda', 'coca', 'limonade', 'jus de fruit', 'jus d\'orange', 'jus d\'agrumes', 'jus de pomme', 'jus', 'sirop', 'ice tea', 'boisson énergisante', 'smoothie', 'jus d\'orange pressé', 'nectar', 'jus multifruit', 'thé glacé', 'boisson sucrée', 'orangeade', 'tonic', 'ginger ale', 'diabolo', 'sirop à l\'eau', 'milkshake', 'frappuccino', 'boisson aromatisée', 'jus de raisin', 'jus d\'ananas', 'jus de mangue', 'jus de pomme pressé'],
  alcool: ['vin', 'bière', 'apéritif', 'champagne', 'crémant', 'whisky', 'vodka', 'rhum', 'gin', 'cocktail', 'pastis', 'digestif', 'riesling', 'pinot', 'alcool', 'cidre', 'quetsch', 'eau-de-vie', 'spritz', 'vin rouge', 'vin blanc', 'vin rosé', 'bière blonde', 'bière brune', 'bière ambrée', 'pils', 'kir', 'porto', 'martini', 'ricard', 'sangria', 'mojito', 'cognac', 'armagnac', 'calvados', 'limoncello', 'grappa', 'liqueur', 'vin chaud', 'glühwein', 'mousseux', 'prosecco', 'cava', 'auxerrois', 'elbling', 'rivaner', 'gewurztraminer', 'pinot gris', 'pinot noir', 'chardonnay', 'saké', 'hydromel', 'whiskey', 'téquila', 'amaretto', 'baileys', 'panaché', 'schnaps', 'verre de vin', 'coupe de champagne', 'bière pression'],

  pamplemousse: ['pamplemousse', 'jus de pamplemousse', 'pomelo', 'orange amère', 'bigarade', 'marmelade d\'orange amère', 'marmelade de pamplemousse', 'pamplemousse rose'],
  psyllium: ['psyllium', 'son de psyllium', 'tégument de psyllium', 'ispaghul', 'ispaghula'],
  complement_omega3: ['oméga 3', 'oméga-3', 'omega 3', 'omega-3', 'gélule d\'oméga 3', 'capsule d\'oméga 3', 'huile de poisson', 'huile de krill', 'huile de foie de morue'],
  millepertuis: ['millepertuis', 'hypericum', 'st john\'s wort'],
  levure_riz_rouge: ['levure de riz rouge', 'riz rouge fermenté', 'monacoline', 'levure riz rouge', 'levure rouge de riz', 'levure rouge', 'extrait de levure de riz rouge', 'red yeast rice', 'monascus'],
};

/* ---------------------------------------------------------------------
   Qualificatifs : précisent le degré de transformation d'un aliment
   ("flocons d'avoine instantanés", "céréales soufflées", "muesli
   croustillant"). Ils s'appliquent aux aliments du même segment dont la
   catégorie figure dans appliesTo.
     words       : mots ou expressions déclencheurs
     blockedBy   : expressions qui annulent le qualificatif ("sans sucre")
     recat       : change de catégorie (ex. raffiné -> complet)
     downgrade   : nombre de crans retirés au verdict
     note        : explication affichée
     reliability : fiabilité de la règle (voir config.js)
   --------------------------------------------------------------------- */
const CEREALES = ['avoine_orge', 'cereales_completes', 'cereales_raffinees'];
export const MODIFIERS = {
  complet: {
    words: ['complet', 'complète', 'intégral', 'intégrale', 'au blé complet'],
    recat: { cereales_raffinees: 'cereales_completes' },
    note: 'Version complète : plus de fibres que la version raffinée.',
    reliability: 'ADMIS',
  },
  gros: {
    words: ['gros flocons', 'gros flocon', 'flocons entiers', 'flocons épais', 'épais', 'épaisse'],
    appliesTo: CEREALES, downgrade: 0,
    note: 'Gros flocons : les moins transformés, ils gardent leurs fibres et rassasient mieux. Bon choix.',
    reliability: 'ADMIS',
  },
  fins: {
    words: ['petits flocons', 'petit flocon', 'flocons fins', 'fin', 'fine'],
    appliesTo: CEREALES, downgrade: 0,
    note: 'Flocons fins : mêmes fibres que les gros, cuisson plus rapide et index glycémique un peu plus élevé.',
    reliability: 'ADMIS',
  },
  instantane: {
    words: ['instantané', 'instantanée', 'précuit', 'précuite', 'express', 'cuisson rapide', 'minute', 'en sachet'],
    appliesTo: CEREALES, downgrade: 1,
    note: 'Flocons instantanés ou précuits : plus transformés. Ils gardent leurs fibres, mais la transformation élève l\'index glycémique et pourrait réduire l\'effet des bêta-glucanes sur le cholestérol (données discutées). Préfère les gros flocons.',
    reliability: 'INCERTAIN',
  },
  souffle: {
    words: ['soufflé', 'soufflée', 'puffed'],
    appliesTo: CEREALES, downgrade: 1,
    note: 'Céréales soufflées : très transformées, index glycémique élevé, peu rassasiantes.',
    reliability: 'ADMIS',
  },
  croustillant: {
    words: ['croustillant', 'croustillante', 'crunchy', 'toasté', 'toastée', 'torréfié', 'torréfiée', 'craquant', 'craquante'],
    appliesTo: CEREALES, downgrade: 1,
    note: 'Version croustillante (granola, crunchy) : souvent cuite avec du sucre et des matières grasses, parfois de l\'huile de palme ou de coco. Scanne l\'étiquette pour un verdict précis.',
    reliability: 'INDICATIF',
  },
  sucre: {
    words: ['sucré', 'sucrée', 'aromatisé', 'aromatisée', 'caramélisé', 'caramélisée', 'enrobé', 'enrobée', 'fourré', 'fourrée', 'glacé au sucre'],
    blockedBy: ['sans sucre', 'sans sucres ajoutés', 'non sucré', 'non sucrée'],
    appliesTo: [...CEREALES, 'laitier_maigre', 'boisson_neutre'], downgrade: 1,
    note: 'Version sucrée ou aromatisée : sucres ajoutés, défavorables aux triglycérides et au poids.',
    reliability: 'ADMIS',
  },
};

/* ---------------------------------------------------------------------
   Aliments "support" : pain, pâtes, galette, gâteau...
   La règle porte sur le premier mot de l'aliment reconnu ("pain complet"
   est un support "pain").
     de      : "support de X" = fait avec X.
               'flour' : si X est une farine (catégorie de FLOUR_CATS), un seul
                         aliment, dans la catégorie de X ("pain de sarrasin" =
                         céréale complète) ; sinon seul X compte ("pain de
                         viande" = viande).
               'drop'  : X est un ingrédient, seul le support compte
                         ("gâteau de riz").
     aux     : "support au / aux / à la X" = garni de X.
               'drop'  : la garniture ne compte pas à part ("pain aux noix",
                         "gâteau aux carottes").
               'keep'  : la garniture est une vraie portion ("pâtes au saumon").
   Un aliment en interaction avec le traitement n'est jamais retiré.
   --------------------------------------------------------------------- */
export const CARRIERS = {
  pain: { de: 'flour', aux: 'drop' },
  biscotte: { de: 'flour', aux: 'drop' },
  cracker: { de: 'flour', aux: 'drop' },
  pâte: { de: 'flour', aux: 'keep' },
  nouille: { de: 'flour', aux: 'keep' },
  galette: { de: 'flour', aux: 'keep' },
  crêpe: { de: 'flour', aux: 'keep' },
  wrap: { de: 'flour', aux: 'keep' },
  tortilla: { de: 'flour', aux: 'keep' },
  gâteau: { de: 'drop', aux: 'drop' },
  tarte: { de: 'drop', aux: 'drop' },
  biscuit: { de: 'drop', aux: 'drop' },
  cake: { de: 'drop', aux: 'drop' },
  muffin: { de: 'drop', aux: 'drop' },
  brioche: { de: 'drop', aux: 'drop' },
  gaufre: { de: 'drop', aux: 'drop' },
  cookie: { de: 'drop', aux: 'drop' },
  madeleine: { de: 'drop', aux: 'drop' },
  financier: { de: 'drop', aux: 'drop' },
};
export const FLOUR_CATS = ['cereales_completes', 'cereales_raffinees', 'avoine_orge', 'legumineuses', 'soja'];
// Farines dont la catégorie diffère de l'aliment lui-même (le maïs légume
// devient une farine raffinée dans "pain de maïs").
export const FLOUR_OVERRIDE = { maïs: 'cereales_raffinees', blé: 'cereales_raffinees', froment: 'cereales_raffinees' };

/* ---------------------------------------------------------------------
   Plats composés : un nom de plat -> plusieurs aliments évalués.
   Chaque composant est 'catégorie' (1 portion) ou ['catégorie', portions].
   Ce sont des compositions TYPIQUES : la recette réelle peut différer.
   Si un plat est prioritaire sur un mot simple (ex. "raclette"), c'est
   parce que le nom le plus long l'emporte ; à longueur égale, le plat gagne.
   --------------------------------------------------------------------- */
export const DISHES = [
  ['pinte', [['alcool', 2]]],
  ['pinte de bière', [['alcool', 2]]],
  ['taboulé', ['cereales_raffinees', 'legumes', ['huile_insaturee', 0.5]]],
  ['tarte flambée', ['cereales_raffinees', 'beurre_creme', 'charcuterie']],
  ['flammekueche', ['cereales_raffinees', 'beurre_creme', 'charcuterie']],
  ['salade piémontaise', ['pommes_de_terre', 'sauce', ['charcuterie_maigre', 0.5], ['oeufs', 0.5]]],
  ['poisson pané', ['poisson_maigre', 'friture']],
  ['escalope panée', ['volaille', 'friture']],
  ['escalope viennoise', ['viande_rouge', 'friture']],
  ['escalope milanaise', ['viande_rouge', 'friture']],
  ['cordon bleu', ['volaille', 'friture', ['fromage', 0.5], ['charcuterie_maigre', 0.5]]],
  ['calamar frit', ['fruits_mer', 'friture']],
  ['beignet de calamar', ['fruits_mer', 'friture']],
  ['poulet frit', ['volaille', 'friture']],
  ['wings', ['volaille', 'friture']],
  ['tenders', ['volaille', 'friture']],
  ['nugget', ['volaille', 'friture']],
  ['pastel de bacalhau', ['poisson_maigre', 'friture']],
  ['soupe miso', ['legumes', ['soja', 0.5]]],
  ['croque-monsieur', ['cereales_raffinees', 'charcuterie_maigre', 'fromage']],
  ['croque-madame', ['cereales_raffinees', 'charcuterie_maigre', 'fromage', 'oeufs']],
  ['quiche lorraine', ['plat_industriel', 'charcuterie']],
  ['tartiflette', ['pommes_de_terre', 'fromage', 'charcuterie', ['beurre_creme', 0.5]]],
  ['raclette', ['pommes_de_terre', ['fromage', 2], 'charcuterie']],
  ['fondue savoyarde', [['fromage', 2], 'cereales_raffinees', ['alcool', 0.5]]],
  ['fondue au fromage', [['fromage', 2], 'cereales_raffinees']],
  ['fondue', [['fromage', 2], 'cereales_raffinees']],
  ['choucroute', ['legumes', 'charcuterie', 'pommes_de_terre']],
  ['choucroute garnie', ['legumes', ['charcuterie', 2], 'pommes_de_terre']],
  ['cassoulet', ['legumineuses', 'charcuterie', 'viande_rouge']],
  ['blanquette de veau', ['viande_rouge', 'beurre_creme', 'cereales_raffinees']],
  ['bœuf bourguignon', ['viande_rouge', 'legumes']],
  ['bourguignon', ['viande_rouge', 'legumes']],
  ['pot-au-feu', ['viande_rouge', 'legumes', 'pommes_de_terre']],
  ['hachis parmentier', ['viande_rouge', 'pommes_de_terre', ['fromage', 0.5]]],
  ['parmentier de canard', ['viande_rouge', 'pommes_de_terre']],
  ['salade niçoise', ['legumes', 'poisson_maigre', 'oeufs', 'huile_insaturee']],
  ['salade césar', ['legumes', 'volaille', ['fromage', 0.5], 'sauce']],
  ['salade caesar', ['legumes', 'volaille', ['fromage', 0.5], 'sauce']],
  ['salade de chèvre chaud', ['legumes', 'fromage', 'cereales_raffinees']],
  ['salade composée', ['legumes']],
  ['soupe à l\'oignon', ['legumes', 'fromage', 'cereales_raffinees']],
  ['coq au vin', ['volaille', ['charcuterie', 0.5], 'legumes']],
  ['bouillabaisse', ['poisson_maigre', 'legumes', ['sauce', 0.5]]],
  ['moules marinières', ['fruits_mer']],
  ['moules frites', ['fruits_mer', 'friture']],
  ['fish and chips', ['poisson_maigre', 'friture']],
  ['steak frites', ['viande_rouge', 'friture']],
  ['endives au jambon', ['legumes', 'charcuterie_maigre', 'beurre_creme', ['fromage', 0.5]]],
  ['chicons au gratin', ['legumes', 'charcuterie_maigre', 'beurre_creme', ['fromage', 0.5]]],
  ['gratin de pâtes', ['cereales_raffinees', 'fromage', ['beurre_creme', 0.5]]],
  ['gratin de légumes', ['legumes', ['fromage', 0.5], ['beurre_creme', 0.5]]],
  ['gratin de chou-fleur', ['legumes', ['fromage', 0.5], ['beurre_creme', 0.5]]],
  ['vol-au-vent', ['volaille', 'beurre_creme', 'patisserie']],
  ['bouchée à la reine', ['volaille', 'beurre_creme', 'patisserie']],
  ['paschtéit', ['volaille', 'beurre_creme', 'patisserie']],
  ['waterzooi', ['volaille', 'beurre_creme', 'legumes']],
  ['stoemp', ['pommes_de_terre', 'legumes', ['beurre_creme', 0.5]]],
  ['mitraillette', ['cereales_raffinees', 'friture', 'viande_rouge', 'sauce']],
  ['galette complète', ['cereales_completes', 'charcuterie_maigre', 'fromage', 'oeufs']],
  ['jambon-beurre', ['cereales_raffinees', 'charcuterie_maigre', ['beurre_creme', 0.5]]],
  ['club sandwich', ['cereales_raffinees', 'volaille', 'oeufs', 'sauce']],
  ['hot dog', ['charcuterie', 'cereales_raffinees', ['sauce', 0.5]]],
  ['cheeseburger', ['viande_rouge', 'fromage', 'cereales_raffinees']],
  ['hamburger', ['viande_rouge', 'cereales_raffinees', ['sauce', 0.5]]],
  ['burger', ['viande_rouge', 'cereales_raffinees', ['sauce', 0.5]]],
  ['kebab', ['viande_rouge', 'cereales_raffinees', 'sauce']],
  ['french tacos', ['viande_rouge', 'fromage', 'friture', 'cereales_raffinees']],
  ['tacos', ['viande_rouge', 'cereales_raffinees', ['fromage', 0.5]]],
  ['pain perdu', ['cereales_raffinees', 'oeufs', 'sucre', ['beurre_creme', 0.5]]],
  ['pizza quatre fromages', ['plat_industriel', 'fromage']],
  ['pizza 4 fromages', ['plat_industriel', 'fromage']],
  ['pizza chorizo', ['plat_industriel', 'charcuterie']],
  ['pizza jambon', ['plat_industriel', 'charcuterie_maigre']],
  ['lasagne', ['viande_rouge', 'fromage', 'cereales_raffinees', ['beurre_creme', 0.5]]],
  ['lasagnes végétariennes', ['legumes', 'fromage', 'cereales_raffinees']],
  ['spaghetti bolognaise', ['cereales_raffinees', 'viande_rouge']],
  ['carbonara', ['charcuterie', 'beurre_creme', ['oeufs', 0.5]]],
  ['risotto', ['cereales_raffinees', ['beurre_creme', 0.5], ['fromage', 0.5]]],
  ['osso buco', ['viande_rouge', 'legumes']],
  ['vitello tonnato', ['viande_rouge', 'poisson_maigre', 'sauce']],
  ['antipasti', ['charcuterie', 'legumes', ['fromage', 0.5]]],
  ['moussaka', ['viande_rouge', 'legumes', 'beurre_creme']],
  ['paella', ['cereales_raffinees', 'fruits_mer', 'volaille', ['charcuterie', 0.5]]],
  ['tortilla espagnole', ['oeufs', 'pommes_de_terre', 'huile_insaturee']],
  ['bacalhau à brás', ['poisson_maigre', 'oeufs', 'friture']],
  ['caldo verde', ['legumes', 'pommes_de_terre', ['charcuterie', 0.5]]],
  ['francesinha', ['cereales_raffinees', 'viande_rouge', 'charcuterie', 'fromage']],
  ['feijoada', ['legumineuses', 'charcuterie', 'viande_rouge']],
  ['frango piri-piri', ['volaille']],
  ['couscous royal', ['cereales_raffinees', 'legumes', 'legumineuses', 'volaille', 'charcuterie']],
  ['couscous merguez', ['cereales_raffinees', 'legumes', 'charcuterie']],
  ['couscous au poulet', ['cereales_raffinees', 'legumes', 'volaille']],
  ['couscous aux légumes', ['cereales_raffinees', 'legumes', 'legumineuses']],
  ['tajine de poulet', ['volaille', 'legumes']],
  ['tajine d\'agneau', ['viande_rouge', 'legumes']],
  ['chili con carne', ['viande_rouge', 'legumineuses', 'legumes']],
  ['chili sin carne', ['legumineuses', 'legumes']],
  ['curry de poulet', ['volaille', 'legumes']],
  ['curry au lait de coco', ['legumes', 'huile_tropicale']],
  ['curry de légumes', ['legumes', 'legumineuses']],
  ['poulet tikka masala', ['volaille', 'beurre_creme']],
  ['poulet au beurre', ['volaille', 'beurre_creme']],
  ['butter chicken', ['volaille', 'beurre_creme']],
  ['sushi', ['poisson_gras', 'cereales_raffinees']],
  ['maki', ['poisson_gras', 'cereales_raffinees']],
  ['california roll', ['poisson_gras', 'cereales_raffinees', 'avocat', ['sauce', 0.5]]],
  ['sashimi', ['poisson_gras']],
  ['poke bowl', ['poisson_gras', 'cereales_raffinees', 'legumes']],
  ['bo bun', ['viande_rouge', 'cereales_raffinees', 'legumes', ['friture', 0.5]]],
  ['pad thaï', ['cereales_raffinees', 'volaille', ['fruits_coque', 0.5]]],
  ['riz cantonais', ['cereales_raffinees', 'oeufs', 'charcuterie_maigre']],
  ['nem', ['friture', 'legumes']],
  ['falafel', ['legumineuses', 'friture']],
  ['buddha bowl', ['legumes', 'legumineuses', 'cereales_completes']],
  ['judd mat gaardebounen', ['charcuterie', 'legumineuses', 'pommes_de_terre']],
  ['bouneschlupp', ['legumes', 'pommes_de_terre', ['charcuterie', 0.5]]],
  ['kniddelen', ['cereales_raffinees', 'charcuterie', 'beurre_creme']],
  ['stäerzelen', ['cereales_raffinees', 'charcuterie', 'beurre_creme']],
  ['liewekniddelen', ['viande_rouge', 'cereales_raffinees']],
  ['rieslingspaschtéit', ['charcuterie', 'patisserie']],
  ['feierstengszalot', ['viande_rouge', 'legumes']],
  ['träipen', ['charcuterie', 'pommes_de_terre', ['fruits', 0.5]]],
  ['kachkéis', ['fromage', 'cereales_raffinees']],
  ['gromperekichelcher', ['friture', 'pommes_de_terre']],
  ['gromperenzopp', ['legumes', 'pommes_de_terre']],
  ['quetschentaart', ['patisserie', 'fruits']],
  ['kuddelfleck', ['viande_rouge', 'friture']],
];

// Aplatit le dictionnaire en [{kw, cat}] (utilisé par engine.js).
export const KEYWORDS = Object.entries(D).flatMap(([cat, list]) => list.map(kw => ({ kw, cat })));

/* ---------------------------------------------------------------------
   Correspondance catégories Open Food Facts -> catégories de l'app.
   Sert à appliquer la fréquence hebdomadaire aux produits scannés.
   Le premier motif trouvé (dans l'ordre) l'emporte. Un motif doit
   correspondre à des mots entiers de l'étiquette ("oat" trouve
   "en:oat-flakes" mais pas "en:goat-cheeses").
   --------------------------------------------------------------------- */
export const OFF_CATEGORY_MAP = [
  ['grapefruit', 'pamplemousse'],
  ['red-rice-yeast', 'levure_riz_rouge'],
  ['plant-sterol', 'sterols'], ['phytosterol', 'sterols'],
  ['hams', 'charcuterie_maigre'], ['cooked-hams', 'charcuterie_maigre'],
  ['sausages', 'charcuterie'], ['salami', 'charcuterie'], ['pates', 'charcuterie'], ['prepared-meats', 'charcuterie'], ['bacon', 'charcuterie'],
  ['beef', 'viande_rouge'], ['pork', 'viande_rouge'], ['lamb', 'viande_rouge'], ['red-meat', 'viande_rouge'],
  ['poultry', 'volaille'], ['chicken', 'volaille'], ['turkey', 'volaille'],
  ['salmon', 'poisson_gras'], ['mackerel', 'poisson_gras'], ['sardines', 'poisson_gras'], ['herrings', 'poisson_gras'], ['fatty-fish', 'poisson_gras'],
  ['fishes', 'poisson_maigre'], ['tunas', 'poisson_maigre'],
  ['seafood', 'fruits_mer'], ['shrimps', 'fruits_mer'],
  ['cheeses', 'fromage'],
  ['butters', 'beurre_creme'], ['creams', 'beurre_creme'],
  ['yogurts', 'laitier_maigre'], ['fromages-blancs', 'laitier_maigre'], ['skyr', 'laitier_maigre'],
  ['dark-chocolates', 'chocolat_noir'],
  ['milk-chocolates', 'chocolat_lait'], ['chocolate-candies', 'chocolat_lait'], ['cocoa-and-hazelnuts-spreads', 'chocolat_lait'],
  ['viennoiseries', 'patisserie'], ['biscuits', 'patisserie'], ['cakes', 'patisserie'], ['pastries', 'patisserie'],
  ['pizzas', 'plat_industriel'], ['quiches', 'plat_industriel'], ['lasagnas', 'plat_industriel'],
  ['french-fries', 'friture'], ['chips-and-fries', 'friture'], ['crisps', 'friture'],
  ['sodas', 'boisson_sucree'], ['fruit-juices', 'boisson_sucree'], ['sweetened-beverages', 'boisson_sucree'],
  ['alcoholic-beverages', 'alcool'], ['beers', 'alcool'], ['wines', 'alcool'],
  ['candies', 'sucre'], ['confectioneries', 'sucre'], ['ice-creams', 'sucre'], ['jams', 'sucre'],
  ['waters', 'boisson_neutre'], ['teas', 'boisson_neutre'], ['coffees', 'boisson_neutre'],
  ['oat', 'avoine_orge'], ['barley', 'avoine_orge'],
  ['legumes', 'legumineuses'], ['lentils', 'legumineuses'], ['chickpeas', 'legumineuses'], ['beans', 'legumineuses'], ['hummus', 'legumineuses'],
  ['nuts', 'fruits_coque'],
  ['olive-oils', 'huile_insaturee'], ['rapeseed-oils', 'huile_insaturee'], ['vegetable-oils', 'huile_insaturee'],
  ['tofu', 'soja'], ['soy', 'soja'],
  ['wholemeal', 'cereales_completes'], ['whole-grain', 'cereales_completes'],
  ['breads', 'cereales_raffinees'], ['pastas', 'cereales_raffinees'], ['rices', 'cereales_raffinees'], ['breakfast-cereals', 'cereales_raffinees'],
  ['eggs', 'oeufs'],
  ['fruits', 'fruits'], ['vegetables', 'legumes'],
];
