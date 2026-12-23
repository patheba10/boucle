/* Jenkinsfile déclaratif, sans Jenkins : analyse, erreurs au format de Jenkins, simulation d'un build.
   - parse(text)       : { doc, issues } ; doc null s'il y a des erreurs de compilation.
   - simulate(doc, ev) : un build pour un événement (branche, tag, pull request, paramètres, étapes en échec) :
                         statut de chaque stage, étapes exécutées, blocs post, résultat, journal de console.
   - evaluate(text, checks) : critères d'un défi, [{ ok, label }].
   Sous-ensemble simulé : pipeline, agent (any, none, label, docker, dockerfile, kubernetes), environment
   (credentials()), options, parameters, triggers, tools, stages (imbriqués), stage, steps, parallel, when, post,
   input, failFast. Le Groovy des blocs script { } n'est pas exécuté : on y repère seulement les sh et echo.
   Testé dans tests/unit/jenkins.test.mjs. */

export class JenkinsErr extends Error { constructor(msg, line, col) { super(msg); this.line = line; this.col = col; } }

/* ------------------------------------------------------------------ lecture des jetons */
const PUNCT = ["==~", "==", "!=", "&&", "||", "<=", ">=", "->", "?.", "{", "}", "(", ")", "[", "]", ",", ":", "=", ".", "!", "<", ">", "+", "-", "*", "/", "?", ";", "%", "@"];

function tokenize(src) {
  const toks = []; let i = 0, line = 1, col = 1;
  const adv = (n) => { for (let k = 0; k < n; k++) { if (src[i] === "\n") { line++; col = 1; } else col++; i++; } };
  while (i < src.length) {
    const c = src[i], start = i, l = line, co = col;
    if (c === "\n") { toks.push({ t: "nl", v: "\n", line: l, col: co, start, end: i + 1 }); adv(1); continue; }
    if (c === " " || c === "\t" || c === "\r") { adv(1); continue; }
    if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") adv(1); continue; }
    if (src.startsWith("/*", i)) { const e = src.indexOf("*/", i + 2); if (e < 0) throw new JenkinsErr("unexpected token: commentaire non fermé", l, co); adv(e + 2 - i); continue; }
    if (src.startsWith("'''", i) || src.startsWith('"""', i)) {
      const q = src.slice(i, i + 3), e = src.indexOf(q, i + 3);
      if (e < 0) throw new JenkinsErr("unexpected char: chaîne " + q + " non fermée", l, co);
      toks.push({ t: "str", v: src.slice(i + 3, e), dq: q === '"""', line: l, col: co, start, end: e + 3 }); adv(e + 3 - i); continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1, v = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\n") throw new JenkinsErr("unexpected char: chaîne non fermée en fin de ligne", l, co);
        if (src[j] === "\\" && j + 1 < src.length) { const n = src[j + 1]; v += n === "n" ? "\n" : n === "t" ? "\t" : n === c || n === "\\" || n === "$" ? n : "\\" + n; j += 2; continue; }
        v += src[j++];
      }
      if (j >= src.length) throw new JenkinsErr("unexpected char: chaîne non fermée", l, co);
      toks.push({ t: "str", v, dq: c === '"', line: l, col: co, start, end: j + 1 }); adv(j + 1 - i); continue;
    }
    if (/\d/.test(c)) { const m = /^\d+(?:\.\d+)?/.exec(src.slice(i)); toks.push({ t: "num", v: +m[0], line: l, col: co, start, end: i + m[0].length }); adv(m[0].length); continue; }
    if (/[A-Za-z_$]/.test(c)) { const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i)); toks.push({ t: "id", v: m[0], line: l, col: co, start, end: i + m[0].length }); adv(m[0].length); continue; }
    const p = PUNCT.find((x) => src.startsWith(x, i));
    if (!p) throw new JenkinsErr("unexpected char: '" + c + "'", l, co);
    toks.push({ t: "p", v: p, line: l, col: co, start, end: i + p.length }); adv(p.length);
  }
  toks.push({ t: "eof", v: "", line, col, start: src.length, end: src.length });
  return toks;
}

/* ------------------------------------------------------------------ analyse syntaxique (Groovy restreint) */
const RAW_BLOCKS = new Set(["script", "expression"]);

class Parser {
  constructor(src) { this.src = src; this.toks = tokenize(src); this.i = 0; }
  get cur() { return this.toks[this.i]; }
  peek(k = 1) { return this.toks[this.i + k]; }
  next() { return this.toks[this.i++]; }
  is(t, v) { const c = this.cur; return c.t === t && (v === undefined || c.v === v); }
  skipNl() { while (this.is("nl") || this.is("p", ";")) this.i++; }
  err(msg, tok = this.cur) { throw new JenkinsErr(msg, tok.line, tok.col); }
  expect(t, v) { if (!this.is(t, v)) this.err("unexpected token: " + (this.cur.t === "eof" ? "fin du fichier" : this.cur.v) + (v ? " (« " + v + " » attendu)" : "")); return this.next(); }

  /** { instructions } */
  block() {
    const open = this.expect("p", "{"); const body = [];
    this.skipNl();
    while (!this.is("p", "}")) {
      if (this.is("eof")) this.err("unexpected token: fin du fichier (accolade ouverte ligne " + open.line + " jamais fermée)", open);
      body.push(this.statement()); this.skipNl();
    }
    this.next();
    return body;
  }

  /** Texte brut d'un bloc { … } (script, expression), accolades équilibrées. */
  rawBlock() {
    const open = this.expect("p", "{"); let depth = 1;
    while (depth) {
      const t = this.next();
      if (t.t === "eof") this.err("unexpected token: fin du fichier (accolade ouverte ligne " + open.line + " jamais fermée)", open);
      if (t.t === "p" && t.v === "{") depth++; else if (t.t === "p" && t.v === "}") depth--;
    }
    const close = this.toks[this.i - 1];
    return { text: this.src.slice(open.end, close.start), line: open.line };
  }

  statement() {
    const tok = this.cur;
    if (!this.is("id")) this.err("unexpected token: " + tok.v);
    let name = this.next().v;
    while (this.is("p", ".") && this.peek().t === "id") { this.next(); name += "." + this.next().v; }
    const node = { name, line: tok.line, col: tok.col, args: [], body: null, raw: null };
    if (this.is("p", "=") ) { this.next(); node.kind = "assign"; node.value = this.valueLine(); return node; }
    node.kind = "call";
    if (this.is("p", "(")) {
      this.next(); node.args = this.args(")"); this.expect("p", ")"); node.paren = true;
    } else if (!this.is("nl") && !this.is("p", "{") && !this.is("p", "}") && !this.is("eof")) {
      node.args = this.args(null);
    }
    if (this.is("p", "{")) {
      if (RAW_BLOCKS.has(name)) node.raw = this.rawBlock(); else node.body = this.block();
    }
    return node;
  }

