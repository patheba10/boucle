# Sprint 19.21

**Objectif** : terminer le module MLOps : documenter le modèle, mesurer son équité, le situer dans le droit applicable, et vérifier le jalon J4 du fil rouge de bout en bout.

| Story | Points | Statut |
|-------|--------|--------|
| #301 MLOps-4 : fiche du modèle, équité, cadre réglementaire et jalon J4 (mlops-11 à mlops-13) | 13 | Terminé |

## Conception

- **Une fiche du modèle générée, pas rédigée.** `fiche_modele.py` lit `modele.json` et `metriques.json` ; la CI l'exécute après la porte de qualité, et un test vérifie ses sections. Seuls les jugements (usage, hors champ, limites) sont écrits à la main, dans le code.
- **L'équité mesurée sur les décisions.** Le modèle n'utilise pas l'âge, mais accorde 26,8 % des demandes des moins de 25 ans contre 41,8 % (ratio 0,64). Le défaut chez les acceptés est pourtant le même, et les moins de 25 ans font réellement plus souvent défaut dans ces données. La leçon chiffre l'option « seuil séparé » (ratio 0,93, défaut des jeunes acceptés de 10 % à 19 %, coût de 0,520 à 0,544) et dit qu'elle fait entrer l'âge dans la décision : un choix pour la conformité, pas pour l'ingénieur.
- **Pas d'analyse par sexe.** La notice UCI du jeu corrigé (Grömping, 2019) indique que la variable qui mêle sexe et situation familiale ne permet pas de retrouver le sexe ; la fiche du modèle le dit au lieu de présenter une analyse fausse.
- **Le droit vérifié à la date du jour.** Les obligations « haut risque » du règlement européen sur l'IA pour le scoring de crédit (annexe III, point 5 b) s'appliquent au 2 décembre 2027 depuis le règlement (UE) 2026/1744, en vigueur le 27 juillet 2026, et non plus au 2 août 2026. La Loi 25 du Québec (article 12.1) est citée parce que le cours s'adresse aussi à des lecteurs québécois. La leçon précise que ce sont des repères, pas un avis juridique.
- **Le J4 en un extrait.** Entraînement, enregistrement MLflow avec alias, API, latence, dérive, fiche, porte de qualité. La détection de dérive se juge sur 20 mois simulés, pas sur un seul : aucune fausse alerte, une hausse de 50 % détectée 95 % des mois, une hausse de 35 % seulement 45 % des mois.

## Journal

- 22 déc. : sources vérifiées (calendrier du règlement sur l'IA, article 12.1 de la Loi 25, notice du jeu South German Credit) ; issue #301.
- 22 déc. : code des extraits écrit et exécuté avant le texte (action de la rétrospective 19.20). Le premier contrôle de dérive du J4, sur un seul mois, échouait (PSI 0,17 pour +35 %) : remplacé par une mesure sur 20 mois, qui montre que +35 % est à la limite du seuil.
- 22 déc. : le test de la fiche importait `fiche_modele` dans le corps des tests, recopié dans le navigateur où ce module n'existe pas ; l'import passe en tête de fichier et la leçon mlops-05 inclut la fiche (9 tests).
- 22 déc. : PR #302, CI verte ; fusionnée ; version 0.81.0 ; milestone 36 fermé.

## Revue de sprint

13 points livrés sur 13. 3 leçons, 3 défis, 9 quiz, 6 exercices, 10 questions d'entretien. Validation 2158 vérifications, 0 problème ; unitaires 229/229 ; MLflow 10/10 ; contrat de miniflow 26/26 ; pytest du service 9/9.

**Bilan du module MLOps** (sprints 19.18 à 19.21, versions 0.78.0 à 0.81.0) : 13 leçons, 26 exercices, miniflow vérifié contre MLflow 3.19, un service de crédit réel (API, tests, Docker, journal, porte de qualité, fiche du modèle) construit et interrogé par la CI à chaque modification, et le jalon J4.

## Rétrospective

**Ce qui a marché.** Écrire le code avant le texte : aucun chiffre du texte n'a eu à être corrigé, et l'échec du contrôle de dérive a produit un meilleur passage.

**À améliorer.** Deux fois dans le module, une modification du service (le journal, puis la fiche) a cassé une leçon déjà publiée ; le test de synchronisation les a attrapées, mais seulement à la validation.

**À essayer.** Lancer `node scripts/validate.mjs` juste après chaque modification de `exemples/service-credit`, avant d'écrire les nouvelles leçons.
