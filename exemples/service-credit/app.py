"""Service de décision de crédit : POST /predire, GET /sante, et une ligne de journal JSON par requête."""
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
            "seuil": round(FICHE["seuil"], 4), "version_modele": FICHE["version"]}
