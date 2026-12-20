# Mon assiette cholestérol

Application web mobile (PWA) qui évalue tes repas selon leur effet sur le cholestérol, en tenant compte de ce que tu as mangé ces 7 derniers jours. Aucune dépendance, aucun compte, données stockées sur ton téléphone.

> Aide à la décision alimentaire. Ne remplace pas l'avis de ton médecin ou d'un diététicien, surtout sous traitement.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Structure des 4 écrans |
| `css/style.css` | Mise en page mobile, thème clair et sombre |
| `js/config.js` | **Tous les seuils et règles réglables** |
| `js/foods.js` | Catégories d'aliments, seuils par catégorie, mots-clés |
| `js/engine.js` | Moteur de verdict (fonctions pures, testées) |
| `js/habits.js` | Habitudes proposées |
| `js/storage.js` | Sauvegarde locale |
| `js/scanner.js` | Caméra + Open Food Facts |
| `js/app.js` | Interface |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Installation sur l'écran d'accueil, hors ligne |
| `tests/engine.test.js` | Tests du moteur |

## Lancer

### A. Sur ton ordinateur (test rapide)
```bash
cd cholesterol-app
python3 -m http.server 8000
```
Ouvre http://localhost:8000. Pour les tests : `node tests/engine.test.js` (Node 18 ou plus).

### B. Sur ton téléphone (usage réel, scan compris)
La caméra exige le HTTPS : héberge le dossier gratuitement.

**GitHub Pages**
1. Crée un dépôt GitHub (public, ou privé si ton offre GitHub le permet pour Pages), envoie-y le contenu du dossier.
2. Settings > Pages > Source : « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. Attends une à deux minutes, ouvre `https://<ton-compte>.github.io/<depot>/` sur ton téléphone.

**Netlify Drop** (sans Git) : glisse le dossier sur https://app.netlify.com/drop.

### C. Installer comme une application
- Android / Chrome : menu ⋮ > « Ajouter à l'écran d'accueil ».
- iPhone / Safari : bouton Partager > « Sur l'écran d'accueil ».

### Mise à jour
Après modification d'un fichier, change `VERSION` dans `sw.js` (ex. `chol-v2`) puis republie.

## Scan
- Android/Chrome : lecteur natif du navigateur.
- iPhone : la bibliothèque libre ZXing est chargée depuis cdn.jsdelivr.net au premier scan.
- Sinon : tape le code-barres à la main.
- Données produit : Open Food Facts (base collaborative, fiches parfois incomplètes ou erronées).
