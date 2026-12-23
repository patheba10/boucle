/* Cours MLOps — partie 2 « Servir et tester » : API de prédiction, tests de modèle, conteneur et CI.
   Le code montré est celui du service du dépôt (exemples/service-credit), recopié dans les constantes ci-dessous ;
   tests/unit/mlops_service.test.mjs vérifie qu'elles sont identiques aux fichiers, et le job CI « Construire et tester
   le service de crédit » entraîne, teste, construit l'image et l'interroge. Ne pas modifier l'un sans l'autre. */
const PY = String.raw;

export const ENTRAINER = PY`"""Entraîne le modèle de crédit et écrit modele.joblib, modele.json et metriques.json."""
import hashlib
import json
import os

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

DONNEES = os.environ.get("DONNEES", "data/german_credit.csv")
NUM = ["duree_mois", "montant", "taux_effort", "anciennete_residence", "nb_credits", "personnes_a_charge"]
CAT = ["statut_compte", "historique", "objet", "epargne", "anciennete_emploi", "autres_debiteurs", "patrimoine",
       "autres_credits", "logement", "emploi", "telephone"]
SEUIL = 1 / (1 + 5)                      # coût 5 pour un mauvais payeur accepté, 1 pour un bon client refusé


def cout_moyen(y, p, seuil=SEUIL):
    refus = p > seuil
    return float((5 * ((~refus) & (y == 1)) + 1 * (refus & (y == 0))).mean())


def entrainer(C=1.0, exclues=("telephone",), ecrire=True):
    """exclues : variables écartées du modèle (« telephone » : voir le test d'invariance de la leçon mlops-05)."""
    cat = [c for c in CAT if c not in exclues]
    df = pd.read_csv(DONNEES)
    X, y = df[NUM + cat], df["defaut"].to_numpy()
    X_app, X_test, y_app, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=0)
    prep = ColumnTransformer([("num", StandardScaler(), NUM), ("cat", OneHotEncoder(handle_unknown="ignore"), cat)])
    modele = Pipeline([("prep", prep), ("lr", LogisticRegression(C=C, max_iter=2000))])
    plis = StratifiedKFold(5, shuffle=True, random_state=0)
    p_val = cross_val_predict(modele, X_app, y_app, cv=plis, method="predict_proba")[:, 1]
    modele.fit(X_app, y_app)
    md5 = hashlib.md5(open(DONNEES, "rb").read()).hexdigest()
    # la version dépend de tout ce qui change le modèle : paramètres, variables, données
    empreinte = hashlib.sha256(json.dumps({"C": C, "variables": NUM + cat, "donnees": md5}).encode()).hexdigest()
    fiche = {"version": f"logistique-{empreinte[:8]}", "seuil": SEUIL, "num": NUM,
             "categories": {c: sorted(X_app[c].unique().tolist()) for c in cat},
             "scikit-learn": sklearn.__version__, "donnees_md5": md5}
    metriques = {"cout_validation": cout_moyen(y_app, p_val),
                 "cout_test": cout_moyen(y_test, modele.predict_proba(X_test)[:, 1]),
                 "cout_tout_refuser": cout_moyen(y_test, np.ones(len(y_test)))}
    # équité : taux d'accord par tranche d'âge, sur les prédictions hors pli (l'âge n'est pas une variable du modèle)
    age, accord = df.loc[X_app.index, "age"].to_numpy(), p_val <= SEUIL
    metriques["groupes_age"] = {
        nom: {"n": int(g.sum()), "taux_accord": float(accord[g].mean()),
              "accord_bons_clients": float(accord[g & (y_app == 0)].mean())}
        for nom, g in (("moins de 25 ans", age < 25), ("25 ans et plus", age >= 25))}
    if not ecrire:
        return modele, fiche, metriques
    joblib.dump(modele, "modele.joblib")
    with open("modele.json", "w") as f:
        json.dump(fiche, f, ensure_ascii=False, indent=1)
    with open("metriques.json", "w") as f:
        json.dump(metriques, f, indent=1)
    return modele, fiche, metriques`;

export const APP = PY`"""Service de décision de crédit : POST /predire, GET /sante, et une ligne de journal JSON par requête."""
import json
import logging
import sys
import time
from datetime import datetime, timezone

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

modele = joblib.load("modele.joblib")          # chargé une fois, au démarrage, pas à chaque requête
with open("modele.json") as f:
    FICHE = json.load(f)


class Dossier(BaseModel):
    duree_mois: int = Field(ge=1, le=120)
    montant: float = Field(gt=0, le=1_000_000)
    taux_effort: int = Field(ge=1, le=4)
    anciennete_residence: int = Field(ge=1, le=4)
    nb_credits: int = Field(ge=1, le=10)
    personnes_a_charge: int = Field(ge=0, le=10)
    categories: dict[str, str]


class Decision(BaseModel):
    decision: str
    probabilite_defaut: float
    seuil: float
    version_modele: str


app = FastAPI(title="Décision de crédit")

journal = logging.getLogger("service-credit")
if not journal.handlers:                       # une ligne JSON par requête sur la sortie standard (logs du conteneur)
    sortie = logging.StreamHandler(sys.stdout)
    sortie.setFormatter(logging.Formatter("%(message)s"))
    journal.addHandler(sortie)
    journal.setLevel(logging.INFO)


class Journal:
    """Middleware ASGI : route, statut, latence et version du modèle ; jamais le contenu du dossier."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        debut, reponse = time.perf_counter(), {"statut": 500}

        async def envoyer(message):
            if message["type"] == "http.response.start":
                reponse["statut"] = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, envoyer)
        finally:
            journal.info(json.dumps({"horodatage": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
                                     "route": scope["path"], "statut": reponse["statut"],
                                     "latence_ms": round(1000 * (time.perf_counter() - debut), 2),
                                     "version_modele": FICHE["version"]}))


app.add_middleware(Journal)


@app.get("/sante")
def sante():
    return {"statut": "ok", "version_modele": FICHE["version"]}


@app.post("/predire", response_model=Decision)
def predire(dossier: Dossier):
    attendues = FICHE["categories"]
    manquantes = sorted(set(attendues) - set(dossier.categories))
    en_trop = sorted(set(dossier.categories) - set(attendues))
    inconnues = {c: v for c, v in dossier.categories.items() if c in attendues and v not in attendues[c]}
    if manquantes or en_trop or inconnues:
        raise HTTPException(422, {"manquantes": manquantes, "en_trop": en_trop, "inconnues": inconnues})
    ligne = {**dossier.model_dump(exclude={"categories"}), **{c: dossier.categories[c] for c in attendues}}
    p = float(modele.predict_proba(pd.DataFrame([ligne]))[0, 1])
    return {"decision": "refus" if p > FICHE["seuil"] else "accord", "probabilite_defaut": round(p, 4),
            "seuil": round(FICHE["seuil"], 4), "version_modele": FICHE["version"]}`;

