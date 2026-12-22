/* Vérifie avec le vrai MLflow tout le code MLflow du site (défis, extraits de théorie et exercices courts).
   Dans le navigateur, « mlflow » est miniflow (public/assets/py/miniflow.py) ; ce script garantit que le même code,
   et les mêmes résultats attendus, valent aussi avec MLflow 3.19 (requirements-mlflow.txt). Chaque exécution part
   d'un dossier vide (scripts/run_py.py), donc d'une base MLflow vide, comme miniflow.
   Usage : PYTHON=/chemin/vers/python-avec-mlflow node scripts/verifier_mlflow.mjs
   (construit sur scripts/verifier_tf.mjs) */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { COURSES } from "../public/content/index.js";
import { EXERCICES } from "../public/content/exercices/index.js";

const PY = process.env.PYTHON || "python3";
const RUNNER = fileURLToPath(new URL("./run_py.py", import.meta.url));
const MARK = "<<<BOUCLE-TESTS>>>";
const norm = (s) => String(s).replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).join("\n").trimEnd();  // comme scripts/validate.mjs
const usesKeras = (s) => /\bmlflow\b/.test(s || "");     // nom gardé de verifier_tf.mjs : « utilise MLflow »
// On ne compare que la sortie standard : MLflow écrit sur stderr ses messages d'information (« Successfully registered
// model… », création de la base), que miniflow n'imite pas. stderr est détourné avant l'import de mlflow.
const SANS_STDERR = "import os as _os, sys as _sys\n_sys.stderr = open(_os.devnull, 'w')\n";
const run = (code) => JSON.parse(spawnSync(PY, [RUNNER], { input: JSON.stringify({ code: SANS_STDERR + code, stdin: "" }), encoding: "utf8", maxBuffer: 1 << 26, env: { ...process.env, MLFLOW_DISABLE_TELEMETRY: "true", MLFLOW_DISABLE_AGENT_HINT: "1" } }).stdout);

const probe = run("import mlflow, sys\nprint(mlflow.__version__, 'miniflow' in sys.modules)");
if (probe.err || / True/.test(probe.out)) { console.error("Le vrai MLflow est introuvable pour " + PY + " : " + (probe.err || probe.out)); process.exit(2); }
console.log("MLflow " + probe.out.trim().split(" ")[0]);

let n = 0, ko = 0;
const fail = (id, msg) => { ko++; console.log("✗ " + id + " — " + msg); };
for (const c of COURSES) for (const l of c.lessons) {
  for (const [, lang, opts, code] of (l.theory || "").matchAll(/~~~(\w+)([^\n]*)\n([\s\S]*?)\n~~~/g)) {
    if (lang !== "py" || /norun/.test(opts) || !usesKeras(code)) continue;
    n++; const r = run(code); r.err ? fail(l.id, "extrait de théorie : " + r.err) : process.stdout.write(".");
  }
  const ch = l.challenge;
  if (!ch || !(usesKeras(ch.solution) || usesKeras(ch.tests))) continue;  
  n++;
  const r = run(ch.solution + "\nprint(" + JSON.stringify(MARK) + ")\n" + (ch.tests || ""));
  const got = r.out.split(MARK + "\n")[1] ?? "";
  if (r.err) fail(l.id, "la solution échoue : " + r.err);
  else if (ch.expected !== undefined && norm(got) !== norm(ch.expected)) fail(l.id, "sortie différente avec MLflow :\n" + got);
  else process.stdout.write(".");
}
// Exercices courts qui utilisent MLflow : la version corrigée doit afficher la même chose qu'avec miniflow.
for (const [id, liste] of Object.entries(EXERCICES)) for (const [i, e] of liste.entries()) {
  if (!usesKeras(e.code)) continue;
  let code = e.code;
  if (e.type === "ligne") { const L = code.split("\n"); L[e.ligne - 1] = e.correction; code = L.join("\n"); }
  if (e.type === "trous") code = code.replace(/⟦([^⟧]*)⟧/g, "$1");
  const attendu = e.type === "sortie" ? e.reponse : e.attendu;
  n++; const r = run(code);
  if (r.err) fail(id, "exercice " + (i + 1) + " : " + r.err);
  else if (attendu !== undefined && norm(r.out) !== norm(attendu)) fail(id, "exercice " + (i + 1) + ", sortie différente avec MLflow :\n" + r.out);
  else process.stdout.write(".");
}
console.log("\n" + n + " vérifications avec MLflow, " + ko + " problème(s).");
process.exit(ko ? 1 : 0);
