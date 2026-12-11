/* Alertmanager simulé (paquet Ubuntu prometheus-alertmanager, v0.27) : configuration
   /etc/prometheus/alertmanager.yml, arbre de routage, regroupement, inhibitions, silences ; amtool
   (check-config, config routes [test], alert query, silence add/query/expire). Il reçoit les alertes « firing »
   de Prometheus quand prometheus.yml déclare alerting.alertmanagers. Testé dans tests/unit/prom-collecte.test.mjs. */
import { COMMANDS, EXTRA_CHECKS, CATALOG, addService, HTTP_HOOKS } from "../shell/commands.js";
import { load, CORE_SCHEMA } from "../../vendor/js-yaml.mjs";
import { NOW } from "./promql.js";
import { dur } from "./scrape.js";

export const AM_FILE = "/etc/prometheus/alertmanager.yml";
export const AM_DEFAULT = `global:
  resolve_timeout: 5m

route:
  receiver: equipe
  group_by: ["alertname"]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h

receivers:
  - name: equipe
    webhook_configs:
      - url: http://localhost:5001/alertes
`;
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const lineOf = (text, key) => { const i = String(text).split("\n").findIndex((l) => new RegExp("^\\s*-?\\s*" + key + ":").test(l)); return i < 0 ? "?" : i + 1; };

