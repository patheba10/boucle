/* Grafana simulé dans le terminal (paquet grafana 11.3, dépôt apt.grafana.com) : service grafana-server sur le
   port 3000, provisionnement des sources de données et des tableaux de bord (/etc/grafana/provisioning), API
   HTTP en lecture (/api/health, /api/search, /api/datasources, /api/dashboards/uid/…). Les tableaux de bord sont
   calculés avec le Prometheus simulé. Critères grafana et dashboard. Testé dans tests/unit/grafana.test.mjs. */
import { COMMANDS, EXTRA_CHECKS, SETUP_HOOKS, CATALOG, addService, HTTP_HOOKS, httpFor } from "../shell/commands.js";
import { load, CORE_SCHEMA } from "../../vendor/js-yaml.mjs";
import { readDashboard, evaluateDashboard, flatPanels, interpolate, variableOptions } from "./dashboard.js";
import { NOW } from "../prom/promql.js";

export const PROV = "/etc/grafana/provisioning";
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function st(sh) { if (!sh.grafana) sh.grafana = { datasources: [], dashboards: {}, ready: false }; return sh.grafana; }
const jlog = (sh, msg, prio = 6) => { sh.journal = sh.journal || []; sh.journal.push({ unit: "grafana-server", src: "grafana", msg, prio, ts: new Date(Date.UTC(2026, 10, 12, 9, 30) + sh.journal.length * 1000) }); };
const yamls = (sh, dir) => { try { return (sh.fs.list(dir, "root") || []).filter((n) => /\.ya?ml$/.test(n)).sort().map((n) => [dir + "/" + n, sh.fs.read(dir + "/" + n, "root")]); } catch { return []; } };