export const TESTS = PY`client = TestClient(app)
donnees = pd.read_csv(DONNEES)
INTERDITES = {"telephone": ["oui", "non"], "statut_personnel": None, "age": None, "travailleur_etranger": ["oui", "non"]}


def dossier(i=0, **modifs):
    ligne = donnees.iloc[i]
    d = {c: int(ligne[c]) for c in FICHE["num"]}
    d["montant"] = float(ligne["montant"])
    d["categories"] = {c: str(ligne[c]) for c in FICHE["categories"]}
    for cle, valeur in modifs.items():
        (d["categories"] if cle in FICHE["categories"] else d)[cle] = valeur
    return d


def test_sante():
    r = client.get("/sante")
    assert r.status_code == 200 and r.json() == {"statut": "ok", "version_modele": FICHE["version"]}


def test_reponse_conforme():
    r = client.post("/predire", json=dossier(0))
    corps = r.json()
    assert r.status_code == 200 and set(corps) == {"decision", "probabilite_defaut", "seuil", "version_modele"}
    assert corps["decision"] == ("refus" if corps["probabilite_defaut"] > corps["seuil"] else "accord")


def test_valeurs_hors_bornes_refusees():
    for modif in ({"duree_mois": 0}, {"montant": -500.0}, {"taux_effort": 9}):
        assert client.post("/predire", json=dossier(0, **modif)).status_code == 422, modif


def test_categories_inconnues_ou_manquantes_refusees():
    r = client.post("/predire", json=dossier(0, objet="trottinette"))
    assert r.status_code == 422 and r.json()["detail"]["inconnues"] == {"objet": "trottinette"}
    incomplet = dossier(0)
    del incomplet["categories"]["epargne"]
    assert client.post("/predire", json=incomplet).json()["detail"]["manquantes"] == ["epargne"]


def test_directionnel_montant_et_duree():
    """Toutes choses égales, un crédit plus gros ou plus long n'est jamais jugé moins risqué."""
    X = donnees.drop(columns="defaut")
    p = modele.predict_proba(X)[:, 1]
    for col in ("montant", "duree_mois"):
        X2 = X.copy()
        X2[col] = X2[col] * 2
        assert (modele.predict_proba(X2)[:, 1] >= p - 1e-9).all(), col


def test_invariance_variables_interdites():
    """Changer une variable que la politique de crédit exclut ne doit changer aucune décision."""
    X = donnees.drop(columns="defaut")
    refus = modele.predict_proba(X)[:, 1] > FICHE["seuil"]
    for col, valeurs in INTERDITES.items():
        X2 = X.copy()
        X2[col] = X2[col].map(dict(zip(valeurs, valeurs[::-1]))) if valeurs else X2[col].sample(frac=1, random_state=0).to_numpy()
        changees = float(((modele.predict_proba(X2)[:, 1] > FICHE["seuil"]) != refus).mean())
        assert changees == 0, f"{col} : {changees:.0%} des décisions changent"


def test_performance_minimale():
    """Le modèle doit battre nettement la règle triviale « tout refuser » sur le jeu de test."""
    with open("metriques.json") as f:
        m = json.load(f)
    assert m["cout_test"] <= m["cout_tout_refuser"] - 0.1, m


def test_reproductible():
    a, _, _ = entrainer(ecrire=False)
    b, _, _ = entrainer(ecrire=False)
    assert np.array_equal(a[-1].coef_, b[-1].coef_)


def test_fiche_du_modele_complete():
    with open("metriques.json") as f:
        texte = ecrire_fiche(FICHE, json.load(f))
    titres = [l[3:] for l in texte.splitlines() if l.startswith("## ")]
    assert titres == SECTIONS and FICHE["version"] in texte`;

export const DOCKERFILE = PY`FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

# Les dépendances d'abord : cette couche reste en cache tant que requirements.txt ne change pas.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Le code, puis le modèle entraîné par entrainer.py (une image = une version du modèle).
COPY app.py ./
COPY modele.joblib modele.json ./

RUN useradd --create-home service
USER service

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/sante')"
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]`;

export const DOCKERIGNORE = PY`tests/
__pycache__/
*.pyc
data/
metriques.json
reference.json
requirements-test.txt
FICHE_MODELE.md
fiche_modele.py`;

export const REQUIREMENTS = PY`fastapi==0.165.2
starlette==1.10.0
pydantic==2.14.4
uvicorn==0.56.0
scikit-learn==1.7.0
scipy==1.14.1
pandas==2.3.3
numpy==2.2.5
joblib==1.5.3`;

