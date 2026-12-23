/* Cours Docker — leçons du gabarit de module (F1) : à quoi ça sert, pièges et erreurs classiques, mini-projet. */
import { R } from "./commun.js";

export const aQuoiCaSert = {
  id: "dk-00", section: "Premiers pas", title: "À quoi sert Docker ?", xp: 40, theoryOnly: true,
  theory: R`<p><strong>Le problème.</strong> Une application ne tourne jamais seule : il lui faut une version précise de Python, des bibliothèques, des variables de configuration, parfois des outils système. Sur le poste du développeur, tout est là. Sur le serveur de test, il manque une bibliothèque ; en production, la version de Python diffère. C'est le fameux « ça marche sur ma machine ».</p>
<p><strong>La réponse de Docker.</strong> On décrit une fois, dans un <strong>Dockerfile</strong>, tout ce dont l'application a besoin. Docker en fait une <strong>image</strong> : un paquet immuable, identifié par un tag et une empreinte. Cette même image tourne ensuite partout où Docker tourne, sous forme de <strong>conteneurs</strong> : sur ton PC, dans la CI, en production.</p>
<p><strong>Sa place dans la chaîne de livraison :</strong></p>
<ol><li><strong>Code</strong> : le Dockerfile est versionné avec l'application, dans Git.</li>
<li><strong>Build</strong> : la CI (GitHub Actions, Jenkins) construit l'image, la teste, puis la pousse dans un <strong>registre</strong> (GHCR, Docker Hub, ECR).</li>
<li><strong>Déploiement</strong> : un orchestrateur (Kubernetes, ECS) tire l'image du registre et lance les conteneurs. On ne reconstruit jamais en production : on déploie l'image déjà testée.</li>
<li><strong>Surveillance</strong> : Prometheus mesure les conteneurs ; en cas de problème, on redéploie l'image précédente.</li></ol>
<p><strong>Ce que Docker ne fait pas.</strong> Il ne répartit pas les conteneurs sur plusieurs machines, ne les relance pas si un serveur tombe et ne gère pas les mises à jour progressives : c'est le rôle de Kubernetes. Docker Compose, lui, décrit une pile de plusieurs conteneurs sur <em>une</em> machine : idéal pour le développement et les tests.</p>
<p>Dans ce cours : lancer des conteneurs, écrire des Dockerfile, relier une API à sa base avec Compose, puis livrer l'image. Pour installer Docker sur ta machine, suis le <a href="#installer-devops">guide des outils DevOps</a>.</p>`,
  quiz: [
    { q: "Pourquoi déploie-t-on en production l'image construite par la CI, sans la reconstruire ?", options: ["Reconstruire est interdit par Docker", "C'est exactement l'image testée : une reconstruction pourrait tirer d'autres versions de dépendances", "Le registre est plus rapide que le build", "Pour économiser de la place disque"], answer: 1, explain: "Une image est immuable et identifiée par son empreinte : ce qui a passé les tests est ce qui tourne en production." },
    { q: "Ton application doit tourner sur trois serveurs et redémarrer seule si l'un tombe. Quel outil s'en charge ?", options: ["Le Dockerfile", "Docker Compose", "Un orchestrateur comme Kubernetes", "Le registre d'images"], answer: 2, explain: "Docker lance des conteneurs sur une machine ; répartir, surveiller et relancer sur plusieurs machines est le travail d'un orchestrateur." },
    { q: "Où vit le Dockerfile d'une application ?", options: ["Dans le registre, à côté de l'image", "Dans le dépôt Git de l'application, versionné avec le code", "Sur le serveur de production", "Dans la configuration de Docker Desktop"], answer: 1, explain: "La recette évolue avec le code : on la relit en revue de code comme le reste." }
  ]
};

