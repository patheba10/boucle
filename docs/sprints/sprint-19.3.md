# Sprint 19.3

**Objectif** : enseigner les modèles classiques de l'intérieur (formules, réglages, limites), avec des comparaisons chiffrées.

| Story | Points | Statut |
|-------|--------|--------|
| #246 IA-1b Machine Learning : modèles linéaires et autres modèles | 13 | Terminé |

## Conception

- **Recoder puis comparer.** Chaque défi recode le cœur d'un algorithme avec NumPy (Ridge par l'équation normale centrée, régression logistique par descente de gradient, softmax stable, Naive Bayes multinomial, objectif de la SVM, meilleure coupure d'un arbre) et le compare à scikit-learn. C'est ce qu'on attend en entretien : savoir ce que fait le `fit`.
- **Les mêmes données d'une leçon à l'autre.** Le taux des prêts sert de cible de régression (le modèle retrouve les effets du générateur : environ 1,15 point par retard), le défaut de cible de classification, et les manchots illustrent la softmax.
- **Des comparaisons honnêtes.** Les textes ont été écrits après lecture des sorties : Ridge ne bat pas les moindres carrés en validation sur l'exemple des variables jumelles (il les stabilise), et un arbre seul généralise le mieux à profondeur 2 sur des défauts rares. Les leçons le disent.

## Journal

- 20 déc. : issue #246 ; 7 leçons, reprise de sk-02, 15 exercices. Corrigés avant la PR : une descente de gradient sans mélange qui convergeait quand même (exercice remplacé par un gradient non moyenné), une probabilité Naive Bayes, deux textes qui ne correspondaient pas aux sorties (Ridge, arbre), un bruit trop faible pour montrer l'effet de γ.
- 20 déc. : PR #247. Un job de la CI (base de données Supabase) a échoué sur une erreur réseau du runner Docker, sans lien avec le changement ; relancé, il est passé. Fusionnée ; version 0.63.0.

## Revue de sprint

13 points livrés sur 13. 7 leçons nouvelles et 1 reprise, 8 défis, 24 quiz, 15 exercices. Validation 1747 vérifications, 0 problème ; unitaires 216/216 ; e2e 51 réussis, 6 ignorés.

## Rétrospective

**Ce qui a marché.** Écrire les commentaires des résultats après l'exécution : deux affirmations fausses ont été corrigées avant la revue.

**À améliorer.** Un job d'infrastructure instable peut bloquer une livraison de contenu ; surveiller s'il se répète.

**À essayer.** Pour la livraison suivante (ensembles et non supervisé), une seule comparaison récapitulative des modèles sur les prêts, du k-NN au boosting.
