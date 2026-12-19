# Sprint 19.1

**Objectif** : poser les fondations mathématiques de la nouvelle section IA (module 0 du plan validé : Maths pour le ML, Machine Learning, Deep learning, LLM, MLOps).

| Story | Points | Statut |
|-------|--------|--------|
| #240 IA-0 Maths pour le ML | 8 | Terminé |

## Conception

- **Un cours à part, avant le ML.** Les maths utiles étaient dispersées (np-06, SciPy, la rétropropagation du cours DL). Le module 0 les rassemble dans l'ordre où les modules suivants en ont besoin : algèbre linéaire (k-NN, PCA, LoRA), calcul (descente de gradient, rétropropagation), probabilités (Naive Bayes, pertes, calibration).
- **Toujours du code.** Chaque formule est calculée avec NumPy ou SciPy, dans le navigateur. Le mini-projet relie tout : l'équation normale (ma-02), la SVD (ma-04), le gradient (ma-05) et la MSE justifiée par le maximum de vraisemblance (ma-08).
- **Des bogues silencieux pour les exercices « ligne fautive ».** En maths appliquées, les erreurs dangereuses ne plantent pas : elles calculent faux. Le validateur accepte maintenant une sortie attendue pour ces exercices, et vérifie que la version fautive ne la donne pas.
- **Sorties stables entre plateformes.** Vecteurs propres et singuliers définis au signe près : les tests comparent des valeurs, des reconstructions ou des vecteurs au signe fixé. Graines fixées, sorties arrondies, aucune égalité exacte entre deux candidats d'un tri.

## Journal

- 19 déc. : audit de la section IA existante, plan des cinq modules validé (Keras gardé avec un aperçu de PyTorch ; German Credit pour le fil rouge, licence à vérifier).
- 19 déc. : milestone 32, issue #240 ; 9 leçons, 17 exercices ; trois sorties fragiles corrigées avant la PR (une égalité de cosinus, un conditionnement affiché en clair, un total incohérent dans le défi des prix). PR #241, CI verte, fusionnée ; version 0.61.0.

## Revue de sprint

8 points livrés sur 8. 9 leçons, 9 défis, 27 quiz, 17 exercices. Validation 1673 vérifications, 0 problème ; unitaires 216/216 ; e2e 51 réussis, 6 ignorés.

## Rétrospective

**Ce qui a marché.** Exécuter chaque extrait avant d'écrire la sortie attendue : les trois sorties fragiles ont été vues avant la CI.

**À améliorer.** Le cours n'est pas couvert par la parité navigateur hors ligne (pas de NumPy dans la copie locale de Pyodide) : seule la CI en ligne l'exécute dans un vrai navigateur.

**À essayer.** Pour le module 1, un style de tableau commun dans la théorie : les tableaux de comparaison vont s'y multiplier.
