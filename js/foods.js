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
  avocat: {
    label: 'Avocat', withinLimit: 'excellent', overLimit: 'bon',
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
    label: 'Volaille sans peau', withinLimit: 'bon', overLimit: 'neutre',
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
    label: 'Eau, thé, café filtre', withinLimit: 'bon', overLimit: 'bon',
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
    why: 'L\'alcool élève les triglycérides et n\'apporte aucun bénéfice démontré pour le cholestérol. Moins c\'est mieux.',
    swap: 'Eau gazeuse, bière ou vin sans alcool.',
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
  legumes: ['légume', 'salade', 'tomate', 'carotte', 'courgette', 'aubergine', 'poivron', 'brocoli', 'chou', 'chou-fleur', 'épinard', 'haricot vert', 'poireau', 'oignon', 'ail', 'champignon', 'concombre', 'radis', 'betterave', 'céleri', 'fenouil', 'asperge', 'artichaut', 'potiron', 'courge', 'potage', 'soupe de légumes', 'ratatouille', 'crudité', 'endive', 'navet', 'petit pois', 'mâche', 'roquette', 'bouneschlupp'],
  fruits: ['fruit', 'pomme', 'poire', 'banane', 'orange', 'clémentine', 'mandarine', 'kiwi', 'fraise', 'framboise', 'myrtille', 'cerise', 'abricot', 'pêche', 'prune', 'quetsche', 'raisin', 'ananas', 'mangue', 'melon', 'pastèque', 'compote sans sucre', 'figue', 'citron', 'grenade'],
  legumineuses: ['lentille', 'pois chiche', 'haricot rouge', 'haricot blanc', 'haricot sec', 'fève', 'gaardebounen', 'flageolet', 'pois cassé', 'houmous', 'falafel au four', 'dal', 'chili sin carne'],
  avoine_orge: ['avoine', 'flocon d\'avoine', 'porridge', 'son d\'avoine', 'muesli sans sucre', 'orge', 'boulgour d\'orge'],
  fruits_coque: ['noix', 'amande', 'noisette', 'pistache', 'noix de cajou', 'cacahuète nature', 'noix du brésil', 'noix de pécan', 'graine de lin', 'graine de chia', 'graine de courge'],
  poisson_gras: ['saumon', 'maquereau', 'sardine', 'hareng', 'truite', 'anchois', 'thon frais', 'steak de thon', 'flétan'],
  poisson_maigre: ['poisson', 'cabillaud', 'colin', 'merlu', 'lieu', 'sole', 'dorade', 'bar', 'loup', 'églefin', 'thon en boîte', 'thon au naturel', 'thon', 'sandre', 'perche', 'brochet', 'lotte'],
  fruits_mer: ['crevette', 'moule', 'huître', 'calamar', 'seiche', 'poulpe', 'coquille saint-jacques', 'saint-jacques', 'crabe', 'homard', 'langoustine', 'scampi'],
  huile_insaturee: ['huile d\'olive', 'huile de colza', 'huile de noix', 'huile de lin', 'huile de tournesol', 'vinaigrette maison'],
  huile_indeterminee: ['huile'],
  avocat: ['avocat', 'guacamole'],
  soja: ['tofu', 'soja', 'tempeh', 'edamame', 'boisson au soja', 'lait de soja', 'yaourt au soja'],
  sterols: ['stérol', 'stanol', 'margarine enrichie', 'pro-activ', 'proactiv', 'benecol'],
  cereales_completes: ['pain complet', 'pain aux céréales', 'pain de seigle', 'pain noir', 'riz complet', 'pâtes complètes', 'quinoa', 'sarrasin', 'boulgour', 'épeautre', 'pain intégral', 'céréales complètes', 'millet'],
  volaille: ['poulet', 'dinde', 'volaille', 'pintade', 'blanc de poulet', 'escalope de dinde', 'filet de poulet'],
  laitier_maigre: ['yaourt nature', 'yaourt', 'fromage blanc', 'skyr', 'lait écrémé', 'lait demi-écrémé', 'faisselle', 'yaourt 0%', 'kéfir'],
  chocolat_noir: ['chocolat noir', 'cacao'],
  boisson_neutre: ['eau', 'thé', 'tisane', 'infusion', 'café filtre', 'café', 'expresso', 'espresso', 'eau gazeuse'],

  cereales_raffinees: ['pain', 'baguette', 'pain blanc', 'pâte', 'spaghetti', 'riz', 'semoule', 'couscous', 'tagliatelle', 'gnocchi', 'nouille', 'biscotte', 'céréales du petit déjeuner', 'cornflakes', 'wrap', 'tortilla', 'kniddelen'],
  pommes_de_terre: ['pomme de terre', 'patate', 'purée', 'gromper', 'pomme vapeur', 'patate douce'],
  oeufs: ['œuf', 'oeuf', 'omelette', 'œuf dur', 'oeuf dur', 'œuf au plat', 'quiche sans lardons'],
  cafe_non_filtre: ['café piston', 'café turc', 'café bouilli', 'cafetière à piston', 'french press'],

  viande_rouge: ['bœuf', 'boeuf', 'steak', 'entrecôte', 'côte de bœuf', 'bavette', 'rumsteck', 'viande rouge', 'viande hachée', 'steak haché', 'hamburger', 'burger', 'agneau', 'mouton', 'veau', 'porc', 'côte de porc', 'rôti de porc', 'filet mignon', 'cheval', 'gibier', 'chevreuil', 'sanglier', 'bolognaise', 'tartare', 'carpaccio', 'goulasch', 'pot-au-feu', 'feierstengszalot', 'bourguignon', 'kebab', 'côtelette'],
  charcuterie: ['charcuterie', 'saucisson', 'salami', 'chorizo', 'pâté', 'terrine', 'rillette', 'lardon', 'bacon', 'saucisse', 'merguez', 'chipolata', 'boudin', 'andouillette', 'jambon cru', 'jambon fumé', 'mortadelle', 'knack', 'hot dog', 'judd', 'rieslingspaschtéit', 'mettwurscht', 'träipen', 'lard'],
  charcuterie_maigre: ['jambon blanc', 'jambon', 'blanc de dinde', 'filet de dinde fumé', 'bacon de dinde'],
  fromage: ['fromage', 'camembert', 'brie', 'comté', 'gruyère', 'emmental', 'raclette', 'fondue', 'roquefort', 'chèvre', 'mozzarella', 'parmesan', 'cheddar', 'gouda', 'reblochon', 'tartiflette', 'feta', 'mascarpone', 'burrata', 'kachkéis', 'croque-monsieur'],
  beurre_creme: ['beurre', 'crème', 'crème fraîche', 'à la crème', 'au beurre', 'lait entier', 'sauce béarnaise', 'béchamel', 'chantilly', 'sauce hollandaise', 'carbonara', 'beurre blanc', 'gratin dauphinois'],
  huile_tropicale: ['huile de palme', 'huile de coco', 'graisse de coco', 'huile de coprah', 'lait de coco', 'saindoux', 'graisse de bœuf', 'blanc de bœuf', 'végétaline'],
  friture: ['frite', 'friture', 'frit', 'pané', 'panure', 'beignet', 'nugget', 'cordon bleu', 'chips', 'tempura', 'fish and chips', 'huile de friture', 'bain de friture', 'gromperekichelcher', 'croquette', 'samoussa', 'nem', 'fast-food', 'mcdo'],
  patisserie: ['croissant', 'pain au chocolat', 'viennoiserie', 'brioche', 'pâtisserie', 'gâteau', 'tarte', 'éclair', 'mille-feuille', 'biscuit', 'cookie', 'gaufre', 'crêpe', 'donut', 'muffin', 'madeleine', 'quetschentaart', 'cake', 'pâte feuilletée'],
  plat_industriel: ['pizza', 'quiche', 'lasagne', 'hachis parmentier', 'moussaka', 'plat préparé', 'feuilleté', 'bouchée à la reine', 'vol-au-vent'],
  chocolat_lait: ['chocolat au lait', 'chocolat blanc', 'barre chocolatée', 'chocolat', 'praline', 'nutella', 'pâte à tartiner'],
  sucre: ['bonbon', 'dessert', 'glace', 'sorbet', 'crème dessert', 'confiture', 'miel', 'sucre', 'mousse au chocolat', 'tiramisu', 'flan', 'compote'],
  boisson_sucree: ['soda', 'coca', 'limonade', 'jus de fruit', 'jus d\'orange', 'jus de pomme', 'jus', 'sirop', 'ice tea', 'boisson énergisante', 'smoothie'],
  alcool: ['vin', 'bière', 'apéritif', 'champagne', 'crémant', 'whisky', 'vodka', 'rhum', 'gin', 'cocktail', 'pastis', 'digestif', 'riesling', 'pinot', 'alcool', 'cidre', 'quetsch', 'eau-de-vie', 'spritz'],

  pamplemousse: ['pamplemousse', 'jus de pamplemousse', 'pomelo', 'orange amère', 'bigarade'],
  levure_riz_rouge: ['levure de riz rouge', 'riz rouge fermenté', 'monacoline'],
};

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