  /** Arguments : valeurs ou paires clé: valeur, séparées par des virgules, jusqu'à `close` (ou fin de ligne). */
  args(close) {
    const out = [];
    const end = () => (close ? this.is("p", close) : this.is("nl") || this.is("p", "}") || this.is("p", "{") || this.is("eof") || this.is("p", ";"));
    if (close) this.skipNl();
    while (!end()) {
      if ((this.is("id") || this.is("str")) && this.peek().t === "p" && this.peek().v === ":") {
        const k = this.next().v; this.next(); if (close) this.skipNl();
        out.push({ key: k, value: this.value() });
      } else out.push({ key: null, value: this.value() });
      if (close) this.skipNl();
      if (this.is("p", ",")) { this.next(); if (close) this.skipNl(); } else break;
    }
    return out;
  }

  value() {
    const t = this.cur;
    if (t.t === "str") { this.next(); return this.suffix({ type: "str", v: t.v, dq: t.dq, line: t.line }); }
    if (t.t === "num") { this.next(); return { type: "num", v: t.v }; }
    if (t.t === "p" && t.v === "-" && this.peek().t === "num") { this.next(); return { type: "num", v: -this.next().v }; }
    if (t.t === "p" && t.v === "[") {
      this.next(); this.skipNl(); const items = [];
      while (!this.is("p", "]")) {
        if ((this.is("id") || this.is("str")) && this.peek().t === "p" && this.peek().v === ":") { const k = this.next().v; this.next(); items.push({ key: k, value: this.value() }); }
        else items.push({ key: null, value: this.value() });
        this.skipNl(); if (this.is("p", ",")) { this.next(); this.skipNl(); } else break;
      }
      this.expect("p", "]");
      return { type: "list", items };
    }
    if (t.t === "id") {
      this.next();
      if (t.v === "true" || t.v === "false") return { type: "bool", v: t.v === "true" };
      if (t.v === "null") return { type: "null" };
      let path = t.v;
      while (this.is("p", ".") && this.peek().t === "id") { this.next(); path += "." + this.next().v; }
      if (this.is("p", "(")) { this.next(); const a = this.args(")"); this.expect("p", ")"); const call = { type: "call", name: path, args: a, line: t.line }; if (this.is("p", "{")) call.body = this.block(); return this.suffix(call); }
      return this.suffix({ type: "ref", v: path });
    }
    this.err("unexpected token: " + t.v);
  }

  /** .trim(), + "x"… : on garde l'expression brute, sans l'évaluer. */
  suffix(v) {
    const start = this.cur;
    if (!(this.is("p", ".") || this.is("p", "+") || this.is("p", "?."))) return v;
    let depth = 0;
    while (!this.is("eof") && !(depth === 0 && (this.is("nl") || this.is("p", ",") || this.is("p", ")") || this.is("p", "]") || this.is("p", "}")))) {
      const t = this.next(); if (t.t === "p" && "([{".includes(t.v)) depth++; else if (t.t === "p" && ")]}".includes(t.v)) depth--;
    }
    return { ...v, expr: true, tail: this.src.slice(start.start, this.toks[this.i - 1].end) };
  }

  /** Valeur d'une affectation : une valeur, puis éventuellement une suite brute jusqu'à la fin de la ligne. */
  valueLine() { return this.value(); }

  file() {
    this.skipNl();
    // @Library('x') _ en tête de fichier
    while (this.is("p", "@") || (this.is("id") && this.cur.v !== "pipeline" && this.peek().t !== "p")) { while (!this.is("nl") && !this.is("eof")) this.next(); this.skipNl(); }
    if (!this.is("id", "pipeline")) {
      if (this.is("id", "node")) this.err("pipeline scripté (node { … }) : Boucle simule le pipeline déclaratif, qui commence par pipeline { … }");
      this.err("pipeline { … } attendu : un Jenkinsfile déclaratif commence par le bloc pipeline");
    }
    const tok = this.next();
    if (!this.is("p", "{")) this.err("unexpected token: « { » attendu après pipeline");
    const body = this.block(); this.skipNl();
    if (!this.is("eof")) this.err("unexpected token: " + this.cur.v + " (rien n'est permis après le bloc pipeline)");
    return { line: tok.line, col: tok.col, body };
  }
}

/* ------------------------------------------------------------------ vocabulaire déclaratif */
const SECTIONS = ["agent", "environment", "options", "parameters", "triggers", "tools", "stages", "post", "libraries", "input", "when"];
const TOP = new Set(["agent", "environment", "options", "parameters", "triggers", "tools", "stages", "post", "libraries"]);
const STAGE_SECTIONS = new Set(["agent", "environment", "options", "when", "steps", "parallel", "stages", "post", "input", "tools", "failFast", "matrix"]);
const AGENTS = ["any", "docker", "dockerfile", "kubernetes", "label", "none", "node"];
const CONDITIONS = ["always", "changed", "fixed", "regression", "aborted", "failure", "success", "unstable", "unsuccessful", "cleanup"];
const WHEN = ["allOf", "anyOf", "branch", "buildingTag", "changeRequest", "changelog", "changeset", "environment", "equals", "expression", "not", "tag", "triggeredBy", "beforeAgent", "beforeInput", "beforeOptions"];
const OPTIONS = ["buildDiscarder", "checkoutToSubdirectory", "disableConcurrentBuilds", "disableResume", "newContainerPerStage", "overrideIndexTriggers", "parallelsAlwaysFailFast", "preserveStashes", "quietPeriod", "retry", "skipDefaultCheckout", "skipStagesAfterUnstable", "timeout", "timestamps", "ansiColor", "durabilityHint"];
const PARAMS = ["string", "text", "booleanParam", "choice", "password", "credentials"];
const TRIGGERS = ["cron", "pollSCM", "upstream", "githubPush"];
export const STEPS = ["sh", "bat", "powershell", "pwsh", "echo", "script", "checkout", "git", "junit", "archiveArtifacts", "dir", "retry", "timeout", "withCredentials", "withEnv", "stash", "unstash", "input", "error", "sleep", "writeFile", "readFile", "cleanWs", "deleteDir", "catchError", "warnError", "unstable", "build", "publishHTML", "recordIssues", "sshagent", "withDockerRegistry", "withSonarQubeEnv", "waitForQualityGate", "mail", "emailext", "slackSend", "milestone", "lock", "fileExists", "tool", "withKubeConfig", "fingerprint", "pwd", "isUnix", "parallel", "container"];
const WRAPPERS = new Set(["dir", "retry", "timeout", "withCredentials", "withEnv", "catchError", "warnError", "sshagent", "withDockerRegistry", "withSonarQubeEnv", "lock", "withKubeConfig", "container"]);
const BINDINGS = { usernamePassword: ["usernameVariable", "passwordVariable"], string: ["variable"], file: ["variable"], sshUserPrivateKey: ["keyFileVariable", "usernameVariable", "passphraseVariable"], usernameColonPassword: ["variable"], certificate: ["keystoreVariable", "passwordVariable"] };

const plain = (v) => (!v ? undefined : v.type === "str" || v.type === "num" || v.type === "bool" ? v.v : v.type === "ref" ? v.v : v.type === "null" ? null : undefined);
const arg = (node, key, i = 0) => { const a = key ? node.args.find((x) => x.key === key) : node.args.filter((x) => !x.key)[i]; return a ? a.value : undefined; };
const firstStr = (node) => { const v = arg(node, null) || arg(node, "script") || arg(node, "message") || arg(node, "name"); return v && v.type === "str" ? v.v : undefined; };