/* ------------------------------------------------------------------ correspondances */
/** « severity="page" », « team=~"a|b" », « env!=dev » → { name, op, value }. */
export function parseMatcher(s) {
  const m = /^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*(=~|!~|!=|=)\s*(?:"((?:[^"\\]|\\.)*)"|([^\s"]*))\s*$/.exec(String(s));
  if (!m || String(s).includes("==")) throw new Error("bad matcher format: " + s);
  return { name: m[1], op: m[2], value: m[3] !== undefined ? m[3].replace(/\\"/g, '"') : m[4] };
}
const test = (mt, labels) => {
  const v = labels[mt.name] ?? "";
  if (mt.op === "=") return v === mt.value; if (mt.op === "!=") return v !== mt.value;
  const re = new RegExp("^(?:" + mt.value + ")$"); return mt.op === "=~" ? re.test(v) : !re.test(v);
};
export const matchAll = (ms, labels) => ms.every((m) => test(m, labels));
const showMatcher = (m) => m.name + m.op + '"' + m.value + '"';

/* ------------------------------------------------------------------ configuration */
const ROUTE_FIELDS = ["receiver", "group_by", "group_wait", "group_interval", "repeat_interval", "matchers", "match", "match_re", "continue", "routes", "mute_time_intervals", "active_time_intervals"];
const RECV_FIELDS = ["name", "webhook_configs", "email_configs", "slack_configs", "pagerduty_configs", "opsgenie_configs", "msteams_configs", "telegram_configs", "discord_configs"];
/** Lit alertmanager.yml : { config, errors }. Messages proches d'Alertmanager 0.27. */
export function parseAmConfig(text) {
  let doc;
  try { doc = load(text, { schema: CORE_SCHEMA }); } catch (e) { return { errors: ["yaml: line " + ((e.mark && e.mark.line + 1) || "?") + ": " + (e.reason || e.message)] }; }
  doc = doc || {};
  const errs = [];
  for (const k of Object.keys(doc)) if (!["global", "route", "receivers", "inhibit_rules", "templates", "time_intervals", "mute_time_intervals"].includes(k)) errs.push("yaml: unmarshal errors:\n  line " + lineOf(text, k) + ": field " + k + " not found in type config.plain");
  if (errs.length) return { errors: errs };
  const g = doc.global || {};
  const receivers = [];
  for (const r of doc.receivers || []) {
    if (!isMap(r) || !r.name) return { errors: ["missing name in receiver"] };
    for (const k of Object.keys(r)) if (!RECV_FIELDS.includes(k)) return { errors: ["yaml: unmarshal errors:\n  line " + lineOf(text, k) + ": field " + k + " not found in type config.plain"] };
    if (receivers.some((x) => x.name === r.name)) return { errors: ['notification config name "' + r.name + '" is not unique'] };
    for (const w of r.webhook_configs || []) if (!w.url && !w.url_file) return { errors: ["one of url or url_file must be configured"] };
    for (const e of r.email_configs || []) { if (!e.to) return { errors: ["missing to address in email config"] }; if (!e.smarthost && !g.smtp_smarthost) return { errors: ["no global SMTP smarthost set"] }; }
    for (const s of r.slack_configs || []) if (!s.api_url && !s.api_url_file && !g.slack_api_url) return { errors: ["no global Slack API URL set either inline or in a file"] };
    receivers.push({ name: String(r.name), integrations: Object.keys(r).filter((k) => k.endsWith("_configs")).flatMap((k) => (r[k] || []).map((_, i) => k.replace(/_configs$/, "") + "[" + i + "]")) });
  }
  if (!isMap(doc.route)) return { errors: ["no route provided in config"] };
  let bad = null;
  const route = (r, parent, depth) => {
    if (!isMap(r)) { bad = "yaml: unmarshal errors: une route doit être un dictionnaire"; return null; }
    for (const k of Object.keys(r)) if (!ROUTE_FIELDS.includes(k)) { bad = "yaml: unmarshal errors:\n  line " + lineOf(text, k) + ": field " + k + " not found in type config.plain"; return null; }
    let matchers = [];
    try {
      matchers = [].concat(r.matchers || []).map(parseMatcher)
        .concat(Object.entries(r.match || {}).map(([k, v]) => ({ name: k, op: "=", value: String(v) })))
        .concat(Object.entries(r.match_re || {}).map(([k, v]) => ({ name: k, op: "=~", value: String(v) })));
    } catch (e) { bad = e.message; return null; }
    for (const k of ["group_wait", "group_interval", "repeat_interval"]) if (r[k] !== undefined && Number.isNaN(dur(r[k]))) { bad = 'not a valid duration string: "' + r[k] + '"'; return null; }
    const node = { receiver: r.receiver ? String(r.receiver) : parent ? parent.receiver : null, groupBy: r.group_by ? [].concat(r.group_by).map(String) : parent ? parent.groupBy : [], groupWait: r.group_wait || (parent ? parent.groupWait : "30s"), repeat: r.repeat_interval || (parent ? parent.repeat : "4h"), matchers, cont: !!r.continue, depth, routes: [] };
    if (node.receiver && !receivers.some((x) => x.name === node.receiver)) { bad = 'undefined receiver "' + node.receiver + '" used in route'; return null; }
    for (const c of r.routes || []) { const n = route(c, node, depth + 1); if (!n) return null; node.routes.push(n); }
    return node;
  };
  if (!doc.route.receiver) return { errors: ["root route must specify a default receiver"] };
  if ((doc.route.matchers && [].concat(doc.route.matchers).length) || doc.route.match || doc.route.match_re) return { errors: ["root route must not have any matchers"] };
  const root = route(doc.route, null, 0);
  if (!root) return { errors: [bad] };
  const inhibit = [];
  for (const ir of doc.inhibit_rules || []) {
    try {
      inhibit.push({ source: [].concat(ir.source_matchers || []).map(parseMatcher).concat(Object.entries(ir.source_match || {}).map(([k, v]) => ({ name: k, op: "=", value: String(v) }))), target: [].concat(ir.target_matchers || []).map(parseMatcher).concat(Object.entries(ir.target_match || {}).map(([k, v]) => ({ name: k, op: "=", value: String(v) }))), equal: [].concat(ir.equal || []).map(String) });
    } catch (e) { return { errors: [e.message] }; }
  }
  return { config: { global: !!doc.global, root, receivers, inhibit, templates: [].concat(doc.templates || []) }, errors: [] };
}

/** Routes atteintes par un jeu de labels (les enfants d'abord, « continue » pour en garder plusieurs). */
export function routeFor(root, labels) {
  const walk = (node) => {
    const hits = [];
    for (const c of node.routes) { if (!matchAll(c.matchers, labels)) continue; hits.push(...walk(c)); if (!c.cont) break; }
    return hits.length ? hits : [node];
  };
  return walk(root);
}
function tree(root) {
  const out = ["Routing tree:"];
  const draw = (n, prefix, last) => {
    const label = n.depth === 0 ? "default-route" : "{" + n.matchers.map(showMatcher).join(",") + "}";
    out.push(prefix + (last ? "└── " : "├── ") + label + (n.cont ? "  continue: true" : "") + "  receiver: " + n.receiver);
    n.routes.forEach((c, i) => draw(c, prefix + (last ? "    " : "│   "), i === n.routes.length - 1));
  };
  draw(root, "", true);
  return out.join("\n") + "\n";
}

/* ------------------------------------------------------------------ serveur */
function st(sh) { if (!sh.am) sh.am = { config: null, silences: [], seq: 0 }; return sh.am; }
function loadAm(sh) {
  let text; try { text = sh.fs.read(AM_FILE, "root"); } catch { return ["open " + AM_FILE + ": no such file or directory"]; }
  const r = parseAmConfig(text); if (r.errors.length) return r.errors;
  st(sh).config = r.config; return [];
}
const amUp = (sh) => !!(sh.services["prometheus-alertmanager"] && sh.services["prometheus-alertmanager"].active && st(sh).config);
/** Alertes reçues de Prometheus, avec leur état : active, suppressed (silence ou inhibition). */
export function amAlerts(sh) {
  if (!amUp(sh) || !sh.prom) return [];
  const targets = (sh.prom.config && sh.prom.config.alertmanagers) || [];
  if (!targets.some((t) => /^(localhost|127\.0\.0\.1):9093$/.test(t))) return [];
  const a = st(sh); const now = NOW;
  const list = sh.prom.alerts().filter((x) => x.state === "firing").map((x) => ({ labels: x.labels, annotations: x.annotations, startsAt: x.activeAt, silencedBy: [], inhibitedBy: [] }));
  for (const al of list) for (const s of a.silences) if (s.endsAt > now && matchAll(s.matchers, al.labels)) al.silencedBy.push(s.id);
  for (const al of list) for (const ir of a.config.inhibit) {
    if (!matchAll(ir.target, al.labels)) continue;
    const src = list.find((o) => o !== al && matchAll(ir.source, o.labels) && ir.equal.every((k) => (o.labels[k] ?? "") === (al.labels[k] ?? "")));
    if (src) al.inhibitedBy.push(src.labels.alertname);
  }
  for (const al of list) { al.state = al.silencedBy.length || al.inhibitedBy.length ? "suppressed" : "active"; al.receivers = routeFor(a.config.root, al.labels).map((r) => r.receiver); }
  return list;
}
/** Notifications envoyées : { récepteur: [noms d'alertes] } (alertes actives, ni silencieuses ni inhibées). */
export function notifications(sh) {
  const out = {};
  for (const al of amAlerts(sh)) if (al.state === "active") for (const r of al.receivers) { out[r] = out[r] || []; if (!out[r].includes(al.labels.alertname)) out[r].push(al.labels.alertname); }
  return out;
}

CATALOG["prometheus-alertmanager"] = (sh) => {
  if (!sh.fs.exists(AM_FILE)) { sh.fs.mkdir("/etc/prometheus", "root", { parents: true }); sh.fs.write(AM_FILE, AM_DEFAULT, "root"); }
  st(sh);
  addService(sh, "prometheus-alertmanager", { desc: "Alertmanager for prometheus", exec: "/usr/bin/prometheus-alertmanager --config.file=" + AM_FILE, ports: [9093], enabled: true, active: true,
    check: (sh2) => { const e = loadAm(sh2); return e.length ? { ok: false, msg: 'level=ERROR caller=coordinator.go:118 component=configuration msg="Loading configuration file failed" file=' + AM_FILE + ' err="' + e[0].replace(/"/g, '\\"').replace(/\n/g, " ") + '"' } : { ok: true }; } });
  loadAm(sh);
};

/* ------------------------------------------------------------------ amtool */
function amtool(sh, args, io) {
  if (!sh.packages.has("prometheus-alertmanager")) { io.err("Command 'amtool' not found, but can be installed with:\nsudo apt install prometheus-alertmanager\n"); return 127; }
  const flags = {}; const pos = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("--")) { const eq = a.indexOf("="); const k = eq > 0 ? a.slice(2, eq) : a.slice(2); if (eq > 0) flags[k] = a.slice(eq + 1); else if (["silenced", "inhibited", "active", "tree"].includes(k)) flags[k] = true; else flags[k] = args[++i]; }
    else if (a === "-s") flags.silenced = true; else if (a === "-i") flags.inhibited = true; else if (a === "-d") flags.duration = args[++i]; else if (a === "-c") flags.comment = args[++i];
    else pos.push(a);
  }
  const [cmd, sub, ...rest] = pos;
  const needServer = () => {
    if (!flags["alertmanager.url"]) { io.err("amtool: error: required flag --alertmanager.url not provided\n"); return false; }
    if (!/^http:\/\/(localhost|127\.0\.0\.1):9093\/?$/.test(flags["alertmanager.url"]) || !amUp(sh)) { io.err('Get "' + flags["alertmanager.url"].replace(/\/$/, "") + '/api/v2/status": dial tcp 127.0.0.1:9093: connect: connection refused\n'); return false; }
    return true;
  };
  if (cmd === "check-config") {
    const files = [sub, ...rest].filter(Boolean); let bad = 0;
    for (const f of files) {
      let text; try { text = sh.fs.read(sh.abs(f), sh.user); } catch { io.out("Checking '" + f + "'  FAILED: open " + f + ": no such file or directory\n\n"); bad++; continue; }
      const r = parseAmConfig(text);
      if (r.errors.length) { io.out("Checking '" + f + "'  FAILED: " + r.errors[0] + "\n\n"); bad++; continue; }
      io.out("Checking '" + f + "'  SUCCESS\nFound:\n" + (r.config.global ? " - global config\n" : "") + " - route\n - " + r.config.inhibit.length + " inhibit rules\n - " + r.config.receivers.length + " receivers\n - " + r.config.templates.length + " templates\n\n");
    }
    if (bad) { io.err("amtool: error: failed to validate " + bad + " file(s)\n"); return 1; }
    return 0;
  }
  if (cmd === "config" && (sub === "routes" || sub === undefined)) {
    const file = flags["config.file"];
    let cfg;
    if (file) { let text; try { text = sh.fs.read(sh.abs(file), sh.user); } catch { io.err("amtool: error: open " + file + ": no such file or directory\n"); return 1; } const r = parseAmConfig(text); if (r.errors.length) { io.err("amtool: error: " + r.errors[0] + "\n"); return 1; } cfg = r.config; }
    else { if (!needServer()) return 1; cfg = st(sh).config; }
    if (rest[0] === "test") {
      const labels = {};
      for (const kv of rest.slice(1)) { const m = parseMatcher(kv); labels[m.name] = m.value; }
      const recv = [...new Set(routeFor(cfg.root, labels).map((r) => r.receiver))];
      io.out(recv.join(",") + "\n");
      if (flags["verify.receivers"] !== undefined && flags["verify.receivers"] !== recv.join(",")) { io.out("WARNING: Expected receivers did not match resolved receivers.\n"); return 1; }
      return 0;
    }
    io.out(tree(cfg.root)); return 0;
  }
  if (cmd === "alert") {
    if (!needServer()) return 1;
    let list = amAlerts(sh);
    const ms = (sub === "query" ? rest : [sub, ...rest]).filter(Boolean).map((x) => (/[=!~]/.test(x) ? parseMatcher(x) : { name: "alertname", op: "=", value: x }));
    list = list.filter((a) => matchAll(ms, a.labels) && (a.state === "active" || (flags.silenced && a.silencedBy.length) || (flags.inhibited && a.inhibitedBy.length)));
    const rows = [["Alertname", "Starts At", "Summary", "State"], ...list.map((a) => [a.labels.alertname, a.startsAt.replace("T", " ").replace(/\.\d+Z$/, " UTC").replace(/Z$/, " UTC"), a.annotations.summary || "", a.state])];
    const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
    io.out(rows.map((r) => r.map((c, i) => (i < r.length - 1 ? c.padEnd(w[i] + 2) : c)).join("").replace(/\s+$/, "")).join("\n") + "\n"); return 0;
  }
  if (cmd === "silence") {
    if (!needServer()) return 1;
    const a = st(sh);
    if (sub === "add") {
      if (!flags.comment) { io.err("amtool: error: comment required by config\n"); return 1; }
      let ms; try { ms = rest.map((x) => (/[=!~]/.test(x) ? parseMatcher(x) : { name: "alertname", op: "=", value: x })); } catch (e) { io.err("amtool: error: " + e.message + "\n"); return 1; }
      if (!ms.length) { io.err("amtool: error: no matchers specified\n"); return 1; }
      const d = dur(flags.duration || "1h"); if (Number.isNaN(d) || d === null) { io.err('amtool: error: time: invalid duration "' + flags.duration + '"\n'); return 1; }
      a.seq++;
      const id = ((a.seq * 2654435761) >>> 0).toString(16).padStart(8, "0") + "-6f2a-4b1e-9c3d-" + String(a.seq).padStart(12, "0");
      a.silences.push({ id, matchers: ms, comment: flags.comment, createdBy: flags.author || "eleve", endsAt: NOW + d });
      io.out(id + "\n"); return 0;
    }
    if (sub === "query" || sub === undefined) {
      const rows = [["ID", "Matchers", "Ends At", "Created By", "Comment"], ...a.silences.filter((s) => s.endsAt > NOW).map((s) => [s.id, s.matchers.map(showMatcher).join(" "), new Date(s.endsAt * 1000).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC"), s.createdBy, s.comment])];
      const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
      io.out(rows.map((r) => r.map((c, i) => (i < r.length - 1 ? c.padEnd(w[i] + 2) : c)).join("").replace(/\s+$/, "")).join("\n") + "\n"); return 0;
    }
    if (sub === "expire") { for (const id of rest) { const s = a.silences.find((x) => x.id === id); if (!s) { io.err("amtool: error: silence " + id + " not found\n"); return 1; } s.endsAt = NOW - 1; } return 0; }
  }
  io.err("usage: amtool [<flags>] <command> [<args> ...]\n\nCommands:\n  check-config <check-files>...\n  config routes [test] [<labels>...]\n  alert query [<matcher-groups>...]\n  silence add|query|expire\n"); return 1;
}
COMMANDS.amtool = amtool;

HTTP_HOOKS.push((sh, host, port, path, ip) => {
  if (ip !== "127.0.0.1" || port !== 9093 || !sh.services["prometheus-alertmanager"]) return null;
  if (!amUp(sh)) return { error: [7, "Failed to connect to " + host + " port 9093 after 0 ms: Couldn't connect to server"] };
  if (path === "/-/healthy") return { status: 200, type: "text/plain", body: "OK", server: "" };
  if (path === "/-/reload") { const e = loadAm(sh); return e.length ? { status: 500, type: "text/plain", body: "failed to reload config: " + e[0] + "\n" } : { status: 200, type: "text/plain", body: "" }; }
  if (path === "/api/v2/alerts") return { status: 200, type: "application/json", body: JSON.stringify(amAlerts(sh).map((a) => ({ labels: a.labels, annotations: a.annotations, startsAt: a.startsAt, receivers: a.receivers.map((name) => ({ name })), status: { state: a.state, silencedBy: a.silencedBy, inhibitedBy: a.inhibitedBy } }))) + "\n" };
  if (path === "/api/v2/status") return { status: 200, type: "application/json", body: JSON.stringify({ cluster: { status: "ready" }, versionInfo: { version: "0.27.0" } }) + "\n" };
  return { status: 404, type: "text/plain", body: "404 page not found\n" };
});

/* ----- critères : { running, routes: { "severity=page,team=x": "astreinte" }, receivers, notified: { récepteur:
   [alertes] }, received: [alertes], silenced: [alertes], inhibited: [alertes] } ----- */
EXTRA_CHECKS.alertmanager = (sh, v, push) => {
  const a = st(sh); const cfg = a.config;
  if (v.running) push(amUp(sh), "Alertmanager tourne avec une configuration valide");
  if (!cfg) { if (v.routes || v.receivers) push(false, "Alertmanager a chargé sa configuration"); return; }
  for (const [labels, want] of Object.entries(v.routes || {})) {
    const l = Object.fromEntries(labels.split(",").filter(Boolean).map((kv) => kv.split("=")));
    const got = [...new Set(routeFor(cfg.root, l).map((r) => r.receiver))].join(",");
    push(got === want, "Une alerte {" + labels + "} part vers " + want.replace(/,/g, " et ") + " (configuration chargée)");
  }
  for (const r of v.receivers || []) push(cfg.receivers.some((x) => x.name === r), "Le récepteur " + r + " est déclaré");
  const list = amAlerts(sh);
  for (const n of v.received || []) push(list.some((x) => x.labels.alertname === n), "Alertmanager a reçu l'alerte " + n + " de Prometheus");
  const notif = notifications(sh);
  for (const [r, names] of Object.entries(v.notified || {})) for (const n of names) push((notif[r] || []).includes(n), "L'alerte " + n + " est envoyée au récepteur " + r);
  for (const n of v.silenced || []) push(list.some((x) => x.labels.alertname === n && x.silencedBy.length), "L'alerte " + n + " est mise en sourdine (silence)");
  for (const n of v.inhibited || []) push(list.some((x) => x.labels.alertname === n && x.inhibitedBy.length), "L'alerte " + n + " est inhibée par une alerte plus grave");
};
