/* Aperçu d'un tableau de bord Grafana : grille de 24 colonnes, séries temporelles en SVG, stat, jauge, barres,
   tableau, texte. Calcul dans dashboard.js ; les couleurs suivent la palette classique de Grafana. */
import { readDashboard, evaluateDashboard, formatUnit, thresholdColor, reduce } from "./dashboard.js";
import { NOW } from "../prom/promql.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const NAMED = { green: "#73bf69", "dark-green": "#37872d", "semi-dark-green": "#56a64b", red: "#f2495c", "dark-red": "#c4162a", "semi-dark-red": "#e02f44", orange: "#ff9830", "dark-orange": "#fa6400", yellow: "#fade2a", "dark-yellow": "#e0b400", blue: "#5794f2", "dark-blue": "#1f60c4", purple: "#b877d9", text: "#ccccdc", gray: "#8e8e8e", transparent: "transparent" };
const color = (c) => NAMED[c] || (/^#[0-9a-f]{3,8}$/i.test(c || "") || /^rgba?\(/.test(c || "") ? c : NAMED.green);
const PALETTE = ["#73bf69", "#f2cc0c", "#5794f2", "#ff780a", "#f2495c", "#b877d9", "#8ab8ff", "#ffb357"];
const unitOf = (p) => ((p.fieldConfig || {}).defaults || {}).unit || "short";
const decOf = (p) => ((p.fieldConfig || {}).defaults || {}).decimals;
const hhmm = (t) => new Date(t * 1000).toISOString().slice(11, 16);

function timeseries(r) {
  const p = r.panel; const S = r.series.filter((s) => s.points.length);
  if (!S.length) return '<div class="gf-nodata">No data</div>';
  const all = S.flatMap((s) => s.points.map((x) => x[1])).filter((v) => Number.isFinite(v));
  const fc = (p.fieldConfig || {}).defaults || {};
  let lo = fc.min ?? Math.min(0, ...all), hi = fc.max ?? Math.max(...all) * 1.12;
  if (hi === lo) hi = lo + 1;
  const W = 300, H = 90, t0 = NOW - 3600;
  const xy = (t, v) => ((t - t0) / 3600 * W).toFixed(1) + "," + (H - ((v - lo) / (hi - lo)) * H).toFixed(1);
  const lines = S.slice(0, 8).map((s, i) => '<polyline fill="none" stroke="' + PALETTE[i % PALETTE.length] + '" stroke-width="1.6" vector-effect="non-scaling-stroke" points="' + s.points.filter((x) => Number.isFinite(x[1])).map((x) => xy(x[0], x[1])).join(" ") + '"/>').join("");
  const steps = ((fc.thresholds || {}).steps || []).filter((s) => typeof s.value === "number" && s.value > lo && s.value < hi);
  const thr = ((fc.custom || {}).thresholdsStyle || {}).mode && fc.custom.thresholdsStyle.mode !== "off" ? steps.map((s) => '<line x1="0" x2="' + W + '" y1="' + (H - ((s.value - lo) / (hi - lo)) * H).toFixed(1) + '" y2="' + (H - ((s.value - lo) / (hi - lo)) * H).toFixed(1) + '" stroke="' + color(s.color) + '" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>').join("") : "";
  return '<div class="gf-ts"><div class="gf-axis"><span>' + esc(formatUnit(hi, unitOf(p), decOf(p))) + "</span><span>" + esc(formatUnit(lo, unitOf(p), decOf(p))) + '</span></div><svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(p.title || "Graphique") + '">' + thr + lines + '</svg></div><div class="gf-time"><span>' + hhmm(t0) + "</span><span>" + hhmm(NOW - 1800) + "</span><span>" + hhmm(NOW) + "</span></div>" +
    '<ul class="gf-legend">' + S.slice(0, 8).map((s, i) => '<li><i style="background:' + PALETTE[i % PALETTE.length] + '"></i>' + esc(s.name) + " <b>" + esc(formatUnit(s.last, unitOf(p), decOf(p))) + "</b></li>").join("") + (S.length > 8 ? "<li>+" + (S.length - 8) + " séries</li>" : "") + "</ul>";
}
function stat(r) {
  const p = r.panel; if (!r.series.length) return '<div class="gf-nodata">No data</div>';
  const calcs = ((p.options || {}).reduceOptions || {}).calcs;
  const mode = (p.options || {}).colorMode || "value";
  return '<div class="gf-stats">' + r.series.slice(0, 6).map((s) => {
    const v = reduce(s, calcs); const c = color(thresholdColor(p, v));
    return '<div class="gf-stat"' + (mode === "background" ? ' style="background:' + c + ';color:#111"' : "") + "><b" + (mode === "value" ? ' style="color:' + c + '"' : "") + ">" + esc(formatUnit(v, unitOf(p), decOf(p))) + "</b>" + (r.series.length > 1 ? "<span>" + esc(s.name) + "</span>" : "") + "</div>";
  }).join("") + "</div>";
}
function gauge(r) {
  const p = r.panel; if (!r.series.length) return '<div class="gf-nodata">No data</div>';
  const fc = (p.fieldConfig || {}).defaults || {}; const lo = fc.min ?? 0; const hi = fc.max ?? 100;
  const calcs = ((p.options || {}).reduceOptions || {}).calcs;
  return '<div class="gf-stats">' + r.series.slice(0, 4).map((s) => {
    const v = reduce(s, calcs); const f = Math.max(0, Math.min(1, ((v ?? lo) - lo) / ((hi - lo) || 1))); const c = color(thresholdColor(p, v));
    const a = Math.PI * (1 - f); const x = 50 + 40 * Math.cos(a), y = 50 - 40 * Math.sin(a);
    return '<div class="gf-gauge"><svg viewBox="0 0 100 58"><path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke="rgba(204,204,220,.15)" stroke-width="9"/>' + (f > 0 ? '<path d="M10 50 A40 40 0 0 1 ' + x.toFixed(2) + " " + y.toFixed(2) + '" fill="none" stroke="' + c + '" stroke-width="9"/>' : "") + '<text x="50" y="48" text-anchor="middle" fill="' + c + '">' + esc(formatUnit(v, unitOf(p), decOf(p))) + "</text></svg>" + (r.series.length > 1 ? "<span>" + esc(s.name) + "</span>" : "") + "</div>";
  }).join("") + "</div>";
}
function bargauge(r) {
  const p = r.panel; if (!r.series.length) return '<div class="gf-nodata">No data</div>';
  const fc = (p.fieldConfig || {}).defaults || {}; const vals = r.series.map((s) => reduce(s, ((p.options || {}).reduceOptions || {}).calcs));
  const lo = fc.min ?? 0; const hi = fc.max ?? Math.max(...vals.filter(Number.isFinite), 1);
  return '<div class="gf-bars">' + r.series.slice(0, 10).map((s, i) => { const v = vals[i]; const f = Math.max(0, Math.min(1, ((v ?? lo) - lo) / ((hi - lo) || 1))); return '<div class="gf-bar"><span>' + esc(s.name) + '</span><div><i style="width:' + (f * 100).toFixed(1) + "%;background:" + color(thresholdColor(p, v)) + '"></i></div><b>' + esc(formatUnit(v, unitOf(p), decOf(p))) + "</b></div>"; }).join("") + "</div>";
}
function table(r) {
  const p = r.panel; if (!r.series.length) return '<div class="gf-nodata">No data</div>';
  const cols = [...new Set(r.series.flatMap((s) => Object.keys(s.labels).filter((k) => k !== "__name__")))];
  return '<div class="gf-table"><table><thead><tr>' + cols.map((c) => "<th>" + esc(c) + "</th>").join("") + "<th>Value</th></tr></thead><tbody>" + r.series.slice(0, 20).map((s) => "<tr>" + cols.map((c) => "<td>" + esc(s.labels[c] ?? "") + "</td>").join("") + '<td style="color:' + color(thresholdColor(p, s.last)) + '">' + esc(formatUnit(s.last, unitOf(p), decOf(p))) + "</td></tr>").join("") + "</tbody></table></div>";
}

/** Aperçu complet : erreurs, avertissements, variables, puis la grille des panneaux. */
export function dashboardHTML(text, prom) {
  const d = readDashboard(text);
  if (d.errors.length || !d.doc) return '<div class="gf"><div class="gf-err"><b>' + d.errors.length + " erreur" + (d.errors.length > 1 ? "s" : "") + " : Grafana refuserait ce tableau de bord</b><ul>" + d.errors.map((e) => "<li>" + esc(e) + "</li>").join("") + "</ul></div></div>";
  const ev = evaluateDashboard(d.doc, prom);
  const vars = ((d.doc.templating || {}).list || []).filter((v) => v && v.name && v.hide !== 2);
  let out = '<div class="gf"><div class="gf-head"><b>' + esc(d.doc.title) + '</b><span class="gf-range">Last 1 hour</span></div>';
  if (vars.length) out += '<div class="gf-vars">' + vars.map((v) => '<span class="gf-var"><em>' + esc(v.label || v.name) + "</em>" + esc((ev.options[v.name] || []).length ? (v.includeAll ? "All" : ev.options[v.name][0]) : "—") + (ev.options[v.name] && ev.options[v.name].length ? "<small>" + ev.options[v.name].length + " valeur" + (ev.options[v.name].length > 1 ? "s" : "") + "</small>" : "") + "</span>").join("") + "</div>";
  if (d.warnings.length) out += '<div class="gf-warn"><ul>' + d.warnings.map((w) => "<li>" + esc(w) + "</li>").join("") + "</ul></div>";
  const rows = Math.max(1, ...ev.panels.map((r) => (r.panel.gridPos ? r.panel.gridPos.y + r.panel.gridPos.h : 1)));
  out += '<div class="gf-scroll"><div class="gf-grid" style="grid-template-rows:repeat(' + rows + ',18px)">';
  for (const r of ev.panels) {
    const p = r.panel; const g = p.gridPos || { x: 0, y: 0, w: 12, h: 8 };
    const pos = "grid-column:" + (g.x + 1) + " / span " + Math.min(g.w, 24 - g.x) + ";grid-row:" + (g.y + 1) + " / span " + g.h;
    if (p.type === "row") { out += '<div class="gf-row" style="' + pos + '">' + esc(p.title || "Row") + "</div>"; continue; }
    const body = r.error ? '<div class="gf-perr">' + esc(r.error) + "</div>" : p.type === "timeseries" || p.type === "barchart" ? timeseries(r) : p.type === "stat" ? stat(r) : p.type === "gauge" ? gauge(r) : p.type === "bargauge" ? bargauge(r) : p.type === "table" ? table(r) : p.type === "text" ? '<div class="gf-text">' + esc((p.options || {}).content || "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>") + "</div>" : '<div class="gf-nodata">Panneau « ' + esc(p.type) + " » : aperçu non simulé</div>";
    out += '<section class="gf-panel" style="' + pos + '"><h4>' + esc(p.title || "") + "</h4>" + body + "</section>";
  }
  return out + "</div></div></div>";
}
