/* Argo CD simulé : petit git du dépôt GitOps, comparaison état voulu / état réel, synchronisation manuelle et
   automatique (prune, selfHeal), Helm, historique et retour arrière, installation et connexion. */
import test from "node:test";
import assert from "node:assert/strict";
import { createShell, evaluate } from "../../public/assets/js/lib/shell/shell.js";
import { diffOps } from "../../public/assets/js/lib/argocd/gitops.js";
import { k8sSetup } from "../../public/content/courses/kubernetes/commun.js";

const IMG = "ghcr.io/eleve/boutique-api";
const URL = "https://github.com/eleve/gitops.git";
const DEP = (v = "1.0", r = 2) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  replicas: ${r}
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
    spec:
      containers:
        - name: api
          image: ${IMG}:${v}
`;
const SVC = "apiVersion: v1\nkind: Service\nmetadata:\n  name: api\nspec:\n  selector:\n    app: api\n  ports:\n    - port: 80\n      targetPort: 8000\n";
const APP = (extra = "") => `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: boutique
  namespace: argocd
spec:
  project: default
  source:
    repoURL: ${URL}
    path: apps/boutique
    targetRevision: HEAD
  destination:
    server: https://kubernetes.default.svc
    namespace: boutique
  syncPolicy:
    syncOptions:
      - CreateNamespace=true
