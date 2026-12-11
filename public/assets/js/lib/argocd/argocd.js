/* Argo CD simulé (v2.13), branché sur le cluster kind simulé (lib/k8s/) et sur le petit git du terminal
   (gitops.js). Le contrôleur compare l'état voulu (le dépôt Git, rendu tel quel ou avec Helm) à l'état réel :
   Synced / OutOfSync, santé des ressources, synchronisation manuelle ou automatique (prune, selfHeal), historique
   et retour arrière. Il tourne avant chaque commande kubectl, git ou argocd, comme une boucle qui interroge
   le dépôt. Les Applications sont de vrais objets du cluster (namespace argocd) ; leur status est tenu à jour.
   Testé dans tests/unit/argocd.test.mjs. */
import { COMMANDS, EXTRA_CHECKS, SETUP_HOOKS } from "../shell/commands.js";
import { load, loadAll, dump, CORE_SCHEMA } from "../../vendor/js-yaml.mjs";
import { renderChart, mergeValues, parseSet } from "../helm/helm.js";
import { K8sErr, KINDS, GROUP, validate, matches, fq } from "../k8s/cluster.js";
import { podStatus } from "../k8s/kubectl.js";
import { IMAGES } from "../docker/catalog.js";
import { resolveRemote, short, diffOps } from "./gitops.js";

export const VERSION = "v2.13.2+dc43124";
export const IN_CLUSTER = "https://kubernetes.default.svc";
const INSTANCE = "app.kubernetes.io/instance";
const INSTALL_RE = /^https:\/\/raw\.githubusercontent\.com\/argoproj\/argo-cd\/(stable|v[\d.]+)\/manifests\/(install|core-install)\.yaml$/;

KINDS.Application = { plural: "applications", short: ["app", "apps", "application"], api: "argoproj.io/v1alpha1" };
GROUP.Application = "argoproj.io";
const ARGO_IMG = "quay.io/argoproj/argocd:v2.13.2";
if (!IMAGES[ARGO_IMG]) IMAGES[ARGO_IMG] = { os: "debian", pkg: "apt", shell: true, bins: ["sh", "bash", "argocd", "sleep"], size: 486e6, users: ["root", "argocd"], env: {}, cmd: ["sleep", "infinity"], entrypoint: null, exposes: [8080], workdir: "/home/argocd", created: "3 weeks ago", ref: ARGO_IMG };

class ArgoErr extends Error { constructor(msg, code = 20) { super(msg); this.code = code; } }
const fatal = (msg) => new ArgoErr("FATA[0000] " + msg);
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const yaml = (o) => dump(o, { schema: CORE_SCHEMA, sortKeys: true, lineWidth: -1 });

/* ------------------------------------------------------------------ état */
function st(sh) { if (!sh.argo) sh.argo = { installed: false, ns: "argocd", login: false, known: {} }; return sh.argo; }
const when = (cl, dt = 0) => new Date(Date.UTC(2026, 10, 12, 9, 30, 0) + (cl.t + dt) * 1000);
const iso = (d) => d.toISOString().replace(/\.\d+Z$/, "Z");
const utc = (d) => d.toISOString().replace("T", " ").replace(/\.\d+Z$/, " +0000 UTC");
const PASSWORD = "Zq7vR2xK9mWp4Ld";

/** Installe Argo CD dans le namespace donné (manifest officiel install.yaml). */
export function installArgo(sh, ns = "argocd") {
  const cl = sh.k8s; const a = st(sh);
  const out = ["customresourcedefinition.apiextensions.k8s.io/applications.argoproj.io created", "customresourcedefinition.apiextensions.k8s.io/applicationsets.argoproj.io created", "customresourcedefinition.apiextensions.k8s.io/appprojects.argoproj.io created"];
  if (!cl.get("Namespace", ns)) return { out, err: ["serviceaccount", "configmap/argocd-cm", "secret/argocd-secret", "service/argocd-server", "deployment.apps/argocd-server"].map((o) => 'Error from server (NotFound): error when creating "install.yaml": namespaces "' + ns + '" not found').join("\n") };
  const lab = (n) => ({ "app.kubernetes.io/name": n, "app.kubernetes.io/part-of": "argocd" });
  for (const n of ["argocd-application-controller", "argocd-applicationset-controller", "argocd-redis", "argocd-repo-server", "argocd-server"]) {
    cl.put({ apiVersion: "v1", kind: "ServiceAccount", metadata: { name: n, namespace: ns } });
    const img = n === "argocd-redis" ? "redis:7-alpine" : ARGO_IMG;
    cl.put({ apiVersion: "apps/v1", kind: "Deployment", metadata: { name: n, namespace: ns, labels: lab(n) }, spec: { replicas: 1, selector: { matchLabels: { "app.kubernetes.io/name": n } }, template: { metadata: { labels: lab(n) }, spec: { serviceAccountName: n, containers: [{ name: n.replace(/^argocd-/, ""), image: img, ...(n === "argocd-redis" ? { command: ["redis-server"] } : {}) }] } } } });
    if (n !== "argocd-application-controller") cl.put({ apiVersion: "v1", kind: "Service", metadata: { name: n, namespace: ns, labels: lab(n) }, spec: { selector: { "app.kubernetes.io/name": n }, ports: n === "argocd-server" ? [{ name: "http", port: 80, targetPort: 8080 }, { name: "https", port: 443, targetPort: 8080 }] : [{ name: "tcp", port: n === "argocd-redis" ? 6379 : n === "argocd-repo-server" ? 8081 : 7000 }] } });
    out.push("serviceaccount/" + n + " created");
  }
  cl.put({ apiVersion: "v1", kind: "ConfigMap", metadata: { name: "argocd-cm", namespace: ns, labels: lab("argocd-cm") }, data: { "timeout.reconciliation": "180s" } });
  cl.put({ apiVersion: "v1", kind: "Secret", metadata: { name: "argocd-initial-admin-secret", namespace: ns }, data: { password: btoa(PASSWORD) } });
  out.push("configmap/argocd-cm created", "secret/argocd-secret created", "service/argocd-applicationset-controller created", "service/argocd-redis created", "service/argocd-repo-server created", "service/argocd-server created",
    "deployment.apps/argocd-applicationset-controller created", "deployment.apps/argocd-redis created", "deployment.apps/argocd-repo-server created", "deployment.apps/argocd-server created", "statefulset.apps/argocd-application-controller created");
  cl.reconcile(); cl.tick(30); cl.reconcile(); cl.tick(30);
  if (ns === "argocd") { a.installed = true; a.ns = ns; }
  return { out, err: "" };
}

