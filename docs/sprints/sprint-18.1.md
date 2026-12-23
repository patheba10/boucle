# Sprint 18.1

**Objectif** : poser le socle des modules DevOps (F0) et livrer le premier module complet, Docker (F1), selon le plan d'intégration des 9 outils DevOps/Cloud.

| Story | Points | Statut |
|-------|--------|--------|
| #174 F0-1 Exercice « ligne fautive » et exercices YAML, Dockerfile, PromQL | 3 | Terminé |
| #175 F0-2 Guide « Installer les outils DevOps » | 3 | Terminé |
| #178 F1 Module Docker complet | 5 | Terminé |

## Conception

- **Constat de départ** : 6 des 9 outils avaient déjà un cours et un simulateur (Docker, Kubernetes, Ansible, Prometheus, AWS, en partie Helm). Le plan complète ces cours selon un même gabarit, et crée Jenkins, Helm, Argo CD et Grafana.
- **Gabarit de module** :
  - une leçon « À quoi ça sert » qui place l'outil dans la chaîne code → build → déploiement → surveillance ;
  - des leçons courtes avec exercices ;
  - une leçon « Pièges et erreurs classiques » (symptôme, cause, correction) ;
  - un mini-projet sur machine, avec une liste de vérification ;
  - des questions d'entretien avec réponses modèles.
- **Exercice « ligne fautive »** : l'élève clique la ligne qui casse le fichier. Le diagnostic indique « plus haut » ou « plus bas », l'indice donne une plage de trois lignes, et la correction s'affiche après coup.
- **Exercices sur fichiers non exécutables** (YAML, Dockerfile, PromQL, JSON) : la validation analyse le code complété ou corrigé avec les analyseurs déjà présents (js-yaml, `parseDockerfile`, `parse` de PromQL). Pour bash, texte, Groovy ou HCL, seule la structure est contrôlée.
- **Guide d'installation** : Windows d'abord (WSL 2), options gratuites uniquement ; les services AWS facturés même en essai (NAT Gateway, plan de contrôle EKS, IP élastique) sont signalés. Les conditions de l'offre gratuite AWS (crédits, 6 mois, depuis juillet 2025) ont été vérifiées sur les pages d'AWS.
- **Ordre des leçons Docker** : dk-00 en tête, pièges et mini-projet avant l'entretien. Les identifiants existants ne changent pas, donc la progression est conservée.

## Journal

- 11 déc. : milestones « Modules DevOps : socle » et « Module Docker », issues #174, #175, #178.
- 11 déc. : PR #176 (ligne fautive), CI verte, fusionnée.
- 11 déc. : PR #177 (guide), CI verte, fusionnée.
- 11 déc. : PR #179 (module Docker), CI verte, fusionnée ; version 0.47.0.

## Revue de sprint

11 points livrés sur 11. Le module Docker suit le gabarit complet : 15 leçons, 18 exercices courts, pièges, mini-projet, 13 questions d'entretien. Validation : 1338 vérifications, 0 problème.

## Rétrospective

**Ce qui a marché.** Réutiliser les analyseurs des simulateurs pour valider les exercices DevOps : aucun nouveau code de validation par langage.

**Ce qui a coincé.** La validation locale échouait sur deux leçons API faute des paquets Python de la CI : il faut installer `requirements.txt` avant de valider en local.

**À essayer.** Pour Jenkins (F2), écrire le moteur et ses tests avant les leçons, comme pour le simulateur GitHub Actions.
