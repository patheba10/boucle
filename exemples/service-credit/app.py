"""Service de décision de crédit : POST /predire, GET /sante."""
import json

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
            "seuil": round(FICHE["seuil"], 4), "version_modele": FICHE["version"]}
