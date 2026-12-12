/* Exercices courts du bloc DevOps. En Python, chaque réponse est vérifiée par exécution ; en YAML, Dockerfile ou
   PromQL (champ lang), le code complété ou corrigé doit s'analyser sans erreur (scripts/validate.mjs). */
const R = (s, ...v) => String.raw(s, ...v).replace(/€\{/g, "${"); // €{ … } : un ${ … } de Groovy

export default {
  "dk-00": [
    { type: "ordre", lang: "text", consigne: "Remets dans l'ordre le trajet d'une modification, du commit à la surveillance.", lignes: [
      "git push : le Dockerfile et le code arrivent dans le dépôt",
      "la CI construit l'image et lance les tests dedans",
      "la CI pousse l'image testée dans le registre",
      "Kubernetes tire l'image du registre et lance les conteneurs",
      "Prometheus mesure les conteneurs en production"],
      explain: "Code, build, déploiement, surveillance : l'image est construite une seule fois par la CI, puis la même image est déployée et surveillée." }
  ],
  "dk-01": [
    { type: "ordre", lang: "bash", consigne: "Télécharge nginx, lance-le sur le port 8080, vérifie qu'il répond, puis fais le ménage.", lignes: [
      "docker pull nginx:1.27-alpine",
      "docker run -d --name web -p 8080:80 nginx:1.27-alpine",
      "curl -s localhost:8080",
      "docker stop web",
      "docker rm web"],
      explain: "On arrête un conteneur avant de le supprimer (ou @@docker rm -f@@ fait les deux). @@-p 8080:80@@ relie le port 8080 de la machine au port 80 du conteneur." }
  ],
  "dk-02": [
    { type: "trous", lang: "bash", consigne: "Suis les journaux du conteneur web en continu, ouvre un shell dedans, puis liste aussi les conteneurs arrêtés.", code: R`docker ⟦logs⟧ -f web
docker ⟦exec⟧ -it web sh
docker ps ⟦-a§--all⟧`,
      explain: "@@logs -f@@ suit la sortie du processus principal ; @@exec -it@@ lance une commande dans un conteneur qui tourne ; @@ps -a@@ montre aussi les conteneurs arrêtés et leur code de sortie." }
  ],
  "dk-03": [
    { type: "trous", lang: "bash", consigne: "Donne à l'image locale api:1.0 le nom qu'elle aura sur GHCR, puis affiche les couches qui la composent.", code: R`docker ⟦tag§image tag⟧ api:1.0 ghcr.io/ton-pseudo/api:1.0
docker ⟦history§image history⟧ api:1.0`,
      explain: "Un tag n'est qu'un nom de plus pour la même image (même empreinte). @@docker history@@ liste les couches, avec l'instruction qui a créé chacune et sa taille." }
  ],
  "dk-05": [
    { type: "ordre", lang: "docker", consigne: "Ordonne ce Dockerfile pour qu'une modification du code ne réinstalle pas les dépendances.", lignes: [
      "FROM python:3.12-slim",
      "WORKDIR /app",
      "COPY requirements.txt .",
      "RUN pip install --no-cache-dir -r requirements.txt",
      "COPY . .",
      'CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]'],
      explain: "Le cache s'arrête à la première instruction dont l'entrée change. Les dépendances changent rarement : elles passent avant le code, qui change à chaque commit." },
    { type: "ligne", lang: "text", consigne: "Avec ce @@.dockerignore@@, @@docker build@@ échoue sur @@pip install -r requirements.txt@@ : « No such file or directory ». Quelle ligne en est la cause ?", code: R`.git
.venv
__pycache__/
*.txt
tests/`, ligne: 4, correction: "*.log",
      explain: "@@*.txt@@ exclut aussi @@requirements.txt@@ du contexte de construction : @@COPY@@ ne le trouve plus. Exclure les journaux (@@*.log@@), ou ajouter l'exception @@!requirements.txt@@." }
  ],
  "dk-06": [
    { type: "trous", lang: "docker", consigne: "Construction multi-étapes : récupère les paquets construits dans l'étape build, puis fais tourner l'application sans les droits root.", code: R`FROM python:3.12 AS build
WORKDIR /app
COPY requirements.txt .
RUN pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt

FROM python:3.12-slim
WORKDIR /app
COPY ⟦--from=build⟧ /wheels /wheels
RUN pip install --no-cache-dir /wheels/* && rm -rf /wheels
COPY . .
⟦USER⟧ 1000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]`,
      explain: "@@COPY --from=build@@ copie depuis l'étape nommée : compilateurs et caches restent dans l'étape build, absente de l'image finale. @@USER 1000@@ fait tourner les instructions suivantes et le conteneur sous un utilisateur non root." },
    { type: "ligne", lang: "docker", consigne: "Ce Dockerfile part en revue de code. Quelle ligne doit être refusée ?", code: R`FROM python:3.12-slim
WORKDIR /app
ENV API_KEY=sk-live-4f9a2c7e1b
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["python", "main.py"]`, ligne: 3, correction: "# API_KEY arrive à l'exécution : docker run -e API_KEY ...",
      explain: "Une valeur dans @@ENV@@ est gravée dans l'image : n'importe qui la lit avec @@docker inspect@@ ou @@docker history@@. Les secrets se passent au lancement du conteneur." }
  ],
  "dk-07": [
    { type: "trous", lang: "bash", consigne: "Crée un réseau, lance PostgreSQL dessus, puis donne à l'API l'adresse de la base.", code: R`docker network ⟦create⟧ boutique
docker run -d --name db --⟦network⟧ boutique -e POSTGRES_PASSWORD=dev postgres:16
docker run -d --name api --network boutique -e DATABASE_URL=postgresql://postgres:dev@⟦db⟧:5432/postgres api:1.0`,
      explain: "Sur un réseau créé par l'utilisateur, Docker résout le nom de chaque conteneur : l'API joint la base par @@db@@, jamais par @@localhost@@ (qui serait l'API elle-même)." }
  ],
  "dk-08": [
    { type: "trous", lang: "bash", consigne: "Garde les données de PostgreSQL dans un volume nommé, pour qu'elles survivent au conteneur.", code: R`docker volume ⟦create⟧ pgdata
docker run -d --name db -e POSTGRES_PASSWORD=dev -v ⟦pgdata⟧:⟦/var/lib/postgresql/data⟧ postgres:16`,
      explain: "@@-v volume:chemin@@ monte le volume sur le dossier de données de PostgreSQL. @@docker rm db@@ supprime le conteneur, pas le volume : un nouveau conteneur retrouve les données." }
  ],
  "dk-09": [
    { type: "trous", lang: "yaml", consigne: "L'API ne doit démarrer qu'une fois la base prête à accepter des connexions.", code: R`services:
  api:
    build: .
    ports: ["8000:8000"]
    depends_on:
      db:
        condition: ⟦service_healthy⟧
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: dev
    ⟦healthcheck⟧:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      retries: 10`,
      explain: "Le @@healthcheck@@ dit à Compose quand la base est vraiment prête ; @@condition: service_healthy@@ fait attendre l'API jusque-là." },
    { type: "ligne", lang: "yaml", consigne: "@@docker compose up@@ démarre les deux services, mais l'API répond « connection refused » à chaque requête vers la base. Quelle ligne corriger ?", code: R`services:
  api:
    build: .
    ports: ["8000:8000"]
    environment:
      DATABASE_URL: postgresql://postgres:dev@localhost:5432/postgres
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: dev`, ligne: 6, correction: "      DATABASE_URL: postgresql://postgres:dev@db:5432/postgres",
      explain: "Compose crée un réseau où chaque service est joignable par son nom : la base s'appelle @@db@@. @@localhost@@ désigne le conteneur de l'API lui-même." }
  ],
  "dk-10": [
    { type: "trous", lang: "bash", consigne: "Connecte-toi à GHCR avec un jeton lu sur l'entrée standard, puis publie l'image.", code: R`echo "$GHCR_TOKEN" | docker ⟦login⟧ ghcr.io -u ton-pseudo --password-stdin
docker ⟦push⟧ ghcr.io/ton-pseudo/api:1.0`,
      explain: "@@--password-stdin@@ évite que le jeton apparaisse dans l'historique du shell ou la liste des processus. @@push@@ n'envoie que les couches que le registre n'a pas déjà." }
  ],
  "dk-13": [
    { type: "ligne", lang: "docker", consigne: "Cette image ne donne plus le même résultat d'une semaine à l'autre, sans qu'aucun fichier ait changé. Quelle ligne en est la cause ?", code: R`FROM python:latest
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["python", "main.py"]`, ligne: 1, correction: "FROM python:3.12-slim",
      explain: "@@latest@@ pointe vers la dernière publication : la base change sans prévenir (et pèse plus d'un Go). Une version fixée rend la construction reproductible." },
    { type: "ligne", lang: "docker", consigne: "@@docker stop api@@ attend toujours 10 secondes, puis tue le conteneur sans que l'application ait fermé ses connexions. Quelle ligne corriger ?", code: R`FROM python:3.12-slim
WORKDIR /app
COPY . .
RUN pip install --no-cache-dir -r requirements.txt
USER 1000
CMD uvicorn main:app --host 0.0.0.0 --port 8000`, ligne: 6, correction: 'CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]',
      explain: "En forme shell, le PID 1 est @@/bin/sh@@, qui ne relaie pas SIGTERM : Docker attend, puis envoie SIGKILL. En forme JSON, uvicorn est le PID 1 et s'arrête proprement. (La ligne 3, avant les dépendances, coûte du cache mais ne casse rien.)" }
  ],
  "jk-01": [
    { type: "ordre", lang: "text", consigne: "Remets dans l'ordre ce qui se passe quand un développeur pousse sur une branche suivie par Jenkins.", lignes: [
      "git push vers GitHub",
      "le webhook prévient le contrôleur Jenkins",
      "le contrôleur place le build dans la file d'attente",
      "un agent exécute les stages du Jenkinsfile",
      "le résultat revient dans la pull request"],
      explain: "Le contrôleur reçoit l'événement et répartit ; l'agent exécute ; le statut (vert ou rouge) est renvoyé à GitHub." }
  ],
  "jk-02": [
    { type: "trous", lang: "groovy", consigne: "Complète la charpente d'un pipeline déclaratif.", code: R`pipeline {
  ⟦agent⟧ any
  ⟦stages⟧ {
    stage('Tests') {
      ⟦steps⟧ {
        sh 'pytest -q'
      }
    }
  }
}`,
      explain: "Un pipeline déclaratif contient toujours un @@agent@@ et des @@stages@@ ; dans chaque stage, les commandes vont dans @@steps@@." },
    { type: "ligne", lang: "groovy", consigne: "Jenkins refuse ce fichier : « Unknown stage section ». Quelle ligne est en cause ?", code: R`pipeline {
  agent any
  stages {
    stage('Build') {
      sh 'make build'
    }
  }
}`, ligne: 5, correction: "      steps { sh 'make build' }",
      explain: "Depuis la version 0.5 du pipeline déclaratif, les étapes d'un stage doivent être dans un bloc @@steps@@." }
  ],
  "jk-03": [
    { type: "trous", lang: "groovy", consigne: "Le stage Tests s'exécute dans un conteneur Python fixé ; le pipeline n'a pas d'agent global.", code: R`pipeline {
  agent ⟦none⟧
  stages {
    stage('Tests') {
      agent { ⟦docker⟧ { image '⟦python:3.12-slim⟧' } }
      steps { sh 'pytest -q' }
    }
  }
}`,
      explain: "@@agent none@@ oblige chaque stage à déclarer le sien ; @@docker { image … }@@ crée un conteneur de cette image pour le stage. La version fixée garde le build reproductible." }
  ],
  "jk-04": [
    { type: "ligne", lang: "groovy", consigne: "La console affiche « Warning: A secret was passed to \"sh\" using Groovy String interpolation ». Quelle ligne corriger ?", code: R`pipeline {
  agent any
  environment { REG = credentials('ghcr') }
  stages {
    stage('Push') {
      steps {
        sh "docker login ghcr.io -u €{REG_USR} -p €{REG_PSW}"
        sh 'docker push ghcr.io/demo/api:$BUILD_NUMBER'
      }
    }
  }
}`, ligne: 7, correction: "        sh 'echo $REG_PSW | docker login ghcr.io -u $REG_USR --password-stdin'",
      explain: "Entre guillemets doubles, Groovy écrit le mot de passe dans la commande avant de la lancer. Entre guillemets simples, le shell lit la variable d'environnement ; @@--password-stdin@@ évite en plus de passer le secret en argument." },
    { type: "trous", lang: "groovy", consigne: "Expose le jeton d'API (un secret texte d'identifiant @@sonar@@) seulement le temps de l'analyse.", code: R`⟦withCredentials⟧([⟦string⟧(credentialsId: 'sonar', variable: 'SONAR_TOKEN')]) {
  sh 'sonar-scanner -Dsonar.token=$SONAR_TOKEN'
}`,
      explain: "@@withCredentials@@ limite la variable au bloc ; @@string@@ est la liaison des secrets texte (@@usernamePassword@@ pour un identifiant et un mot de passe, @@file@@ pour un fichier)." }
  ],
  "jk-05": [
    { type: "trous", lang: "groovy", consigne: "Production seulement sur main, Release seulement pour un tag, prévisualisation pour les pull requests.", code: R`stage('Production') {
  when { ⟦branch⟧ 'main' }
  steps { sh './deploy.sh prod' }
}
stage('Release') {
  when { ⟦buildingTag⟧() }
  steps { sh './release.sh' }
}
stage('Prévisualisation') {
  when { ⟦changeRequest⟧() }
  steps { sh './deploy.sh preview' }
}`,
      explain: "@@branch@@ compare @@BRANCH_NAME@@, @@buildingTag()@@ est vrai pour un build de tag, @@changeRequest()@@ pour une pull request." }
  ],
  "jk-06": [
    { type: "ligne", lang: "groovy", consigne: "Quand les tests échouent, le rapport JUnit n'apparaît jamais dans Jenkins. Quelle ligne déplacer dans un bloc post ?", code: R`pipeline {
  agent any
  stages {
    stage('Tests') {
      steps {
        sh 'pytest -q --junitxml=reports/tests.xml'
        junit 'reports/*.xml'
      }
    }
  }
}`, ligne: 7, correction: "        // junit part dans post { always { junit 'reports/*.xml' } }",
      explain: "Quand @@pytest@@ échoue, @@steps@@ s'arrête : @@junit@@ ne s'exécute pas. Dans @@post { always { junit … } }@@, le rapport est publié quel que soit le résultat." },
    { type: "trous", lang: "groovy", consigne: "Le build s'arrête au bout de 20 minutes et deux builds de la même branche ne tournent jamais ensemble.", code: R`options {
  ⟦timeout⟧(time: 20, unit: 'MINUTES')
  ⟦disableConcurrentBuilds⟧()
}`,
      explain: "@@timeout@@ libère l'agent si un build reste bloqué ; @@disableConcurrentBuilds@@ évite deux déploiements simultanés." }
  ],
  "jk-08": [
    { type: "trous", lang: "groovy", consigne: "Traduction de « runs-on + container: python:3.12-slim », « if: github.ref == 'refs/heads/main' » et « if: always() ».", code: R`pipeline {
  agent { docker { image 'python:3.12-slim' } }
  stages {
    stage('Tests') {
      steps { sh 'pytest -q --junitxml=reports/tests.xml' }
      ⟦post⟧ { ⟦always⟧ { junit 'reports/*.xml' } }
    }
    stage('Image') {
      ⟦when⟧ { branch 'main' }
      steps { sh 'docker build -t api:$BUILD_NUMBER .' }
    }
  }
}`,
      explain: "@@if: always()@@ devient @@post { always }@@, @@if:@@ sur la branche devient @@when { branch … }@@, et @@github.run_number@@ devient @@BUILD_NUMBER@@." }
  ],
  "jk-09": [
    { type: "ligne", lang: "groovy", consigne: "Revue de code : quelle ligne cache un problème au lieu de le corriger ?", code: R`pipeline {
  agent { docker { image 'python:3.12-slim' } }
  options { timeout(time: 20, unit: 'MINUTES') }
  stages {
    stage('Tests') {
      steps {
        retry(5) { sh 'pytest -q' }
      }
    }
  }
}`, ligne: 7, correction: "        sh 'pytest -q'",
      explain: "Relancer cinq fois les tests fait passer un test instable « à l'usure » et quintuple la durée d'un vrai échec. On corrige ou on isole le test ; @@retry@@ sert aux opérations réseau." }
  ],
  "an-01": [
    { type: "ordre", lang: "text", consigne: "Remets dans l'ordre la mise en route d'un nouveau serveur d'application.", lignes: [
      "Terraform crée la machine virtuelle et son réseau",
      "Ansible y installe Docker, durcit SSH et crée le compte deploy",
      "la CI construit et publie l'image de l'application",
      "l'application est déployée sur le serveur préparé",
      "Prometheus collecte ses métriques"],
      explain: "Terraform crée l'infrastructure, Ansible la configure, la CI livre l'application, puis on la surveille." }
  ],
  "ex-08": [
    { type: "trous", lang: "bash", consigne: "Teste la connexion au groupe web, puis installe htop en root avec une commande ad hoc.", code: R`ansible web -i inventaire.ini ⟦-m⟧ ping
ansible web -i inventaire.ini ⟦-b§--become⟧ -m apt -a 'name=htop state=present'`,
      explain: "@@-m@@ choisit le module ; @@-b@@ (become) passe root pour les modules qui en ont besoin, comme @@apt@@." }
  ],
  "ex-09": [
    { type: "ligne", lang: "yaml", consigne: "Le playbook échoue : « value of state must be one of: reloaded, restarted, started, stopped ». Quelle ligne corriger ?", code: R`- name: Serveur web
  hosts: web
  become: true
  tasks:
    - name: Installer nginx
      ansible.builtin.apt:
        name: nginx
        state: present
    - name: nginx tourne
      ansible.builtin.service:
        name: nginx
        state: start`, ligne: 12, correction: "        state: started",
      explain: "Les modules décrivent un état, pas une action : @@started@@ (« il tourne »), pas @@start@@." }
  ],
  "ex-10": [
    { type: "trous", lang: "yaml", consigne: "La configuration générée recharge nginx, seulement quand elle change.", code: R`  tasks:
    - name: Configuration du site
      ansible.builtin.⟦template⟧:
        src: site.conf.j2
        dest: /etc/nginx/sites-available/boutique
      ⟦notify⟧: Recharger nginx
  ⟦handlers⟧:
    - name: Recharger nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded`,
      explain: "@@template@@ remplit le gabarit Jinja2 ; @@notify@@ réveille le handler, qui ne tourne qu'une fois, et seulement si la tâche a changé quelque chose." }
  ],
  "an-02": [
    { type: "trous", lang: "yaml", consigne: "Applique le rôle common, puis le rôle nginx avec un titre propre à ce projet.", code: R`- name: Serveur web
  hosts: web
  become: true
  ⟦roles⟧:
    - common
    - ⟦role⟧: nginx
      vars:
        titre: Boutique de Gatineau`,
      explain: "Un élément de @@roles@@ est un nom, ou un objet @@role:@@ avec ses @@vars@@, qui priment sur les @@defaults@@ du rôle." },
    { type: "ordre", lang: "text", consigne: "Range ces valeurs de variables de la plus faible à la plus forte priorité.", lignes: [
      "defaults/main.yml du rôle",
      "group_vars/web.yml",
      "vars: du play",
      "vars/main.yml du rôle",
      "-e en ligne de commande"],
      explain: "Les @@defaults@@ sont faits pour être surchargés ; @@-e@@ gagne toujours. Le niveau intermédiaire va de l'inventaire vers le play, puis vers les @@vars@@ du rôle." }
  ],
  "an-03": [
    { type: "trous", lang: "yaml", consigne: "Le script d'initialisation ne doit tourner qu'une fois, et la lecture de version ne doit jamais compter comme un changement.", code: R`- name: Initialiser la base
  ansible.builtin.command: /opt/boutique/init-db.sh
  args:
    ⟦creates⟧: /opt/boutique/.db-initialisee

- name: Version installée
  ansible.builtin.command: /opt/boutique/boutique --version
  register: version
  ⟦changed_when⟧: false`,
      explain: "@@creates@@ saute la commande si le fichier existe déjà ; @@changed_when: false@@ dit qu'une lecture ne modifie rien. Les deux rendent ces tâches idempotentes." },
    { type: "ligne", lang: "yaml", consigne: "Au second passage, @@~/.bashrc@@ contient deux fois la ligne. Quelle tâche est en cause ?", code: R`- name: Poste de l'équipe
  hosts: web
  tasks:
    - name: Dossier des outils
      ansible.builtin.file:
        path: /home/eleve/outils
        state: directory
    - name: Outils dans le PATH
      ansible.builtin.shell: echo 'export PATH=$PATH:/home/eleve/outils' >> /home/eleve/.bashrc`, ligne: 9, correction: "      ansible.builtin.lineinfile: path=/home/eleve/.bashrc line='export PATH=$PATH:/home/eleve/outils'",
      explain: "@@>>@@ ajoute la ligne à chaque passage. @@lineinfile@@ décrit un état : la ligne est présente, une seule fois." }
  ],
  "an-04": [
    { type: "ordre", lang: "bash", consigne: "Chiffre le fichier de secrets, vérifie-le, puis lance le playbook.", lignes: [
      "ansible-vault encrypt secrets.yml --vault-password-file ~/.vault_pass",
      "head -1 secrets.yml",
      "ansible-vault view secrets.yml --vault-password-file ~/.vault_pass",
      "ansible-playbook -i inventaire.ini site.yml --vault-password-file ~/.vault_pass"],
      explain: "@@head -1@@ montre l'en-tête @@$ANSIBLE_VAULT;1.1;AES256@@ : le fichier peut être commité. Le playbook a besoin du même mot de passe pour le déchiffrer." },
    { type: "trous", lang: "yaml", consigne: "Charge les secrets chiffrés et empêche toute fuite dans la sortie.", code: R`- hosts: web
  become: true
  ⟦vars_files⟧:
    - secrets.yml
  tasks:
    - name: Fichier de connexion
      ansible.builtin.copy:
        content: "DB_PASSWORD={{ db_password }}\n"
        dest: /etc/boutique/db.env
        mode: "⟦0600⟧"
      ⟦no_log⟧: true`,
      explain: "@@vars_files@@ charge (et déchiffre) le fichier ; @@0600@@ réserve le fichier à root ; @@no_log@@ masque la tâche dans la sortie, même en erreur." }
  ],
  "an-05": [
    { type: "ligne", lang: "yaml", consigne: "Revue de code : quelle ligne rendra ce playbook non idempotent ?", code: R`- name: Comptes
  hosts: all
  become: true
  tasks:
    - name: Groupe des développeurs
      ansible.builtin.group:
        name: dev
    - name: Compte deploy
      ansible.builtin.shell: useradd -m -G dev deploy`, ligne: 9, correction: "      ansible.builtin.user: name=deploy groups=dev create_home=true",
      explain: "@@useradd@@ échoue si le compte existe déjà : le second passage casse. Le module @@user@@ vérifie l'état et ne fait rien quand tout est en place." }
  ],
  "k8s-00": [
    { type: "ordre", lang: "text", consigne: "Remets dans l'ordre ce qui se passe après kubectl apply -f deployment.yaml.", lignes: [
      "l'API server authentifie, valide et enregistre le Deployment dans etcd",
      "le contrôleur de Deployment crée un ReplicaSet, qui crée les Pods",
      "le scheduler choisit un nœud pour chaque Pod",
      "le kubelet du nœud lance les conteneurs",
      "le Pod prêt est ajouté aux Endpoints du Service"],
      explain: "Chaque composant réagit à ce que les autres écrivent dans l'API server : c'est la chaîne de réconciliation." }
  ],
  "k8s-01": [
    { type: "trous", lang: "bash", consigne: "Liste les Pods avec leur nœud, lis les événements du Pod web, puis ses journaux.", code: R`kubectl ⟦get⟧ pods -o wide
kubectl ⟦describe⟧ pod web
kubectl ⟦logs⟧ web`,
      explain: "@@get@@ pour l'état, @@describe@@ pour les événements (placement, téléchargement de l'image, redémarrages), @@logs@@ pour la sortie de l'application." }
  ],
  "k8s-02": [
    { type: "ligne", lang: "yaml", consigne: "kubectl apply refuse ce Deployment : « selector does not match template labels ». Quelle ligne corriger ?", code: R`apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: api
          image: ghcr.io/eleve/boutique-api:1.0`, ligne: 13, correction: "        app: api",
      explain: "Le Deployment gère les Pods qui portent les labels de son @@selector@@ : ceux qu'il crée (le @@template@@) doivent donc les porter." }
  ],
  "k8s-03": [
    { type: "ligne", lang: "yaml", consigne: "Les Pods de l'API écoutent sur le port 8000. Le Service a bien trois Endpoints, mais chaque requête répond « connection refused ». Quelle ligne corriger ?", code: R`apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  selector:
    app: api
  ports:
    - port: 80
      targetPort: 80`, ligne: 10, correction: "      targetPort: 8000",
      explain: "@@port@@ est celui du Service, @@targetPort@@ celui du conteneur. Mieux encore : nommer le port du conteneur (@@http@@) et écrire @@targetPort: http@@." }
  ],
  "k8s-04": [
    { type: "trous", lang: "bash", consigne: "Passe l'API en version 1.1, suis le déploiement, puis reviens en arrière.", code: R`kubectl set ⟦image⟧ deploy/api api=ghcr.io/eleve/boutique-api:1.1
kubectl rollout ⟦status⟧ deploy/api
kubectl rollout ⟦undo⟧ deploy/api`,
      explain: "@@rollout status@@ attend que les nouveaux Pods soient prêts ; @@rollout undo@@ revient à la révision précédente du ReplicaSet." }
  ],
  "k8s-05": [
    { type: "trous", lang: "yaml", consigne: "Toutes les clés du ConfigMap api-config et du Secret api-secret deviennent des variables d'environnement.", code: R`      containers:
        - name: api
          image: ghcr.io/eleve/boutique-api:1.0
          envFrom:
            - ⟦configMapRef⟧:
                name: api-config
            - ⟦secretRef⟧:
                name: api-secret`,
      explain: "@@envFrom@@ importe toutes les clés ; @@env@@ avec @@valueFrom@@ en prend une seule. Une modification du ConfigMap n'est vue qu'au redémarrage des Pods." }
  ],
  "k8s-06": [
    { type: "ligne", lang: "yaml", consigne: "Sous charge, les Pods de l'API redémarrent avec la raison OOMKilled. L'application consomme environ 300 Mo. Quelle ligne corriger ?", code: R`        - name: api
          image: ghcr.io/eleve/boutique-api:1.0
          resources:
            requests:
              cpu: 100m
              memory: 256Mi
            limits:
              memory: 128Mi`, ligne: 8, correction: "              memory: 512Mi",
      explain: "Dépasser @@limits.memory@@ tue le conteneur (OOMKilled). Ici la limite est même inférieure à la request : on la fixe au-dessus de la consommation réelle mesurée." },
    { type: "trous", lang: "yaml", consigne: "Le Pod ne reçoit du trafic que quand /health répond ; il est redémarré s'il ne répond plus.", code: R`          ⟦readinessProbe⟧:
            httpGet:
              path: /health
              port: http
          ⟦livenessProbe⟧:
            httpGet:
              path: /health
              port: http
            initialDelaySeconds: 10`,
      explain: "La readiness retire le Pod des Endpoints ; la liveness le redémarre. Le délai initial évite de tuer une application encore en train de démarrer." }
  ],
  "k8s-07": [
    { type: "ordre", lang: "text", consigne: "Un Pod est en CrashLoopBackOff. Remets la démarche de diagnostic dans l'ordre.", lignes: [
      "kubectl get pods : repérer le Pod et le nombre de redémarrages",
      "kubectl describe pod : lire les événements et le code de sortie (OOMKilled ?)",
      "kubectl logs --previous : lire la trace du conteneur qui a planté",
      "corriger le manifeste ou l'image, puis kubectl apply",
      "kubectl rollout status : vérifier que les nouveaux Pods sont prêts"],
      explain: "De l'extérieur vers l'intérieur : l'état, les événements, puis les journaux du conteneur précédent (le conteneur courant vient de redémarrer)." }
  ],
  "k8s-08": [
    { type: "trous", lang: "yaml", consigne: "L'Ingress envoie boutique.localhost vers le port 80 du Service api.", code: R`apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: boutique
spec:
  ingressClassName: nginx
  rules:
    - host: boutique.localhost
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              ⟦service⟧:
                name: ⟦api⟧
                port:
                  number: ⟦80⟧`,
      explain: "L'Ingress vise un Service et son port, pas les Pods. Sans contrôleur d'Ingress (ici @@nginx@@), l'objet ne fait rien." }
  ],
  "k8s-10": [
    { type: "trous", lang: "yaml", consigne: "Entre 3 et 10 répliques, pour viser 70 % de la CPU demandée.", code: R`apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: api
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: api
  ⟦minReplicas⟧: 3
  ⟦maxReplicas⟧: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: ⟦70⟧`,
      explain: "L'utilisation se calcule par rapport aux @@requests@@ : sans requests CPU, le HPA ne peut rien calculer. Il faut aussi metrics-server." }
  ],
  "k8s-13": [
    { type: "ligne", lang: "yaml", consigne: "Après un rollout undo, l'API tourne toujours avec le bogue de la nouvelle version. Quelle ligne l'explique ?", code: R`    spec:
      containers:
        - name: api
          image: ghcr.io/eleve/boutique-api:latest
          imagePullPolicy: Always
          ports:
            - name: http
              containerPort: 8000`, ligne: 4, correction: "          image: ghcr.io/eleve/boutique-api:1.4.2",
      explain: "Avec @@latest@@, l'ancienne révision pointe vers le même tag, qui désigne maintenant la nouvelle image : revenir en arrière ne change rien. Un tag immuable par version rend le retour arrière fiable." },
    { type: "ligne", lang: "yaml", consigne: "Ce manifeste est prêt à être commité dans le dépôt de l'application. Quelle ligne doit bloquer la revue ?", code: R`apiVersion: v1
kind: Secret
metadata:
  name: api-secret
type: Opaque
data:
  DATABASE_PASSWORD: VHIzcy1TM2NyZXQtMjAyNg==`, ligne: 7, correction: "  # DATABASE_PASSWORD fourni par Sealed Secrets ou External Secrets, jamais en clair dans Git",
      explain: "@@VHIzcy1TM2NyZXQtMjAyNg==@@ se décode en une commande (@@base64 -d@@) : c'est le mot de passe en clair. Dans Git, on met un secret chiffré (SealedSecret, SOPS) ou une référence à un coffre." }
  ],
  "hm-01": [
    { type: "ordre", lang: "text", consigne: "Remets dans l'ordre le trajet d'une nouvelle version déployée avec Helm.", lignes: [
      "la CI construit et pousse l'image api:1.2",
      "la CI met image.tag à 1.2 dans values-prod.yaml",
      "helm upgrade --install rend les gabarits avec les valeurs",
      "Helm applique les manifestes et enregistre la révision suivante",
      "en cas de problème, helm rollback revient à la révision précédente"],
      explain: "L'image est construite une fois ; le chart ne change pas, seules les valeurs changent ; chaque déploiement laisse une révision à laquelle revenir." }
  ],
  "hm-02": [
    { type: "trous", lang: "bash", consigne: "Vérifie le chart, regarde ce qu'il produirait, puis installe-le sous le nom boutique.", code: R`helm ⟦lint⟧ ./api
helm ⟦template⟧ boutique ./api
helm ⟦install⟧ boutique ./api --set image.tag=1.0`,
      explain: "@@lint@@ vérifie le chart, @@template@@ montre les manifestes sans rien envoyer, @@install@@ crée la release." }
  ],
  "hm-03": [
    { type: "trous", lang: "text", consigne: "Complète ces lignes de gabarit : image avec appVersion par défaut, ressources recopiées à la bonne indentation.", code: R`          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | ⟦default⟧ .Chart.AppVersion }}"
          {{- with .Values.resources }}
          resources:
            {{- ⟦toYaml⟧ . | ⟦nindent⟧ 12 }}
          {{- end }}`,
      explain: "@@default@@ prend la valeur de droite si celle de gauche est vide ; @@toYaml@@ transforme le dictionnaire en YAML ; @@nindent 12@@ l'indente de 12 espaces après un saut de ligne." },
    { type: "ligne", lang: "text", consigne: "helm install répond : parse error at (boutique/templates/deployment.yaml:4): function \"nindnet\" not defined. Quelle ligne corriger ?", code: R`metadata:
  name: {{ include "boutique.fullname" . }}
  labels:
    {{- include "boutique.labels" . | nindnet 4 }}
spec:
  replicas: {{ .Values.replicaCount }}`, ligne: 4, correction: "    {{- include \"boutique.labels\" . | nindent 4 }}",
      explain: "Le numéro de ligne du message pointe directement l'action fautive : une fonction mal orthographiée est refusée dès l'analyse du gabarit." }
  ],
  "hm-04": [
    { type: "trous", lang: "text", consigne: "L'Ingress n'est produit que si ingress.enabled est vrai.", code: R`{{- ⟦if⟧ .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ ⟦include⟧ "boutique.fullname" . }}
{{- ⟦end⟧ }}`,
      explain: "Tout le fichier est entouré du @@if@@ : faux, il ne produit rien, et Helm retire l'objet à la mise à jour suivante." }
  ],
  "hm-05": [
    { type: "ordre", lang: "bash", consigne: "La version 1.1 pose problème en production. Remets les commandes dans l'ordre pour diagnostiquer et revenir en arrière.", lignes: [
      "helm history boutique",
      "helm get values boutique",
      "helm rollback boutique 1",
      "helm history boutique"],
      explain: "On regarde l'historique et les valeurs en place, on revient à la révision saine, puis on vérifie : la dernière ligne doit être « Rollback to 1 »." },
    { type: "trous", lang: "bash", consigne: "La commande de déploiement d'une CI : installe si besoin, attend les Pods, et revient seule en arrière en cas d'échec.", code: R`helm upgrade ⟦--install⟧ boutique ./boutique -f values-prod.yaml ⟦--atomic⟧ --wait --timeout 5m`,
      explain: "@@--install@@ rend la commande valable pour la première fois comme pour les suivantes ; @@--atomic@@ (avec @@--wait@@) annule une mise à jour qui échoue." }
  ],
  "hm-06": [
    { type: "ligne", lang: "yaml", consigne: "En production, l'image demandée est boutique-api:1.1 au lieu de 1.10. Quelle ligne de values-prod.yaml en est la cause ?", code: R`replicaCount: 3
image:
  tag: 1.10
env:
  APP_ENV: production`, ligne: 3, correction: "  tag: \"1.10\"",
      explain: "Sans guillemets, YAML lit @@1.10@@ comme le nombre 1.1. Les versions s'écrivent toujours entre guillemets." }
  ],
  "hm-07": [
    { type: "ligne", lang: "yaml", consigne: "Revue de code de values-prod.yaml, versionné dans Git. Quelle ligne doit bloquer la fusion ?", code: R`replicaCount: 3
image:
  tag: "1.4.2"
database:
  host: postgres.prod.svc
  password: Tr3s-S3cret-2026`, ligne: 6, correction: "  existingSecret: boutique-db   # Secret géré par External Secrets",
      explain: "Les valeurs sont versionnées et lisibles par @@helm get values@@ : un secret n'y a pas sa place. Le chart référence un Secret créé à part." }
  ],
  "ac-01": [
    { type: "ordre", lang: "text", consigne: "Remets dans l'ordre le trajet d'une nouvelle version dans un flux GitOps.", lignes: [
      "le développeur fusionne sa pull request dans le dépôt de l'application",
      "la CI construit et pousse l'image api:1.4",
      "la CI ouvre une pull request qui change le tag dans le dépôt GitOps",
      "la pull request GitOps est relue et fusionnée",
      "Argo CD voit le nouveau commit et synchronise le cluster"],
      explain: "La CI s'arrête à Git : c'est Argo CD, dans le cluster, qui applique. La revue de la pull request GitOps vaut validation du déploiement." }
  ],
  "ac-02": [
    { type: "trous", lang: "bash", consigne: "Installe Argo CD dans son namespace, puis affiche le mot de passe initial.", code: R`kubectl create ⟦namespace⟧ argocd
kubectl apply -n ⟦argocd⟧ --server-side -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
argocd admin ⟦initial-password⟧ -n argocd`,
      explain: "Le manifeste s'applique dans le namespace @@argocd@@ ; @@argocd admin initial-password@@ lit le Secret @@argocd-initial-admin-secret@@." }
  ],
  "ac-03": [
    { type: "trous", lang: "bash", consigne: "Crée l'Application qui déploie apps/boutique dans le namespace boutique du cluster local, puis synchronise-la.", code: R`argocd app create boutique --repo https://github.com/eleve/gitops.git \
  --⟦path⟧ apps/boutique \
  --dest-server https://kubernetes.default.svc --dest-namespace boutique \
  --sync-option ⟦CreateNamespace⟧=true
argocd app ⟦sync⟧ boutique`,
      explain: "@@--path@@ est relatif à la racine du dépôt ; @@CreateNamespace=true@@ évite l'échec « namespaces not found » ; en mode manuel, rien n'est appliqué avant @@sync@@." }
  ],
  "ac-04": [
    { type: "ligne", lang: "yaml", consigne: "Cette Application est appliquée sans erreur, mais Argo CD ne la voit jamais. Quelle ligne est fautive ?", code: R`apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: boutique
  namespace: boutique
spec:
  project: default
  source:
    repoURL: https://github.com/eleve/gitops.git
    path: apps/boutique`, ligne: 5, correction: "  namespace: argocd",
      explain: "Par défaut, le contrôleur ne surveille que les Applications de son propre namespace (@@argocd@@). Le namespace de déploiement se met dans @@spec.destination.namespace@@." },
    { type: "trous", lang: "yaml", consigne: "Synchronisation automatique, qui supprime ce qui a disparu de Git et annule les modifications manuelles.", code: R`  syncPolicy:
    ⟦automated⟧:
      ⟦prune⟧: true
      ⟦selfHeal⟧: true`,
      explain: "@@automated@@ applique chaque nouveau commit ; @@prune@@ supprime les objets retirés ; @@selfHeal@@ corrige la dérive." }
  ],
  "ac-05": [
    { type: "ordre", lang: "bash", consigne: "Remets dans l'ordre les commandes qui déploient la version 1.1 par Git.", lignes: [
      "sed -i 's/api:1.0/api:1.1/' apps/boutique/deployment.yaml",
      "git diff",
      "git commit -am \"Boutique 1.1\"",
      "git push",
      "argocd app get boutique"],
      explain: "On modifie, on relit, on commite, puis on pousse : sans @@git push@@, Argo CD ne voit rien. La dernière commande vérifie « Synced to HEAD »." }
  ],
  "ac-06": [
    { type: "trous", lang: "bash", consigne: "Active la correction automatique de la dérive et la suppression des objets retirés de Git.", code: R`argocd app set boutique --⟦self-heal⟧ --⟦auto-prune⟧`,
      explain: "Ces deux options n'existent qu'avec une synchronisation automatique ; elles sont désactivées par défaut par prudence." }
  ],
  "ac-07": [
    { type: "ligne", lang: "yaml", consigne: "La synchronisation échoue avec « open .../charts/boutique/charts/boutique/values-prod.yaml: no such file or directory ». Quelle ligne corriger ?", code: R`  source:
    repoURL: https://github.com/eleve/gitops.git
    path: charts/boutique
    targetRevision: HEAD
    helm:
      valueFiles:
        - charts/boutique/values-prod.yaml`, ligne: 7, correction: "        - values-prod.yaml",
      explain: "Les fichiers de @@valueFiles@@ sont relatifs au dossier du chart (@@path@@), pas à la racine du dépôt." }
  ],
  "ac-08": [
    { type: "ordre", lang: "bash", consigne: "La 2.0 casse la production. Remets dans l'ordre le retour arrière par Git, sans toucher à la synchronisation automatique.", lignes: [
      "argocd app get boutique",
      "git log --oneline",
      "git revert --no-edit HEAD",
      "git push",
      "argocd app history boutique"],
      explain: "On constate (Degraded), on identifie le commit, on l'annule par un nouveau commit, on pousse ; l'historique montre le redéploiement." }
  ],
  "ac-09": [
    { type: "ligne", lang: "yaml", consigne: "Revue d'une pull request sur le dépôt GitOps. Quelle ligne doit bloquer la fusion ?", code: R`apiVersion: v1
kind: Secret
metadata:
  name: boutique-db
type: Opaque
stringData:
  password: Pr0d-S3cret-2026`, ligne: 7, correction: "# Secret créé par External Secrets depuis le coffre",
      explain: "Le dépôt GitOps est lu par beaucoup de monde et garde tout l'historique : un secret n'y entre que chiffré (Sealed Secrets, SOPS) ou sous forme de référence (External Secrets)." }
  ],
  "pm-00": [
    { type: "ordre", lang: "text", consigne: "Remets dans l'ordre le trajet d'une erreur, du code au téléphone de l'astreinte.", lignes: [
      "l'API incrémente http_requests_total{code=\"500\"}",
      "Prometheus lit /metrics lors de la collecte suivante",
      "la règle TauxErreursEleve est vraie depuis 5 minutes : elle passe en firing",
      "Prometheus envoie l'alerte à Alertmanager",
      "Alertmanager la route vers le récepteur astreinte"],
      explain: "Prometheus mesure et évalue ; Alertmanager décide qui prévenir. Entre les deux, « for » évite de réveiller quelqu'un pour un pic bref." }
  ],
  "pm-01": [
    { type: "trous", lang: "yaml", consigne: "Ajoute un job boutique qui collecte localhost:8000 toutes les 30 secondes, avec le label env: prod.", code: R`scrape_configs:
  - ⟦job_name⟧: boutique
    ⟦scrape_interval⟧: 30s
    static_configs:
      - ⟦targets⟧: ["localhost:8000"]
        labels:
          env: prod`,
      explain: "@@job_name@@ devient le label @@job@@, chaque cible le label @@instance@@ ; les @@labels@@ s'ajoutent à toutes les séries de ces cibles." },
    { type: "ligne", lang: "yaml", consigne: "promtool check config répond : \"http://localhost:9100\" is not a valid hostname. Quelle ligne corriger ?", code: R`scrape_configs:
  - job_name: local
    static_configs:
      - targets: ["http://localhost:9100"]`, ligne: 4, correction: "      - targets: [\"localhost:9100\"]",
      explain: "Une cible s'écrit @@hôte:port@@, sans schéma ni chemin : ils se règlent avec @@scheme@@ et @@metrics_path@@ au niveau du job." }
  ],
  "pm-02": [
    { type: "ligne", lang: "promql", consigne: "Cette requête est censée donner le débit de requêtes par seconde, mais elle renvoie un nombre qui ne fait qu'augmenter. Quelle ligne corriger ?", code: R`sum by (route) (
  http_requests_total
)`, ligne: 2, correction: "  rate(http_requests_total[5m])",
      explain: "Un compteur ne fait que monter : on lit toujours son débit avec @@rate()@@ (ou @@increase()@@ pour un total sur la fenêtre)." },
    { type: "trous", lang: "promql", consigne: "Part de mémoire disponible sur chaque machine collectée par node_exporter.", code: R`⟦node_memory_MemAvailable_bytes⟧ / ⟦node_memory_MemTotal_bytes⟧`,
      explain: "Deux gauges de node_exporter, divisées série par série (mêmes labels @@job@@ et @@instance@@)." }
  ],
  "pm-03": [
    { type: "trous", lang: "yaml", consigne: "Les alertes de sévérité page vont à l'astreinte ; tout le reste à l'équipe.", code: R`route:
  ⟦receiver⟧: equipe
  routes:
    - ⟦matchers⟧: ['severity="page"']
      receiver: astreinte`,
      explain: "La route racine porte le récepteur par défaut ; les routes enfants sont essayées dans l'ordre, la première qui correspond gagne." },
    { type: "ligne", lang: "yaml", consigne: "amtool check-config répond : undefined receiver \"astreinte\" used in route. Quelle ligne corriger ?", code: R`route:
  receiver: equipe
  routes:
    - matchers: ['severity="page"']
      receiver: astreinte
receivers:
  - name: equipe
  - name: astriente`, ligne: 8, correction: "  - name: astreinte",
      explain: "Chaque récepteur cité dans l'arbre de routage doit être déclaré, avec exactement le même nom." },
    { type: "trous", lang: "bash", consigne: "Mets en sourdine TauxErreursEleve pendant 2 heures, le temps du correctif.", code: R`amtool ⟦silence⟧ add alertname=TauxErreursEleve --comment="correctif en cours" -d ⟦2h⟧ --alertmanager.url=http://localhost:9093`,
      explain: "Un silence est temporaire et commenté ; @@amtool silence query@@ les liste, @@amtool silence expire@@ les lève." }
  ],
  "pm-04": [
    { type: "ligne", lang: "promql", consigne: "Cette alerte doit se déclencher quand le job api disparaît complètement de la découverte de services. Pourquoi ne se déclenche-t-elle jamais ? Quelle ligne corriger ?", code: R`# Alerte : le job api a disparu
# (plus aucune cible découverte)
up{job="api"} == 0`, ligne: 3, correction: "absent(up{job=\"api\"})",
      explain: "Sans cible, il n'y a plus de série @@up@@ : @@== 0@@ ne renvoie rien. @@absent()@@ renvoie 1 quand la série n'existe pas." }
  ],
  "gf-01": [
    { type: "trous", lang: "json", consigne: "Un panneau qui affiche le débit par route, une série nommée par route, en requêtes par seconde.", code: R`{
  "type": "⟦timeseries⟧",
  "title": "Requêtes par route",
  "gridPos": { "x": 0, "y": 0, "w": 12, "h": 8 },
  "targets": [{ "expr": "sum by (route) (rate(http_requests_total[5m]))", "⟦legendFormat⟧": "{{route}}" }],
  "fieldConfig": { "defaults": { "unit": "⟦reqps⟧" } }
}`,
      explain: "@@timeseries@@ pour une évolution, @@legendFormat@@ pour nommer les séries à partir des labels, @@reqps@@ pour des requêtes par seconde." },
    { type: "ligne", lang: "json", consigne: "Grafana refuse ce panneau : « déborde de la grille ». Quelle ligne corriger ?", code: R`{
  "type": "stat",
  "title": "Taux d'erreurs",
  "gridPos": { "x": 16, "y": 0, "w": 12, "h": 4 },
  "targets": [{ "expr": "up" }]
}`, ligne: 4, correction: "  \"gridPos\": { \"x\": 16, \"y\": 0, \"w\": 8, \"h\": 4 },",
      explain: "La grille fait 24 colonnes : @@x + w@@ ne doit pas dépasser 24 (16 + 12 = 28)." }
  ],
  "gf-02": [
    { type: "ligne", lang: "promql", consigne: "La variable instance est à choix multiple. Avec deux instances choisies, le panneau affiche « No data ». Quelle ligne corriger ?", code: R`sum by (route) (
  rate(http_requests_total{instance="$instance"}[5m])
)`, ligne: 2, correction: "  rate(http_requests_total{instance=~\"$instance\"}[5m])",
      explain: "Avec plusieurs valeurs, Grafana écrit @@(api-1:8000|api-2:8000)@@ : c'est une expression régulière, il faut @@=~@@." },
    { type: "trous", lang: "json", consigne: "Une variable remplie avec les instances du job api, à choix multiple, avec « All ».", code: R`{
  "name": "instance",
  "type": "query",
  "query": "⟦label_values⟧(up{job=\"api\"}, instance)",
  "⟦multi⟧": true,
  "⟦includeAll⟧": true
}`,
      explain: "@@label_values(série, label)@@ remplit la liste ; @@multi@@ et @@includeAll@@ autorisent plusieurs valeurs et « All »." }
  ],
  "gf-03": [
    { type: "trous", lang: "json", consigne: "Seuils d'une jauge de mémoire : vert, orange à 80, rouge à 90.", code: R`{
"thresholds": {
  "mode": "absolute",
  "steps": [
    { "color": "green", "value": ⟦null⟧ },
    { "color": "orange", "value": ⟦80⟧ },
    { "color": "red", "value": ⟦90⟧ }
  ]
}
}`,
      explain: "La première étape a @@value: null@@ : c'est la couleur de base ; chaque étape suivante s'applique à partir de sa valeur." },
    { type: "ligne", lang: "json", consigne: "Le taux d'erreurs (un ratio entre 0 et 1) s'affiche « 0.07% » au lieu de « 7% ». Quelle ligne corriger ?", code: R`{
  "type": "stat",
  "title": "Taux d'erreurs",
  "fieldConfig": { "defaults": { "unit": "percent" } }
}`, ligne: 4, correction: "  \"fieldConfig\": { \"defaults\": { \"unit\": \"percentunit\" } }",
      explain: "@@percent@@ suppose une valeur déjà entre 0 et 100 ; @@percentunit@@ multiplie le ratio par 100 à l'affichage." }
  ],
  "gf-04": [
    { type: "trous", lang: "yaml", consigne: "Source de données Prometheus provisionnée, interrogée par le serveur Grafana, par défaut.", code: R`apiVersion: 1
datasources:
  - name: Prometheus
    type: ⟦prometheus⟧
    uid: prometheus
    access: ⟦proxy⟧
    url: http://localhost:⟦9090⟧
    isDefault: true`,
      explain: "@@access: proxy@@ : c'est le serveur Grafana qui interroge Prometheus ; 9090 est le port de Prometheus." },
    { type: "ordre", lang: "bash", consigne: "Remets dans l'ordre le provisionnement d'un tableau de bord.", lignes: [
      "sudo cp datasource.yaml /etc/grafana/provisioning/datasources/",
      "sudo cp dashboards.yaml /etc/grafana/provisioning/dashboards/",
      "sudo cp boutique.json /var/lib/grafana/dashboards/",
      "sudo systemctl restart grafana-server",
      "curl -s -u admin:admin localhost:3000/api/search"],
      explain: "Les fichiers d'abord, puis le redémarrage (le provisionnement est lu au démarrage), puis la vérification par l'API." }
  ],
  "aws-13": [
    { type: "trous", lang: "bash", consigne: "Invoque la fonction bonjour avec un JSON brut et range la réponse dans reponse.json.", code: R`aws lambda ⟦invoke⟧ --function-name bonjour \
  --cli-binary-format ⟦raw-in-base64-out⟧ \
  --payload '{"nom": "Demba"}' ⟦reponse.json⟧`,
      explain: "Sans @@--cli-binary-format raw-in-base64-out@@, la CLI v2 attend du base64 ; le dernier argument est le fichier qui reçoit la réponse." },
    { type: "ligne", lang: "bash", consigne: "La création échoue : « Unable to load paramfile … the file is binary ». Quelle ligne corriger ?", code: R`aws lambda create-function --function-name bonjour \
  --runtime python3.12 --handler app.handler \
  --role arn:aws:iam::123456789012:role/lambda-boutique-exec \
  --zip-file file://function.zip`, ligne: 4, correction: "  --zip-file fileb://function.zip",
      explain: "Une archive est binaire : @@fileb://@@. @@file://@@ est pour le texte (JSON, YAML)." }
  ],
  "aws-14": [
    { type: "trous", lang: "json", consigne: "Une alerte quand la dépense prévue du mois dépasse le budget.", code: R`{
  "Notification": {
    "NotificationType": "⟦FORECASTED⟧",
    "ComparisonOperator": "⟦GREATER_THAN⟧",
    "Threshold": ⟦100⟧,
    "ThresholdType": "PERCENTAGE"
  },
  "Subscribers": [{ "SubscriptionType": "EMAIL", "Address": "eleve@example.com" }]
}`,
      explain: "@@FORECASTED@@ prévient sur la tendance du mois, avant que la dépense réelle (@@ACTUAL@@) n'atteigne le budget." }
  ],
  "aws-15": [
    { type: "ordre", lang: "bash", consigne: "Remets dans l'ordre le nettoyage d'une NAT Gateway oubliée et de son adresse.", lignes: [
      "aws ce get-cost-and-usage … --group-by Type=DIMENSION,Key=SERVICE",
      "aws ec2 describe-nat-gateways",
      "aws ec2 delete-nat-gateway --nat-gateway-id nat-0d86bba51e6d90028",
      "aws ec2 release-address --allocation-id eipalloc-0996f2df46b0a6a19"],
      explain: "On trouve le service qui coûte, puis la ressource ; la passerelle d'abord, son adresse ensuite (sinon @@InvalidIPAddress.InUse@@)." },
    { type: "trous", lang: "bash", consigne: "Liste les adresses IP Elastic attachées à rien.", code: R`aws ec2 describe-addresses --query 'Addresses[?⟦AssociationId⟧==null].AllocationId' --output ⟦text⟧`,
      explain: "Une adresse sans @@AssociationId@@ ne sert à rien mais coûte 0,005 $ de l'heure." }
  ],
  "aws-17": [
    { type: "ligne", lang: "yaml", consigne: "Revue de ce workflow de déploiement sur AWS. Quelle ligne doit bloquer la fusion ?", code: R`permissions:
  id-token: write
env:
  AWS_REGION: ca-central-1
  AWS_ACCESS_KEY_ID: AKIAIOSFODNN7EXAMPLE
jobs:
  deploy:
    runs-on: ubuntu-latest`, ligne: 5, correction: "# rôle IAM pris par OIDC (aws-actions/configure-aws-credentials, role-to-assume)",
      explain: "Une clé d'accès dans un fichier versionné finit tôt ou tard dans de mauvaises mains. La CI prend un rôle par OIDC, avec des identifiants temporaires." }
  ],
  "dk-04": [
    { type: "trous", lang: "docker", consigne: "Complète ce Dockerfile : dossier de travail, copie du code, port documenté.", code: R`FROM python:3.12-slim
⟦WORKDIR⟧ /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
⟦COPY⟧ . .
⟦EXPOSE⟧ 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]`,
      explain: "@@WORKDIR@@ crée le dossier et s'y place pour les instructions suivantes ; @@COPY . .@@ copie le code après les dépendances, pour garder le cache de @@pip install@@ ; @@EXPOSE@@ documente le port, sans le publier (c'est le rôle de @@docker run -p@@)." },
    { type: "ligne", lang: "docker", consigne: "L'image se construit, le conteneur tourne, mais @@curl localhost:8080@@ ne répond jamais après @@docker run -p 8080:8000 api@@. Quelle ligne est en cause ?", code: R`FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000"]`, ligne: 7,
      correction: R`CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]`,
      indices: ["Le port est bien publié et documenté : regarde sur quelle adresse le serveur écoute."],
      explain: "Dans un conteneur, @@127.0.0.1@@ est l'interface locale du conteneur lui-même : le trafic qui arrive par @@-p@@ passe par son interface réseau, que le serveur n'écoute pas. Il faut écouter sur @@0.0.0.0@@ (toutes les interfaces)." }
  ],
  "ci-23": [
    { type: "sortie", consigne: "La stratégie « cache, puis mise à jour », simulée.", code: R`cache = {"police.woff2": "v1"}
serveur = {"police.woff2": "v2"}
appels = []

def cache_puis_maj(url):
    reponse = cache.get(url)
    cache[url] = serveur[url]      # mise à jour en arrière-plan
    appels.append(url)
    return reponse or cache[url]

print(cache_puis_maj("police.woff2"), cache_puis_maj("police.woff2"), len(appels))`, reponse: "v1 v2 2",
      explain: "Le premier appel rend la copie en cache (v1) tout en la remplaçant par celle du serveur : le visiteur voit v2 à la visite suivante. Le réseau est appelé à chaque fois." },
    { type: "trous", consigne: "À l'activation, supprime les caches des anciennes versions du site, sans toucher au cache du CDN.", code: R`caches = ["site-a1b2c3", "site-d4e5f6", "cdn-v1"]
actuel = "site-d4e5f6"
a_supprimer = [k for k in caches if k.⟦startswith⟧("site-") and k ⟦!=§is not⟧ actuel]
print(a_supprimer)`, attendu: "['site-a1b2c3']",
      explain: R`Seuls les caches du site sont versionnés : on garde le courant et le cache du CDN, dont les fichiers ne changent jamais.` },
    { type: "ordre", consigne: "Le cycle de vie d'un service worker, dans l'ordre où le navigateur le déroule.", lignes: ["etapes = []", "etapes.append(\"register\")", "etapes.append(\"install\")", "etapes.append(\"activate\")", "etapes.append(\"fetch\")", "print(\" → \".join(etapes))"], attendu: "register → install → activate → fetch",
      explain: R`La page enregistre le script ; @@install@@ remplit le précache ; @@activate@@ nettoie les anciens caches ; ensuite seulement le service worker répond aux requêtes (@@fetch@@).` }
  ],
  "ci-24": [
    { type: "sortie", consigne: "Quelle liste de sources s'applique à chaque type de ressource ?", code: R`csp = "default-src 'self'; img-src * data:; script-src 'self' 'nonce-r4nd0m'"
d = {}
for morceau in csp.split(";"):
    mots = morceau.split()
    d[mots[0]] = mots[1:]
for directive in ["script-src", "font-src", "img-src"]:
    print(directive, " ".join(d.get(directive, d["default-src"])))`, reponse: "script-src 'self' 'nonce-r4nd0m'\nfont-src 'self'\nimg-src * data:",
      explain: R`@@font-src@@ est absente : @@default-src@@ s'applique. Le nonce autorise le seul script inline qui porte @@nonce="r4nd0m"@@, renouvelé à chaque réponse.` },
    { type: "trous", consigne: "Un an de HSTS, et pas de devinette sur le type des fichiers.", code: R`entetes = {}
entetes["Strict-Transport-Security"] = "max-age=" + str(365 * 24 * ⟦3600⟧) + "; includeSubDomains"
entetes["X-Content-Type-Options"] = "⟦nosniff⟧"
for nom, valeur in entetes.items():
    print(nom + ": " + valeur)`, attendu: "Strict-Transport-Security: max-age=31536000; includeSubDomains\nX-Content-Type-Options: nosniff",
      explain: R`@@max-age@@ est en secondes : 31 536 000 pour un an. @@nosniff@@ interdit au navigateur d'exécuter un fichier dont le type déclaré n'est pas un script.` },
    { type: "ordre", consigne: "Introduire une CSP sur un site en production sans le casser.", lignes: ["etapes = []", "etapes.append(\"inventorier ce que la page charge\")", "etapes.append(\"publier en Report-Only\")", "etapes.append(\"corriger les violations signalées\")", "etapes.append(\"appliquer la politique\")", "print(len(etapes), etapes[-1])"], attendu: "4 appliquer la politique",
      explain: "On ne bloque qu'une fois sûr de ne rien casser : le mode Report-Only signale sans bloquer, le temps de corriger." }
  ]
};