export const pieges = {
  id: "dk-13", section: "Pièges et erreurs classiques", title: "Pièges et erreurs classiques avec Docker", xp: 70, theoryOnly: true,
  theory: R`<p>Les erreurs qui reviennent le plus souvent, en revue de code comme en incident. Pour chacune : le symptôme, la cause, la correction.</p>
<div class="qa">
<details><summary>L'image change toute seule d'une semaine à l'autre</summary><p><strong>Cause :</strong> @@FROM python:latest@@ ou une base sans version. Le tag @@latest@@ bouge à chaque publication : le même Dockerfile ne donne plus la même image. <strong>Correction :</strong> une base fixée (@@python:3.12-slim@@), voire épinglée par empreinte (@@@sha256:…@@), mise à jour volontairement (Dependabot sait le faire).</p></details>
<details><summary>Le conteneur tourne, mais rien ne répond sur le port publié</summary><p><strong>Cause :</strong> le serveur écoute sur @@127.0.0.1@@, l'interface locale du conteneur. <strong>Correction :</strong> écouter sur @@0.0.0.0@@. Vérifie aussi l'ordre de @@-p hôte:conteneur@@.</p></details>
<details><summary>L'API n'atteint pas la base : « connection refused » sur localhost</summary><p><strong>Cause :</strong> dans un conteneur, @@localhost@@ désigne le conteneur lui-même, pas la base. <strong>Correction :</strong> le nom du service ou du conteneur sur un réseau commun (@@db:5432@@).</p></details>
<details><summary>Un mot de passe se retrouve dans l'image</summary><p><strong>Cause :</strong> @@ENV@@, @@ARG@@ ou un fichier @@.env@@ copié par @@COPY . .@@. Les couches se lisent avec @@docker history@@ ou en extrayant l'image, même si un @@RUN rm@@ supprime le fichier ensuite. <strong>Correction :</strong> les secrets arrivent à l'exécution (variables d'environnement, secrets Compose ou Kubernetes), et @@.env@@ va dans @@.dockerignore@@.</p></details>
<details><summary>Chaque build réinstalle toutes les dépendances</summary><p><strong>Cause :</strong> @@COPY . .@@ avant @@RUN pip install@@ : la moindre modification du code invalide le cache de l'installation. <strong>Correction :</strong> copier d'abord le fichier de dépendances, installer, puis copier le code.</p></details>
<details><summary>Les données de la base disparaissent après @@docker compose down@@</summary><p><strong>Cause :</strong> pas de volume sur le dossier de données ; ou @@docker compose down -v@@, qui supprime les volumes. <strong>Correction :</strong> un volume nommé sur @@/var/lib/postgresql/data@@, et @@-v@@ seulement quand on veut vraiment repartir de zéro.</p></details>
<details><summary>@@docker stop@@ attend 10 secondes avant de tuer le conteneur</summary><p><strong>Cause :</strong> @@CMD@@ en forme « shell » (@@CMD uvicorn main:app@@) : le processus principal est @@/bin/sh@@, qui ne transmet pas SIGTERM à l'application. <strong>Correction :</strong> la forme JSON (@@CMD ["uvicorn", "main:app"]@@), pour que l'application soit le PID 1.</p></details>
<details><summary>L'API démarre avant que la base soit prête</summary><p><strong>Cause :</strong> @@depends_on@@ seul attend que le conteneur <em>démarre</em>, pas que la base accepte les connexions. <strong>Correction :</strong> un @@healthcheck@@ sur la base et @@condition: service_healthy@@ ; et une application qui réessaie de se connecter.</p></details>
<details><summary>L'image pèse 1,2 Go</summary><p><strong>Cause :</strong> une base complète, les outils de compilation et les caches laissés dans l'image. <strong>Correction :</strong> base slim, construction multi-étapes, @@--no-cache-dir@@, @@.dockerignore@@ (@@.git@@, @@.venv@@, données de test).</p></details>
</div>`,
  quiz: [
    { q: "Ton Dockerfile contient RUN rm .env juste après COPY . . : le secret a-t-il disparu de l'image ?", options: ["Oui, le fichier est supprimé", "Non : il reste dans la couche créée par COPY, lisible par quiconque récupère l'image", "Oui, si l'image est privée", "Seulement avec une construction multi-étapes"], answer: 1, explain: "Chaque instruction ajoute une couche ; supprimer un fichier plus tard le masque sans l'effacer des couches précédentes. Il faut l'exclure avec .dockerignore." },
    { q: "Dans compose.yaml, l'API a depends_on: [db]. Au démarrage, elle échoue une fois sur deux à se connecter. Pourquoi ?", options: ["Compose lance les services dans le désordre", "depends_on attend le démarrage du conteneur db, pas que PostgreSQL accepte les connexions", "Le réseau n'est pas encore créé", "Il manque ports sur db"], answer: 1, explain: "Il faut un healthcheck sur db et condition: service_healthy, ou une application qui réessaie." },
    { q: "Quelle commande efface les données d'une base gérée par Compose ?", options: ["docker compose stop", "docker compose down", "docker compose down -v", "docker compose restart"], answer: 2, explain: "down supprime conteneurs et réseau mais garde les volumes ; -v supprime aussi les volumes nommés." }
  ]
};