/** Lit le provisionnement ; renvoie l'erreur fatale éventuelle (le service ne démarre pas). */
export function provision(sh) {
  const g = st(sh); const ds = []; const dash = {};
  for (const [f, text] of yamls(sh, PROV + "/datasources")) {
    let doc; try { doc = load(text, { schema: CORE_SCHEMA }) || {}; } catch (e) { return "Datasource provisioning error: failed to load " + f + ": yaml: line " + ((e.mark && e.mark.line + 1) || "?") + ": " + (e.reason || e.message); }
    if (doc.apiVersion === undefined) jlog(sh, 'logger=provisioning.datasources level=warn msg="apiVersion manquant, version 0 supposée" file=' + f, 4);
    for (const d of doc.datasources || []) {
      if (!isMap(d) || !d.name) return "Datasource provisioning error: datasource name missing in " + f;
      if (!d.type) return 'Datasource provisioning error: datasource "' + d.name + '" has no type';
      ds.push({ name: String(d.name), type: String(d.type), url: d.url ? String(d.url) : "", access: d.access || "proxy", isDefault: !!d.isDefault, uid: String(d.uid || slug(d.name)), file: f });
    }
  }
  if (ds.filter((d) => d.isDefault).length > 1) return "Datasource provisioning error: datasource.yaml config is invalid. Only one datasource per organization can be marked as default";
  for (const [f, text] of yamls(sh, PROV + "/dashboards")) {
    let doc; try { doc = load(text, { schema: CORE_SCHEMA }) || {}; } catch (e) { jlog(sh, 'logger=provisioning.dashboard level=error msg="Failed to read dashboard config" file=' + f + ' error="' + (e.reason || e.message) + '"', 3); continue; }
    for (const p of doc.providers || []) {
      const path = ((p || {}).options || {}).path;
      if (!path) { jlog(sh, 'logger=provisioning.dashboard level=error msg="Failed to provision dashboards" provider=' + (p.name || "?") + ' error="options.path is required"', 3); continue; }
      let files = []; try { files = (sh.fs.list(path, "root") || []).filter((n) => n.endsWith(".json")).sort(); } catch { jlog(sh, 'logger=provisioning.dashboard type=file name=' + p.name + ' level=error msg="Cannot read directory" path=' + path + ' error="stat ' + path + ': no such file or directory"', 3); continue; }
      for (const n of files) {
        const file = path + "/" + n; const r = readDashboard(sh.fs.read(file, "root"));
        if (r.errors.length) { jlog(sh, 'logger=provisioning.dashboard type=file name=' + p.name + ' level=error msg="failed to load dashboard from " file=' + file + ' error="' + r.errors[0].replace(/"/g, "'") + '"', 3); continue; }
        const uid = String(r.doc.uid || slug(r.doc.title)).slice(0, 40);
        if (dash[uid]) { jlog(sh, 'logger=provisioning.dashboard type=file name=' + p.name + ' level=warn msg="the same UID is used more than once" orgId=1 uid=' + uid + " times=2", 4); continue; }
        dash[uid] = { uid, title: String(r.doc.title), folder: p.folder || "General", file, doc: r.doc, provider: p.name, tags: r.doc.tags || [] };
      }
    }
  }
  g.datasources = ds; g.dashboards = dash;
  jlog(sh, 'logger=provisioning.datasources level=info msg="inserting datasources from configuration" count=' + ds.length);
  jlog(sh, 'logger=provisioning.dashboard level=info msg="finished to provision dashboards" count=' + Object.keys(dash).length);
  jlog(sh, 'logger=http.server level=info msg="HTTP Server Listen" address=[::]:3000 protocol=http subUrl= socket=');
  return null;
}
const up = (sh) => !!(sh.services["grafana-server"] && sh.services["grafana-server"].active);

CATALOG.grafana = (sh) => {
  for (const d of [PROV + "/datasources", PROV + "/dashboards", PROV + "/alerting", PROV + "/plugins", "/var/lib/grafana/dashboards", "/var/log/grafana"]) sh.fs.mkdir(d, "root", { parents: true });
  if (!sh.fs.exists("/etc/grafana/grafana.ini")) sh.fs.write("/etc/grafana/grafana.ini", "[server]\nhttp_port = 3000\n\n[security]\nadmin_user = admin\n;admin_password = admin\n\n[paths]\nprovisioning = /etc/grafana/provisioning\n", "root");
  st(sh);
  addService(sh, "grafana-server", { desc: "Grafana instance", exec: "/usr/share/grafana/bin/grafana server --config=/etc/grafana/grafana.ini --homepath /usr/share/grafana", ports: [3000], enabled: false, active: false, user: "grafana",
    check: (sh2) => { const e = provision(sh2); if (e) { jlog(sh2, 'logger=server level=error msg="Failed to start grafana" error="' + e.replace(/"/g, "'") + '"', 3); return { ok: false, msg: "Failed to start grafana. error: " + e }; } return { ok: true }; } });
};

/* ------------------------------------------------------------------ API HTTP */
function dsHealth(sh, d) {
  if (d.type !== "prometheus") return { status: "OK", message: "Source de données non simulée" };
  const r = httpFor(sh, d.url.replace(/\/$/, "") + "/-/healthy");
  return r.error || r.status !== 200 ? { status: "ERROR", message: "Post \"" + d.url.replace(/\/$/, "") + "/api/v1/query\": dial tcp: connect: connection refused" } : { status: "OK", message: "Successfully queried the Prometheus API." };
}
HTTP_HOOKS.push((sh, host, port, path, ip) => {
  if (ip !== "127.0.0.1" || port !== 3000 || !sh.services["grafana-server"]) return null;
  if (!up(sh)) return { error: [7, "Failed to connect to " + host + " port 3000 after 0 ms: Couldn't connect to server"] };
  const g = st(sh); const json = (o, status = 200) => ({ status, type: "application/json", body: JSON.stringify(o) + "\n", server: "" });
  const [p, q = ""] = path.split("?"); const params = new URLSearchParams(q);
  if (p === "/api/health") return json({ commit: "d8f1bb0", database: "ok", version: "11.3.0" });
  if (p === "/" || p === "/login") return { status: 200, type: "text/html", body: "<!DOCTYPE html><html><head><title>Grafana</title></head><body>Grafana</body></html>\n", server: "" };
  if (p === "/api/datasources") return json(g.datasources.map((d, i) => ({ id: i + 1, uid: d.uid, orgId: 1, name: d.name, type: d.type, access: d.access, url: d.url, isDefault: d.isDefault, readOnly: true })));
  let m = /^\/api\/datasources\/uid\/([^/]+)\/health$/.exec(p);
  if (m) { const d = g.datasources.find((x) => x.uid === m[1]); return d ? json(dsHealth(sh, d), dsHealth(sh, d).status === "OK" ? 200 : 400) : json({ message: "Data source not found" }, 404); }
  if (p === "/api/search") { const qq = (params.get("query") || "").toLowerCase(); return json(Object.values(g.dashboards).filter((d) => d.title.toLowerCase().includes(qq)).map((d, i) => ({ id: i + 1, uid: d.uid, title: d.title, uri: "db/" + slug(d.title), url: "/d/" + d.uid + "/" + slug(d.title), type: "dash-db", tags: d.tags, isStarred: false, folderTitle: d.folder === "General" ? undefined : d.folder }))); }
  m = /^\/api\/dashboards\/uid\/([^/]+)$/.exec(p);
  if (m) { const d = g.dashboards[m[1]]; return d ? json({ meta: { slug: slug(d.title), url: "/d/" + d.uid + "/" + slug(d.title), provisioned: true, provisionedExternalId: d.file.split("/").pop(), folderTitle: d.folder }, dashboard: { ...d.doc, uid: d.uid } }) : json({ message: "Dashboard not found" }, 404); }
  if (p.startsWith("/api/")) return json({ message: "Not found" }, 404);
  return { status: 302, type: "text/html", body: '<a href="/login">Found</a>.\n', server: "" };
});

/* ------------------------------------------------------------------ critères */
/** Résultat d'une requête à l'instant NOW, normalisé pour comparer deux requêtes. */
function snapshot(prom, expr) {
  const r = prom.query(expr); const rows = r.type === "scalar" ? [{ l: {}, v: r.result }] : r.result;
  return rows.map((x) => { const l = { ...x.l }; delete l.__name__; return [JSON.stringify(Object.keys(l).sort().map((k) => [k, l[k]])), x.v]; }).sort((a, b) => a[0].localeCompare(b[0]));
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x[0] === b[i][0] && (Math.abs(x[1] - b[i][1]) <= 1e-6 * Math.max(1, Math.abs(b[i][1])) || (Number.isNaN(x[1]) && Number.isNaN(b[i][1]))));
function panelMatches(sh, doc, p, spec) {
  if (spec.type && p.type !== spec.type) return false;
  if (spec.title && !new RegExp(spec.title, "i").test(p.title || "")) return false;
  const fc = (p.fieldConfig || {}).defaults || {};
  if (spec.unit && fc.unit !== spec.unit) return false;
  if (spec.legend && !(p.targets || []).some((t) => (t.legendFormat || "").replace(/\s/g, "") === spec.legend.replace(/\s/g, ""))) return false;
  if (spec.thresholds && JSON.stringify(((fc.thresholds || {}).steps || []).slice(1).map((s) => s.value)) !== JSON.stringify(spec.thresholds)) return false;
  if (spec.max !== undefined && fc.max !== spec.max) return false;
  if (spec.min !== undefined && fc.min !== spec.min) return false;
  if (spec.uses && !(p.targets || []).some((t) => new RegExp("\\$\\{?" + spec.uses + "\\b").test(t.expr || ""))) return false;
  if (spec.same) {
    const prom = sh.prom.P; const opts = variableOptions(doc, prom);
    const vars = Object.fromEntries(Object.keys(opts).map((k) => [k, { value: "$__all" }]));
    const t = (p.targets || []).find((x) => x.expr && !x.hide); if (!t) return false;
    try { return same(snapshot(prom, interpolate(t.expr, vars)), snapshot(prom, spec.same)); } catch { return false; }
  }
  return true;
}
const describe = (s) => [s.type ? "de type " + s.type : "", s.title ? "titré « " + s.title + " »" : "", s.same ? "dont la requête donne " + s.same : "", s.unit ? "en unité " + s.unit : "", s.legend ? "avec la légende " + s.legend : "", s.thresholds ? "avec des seuils à " + s.thresholds.join(" et ") : "", s.uses ? "filtré par $" + s.uses : ""].filter(Boolean).join(", ");
/* { file, valid, title, panels: [{ type, title, same, unit, legend, thresholds, uses, min, max }], variables: [{ name, query, includeAll, multi }], minPanels } */
EXTRA_CHECKS.dashboard = (sh, v, push) => {
  let text; try { text = sh.fs.read(sh.abs(v.file), "root"); } catch { push(false, "Le fichier " + v.file + " existe"); return; }
  const r = readDashboard(text);
  push(!r.errors.length, r.errors.length ? "Le tableau de bord est valide (" + r.errors[0] + ")" : "Le tableau de bord est un JSON valide pour Grafana");
  if (r.errors.length) return;
  if (v.noWarnings) push(!r.warnings.length, r.warnings.length ? "Aucun avertissement (" + r.warnings[0] + ")" : "Aucun avertissement (titres, chevauchements, unités)");
  if (v.title) push(new RegExp(v.title, "i").test(r.doc.title), "Le tableau de bord s'appelle « " + v.title + " »");
  const panels = flatPanels(r.doc.panels || []).filter((p) => p && p.type !== "row");
  if (v.minPanels) push(panels.length >= v.minPanels, "Il contient au moins " + v.minPanels + " panneaux");
  for (const spec of v.panels || []) push(panels.some((p) => panelMatches(sh, r.doc, p, spec)), "Un panneau " + describe(spec));
  const list = (r.doc.templating || {}).list || [];
  for (const spec of v.variables || []) {
    const x = list.find((y) => y && y.name === spec.name);
    const q = x ? (typeof x.query === "string" ? x.query : (x.query || {}).query || "") : "";
    push(!!x && (!spec.query || q.replace(/\s/g, "") === spec.query.replace(/\s/g, "")) && (spec.includeAll === undefined || !!x.includeAll === spec.includeAll) && (spec.multi === undefined || !!x.multi === spec.multi),
      "Une variable $" + spec.name + (spec.query ? " remplie par " + spec.query : "") + (spec.includeAll ? ", avec « All »" : "") + (spec.multi ? ", à choix multiple" : ""));
  }
};
/* { running, datasources: { nom: { type, url, isDefault, healthy } }, dashboards: { uid: { title, folder, minPanels, noErrors } } } */
EXTRA_CHECKS.grafana = (sh, v, push) => {
  const g = st(sh);
  if (v.running) push(up(sh), "grafana-server tourne (provisionnement chargé)");
  for (const [name, spec] of Object.entries(v.datasources || {})) {
    const d = g.datasources.find((x) => x.name === name);
    push(!!d, "La source de données « " + name + " » est provisionnée"); if (!d) continue;
    if (spec.type) push(d.type === spec.type, "Elle est de type " + spec.type);
    if (spec.url) push(d.url.replace(/\/$/, "") === spec.url.replace(/\/$/, ""), "Elle pointe vers " + spec.url);
    if (spec.isDefault !== undefined) push(d.isDefault === spec.isDefault, spec.isDefault ? "C'est la source par défaut" : "Ce n'est pas la source par défaut");
    if (spec.healthy) push(up(sh) && dsHealth(sh, d).status === "OK", "Grafana arrive à interroger « " + name + " »");
  }
  for (const [uid, spec] of Object.entries(v.dashboards || {})) {
    const d = g.dashboards[uid];
    push(!!d && up(sh), "Le tableau de bord « " + uid + " » est provisionné"); if (!d) continue;
    if (spec.title) push(new RegExp(spec.title, "i").test(d.title), "Son titre est « " + spec.title + " »");
    if (spec.folder) push(d.folder === spec.folder, "Il est rangé dans le dossier « " + spec.folder + " »");
    if (spec.minPanels) push(flatPanels(d.doc.panels || []).filter((p) => p && p.type !== "row").length >= spec.minPanels, "Il contient au moins " + spec.minPanels + " panneaux");
    if (spec.noErrors) { const ev = evaluateDashboard(d.doc, sh.prom.P); const bad = ev.panels.filter((x) => x.error || (x.kind !== "row" && x.kind !== "text" && !x.series.length)); push(!bad.length, bad.length ? "Tous ses panneaux affichent des données (« " + (bad[0].panel.title || bad[0].kind) + " » : " + (bad[0].error || "No data") + ")" : "Tous ses panneaux affichent des données"); }
  }
};

/* ----- mise en place : setup.grafana = { installed, running, files } (le dépôt apt.grafana.com est déjà déclaré) ----- */
const hook = () => {};
hook.after = (sh, setup) => {
  const s = setup.grafana; if (!s) return;
  if (s.installed !== false) { CATALOG.grafana(sh); sh.packages.add("grafana"); }
  for (const [p, t] of Object.entries(s.files || {})) { sh.fs.mkdir(p.slice(0, p.lastIndexOf("/")), "root", { parents: true }); sh.fs.write(p, t, "root"); }
  if (s.running && sh.services["grafana-server"]) { const e = provision(sh); sh.services["grafana-server"].active = !e; sh.services["grafana-server"].enabled = true; }
};
SETUP_HOOKS.push(hook);

