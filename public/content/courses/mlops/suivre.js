/* Cours MLOps — partie 1 « Suivre et versionner » : reproductibilité, suivi d'expériences, registre de modèles.
   Dans le navigateur, « mlflow » est miniflow (public/assets/py/miniflow.py, voir harness._prepare_mlflow) ; la CI
   rejoue le même code avec le vrai MLflow 3.19 (scripts/verifier_mlflow.mjs) et compare les sorties des défis. */
const PY = String.raw;

const MLFLOW = `<p><strong>Dans cette leçon</strong>, @@import mlflow@@ charge, dans ton navigateur, <strong>miniflow</strong> : le sous-ensemble de MLflow dont le cours a besoin, en Python pur, sans serveur ni base de données, et oublié à la fin de chaque exécution. La CI de Boucle exécute le même code avec le vrai MLflow 3.19 et vérifie qu'il affiche la même chose.</p>
<p><strong>Sur ta machine</strong> : @@pip install mlflow==3.19.0 scikit-learn pandas@@. Par défaut, MLflow 3 range tout dans @@mlflow.db@@ (SQLite) et @@mlruns/@@, dans le dossier courant ; @@mlflow ui --port 5000@@ ouvre l'interface sur http://localhost:5000. MLflow envoie des statistiques d'usage anonymes : @@MLFLOW_DISABLE_TELEMETRY=true@@ (ou @@DO_NOT_TRACK=true@@) les désactive.</p>`;

/* Le problème du fil rouge : German Credit, coût 5 pour un mauvais payeur accepté, 1 pour un bon client refusé. */
const CREDIT = PY`import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

df = pd.read_csv("data/german_credit.csv")
NUM = ["duree_mois", "montant", "taux_effort", "anciennete_residence", "nb_credits", "personnes_a_charge"]
CAT = ["statut_compte", "historique", "objet", "epargne", "anciennete_emploi", "autres_debiteurs", "patrimoine",
       "autres_credits", "logement", "emploi", "telephone"]
X_app, X_test, y_app, y_test = train_test_split(df[NUM + CAT], df["defaut"], test_size=0.2, stratify=df["defaut"],
                                                random_state=0)
SEUIL = 1 / (1 + 5)

def pipeline(C, poids):
    prep = ColumnTransformer([("num", StandardScaler(), NUM), ("cat", OneHotEncoder(handle_unknown="ignore"), CAT)])
    return Pipeline([("prep", prep), ("lr", LogisticRegression(C=C, class_weight=poids, max_iter=2000))])

def cout_moyen(y, p):
    refus = p > SEUIL
    return float((5 * ((~refus) & (y == 1)) + 1 * (refus & (y == 0))).mean())`;

