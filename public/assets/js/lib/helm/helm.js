/* helm dans le terminal simulé, branché sur le cluster kind simulé (lib/k8s/) : create, lint, template, install,
   upgrade (--install), list, history, status, get values|manifest, rollback, uninstall, version.
   Les releases sont gardées comme le fait Helm 3 : un Secret sh.helm.release.v1.<nom>.v<révision> par révision,
   dans le namespace de la release. Messages au format de Helm 3.16. Testé dans tests/unit/helm.test.mjs. */
import { COMMANDS, EXTRA_CHECKS } from "../shell/commands.js";
import { load, loadAll, dump, CORE_SCHEMA } from "../../vendor/js-yaml.mjs";
import { renderAll, TplErr } from "./template.js";
import { K8sErr, KINDS, validate } from "../k8s/cluster.js";

export const VERSION = "v3.16.3";
class HelmErr extends Error { constructor(msg, code = 1) { super(msg); this.code = code; } }
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));

/** Fusion profonde : b l'emporte ; les listes sont remplacées, comme dans Helm. */
export function mergeValues(a, b) {
  const out = isMap(a) ? clone(a) : {};
  for (const [k, v] of Object.entries(b || {})) out[k] = isMap(v) && isMap(out[k]) ? mergeValues(out[k], v) : clone(v);
  return out;
}
/** --set a.b=c,d=1 : types déduits comme Helm (nombres, booléens, null). */
export function parseSet(expr, values = {}, asString = false) {
  const out = clone(values) || {};
  for (const part of String(expr).split(/,(?![^{[]*[}\]])/)) {
    const i = part.indexOf("="); if (i < 1) throw new HelmErr("Error: failed parsing --set data: key \"" + part + "\" has no value");
    const path = part.slice(0, i).split("."); let raw = part.slice(i + 1), v = raw;
    if (!asString) { if (/^-?\d+$/.test(raw)) v = +raw; else if (raw === "true" || raw === "false") v = raw === "true"; else if (raw === "null") v = null; }
    let cur = out; for (const k of path.slice(0, -1)) { if (!isMap(cur[k])) cur[k] = {}; cur = cur[k]; }
    cur[path[path.length - 1]] = v;
  }
  return out;
}

/* ------------------------------------------------------------------ lecture d'un chart */
export function loadChart(sh, path) {
  const dir = sh.abs(path).replace(/\/$/, "");
  const rd = (p) => sh.fs.read(p, sh.user);
  let meta;
  try { meta = load(rd(dir + "/Chart.yaml"), { schema: CORE_SCHEMA }); }
  catch (e) {
    if (e.code === "ENOENT" || /ENOENT|not found|No such/i.test(e.message || "")) throw new HelmErr("Error: path \"" + path + "\" not found");
    throw new HelmErr("Error: Chart.yaml file is missing" + (e.reason ? ": " + e.reason : ""));
  }
  if (!isMap(meta) || !meta.name) throw new HelmErr("Error: validation: chart.metadata.name is required");
  if (!meta.version) throw new HelmErr("Error: validation: chart.metadata.version is required");
  let values = {};
  try { values = load(rd(dir + "/values.yaml"), { schema: CORE_SCHEMA }) || {}; } catch (e) { if (e.reason) throw new HelmErr("Error: cannot load values.yaml: error converting YAML to JSON: yaml: " + e.reason); }
  const templates = {};
  let node; try { node = sh.fs.stat(dir + "/templates", sh.user); } catch { node = null; }
  if (node && node.t === "d") {
    const walk = (d, rel) => { for (const n of Object.keys(sh.fs.stat(d, sh.user).children).sort()) { const p = d + "/" + n; const st = sh.fs.stat(p, sh.user); if (st.t === "d") walk(p, rel + n + "/"); else if (/\.(ya?ml|tpl|txt)$/.test(n)) templates[meta.name + "/templates/" + rel + n] = rd(p); } };
    walk(dir + "/templates", "");
  }
  return { dir, meta, values, templates };
}

