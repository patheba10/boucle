# Sprint 19.17

**Objectif** : terminer le module 3 : évaluer une application de LLM, l'intégrer dans un service, et livrer le jalon J3 du fil rouge, une explication de décision de crédit sans chiffre inventé.

| Story | Points | Statut |
|-------|--------|--------|
| #289 IA-3c-4 LLM : évaluation, intégration et jalon J3 (llm-24 à llm-26) | 13 | Terminé |

## Conception

- **L'évaluation a corrigé une leçon publiée.** En rejouant le RAG de llm-20 en deux versions sur les mêmes questions, une seule question change. La leçon llm-20 (sprint 19.15) disait que placer la note de service en tête la faisait citer pour une voiture neuve. La mesure montre qu'elle est citée dans les deux versions : c'est un effet du rédacteur factice, qui compte les mots. La leçon est corrigée, et le document du sprint 19.15 reste tel qu'il était, avec cette correction notée ici.
- **Dire ce que les chiffres ne permettent pas.** La différence entre versions a un intervalle de 0 à +0,12 : un gain, sur une seule question, qu'on ne peut pas chiffrer. Le juge d'exemple, d'accord 85 % du temps avec l'analyste, a un kappa de 0,50. Les étiquettes de cet exemple sont annoncées comme inventées.
- **J3 tel que la conception l'avait décidé** : les contributions exactes de la régression logistique (vérifiées par un assert qui recompose le logit), la règle trouvée par le RAG, et un contrôle des chiffres. Le contrôle a d'abord signalé à tort un chiffre écrit par le gabarit lui-même ; la leçon le raconte, parce qu'un contrôle qui crie au loup finit ignoré. Résultat : 0 chiffre non sourcé sur 20 explications de refus, et une invention attrapée.
- **Le décalage entre les deux jeux de données est dit.** La politique fictive porte sur le crédit automobile, German Credit sur le crédit à la consommation : on s'en sert pour la méthode, pas pour la décision.

## Journal

- 22 déc. : issue #289 ; 3 leçons, 6 exercices ; correction de llm-20 après mesure.
- 22 déc. : PR #290 ; la CI échoue sur un précache périmé (des fichiers modifiés après sa génération), régénéré ; CI verte ; fusionnée ; version 0.77.0 ; milestone 35 fermé.

## Revue de sprint

13 points livrés sur 13. 3 leçons, 3 défis, 9 quiz, 6 exercices, 9 questions d'entretien. Validation 2088 vérifications, 0 problème ; unitaires 226/226 ; API citées 11 extraits ; vérification TensorFlow 72/72 en local.

**Bilan du module 3** (sprints 19.11 à 19.17, versions 0.71.0 à 0.77.0) : 26 leçons, 52 exercices, un LLM factice testé contre le SDK qu'il imite, deux tests de contrat, un job CI de vérification des API et le jalon J3.

## Rétrospective

**Ce qui a marché.** L'évaluation a servi à corriger le cours lui-même, et pas seulement à l'illustrer.

**À améliorer.** Deux fois dans le fragment, une affirmation d'une leçon reposait sur une comparaison qu'on n'avait pas faite (la température des API, la note de service). Une phrase qui compare deux versions doit venir d'une mesure qui les compare.

**À essayer.** Pour le module MLOps, faire vérifier par un test chaque phrase « X fait mieux que Y » d'une leçon, à partir des sorties de ses extraits.
