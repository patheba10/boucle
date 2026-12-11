/* Cours Argo CD (module F6) : GitOps, installation, Applications, flux de déploiement par commit, dérive,
   Helm et environnements, retour arrière. Terminal relié au cluster kind simulé, à Argo CD et au dépôt
   ~/gitops (lib/argocd/). */
import { R, IMG, URL, G, PASSWORD, INSTALL, SERVER, DEP, OLD_CM, C1, APP, gitopsSetup } from "./commun.js";

const AUTO = { prune: true, selfHeal: true };
const APP_FILE = G + "/argocd/boutique.yaml";
const APP_DECL = `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: boutique
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default
  source:
    repoURL: ${URL}
    path: apps/boutique
    targetRevision: HEAD
  destination:
    server: ${SERVER}
    namespace: boutique
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
`;
const APP_PROD = `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: boutique-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: ${URL}
    path: charts/boutique
    targetRevision: HEAD
    helm:
      valueFiles:
        - values-prod.yaml
  destination:
    server: ${SERVER}
    namespace: prod
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
`;
const PROD = "boutique-prod-boutique";

export default [
  {
    id: "ac-01", section: "Découvrir Argo CD", title: "À quoi sert Argo CD ?", xp: 40, theoryOnly: true,
    theory: R`<p><strong>Le problème.</strong> Avec Helm, on déploie par une commande : @@helm upgrade@@ depuis un poste ou depuis la CI. Trois défauts apparaissent vite :</p>
<ul><li>la CI détient des droits d'administration sur le cluster de production (une fuite de ses secrets ouvre tout) ;</li>
<li>personne ne sait si le cluster ressemble encore à ce qui a été déployé : un @@kubectl edit@@ en pleine nuit, et l'écart reste invisible ;</li>
<li>revenir en arrière ou reconstruire un cluster demande de retrouver qui a lancé quoi, avec quelles valeurs.</li></ul>
<p><strong>Le GitOps.</strong> On décrit l'état voulu du cluster dans un dépôt Git, et un agent <em>dans</em> le cluster s'assure en permanence que la réalité y correspond. Quatre principes :</p>
<ol><li><strong>déclaratif</strong> : des manifestes ou un chart, pas une suite de commandes ;</li>
<li><strong>versionné</strong> : Git est la seule source de vérité, avec historique, revue et retour arrière ;</li>
<li><strong>tiré</strong> : l'agent va chercher les changements (modèle <em>pull</em>), la CI n'a plus besoin d'accès au cluster ;</li>
<li><strong>réconcilié en continu</strong> : tout écart entre Git et le cluster est détecté, et peut être corrigé automatiquement.</li></ol>
<p><strong>Argo CD</strong> est l'agent GitOps le plus répandu (projet diplômé de la CNCF, comme Kubernetes). Pour chaque <strong>Application</strong>, il lit un dossier d'un dépôt (manifestes, chart Helm ou Kustomize), le compare au cluster et affiche deux états :</p>
<ul><li><strong>Sync</strong> : @@Synced@@ (le cluster correspond à Git) ou @@OutOfSync@@ (il y a un écart) ;</li>
<li><strong>Health</strong> : @@Healthy@@, @@Progressing@@, @@Degraded@@ (des Pods plantent) ou @@Missing@@ (l'objet n'existe pas).</li></ul>
<p><strong>Sa place dans la chaîne :</strong></p>
<ol><li><strong>Code</strong> : le développeur pousse dans le dépôt de l'application ;</li>
<li><strong>Build</strong> : la CI (GitHub Actions, Jenkins) teste, construit l'image, la pousse, puis modifie le tag dans le <em>dépôt GitOps</em> ;</li>
<li><strong>Déploiement</strong> : Argo CD voit le nouveau commit et met le cluster à jour ;</li>
<li><strong>Surveillance</strong> : Argo CD signale toute dérive ; Prometheus et Grafana surveillent l'application.</li></ol>
<p><strong>Argo CD ou Flux ?</strong> Les deux suivent les mêmes principes. Flux est plus léger et se pilote entièrement en ressources Kubernetes ; Argo CD offre une interface web très lisible, une CLI et une gestion multi-équipes (projets, droits), ce qui explique sa place dans les offres d'emploi.</p>
<p>Dans ce cours, le terminal contient un cluster kind simulé, Argo CD et un dépôt @@~/gitops@@ relié à un dépôt distant que lit Argo CD. Chez toi : <a href="#installer-devops">guide des outils DevOps</a>.</p>`,
    quiz: [
      { q: "Dans le modèle GitOps, qui applique les changements au cluster ?", options: ["La CI, avec kubectl", "Un agent dans le cluster (Argo CD), qui tire les changements depuis Git", "Le développeur, depuis son poste", "Le registre d'images"], answer: 1, explain: "La CI n'a plus d'accès au cluster : elle écrit dans Git, l'agent fait le reste." },
      { q: "Une Application est Synced mais Degraded. Qu'est-ce que ça veut dire ?", options: ["Tout va bien", "Le cluster correspond exactement à Git, mais ce qui est dans Git ne fonctionne pas (des Pods plantent)", "Argo CD est en panne", "Il y a un écart avec Git"], answer: 1, explain: "Sync et Health sont indépendants : déployer fidèlement une version cassée donne Synced + Degraded." },
      { q: "Quel est l'intérêt principal du modèle pull pour la sécurité ?", options: ["Il est plus rapide", "Les identifiants d'administration du cluster ne sortent pas du cluster : la CI n'en a pas besoin", "Il chiffre les images", "Il supprime le besoin de Git"], answer: 1, explain: "Moins de secrets puissants dans la CI, moins de surface d'attaque." }
    ]
  },
  {
    id: "ac-02", section: "Découvrir Argo CD", title: "Installer Argo CD et se connecter", xp: 90,
    theory: R`<p>Argo CD s'installe <em>dans</em> le cluster, dans son propre namespace, à partir du manifeste officiel :</p>
~~~bash
kubectl create namespace argocd
kubectl apply -n argocd --server-side -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
kubectl get pods -n argocd
~~~
<p>Le manifeste crée trois CRD (@@Application@@, @@ApplicationSet@@, @@AppProject@@) et cinq composants :</p>
<ul><li>@@argocd-server@@ : l'API, l'interface web et la cible de la CLI ;</li>
<li>@@argocd-repo-server@@ : clone les dépôts et rend les manifestes (Helm, Kustomize) ;</li>
<li>@@argocd-application-controller@@ : compare et synchronise, en boucle (toutes les 3 minutes par défaut) ;</li>
<li>@@argocd-redis@@ (cache) et @@argocd-applicationset-controller@@ (génération d'Applications).</li></ul>
<p>@@--server-side@@ est nécessaire : la CRD Application est trop grosse pour l'annotation qu'utilise @@kubectl apply@@ classique.</p>
<p>Le compte @@admin@@ reçoit un mot de passe aléatoire, stocké dans un Secret. On le lit, puis on se connecte :</p>
~~~bash
argocd admin initial-password -n argocd
# ou : kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d
argocd login localhost:8443 --username admin --password <mot-de-passe> --insecure
~~~
<p>Sur ta machine, l'API n'est pas exposée : ouvre un tunnel dans un autre terminal (@@kubectl -n argocd port-forward svc/argocd-server 8443:443@@) ; l'interface web est alors sur @@https://localhost:8443@@. @@--insecure@@ accepte le certificat auto-signé de l'installation par défaut. Ensuite, change le mot de passe (@@argocd account update-password@@) et supprime le Secret initial.</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : avec ton cluster kind lancé et la CLI installée (guide des outils DevOps), les mêmes commandes fonctionnent, avec le port-forward dans un second terminal.</p>`,
    quiz: [
      { q: "Quel composant clone les dépôts et rend les charts Helm ?", options: ["argocd-server", "argocd-repo-server", "argocd-redis", "kube-proxy"], answer: 1, explain: "Le repo-server produit les manifestes ; le controller les compare au cluster." },
      { q: "kubectl apply de l'Application échoue avec « no matches for kind Application… ensure CRDs are installed first ». Pourquoi ?", options: ["Le YAML est mal indenté", "Argo CD (et donc sa CRD Application) n'est pas encore installé dans le cluster", "Le namespace boutique n'existe pas", "Il faut être connecté avec argocd login"], answer: 1, explain: "Application est une ressource ajoutée par Argo CD : sans sa CRD, l'API Kubernetes ne la connaît pas." }
    ],
    challenge: {
      prompt: R`<p>Argo CD n'est pas encore installé sur le cluster kind.</p><ol><li>crée le namespace @@argocd@@ ;</li><li>applique le manifeste officiel dans ce namespace (avec @@--server-side@@) : @@${INSTALL}@@ ;</li><li>vérifie que les Pods tournent ;</li><li>affiche le mot de passe initial de @@admin@@ ;</li><li>connecte la CLI : @@argocd login localhost:8443 --username admin --password …  --insecure@@.</li></ol>`,
      setup: gitopsSetup({ installed: false }),
      checks: { argocd: { installed: true, loggedIn: true } },
      solution: ["kubectl create namespace argocd", "kubectl apply -n argocd --server-side -f " + INSTALL, "kubectl get pods -n argocd", "argocd admin initial-password -n argocd", "argocd login localhost:8443 --username admin --password " + PASSWORD + " --insecure"],
      hint: "kubectl create namespace argocd ; kubectl apply -n argocd --server-side -f <URL du manifeste> ; argocd admin initial-password -n argocd affiche le mot de passe (première ligne) ; copie-le dans argocd login localhost:8443 --username admin --password <mot de passe> --insecure."
    }
  },
  {
    id: "ac-03", section: "Déployer avec Argo CD", title: "Première Application", xp: 100,
    theory: R`<p>Une <strong>Application</strong> relie une <em>source</em> (dépôt, révision, dossier) à une <em>destination</em> (cluster, namespace). Avec la CLI :</p>
~~~bash
argocd app create boutique \
  --repo https://github.com/eleve/gitops.git --path apps/boutique \
  --dest-server https://kubernetes.default.svc --dest-namespace boutique \
  --sync-option CreateNamespace=true
argocd app get boutique        # OutOfSync / Missing : rien n'est encore déployé
argocd app sync boutique       # applique le contenu du dossier
argocd app list
~~~
<ul><li>@@https://kubernetes.default.svc@@ désigne le cluster où tourne Argo CD lui-même (« in-cluster ») ; d'autres clusters s'ajoutent avec @@argocd cluster add@@ ;</li>
<li>sans @@--revision@@, Argo CD suit la branche par défaut (@@HEAD@@) ;</li>
<li>@@CreateNamespace=true@@ crée le namespace de destination s'il n'existe pas ; sans cette option, la synchronisation échoue avec @@namespaces "boutique" not found@@ ;</li>
<li>à la création, Argo CD vérifie que le dépôt et le dossier existent : une faute dans @@--path@@ donne @@app path does not exist@@.</li></ul>
<p>Par défaut, la synchronisation est <strong>manuelle</strong> : Argo CD signale les écarts, mais attend un @@argocd app sync@@ (ou un clic dans l'interface). Le tableau des ressources montre chaque objet avec son état de synchronisation, sa santé et ce que la dernière synchronisation lui a fait (@@created@@, @@configured@@, @@unchanged@@).</p>
<p>Argo CD marque les objets qu'il gère avec le label @@app.kubernetes.io/instance: <nom de l'Application>@@ : c'est ainsi qu'il retrouve ce qui lui appartient.</p>`,
    quiz: [
      { q: "Juste après argocd app create, sans politique automatique, quel état voit-on ?", options: ["Synced / Healthy", "OutOfSync / Missing : l'Application existe, mais rien n'est encore appliqué", "Unknown / Degraded", "Une erreur"], answer: 1, explain: "La création ne déploie rien en mode manuel : il faut synchroniser." },
      { q: "Que désigne https://kubernetes.default.svc comme destination ?", options: ["Le cluster de Google", "Le cluster dans lequel Argo CD est installé", "Le dépôt Git", "L'interface web"], answer: 1, explain: "C'est l'adresse interne de l'API Kubernetes, vue depuis un Pod." }
    ],
    challenge: {
      prompt: R`<p>Argo CD est installé et la CLI connectée. Le dépôt @@${URL}@@ contient les manifestes de l'API dans @@apps/boutique@@.</p><ol><li>crée l'Application @@boutique@@ qui déploie ce dossier dans le namespace @@boutique@@ du cluster local, en créant le namespace si besoin ;</li><li>regarde son état ;</li><li>synchronise-la, puis vérifie qu'elle est @@Synced@@ et @@Healthy@@.</li></ol>`,
      setup: gitopsSetup({}),
      checks: { argocd: { apps: { boutique: { sync: "Synced", health: "Healthy", automated: false, path: "apps/boutique", destNamespace: "boutique", createNamespace: true } } }, k8s: { "deploy/api": { namespace: "boutique", ready: 2 } } },
      solution: ["argocd app create boutique --repo " + URL + " --path apps/boutique --dest-server " + SERVER + " --dest-namespace boutique --sync-option CreateNamespace=true", "argocd app get boutique", "argocd app sync boutique", "argocd app list"],
      hint: "argocd app create boutique --repo " + URL + " --path apps/boutique --dest-server " + SERVER + " --dest-namespace boutique --sync-option CreateNamespace=true, puis argocd app sync boutique."
    }
  },
  {
    id: "ac-04", section: "Déployer avec Argo CD", title: "Applications déclaratives et synchronisation automatique", xp: 120,
    theory: R`<p>Créer les Applications à la main contredit le GitOps : elles aussi doivent vivre dans Git. Une Application est un objet Kubernetes comme un autre :</p>
~~~yaml norun
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: boutique
  namespace: argocd                 # Argo CD ne lit que les Applications de son namespace
  finalizers:
    - resources-finalizer.argocd.argoproj.io   # supprimer l'Application supprime aussi ses objets
spec:
  project: default
  source:
    repoURL: https://github.com/eleve/gitops.git
    path: apps/boutique
    targetRevision: HEAD
  destination:
    server: https://kubernetes.default.svc
    namespace: boutique
  syncPolicy:
    automated:
      prune: true        # supprime ce qui a disparu de Git
      selfHeal: true     # annule les modifications faites à la main
    syncOptions:
      - CreateNamespace=true
~~~
<p>@@syncPolicy.automated@@ rend la synchronisation automatique : chaque nouveau commit sur la révision suivie est appliqué sans intervention. Deux options, désactivées par défaut par prudence :</p>
<ul><li>@@prune@@ : sans elle, un objet retiré de Git reste dans le cluster, marqué « requires pruning » ;</li>
<li>@@selfHeal@@ : sans elle, une modification manuelle (@@kubectl scale@@, @@kubectl edit@@) laisse l'Application @@OutOfSync@@ sans être corrigée.</li></ul>
<p>Sans le <strong>finalizer</strong>, @@kubectl delete application@@ supprime l'Application mais laisse tourner ses objets (parfois voulu, souvent une surprise). @@argocd app delete@@ supprime en cascade par défaut.</p>
<p>Une fois Argo CD installé, on n'applique plus qu'un seul fichier à la main (l'Application « racine »), et tout le reste suit Git.</p>`,
    quiz: [
      { q: "Un Deployment est retiré du dépôt. L'Application est en synchronisation automatique, sans prune. Que se passe-t-il ?", options: ["Il est supprimé", "Il reste dans le cluster, et l'Application est OutOfSync (« requires pruning »)", "Argo CD plante", "Le commit est refusé"], answer: 1, explain: "Par prudence, la suppression n'est automatique qu'avec prune: true." },
      { q: "Dans quel namespace mettre les objets Application ?", options: ["Celui de l'application déployée", "argocd (le namespace d'Argo CD), sauf configuration spéciale", "default", "kube-system"], answer: 1, explain: "Par défaut, le contrôleur ne surveille que les Applications de son propre namespace." }
    ],
    challenge: {
      kind: "script", file: APP_FILE, editorLang: "yaml",
      run: ["kubectl apply -f argocd/boutique.yaml", "argocd app get boutique"],
      checkLabel: "Appliquer l'Application", checkNote: "kubectl apply du fichier, puis l'état vu par Argo CD", okMsg: "Bravo : l'Application est dans un fichier, et Argo CD déploie et corrige tout seul.",
      prompt: R`<p>Écris @@argocd/boutique.yaml@@ : une Application @@boutique@@ (namespace @@argocd@@) qui déploie le dossier @@apps/boutique@@ du dépôt @@${URL}@@ (révision @@HEAD@@) dans le namespace @@boutique@@ du cluster local, avec :</p><ul><li>une synchronisation automatique, avec @@prune@@ et @@selfHeal@@ ;</li><li>la création du namespace ;</li><li>le finalizer qui supprime les objets avec l'Application.</li></ul>`,
      starter: "apiVersion: argoproj.io/v1alpha1\nkind: Application\nmetadata:\n  name: boutique\n  namespace: argocd\nspec:\n  project: default\n  # source, destination, syncPolicy\n",
      solution: APP_DECL,
      setup: gitopsSetup({}),
      tests: [{ label: "Application automatique, déployée et saine", outHas: ["application.argoproj.io/boutique created", "Synced to HEAD"],
        checks: { argocd: { apps: { boutique: { sync: "Synced", health: "Healthy", automated: true, prune: true, selfHeal: true, createNamespace: true, finalizer: true, path: "apps/boutique", destNamespace: "boutique" } } }, k8s: { "deploy/api": { namespace: "boutique", ready: 2 } } } }],
      hint: "Sous spec : source (repoURL, path: apps/boutique, targetRevision: HEAD), destination (server: " + SERVER + ", namespace: boutique), syncPolicy avec automated (prune: true, selfHeal: true) et syncOptions: [CreateNamespace=true]. Le finalizer va sous metadata.finalizers."
    }
  },
  {
    id: "ac-05", section: "Le flux GitOps", title: "Déployer par un commit", xp: 110,
    theory: R`<p>Avec la synchronisation automatique, <strong>déployer, c'est pousser un commit</strong> dans le dépôt GitOps :</p>
~~~bash
cd ~/gitops
sed -i 's/boutique-api:1.0/boutique-api:1.1/' apps/boutique/deployment.yaml
git diff                            # relire le changement
git commit -am "Boutique 1.1"
git push                            # Argo CD verra le commit au prochain passage
argocd app get boutique             # Synced to HEAD (<nouveau commit>)
~~~
<p>Ce qui se passe :</p>
<ol><li>Argo CD interroge le dépôt toutes les 3 minutes (ou tout de suite si le dépôt lui envoie un <em>webhook</em>) ;</li>
<li>il voit un nouveau commit sur la révision suivie, rend les manifestes et constate l'écart ;</li>
<li>il synchronise : le Deployment change d'image, Kubernetes fait la mise à jour progressive ;</li>
<li>l'historique (@@argocd app history@@) associe chaque déploiement à un commit.</li></ol>
<p><strong>Deux dépôts.</strong> En pratique, on sépare le code de l'application et le dépôt GitOps (ou un dossier dédié). La CI de l'application construit l'image @@ghcr.io/…/api:1.1@@, puis ouvre une pull request (ou pousse un commit) qui change le tag dans le dépôt GitOps. La revue de cette pull request <em>est</em> la validation du déploiement en production. Des outils comme Argo CD Image Updater ou Renovate automatisent ce changement de tag.</p>
<p>Un commit non poussé ne déploie rien : Argo CD lit le dépôt distant, pas ta copie locale.</p>`,
    quiz: [
      { q: "Tu as fait git commit mais pas git push. Que voit Argo CD ?", options: ["Le nouveau commit", "Rien de nouveau : il lit le dépôt distant", "Une erreur", "Le commit, mais sans le déployer"], answer: 1, explain: "Seul ce qui est poussé fait partie de l'état voulu." },
      { q: "Comment la CI déclenche-t-elle un déploiement dans un flux GitOps ?", options: ["Elle lance kubectl apply sur la production", "Elle modifie le tag de l'image dans le dépôt GitOps (commit ou pull request)", "Elle redémarre Argo CD", "Elle supprime les Pods"], answer: 1, explain: "La CI écrit dans Git ; Argo CD applique." }
    ],
    challenge: {
      prompt: R`<p>L'Application @@boutique@@ est en synchronisation automatique et déploie la version @@1.0@@. Depuis @@~/gitops@@, passe l'API en version @@1.1@@ <strong>uniquement par Git</strong> : modifie @@apps/boutique/deployment.yaml@@, commite et pousse. Vérifie ensuite qu'Argo CD a déployé ton commit.</p>`,
      setup: gitopsSetup({ apps: [APP({ auto: AUTO })] }),
      checks: { git: { dir: G, clean: true, pushed: true, remoteFiles: { "apps/boutique/deployment.yaml": { contains: [IMG + ":1.1"] } } }, argocd: { apps: { boutique: { sync: "Synced", health: "Healthy", revisionIsHead: true } } }, k8s: { "deploy/api": { namespace: "boutique", image: IMG + ":1.1", rolledOut: true } } },
      solution: ["sed -i 's/boutique-api:1.0/boutique-api:1.1/' apps/boutique/deployment.yaml", "git diff", "git commit -am \"Boutique 1.1\"", "git push", "argocd app get boutique"],
      hint: "sed -i 's/boutique-api:1.0/boutique-api:1.1/' apps/boutique/deployment.yaml, puis git commit -am \"Boutique 1.1\" et git push. argocd app get boutique doit afficher Synced to HEAD avec ton commit."
    }
  },
  {
    id: "ac-06", section: "Le flux GitOps", title: "Dérive, selfHeal et prune", xp: 110,
    theory: R`<p>La <strong>dérive</strong> est tout écart entre le cluster et Git : une modification manuelle, un objet oublié, un autre outil qui écrit au même endroit. Argo CD la rend visible :</p>
~~~bash
argocd app get boutique      # Sync Status: OutOfSync
argocd app diff boutique     # < ce qui tourne, > ce que dit Git
~~~
~~~text
===== apps/Deployment boutique/api ======
11c11
<   replicas: 5
---
>   replicas: 2
~~~
<p>@@argocd app diff@@ se termine avec le code 1 quand il trouve un écart (0 sinon) : pratique dans un script de CI, mais à ne pas confondre avec une erreur.</p>
<p>Trois réactions possibles :</p>
<ul><li>la modification était une erreur : on resynchronise (@@argocd app sync@@), ou on laisse @@selfHeal@@ le faire tout seul en quelques secondes ;</li>
<li>la modification était voulue : on la reporte dans Git, et l'écart disparaît ;</li>
<li>un champ change légitimement hors de Git (le nombre de répliques piloté par un HPA) : on l'exclut de la comparaison avec @@ignoreDifferences@@, et on retire @@replicas@@ du manifeste.</li></ul>
~~~bash
argocd app set boutique --self-heal --auto-prune      # active les deux options
~~~
<p><strong>Prune.</strong> Pour supprimer un objet, on retire son fichier de Git. Avec @@prune@@, Argo CD le supprime du cluster ; sans, il reste et la ligne affiche @@ignored (requires pruning)@@. On peut aussi élaguer ponctuellement : @@argocd app sync boutique --prune@@.</p>
<p>Avec @@selfHeal@@, @@kubectl edit@@ en production ne sert plus à rien : la modification est annulée. C'est voulu : toute modification passe par une pull request.</p>`,
    quiz: [
      { q: "selfHeal est activé. Quelqu'un lance kubectl scale deploy api --replicas=5. Que se passe-t-il ?", options: ["Le Deployment garde 5 répliques", "Argo CD détecte l'écart et remet le nombre de répliques de Git en quelques secondes", "Le commit Git est modifié", "L'Application est supprimée"], answer: 1, explain: "selfHeal synchronise dès qu'un écart apparaît, même sans nouveau commit." },
      { q: "Un HPA change le nombre de répliques, et l'Application est sans cesse OutOfSync. Que faire ?", options: ["Désactiver Argo CD", "Retirer replicas du manifeste et ignorer ce champ (ignoreDifferences)", "Désactiver le HPA", "Synchroniser à la main toutes les heures"], answer: 1, explain: "Le nombre de répliques appartient alors au HPA, pas à Git." }
    ],
    challenge: {
      prompt: R`<p>L'Application @@boutique@@ est en synchronisation automatique, <em>sans</em> @@selfHeal@@ ni @@prune@@. Quelqu'un a mis le Deployment à 5 répliques à la main, et le dépôt contient un ConfigMap @@ancienne-config@@ dont plus personne ne veut.</p><ol><li>affiche l'écart avec @@argocd app diff@@ ;</li><li>active @@selfHeal@@ et @@prune@@ ;</li><li>retire @@apps/boutique/ancienne-config.yaml@@ du dépôt, commite et pousse.</li></ol><p>À la fin, l'Application doit être @@Synced@@ (plus de dérive, plus d'objet en trop) et le Deployment à 2 répliques.</p>`,
      setup: gitopsSetup({ commits: [{ ...C1, files: { ...C1.files, "apps/boutique/ancienne-config.yaml": OLD_CM } }], apps: [APP({ auto: {} })], drift: "kubectl scale deploy api -n boutique --replicas=5" }),
      checks: { argocd: { apps: { boutique: { selfHeal: true, prune: true, sync: "Synced", health: "Healthy", revisionIsHead: true } } }, git: { dir: G, pushed: true, clean: true, remoteFiles: { "apps/boutique/ancienne-config.yaml": null } }, k8s: { "deploy/api": { namespace: "boutique", replicas: 2 } } },
      solution: ["argocd app diff boutique || true", "argocd app set boutique --self-heal --auto-prune", "git rm apps/boutique/ancienne-config.yaml", "git commit -m \"Retire l'ancienne configuration\"", "git push", "argocd app get boutique"],
      hint: "argocd app diff boutique montre replicas 5 contre 2. argocd app set boutique --self-heal --auto-prune ; puis git rm apps/boutique/ancienne-config.yaml, git commit -m \"…\", git push."
    }
  },
  {
    id: "ac-07", section: "Environnements", title: "Helm et environnements avec Argo CD", xp: 120,
    theory: R`<p>Argo CD sait rendre un chart Helm : la source pointe vers le dossier du chart, et @@helm@@ précise les valeurs.</p>
~~~yaml norun
  source:
    repoURL: https://github.com/eleve/gitops.git
    path: charts/boutique
    targetRevision: HEAD
    helm:
      valueFiles:
        - values-prod.yaml          # relatif au dossier du chart
      parameters:                   # équivalent de --set, à éviter : préférer un fichier versionné
        - name: replicaCount
          value: "4"
~~~
<p>Argo CD fait l'équivalent de @@helm template@@ puis applique le résultat : <strong>il n'y a pas de release Helm</strong> (@@helm list@@ est vide). L'historique et le retour arrière sont ceux d'Argo CD. Le nom de release vaut par défaut le nom de l'Application (@@helm.releaseName@@ pour le changer).</p>
<p><strong>Un environnement = une Application.</strong> Même chart, fichier de valeurs différent, namespace (ou cluster) différent :</p>
~~~text
argocd/
  boutique-staging.yaml   # values-staging.yaml -> namespace staging
  boutique-prod.yaml      # values-prod.yaml    -> namespace prod
~~~
<p>Pour promouvoir une version, on change le tag dans @@values-staging.yaml@@, on vérifie, puis on fait le même changement dans @@values-prod.yaml@@ : chaque promotion est un commit relu. Quand les Applications se multiplient, deux outils évitent de les écrire une à une :</p>
<ul><li><strong>App of Apps</strong> : une Application « racine » dont le dossier contient… des Applications ;</li>
<li><strong>ApplicationSet</strong> : un générateur (liste d'environnements, dossiers du dépôt, clusters) produit une Application par élément.</li></ul>`,
    quiz: [
      { q: "Une Application Argo CD déploie un chart Helm. Que montre helm list ?", options: ["La release avec son historique", "Rien : Argo CD rend le chart (helm template) et applique les manifestes lui-même", "Une erreur", "Les Applications Argo CD"], answer: 1, explain: "L'historique et le retour arrière passent par Argo CD, pas par Helm." },
      { q: "Comment déclarer staging et production pour le même chart ?", options: ["Deux charts copiés", "Deux Applications, chacune avec son fichier de valeurs et son namespace", "Une Application avec deux destinations", "Un seul values.yaml avec des if"], answer: 1, explain: "Une Application par environnement ; un ApplicationSet peut les générer." }
    ],
    challenge: {
      kind: "script", file: G + "/argocd/boutique-prod.yaml", editorLang: "yaml",
      run: ["kubectl apply -f argocd/boutique-prod.yaml", "kubectl get deploy,ingress -n prod -o wide"],
      checkLabel: "Déployer la production", checkNote: "kubectl apply de l'Application, puis les objets du namespace prod", okMsg: "Bravo : la production est décrite dans Git, chart et valeurs compris.",
      prompt: R`<p>Le dépôt contient le chart de la boutique dans @@charts/boutique@@ (celui du cours Helm), avec son fichier @@values-prod.yaml@@ (3 répliques, version 1.1, Ingress). Écris @@argocd/boutique-prod.yaml@@ : une Application @@boutique-prod@@ qui déploie ce chart avec @@values-prod.yaml@@ dans le namespace @@prod@@ (à créer), en synchronisation automatique avec @@prune@@ et @@selfHeal@@.</p>`,
      starter: "apiVersion: argoproj.io/v1alpha1\nkind: Application\nmetadata:\n  name: boutique-prod\n  namespace: argocd\nspec:\n  project: default\n  # source (chart et valeurs), destination, syncPolicy\n",
      solution: APP_PROD,
      setup: gitopsSetup({}),
      tests: [{ label: "Production : chart, valeurs de prod, namespace prod", outHas: ["application.argoproj.io/boutique-prod created", PROD],
        checks: { argocd: { apps: { "boutique-prod": { sync: "Synced", health: "Healthy", automated: true, prune: true, selfHeal: true, path: "charts/boutique", valueFiles: ["values-prod.yaml"], destNamespace: "prod", createNamespace: true } } }, k8s: { ["deploy/" + PROD]: { namespace: "prod", replicas: 3, image: IMG + ":1.1" }, ["ingress/" + PROD]: { namespace: "prod" } } } }],
      hint: "source : repoURL, path: charts/boutique, targetRevision: HEAD, et helm.valueFiles: [values-prod.yaml]. destination : server " + SERVER + ", namespace: prod. syncPolicy : automated (prune, selfHeal) et syncOptions: [CreateNamespace=true]."
    }
  },
  {
    id: "ac-08", section: "Environnements", title: "Revenir en arrière", xp: 110,
    theory: R`<p>Une version cassée arrive en production. Deux façons de revenir en arrière :</p>
<p><strong>1. Par Git (la voie GitOps).</strong> On annule le commit fautif ; Argo CD déploie l'état précédent comme n'importe quel changement :</p>
~~~bash
git log --oneline
git revert --no-edit HEAD        # nouveau commit qui annule le précédent
git push
~~~
<p>Git et le cluster restent d'accord, l'historique garde la trace de l'incident, et la synchronisation automatique continue de fonctionner.</p>
<p><strong>2. Par Argo CD (dépannage d'urgence).</strong> @@argocd app history@@ liste les déploiements ; @@argocd app rollback boutique <ID>@@ réapplique l'un d'eux. Mais :</p>
<ul><li>c'est refusé tant que la synchronisation automatique est active (@@rollback cannot be initiated when auto-sync is enabled@@) : sinon le prochain passage réappliquerait aussitôt Git ;</li>
<li>après le retour arrière, l'Application est @@OutOfSync@@ : Git dit toujours la version cassée. Il faut quand même corriger Git, puis réactiver l'automatique.</li></ul>
~~~bash
argocd app set boutique --sync-policy none
argocd app rollback boutique 0
# … corriger Git, puis :
argocd app set boutique --sync-policy automated --self-heal --auto-prune
~~~
<p>Comme avec Helm, un retour arrière ne défait pas les migrations de base de données : elles doivent rester compatibles avec la version précédente.</p>`,
    quiz: [
      { q: "Pourquoi argocd app rollback est-il refusé quand la synchronisation automatique est active ?", options: ["C'est un bogue", "Le contrôleur réappliquerait aussitôt l'état de Git, annulant le retour arrière", "Il faut être administrateur", "L'historique est vide"], answer: 1, explain: "En GitOps, Git gagne toujours : on corrige Git, ou on suspend l'automatique le temps du dépannage." },
      { q: "Après un git revert poussé, quel est l'état de l'Application (automatique) ?", options: ["OutOfSync", "Synced sur le nouveau commit, qui contient l'ancienne version", "Unknown", "Suspendu"], answer: 1, explain: "Le revert est un commit comme un autre : Git et le cluster restent alignés." }
    ],
    challenge: {
      prompt: R`<p>La version @@2.0@@ vient d'être poussée dans le dépôt GitOps, et l'Application @@boutique@@ (automatique) est @@Degraded@@ : la 2.0 plante au démarrage. Reviens à la version précédente <strong>par Git</strong>, sans désactiver la synchronisation automatique. À la fin, l'Application doit être @@Synced@@ et @@Healthy@@, en version @@1.0@@.</p>`,
      setup: gitopsSetup({ commits: [C1, { msg: "Boutique 2.0", files: { "apps/boutique/deployment.yaml": DEP("2.0") } }], apps: [APP({ auto: AUTO })] }),
      checks: { git: { dir: G, pushed: true, reverted: true }, argocd: { apps: { boutique: { sync: "Synced", health: "Healthy", automated: true, revisionIsHead: true } } }, k8s: { "deploy/api": { namespace: "boutique", image: IMG + ":1.0", rolledOut: true } } },
      solution: ["argocd app get boutique", "git log --oneline", "git revert --no-edit HEAD", "git push", "argocd app get boutique"],
      hint: "git log --oneline montre le commit « Boutique 2.0 » en tête. git revert --no-edit HEAD crée le commit d'annulation ; git push, et Argo CD redéploie la 1.0."
    }
  },
  {
    id: "ac-09", section: "Pièges et erreurs classiques", title: "Pièges et erreurs classiques avec Argo CD", xp: 70, theoryOnly: true,
    theory: R`<p>Ce qui casse le plus souvent avec Argo CD, et comment l'éviter.</p>
<div class="qa">
<details><summary>L'Application reste OutOfSync juste après une synchronisation réussie</summary><p><strong>Cause :</strong> un champ est réécrit par quelqu'un d'autre (HPA sur @@replicas@@, contrôleur qui ajoute une annotation, webhook de mutation) ou le manifeste contient une valeur que l'API normalise. <strong>Correction :</strong> @@argocd app diff@@ pour voir le champ, puis le retirer du manifeste ou l'ignorer avec @@ignoreDifferences@@.</p></details>
<details><summary>Un commit poussé ne se déploie pas</summary><p><strong>Cause :</strong> la synchronisation est manuelle, l'Application suit une autre branche (@@targetRevision@@), ou Argo CD n'a pas encore interrogé le dépôt (3 minutes par défaut). <strong>Correction :</strong> vérifier @@Target@@ et @@Sync Policy@@ dans @@argocd app get@@, forcer avec @@argocd app get --refresh@@, configurer un webhook.</p></details>
<details><summary>« app path does not exist » ou « Repository not found »</summary><p><strong>Cause :</strong> faute dans @@path@@ (relatif à la racine du dépôt, sans @@/@@ initial), dépôt privé non déclaré, mauvaise URL. <strong>Correction :</strong> déclarer le dépôt et ses identifiants (@@argocd repo add@@ avec un jeton en lecture seule, ou un Secret déclaratif), vérifier le chemin dans Git.</p></details>
<details><summary>Supprimer l'Application laisse tourner l'application, ou au contraire supprime tout</summary><p><strong>Cause :</strong> présence ou absence du finalizer @@resources-finalizer.argocd.argoproj.io@@ (et @@argocd app delete@@ supprime en cascade par défaut). <strong>Correction :</strong> décider explicitement, et en production protéger les ressources critiques (annotation @@argocd.argoproj.io/sync-options: Prune=false@@ sur une base de données, par exemple).</p></details>
<details><summary>Deux Applications se battent pour le même objet</summary><p><strong>Cause :</strong> deux Applications (ou Argo CD et un @@helm upgrade@@ manuel) déploient le même objet, ou un chart pose lui-même le label @@app.kubernetes.io/instance@@ avec une autre valeur. <strong>Correction :</strong> un objet, un propriétaire ; en cas de conflit de label, passer au suivi par annotation (@@application.resourceTrackingMethod: annotation@@, le défaut à partir d'Argo CD 3).</p></details>
<details><summary>Des secrets en clair dans le dépôt GitOps</summary><p><strong>Cause :</strong> « tout dans Git » pris au pied de la lettre. <strong>Correction :</strong> Sealed Secrets (chiffré pour le cluster), External Secrets Operator (lu depuis un coffre), ou SOPS ; le dépôt ne contient que des secrets chiffrés ou des références.</p></details>
<details><summary>Le compte admin et l'API exposés tels quels</summary><p><strong>Cause :</strong> installation par défaut gardée en production. <strong>Correction :</strong> changer le mot de passe puis désactiver @@admin@@ au profit du SSO, restreindre les projets (dépôts, destinations, types d'objets autorisés) et les droits RBAC d'Argo CD.</p></details>
<details><summary>prune et selfHeal activés partout dès le premier jour</summary><p><strong>Cause :</strong> confort. Une erreur de chemin peut alors supprimer tout un namespace. <strong>Correction :</strong> commencer en manuel ou sans @@prune@@ le temps de vérifier les diffs, utiliser @@PruneLast=true@@, et relire chaque pull request du dépôt GitOps comme un changement de production.</p></details>
</div>`,
    quiz: [
      { q: "Une erreur de chemin dans une Application avec prune peut-elle supprimer des objets ?", options: ["Non, jamais", "Oui : si le dossier rendu ne contient plus les objets, prune les supprime", "Seulement avec selfHeal", "Seulement dans le namespace argocd"], answer: 1, explain: "Argo CD ne refuse un chemin inexistant qu'à la création ; un dossier vide ou un mauvais dossier est un état voulu valide." },
      { q: "Où ranger le mot de passe de la base dans un flux GitOps ?", options: ["En clair dans le dépôt GitOps", "Chiffré (Sealed Secrets, SOPS) ou dans un coffre lu par External Secrets", "Dans l'Application Argo CD", "Dans les logs de la CI"], answer: 1, explain: "Le dépôt GitOps est lu par beaucoup de monde : jamais de secret en clair." }
    ]
  },
  {
    id: "ac-10", section: "Mini-projet", title: "Mini-projet : la boutique en GitOps", xp: 150, theoryOnly: true,
    theory: R`<p><strong>Objectif.</strong> Déployer la boutique sur ton cluster kind uniquement par Git, avec deux environnements et une chaîne complète de la CI au cluster.</p>
<p><strong>Ce que tu construis :</strong></p>
<ol><li>un dépôt GitOps public sur GitHub (gratuit) : @@charts/boutique@@ (le chart du mini-projet Helm), @@values-staging.yaml@@, @@values-prod.yaml@@, et un dossier @@argocd/@@ ;</li>
<li>une Application racine (<em>App of Apps</em>) appliquée une seule fois à la main ; elle déploie le dossier @@argocd/@@, qui contient @@boutique-staging@@ et @@boutique-prod@@ ;</li>
<li>staging en synchronisation automatique avec @@prune@@ et @@selfHeal@@ ; prod automatique sans @@prune@@ au début ;</li>
<li>dans le dépôt de l'application, un workflow GitHub Actions qui construit l'image, la pousse sur GHCR, puis ouvre une pull request dans le dépôt GitOps qui change le tag de staging ;</li>
<li>une promotion vers la production par une seconde pull request, relue.</li></ol>
<p><strong>Liste de vérification :</strong></p>
~~~bash
kubectl apply -n argocd -f argocd/racine.yaml
argocd app list                                   # racine, boutique-staging, boutique-prod : Synced / Healthy
kubectl -n staging scale deploy boutique-staging-boutique --replicas=7
argocd app get boutique-staging                   # selfHeal : revenu à la valeur de Git
git revert --no-edit HEAD && git push             # retour arrière d'une version de test
argocd app history boutique-prod
~~~
<p><strong>Pour aller plus loin :</strong> un ApplicationSet (générateur de liste ou de dossiers) à la place des deux fichiers ; des <em>sync waves</em> (@@argocd.argoproj.io/sync-wave@@) pour créer la base de données avant l'API ; Argo CD Notifications vers un salon de discussion ; Argo Rollouts pour un déploiement progressif (canary). C'est la pièce centrale du projet fil rouge du parcours DevOps.</p>`,
    practice: { title: "Montrer ton travail", body: R`<p>Dans le README du dépôt GitOps : le schéma de la chaîne (commit, CI, image, pull request GitOps, Argo CD, cluster), une capture de l'interface Argo CD avec l'arbre des ressources, et l'historique d'un retour arrière par @@git revert@@. En entretien, explique pourquoi la CI n'a aucun accès au cluster.</p>` },
    quiz: [
      { q: "Dans le modèle App of Apps, que contient le dossier suivi par l'Application racine ?", options: ["Des manifestes de Pods", "D'autres Applications Argo CD", "Le code de l'application", "Les images Docker"], answer: 1, explain: "Ajouter un environnement revient à ajouter un fichier Application dans ce dossier." },
      { q: "À quoi servent les sync waves ?", options: ["À synchroniser plus vite", "À ordonner l'application des objets (base de données avant l'API, par exemple)", "À limiter les horaires de déploiement", "À chiffrer les secrets"], answer: 1, explain: "L'annotation sync-wave fixe l'ordre ; les sync windows, elles, limitent les horaires." }
    ]
  },
  {
    id: "ac-11", section: "Entretien", title: "Questions d'entretien Argo CD et GitOps", xp: 60, theoryOnly: true,
    theory: R`<p>Le GitOps revient dans la plupart des entretiens DevOps et plateforme qui touchent Kubernetes. Réponds à voix haute avant d'ouvrir chaque réponse.</p>
<div class="qa">
<details><summary>Qu'est-ce que le GitOps, et en quoi est-ce différent d'une CI/CD classique ?</summary><p>L'état voulu est déclaré dans Git, et un agent dans le cluster le tire et le réconcilie en continu. Une CI/CD classique pousse les changements avec des commandes depuis l'extérieur : elle a besoin de droits sur le cluster et ne voit pas la dérive après coup. En GitOps, la CI s'arrête à l'image et à un commit dans le dépôt GitOps ; l'audit, la revue et le retour arrière passent par Git.</p></details>
<details><summary>Que veulent dire Synced, OutOfSync, Healthy, Degraded ?</summary><p>Sync compare le cluster à Git : Synced s'ils correspondent, OutOfSync s'il y a un écart (nouveau commit pas encore appliqué, modification manuelle, objet à élaguer). Health décrit l'état des objets : Healthy, Progressing pendant une mise à jour, Degraded quand des Pods échouent, Missing quand l'objet n'existe pas. Les deux sont indépendants : une version cassée fidèlement déployée est Synced et Degraded.</p></details>
<details><summary>À quoi servent prune et selfHeal, et pourquoi ne sont-ils pas activés par défaut ?</summary><p>prune supprime du cluster ce qui a disparu de Git ; selfHeal annule les modifications manuelles. Ils sont désactivés par défaut parce qu'ils peuvent supprimer ou écraser des choses : on les active une fois le dépôt fiable et les pull requests relues, souvent d'abord en staging.</p></details>
<details><summary>Comment fais-tu un retour arrière avec Argo CD ?</summary><p>De préférence par git revert du commit fautif, qui redéploie l'ancienne version et garde Git et le cluster alignés. argocd app rollback existe pour l'urgence, mais il faut suspendre la synchronisation automatique, et l'Application reste OutOfSync tant que Git n'est pas corrigé.</p></details>
<details><summary>Comment gères-tu plusieurs environnements et plusieurs clusters ?</summary><p>Une Application par environnement (même chart, fichier de valeurs différent, destination différente), générées par un ApplicationSet ou organisées en App of Apps. Les clusters distants sont enregistrés dans Argo CD ; les AppProjects limitent quels dépôts et quelles destinations chaque équipe peut utiliser. La promotion d'une version est une pull request qui change le tag dans le fichier de l'environnement suivant.</p></details>
<details><summary>Et les secrets ?</summary><p>Jamais en clair dans Git : Sealed Secrets (chiffrés avec la clé publique du cluster), SOPS, ou External Secrets Operator qui crée les Secrets à partir d'un coffre (Vault, AWS Secrets Manager). Le dépôt ne contient que du chiffré ou des références.</p></details>
<details><summary>Argo CD vs Flux? (en anglais)</summary><p>Both implement the same GitOps principles and are CNCF graduated projects. Flux is a set of lightweight controllers driven entirely by Kubernetes resources, with no built-in UI. Argo CD adds a rich web UI, a CLI, multi-tenancy through projects and SSO, and visual diffs, which makes it popular for platform teams. I would choose based on the team: Argo CD when developers need visibility, Flux when everything is managed as code by a small platform team.</p></details>
</div>`,
    practice: { title: "S'entraîner", body: R`<p>Choisis trois questions et réponds en deux minutes chacune, à voix haute. Puis dessine de mémoire la chaîne complète du mini-projet et explique où vit chaque secret.</p>` },
    quiz: [
      { q: "Toutes les combien de minutes Argo CD interroge-t-il un dépôt par défaut ?", options: ["Chaque seconde", "3 minutes (ou immédiatement avec un webhook)", "1 heure", "Jamais, il faut synchroniser"], answer: 1, explain: "timeout.reconciliation vaut 180 s par défaut ; un webhook du dépôt accélère la détection." },
      { q: "Quelle ressource génère automatiquement une Application par environnement ou par cluster ?", options: ["AppProject", "ApplicationSet", "ConfigMap", "CronJob"], answer: 1, explain: "Ses générateurs (liste, dossiers Git, clusters…) produisent les Applications." }
    ]
  }
];