/** Rend un chart : { manifests: [{ source, text, docs }], notes }. */
export function renderChart(chart, values, release) {
  const ctx = {
    Values: values,
    Release: { Name: release.name, Namespace: release.namespace, Revision: release.revision || 1, IsInstall: !!release.isInstall, IsUpgrade: !release.isInstall, Service: "Helm" },
    Chart: { Name: chart.meta.name, Version: String(chart.meta.version), AppVersion: chart.meta.appVersion != null ? String(chart.meta.appVersion) : "", Description: chart.meta.description || "" },
    Capabilities: { KubeVersion: { Version: "v1.31.2", Major: "1", Minor: "31" }, APIVersions: [] },
    Template: { BasePath: chart.meta.name + "/templates" }
  };
  let out;
  try { out = renderAll(chart.templates, ctx); } catch (e) { if (e instanceof TplErr) throw new HelmErr(e.message); throw e; }
  const manifests = []; let notes = "";
  for (const [source, text] of Object.entries(out)) {
    if (source.endsWith("NOTES.txt")) { notes = text.trim(); continue; }
    for (const part of text.split(/^---\s*$/m)) {
      if (!part.trim() || !part.replace(/#.*$/gm, "").trim()) continue;
      let docs;
      try { docs = loadAll(part, null, { schema: CORE_SCHEMA }).filter((d) => d != null); }
      catch (e) { throw new HelmErr("YAML parse error on " + source + ": error converting YAML to JSON: yaml: line " + ((e.mark && e.mark.line + 1) || "?") + ": " + (e.reason || e.message)); }
      for (const d of docs) manifests.push({ source, text: part.replace(/^\n+/, "").replace(/\s+$/, "") + "\n", doc: d });
    }
  }
  return { manifests, notes };
}
const manifestText = (ms) => ms.map((m) => "---\n# Source: " + m.source + "\n" + m.text).join("");

/* ------------------------------------------------------------------ stockage des releases */
function store(sh) { sh.helm = sh.helm || { releases: {}, clock: 0 }; return sh.helm; }
const relKey = (ns, name) => ns + "/" + name;
function stamp(sh) { const h = store(sh); h.clock += 37; const d = new Date(Date.UTC(2026, 10, 12, 9, 30, 0) + h.clock * 1000); return d.toISOString().replace("T", " ").replace(/\.\d+Z$/, "") + ".483915 +0000 UTC"; }

function saveSecret(cl, rel, rev) {
  const body = btoa(unescape(encodeURIComponent(JSON.stringify({ name: rel.name, version: rev.revision, status: rev.status }))));
  cl.put({ apiVersion: "v1", kind: "Secret", type: "helm.sh/release.v1", metadata: { name: "sh.helm.release.v1." + rel.name + ".v" + rev.revision, namespace: rel.namespace, labels: { owner: "helm", name: rel.name, status: rev.status, version: String(rev.revision) } }, data: { release: body } });
}

/** Applique les objets d'une révision et supprime ceux de la révision précédente qui ont disparu. */
function applyRelease(sh, rel, manifests, previous) {
  const cl = sh.k8s;
  const ns = rel.namespace;
  const errs = [];
  for (const m of manifests) { const e = validate(m.doc, m.source); if (e.length) errs.push(e[0].replace(/^error: /, "")); }
  if (errs.length) throw new HelmErr("unable to build kubernetes objects from release manifest: " + errs[0]);
  for (const m of manifests) {
    const d = m.doc; const kns = KINDS[d.kind].cluster ? undefined : d.metadata.namespace || ns;
    const cur = cl.get(d.kind, d.metadata.name, kns);
    const owner = cur && ((cur.metadata.annotations || {})["meta.helm.sh/release-name"]);
    if (cur && owner !== rel.name) {
      throw new HelmErr("Unable to continue with install: " + d.kind + ' "' + d.metadata.name + '" in namespace "' + (kns || "") + '" exists and cannot be imported into the current release: invalid ownership metadata; label validation error: missing key "app.kubernetes.io/managed-by": must be set to "Helm"; annotation validation error: missing key "meta.helm.sh/release-name": must be set to "' + rel.name + '"; annotation validation error: missing key "meta.helm.sh/release-namespace": must be set to "' + ns + '"');
    }
  }
  for (const m of manifests) {
    const d = clone(m.doc);
    d.metadata = d.metadata || {};
    if (!KINDS[d.kind].cluster) d.metadata.namespace = d.metadata.namespace || ns;
    d.metadata.labels = { ...(d.metadata.labels || {}), "app.kubernetes.io/managed-by": "Helm" };
    d.metadata.annotations = { ...(d.metadata.annotations || {}), "meta.helm.sh/release-name": rel.name, "meta.helm.sh/release-namespace": ns };
    cl.put(d);
  }
  if (previous) {
    const keep = new Set(manifests.map((m) => m.doc.kind + "/" + (m.doc.metadata.namespace || ns) + "/" + m.doc.metadata.name));
    for (const m of previous) { const k = m.doc.kind + "/" + (m.doc.metadata.namespace || ns) + "/" + m.doc.metadata.name; if (!keep.has(k)) { const o = cl.get(m.doc.kind, m.doc.metadata.name, m.doc.metadata.namespace || ns); if (o) cl.remove(o); } }
  }
  cl.reconcile(); cl.tick(30); cl.reconcile();
}

function statusText(rel, rev, showNotes = true) {
  return "NAME: " + rel.name + "\nLAST DEPLOYED: " + rev.updatedHuman + "\nNAMESPACE: " + rel.namespace + "\nSTATUS: " + rev.status + "\nREVISION: " + rev.revision + "\nTEST SUITE: None\n" + (showNotes && rev.notes ? "NOTES:\n" + rev.notes + "\n" : "");
}
const human = (stampStr) => { const d = new Date(stampStr.slice(0, 19).replace(" ", "T") + "Z"); return d.toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+) GMT$/, "$1 $3 $2 $5 $4"); };

