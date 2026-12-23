/* Collecte Prometheus simulée : lecture et validation de prometheus.yml, cibles (static_configs), santé de chaque
   cible et séries collectées. Les cibles de la flotte de démonstration (api-1, node-1…) gardent leurs séries
   déterministes ; une cible locale (localhost) est vraiment interrogée sur son /metrics par le réseau simulé,
   et sa réponse est lue au format d'exposition de Prometheus. Testé dans tests/unit/prom-collecte.test.mjs. */
import { load, CORE_SCHEMA } from "../../vendor/js-yaml.mjs";
import { httpFor } from "../shell/commands.js";
import { NOW } from "./promql.js";

const DUR = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400, w: 604800 };
export const dur = (s) => { if (s === undefined || s === null || s === "") return null; const m = /^(\d+)(ms|s|m|h|d|w)$/.exec(String(s)); return m ? +m[1] * DUR[m[2]] : NaN; };
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const lineOf = (text, key) => { const i = text.split("\n").findIndex((l) => new RegExp("^\\s*-?\\s*" + key + ":").test(l)); return i < 0 ? "?" : i + 1; };

const SCRAPE_FIELDS = ["job_name", "scrape_interval", "scrape_timeout", "metrics_path", "scheme", "static_configs", "honor_labels", "honor_timestamps", "params", "relabel_configs", "metric_relabel_configs", "basic_auth", "authorization", "tls_config", "kubernetes_sd_configs", "file_sd_configs", "dns_sd_configs", "ec2_sd_configs", "sample_limit", "label_limit", "follow_redirects", "enable_http2"];
const TOP_FIELDS = ["global", "rule_files", "scrape_configs", "alerting", "remote_write", "remote_read", "storage", "tracing", "scrape_config_files"];