/* ------------------------------------------------------------------ du texte au modèle */
class Compiler {
  constructor() { this.issues = []; this.credVars = new Set(); }
  error(node, msg) { this.issues.push({ level: "error", line: node.line, col: node.col || 1, msg }); }
  warn(node, msg) { this.issues.push({ level: "warn", line: node.line, col: node.col || 1, msg }); }

  pipeline(p) {
    const doc = { line: p.line, agent: null, environment: {}, options: [], parameters: [], triggers: [], tools: [], stages: [], post: {} };
    const seen = new Set();
    for (const n of p.body) {
      if (!TOP.has(n.name)) { this.error(n, SECTIONS.includes(n.name) ? 'The ' + n.name + ' section is not allowed at the top level' : 'Undefined section "' + n.name + '"'); continue; }
      if (seen.has(n.name)) { this.error(n, 'Multiple occurrences of the ' + n.name + ' section'); continue; }
      seen.add(n.name);
      if (n.name === "agent") doc.agent = this.agent(n);
      else if (n.name === "environment") doc.environment = this.environment(n);
      else if (n.name === "options") doc.options = this.list(n, OPTIONS, "option");
      else if (n.name === "parameters") doc.parameters = this.list(n, PARAMS, "parameter");
      else if (n.name === "triggers") doc.triggers = this.list(n, TRIGGERS, "trigger");
      else if (n.name === "tools") doc.tools = (n.body || []).map((t) => ({ name: t.name, value: plain(arg(t, null)) }));
      else if (n.name === "stages") doc.stages = this.stages(n);
      else if (n.name === "post") doc.post = this.post(n);
    }
    if (!seen.has("agent")) this.error(p, 'Missing required section "agent"');
    if (!seen.has("stages")) this.error(p, 'Missing required section "stages"');
    const names = new Set();
    const walk = (list) => list.forEach((s) => { if (names.has(s.name)) this.error(s, 'Duplicate stage name: "' + s.name + '"'); names.add(s.name); walk(s.parallel || []); walk(s.stages || []); });
    walk(doc.stages);
    if (doc.agent && doc.agent.type === "none") {
      const nu = []; const find = (list) => list.forEach((s) => { if (s.steps && !s.agent) nu.push(s); find(s.parallel || []); find(s.stages || []); });
      find(doc.stages);
      for (const s of nu) this.warn(s, 'agent none : le stage "' + s.name + '" n\'a pas d\'agent et ne peut exécuter ni sh ni checkout');
    }
    return doc;
  }

  agent(n) {
    if (!n.body) {
      const v = arg(n, null);
      const t = plain(v);
      if (t === "any" || t === "none") return { type: t, line: n.line };
      this.error(n, 'Invalid agent type "' + (t || "") + '" specified. Must be one of [' + AGENTS.join(", ") + "]"); return null;
    }
    const inner = n.body[0];
    if (!inner || n.body.length > 1) { this.error(n, "Agent must have exactly one type, for example agent { docker { image 'python:3.12' } }"); return null; }
    if (!AGENTS.includes(inner.name)) { this.error(inner, 'Invalid agent type "' + inner.name + '" specified. Must be one of [' + AGENTS.join(", ") + "]"); return null; }
    const a = { type: inner.name, line: inner.line };
    if (inner.name === "label") a.label = plain(arg(inner, null));
    else if (inner.name === "docker") {
      const fields = inner.body ? Object.fromEntries(inner.body.map((b) => [b.name, plain(arg(b, null))])) : { image: plain(arg(inner, null)) };
      a.image = fields.image; a.args = fields.args; a.label = fields.label; a.reuseNode = fields.reuseNode;
      if (!a.image) this.error(inner, 'Missing required parameter: "image"');
      else if (!/:[^/]+$/.test(a.image) || /:latest$/.test(a.image)) this.warn(inner, "Image « " + a.image + " » sans version fixée : le build peut changer sans que le Jenkinsfile change. Précise un tag (python:3.12-slim).");
    } else if (inner.name === "dockerfile") {
      a.image = "(Dockerfile du dépôt)";
      if (inner.body) a.filename = plain(arg((inner.body.find((b) => b.name === "filename") || { args: [] }), null));
    } else if (inner.name === "kubernetes") a.label = "pod Kubernetes";
    else if (inner.name === "node") { const lb = (inner.body || []).find((b) => b.name === "label"); a.label = lb ? plain(arg(lb, null)) : undefined; }
    return a;
  }

  environment(n) {
    const env = {};
    for (const e of n.body || []) {
      if (e.kind !== "assign") { this.error(e, '"' + e.name + '" n\'est pas une affectation : dans environment, on écrit NOM = valeur'); continue; }
      if (!/^[A-Za-z_]\w*$/.test(e.name)) { this.error(e, '"' + e.name + '" is not a valid environment expression. Use "key = value" pairs with valid Java/shell keys.'); continue; }
      const v = e.value;
      if (v.type === "call" && v.name === "credentials") { const id = plain(arg(v, null)); env[e.name] = { cred: id, line: e.line }; this.credVars.add(e.name); for (const s of ["_USR", "_PSW"]) this.credVars.add(e.name + s); }
      else if (v.type === "call") env[e.name] = { value: "<" + v.name + "(…)>", expr: true, line: e.line };
      else env[e.name] = { value: v.expr ? "<" + (v.v ?? "") + v.tail + ">" : String(plain(v) ?? ""), dq: v.dq, expr: !!v.expr, line: e.line };
    }
    return env;
  }

  list(n, valid, kind) {
    const out = [];
    for (const o of n.body || []) {
      if (!valid.includes(o.name)) { this.error(o, "Invalid " + kind + ' type "' + o.name + '". Valid ' + kind + " types: [" + valid.join(", ") + "]"); continue; }
      out.push({ name: o.name, args: Object.fromEntries(o.args.map((a, i) => [a.key || "_" + i, a.value && a.value.type === "list" ? a.value.items.map((x) => plain(x.value)) : plain(a.value)])), line: o.line });
    }
    return out;
  }

  stages(n) {
    const out = [];
    if (!n.body || !n.body.length) { this.error(n, "No stages specified"); return out; }
    for (const s of n.body) {
      if (s.name !== "stage") { this.error(s, "Expected a stage"); continue; }
      out.push(this.stage(s));
    }
    return out;
  }