/* ------------------------------------------------------------------ options */
function parseOpts(args) {
  const o = { _: [], set: [], setString: [], values: [], n: null };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const take = () => { const eq = a.indexOf("="); return eq > 0 && a.startsWith("--") ? a.slice(eq + 1) : args[++i]; };
    if (a === "-n" || a === "--namespace" || a.startsWith("--namespace=")) o.n = take();
    else if (a === "--set" || a.startsWith("--set=")) o.set.push(take());
    else if (a === "--set-string" || a.startsWith("--set-string=")) o.setString.push(take());
    else if (a === "-f" || a === "--values" || a.startsWith("--values=")) o.values.push(take());
    else if (a === "--install" || a === "-i") o.install = true;
    else if (a === "--create-namespace") o.createNs = true;
    else if (a === "--dry-run" || a.startsWith("--dry-run=")) o.dry = true;
    else if (a === "-A" || a === "--all-namespaces") o.all = true;
    else if (a === "--all" || a === "-a") o.allValues = true;
    else if (a === "--reuse-values") o.reuse = true;
    else if (a === "--reset-values") o.reset = true;
    else if (["--wait", "--atomic", "--debug", "--force", "--cleanup-on-fail"].includes(a)) o[a.slice(2)] = true;
    else if (["--timeout", "--version", "--description", "--max", "-o", "--output", "--revision"].includes(a)) o[a.replace(/^-+/, "")] = args[++i];
    else o._.push(a);
  }
  return o;
}
function computeValues(sh, chart, o, base = null) {
  let v = mergeValues(chart.values, base || {});
  let user = clone(base) || {};
  for (const f of o.values) {
    let txt; try { txt = sh.fs.read(sh.abs(f), sh.user); } catch { throw new HelmErr("Error: open " + f + ": no such file or directory"); }
    let y; try { y = load(txt, { schema: CORE_SCHEMA }) || {}; } catch (e) { throw new HelmErr("Error: failed to parse " + f + ": error converting YAML to JSON: yaml: " + (e.reason || e.message)); }
    v = mergeValues(v, y); user = mergeValues(user, y);
  }
  for (const s of o.set) { v = parseSet(s, v); user = parseSet(s, user); }
  for (const s of o.setString) { v = parseSet(s, v, true); user = parseSet(s, user, true); }
  return { values: v, user };
}
const validName = (n) => /^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/.test(n) && n.length <= 53;