${extra}`;
const AUTO = "    automated:\n      prune: true\n      selfHeal: true\n";

function shell({ apps = [], installed = true, files = {} } = {}) {
  const base = k8sSetup({ files });
  return createShell({ ...base, gitops: { dir: "~/gitops", url: URL, commits: [{ msg: "Boutique 1.0", files: { "apps/boutique/deployment.yaml": DEP(), "apps/boutique/service.yaml": SVC } }] }, ...(installed ? { argocd: { apps } } : {}) });
}
const run = (sh, c) => sh.run(c);
const ok = (sh, checks) => evaluate(sh, checks).every((x) => x.ok);

test("git : add, commit, push, log, status, revert, diff", () => {
  const sh = shell();
  let r = run(sh, "cd ~/gitops && git status");
  assert.match(r.out, /nothing to commit, working tree clean/);
  run(sh, "sed -i 's/1.0/1.1/' apps/boutique/deployment.yaml");
  r = run(sh, "git status -s"); assert.equal(r.out, " M apps/boutique/deployment.yaml\n");
  r = run(sh, "git diff"); assert.match(r.out, /-          image: ghcr.io\/eleve\/boutique-api:1.0\n\+          image: ghcr.io\/eleve\/boutique-api:1.1/);
  r = run(sh, "git commit -m 'rien'"); assert.equal(r.code, 1, "rien n'est indexé");
  r = run(sh, "git add . && git commit -m 'Boutique 1.1'"); assert.match(r.out, /^\[main [0-9a-f]{7}\] Boutique 1.1\n 1 file changed, 1 insertion\(\+\), 1 deletion\(-\)/);
  r = run(sh, "git status"); assert.match(r.out, /ahead of 'origin\/main' by 1 commit/);
  r = run(sh, "git push"); assert.match(r.err, /\.\.[0-9a-f]{7}  main -> main/);
  r = run(sh, "git push"); assert.match(r.err, /Everything up-to-date/);
  r = run(sh, "git revert --no-edit HEAD && git log --oneline"); assert.match(r.out, /Revert "Boutique 1.1"/);
  assert.match(sh.fs.read("/home/eleve/gitops/apps/boutique/deployment.yaml", "eleve"), /:1\.0/);
  assert.ok(ok(sh, { git: { dir: "~/gitops", clean: true, reverted: true } }));
  assert.ok(!ok(sh, { git: { dir: "~/gitops", pushed: true } }), "le revert n'est pas encore poussé");
  r = run(sh, "git switch -c test"); assert.equal(r.code, 1); assert.match(r.err, /seule la branche main/);
  assert.deepEqual(diffOps(["a", "b"], ["a", "c"]), [" a", "-b", "+c"]);
});

test("Application manuelle : OutOfSync, synchronisation, namespace créé, santé", () => {
  const sh = shell({ apps: [APP()] });
  let r = run(sh, "argocd app get boutique");
  assert.match(r.out, /Sync Status:\s+OutOfSync from HEAD \([0-9a-f]{7}\)/);
  assert.match(r.out, /Health Status:\s+Missing/);
  r = run(sh, "argocd app sync boutique");
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Phase:\s+Succeeded/);
  assert.match(r.out, /deployment\.apps\/api created/);
  r = run(sh, "kubectl get applications -n argocd");
  assert.match(r.out, /boutique\s+Synced\s+Healthy/);
  assert.ok(ok(sh, { argocd: { apps: { boutique: { sync: "Synced", health: "Healthy", automated: false, revisionIsHead: true } } }, k8s: { "deploy/api": { namespace: "boutique", ready: 2 } } }));
});

test("sans CreateNamespace, la synchronisation échoue sur un namespace absent", () => {
  const sh = shell({ apps: [APP().replace(/  syncPolicy:\n    syncOptions:\n      - CreateNamespace=true\n/, "")] });
  const r = run(sh, "argocd app sync boutique");
  assert.equal(r.code, 20);
  assert.match(r.out, /namespaces "boutique" not found/);
  assert.match(r.err, /Operation has completed with phase: Failed/);
});

test("synchronisation automatique : un commit poussé est déployé ; diff ; selfHeal ; prune", () => {
  const sh = shell({ apps: [APP(AUTO)] });
  run(sh, "cd ~/gitops && sed -i 's/1.0/1.1/' apps/boutique/deployment.yaml && git commit -am 'Boutique 1.1'");
  let r = run(sh, "kubectl get deploy api -n boutique -o wide");
  assert.match(r.out, /boutique-api:1\.0/, "rien ne change tant que le commit n'est pas poussé");
  run(sh, "git push");
  r = run(sh, "kubectl get deploy api -n boutique -o wide");
  assert.match(r.out, /boutique-api:1\.1/);
  run(sh, "kubectl scale deploy api -n boutique --replicas=5");
  r = run(sh, "kubectl get deploy api -n boutique");
  assert.match(r.out, /2\/2/, "selfHeal remet le nombre de répliques du dépôt");
  run(sh, "git rm apps/boutique/service.yaml && git commit -m 'Retire le Service' && git push");
  r = run(sh, "kubectl get svc -n boutique");
  assert.match(r.err, /No resources found/, "prune supprime le Service retiré du dépôt");
  assert.ok(ok(sh, { argocd: { apps: { boutique: { sync: "Synced", automated: true, prune: true, selfHeal: true, revisionIsHead: true, minHistory: 3 } } } }));
});

test("sans selfHeal ni prune : la dérive et les objets en trop restent visibles", () => {
  const sh = shell({ apps: [APP("    automated: {}\n")] });
  run(sh, "kubectl scale deploy api -n boutique --replicas=5");
  let r = run(sh, "argocd app diff boutique");
  assert.equal(r.code, 1);
  assert.match(r.out, /===== apps\/Deployment boutique\/api ======\n\d+c\d+\n<   replicas: 5\n---\n>   replicas: 2/);
  r = run(sh, "argocd app get boutique");
  assert.match(r.out, /OutOfSync/);
  run(sh, "cd ~/gitops && git rm apps/boutique/service.yaml && git commit -m 'Retire le Service' && git push");
  r = run(sh, "argocd app get boutique");
  assert.match(r.out, /Service\s+boutique\s+api\s+OutOfSync\s+Healthy\s+ignored \(requires pruning\)/);
  r = run(sh, "argocd app sync boutique --prune");
  assert.match(r.out, /pruned/);
});

test("historique et retour arrière : refusé en automatique, possible en manuel", () => {
  const sh = shell({ apps: [APP(AUTO)] });
  run(sh, "cd ~/gitops && sed -i 's/1.0/2.0/' apps/boutique/deployment.yaml && git commit -am 'Boutique 2.0' && git push");
  let r = run(sh, "argocd app history boutique");
  assert.match(r.out, /^ID  DATE\s+REVISION\n0 .*\n1 /);
  r = run(sh, "argocd app get boutique");
  assert.match(r.out, /Health Status:\s+Degraded/, "la 2.0 plante sans PAYMENT_URL");
  r = run(sh, "argocd app rollback boutique 0");
  assert.match(r.err, /rollback cannot be initiated when auto-sync is enabled/);
  run(sh, "argocd app set boutique --sync-policy none");
  r = run(sh, "argocd app rollback boutique 0");
  assert.equal(r.code, 0, r.err);
  r = run(sh, "kubectl get deploy api -n boutique -o wide");
  assert.match(r.out, /boutique-api:1\.0/);
  r = run(sh, "argocd app get boutique");
  assert.match(r.out, /OutOfSync/, "le dépôt dit toujours 2.0 : il faut corriger Git (git revert)");
});

test("Helm : chart du dépôt, fichier de valeurs et paramètres ; erreurs de rendu dans les conditions", () => {
  const CH = "apiVersion: v2\nname: boutique\nversion: 0.1.0\nappVersion: \"1.0\"\n";
  const T = `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: {{ .Release.Name }}-api\nspec:\n  replicas: {{ .Values.replicaCount }}\n  selector:\n    matchLabels:\n      app: {{ .Release.Name }}\n  template:\n    metadata:\n      labels:\n        app: {{ .Release.Name }}\n    spec:\n      containers:\n        - name: api\n          image: "${IMG}:{{ .Values.image.tag | default .Chart.AppVersion }}"\n`;
  const sh = createShell({ ...k8sSetup({}), gitops: { dir: "~/gitops", url: URL, commits: [{ msg: "chart", files: { "charts/boutique/Chart.yaml": CH, "charts/boutique/values.yaml": "replicaCount: 1\nimage:\n  tag: \"\"\n", "charts/boutique/templates/deployment.yaml": T, "charts/boutique/values-prod.yaml": "replicaCount: 3\nimage:\n  tag: \"1.1\"\n" } }] }, argocd: {} });
  let r = run(sh, "argocd app create prod --repo " + URL + " --path charts/boutique --dest-server https://kubernetes.default.svc --dest-namespace prod --values values-prod.yaml --sync-policy automated --sync-option CreateNamespace=true");
  assert.equal(r.code, 0, r.err);
  r = run(sh, "kubectl get deploy prod-api -n prod -o wide");
  assert.match(r.out, /3\/3.*boutique-api:1\.1/);
  run(sh, "argocd app set prod --helm-set replicaCount=4");
  r = run(sh, "argocd app sync prod");
  assert.match(r.out, /prod-api configured/);
  assert.ok(ok(sh, { argocd: { apps: { prod: { valueFiles: ["values-prod.yaml"], destNamespace: "prod", sync: "Synced" } } }, k8s: { "deploy/prod-api": { namespace: "prod", replicas: 4 } } }));
  run(sh, "cd ~/gitops && sed -i 's/nindent/nindnet/; s/{{ .Values.replicaCount }}/{{ .Values.replicaCount | nindnet 2 }}/' charts/boutique/templates/deployment.yaml && git commit -am casse && git push");
  r = run(sh, "argocd app get prod");
  assert.match(r.out, /ComparisonError.*function "nindnet" not defined/);
  r = run(sh, "argocd app create mauvais --repo " + URL + " --path nulle-part --dest-server https://kubernetes.default.svc --dest-namespace x");
  assert.match(r.err, /app path does not exist/);
});

test("installation d'Argo CD, connexion, CRD absente, suppression en cascade", () => {
  const sh = shell({ installed: false, files: { "/home/eleve/k8s/app.yaml": APP(AUTO).replace("metadata:\n  name: boutique\n  namespace: argocd\n", "metadata:\n  name: boutique\n  namespace: argocd\n  finalizers:\n    - resources-finalizer.argocd.argoproj.io\n") } });
  let r = run(sh, "kubectl apply -f app.yaml");
  assert.match(r.err, /no matches for kind "Application" in version "argoproj.io\/v1alpha1"\nensure CRDs are installed first/);
  r = run(sh, "argocd app list"); assert.match(r.err, /server address unspecified/);
  run(sh, "kubectl create namespace argocd");
  r = run(sh, "kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml");
  assert.match(r.out, /deployment\.apps\/argocd-server created/);
  r = run(sh, "kubectl get pods -n argocd"); assert.match(r.out, /argocd-server-\S+\s+1\/1\s+Running/);
  const pw = run(sh, "argocd admin initial-password -n argocd").out.split("\n")[0];
  r = run(sh, "argocd login localhost:8080 --username admin --password mauvais --insecure"); assert.match(r.err, /Invalid username or password/);
  r = run(sh, "argocd login localhost:8080 --username admin --password " + pw + " --insecure"); assert.match(r.out, /logged in successfully/);
  run(sh, "kubectl apply -f app.yaml");
  assert.ok(ok(sh, { argocd: { installed: true, loggedIn: true, apps: { boutique: { sync: "Synced", health: "Healthy", finalizer: true } } } }));
  run(sh, "kubectl delete application boutique -n argocd");
  r = run(sh, "kubectl get deploy -n boutique"); assert.match(r.err, /No resources found/);
  assert.ok(ok(sh, { argocd: { apps: { boutique: null } } }));
});
