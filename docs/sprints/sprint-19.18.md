# Sprint 19.18

**Objectif** : ouvrir le module MLOps avec sa première partie : rendre un entraînement reproductible, suivre ses expériences et gérer les versions du modèle, sur le fil rouge du crédit.

| Story | Points | Statut |
|-------|--------|--------|
| #292 MLOps-1 : reproductibilité, suivi d'expériences et registre de modèles (mlops-01 à mlops-03) | 13 | Terminé |

## Conception

- **Le module en quatre parties.** Suivre et versionner (cette version), servir et tester (API, tests de modèle, Docker), surveiller (latence, dérive des données et des concepts, seuils d'alerte), gouverner (fiche de modèle, équité, RGPD et AI Act, jalon J4).
- **MLflow ne tourne pas dans Pyodide.** Comme minikeras pour Keras, miniflow reprend en Python pur, en mémoire, ce que le cours utilise : runs, paramètres non modifiables, métriques avec historique, `search_runs` en DataFrame avec filtres et tri, modèles enregistrés, registre avec versions entières et alias, chargement par `models:/nom@alias`. Le harnais l'installe seulement si le vrai MLflow est absent.
- **Deux garde-fous contre la dérive de miniflow.** Le nouveau job CI rejoue tout le code MLflow du site avec MLflow 3.19 et compare les sorties ; un test de contrat vérifie que chaque fonction, méthode et argument de miniflow existe dans MLflow avec le même nom. La comparaison porte sur la sortie standard : MLflow écrit ses messages d'information sur stderr.
- **Faits relevés sur les vrais outils.** L'empreinte MD5 de `german_credit.csv` et le fichier `.dvc` viennent de DVC 3.67.1 lancé en local ; la base SQLite par défaut, les alias à la place des stades (dépréciés depuis 2.9) et les options de `mlflow ui` / `mlflow server` viennent de MLflow 3.19.
- **Le métier d'abord.** La recherche de modèle classe les runs par le coût du jalon J1 (5 pour un mauvais payeur accepté, 1 pour un bon client refusé), pas par l'AUC ; le jeu de test n'est utilisé qu'une fois, pour départager champion et challenger.

## Journal

- 22 déc. : milestone 36 « IA · MLOps » ; issue #292 ; miniflow, harnais, vérificateur et test de contrat ; 3 leçons, 6 exercices.
- 22 déc. : le vérificateur signale 6 écarts, tous du bruit sur stderr (messages de MLflow, avertissement de SciPy) et une erreur de frappe dans un attendu : la comparaison passe à la seule sortie standard, l'environnement local est aligné sur SciPy 1.14.1.
- 22 déc. : deux exercices revus après la validation (une correction qui ne corrigeait pas tout, une ligne fautive identique à sa correction).
- 22 déc. : PR #293 ; l'audit trouve une faille de Pillow sans correctif, exception justifiée ; le test e2e échoue : miniflow importe pandas, que le worker ne chargeait pas si le code de l'élève ne le nommait pas. Corrigé, CI verte, fusionnée.
- 22 déc. : relecture avant la version : une phrase de mlops-03 citait des coûts d'une configuration abandonnée ; remplacée par les chiffres de la sortie actuelle. Version 0.78.0.

## Revue de sprint

13 points livrés sur 13. 3 leçons, 3 défis, 9 quiz, 6 exercices, 6 questions d'entretien. Validation 2106 vérifications, 0 problème ; unitaires 226/226 ; vérification MLflow 9/9 ; contrat de miniflow 26/26.

## Rétrospective

**Ce qui a marché.** Rejouer le même code avec le vrai MLflow a trouvé, avant la PR, l'écart qu'aucun test du navigateur n'aurait vu.

**À améliorer.** L'action « À essayer » du sprint précédent n'a pas été outillée : une phrase de comparaison a encore été écrite avant la mesure finale, et rattrapée seulement à la relecture.

**À essayer.** Pour MLOps-2, relire chaque chiffre cité dans le texte contre la sortie de l'extrait juste avant la PR, pas avant la version.
