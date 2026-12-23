/* Web Worker : vrai CPython (Pyodide / WebAssembly), isolé du fil principal.
   Messages reçus :
     {id, type: "run", code, stdin, files}  exécute le code ; files = {"iris.csv": "contenu…"} copiés dans data/
     {id, type: "preload", code}            charge Python et les paquets importés par ce code, sans l'exécuter
   Messages envoyés :
     {id, status}            progression du chargement
     {id, phase: "running"}  début de l'exécution (le minuteur anti-boucle infinie démarre ici)
     {id, out, err, line, figs} | {id, preloaded: true} | {id, fatal} */
const PYODIDE_VERSION = "0.29.5";
const INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v" + PYODIDE_VERSION + "/full/";
const HOME = "/home/pyodide";

let pyodide = null;
let runJson = null;

async function init() {
  importScripts(INDEX_URL + "pyodide.js");
  pyodide = await loadPyodide({ indexURL: INDEX_URL });
  const harness = await (await fetch(new URL("../../py/harness.py", self.location))).text();
  pyodide.FS.writeFile(HOME + "/boucle_harness.py", harness);
  // Keras en NumPy, utilisé à la place de TensorFlow (absent de Pyodide) : voir harness._prepare_keras
  pyodide.FS.writeFile(HOME + "/minikeras.py", await (await fetch(new URL("../../py/minikeras.py", self.location))).text());
  // rclpy simulé (ROS 2 absent de Pyodide), utilisé à la place de rclpy : voir harness._prepare_rclpy
  pyodide.FS.writeFile(HOME + "/minirclpy.py", await (await fetch(new URL("../../py/minirclpy.py", self.location))).text());
  // MLflow en Python pur pour le cours MLOps (MLflow absent de Pyodide) : voir harness._prepare_mlflow
  pyodide.FS.writeFile(HOME + "/miniflow.py", await (await fetch(new URL("../../py/miniflow.py", self.location))).text());
  // LLM factice du cours LLM (API calquée sur celle d'Anthropic, sans réseau) : voir boucle_llm.py
  pyodide.FS.writeFile(HOME + "/boucle_llm.py", await (await fetch(new URL("../../py/boucle_llm.py", self.location))).text());
  // Interpréteur C du cours d'embarqué, et l'en-tête du microcontrôleur simulé
  // Interpréteur Rust du cours de Rust (analyse, vérifications du compilateur, exécution)
  for (const f of ["minic.py", "minicuda.py", "mcu.h", "minirust.py", "minirust_vm.py", "minirust_lib.py", "minirust_verif.py"]) pyodide.FS.writeFile(HOME + "/" + f, await (await fetch(new URL("../../py/" + f, self.location))).text());
  pyodide.runPython(
    "import os, sys, json\n" +
    "sys.path.insert(0, '" + HOME + "')\n" +
    "os.chdir('" + HOME + "')\n" +
    "import boucle_harness\n" +
    "def __boucle_run(code, stdin):\n" +
    "    return json.dumps(boucle_harness.run(code, stdin))\n"
  );
  runJson = pyodide.globals.get("__boucle_run");
}
const ready = init();
// Hors ligne sans copie de Pyodide, init échoue : l'erreur est signalée à la première exécution (await ready),
// pas comme une erreur non rattrapée.
ready.catch(() => {});

/* Paquets absents de la distribution Pyodide, installés depuis PyPI avec micropip (versions épinglées,
   identiques à requirements.txt pour la CI). Seuls ces paquets-là peuvent être installés à la volée. */
const MICROPIP = { seaborn: "seaborn==0.13.2" };
const installed = new Set();

async function loadPackages(id, code) {
  try {
    // miniflow et minikeras importent pandas et NumPy eux-mêmes : le code de l'élève ne les nomme pas toujours.
    const scan = (/\bmlflow\b/.test(code) ? "import numpy, pandas\n" : /keras|tensorflow/.test(code) ? "import numpy\n" : "") + code;
    await pyodide.loadPackagesFromImports(scan, {
      messageCallback: (msg) => self.postMessage({ id, status: msg }),
      errorCallback: () => {}
    });
  } catch (e) {
    /* Paquet introuvable : l'import échouera proprement avec un ModuleNotFoundError lisible. */
  }
  let wanted = [];
  try {
    const found = pyodide.pyimport("pyodide.code").find_imports(code);
    wanted = found.toJs().filter((name) => MICROPIP[name] && !installed.has(name));
    found.destroy();
  } catch (e) { /* code non analysable : l'erreur de syntaxe sera signalée à l'exécution */ }
  if (!wanted.length) return;
  try {
    await pyodide.loadPackage("micropip");
    const micropip = pyodide.pyimport("micropip");
    for (const name of wanted) {
      self.postMessage({ id, status: "Installation de " + name + " depuis PyPI…" });
      await micropip.install(MICROPIP[name]);
      installed.add(name);
    }
  } catch (e) {
    self.postMessage({ id, status: "Installation impossible : " + (e && e.message ? e.message.split("\n")[0] : e) });
  }
}

function writeFiles(files) {
  const names = Object.keys(files || {});
  if (!names.length) return;
  try { pyodide.FS.mkdir(HOME + "/data"); } catch (e) { /* existe déjà */ }
  for (const name of names) pyodide.FS.writeFile(HOME + "/data/" + name, files[name]);
}

self.onmessage = async (event) => {
  const { id, type, code, stdin, files } = event.data;
  try {
    await ready;
  } catch (e) {
    self.postMessage({ id, fatal: "Impossible de charger Python : " + (e && e.message ? e.message : e) });
    return;
  }
  await loadPackages(id, code || "");
  if (type === "preload") { self.postMessage({ id, preloaded: true }); return; }
  writeFiles(files);
  self.postMessage({ id, phase: "running" });
  try {
    const result = JSON.parse(runJson(code, stdin || ""));
    self.postMessage(Object.assign({ id }, result));
  } catch (e) {
    // Erreur du harnais lui-même (l'erreur d'un programme, elle, revient dans result) : sans réponse, la page
    // attendrait la limite de 20 s et parlerait à tort d'un programme trop long.
    const texte = String((e && e.message) || e).trim();
    if (e && e.name === "PythonError") self.postMessage({ id, out: "", err: texte.split("\n").pop() });
    else self.postMessage({ id, fatal: "Python s'est arrêté : " + texte.split("\n")[0] });
  }
};
