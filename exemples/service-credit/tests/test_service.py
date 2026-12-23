"""Tests du service de crédit : contrat de l'API, comportement du modèle, performance minimale, reproductibilité.
Lancer depuis le dossier du service, après python entrainer.py : pytest -q tests"""
import json

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from app import FICHE, app, modele
from entrainer import DONNEES, entrainer
from fiche_modele import SECTIONS, ecrire_fiche

# --- début du corps des tests (repris tel quel dans la leçon mlops-05) ---
client = TestClient(app)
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
    assert titres == SECTIONS and FICHE["version"] in texte
