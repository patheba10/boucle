/* Exécute du Python avec le harnais du navigateur, de façon synchrone, pour scripts/validate.mjs.
   Un interpréteur reste ouvert (scripts/serveur_py.py) et duplique un processus par exécution. Là où c'est impossible
   (Windows n'a ni fork ni fifo), ou avec BOUCLE_PY_ISOLE=1, chaque exécution lance son interpréteur, comme avant. */
import { spawn, spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RUNNER = fileURLToPath(new URL("./run_py.py", import.meta.url));
const SERVEUR = fileURLToPath(new URL("./serveur_py.py", import.meta.url));

/** Une exécution, un interpréteur. */
export function executerIsole(code, stdin = "", python = "python3") {
  const r = spawnSync(python, [RUNNER], { input: JSON.stringify({ code, stdin }), encoding: "utf8", timeout: 60000 });
  if (r.status !== 0) return { out: "", err: "runner: " + (r.stderr || r.error) };
  return JSON.parse(r.stdout);
}

function demarrer(python) {
  const dossier = mkdtempSync(join(tmpdir(), "boucle-py-"));
  const requetes = join(dossier, "requetes"), reponses = join(dossier, "reponses");
  // Vérifie du même coup que Python est là, et qu'il sait dupliquer un processus et créer une fifo.
  const essai = spawnSync(python, ["-c", "import os, sys; os.fork; [os.mkfifo(f) for f in sys.argv[1:]]", requetes, reponses]);
  if (essai.status !== 0) { rmSync(dossier, { recursive: true, force: true }); return null; }
  const ecrire = openSync(requetes, "r+"); // r+ : n'attend pas que le serveur ouvre l'autre bout
  const enfant = spawn(python, [SERVEUR, requetes, reponses], { stdio: ["ignore", "ignore", "inherit"] });
  enfant.unref();
  const lire = openSync(reponses, "r");    // attend l'ouverture par le serveur : sa première instruction
  process.on("exit", () => { try { closeSync(ecrire); closeSync(lire); } catch { /* déjà fermées */ } rmSync(dossier, { recursive: true, force: true }); });

  let reste = Buffer.alloc(0);
  const bloc = Buffer.alloc(1 << 16);
  const remplir = () => {
    const n = readSync(lire, bloc, 0, bloc.length, null);
    if (!n) throw new Error("scripts/serveur_py.py s'est arrêté ; relancer avec BOUCLE_PY_ISOLE=1 pour voir le programme en cause");
    reste = Buffer.concat([reste, bloc.subarray(0, n)]);
  };
  return (code, stdin = "") => {
    const message = Buffer.from(JSON.stringify({ code, stdin }));
    const envoi = Buffer.concat([Buffer.from(message.length + "\n"), message]);
    for (let i = 0; i < envoi.length;) i += writeSync(ecrire, envoi, i);
    let fin;
    while ((fin = reste.indexOf(10)) < 0) remplir();
    const taille = Number(reste.subarray(0, fin).toString());
    while (reste.length < fin + 1 + taille) remplir();
    const reponse = reste.subarray(fin + 1, fin + 1 + taille).toString("utf8");
    reste = reste.subarray(fin + 1 + taille);
    return JSON.parse(reponse);
  };
}

/** Renvoie la fonction (code, stdin) → { out, err, line, figs } la plus rapide disponible ici. */
export function creerExecuteur({ python = "python3", isole = process.env.BOUCLE_PY_ISOLE === "1" } = {}) {
  return (!isole && process.platform !== "win32" && demarrer(python)) || ((code, stdin) => executerIsole(code, stdin, python));
}