/* ------------------------------------------------------------------ état voulu (le dépôt Git) */
const normPath = (p) => { const s = String(p || ".").replace(/^\.\/?/, "").replace(/\/+$/, ""); return s === "." ? "" : s; };
const genErr = (msg) => "Failed to load target state: failed to generate manifest for source 1 of 1: rpc error: code = Unknown desc = " + msg;
const destNs = (app) => ((app.spec || {}).destination || {}).namespace || "default";

/** Rend la source d'une Application : { commit, docs: [{ doc, source }], error }. */
export function renderSource(sh, app, override = null) {
  const spec = app.spec || {}; const src = override || spec.source || {};
  if (spec.sources) return { error: "Boucle : les Applications à plusieurs sources (spec.sources) ne sont pas simulées ; utilise spec.source." };
  const url = src.repoURL;
  if (!url) return { error: "InvalidSpecError: spec.source.repoURL and spec.source.path either spec.source.chart are required" };
  if (!(sh.gitsrv || {})[url]) return { error: genErr("failed to list refs: authentication required: Repository not found.") };
  const commit = resolveRemote(sh, url, src.targetRevision);
  if (!commit) return { error: genErr("unable to resolve '" + (src.targetRevision || "HEAD") + "' to a commit SHA") };
  const dir = normPath(src.path); const pre = dir ? dir + "/" : "";
  const tree = commit.tree; const files = Object.keys(tree).filter((p) => p.startsWith(pre));
  if (!files.length) return { commit, error: genErr((dir || ".") + ": app path does not exist") };
  const ns = destNs(app); const docs = [];
  if (tree[pre + "Chart.yaml"] !== undefined) {
    const h = src.helm || {};
    try {
      const meta = load(tree[pre + "Chart.yaml"], { schema: CORE_SCHEMA }) || {};
      let values = tree[pre + "values.yaml"] ? load(tree[pre + "values.yaml"], { schema: CORE_SCHEMA }) || {} : {};
      for (const vf of h.valueFiles || []) {
        const p = normPath(pre + vf);
        if (tree[p] === undefined) return { commit, error: genErr("Error: open .../" + p + ": no such file or directory") };
        values = mergeValues(values, load(tree[p], { schema: CORE_SCHEMA }) || {});
      }
      if (h.values) values = mergeValues(values, load(h.values, { schema: CORE_SCHEMA }) || {});
      if (h.valuesObject) values = mergeValues(values, h.valuesObject);
      for (const p of h.parameters || []) values = parseSet(p.name + "=" + p.value, values, !!p.forceString);
      const templates = {};
      for (const p of files) if (p.startsWith(pre + "templates/") && /\.(ya?ml|tpl|txt)$/.test(p)) templates[meta.name + "/templates/" + p.slice(pre.length + 10)] = tree[p];
      const r = renderChart({ meta, values, templates }, values, { name: h.releaseName || app.metadata.name, namespace: ns, isInstall: true });
      for (const m of r.manifests) docs.push({ doc: m.doc, source: m.source });
    } catch (e) {
      if (e instanceof TypeError || e instanceof ReferenceError) throw e;
      return { commit, error: genErr("`helm template . --name-template " + (h.releaseName || app.metadata.name) + " --namespace " + ns + " --include-crds` failed exit status 1: " + String(e.reason || e.message).replace(/^Error: /, "Error: ")) };
    }
  } else if (tree[pre + "kustomization.yaml"] !== undefined) {
    return { commit, error: "Boucle : Kustomize n'est pas simulé ici. Utilise des manifestes simples ou un chart Helm dans ce dossier." };
  } else {
    const recurse = !!(src.directory || {}).recurse;
    for (const p of files.sort()) {
      const rel = p.slice(pre.length);
      if (!/\.(ya?ml|json)$/.test(rel) || (!recurse && rel.includes("/"))) continue;
      try { for (const d of loadAll(tree[p], null, { schema: CORE_SCHEMA })) if (d && typeof d === "object") docs.push({ doc: d, source: rel }); }
      catch (e) { return { commit, error: genErr("Failed to unmarshal \"" + rel + "\": " + (e.reason || e.message)) }; }
    }
  }
  for (const d of docs) {
    const o = d.doc; o.metadata = o.metadata || {};
    if (KINDS[o.kind] && !KINDS[o.kind].cluster) o.metadata.namespace = o.metadata.namespace || ns;
    o.metadata.labels = { ...(o.metadata.labels || {}), [INSTANCE]: app.metadata.name };
  }
  return { commit, docs };
}

/* ------------------------------------------------------------------ comparaison */
function sub(a, b) {
  if (a === undefined || a === null) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sub(x, b[i]));
  if (isMap(a)) return isMap(b) && Object.keys(a).every((k) => sub(a[k], b[k]));
  return b !== undefined && b !== null && String(a) === String(b);
}
function comparable(d) {
  const o = clone(d);
  if (o.kind === "Secret" && o.stringData) { o.data = { ...(o.data || {}), ...Object.fromEntries(Object.entries(o.stringData).map(([k, v]) => [k, btoa(unescape(encodeURIComponent(String(v))))])) }; delete o.stringData; }
  if (o.kind === "Deployment" && o.spec && o.spec.replicas === undefined) o.spec.replicas = 1;
  return o;
}
function sameAs(desired, live) {
  const d = comparable(desired);
  for (const k of Object.keys(d)) {
    if (["apiVersion", "kind", "status"].includes(k)) continue;
    if (k === "metadata") { if (!sub(d.metadata.labels, live.metadata.labels) || !sub(d.metadata.annotations, live.metadata.annotations)) return false; continue; }
    if (!sub(d[k], live[k])) return false;
  }
  return true;
}
const objKey = (o, ns) => o.kind + "/" + (KINDS[o.kind] && KINDS[o.kind].cluster ? "" : o.metadata.namespace || ns) + "/" + o.metadata.name;
/** Objets du cluster suivis par une Application (label app.kubernetes.io/instance, sans les objets enfants). */
function tracked(cl, name) {
  return Object.values(cl.objs).filter((o) => o.kind !== "Application" && o.kind !== "Event" && o.kind !== "Endpoints" && !(o.metadata.ownerReferences || []).length && (o.metadata.labels || {})[INSTANCE] === name && !(o.kind === "Secret" && o.type === "helm.sh/release.v1"));
}
const BAD = ["CrashLoopBackOff", "ImagePullBackOff", "ErrImagePull", "CreateContainerConfigError", "Error", "OOMKilled"];
function health(cl, o) {
  if (!o) return "Missing";
  if (o.kind === "Deployment") {
    const s = o.status || {}; const want = o.spec.replicas ?? 1;
    const pods = cl.list("Pod", o.metadata.namespace).filter((p) => matches(o.spec.selector.matchLabels, p.metadata.labels));
    if (pods.some((p) => BAD.includes(podStatus(cl, p)))) return "Degraded";
    return (s.updatedReplicas || 0) >= want && (s.availableReplicas || 0) >= want && (s.replicas || 0) === want ? "Healthy" : "Progressing";
  }
  if (o.kind === "Pod") { const ps = podStatus(cl, o); return BAD.includes(ps) ? "Degraded" : cl.podReady(o) ? "Healthy" : "Progressing"; }
  if (["Service", "Ingress", "PersistentVolumeClaim", "HorizontalPodAutoscaler", "Namespace"].includes(o.kind)) return "Healthy";
  return "";
}
const ORDER = ["Healthy", "Suspended", "Progressing", "Missing", "Degraded", "Unknown"];

