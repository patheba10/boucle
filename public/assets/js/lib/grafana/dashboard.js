/* Tableaux de bord Grafana (modèle JSON de Grafana 11) : lecture et vérification, variables ($job, label_values),
   calcul des panneaux avec le moteur PromQL du Prometheus simulé, formatage des unités et seuils.
   Le rendu HTML est dans view.js. Testé dans tests/unit/grafana.test.mjs. */
import { NOW, parse, PromErr, fmtLabels } from "../prom/promql.js";

export const TYPES = ["timeseries", "stat", "gauge", "bargauge", "table", "text", "row", "heatmap", "piechart", "barchart", "logs", "state-timeline"];
export const UNITS = ["none", "short", "percent", "percentunit", "s", "ms", "bytes", "decbytes", "reqps", "ops", "bps", "Bps", "dateTimeAsIso", "celsius"];
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const RANGE = 3600, STEP = 60;

/* ------------------------------------------------------------------ lecture */
/** Lit et vérifie un tableau de bord : { doc, errors, warnings }. */
export function readDashboard(text) {
  let doc;
  try { doc = JSON.parse(text); }
  catch (e) { const m = /position (\d+)/.exec(e.message); const line = m ? String(text).slice(0, +m[1]).split("\n").length : null; return { errors: ["JSON invalide" + (line ? " (ligne " + line + ")" : "") + " : " + e.message.replace(/ in JSON at position \d+.*$/, "").replace(/^JSON\.parse: /, "")], warnings: [] }; }
  if (isMap(doc) && isMap(doc.dashboard)) doc = doc.dashboard; // forme de l'API : { dashboard: {…}, overwrite }
  const errors = [], warnings = [];
  if (!isMap(doc)) return { errors: ["Un tableau de bord est un objet JSON { … }"], warnings };
  if (!doc.title || !String(doc.title).trim()) errors.push("Dashboard title cannot be empty");
  if (doc.panels !== undefined && !Array.isArray(doc.panels)) errors.push("panels doit être une liste [ … ]");
  const vars = ((doc.templating || {}).list || []);
  if (doc.templating && !Array.isArray((doc.templating || {}).list)) errors.push("templating.list doit être une liste [ … ]");
  const names = new Set();
  for (const v of Array.isArray(vars) ? vars : []) {
    if (!isMap(v) || !v.name) { errors.push("Chaque variable de templating.list doit avoir un name"); continue; }
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(v.name)) errors.push('Nom de variable invalide : "' + v.name + '" (lettres, chiffres, _)');
    if (names.has(v.name)) errors.push('Variable "' + v.name + '" déclarée deux fois');
    names.add(v.name);
    if (!["query", "custom", "constant", "interval", "textbox", "datasource", "adhoc"].includes(v.type)) errors.push('Variable "' + v.name + '" : type inconnu "' + v.type + '"');
    if (v.type === "query") { const q = typeof v.query === "string" ? v.query : (v.query || {}).query; if (!q) errors.push('Variable "' + v.name + '" : la requête (query) est vide'); else if (!/^\s*label_values\(/.test(q) && !/^\s*query_result\(/.test(q)) warnings.push('Variable "' + v.name + '" : seules label_values(…) et query_result(…) sont simulées'); }
  }
  const panels = Array.isArray(doc.panels) ? flatPanels(doc.panels) : [];
  const ids = new Set();
  panels.forEach((p, i) => {
    const nom = "Panneau " + (i + 1) + (p.title ? " « " + p.title + " »" : "");
    if (!isMap(p)) { errors.push(nom + " : un panneau est un objet { … }"); return; }
    if (!p.type) { errors.push(nom + " : type manquant (timeseries, stat, gauge…)"); return; }
    if (!TYPES.includes(p.type)) errors.push(nom + " : Panel plugin not found: " + p.type);
    if (p.id !== undefined) { if (ids.has(p.id)) warnings.push(nom + " : id " + p.id + " déjà utilisé"); ids.add(p.id); }
    const g = p.gridPos;
    if (!isMap(g) || ![g.x, g.y, g.w, g.h].every((n) => Number.isInteger(n) && n >= 0)) errors.push(nom + " : gridPos { x, y, w, h } doit contenir quatre entiers positifs");
    else if (g.x + g.w > 24) errors.push(nom + " : déborde de la grille (x + w = " + (g.x + g.w) + ", 24 colonnes au plus)");
    if (p.type === "row" || p.type === "text") return;
    if (!p.title) warnings.push(nom + " : sans titre, le lecteur ne sait pas ce qu'il regarde");
    const targets = p.targets || [];
    if (!targets.length) errors.push(nom + " : aucune requête (targets)");
    targets.forEach((t, j) => {
      if (!t.expr || !String(t.expr).trim()) { errors.push(nom + ", requête " + (t.refId || String.fromCharCode(65 + j)) + " : expr vide"); return; }
      for (const m of String(t.expr).matchAll(/\$\{?([A-Za-z_][A-Za-z0-9_]*)/g)) if (!m[1].startsWith("__") && !names.has(m[1])) errors.push(nom + " : variable $" + m[1] + " utilisée mais non déclarée dans templating");
      try { parse(interpolate(String(t.expr), defaults(doc))); } catch (e) { if (e instanceof PromErr) errors.push(nom + ", requête " + (t.refId || String.fromCharCode(65 + j)) + " : bad_data: " + e.message); else throw e; }
    });
    const unit = ((p.fieldConfig || {}).defaults || {}).unit;
    if (unit && !UNITS.includes(unit)) warnings.push(nom + " : unité « " + unit + " » non simulée (affichée sans unité)");
    const steps = ((((p.fieldConfig || {}).defaults || {}).thresholds) || {}).steps;
    if (steps && (!Array.isArray(steps) || steps.some((s, k) => !isMap(s) || (k > 0 && typeof s.value !== "number")))) errors.push(nom + " : thresholds.steps doit être une liste [{ color, value }], la première valeur à null");
  });
  for (let a = 0; a < panels.length; a++) for (let b = a + 1; b < panels.length; b++) {
    const A = panels[a].gridPos, B = panels[b].gridPos;
    if (!isMap(A) || !isMap(B) || panels[a].type === "row" || panels[b].type === "row") continue;
    if (A.x < B.x + B.w && B.x < A.x + A.w && A.y < B.y + B.h && B.y < A.y + A.h) warnings.push("« " + (panels[a].title || "panneau " + (a + 1)) + " » et « " + (panels[b].title || "panneau " + (b + 1)) + " » se chevauchent (Grafana les décalera)");
  }
  return { doc, errors, warnings };
}
/** Panneaux à plat (ceux des rangées repliées compris). */
export function flatPanels(list) { return list.flatMap((p) => (isMap(p) && p.type === "row" && Array.isArray(p.panels) && p.panels.length ? [p, ...p.panels] : [p])); }

/* ------------------------------------------------------------------ variables */
function defaults(doc) {
  const out = {};
  for (const v of ((doc.templating || {}).list || [])) {
    if (!isMap(v) || !v.name) continue;
    const cur = (v.current || {}).value;
    out[v.name] = { value: cur !== undefined ? cur : v.type === "custom" ? String(v.query || "").split(",")[0].trim() : v.type === "constant" ? v.query : "$__all", multi: !!v.multi, all: !!v.includeAll };
  }
  return out;
}
/** Valeurs possibles des variables (label_values sur le Prometheus simulé, listes custom). */
export function variableOptions(doc, prom) {
  const out = {};
  for (const v of ((doc.templating || {}).list || [])) {
    if (!isMap(v) || !v.name) continue;
    if (v.type === "custom") { out[v.name] = String(v.query || "").split(",").map((s) => s.trim()).filter(Boolean); continue; }
    if (v.type === "constant") { out[v.name] = [String(v.query || "")]; continue; }
    if (v.type === "interval") { out[v.name] = String(v.query || "1m,5m,15m").split(",").map((s) => s.trim()); continue; }
    const q = typeof v.query === "string" ? v.query : (v.query || {}).query || "";
    const m = /^\s*label_values\(\s*(?:(.+?)\s*,\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*\)\s*$/.exec(q);
    if (!m) { out[v.name] = []; continue; }
    let series = prom.series;
    if (m[1]) { try { series = prom.query(interpolate(m[1], resolved(doc, prom, out))).result.map((r) => ({ labels: r.l })); } catch { series = []; } }
    let vals = [...new Set(series.map((s) => s.labels[m[2]]).filter((x) => x !== undefined))].sort();
    if (v.regex) { try { const re = new RegExp(String(v.regex).replace(/^\/(.*)\/[a-z]*$/, "$1")); vals = vals.filter((x) => re.test(x)); } catch { /* regex invalide : ignorée */ } }
    out[v.name] = vals;
  }
  return out;
}
function resolved(doc, prom, opts) {
  const d = defaults(doc); const out = {};
  for (const [k, v] of Object.entries(d)) {
    const all = opts && opts[k] ? opts[k] : [];
    const val = v.value === "$__all" || (Array.isArray(v.value) && v.value.includes("$__all")) ? (all.length ? all : [".*"]) : v.value;
    out[k] = Array.isArray(val) ? (val.length > 1 ? "(" + val.join("|") + ")" : val[0] ?? "") : val;
  }
  return out;
}
/** Remplace $var, ${var}, [[var]] et les variables globales ($__rate_interval, $__interval, $__range). */
export function interpolate(expr, vars) {
  const glob = { __rate_interval: "1m", __interval: "15s", __range: "1h", __range_s: "3600" };
  const val = (n) => { if (n in glob) return glob[n]; const v = vars[n]; if (v === undefined) return "$" + n; return typeof v === "object" && v !== null && "value" in v ? (Array.isArray(v.value) ? v.value.join("|") : v.value === "$__all" ? ".*" : v.value) : v; };
  return String(expr).replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::[a-z]+)?\}|\[\[([A-Za-z_][A-Za-z0-9_]*)\]\]|\$([A-Za-z_][A-Za-z0-9_]*)/g, (_, a, b, c) => val(a || b || c));
}

