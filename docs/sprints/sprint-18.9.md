# Sprint 18.9

**Objectif** : module AWS (F9) : coûts et Lambda dans le compte simulé, puis les leçons manquantes du cours AWS.

| Story | Points | Statut |
|-------|--------|--------|
| #214 F9a Coûts et Lambda dans le compte AWS simulé | 8 | Terminé |
| #216 F9b Compléments du cours AWS | 5 | Terminé |

## Conception

- **Étendre, ne pas remplacer.** Le cours AWS avait déjà un compte simulé (IAM, VPC, EC2, S3, CloudWatch). Les nouvelles commandes s'y branchent par un registre d'opérations supplémentaires, avec les mêmes droits IAM et le même sous-ensemble JMESPath.
- **L'argent d'abord.** Sur un vrai compte, l'erreur coûteuse est la ressource oubliée. D'où deux défis : poser un budget avec alertes réelles et prévues, puis retrouver par Cost Explorer une NAT Gateway et des adresses IP oubliées, les supprimer dans le bon ordre, sans toucher à la production.
- **Lambda exécutée pour de vrai.** Le handler Python de l'élève est interprété : la réponse, les `print` dans les journaux et les exceptions (avec la ligne fautive) viennent de son code. Les pièges réels sont reproduits : `fileb://`, `--cli-binary-format`, rôle sans confiance ni droit d'écrire les journaux, environnements Python obsolètes.
- **EKS reste optionnel.** La leçon explique le coût au repos (plan de contrôle, NAT, nœuds) et la suppression ; kind reste le chemin principal du parcours, sans dépense.

## Journal

- 12 déc. : milestone « Module AWS : coûts et Lambda », issue #214. Un premier simulateur écrit à part a été abandonné au profit de l'extension de l'existant. PR #215 : CodeQL a signalé un `includes` sur le nom du service Lambda (faux positif, tableau et non URL), remplacé par une comparaison stricte ; CI verte, fusionnée.
- 12 déc. : issue #216 ; PR #217, CI verte, fusionnée ; version 0.55.0.

## Revue de sprint

13 points livrés sur 13. Le cours AWS passe de 12 à 19 leçons, avec 3 nouveaux défis et 6 exercices. Unitaires 192/192 ; validation 1489 vérifications, 0 problème ; e2e 46 réussis, 5 ignorés.

## Rétrospective

**Ce qui a marché.** Le test e2e qui tape les commandes Lambda dans le terminal vérifie toute la chaîne, de l'archive au montant calculé par le handler.

**À améliorer.** Lire le code existant avant d'écrire un simulateur : une demi-journée a été perdue sur un doublon.

**À essayer.** Pour le projet fil rouge (F10), réutiliser les leçons existantes comme étapes plutôt que d'écrire de nouveaux simulateurs.
