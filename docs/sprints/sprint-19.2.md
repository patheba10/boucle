# Sprint 19.2

**Objectif** : ouvrir le module 1 (Machine Learning) avec ses fondations : le cadre de l'apprentissage et la préparation des données sans fuite.

| Story | Points | Statut |
|-------|--------|--------|
| #243 IA-1a Machine Learning : cadre et préparation des données | 13 | Terminé |

## Conception

- **Un cours qui reprend l'existant.** Les leçons scikit-learn quittent le cours Python data avec leurs identifiants : un apprenant qui les avait terminées les retrouve terminées. Celles qui ne sont pas encore à leur place définitive (modèles, ensembles, évaluation) forment une section provisoire « Premiers modèles et évaluation ».
- **Des données qui ont les défauts des vraies.** Pas de jeu de crédit public utilisable sans vérifier sa licence et sans réseau : `scripts/generer_prets.py` génère 2 006 prêts fictifs, avec une graine fixe. Le risque dépend surtout du taux d'endettement, une variable à construire : le feature engineering a un effet mesurable (AUC 0,72 → 0,75 en validation croisée).
- **Démontrer plutôt qu'affirmer.** sk-07 annonçait « 10 à 20 points » de gain par fuite, sans preuve. La leçon le montre maintenant : sur des données aléatoires, sélectionner les variables avant la validation croisée donne 0,83 d'exactitude, contre 0,50 dans un Pipeline.
- **Sorties stables.** La démonstration biais-variance utilisait un polynôme de degré 12, mal conditionné : ses chiffres pouvaient varier d'une plateforme à l'autre. Elle passe au degré 9.

## Journal

- 19 déc. : milestone 33 (ouvert pour tout le module), issue #243.
- 19 déc. : générateur de données, 7 leçons, reprise de sk-01, sk-04, sk-07, 15 exercices. Trois exercices corrigés après la validation (une graine où le hasard favorisait le degré 9, une valeur aberrante que les deux règles détectaient, une corrélation arrondie). PR #244, CI verte, fusionnée ; version 0.62.0.

## Revue de sprint

13 points livrés sur 13. 7 leçons nouvelles et 3 reprises, 10 défis, 30 quiz, 15 exercices. Validation 1711 vérifications, 0 problème ; unitaires 216/216 ; e2e 51 réussis, 6 ignorés.

## Rétrospective

**Ce qui a marché.** La vérification « la ligne fautive doit changer la sortie », ajoutée au sprint précédent, a attrapé un exercice où le bogue n'avait aucun effet.

**À améliorer.** L'information mutuelle s'est révélée bruitée sur une cible rare : le texte d'origine de mc-06 annonçait un classement qu'elle ne donnait pas. Toujours écrire le commentaire après avoir lu la sortie.

**À essayer.** Pour la livraison suivante (modèles linéaires et autres modèles), comparer chaque modèle sur le même jeu de prêts, pour que les comparaisons soient chiffrées.