export default [
  {
    id: "mlops-01", section: "Suivre et versionner", title: "Reproductibilité : graines, environnement, données", xp: 120,
    setup: `<p><strong>Dans cette leçon</strong>, tout s'exécute dans ton navigateur (NumPy, pandas, scikit-learn). Les commandes DVC, à lancer sur ta machine, ont été vérifiées avec DVC 3.67.1.</p>`,
    theory: PY`<p><strong>Intuition.</strong> Un résultat de machine learning qu'on ne sait pas reproduire ne vaut rien : impossible de savoir si un nouveau modèle est meilleur, de retrouver celui qui a produit une décision contestée, ou de le recalculer après une panne. Un résultat dépend de quatre choses, et il faut figer les quatre : le <strong>code</strong> (Git), les <strong>données</strong> (leur version exacte), l'<strong>environnement</strong> (Python et les versions des bibliothèques) et le <strong>hasard</strong> (les graines). Le MLOps commence là, bien avant le déploiement.</p>
<p><strong>Formalisation.</strong></p>
~~~text
résultat = f(code, données, environnement, hasard, paramètres)
code             un commit Git ; on refuse d'entraîner « pour de vrai » depuis un dossier modifié non commité
données          une empreinte du contenu (MD5 ou SHA-256) ; DVC range chaque fichier sous son empreinte, et Git ne
                 garde qu'un petit fichier pointeur (.dvc) : changer les données change le pointeur, donc le commit
environnement    versions exactes (requirements.txt épinglé, ou fichier de verrouillage : uv.lock, poetry.lock),
                 version de Python, image Docker pour figer aussi le système (partie 2)
hasard           random_state pour les découpages et les modèles, graines de NumPy et du framework ;
                 sur GPU, certaines opérations restent non déterministes même avec des graines
paramètres       tout ce qui varie entre deux essais, noté avec le résultat (leçon mlops-02)
~~~
<p>Le même modèle, évalué trois fois sans graine, puis deux fois avec :</p>
~~~py
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import StratifiedKFold, cross_val_score

df = pd.read_csv("data/german_credit.csv")
X, y = pd.get_dummies(df.drop(columns="defaut")), df["defaut"]
for essai in range(3):
    plis = StratifiedKFold(5, shuffle=True)                                  # découpage tiré au hasard à chaque fois
    auc = cross_val_score(RandomForestClassifier(n_estimators=50, max_depth=6), X, y, cv=plis, scoring="roc_auc")
    print(f"sans graine, essai {essai + 1} : AUC {auc.mean():.3f}")
for essai in range(2):
    plis = StratifiedKFold(5, shuffle=True, random_state=0)
    auc = cross_val_score(RandomForestClassifier(n_estimators=50, max_depth=6, random_state=0), X, y, cv=plis,
                          scoring="roc_auc")
    print(f"avec graines, essai {essai + 1} : AUC {auc.mean():.4f}")
~~~
<p>Sans graine, l'AUC change à chaque exécution (de 0,78 à 0,79 dans nos essais) : un « gain » de 0,005 entre deux versions peut n'être que ce bruit. Avec des graines, le résultat est identique au chiffre près. Les graines ne rendent pas le résultat plus vrai, seulement comparable : pour juger la variabilité, on répète avec plusieurs graines et on regarde l'écart-type.</p>
<p>Les trois autres ingrédients se notent dans une <strong>fiche d'exécution</strong>. L'empreinte MD5 du fichier de données est celle que calcule DVC, et la même sur toutes les machines :</p>
~~~py
import hashlib
import json
import platform
from importlib.metadata import version

def empreinte(chemin, algo="md5", morceau=1 << 20):
    h = hashlib.new(algo)
    with open(chemin, "rb") as f:
        while bloc := f.read(morceau):                      # par morceaux : un fichier de 10 Go ne tient pas en mémoire
            h.update(bloc)
    return h.hexdigest()

fiche = {
    "donnees": {"fichier": "german_credit.csv", "md5": empreinte("data/german_credit.csv")},
    "environnement": {"python": platform.python_version(),
                      **{b: version(b) for b in ("numpy", "pandas", "scikit-learn")}},
    "hasard": {"random_state": 0},
    "parametres": {"modele": "forêt aléatoire", "n_estimators": 50, "max_depth": 6},
}
print(json.dumps(fiche, indent=1, ensure_ascii=False))

with open("copie.csv", "w") as f:                            # une seule ligne supprimée suffit à changer l'empreinte
    f.writelines(open("data/german_credit.csv").readlines()[:-1])
print("copie modifiée :", empreinte("copie.csv") == fiche["donnees"]["md5"])
~~~
<p>Avec DVC, sur ta machine (sortie relevée avec DVC 3.67.1), le fichier pointeur contient exactement cette empreinte :</p>
~~~text
git init && dvc init
dvc add german_credit.csv                 # range le fichier dans le cache, crée german_credit.csv.dvc
git add german_credit.csv.dvc .gitignore && git commit -m "données : German Credit"
cat german_credit.csv.dvc
outs:
- md5: f1bdeda71f9a02e218b4da1bf12a8e39
  size: 200667
  hash: md5
  path: german_credit.csv
dvc remote add -d stockage s3://mon-bucket/dvc   # puis dvc push ; sur une autre machine : git clone, dvc pull
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Un @@requirements.txt@@ sans versions (@@scikit-learn@@ au lieu de @@scikit-learn==1.7.0@@) : dans six mois, la même commande installe d'autres versions, et le modèle sérialisé peut ne plus se charger.</li>
<li>Des données « à jour » relues à chaque entraînement depuis une base qui change : deux entraînements du même code ne voient pas les mêmes lignes. On fige un instantané et on note son empreinte.</li>
<li>Une graine fixée une fois en haut du script, puis un ordre d'appels qui change : les tirages changent aussi. On passe @@random_state@@ explicitement à chaque objet qui tire au hasard.</li>
<li>Croire qu'une graine identique garantit le même résultat sur une autre machine : versions de bibliothèques, nombre de cœurs ou GPU peuvent encore changer les derniers chiffres.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Que faut-il pour reproduire un entraînement six mois plus tard ?</summary><p>Le commit du code, la version exacte des données (empreinte, ou version DVC), l'environnement figé (versions épinglées, image Docker), les graines et les paramètres, tous notés avec le résultat. Sans l'un des quatre, on obtient un autre modèle.</p></details>
<details><summary>Pourquoi ne pas mettre les données dans Git ?</summary><p>Git garde toutes les versions de chaque fichier dans chaque clone : des fichiers de plusieurs Go rendent le dépôt inutilisable. DVC (ou Git LFS) met les données dans un stockage à part et ne versionne dans Git qu'un pointeur avec leur empreinte.</p></details>`,
    quiz: [
      { q: "Deux entraînements du même code donnent 0,786 et 0,792 d'AUC. Que conclure ?", options: ["Le second est meilleur", "Rien tant qu'on n'a pas fixé les graines, ou mesuré la variabilité sur plusieurs graines", "Le code est faux", "Les données ont changé"], answer: 1, explain: "Sans graine, le découpage et la forêt changent à chaque exécution : l'écart peut n'être que du hasard." },
      { q: "Que contient le fichier .dvc que DVC demande de commiter ?", options: ["Les données compressées", "L'empreinte (MD5), la taille et le chemin du fichier : un pointeur vers sa version dans le cache", "Le modèle entraîné", "Les identifiants du stockage"], answer: 1, explain: "Git versionne le pointeur ; les données elles-mêmes vont dans le cache et le stockage distant de DVC." },
      { q: "Pourquoi épingler scikit-learn==1.7.0 plutôt que scikit-learn ?", options: ["C'est plus rapide", "Pour que la même installation, plus tard, donne les mêmes versions : résultats et modèles sérialisés en dépendent", "Parce que pip l'exige", "Pour éviter les failles"], answer: 1, explain: "Une version non épinglée change toute seule avec le temps ; un modèle picklé peut ne plus se charger avec une autre version." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@differences(a, b)@@ : deux fiches d'exécution (des dictionnaires, éventuellement imbriqués) sont comparées clé par clé. Renvoie la liste triée des chemins (clés imbriquées jointes par un point, comme @@"environnement.numpy"@@) dont la valeur diffère, ou qui n'existent que dans l'une des deux fiches.</p>`,
      starter: "def differences(a, b):\n    return sorted(k for k in a if a.get(k) != b.get(k))\n",
      solution: PY`def differences(a, b):
    def aplatir(d, prefixe=""):
        plat = {}
        for k, v in d.items():
            chemin = f"{prefixe}{k}"
            if isinstance(v, dict):
                plat.update(aplatir(v, chemin + "."))
            else:
                plat[chemin] = v
        return plat
    pa, pb = aplatir(a), aplatir(b)
    return sorted(k for k in set(pa) | set(pb) if pa.get(k, object()) != pb.get(k, object()))`,
      tests: PY`a = {"donnees": {"md5": "f1bd"}, "environnement": {"numpy": "2.2.5", "pandas": "2.3.3"}, "hasard": {"random_state": 0}}
b = {"donnees": {"md5": "f1bd"}, "environnement": {"numpy": "2.3.0", "pandas": "2.3.3"}, "hasard": {"random_state": 0}}
print(differences(a, b))
c = {"donnees": {"md5": "9a0c"}, "environnement": {"numpy": "2.2.5"}, "hasard": {"random_state": 0, "torch": 1}}
print(differences(a, c))
print(differences(a, a), differences({"x": None}, {}))`,
      expected: "['environnement.numpy']\n['donnees.md5', 'environnement.pandas', 'hasard.torch']\n[] ['x']",
      hint: "Aplatis d'abord chaque fiche en {chemin: valeur} avec une fonction récursive, puis compare l'union des chemins. Une clé absente doit compter comme différente, même si l'autre valeur est None : compare avec un objet sentinelle."
    }
  },
  {
    id: "mlops-02", section: "Suivre et versionner", title: "Suivre ses expériences avec MLflow", xp: 130, setup: MLFLOW,
    theory: PY`<p><strong>Intuition.</strong> Une semaine de recherche de modèle produit des dizaines d'essais : quels paramètres, sur quelles données, avec quel résultat ? Les noter à la main dans un tableur, c'est en perdre la moitié. Un outil de suivi d'expériences (experiment tracking) enregistre chaque essai, un <strong>run</strong>, avec ses paramètres, ses métriques, ses étiquettes et ses fichiers, et permet ensuite de les chercher, de les trier et de les comparer. MLflow est le plus répandu des outils libres ; Weights & Biases et Neptune font la même chose en service.</p>
<p><strong>Formalisation.</strong></p>
~~~text
expérience      un ensemble de runs comparables (même problème, même jeu de test) : mlflow.set_experiment(nom)
run             un essai : with mlflow.start_run(run_name=…) as run:   (fermé, FINISHED ou FAILED, à la sortie)
  paramètres    log_param(s) : entrées de l'essai, enregistrées en texte, non modifiables une fois écrites
  métriques     log_metric(s) : résultats, avec un historique par pas (step) pour les courbes d'apprentissage
  étiquettes    set_tag(s) : contexte (empreinte des données, commit, auteur, raison de l'essai)
  artefacts     log_dict, log_text, log_artifact, log_model : fichiers attachés au run
recherche       mlflow.search_runs(filter_string="params.C = '0.1' and metrics.cout < 0.6",
                                   order_by=["metrics.cout ASC"]) → DataFrame pandas
                colonnes run_id, status, …, metrics.<nom>, params.<nom>, tags.<nom>
~~~
<p>Une petite recherche de modèle pour le fil rouge : régularisation et pondération des classes de la régression logistique, évaluées en validation croisée sur l'ensemble d'apprentissage seulement, par le coût moyen du jalon J1 et par l'AUC. Chaque combinaison devient un run :</p>
~~~py
import hashlib
import mlflow
from sklearn.metrics import roc_auc_score
${CREDIT}

mlflow.set_experiment("credit-scoring")
md5 = hashlib.md5(open("data/german_credit.csv", "rb").read()).hexdigest()
plis = StratifiedKFold(5, shuffle=True, random_state=0)
for C in (0.01, 0.1, 1.0):
    for poids in (None, "balanced"):
        with mlflow.start_run(run_name=f"logistique C={C} {poids or 'sans poids'}"):
            mlflow.log_params({"modele": "logistique", "C": C, "class_weight": poids, "seuil": round(SEUIL, 4)})
            mlflow.set_tags({"donnees.md5": md5, "validation": "5 plis stratifiés, random_state=0"})
            p = cross_val_predict(pipeline(C, poids), X_app, y_app, cv=plis, method="predict_proba")[:, 1]
            mlflow.log_metrics({"cout_moyen": cout_moyen(y_app.to_numpy(), p), "auc": roc_auc_score(y_app, p),
                                "taux_refus": float((p > SEUIL).mean())})

runs = mlflow.search_runs(order_by=["metrics.cout_moyen ASC"])
print(runs[["tags.mlflow.runName", "metrics.cout_moyen", "metrics.auc", "metrics.taux_refus"]].round(3).to_string(index=False))
meilleur = runs.iloc[0]
print("retenu :", meilleur["tags.mlflow.runName"], "| C =", repr(meilleur["params.C"]), "(un paramètre est enregistré en texte)")
print(len(mlflow.search_runs(filter_string="params.class_weight = 'balanced' and metrics.cout_moyen < 0.6")), "runs pondérés sous 0,6")
~~~
<p>Le classement se fait sur le coût, la métrique du métier, et pas sur l'AUC : les deux ne désignent pas forcément le même modèle. Le jeu de test, lui, n'a pas servi : il ne sera utilisé qu'une fois, pour le modèle retenu (leçon mlops-03). Les métriques peuvent aussi avoir un historique, pour suivre une courbe d'apprentissage, et MLflow refuse de modifier un paramètre déjà écrit : un run est un compte rendu, pas un brouillon.</p>
~~~py
import mlflow
from mlflow import MlflowClient
from mlflow.exceptions import MlflowException

mlflow.set_experiment("courbes")
with mlflow.start_run(run_name="descente") as run:
    for epoque in range(5):
        mlflow.log_metric("perte", round(1 / (epoque + 1), 3), step=epoque)
    mlflow.log_param("taux_apprentissage", 0.01)
    try:
        mlflow.log_param("taux_apprentissage", 0.1)
    except MlflowException as e:
        print("refusé :", e.message.split(".")[0])
historique = MlflowClient().get_metric_history(run.info.run_id, "perte")
print([(h.step, h.value) for h in historique])
print(mlflow.search_runs()[["tags.mlflow.runName", "status", "metrics.perte"]].to_string(index=False))
~~~
<p>Sur ta machine, l'interface web compare les runs, trace les métriques et montre les artefacts ; un serveur partagé sert toute l'équipe :</p>
~~~text
mlflow ui --port 5000                                         # lit mlflow.db et mlruns/ du dossier courant
mlflow server --backend-store-uri sqlite:///mlflow.db --host 0.0.0.0 --port 5000
export MLFLOW_TRACKING_URI=http://serveur-mlflow:5000          # ou mlflow.set_tracking_uri(...) dans le code
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Choisir le meilleur run sur le jeu de test : après trente essais, le « meilleur » a surtout de la chance sur ce test. On compare en validation croisée, et le test ne sert qu'une fois.</li>
<li>Oublier de noter ce qui ne change pas d'un essai à l'autre (empreinte des données, version du code) : le jour où ça change, on ne peut plus comparer.</li>
<li>Comparer des runs de deux expériences différentes (un autre découpage, une autre métrique) : une expérience regroupe des essais comparables entre eux.</li>
<li>Lire un paramètre comme un nombre : @@params.C@@ vaut @@"0.1"@@, une chaîne. Les filtres sur les paramètres comparent des chaînes (@@params.C = '0.1'@@).</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Que faut-il enregistrer pour chaque essai d'entraînement ?</summary><p>Les paramètres, les métriques de validation (celle du métier d'abord), les versions du code et des données, l'environnement, et les artefacts utiles (modèle, matrice de confusion, graphiques). L'objectif : pouvoir comparer, retrouver et refaire n'importe quel essai.</p></details>
<details><summary>Pourquoi MLflow refuse-t-il de modifier un paramètre déjà enregistré ?</summary><p>Un run décrit ce qui a été fait. Si on pouvait changer ses paramètres après coup, ses métriques ne correspondraient plus à ses entrées. Pour essayer une autre valeur, on fait un autre run.</p></details>`,
    quiz: [
      { q: "Comment MLflow enregistre-t-il un paramètre C = 0,1 ?", options: ["Comme un nombre flottant", "Comme la chaîne \"0.1\" : on filtre avec params.C = '0.1'", "Comme un entier", "Il ne l'enregistre pas"], answer: 1, explain: "Les paramètres sont du texte ; seules les métriques sont des nombres." },
      { q: "Sur quoi choisir le meilleur run d'une recherche de modèle ?", options: ["Sur le jeu de test", "Sur une métrique de validation (croisée), celle du métier ; le test ne sert qu'une fois, pour le modèle retenu", "Sur l'exactitude d'entraînement", "Sur la durée"], answer: 1, explain: "Choisir sur le test l'utilise comme validation : son score n'est plus une estimation honnête." },
      { q: "Que se passe-t-il si on appelle log_param deux fois avec la même clé et deux valeurs différentes dans un run ?", options: ["La seconde valeur remplace la première", "MLflow lève une erreur : un paramètre écrit ne se modifie pas", "Les deux valeurs sont gardées", "Rien"], answer: 1, explain: "« Changing param values is not allowed » : pour une autre valeur, un autre run." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@journaliser(nom, params, metriques, tags)@@ : crée un run nommé @@nom@@ dans l'expérience active, enregistre les paramètres, les métriques et les étiquettes (trois dictionnaires), le ferme, et renvoie son @@run_id@@. Les tests créent trois runs, puis les cherchent avec @@mlflow.search_runs@@, avec le même code dans le navigateur (miniflow) et avec le vrai MLflow.</p>`,
      starter: "import mlflow\n\ndef journaliser(nom, params, metriques, tags):\n    run = mlflow.start_run(run_name=nom)\n    mlflow.log_params(params)\n    return run.info.run_id\n",
      solution: PY`import mlflow

def journaliser(nom, params, metriques, tags):
    with mlflow.start_run(run_name=nom) as run:
        mlflow.log_params(params)
        mlflow.log_metrics(metriques)
        mlflow.set_tags(tags)
    return run.info.run_id`,
      tests: PY`import mlflow
mlflow.set_experiment("defi-mlops-02")
ids = [journaliser("a", {"C": 0.1}, {"cout": 0.62, "auc": 0.78}, {"auteur": "moi"}),
       journaliser("b", {"C": 1.0}, {"cout": 0.55, "auc": 0.79}, {"auteur": "moi"}),
       journaliser("c", {"C": 10}, {"cout": 0.71, "auc": 0.77}, {"auteur": "toi"})]
print(len(set(ids)), mlflow.active_run() is None)
r = mlflow.search_runs(order_by=["metrics.cout ASC"])
print(r[["tags.mlflow.runName", "params.C", "metrics.cout", "tags.auteur", "status"]].to_string(index=False))
print(len(mlflow.search_runs(filter_string="tags.auteur = 'moi' and metrics.auc > 0.785")))`,
      expected: "3 True\ntags.mlflow.runName params.C  metrics.cout tags.auteur   status\n                  b      1.0          0.55         moi FINISHED\n                  a      0.1          0.62         moi FINISHED\n                  c       10          0.71         toi FINISHED\n1",
      hint: "Le bloc with mlflow.start_run(run_name=nom) as run: ferme le run à la sortie (statut FINISHED). log_params, log_metrics et set_tags prennent chacun un dictionnaire ; run.info.run_id reste lisible après la fermeture."
    }
  },
  {
    id: "mlops-03", section: "Suivre et versionner", title: "Registre de modèles : versions, alias et retour arrière", xp: 130, setup: MLFLOW,
    theory: PY`<p><strong>Intuition.</strong> Le modèle qui tourne en production doit être une réponse à une question simple : « lequel est-ce, exactement ? ». Le <strong>registre de modèles</strong> donne un nom à un modèle (@@credit-scoring@@), numérote ses versions, relie chacune au run qui l'a produite (paramètres, données, métriques), et pose des <strong>alias</strong> : @@champion@@ pour celle qui sert, @@challenger@@ pour celle qu'on évalue. Le service charge @@models:/credit-scoring@champion@@ ; promouvoir un modèle ou revenir en arrière, c'est déplacer un alias, sans redéployer de code.</p>
<p><strong>Formalisation.</strong></p>
~~~text
enregistrer   info = mlflow.sklearn.log_model(modele, name="modele", input_example=…)  → info.model_uri = models:/m-…
              version = mlflow.register_model(info.model_uri, "credit-scoring")     → version 1, 2, 3…
alias         MlflowClient().set_registered_model_alias("credit-scoring", "champion", version)
              un alias désigne une seule version ; le poser ailleurs le déplace
charger       mlflow.pyfunc.load_model("models:/credit-scoring@champion")   (ou …/2 pour une version précise)
promotion     le challenger remplace le champion seulement s'il fait mieux, de façon significative, sur des
              données qu'aucun des deux n'a vues, et si les autres critères tiennent (latence, équité, taille)
retour        reposer @champion sur la version précédente : immédiat, et tracé
stades        Staging / Production : l'ancien mécanisme, déprécié depuis MLflow 2.9 au profit des alias
~~~
<p>Le fil rouge : la configuration retenue à la leçon mlops-02 devient la version 1 (champion) ; une version plus régularisée arrive comme challenger. On les compare sur le jeu de test, mis de côté depuis le début, en chargeant chacune par son alias, comme le ferait le service :</p>
~~~py
import mlflow
from mlflow import MlflowClient
${CREDIT}

mlflow.set_experiment("credit-scoring")
client, NOM = MlflowClient(), "credit-scoring"

def entrainer_et_enregistrer(C, poids, alias):
    with mlflow.start_run(run_name=f"{alias} C={C}"):
        modele = pipeline(C, poids).fit(X_app, y_app)
        mlflow.log_params({"C": C, "class_weight": poids})
        info = mlflow.sklearn.log_model(modele, name="modele", input_example=X_app.head(2))
    version = mlflow.register_model(info.model_uri, NOM).version
    client.set_registered_model_alias(NOM, alias, version)
    return version

v1 = entrainer_et_enregistrer(1.0, None, "champion")          # la configuration retenue à la leçon mlops-02
v2 = entrainer_et_enregistrer(0.1, None, "challenger")          # plus régularisée
print("versions :", v1, v2, "| champion :", client.get_model_version_by_alias(NOM, "champion").version)

def cout_sur_test(alias):
    modele = mlflow.sklearn.load_model(f"models:/{NOM}@{alias}")            # tel qu'enregistré, pas l'objet en mémoire
    return cout_moyen(y_test.to_numpy(), modele.predict_proba(X_test)[:, 1])

c_champion, c_challenger = cout_sur_test("champion"), cout_sur_test("challenger")
print(f"coût moyen sur le test : champion {c_champion:.3f}, challenger {c_challenger:.3f}")
if c_challenger < c_champion - 0.02:                                       # une marge : on ne promeut pas pour du bruit
    client.set_registered_model_alias(NOM, "champion", v2)
    print("challenger promu")
else:
    print("champion conservé")
print("le service charge la version", client.get_model_version_by_alias(NOM, "champion").version)

client.set_registered_model_alias(NOM, "champion", v2)                     # supposons une promotion, puis un incident…
client.set_registered_model_alias(NOM, "champion", v1)                     # … retour arrière : on redéplace l'alias
print("après retour arrière : version", client.get_model_version_by_alias(NOM, "champion").version,
      "| alias de la version 2 :", client.get_model_version(NOM, v2).aliases)
service = mlflow.pyfunc.load_model(f"models:/{NOM}@champion")
print("décisions du service sur 5 dossiers de test :", service.predict(X_test.head(5)).tolist())
~~~
<p>Le challenger, plus régularisé, fait moins bien sur le test (coût moyen 0,540 contre 0,510) : il reste challenger, comme le laissait prévoir la validation croisée de la leçon mlops-02 (0,521 contre 0,510). Sur 200 dossiers de test, un écart de quelques centièmes peut d'ailleurs n'être que du bruit (leçon llm-24), d'où la marge exigée avant toute promotion. Le service, lui, ne connaît que l'alias. Promouvoir et revenir en arrière ne demandent ni nouveau code ni nouveau déploiement, et chaque version reste reliée au run, donc aux paramètres et aux données, qui l'ont produite.</p>
<p><strong>Attention</strong> : @@predict@@ d'un modèle chargé par @@pyfunc@@ renvoie la classe prédite avec le seuil de 0,5 de scikit-learn, pas la décision au seuil de coût. Le seuil fait partie du modèle métier : on l'enregistre avec lui (un modèle pyfunc personnalisé, ou un paramètre noté dans le run), sinon le service ne décide pas comme on l'a validé. La partie 2 (l'API) en tient compte.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Servir « le dernier modèle entraîné » au lieu d'une version désignée : un entraînement raté part directement en production.</li>
<li>Comparer champion et challenger sur des données qui ont servi à choisir l'un des deux : la comparaison favorise celui qu'on a ajusté dessus.</li>
<li>Enregistrer le modèle sans ce qui l'entoure : seuil de décision, liste des variables attendues, version des bibliothèques. @@input_example@@ et la signature documentent les entrées ; le reste se note dans le run.</li>
<li>Suivre un tutoriel qui utilise les stades @@Staging@@ et @@Production@@ : ils sont dépréciés depuis MLflow 2.9 ; les alias les remplacent.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Comment déploies-tu un nouveau modèle sans risque, et comment reviens-tu en arrière ?</summary><p>Le nouveau modèle est enregistré comme une nouvelle version avec un alias challenger, évalué sur des données qu'aucun des deux modèles n'a vues (puis éventuellement en production sur une petite part du trafic). Il n'est promu, en déplaçant l'alias champion, que s'il fait mieux avec une marge. Le retour arrière consiste à remettre l'alias sur la version précédente, sans redéploiement.</p></details>
<details><summary>Que doit-on pouvoir retrouver à partir d'une version de modèle en production ?</summary><p>Le run qui l'a produite : paramètres, métriques de validation, empreinte des données, commit du code, environnement. C'est ce qui permet d'expliquer une décision, de reproduire le modèle ou de comprendre une régression.</p></details>`,
    quiz: [
      { q: "Le service charge models:/credit-scoring@champion. Comment passer en production la version 3 ?", options: ["Redéployer le service avec un nouveau code", "Déplacer l'alias champion sur la version 3 : le service chargera la version 3 à son prochain chargement", "Supprimer les versions 1 et 2", "Renommer le modèle"], answer: 1, explain: "L'alias est l'indirection : le code du service ne change pas." },
      { q: "Le challenger a un coût de 0,47 et le champion de 0,48 sur 200 dossiers. Faut-il promouvoir ?", options: ["Oui, il est meilleur", "Pas sur cette seule base : l'écart est dans le bruit d'un si petit test ; on exige une marge, ou plus de données", "Non, jamais", "Oui, si l'AUC est meilleure"], answer: 1, explain: "Sur 200 cas, quelques centièmes ne se distinguent pas du hasard." },
      { q: "Que renvoie predict d'un modèle de classification chargé avec mlflow.pyfunc ?", options: ["La décision au seuil de coût", "La classe prédite par scikit-learn, au seuil de 0,5 : le seuil métier doit être enregistré et appliqué à part", "Les probabilités", "Les contributions des variables"], answer: 1, explain: "Le seuil de 1/6 du fil rouge n'est pas dans le modèle scikit-learn : sans précaution, le service ne décide pas comme on l'a validé." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@promouvoir(client, nom, cout_champion, cout_challenger, marge)@@ : si le coût du challenger est inférieur à celui du champion d'au moins @@marge@@, déplace l'alias @@champion@@ sur la version qui porte l'alias @@challenger@@, retire l'alias @@challenger@@ (@@delete_registered_model_alias@@) et renvoie @@"promu"@@ ; sinon ne change rien et renvoie @@"conservé"@@. @@client@@ est un @@MlflowClient@@.</p>`,
      starter: "def promouvoir(client, nom, cout_champion, cout_challenger, marge):\n    if cout_challenger < cout_champion:\n        client.set_registered_model_alias(nom, \"champion\", 2)\n        return \"promu\"\n    return \"conservé\"\n",
      solution: PY`def promouvoir(client, nom, cout_champion, cout_challenger, marge):
    if cout_challenger <= cout_champion - marge:
        version = client.get_model_version_by_alias(nom, "challenger").version
        client.set_registered_model_alias(nom, "champion", version)
        client.delete_registered_model_alias(nom, "challenger")
        return "promu"
    return "conservé"`,
      tests: PY`import mlflow
import numpy as np
from mlflow import MlflowClient
from sklearn.linear_model import LogisticRegression
X = np.random.default_rng(0).normal(size=(40, 2))
y = (X[:, 0] > 0).astype(int)
client = MlflowClient()
for i, alias in enumerate(["ancien", "champion", "challenger"]):
    with mlflow.start_run():
        info = mlflow.sklearn.log_model(LogisticRegression(C=1 + i).fit(X, y), name="modele")
    client.set_registered_model_alias("defi", alias, mlflow.register_model(info.model_uri, "defi").version)
print(promouvoir(client, "defi", 0.50, 0.49, 0.02), client.get_model_version_by_alias("defi", "champion").version)
print(promouvoir(client, "defi", 0.50, 0.45, 0.02), client.get_model_version_by_alias("defi", "champion").version)
print(client.get_model_version("defi", 3).aliases, client.get_model_version("defi", 2).aliases)`,
      expected: "conservé 2\npromu 3\n['champion'] []",
      hint: "Lis la version du challenger avec get_model_version_by_alias(nom, \"challenger\").version, pose l'alias champion dessus, puis delete_registered_model_alias(nom, \"challenger\"). Le seuil : coût_challenger ≤ coût_champion − marge."
    }
  }
];
