# Jeux de données

Fichiers lisibles dans les exercices via `"data/<fichier>"`, par exemple `pd.read_csv("data/exemple-notes.csv")`. Le navigateur les copie dans le système de fichiers de Pyodide, la CI les expose au même chemin.

Règles : fichiers petits (moins de 1 Mo), licence libre, source citée ci-dessous.

| Fichier | Contenu | Source et licence |
|---------|---------|-------------------|
| `exemple-notes.csv` | 6 notes fictives (élève, matière, note) | Créé pour Boucle, domaine public |
| `penguins.csv` | 344 manchots de l'archipel Palmer (Antarctique) : espèce, île, mesures du bec et des nageoires, masse, sexe, année. Contient des valeurs manquantes | Gorman, Williams et Fraser (2014), Palmer Station LTER, via le paquet `palmerpenguins` ; licence CC0 |
| `meteo-seattle.csv` | Météo quotidienne de Seattle, 2012 à 2015 : précipitations (mm), températures max et min (°C), vent (m/s), type de temps | NOAA (domaine public), via le paquet `vega_datasets` |
| `clients.csv` | 7 clients fictifs | Créé pour Boucle, domaine public |
| `commandes.csv` | 15 commandes fictives, dont une d'un client inconnu (`C99`) pour illustrer les jointures | Créé pour Boucle, domaine public |
| `prets.csv` | 2 006 demandes de prêt **fictives** (âge, revenu, ancienneté, logement, objet, code postal, montant, durée, taux, retards, utilisation du crédit, défaut). Valeurs manquantes, aberrantes, doublons, classes déséquilibrées et une variable qui fuit (`date_recouvrement`), pour le cours Machine Learning | Créé pour Boucle par `scripts/generer_prets.py` (graine fixe), domaine public |
| `german_credit.csv` | 1 000 demandes de crédit d'une banque allemande (années 1970) : 20 variables (compte courant, durée, historique, objet, montant en DM, épargne, emploi, âge…) et `defaut` (30 % de mauvais payeurs). Codes A11, A12… traduits en libellés de la documentation UCI ; aucune ligne modifiée. La documentation d'origine contient des erreurs de codage (voir « South German Credit », Grömping 2019) | Hofmann, H. (1994), *Statlog (German Credit Data)*, UCI Machine Learning Repository, [doi:10.24432/C5NC77](https://doi.org/10.24432/C5NC77) ; licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Construit par `scripts/preparer_german_credit.py` à partir du fichier original `scripts/donnees/german.data` |
| `corpus-boucle.txt` | Le texte en français des leçons de Boucle (cours Python, Data, Maths, Machine Learning et Deep learning), sans code ni balises, sur un alphabet fixe de 102 caractères : le corpus du mini-GPT du cours LLM (leçons llm-01 à llm-08). Instantané du 21 décembre 2026 : on ne le régénère qu'avec les poids ci-dessous | Créé pour Boucle par `scripts/extraire_corpus.mjs`, même licence que le site |
| `minigpt-boucle.txt` | Les poids du mini-GPT de la leçon llm-08 (117 350 paramètres en float16, encodés en base64 après une ligne d'en-tête JSON : configuration, vocabulaire, formes, pertes mesurées) | Entraînés pour Boucle par `scripts/entrainer_minigpt.py` (Keras 3.16, TensorFlow 2.21, graine fixe) sur `corpus-boucle.txt` |
| `politique-credit.txt` | Une politique de crédit automobile fictive (33 sections identifiées, environ 1 600 mots), avec une annexe périmée et une note de service qui modifie deux règles : le corpus des leçons RAG du cours LLM (llm-19, llm-20) et du jalon J3 | Écrite pour Boucle ; organisme fictif, même licence que le site |
| `politique-qr.json` | 25 questions de référence sur cette politique : sections attendues, réponse courte, type (directe, reformulée, contradiction entre textes, sans réponse) | Écrit pour Boucle |