  stage(n) {
    const name = plain(arg(n, null));
    const st = { name: name == null ? "?" : String(name), line: n.line, col: n.col, agent: null, environment: {}, options: [], when: null, steps: null, parallel: null, stages: null, post: {}, input: null, failFast: false };
    if (name == null) this.error(n, "Stage name must be a string, for example stage('Build')");
    if (!n.body) { this.error(n, 'Nothing to execute within stage "' + st.name + '"'); return st; }
    let kinds = 0;
    for (const sec of n.body) {
      if (!STAGE_SECTIONS.has(sec.name)) {
        if (STEPS.includes(sec.name)) this.error(sec, 'Unknown stage section "' + sec.name + '". Starting with version 0.5, steps in a stage must be in a ‘steps’ block.');
        else this.error(sec, 'Unknown stage section "' + sec.name + '"');
        continue;
      }
      switch (sec.name) {
        case "agent": st.agent = this.agent(sec); break;
        case "environment": st.environment = this.environment(sec); break;
        case "options": st.options = this.list(sec, OPTIONS, "option"); break;
        case "when": st.when = this.when(sec); break;
        case "steps": kinds++; st.steps = this.steps(sec.body || []); if (!(sec.body || []).length) this.error(sec, 'Nothing to execute within stage "' + st.name + '"'); break;
        case "parallel": kinds++; st.parallel = this.stages(sec); break;
        case "stages": kinds++; st.stages = this.stages(sec); break;
        case "matrix": kinds++; this.error(sec, "matrix n'est pas simulé dans Boucle : utilise parallel avec un stage par combinaison"); break;
        case "post": st.post = this.post(sec); break;
        case "input": st.input = { message: plain(arg((sec.body || []).find((b) => b.name === "message") || { args: [] }, null)) || "Continuer ?", line: sec.line }; break;
        case "failFast": st.failFast = plain(arg(sec, null)) === true; break;
        default: break;
      }
    }
    if (kinds === 0 && n.body.length) this.error(n, 'Expected one of "steps", "stages", or "parallel" for stage "' + st.name + '"');
    if (kinds > 1) this.error(n, 'Only one of "matrix", "parallel", "stages", or "steps" allowed for stage "' + st.name + '"');
    return st;
  }

  when(n) {
    const conds = (n.body || []).map((c) => this.cond(c)).filter(Boolean);
    if (!(n.body || []).length) this.error(n, "Empty when closure, remove the property or add some content.");
    const flags = {};
    for (const c of conds.filter((x) => x.type.startsWith("before"))) flags[c.type] = c.value;
    return { type: "allOf", conds: conds.filter((x) => !x.type.startsWith("before")), ...flags, line: n.line };
  }

  cond(c) {
    if (!WHEN.includes(c.name)) { this.error(c, "Unknown conditional " + c.name + ". Valid conditionals are: " + WHEN.join(", ")); return null; }
    const out = { type: c.name, line: c.line };
    if (["not", "allOf", "anyOf"].includes(c.name)) {
      out.conds = (c.body || []).map((x) => this.cond(x)).filter(Boolean);
      if (c.name === "not" && out.conds.length !== 1) this.error(c, "not { } prend exactement une condition");
      return out;
    }
    if (c.name === "expression") { out.raw = c.raw ? c.raw.text.trim() : ""; return out; }
    if (["branch", "tag", "changeset", "changelog", "triggeredBy"].includes(c.name)) {
      out.pattern = plain(arg(c, "pattern") || arg(c, null)); out.comparator = plain(arg(c, "comparator")) || (c.name === "changelog" ? "REGEXP" : "GLOB");
      if (out.pattern == null && c.name !== "tag") this.error(c, c.name + " : un motif est attendu, par exemple " + c.name + " 'main'");
      return out;
    }
    if (c.name === "environment") { out.name = plain(arg(c, "name")); out.value = plain(arg(c, "value")); return out; }
    if (c.name === "equals") { out.expected = arg(c, "expected"); out.actual = arg(c, "actual"); return out; }
    if (c.name === "changeRequest") { out.target = plain(arg(c, "target")); out.branch = plain(arg(c, "branch")); return out; }
    if (c.name.startsWith("before")) { out.value = plain(arg(c, null)) === true; return out; }
    return out;
  }

  post(n) {
    const post = {};
    for (const c of n.body || []) {
      if (!CONDITIONS.includes(c.name)) { this.error(c, 'The \'' + c.name + '\' section is not allowed in post. Valid conditions: ' + CONDITIONS.join(", ")); continue; }
      post[c.name] = this.steps(c.body || []);
    }
    return post;
  }

  steps(body) {
    const out = [];
    for (const s of body) {
      if (s.kind === "assign") { this.error(s, "Une affectation n'est pas une étape : place-la dans script { … }"); continue; }
      if (!STEPS.includes(s.name)) { this.error(s, "No such DSL method '" + s.name + "' found among steps " + "[sh, echo, script, checkout, junit, archiveArtifacts, withCredentials, …]"); continue; }
      out.push(this.step(s));
    }
    return out;
  }

