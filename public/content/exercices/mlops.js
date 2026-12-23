/* Exercices courts du cours MLOps. « mlflow » est miniflow dans le navigateur ; scripts/verifier_mlflow.mjs rejoue avec
   le vrai MLflow les exercices qui l'utilisent. */
const R = String.raw;

export default {
  "mlops-01": [
    { type: "ligne", consigne: "Ce découpage doit être le même à chaque exécution. Quelle ligne corriger ?", code: R`import numpy as np
from sklearn.model_selection import train_test_split

X, y = np.arange(20).reshape(10, 2), np.array([0, 1] * 5)
def decoupe():
    return train_test_split(X, y, test_size=0.3)[1]
print((decoupe() == decoupe()).all())`, ligne: 6, correction: R`    return train_test_split(X, y, test_size=0.3, random_state=0)[1]`, attendu: "True",
      explain: R`Sans random_state, chaque appel tire un autre découpage ; avec la même graine, le résultat est identique d'une exécution à l'autre.` },
    { type: "sortie", consigne: "Les deux empreintes sont-elles égales ?", code: R`import hashlib
a = hashlib.md5("age;revenu\n35;2900\n".encode()).hexdigest()
b = hashlib.md5("age;revenu\n35;2900 \n".encode()).hexdigest()
print(a == b, len(a))`, reponse: "False 32",
      explain: R`Une seule espace en plus change toute l'empreinte (32 caractères hexadécimaux pour MD5) : c'est ce qui permet à DVC de savoir qu'un fichier a changé.` }
  ],
  "mlops-02": [
    { type: "ligne", consigne: "Chaque essai doit être un run séparé, fermé avant le suivant. Quelle ligne corriger ?", code: R`import mlflow

mlflow.set_experiment("exo")
for C in (0.1, 1.0):
    mlflow.start_run(run_name=f"C={C}")
    mlflow.log_param("C", C)
    print("essai C =", C, "noté")
print(len(mlflow.search_runs()), mlflow.active_run() is None)`, ligne: 7, correction: R`    mlflow.end_run(); print("essai C =", C, "noté")`, attendu: "essai C = 0.1 noté\nessai C = 1.0 noté\n2 True",
      explain: R`Sans end_run (ou un bloc with), le deuxième start_run échoue, car un run est déjà actif ; le bloc with mlflow.start_run() le ferme tout seul, même en cas d'erreur.` },
    { type: "sortie", consigne: "Combien de runs ce filtre trouve-t-il ?", code: R`import mlflow

mlflow.set_experiment("exo-filtre")
for C, cout in ((0.1, 0.6), (1.0, 0.5), (10.0, 0.7)):
    with mlflow.start_run():
        mlflow.log_param("C", C)
        mlflow.log_metric("cout", cout)
print(len(mlflow.search_runs(filter_string="metrics.cout < 0.65 and params.C != '10.0'")))`, reponse: "2",
      explain: R`Les métriques se comparent comme des nombres, les paramètres comme des chaînes ('10.0') : les runs C = 0,1 et C = 1 passent le filtre.` }
  ],
  "mlops-03": [
    { type: "ligne", consigne: "Le retour arrière doit remettre la version 1 en production. Quelle ligne corriger ?", code: R`import mlflow
import numpy as np
from mlflow import MlflowClient
from sklearn.linear_model import LogisticRegression

X, y = np.array([[0.0], [1.0], [2.0], [3.0]]), np.array([0, 0, 1, 1])
client = MlflowClient()
for C in (1.0, 2.0):
    with mlflow.start_run():
        info = mlflow.sklearn.log_model(LogisticRegression(C=C).fit(X, y), name="modele")
    v = mlflow.register_model(info.model_uri, "exo").version
    client.set_registered_model_alias("exo", "champion", v)
client.set_registered_model_alias("exo", "champion", 2)
print(client.get_model_version_by_alias("exo", "champion").version)`, ligne: 13, correction: R`client.set_registered_model_alias("exo", "champion", 1)`, attendu: "1",
      explain: R`Revenir en arrière, c'est reposer l'alias champion sur la version précédente : le service la charge à nouveau, sans redéploiement.` },
    { type: "sortie", consigne: "Quelles versions porte le registre, et où est l'alias ?", code: R`import mlflow
import numpy as np
from mlflow import MlflowClient
from sklearn.linear_model import LogisticRegression

X, y = np.array([[0.0], [1.0], [2.0], [3.0]]), np.array([0, 0, 1, 1])
client = MlflowClient()
for _ in range(3):
    with mlflow.start_run():
        info = mlflow.sklearn.log_model(LogisticRegression().fit(X, y), name="modele")
    version = mlflow.register_model(info.model_uri, "exo-versions").version
client.set_registered_model_alias("exo-versions", "champion", 2)
print(sorted(v.version for v in client.search_model_versions("name='exo-versions'")), client.get_model_version("exo-versions", 2).aliases)`, reponse: "[1, 2, 3] ['champion']",
      explain: R`Chaque enregistrement sous le même nom crée une nouvelle version, numérotée par un entier ; l'alias désigne l'une d'elles.` }
  ],
  "mlops-04": [
    { type: "ligne", consigne: "Une durée de 0 mois doit être refusée (422) avant d'atteindre le modèle. Quelle ligne corriger ?", code: R`from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

class Dossier(BaseModel):
    duree_mois: int = Field(le=120)

app = FastAPI()

@app.post("/predire")
def predire(d: Dossier):
    return {"duree": d.duree_mois}

print(TestClient(app).post("/predire", json={"duree_mois": 0}).status_code)`, ligne: 6, correction: R`    duree_mois: int = Field(ge=1, le=120)`, attendu: "422",
      explain: R`Sans borne basse, 0 est un entier valide : le dossier passe au modèle. Field(ge=1, le=120) fait refuser la requête par FastAPI, avec le détail de l'erreur.` },
    { type: "sortie", consigne: "Quelle décision le service renvoie-t-il ?", code: R`SEUIL = 1 / 6
for p in (0.15, 0.17, 0.5):
    print("refus" if p > SEUIL else "accord", end=" ")`, reponse: "accord refus refus",
      explain: R`Le seuil de coût vaut 1/6 ≈ 0,167 : à 0,15 on accorde, au-dessus on refuse. predict() aurait utilisé 0,5 et accordé les deux premiers.` }
  ],
  "mlops-05": [
    { type: "ligne", consigne: "Ce test directionnel doit vérifier qu'un montant doublé n'est jamais jugé moins risqué. Quelle ligne corriger ?", code: R`import numpy as np

def proba(montant):
    return 0.05 + montant / 40000

montants = np.array([1000, 4000, 12000])
avant, apres = proba(montants), proba(montants * 2)
ok = bool((apres <= avant).all())
print("test directionnel :", "réussi" if ok else "échoué")`, ligne: 8, correction: R`ok = bool((apres >= avant - 1e-9).all())`, attendu: "test directionnel : réussi",
      explain: R`Le sens attendu : le risque ne baisse pas quand le montant augmente, donc après ≥ avant (avec une petite tolérance pour les arrondis). Le test inversé échoue sur un modèle correct.` },
    { type: "sortie", consigne: "Quelle part des décisions change ?", code: R`avant = [True, False, False, True, False, False, False, True, False, False]
apres = [True, True, False, True, False, False, False, False, False, False]
print(sum(a != b for a, b in zip(avant, apres)) / len(avant))`, reponse: "0.2",
      explain: R`Deux décisions sur dix changent (la 2e et la 8e) : 20 %. Un test d'invariance exige 0 pour une variable que la politique exclut.` }
  ],
  "mlops-06": [
    { type: "ligne", consigne: "La porte doit refuser un candidat qui coûte plus que la production plus la marge. Quelle ligne corriger ?", code: R`def regression(candidat, production, marge=0.03):
    return candidat < production + marge

for c in (0.52, 0.535, 0.60):
    print(c, "refusé" if regression(c, 0.51) else "accepté")`, ligne: 2, correction: R`    return candidat > production + marge`, attendu: "0.52 accepté\n0.535 accepté\n0.6 refusé",
      explain: R`Il y a régression quand le coût du candidat dépasse celui de la production de plus que la marge : candidat > production + marge.` },
    { type: "sortie", consigne: "Quel code de sortie la CI reçoit-elle ?", code: R`import sys

def porte(echecs):
    sys.exit(1 if echecs else 0)

try:
    porte(["régression : 0.620 > 0.540"])
except SystemExit as e:
    print("code de sortie :", e.code)`, reponse: "code de sortie : 1",
      explain: R`Un code de sortie non nul arrête le job de CI : c'est ainsi qu'une porte de qualité bloque la suite (tests, image, déploiement).` }
  ],
  "mlops-07": [
    { type: "sortie", consigne: "Que valent la moyenne et le p99 de ces latences ?", code: R`import numpy as np
lat = np.array([20.0] * 98 + [2000.0, 2000.0])
print(round(lat.mean(), 1), np.percentile(lat, 50), round(np.percentile(lat, 99), 1))`, reponse: "59.6 20.0 2000.0",
      explain: R`Deux requêtes sur cent à 2 s font passer la moyenne de 20 à 59,6 ms, une valeur qu'aucune requête n'a eue ; le p50 reste à 20 ms et le p99 montre la queue (2 000 ms).` },
    { type: "ligne", consigne: "Le journal ne doit pas contenir le dossier (données personnelles). Quelle ligne corriger ?", code: R`import json
dossier = {"montant": 2500, "duree_mois": 24, "nom": "Awa Diop"}
ligne = {"route": "/predire", "statut": 200, "latence_ms": 4.2}
ligne["dossier"] = dossier
print(sorted(ligne))`, ligne: 4, correction: R`ligne["version_modele"] = "logistique-d5fc0503"`, attendu: "['latence_ms', 'route', 'statut', 'version_modele']",
      explain: R`Le journal décrit la requête (route, statut, latence, version), pas la personne. Les entrées, si on doit les garder, vont dans un stockage protégé, avec une durée de conservation.` }
  ],
  "mlops-08": [
    { type: "ligne", consigne: "Les classes du PSI doivent être fixées sur la référence. Quelle ligne corriger ?", code: R`import numpy as np
ref = np.arange(100)
prod = np.arange(100) + 50
bornes = np.quantile(prod, [0.25, 0.5, 0.75])
a = np.bincount(np.searchsorted(bornes, ref, side="right"), minlength=4) / 100
b = np.bincount(np.searchsorted(bornes, prod, side="right"), minlength=4) / 100
print(b.tolist())`, ligne: 4, correction: R`bornes = np.quantile(ref, [0.25, 0.5, 0.75])`, attendu: "[0.0, 0.0, 0.25, 0.75]",
      explain: R`Avec des classes calculées sur la production, la production tombe toujours à 25 % par classe : elle se compare à elle-même et la dérive disparaît.` },
    { type: "sortie", consigne: "Quel est le niveau de ce PSI selon l'usage courant ?", code: R`for psi in (0.04, 0.18, 0.41):
    print("stable" if psi < 0.1 else ("à surveiller" if psi < 0.25 else "changement"), end=" ; ")`, reponse: "stable ; à surveiller ; changement ;",
      explain: R`Les seuils de 0,1 et 0,25 sont une convention répandue dans le crédit, pas une loi : on les ajuste au bruit de la taille de fenêtre.` }
  ],
  "mlops-09": [
    { type: "sortie", consigne: "Sur quels dossiers peut-on mesurer le taux de défaut ?", code: R`decisions = ["accord", "refus", "accord", "refus", "accord"]
defauts = [0, None, 1, None, 0]                 # None : jamais observé
observes = [d for d, dec in zip(defauts, decisions) if dec == "accord"]
print(len(observes), sum(observes) / len(observes))`, reponse: "3 0.3333333333333333",
      explain: R`Un dossier refusé n'a pas de crédit, donc pas de remboursement à observer : on mesure le défaut sur les seuls acceptés (biais de sélection).` },
    { type: "ligne", consigne: "L'écart n'est réel que si la prédiction sort de l'intervalle du taux observé. Quelle ligne corriger ?", code: R`predit, bas, haut = 0.08, 0.035, 0.098
ecart = predit != (bas + haut) / 2
print("écart" if ecart else "dans le bruit")`, ligne: 2, correction: R`ecart = not (bas <= predit <= haut)`, attendu: "dans le bruit",
      explain: R`Le taux observé n'est connu qu'à un intervalle près : un écart compte seulement si la prédiction sort de cet intervalle.` }
  ],
  "mlops-10": [
    { type: "sortie", consigne: "Combien d'alertes cette règle déclenche-t-elle ?", code: R`serie = [0.3, 0.1, 0.3, 0.3, 0.3, 0.3, 0.3]
suite, n = 0, 0
for x in serie:
    suite = suite + 1 if x > 0.25 else 0
    if suite == 3:
        n += 1
print(n)`, reponse: "1",
      explain: R`La suite atteint 3 une seule fois (au 5e jour) ; ensuite elle vaut 4, 5 : la condition « == 3 » ne se répète pas pour le même épisode.` },
    { type: "ligne", consigne: "La recalibration doit décaler le logit, pas la probabilité. Quelle ligne corriger ?", code: R`import math
p, decalage = 0.08, 1.0
q = p + decalage
print(round(q, 3))`, ligne: 3, correction: R`q = 1 / (1 + math.exp(-(math.log(p / (1 - p)) + decalage)))`, attendu: "0.191",
      explain: R`Ajouter 1 à une probabilité donne 1,08, ce qui n'a pas de sens ; on décale le logit puis on repasse par la sigmoïde : 0,08 devient 0,191.` }
  ],
  "mlops-11": [
    { type: "ligne", consigne: "La fiche doit afficher les chiffres du modèle entraîné, pas des valeurs écrites à la main. Quelle ligne corriger ?", code: R`metriques = {"cout_validation": 0.535, "cout_test": 0.485}
fiche = {"version": "logistique-d5fc0503"}
cout = 0.51
print(f"{fiche['version']} : coût de validation {cout:.3f}")`, ligne: 3, correction: R`cout = metriques["cout_validation"]`, attendu: "logistique-d5fc0503 : coût de validation 0.535",
      explain: R`Un chiffre recopié à la main décrit un ancien modèle dès le réentraînement suivant ; la fiche lit les métriques produites par l'entraînement.` },
    { type: "sortie", consigne: "Quels titres de section ce code trouve-t-il ?", code: R`texte = "# Fiche\n## Usage prévu\ntexte\n### Détail\n## Limites connues\n"
print([l[3:] for l in texte.splitlines() if l.startswith("## ")])`, reponse: "['Usage prévu', 'Limites connues']",
      explain: R`« ### Détail » commence par « ### », pas par « ## » suivi d'une espace : seules les sections de niveau 2 comptent.` }
  ],
  "mlops-12": [
    { type: "sortie", consigne: "Quel est le ratio d'impact, et franchit-il le repère de 0,8 ?", code: R`accord_groupe, accord_reference = 0.268, 0.418
ratio = accord_groupe / accord_reference
print(round(ratio, 2), ratio < 0.8)`, reponse: "0.64 True",
      explain: R`26,8 % / 41,8 % ≈ 0,64 : sous le repère des quatre cinquièmes, l'écart doit être expliqué et documenté.` },
    { type: "ligne", consigne: "L'égalité des chances compare l'accord des BONS clients (défaut = 0). Quelle ligne corriger ?", code: R`accord = [True, False, True, True, False, True]
defaut = [0, 0, 1, 0, 1, 0]
bons = [a for a, d in zip(accord, defaut) if d == 1]
print(round(sum(bons) / len(bons), 3))`, ligne: 3, correction: R`bons = [a for a, d in zip(accord, defaut) if d == 0]`, attendu: "0.75",
      explain: R`Les bons clients sont ceux qui ont remboursé (défaut = 0) : 3 accords sur 4.` }
  ],
  "mlops-13": [
    { type: "sortie", consigne: "À partir de quelle date les obligations « haut risque » s'appliquent-elles au scoring de crédit ?", code: R`dates = {"initiale": "2026-08-02", "après le règlement (UE) 2026/1744": "2027-12-02"}
print(dates["après le règlement (UE) 2026/1744"])`, reponse: "2027-12-02",
      explain: R`L'omnibus numérique, en vigueur depuis le 27 juillet 2026, a reporté les obligations de l'annexe III (dont le point 5 b, la solvabilité des personnes physiques) au 2 décembre 2027.` },
    { type: "ligne", consigne: "Le journal doit permettre de retrouver quel modèle a décidé. Quelle ligne corriger ?", code: R`import json
ligne = {"horodatage": "2026-12-22T10:00:00Z", "route": "/predire", "statut": 200}
ligne["latence_ms"] = 4.1
print(sorted(ligne))`, ligne: 3, correction: R`ligne["version_modele"] = "logistique-d5fc0503"`, attendu: "['horodatage', 'route', 'statut', 'version_modele']",
      explain: R`Sans la version du modèle, une réclamation ne peut pas être rattachée au modèle qui a pris la décision : c'est le cœur de l'exigence de journalisation.` }
  ]
};
