"""Interpréteur Python gardé ouvert pour la validation (audit #24).

Lancer un interpréteur par exécution coûtait surtout des imports : NumPy, pandas et scikit-learn, plus de mille fois.
Ce serveur les importe une seule fois, puis crée un processus fils (os.fork) par exécution. Le fils hérite des modules
déjà chargés, exécute le code avec scripts/run_py.py, envoie le résultat et disparaît : rien de ce que fait un programme
(variables, modules modifiés, fichiers) n'est visible par le suivant.

Usage : python3 scripts/serveur_py.py <fifo des requêtes> <fifo des réponses>
Chaque message, dans les deux sens : sa taille en octets sur une ligne, puis le JSON. Le serveur s'arrête quand la
fifo des requêtes est fermée. Client : scripts/executeur.mjs.
"""
import importlib
import json
import os
import select
import signal
import sys
import time
import warnings

# Ouverte avant tout le reste : le client attend cette ouverture, et voit une fin de fichier si le serveur s'arrête.
REPONSES = open(sys.argv[2], "wb")

# Un seul fil d'exécution pour le calcul, comme Pyodide ; un processus qui a plusieurs fils ne se duplique pas sans risque.
for variable in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[variable] = "1"

import run_py  # noqa: E402 — le dossier de ce script est en tête de sys.path

DELAI = 60  # secondes, comme l'exécution isolée
PRECHARGES = ["numpy", "pandas", "scipy.stats", "matplotlib.pyplot", "sklearn.compose", "sklearn.datasets",
              "sklearn.ensemble", "sklearn.inspection", "sklearn.linear_model", "sklearn.metrics",
              "sklearn.model_selection", "sklearn.pipeline", "sklearn.preprocessing", "sklearn.tree", "sklearn.svm",
              "sklearn.neighbors", "sklearn.cluster", "sklearn.decomposition", "sklearn.impute", "fastapi",
              "fastapi.testclient", "pydantic", "pytest", "sqlite3", "pycparser", "json", "hashlib", "asyncio"]


def precharger():
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for nom in PRECHARGES:
            try:
                importlib.import_module(nom)
            except Exception:  # noqa: BLE001 — paquet absent : le programme qui l'importe échouera avec le bon message
                pass


def fils(payload, ecriture):
    """Exécuté dans le processus fils ; ne rend jamais la main."""
    code = 1
    try:
        nul = os.open(os.devnull, os.O_RDWR)
        for fd in (0, 1, 2):  # ce qu'une bibliothèque C écrit directement ne doit pas se mêler aux réponses
            os.dup2(nul, fd)
        numpy = sys.modules.get("numpy")
        if numpy is not None:
            numpy.random.seed()  # sinon tous les fils hériteraient du même hasard (random se réamorce tout seul)
        donnees = json.dumps(run_py.executer(payload)).encode()
        with os.fdopen(ecriture, "wb") as f:
            f.write(donnees)
        code = 0
    except BaseException as e:  # noqa: BLE001
        try:
            os.write(ecriture, json.dumps({"out": "", "err": f"runner: {type(e).__name__}: {e}"}).encode())
        except OSError:
            pass
    finally:
        os._exit(code)


def executer(payload):
    lecture, ecriture = os.pipe()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", DeprecationWarning)
        pid = os.fork()
    if pid == 0:
        os.close(lecture)
        fils(payload, ecriture)
    os.close(ecriture)
    morceaux, fin, expire = [], time.monotonic() + DELAI, False
    while True:
        prets, _, _ = select.select([lecture], [], [], max(0, fin - time.monotonic()))
        if not prets:
            expire = True
            os.kill(pid, signal.SIGKILL)
            break
        bloc = os.read(lecture, 1 << 16)
        if not bloc:
            break
        morceaux.append(bloc)
    os.close(lecture)
    _, statut = os.waitpid(pid, 0)
    if expire:
        return json.dumps({"out": "", "err": f"runner: arrêté après {DELAI} s"}).encode()
    return b"".join(morceaux) or json.dumps({"out": "", "err": f"runner: processus terminé sans résultat (statut {statut})"}).encode()


if __name__ == "__main__":
    precharger()
    with open(sys.argv[1], "rb") as requetes:
        while ligne := requetes.readline():
            reponse = executer(json.loads(requetes.read(int(ligne))))
            REPONSES.write(b"%d\n" % len(reponse) + reponse)
            REPONSES.flush()
