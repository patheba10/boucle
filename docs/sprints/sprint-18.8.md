# Sprint 18.8

**Objectif** : module Grafana (F8) : tableaux de bord calculés et affichés dans le navigateur, provisionnement dans le terminal, puis les leçons.

| Story | Points | Statut |
|-------|--------|--------|
| #209 F8a Grafana simulé : tableaux de bord, aperçu et provisionnement | 8 | Terminé |
| #211 F8b Module Grafana du cours Observabilité | 5 | Terminé |

## Conception

- **Le JSON comme interface.** Grafana se construit à la souris, mais c'est son modèle JSON qu'on versionne, relit et déploie. Les défis font écrire ce JSON, avec un aperçu en direct sous l'éditeur : l'élève voit ce que Grafana afficherait, et apprend en même temps le format qu'il retrouvera dans Git.
- **Un seul moteur de données.** Les panneaux sont calculés par le moteur PromQL existant, sur une heure, avec les mêmes séries que le module Prometheus (incident sur /panier compris). Les variables passent par `label_values` sur ces séries.
- **Vérifier le résultat, pas l'écriture.** Le critère `dashboard` reconnaît un panneau par son type, son unité, ses seuils, sa légende et le *résultat* de sa requête, comparé à une référence : deux requêtes équivalentes écrites différemment sont acceptées.
- **Provisionnement fidèle** : le paquet ne démarre pas le service ; une source de données invalide empêche le démarrage ; un tableau de bord invalide est ignoré avec une ligne au journal.
- Pas de nouvelle architecture : l'aperçu s'ajoute aux défis de fichier existants par un champ `preview`.

## Journal

- 11 déc. : milestone « Module Grafana », issue #209 ; PR #210, CI verte, fusionnée.
- 12 déc. : issue #211 ; PR #212, CI verte, fusionnée ; version 0.54.0. Une capture d'écran de l'aperçu a fait corriger deux détails : la courbe la plus haute se confondait avec le cadre, et la grille débordait de la colonne de l'éditeur.

## Revue de sprint

13 points livrés sur 13. Le module compte 8 leçons, 4 défis et 10 exercices. Unitaires 188/188 ; validation 1477 vérifications, 0 problème ; e2e 45 réussis, 5 ignorés.

## Rétrospective

**Ce qui a marché.** Regarder l'aperçu dans un vrai navigateur avant la PR : les tests passaient, mais deux défauts d'affichage n'étaient visibles qu'à l'image.

**À améliorer.** Les séries de démonstration sont linéaires : les courbes sur une heure sont plates. Une légère variation rendrait les graphiques plus parlants, à condition de garder les résultats à l'instant des requêtes.

**À essayer.** Pour AWS (F9), garder la même méthode : un simulateur fidèle aux messages d'erreur réels, puis des défis qui vérifient l'état obtenu.
