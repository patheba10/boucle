"""Construit public/datasets/german_credit.csv à partir du fichier original german.data.

Source : Hofmann, H. (1994). Statlog (German Credit Data) [Dataset]. UCI Machine Learning Repository.
https://doi.org/10.24432/C5NC77 — licence CC BY 4.0.
Le fichier scripts/donnees/german.data est le fichier original (79 793 octets, soit les 77,9 Ko annoncés
par l'UCI ; sha256 b21f3d81db8071257d5ff1deaeba1fd4303b62712e6fcc9715c7a86202cb5871). Il a été repris tel quel
du paquet PyPI responsibly 0.1.2, qui le redistribue, puis vérifié : 1 000 lignes de 21 champs, 700 bons et
300 mauvais payeurs, durée moyenne 20,903 mois, montant moyen 3 271,258 DM, âge moyen 35,546 ans.

Transformation : noms de colonnes en français, codes A11, A12… remplacés par leur libellé
de la documentation UCI, classe 1 (bon) / 2 (mauvais) remplacée par defaut = 0 / 1.
Aucune ligne n'est retirée ni modifiée.
"""
import csv
from pathlib import Path

ICI = Path(__file__).parent
COLONNES = [
    ("statut_compte", {"A11": "< 0 DM", "A12": "0 à 200 DM", "A13": ">= 200 DM", "A14": "aucun compte"}),
    ("duree_mois", None),
    ("historique", {"A30": "aucun crédit ou tous remboursés", "A31": "tous remboursés dans cette banque",
                    "A32": "crédits en cours remboursés à temps", "A33": "retards passés", "A34": "compte critique"}),
    ("objet", {"A40": "voiture neuve", "A41": "voiture d'occasion", "A42": "mobilier", "A43": "radio ou télévision",
               "A44": "électroménager", "A45": "réparations", "A46": "études", "A47": "vacances",
               "A48": "reconversion", "A49": "entreprise", "A410": "autre"}),
    ("montant", None),
    ("epargne", {"A61": "< 100 DM", "A62": "100 à 500 DM", "A63": "500 à 1000 DM", "A64": ">= 1000 DM", "A65": "inconnue ou aucune"}),
    ("anciennete_emploi", {"A71": "sans emploi", "A72": "< 1 an", "A73": "1 à 4 ans", "A74": "4 à 7 ans", "A75": ">= 7 ans"}),
    ("taux_effort", None),
    ("statut_personnel", {"A91": "homme divorcé ou séparé", "A92": "femme divorcée, séparée ou mariée",
                          "A93": "homme célibataire", "A94": "homme marié ou veuf", "A95": "femme célibataire"}),
    ("autres_debiteurs", {"A101": "aucun", "A102": "co-emprunteur", "A103": "garant"}),
    ("anciennete_residence", None),
    ("patrimoine", {"A121": "immobilier", "A122": "épargne-logement ou assurance vie", "A123": "voiture ou autre", "A124": "inconnu ou aucun"}),
    ("age", None),
    ("autres_credits", {"A141": "banque", "A142": "magasins", "A143": "aucun"}),
    ("logement", {"A151": "locataire", "A152": "propriétaire", "A153": "logé gratuitement"}),
    ("nb_credits", None),
    ("emploi", {"A171": "sans emploi ou non qualifié non résident", "A172": "non qualifié résident",
                "A173": "employé qualifié", "A174": "cadre ou indépendant"}),
    ("personnes_a_charge", None),
    ("telephone", {"A191": "non", "A192": "oui"}),
    ("travailleur_etranger", {"A201": "oui", "A202": "non"}),
]

lignes = [l.split() for l in (ICI / "donnees" / "german.data").read_text().splitlines() if l.strip()]
assert len(lignes) == 1000 and all(len(l) == 21 for l in lignes)
with open(ICI.parent / "public" / "datasets" / "german_credit.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow([nom for nom, _ in COLONNES] + ["defaut"])
    for l in lignes:
        w.writerow([codes[v] if codes else int(v) for (nom, codes), v in zip(COLONNES, l[:20])] + [int(l[20]) - 1])
print("1000 lignes écrites")