export const PORTE = PY`"""Porte de qualité de la CI : refuse un modèle candidat qui ne respecte pas les règles. Code de sortie 1 si refus."""
import json
import sys

REGLES = {"marge_regression": 0.03,       # coût de validation : au plus 0,03 de plus que le modèle en production
          "gain_minimal": 0.10}           # coût de test : au moins 0,10 de moins que la règle « tout refuser »


def porte(candidat, reference, regles=REGLES):
    echecs = []
    if candidat["cout_validation"] > reference["cout_validation"] + regles["marge_regression"]:
        echecs.append(f"régression : coût de validation {candidat['cout_validation']:.3f}, "
                      f"production {reference['cout_validation']:.3f} + marge {regles['marge_regression']}")
    if candidat["cout_test"] > candidat["cout_tout_refuser"] - regles["gain_minimal"]:
        echecs.append(f"pas mieux qu'une règle triviale : coût de test {candidat['cout_test']:.3f}, "
                      f"« tout refuser » {candidat['cout_tout_refuser']:.3f}")
    return echecs`;

export const JOB = PY`service-credit:
  name: Construire et tester le service de crédit (MLOps)
  runs-on: ubuntu-latest
  timeout-minutes: 15
  defaults:
    run:
      working-directory: exemples/service-credit
  env:
    DONNEES: ../../public/datasets/german_credit.csv
  steps:
    - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

    - uses: actions/setup-python@6d4fd22b20465ccc0f7354476588e8df7c9ca0e0 # v7.1.0
      with:
        python-version: "3.13"
        cache: pip
        cache-dependency-path: exemples/service-credit/requirements-test.txt

    - name: Installer les dépendances du service et des tests
      run: pip install -r requirements-test.txt

    # Le service montré dans les leçons mlops-04 à mlops-06, de l'entraînement au conteneur qui répond.
    - name: Entraîner le modèle
      run: python entrainer.py

    - name: Porte de qualité
      run: python porte_qualite.py

    - name: Fiche du modèle
      run: python fiche_modele.py

    - name: Tests du service et du modèle
      run: python -m pytest -q tests

    - name: Construire l'image
      run: docker build -t service-credit:ci .

    - name: Démarrer le conteneur et l'interroger
      run: |
        docker run -d --name credit -p 8000:8000 service-credit:ci
        for i in $(seq 1 30); do curl -fsS localhost:8000/sante && break; sleep 1; done
        curl -fsS -X POST localhost:8000/predire -H "Content-Type: application/json" -d @exemple_dossier.json | tee reponse.json
        python -c "import json; r = json.load(open('reponse.json')); assert r['decision'] in ('accord', 'refus'), r"
        docker inspect --format "utilisateur : {{.Config.User}}" credit
        docker logs credit 2>&1 | grep '"route": "/predire"'`;

export const CARTE = PY`"""Écrit la fiche du modèle (model card) à partir de ce que l'entraînement a produit : FICHE_MODELE.md."""
import json

SECTIONS = ["Détails du modèle", "Usage prévu", "Hors du champ", "Données", "Performances", "Analyse par groupe",
            "Limites connues", "Surveillance", "Contact et décisions"]


def ecrire_fiche(fiche, metriques):
    g = metriques["groupes_age"]
    jeunes, autres = g["moins de 25 ans"], g["25 ans et plus"]
    ratio = jeunes["taux_accord"] / autres["taux_accord"]
    lignes = [
        f"# Fiche du modèle {fiche['version']}",
        "## Détails du modèle",
        f"Régression logistique (scikit-learn {fiche['scikit-learn']}) dans un pipeline avec sa préparation ; "
        f"refus si la probabilité de défaut dépasse {fiche['seuil']:.4f} (coût 5 pour un mauvais payeur accepté, "
        f"1 pour un bon client refusé). Données : empreinte MD5 {fiche['donnees_md5']}.",
        "## Usage prévu",
        "Aide à la décision pour des demandes de crédit à la consommation de particuliers, avec une personne qui "
        "revoit tout refus contesté.",
        "## Hors du champ",
        "Crédit aux entreprises, crédit immobilier, décision sans possibilité de révision humaine, toute population "
        "différente de celle des données (autre pays, autre époque).",
        "## Données",
        "German Credit (Statlog, UCI), 1 000 crédits accordés dans une banque du sud de l'Allemagne en 1973-1975, "
        "mauvais payeurs surreprésentés ; 800 pour l'apprentissage, 200 mis de côté pour le test. Variables exclues "
        "par la politique de crédit : téléphone, âge, situation personnelle, nationalité.",
        "## Performances",
        f"Coût moyen par dossier : {metriques['cout_validation']:.3f} en validation croisée, "
        f"{metriques['cout_test']:.3f} sur le test (200 dossiers, intervalle large), contre "
        f"{metriques['cout_tout_refuser']:.3f} pour la règle « tout refuser ».",
        "## Analyse par groupe",
        f"Taux d'accord : {jeunes['taux_accord']:.1%} pour les moins de 25 ans ({jeunes['n']} dossiers), "
        f"{autres['taux_accord']:.1%} pour les autres ({autres['n']}) ; ratio {ratio:.2f}. Bons clients acceptés : "
        f"{jeunes['accord_bons_clients']:.1%} contre {autres['accord_bons_clients']:.1%}. Le taux de défaut réel est "
        "plus élevé chez les moins de 25 ans dans ces données ; l'écart est documenté et suivi, et sa correction "
        "éventuelle relève de la conformité.",
        "## Limites connues",
        "Données anciennes et peu nombreuses ; codage erroné de plusieurs variables du jeu Statlog (Grömping, 2019), "
        "dont la variable qui mêle sexe et situation familiale : aucune analyse par sexe n'est possible ; étiquettes "
        "observées seulement pour les crédits accordés.",
        "## Surveillance",
        "Journal JSON par requête ; PSI par variable chaque mois (alerte au-delà de 0,25 trois fenêtres de suite) ; "
        "calibration par cohorte d'octroi avec intervalle de Wilson ; taux d'accord par tranche d'âge.",
        "## Contact et décisions",
        "Équipe responsable du modèle ; toute mise en production passe par la porte de qualité de la CI.",
    ]
    return "\n\n".join(lignes) + "\n"`;

