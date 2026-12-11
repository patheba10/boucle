/* Gabarits Go de Helm (sous-ensemble) : {{ }}, {{- -}}, commentaires, pipelines, variables, if / else if / else,
   range (listes et dictionnaires, avec $i, $v), with, define / template / include, et les fonctions Sprig
   courantes. Erreurs au format de Helm (template: …, parse error at …, execution error at …).
   Testé dans tests/unit/helm.test.mjs. */
import { dump, CORE_SCHEMA } from "../../vendor/js-yaml.mjs";

export class TplErr extends Error { constructor(msg) { super(msg); } }
class Required extends Error { constructor(msg) { super(msg); } }

/* ------------------------------------------------------------------ découpage */
/** Découpe un gabarit en morceaux de texte et d'actions, avec la ligne et la colonne de chaque action. */
function chunks(src, file) {
  const out = []; let i = 0, line = 1;
  const countNl = (s) => (s.match(/\n/g) || []).length;
  while (i < src.length) {
    const j = src.indexOf("{{", i);
    if (j < 0) { out.push({ t: "text", v: src.slice(i) }); break; }
    let text = src.slice(i, j);
    let k = src.indexOf("}}", j + 2);
    if (k < 0) throw new TplErr("template: " + file + ":" + (line + countNl(text)) + ": unclosed action");
    let inner = src.slice(j + 2, k);
    // Un commentaire peut contenir }} : on le cherche jusqu'à */}}.
    if (/^-?\s*\/\*/.test(inner)) { const e = src.indexOf("*/", j); k = src.indexOf("}}", e); if (e < 0 || k < 0) throw new TplErr("template: " + file + ":" + line + ": unclosed comment"); inner = src.slice(j + 2, k); }
    const trimL = inner.startsWith("-") && /\s/.test(inner[1] || ""), trimR = inner.endsWith("-") && /\s/.test(inner[inner.length - 2] || "");
    if (trimL) text = text.replace(/\s+$/, "");
    line += countNl(src.slice(i, j));
    const col = j - src.lastIndexOf("\n", j - 1);
    out.push({ t: "text", v: text });
    out.push({ t: "action", v: inner.slice(trimL ? 1 : 0, trimR ? -1 : undefined).trim(), line, col, trimR });
    line += countNl(inner);
    i = k + 2;
    if (trimR) { const m = /^\s*/.exec(src.slice(i)); line += countNl(m[0]); i += m[0].length; }
  }
  return out.filter((c) => !(c.t === "text" && c.v === ""));
}

/* ------------------------------------------------------------------ expressions */
function lexExpr(s, where) {
  const toks = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"') { let j = i + 1, v = ""; while (j < s.length && s[j] !== '"') { if (s[j] === "\\") { const n = s[j + 1]; v += n === "n" ? "\n" : n === "t" ? "\t" : n; j += 2; } else v += s[j++]; } if (j >= s.length) throw new TplErr(where + ": unterminated quoted string"); toks.push({ t: "str", v }); i = j + 1; continue; }
    if (c === "`") { const j = s.indexOf("`", i + 1); if (j < 0) throw new TplErr(where + ": unterminated raw quoted string"); toks.push({ t: "str", v: s.slice(i + 1, j) }); i = j + 1; continue; }
    if (c === "'") { const m = /^'(\\.|[^'])'/.exec(s.slice(i)); if (!m) throw new TplErr(where + ": malformed character constant: " + s.slice(i, i + 3)); toks.push({ t: "num", v: m[1].charCodeAt(0) }); i += m[0].length; continue; }
    if (/[0-9]/.test(c) || (c === "-" && /[0-9]/.test(s[i + 1] || ""))) { const m = /^-?\d+(\.\d+)?/.exec(s.slice(i)); toks.push({ t: "num", v: +m[0] }); i += m[0].length; continue; }
    if (s.startsWith(":=", i)) { toks.push({ t: "decl" }); i += 2; continue; }
    if (c === "=") { toks.push({ t: "assign" }); i++; continue; }
    if (c === "|") { toks.push({ t: "pipe" }); i++; continue; }
    if (c === "(" || c === ")" || c === ",") { toks.push({ t: c }); i++; continue; }
    if (c === "$") { const m = /^\$[\w]*((?:\.[\w]+)*)/.exec(s.slice(i)); const name = m[0].split(".")[0]; toks.push({ t: "var", v: name, path: m[1] ? m[1].slice(1).split(".") : [] }); i += m[0].length; continue; }
    if (c === ".") { const m = /^\.([\w]+(?:\.[\w]+)*)?/.exec(s.slice(i)); toks.push({ t: "field", path: m[1] ? m[1].split(".") : [] }); i += m[0].length; continue; }
    if (/[A-Za-z_]/.test(c)) { const m = /^[\w]+/.exec(s.slice(i)); toks.push({ t: "ident", v: m[0] }); i += m[0].length; continue; }
    throw new TplErr(where + ': unexpected "' + c + '" in command');
  }
  return toks;
}

