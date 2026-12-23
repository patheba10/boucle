/* Cours Jenkins — chapitre 1 : à quoi sert Jenkins, premier Jenkinsfile, agents, variables et secrets. */
import { R } from "./commun.js";

export default [
  {
    id: "jk-01", section: "Découvrir Jenkins", title: "À quoi sert Jenkins ?", xp: 40, theoryOnly: true,
    theory: R`<p><strong>Le problème.</strong> Sans automatisation, chaque développeur teste « quand il y pense », la construction de l'application dépend du poste de celui qui la fait, et la mise en production est une procédure manuelle que deux personnes savent faire. Les erreurs arrivent tard, en production.</p>
<p><strong>Ce que fait Jenkins.</strong> Jenkins est un serveur d'automatisation libre, autohébergé, très répandu dans les grandes entreprises, les banques et l'industrie. À chaque modification poussée dans Git, il exécute un <strong>pipeline</strong> décrit dans un fichier <strong>@@Jenkinsfile@@</strong> versionné avec le code : installer, tester, analyser, construire l'image Docker, la publier, déployer.</p>
<p><strong>Sa place dans la chaîne :</strong></p>
<ol><li><strong>Code</strong> : le développeur pousse ; GitHub prévient Jenkins par un <em>webhook</em>.</li>
<li><strong>Build et tests</strong> : Jenkins lance le pipeline sur un <strong>agent</strong> (une machine ou un conteneur), construit et teste.</li>
<li><strong>Livraison</strong> : il publie l'image dans un registre, puis déclenche le déploiement (directement, ou en mettant à jour le dépôt que surveille Argo CD).</li>
<li><strong>Retour</strong> : le résultat revient dans la pull request ; en cas d'échec, l'équipe est prévenue.</li></ol>
<p><strong>Son architecture.</strong> Un <strong>contrôleur</strong> (l'interface web, la configuration, la file d'attente des builds) et des <strong>agents</strong> qui exécutent le travail. Bonne pratique : le contrôleur n'exécute aucun build lui-même (zéro exécuteur), il distribue.</p>
<p><strong>Jenkins ou GitHub Actions ?</strong></p>
<table><thead><tr><th>GitHub Actions</th><th>Jenkins</th></tr></thead><tbody>
<tr><td>Workflow YAML dans @@.github/workflows@@</td><td>@@Jenkinsfile@@ en Groovy déclaratif, à la racine du dépôt</td></tr>
<tr><td>job, @@runs-on@@</td><td>stage, @@agent@@</td></tr>
<tr><td>@@needs@@</td><td>ordre des stages, @@parallel@@</td></tr>
<tr><td>@@if:@@</td><td>@@when { … }@@</td></tr>
<tr><td>secrets du dépôt</td><td>credentials Jenkins</td></tr>
<tr><td>actions du Marketplace</td><td>plugins et bibliothèques partagées</td></tr>
<tr><td>runners hébergés par GitHub</td><td>contrôleur et agents que tu administres</td></tr></tbody></table>
<p>Jenkins demande plus d'administration (mises à jour, plugins, sécurité), mais il tourne n'importe où, y compris dans un réseau d'entreprise fermé, et se branche sur n'importe quel outil. En entretien, savoir passer de l'un à l'autre est un vrai atout.</p>
<p>Dans ce cours, tu écris des Jenkinsfile que Boucle analyse et dont il simule les builds (branche, pull request, tag, échec d'un stage). Pour un vrai Jenkins, suis le <a href="#installer-devops">guide des outils DevOps</a> : il tourne dans un conteneur Docker.</p>`,
    quiz: [
      { q: "Où vit le Jenkinsfile d'une application ?", options: ["Dans la configuration du serveur Jenkins", "À la racine du dépôt Git, versionné avec le code", "Sur chaque agent", "Dans le registre d'images"], answer: 1, explain: "C'est le principe du « pipeline as code » : le pipeline évolue et se relit en revue de code avec l'application." },
      { q: "Pourquoi configurer le contrôleur Jenkins avec zéro exécuteur ?", options: ["Pour économiser des licences", "Pour qu'aucun build ne tourne sur la machine qui détient la configuration et les secrets : un build malveillant ne peut pas l'atteindre", "Parce que le contrôleur ne sait pas lancer de commande", "Pour accélérer l'interface web"], answer: 1, explain: "Les builds exécutent du code venu des dépôts : on les isole sur des agents." },
      { q: "Quel est l'équivalent Jenkins de « if: github.ref == 'refs/heads/main' » ?", options: ["agent { label 'main' }", "when { branch 'main' }", "options { main() }", "post { main { } }"], answer: 1, explain: "when décide si un stage s'exécute ; branch compare la branche construite." }
    ]
  },
  {
    id: "jk-02", section: "Découvrir Jenkins", title: "Premier Jenkinsfile", xp: 90,
    theory: R`<p>Un pipeline déclaratif a toujours la même charpente : un bloc @@pipeline@@, un @@agent@@ (où exécuter), et des @@stages@@, chacun avec ses @@steps@@ :</p>
~~~groovy
pipeline {
  agent any
  stages {
    stage('Installer') {
      steps {
        sh 'pip install -r requirements.txt'
      }
    }
    stage('Tests') {
      steps {
        sh 'pytest -q'
      }
    }
  }
}
~~~
<p>Clique sur <strong>Analyser</strong> : Boucle vérifie la structure comme Jenkins, puis simule un build sur deux branches. Les stages s'exécutent dans l'ordre ; si l'un échoue, les suivants sont sautés et le build est en échec.</p>
<p>Les étapes les plus courantes :</p>
<ul><li>@@sh 'commande'@@ : une commande shell (@@bat@@ sur un agent Windows) ; un code de sortie non nul fait échouer le stage ;</li>
<li>@@echo 'texte'@@ : un message dans la console ;</li>
<li>@@checkout scm@@ : récupérer le code (fait automatiquement au début du pipeline) ;</li>
<li>@@junit 'reports/*.xml'@@ et @@archiveArtifacts 'dist/*'@@ : publier les résultats de tests et les fichiers produits.</li></ul>
<p>L'erreur de débutant la plus fréquente : mettre @@sh@@ directement dans @@stage@@. Jenkins refuse le fichier avant même de commencer :</p>
<pre class="out">WorkflowScript: 4: Unknown stage section "sh". Starting with version 0.5, steps in a stage must be in a ‘steps’ block. @ line 4, column 7.</pre>
<p>Dans un vrai Jenkins, on crée un job de type <strong>Pipeline</strong> (ou <strong>Multibranch Pipeline</strong>, chapitre suivant) qui lit le Jenkinsfile du dépôt.</p>`,
    quiz: [
      { q: "Quelles sections un pipeline déclaratif doit-il obligatoirement contenir ?", options: ["stages seulement", "agent et stages", "agent, stages et post", "environment et stages"], answer: 1, explain: "Sans agent, Jenkins répond Missing required section \"agent\" ; sans stages, Missing required section \"stages\"." },
      { q: "La commande de Tests renvoie le code 1. Que devient le stage suivant ?", options: ["Il s'exécute quand même", "Il est sauté : le build est en échec", "Jenkins relance Tests trois fois", "Il s'exécute sur un autre agent"], answer: 1, explain: "Skipped due to earlier failure(s) : la suite ne s'exécute pas après un échec." }
    ],
    challenge: {
      file: "Jenkinsfile",
      prompt: R`<p>Ce Jenkinsfile est refusé par Jenkins. Corrige-le pour obtenir trois stages, dans l'ordre :</p><ol><li>@@Installer@@ : @@pip install -r requirements.txt@@ ;</li><li>@@Tests@@ : @@pytest -q@@ ;</li><li>@@Paquet@@ : @@python -m build@@, puis archive les fichiers produits avec @@archiveArtifacts 'dist/*'@@.</li></ol><p>Le rapport sous l'éditeur se met à jour pendant que tu tapes.</p>`,
      starter: R`pipeline {
  stages {
    stage('Installer') {
      sh 'pip install -r requirements.txt'
    }
    stage('Tests') {
      steps {
        sh 'pytest -q'
      }
    }
  }
}
`,
      solution: R`pipeline {
  agent any
  stages {
    stage('Installer') {
      steps {
        sh 'pip install -r requirements.txt'
      }
    }
    stage('Tests') {
      steps {
        sh 'pytest -q'
      }
    }
    stage('Paquet') {
      steps {
        sh 'python -m build'
        archiveArtifacts 'dist/*'
      }
    }
  }
}
`,
      checks: { stages: ["Installer", "Tests", "Paquet"], agent: { pipeline: "any" }, steps: { Installer: ["pip install -r requirements.txt"], Tests: ["pytest -q"], Paquet: ["python -m build", "archiveArtifacts"] }, order: { Paquet: ["python -m build", "archiveArtifacts"] },
        scenarios: [{ event: { branch: "main", fail: ["Tests"] }, fail: ["Tests"], skip: ["Paquet"], result: "FAILURE", label: "Si les tests échouent, Paquet est sauté et le build échoue" }] },
      hint: "Deux erreurs de structure : il manque l'agent (agent any, juste sous pipeline), et les commandes d'un stage vont dans un bloc steps { }. Ajoute ensuite le troisième stage."
    }
  },
  {
    id: "jk-03", section: "Découvrir Jenkins", title: "Agents et conteneurs", xp: 100,
    theory: R`<p>L'@@agent@@ dit <em>où</em> s'exécute le pipeline :</p>
<ul><li>@@agent any@@ : le premier agent libre ;</li>
<li>@@agent { label 'linux && docker' }@@ : un agent qui porte ces étiquettes ;</li>
<li>@@agent { docker { image 'python:3.12-slim' } }@@ : un conteneur créé à partir de cette image, sur un agent qui a Docker. Le build dispose exactement des outils de l'image, et rien ne traîne d'un build à l'autre ;</li>
<li>@@agent none@@ en tête du pipeline : chaque stage déclare son propre agent.</li></ul>
~~~groovy
pipeline {
  agent none
  stages {
    stage('API') {
      agent { docker { image 'python:3.12-slim' } }
      steps { sh 'pip install -r requirements.txt && pytest -q' }
    }
    stage('Front') {
      agent { docker { image 'node:22-alpine' } }
      steps { sh 'npm ci && npm test' }
    }
  }
}
~~~
<p>Chaque stage a ainsi les bons outils, sans installer Python et Node.js sur les agents. Fixe toujours la version de l'image : avec @@python@@ ou @@:latest@@, le build change le jour où l'image est republiée (Boucle t'avertit).</p>
<p>Avec @@agent none@@, un stage sans agent ne peut rien exécuter : pas d'espace de travail, pas de @@sh@@. Et chaque agent de stage a son propre espace de travail : pour passer des fichiers d'un stage à l'autre, on utilise @@stash@@ et @@unstash@@, ou un registre d'artefacts.</p>
<p>Sur ton Jenkins en conteneur (guide d'installation), l'agent Docker demande que Jenkins puisse lancer des conteneurs : un agent dédié avec Docker, ou le plugin Docker Pipeline et l'accès au moteur Docker. Le mini-projet du module te guide.</p>`,
    quiz: [
      { q: "Pourquoi préférer agent { docker { image 'python:3.12-slim' } } à agent any pour des tests Python ?", options: ["C'est plus rapide dans tous les cas", "Le build a exactement les outils de l'image, la même version partout, sans rien installer sur l'agent", "Jenkins l'exige pour Python", "Pour éviter d'écrire des steps"], answer: 1, explain: "L'environnement du build est décrit dans le Jenkinsfile, donc reproductible." },
      { q: "Avec agent none en tête de pipeline, un stage sans agent contient sh 'make'. Que se passe-t-il ?", options: ["Il tourne sur le contrôleur", "Il ne peut pas exécuter sh : il n'a ni agent ni espace de travail", "Jenkins choisit un agent au hasard", "Il est sauté sans erreur"], answer: 1, explain: "agent none impose que chaque stage qui exécute des commandes déclare son agent." }
    ],
    challenge: {
      file: "Jenkinsfile",
      prompt: R`<p>Le dépôt contient une API Python et un front Node.js, et les agents n'ont ni Python ni Node.js installés. Réécris le pipeline :</p><ol><li>@@agent none@@ en tête ;</li><li>stage @@API@@ dans un conteneur @@python:3.12-slim@@ : @@pip install -r requirements.txt@@ puis @@pytest -q@@ ;</li><li>stage @@Front@@ dans un conteneur @@node:22-alpine@@ : @@npm ci@@ puis @@npm test@@.</li></ol><p>Aucun avertissement ne doit rester.</p>`,
      starter: R`pipeline {
  agent any
  stages {
    stage('API') {
      steps {
        sh 'pip install -r requirements.txt'
        sh 'pytest -q'
      }
    }
    stage('Front') {
      agent { docker { image 'node' } }
      steps {
        sh 'npm ci'
        sh 'npm test'
      }
    }
  }
}
`,
      solution: R`pipeline {
  agent none
  stages {
    stage('API') {
      agent { docker { image 'python:3.12-slim' } }
      steps {
        sh 'pip install -r requirements.txt'
        sh 'pytest -q'
      }
    }
    stage('Front') {
      agent { docker { image 'node:22-alpine' } }
      steps {
        sh 'npm ci'
        sh 'npm test'
      }
    }
  }
}
`,
      checks: { stages: ["API", "Front"], agent: { pipeline: "none", API: "docker:python:3.12-slim", Front: "docker:node:22-alpine" }, order: { API: ["pip install", "pytest -q"], Front: ["npm ci", "npm test"] }, noWarnings: true },
      hint: "Remplace agent any par agent none, donne au stage API un agent { docker { image 'python:3.12-slim' } }, et fixe la version de l'image du front : node:22-alpine."
    }
  },
  {
    id: "jk-04", section: "Découvrir Jenkins", title: "Variables, paramètres et secrets", xp: 110,
    theory: R`<p>Le bloc @@environment@@ définit des variables pour tout le pipeline (ou un stage) ; Jenkins fournit aussi les siennes : @@BUILD_NUMBER@@, @@BRANCH_NAME@@, @@GIT_COMMIT@@, @@JOB_NAME@@…</p>
~~~groovy
pipeline {
  agent any
  parameters {
    booleanParam(name: 'PUBLIER', defaultValue: false, description: "Pousser l'image ?")
  }
  environment {
    IMAGE = 'ghcr.io/demo/api'
    REGISTRE = credentials('ghcr')
  }
  stages {
    stage('Image') {
      steps {
        sh 'docker build -t $IMAGE:$BUILD_NUMBER .'
        sh 'echo $REGISTRE_PSW | docker login ghcr.io -u $REGISTRE_USR --password-stdin'
      }
    }
  }
}
~~~
<p><strong>Les secrets</strong> ne s'écrivent jamais dans le Jenkinsfile. On les enregistre dans Jenkins (<em>Manage Jenkins, Credentials</em>), avec un identifiant, puis :</p>
<ul><li>@@REGISTRE = credentials('ghcr')@@ dans @@environment@@ : pour un identifiant et mot de passe, Jenkins crée @@REGISTRE_USR@@ et @@REGISTRE_PSW@@ ;</li>
<li>ou @@withCredentials([usernamePassword(credentialsId: 'ghcr', usernameVariable: 'U', passwordVariable: 'P')]) { … }@@, limité au bloc.</li></ul>
<p>Jenkins masque leur valeur dans la console (@@****@@).</p>
<p><strong>Le piège des guillemets.</strong> Entre guillemets doubles, Groovy remplace @@€{…}@@ <em>avant</em> de lancer le shell : le secret se retrouve en clair dans la commande, visible dans la liste des processus. Entre guillemets simples, c'est le shell qui lit la variable d'environnement. Jenkins l'écrit d'ailleurs dans la console :</p>
<pre class="out">Warning: A secret was passed to "sh" using Groovy String interpolation, which is insecure.</pre>
<p>Règle simple : guillemets simples pour les commandes qui touchent un secret ; guillemets doubles seulement pour interpoler une valeur non secrète, par exemple @@sh "docker build -t €{IMAGE}:€{BUILD_NUMBER} ."@@.</p>
<p><strong>Les paramètres</strong> (@@parameters { }@@) ajoutent un formulaire « Build with Parameters » ; on les lit avec @@params.PUBLIER@@.</p>`,
    quiz: [
      { q: "environment { REG = credentials('ghcr') } avec un identifiant et un mot de passe : quelles variables obtient-on ?", options: ["REG seulement", "REG, REG_USR et REG_PSW", "USERNAME et PASSWORD", "ghcr_user et ghcr_password"], answer: 1, explain: "REG contient « utilisateur:mot de passe », REG_USR et REG_PSW chaque partie." },
      { q: "Pourquoi sh 'echo $TOKEN | docker login …' est-il plus sûr que sh \"echo ${TOKEN} | docker login …\" ?", options: ["Ce n'est pas plus sûr", "Avec des guillemets simples, c'est le shell qui lit la variable : le secret n'est pas écrit en clair dans la commande", "Les guillemets simples chiffrent la valeur", "Les guillemets doubles sont interdits dans sh"], answer: 1, explain: "L'interpolation Groovy insère la valeur dans la commande avant son exécution." }
    ],
    challenge: {
      file: "Jenkinsfile",
      prompt: R`<p>Un collègue a écrit le jeton du registre en dur, puis l'a interpolé. Corrige :</p><ol><li>le jeton vient des credentials Jenkins d'identifiant @@ghcr@@ (identifiant et mot de passe), dans la variable @@REGISTRE@@ ;</li><li>la connexion lit @@REGISTRE_USR@@ et @@REGISTRE_PSW@@ par le shell (guillemets simples), avec @@--password-stdin@@ ;</li><li>le jeton @@ghp_@@ ne doit plus apparaître dans le fichier, et aucun avertissement ne doit rester.</li></ol>`,
      starter: R`pipeline {
  agent any
  environment {
    IMAGE = 'ghcr.io/demo/api'
    TOKEN = 'ghp_9Fz2kLq81TmA0xYvR4cWb7NdE3sUo6PjHi5G'
  }
  stages {
    stage('Image') {
      steps {
        sh "docker build -t €{IMAGE}:€{BUILD_NUMBER} ."
        sh "docker login ghcr.io -u demo -p €{TOKEN}"
        sh "docker push €{IMAGE}:€{BUILD_NUMBER}"
      }
    }
  }
}
`,
      solution: R`pipeline {
  agent any
  environment {
    IMAGE = 'ghcr.io/demo/api'
    REGISTRE = credentials('ghcr')
  }
  stages {
    stage('Image') {
      steps {
        sh "docker build -t €{IMAGE}:€{BUILD_NUMBER} ."
        sh 'echo $REGISTRE_PSW | docker login ghcr.io -u $REGISTRE_USR --password-stdin'
        sh "docker push €{IMAGE}:€{BUILD_NUMBER}"
      }
    }
  }
}
`,
      checks: { credentials: { REGISTRE: "ghcr" }, order: { Image: ["docker build", "--password-stdin", "docker push"] }, lacks: ["ghp_"], noWarnings: true },
      hint: "Remplace la ligne TOKEN par REGISTRE = credentials('ghcr'), puis connecte-toi avec sh 'echo $REGISTRE_PSW | docker login ghcr.io -u $REGISTRE_USR --password-stdin' : guillemets simples, pour que ce soit le shell qui lise le secret."
    }
  }
];
