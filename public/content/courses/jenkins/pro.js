/* Cours Jenkins — chapitres 2 et 3 : conditions et parallélisme, robustesse, multibranche, migration depuis
   GitHub Actions, pièges, mini-projet et entretien. */
import { R } from "./commun.js";

export default [
  {
    id: "jk-05", section: "Construire un vrai pipeline", title: "Conditions et parallélisme", xp: 110,
    theory: R`<p>Dans un job <strong>multibranche</strong>, chaque branche et chaque pull request a son propre build, avec le même Jenkinsfile. @@when@@ décide qui fait quoi :</p>
~~~groovy
pipeline {
  agent any
  stages {
    stage('Qualité') {
      parallel {
        stage('Lint')  { steps { sh 'ruff check .' } }
        stage('Tests') { steps { sh 'pytest -q' } }
      }
    }
    stage('Prévisualisation') {
      when { changeRequest target: 'main' }
      steps { sh './deploy.sh preview' }
    }
    stage('Production') {
      when { branch 'main' }
      steps { sh './deploy.sh prod' }
    }
    stage('Release') {
      when { buildingTag() }
      steps { sh './release.sh' }
    }
  }
}
~~~
<p>Analyse-le et compare les onglets : la branche @@main@@ déploie en production, une pull request vers @@main@@ obtient une prévisualisation, un tag lance la release. Les conditions utiles :</p>
<ul><li>@@branch 'main'@@, @@branch 'release/*'@@ : la branche construite (un motif est accepté) ;</li>
<li>@@changeRequest()@@ ou @@changeRequest target: 'main'@@ : une pull request ;</li>
<li>@@buildingTag()@@, @@tag 'v*'@@ : un build de tag ;</li>
<li>@@environment name: 'DEPLOY', value: 'true'@@, @@expression { return params.PUBLIER }@@ ;</li>
<li>@@not { … }@@, @@allOf { … }@@, @@anyOf { … }@@ pour combiner.</li></ul>
<p>Attention : pour une pull request, @@BRANCH_NAME@@ vaut @@PR-12@@, pas le nom de la branche source. @@branch 'main'@@ est donc faux pendant la revue, et c'est voulu.</p>
<p><strong>parallel</strong> lance plusieurs stages en même temps (sur des agents différents si besoin). Si l'un échoue, les autres vont quand même au bout, sauf avec @@failFast true@@, qui interrompt les autres dès le premier échec. Le stage qui suit le parallel n'est exécuté que si toutes les branches réussissent.</p>`,
    quiz: [
      { q: "Pour une pull request numéro 12, que vaut BRANCH_NAME dans un job multibranche ?", options: ["Le nom de la branche source", "main", "PR-12", "Il est vide"], answer: 2, explain: "Le nom de la branche source est dans CHANGE_BRANCH, la cible dans CHANGE_TARGET." },
      { q: "Dans un parallel sans failFast, Lint échoue. Que devient Tests ?", options: ["Il est interrompu", "Il va au bout ; le stage parallel est en échec et la suite est sautée", "Il est relancé", "Il devient instable"], answer: 1, explain: "Sans failFast, chaque branche termine : tu obtiens tous les résultats en un build." }
    ],
    challenge: {
      file: "Jenkinsfile",
      prompt: R`<p>Le pipeline déploie en production à chaque build, même sur une branche de fonctionnalité. Corrige-le :</p><ol><li>@@Lint@@ et @@Tests@@ tournent en parallèle dans un stage @@Qualité@@ ;</li><li>@@Production@@ ne s'exécute que sur la branche @@main@@ ;</li><li>un nouveau stage @@Release@@ (@@./release.sh@@), à la fin, ne s'exécute que pour un tag.</li></ol><p>Les scénarios vérifiés : une branche de fonctionnalité, @@main@@, un tag, et @@main@@ avec Tests en échec.</p>`,
      starter: R`pipeline {
  agent any
  stages {
    stage('Lint') {
      steps { sh 'ruff check .' }
    }
    stage('Tests') {
      steps { sh 'pytest -q' }
    }
    stage('Production') {
      steps { sh './deploy.sh prod' }
    }
  }
}
`,
      solution: R`pipeline {
  agent any
  stages {
    stage('Qualité') {
      parallel {
        stage('Lint') {
          steps { sh 'ruff check .' }
        }
        stage('Tests') {
          steps { sh 'pytest -q' }
        }
      }
    }
    stage('Production') {
      when { branch 'main' }
      steps { sh './deploy.sh prod' }
    }
    stage('Release') {
      when { buildingTag() }
      steps { sh './release.sh' }
    }
  }
}
`,
      checks: { stages: ["Qualité", "Production", "Release"], parallel: { "Qualité": ["Lint", "Tests"] }, steps: { Production: ["./deploy.sh prod"], Release: ["./release.sh"] },
        scenarios: [
          { event: { branch: "feature/recherche" }, run: ["Lint", "Tests"], skip: ["Production", "Release"], result: "SUCCESS" },
          { event: { branch: "main" }, run: ["Lint", "Tests", "Production"], skip: ["Release"], result: "SUCCESS" },
          { event: { tag: "v1.4.0" }, run: ["Release"], skip: ["Production"], result: "SUCCESS" },
          { event: { branch: "main", fail: ["Tests"] }, run: ["Lint"], fail: ["Tests"], skip: ["Production"], result: "FAILURE", label: "Sur main avec Tests en échec : Lint va au bout, Production est sauté" }
        ] },
      hint: "Regroupe Lint et Tests dans stage('Qualité') { parallel { … } }. Ajoute when { branch 'main' } à Production, et un stage Release avec when { buildingTag() }."
    }
  },
  {
    id: "jk-06", section: "Construire un vrai pipeline", title: "post, délais, reprises et validation manuelle", xp: 120,
    theory: R`<p>Un pipeline de production doit savoir finir proprement, ne jamais rester bloqué, et demander une validation avant les actions risquées.</p>
<p><strong>post</strong> s'exécute après le pipeline (ou un stage), selon le résultat : @@always@@, @@success@@, @@failure@@, @@unstable@@, @@aborted@@, @@changed@@ (résultat différent du build précédent), @@fixed@@ (il était en échec, il réussit), @@regression@@, et @@cleanup@@ en tout dernier.</p>
~~~groovy
pipeline {
  agent any
  options {
    timeout(time: 20, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }
  stages {
    stage('Tests') {
      steps { sh 'pytest -q --junitxml=reports/tests.xml' }
      post { always { junit 'reports/*.xml' } }
    }
    stage('Production') {
      when { branch 'main' }
      input { message 'Déployer en production ?' }
      steps {
        retry(3) { sh './deploy.sh prod' }
      }
    }
  }
  post {
    failure { echo "Build €{BUILD_NUMBER} en échec : €{BUILD_URL}" }
    cleanup { cleanWs() }
  }
}
~~~
<ul><li>@@junit@@ dans @@post { always }@@ : les résultats de tests sont publiés <em>même quand les tests échouent</em>, ce qui est précisément le moment où on en a besoin ;</li>
<li>@@timeout@@ : un build bloqué (test qui attend le réseau, prompt oublié) est interrompu au lieu d'occuper un agent pendant des heures ;</li>
<li>@@disableConcurrentBuilds()@@ : deux déploiements de la même branche ne se marchent pas dessus ;</li>
<li>@@retry(3) { … }@@ : pour une opération réseau capricieuse. Ne l'utilise pas pour masquer un test instable : corrige le test ;</li>
<li>@@input@@ : le build attend qu'une personne autorisée clique sur « Proceed ». Refusé, le build est @@ABORTED@@ et @@post { aborted }@@ s'exécute ;</li>
<li>@@cleanWs()@@ dans @@cleanup@@ : l'espace de travail ne s'accumule pas sur l'agent.</li></ul>
<p>Dans les onglets d'un défi ou d'un extrait, Boucle simule aussi un échec : essaie de lire la console pour voir l'ordre des blocs post.</p>`,
    quiz: [
      { q: "Pourquoi publier les résultats JUnit dans post { always } plutôt qu'à la fin de steps ?", options: ["C'est plus rapide", "Si les tests échouent, steps s'arrête avant : seul post { always } publie le rapport qui explique l'échec", "junit est interdit dans steps", "Pour qu'il s'exécute avant les tests"], answer: 1, explain: "Le rapport de tests sert surtout quand ça casse." },
      { q: "Un build précédent était en échec ; celui-ci réussit. Quels blocs post s'exécutent (parmi always, changed, fixed, regression) ?", options: ["always seulement", "always, changed et fixed", "always et regression", "changed seulement"], answer: 1, explain: "Le résultat change (changed) et repasse au vert (fixed)." }
    ],
    challenge: {
      file: "Jenkinsfile",
      prompt: R`<p>Rends ce pipeline digne de la production :</p><ol><li>le build entier s'arrête au bout de <strong>30 minutes</strong> au plus, et deux builds de la même branche ne tournent jamais en même temps ;</li><li>les résultats de tests (@@reports/*.xml@@) sont publiés par @@junit@@ même quand les tests échouent ;</li><li>le stage @@Production@@ demande une validation manuelle (@@input@@) ;</li><li>en cas d'échec du pipeline, un message est affiché avec @@echo@@ ; et l'espace de travail est toujours nettoyé (@@cleanWs()@@).</li></ol>`,
      starter: R`pipeline {
  agent any
  stages {
    stage('Tests') {
      steps {
        sh 'pytest -q --junitxml=reports/tests.xml'
        junit 'reports/*.xml'
      }
    }
    stage('Production') {
      when { branch 'main' }
      steps { sh './deploy.sh prod' }
    }
  }
}
`,
      solution: R`pipeline {
  agent any
  options {
    timeout(time: 30, unit: 'MINUTES')
    disableConcurrentBuilds()
  }
  stages {
    stage('Tests') {
      steps {
        sh 'pytest -q --junitxml=reports/tests.xml'
      }
      post {
        always { junit 'reports/*.xml' }
      }
    }
    stage('Production') {
      when { branch 'main' }
      input { message 'Déployer en production ?' }
      steps { sh './deploy.sh prod' }
    }
  }
  post {
    failure { echo 'Le build a échoué : voir la console et le rapport de tests.' }
    always { cleanWs() }
  }
}
`,
      checks: { timeout: 30, options: ["disableConcurrentBuilds"], post: { Tests: ["always"], pipeline: ["failure"] }, postSteps: { "Tests.always": ["junit"], "pipeline.failure": ["echo"] }, contains: ["input"],
        scenarios: [
          { event: { branch: "main", fail: ["Tests"] }, fail: ["Tests"], skip: ["Production"], post: ["failure"], result: "FAILURE", label: "Tests en échec : le rapport est publié, Production est sauté, post failure s'exécute" },
          { event: { branch: "main", abortInput: true }, run: ["Tests"], result: "ABORTED", label: "Validation refusée : le build est interrompu (ABORTED)" }
        ] },
      hint: "options { timeout(time: 30, unit: 'MINUTES'); disableConcurrentBuilds() } sous l'agent ; déplace junit dans post { always { … } } du stage Tests ; input { message '…' } dans Production ; et un post de pipeline avec failure { echo '…' } et always (ou cleanup) { cleanWs() }."
    }
  },
  {
    id: "jk-07", section: "Construire un vrai pipeline", title: "Multibranche, webhooks et bibliothèques partagées", xp: 70, theoryOnly: true,
    theory: R`<p><strong>Le job multibranche.</strong> Plutôt qu'un job par branche, on crée un <strong>Multibranch Pipeline</strong> qui pointe vers le dépôt. Jenkins découvre chaque branche et chaque pull request qui contient un Jenkinsfile, et leur crée un build. Les variables @@BRANCH_NAME@@, @@CHANGE_ID@@, @@CHANGE_TARGET@@ et @@TAG_NAME@@ disent ce qui est construit, et @@when@@ s'en sert.</p>
<p><strong>Déclencher les builds.</strong> Deux façons :</p>
<ul><li>un <strong>webhook</strong> GitHub (paramètres du dépôt, Webhooks) vers @@https://jenkins.exemple/github-webhook/@@ : GitHub prévient Jenkins à chaque push, le build part dans la seconde ;</li>
<li>@@triggers { pollSCM('H/5 * * * *') }@@ : Jenkins interroge le dépôt toutes les 5 minutes. Plus simple quand Jenkins n'est pas joignable depuis Internet, mais plus lent et plus coûteux. @@H@@ répartit les jobs dans le créneau pour éviter qu'ils démarrent tous à la même minute.</li></ul>
<p>@@triggers { cron('H 2 * * *') }@@ lance un build nocturne (analyse de sécurité, tests longs).</p>
<p><strong>Les bibliothèques partagées.</strong> Quand cinquante dépôts copient les mêmes étapes, on les met dans une <em>shared library</em> : un dépôt Git de fonctions Groovy (@@vars/construireImage.groovy@@), déclaré dans Jenkins et importé en tête du Jenkinsfile :</p>
~~~groovy norun
@Library('outils-ci@v2') _
pipeline {
  agent any
  stages {
    stage('Image') { steps { construireImage(nom: 'api') } }
  }
}
~~~
<p>Épingle la version (@@@v2@@) : une modification de la bibliothèque ne doit pas casser tous les pipelines d'un coup.</p>
<p><strong>Jenkins en code.</strong> La configuration du contrôleur (credentials, agents, plugins, sécurité) se décrit aussi dans un fichier YAML avec le plugin <strong>Configuration as Code</strong> (JCasC), versionné et relu comme le reste. Avec les plugins listés dans un fichier et Jenkins lancé dans un conteneur, on peut reconstruire le serveur à l'identique.</p>
<p><strong>Administrer Jenkins</strong>, c'est aussi : mettre à jour le contrôleur et les plugins (les failles de plugins sont la première source d'incidents de sécurité), sauvegarder @@JENKINS_HOME@@, limiter les droits (Matrix Authorization), et garder le contrôleur sans exécuteur.</p>`,
    quiz: [
      { q: "Ton Jenkins est derrière le pare-feu de l'entreprise : GitHub ne peut pas l'appeler. Comment déclencher les builds ?", options: ["C'est impossible", "triggers { pollSCM('H/5 * * * *') } : Jenkins interroge le dépôt", "Un cron sur le poste du développeur", "agent any"], answer: 1, explain: "Le polling inverse le sens : c'est Jenkins qui va chercher les changements." },
      { q: "Pourquoi écrire @Library('outils-ci@v2') plutôt que @Library('outils-ci') ?", options: ["La syntaxe l'exige", "Pour figer la version : une modification de la bibliothèque ne casse pas tous les pipelines en même temps", "Pour aller plus vite", "Pour l'utiliser hors de Jenkins"], answer: 1, explain: "Même logique que les versions de dépendances ou d'images." },
      { q: "Quelle est la première source de failles de sécurité sur un serveur Jenkins ?", options: ["Le Jenkinsfile", "Les plugins pas à jour", "Les agents Linux", "Le langage Groovy"], answer: 1, explain: "Les avis de sécurité Jenkins portent surtout sur des plugins : on les met à jour régulièrement et on retire ceux qui ne servent pas." }
    ]
  },
  {
    id: "jk-08", section: "Construire un vrai pipeline", title: "Traduire un workflow GitHub Actions", xp: 120,
    theory: R`<p>En entreprise, tu passeras souvent d'un outil de CI à l'autre. La méthode : repérer les concepts, puis les traduire un par un.</p>
<table><thead><tr><th>GitHub Actions</th><th>Jenkinsfile</th></tr></thead><tbody>
<tr><td>@@on: push@@, @@pull_request@@</td><td>job multibranche (chaque branche et PR), webhook</td></tr>
<tr><td>@@jobs.x.runs-on: ubuntu-latest@@</td><td>@@agent { docker { image '…' } }@@ ou @@agent { label '…' }@@</td></tr>
<tr><td>@@container: python:3.12@@</td><td>@@agent { docker { image 'python:3.12-slim' } }@@</td></tr>
<tr><td>@@needs: [a, b]@@ entre jobs</td><td>ordre des stages ; @@parallel@@ pour ce qui ne dépend de rien</td></tr>
<tr><td>@@if: github.ref == 'refs/heads/main'@@</td><td>@@when { branch 'main' }@@</td></tr>
<tr><td>@@if: startsWith(github.ref, 'refs/tags/')@@</td><td>@@when { buildingTag() }@@</td></tr>
<tr><td>@@€{{ secrets.X }}@@</td><td>@@credentials('x')@@ ou @@withCredentials@@</td></tr>
<tr><td>@@actions/upload-artifact@@</td><td>@@archiveArtifacts@@, @@junit@@</td></tr>
<tr><td>@@if: failure()@@, @@if: always()@@</td><td>@@post { failure { } always { } }@@</td></tr>
<tr><td>@@timeout-minutes@@, @@concurrency@@</td><td>@@options { timeout(…); disableConcurrentBuilds() }@@</td></tr></tbody></table>
<p>Ce qui n'a pas d'équivalent direct : les <em>actions</em> du Marketplace (@@actions/setup-python@@…). Dans Jenkins, on choisit une image d'agent qui contient déjà l'outil, ou un plugin, ou une étape de la bibliothèque partagée.</p>`,
    quiz: [
      { q: "Quel est l'équivalent Jenkins de « needs: [lint, tests] » quand lint et tests sont indépendants ?", options: ["when", "Un stage parallel { Lint, Tests }, suivi du stage qui en dépend", "post { always }", "retry(2)"], answer: 1, explain: "Les stages s'exécutent dans l'ordre ; parallel regroupe ceux qui peuvent tourner ensemble." },
      { q: "Comment remplacer l'étape uses: actions/setup-python@v5 ?", options: ["Il n'y a aucun moyen", "Un agent dont l'image contient déjà Python, par exemple agent { docker { image 'python:3.12-slim' } }", "Un bloc post", "Un paramètre booleanParam"], answer: 1, explain: "L'environnement vient de l'image de l'agent." }
    ],
    challenge: {
      file: "Jenkinsfile",
      prompt: R`<p>Traduis ce workflow en Jenkinsfile :</p>
<pre class="log-inline">on: [push, pull_request]
jobs:
  lint:
    runs-on: ubuntu-latest
    container: python:3.12-slim
    steps:
      - run: ruff check .
  tests:
    runs-on: ubuntu-latest
    container: python:3.12-slim
    steps:
      - run: pytest -q --junitxml=reports/tests.xml
      - if: always()
        uses: actions/upload-artifact@v4   # rapport de tests
  image:
    needs: [lint, tests]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - run: docker build -t ghcr.io/demo/api:€{{ github.run_number }} .</pre>
<p>Attendu : un agent Docker @@python:3.12-slim@@ pour tout le pipeline ; @@Lint@@ et @@Tests@@ en parallèle dans un stage @@Qualité@@ ; le rapport publié par @@junit 'reports/*.xml'@@ même en cas d'échec ; un stage @@Image@@ (@@docker build@@ avec le numéro de build) seulement sur @@main@@ ; et un délai maximal de 15 minutes pour le pipeline.</p>`,
      starter: R`pipeline {
  agent any
  stages {
    stage('Qualité') {
      steps {
        sh 'ruff check .'
      }
    }
  }
}
`,
      solution: R`pipeline {
  agent { docker { image 'python:3.12-slim' } }
  options {
    timeout(time: 15, unit: 'MINUTES')
  }
  stages {
    stage('Qualité') {
      parallel {
        stage('Lint') {
          steps { sh 'ruff check .' }
        }
        stage('Tests') {
          steps { sh 'pytest -q --junitxml=reports/tests.xml' }
          post {
            always { junit 'reports/*.xml' }
          }
        }
      }
    }
    stage('Image') {
      when { branch 'main' }
      steps {
        sh 'docker build -t ghcr.io/demo/api:$BUILD_NUMBER .'
      }
    }
  }
}
`,
      checks: { stages: ["Qualité", "Image"], agent: { pipeline: "docker:python:3.12-slim" }, parallel: { "Qualité": ["Lint", "Tests"] }, steps: { Lint: ["ruff check ."], Tests: ["pytest -q"], Image: ["docker build", "BUILD_NUMBER"] }, postSteps: { "Tests.always": ["junit"] }, timeout: 15,
        scenarios: [
          { event: { pr: { id: 12, target: "main" } }, run: ["Lint", "Tests"], skip: ["Image"], result: "SUCCESS" },
          { event: { branch: "main" }, run: ["Lint", "Tests", "Image"], result: "SUCCESS" }
        ] },
      hint: "runs-on et container deviennent agent { docker { image 'python:3.12-slim' } } ; needs devient l'ordre Qualité (parallel Lint/Tests) puis Image ; if: always() devient post { always { junit … } } dans Tests ; github.run_number devient $BUILD_NUMBER ; timeout-minutes devient options { timeout(time: 15, unit: 'MINUTES') }."
    }
  },
  {
    id: "jk-09", section: "Pièges et erreurs classiques", title: "Pièges et erreurs classiques avec Jenkins", xp: 70, theoryOnly: true,
    theory: R`<p>Ce qui casse le plus souvent, en revue de code comme en exploitation.</p>
<div class="qa">
<details><summary>Le mot de passe du registre apparaît en clair</summary><p><strong>Cause :</strong> un secret écrit dans le Jenkinsfile, ou interpolé par Groovy (@@sh "… €{TOKEN}"@@). <strong>Correction :</strong> credentials Jenkins, guillemets simples pour que le shell lise la variable, @@--password-stdin@@.</p></details>
<details><summary>Les builds tournent sur le contrôleur</summary><p><strong>Cause :</strong> le contrôleur a encore des exécuteurs, et @@agent any@@ le choisit. Un build peut alors lire @@JENKINS_HOME@@ (configuration, secrets chiffrés et leur clé). <strong>Correction :</strong> zéro exécuteur sur le contrôleur, des agents dédiés.</p></details>
<details><summary>« Unknown stage section "sh" »</summary><p><strong>Cause :</strong> des étapes posées directement dans @@stage@@. <strong>Correction :</strong> les mettre dans @@steps { }@@. Jenkins refuse le fichier entier : aucun stage ne tourne.</p></details>
<details><summary>Un build bloqué occupe un agent pendant une nuit</summary><p><strong>Cause :</strong> pas de @@timeout@@ ; un test attend un service qui ne répond pas, ou un @@input@@ oublié. <strong>Correction :</strong> @@options { timeout(…) }@@ sur le pipeline, et sur l'input.</p></details>
<details><summary>Le rapport de tests manque justement quand les tests échouent</summary><p><strong>Cause :</strong> @@junit@@ placé dans @@steps@@, après la commande de tests. <strong>Correction :</strong> @@post { always { junit … } }@@.</p></details>
<details><summary>Le déploiement part depuis une branche de fonctionnalité</summary><p><strong>Cause :</strong> un stage de déploiement sans @@when@@, dans un job multibranche. <strong>Correction :</strong> @@when { branch 'main' }@@ (et un @@input@@ pour la production).</p></details>
<details><summary>@@retry(5)@@ autour des tests</summary><p><strong>Cause :</strong> un test instable qu'on fait passer « à l'usure ». Le vrai problème reste, et le build prend cinq fois plus de temps quand il échoue vraiment. <strong>Correction :</strong> corriger ou isoler le test ; garder @@retry@@ pour les opérations réseau.</p></details>
<details><summary>Le Jenkinsfile fait 600 lignes de Groovy</summary><p><strong>Cause :</strong> des blocs @@script { }@@ partout, de la logique métier dans le pipeline. <strong>Correction :</strong> le pipeline appelle des scripts du dépôt (@@./ci/deploy.sh@@) ou une bibliothèque partagée versionnée ; le Jenkinsfile reste lisible en une minute.</p></details>
<details><summary>Une mise à jour de plugin casse tous les jobs</summary><p><strong>Cause :</strong> plugins mis à jour directement en production, sans liste figée. <strong>Correction :</strong> liste de plugins et versions versionnée, Jenkins en conteneur reconstruit et testé avant la mise à jour, sauvegarde de @@JENKINS_HOME@@.</p></details>
</div>`,
    quiz: [
      { q: "Le stage Production n'a pas de when, dans un job multibranche. Que se passe-t-il quand quelqu'un pousse feature/essai ?", options: ["Rien, Jenkins ne construit que main", "La branche feature/essai est déployée en production", "Le build échoue", "Le stage est sauté automatiquement"], answer: 1, explain: "Chaque branche exécute tout le Jenkinsfile : c'est when qui limite le déploiement." },
      { q: "Quelle réponse à un test instable est la bonne ?", options: ["retry(5) autour des tests", "Désactiver le test pour toujours", "Le corriger ou l'isoler, et suivre les tests instables", "Relancer le build à la main jusqu'à ce qu'il passe"], answer: 2, explain: "Un test instable cache souvent une vraie course ou une dépendance au réseau." }
    ]
  },
  {
    id: "jk-10", section: "Mini-projet", title: "Mini-projet : Jenkins construit et publie ton image", xp: 150, theoryOnly: true,
    theory: R`<p><strong>Objectif.</strong> Sur ta machine, un vrai Jenkins construit, teste et publie l'image de ton API (celle du mini-projet Docker) à chaque push sur @@main@@.</p>
<p><strong>Étapes :</strong></p>
<ol><li><strong>Jenkins</strong> : lance-le en conteneur (<a href="#installer-devops">guide des outils DevOps</a>), installe les plugins suggérés, plus <em>Docker Pipeline</em>.</li>
<li><strong>Un agent qui sait lancer Docker.</strong> Le plus simple en local : un agent SSH ou entrant (« inbound ») dans un conteneur qui a la CLI Docker et accès au moteur Docker de ta machine. Donne-lui l'étiquette @@docker@@, et mets le contrôleur à zéro exécuteur.</li>
<li><strong>Les credentials</strong> : dans Manage Jenkins, Credentials, ajoute ton jeton GHCR (« Username with password », identifiant @@ghcr@@). Le jeton GitHub doit avoir le droit @@write:packages@@.</li>
<li><strong>Le Jenkinsfile</strong>, à la racine du dépôt :
<ul><li>un agent @@docker@@ ;</li>
<li>des tests en parallèle, avec le rapport JUnit publié dans @@post { always }@@ ;</li>
<li>un stage Image qui construit @@ghcr.io/<toi>/api:$BUILD_NUMBER@@ et le tag @@latest@@, uniquement sur @@main@@ ;</li>
<li>la connexion au registre par @@credentials('ghcr')@@ en guillemets simples, puis le push ;</li>
<li>@@options { timeout(time: 20, unit: 'MINUTES'); disableConcurrentBuilds() }@@, et @@post { cleanup { cleanWs() } }@@.</li></ul></li>
<li><strong>Le job</strong> : un Multibranch Pipeline sur ton dépôt GitHub, avec @@pollSCM@@ (ton Jenkins local n'est pas joignable depuis GitHub).</li></ol>
<p><strong>Liste de vérification :</strong></p>
~~~bash
# 1. une branche de fonctionnalité : tests seulement, pas d'image
git switch -c feature/essai && git commit --allow-empty -m "essai" && git push -u origin feature/essai
# 2. main : l'image est publiée
git switch main && git merge feature/essai && git push
docker pull ghcr.io/<toi>/api:latest
# 3. un test cassé : build rouge, rapport JUnit visible, aucune image poussée
~~~
<p>Dans la console de chaque build, vérifie que le jeton n'apparaît jamais (seulement @@****@@) et qu'aucun avertissement « Groovy String interpolation » n'est affiché.</p>
<p><strong>Pour aller plus loin :</strong> analyse de l'image avec @@trivy image@@ dans un stage qui échoue sur une vulnérabilité critique, et configuration du contrôleur en JCasC. Ce pipeline devient le stage « build » du projet fil rouge DevOps.</p>`,
    practice: { title: "Montrer ton travail", body: R`<p>Ajoute au README du dépôt une capture de la vue des stages pour un build de @@main@@ et un build de branche. En entretien, raconte une décision : pourquoi un agent Docker, pourquoi @@when@@ sur le stage Image, et comment le jeton est protégé.</p>` },
    quiz: [
      { q: "Sur feature/essai, le stage Image apparaît « sauté ». Est-ce correct ?", options: ["Non, il faut corriger le Jenkinsfile", "Oui : when { branch 'main' } réserve la publication à main", "Non, Jenkins a planté", "Oui, mais seulement si les tests échouent"], answer: 1, explain: "Les branches de fonctionnalité testent ; seule main publie." },
      { q: "Pourquoi ton Jenkins local utilise-t-il pollSCM plutôt qu'un webhook GitHub ?", options: ["Les webhooks sont payants", "GitHub ne peut pas joindre une machine sur ton réseau local : c'est Jenkins qui va interroger le dépôt", "pollSCM est plus rapide", "Les webhooks ne marchent qu'avec GitLab"], answer: 1, explain: "Un webhook demande une adresse joignable depuis Internet (ou un tunnel)." }
    ]
  },
  {
    id: "jk-11", section: "Entretien", title: "Questions d'entretien Jenkins", xp: 60, theoryOnly: true,
    theory: R`<p>Jenkins revient dans les entretiens DevOps des grandes entreprises. Réponds à voix haute avant d'ouvrir chaque réponse.</p>
<div class="qa">
<details><summary>Pipeline déclaratif ou scripté ?</summary><p>Le déclaratif (@@pipeline { }@@) impose une structure (agent, stages, steps, post) vérifiée avant l'exécution : plus lisible, plus facile à relire, avec des messages d'erreur clairs. Le scripté (@@node { }@@) est du Groovy libre, plus puissant mais plus fragile. On choisit le déclaratif par défaut, et on met la logique complexe dans des scripts ou une bibliothèque partagée.</p></details>
<details><summary>Explique l'architecture contrôleur / agents.</summary><p>Le contrôleur sert l'interface, garde la configuration, les credentials et l'historique, et répartit les builds dans une file d'attente. Les agents (machines, conteneurs, pods Kubernetes) exécutent les builds ; ils se connectent par SSH ou en mode entrant. Le contrôleur ne doit exécuter aucun build : isolation et sécurité.</p></details>
<details><summary>Comment gères-tu les secrets dans Jenkins ?</summary><p>Dans le magasin de credentials de Jenkins (ou un coffre externe : Vault, AWS Secrets Manager, via un plugin), jamais dans le Jenkinsfile. On les expose au plus près de l'usage avec @@withCredentials@@ ou @@credentials()@@, on les lit par le shell (guillemets simples) pour éviter l'interpolation Groovy, et Jenkins les masque dans la console. Droits limités par dossier.</p></details>
<details><summary>Qu'est-ce qu'un Multibranch Pipeline ?</summary><p>Un job qui découvre les branches et pull requests d'un dépôt contenant un Jenkinsfile, et crée un build pour chacune. @@BRANCH_NAME@@, @@CHANGE_ID@@ et @@when@@ permettent de tester partout mais de ne déployer que depuis @@main@@ ou un tag.</p></details>
<details><summary>Un build Jenkins est lent. Comment l'accélères-tu ?</summary><p>Mesurer d'abord : la vue des stages montre où part le temps. Ensuite : paralléliser ce qui est indépendant (@@parallel@@), mettre en cache les dépendances (volume ou image d'agent préparée), ne reconstruire que ce qui a changé, utiliser des agents plus puissants ou éphémères (pods Kubernetes), et couper les tests en lots.</p></details>
<details><summary>Comment rends-tu Jenkins reproductible et maintenable ?</summary><p>Pipeline as code (Jenkinsfile versionné), configuration du contrôleur en JCasC, liste de plugins figée, Jenkins en conteneur, bibliothèques partagées versionnées, sauvegarde de @@JENKINS_HOME@@ et mises à jour testées sur une copie.</p></details>
<details><summary>Jenkins or GitHub Actions: which would you choose? (en anglais)</summary><p>It depends on the context. GitHub Actions is the natural choice when code is on GitHub: no server to run, hosted runners, a large marketplace of actions. Jenkins fits when you need full control or must run inside a private network, have many non-GitHub sources, or already have shared libraries and plugins across hundreds of jobs. The concepts are the same (triggers, isolated agents, stages, secrets, artifacts), so I can work with either and migrate between them.</p></details>
<details><summary>Le déploiement doit être approuvé par le responsable de la production. Comment ?</summary><p>Un stage de déploiement avec @@when { branch 'main' }@@ et un @@input@@ restreint à un groupe (@@submitter: 'prod-approvers'@@), avec un @@timeout@@ pour ne pas bloquer l'agent ; ou un environnement d'approbation dans l'outil de déploiement (Argo CD, environnements protégés).</p></details>
</div>`,
    practice: { title: "S'entraîner", body: R`<p>Choisis trois questions et réponds en deux minutes chacune, à voix haute. Puis explique la migration de la leçon « Traduire un workflow GitHub Actions » comme si tu la présentais à ton équipe : ce qui se traduit directement, ce qui change, ce que tu vérifies après.</p>` },
    quiz: [
      { q: "Quel élément d'un Jenkinsfile est vérifié avant même le début du build ?", options: ["Le résultat des tests", "La structure du pipeline déclaratif (sections, stages, steps)", "La connexion au registre", "La durée du build"], answer: 1, explain: "Une erreur de structure arrête tout avec MultipleCompilationErrorsException, sans exécuter aucun stage." },
      { q: "Comment limiter qui peut valider un déploiement en production ?", options: ["input { message '…'; submitter 'prod-approvers' }", "when { branch 'main' }", "options { disableConcurrentBuilds() }", "post { success { } }"], answer: 0, explain: "submitter restreint l'approbation à des utilisateurs ou groupes." }
    ]
  }
];
