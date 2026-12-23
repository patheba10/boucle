/* Coloration syntaxique légère : Python, C++, Rust, YAML, Dockerfile, shell, SQL, JSON, Jenkinsfile (sortie HTML échappée). */
import { esc } from "./util.js";

const KW = {
  py: "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield",
  cpp: "auto break case catch class const continue default delete do else enum extern false for friend if inline namespace new nullptr operator private protected public return sizeof static struct switch template this throw true try typedef typename union using virtual void volatile while",
  rust: "as break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while async await"
};
const BUILTIN = {
  py: "print len range int float str bool list dict set tuple sum min max sorted abs round input type enumerate zip map filter isinstance open self np pd plt",
  cpp: "int double float char bool long short unsigned signed string vector cout cin endl std main printf size_t int8_t uint8_t int16_t uint16_t int32_t uint32_t int64_t uint64_t NULL",
  rust: "i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Some None Result Ok Err Box HashMap HashSet BTreeMap main"
};
const kw = {}, bi = {};
for (const l of ["py", "cpp", "rust"]) { kw[l] = new Set(KW[l].split(" ")); bi[l] = new Set(BUILTIN[l].split(" ")); }

const RX = {
  py: /(#[^\n]*)|([rRbBfF]{0,2}"""[\s\S]*?(?:"""|$)|[rRbBfF]{0,2}'''[\s\S]*?(?:'''|$)|[rRbBfF]{0,2}"(?:\\.|[^"\\\n])*"?|[rRbBfF]{0,2}'(?:\\.|[^'\\\n])*'?)|(\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|([A-Za-z_]\w*)/g,
  cpp: /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(^[ \t]*#[^\n]*)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\b\d+(?:\.\d+)?[fFlLuU]?\b)|([A-Za-z_]\w*)/gm,
  rust: /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(#!?\[[^\]\n]*\]?|\b[a-z_]\w*!(?=[(\[{]))|(b?"(?:\\.|[^"\\])*"?|b?'(?:\\.|[^'\\\n])')|(\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?(?:[iu](?:8|16|32|64|128|size)|f32|f64)?\b)|([A-Za-z_]\w*)/gm
};

/* YAML : commentaires, expressions ${{ }}, chaînes, clés, booléens et nombres. */
const YAML = /((?:^|(?<=\s))#[^\n]*)|(\$\{\{[\s\S]*?\}\})|("(?:\\.|[^"\\\n])*"?|'(?:''|[^'\n])*'?)|((?<=^[ \t]*(?:- +)*)[\w.\-/"']+(?=[ \t]*:(?:[ \t]|$)))|(\b(?:true|false|null)\b|(?<![\w.])\d+(?:\.\d+)?(?![\w.]))/gm;
const YAML_CLS = [null, "com", "pre", "str", "kw", "num"];
function highlightYaml(code) {
  YAML.lastIndex = 0;
  let out = "", last = 0, m;
  while ((m = YAML.exec(code))) {
    if (m[0] === "") { YAML.lastIndex++; continue; }
    out += esc(code.slice(last, m.index)); last = YAML.lastIndex;
    const g = m.findIndex((x, i) => i > 0 && x !== undefined);
    out += '<span class="tk-' + YAML_CLS[g] + '">' + esc(m[0]) + "</span>";
  }
  return out + esc(code.slice(last));
}

/* Journal d'exécution : les lignes d'erreur ressortent. */
function highlightLog(code) {
  return code.split("\n").map((l) => /##\[error\]|\bError\b|\berror:|Traceback|FAILED|exit code [1-9]/.test(l) ? '<span class="tk-err">' + esc(l) + "</span>" : /##\[warning\]|\bWarning\b/.test(l) ? '<span class="tk-num">' + esc(l) + "</span>" : /^\s*(Run |##\[group\])/.test(l) ? '<span class="tk-fn">' + esc(l) + "</span>" : esc(l)).join("\n");
}

/* Bash : commentaires, chaînes, variables, mots-clés, options. */
const SH = /((?:^|(?<=\s))#[^\n]*)|('[^']*'?|"(?:\\.|[^"\\])*"?)|(\$\{[^}]*\}|\$\(|\$[A-Za-z_]\w*|\$[0-9?#@*$!])|(\b(?:if|then|elif|else|fi|for|in|do|done|while|until|case|esac|function|return|exit|local|export|set|shift|break|continue)\b)|((?<=\s)--?[A-Za-z][\w-]*)/gm;
const SH_CLS = [null, "com", "str", "pre", "kw", "num"];
function highlightSh(code) {
  SH.lastIndex = 0; let out = "", last = 0, m;
  while ((m = SH.exec(code))) { if (m[0] === "") { SH.lastIndex++; continue; } out += esc(code.slice(last, m.index)); last = SH.lastIndex; const g = m.findIndex((x, i) => i > 0 && x !== undefined); out += '<span class="tk-' + SH_CLS[g] + '">' + esc(m[0]) + "</span>"; }
  return out + esc(code.slice(last));
}

// Dockerfile : instructions en début de ligne, commentaires, chaînes, variables, options (--from, --chown…).
const DOCKER = /(^[ \t]*#[^\n]*)|(^[ \t]*(?:FROM|RUN|CMD|LABEL|EXPOSE|ENV|ADD|COPY|ENTRYPOINT|VOLUME|USER|WORKDIR|ARG|ONBUILD|STOPSIGNAL|HEALTHCHECK|SHELL|MAINTAINER)\b|\b(?:AS|as)\b(?=\s+[\w.-]+\s*$))|('[^'\n]*'?|"(?:\\.|[^"\\\n])*"?)|(\$\{[^}\n]*\}|\$[A-Za-z_]\w*)|((?<=\s)--[a-z][\w-]*(?:=\S*)?)/gim;
const DOCKER_CLS = [null, "com", "kw", "str", "pre", "num"];
function highlightDocker(code) {
  DOCKER.lastIndex = 0; let out = "", last = 0, m;
  while ((m = DOCKER.exec(code))) { if (m[0] === "") { DOCKER.lastIndex++; continue; } out += esc(code.slice(last, m.index)); last = DOCKER.lastIndex; const g = m.findIndex((x, i) => i > 0 && x !== undefined); out += '<span class="tk-' + DOCKER_CLS[g] + '">' + esc(m[0]) + "</span>"; }
  return out + esc(code.slice(last));
}

/* Jenkinsfile (Groovy déclaratif) : commentaires, chaînes, sections, étapes, nombres. */
const GROOVY = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('''[\s\S]*?(?:'''|$)|"""[\s\S]*?(?:"""|$)|'(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?)|\b(pipeline|agent|any|none|stages|stage|steps|post|environment|options|parameters|triggers|tools|when|parallel|input|always|success|failure|unstable|changed|fixed|regression|aborted|unsuccessful|cleanup|docker|dockerfile|label|true|false|null|def|return|if|else)\b|\b(sh|bat|echo|script|checkout|git|junit|archiveArtifacts|dir|retry|timeout|withCredentials|withEnv|credentials|stash|unstash|error|sleep|cleanWs|branch|buildingTag|changeRequest|expression|not|allOf|anyOf|tag|usernamePassword|string|booleanParam|choice|cron|pollSCM|disableConcurrentBuilds|buildDiscarder|logRotator|image|args)\b|(\b\d+(?:\.\d+)?\b)/g;
const GROOVY_CLS = [null, "com", "str", "kw", "fn", "num"];
function highlightGroovy(code) {
  GROOVY.lastIndex = 0; let out = "", last = 0, m;
  while ((m = GROOVY.exec(code))) {
    if (m[0] === "") { GROOVY.lastIndex++; continue; }
    out += esc(code.slice(last, m.index)); last = GROOVY.lastIndex;
    const g = m.findIndex((x, i) => i > 0 && x !== undefined);
    // Dans une chaîne à guillemets doubles, ${…} est interpolé par Groovy : on le fait ressortir.
    const t = g === 2 && m[0][0] === '"' ? esc(m[0]).replace(/\$\{[^}]*\}/g, (x) => '</span><span class="tk-pre">' + x + '</span><span class="tk-str">') : esc(m[0]);
    out += '<span class="tk-' + GROOVY_CLS[g] + '">' + t + "</span>";
  }
  return out + esc(code.slice(last));
}

/* JSON : clés, chaînes, nombres, littéraux. */
const JSONRX = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g;
function highlightJson(code) {
  JSONRX.lastIndex = 0; let out = "", last = 0, m;
  while ((m = JSONRX.exec(code))) {
    out += esc(code.slice(last, m.index)); last = JSONRX.lastIndex;
    if (m[1]) out += '<span class="tk-' + (m[2] ? "kw" : "str") + '">' + esc(m[1]) + "</span>" + esc(m[2] || "");
    else out += '<span class="tk-' + (m[3] ? "num" : "kw") + '">' + esc(m[0]) + "</span>";
  }
  return out + esc(code.slice(last));
}

/* SQL : commentaires, chaînes, nombres, mots-clés et fonctions. */
const SQLRX = /(--[^\n]*)|('(?:[^']|'')*')|\b(\d+(?:\.\d+)?)\b|\b(SELECT|FROM|WHERE|AND|OR|NOT|IN|IS|NULL|LIKE|BETWEEN|AS|ON|JOIN|INNER|LEFT|RIGHT|FULL|OUTER|CROSS|GROUP|BY|HAVING|ORDER|ASC|DESC|LIMIT|OFFSET|DISTINCT|UNION|ALL|EXCEPT|INTERSECT|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|INDEX|VIEW|DROP|ALTER|ADD|COLUMN|PRIMARY|KEY|FOREIGN|REFERENCES|UNIQUE|CHECK|DEFAULT|CASE|WHEN|THEN|ELSE|END|WITH|RECURSIVE|OVER|PARTITION|ROWS|RANGE|PRECEDING|FOLLOWING|CURRENT|ROW|UNBOUNDED|BEGIN|COMMIT|ROLLBACK|TRANSACTION|EXISTS|INTEGER|TEXT|REAL|NUMERIC|IF|EXPLAIN|QUERY|PLAN|PRAGMA|CASCADE|AUTOINCREMENT|COLLATE|NOCASE)\b|\b([A-Za-z_]\w*)(?=\s*\()/gi;
function highlightSql(code) {
  SQLRX.lastIndex = 0; let out = "", last = 0, m;
  while ((m = SQLRX.exec(code))) {
    out += esc(code.slice(last, m.index)); last = SQLRX.lastIndex;
    const cls = m[1] ? "com" : m[2] ? "str" : m[3] ? "num" : m[4] ? "kw" : "fn";
    out += '<span class="tk-' + cls + '">' + esc(m[0]) + "</span>";
  }
  return out + esc(code.slice(last));
}

export function highlight(code, lang) {
  if (lang === "c" || lang === "cuda") lang = "cpp"; // même coloration que le C++
  if (lang === "sql") return highlightSql(code);
  if (lang === "json") return highlightJson(code);
  if (lang === "yaml") return highlightYaml(code);
  if (lang === "docker") return highlightDocker(code);
  if (lang === "groovy") return highlightGroovy(code);
  if (lang === "sh") return highlightSh(code);
  if (lang === "log") return highlightLog(code);
  const rx = RX[lang];
  if (!rx) return esc(code);
  rx.lastIndex = 0;
  let out = "", last = 0, m;
  while ((m = rx.exec(code))) {
    if (m[0] === "") { rx.lastIndex++; continue; }
    out += esc(code.slice(last, m.index));
    last = rx.lastIndex;
    const t = m[0];
    let cls = null;
    const ident = lang === "py" ? m[4] : m[5];
    if (m[1]) cls = "com";
    else if (lang === "py" && m[2]) cls = "str";
    else if (lang === "py" && m[3]) cls = "num";
    else if (lang !== "py" && m[2]) cls = "pre";
    else if (lang !== "py" && m[3]) cls = "str";
    else if (lang !== "py" && m[4]) cls = "num";
    else if (ident) {
      if (kw[lang].has(t)) cls = "kw";
      else if (bi[lang].has(t) || code[rx.lastIndex] === "(") cls = "fn";
    }
    out += cls ? '<span class="tk-' + cls + '">' + esc(t) + "</span>" : esc(t);
  }
  return out + esc(code.slice(last));
}