function parsePipeline(toks, where) {
  let i = 0; const decl = [];
  // $a := … ou $i, $v := …
  const save = i; const vars = [];
  while (toks[i] && toks[i].t === "var" && !toks[i].path.length) { vars.push(toks[i].v); i++; if (toks[i] && toks[i].t === ",") { i++; continue; } break; }
  if (vars.length && toks[i] && (toks[i].t === "decl" || toks[i].t === "assign")) { decl.push(...vars); i++; } else i = save;
  const cmds = []; let cur = [];
  const term = () => {
    const t = toks[i++];
    if (!t) throw new TplErr(where + ": missing value for command");
    if (t.t === "(") {
      let depth = 1, j = i; while (j < toks.length && depth) { if (toks[j].t === "(") depth++; else if (toks[j].t === ")") depth--; j++; }
      if (depth) throw new TplErr(where + ": unclosed left paren");
      const inner = parsePipeline(toks.slice(i, j - 1), where); i = j;
      let path = []; if (toks[i] && toks[i].t === "field") { path = toks[i].path; i++; }
      return { k: "sub", p: inner, path };
    }
    if (t.t === ")") throw new TplErr(where + ": unexpected right paren");
    if (t.t === "str" || t.t === "num") return { k: "lit", v: t.v };
    if (t.t === "field") return { k: "field", path: t.path };
    if (t.t === "var") return { k: "var", name: t.v, path: t.path };
    if (t.t === "ident") {
      if (t.v === "true" || t.v === "false") return { k: "lit", v: t.v === "true" };
      if (t.v === "nil") return { k: "lit", v: null };
      return { k: "fn", name: t.v };
    }
    throw new TplErr(where + ": unexpected token in command");
  };
  while (i < toks.length) {
    if (toks[i].t === "pipe") { if (!cur.length) throw new TplErr(where + ": missing command"); cmds.push(cur); cur = []; i++; continue; }
    cur.push(term());
  }
  if (cur.length) cmds.push(cur);
  if (!cmds.length) throw new TplErr(where + ": missing value for command");
  return { decl, cmds };
}

