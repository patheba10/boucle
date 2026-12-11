/* Prometheus simulé : configuration de collecte, cibles et up, format d'exposition, node_exporter ; Alertmanager
   (configuration, routage, inhibitions, silences, amtool). */
import test from "node:test";
import assert from "node:assert/strict";
import { createShell, evaluate } from "../../public/assets/js/lib/shell/shell.js";
import { parseConfig, parseExposition } from "../../public/assets/js/lib/prom/scrape.js";
import { parseAmConfig, routeFor } from "../../public/assets/js/lib/prom/alertmanager.js";
import { DEFAULT_CONFIG } from "../../public/assets/js/lib/prom/cli.js";
import { AM_DEFAULT } from "../../public/assets/js/lib/prom/alertmanager.js";
import * as cours from "../../public/content/courses/exploitation/prometheus.js";

const ok = (sh, checks) => evaluate(sh, checks).every((x) => x.ok);
const ALERTES = `groups:
  - name: boutique
    rules:
      - alert: TauxErreursEleve
        expr: sum by (route) (rate(http_requests_total{code=~"5.."}[5m])) / sum by (route) (rate(http_requests_total[5m])) > 0.05
        for: 5m
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.route }} : erreurs"
      - alert: NoeudInjoignable
        expr: up{job="node"} == 0
        for: 5m
        labels:
          severity: ticket
`;
const ALERTING = DEFAULT_CONFIG.replace("scrape_configs:", "alerting:\n  alertmanagers:\n    - static_configs:\n        - targets: [\"localhost:9093\"]\n\nscrape_configs:");
const AM = `route:
  receiver: equipe
  group_by: [alertname]
  routes:
    - matchers: ['severity="page"']
      receiver: astreinte
receivers:
  - name: equipe
    webhook_configs:
      - url: http://localhost:5001/
  - name: astreinte
    webhook_configs:
      - url: http://localhost:5001/page
inhibit_rules:
  - source_matchers: ['severity="page"']
    target_matchers: ['severity="ticket"']
`;

test("prometheus.yml : validation au format de Prometheus", () => {
  assert.deepEqual(parseConfig(DEFAULT_CONFIG).errors, []);
  const e = (y) => parseConfig(y, "p.yml").errors.join("\n");
  assert.match(e("scrape_configs:\n  - job_name: a\n  - job_name: a\n"), /found multiple scrape configs with job name "a"/);
  assert.match(e("scrape_configs:\n  - job_name: a\n    static_configs:\n      - targets: [\"http://localhost:9100\"]\n"), /"http:\/\/localhost:9100" is not a valid hostname/);
  assert.match(e("scrape_configs:\n  - job_name: a\n    scrape_interval: 10s\n    scrape_timeout: 30s\n"), /scrape timeout greater than scrape interval/);
  assert.match(e("scrape_configs:\n  - job_name: a\n    target: [x]\n"), /line 3: field target not found in type config.ScrapeConfig/);
  assert.match(e("scrape_configs:\n  - static_configs: []\n"), /job_name is empty/);
});

test("format d'exposition : échantillons, labels, erreurs", () => {
  const p = parseExposition('# HELP x_total Aide.\n# TYPE x_total counter\nx_total{a="1",b="deux \\"mots\\""} 42\nup 1\n');
  assert.equal(p.samples.length, 2);
  assert.deepEqual(p.samples[0].labels, { a: "1", b: 'deux "mots"' });
  assert.equal(p.types.x_total, "counter");
  assert.match(parseExposition("x_total abc\n").error, /line 1: expected float as value, got "abc"/);
  assert.match(parseExposition("# TYPE x compteur\n").error, /unknown metric type/);
});

test("cibles : flotte de démonstration, cible locale, node_exporter, labels, rechargement", () => {
  const sh = createShell({ prom: { api: true } });
  let r = sh.run("curl -s localhost:9090/api/v1/targets | jq -r '.data.activeTargets[] | [.labels.job, .labels.instance, .health] | @tsv'");
  assert.equal(r.out, "api\tapi-1:8000\tup\napi\tapi-2:8000\tup\nnode\tnode-1:9100\tup\nnode\tnode-2:9100\tup\nnode\tworker-1:9100\tdown\n");
  sh.fs.write("/etc/prometheus/prometheus.yml", DEFAULT_CONFIG + "  - job_name: local\n    static_configs:\n      - targets: [\"localhost:9100\"]\n        labels:\n          env: prod\n  - job_name: boutique\n    static_configs:\n      - targets: [\"localhost:8000\"]\n", "root");
  assert.ok(!ok(sh, { targets: { "local/localhost:9100": "down" } }), "tant que Prometheus n'est pas rechargé, la nouvelle cible n'existe pas");
  r = sh.run("sudo systemctl reload prometheus"); assert.equal(r.code, 0, r.err);
  r = sh.run("curl -s localhost:9090/api/v1/targets | jq -r '.data.activeTargets[] | select(.health == \"down\") | .lastError'");
  assert.match(r.out, /Get "http:\/\/localhost:9100\/metrics": dial tcp 127\.0\.0\.1:9100: connect: connection refused/);
  sh.run("sudo apt install -y prometheus-node-exporter");
  assert.ok(ok(sh, { targets: { "local/localhost:9100": { health: "up", labels: { env: "prod" } }, "boutique/localhost:8000": "up", "node/worker-1:9100": "down" } }));
  r = sh.run("promtool query instant http://localhost:9090 'node_memory_MemAvailable_bytes{job=\"local\"}'");
  assert.match(r.out, /node_memory_MemAvailable_bytes\{env="prod", instance="localhost:9100", job="local"\} => 2684354560/);
  r = sh.run("promtool query instant http://localhost:9090 'sum(up)'"); assert.match(r.out, /=> 6 /);
  sh.fs.write("/etc/prometheus/prometheus.yml", "scrape_configs:\n  - job_name: a\n  - job_name: a\n", "root");
  r = sh.run("sudo systemctl reload prometheus"); assert.notEqual(r.code, 0, "une configuration invalide est refusée");
  assert.ok(ok(sh, { targets: { "local/localhost:9100": "up" } }), "l'ancienne configuration reste en place");
});