/* ------------------------------------------------------------------ calcul */
const legend = (fmt, l) => (fmt && fmt !== "__auto" ? fmt.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (_, k) => l[k] ?? "") : fmtLabels(l));
/** Calcule chaque panneau : { panel, kind, series: [{ name, points: [[t, v]], last }], error }. */
export function evaluateDashboard(doc, prom, choice = {}) {
  const opts = variableOptions(doc, prom); const vars = resolved(doc, prom, opts);
  for (const [k, v] of Object.entries(choice)) vars[k] = Array.isArray(v) ? (v.length > 1 ? "(" + v.join("|") + ")" : v[0]) : v;
  const out = [];
  for (const p of flatPanels(doc.panels || [])) {
    if (!isMap(p)) continue;
    const res = { panel: p, kind: p.type, series: [], error: null };
    if (p.type === "row" || p.type === "text") { out.push(res); continue; }
    for (const t of p.targets || []) {
      if (!t.expr || t.hide) continue;
      const expr = interpolate(t.expr, vars);
      try {
        if (p.type === "timeseries" || p.type === "barchart" || p.type === "heatmap") {
          const bySig = new Map();
          for (let x = NOW - RANGE; x <= NOW; x += STEP) {
            const r = prom.query(expr, x);
            const rows = r.type === "scalar" ? [{ l: {}, v: r.result }] : r.result;
            for (const row of rows) { const k = JSON.stringify(row.l); if (!bySig.has(k)) bySig.set(k, { name: legend(t.legendFormat, row.l), labels: row.l, points: [] }); bySig.get(k).points.push([x, row.v]); }
          }
          for (const s of bySig.values()) { s.last = s.points.length ? s.points[s.points.length - 1][1] : null; res.series.push(s); }
        } else {
          const r = prom.query(expr);
          const rows = r.type === "scalar" ? [{ l: {}, v: r.result }] : r.result;
          for (const row of rows) res.series.push({ name: legend(t.legendFormat, row.l), labels: row.l, points: [[NOW, row.v]], last: row.v });
        }
      } catch (e) { if (e instanceof PromErr) res.error = "bad_data: " + e.message; else throw e; }
    }
    out.push(res);
  }
  return { panels: out, options: opts, vars };
}

