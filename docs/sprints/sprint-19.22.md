# Sprint 19.22

**Objectif** : traiter les points restants de l'audit, hors C++ (#15) et éditeur (#18) : validation rapide, shell unique, mesure d'usage, première série de schémas.

| Story | Points | Statut |
|-------|--------|--------|
| #304 Audit #24 : validation rapide | 5 | Terminé |
| #306 Audit #26 : un seul shell pour Git et Linux | 5 | Terminé |
| #308 Audit #23 : mesure d'usage anonyme | 3 | Terminé |
| #310 Extraits trop lents dans le navigateur | 2 | Terminé |
| #312 Audit #8 : schémas de la mémoire, de Git et des circuits | 8 | Terminé |

## Conception

- **Dupliquer plutôt que relancer.** `scripts/serveur_py.py` importe les bibliothèques une fois, puis crée un processus par programme : même isolement qu'un interpréteur neuf, sans le coût des imports. Comparé à l'exécution isolée sur les 713 programmes Python des leçons : 6 différences, toutes dues au temps ou au hasard sans graine.
- **Mesurer dans le vrai navigateur.** La validation tourne avec CPython, le site avec Pyodide et un arrêt à 20 s. Le nouveau test e2e chronomètre les extraits les plus lourds là où l'élève les exécute.
- **La copie de travail est un dossier.** Le simulateur Git voit les fichiers du shell à travers un objet qui se comporte comme l'ancien dictionnaire : la logique Git n'a pas changé. Limite dite à l'élève : `git` se lance depuis la racine du projet.
- **Mesurer sans pister.** L'adresse réelle n'est jamais envoyée : au retour d'une connexion, son fragment contient un jeton. La politique de confidentialité, qui annonçait « aucune mesure d'audience », a été corrigée dans la même PR.
- **Des schémas qui ne peuvent pas mentir.** Les graphes Git sont générés par le simulateur ; les valeurs des circuits et de la mémoire sont celles des leçons.

## Journal

- 22 déc. : validation rapide ; mc-17 prenait 21 s avec CPython, au-delà de l'arrêt du navigateur : allégé.
- 22 déc. : le test e2e trouve que « import keras » seul bloque 20 s dans le navigateur (NumPy pas chargé, erreur du harnais sans réponse) : corrigé.
- 22 déc. : le garde-fou de la validation, réglé à 8 s, échoue en CI, où le temps de calcul double quand tous les cœurs travaillent : porté à 15 s, la mesure exacte restant celle du navigateur.
- 22 déc. : shell unique ; git-03 écrivait dans un dossier jamais créé, ce que le vieux shell acceptait : corrigé.
- 22 déc. : un marqueur de conflit commité par erreur dans ARCHITECTURE.md, retiré aussitôt.
- 22 déc. : sur une machine de CI deux fois plus lente, dl-25 prend 17 s : quatre extraits allégés, conclusions vérifiées aussi avec TensorFlow.
- 23 déc. : vingt schémas, relus en clair, en sombre et sur téléphone ; version 0.82.0.

## Revue de sprint

23 points livrés sur 23. Validation 2178 vérifications, 0 problème ; unitaires 244/244.

## Rétrospective

**Ce qui a marché.** Mesurer le temps de chaque programme a trouvé cinq extraits trop lents et un vrai blocage dans le navigateur, que personne n'avait signalés.

**À améliorer.** Les PR empilées se sont gênées sur `sw.js`, régénéré à chaque modification, et un marqueur de conflit est passé dans un commit.

**Fait aussitôt.** Un test unitaire refuse tout marqueur de conflit dans les fichiers suivis.

**À essayer.** Ne plus empiler de PR qui touchent `public/` : une à la fois, ou une seule branche.
