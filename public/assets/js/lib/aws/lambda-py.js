/* Exécution simulée d'une fonction Lambda Python : un petit sous-ensemble de Python, suffisant pour un handler
   d'exercice (affectations, if / elif / else, return, print, f-strings, dict / list, event.get, json.dumps,
   os.environ, fonctions définies dans le module). Les erreurs suivent le format de Lambda (errorMessage,
   errorType). Testé dans tests/unit/aws.test.mjs. */

class PyErr extends Error { constructor(type, msg) { super(msg); this.type = type; } }
class Ret { constructor(v) { this.v = v; } }
let line = 0; // ligne de l'instruction en cours, pour la trace d'erreur

/** Archive créée par la commande zip simulée : { chemin: contenu }. */
export function unzipText(z) { if (!/^PK\u0003\u0004/.test(z)) throw new Error("pas une archive"); return JSON.parse(z.slice(4)); }

const repr = (v) => v === null ? "None" : v === true ? "True" : v === false ? "False" : typeof v === "string" ? "'" + v.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'" : Array.isArray(v) ? "[" + v.map(repr).join(", ") + "]" : typeof v === "object" ? "{" + Object.entries(v).map(([k, x]) => repr(k) + ": " + repr(x)).join(", ") + "}" : typeof v === "function" ? "<function>" : String(v);
const str = (v) => (typeof v === "string" ? v : repr(v));
export function pyJson(v) {
  if (v === null || v === undefined) return "null";
  if (typeof v === "string") return JSON.stringify(v).replace(/[\u007f-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  if (typeof v === "number" || typeof v === "boolean") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(pyJson).join(", ") + "]";
  if (typeof v === "object") return "{" + Object.entries(v).map(([k, x]) => pyJson(k) + ": " + pyJson(x)).join(", ") + "}";
  throw new PyErr("TypeError", "Object of type function is not JSON serializable");
}
const truthy = (v) => !(v === null || v === false || v === 0 || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "object" && v !== null && !Array.isArray(v) && !Object.keys(v).length));
const typeName = (v) => v === null ? "NoneType" : typeof v === "string" ? "str" : typeof v === "boolean" ? "bool" : typeof v === "number" ? (Number.isInteger(v) ? "int" : "float") : Array.isArray(v) ? "list" : typeof v === "object" ? "dict" : "function";

/* ------------------------------------------------------------------ expressions */
function lex(src, line) {
  const t = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t") { i++; continue; }
    if (c === "#") break;
    const fm = /^([fFrRbB]{0,2})("""|'''|"|')/.exec(src.slice(i));
    if (fm && (fm[1] === "" || /[A-Za-z]/.test(fm[1]))) {
      const q = fm[2]; let j = i + fm[0].length; let s = "";
      while (j < src.length && src.slice(j, j + q.length) !== q) { if (src[j] === "\\" && !/r/i.test(fm[1])) { const n = src[j + 1]; s += n === "n" ? "\n" : n === "t" ? "\t" : n; j += 2; } else s += src[j++]; }
      if (j >= src.length) throw new PyErr("SyntaxError", "unterminated string literal (line " + line + ")");
      t.push({ k: /f/i.test(fm[1]) ? "fstr" : "str", v: s }); i = j + q.length; continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1]))) { const m = /^\d+(\.\d+)?([eE][-+]?\d+)?/.exec(src.slice(i)) || /^\.\d+/.exec(src.slice(i)); t.push({ k: "num", v: Number(m[0]) }); i += m[0].length; continue; }
    if (/[A-Za-z_]/.test(c)) { const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i)); t.push({ k: ["and", "or", "not", "in", "is", "None", "True", "False", "if", "else", "lambda"].includes(m[0]) ? m[0] : "id", v: m[0] }); i += m[0].length; continue; }
    const three = src.slice(i, i + 3), two = src.slice(i, i + 2);
    if (["**=", "//="].includes(three)) { t.push({ k: three }); i += 3; continue; }
    if (["==", "!=", "<=", ">=", "//", "**", "+=", "-=", "*=", "/=", "->"].includes(two)) { t.push({ k: two }); i += 2; continue; }
    if ("()[]{},:.+-*/%<>=".includes(c)) { t.push({ k: c }); i++; continue; }
    throw new PyErr("SyntaxError", "invalid syntax (line " + line + ")");
  }
  t.push({ k: "eof" }); return t;
}
function parseExpr(tokens, line) {
  let p = 0; const peek = () => tokens[p]; const next = () => tokens[p++];
  const expect = (k) => { const x = next(); if (x.k !== k) throw new PyErr("SyntaxError", "invalid syntax (line " + line + ")"); return x; };
  const ternary = () => { const a = or(); if (peek().k === "if") { next(); const c = or(); expect("else"); const b = ternary(); return { t: "if", c, a, b }; } return a; };
  const or = () => { let a = and(); while (peek().k === "or") { next(); a = { t: "or", a, b: and() }; } return a; };
  const and = () => { let a = not(); while (peek().k === "and") { next(); a = { t: "and", a, b: not() }; } return a; };
  const not = () => (peek().k === "not" ? (next(), { t: "not", a: not() }) : cmp());
  const cmp = () => {
    let a = add();
    for (;;) {
      const k = peek().k;
      if (["==", "!=", "<", ">", "<=", ">="].includes(k)) { next(); a = { t: "cmp", op: k, a, b: add() }; }
      else if (k === "in") { next(); a = { t: "in", a, b: add(), neg: false }; }
      else if (k === "not" && tokens[p + 1].k === "in") { p += 2; a = { t: "in", a, b: add(), neg: true }; }
      else if (k === "is") { next(); const neg = peek().k === "not" ? (next(), true) : false; a = { t: "is", a, b: add(), neg }; }
      else return a;
    }
  };
  const add = () => { let a = mul(); while (["+", "-"].includes(peek().k)) { const op = next().k; a = { t: "bin", op, a, b: mul() }; } return a; };
  const mul = () => { let a = unary(); while (["*", "/", "//", "%"].includes(peek().k)) { const op = next().k; a = { t: "bin", op, a, b: unary() }; } return a; };
  const unary = () => (peek().k === "-" ? (next(), { t: "neg", a: unary() }) : peek().k === "+" ? (next(), unary()) : postfix());
  const postfix = () => {
    let a = atom();
    for (;;) {
      const k = peek().k;
      if (k === ".") { next(); a = { t: "attr", a, n: expect("id").v }; }
      else if (k === "[") { next(); const i = ternary(); expect("]"); a = { t: "sub", a, i }; }
      else if (k === "(") { next(); const args = [], kw = {}; while (peek().k !== ")") { if (peek().k === "id" && tokens[p + 1].k === "=") { const n = next().v; next(); kw[n] = ternary(); } else args.push(ternary()); if (peek().k === ",") next(); else break; } expect(")"); a = { t: "call", f: a, args, kw }; }
      else return a;
    }
  };
  const atom = () => {
    const x = next();
    switch (x.k) {
      case "num": return { t: "lit", v: x.v };
      case "str": { let s = x.v; while (peek().k === "str") s += next().v; return { t: "lit", v: s }; }
      case "fstr": return { t: "fstr", parts: fparts(x.v, line) };
      case "None": return { t: "lit", v: null };
      case "True": return { t: "lit", v: true };
      case "False": return { t: "lit", v: false };
      case "id": return { t: "name", n: x.v };
      case "(": { if (peek().k === ")") { next(); return { t: "list", items: [] }; } const e = ternary(); if (peek().k === ",") { const items = [e]; while (peek().k === ",") { next(); if (peek().k === ")") break; items.push(ternary()); } expect(")"); return { t: "list", items }; } expect(")"); return e; }
      case "[": { const items = []; while (peek().k !== "]") { items.push(ternary()); if (peek().k === ",") next(); else break; } expect("]"); return { t: "list", items }; }
      case "{": { const pairs = []; while (peek().k !== "}") { const k = ternary(); expect(":"); pairs.push([k, ternary()]); if (peek().k === ",") next(); else break; } expect("}"); return { t: "dict", pairs }; }
      default: throw new PyErr("SyntaxError", "invalid syntax (line " + line + ")");
    }
  };
  const e = ternary(); if (peek().k !== "eof") throw new PyErr("SyntaxError", "invalid syntax (line " + line + ")");
  return e;
}
function fparts(s, line) {
  const out = []; let i = 0, lit = "";
  while (i < s.length) {
    if (s[i] === "{" && s[i + 1] === "{") { lit += "{"; i += 2; continue; }
    if (s[i] === "}" && s[i + 1] === "}") { lit += "}"; i += 2; continue; }
    if (s[i] === "{") { if (lit) out.push(lit); lit = ""; let d = 1, j = i + 1; while (j < s.length && d) { if (s[j] === "{") d++; else if (s[j] === "}") d--; j++; } const inner = s.slice(i + 1, j - 1); const [e, spec] = inner.split(/:(?![^[]*\])(?=[^'"]*$)/); out.push({ e: parseExpr(lex(e, line), line), spec }); i = j; continue; }
    lit += s[i++];
  }
  if (lit) out.push(lit); return out;
}

/* ------------------------------------------------------------------ évaluation */
function evalE(n, env) {
  switch (n.t) {
    case "lit": return n.v;
    case "fstr": return n.parts.map((x) => (typeof x === "string" ? x : fmt(evalE(x.e, env), x.spec))).join("");
    case "name": { for (let s = env; s; s = s.parent) if (n.n in s.vars) return s.vars[n.n]; throw new PyErr("NameError", "name '" + n.n + "' is not defined"); }
    case "list": return n.items.map((x) => evalE(x, env));
    case "dict": { const o = {}; for (const [k, v] of n.pairs) o[str(evalE(k, env))] = evalE(v, env); return o; }
    case "if": return truthy(evalE(n.c, env)) ? evalE(n.a, env) : evalE(n.b, env);
    case "or": { const a = evalE(n.a, env); return truthy(a) ? a : evalE(n.b, env); }
    case "and": { const a = evalE(n.a, env); return truthy(a) ? evalE(n.b, env) : a; }
    case "not": return !truthy(evalE(n.a, env));
    case "neg": return -num(evalE(n.a, env), "-");
    case "is": { const r = evalE(n.a, env) === evalE(n.b, env); return n.neg ? !r : r; }
    case "in": { const a = evalE(n.a, env), b = evalE(n.b, env); let r; if (typeof b === "string") r = b.includes(str(a)); else if (Array.isArray(b)) r = b.some((x) => JSON.stringify(x) === JSON.stringify(a)); else if (b && typeof b === "object") r = Object.prototype.hasOwnProperty.call(b, a); else throw new PyErr("TypeError", "argument of type '" + typeName(b) + "' is not iterable"); return n.neg ? !r : r; }
    case "cmp": { const a = evalE(n.a, env), b = evalE(n.b, env); if (n.op === "==") return JSON.stringify(a) === JSON.stringify(b); if (n.op === "!=") return JSON.stringify(a) !== JSON.stringify(b); if (typeof a !== typeof b || (typeof a !== "number" && typeof a !== "string")) throw new PyErr("TypeError", "'" + n.op + "' not supported between instances of '" + typeName(a) + "' and '" + typeName(b) + "'"); return n.op === "<" ? a < b : n.op === ">" ? a > b : n.op === "<=" ? a <= b : a >= b; }
    case "bin": {
      const a = evalE(n.a, env), b = evalE(n.b, env);
      if (n.op === "+") { if (typeof a === "string" && typeof b === "string") return a + b; if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b]; if (typeof a === "number" && typeof b === "number") return a + b; throw new PyErr("TypeError", typeof a === "string" ? 'can only concatenate str (not "' + typeName(b) + '") to str' : "unsupported operand type(s) for +: '" + typeName(a) + "' and '" + typeName(b) + "'"); }
      if (n.op === "*" && typeof a === "string" && typeof b === "number") return a.repeat(b);
      const x = num(a, n.op), y = num(b, n.op);
      if ((n.op === "/" || n.op === "//" || n.op === "%") && y === 0) throw new PyErr("ZeroDivisionError", n.op === "/" ? "division by zero" : "integer division or modulo by zero");
      return n.op === "-" ? x - y : n.op === "*" ? x * y : n.op === "/" ? x / y : n.op === "//" ? Math.floor(x / y) : ((x % y) + y) % y;
    }
    case "sub": {
      const a = evalE(n.a, env), i = evalE(n.i, env);
      if (Array.isArray(a) || typeof a === "string") { const k = i < 0 ? a.length + i : i; if (typeof i !== "number") throw new PyErr("TypeError", "list indices must be integers or slices, not " + typeName(i)); if (k < 0 || k >= a.length) throw new PyErr("IndexError", (typeof a === "string" ? "string" : "list") + " index out of range"); return a[k]; }
      if (a && typeof a === "object") { if (!Object.prototype.hasOwnProperty.call(a, i)) throw new PyErr("KeyError", repr(i)); return a[i]; }
      throw new PyErr("TypeError", "'" + typeName(a) + "' object is not subscriptable");
    }
    case "attr": return attr(evalE(n.a, env), n.n);
    case "call": {
      const f = evalE(n.f, env); const args = n.args.map((x) => evalE(x, env)); const kw = Object.fromEntries(Object.entries(n.kw).map(([k, v]) => [k, evalE(v, env)]));
      if (typeof f !== "function") throw new PyErr("TypeError", "'" + typeName(f) + "' object is not callable");
      return f(args, kw);
    }
    default: throw new PyErr("SyntaxError", "invalid syntax");
  }
}
function num(v, op) { if (typeof v === "number") return v; if (typeof v === "boolean") return +v; throw new PyErr("TypeError", "unsupported operand type(s) for " + op + ": '" + typeName(v) + "'"); }
function fmt(v, spec) { if (!spec) return str(v); const m = /^\.(\d+)f$/.exec(spec); if (m) return num(v, "format").toFixed(+m[1]); if (spec === ",") return num(v, "format").toLocaleString("en-US"); return str(v); }
function attr(o, n) {
  if (o && o.__module__ === "json") { if (n === "dumps") return ([v], kw) => (kw.indent ? JSON.stringify(v, null, kw.indent) : pyJson(v)); if (n === "loads") return ([s]) => { try { return JSON.parse(s); } catch { throw new PyErr("JSONDecodeError", "Expecting value: line 1 column 1 (char 0)"); } }; }
  if (o && o.__module__ === "os") { if (n === "environ") return o.environ; if (n === "getenv") return ([k, d = null]) => o.environ[k] ?? d; }
  if (typeof o === "string") {
    const m = { upper: () => o.toUpperCase(), lower: () => o.toLowerCase(), strip: () => o.trim(), title: () => o.replace(/\b\w/g, (c) => c.toUpperCase()), capitalize: () => o.charAt(0).toUpperCase() + o.slice(1).toLowerCase(), split: ([s]) => (s === undefined ? o.trim().split(/\s+/) : o.split(s)), replace: ([a, b]) => o.split(a).join(b), startswith: ([s]) => o.startsWith(s), endswith: ([s]) => o.endsWith(s), join: ([xs]) => xs.map(str).join(o), format: (args) => { let i = 0; return o.replace(/\{(\d*)\}/g, (_, k) => str(args[k === "" ? i++ : +k])); } }[n];
    if (m) return (args, kw) => m(args, kw);
  }
  if (Array.isArray(o)) { if (n === "append") return ([x]) => { o.push(x); return null; }; if (n === "count") return ([x]) => o.filter((y) => JSON.stringify(y) === JSON.stringify(x)).length; }
  if (o && typeof o === "object" && !Array.isArray(o)) {
    if (n === "get") return ([k, d = null]) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : d);
    if (n === "keys") return () => Object.keys(o); if (n === "values") return () => Object.values(o); if (n === "items") return () => Object.entries(o);
  }
  throw new PyErr("AttributeError", "'" + typeName(o) + "' object has no attribute '" + n + "'");
}
const BUILTINS = (prints) => ({
  print: (args, kw) => { prints.push(args.map(str).join(kw.sep ?? " ")); return null; },
  len: ([x]) => { if (x === null || typeof x === "number" || typeof x === "boolean") throw new PyErr("TypeError", "object of type '" + typeName(x) + "' has no len()"); return typeof x === "object" && !Array.isArray(x) ? Object.keys(x).length : x.length; },
  str: ([x = ""]) => str(x), int: ([x]) => { const v = parseInt(x, 10); if (Number.isNaN(v)) throw new PyErr("ValueError", "invalid literal for int() with base 10: " + repr(x)); return v; },
  float: ([x]) => { const v = parseFloat(x); if (Number.isNaN(v)) throw new PyErr("ValueError", "could not convert string to float: " + repr(x)); return v; },
  bool: ([x]) => truthy(x), round: ([x, d = 0]) => Math.round(x * 10 ** d) / 10 ** d, sum: ([xs]) => xs.reduce((a, b) => a + b, 0), max: (a) => Math.max(...(a.length === 1 ? a[0] : a)), min: (a) => Math.min(...(a.length === 1 ? a[0] : a)),
  sorted: ([xs]) => [...xs].sort(), list: ([xs = []]) => [...xs], dict: (_, kw) => ({ ...kw }), isinstance: ([x, t]) => typeName(x) === t.__type__,
  ValueError: ([m]) => ({ __exc__: "ValueError", m }), KeyError: ([m]) => ({ __exc__: "KeyError", m: repr(m) }), Exception: ([m]) => ({ __exc__: "Exception", m })
});

/* ------------------------------------------------------------------ instructions */
function parseBlock(lines, i, indent) {
  const body = [];
  while (i < lines.length) {
    const L = lines[i]; if (L.indent < indent) break;
    if (L.indent > indent) throw new PyErr("IndentationError", "unexpected indent (line " + L.n + ")");
    const s = L.s;
    let m;
    if ((m = /^def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*[^:]+)?:\s*$/.exec(s))) { const sub = lines[i + 1]; if (!sub || sub.indent <= indent) throw new PyErr("IndentationError", "expected an indented block after function definition on line " + L.n); const [blk, j] = parseBlock(lines, i + 1, sub.indent); body.push({ t: "def", name: m[1], params: m[2].split(",").map((x) => x.trim().split(":")[0].split("=")[0].trim()).filter(Boolean), body: blk, n: L.n }); i = j; continue; }
    if ((m = /^(if|elif|while)\s+(.+):\s*$/.exec(s)) || /^else\s*:\s*$/.test(s)) {
      const kind = m ? m[1] : "else"; const sub = lines[i + 1];
      if (!sub || sub.indent <= indent) throw new PyErr("IndentationError", "expected an indented block after '" + kind + "' statement on line " + L.n);
      const [blk, j] = parseBlock(lines, i + 1, sub.indent);
      const node = { t: kind, c: m ? parseExpr(lex(m[2], L.n), L.n) : null, body: blk, n: L.n };
      if (kind === "elif" || kind === "else") { const prev = body[body.length - 1]; if (!prev || prev.t !== "if") throw new PyErr("SyntaxError", "invalid syntax (line " + L.n + ")"); let tail = prev; while (tail.orelse && tail.orelse[0] && tail.orelse[0].t === "if" && tail.orelse[0].elif) tail = tail.orelse[0]; if (tail.orelse) throw new PyErr("SyntaxError", "invalid syntax (line " + L.n + ")"); tail.orelse = kind === "else" ? blk : [{ ...node, t: "if", elif: true }]; }
      else body.push(node);
      i = j; continue;
    }
    if ((m = /^for\s+([A-Za-z_]\w*)\s+in\s+(.+):\s*$/.exec(s))) { const sub = lines[i + 1]; const [blk, j] = parseBlock(lines, i + 1, sub ? sub.indent : indent + 4); body.push({ t: "for", v: m[1], e: parseExpr(lex(m[2], L.n), L.n), body: blk, n: L.n }); i = j; continue; }
    if ((m = /^import\s+([\w, ]+)$/.exec(s))) { body.push({ t: "import", mods: m[1].split(",").map((x) => x.trim()), n: L.n }); i++; continue; }
    if ((m = /^from\s+(\w+)\s+import\s+(.+)$/.exec(s))) { body.push({ t: "from", mod: m[1], names: m[2].split(",").map((x) => x.trim()), n: L.n }); i++; continue; }
    if (/^return\b/.test(s)) { const rest = s.slice(6).trim(); body.push({ t: "return", e: rest ? parseExpr(lex(rest, L.n), L.n) : null, n: L.n }); i++; continue; }
    if (/^raise\b/.test(s)) { body.push({ t: "raise", e: parseExpr(lex(s.slice(5).trim(), L.n), L.n), n: L.n }); i++; continue; }
    if (s === "pass") { i++; continue; }
    if ((m = /^([A-Za-z_][\w.\[\]"' ]*?)\s*(\+=|-=|\*=|=)(?!=)\s*(.+)$/.exec(s)) && !/^[^=]*[<>!]$/.test(m[1])) { body.push({ t: "assign", target: parseExpr(lex(m[1], L.n), L.n), op: m[2], e: parseExpr(lex(m[3], L.n), L.n), n: L.n }); i++; continue; }
    body.push({ t: "expr", e: parseExpr(lex(s, L.n), L.n), n: L.n }); i++;
  }
  return [body, i];
}
function exec(body, env) {
  for (const st of body) {
    line = st.n;
    switch (st.t) {
      case "def": { const fn = (args) => { const scope = { vars: {}, parent: env }; st.params.forEach((p, k) => { scope.vars[p] = args[k] ?? null; }); try { exec(st.body, scope); } catch (e) { if (e instanceof Ret) return e.v; throw e; } return null; }; fn.__def__ = st; env.vars[st.name] = fn; break; }
      case "import": for (const m of st.mods) { if (m === "json") env.vars.json = { __module__: "json" }; else if (m === "os") env.vars.os = { __module__: "os", environ: env.root.environ }; else if (!["logging", "datetime", "time", "boto3", "typing"].includes(m)) throw new PyErr("ModuleNotFoundError", "No module named '" + m + "'"); else env.vars[m] = { __module__: m }; } break;
      case "from": if (st.mod === "json") for (const n of st.names) env.vars[n] = attr({ __module__: "json" }, n); else if (!["typing", "datetime"].includes(st.mod)) throw new PyErr("ModuleNotFoundError", "No module named '" + st.mod + "'"); break;
      case "return": throw new Ret(st.e ? evalE(st.e, env) : null);
      case "raise": { const x = evalE(st.e, env); throw new PyErr(x && x.__exc__ ? x.__exc__ : "Exception", x && x.__exc__ ? str(x.m ?? "") : str(x)); }
      case "if": { if (truthy(evalE(st.c, env))) exec(st.body, env); else if (st.orelse) exec(st.orelse, env); break; }
      case "while": { let g = 0; while (truthy(evalE(st.c, env))) { if (++g > 10000) throw new PyErr("TimeoutError", "Task timed out after 3.00 seconds"); exec(st.body, env); } break; }
      case "for": { const it = evalE(st.e, env); const xs = Array.isArray(it) ? it : typeof it === "string" ? [...it] : it && typeof it === "object" ? Object.keys(it) : null; if (!xs) throw new PyErr("TypeError", "'" + typeName(it) + "' object is not iterable"); for (const x of xs) { env.vars[st.v] = x; exec(st.body, env); } break; }
      case "assign": {
        let v = evalE(st.e, env);
        if (st.op !== "=") v = evalE({ t: "bin", op: st.op[0], a: st.target, b: { t: "lit", v } }, env);
        if (st.target.t === "name") env.vars[st.target.n] = v;
        else if (st.target.t === "sub") { const o = evalE(st.target.a, env); const k = evalE(st.target.i, env); if (o === null || typeof o !== "object") throw new PyErr("TypeError", "'" + typeName(o) + "' object does not support item assignment"); o[k] = v; }
        else throw new PyErr("SyntaxError", "cannot assign to expression (line " + st.n + ")");
        break;
      }
      case "expr": evalE(st.e, env); break;
    }
  }
}
function lines(src) {
  const out = []; const raw = String(src).replace(/\r/g, "").split("\n");
  for (let i = 0; i < raw.length; i++) {
    let l = raw[i];
    // Une instruction qui continue tant qu'une parenthèse, un crochet ou une accolade reste ouvert.
    const depth = (x) => { let d = 0, q = null; for (let k = 0; k < x.length; k++) { const c = x[k]; if (q) { if (c === "\\") k++; else if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === "#") break; else if ("([{".includes(c)) d++; else if (")]}".includes(c)) d--; } return d; };
    const start = i; while (depth(l) > 0 && i + 1 < raw.length) l += " " + raw[++i].trim();
    if (!l.trim() || /^\s*#/.test(l)) continue;
    const tl = l.trim();
    if (tl.startsWith('"""') || tl.startsWith("'''")) { const q = tl.slice(0, 3); if (!tl.slice(3).includes(q)) { while (i + 1 < raw.length && !raw[++i].includes(q)); } continue; }
    out.push({ indent: /^\s*/.exec(l)[0].replace(/\t/g, "    ").length, s: l.trim(), n: start + 1 });
  }
  return out;
}

/** Exécute « module.fonction » d'une archive : { value, error: { errorMessage, errorType, stackTrace }, prints }. */
export function runHandler(files, handler, event, environ = {}) {
  const prints = [];
  const [mod, fn] = String(handler).split(/\.(?=[^.]+$)/);
  const file = files[mod.replace(/\./g, "/") + ".py"];
  if (file === undefined) return { error: { errorMessage: "Unable to import module '" + mod + "': No module named '" + mod + "'", errorType: "Runtime.ImportModuleError", requestId: "", stackTrace: [] }, prints };
  const root = { vars: { ...BUILTINS(prints), dict: Object.assign((a, kw) => ({ ...kw }), { __type__: "dict" }), str: Object.assign(BUILTINS(prints).str, { __type__: "str" }) }, parent: null, environ: { AWS_REGION: "ca-central-1", AWS_LAMBDA_FUNCTION_NAME: "fonction", ...environ } };
  root.root = root;
  const modEnv = { vars: {}, parent: root, root };
  try {
    const [body] = parseBlock(lines(file), 0, 0);
    exec(body, modEnv);
  } catch (e) {
    if (e instanceof PyErr && /SyntaxError|IndentationError/.test(e.type)) return { error: { errorMessage: "Syntax error in module '" + mod + "': " + e.message.replace(/\(line (\d+)\)/, "(" + mod + ".py, line $1)"), errorType: "Runtime.UserCodeSyntaxError", requestId: "", stackTrace: [] }, prints };
    if (e instanceof PyErr) return { error: { errorMessage: "Unable to import module '" + mod + "': " + e.message, errorType: "Runtime.ImportModuleError", requestId: "", stackTrace: [] }, prints };
    throw e;
  }
  const f = modEnv.vars[fn];
  if (typeof f !== "function") return { error: { errorMessage: "Handler '" + fn + "' missing on module '" + mod + "'", errorType: "Runtime.HandlerNotFound", requestId: "", stackTrace: [] }, prints };
  try {
    const v = f([event, { function_name: environ.AWS_LAMBDA_FUNCTION_NAME || "fonction", aws_request_id: "c6af9ac6-7b61-11e6-9a41-93e812345678" }]);
    JSON.parse(pyJson(v));
    return { value: v, prints };
  } catch (e) {
    if (e instanceof PyErr) return { error: { errorMessage: e.message, errorType: e.type, requestId: "c6af9ac6-7b61-11e6-9a41-93e812345678", stackTrace: ['  File "/var/task/' + mod + '.py", line ' + line + ", in " + fn + "\n"] }, prints };
    throw e;
  }
}