/** Lit prometheus.yml : { config, errors } ; messages au format de Prometheus 2.55. */
export function parseConfig(text, file = "prometheus.yml") {
  let doc;
  try { doc = load(text, { schema: CORE_SCHEMA }); }
  catch (e) { return { errors: ["parsing YAML file " + file + ": yaml: line " + ((e.mark && e.mark.line + 1) || "?") + ": " + (e.reason || e.message)] }; }
  doc = doc || {};
  if (!isMap(doc)) return { errors: ["parsing YAML file " + file + ": yaml: unmarshal errors:\n  line 1: cannot unmarshal !!" + (Array.isArray(doc) ? "seq" : "str") + " into config.plain"] };
  const errs = [];
  const fail = (m) => errs.push("parsing YAML file " + file + ": " + m);
  for (const k of Object.keys(doc)) if (!TOP_FIELDS.includes(k)) fail("yaml: unmarshal errors:\n  line " + lineOf(text, k) + ": field " + k + " not found in type config.plain");
  const g = doc.global || {};
  const gi = dur(g.scrape_interval) ?? 60, gt = dur(g.scrape_timeout) ?? 10;
  for (const k of ["scrape_interval", "scrape_timeout", "evaluation_interval"]) if (g[k] !== undefined && Number.isNaN(dur(g[k]))) fail('not a valid duration string: "' + g[k] + '"');
  const jobs = []; const seen = new Set();
  if (doc.scrape_configs !== undefined && !Array.isArray(doc.scrape_configs)) fail("yaml: unmarshal errors:\n  line " + lineOf(text, "scrape_configs") + ": cannot unmarshal !!map into []*config.ScrapeConfig");
  for (const sc of Array.isArray(doc.scrape_configs) ? doc.scrape_configs : []) {
    if (!isMap(sc)) { fail("yaml: unmarshal errors: scrape_configs: une entrée doit être un dictionnaire (- job_name: …)"); continue; }
    for (const k of Object.keys(sc)) if (!SCRAPE_FIELDS.includes(k)) fail("yaml: unmarshal errors:\n  line " + lineOf(text, k) + ": field " + k + " not found in type config.ScrapeConfig");
    if (!sc.job_name) { fail("job_name is empty"); continue; }
    if (seen.has(sc.job_name)) fail('found multiple scrape configs with job name "' + sc.job_name + '"');
    seen.add(sc.job_name);
    const interval = dur(sc.scrape_interval) ?? gi; const timeout = dur(sc.scrape_timeout) ?? Math.min(gt, interval);
    if (Number.isNaN(interval) || Number.isNaN(timeout)) { fail('not a valid duration string: "' + (Number.isNaN(interval) ? sc.scrape_interval : sc.scrape_timeout) + '"'); continue; }
    if (timeout > interval) fail('scrape timeout greater than scrape interval for scrape config with job name "' + sc.job_name + '"');
    const scheme = sc.scheme || "http";
    if (!["http", "https"].includes(scheme)) fail('unknown scrape config scheme: "' + scheme + '"');
    const path = sc.metrics_path || "/metrics";
    const targets = [];
    for (const st of sc.static_configs || []) {
      if (!isMap(st)) { fail("yaml: unmarshal errors: static_configs attend une liste de { targets: […] }"); continue; }
      for (const k of Object.keys(st)) if (!["targets", "labels"].includes(k)) fail("yaml: unmarshal errors:\n  line " + lineOf(text, k) + ": field " + k + " not found in type targetgroup.plain");
      for (const t of [].concat(st.targets || [])) {
        const a = String(t);
        if (/^[a-z]+:\/\//.test(a) || a.includes("/")) { fail('"' + a + '" is not a valid hostname'); continue; }
        if (!/^[A-Za-z0-9.\-_]+(:\d+)?$/.test(a)) { fail('"' + a + '" is not a valid hostname'); continue; }
        targets.push({ address: a.includes(":") ? a : a + ":" + (scheme === "https" ? 443 : 80), labels: Object.fromEntries(Object.entries(st.labels || {}).map(([k, v]) => [k, String(v)])) });
      }
    }
    jobs.push({ job: String(sc.job_name), interval, timeout, scheme, path, targets, honorLabels: !!sc.honor_labels });
  }
  const ams = [];
  const al = (doc.alerting || {}).alertmanagers;
  for (const am of Array.isArray(al) ? al : []) for (const st of am.static_configs || []) for (const t of st.targets || []) ams.push(String(t));
  if (errs.length) return { errors: errs };
  return { config: { global: { scrapeInterval: gi, scrapeTimeout: gt }, jobs, alertmanagers: ams, ruleFiles: [].concat(doc.rule_files || []) }, errors: [] };
}

/* ------------------------------------------------------------------ format d'exposition */
const NAME = /^[a-zA-Z_:][a-zA-Z0-9_:]*$/;
/** Lit le texte d'un /metrics : { samples: [{ name, labels, value }], types, error }. */
export function parseExposition(text) {
  const samples = []; const types = {};
  const lines = String(text).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]; const l = raw.trim(); const n = i + 1;
    if (!l) continue;
    if (l.startsWith("#")) {
      const m = /^#\s+(HELP|TYPE)\s+(\S+)(?:\s+(.*))?$/.exec(l);
      if (m && m[1] === "TYPE") {
        if (!["counter", "gauge", "histogram", "summary", "untyped"].includes((m[3] || "").trim())) return { error: "text format parsing error in line " + n + ': unknown metric type "' + (m[3] || "") + '"' };
        types[m[2]] = m[3].trim();
      }
      continue;
    }
    const m = /^([^\s{]+)(\{([^}]*)\})?\s+(\S+)(\s+-?\d+)?\s*$/.exec(l);
    if (!m) return { error: "text format parsing error in line " + n + ": expected float as value, got \"\"" };
    if (!NAME.test(m[1])) return { error: "text format parsing error in line " + n + ": invalid metric name \"" + m[1] + "\"" };
    const labels = {};
    if (m[3] && m[3].trim()) {
      const re = /\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*"((?:[^"\\]|\\.)*)"\s*(,|$)/y; let pos = 0; const body = m[3];
      while (pos < body.length) {
        re.lastIndex = pos; const lm = re.exec(body);
        if (!lm) return { error: "text format parsing error in line " + n + ": unexpected end of label value \"" + body.slice(pos) + "\"" };
        labels[lm[1]] = lm[2].replace(/\\"/g, '"').replace(/\\n/g, "\n").replace(/\\\\/g, "\\"); pos = re.lastIndex;
      }
    }
    const v = m[4] === "+Inf" ? Infinity : m[4] === "-Inf" ? -Infinity : m[4] === "NaN" ? NaN : Number(m[4]);
    if (Number.isNaN(v) && m[4] !== "NaN") return { error: "text format parsing error in line " + n + ': expected float as value, got "' + m[4] + '"' };
    samples.push({ name: m[1], labels, value: v });
  }
  return { samples, types };
}
const familyOf = (name, types) => types[name] || types[name.replace(/_(bucket|count|sum|total|created)$/, "")] || (/_total$/.test(name) ? "counter" : "untyped");

