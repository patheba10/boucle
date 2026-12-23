/* Grafana simulé : lecture des tableaux de bord, variables, calcul des panneaux, unités et seuils, aperçu ;
   grafana-server, provisionnement, API, critères. */
import test from "node:test";
import assert from "node:assert/strict";
import { createShell, evaluate } from "../../public/assets/js/lib/shell/shell.js";
import { readDashboard, interpolate, variableOptions, evaluateDashboard, formatUnit, thresholdColor } from "../../public/assets/js/lib/grafana/dashboard.js";
import { dashboardHTML } from "../../public/assets/js/lib/grafana/view.js";

const ok = (sh, checks) => evaluate(sh, checks).every((x) => x.ok);
const D = {
  title: "Boutique", uid: "boutique",
  templating: { list: [{ name: "instance", type: "query", query: "label_values(up{job=\"api\"}, instance)", includeAll: true, multi: true, current: { value: "$__all" } }] },
  panels: [
    { id: 1, type: "stat", title: "Taux d'erreurs", gridPos: { x: 0, y: 0, w: 8, h: 4 }, targets: [{ expr: 'sum(rate(http_requests_total{code=~"5..",instance=~"$instance"}[5m])) / sum(rate(http_requests_total{instance=~"$instance"}[5m]))' }], fieldConfig: { defaults: { unit: "percentunit", thresholds: { mode: "absolute", steps: [{ color: "green", value: null }, { color: "red", value: 0.05 }] } } } },
    { id: 2, type: "timeseries", title: "Requêtes par route", gridPos: { x: 8, y: 0, w: 16, h: 8 }, targets: [{ expr: "sum by (route) (rate(http_requests_total{instance=~\"$instance\"}[$__rate_interval]))", legendFormat: "{{route}}" }], fieldConfig: { defaults: { unit: "reqps" } } }
  ]
};
const J = JSON.stringify(D, null, 2);