/* ------------------------------------------------------------------ sous-commandes */
function install(sh, o, io, upgrade) {
  const cl = sh.k8s; const h = store(sh);
  const [name, chartPath] = o._;
  const verb = upgrade ? "UPGRADE" : "INSTALLATION";
  if (!name || !chartPath) throw new HelmErr("Error: \"helm " + (upgrade ? "upgrade" : "install") + "\" requires 2 arguments\n\nUsage:  helm " + (upgrade ? "upgrade [RELEASE] [CHART]" : "install [NAME] [CHART]") + " [flags]");
  if (!validName(name)) throw new HelmErr("Error: " + verb + " FAILED: release name \"" + name + "\": invalid release name, must match regex ^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$ and the length must not be longer than 53");
  if (/^[\w-]+\/[\w-]+$/.test(chartPath) && !sh.fs.exists(sh.abs(chartPath))) throw new HelmErr("Error: " + verb + " FAILED: Boucle ne télécharge pas de charts depuis un dépôt (" + chartPath + ") : utilise un chart local, par exemple ./api");
  const ns = o.n || cl.ns;
  const key = relKey(ns, name); let rel = h.releases[key];
  const deployed = rel && rel.revisions.find((r) => r.status === "deployed");
  if (upgrade && !deployed && !o.install) throw new HelmErr('Error: UPGRADE FAILED: "' + name + '" has no deployed releases');
  if (!upgrade && deployed) throw new HelmErr("Error: INSTALLATION FAILED: cannot re-use a name that is still in use");
  if (!cl.get("Namespace", ns)) { if (o.createNs) cl.put({ apiVersion: "v1", kind: "Namespace", metadata: { name: ns } }); else throw new HelmErr("Error: " + verb + " FAILED: create: failed to create: namespaces \"" + ns + "\" not found"); }
  const chart = loadChart(sh, chartPath);
  const { values, user } = computeValues(sh, chart, o, o.reuse && deployed ? deployed.user : null);
  const isInstall = !deployed;
  const revision = rel ? Math.max(...rel.revisions.map((r) => r.revision)) + 1 : 1;
  let rendered;
  try { rendered = renderChart(chart, values, { name, namespace: ns, revision, isInstall }); }
  catch (e) { if (e instanceof HelmErr) throw new HelmErr("Error: " + verb + " FAILED: " + e.message.replace(/^Error: /, "")); throw e; }
  const at = stamp(sh);
  const rev = { revision, status: "deployed", chart: chart.meta.name + "-" + chart.meta.version, appVersion: chart.meta.appVersion != null ? String(chart.meta.appVersion) : "", updated: at, updatedHuman: human(at), description: isInstall ? "Install complete" : "Upgrade complete", values, user, manifests: rendered.manifests, notes: rendered.notes };
  if (o.dry) { io.out(statusText({ name, namespace: ns }, { ...rev, status: isInstall ? "pending-install" : "pending-upgrade" }, false) + "HOOKS:\nMANIFEST:\n" + manifestText(rendered.manifests) + (rendered.notes ? "\nNOTES:\n" + rendered.notes + "\n" : "")); return 0; }
  try { applyRelease(sh, { name, namespace: ns }, rendered.manifests, deployed ? deployed.manifests : null); }
  catch (e) {
    if (!(e instanceof HelmErr) && !(e instanceof K8sErr)) throw e;
    if (!rel) rel = h.releases[key] = { name, namespace: ns, revisions: [] };
    rel.revisions.push({ ...rev, status: "failed", description: (isInstall ? "Release \"" + name + "\" failed: " : "Upgrade \"" + name + "\" failed: ") + e.message });
    saveSecret(cl, rel, rel.revisions[rel.revisions.length - 1]);
    throw new HelmErr("Error: " + verb + " FAILED: " + e.message.replace(/^Error( from server)?: /, ""));
  }
  if (!rel) rel = h.releases[key] = { name, namespace: ns, revisions: [] };
  if (deployed) { deployed.status = "superseded"; saveSecret(cl, rel, deployed); }
  rel.revisions.push(rev); saveSecret(cl, rel, rev);
  if (upgrade && isInstall) io.out('Release "' + name + '" does not exist. Installing it now.\n');
  else if (upgrade) io.out('Release "' + name + '" has been upgraded. Happy Helming!\n');
  io.out(statusText(rel, rev));
  return 0;
}

function find(sh, o, name) {
  const h = store(sh); const ns = o.n || sh.k8s.ns;
  const rel = h.releases[relKey(ns, name)];
  if (!rel || !rel.revisions.length) throw new HelmErr("Error: release: not found");
  return rel;
}

