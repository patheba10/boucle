"""Recopie les fichiers de exemples/service-credit dans les constantes de public/content/courses/mlops/servir.js.
À lancer après toute modification du service : python3 scripts/copier_service_mlops.py
(tests/unit/mlops_service.test.mjs échoue tant que la copie n'est pas à jour)."""
import re
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
D = RACINE / "exemples/service-credit"
LECON = RACINE / "public/content/courses/mlops/servir.js"
MAIN = '\n\n\nif __name__ == "__main__":'
MARQUE = "# --- début du corps des tests (repris tel quel dans la leçon mlops-05) ---\n"


def lire(nom):
    return (D / nom).read_text(encoding="utf-8").rstrip("\n")


def job():
    ci = (RACINE / ".github/workflows/ci.yml").read_text(encoding="utf-8")
    bloc = re.search(r"\n(  service-credit:\n.*?)\n\n  [a-z-]+:\n", ci, re.S).group(1)
    return "\n".join(l[2:] if l.startswith("  ") else l for l in bloc.splitlines())


CONSTANTES = {
    "ENTRAINER": lire("entrainer.py").split(MAIN)[0],
    "APP": lire("app.py"),
    "TESTS": lire("tests/test_service.py").split(MARQUE)[1],
    "DOCKERFILE": lire("Dockerfile"),
    "DOCKERIGNORE": lire(".dockerignore"),
    "REQUIREMENTS": lire("requirements.txt"),
    "PORTE": lire("porte_qualite.py").split(MAIN)[0],
    "JOB": job(),
    "CARTE": lire("fiche_modele.py").split(MAIN)[0],
}

texte = LECON.read_text(encoding="utf-8")
for nom, valeur in CONSTANTES.items():
    if "`" in valeur or "${" in valeur:
        raise SystemExit(f"{nom} contient ` ou ${{ : impossible dans un gabarit JavaScript")
    texte, n = re.subn(r"export const " + nom + r" = PY`.*?`;", lambda m: f"export const {nom} = PY`{valeur}`;", texte, count=1, flags=re.S)
    if n != 1:
        raise SystemExit(f"constante {nom} introuvable dans {LECON}")
LECON.write_text(texte, encoding="utf-8")
print("constantes recopiées :", ", ".join(CONSTANTES))
