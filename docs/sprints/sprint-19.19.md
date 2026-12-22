# Sprint 19.19

**Objectif** : servir le modèle de crédit derrière une API, le tester comme un modèle et pas seulement comme du code, puis le conteneuriser et le faire passer par une CI.

| Story | Points | Statut |
|-------|--------|--------|
| #295 MLOps-2 : API de prédiction, tests de modèle, Docker et CI (mlops-04 à mlops-06) | 13 | Terminé |

## Conception

- **Un service réel plutôt que des extraits.** Le code des trois leçons est celui de `exemples/service-credit` : `entrainer.py`, `app.py`, `tests/test_service.py`, `Dockerfile`, `porte_qualite.py`. Les leçons le recopient pour l'exécuter dans le navigateur ; un test unitaire refuse toute différence. Un nouveau job CI fait ce qu'un vrai projet ferait : entraîner, porte de qualité, pytest, `docker build`, démarrer le conteneur, l'interroger.
- **Docker vérifié par la CI, pas en local.** L'environnement de travail ne peut pas joindre Docker Hub : l'image n'a été construite que dans la CI. Le conteneur y répond comme le serveur uvicorn lancé en local (même version de modèle, même probabilité), et tourne avec l'utilisateur `service`.
- **Deux jeux de versions, chacun vérifié.** Le navigateur a les versions de Pyodide (FastAPI 0.116.1) ; le service a des versions récentes d'au moins deux semaines, sans faille connue (FastAPI 0.165.2, Starlette 1.10.0, uvicorn 0.56.0). Starlette 1.10 déprécie httpx pour son client de test : les tests du service utilisent httpx2, comme le demande son avertissement.
- **La version du modèle dépend de tout ce qui le change.** La première version de `entrainer.py` dérivait la version des seules données : deux modèles, avec et sans téléphone, avaient le même nom. Elle dépend maintenant des paramètres, des variables et des données.
- **Un test de comportement a changé le modèle.** Sur le modèle des leçons mlops-02 et mlops-03, changer seulement la réponse « téléphone » change 10 % des décisions. Le retrait coûte 0,025 en validation ; la leçon présente ce choix comme une règle métier, avec son prix, et le test reste pour empêcher le retour de la variable. La porte de qualité accepte cette dégradation grâce à sa marge de 0,03, et l'explique.
- **Les catégories inconnues sont refusées.** `OneHotEncoder(handle_unknown="ignore")` aurait accepté « trottinette » sans rien dire : le service contrôle les catégories contre la fiche du modèle et renvoie 422.

## Journal

- 22 déc. : issue #295 ; service, tests, Dockerfile et porte de qualité écrits et lancés en local (8 tests réussis, vrai serveur uvicorn interrogé) ; 3 leçons, 6 exercices.
- 22 déc. : l'audit lit les fichiers sans suivre leurs `-r` : les dépendances du service sont auditées dans leurs deux fichiers. Un exercice utilisait `subprocess`, absent du navigateur : réécrit avec `SystemExit`.
- 22 déc. : chiffres du texte relus contre les sorties des extraits avant la PR (action de la rétrospective 19.18) : une probabilité citée de mémoire (0,07) corrigée en 0,039.
- 22 déc. : PR #296, CI verte du premier coup (job du service compris) ; fusionnée ; version 0.79.0.

## Revue de sprint

13 points livrés sur 13. 3 leçons, 3 défis, 9 quiz, 6 exercices, 6 questions d'entretien, un service exemple vérifié de bout en bout. Validation 2121 vérifications, 0 problème ; unitaires 229/229 ; pytest du service 8/8 en local et en CI.

## Rétrospective

**Ce qui a marché.** Faire tourner le vrai service a trouvé deux défauts qu'un extrait n'aurait pas montrés : la version qui ne distinguait pas deux modèles, et l'usage de la variable téléphone.

**À améliorer.** La relecture des chiffres a encore trouvé une valeur écrite avant l'exécution. Elle a eu lieu avant la PR cette fois, mais l'écrire après aurait évité l'erreur.

**À essayer.** Pour MLOps-3, écrire les phrases chiffrées seulement après avoir exécuté l'extrait, en recopiant la sortie.