function helm(sh, args, io) {
  const cl = sh.k8s;
  const sub = args[0]; const o = parseOpts(args.slice(1));
  if (!sub || sub === "help" || sub === "--help" || sub === "-h") { io.out("The Kubernetes package manager\n\nUsage:\n  helm [command]\n\nAvailable Commands:\n  create      create a new chart with the given name\n  get         download extended information of a named release\n  history     fetch release history\n  install     install a chart\n  lint        examine a chart for possible issues\n  list        list releases\n  rollback    roll back a release to a previous revision\n  status      display the status of the named release\n  template    locally render templates\n  uninstall   uninstall a release\n  upgrade     upgrade a release\n  version     print the client version information\n"); return 0; }
  if (sub === "version") { io.out('version.BuildInfo{Version:"' + VERSION + '", GitCommit:"5256943e1c7c86a4a2f4e2c3b7c1cf1f6a3e57c4", GitTreeState:"clean", GoVersion:"go1.22.7"}\n'); return 0; }
  if (sub === "repo" || sub === "search" || sub === "pull" || sub === "dependency" || sub === "push" || sub === "registry") throw new HelmErr("Error: « helm " + sub + " » télécharge depuis Internet : ce n'est pas simulé dans Boucle. Les charts du cours sont locaux.");
  if (sub === "create") {
    const name = o._[0]; if (!name) throw new HelmErr("Error: \"helm create\" requires 1 argument\n\nUsage:  helm create NAME [flags]");
    const dir = sh.abs(name); if (sh.fs.exists(dir)) throw new HelmErr("Error: file '" + dir + "' already exists");
    const base = name.split("/").pop();
    sh.run("mkdir -p " + dir + "/templates " + dir + "/charts", { record: false });
    const w = (p, t) => sh.fs.write(dir + "/" + p, t, sh.user);
    w("Chart.yaml", "apiVersion: v2\nname: " + base + "\ndescription: A Helm chart for Kubernetes\ntype: application\nversion: 0.1.0\nappVersion: \"1.16.0\"\n");
    w("values.yaml", "replicaCount: 1\n\nimage:\n  repository: nginx\n  tag: \"\"\n\nservice:\n  type: ClusterIP\n  port: 80\n\nresources: {}\n");
    w(".helmignore", ".git/\n*.tmp\n");
    w("templates/_helpers.tpl", '{{/*\nNom complet : <release>-<chart>, tronqué à 63 caractères.\n*/}}\n{{- define "' + base + '.fullname" -}}\n{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}\n{{- end }}\n\n{{- define "' + base + '.labels" -}}\napp.kubernetes.io/name: {{ .Chart.Name }}\napp.kubernetes.io/instance: {{ .Release.Name }}\napp.kubernetes.io/version: {{ .Chart.AppVersion | quote }}\n{{- end }}\n\n{{- define "' + base + '.selectorLabels" -}}\napp.kubernetes.io/name: {{ .Chart.Name }}\napp.kubernetes.io/instance: {{ .Release.Name }}\n{{- end }}\n');
    w("templates/deployment.yaml", 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: {{ include "' + base + '.fullname" . }}\n  labels:\n    {{- include "' + base + '.labels" . | nindent 4 }}\nspec:\n  replicas: {{ .Values.replicaCount }}\n  selector:\n    matchLabels:\n      {{- include "' + base + '.selectorLabels" . | nindent 6 }}\n  template:\n    metadata:\n      labels:\n        {{- include "' + base + '.selectorLabels" . | nindent 8 }}\n    spec:\n      containers:\n        - name: {{ .Chart.Name }}\n          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"\n          ports:\n            - name: http\n              containerPort: 80\n          {{- with .Values.resources }}\n          resources:\n            {{- toYaml . | nindent 12 }}\n          {{- end }}\n');
    w("templates/service.yaml", 'apiVersion: v1\nkind: Service\nmetadata:\n  name: {{ include "' + base + '.fullname" . }}\n  labels:\n    {{- include "' + base + '.labels" . | nindent 4 }}\nspec:\n  type: {{ .Values.service.type }}\n  ports:\n    - port: {{ .Values.service.port }}\n      targetPort: http\n  selector:\n    {{- include "' + base + '.selectorLabels" . | nindent 4 }}\n');
    w("templates/NOTES.txt", '{{ include "' + base + '.fullname" . }} est installé.\nkubectl port-forward svc/{{ include "' + base + '.fullname" . }} 8080:{{ .Values.service.port }}\n');
    io.out("Creating " + name + "\n"); return 0;
  }
  if (sub === "lint") {
    const path = o._[0] || ".";
    let chart; try { chart = loadChart(sh, path); } catch (e) { io.out("==> Linting " + path + "\n[ERROR] Chart.yaml: " + e.message.replace(/^Error: /, "") + "\n\nError: 1 chart(s) linted, 1 chart(s) failed\n"); return 1; }
    const msgs = [];
    if (!chart.meta.icon) msgs.push("[INFO] Chart.yaml: icon is recommended");
    if (chart.meta.apiVersion !== "v2") msgs.push("[ERROR] Chart.yaml: apiVersion is required. The value must be \"v2\"");
    let failed = msgs.some((m) => m.startsWith("[ERROR]"));
    try {
      const { values } = computeValues(sh, chart, o);
      const r = renderChart(chart, values, { name: "release-name", namespace: o.n || "default", isInstall: true });
      for (const m of r.manifests) { const e = validate(m.doc, m.source); if (e.length) { msgs.push("[ERROR] templates/" + m.source.split("/templates/")[1] + ": " + e[0]); failed = true; } }
    } catch (e) { if (!(e instanceof HelmErr)) throw e; msgs.push("[ERROR] templates/: " + e.message.replace(/^Error: /, "")); failed = true; }
    io.out("==> Linting " + path + "\n" + msgs.join("\n") + (msgs.length ? "\n" : "") + "\n" + (failed ? "Error: 1 chart(s) linted, 1 chart(s) failed\n" : "1 chart(s) linted, 0 chart(s) failed\n"));
    return failed ? 1 : 0;
  }
  if (sub === "template") {
    const [a, b] = o._; const name = b ? a : "release-name"; const path = b || a;
    if (!path) throw new HelmErr("Error: \"helm template\" requires at least 1 argument\n\nUsage:  helm template [NAME] [CHART] [flags]");
    const chart = loadChart(sh, path); const { values } = computeValues(sh, chart, o);
    const r = renderChart(chart, values, { name, namespace: o.n || "default", isInstall: true });
    io.out(manifestText(r.manifests)); return 0;
  }
  if (!cl) { io.err("Error: Kubernetes cluster unreachable: Get \"http://localhost:8080/version\": dial tcp 127.0.0.1:8080: connect: connection refused\n"); return 1; }
  if (sub === "install") return install(sh, o, io, false);
  if (sub === "upgrade") return install(sh, o, io, true);
  if (sub === "list" || sub === "ls") {
    const h = store(sh); const ns = o.n || cl.ns;
    const rows = Object.values(h.releases).filter((r) => o.all || r.namespace === ns).map((r) => ({ r, cur: r.revisions.find((x) => x.status === "deployed" || x.status === "failed") ? [...r.revisions].reverse().find((x) => x.status !== "superseded") : null })).filter((x) => x.cur);
    const head = ["NAME", "NAMESPACE", "REVISION", "UPDATED", "STATUS", "CHART", "APP VERSION"];
    const data = rows.map(({ r, cur }) => [r.name, r.namespace, String(cur.revision), cur.updated, cur.status, cur.chart, cur.appVersion]);
    io.out(table([head, ...data])); return 0;
  }
  if (sub === "history" || sub === "hist") {
    const rel = find(sh, o, o._[0]);
    io.out(table([["REVISION", "UPDATED", "STATUS", "CHART", "APP VERSION", "DESCRIPTION"], ...rel.revisions.map((r) => [String(r.revision), human(r.updated), r.status, r.chart, r.appVersion, r.description])])); return 0;
  }
  if (sub === "status") { const rel = find(sh, o, o._[0]); const rev = [...rel.revisions].reverse()[0]; io.out(statusText(rel, rev)); return 0; }
  if (sub === "get") {
    const what = o._[0]; const rel = find(sh, o, o._[1]); const rev = rel.revisions.find((r) => r.status === "deployed") || rel.revisions[rel.revisions.length - 1];
    if (what === "values") { io.out(o.allValues ? "COMPUTED VALUES:\n" + dump(rev.values, { schema: CORE_SCHEMA, sortKeys: true }) : "USER-SUPPLIED VALUES:\n" + (Object.keys(rev.user).length ? dump(rev.user, { schema: CORE_SCHEMA, sortKeys: true }) : "null\n")); return 0; }
    if (what === "manifest") { io.out(manifestText(rev.manifests)); return 0; }
    if (what === "notes") { io.out("NOTES:\n" + (rev.notes || "") + "\n"); return 0; }
    throw new HelmErr("Error: unknown command \"" + what + "\" for \"helm get\" (values, manifest, notes)");
  }
  if (sub === "rollback") {
    const rel = find(sh, o, o._[0]); const current = rel.revisions.find((r) => r.status === "deployed");
    const want = o._[1] ? +o._[1] : null;
    const target = want ? rel.revisions.find((r) => r.revision === want) : [...rel.revisions].reverse().find((r) => r !== current && r.status === "superseded");
    if (!target) throw new HelmErr("Error: release has no " + (want || "previous") + " version");
    applyRelease(sh, rel, target.manifests, current ? current.manifests : null);
    if (current) { current.status = "superseded"; saveSecret(cl, rel, current); }
    const at = stamp(sh);
    const rev = { ...target, revision: Math.max(...rel.revisions.map((r) => r.revision)) + 1, status: "deployed", updated: at, updatedHuman: human(at), description: "Rollback to " + target.revision };
    rel.revisions.push(rev); saveSecret(cl, rel, rev);
    io.out("Rollback was a success! Happy Helming!\n"); return 0;
  }
  if (sub === "uninstall" || sub === "delete" || sub === "un") {
    const rel = find(sh, o, o._[0]); const cur = rel.revisions.find((r) => r.status === "deployed");
    if (cur) for (const m of cur.manifests) { const ob = cl.get(m.doc.kind, m.doc.metadata.name, m.doc.metadata.namespace || rel.namespace); if (ob) cl.remove(ob); }
    for (const r of rel.revisions) { const s = cl.get("Secret", "sh.helm.release.v1." + rel.name + ".v" + r.revision, rel.namespace); if (s) cl.remove(s); }
    delete store(sh).releases[relKey(rel.namespace, rel.name)]; cl.reconcile();
    io.out('release "' + rel.name + '" uninstalled\n'); return 0;
  }
  throw new HelmErr("Error: unknown command \"" + sub + "\" for \"helm\"\nRun 'helm --help' for usage.");
}

function table(rows) {
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i] ?? "").length)));
  return rows.map((r) => r.map((c, i) => String(c ?? "").padEnd(i < r.length - 1 ? w[i] + 1 : 0)).join("\t").replace(/\s+$/, "")).join("\n") + "\n";
}

