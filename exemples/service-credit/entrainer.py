"""Entraîne le modèle de crédit et écrit modele.joblib, modele.json et metriques.json."""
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
    return modele, fiche, metriques


if __name__ == "__main__":
    _, fiche, metriques = entrainer()
    print(fiche["version"], {k: round(v, 3) for k, v in metriques.items() if isinstance(v, float)})
