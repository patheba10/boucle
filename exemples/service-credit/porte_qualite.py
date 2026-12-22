"""Porte de qualité de la CI : refuse un modèle candidat qui ne respecte pas les règles. Code de sortie 1 si refus."""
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
    return echecs


if __name__ == "__main__":
    with open("metriques.json") as f, open("reference.json") as g:
        echecs = porte(json.load(f), json.load(g))
    print("\n".join(echecs) or "porte de qualité : modèle accepté")
    sys.exit(1 if echecs else 0)