/* ------------------------------------------------------------------ cibles */
const LOCAL = (sh, host) => host === "localhost" || host === "127.0.0.1" || host === sh.host;

/** Calcule les cibles et leurs séries à partir de la configuration chargée et des séries de démonstration. */
export function computeTargets(sh, config, base) {
  const byInst = {};
  for (const s of base) (byInst[s.labels.instance] = byInst[s.labels.instance] || []).push(s);
  const out = [];
  for (const j of config.jobs) {
    for (const t of j.targets) {
      const [host, port] = t.address.split(":");
      const url = j.scheme + "://" + t.address + j.path;
      const lbl = { ...t.labels, job: j.job, instance: t.labels.instance || t.address };
      const tgt = { job: j.job, address: t.address, scheme: j.scheme, path: j.path, url, labels: lbl, interval: j.interval, timeout: j.timeout, health: "down", lastError: "", series: [] };
      const relabel = (labels) => ({ ...labels, ...(j.honorLabels ? {} : { job: lbl.job, instance: lbl.instance }), ...t.labels });
      if (byInst[t.address] && !LOCAL(sh, host)) {
        // Cible de la flotte de démonstration : séries déterministes, santé donnée par sa série up.
        for (const s of byInst[t.address]) tgt.series.push({ labels: relabel(s.labels), fn: s.fn });
        const up = byInst[t.address].find((s) => s.labels.__name__ === "up");
        tgt.health = up && up.fn(NOW) === 1 ? "up" : "down";
        if (tgt.health === "down") { tgt.lastError = 'Get "' + url + '": dial tcp ' + host + ":" + port + ": connect: no route to host"; tgt.series = tgt.series.filter((s) => s.labels.__name__ === "up"); }
        out.push(tgt); continue;
      }
      const upFn = (v) => ({ labels: { __name__: "up", ...lbl }, fn: () => v });
      if (!LOCAL(sh, host) && !(sh.net && sh.net.dns && sh.net.dns[host])) {
        tgt.lastError = 'Get "' + url + '": dial tcp: lookup ' + host + " on 127.0.0.53:53: no such host";
        tgt.series.push(upFn(0)); out.push(tgt); continue;
      }
      const r = httpFor(sh, url);
      if (r.error) tgt.lastError = 'Get "' + url + '": dial tcp ' + (LOCAL(sh, host) ? "127.0.0.1" : host) + ":" + port + ": connect: connection refused";
      else if (r.status !== 200) tgt.lastError = "server returned HTTP status " + r.status + " " + ({ 404: "Not Found", 500: "Internal Server Error", 401: "Unauthorized", 403: "Forbidden" }[r.status] || "");
      else {
        const p = parseExposition(r.body);
        if (p.error) tgt.lastError = p.error;
        else {
          tgt.health = "up";
          for (const s of p.samples) {
            const fam = familyOf(s.name, p.types); const v = s.value;
            const slope = fam === "counter" || fam === "histogram" || fam === "summary" ? Math.max(0, v) / 86400 : 0;
            tgt.series.push({ labels: relabel({ __name__: s.name, ...s.labels }), fn: (tt) => Math.max(0, v + slope * (tt - NOW)) });
          }
          tgt.series.push({ labels: { __name__: "scrape_samples_scraped", ...lbl }, fn: () => p.samples.length });
        }
      }
      tgt.series.push(upFn(tgt.health === "up" ? 1 : 0));
      tgt.series.push({ labels: { __name__: "scrape_duration_seconds", ...lbl }, fn: () => (tgt.health === "up" ? 0.004 : 0) });
      out.push(tgt);
    }
  }
  return out;
}

/** Réponse de /api/v1/targets. */
export function targetsJson(targets) {
  const at = new Date(NOW * 1000 - 4000).toISOString();
  const d = (s) => (s >= 60 ? s / 60 + "m" : s + "s");
  return JSON.stringify({ status: "success", data: { activeTargets: targets.map((t) => ({ discoveredLabels: { __address__: t.address, __metrics_path__: t.path, __scheme__: t.scheme, __scrape_interval__: d(t.interval), __scrape_timeout__: d(t.timeout), job: t.job }, labels: t.labels, scrapePool: t.job, scrapeUrl: t.url, globalUrl: t.url, lastError: t.lastError, lastScrape: at, lastScrapeDuration: t.health === "up" ? 0.004 : 0.001, health: t.health, scrapeInterval: d(t.interval), scrapeTimeout: d(t.timeout) })), droppedTargets: [], droppedTargetCounts: Object.fromEntries([...new Set(targets.map((t) => t.job))].map((j) => [j, 0])) } });
}