test("lecture : erreurs bloquantes et avertissements", () => {
  assert.deepEqual(readDashboard(J).errors, []);
  assert.match(readDashboard("{ \"title\": \"x\", }").errors[0], /^JSON invalide/);
  assert.deepEqual(readDashboard('{"panels": []}').errors, ["Dashboard title cannot be empty"]);
  const e = readDashboard(JSON.stringify({ title: "x", panels: [{ type: "graph", gridPos: { x: 0, y: 0, w: 6, h: 4 }, targets: [{ expr: "up" }] }, { type: "stat", title: "a", gridPos: { x: 20, y: 0, w: 6, h: 4 }, targets: [{ expr: "up{job=\"$job\"}" }] }, { type: "stat", title: "b", gridPos: { x: 0, y: 0, w: 6, h: 4 }, targets: [{ expr: "rate(x[5m]" }] }] })).errors;
  assert.ok(e.some((x) => /Panel plugin not found: graph/.test(x)));
  assert.ok(e.some((x) => /déborde de la grille \(x \+ w = 26/.test(x)));
  assert.ok(e.some((x) => /variable \$job utilisée mais non déclarée/.test(x)));
  assert.ok(e.some((x) => /bad_data: .*parse error/.test(x)));
  const w = readDashboard(JSON.stringify({ title: "x", panels: [{ type: "stat", gridPos: { x: 0, y: 0, w: 12, h: 4 }, targets: [{ expr: "up" }] }, { type: "stat", title: "b", gridPos: { x: 6, y: 2, w: 12, h: 4 }, targets: [{ expr: "up" }], fieldConfig: { defaults: { unit: "furlongs" } } }] })).warnings;
  assert.ok(w.some((x) => /sans titre/.test(x)) && w.some((x) => /se chevauchent/.test(x)) && w.some((x) => /unité « furlongs »/.test(x)));
  assert.equal(readDashboard(JSON.stringify({ dashboard: D, overwrite: true })).doc.uid, "boutique", "la forme de l'API est acceptée");
});

test("variables, calcul des panneaux, unités et seuils", () => {
  const sh = createShell({ prom: {} }); const P = sh.prom.P;
  assert.deepEqual(variableOptions(D, P).instance, ["api-1:8000", "api-2:8000"]);
  assert.equal(interpolate('up{instance=~"$instance"}[$__rate_interval] ${instance} [[instance]]', { instance: "a" }), 'up{instance=~"a"}[1m] a a');
  const ev = evaluateDashboard(D, P);
  const stat = ev.panels[0]; assert.equal(stat.series.length, 1); assert.ok(Math.abs(stat.series[0].last - 0.0735) < 0.001);
  assert.equal(thresholdColor(D.panels[0], stat.series[0].last), "red");
  const ts = ev.panels[1]; assert.deepEqual(ts.series.map((s) => s.name), ["/health", "/panier", "/produits"]); assert.equal(ts.series[0].points.length, 61);
  const one = evaluateDashboard(D, P, { instance: "api-1:8000" }).panels[1].series.find((s) => s.name === "/produits");
  assert.ok(Math.abs(one.last - 12.3) < 0.01, "le choix d'une instance filtre la requête");
  assert.equal(formatUnit(0.0735, "percentunit"), "7.35%");
  assert.equal(formatUnit(0.42, "s"), "420 ms");
  assert.equal(formatUnit(3.5e9, "bytes"), "3.26 GiB");
  assert.equal(formatUnit(24.6, "reqps"), "24.6 req/s");
  assert.equal(formatUnit(12500), "12.5 K");
  assert.equal(formatUnit(null), "No data");
  const html = dashboardHTML(J, P);
  assert.match(html, /<polyline/); assert.match(html, /7\.35%/); assert.match(html, /grid-column:9 \/ span 16/);
  assert.match(dashboardHTML("{", P), /Grafana refuserait/);
});

test("grafana-server : installation, provisionnement, API, journal", () => {
  const sh = createShell({ prom: {} });
  let r = sh.run("sudo apt install -y grafana"); assert.equal(r.code, 0, r.err);
  r = sh.run("curl -s localhost:3000/api/health"); assert.notEqual(r.code, 0, "le paquet installé ne démarre pas tout seul");
  sh.fs.write("/etc/grafana/provisioning/datasources/prometheus.yaml", "apiVersion: 1\ndatasources:\n  - name: Prometheus\n    type: prometheus\n    uid: prometheus\n    url: http://localhost:9090\n    access: proxy\n    isDefault: true\n", "root");
  sh.fs.write("/etc/grafana/provisioning/dashboards/boucle.yaml", "apiVersion: 1\nproviders:\n  - name: boucle\n    folder: Boutique\n    type: file\n    options:\n      path: /var/lib/grafana/dashboards\n", "root");
  sh.fs.write("/var/lib/grafana/dashboards/boutique.json", J, "root");
  sh.fs.write("/var/lib/grafana/dashboards/casse.json", '{"title": "x", "panels": [{"type": "graph"}]}', "root");
  r = sh.run("sudo systemctl enable --now grafana-server"); assert.equal(r.code, 0, r.err);
  r = sh.run("curl -s localhost:3000/api/health | jq -r .database"); assert.equal(r.out, "ok\n");
  r = sh.run("curl -s -u admin:admin localhost:3000/api/search | jq -r '.[] | [.uid, .title, .folderTitle] | @tsv'"); assert.equal(r.out, "boutique\tBoutique\tBoutique\n");
  r = sh.run("curl -s localhost:3000/api/datasources/uid/prometheus/health | jq -r .status"); assert.equal(r.out, "OK\n");
  r = sh.run("sudo journalctl -u grafana-server --no-pager"); assert.match(r.out, /failed to load dashboard from .*casse\.json/);
  assert.ok(ok(sh, { grafana: { running: true, datasources: { Prometheus: { type: "prometheus", url: "http://localhost:9090", isDefault: true, healthy: true } }, dashboards: { boutique: { title: "Boutique", folder: "Boutique", minPanels: 2, noErrors: true } } } }));
  sh.fs.write("/etc/grafana/provisioning/datasources/autre.yaml", "apiVersion: 1\ndatasources:\n  - name: Autre\n    type: prometheus\n    url: http://localhost:9091\n    isDefault: true\n", "root");
  r = sh.run("sudo systemctl restart grafana-server"); assert.notEqual(r.code, 0);
  r = sh.run("sudo journalctl -u grafana-server --no-pager"); assert.match(r.out, /Only one datasource per organization can be marked as default/);
});

test("critère dashboard : panneaux, requêtes équivalentes, variables", () => {
  const sh = createShell({ prom: {}, files: { "/home/eleve/boutique.json": J } });
  assert.ok(ok(sh, { dashboard: { file: "~/boutique.json", title: "Boutique", minPanels: 2, panels: [
    { type: "stat", unit: "percentunit", thresholds: [0.05], same: 'sum(rate(http_requests_total{code=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))' },
    { type: "timeseries", legend: "{{route}}", uses: "instance", same: "sum by (route) (rate(http_requests_total[1m]))" }],
    variables: [{ name: "instance", query: "label_values(up{job=\"api\"}, instance)", includeAll: true, multi: true }] } }));
  assert.ok(!ok(sh, { dashboard: { file: "~/boutique.json", panels: [{ type: "stat", same: "sum(rate(http_requests_total[5m]))" }] } }));
});