/** Compare l'état voulu et l'état réel : { commit, error, resources, sync, health }. */
export function compare(sh, app, override = null) {
  const cl = sh.k8s; const r = renderSource(sh, app, override); const ns = destNs(app);
  if (r.error && !r.docs) {
    const live = tracked(cl, app.metadata.name);
    return { commit: r.commit, error: r.error, sync: "Unknown", health: live.length ? worst(live.map((o) => health(cl, o))) : "Healthy", resources: live.map((o) => res(o, "Unknown", health(cl, o), o)) };
  }
  const seen = new Set(); const resources = [];
  for (const { doc } of r.docs) {
    const k = objKey(doc, ns); seen.add(k);
    const known = !!KINDS[doc.kind];
    const live = known ? cl.get(doc.kind, doc.metadata.name, doc.metadata.namespace || ns) : null;
    resources.push(res(doc, live && sameAs(doc, live) ? "Synced" : "OutOfSync", known ? health(cl, live) : "Missing", live, doc));
  }
  for (const o of tracked(cl, app.metadata.name)) if (!seen.has(objKey(o, ns))) resources.push({ ...res(o, "OutOfSync", health(cl, o), o), requiresPruning: true });
  const sync = resources.every((x) => x.status === "Synced") ? "Synced" : "OutOfSync";
  return { commit: r.commit, docs: r.docs, sync, health: worst(resources.filter((x) => !x.requiresPruning).map((x) => x.health)), resources };
}
function res(o, status, h, live, desired) { return { group: GROUP[o.kind] || (/\//.test(o.apiVersion || "") ? o.apiVersion.split("/")[0] : ""), version: (o.apiVersion || "v1").split("/").pop(), kind: o.kind, namespace: KINDS[o.kind] && KINDS[o.kind].cluster ? "" : o.metadata.namespace || "", name: o.metadata.name, status, health: h, live: live || null, desired: desired || null }; }
function worst(hs) { const v = hs.filter(Boolean); return v.length ? v.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a), "Healthy") : "Healthy"; }

function writeStatus(sh, app, c) {
  const cl = sh.k8s; const s = app.status = app.status || {};
  s.sync = { status: c.sync, revision: c.commit ? c.commit.id : "", comparedTo: { source: clone(app.spec.source || {}), destination: clone(app.spec.destination || {}) } };
  s.health = { status: c.health };
  s.resources = c.resources.map((x) => ({ group: x.group || undefined, version: x.version, kind: x.kind, namespace: x.namespace || undefined, name: x.name, status: x.status, ...(x.health ? { health: { status: x.health } } : {}), ...(x.requiresPruning ? { requiresPruning: true } : {}) }));
  s.conditions = c.error ? [{ type: /InvalidSpec/.test(c.error) ? "InvalidSpecError" : "ComparisonError", message: c.error, lastTransitionTime: iso(when(cl)) }] : undefined;
  if (!s.conditions) delete s.conditions;
  s.reconciledAt = iso(when(cl));
  s.sourceType = c.docs && c.commit && c.commit.tree[(normPath((app.spec.source || {}).path) ? normPath(app.spec.source.path) + "/" : "") + "Chart.yaml"] !== undefined ? "Helm" : "Directory";
  s.history = s.history || [];
}

/* ------------------------------------------------------------------ synchronisation */
/** Synchronise une Application : applique l'état voulu, supprime les objets en trop si prune. */
export function syncApp(sh, app, { prune = false, automated = false, override = null, dry = false } = {}) {
  const cl = sh.k8s; const ns = destNs(app); const opts = ((app.spec.syncPolicy || {}).syncOptions) || [];
  const c = compare(sh, app, override); const start = when(cl);
  const op = { operation: { sync: { revision: c.commit ? c.commit.id : "", prune, ...(dry ? { dryRun: true } : {}) }, initiatedBy: automated ? { automated: true } : { username: "admin" }, ...(automated ? { retry: {} } : {}) }, startedAt: iso(start), phase: "Running", message: "" };
  const results = [];
  const finish = (phase, message) => {
    cl.tick(2); op.phase = phase; op.message = message; op.finishedAt = iso(when(cl));
    op.syncResult = { revision: c.commit ? c.commit.id : "", source: clone(override || app.spec.source), resources: results };
    if (!dry) { app.status = app.status || {}; app.status.operationState = op; }
    return op;
  };
  if (c.error && !c.docs) return finish("Error", "ComparisonError: " + c.error);
  if (c.error) return finish("Error", c.error);
  if (!cl.get("Namespace", ns)) {
    if (opts.includes("CreateNamespace=true")) { if (!dry) cl.put({ apiVersion: "v1", kind: "Namespace", metadata: { name: ns } }); }
    else if (c.docs.some((d) => KINDS[d.doc.kind] && !KINDS[d.doc.kind].cluster)) {
      for (const d of c.docs) results.push({ ...line(d.doc, ns), status: "SyncFailed", message: 'namespaces "' + ns + '" not found' });
      return finish("Failed", 'one or more objects failed to apply, reason: namespaces "' + ns + '" not found');
    }
  }
  for (const d of c.docs) {
    const errs = validate(d.doc, d.source);
    if (errs.length) {
      const m = errs[0].replace(/^error: /, "").replace(/\nensure CRDs are installed first/, "");
      results.push({ ...line(d.doc, ns), status: "SyncFailed", message: m });
      return finish("Failed", "one or more synchronization tasks are not valid (retried " + (automated ? 5 : 0) + " times).");
    }
  }
  for (const d of c.docs) {
    const doc = clone(d.doc);
    let r;
    try { r = dry ? "configured (dry run)" : cl.put(doc); } catch (e) { if (!(e instanceof K8sErr)) throw e; results.push({ ...line(doc, ns), status: "SyncFailed", message: e.message.replace(/^Error from server \(\w+\): /, "") }); return finish("Failed", "one or more objects failed to apply, reason: " + e.message.replace(/^Error from server \(\w+\): /, "")); }
    results.push({ ...line(doc, ns), status: "Synced", message: fq(doc.kind, doc.metadata.name) + " " + r });
  }
  for (const x of c.resources.filter((y) => y.requiresPruning)) {
    if (prune) { if (!dry) cl.remove(x.live); results.push({ ...line(x.live, ns), status: "Pruned", message: "pruned" }); }
    else results.push({ ...line(x.live, ns), status: "OutOfSync", message: "ignored (requires pruning)" });
  }
  if (!dry) { cl.reconcile(); cl.tick(30); cl.reconcile(); }
  const done = finish("Succeeded", "successfully synced (all tasks run)");
  if (!dry) {
    const h = app.status.history = app.status.history || [];
    h.push({ id: h.length ? h[h.length - 1].id + 1 : 0, revision: c.commit.id, deployedAt: iso(when(cl)), deployStartedAt: iso(start), source: clone(override || app.spec.source) });
    if (h.length > 10) h.shift();
  }
  return done;
}
const line = (o, ns) => ({ group: GROUP[o.kind] || "", kind: o.kind, namespace: KINDS[o.kind] && KINDS[o.kind].cluster ? "" : (o.metadata.namespace || ns), name: o.metadata.name });

/** Une passe du contrôleur : met à jour chaque Application, synchronise celles qui sont automatiques. */
export function argoTick(sh) {
  const a = st(sh); const cl = sh.k8s;
  if (!cl || !a.installed || !cl.get("Namespace", a.ns)) return;
  const apps = cl.list("Application", a.ns);
  // Application supprimée : avec le finalizer, Argo CD supprime aussi ses ressources (suppression en cascade).
  for (const [name, fin] of Object.entries(a.known)) if (!apps.some((x) => x.metadata.name === name)) { if (fin) for (const o of tracked(cl, name)) cl.remove(o); delete a.known[name]; }
  for (const app of apps) {
    a.known[app.metadata.name] = (app.metadata.finalizers || []).includes("resources-finalizer.argocd.argoproj.io");
    let c = compare(sh, app); writeStatus(sh, app, c);
    const auto = (app.spec.syncPolicy || {}).automated;
    if (!auto || c.error) continue;
    const last = (app.status.operationState || {}).syncResult || {};
    const newRev = c.commit && c.commit.id !== last.revision;
    if (newRev || (c.sync === "OutOfSync" && auto.selfHeal)) {
      syncApp(sh, app, { prune: !!auto.prune, automated: true });
      c = compare(sh, app); writeStatus(sh, app, c);
    }
  }
}

/* ------------------------------------------------------------------ CLI argocd */
function tab(rows, gap = 2) {
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i] ?? "").length)));
  return rows.map((r) => r.map((c, i) => (i < r.length - 1 ? String(c ?? "").padEnd(w[i] + gap) : String(c ?? ""))).join("").replace(/\s+$/, "")).join("\n") + "\n";
}
function parseOpts(args) {
  const o = { _: [], helmSet: [], values: [], syncOption: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]; const eq = a.indexOf("="); const name = a.startsWith("--") && eq > 0 ? a.slice(0, eq) : a;
    const val = () => (a.startsWith("--") && eq > 0 ? a.slice(eq + 1) : args[++i]);
    const flag = () => (a.startsWith("--") && eq > 0 ? a.slice(eq + 1) !== "false" : true);
    switch (name) {
      case "--repo": o.repo = val(); break;
      case "--path": o.path = val(); break;
      case "--revision": o.revision = val(); break;
      case "--dest-server": o.server = val(); break;
      case "--dest-name": o.destName = val(); break;
      case "--dest-namespace": o.destNs = val(); break;
      case "--project": o.project = val(); break;
      case "--sync-policy": o.policy = val(); break;
      case "--auto-prune": o.autoPrune = flag(); break;
      case "--self-heal": o.selfHeal = flag(); break;
      case "--sync-option": o.syncOption.push(val()); break;
      case "--helm-set": case "-p": case "--parameter": o.helmSet.push(val()); break;
      case "--values": o.values.push(val()); break;
      case "--release-name": o.releaseName = val(); break;
      case "--upsert": o.upsert = true; break;
      case "--prune": o.prune = true; break;
      case "--dry-run": o.dry = true; break;
      case "--refresh": case "--hard-refresh": o.refresh = true; break;
      case "-y": case "--yes": o.yes = true; break;
      case "--cascade": o.cascade = flag(); break;
      case "-o": case "--output": o.output = val(); break;
      case "-n": case "--namespace": o.n = val(); break;
      case "--username": o.username = val(); break;
      case "--password": o.password = val(); break;
      case "--insecure": case "--grpc-web": case "--plaintext": case "--health": case "--sync": case "--force": case "--async": break;
      case "--core": o.core = true; break;
      case "--timeout": val(); break;
      case "--local": throw fatal("Boucle : --local n'est pas simulé ; pousse tes changements dans le dépôt.");
      default: o._.push(a);
    }
  }
  return o;
}
function mustApp(sh, name) {
  if (!name) throw fatal("rpc error: code = InvalidArgument desc = application name is required");
  const app = sh.k8s.get("Application", String(name).replace(/^argocd\//, ""), st(sh).ns);
  if (!app) throw fatal('rpc error: code = NotFound desc = applications.argoproj.io "' + name.replace(/^argocd\//, "") + '" not found');
  return app;
}
function policyText(app) {
  const auto = (app.spec.syncPolicy || {}).automated;
  if (!auto) return "Manual";
  const extra = [auto.prune ? "Prune" : "", auto.selfHeal ? "Self Heal" : ""].filter(Boolean);
  return "Automated" + (extra.length ? " (" + extra.join(", ") + ")" : "");
}
function summary(sh, app) {
  const s = app.status || {}; const src = app.spec.source || {}; const dst = app.spec.destination || {};
  const rev = (s.sync || {}).revision; const sync = (s.sync || {}).status || "Unknown";
  const target = src.targetRevision || "HEAD";
  const rows = [
    ["Name:", st(sh).ns + "/" + app.metadata.name], ["Project:", app.spec.project || "default"], ["Server:", dst.server || dst.name || ""], ["Namespace:", dst.namespace || ""],
    ["URL:", "https://localhost:8080/applications/" + app.metadata.name], ["Source:", ""], ["- Repo:", src.repoURL || ""], ["  Target:", src.targetRevision || ""], ["  Path:", src.path || ""],
    ...((src.helm || {}).valueFiles || []).length ? [["  Helm Values:", src.helm.valueFiles.join(",")]] : [],
    ["SyncWindow:", "Sync Allowed"], ["Sync Policy:", policyText(app)],
    ["Sync Status:", sync + (sync === "Synced" ? " to " : sync === "OutOfSync" ? " from " : "") + (sync === "Unknown" ? "" : target + (rev ? " (" + short(rev) + ")" : ""))],
    ["Health Status:", (s.health || {}).status || "Unknown"]
  ];
  let out = rows.map(([k, v]) => (k + " ").padEnd(20) + v).join("\n").replace(/ +$/gm, "") + "\n";
  const op = s.operationState;
  if (op) {
    out += "\n" + [["Operation:", "Sync"], ["Sync Revision:", (op.syncResult || {}).revision || ""], ["Phase:", op.phase], ["Start:", op.startedAt.replace("T", " ").replace("Z", " +0000 UTC")], ["Finished:", (op.finishedAt || "").replace("T", " ").replace("Z", " +0000 UTC")], ["Duration:", "2s"], ["Message:", op.message]].map(([k, v]) => (k + " ").padEnd(20) + v).join("\n") + "\n";
  }
  if ((s.conditions || []).length) out += "\n" + tab([["CONDITION", "MESSAGE", "LAST TRANSITION"], ...s.conditions.map((c) => [c.type, c.message, c.lastTransitionTime.replace("T", " ").replace("Z", " +0000 UTC")])]);
  return out;
}
function resourceTable(app, results) {
  const s = app.status || {}; const msg = {};
  for (const r of results || ((s.operationState || {}).syncResult || {}).resources || []) msg[r.kind + "/" + r.namespace + "/" + r.name] = r;
  const rows = (s.resources || []).map((r) => { const m = msg[r.kind + "/" + (r.namespace || "") + "/" + r.name]; return [r.group || "", r.kind, r.namespace || "", r.name, m && m.status === "Pruned" ? "Pruned" : r.status, (r.health || {}).status || "", "", m ? m.message : r.requiresPruning ? "ignored (requires pruning)" : ""]; });
  for (const r of results || []) if (r.status === "Pruned" || r.status === "SyncFailed") if (!rows.some((x) => x[1] === r.kind && x[3] === r.name && x[2] === r.namespace)) rows.push([r.group, r.kind, r.namespace, r.name, r.status, "", "", r.message]);
  return rows.length ? "\n" + tab([["GROUP", "KIND", "NAMESPACE", "NAME", "STATUS", "HEALTH", "HOOK", "MESSAGE"], ...rows]) : "";
}

/** Diff au format de `diff` (comme `argocd app diff`) : 12c12, < réel, > voulu. */
function normalDiff(a, b) {
  const ops = diffOps(a, b); let i = 1, j = 1, k = 0; const out = [];
  const rng = (s, n) => (n <= 1 ? String(s) : s + "," + (s + n - 1));
  while (k < ops.length) {
    if (ops[k][0] === " ") { i++; j++; k++; continue; }
    const del = [], add = [];
    while (k < ops.length && ops[k][0] !== " ") { (ops[k][0] === "-" ? del : add).push(ops[k].slice(1)); k++; }
    if (del.length && add.length) out.push(rng(i, del.length) + "c" + rng(j, add.length), ...del.map((l) => "< " + l), "---", ...add.map((l) => "> " + l));
    else if (del.length) out.push(rng(i, del.length) + "d" + (j - 1), ...del.map((l) => "< " + l));
    else out.push((i - 1) + "a" + rng(j, add.length), ...add.map((l) => "> " + l));
    i += del.length; j += add.length;
  }
  return out.join("\n") + (out.length ? "\n" : "");
}
function project(live, want) {
  if (Array.isArray(want)) return Array.isArray(live) ? live.map((x, i) => (i < want.length ? project(x, want[i]) : x)) : live;
  if (isMap(want)) { if (!isMap(live)) return live; const o = {}; for (const k of Object.keys(want)) if (live[k] !== undefined) o[k] = project(live[k], want[k]); return o; }
  return live;
}
const lines = (o) => (o ? yaml(o).replace(/\n$/, "").split("\n") : []);
function liveView(o) { const x = clone(o); delete x.status; delete x.endpoints; delete x.eps; delete x.notReady; if (x.metadata) { delete x.metadata.uid; delete x.metadata.creationTimestamp; delete x.metadata.generation; } return x; }

function argocd(sh, args, io) {
  const a = st(sh); const cl = sh.k8s;
  const [sub, verb, ...rest] = args;
  if (!sub || sub === "help" || sub === "--help") { io.out("argocd controls a Argo CD server\n\nUsage:\n  argocd [flags]\n  argocd [command]\n\nAvailable Commands:\n  admin       Contains a set of commands useful for Argo CD administrators\n  app         Manage applications\n  cluster     Manage cluster credentials\n  login       Log in to Argo CD\n  proj        Manage projects\n  repo        Manage repository connection parameters\n  version     Print version information\n"); return 0; }
  if (sub === "version") { io.out("argocd: " + VERSION + "\n  BuildDate: 2026-11-04T17:28:41Z\n  GitCommit: dc43124058130db9a747d141d86d7c2f4aac7bf9\n  GoVersion: go1.22.9\n  Platform: linux/amd64\n" + (a.login && a.installed ? "argocd-server: " + VERSION + "\n" : "")); return 0; }
  if (sub === "admin" && verb === "initial-password") {
    const o = parseOpts(rest); const ns = o.n || "argocd";
    const s = cl && cl.get("Secret", "argocd-initial-admin-secret", ns);
    if (!s) throw fatal('failed to get password: secrets "argocd-initial-admin-secret" not found');
    io.out(atob(s.data.password) + "\n\n This password must be only used for first time login. We strongly recommend you update the password using `argocd account update-password`.\n"); return 0;
  }
  if (sub === "login") {
    const o = parseOpts([verb, ...rest].filter((x) => x !== undefined));
    if (o.core) { if (!a.installed) throw fatal("the server could not find the requested resource (get applications.argoproj.io)"); a.login = true; io.out("Context 'kubernetes' updated\n"); return 0; }
    const server = o._[0]; if (!server) throw fatal("Argo CD server address unspecified");
    if (!a.installed) throw fatal('dial tcp 127.0.0.1:' + (server.split(":")[1] || "443") + ": connect: connection refused");
    if ((o.username || "admin") !== "admin" || o.password !== PASSWORD) throw fatal("rpc error: code = Unauthenticated desc = Invalid username or password");
    a.login = true; io.out("'admin:login' logged in successfully\nContext '" + server + "' updated\n"); return 0;
  }
  if (!a.login) throw fatal("Argo CD server address unspecified");
  if (!a.installed || !cl.get("Namespace", a.ns)) throw fatal("rpc error: code = Unavailable desc = connection error: desc = \"transport: Error while dialing: dial tcp 127.0.0.1:8080: connect: connection refused\"");
  if (sub === "cluster" && (verb === "list" || verb === "ls")) { io.out(tab([["SERVER", "NAME", "VERSION", "STATUS", "MESSAGE", "PROJECT"], [IN_CLUSTER, "in-cluster", "1.31", "Successful", "", ""]])); return 0; }
  if (sub === "proj" && (verb === "list" || verb === "ls")) { io.out(tab([["NAME", "DESCRIPTION", "DESTINATIONS", "SOURCES", "CLUSTER-RESOURCE-WHITELIST", "NAMESPACE-RESOURCE-BLACKLIST", "SIGNATURE-KEYS", "ORPHANED-RESOURCES", "DESTINATION-SERVICE-ACCOUNTS"], ["default", "", "*,*", "*", "*/*", "<none>", "<none>", "disabled", "<none>"]])); return 0; }
  if (sub === "repo") {
    a.repos = a.repos || [];
    if (verb === "add") { const url = rest[0]; if (!(sh.gitsrv || {})[url]) throw fatal("rpc error: code = Unknown desc = error testing repository connectivity: authentication required: Repository not found."); if (!a.repos.includes(url)) a.repos.push(url); io.out("Repository '" + url + "' added\n"); return 0; }
    if (verb === "list" || verb === "ls") { io.out(tab([["TYPE", "NAME", "REPO", "INSECURE", "OCI", "LFS", "CREDS", "STATUS", "MESSAGE", "PROJECT"], ...a.repos.map((u) => ["git", "", u, "false", "false", "false", "false", "Successful", "", ""])])); return 0; }
  }
  if (sub !== "app") throw fatal('unknown command "' + sub + '" for "argocd"');
  const o = parseOpts(rest); const name = o._[0];
  switch (verb) {
    case "list": case "ls": {
      const apps = cl.list("Application", a.ns);
      if (o.output === "name") { io.out(apps.map((x) => a.ns + "/" + x.metadata.name).join("\n") + (apps.length ? "\n" : "")); return 0; }
      io.out(tab([["NAME", "CLUSTER", "NAMESPACE", "PROJECT", "STATUS", "HEALTH", "SYNCPOLICY", "CONDITIONS", "REPO", "PATH", "TARGET"], ...apps.map((x) => { const s = x.status || {}; const auto = (x.spec.syncPolicy || {}).automated; return [a.ns + "/" + x.metadata.name, (x.spec.destination || {}).server || (x.spec.destination || {}).name, (x.spec.destination || {}).namespace, x.spec.project || "default", (s.sync || {}).status || "Unknown", (s.health || {}).status || "Unknown", auto ? (auto.prune ? "Auto-Prune" : "Auto") : "Manual", (s.conditions || []).length ? s.conditions.map((c) => c.type).join(",") : "<none>", (x.spec.source || {}).repoURL, (x.spec.source || {}).path, (x.spec.source || {}).targetRevision || ""]; })])); return 0;
    }
    case "create": {
      if (!name) throw fatal("rpc error: code = InvalidArgument desc = application name is required");
      if (!o.repo || o.path === undefined) throw fatal("Boucle : indique au moins --repo et --path (ou applique un fichier Application avec kubectl apply).");
      if (o.server && o.server !== IN_CLUSTER) throw fatal("rpc error: code = InvalidArgument desc = application spec for " + name + " is invalid: InvalidSpecError: there are no clusters with this URL: " + o.server);
      if (o.destName && o.destName !== "in-cluster") throw fatal("rpc error: code = InvalidArgument desc = application spec for " + name + " is invalid: InvalidSpecError: there are no clusters with this name: " + o.destName);
      if (!o.server && !o.destName) throw fatal("rpc error: code = InvalidArgument desc = application spec for " + name + " is invalid: InvalidSpecError: Destination server missing from app spec");
      const app = { apiVersion: "argoproj.io/v1alpha1", kind: "Application", metadata: { name, namespace: a.ns }, spec: { project: o.project || "default", source: { repoURL: o.repo, path: o.path, targetRevision: o.revision || "" }, destination: { ...(o.server ? { server: o.server } : { name: o.destName }), namespace: o.destNs || "" } } };
      applyFlags(app, o);
      const r = renderSource(sh, app);
      if (r.error) throw fatal("rpc error: code = InvalidArgument desc = application spec for " + name + " is invalid: InvalidSpecError: Unable to generate manifests in " + (o.path || ".") + ": " + r.error.replace(/^Failed to load target state: failed to generate manifest for source 1 of 1: /, ""));
      const cur = cl.get("Application", name, a.ns);
      if (cur && JSON.stringify(cur.spec) !== JSON.stringify(app.spec) && !o.upsert) throw fatal("rpc error: code = InvalidArgument desc = existing application spec is different, use upsert flag to force update");
      cl.put(app); io.out("application '" + name + "' " + (cur ? "updated" : "created") + "\n"); return 0;
    }
    case "set": {
      const app = mustApp(sh, name); const spec = clone(app.spec); const tmp = { spec };
      if (o.repo) spec.source.repoURL = o.repo; if (o.path !== undefined) spec.source.path = o.path; if (o.revision !== undefined) spec.source.targetRevision = o.revision; if (o.destNs) spec.destination.namespace = o.destNs;
      applyFlags(tmp, o);
      cl.put({ ...app, spec: tmp.spec }); return 0;
    }
    case "get": {
      const app = mustApp(sh, name);
      if (o.output === "yaml" || o.output === "json") { const x = clone(app); io.out(o.output === "json" ? JSON.stringify(x, null, 2) + "\n" : yaml(x)); return 0; }
      io.out(summary(sh, app) + resourceTable(app)); return 0;
    }
    case "sync": {
      const app = mustApp(sh, name);
      const r = syncApp(sh, app, { prune: !!o.prune, dry: !!o.dry, override: o.revision ? { ...app.spec.source, targetRevision: o.revision } : null });
      const results = r.syncResult.resources;
      if (!o.dry) { const c = compare(sh, app); writeStatus(sh, app, c); }
      const shown = o.dry ? { ...app, status: { ...app.status, operationState: r } } : app;
      io.out(summary(sh, shown) + resourceTable(shown, results));
      if (r.phase !== "Succeeded") { io.err("FATA[0002] Operation has completed with phase: " + r.phase + "\n"); return 20; }
      return 0;
    }
    case "wait": { const app = mustApp(sh, name); argoTick(sh); io.out(summary(sh, app) + resourceTable(app)); return 0; }
    case "diff": {
      const app = mustApp(sh, name); const c = compare(sh, app);
      if (c.error) throw fatal(c.error);
      let out = "";
      for (const x of c.resources) {
        if (x.status === "Synced") continue;
        const head = "\n===== " + (x.group || "") + "/" + x.kind + " " + (x.namespace || "") + "/" + x.name + " ======\n";
        const want = x.desired ? comparable(x.desired) : null;
        const liveL = x.live ? lines(want ? project(liveView(x.live), want) : liveView(x.live)) : [];
        out += head + normalDiff(liveL, lines(want));
      }
      io.out(out.replace(/^\n/, "")); return out ? 1 : 0;
    }
    case "manifests": {
      const app = mustApp(sh, name);
      if (o.source === "live") { io.out(tracked(cl, app.metadata.name).map((x) => "---\n" + yaml(liveView(x))).join("")); return 0; }
      const r = renderSource(sh, app); if (r.error) throw fatal(r.error);
      io.out(r.docs.map((d) => "---\n" + yaml(d.doc)).join("")); return 0;
    }
    case "history": {
      const app = mustApp(sh, name); const h = (app.status || {}).history || [];
      io.out(tab([["ID", "DATE", "REVISION"], ...h.map((x) => [String(x.id), x.deployedAt.replace("T", " ").replace("Z", " +0000 UTC"), (x.source.targetRevision || "HEAD") + " (" + short(x.revision) + ")"])])); return 0;
    }
    case "rollback": {
      const app = mustApp(sh, name);
      if ((app.spec.syncPolicy || {}).automated) throw fatal("rpc error: code = FailedPrecondition desc = rollback cannot be initiated when auto-sync is enabled");
      const h = (app.status || {}).history || [];
      const id = o._[1] !== undefined ? +o._[1] : h.length >= 2 ? h[h.length - 2].id : null;
      const target = h.find((x) => x.id === id);
      if (!target) throw fatal("rpc error: code = InvalidArgument desc = application " + app.metadata.name + " does not have deployment with id " + (id ?? 0));
      const r = syncApp(sh, app, { prune: !!o.prune, override: { ...target.source, targetRevision: target.revision } });
      const c = compare(sh, app); writeStatus(sh, app, c);
      io.out(summary(sh, app) + resourceTable(app, r.syncResult.resources));
      return r.phase === "Succeeded" ? 0 : 20;
    }
    case "delete": case "rm": {
      const app = mustApp(sh, name);
      if (!o.yes) { io.out("Are you sure you want to delete '" + app.metadata.name + "' and all its resources? [y/n] \n"); io.err("(Boucle : la saisie interactive n'est pas simulée ; ajoute -y pour confirmer.)\n"); return 1; }
      if (o.cascade !== false) for (const x of tracked(cl, app.metadata.name)) cl.remove(x);
      cl.remove(app); delete a.known[app.metadata.name]; cl.reconcile();
      io.out("application '" + app.metadata.name + "' deleted\n"); return 0;
    }
    case "resources": { const app = mustApp(sh, name); io.out(tab([["GROUP", "KIND", "NAMESPACE", "NAME", "ORPHANED"], ...((app.status || {}).resources || []).map((r) => [r.group || "", r.kind, r.namespace || "", r.name, "No"])])); return 0; }
    default: throw fatal('unknown command "' + verb + '" for "argocd app"');
  }
}
function applyFlags(app, o) {
  const spec = app.spec;
  if (o.helmSet.length || o.values.length || o.releaseName) {
    const h = spec.source.helm = spec.source.helm || {};
    if (o.values.length) h.valueFiles = [...new Set([...(h.valueFiles || []), ...o.values])];
    if (o.releaseName) h.releaseName = o.releaseName;
    for (const s of o.helmSet) { const i = s.indexOf("="); const p = { name: s.slice(0, i), value: s.slice(i + 1) }; h.parameters = (h.parameters || []).filter((x) => x.name !== p.name).concat([p]); }
  }
  if (o.policy !== undefined || o.autoPrune !== undefined || o.selfHeal !== undefined || o.syncOption.length) {
    const sp = spec.syncPolicy = spec.syncPolicy || {};
    if (o.policy === "none" || o.policy === "manual") delete sp.automated;
    else if (o.policy === "automated" || o.policy === "auto" || o.policy === "automatic") sp.automated = sp.automated || {};
    else if (o.policy !== undefined) throw fatal("Invalid sync policy: " + o.policy);
    if ((o.autoPrune !== undefined || o.selfHeal !== undefined) && !sp.automated) throw fatal("Cannot set --auto-prune or --self-heal: application not configured with automatic sync");
    if (o.autoPrune !== undefined) sp.automated.prune = o.autoPrune;
    if (o.selfHeal !== undefined) sp.automated.selfHeal = o.selfHeal;
    if (o.syncOption.length) sp.syncOptions = [...new Set([...(sp.syncOptions || []), ...o.syncOption])];
    if (!Object.keys(sp).length) delete spec.syncPolicy;
  }
}

COMMANDS.argocd = (sh, args, io) => {
  try {
    if (sh.k8s) { sh.k8s.tick(5); sh.k8s.reconcile(); }
    argoTick(sh);
    const code = argocd(sh, args, io);
    if (sh.k8s && !["sync", "rollback"].includes(args[1])) argoTick(sh);
    return code;
  } catch (e) {
    if (e instanceof ArgoErr || e instanceof K8sErr) { io.err(e.message.replace(/\n?$/, "\n")); return e.code || 20; }
    throw e;
  }
};

/* kubectl et git : le contrôleur passe avant chaque commande (il interroge le dépôt et surveille le cluster). */
const kubectl0 = COMMANDS.kubectl;
COMMANDS.kubectl = COMMANDS.k = (sh, args, io) => {
  if (sh.k8s) argoTick(sh);
  const fi = args.findIndex((x) => x === "-f" || x === "--filename");
  if (sh.k8s && args[0] === "apply" && fi >= 0) {
    const f = args[fi + 1] || "";
    if (INSTALL_RE.test(f)) {
      const ni = args.findIndex((x) => x === "-n" || x === "--namespace"); const ns = ni >= 0 ? args[ni + 1] : sh.k8s.ns;
      const r = installArgo(sh, ns); io.out(r.out.join("\n") + "\n"); if (r.err) { io.err(r.err + "\n"); return 1; } return 0;
    }
    if (/^https?:\/\//.test(f)) { io.err("Boucle : seul le manifeste d'installation d'Argo CD est téléchargeable ici (" + f + ").\n"); return 1; }
    if (!st(sh).installed) {
      try {
        const p = sh.abs(f); const node = sh.fs.stat(p, sh.user);
        const texts = node.t === "d" ? Object.keys(node.children).filter((n) => /\.ya?ml$/.test(n)).map((n) => sh.fs.read(p + "/" + n, sh.user)) : [sh.fs.read(p, sh.user)];
        for (const t of texts) { const m = /^kind:\s*Application\s*$/m.exec(t); if (m) { const nm = (/^\s+name:\s*(\S+)/m.exec(t) || [])[1] || ""; io.err('error: resource mapping not found for name: "' + nm + '" namespace: "argocd" from "' + f + '": no matches for kind "Application" in version "argoproj.io/v1alpha1"\nensure CRDs are installed first\n'); return 1; } }
      } catch { /* kubectl affichera l'erreur de fichier */ }
    }
  }
  return kubectl0(sh, args, io);
};
const git0 = COMMANDS.git;
COMMANDS.git = (sh, args, io) => { if (sh.k8s) argoTick(sh); return git0(sh, args, io); };

/* ----- mise en place : setup.argocd = { installed, login, apps: [YAML d'Application] } ----- */
const argoHook = () => {};
argoHook.after = (sh, setup) => {
  const s = setup.argocd; if (!s || !sh.k8s) return;
  if (s.installed !== false) { if (!sh.k8s.get("Namespace", "argocd")) sh.k8s.put({ apiVersion: "v1", kind: "Namespace", metadata: { name: "argocd" } }); installArgo(sh, "argocd"); }
  st(sh).login = s.login !== false && s.installed !== false;
  for (const text of [].concat(s.apps || [])) for (const d of sh.k8s.parse(text, "application.yaml")) { d.metadata.namespace = d.metadata.namespace || "argocd"; sh.k8s.put(d); }
  argoTick(sh); sh.k8s.tick(30); sh.k8s.reconcile(); argoTick(sh);
  if (s.drift) sh.run(s.drift, { record: false });
};
SETUP_HOOKS.push(argoHook);

/* ----- critères : { installed, loggedIn, apps: { nom: { sync, health, automated, prune, selfHeal, revisionIsHead,
   minHistory, path, destNamespace, valueFiles, params, createNamespace, exists } } } ----- */
EXTRA_CHECKS.argocd = (sh, v, push) => {
  const a = st(sh); const cl = sh.k8s; argoTick(sh);
  if (v.installed) push(a.installed && !!cl.get("Deployment", "argocd-server", "argocd"), "Argo CD est installé dans le namespace argocd");
  if (v.loggedIn) push(a.login, "La CLI argocd est connectée au serveur");
  for (const [name, spec] of Object.entries(v.apps || {})) {
    const app = cl.get("Application", name, "argocd");
    if (spec === null) { push(!app, "L'Application " + name + " n'existe plus"); continue; }
    push(!!app, "L'Application " + name + " existe (namespace argocd)"); if (!app) continue;
    const s = app.status || {}; const auto = (app.spec.syncPolicy || {}).automated; const src = app.spec.source || {};
    if (spec.sync) push((s.sync || {}).status === spec.sync, "Son état de synchronisation est « " + spec.sync + " »");
    if (spec.health) push((s.health || {}).status === spec.health, "Sa santé est « " + spec.health + " »");
    if (spec.automated !== undefined) push(!!auto === spec.automated, spec.automated ? "Sa synchronisation est automatique" : "Sa synchronisation est manuelle");
    if (spec.prune !== undefined) push(!!(auto && auto.prune) === spec.prune, spec.prune ? "Elle supprime les objets retirés du dépôt (prune)" : "Elle ne supprime pas les objets automatiquement");
    if (spec.selfHeal !== undefined) push(!!(auto && auto.selfHeal) === spec.selfHeal, spec.selfHeal ? "Elle corrige les modifications manuelles (selfHeal)" : "Elle ne corrige pas les modifications manuelles");
    if (spec.path !== undefined) push(normPath(src.path) === normPath(spec.path), "Elle lit le dossier " + spec.path + " du dépôt");
    if (spec.destNamespace) push((app.spec.destination || {}).namespace === spec.destNamespace, "Elle déploie dans le namespace " + spec.destNamespace);
    if (spec.createNamespace) push((((app.spec.syncPolicy || {}).syncOptions) || []).includes("CreateNamespace=true"), "Elle crée le namespace si besoin (CreateNamespace=true)");
    if (spec.valueFiles) push(JSON.stringify((src.helm || {}).valueFiles || []) === JSON.stringify(spec.valueFiles), "Elle utilise les fichiers de valeurs " + spec.valueFiles.join(", "));
    if (spec.revisionIsHead) { const head = resolveRemote(sh, src.repoURL, "HEAD"); push(!!head && ((s.operationState || {}).syncResult || {}).revision === head.id && (s.operationState || {}).phase === "Succeeded", "La dernière synchronisation a déployé le dernier commit du dépôt"); }
    if (spec.minHistory) push((s.history || []).length >= spec.minHistory, "Son historique compte au moins " + spec.minHistory + " déploiements");
    if (spec.finalizer) push((app.metadata.finalizers || []).includes("resources-finalizer.argocd.argoproj.io"), "Elle supprime ses ressources quand on la supprime (finalizer)");
  }
};
