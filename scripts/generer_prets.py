"""Génère public/datasets/prets.csv : 2 000 demandes de prêt FICTIVES, pour le cours Machine Learning.

Les données sont inventées mais construites comme des données réelles, avec leurs défauts :
- valeurs manquantes (revenu plus souvent absent chez les personnes hébergées : manquant non aléatoire) ;
- valeurs aberrantes (revenus saisis en cents, âge impossible) et lignes en double ;
- une catégorie à forte cardinalité (les 3 premiers caractères du code postal, dont certains rares) ;
- des classes déséquilibrées (environ 9 % de défauts) ;
- une variable qui fuit : date_recouvrement n'existe que pour les prêts en défaut.

Le risque de défaut dépend surtout du taux d'endettement (mensualité annuelle / revenu), des retards récents et de
l'utilisation du crédit : une variable à construire soi-même (feature engineering) bat donc les variables brutes.

Usage : python3 scripts/generer_prets.py   (graine fixe : le fichier est identique à chaque exécution)
"""
import csv
import os
from datetime import date, timedelta

import numpy as np

N = 2000
rng = np.random.default_rng(2026)
SORTIE = os.path.join(os.path.dirname(__file__), "..", "public", "datasets", "prets.csv")

# 40 codes postaux (RTA) de l'Outaouais, de Montréal et de Québec, avec des fréquences inégales et un effet propre
rta = [f"J8{c}" for c in "LMNPRTVXYZ"] + [f"J9{c}" for c in "AHJ"] + [f"H{d}{c}" for d in "1234" for c in "ABCEGHJK"][:22] + [f"G1{c}" for c in "KLMRV"]
poids_rta = rng.dirichlet(np.full(len(rta), 0.8))
effet_rta = dict(zip(rta, rng.normal(0, 0.45, len(rta))))

objets = ["auto", "maison", "consommation", "etudes", "renovation"]
effet_objet = {"auto": 0.0, "maison": -0.5, "consommation": 0.35, "etudes": 0.45, "renovation": -0.1}
montant_objet = {"auto": (22000, 0.45), "maison": (240000, 0.35), "consommation": (6000, 0.6), "etudes": (12000, 0.5), "renovation": (25000, 0.5)}
durees_objet = {"auto": [36, 48, 60, 72], "maison": [240, 300], "consommation": [12, 24, 36], "etudes": [36, 48, 60], "renovation": [24, 36, 48, 60]}
logements = ["locataire", "proprietaire", "heberge"]
effet_logement = {"locataire": 0.15, "proprietaire": -0.35, "heberge": 0.3}

lignes = []
debut = date(2023, 1, 1)
for i in range(N):
    age = int(np.clip(rng.normal(41, 12), 19, 75))
    logement = rng.choice(logements, p=[0.47, 0.38, 0.15] if age > 25 else [0.55, 0.05, 0.40])
    revenu = float(np.exp(rng.normal(np.log(52000) + 0.01 * (age - 40), 0.45)))
    anciennete = float(np.clip(rng.gamma(2.0, (age - 18) / 5), 0, age - 18))
    objet = rng.choice(objets, p=[0.33, 0.12, 0.30, 0.10, 0.15])
    m, s = montant_objet[objet]
    montant = float(np.round(np.exp(rng.normal(np.log(m), s)), -2))
    duree = int(rng.choice(durees_objet[objet]))
    retards = int(rng.poisson(0.35))
    utilisation = float(np.clip(rng.beta(2, 3.5) + 0.12 * retards, 0, 1.3))
    code = str(rng.choice(rta, p=poids_rta))
    # taux annuel : fixé par le prêteur à la demande, d'après un score de risque connu à ce moment-là
    taux = float(np.clip(4.5 + {"maison": -1.5, "auto": 0.5, "consommation": 4.0, "etudes": 0.0, "renovation": 1.5}[objet]
                         + 1.2 * retards + 3 * (utilisation - 0.35) + rng.normal(0, 0.8), 2.5, 19.9))
    r = taux / 100 / 12
    mensualite = montant * r / (1 - (1 + r) ** -duree)
    endettement = mensualite * 12 / revenu
    logit = (-3.05 + 5.5 * (endettement - 0.18) + 0.55 * retards + 1.6 * (utilisation - 0.4) - 0.012 * (age - 41)
             - 0.04 * anciennete + effet_objet[objet] + effet_logement[logement] + effet_rta[code] + rng.normal(0, 0.3))
    defaut = int(rng.random() < 1 / (1 + np.exp(-logit)))
    jour = debut + timedelta(days=int(rng.integers(0, 912)))
    recouvrement = (jour + timedelta(days=int(rng.integers(120, 540)))).isoformat() if defaut else ""

    revenu_saisi = round(revenu, -2)
    if rng.random() < (0.16 if logement == "heberge" else 0.04):
        revenu_saisi = ""                                      # manquant, plus souvent chez les hébergés
    elif rng.random() < 0.004:
        revenu_saisi = round(revenu * 100, -2)                 # saisi en cents
    anciennete_saisie = "" if rng.random() < 0.05 else round(anciennete, 1)
    age_saisi = 199 if rng.random() < 0.0015 else age          # faute de frappe
    lignes.append([f"P{i + 1:04d}", jour.isoformat(), age_saisi, revenu_saisi, anciennete_saisie, logement, objet, code,
                   montant, duree, round(taux, 2), retards, round(utilisation, 3), defaut, recouvrement])

# quelques demandes saisies deux fois
for k in rng.choice(N, 6, replace=False):
    lignes.append(list(lignes[k]))
lignes.sort(key=lambda l: (l[1], l[0]))

with open(SORTIE, "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["pret_id", "date_demande", "age", "revenu_annuel", "anciennete_emploi", "logement", "objet", "code_postal",
                "montant", "duree_mois", "taux", "retards_12m", "utilisation_credit", "defaut", "date_recouvrement"])
    w.writerows(lignes)
print(len(lignes), "lignes,", sum(l[13] for l in lignes), "défauts")