export const miniProjet = {
  id: "dk-14", section: "Mini-projet", title: "Mini-projet : conteneuriser une API et sa base", xp: 150, theoryOnly: true,
  theory: R`<p><strong>Objectif.</strong> Sur ta machine, livrer une API FastAPI et sa base PostgreSQL qui démarrent avec une seule commande, avec une image propre, prête à passer en CI. C'est un dépôt à montrer en entretien.</p>
<p><strong>Ce que tu construis :</strong></p>
<ol><li>Une API FastAPI avec trois routes : @@GET /health@@, @@GET /articles@@ et @@POST /articles@@, qui lisent et écrivent dans PostgreSQL. Prends l'API des leçons précédentes ou un de tes projets.</li>
<li>Un <strong>Dockerfile multi-étapes</strong> : dépendances construites dans une première étape, image finale @@python:3.12-slim@@, utilisateur non root, @@CMD@@ en forme JSON, écoute sur @@0.0.0.0@@.</li>
<li>Un <strong>@@.dockerignore@@</strong> qui exclut au moins @@.git@@, @@.venv@@, @@__pycache__@@ et @@.env@@.</li>
<li>Un <strong>@@compose.yaml@@</strong> : l'API et @@postgres:16@@, un volume nommé pour les données, un @@healthcheck@@ sur la base et @@condition: service_healthy@@, le mot de passe lu dans @@.env@@ (non versionné), l'API publiée sur le port 8000.</li>
<li>Un <strong>README</strong> : démarrer (@@docker compose up -d --build@@), tester, arrêter, et la taille de l'image.</li></ol>
<p><strong>Liste de vérification</strong>, à cocher avant de dire « fini » :</p>
~~~bash
docker compose up -d --build
docker compose ps                      # les deux services « healthy » ou « running »
curl -s localhost:8000/health          # {"status":"ok"}
curl -s -X POST localhost:8000/articles -H 'content-type: application/json' -d '{"titre":"test"}'
docker compose down && docker compose up -d
curl -s localhost:8000/articles        # l'article est toujours là : le volume fonctionne
docker image ls                        # image de l'API sous 200 Mo
docker run --rm --entrypoint id <image-de-l-api>   # uid différent de 0
docker history <image-de-l-api>        # aucune couche ne contient le mot de passe
~~~
<p><strong>Pour aller plus loin :</strong> analyse l'image avec @@hadolint@@ (Dockerfile) et @@trivy image@@ (vulnérabilités), puis ajoute un workflow qui construit et pousse l'image sur GHCR à chaque push sur @@main@@ (leçon @@dk-10@@). Ce dépôt sert de base au projet fil rouge DevOps.</p>`,
  practice: { title: "Montrer ton travail", body: R`<p>Publie le dépôt sur GitHub avec le README et une capture de @@docker compose ps@@. En entretien, sois prêt à expliquer trois choix : l'ordre des instructions (cache), la construction multi-étapes (taille, surface d'attaque) et le healthcheck (ordre de démarrage).</p>` },
  quiz: [
    { q: "Comment prouver que les données survivent à un redémarrage de la pile ?", options: ["docker compose restart api", "Écrire un article, docker compose down puis up, et relire l'article", "Regarder docker volume ls", "Relancer le build"], answer: 1, explain: "down supprime les conteneurs ; si l'article est encore là après up, c'est bien le volume qui garde les données." },
    { q: "docker run --rm --entrypoint id <image> affiche uid=0(root). Que manque-t-il au Dockerfile ?", options: ["Un EXPOSE", "Une instruction USER vers un utilisateur non root", "Un HEALTHCHECK", "Une étape de build"], answer: 1, explain: "Sans USER, le conteneur tourne en root : une faille dans l'application donne alors les droits root dans le conteneur." }
  ]
};