/* ------------------------------------------------------------------ unités et seuils */
const trim = (n, d) => String(+n.toFixed(d));
/** Formate une valeur comme Grafana pour une unité donnée. */
export function formatUnit(v, unit = "short", decimals) {
  if (v === null || v === undefined || Number.isNaN(v)) return "No data";
  const d = (x) => (decimals !== undefined ? x.toFixed(decimals) : trim(x, Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2));
  const scaled = (x, base, units) => { let i = 0; while (Math.abs(x) >= base && i < units.length - 1) { x /= base; i++; } return d(x) + " " + units[i]; };
  switch (unit) {
    case "percent": return d(v) + "%";
    case "percentunit": return d(v * 100) + "%";
    case "s": return Math.abs(v) < 1 ? d(v * 1000) + " ms" : Math.abs(v) < 60 ? d(v) + " s" : Math.abs(v) < 3600 ? d(v / 60) + " min" : d(v / 3600) + " hour";
    case "ms": return Math.abs(v) < 1000 ? d(v) + " ms" : d(v / 1000) + " s";
    case "bytes": return scaled(v, 1024, ["B", "KiB", "MiB", "GiB", "TiB"]);
    case "decbytes": return scaled(v, 1000, ["B", "kB", "MB", "GB", "TB"]);
    case "reqps": return d(v) + " req/s";
    case "ops": return d(v) + " ops/s";
    case "bps": return scaled(v, 1000, ["b/s", "kb/s", "Mb/s", "Gb/s"]);
    case "Bps": return scaled(v, 1000, ["B/s", "kB/s", "MB/s", "GB/s"]);
    case "celsius": return d(v) + "°C";
    case "none": return d(v);
    default: { const a = Math.abs(v); return a >= 1e9 ? d(v / 1e9) + " Bil" : a >= 1e6 ? d(v / 1e6) + " Mil" : a >= 1e3 ? d(v / 1e3) + " K" : d(v); }
  }
}
/** Couleur du seuil atteint (mode absolu) ou en pourcentage du min/max. */
export function thresholdColor(p, v) {
  const fc = ((p.fieldConfig || {}).defaults || {}); const th = fc.thresholds || {}; const steps = th.steps || [{ color: "green", value: null }, { color: "red", value: 80 }];
  if (v === null || v === undefined || Number.isNaN(v)) return "gray";
  const x = th.mode === "percentage" ? ((v - (fc.min ?? 0)) / (((fc.max ?? 100) - (fc.min ?? 0)) || 1)) * 100 : v;
  let c = steps[0] ? steps[0].color : "green";
  for (const s of steps.slice(1)) if (typeof s.value === "number" && x >= s.value) c = s.color;
  return c;
}
/** Valeur réduite d'une série (calcs : lastNotNull, mean, max, min, last, first, sum). */
export function reduce(series, calcs = ["lastNotNull"]) {
  const vals = series.points.map((p) => p[1]).filter((v) => v !== null && !Number.isNaN(v));
  if (!vals.length) return null;
  switch (calcs[0]) { case "mean": return vals.reduce((a, b) => a + b, 0) / vals.length; case "max": return Math.max(...vals); case "min": return Math.min(...vals); case "sum": return vals.reduce((a, b) => a + b, 0); case "first": case "firstNotNull": return vals[0]; default: return vals[vals.length - 1]; }
}
