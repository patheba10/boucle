# Sprint 18.10

**Objectif** : projet fil rouge (F10) qui assemble les neuf outils du parcours, et sa place dans la feuille de route DevOps.

| Story | Points | Statut |
|-------|--------|--------|
| #219 F10 Projet fil rouge et feuille de route DevOps | 3 | Terminé |

## Conception

- **Assembler, pas recoder.** Le fil rouge n'ajoute aucun simulateur : chaque jalon renvoie aux leçons qui l'enseignent déjà (Ansible, Jenkins, Docker, Helm, Argo CD, Prometheus, Grafana, AWS). Le projet vit dans la page Projets, comme décidé en début de chantier ; les mini-projets restent en fin de module.
- **Gratuit par défaut.** Le chemin principal tourne sur la machine de l'élève (kind, Jenkins en conteneur, registre local ou GHCR). EKS est le dernier jalon, marqué optionnel et payant, avec le budget et ses alertes comme prérequis et la destruction comme livrable.
- **Des critères vérifiables.** Aucun @@kubectl apply@@ manuel, image étiquetée par SHA, retour arrière par @@git revert@@ en moins de 5 minutes, reconstruction complète depuis le README.
- La feuille de route DevOps gagne un nœud « Cloud AWS » et une dernière étape « Projet fil rouge » qui pointe vers le projet.

## Journal

- 12 déc. : milestone « Projet fil rouge DevOps », issue #219 ; PR #220, CI verte, fusionnée ; version 0.56.0.

## Revue de sprint

3 points livrés sur 3. Les neuf outils demandés le 6 décembre sont intégrés (F0 à F10). Validation 1490 vérifications, 0 problème ; unitaires 192/192 ; e2e 47 réussis, 5 ignorés.

## Rétrospective

**Ce qui a marché.** Avoir décidé dès le départ où vivent les mini-projets et le fil rouge : ce sprint n'a demandé aucun choix d'architecture.

**À améliorer.** Les jalons du fil rouge se cochent à la main ; rien ne vérifie le travail réel de l'élève.

**À essayer.** Ensuite : passe mobile et ergonomie sur les nouveaux modules, et traiter les pull requests Dependabot en attente.