COMMANDS.helm = (sh, args, io) => {
  try {
    if (sh.k8s) { sh.k8s.tick(); sh.k8s.reconcile(); }
    const code = helm(sh, args, io);
    if (sh.k8s) sh.k8s.reconcile();
    return code;
  } catch (e) {
    if (e instanceof HelmErr || e instanceof K8sErr) { io.err((/^Error/.test(e.message) ? e.message : "Error: " + e.message).replace(/\n?$/, "\n")); return e.code || 1; }
    throw e;
  }
};

/* ----- critères ----- */
/** { nom: { namespace, status, revision, chart, values: { "image.tag": "1.1" }, minRevisions, rolledBackTo } }
    `values` compare les valeurs FOURNIES par l'utilisateur (--set, -f), comme `helm get values`, et non les
    valeurs fusionnées avec values.yaml : une valeur laissée à son défaut n'y figure pas. Pour vérifier un
    réglage effectif, contrôler plutôt l'objet produit (critère k8s). */
EXTRA_CHECKS.helm = (sh, v, push) => {
  const h = store(sh);
  for (const [name, spec] of Object.entries(v)) {
    const ns = (spec && spec.namespace) || "default";
    const rel = h.releases[relKey(ns, name)];
    if (spec === null) { push(!rel, "La release " + name + " n'existe pas"); continue; }
    push(!!rel, "La release Helm " + name + " existe" + (ns !== "default" ? " (namespace " + ns + ")" : ""));
    if (!rel) continue;
    const cur = rel.revisions.find((r) => r.status === "deployed");
    if (spec.status) push(cur ? spec.status === "deployed" : spec.status === rel.revisions[rel.revisions.length - 1].status, "Son état est « " + spec.status + " »");
    if (spec.revision !== undefined) push(cur && cur.revision === spec.revision, "Elle est à la révision " + spec.revision);
    if (spec.minRevisions !== undefined) push(rel.revisions.length >= spec.minRevisions, "Son historique compte au moins " + spec.minRevisions + " révisions");
    if (spec.chart) push(cur && cur.chart === spec.chart, "Elle déploie le chart " + spec.chart);
    if (spec.rolledBackTo !== undefined) push(cur && cur.description === "Rollback to " + spec.rolledBackTo, "Elle est revenue à la révision " + spec.rolledBackTo);
    for (const [path, want] of Object.entries(spec.values || {})) {
      const got = path.split(".").reduce((x, k) => (x && typeof x === "object" ? x[k] : undefined), cur && cur.values);
      push(cur && String(got) === String(want), "La valeur " + path + " vaut « " + want + " »");
    }
  }
};
