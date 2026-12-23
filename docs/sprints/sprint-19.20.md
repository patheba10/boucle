# Sprint 19.20

**Objectif** : surveiller le service de crédit en production : le service lui-même (journaux, latence), les données qu'il reçoit, la qualité de ses décisions, et quoi faire quand une alerte sonne.

| Story | Points | Statut |
|-------|--------|--------|
| #298 MLOps-3 : journaux, dérive des données, dérive de concept, alertes (mlops-07 à mlops-10) | 13 | Terminé |

## Conception

- **Le service journalise vraiment.** Un middleware ASGI pur (pas `@app.middleware`, qui passe par des tâches anyio que le client de test du navigateur ne sait pas exécuter) écrit une ligne JSON par requête : route, statut, latence, version du modèle, jamais le dossier. Le job CI cherche cette ligne dans les journaux du conteneur ; uvicorn tourne avec `--no-access-log` pour ne pas doubler chaque requête.
- **Une production simulée, dite comme telle.** Les mois de production sont tirés de German Credit avec des graines ; la dérive de concept est un choc de +0,9 sur le logit à partir du mois 4. Le texte l'annonce, et l'estimation de la recalibration (+1,01) se compare à ce choc connu.
- **Ce que la surveillance ne voit pas.** La leçon mlops-08 montre qu'une hausse de 10 % des montants se confond avec le bruit d'un mois de 300 dossiers, et qu'une hausse de 2 % sur 20 000 dossiers est « significative » sans importance ; la leçon mlops-09, que les entrées et les scores restent stables pendant une dérive de concept, et que les défauts ne s'observent que chez les acceptés.
- **Réagir n'est pas forcément réentraîner.** Le choc simulé touche tout le monde de la même façon : une recalibration suffit, et le texte dit quand elle ne suffirait pas. Le modèle recalibré refuse 81 % des dossiers : la leçon présente ce chiffre comme une décision commerciale autant que statistique.
- **Un outil pour la copie du service.** `scripts/copier_service_mlops.py` met à jour les constantes des leçons après toute modification du service ; le test unitaire indique de le lancer.

## Journal

- 22 déc. : issue #298 ; middleware de journal ajouté au service, testé avec uvicorn (trois requêtes, trois lignes) et pytest ; 4 leçons, 8 exercices.
- 22 déc. : relecture des chiffres contre les sorties : sept passages corrigés (p99, budget consommé, PSI et p-valeur de novembre, taux observés, nombre d'alertes) et deux résultats attendus de défis, tous écrits avant l'exécution.
- 22 déc. : PR #299, CI verte ; fusionnée ; version 0.80.0.

## Revue de sprint

13 points livrés sur 13. 4 leçons, 4 défis, 12 quiz, 8 exercices, 8 questions d'entretien. Validation 2143 vérifications, 0 problème ; unitaires 229/229 ; pytest du service 8/8.

## Rétrospective

**Ce qui a marché.** Relire chaque chiffre contre la sortie a attrapé toutes les erreurs avant la PR.

**À améliorer.** L'action « À essayer » du sprint 19.19 n'a pas été suivie : le texte a encore été écrit avant d'exécuter les extraits, d'où neuf corrections. La relecture rattrape l'erreur, elle ne l'évite pas.

**À essayer.** Pour MLOps-4, écrire d'abord le code des extraits et des défis, l'exécuter, puis rédiger le texte et les résultats attendus à partir de la sortie, dans cet ordre.