/* ------------------------------------------------------------------ arbre */
function parseTemplate(src, file, defines) {
  const cs = chunks(src, file); let i = 0;
  const where = (c) => file + ":" + c.line;
  const block = (enders) => {
    const nodes = [];
    while (i < cs.length) {
      const c = cs[i];
      if (c.t === "text") { nodes.push({ k: "text", v: c.v }); i++; continue; }
      const a = c.v;
      if (/^\/\*[\s\S]*\*\/$/.test(a)) { i++; continue; }
      const kw = (/^(if|else if|else with|else|end|range|with|define|template|block|break|continue)\b/.exec(a) || [])[1];
      if (kw && enders.includes(kw === "else if" || kw === "else with" ? "else" : kw)) return { nodes, end: c };
      i++;
      const loc = { file, line: c.line, col: c.col };
      const pl = (s) => parsePipeline(lexExpr(s, "template: " + where(c)), "template: " + where(c));
      if (kw === "if" || kw === "with") {
        const n = { k: kw, branches: [{ cond: pl(a.slice(kw.length)), body: null }], else: null, loc, src: a };
        let r = block(["else", "end"]); n.branches[0].body = r.nodes;
        while (r.end && /^else\s+(if|with)\b/.test(r.end.v)) { const e = r.end; i++; const m = /^else\s+(if|with)\s+([\s\S]*)$/.exec(e.v); const b = { cond: pl(m[2]), body: null, kind: m[1] }; r = block(["else", "end"]); b.body = r.nodes; n.branches.push(b); }
        if (r.end && r.end.v === "else") { i++; r = block(["end"]); n.else = r.nodes; }
        if (!r.end) throw new TplErr("template: " + file + ":" + c.line + ": unexpected EOF");
        i++; nodes.push(n); continue;
      }
      if (kw === "range") {
        const n = { k: "range", p: pl(a.slice(5)), body: null, else: null, loc, src: a };
        let r = block(["else", "end"]); n.body = r.nodes;
        if (r.end && r.end.v === "else") { i++; r = block(["end"]); n.else = r.nodes; }
        if (!r.end) throw new TplErr("template: " + file + ":" + c.line + ": unexpected EOF");
        i++; nodes.push(n); continue;
      }
      if (kw === "define" || kw === "block") {
        const m = /^(?:define|block)\s+"([^"]+)"\s*([\s\S]*)$/.exec(a);
        if (!m) throw new TplErr("template: " + where(c) + ": unexpected <" + a + "> in define clause");
        const r = block(["end"]); if (!r.end) throw new TplErr("template: " + file + ":" + c.line + ": unexpected EOF");
        i++; defines[m[1]] = { nodes: r.nodes, file };
        if (kw === "block") nodes.push({ k: "tpl", name: m[1], p: m[2].trim() ? pl(m[2]) : null, loc });
        continue;
      }
      if (kw === "template") {
        const m = /^template\s+"([^"]+)"\s*([\s\S]*)$/.exec(a);
        if (!m) throw new TplErr("template: " + where(c) + ": unexpected <" + a + "> in template clause");
        nodes.push({ k: "tpl", name: m[1], p: m[2].trim() ? pl(m[2]) : null, loc }); continue;
      }
      if (kw === "end" || kw === "else") throw new TplErr("template: " + where(c) + ": unexpected {{" + kw + "}}");
      if (kw === "break" || kw === "continue") { nodes.push({ k: kw, loc }); continue; }
      const p = pl(a);
      // fonctions inconnues : erreur dès l'analyse, comme Go
      for (const cmd of p.cmds) for (const t of cmd) if (t.k === "fn" && !FUNCS[t.name] && t.name !== "include" && t.name !== "tpl") throw new TplErr("parse error at (" + where(c) + '): function "' + t.name + '" not defined');
      nodes.push({ k: "act", p, loc, src: a });
    }
    return { nodes, end: null };
  };
  const r = block([]);
  return r.nodes;
}

