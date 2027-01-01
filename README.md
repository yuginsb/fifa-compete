# Compète FIFA

Petite plateforme pour gérer une compète FIFA : joueurs, tirage des poules, programme par console, scores, classements et phase finale.

Site : https://yuginsb.github.io/fifa-compete/

## Fonctionnement

- Site statique sans dépendance ni étape de build, servi par GitHub Pages depuis la branche `main`.
- Les données sont dans `data.json`, sur la branche `data`. Chaque publication de score y crée un commit.
- Les visiteurs voient tout en lecture seule, avec une actualisation toutes les 90 secondes.
- L'organisateur publie avec une clé GitHub (« fine-grained token ») limitée à ce dépôt, droit « Contents : Read and write ». Elle est gardée dans son navigateur, jamais dans le dépôt.

## Règles

Victoire 3 points, nul 1 point. Égalité : différence de buts, buts marqués, puis confrontation directe. En phase finale, une égalité se règle aux tirs au but.

## Développement

    npm start   # http://localhost:8000
    npm test

- `js/engine.js` : règles de la compète (fonctions pures, testées)
- `js/store.js` : lecture et publication des données, seul fichier à remplacer pour changer de stockage
- `js/stats.js`, `js/charts.js` : statistiques et graphiques
- `js/crest.js` : blasons générés, un numéro par joueur
- `js/demo.js` : compète d'exemple fictive, sur `?demo=1`, jamais enregistrée
- `js/app.js` : interface

Police Barlow sous licence OFL (`fonts/OFL.txt`).

À chaque mise à jour du code, augmenter `?v=` dans `index.html` et tous les fichiers de `js/` et `test/` : les navigateurs chargent alors tous les fichiers de la même version.