const TESTCLIENT = `<p><strong>Dans cette leçon</strong>, le service est une vraie application FastAPI, appelée avec @@TestClient@@ dans ton navigateur (comme dans le cours API). La CI de Boucle lance en plus le même fichier avec un vrai serveur, dans un conteneur Docker (leçon mlops-06).</p>
<p><strong>Sur ta machine</strong> : le service complet est dans le dépôt de Boucle, dossier @@exemples/service-credit@@ ; @@pip install -r requirements-test.txt@@ (versions épinglées et auditées), puis @@python entrainer.py@@ et @@uvicorn app:app --port 8000@@.</p>`;

export default [
  {
    id: "mlops-04", section: "Servir et tester", title: "Servir le modèle : une API de prédiction", xp: 130, setup: TESTCLIENT,
    theory: PY`<p><strong>Intuition.</strong> Un modèle dans un notebook ne décide de rien. Pour qu'une application l'utilise, on le place derrière une <strong>API</strong> : un contrat qui dit ce qu'on envoie (un dossier de crédit, avec ses bornes), ce qu'on reçoit (une décision, sa probabilité, le seuil appliqué, la version du modèle) et ce qui est refusé. Le service charge le modèle <strong>une fois</strong> au démarrage, <strong>valide</strong> chaque entrée avant de l'envoyer au modèle, et applique la <strong>règle métier</strong> (le seuil de coût) que le modèle scikit-learn ne connaît pas.</p>
<p><strong>Formalisation.</strong></p>
~~~text
entraînement   entrainer.py : le pipeline complet (préparation + modèle) est sauvegardé d'un bloc (joblib),
               avec une fiche (modele.json) : version, seuil, variables, catégories vues à l'entraînement
service        app.py : charge modèle et fiche au démarrage, puis
  GET  /sante     le service tourne, et avec quelle version du modèle (pour l'orchestrateur et la surveillance)
  POST /predire   dossier validé par pydantic (types, bornes) → 422 si invalide, sans appeler le modèle
                  catégories contrôlées contre la fiche → 422 si inconnue, manquante ou en trop
                  réponse : décision au seuil de coût, probabilité, seuil, version
écart entraînement / service (training-serving skew) : le service doit préparer les entrées exactement comme
               l'entraînement ; garder la préparation dans le pipeline sauvegardé supprime cette source d'écart
~~~
<p>Le fichier @@entrainer.py@@ du service (son bloc @@if __name__ == "__main__"@@ en moins) :</p>
~~~py norun
${ENTRAINER}
~~~
<p>Et le service @@app.py@@, tel qu'il est dans le dépôt :</p>
~~~py norun
${APP}
~~~
<p>On entraîne avec toutes les variables, comme aux leçons mlops-02 et mlops-03 (le paramètre @@exclues@@ sera expliqué à la leçon mlops-05), puis on interroge le service comme le ferait une application :</p>
~~~py
${ENTRAINER}

modele, fiche, metriques = entrainer(exclues=())
print("modèle", fiche["version"], "| coût de validation", round(metriques["cout_validation"], 3))

${APP}

from fastapi.testclient import TestClient

client = TestClient(app)
print(client.get("/sante").json())

ligne = pd.read_csv(DONNEES).iloc[0]
dossier = {c: int(ligne[c]) for c in FICHE["num"]} | {"montant": float(ligne["montant"])}
dossier["categories"] = {c: str(ligne[c]) for c in FICHE["categories"]}
r = client.post("/predire", json=dossier)
print(r.status_code, r.json())

r = client.post("/predire", json=dossier | {"duree_mois": 0})
print(r.status_code, r.json()["detail"][0]["loc"], r.json()["detail"][0]["msg"])
r = client.post("/predire", json=dossier | {"categories": dossier["categories"] | {"objet": "trottinette"}})
print(r.status_code, r.json()["detail"])
~~~
<p>Chaque requête écrit une ligne de journal JSON : route, statut, latence, version du modèle, jamais le contenu du dossier (leçon mlops-07). Le premier dossier du jeu de données reçoit un accord (probabilité de défaut 0,039, sous le seuil de 0,1667). Une durée de 0 mois est refusée par pydantic, avant le modèle. Une catégorie que le modèle n'a jamais vue est refusée par le service : sans ce contrôle, @@OneHotEncoder(handle_unknown="ignore")@@ l'aurait transformée en zéros sans rien dire, et le modèle aurait décidé sur un dossier qu'il ne comprend pas.</p>
<p>Sur ta machine, le même fichier tourne derrière un vrai serveur ; FastAPI publie aussi la description de l'API (OpenAPI) et une page de documentation interactive :</p>
~~~text
python entrainer.py
uvicorn app:app --port 8000                     # http://localhost:8000/docs : documentation générée
curl localhost:8000/sante
{"statut":"ok","version_modele":"logistique-d5fc0503"}
curl -X POST localhost:8000/predire -H "Content-Type: application/json" -d @exemple_dossier.json
{"decision":"accord","probabilite_defaut":0.0525,"seuil":0.1667,"version_modele":"logistique-d5fc0503"}
~~~
<p>(Sortie relevée en local avec le modèle par défaut de @@entrainer.py@@, sans la variable téléphone : d'où une autre version et une autre probabilité que dans l'extrait ci-dessus.)</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Charger le modèle dans la route : chaque requête relit le fichier, et la latence explose. On le charge une fois, au démarrage.</li>
<li>Recoder la préparation des données dans le service (normalisation, encodage) : la moindre différence avec l'entraînement fausse les décisions sans erreur visible. La préparation fait partie du pipeline sauvegardé.</li>
<li>Renvoyer @@modele.predict(...)@@ : c'est la classe au seuil de 0,5, pas la décision au seuil de coût validé.</li>
<li>Une réponse sans version : le jour d'une réclamation, impossible de savoir quel modèle a décidé.</li>
<li>Journaliser les dossiers complets : ce sont des données personnelles. On journalise la version, la décision, la latence (leçon mlops-07).</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Qu'est-ce que l'écart entre entraînement et service (training-serving skew), et comment l'éviter ?</summary><p>C'est quand le modèle reçoit en production des entrées préparées autrement qu'à l'entraînement (une autre normalisation, un encodage recodé, une variable calculée différemment). On l'évite en sauvegardant la préparation avec le modèle (un pipeline), en validant les entrées contre ce que le modèle a vu, et en testant le service sur des dossiers réels.</p></details>
<details><summary>Que doit renvoyer une API de scoring, au-delà de la prédiction ?</summary><p>La décision au seuil métier, la probabilité, le seuil appliqué et la version du modèle ; des erreurs explicites (422) pour les entrées invalides ; et un point de santé qui donne aussi la version, pour l'orchestrateur et la surveillance.</p></details>`,
    quiz: [
      { q: "Le service reçoit objet = \"trottinette\", une valeur jamais vue à l'entraînement. Avec OneHotEncoder(handle_unknown=\"ignore\") et sans contrôle, que se passe-t-il ?", options: ["Une erreur 500", "Le modèle décide quand même, sur un encodage tout à zéro, sans rien signaler", "La valeur est remplacée par la plus fréquente", "Le modèle refuse le dossier"], answer: 1, explain: "« ignore » transforme l'inconnu en zéros : d'où le contrôle des catégories contre la fiche du modèle, avec une erreur 422." },
      { q: "Pourquoi charger le modèle au démarrage plutôt que dans la route ?", options: ["Pour la sécurité", "Pour ne pas relire et désérialiser le fichier à chaque requête : la latence en dépend", "Parce que FastAPI l'impose", "Pour économiser le disque"], answer: 1, explain: "Le chargement coûte bien plus qu'une prédiction : on le fait une fois." },
      { q: "Que contient la réponse de /predire, en plus de la décision ?", options: ["Rien", "La probabilité, le seuil appliqué et la version du modèle", "Le dossier complet", "Les coefficients du modèle"], answer: 1, explain: "La version et le seuil permettent d'expliquer et de reproduire une décision." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@creer_app(modele, seuil, version)@@ : une application FastAPI avec @@GET /sante@@ (renvoie @@{"statut": "ok", "version": version}@@) et @@POST /predire@@, qui reçoit @@{"duree_mois": …, "montant": …}@@ validé par un modèle pydantic @@Demande@@ (@@duree_mois@@ entier de 1 à 120, @@montant@@ réel strictement positif), appelle @@modele.predict_proba@@ sur un DataFrame d'une ligne, et renvoie @@{"decision": "refus" ou "accord", "probabilite": p arrondi à 3 décimales, "version": version}@@ (refus si p > seuil).</p>`,
      starter: "import pandas as pd\nfrom fastapi import FastAPI\nfrom pydantic import BaseModel\n\nclass Demande(BaseModel):\n    duree_mois: int\n    montant: float\n\ndef creer_app(modele, seuil, version):\n    app = FastAPI()\n\n    @app.post(\"/predire\")\n    def predire(d: Demande):\n        return {\"decision\": \"accord\"}\n\n    return app\n",
      solution: PY`import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field

class Demande(BaseModel):
    duree_mois: int = Field(ge=1, le=120)
    montant: float = Field(gt=0)

def creer_app(modele, seuil, version):
    app = FastAPI()

    @app.get("/sante")
    def sante():
        return {"statut": "ok", "version": version}

    @app.post("/predire")
    def predire(d: Demande):
        p = float(modele.predict_proba(pd.DataFrame([d.model_dump()]))[0, 1])
        return {"decision": "refus" if p > seuil else "accord", "probabilite": round(p, 3), "version": version}

    return app`,
      tests: PY`import numpy as np
from fastapi.testclient import TestClient

class Factice:
    def predict_proba(self, X):
        p = np.clip(X["montant"].to_numpy() / 20000 + X["duree_mois"].to_numpy() / 200, 0, 1)
        return np.column_stack([1 - p, p])

c = TestClient(creer_app(Factice(), 1 / 6, "v7"))
print(c.get("/sante").json())
print(c.post("/predire", json={"duree_mois": 12, "montant": 1000}).json())
print(c.post("/predire", json={"duree_mois": 36, "montant": 2500}).json())
print([c.post("/predire", json=j).status_code for j in ({"duree_mois": 0, "montant": 1000}, {"duree_mois": 12, "montant": 0}, {"duree_mois": 12})])`,
      expected: "{'statut': 'ok', 'version': 'v7'}\n{'decision': 'accord', 'probabilite': 0.11, 'version': 'v7'}\n{'decision': 'refus', 'probabilite': 0.305, 'version': 'v7'}\n[422, 422, 422]",
      hint: "Les bornes vont dans Field(ge=1, le=120) et Field(gt=0) : FastAPI renvoie 422 tout seul. d.model_dump() donne le dictionnaire de la demande ; pd.DataFrame([…]) en fait une ligne."
    }
  },
  {
    id: "mlops-05", section: "Servir et tester", title: "Tester un modèle, pas seulement du code", xp: 140, setup: TESTCLIENT,
    theory: PY`<p><strong>Intuition.</strong> Un modèle peut passer tous les tests de code et décider n'importe comment. Tester un système de ML, c'est tester trois choses : le <strong>code</strong> (fonctions, API), les <strong>données</strong> (schéma, valeurs admises) et le <strong>comportement du modèle</strong> : ce qu'il doit faire, ou ne jamais faire, quelles que soient ses performances moyennes. Ces tests tournent à chaque entraînement, dans la CI, avant qu'un modèle ne serve.</p>
<p><strong>Formalisation.</strong></p>
~~~text
contrat de l'API     réponses conformes, entrées invalides refusées (422), point de santé
directionnel         une variation dont on connaît le sens attendu ne doit pas l'inverser
                     (directional expectation) : un crédit deux fois plus gros n'est jamais moins risqué
invariance           une variation qui ne doit rien changer ne change rien (invariance test) : la politique de
                     crédit exclut téléphone, âge, situation personnelle, nationalité → aucune décision ne bouge
performance minimale le modèle bat nettement une règle triviale (ici « tout refuser », coût 0,70)
reproductibilité     deux entraînements identiques donnent des coefficients identiques
~~~
<p>Les tests directionnels et d'invariance viennent de CheckList (Ribeiro et al., 2020), proposé pour le traitement du langage ; ils s'appliquent à tout modèle. Voici le fichier @@tests/test_service.py@@ du service (ses imports en moins). On le lance d'abord sur le modèle des leçons précédentes, entraîné avec toutes les variables :</p>
~~~py
${ENTRAINER}

modele_complet, fiche, m_complet = entrainer(exclues=())

${APP}

journal.setLevel(logging.WARNING)                 # pas de ligne de journal pendant les tests
from fastapi.testclient import TestClient

${CARTE}

${TESTS}

def lancer():                                     # ce que fait pytest : appeler chaque test_… et noter les échecs
    echecs = 0
    for nom, test in [(n, f) for n, f in globals().items() if n.startswith("test_")]:
        try:
            test()
        except AssertionError as e:
            echecs += 1
            print("ÉCHEC", nom, "→", e)
    print(f"{len([n for n in globals() if n.startswith('test_')]) - echecs} réussis, {echecs} échoué(s)")

print("modèle", FICHE["version"], "avec téléphone")
lancer()

modele, FICHE, m_sans = entrainer()               # par défaut : sans la variable téléphone
print("modèle", FICHE["version"], "sans téléphone")
lancer()
print(f"coût de validation : {m_complet['cout_validation']:.3f} avec téléphone, {m_sans['cout_validation']:.3f} sans")
~~~
<p>Le test d'invariance échoue sur le modèle des leçons précédentes : changer seulement la réponse « téléphone : oui / non » change 10 % des décisions sur les 1 000 dossiers. Le modèle a appris que, dans ces données, les clients sans téléphone remboursaient moins bien en moyenne, et il s'en sert. Tous les autres tests passent : la performance moyenne ne disait rien de ce problème.</p>
<p>Retirer la variable fait passer le coût de validation de 0,510 à 0,535. La décision n'est pas technique : si la politique de crédit dit que le téléphone n'est pas un critère, le modèle ne doit pas s'en servir, et ce coût est le prix de la règle. Le test reste dans la suite : si quelqu'un réintroduit la variable, la CI le refuse. C'est pourquoi @@entrainer@@ exclut @@telephone@@ par défaut. Les trois autres variables interdites ne sont pas dans le modèle : leurs tests passent toujours, ce sont des garde-fous.</p>
<p>Attention : retirer une variable n'empêche pas le modèle de retrouver la même information par d'autres (une variable très liée au revenu, par exemple). Le test d'invariance ne voit que la variable qu'on change ; l'équité se mesure aussi sur les décisions elles-mêmes (leçon mlops-12).</p>
<p>Sur ta machine, ou dans la CI, pytest lance le même fichier (sortie relevée en local, avec le modèle par défaut) :</p>
~~~text
python entrainer.py
logistique-d5fc0503 {'cout_validation': 0.535, 'cout_test': 0.485, 'cout_tout_refuser': 0.7}
python -m pytest -q tests
.........                                                                [100%]
9 passed in 1.24s
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Ne tester que l'exactitude ou l'AUC : un modèle peut gagner en moyenne et se tromper systématiquement sur un groupe, ou s'appuyer sur une variable interdite.</li>
<li>Des seuils de test fixés sur le jeu de test qu'on optimise : le test devient une métrique de plus à « battre ». La performance minimale se compare à une règle simple, pas au dernier score obtenu.</li>
<li>Des tests de modèle trop lents pour tourner à chaque PR : on garde un petit jeu rapide dans la CI, et l'évaluation complète à l'entraînement.</li>
<li>Croire qu'un test d'invariance réussi prouve l'équité : il prouve seulement que <em>cette</em> variable ne change rien.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Comment testes-tu un modèle de ML avant de le mettre en production ?</summary><p>Tests de code et de contrat de l'API ; validation du schéma des données ; tests de comportement (directionnels, d'invariance, cas particuliers connus) ; une performance minimale face à une règle simple et une non-régression face au modèle en production ; la reproductibilité. Le tout dans la CI, à chaque entraînement.</p></details>
<details><summary>Ton modèle passe tous les tests de performance mais un test d'invariance échoue. Que fais-tu ?</summary><p>Je mesure l'ampleur (quelle part des décisions change), je cherche pourquoi le modèle utilise cette information, puis la décision revient aux règles du métier : si la variable est exclue, je la retire, je mesure le coût de ce retrait et je garde le test pour empêcher son retour.</p></details>`,
    quiz: [
      { q: "Doubler le montant demandé fait baisser la probabilité de défaut prédite pour certains dossiers. Quel test l'attrape ?", options: ["Un test de performance", "Un test directionnel", "Un test de reproductibilité", "Un test de contrat"], answer: 1, explain: "On connaît le sens attendu de la variation : un test directionnel vérifie qu'il n'est jamais inversé." },
      { q: "Le test d'invariance sur « téléphone » passe après le retrait de la variable. Que prouve-t-il ?", options: ["Que le modèle est équitable", "Que changer cette variable ne change aucune décision ; le modèle peut encore utiliser des variables liées", "Que le modèle est meilleur", "Rien"], answer: 1, explain: "Il ne voit que la variable modifiée : l'équité se mesure aussi sur les décisions par groupe." },
      { q: "Pourquoi comparer le modèle à la règle « tout refuser » ?", options: ["Pour faire joli", "Pour vérifier qu'il apporte vraiment quelque chose : un modèle qui ne bat pas une règle triviale ne doit pas servir", "Parce que c'est la règle en production", "Pour calculer l'AUC"], answer: 1, explain: "Une référence simple et fixe donne un plancher que tout modèle doit dépasser nettement." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@part_changee(modele, X, colonne, nouvelle, seuil)@@ : la part (entre 0 et 1, arrondie à 3 décimales) des lignes de @@X@@ dont la décision (refus si la probabilité de défaut dépasse @@seuil@@) change quand on remplace la colonne @@colonne@@ par @@nouvelle(X[colonne])@@. @@X@@ n'est pas modifié. @@modele.predict_proba(X)[:, 1]@@ donne les probabilités de défaut.</p>`,
      starter: "def part_changee(modele, X, colonne, nouvelle, seuil):\n    X[colonne] = nouvelle(X[colonne])\n    return 0.0\n",
      solution: PY`def part_changee(modele, X, colonne, nouvelle, seuil):
    avant = modele.predict_proba(X)[:, 1] > seuil
    X2 = X.copy()
    X2[colonne] = nouvelle(X[colonne])
    apres = modele.predict_proba(X2)[:, 1] > seuil
    return round(float((avant != apres).mean()), 3)`,
      tests: PY`import numpy as np
import pandas as pd

class Factice:
    def predict_proba(self, X):
        p = 0.1 + 0.1 * (X["telephone"] == "non") + X["montant"] / 100000
        return np.column_stack([1 - p, p])

X = pd.DataFrame({"telephone": ["oui", "non", "oui", "non", "oui"], "montant": [1000, 3000, 9000, 500, 2000],
                  "age": [25, 40, 33, 61, 52]})
inverse = lambda s: s.map({"oui": "non", "non": "oui"})
print(part_changee(Factice(), X, "telephone", inverse, 1 / 6))
print(part_changee(Factice(), X, "age", lambda s: s + 10, 1 / 6), part_changee(Factice(), X, "montant", lambda s: s * 4, 1 / 6))
print(X["telephone"].tolist())`,
      expected: "0.8\n0.0 0.2\n['oui', 'non', 'oui', 'non', 'oui']",
      hint: "Calcule les décisions avant (proba > seuil), modifie une copie (X.copy()), recalcule, puis la moyenne de (avant != après)."
    }
  },
  {
    id: "mlops-06", section: "Servir et tester", title: "Conteneuriser et intégrer en continu", xp: 140,
    setup: PY`<p><strong>Dans cette leçon</strong>, la porte de qualité s'exécute dans ton navigateur. Le Dockerfile et le job de CI sont ceux du dépôt de Boucle : la CI construit vraiment l'image, la démarre et l'interroge à chaque modification.</p>
<p><strong>Sur ta machine</strong> : Docker (voir le cours Docker), puis, dans @@exemples/service-credit@@ après @@python entrainer.py@@ : @@docker build -t service-credit .@@ et @@docker run -p 8000:8000 service-credit@@.</p>`,
    theory: PY`<p><strong>Intuition.</strong> Le service doit tourner ailleurs que sur ta machine, à l'identique : même Python, mêmes bibliothèques, même modèle. Une <strong>image Docker</strong> fige tout cela. Et chaque modification (de code, de données, de paramètres) doit passer par la même chaîne automatique : entraîner, contrôler, tester, construire, démarrer. C'est l'intégration continue appliquée au ML : le modèle est un produit de la CI, pas un fichier copié à la main.</p>
<p><strong>Formalisation.</strong></p>
~~~text
image          une image = un code + un environnement + un modèle : la version du modèle est celle de l'image
               (autre choix : charger le modèle depuis le registre au démarrage, models:/credit-scoring@champion ;
               l'image reste la même, mais le démarrage dépend du registre)
Dockerfile     tag de base précis (jamais latest), dépendances avant le code (cache des couches),
               utilisateur non root, point de santé (HEALTHCHECK), une seule commande de démarrage
CI du modèle   entraîner → porte de qualité → tests (code, contrat, comportement) → construire l'image
               → démarrer le conteneur et l'interroger → publier l'image (registre) → déployer
porte          un modèle candidat est refusé s'il régresse par rapport à la production au-delà d'une marge,
               ou s'il ne bat pas nettement une règle triviale
~~~
<p>Le Dockerfile du service :</p>
~~~text
${DOCKERFILE}
~~~
<p>Et son @@.dockerignore@@, qui laisse hors de l'image les tests, les données et les fichiers de la CI :</p>
~~~text
${DOCKERIGNORE}
~~~
<p>@@--no-access-log@@ coupe le journal d'accès d'uvicorn : le service écrit déjà sa propre ligne JSON par requête, qui suffit. Le modèle est entraîné par la CI avant la construction, puis copié dans l'image : l'image est donc la version du modèle, et on peut toujours redémarrer exactement celle qui a décidé. Les dépendances viennent de @@requirements.txt@@, avec des versions exactes et auditées :</p>
~~~text
${REQUIREMENTS}
~~~
<p>Avant les tests, la <strong>porte de qualité</strong> (quality gate) compare le candidat au modèle en production, dont les métriques sont gardées dans @@reference.json@@. Le modèle sans téléphone de la leçon mlops-05 coûte 0,025 de plus en validation : la marge de 0,03 l'accepte, parce que ce retrait a été décidé. Un modèle qui aurait régressé davantage serait refusé :</p>
~~~py
${PORTE}

reference = {"version": "logistique-2fef475f", "cout_validation": 0.51}          # le modèle en production
candidat = {"cout_validation": 0.535, "cout_test": 0.485, "cout_tout_refuser": 0.7}   # sans téléphone
print(porte(candidat, reference) or "accepté")
mauvais = {"cout_validation": 0.62, "cout_test": 0.64, "cout_tout_refuser": 0.7}
for echec in porte(mauvais, reference):
    print("refusé :", echec)
~~~
<p>Dans le dépôt, @@porte_qualite.py@@ lit @@metriques.json@@ (écrit par @@entrainer.py@@) et @@reference.json@@, et sort avec le code 1 en cas de refus : la CI s'arrête là. Voici le job de la CI de Boucle qui vérifie ce service à chaque modification ; il démarre l'image et l'interroge comme le ferait une application :</p>
~~~text
${JOB}
~~~
<p>Dans un vrai projet, la suite publierait l'image dans un registre (GitHub Container Registry, Amazon ECR…) avec un tag qui porte le commit et la version du modèle, puis la déploierait (cours Kubernetes, Argo CD), et mettrait @@reference.json@@ à jour une fois le modèle en production.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>@@FROM python:latest@@ : la même construction donne une autre image le mois suivant. On fixe un tag précis ; mieux, son empreinte (@@python:3.13-slim@sha256:…@@), mise à jour par Dependabot.</li>
<li>@@COPY . .@@ avant @@pip install@@ : chaque modification du code invalide la couche des dépendances, et chaque construction réinstalle tout.</li>
<li>Un conteneur qui tourne en root : une faille du service donne tous les droits dans le conteneur.</li>
<li>Copier dans l'image les données d'entraînement ou des secrets (le @@.dockerignore@@ est là pour ça).</li>
<li>Une porte de qualité qui compare au dernier modèle entraîné plutôt qu'au modèle en production : une suite de petites régressions passe une à une.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Décris une CI/CD pour un modèle de ML.</summary><p>À chaque modification : entraînement reproductible (données versionnées, graines), suivi dans un outil comme MLflow, porte de qualité (non-régression face à la production, plancher face à une règle simple), tests de code, de contrat et de comportement, construction de l'image, démarrage et test de fumée du conteneur, publication dans un registre, déploiement progressif, puis surveillance.</p></details>
<details><summary>Modèle dans l'image ou chargé depuis un registre au démarrage ?</summary><p>Dans l'image : une image immuable par version, simple à redémarrer et à revenir en arrière, mais une construction par modèle. Depuis le registre : une seule image, et changer de modèle revient à déplacer un alias, mais le démarrage dépend du registre et la version servie doit être journalisée. Les deux se défendent ; il faut que la version servie soit toujours connue.</p></details>`,
    quiz: [
      { q: "Pourquoi copier requirements.txt et installer les dépendances avant de copier le code ?", options: ["C'est obligatoire", "Pour que la couche des dépendances reste en cache tant que requirements.txt ne change pas", "Pour réduire la sécurité", "Pour que le code soit plus rapide"], answer: 1, explain: "Docker réutilise une couche tant que ce qu'elle copie n'a pas changé : le code change souvent, les dépendances rarement." },
      { q: "La porte de qualité refuse un candidat. Que se passe-t-il dans la CI ?", options: ["Rien, c'est un avertissement", "Le script sort avec le code 1 : le job s'arrête, l'image n'est ni construite ni déployée", "Le modèle est déployé quand même", "La référence est mise à jour"], answer: 1, explain: "C'est le code de sortie qui arrête la chaîne." },
      { q: "À quoi sert la marge de régression de la porte ?", options: ["À accepter n'importe quel modèle", "À tolérer une petite dégradation décidée (ou dans le bruit), et à refuser au-delà", "À comparer au jeu d'entraînement", "À rien"], answer: 1, explain: "Sans marge, le bruit refuserait des modèles équivalents ; trop large, elle laisserait passer de vraies régressions." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@relire_dockerfile(texte)@@ : la liste triée des problèmes trouvés dans un Dockerfile, parmi trois codes. @@"tag"@@ : une ligne @@FROM@@ dont l'image n'a pas de tag ou a le tag @@latest@@ (une image désignée par @@@sha256:@@ est acceptée). @@"root"@@ : aucune instruction @@USER@@, ou la dernière vaut @@root@@ ou @@0@@. @@"cache"@@ : un @@COPY . @@ (tout le dossier) apparaît avant la première ligne @@RUN@@ qui contient @@pip install@@. Les instructions peuvent être en minuscules ; les lignes vides et les commentaires (@@#@@) sont ignorés.</p>`,
      starter: "def relire_dockerfile(texte):\n    problemes = []\n    if \"latest\" in texte:\n        problemes.append(\"tag\")\n    return problemes\n",
      solution: PY`def relire_dockerfile(texte):
    lignes = [l.strip() for l in texte.splitlines() if l.strip() and not l.strip().startswith("#")]
    instr = [(l.split(None, 1)[0].upper(), l.split(None, 1)[1] if len(l.split(None, 1)) > 1 else "") for l in lignes]
    problemes = set()
    for nom, arg in instr:
        if nom == "FROM":
            image = arg.split()[0]
            if "@sha256:" not in image and (":" not in image.split("/")[-1] or image.endswith(":latest")):
                problemes.add("tag")
    users = [arg.strip() for nom, arg in instr if nom == "USER"]
    if not users or users[-1] in ("root", "0"):
        problemes.add("root")
    for nom, arg in instr:
        if nom == "RUN" and "pip install" in arg:
            break
        if nom == "COPY" and arg.split()[0] == ".":
            problemes.add("cache")
            break
    return sorted(problemes)`,
      tests: PY`bon = """FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd service
USER service
CMD ["uvicorn", "app:app"]"""
naif = """# image de base
from python
copy . /app
run pip install -r /app/requirements.txt
cmd ["python", "app.py"]"""
print(relire_dockerfile(bon), relire_dockerfile(naif))
print(relire_dockerfile("FROM python:latest\nUSER 0"), relire_dockerfile("FROM ghcr.io/moi/base@sha256:ab12\nUSER app"))
print(relire_dockerfile("FROM localhost:5000/base\nRUN pip install x\nCOPY . .\nUSER app"))`,
      expected: "[] ['cache', 'root', 'tag']\n['root', 'tag'] []\n['tag']",
      hint: "Découpe chaque ligne utile en instruction (en majuscules) et argument. Pour le tag, regarde seulement la dernière partie après « / » : localhost:5000/base a un « : » dans le registre, pas dans le nom. Pour le cache, parcours les instructions dans l'ordre et arrête-toi au premier RUN … pip install."
    }
  }
];