test("Alertmanager : configuration, routes, alertes reçues, inhibition, silence", () => {
  assert.match(parseAmConfig("route:\n  receiver: x\nreceivers:\n  - name: y\n").errors[0], /undefined receiver "x" used in route/);
  assert.match(parseAmConfig("route:\n  group_by: [a]\nreceivers:\n  - name: y\n").errors[0], /root route must specify a default receiver/);
  assert.match(parseAmConfig("route:\n  receiver: y\n  routes:\n    - matchers: [severity==page]\n      receiver: y\nreceivers:\n  - name: y\n").errors[0], /bad matcher format/);
  assert.match(parseAmConfig("route:\n  receiver: y\nreceivers:\n  - name: y\n    email_configs:\n      - to: a@b.c\n").errors[0], /no global SMTP smarthost set/);
  const cfg = parseAmConfig(AM).config;
  assert.deepEqual(routeFor(cfg.root, { severity: "page" }).map((x) => x.receiver), ["astreinte"]);
  assert.deepEqual(routeFor(cfg.root, { severity: "ticket" }).map((x) => x.receiver), ["equipe"]);

  const sh = createShell({ prom: { alertmanager: true }, files: { "/etc/prometheus/rules/alertes.yml": ALERTES } });
  let r = sh.run("amtool alert query --alertmanager.url=http://localhost:9093");
  assert.equal(r.out, "Alertname  Starts At  Summary  State\n", "sans alerting dans prometheus.yml, rien n'arrive");
  sh.fs.write("/etc/prometheus/prometheus.yml", ALERTING, "root"); sh.run("sudo systemctl reload prometheus");
  assert.ok(ok(sh, { alertmanager: { running: true, received: ["TauxErreursEleve", "NoeudInjoignable"], notified: { equipe: ["TauxErreursEleve", "NoeudInjoignable"] } } }));
  sh.fs.write("/etc/prometheus/alertmanager.yml", AM, "root");
  r = sh.run("amtool check-config /etc/prometheus/alertmanager.yml");
  assert.equal(r.out, "Checking '/etc/prometheus/alertmanager.yml'  SUCCESS\nFound:\n - route\n - 1 inhibit rules\n - 2 receivers\n - 0 templates\n\n");
  r = sh.run("amtool config routes --config.file=/etc/prometheus/alertmanager.yml");
  assert.equal(r.out, 'Routing tree:\n└── default-route  receiver: equipe\n    └── {severity="page"}  receiver: astreinte\n');
  r = sh.run("amtool config routes test --config.file=/etc/prometheus/alertmanager.yml severity=page"); assert.equal(r.out, "astreinte\n");
  r = sh.run("amtool config routes test --config.file=/etc/prometheus/alertmanager.yml --verify.receivers=equipe severity=page"); assert.equal(r.code, 1);
  assert.ok(!ok(sh, { alertmanager: { routes: { "severity=page": "astreinte" } } }), "la nouvelle configuration n'est pas chargée avant le redémarrage");
  sh.run("sudo systemctl restart prometheus-alertmanager");
  assert.ok(ok(sh, { alertmanager: { routes: { "severity=page": "astreinte" }, notified: { astreinte: ["TauxErreursEleve"] }, inhibited: ["NoeudInjoignable"] } }));
  r = sh.run("amtool silence add alertname=TauxErreursEleve --comment='correctif en cours' -d 2h --alertmanager.url=http://localhost:9093");
  assert.match(r.out, /^[0-9a-f]{8}-/);
  assert.ok(ok(sh, { alertmanager: { silenced: ["TauxErreursEleve"] } }));
  r = sh.run("amtool alert query --alertmanager.url=http://localhost:9093"); assert.doesNotMatch(r.out, /TauxErreursEleve/);
  sh.fs.write("/etc/prometheus/alertmanager.yml", "route:\n  receiver: absent\nreceivers: []\n", "root");
  r = sh.run("sudo systemctl restart prometheus-alertmanager"); assert.notEqual(r.code, 0);
  r = sh.run("amtool alert query --alertmanager.url=http://localhost:9093"); assert.match(r.err, /connection refused/);
});

test("le cours reprend les configurations par défaut du serveur simulé", () => {
  assert.equal(cours.DEFAULT_CONFIG, DEFAULT_CONFIG);
  assert.equal(cours.AM_DEFAULT, AM_DEFAULT);
});
