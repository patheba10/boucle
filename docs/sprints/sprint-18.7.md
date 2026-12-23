# Sprint 18.7

**Objectif** : module Prometheus (F7) : collecte, exporters et Alertmanager dans le simulateur, puis les leçons.

| Story | Points | Statut |
|-------|--------|--------|
| #204 F7a Collecte, exporters et Alertmanager simulés | 8 | Terminé |
| #206 F7b Module Prometheus du cours Observabilité | 5 | Terminé |

## Conception

- **Pas de nouveau cours.** Le cours Observabilité contenait déjà PromQL, les alertes et les tableaux de bord ; le module Prometheus s'y insère (pm-00 à pm-06) autour des leçons existantes, sans changer leurs identifiants.
- **La configuration décide de ce qui est collecté.** Les séries de démonstration (la boutique et ses nœuds) ne sont plus servies telles quelles : elles passent par les cibles de `prometheus.yml`. Retirer un job fait disparaître ses séries, ajouter une cible locale l'interroge vraiment.
- **Cibles locales réelles.** Une cible `localhost:…` est interrogée sur son `/metrics` par le réseau simulé du terminal : arrêter le service donne « connection refused », un mauvais chemin « HTTP status 404 », une sortie mal formée « text format parsing error ». node_exporter et l'API de la boutique exposent un vrai format d'exposition.
- **Alertmanager complet sur le trajet d'une alerte** : Prometheus n'envoie ses alertes que si `alerting.alertmanagers` le déclare ; la configuration n'est prise en compte qu'au redémarrage ; routage, inhibitions et silences suivent les règles d'Alertmanager 0.27.
- **Compatibilité** : la configuration par défaut est identique à l'ancienne ; les résultats des leçons PromQL ne changent pas (vérifié par la validation de toutes les solutions).

## Journal

- 11 déc. : milestone « Module Prometheus », issue #204 ; PR #205. CodeQL signale un échappement incomplet dans un message d'erreur : remplacé par `JSON.stringify`. CI verte, fusionnée.
- 11 déc. : issue #206 ; PR #207, CI verte, fusionnée ; version 0.53.0.

## Revue de sprint

13 points livrés sur 13. Le module compte 7 leçons, 3 défis et 9 exercices. Unitaires 184/184 ; validation 1461 vérifications, 0 problème ; e2e 44 réussis, 5 ignorés.

## Rétrospective

**Ce qui a marché.** Faire passer les séries existantes par la configuration plutôt que d'ajouter un second mécanisme : un seul modèle, et les anciennes leçons servent de test de non-régression.

**À améliorer.** Les configurations par défaut sont copiées dans le contenu du cours (le contenu ne doit pas importer le simulateur) ; un test unitaire vérifie maintenant qu'elles restent identiques.

**À essayer.** Pour Grafana (F8), rendre un tableau de bord JSON avec le moteur PromQL existant, en réutilisant la collecte de ce sprint.
