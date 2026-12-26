/* =====================================================================
   habits.js : habitudes à adopter pour baisser le cholestérol.
   Chaque habitude porte sa fiabilité (voir config.js). Tu peux en
   ajouter, en retirer ou reformuler librement.
   ===================================================================== */
export const HABITS = [
  {
    id: 'huile',
    title: 'Cuisiner à l\'huile de colza ou d\'olive, pas au beurre',
    detail: 'Remplacer les graisses saturées (beurre, crème, saindoux) par des graisses insaturées est l\'un des leviers alimentaires les mieux établis pour baisser le LDL.',
    reliability: 'ADMIS',
  },
  {
    id: 'avoine',
    title: 'Des flocons d\'avoine ou de l\'orge chaque jour',
    detail: 'Les bêta-glucanes contribuent à réduire le cholestérol sanguin. L\'effet est reconnu à partir d\'environ 3 g de bêta-glucanes par jour : la quantité de flocons correspondante varie selon le produit, vérifie l\'étiquette.',
    reliability: 'ADMIS',
  },
  {
    id: 'legumes_fruits',
    title: 'Cinq portions de fruits et légumes par jour',
    detail: 'Fibres et peu de graisses : remplis la moitié de ton assiette de légumes.',
    reliability: 'ADMIS',
  },
  {
    id: 'legumineuses',
    title: 'Un plat de légumineuses au moins trois fois par semaine',
    detail: 'Lentilles, pois chiches, haricots : fibres solubles et protéines qui remplacent la viande. Le rythme de trois fois est un objectif indicatif.',
    reliability: 'INDICATIF',
  },
  {
    id: 'poisson',
    title: 'Du poisson une à deux fois par semaine, dont du poisson gras',
    detail: 'Sardines, maquereau, hareng, saumon : à la place de la viande rouge.',
    reliability: 'ADMIS',
  },
  {
    id: 'noix',
    title: 'Une petite poignée de noix nature (environ 30 g)',
    detail: 'Noix, amandes, noisettes non salées : graisses insaturées. Reste dans la poignée, elles sont caloriques.',
    reliability: 'ADMIS',
  },
  {
    id: 'viande',
    title: 'Viande rouge deux fois par semaine au plus, charcuterie rare',
    detail: 'Ce sont les principales sources de graisses saturées avec le fromage et le beurre. Les seuils de l\'app sont réglables dans js/foods.js.',
    reliability: 'INDICATIF',
  },
  {
    id: 'etiquettes',
    title: 'Lire les étiquettes : graisses saturées et huiles cachées',
    detail: 'Repère FSA : 1,5 g de graisses saturées ou moins pour 100 g, c\'est faible ; plus de 5 g, c\'est élevé. Évite "huile partiellement hydrogénée" (acides gras trans) et limite l\'huile de palme ou de coco.',
    reliability: 'ADMIS',
  },
  {
    id: 'bouger',
    title: 'Bouger 150 à 300 minutes par semaine',
    detail: 'Recommandation de l\'OMS pour les adultes : activité d\'intensité modérée (marche rapide, vélo). Elle améliore surtout les triglycérides et le HDL. Signale à ton médecin toute douleur musculaire inhabituelle : c\'est un effet indésirable connu des statines.',
    reliability: 'ADMIS',
  },
  {
    id: 'poids',
    title: 'Viser une perte de poids progressive',
    detail: '{IMC} Classification de l\'OMS : 18,5 à 24,9 poids normal, 25 à 29,9 surpoids. Une perte de poids modérée améliore le profil lipidique, surtout les triglycérides. Fixe l\'objectif avec ton médecin.',
    reliability: 'ADMIS',
  },
  {
    id: 'alcool',
    title: 'Des jours sans alcool, jamais plus de 2 verres par jour',
    detail: 'L\'alcool élève les triglycérides. Repère de santé publique en France (2017, à vérifier) : au plus 10 verres standard par semaine et 2 par jour, avec des jours sans alcool. Avec des triglycérides élevés, ton médecin peut conseiller moins, voire rien. Un verre standard = 10 cl de vin, 25 cl de bière ou 3 cl de spiritueux.',
    reliability: 'ADMIS',
  },
  {
    id: 'cafe',
    title: 'Préférer le café filtre au café à piston ou bouilli',
    detail: 'Le filtre papier retient le cafestol, une substance qui augmente le LDL. L\'ampleur de l\'effet dépend de la quantité bue.',
    reliability: 'INCERTAIN',
  },
  {
    id: 'traitement',
    title: 'Prendre ton traitement tous les jours, comme prescrit',
    detail: 'L\'alimentation complète le traitement, elle ne le remplace pas. N\'arrête et ne modifie jamais la dose sans ton médecin. Avec une statine comme la simvastatine : pas de jus de pamplemousse ni de levure de riz rouge.',
    reliability: 'ADMIS',
  },
];