  step(s) {
    const st = { name: s.name, line: s.line, col: s.col, children: null, label: s.name };
    if (s.name === "sh" || s.name === "bat" || s.name === "powershell" || s.name === "pwsh") {
      const v = arg(s, "script") || arg(s, null);
      st.cmd = v && v.type === "str" ? v.v : ""; st.dq = !!(v && v.dq); st.label = plain(arg(s, "label")) || st.cmd.trim().split("\n")[0];
      if (v && v.type !== "str") this.error(s, s.name + " attend une chaîne : " + s.name + " 'commande'");
      if (st.dq) {
        const used = [...this.credVars].filter((c) => new RegExp("\\$\\{?(?:env\\.)?" + c + "\\b").test(st.cmd));
        if (used.length) this.warn(s, "Un secret est passé à " + s.name + " par interpolation Groovy (guillemets doubles), ce qui est risqué : variables " + used.join(", ") + ". Utilise des guillemets simples pour que le shell lise la variable.");
      }
    } else if (s.name === "echo" || s.name === "error") st.label = s.name + " " + (firstStr(s) ?? "");
    else if (s.name === "script") {
      st.label = "script { … }";
      const raw = s.raw ? s.raw.text : "";
      st.children = [...raw.matchAll(/\b(sh|echo)\s*\(?\s*(?:script\s*:\s*)?(['"]{1,3})([\s\S]*?)\2/g)].map((m) => ({ name: m[1], line: s.line, cmd: m[1] === "sh" ? m[3] : undefined, label: m[1] === "sh" ? m[3].trim().split("\n")[0] : "echo " + m[3], dq: m[2][0] === '"' }));
      st.groovy = raw;
    } else if (s.name === "junit") st.label = "junit " + (firstStr(s) || plain(arg(s, "testResults")) || "");
    else if (s.name === "archiveArtifacts") st.label = "archiveArtifacts " + (plain(arg(s, "artifacts")) || firstStr(s) || "");
    else if (s.name === "checkout") st.label = "checkout " + (plain(arg(s, null)) || "");
    else if (s.name === "git") st.label = "git " + (plain(arg(s, "url")) || firstStr(s) || "");
    else if (s.name === "input") { st.label = "input " + (firstStr(s) || "Continuer ?"); st.message = firstStr(s) || "Continuer ?"; }
    if (WRAPPERS.has(s.name)) {
      if (s.name === "withCredentials") {
        const list = arg(s, null);
        st.creds = [];
        for (const it of (list && list.type === "list" ? list.items : [])) {
          const b = it.value; if (!b || b.type !== "call" || !BINDINGS[b.name]) { this.error(s, "withCredentials attend une liste de liaisons : usernamePassword(…), string(…), file(…), sshUserPrivateKey(…)"); continue; }
          const id = plain(arg(b, "credentialsId"));
          const vars = BINDINGS[b.name].map((k) => plain(arg(b, k))).filter(Boolean);
          st.creds.push({ kind: b.name, id, vars }); vars.forEach((v) => this.credVars.add(v));
        }
        st.label = "withCredentials " + st.creds.map((c) => c.id).join(", ");
      } else if (s.name === "retry") { st.times = plain(arg(s, null)) || plain(arg(s, "count")) || 1; st.label = "retry(" + st.times + ")"; }
      else if (s.name === "timeout") st.label = "timeout(" + (plain(arg(s, "time")) ?? plain(arg(s, null)) ?? "") + " " + (plain(arg(s, "unit")) || "MINUTES").toLowerCase() + ")";
      else if (s.name === "dir") st.label = "dir('" + (plain(arg(s, null)) || "") + "')";
      else if (s.name === "withEnv") st.label = "withEnv(…)";
      if (!s.body) this.error(s, s.name + " attend un bloc { … } contenant des étapes");
      st.children = this.steps(s.body || []);
    }
    return st;
  }
}

/** Analyse un Jenkinsfile. issues : [{ level: "error"|"warn", line, col, msg }] ; doc null s'il y a une erreur. */
export function parse(text) {
  let ast;
  try { ast = new Parser(String(text)).file(); }
  catch (e) { if (e instanceof JenkinsErr) return { doc: null, issues: [{ level: "error", line: e.line, col: e.col, msg: e.message }] }; throw e; }
  const c = new Compiler(); const doc = c.pipeline(ast);
  c.issues.sort((a, b) => a.line - b.line || a.col - b.col);
  return { doc: c.issues.some((i) => i.level === "error") ? null : doc, issues: c.issues, credVars: [...c.credVars] };
}

/** Message d'erreur comme le console log de Jenkins. */
export function formatErrors(issues) {
  const errs = issues.filter((i) => i.level === "error");
  if (!errs.length) return "";
  return "org.codehaus.groovy.control.MultipleCompilationErrorsException: startup failed:\n" +
    errs.map((e) => "WorkflowScript: " + e.line + ": " + e.msg + " @ line " + e.line + ", column " + e.col + ".").join("\n\n") + "\n\n" + errs.length + " error" + (errs.length > 1 ? "s" : "") + "\n";
}

/* ------------------------------------------------------------------ simulation */
export function globMatch(pattern, value) {
  if (pattern == null || value == null) return false;
  const rx = "^" + String(pattern).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*").replace(/\?/g, ".") + "$";
  return new RegExp(rx).test(value);
}

/** Événement → variables d'environnement d'un job multibranche. */
export function envOf(ev = {}) {
  const env = { BUILD_NUMBER: String(ev.build || 42), JOB_NAME: "boucle/" + (ev.branch || ev.tag || "main"), WORKSPACE: "/var/jenkins_home/workspace/boucle", GIT_COMMIT: "3f9c2a1d7be04e6c8a5f1b2d9e7c4a6b8d0f1e2c", NODE_NAME: "built-in" };
  if (ev.pr) { env.BRANCH_NAME = "PR-" + (ev.pr.id || 7); env.CHANGE_ID = String(ev.pr.id || 7); env.CHANGE_TARGET = ev.pr.target || "main"; env.CHANGE_BRANCH = ev.pr.branch || "feature/recherche"; }
  else if (ev.tag) { env.BRANCH_NAME = ev.tag; env.TAG_NAME = ev.tag; }
  else env.BRANCH_NAME = ev.branch || "main";
  env.JOB_NAME = "boucle/" + env.BRANCH_NAME;
  return env;
}

/** Évalue une expression Groovy simple : env.X, params.X, littéraux, == != && || !, startsWith, endsWith, contains. */
export function evalExpression(raw, ctx) {
  let src = String(raw).trim().replace(/^return\s+/, "").replace(/;\s*$/, "");
  const toks = tokenize(src).filter((t) => t.t !== "nl"); let i = 0;
  const cur = () => toks[i];
  const take = (v) => { if (cur().t === "p" && cur().v === v) { i++; return true; } return false; };
  const primary = () => {
    const t = toks[i++];
    if (t.t === "str" || t.t === "num") return t.v;
    if (t.t === "p" && t.v === "(") { const v = or(); if (!take(")")) throw new Error("parenthèse"); return v; }
    if (t.t === "p" && t.v === "!") return !primary();
    if (t.t === "id") {
      if (t.v === "true" || t.v === "false") return t.v === "true";
      if (t.v === "null") return null;
      let path = [t.v];
      while (cur().t === "p" && (cur().v === "." || cur().v === "?.") && toks[i + 1].t === "id") { i++; path.push(toks[i++].v); }
      let val;
      if (path[0] === "env" && path.length >= 2) { val = ctx.env[path[1]]; path = path.slice(2); }
      else if (path[0] === "params" && path.length >= 2) { val = ctx.params[path[1]]; path = path.slice(2); }
      else if (path[0] in ctx.env && path.length === 1) { val = ctx.env[path[0]]; path = []; }
      else throw new Error("inconnu : " + path.join("."));
      // méthodes
      if (path.length === 1 && cur().t === "p" && cur().v === "(") {
        i++; const a = cur().t === "p" && cur().v === ")" ? undefined : or(); if (!take(")")) throw new Error("parenthèse");
        const s = val == null ? "" : String(val);
        if (path[0] === "startsWith") return s.startsWith(a);
        if (path[0] === "endsWith") return s.endsWith(a);
        if (path[0] === "contains") return s.includes(a);
        if (path[0] === "equals") return s === a;
        if (path[0] === "toBoolean") return s === "true";
        throw new Error("méthode " + path[0]);
      }
      if (path.length) throw new Error("inconnu");
      return val;
    }
    throw new Error("jeton " + t.v);
  };
  const cmp = () => { let a = primary(); for (;;) { if (take("==")) a = String(a) === String(primary()); else if (take("!=")) a = String(a) !== String(primary()); else return a; } };
  const and = () => { let a = cmp(); while (take("&&")) { const b = cmp(); a = !!a && !!b; } return a; };
  const or = () => { let a = and(); while (take("||")) { const b = and(); a = !!a || !!b; } return a; };
  const v = or();
  if (cur().t !== "eof") throw new Error("reste");
  return !!v;
}

function whenHolds(c, ctx, notes) {
  const env = ctx.env;
  switch (c.type) {
    case "allOf": return c.conds.every((x) => whenHolds(x, ctx, notes));
    case "anyOf": return c.conds.some((x) => whenHolds(x, ctx, notes));
    case "not": return !whenHolds(c.conds[0], ctx, notes);
    case "branch": return c.comparator === "REGEXP" ? new RegExp("^(?:" + c.pattern + ")$").test(env.BRANCH_NAME) : c.comparator === "EQUALS" ? env.BRANCH_NAME === c.pattern : globMatch(c.pattern, env.BRANCH_NAME);
    case "buildingTag": return !!env.TAG_NAME;
    case "tag": return !!env.TAG_NAME && (c.pattern == null || (c.comparator === "REGEXP" ? new RegExp("^(?:" + c.pattern + ")$").test(env.TAG_NAME) : globMatch(c.pattern, env.TAG_NAME)));
    case "changeRequest": return !!env.CHANGE_ID && (c.target == null || globMatch(c.target, env.CHANGE_TARGET)) && (c.branch == null || globMatch(c.branch, env.CHANGE_BRANCH));
    case "environment": return String(env[c.name] ?? "") === String(c.value ?? "");
    case "equals": { const r = (v) => (v && v.type === "ref" ? (v.v.startsWith("params.") ? ctx.params[v.v.slice(7)] : v.v.startsWith("env.") ? env[v.v.slice(4)] : env[v.v]) : plain(v)); return String(r(c.expected)) === String(r(c.actual)); }
    case "changeset": return (ctx.changes || []).some((f) => globMatch(c.pattern, f));
    case "changelog": return new RegExp(c.pattern).test(ctx.message || "");
    case "triggeredBy": return (ctx.cause || "BranchEventCause") === c.pattern || (ctx.cause || "").includes(c.pattern);
    case "expression": try { return evalExpression(c.raw, ctx); } catch { notes.push("expression non simulée, considérée vraie : " + c.raw); return true; }
    default: return true;
  }
}

function describeWhen(c) {
  switch (c.type) {
    case "allOf": return c.conds.map(describeWhen).join(" et ");
    case "anyOf": return "(" + c.conds.map(describeWhen).join(" ou ") + ")";
    case "not": return "pas " + describeWhen(c.conds[0]);
    case "branch": return "branche " + c.pattern;
    case "buildingTag": return "build d'un tag";
    case "tag": return "tag " + (c.pattern || "");
    case "changeRequest": return "pull request" + (c.target ? " vers " + c.target : "");
    case "environment": return c.name + " = " + c.value;
    case "expression": return "expression { " + c.raw + " }";
    default: return c.type;
  }
}

/**
 * Simule un build. ev : { branch | tag | pr: { id, target, branch }, params: {}, fail: ["Tests"] (stages dont la
 * première commande échoue), abortInput: true, previous: "SUCCESS"|"FAILURE", changes: [fichiers], cause }.
 * Renvoie { result, stages: [aplatis, avec col, parallel, status, why, steps], post: { conditions exécutées },
 *           log, env, notes }.
 */
export function simulate(doc, ev = {}) {
  const env = { ...envOf(ev) };
  const params = {};
  for (const p of doc.parameters || []) params[p.args.name] = p.name === "booleanParam" ? (p.args.defaultValue === true) : p.name === "choice" ? (Array.isArray(p.args.choices) ? p.args.choices[0] : String(p.args.choices || "").split("\n")[0]) : (p.args.defaultValue ?? "");
  Object.assign(params, ev.params || {});
  const credVars = new Set();
  const setEnv = (e) => { for (const [k, v] of Object.entries(e)) { if (v.cred) { env[k] = "****"; credVars.add(k); env[k + "_USR"] = "****"; env[k + "_PSW"] = "****"; credVars.add(k + "_USR"); credVars.add(k + "_PSW"); } else env[k] = v.expr || !v.dq ? v.value : interp(v.value, env, params); } };
  setEnv(doc.environment || {});
  const ctx = { env, params, changes: ev.changes || ["app/main.py"], message: ev.message || "", cause: ev.cause };
  const fail = new Set(ev.fail || []);
  const log = []; const notes = []; const flat = [];
  let result = "SUCCESS"; let aborted = false;
  const L = (s) => log.push(s);
  L("Started by " + (ev.cause === "TimerTrigger" ? "timer" : ev.pr ? "Pull request #" + env.CHANGE_ID + " opened" : "branch indexing"));
  L("[Pipeline] Start of Pipeline");
  const agentLine = (a) => !a ? null : a.type === "any" ? "Running on Jenkins in " + env.WORKSPACE : a.type === "docker" ? "[Pipeline] withDockerContainer\n$ docker run -t -d -u 1000:1000 -w " + env.WORKSPACE + " " + (a.args ? a.args + " " : "") + a.image + " cat" : a.type === "label" ? "Running on agent « " + a.label + " » in " + env.WORKSPACE : a.type === "none" ? null : "Running on " + a.type + (a.label ? " " + a.label : "") + " in " + env.WORKSPACE;
  if (doc.agent && doc.agent.type !== "none") { L("[Pipeline] node"); L(agentLine(doc.agent)); }
  if (!(doc.options || []).some((o) => o.name === "skipDefaultCheckout")) { L("[Pipeline] stage\n[Pipeline] { (Declarative: Checkout SCM)\n[Pipeline] checkout\nChecking out Revision " + env.GIT_COMMIT + " (" + env.BRANCH_NAME + ")\n[Pipeline] }"); }

  const mask = (s) => { let out = s; for (const v of credVars) out = out.replace(new RegExp("\\$\\{?" + v + "\\}?(?![\\w])", "g"), "****"); return out; };

  // Exécute une liste d'étapes ; renvoie false au premier échec.
  const runSteps = (steps, st, failNow) => {
    for (const s of steps) {
      const rec = { label: s.label, ran: true, failed: false };
      st.steps.push(rec);
      if (s.name === "sh" || s.name === "bat" || s.name === "powershell" || s.name === "pwsh") {
        L("[Pipeline] " + s.name);
        if (s.dq) { const used = [...credVars].filter((c) => new RegExp("\\$\\{?(?:env\\.)?" + c + "\\b").test(s.cmd)); if (used.length) L("Warning: A secret was passed to \"" + s.name + "\" using Groovy String interpolation, which is insecure.\n\t\t Affected argument(s) used the following variable(s): [" + used.join(", ") + "]"); }
        L(s.cmd.split("\n").filter((x) => x.trim()).map((x) => "+ " + mask(s.dq ? interp(x.trim(), env, params) : x.trim())).join("\n"));
        if (failNow.v) { failNow.v = false; rec.failed = true; L("script returned exit code 1"); return false; }
      } else if (s.name === "echo") { L("[Pipeline] echo"); L(mask(interp(s.label.slice(5), env, params))); }
      else if (s.name === "error") { L("[Pipeline] error"); rec.failed = true; return false; }
      else if (s.name === "input") {
        L("[Pipeline] input\n" + s.message + "\nProceed or Abort");
        if (ev.abortInput) { rec.failed = true; aborted = true; L("Aborted by admin"); return false; }
        L("Approved by admin");
      } else if (s.name === "script") {
        L("[Pipeline] script\n[Pipeline] {");
        for (const c of s.children) { st.steps.push({ label: c.label, ran: true, failed: false }); if (c.name === "sh") { L("[Pipeline] sh\n+ " + mask(c.cmd.trim())); if (failNow.v) { failNow.v = false; st.steps[st.steps.length - 1].failed = true; L("script returned exit code 1"); L("[Pipeline] }"); return false; } } else L("[Pipeline] echo\n" + c.label.slice(5)); }
        L("[Pipeline] }");
      } else if (s.children) {
        L("[Pipeline] " + s.name + (s.name === "withCredentials" ? "\nMasking supported pattern matches of " + s.creds.flatMap((c) => c.vars.map((v) => "$" + v)).join(" or ") : "") + "\n[Pipeline] {");
        const added = [];
        if (s.creds) for (const c of s.creds) for (const v of c.vars) if (!credVars.has(v)) { credVars.add(v); added.push(v); }
        st.steps.pop();
        let ok;
        if (s.name === "retry") {
          // Une panne simulée est persistante : chaque tentative échoue de la même façon.
          ok = false;
          for (let k = 0; k < s.times && !ok; k++) { if (k) L("Retrying"); ok = runSteps(s.children, st, { v: failNow.v }); }
          if (!ok) failNow.v = false;
        } else ok = runSteps(s.children, st, failNow);
        added.forEach((v) => credVars.delete(v));
        L("[Pipeline] }");
        if (!ok) return false;
      } else L("[Pipeline] " + s.name + (s.label !== s.name ? "\n" + s.label.slice(s.name.length + 1) : ""));
    }
    return true;
  };

  const postRun = (post, status, where, prev) => {
    const ran = [];
    const order = ["always", "changed", "fixed", "regression", "aborted", "failure", "success", "unstable", "unsuccessful", "cleanup"];
    const holds = { always: true, cleanup: true, success: status === "SUCCESS", failure: status === "FAILURE", aborted: status === "ABORTED", unstable: status === "UNSTABLE", unsuccessful: status !== "SUCCESS", changed: !!prev && prev !== status, fixed: prev && prev !== "SUCCESS" && status === "SUCCESS", regression: prev === "SUCCESS" && status !== "SUCCESS" };
    for (const k of order) {
      if (!post[k]) continue;
      if (!holds[k]) continue;
      ran.push(k);
      L("[Pipeline] { (" + (where ? where + " : " : "") + "Declarative: Post Actions : " + k + ")");
      const tmp = { steps: [] }; runSteps(post[k], tmp, { v: false });
      L("[Pipeline] }");
    }
    return ran;
  };

  let stopped = false;
  const runStage = (s, col, row, parent, needs) => {
    const rec = { id: s.name, name: s.name, col, row, parent, needs, status: "success", why: "", steps: [], post: [], line: s.line, agent: s.agent || doc.agent };
    flat.push(rec);
    const saved = { ...env }; setEnv(s.environment || {});
    L("[Pipeline] stage\n[Pipeline] { (" + s.name + ")");
    if (stopped) { rec.status = "skipped"; rec.why = "un stage précédent a échoué"; L('Stage "' + s.name + '" skipped due to earlier failure(s)'); L("[Pipeline] }"); Object.keys(env).forEach((k) => delete env[k]); Object.assign(env, saved); return rec; }
    if (s.when && !whenHolds(s.when, ctx, notes)) { rec.status = "skipped"; rec.why = "condition when non remplie (" + describeWhen(s.when) + ")"; L('Stage "' + s.name + '" skipped due to when conditional'); L("[Pipeline] }"); Object.keys(env).forEach((k) => delete env[k]); Object.assign(env, saved); return rec; }
    if (s.agent && s.agent.type !== "none") L(agentLine(s.agent));
    if (s.input) { L("[Pipeline] input\n" + s.input.message + "\nProceed or Abort"); if (ev.abortInput) { rec.status = "failure"; rec.why = "validation refusée"; aborted = true; stopped = true; L("Aborted by admin\n[Pipeline] }"); return rec; } L("Approved by admin"); }
    let ok = true;
    if (s.steps) ok = runSteps(s.steps, rec, { v: fail.has(s.name) });
    else if (s.parallel) {
      L("[Pipeline] parallel");
      // Les branches parallèles tournent toutes, même si l'une échoue (sauf failFast).
      const kids = s.parallel.map((p, k) => { stopped = false; return runStage(p, col, row + k, s.name, needs); });
      stopped = false;
      const failed = kids.filter((k) => k.status === "failure");
      if (s.failFast && failed.length) for (const k of kids) if (k.status === "success" && k !== failed[0]) { k.status = "skipped"; k.why = "interrompu par failFast"; }
      ok = !failed.length;
      rec.children = kids.map((k) => k.id); rec.group = true;
    } else if (s.stages) {
      let prevNeeds = needs;
      for (const [k, sub] of s.stages.entries()) { const r = runStage(sub, col + k, row, s.name, prevNeeds); prevNeeds = [r.id]; if (r.status === "failure") ok = false; }
      rec.children = s.stages.map((x) => x.name); rec.group = true;
    }
    if (!ok) { rec.status = "failure"; rec.why = rec.why || "une commande a échoué"; stopped = true; if (!aborted) result = "FAILURE"; }
    rec.post = postRun(s.post || {}, ok ? "SUCCESS" : aborted ? "ABORTED" : "FAILURE", s.name, null);
    L("[Pipeline] }");
    Object.keys(env).forEach((k) => delete env[k]); Object.assign(env, saved);
    return rec;
  };

  // Les stages de premier niveau, l'un après l'autre ; un parallel occupe une colonne.
  let col = 0; let prev = [];
  for (const s of doc.stages) {
    const r = runStage(s, col, 0, null, prev);
    const kids = flat.filter((f) => f.parent === s.name);
    if (s.parallel && kids.length) { prev = kids.map((k) => k.id); col += 1; }
    else if (s.stages && kids.length) { prev = [kids[kids.length - 1].id]; col += s.stages.length; }
    else { prev = [r.id]; col += 1; }
    void r;
  }
  if (aborted) result = "ABORTED";
  const post = postRun(doc.post || {}, result, "", ev.previous);
  if (doc.agent && doc.agent.type !== "none") L("[Pipeline] }\n[Pipeline] // node");
  L("[Pipeline] End of Pipeline");
  if (result === "FAILURE") L("ERROR: script returned exit code 1");
  L("Finished: " + result);
  return { result, stages: flat, post, log: log.filter((x) => x != null).join("\n"), env, params, notes };
}

/** Remplace ${VAR}, ${env.VAR}, ${params.X} et $VAR dans une chaîne « Groovy » à guillemets doubles. */
function interp(s, env, params) {
  return String(s).replace(/\$\{(?:env\.)?(\w+)\}|\$\{params\.(\w+)\}|\$(\w+)/g, (m, a, p, b) => (p ? String(params[p] ?? "") : (env[a || b] ?? m)));
}

/* ------------------------------------------------------------------ critères */
function allStages(doc) { const out = []; const w = (l) => l.forEach((s) => { out.push(s); w(s.parallel || []); w(s.stages || []); }); w(doc.stages); return out; }
function stepsDeep(steps, out = []) { for (const s of steps || []) { out.push(s); if (s.children) stepsDeep(s.children, out); } return out; }
const stepHas = (s, tok) => s.name === tok || (s.cmd || "").includes(tok) || (s.label || "").includes(tok) || (s.creds || []).some((c) => c.id === tok);
const fmt = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " et " + a[a.length - 1];
const agentStr = (a) => !a ? "aucun" : a.type === "docker" ? "docker:" + a.image : a.type === "label" ? "label:" + a.label : a.type;

/**
 * checks : { stages, agent, steps, order, parallel, env, credentials, options, timeout, parameters, triggers, post,
 *            postSteps, when, contains, lacks, noWarnings, scenarios: [{ event, run, skip, result, post, label }] }
 */
export function evaluate(text, checks = {}) {
  const { doc, issues } = parse(text);
  const errs = issues.filter((i) => i.level === "error"), warns = issues.filter((i) => i.level === "warn");
  const out = [{ ok: !errs.length, label: errs.length ? "Le Jenkinsfile est valide (" + errs.length + " erreur" + (errs.length > 1 ? "s" : "") + " à corriger)" : "Le Jenkinsfile est valide" }];
  const push = (ok, label) => out.push({ ok: !!doc && !!ok, label });
  const byName = doc ? Object.fromEntries(allStages(doc).map((s) => [s.name, s])) : {};
  for (const [k, v] of Object.entries(checks)) {
    switch (k) {
      case "stages": push(doc && v.length === doc.stages.length && v.every((n, i) => doc.stages[i].name === n), "Les stages sont, dans l'ordre : " + v.join(" → ")); break;
      case "agent": for (const [where, a] of Object.entries(v)) { const got = where === "pipeline" ? doc && doc.agent : byName[where] && byName[where].agent; push(agentStr(got) === a, (where === "pipeline" ? "Le pipeline" : "Le stage " + where) + " tourne sur l'agent " + a.replace(/^docker:/, "docker ").replace(/^label:/, "label ")); } break;
      case "steps": for (const [st, toks] of Object.entries(v)) { const ss = byName[st] ? stepsDeep(byName[st].steps) : []; push(toks.every((t) => ss.some((s) => stepHas(s, t))), "Le stage " + st + " lance " + toks.map((t) => "« " + t + " »").join(", ")); } break;
      case "order": for (const [st, toks] of Object.entries(v)) { const ss = byName[st] ? stepsDeep(byName[st].steps) : []; let i = 0; const ok = toks.every((t) => { while (i < ss.length && !stepHas(ss[i], t)) i++; return i++ < ss.length; }); push(ok, "Dans " + st + ", l'ordre est : " + toks.join(" → ")); } break;
      case "parallel": for (const [st, kids] of Object.entries(v)) { const got = byName[st] && byName[st].parallel ? byName[st].parallel.map((s) => s.name) : []; push(kids.length === got.length && kids.every((n) => got.includes(n)), st + " lance en parallèle " + fmt(kids)); } break;
      case "env": for (const [name, val] of Object.entries(v)) { const e = doc && doc.environment[name]; push(e && !e.cred && e.value === val, "La variable " + name + " vaut « " + val + " »"); } break;
      case "credentials": for (const [name, id] of Object.entries(v)) { const e = doc && doc.environment[name]; const inWith = doc && allStages(doc).some((s) => stepsDeep(s.steps).some((x) => (x.creds || []).some((c) => c.id === id && c.vars.includes(name)))) || doc && Object.values(doc.post).some((p) => stepsDeep(p).some((x) => (x.creds || []).some((c) => c.id === id && c.vars.includes(name)))); push((e && e.cred === id) || inWith, "Le secret « " + id + " » arrive dans " + name + " par les credentials Jenkins"); } break;
      case "options": push(doc && v.every((o) => doc.options.some((x) => x.name === o)), "Options du pipeline : " + fmt(v)); break;
      case "timeout": { const t = doc && doc.options.find((o) => o.name === "timeout"); const minutes = t ? (t.args.time ?? t.args._0) * ((t.args.unit || "MINUTES") === "HOURS" ? 60 : (t.args.unit || "MINUTES") === "SECONDS" ? 1 / 60 : 1) : Infinity; push(minutes <= v, "Le pipeline s'arrête au bout de " + v + " minutes au plus"); break; }
      case "parameters": push(doc && v.every((n) => doc.parameters.some((p) => p.args.name === n)), "Le build demande " + fmt(v.map((n) => "le paramètre " + n))); break;
      case "triggers": push(doc && v.every((t) => doc.triggers.some((x) => x.name === t)), "Déclencheurs : " + fmt(v)); break;
      case "post": for (const [where, conds] of Object.entries(v)) { const p = where === "pipeline" ? doc && doc.post : byName[where] && byName[where].post; push(p && conds.every((c) => p[c]), (where === "pipeline" ? "Le pipeline" : "Le stage " + where) + " a un bloc post " + fmt(conds)); } break;
      case "postSteps": for (const [key, toks] of Object.entries(v)) { const [where, cond] = key.split("."); const p = where === "pipeline" ? doc && doc.post : byName[where] && byName[where].post; const ss = p && p[cond] ? stepsDeep(p[cond]) : []; push(toks.every((t) => ss.some((s) => stepHas(s, t))), "post " + cond + (where === "pipeline" ? "" : " de " + where) + " lance " + toks.map((t) => "« " + t + " »").join(", ")); } break;
      case "when": for (const [st, has] of Object.entries(v)) push(byName[st] && byName[st].when && JSON.stringify(byName[st].when).includes(has), "Le stage " + st + " a une condition when (" + has + ")"); break;
      case "contains": for (const t of v) push(text.includes(t), "Le fichier contient « " + t + " »"); break;
      case "lacks": for (const t of v) push(!text.includes(t), "Le fichier ne contient plus « " + t + " »"); break;
      case "noWarnings": push(!warns.length, warns.length ? "Aucun avertissement (" + warns.length + " restant" + (warns.length > 1 ? "s" : "") + ")" : "Aucun avertissement"); break;
      case "scenarios":
        for (const s of v) {
          let ok = !!doc;
          if (ok) {
            const r = simulate(doc, s.event);
            const st = Object.fromEntries(r.stages.map((x) => [x.name, x]));
            ok = (s.result == null || r.result === s.result) &&
              (s.run || []).every((n) => st[n] && st[n].status === "success") &&
              (s.fail || []).every((n) => st[n] && st[n].status === "failure") &&
              (s.skip || []).every((n) => st[n] && st[n].status === "skipped") &&
              (s.post || []).every((c) => r.post.includes(c)) && (s.noPost || []).every((c) => !r.post.includes(c));
          }
          out.push({ ok, label: s.label || scenarioLabel(s) });
        }
        break;
      default: throw new Error("critère de vérification inconnu : " + k);
    }
  }
  return out;
}

export function describeEvent(ev = {}) {
  if (ev.pr) return "pull request #" + (ev.pr.id || 7) + " vers " + (ev.pr.target || "main");
  if (ev.tag) return "tag " + ev.tag;
  return "branche " + (ev.branch || "main") + (ev.params && Object.keys(ev.params).length ? " (" + Object.entries(ev.params).map(([k, x]) => k + "=" + x).join(", ") + ")" : "");
}

function scenarioLabel(s) {
  const parts = [];
  if (s.run && s.run.length) parts.push(fmt(s.run) + (s.run.length > 1 ? " réussissent" : " réussit"));
  if (s.fail && s.fail.length) parts.push(fmt(s.fail) + (s.fail.length > 1 ? " échouent" : " échoue"));
  if (s.skip && s.skip.length) parts.push(fmt(s.skip) + (s.skip.length > 1 ? " sont sautés" : " est sauté"));
  if (s.post && s.post.length) parts.push("post " + fmt(s.post) + " s'exécute" + (s.post.length > 1 ? "nt" : ""));
  if (s.result) parts.push("résultat " + s.result);
  const ev = s.event || {};
  return "Sur " + describeEvent(ev) + (ev.fail && ev.fail.length ? " avec " + fmt(ev.fail) + " en échec" : "") + " : " + parts.join(", ");
}

/** Pour l'interface : problèmes et simulation de chaque événement. */
export function analyze(text, events = []) {
  const { doc, issues } = parse(text);
  return { doc, issues, runs: doc ? events.map((ev) => ({ event: ev, label: describeEvent(ev) + (ev.fail && ev.fail.length ? ", " + fmt(ev.fail) + " en échec" : ""), ...simulate(doc, ev) })) : [] };
}