/* ------------------------------------------------------------------ exporters locaux */
/** /metrics de node_exporter (machine d'exercice : 2 CPU, 4 Go). */
export function nodeExporterMetrics() {
  const L = [];
  const fam = (name, type, help, rows) => { L.push("# HELP " + name + " " + help, "# TYPE " + name + " " + type); for (const [l, v] of rows) L.push(name + (l ? "{" + l + "}" : "") + " " + v); };
  fam("node_cpu_seconds_total", "counter", "Seconds the CPUs spent in each mode.", ["0", "1"].flatMap((c) => [["idle", 61234.5], ["iowait", 210.3], ["system", 3120.8], ["user", 9542.1]].map(([m, v]) => ['cpu="' + c + '",mode="' + m + '"', (v * (c === "0" ? 1 : 1.04)).toFixed(2)])));
  fam("node_memory_MemTotal_bytes", "gauge", "Memory information field MemTotal_bytes.", [["", "4.123926528e+09"]]);
  fam("node_memory_MemAvailable_bytes", "gauge", "Memory information field MemAvailable_bytes.", [["", "2.684354560e+09"]]);
  fam("node_filesystem_avail_bytes", "gauge", "Filesystem space available to non-root users in bytes.", [['device="/dev/sda1",fstype="ext4",mountpoint="/"', "2.6843545600e+10"]]);
  fam("node_filesystem_size_bytes", "gauge", "Filesystem size in bytes.", [['device="/dev/sda1",fstype="ext4",mountpoint="/"', "4.2949672960e+10"]]);
  fam("node_load1", "gauge", "1m load average.", [["", "0.42"]]);
  fam("node_network_receive_bytes_total", "counter", "Network device statistic receive_bytes.", [['device="eth0"', "8.73491234e+08"]]);
  fam("node_exporter_build_info", "gauge", "A metric with a constant '1' value labeled by version, revision, branch, goversion from which node_exporter was built, and the goos and goarch for the build.", [['branch="HEAD",goarch="amd64",goos="linux",goversion="go1.22.2",revision="1.7.0",tags="netgo osusergo static_build",version="1.7.0"', "1"]]);
  return L.join("\n") + "\n";
}
/** /metrics de l'API de la boutique (instrumentée avec prometheus_client). */
export function apiMetrics() {
  return ["# HELP http_requests_total Requêtes HTTP traitées.", "# TYPE http_requests_total counter",
    'http_requests_total{method="GET",route="/produits",code="200"} 1.0366e+06', 'http_requests_total{method="POST",route="/panier",code="200"} 345216', 'http_requests_total{method="POST",route="/panier",code="500"} 3456',
    "# HELP http_request_duration_seconds Durée des requêtes HTTP.", "# TYPE http_request_duration_seconds histogram",
    ...["0.05", "0.1", "0.25", "0.5", "1", "+Inf"].map((le, i) => 'http_request_duration_seconds_bucket{route="/produits",le="' + le + '"} ' + Math.round(1036600 * [0.62, 0.86, 0.96, 0.99, 0.997, 1][i])),
    'http_request_duration_seconds_count{route="/produits"} 1036600', 'http_request_duration_seconds_sum{route="/produits"} 62196',
    "# HELP process_resident_memory_bytes Resident memory size in bytes.", "# TYPE process_resident_memory_bytes gauge", "process_resident_memory_bytes 1.82e+08", ""].join("\n");
}
/** /metrics de Prometheus lui-même. */
export function selfMetrics(targets) {
  return ["# HELP prometheus_build_info A metric with a constant '1' value labeled by version, revision, branch, goversion from which prometheus was built, and the goos and goarch for the build.", "# TYPE prometheus_build_info gauge",
    'prometheus_build_info{branch="HEAD",goversion="go1.23.4",revision="2.55.1",version="2.55.1"} 1',
    "# HELP prometheus_sd_discovered_targets Current number of discovered targets.", "# TYPE prometheus_sd_discovered_targets gauge",
    'prometheus_sd_discovered_targets{config="all",name="scrape"} ' + targets.length,
    "# HELP prometheus_tsdb_head_series Total number of series in the head block.", "# TYPE prometheus_tsdb_head_series gauge",
    "prometheus_tsdb_head_series " + targets.reduce((a, t) => a + t.series.length, 0), ""].join("\n");
}
