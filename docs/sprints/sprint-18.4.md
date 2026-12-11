# Sprint 18.4

**Objectif** : compléter le module Kubernetes (F4) selon le gabarit de module.

| Story | Points | Statut |
|-------|--------|--------|
| #189 F4 Module Kubernetes complet | 5 | Terminé |

## Conception

- Le cours avait déjà 12 leçons et un cluster kind simulé. Le fragment ajoute ce que le gabarit demande :
  - « À quoi ça sert » en tête du cours ;
  - « Pièges » et mini-projet avant l'entretien ;
  - des exercices courts sur chaque leçon pratique.
- **Exercices sur de vrais manifestes** : chaque « ligne fautive » reprend une panne que le simulateur sait reproduire dans les défis (selector, `targetPort`, OOMKilled) ou un piège de revue de code (`latest`, Secret en base64). Le code corrigé est analysé par la validation.
- **Mini-projet** : tout sur kind, gratuit, avec la configuration `extraPortMappings` pour l'Ingress et `kind load docker-image` pour se passer de registre.
- La partie Helm de k8s-11 reste en place jusqu'au module Helm (F5), pour ne pas laisser de trou entre deux versions.

## Journal

- 11 déc. : milestone « Module Kubernetes », issue #189.
- 11 déc. : PR #190, CI verte, fusionnée ; version 0.50.0.

## Revue de sprint

5 points livrés sur 5. Le cours compte 15 leçons et 14 exercices courts. Validation : 1403 vérifications, 0 problème ; e2e `test_module_kubernetes`.

## Rétrospective

**Ce qui a marché.** Réutiliser les pannes déjà simulées dans les défis pour les exercices : un même concept, vu en lecture puis en pratique.

**À essayer.** Pour Helm (F5), commencer par le moteur de gabarits et ses tests, comme pour Jenkins, puis brancher la commande `helm` sur le cluster simulé existant.