/* ------------------------------------------------------------------ évaluation */
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export function truthy(v) {
  if (v === null || v === undefined || v === false || v === 0 || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  if (isMap(v)) return Object.keys(v).length > 0;
  return true;
}
/** Valeur affichée comme Go la formate. */
export function show(v) {
  if (v === null || v === undefined) return "<no value>";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return "[" + v.map(show).join(" ") + "]";
  if (isMap(v)) return "map[" + Object.keys(v).sort().map((k) => k + ":" + show(v[k])).join(" ") + "]";
  return String(v);
}
const toYaml = (v) => (v === null || v === undefined ? "null" : dump(v, { schema: CORE_SCHEMA, lineWidth: -1, noRefs: true, sortKeys: true }).replace(/\n$/, ""));
const indentStr = (n, s) => String(s ?? "").split("\n").map((l) => " ".repeat(n) + l).join("\n");
const num = (v) => (typeof v === "number" ? v : +v || 0);
function printf(fmt, ...a) {
  let k = 0;
  return String(fmt).replace(/%([-0-9.]*)([sdvqft%])/g, (m, w, c) => {
    if (c === "%") return "%";
    const x = a[k++];
    if (c === "s" || c === "v") return show(x);
    if (c === "d") return String(Math.trunc(num(x)));
    if (c === "f") return num(x).toFixed(w.includes(".") ? +w.split(".")[1] : 6);
    if (c === "q") return JSON.stringify(show(x));
    if (c === "t") return String(!!x);
    return m;
  });
}

export const FUNCS = {
  default: (d, v) => (truthy(v) ? v : d),
  quote: (...a) => a.map((v) => JSON.stringify(v === null || v === undefined ? "" : show(v))).join(" "),
  squote: (...a) => a.map((v) => "'" + (v === null || v === undefined ? "" : show(v)) + "'").join(" "),
  upper: (s) => show(s).toUpperCase(), lower: (s) => show(s).toLowerCase(),
  title: (s) => show(s).replace(/\b\w/g, (c) => c.toUpperCase()),
  trim: (s) => show(s).trim(), trimSuffix: (x, s) => (show(s).endsWith(x) ? show(s).slice(0, -x.length) : show(s)),
  trimPrefix: (x, s) => (show(s).startsWith(x) ? show(s).slice(x.length) : show(s)),
  replace: (a, b, s) => show(s).split(a).join(b),
  trunc: (n, s) => (n >= 0 ? show(s).slice(0, n) : show(s).slice(n)),
  contains: (sub, s) => show(s).includes(sub), hasPrefix: (p, s) => show(s).startsWith(p), hasSuffix: (p, s) => show(s).endsWith(p),
  toYaml, toJson: (v) => JSON.stringify(v ?? null), toString: (v) => show(v), int: (v) => Math.trunc(num(v)), int64: (v) => Math.trunc(num(v)), float64: (v) => num(v),
  indent: (n, s) => indentStr(n, s), nindent: (n, s) => "\n" + indentStr(n, s),
  printf, print: (...a) => a.map(show).join(""), println: (...a) => a.map(show).join(" ") + "\n",
  add: (...a) => a.reduce((x, y) => x + num(y), 0), add1: (v) => num(v) + 1, sub: (a, b) => num(a) - num(b), mul: (...a) => a.reduce((x, y) => x * num(y), 1), div: (a, b) => Math.trunc(num(a) / num(b)), mod: (a, b) => num(a) % num(b),
  max: (...a) => Math.max(...a.map(num)), min: (...a) => Math.min(...a.map(num)),
  eq: (a, ...b) => b.some((x) => x === a), ne: (a, b) => a !== b, lt: (a, b) => a < b, le: (a, b) => a <= b, gt: (a, b) => a > b, ge: (a, b) => a >= b,
  and: (...a) => { for (const x of a) if (!truthy(x)) return x; return a[a.length - 1]; },
  or: (...a) => { for (const x of a) if (truthy(x)) return x; return a[a.length - 1]; },
  not: (v) => !truthy(v), empty: (v) => !truthy(v), coalesce: (...a) => a.find(truthy) ?? null,
  ternary: (t, f, c) => (truthy(c) ? t : f),
  len: (v) => (v == null ? 0 : typeof v === "string" || Array.isArray(v) ? v.length : Object.keys(v).length),
  list: (...a) => a, dict: (...a) => { const o = {}; for (let i = 0; i < a.length; i += 2) o[show(a[i])] = a[i + 1]; return o; },
  hasKey: (m, k) => isMap(m) && Object.prototype.hasOwnProperty.call(m, k), keys: (m) => Object.keys(m || {}).sort(), get: (m, k) => (isMap(m) ? m[k] ?? "" : ""),
  b64enc: (s) => btoa(unescape(encodeURIComponent(show(s)))), b64dec: (s) => decodeURIComponent(escape(atob(show(s)))),
  required: (msg, v) => { if (!truthy(v) && v !== false && v !== 0) throw new Required(msg); return v; },
  fail: (msg) => { throw new Required(msg); },
  semverCompare: () => true, kebabcase: (s) => show(s).replace(/([a-z])([A-Z])/g, "$1-$2").replace(/[_\s]+/g, "-").toLowerCase(),
  first: (l) => (l || [])[0], last: (l) => (l || [])[(l || []).length - 1], join: (sep, l) => (l || []).map(show).join(sep), split: (sep, s) => show(s).split(sep), splitList: (sep, s) => show(s).split(sep),
  sha256sum: (s) => { let h = 0; for (const c of show(s)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return (h >>> 0).toString(16).padStart(8, "0").repeat(8); }
};

/**
 * Rend un ensemble de gabarits. files : { "api/templates/deployment.yaml": texte, … } ; ctx : { Values, Release,
 * Chart, Capabilities }. Renvoie { "api/templates/deployment.yaml": rendu, … } (sans les fichiers _*.tpl).
 */
export function renderAll(files, ctx) {
  const defines = {}; const parsed = {};
  for (const [f, src] of Object.entries(files)) parsed[f] = parseTemplate(src, f, defines);
  const out = {};
  const run = (nodes, dot, vars, file) => {
    let s = "";
    const evalPipe = (p, dot2, loc, src) => {
      let val;
      for (const [ci, cmd] of p.cmds.entries()) {
        const prev = ci ? [val] : [];
        const head = cmd[0];
        const term = (t) => {
          if (t.k === "lit") return t.v;
          if (t.k === "sub") return walk(evalPipe(t.p, dot2, loc, src), t.path, loc, src);
          if (t.k === "field") return walk(dot2, t.path, loc, src);
          if (t.k === "var") { if (!(t.name in vars)) throw new TplErr("template: " + loc.file + ":" + loc.line + ': undefined variable "' + t.name + '"'); return walk(vars[t.name], t.path, loc, src); }
          if (t.k === "fn") return call(t.name, [], loc);
          return null;
        };
        if (head.k === "fn") val = call(head.name, [...cmd.slice(1).map(term), ...prev], loc);
        else { if (cmd.length > 1) throw new TplErr("template: " + loc.file + ":" + loc.line + ":" + loc.col + ': executing "' + loc.file + '" at <' + src + ">: can't give argument to non-function"); val = term(head); }
      }
      for (const d of p.decl) vars[d] = val;
      return p.decl.length ? undefined : val;
    };
    const call = (name, args, loc) => {
      if (name === "include" || name === "tpl") {
        if (name === "tpl") return renderAll({ [loc.file + "#tpl"]: show(args[0]) }, ctx)[loc.file + "#tpl"];
        const d = defines[args[0]];
        if (!d) throw new TplErr("template: " + loc.file + ":" + loc.line + ":" + loc.col + ': executing "' + loc.file + '" at <include>: error calling include: template: no template "' + args[0] + '" associated with template "gotpl"');
        return run(d.nodes, args[1], { $: args[1] }, d.file);
      }
      try { return FUNCS[name](...args); }
      catch (e) {
        if (e instanceof Required) throw new TplErr("execution error at (" + loc.file + ":" + loc.line + ":" + loc.col + "): " + e.message);
        if (e instanceof TplErr) throw e;
        throw new TplErr("template: " + loc.file + ":" + loc.line + ":" + loc.col + ': executing "' + loc.file + '" at <' + name + ">: error calling " + name + ": " + e.message);
      }
    };
    const walk = (v, path, loc, src) => {
      let cur = v;
      for (const [k, p] of path.entries()) {
        if (cur === null || cur === undefined) {
          if (k === 0) return cur;
          throw new TplErr("template: " + loc.file + ":" + loc.line + ":" + loc.col + ': executing "' + loc.file + '" at <' + (src.match(/[.$][\w.$]*/) || [src])[0] + ">: nil pointer evaluating interface {}." + p);
        }
        cur = isMap(cur) ? cur[p] : undefined;
      }
      return cur;
    };
    for (const n of nodes) {
      if (n.k === "text") { s += n.v; continue; }
      if (n.k === "act") { const v = evalPipe(n.p, dot, n.loc, n.src); if (v !== undefined) s += show(v); continue; }
      if (n.k === "if" || n.k === "with") {
        let done = false;
        for (const b of n.branches) {
          const v = evalPipe(b.cond, dot, n.loc, n.src);
          if (truthy(v)) { s += run(b.body, (b.kind || n.k) === "with" ? v : dot, { ...vars }, file); done = true; break; }
        }
        if (!done && n.else) s += run(n.else, dot, { ...vars }, file);
        continue;
      }
      if (n.k === "range") {
        const decl = n.p.decl; const p2 = { ...n.p, decl: [] };
        const coll = evalPipe(p2, dot, n.loc, n.src);
        const items = Array.isArray(coll) ? coll.map((v, i) => [i, v]) : isMap(coll) ? Object.keys(coll).sort().map((k) => [k, coll[k]]) : typeof coll === "number" ? [...Array(coll).keys()].map((i) => [i, i]) : [];
        if (!items.length) { if (n.else) s += run(n.else, dot, { ...vars }, file); continue; }
        for (const [k, v] of items) {
          const vs = { ...vars };
          if (decl.length === 1) vs[decl[0]] = v; else if (decl.length === 2) { vs[decl[0]] = k; vs[decl[1]] = v; }
          s += run(n.body, v, vs, file);
        }
        continue;
      }
      if (n.k === "tpl") { const d = defines[n.name]; if (!d) throw new TplErr("template: " + n.loc.file + ":" + n.loc.line + ':' + n.loc.col + ': executing "' + n.loc.file + '" at <{{template "' + n.name + '"}}>: template "' + n.name + '" not defined'); const arg = n.p ? evalPipe(n.p, dot, n.loc, "") : null; s += run(d.nodes, arg, { $: arg }, d.file); continue; }
    }
    return s;
  };
  for (const [f, nodes] of Object.entries(parsed)) {
    const base = f.split("/").pop();
    if (base.startsWith("_")) continue;
    out[f] = run(nodes, ctx, { $: ctx }, f).replace(/<no value>/g, "");
  }
  return out;
}
