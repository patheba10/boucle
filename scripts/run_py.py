"""Exécute un programme élève avec le même harnais que le navigateur.

Entrée (stdin) : JSON {"code": "...", "stdin": "..."}
Sortie (stdout) : JSON {"out", "err", "line", "figs", "cpu"} (cpu : secondes de calcul)

scripts/serveur_py.py réutilise executer() dans un interpréteur gardé ouvert.
"""
import json
import os
import shutil
import sys
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "public", "assets", "py"))
os.environ.setdefault("MPLBACKEND", "Agg")

import harness  # noqa: E402

# Même convention que le navigateur : les jeux de données de public/datasets/ sont lisibles via "data/<fichier>".
DATASETS = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "datasets"))


def executer(payload):
    """Exécute payload["code"] dans un dossier vide, supprimé ensuite, et renvoie le résultat du harnais."""
    base = tempfile.mkdtemp(prefix="boucle-run-")
    workdir, temporaire = os.path.join(base, "travail"), os.path.join(base, "tmp")
    avant = tempfile.tempdir
    try:
        os.mkdir(workdir)
        os.mkdir(temporaire)
        tempfile.tempdir = temporaire  # les fichiers temporaires du programme partent avec le reste
        if os.path.isdir(DATASETS):
            os.symlink(DATASETS, os.path.join(workdir, "data"))
        os.chdir(workdir)
        debut = time.process_time()
        result = harness.run(payload["code"], payload.get("stdin", ""))
        result["cpu"] = round(time.process_time() - debut, 2)
        result["figs"] = len(result["figs"])  # inutile de renvoyer les images en CI
        return result
    finally:
        tempfile.tempdir = avant
        os.chdir(tempfile.gettempdir())
        shutil.rmtree(base, ignore_errors=True)


if __name__ == "__main__":
    sys.stdout.write(json.dumps(executer(json.load(sys.stdin))))
