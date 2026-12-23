/* L'interpréteur gardé ouvert (scripts/serveur_py.py) doit se comporter comme une exécution isolée. */
import test from "node:test";
import assert from "node:assert/strict";
import { creerExecuteur, executerIsole } from "../../scripts/executeur.mjs";

const run = creerExecuteur();
const net = ({ cpu, ...r }) => r;

test("serveur Python : mêmes résultats que l'exécution isolée (sortie, erreur, ligne, figures, entrée, données)", () => {
  for (const [code, stdin] of [
    ["print('é' * 3)\nprint(input())", "bonjour"],
    ["x = 1\nprint(x / 0)", ""],
    ["def f(:\n  pass", ""],
    ["import matplotlib.pyplot as plt\nplt.plot([1, 2])\nplt.show()", ""],
    ["import pandas as pd\nprint(len(pd.read_csv('data/german_credit.csv')))", ""],
    ["print('a' * 70000)", ""],
    ["import sys\nsys.exit(3)", ""]
  ]) assert.deepEqual(net(run(code, stdin)), net(executerIsole(code, stdin)), code.slice(0, 40));
});

test("serveur Python : rien ne passe d'une exécution à la suivante", () => {
  assert.equal(run("import json, os\njson.secret = 1\nopen('trace.txt', 'w').write('x')\nos.environ['TRACE'] = '1'\nprint('ok')").out, "ok\n");
  assert.equal(run("import json, os\nprint(hasattr(json, 'secret'), os.listdir(), 'TRACE' in os.environ)").out, "False ['data'] False\n");
});

test("serveur Python : le hasard sans graine change à chaque exécution", () => {
  const code = "import random\nimport numpy as np\nprint(random.random(), np.random.rand())";
  const [a, b] = [run(code).out.split(" "), run(code).out.split(" ")];
  assert.notEqual(a[0], b[0]); assert.notEqual(a[1], b[1]);
});

test("serveur Python : un programme qui tue son processus ou écrit sous Python ne bloque pas les suivants", () => {
  assert.match(run("import os\nos._exit(7)").err, /^runner: processus terminé sans résultat/);
  assert.equal(run("import os\nos.write(1, b'hors Python')\nprint('dedans')").out, "dedans\n");
  assert.equal(run("print(1)").out, "1\n");
});
