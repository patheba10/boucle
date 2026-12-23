# Sprint 18.3

**Objectif** : livrer le module Ansible (F3) et appliquer la décision d'organisation : un cours par outil, en scindant « Exploitation » sans perdre la progression.

| Story | Points | Statut |
|-------|--------|--------|
| #186 F3 Module Ansible et scission du cours Exploitation | 8 | Terminé |

## Conception

- **Scission** :
  - `courses/ansible.js` reprend ex-08 à ex-10 et ajoute sept leçons ;
  - `courses/observabilite.js` reprend ex-01 à ex-07 et ex-11 ;
  - les fichiers de leçons historiques restent dans `courses/exploitation/` et sont filtrés par identifiant : aucun identifiant ne change, donc la progression (enregistrée par leçon) et la synchronisation sont intactes ;
  - `#exploitation` redirige vers `#observabilite` (table `ALIAS` du routeur).
- **Simulateur Ansible** :
  - rôles chargés depuis `roles/<nom>/` (tasks, handlers, defaults, vars, templates, files) ; les tâches de rôle passent avant `tasks` et gardent leur dossier pour trouver gabarits et fichiers ;
  - priorité des variables simplifiée mais dans le bon ordre (defaults < inventaire < play < vars_files < vars du rôle < -e) ;
  - Vault : en-tête et présentation d'Ansible, chiffrement simulé réversible avec un marqueur qui détecte un mauvais mot de passe. Ce n'est pas de la cryptographie : il s'agit d'apprendre le flux (chiffrer, versionner, déchiffrer à l'exécution) ;
  - `no_log` remplace la sortie par « censored », y compris en erreur et en mode verbeux.
- **Défis** : chaque défi relance le playbook pour exiger l'idempotence ; le défi Vault exige en plus que le secret n'apparaisse jamais dans la sortie, même avec `-v` (nouveau critère `outLacks`).

## Journal

- 11 déc. : milestone « Module Ansible », issue #186.
- 11 déc. : parité navigateur en échec sur an-02 : le fichier du défi se trouvait dans un dossier absent, créé par root. L'écriture est corrigée dans `runScriptTests` et la structure du rôle est complétée.
- 11 déc. : CodeQL signale une expression régulière construite sans échappement complet (nom de module) ; correction par une fonction `litteral`, appliquée aussi au nom de rôle.
- 11 déc. : PR #187, CI verte, fusionnée ; version 0.49.0.

## Revue de sprint

8 points livrés sur 8. Le cours Ansible compte 10 leçons (dont 6 défis vérifiés par idempotence) et 13 exercices courts. Le cours « Observabilité et SRE » prépare F7. Tests : 6 unitaires, 1 e2e, suite e2e complète verte (40). Validation : 1390 vérifications, 0 problème.

## Rétrospective

**Ce qui a marché.** Filtrer les leçons historiques par identifiant plutôt que les déplacer : la scission tient en deux fichiers d'entrée et une redirection.

**Ce qui a coincé.** La validation et le navigateur ont tous deux vu l'erreur EACCES, mais seulement en lançant la validation complète : à faire avant chaque PR, pas seulement les tests unitaires.

**À essayer.** Pour Kubernetes (F4), relire les défis existants pour placer les exercices « ligne fautive » sur de vrais manifestes du cours.
