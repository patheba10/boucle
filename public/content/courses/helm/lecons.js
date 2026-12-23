/* Cours Helm (module F5) : charts, gabarits et valeurs, releases, environnements ; terminal relié au cluster
   kind simulé, avec helm (lib/helm/). */
import { R, K, IMG, k8sSetup } from "../kubernetes/commun.js";

const C = K + "/boutique";
const CHART = "apiVersion: v2\nname: boutique\ndescription: API de la boutique\ntype: application\nversion: 0.1.0\nappVersion: \"1.0\"\n";
const VALUES = `replicaCount: 2

image:
  repository: ${IMG}
  tag: ""

service:
  port: 80

resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    memory: 256Mi

env:
  APP_ENV: dev
  LOG_LEVEL: info

ingress:
  enabled: false
  host: boutique.localhost
`;
const HELPERS = `{{/* Nom des objets : <release>-<chart>, 63 caractères au plus. */}}
{{- define "boutique.fullname" -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end }}

{{- define "boutique.selectorLabels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{- define "boutique.labels" -}}
{{ include "boutique.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
`;
const DEPLOY = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "boutique.fullname" . }}
  labels:
    {{- include "boutique.labels" . | nindent 4 }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      {{- include "boutique.selectorLabels" . | nindent 6 }}
  template:
    metadata:
      labels:
        {{- include "boutique.selectorLabels" . | nindent 8 }}
    spec:
      containers:
        - name: api
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          ports:
            - name: http
              containerPort: 8000
          env:
            {{- range $nom, $valeur := .Values.env }}
            - name: {{ $nom }}
              value: {{ $valeur | quote }}
            {{- end }}
          {{- with .Values.resources }}
          resources:
            {{- toYaml . | nindent 12 }}
          {{- end }}
`;
const DEPLOY_DUR = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: boutique-api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: boutique
  template:
    metadata:
      labels:
        app: boutique
    spec:
      containers:
        - name: api
          image: "${IMG}:1.0"
          ports:
            - name: http
              containerPort: 8000
`;
const SERVICE = `apiVersion: v1
kind: Service
metadata:
  name: {{ include "boutique.fullname" . }}
  labels:
    {{- include "boutique.labels" . | nindent 4 }}
spec:
  ports:
    - port: {{ .Values.service.port }}
      targetPort: http
  selector:
    {{- include "boutique.selectorLabels" . | nindent 4 }}
`;
const INGRESS = `{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ include "boutique.fullname" . }}
  labels:
    {{- include "boutique.labels" . | nindent 4 }}
spec:
  ingressClassName: nginx
  rules:
    - host: {{ .Values.ingress.host }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ include "boutique.fullname" . }}
                port:
                  number: {{ .Values.service.port }}
{{- end }}
`;
const VALUES_PROD = `replicaCount: 3

image:
  tag: "1.1"

resources:
  requests:
    cpu: 250m
    memory: 256Mi
  limits:
    memory: 512Mi

env:
  APP_ENV: production
  LOG_LEVEL: warning

ingress:
  enabled: true
  host: boutique.localhost
`;
/** Le chart complet, prêt à installer. */
const chart = (extra = {}) => ({ [C + "/Chart.yaml"]: CHART, [C + "/values.yaml"]: VALUES, [C + "/templates/_helpers.tpl"]: HELPERS, [C + "/templates/deployment.yaml"]: DEPLOY, [C + "/templates/service.yaml"]: SERVICE, ...extra });
const NOM = "boutique-boutique";

export default [
  {
    id: "hm-01", section: "Découvrir Helm", title: "À quoi sert Helm ?", xp: 40, theoryOnly: true,
    theory: R`<p><strong>Le problème.</strong> Une application sur Kubernetes, c'est vite cinq à dix manifestes : Deployment, Service, Ingress, ConfigMap, HPA… Et il en faut une variante par environnement (2 répliques en test, 6 en production, un autre domaine, d'autres ressources). Copier-coller les fichiers donne des dossiers qui divergent ; les modifier à la main avant chaque déploiement, des erreurs. Et quand une mise à jour tourne mal, rien ne dit quels objets faisaient partie de la version précédente.</p>
<p><strong>Ce que fait Helm.</strong> Helm est le gestionnaire de paquets de Kubernetes.</p>
<ul><li>Un <strong>chart</strong> regroupe des manifestes à trous (des <em>gabarits</em>) et un fichier @@values.yaml@@ de valeurs par défaut.</li>
<li>Installer un chart avec des valeurs crée une <strong>release</strong> : un ensemble d'objets suivis ensemble, avec un numéro de révision.</li>
<li>Chaque mise à jour crée une révision. @@helm rollback@@ revient à n'importe laquelle, et les objets retirés du chart sont supprimés.</li></ul>
<p><strong>Sa place dans la chaîne :</strong></p>
<ol><li><strong>Code</strong> : le chart vit dans le dépôt de l'application (ou un dépôt de charts), versionné.</li>
<li><strong>Build</strong> : la CI construit l'image, puis met à jour le tag dans les valeurs, et peut publier le chart (registre OCI).</li>
<li><strong>Déploiement</strong> : @@helm upgrade --install@@ depuis la CI, ou mieux, Argo CD qui rend le chart et applique ce qui est dans Git.</li>
<li><strong>Surveillance</strong> : les charts publics (kube-prometheus-stack, ingress-nginx, cert-manager) installent l'outillage du cluster en une commande.</li></ol>
<p><strong>Helm ou Kustomize ?</strong> Kustomize (intégré à @@kubectl apply -k@@) part de manifestes complets et applique des surcouches par environnement, sans gabarits. Helm ajoute les gabarits, les paquets partageables et l'historique des releases. Les deux sont courants ; Argo CD sait lire les deux.</p>
<p>Dans ce cours, @@helm@@ tourne dans le terminal, sur le cluster kind simulé. Chez toi : <a href="#installer-devops">guide des outils DevOps</a>.</p>`,
    quiz: [
      { q: "Qu'est-ce qu'une release Helm ?", options: ["Une version du binaire helm", "Une installation d'un chart avec des valeurs, dont les objets sont suivis ensemble et versionnés par révision", "Un tag Git", "Une image Docker"], answer: 1, explain: "Le même chart peut être installé plusieurs fois (plusieurs releases), avec des valeurs différentes." },
      { q: "Ton équipe a 2 répliques en test et 6 en production. Avec Helm, que change-t-on entre les deux ?", options: ["On copie le chart", "Seulement les valeurs (un fichier par environnement) ; le chart reste le même", "Les gabarits", "Le cluster"], answer: 1, explain: "Le chart décrit la forme, les valeurs le dimensionnement et les réglages." },
      { q: "Une mise à jour casse la production. Que permet Helm ?", options: ["Rien de plus que kubectl", "helm rollback vers une révision précédente : tous les objets de la release reviennent à cet état", "Supprimer le cluster", "Relancer la CI"], answer: 1, explain: "L'historique des révisions est la grande force des releases." }
    ]
  },
  {
    id: "hm-02", section: "Découvrir Helm", title: "Structure d'un chart et première installation", xp: 90,
    theory: R`<p>@@helm create api@@ génère un chart de départ :</p>
~~~text
api/
  Chart.yaml          # nom, version du chart, appVersion (version de l'application)
  values.yaml         # valeurs par défaut
  templates/          # gabarits rendus en manifestes
    _helpers.tpl      # fonctions réutilisables (noms, labels) : ne produit aucun objet
    deployment.yaml
    service.yaml
    NOTES.txt         # message affiché après l'installation
  charts/             # dépendances (sous-charts)
~~~
<p>Les commandes du quotidien :</p>
~~~bash
helm lint ./api                                   # le chart est-il correct ?
helm template boutique ./api                      # voir les manifestes produits, sans rien installer
helm install boutique ./api --set image.tag=1.0   # créer la release « boutique »
helm list                                         # les releases du namespace
helm status boutique
kubectl get secrets                               # sh.helm.release.v1.boutique.v1 : l'historique de la release
~~~
<p>@@helm template@@ est ton meilleur ami : avant d'installer, tu vois exactement ce que Kubernetes recevra. Les objets d'une release portent le label @@app.kubernetes.io/managed-by: Helm@@ et l'annotation @@meta.helm.sh/release-name@@ : Helm refuse de prendre le contrôle d'un objet créé à la main avec le même nom.</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : avec ton cluster kind lancé, les mêmes commandes fonctionnent. Pour une image locale, @@kind load docker-image@@ (module Kubernetes), puis @@--set image.repository=… --set image.tag=…@@.</p>`,
    quiz: [
      { q: "À quoi sert helm template ?", options: ["À installer le chart", "À rendre les gabarits et afficher les manifestes, sans rien envoyer au cluster", "À créer un chart", "À lister les releases"], answer: 1, explain: "C'est la façon la plus sûre de relire ce qu'une installation va créer." },
      { q: "Quelle différence entre version et appVersion dans Chart.yaml ?", options: ["Aucune", "version est celle du chart (ses gabarits), appVersion celle de l'application qu'il déploie", "appVersion est obligatoire, version non", "version est la révision de la release"], answer: 1, explain: "On publie une nouvelle version du chart quand ses gabarits changent, même si l'application ne change pas." }
    ],
    challenge: {
      prompt: R`<p>Dans @@~/k8s@@ :</p><ol><li>crée un chart @@api@@ avec @@helm create@@ ;</li><li>vérifie-le avec @@helm lint@@ ;</li><li>installe-le sous le nom de release @@boutique@@, avec l'image @@${IMG}@@ en version @@1.0@@ (@@--set image.repository=…@@ et @@--set image.tag=…@@) ;</li><li>affiche les releases.</li></ol>`,
      setup: k8sSetup({}),
      checks: { helm: { boutique: { status: "deployed", revision: 1, chart: "api-0.1.0", values: { "image.repository": IMG, "image.tag": "1.0" } } }, k8s: { "deploy/boutique-api": { image: IMG + ":1.0", ready: 1 } } },
      solution: ["helm create api", "helm lint ./api", "helm install boutique ./api --set image.repository=" + IMG + " --set image.tag=1.0", "helm list"],
      hint: "helm create api ; helm lint ./api ; helm install boutique ./api --set image.repository=" + IMG + " --set image.tag=1.0 ; helm list."
    }
  },
  {
    id: "hm-03", section: "Écrire un chart", title: "Gabarits et valeurs", xp: 120,
    theory: R`<p>Un gabarit est un manifeste avec des actions @@{{ … }}@@ (le langage de gabarits de Go) :</p>
<ul><li>@@{{ .Values.replicaCount }}@@ lit une valeur ; @@.Release.Name@@, @@.Chart.Name@@ et @@.Chart.AppVersion@@ sont fournis par Helm ;</li>
<li>les <strong>pipelines</strong> enchaînent des fonctions : @@{{ .Values.image.tag | default .Chart.AppVersion }}@@, @@{{ .Values.env.APP_ENV | quote }}@@ ;</li>
<li>@@{{- … }}@@ et @@{{ … -}}@@ suppriment les espaces et sauts de ligne avant ou après : indispensable pour garder un YAML propre ;</li>
<li>@@{{ toYaml .Values.resources | nindent 12 }}@@ recopie un bloc de valeurs à la bonne indentation ;</li>
<li>@@{{- range $nom, $valeur := .Values.env }}@@ … @@{{- end }}@@ répète un bloc pour chaque élément ;</li>
<li>@@{{- with .Values.resources }}@@ … @@{{- end }}@@ n'écrit le bloc que si la valeur existe, et y change le point @@.@@.</li></ul>
~~~text
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          env:
            {{- range $nom, $valeur := .Values.env }}
            - name: {{ $nom }}
              value: {{ $valeur | quote }}
            {{- end }}
          {{- with .Values.resources }}
          resources:
            {{- toYaml . | nindent 12 }}
          {{- end }}
~~~
<p>Les erreurs que tu croiseras, avec leur message :</p>
<ul><li>une fonction mal écrite : @@parse error at (boutique/templates/deployment.yaml:21): function "nindnet" not defined@@ ;</li>
<li>un chemin qui n'existe pas : @@nil pointer evaluating interface {}.tag@@ ;</li>
<li>une indentation fausse : @@YAML parse error on boutique/templates/deployment.yaml@@. @@helm template@@ montre le résultat, et la ligne fautive saute aux yeux.</li></ul>`,
    quiz: [
      { q: "Que produit {{ .Values.env.LOG_LEVEL | quote }} si LOG_LEVEL vaut info ?", options: ["info", "\"info\"", "'info'", "LOG_LEVEL"], answer: 1, explain: "quote ajoute des guillemets doubles : utile pour que YAML lise bien une chaîne (« true », « 1.0 »…)." },
      { q: "Pourquoi écrire {{- toYaml . | nindent 12 }} plutôt que {{ toYaml . }} ?", options: ["C'est plus rapide", "toYaml rend un bloc sur plusieurs lignes : nindent l'indente au bon niveau et commence par un saut de ligne, et {{- supprime l'espace laissé avant", "nindent chiffre les valeurs", "Pour éviter l'erreur nil pointer"], answer: 1, explain: "L'indentation est la première source d'erreurs dans les charts." }
    ],
    challenge: {
      kind: "script", file: C + "/templates/deployment.yaml", editorLang: "yaml",
      run: ["helm lint ./boutique", "helm install boutique ./boutique", "helm upgrade boutique ./boutique --set replicaCount=3 --set image.tag=1.1", "kubectl get deploy -o wide"],
      checkLabel: "Installer le chart", checkNote: "helm lint, install, puis upgrade avec --set : le gabarit doit suivre les valeurs", okMsg: "Bravo : ton gabarit suit les valeurs, et une seule commande change la version et le nombre de répliques.",
      prompt: R`<p>Le chart @@boutique@@ a un @@values.yaml@@, des helpers et un Service, mais son Deployment est écrit en dur. Transforme @@templates/deployment.yaml@@ en gabarit :</p><ol><li>nom @@{{ include "boutique.fullname" . }}@@, labels et sélecteur avec les helpers @@boutique.labels@@ et @@boutique.selectorLabels@@ ;</li><li>@@replicas@@ depuis @@replicaCount@@ ;</li><li>image depuis @@image.repository@@ et @@image.tag@@, avec @@appVersion@@ par défaut ;</li><li>une variable d'environnement par entrée de @@env@@ ;</li><li>le bloc @@resources@@ recopié avec @@toYaml@@.</li></ol><p>Le test installe, puis met à jour avec @@--set replicaCount=3 --set image.tag=1.1@@.</p>`,
      starter: DEPLOY_DUR,
      solution: DEPLOY,
      setup: k8sSetup({ files: chart({ [C + "/templates/deployment.yaml"]: DEPLOY_DUR }) }),
      tests: [{ label: "Le Deployment suit les valeurs", outHas: ["1 chart(s) linted, 0 chart(s) failed", "REVISION: 2"],
        checks: { helm: { boutique: { revision: 2 } }, k8s: { ["deploy/" + NOM]: { replicas: 3, image: IMG + ":1.1", resources: true, rolledOut: true } } } }],
      hint: "Reprends la forme de la leçon : name: {{ include \"boutique.fullname\" . }} ; labels avec {{- include \"boutique.labels\" . | nindent 4 }} ; matchLabels et labels du Pod avec boutique.selectorLabels (nindent 6 et 8) ; replicas: {{ .Values.replicaCount }} ; image avec | default .Chart.AppVersion ; env avec range $nom, $valeur ; resources avec with et toYaml . | nindent 12."
    }
  },
  {
    id: "hm-04", section: "Écrire un chart", title: "Helpers et conditions", xp: 110,
    theory: R`<p>Dans @@templates/_helpers.tpl@@, @@define@@ crée des morceaux réutilisables, appelés avec @@include@@ :</p>
~~~text
{{- define "boutique.fullname" -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end }}
~~~
<p>Les noms et labels sont ainsi identiques dans tous les objets : le sélecteur du Service correspond toujours aux labels des Pods. @@trunc 63@@ respecte la limite de longueur des noms Kubernetes.</p>
<p><strong>Les conditions</strong> rendent un objet optionnel. Tout le fichier peut être entouré d'un @@if@@ : s'il est faux, le gabarit ne produit rien, et Helm supprime l'objet à la prochaine mise à jour s'il existait.</p>
~~~text
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
...
{{- end }}
~~~
<p>D'autres outils utiles : @@{{ required "image.repository est obligatoire" .Values.image.repository }}@@ arrête l'installation avec un message clair ; @@{{ if and .Values.a .Values.b }}@@, @@{{ else if … }}@@, @@{{ eq .Values.mode "prod" }}@@ ; et le fichier @@values.schema.json@@ qui valide les types des valeurs avant le rendu.</p>`,
    quiz: [
      { q: "ingress.enabled passe de true à false, puis helm upgrade. Que devient l'Ingress ?", options: ["Il reste en place", "Le gabarit ne produit plus rien : Helm supprime l'Ingress de la release", "Helm échoue", "Il est désactivé mais gardé"], answer: 1, explain: "Helm compare la nouvelle révision à la précédente et retire les objets disparus." },
      { q: "Pourquoi utiliser include \"boutique.selectorLabels\" à la fois dans le Service et dans le Deployment ?", options: ["Pour faire plus court", "Pour garantir que le sélecteur du Service correspond exactement aux labels des Pods", "C'est obligatoire dans Helm", "Pour accélérer le rendu"], answer: 1, explain: "Une seule définition, aucune faute de frappe possible entre les deux." }
    ],
    challenge: {
      kind: "script", file: C + "/templates/ingress.yaml", editorLang: "yaml",
      run: ["helm install boutique ./boutique", "kubectl get ingress", "helm upgrade boutique ./boutique --set ingress.enabled=true", "kubectl get ingress", "helm upgrade boutique ./boutique --set ingress.enabled=false", "kubectl get ingress"],
      checkLabel: "Installer et basculer", checkNote: "install (sans Ingress), upgrade avec ingress.enabled=true, puis false", okMsg: "Bravo : l'Ingress n'existe que quand on le demande, et Helm le retire quand on le désactive.",
      prompt: R`<p>Écris @@templates/ingress.yaml@@ : un Ingress (classe @@nginx@@) pour l'hôte @@.Values.ingress.host@@, vers le Service du chart (nom @@{{ include "boutique.fullname" . }}@@, port @@.Values.service.port@@), avec les labels du chart. Il ne doit exister que si @@ingress.enabled@@ est vrai.</p><p>Le test installe sans Ingress, l'active, puis le désactive : l'Ingress doit apparaître puis disparaître.</p>`,
      starter: "# Ingress de la boutique, seulement si ingress.enabled est vrai\n",
      solution: INGRESS,
      setup: k8sSetup({ files: chart() }),
      tests: [
        { label: "Activé : l'Ingress pointe vers le Service du chart", run: ["helm install boutique ./boutique --set ingress.enabled=true", "kubectl get ingress"], outHas: [NOM, "boutique.localhost"], checks: { k8s: { ["ingress/" + NOM]: {} } } },
        { label: "Désactivé : aucun Ingress, et il disparaît à la mise à jour", outHas: ["REVISION: 3"], checks: { k8s: { ["ingress/" + NOM]: null }, helm: { boutique: { revision: 3 } } } }
      ],
      hint: "Entoure tout le fichier de {{- if .Values.ingress.enabled }} … {{- end }}. À l'intérieur : apiVersion: networking.k8s.io/v1, kind: Ingress, name avec include, ingressClassName: nginx, une règle host: {{ .Values.ingress.host }} et un backend service name / port number."
    }
  },
  {
    id: "hm-05", section: "Exploiter des releases", title: "Mises à jour, historique et retour arrière", xp: 110,
    theory: R`<p>Chaque @@helm upgrade@@ crée une <strong>révision</strong>. Helm compare la nouvelle révision à l'ancienne : il crée, modifie et supprime ce qu'il faut.</p>
~~~bash
helm upgrade boutique ./boutique --set image.tag=1.1     # révision 2
helm history boutique                                    # 1 superseded, 2 deployed
helm get values boutique                                 # valeurs passées par l'utilisateur
helm get manifest boutique                               # manifestes de la révision en place
helm rollback boutique 1                                 # révision 3 : retour au contenu de la 1
~~~
<p>À retenir :</p>
<ul><li>un <strong>rollback</strong> ne réécrit pas l'histoire : il crée une nouvelle révision (« Rollback to 1 ») ;</li>
<li>@@helm upgrade@@ <em>sans</em> @@--set@@ repart des valeurs par défaut du chart : une valeur passée à l'installation est perdue. @@--reuse-values@@ garde les précédentes, mais il est plus sûr de toujours passer un fichier de valeurs versionné (@@-f@@) ;</li>
<li>@@helm upgrade --install@@ installe si la release n'existe pas : c'est la commande à mettre dans une CI ;</li>
<li>en production, @@--atomic@@ annule automatiquement une mise à jour qui échoue, et @@--wait@@ attend que les Pods soient prêts.</li></ul>`,
    quiz: [
      { q: "Après helm rollback boutique 1, quel est le numéro de la révision en place ?", options: ["1", "Un nouveau numéro (par exemple 3), dont le contenu est celui de la révision 1", "0", "Il n'y a plus de révision"], answer: 1, explain: "L'historique garde la trace du retour arrière." },
      { q: "Installé avec --set image.tag=1.1, tu lances helm upgrade boutique ./boutique sans option. Quel tag sera déployé ?", options: ["1.1", "Celui de values.yaml (ou appVersion) : les valeurs passées précédemment ne sont pas reprises", "latest", "La commande échoue"], answer: 1, explain: "D'où l'intérêt des fichiers de valeurs versionnés, ou de --reuse-values." }
    ],
    challenge: {
      prompt: R`<p>La release @@boutique@@ tourne en version @@1.0@@ (révision 1). On te demande de passer en @@1.1@@ en gardant les autres réglages, puis l'équipe signale un bogue : reviens à la révision 1. À la fin, @@helm history@@ doit montrer trois révisions, la dernière étant un retour à la 1, et le Deployment doit tourner en @@1.0@@.</p>`,
      setup: { ...k8sSetup({ files: chart() }), commands: [...k8sSetup({}).commands, "#helm install boutique " + C + " --set image.tag=1.0 --set replicaCount=2"] },
      checks: { helm: { boutique: { revision: 3, rolledBackTo: 1, minRevisions: 3, values: { "image.tag": "1.0" } } }, k8s: { ["deploy/" + NOM]: { image: IMG + ":1.0", replicas: 2 } } },
      solution: ["helm history boutique", "helm upgrade boutique ./boutique --reuse-values --set image.tag=1.1", "kubectl get deploy -o wide", "helm rollback boutique 1", "helm history boutique"],
      hint: "helm upgrade boutique ./boutique --reuse-values --set image.tag=1.1 (sans --reuse-values, replicaCount reviendrait à sa valeur par défaut), puis helm rollback boutique 1, et helm history boutique pour vérifier."
    }
  },
  {
    id: "hm-06", section: "Exploiter des releases", title: "Valeurs par environnement", xp: 110,
    theory: R`<p>Un même chart, un fichier de valeurs par environnement, versionnés à côté du chart :</p>
~~~text
boutique/
  values.yaml          # valeurs par défaut (développement)
  values-staging.yaml  # ce qui change en préproduction
  values-prod.yaml     # ce qui change en production
~~~
<p>Les fichiers se superposent, de gauche à droite, puis les @@--set@@ :</p>
~~~bash
helm upgrade --install boutique ./boutique -n prod --create-namespace -f boutique/values-prod.yaml
helm template boutique ./boutique -f boutique/values-prod.yaml | less    # relire avant d'appliquer
~~~
<p>La fusion est <strong>profonde</strong> pour les dictionnaires (on ne réécrit que les clés qui changent), mais une <strong>liste</strong> est remplacée en entier. Un environnement par namespace (@@-n prod@@) et un nom de release stable rendent les commandes identiques d'un environnement à l'autre : c'est ce qu'exploitera Argo CD, avec une Application par environnement.</p>
<p>Les secrets n'ont rien à faire dans ces fichiers en clair : on les crée à part (Sealed Secrets, External Secrets), et le chart ne fait que référencer leur nom.</p>`,
    quiz: [
      { q: "values.yaml définit resources.requests.cpu et resources.limits.memory ; values-prod.yaml ne redéfinit que limits.memory. Que garde la production pour requests.cpu ?", options: ["Rien, la clé disparaît", "La valeur de values.yaml : la fusion des dictionnaires est profonde", "Une erreur", "0"], answer: 1, explain: "Seules les clés présentes dans le fichier de surcharge changent." },
      { q: "Où mettre le mot de passe de la base de production ?", options: ["Dans values-prod.yaml", "Dans un Secret géré à part (Sealed Secrets, External Secrets), que le chart référence par son nom", "Dans Chart.yaml", "Dans une variable --set dans la CI, affichée dans les logs"], answer: 1, explain: "Les fichiers de valeurs sont versionnés et lisibles : jamais de secret en clair." }
    ],
    challenge: {
      kind: "script", file: C + "/values-prod.yaml", editorLang: "yaml",
      run: ["helm template boutique ./boutique -f boutique/values-prod.yaml > /dev/null && echo rendu-ok", "helm upgrade --install boutique ./boutique -n prod --create-namespace -f boutique/values-prod.yaml", "kubectl get deploy,ingress -n prod -o wide"],
      checkLabel: "Déployer en production", checkNote: "helm template, puis upgrade --install dans le namespace prod avec ton fichier", okMsg: "Bravo : un seul chart, et la production a ses propres réglages.",
      prompt: R`<p>Écris @@boutique/values-prod.yaml@@, qui ne surcharge que ce qui change en production :</p><ul><li>3 répliques, image en version @@1.1@@ ;</li><li>@@limits.memory@@ à @@512Mi@@ (les @@requests@@ restent celles par défaut, sauf si tu veux les changer) ;</li><li>@@APP_ENV: production@@ ;</li><li>Ingress activé pour l'hôte @@boutique.localhost@@.</li></ul><p>Le chart a déjà son @@templates/ingress.yaml@@.</p>`,
      starter: "# Valeurs de production : seulement ce qui change\n",
      solution: VALUES_PROD,
      setup: k8sSetup({ files: chart({ [C + "/templates/ingress.yaml"]: INGRESS }) }),
      tests: [{ label: "Production : 3 répliques en 1.1, 512Mi, Ingress", outHas: ["rendu-ok", "NAMESPACE: prod"],
        checks: { helm: { boutique: { namespace: "prod", values: { replicaCount: 3, "image.tag": "1.1", "resources.limits.memory": "512Mi", "env.APP_ENV": "production", "ingress.enabled": "true" } } }, k8s: { ["deploy/" + NOM]: { namespace: "prod", replicas: 3, image: IMG + ":1.1" }, ["ingress/" + NOM]: { namespace: "prod" } } } }],
      hint: "replicaCount: 3 ; image: { tag: \"1.1\" } (entre guillemets : sinon YAML lit 1.1 comme un nombre) ; resources: { limits: { memory: 512Mi } } ; env: { APP_ENV: production } ; ingress: { enabled: true, host: boutique.localhost }."
    }
  },
  {
    id: "hm-07", section: "Pièges et erreurs classiques", title: "Pièges et erreurs classiques avec Helm", xp: 70, theoryOnly: true,
    theory: R`<p>Ce qui casse le plus souvent avec Helm, et comment l'éviter.</p>
<div class="qa">
<details><summary>« YAML parse error » ou un objet bizarrement indenté</summary><p><strong>Cause :</strong> un bloc recopié sans @@nindent@@, ou un @@{{ }}@@ qui laisse des espaces et sauts de ligne. <strong>Correction :</strong> @@{{- toYaml . | nindent N }}@@, les tirets @@{{-@@ / @@-}}@@ au bon endroit, et @@helm template@@ pour relire le résultat.</p></details>
<details><summary>Le tag @@1.10@@ devient @@1.1@@</summary><p><strong>Cause :</strong> dans @@values.yaml@@, @@tag: 1.10@@ est un nombre pour YAML, qui devient 1.1. Même piège avec @@on@@, @@yes@@, @@no@@ (booléens). <strong>Correction :</strong> mettre les versions entre guillemets (@@tag: "1.10"@@) et utiliser @@quote@@ dans les gabarits.</p></details>
<details><summary>Une valeur passée à l'installation disparaît à la mise à jour</summary><p><strong>Cause :</strong> @@helm upgrade@@ sans @@--set@@ ni @@-f@@ repart des valeurs par défaut. <strong>Correction :</strong> un fichier de valeurs versionné passé à chaque commande ; à défaut, @@--reuse-values@@.</p></details>
<details><summary>Un mot de passe dans values.yaml, commité</summary><p><strong>Cause :</strong> facilité. Il est aussi lisible par @@helm get values@@ et dans les Secrets de release. <strong>Correction :</strong> secrets gérés à part (Sealed Secrets, External Secrets, SOPS), référencés par le chart.</p></details>
<details><summary>« cannot be imported into the current release: invalid ownership metadata »</summary><p><strong>Cause :</strong> un objet du même nom a été créé avec @@kubectl@@. Helm refuse de le prendre en charge. <strong>Correction :</strong> le supprimer (ou lui ajouter les labels et annotations de Helm), puis installer ; et ne plus mélanger @@kubectl apply@@ et Helm sur les mêmes objets.</p></details>
<details><summary>Une modification faite avec kubectl edit disparaît</summary><p><strong>Cause :</strong> la prochaine mise à jour Helm (ou Argo CD) réapplique le chart. <strong>Correction :</strong> modifier les valeurs ou le chart, dans Git.</p></details>
<details><summary>Un chart public mis à jour sans prévenir casse l'installation</summary><p><strong>Cause :</strong> @@helm upgrade --install ingress ingress-nginx/ingress-nginx@@ sans @@--version@@ prend la dernière version du chart. <strong>Correction :</strong> épingler la version du chart (@@--version 4.11.3@@, ou dans les dépendances de Chart.yaml), et lire les notes de version avant de la changer.</p></details>
<details><summary>Une mise à jour à moitié appliquée reste en place</summary><p><strong>Cause :</strong> une mise à jour qui échoue laisse la release en état @@failed@@. <strong>Correction :</strong> @@--atomic --wait --timeout 5m@@ en CI (retour automatique), et des sondes de readiness fiables pour que « prêt » ait un sens.</p></details>
</div>`,
    quiz: [
      { q: "Dans values.yaml, tag: 1.10. Quelle image sera demandée ?", options: ["api:1.10", "api:1.1, car YAML lit 1.10 comme un nombre", "api:latest", "Erreur de rendu"], answer: 1, explain: "Mets les versions entre guillemets : tag: \"1.10\"." },
      { q: "Pourquoi épingler la version d'un chart public (--version) ?", options: ["Pour aller plus vite", "Pour que la même commande installe toujours la même chose : une nouvelle version du chart peut changer ses valeurs ou ses objets", "C'est obligatoire", "Pour éviter de télécharger"], answer: 1, explain: "Même principe que les tags d'image fixés." }
    ]
  },
  {
    id: "hm-08", section: "Mini-projet", title: "Mini-projet : le chart de ton application", xp: 150, theoryOnly: true,
    theory: R`<p><strong>Objectif.</strong> Transformer les manifestes du mini-projet Kubernetes en un chart propre, déployé en deux environnements sur ton cluster kind.</p>
<p><strong>Ce que tu construis :</strong></p>
<ol><li>un chart @@boutique@@ : Deployment de l'API (sondes, ressources, configuration), Service, Ingress optionnel, HPA optionnel (@@autoscaling.enabled@@), PodDisruptionBudget, avec des helpers pour les noms et labels ;</li>
<li>la base PostgreSQL en <strong>dépendance</strong> (un chart public déclaré dans @@Chart.yaml@@, version épinglée, @@helm dependency update@@), ou ton StatefulSet du module précédent ;</li>
<li>@@values.yaml@@ (développement), @@values-staging.yaml@@ et @@values-prod.yaml@@ ;</li>
<li>@@values.schema.json@@ qui rend @@image.repository@@ obligatoire et @@replicaCount@@ entier.</li></ol>
<p><strong>Liste de vérification :</strong></p>
~~~bash
helm lint ./boutique -f boutique/values-prod.yaml
helm template boutique ./boutique -f boutique/values-prod.yaml | kubectl apply --dry-run=client -f -
helm upgrade --install boutique ./boutique -n staging --create-namespace -f boutique/values-staging.yaml --atomic --wait
helm upgrade --install boutique ./boutique -n prod --create-namespace -f boutique/values-prod.yaml --atomic --wait
helm upgrade boutique ./boutique -n prod -f boutique/values-prod.yaml --set image.tag=9.9 --atomic --wait --timeout 2m   # image absente : retour automatique
helm history boutique -n prod
~~~
<p><strong>Pour aller plus loin :</strong> publier le chart dans un registre OCI gratuit (GHCR : @@helm push@@), et un job de CI qui lance @@helm lint@@ et @@helm template@@ à chaque pull request. Le chart est la pièce que déploiera Argo CD dans le projet fil rouge.</p>`,
    practice: { title: "Montrer ton travail", body: R`<p>Dans le README du chart : la table des valeurs (nom, défaut, rôle), les commandes par environnement et la sortie de @@helm history@@ après le retour automatique de @@--atomic@@. En entretien, explique pourquoi tes fichiers de valeurs ne contiennent aucun secret.</p>` },
    quiz: [
      { q: "Que fait --atomic quand la mise à jour échoue (Pods jamais prêts) ?", options: ["Rien", "Il revient automatiquement à la révision précédente", "Il supprime la release", "Il recommence indéfiniment"], answer: 1, explain: "Avec --wait et --timeout, c'est la protection de base d'un déploiement par CI." },
      { q: "À quoi sert values.schema.json ?", options: ["À décrire l'interface web", "À valider les valeurs (types, champs obligatoires) avant le rendu, avec un message clair", "À chiffrer les valeurs", "À lister les dépendances"], answer: 1, explain: "Une faute de type échoue tôt, avant d'atteindre le cluster." }
    ]
  },
  {
    id: "hm-09", section: "Entretien", title: "Questions d'entretien Helm", xp: 60, theoryOnly: true,
    theory: R`<p>Helm revient dans presque tous les entretiens DevOps et plateforme qui touchent Kubernetes. Réponds à voix haute avant d'ouvrir chaque réponse.</p>
<div class="qa">
<details><summary>Chart, release, révision : définis-les.</summary><p>Un chart est un paquet : des gabarits de manifestes, des valeurs par défaut et des métadonnées. Une release est une installation d'un chart dans un namespace, sous un nom, avec des valeurs. Chaque installation, mise à jour ou retour arrière crée une révision, stockée dans un Secret du namespace ; on peut revenir à n'importe laquelle.</p></details>
<details><summary>Que se passe-t-il pendant helm upgrade ?</summary><p>Helm fusionne les valeurs (défaut du chart, fichiers @@-f@@, @@--set@@), rend les gabarits, compare les manifestes à ceux de la révision en place (avec l'état réel, en 3-way merge), crée, met à jour et supprime les objets, puis enregistre une nouvelle révision. Avec @@--wait@@, il attend que les ressources soient prêtes ; avec @@--atomic@@, il revient en arrière en cas d'échec.</p></details>
<details><summary>Helm ou Kustomize ?</summary><p>Kustomize applique des surcouches à des manifestes complets, sans langage de gabarits : simple, lisible, natif de kubectl. Helm ajoute des gabarits paramétrables, des paquets partageables avec dépendances et un historique de releases avec rollback. On utilise souvent Helm pour les composants tiers et pour ses propres applications quand il y a beaucoup de variantes, et Kustomize pour des surcouches simples ; Argo CD gère les deux.</p></details>
<details><summary>Comment gères-tu les secrets avec Helm ?</summary><p>Jamais en clair dans les valeurs : elles sont versionnées et lisibles avec @@helm get values@@. Les secrets viennent d'un outil dédié (External Secrets avec un coffre, Sealed Secrets, ou le plugin helm-secrets avec SOPS), et le chart ne référence que le nom du Secret.</p></details>
<details><summary>Comment testes-tu un chart ?</summary><p>@@helm lint@@, @@helm template@@ comparé à un résultat attendu ou validé par @@kubeconform@@, @@values.schema.json@@ pour les valeurs, et un déploiement réel dans un cluster éphémère (kind en CI) avec @@helm test@@ (des Pods de test déclarés dans le chart) ; le plugin helm-unittest pour des tests unitaires de gabarits.</p></details>
<details><summary>How do you roll back a bad Helm release, and what are the limits? (en anglais)</summary><p>helm history shows the revisions; helm rollback release N re-applies the manifests and values of revision N as a new revision, and with --atomic in CI this happens automatically when an upgrade fails. The limits: a rollback does not undo data changes such as database migrations, and resources outside the chart are not touched. So migrations must be backward compatible, and in a GitOps setup I would rather revert the commit in Git so the desired state and the cluster stay in sync.</p></details>
</div>`,
    practice: { title: "S'entraîner", body: R`<p>Choisis trois questions et réponds en deux minutes chacune, à voix haute. Puis explique à voix haute ton chart du mini-projet : ce qui est dans les valeurs, ce qui ne l'est pas, et pourquoi.</p>` },
    quiz: [
      { q: "Où Helm 3 stocke-t-il l'historique d'une release ?", options: ["Dans un serveur Tiller", "Dans des Secrets du namespace de la release (sh.helm.release.v1.<nom>.v<n>)", "Dans le dépôt Git", "Dans etcd directement, hors de l'API"], answer: 1, explain: "Tiller a disparu avec Helm 3 : tout passe par l'API Kubernetes, avec les droits RBAC de l'utilisateur." },
      { q: "Un rollback Helm annule-t-il une migration de base de données ?", options: ["Oui", "Non : il réapplique les manifestes, pas les données ; les migrations doivent rester compatibles", "Seulement avec --atomic", "Seulement avec Kustomize"], answer: 1, explain: "D'où les migrations en deux temps (expand / contract)." }
    ]
  }
];

/** Le chart de la boutique, chemins relatifs au dossier du chart (réutilisé par le cours Argo CD). */
export const CHART_FILES = { "Chart.yaml": CHART, "values.yaml": VALUES, "templates/_helpers.tpl": HELPERS, "templates/deployment.yaml": DEPLOY, "templates/service.yaml": SERVICE, "templates/ingress.yaml": INGRESS, "values-prod.yaml": VALUES_PROD };
