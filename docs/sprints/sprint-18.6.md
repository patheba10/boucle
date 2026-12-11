# Sprint 18.6

**Objectif** : module Argo CD (F6), du simulateur GitOps au cours complet.

| Story | Points | Statut |
|-------|--------|--------|
| #199 F6a Simulateur Argo CD et dépôt GitOps | 8 | Terminé |
| #201 F6b Cours Argo CD | 5 | Terminé |

## Conception

- **Un git dans le terminal Linux.** Le simulateur Git existant vit dans son propre terminal ; Argo CD a besoin de Git *et* de kubectl dans la même session. Un petit git, limité à la branche main, suffit au flux GitOps : modifier, commiter, pousser, annuler par `git revert`. Les branches restent dans le cours Git.
- **Le dépôt distant est l'état voulu.** Argo CD lit le dépôt distant, pas la copie locale : un commit non poussé ne déploie rien, comme en vrai.
- **Contrôleur fidèle aux règles d'Argo CD** : suivi par le label `app.kubernetes.io/instance`, comparaison champ par champ de l'état voulu, santé (Healthy, Progressing, Degraded, Missing), synchronisation automatique une fois par nouveau commit, `selfHeal` sur toute dérive, `prune` seulement si demandé, retour arrière refusé en automatique, finalizer de suppression en cascade.
- **Boucle de réconciliation** : le contrôleur passe avant chaque commande kubectl, git ou argocd. Avec `selfHeal`, une modification manuelle est donc annulée à la commande suivante, l'équivalent des quelques secondes du vrai contrôleur.
- **Helm réutilisé** : les charts du dépôt sont rendus par le moteur Helm du sprint 18.5, et le chart de la boutique du cours Helm sert d'exemple de production.
- Les Applications sont de vrais objets du cluster : `kubectl apply` d'une Application avant l'installation donne l'erreur de CRD absente.

## Journal

- 11 déc. : milestone « Module Argo CD », issue #199 ; PR #200. CodeQL signale deux faux positifs (comparaison de chaîne sur le finalizer) et deux remplacements inutiles : corrigés. La liste de précache avait été générée avec des fichiers du cours non commités : régénérée. CI verte, fusionnée.
- 11 déc. : issue #201 ; PR #202, CI verte, fusionnée ; version 0.52.0.

## Revue de sprint

13 points livrés sur 13. Le cours compte 11 leçons, 7 défis et 11 exercices. Unitaires 179/179 ; validation 1446 vérifications, 0 problème ; e2e 43 réussis, 5 ignorés.

## Rétrospective

**Ce qui a marché.** Écrire d'abord un scénario complet (installation, sync, commit, dérive, prune, revert) comme script d'essai : il a donné presque tels quels les tests unitaires et les défis.

**À améliorer.** Travailler sur deux branches empilées avec des fichiers non commités a faussé la liste de précache de la première PR. Régénérer la précache sur une copie de travail propre avant chaque commit de moteur.

**À essayer.** Pour Prometheus (F7), réutiliser le Prometheus simulé du cours Observabilité et lui ajouter la configuration de collecte (cibles, `up`), les exporters et Alertmanager.
