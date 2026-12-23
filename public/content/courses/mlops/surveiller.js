/* Cours MLOps — partie 3 « Surveiller » : journaux et latence, dérive des données, dérive de concept, alertes et
   réentraînement. Le service surveillé est celui de exemples/service-credit (constantes de servir.js). Les données de
   production sont simulées à partir de German Credit, avec des graines : chaque chiffre cité vient de la sortie. */
import { ENTRAINER, APP } from "./servir.js";

const PY = String.raw;

const NAV = `<p><strong>Dans cette leçon</strong>, tout s'exécute dans ton navigateur (NumPy, pandas, SciPy, scikit-learn, FastAPI). Les données « de production » sont simulées à partir de German Credit, avec des graines fixées : les chiffres cités dans le texte sont ceux que tu obtiens.</p>`;

/* Six mois de production simulés pour le modèle du service : à partir du mois 4, le risque réel monte pour tout le
   monde (+0,9 sur le logit, une récession), sans que les dossiers changent. */
const PRODUCTION = PY`rng = np.random.default_rng(1)
dossiers = pd.read_csv(DONNEES).drop(columns="defaut")

def mois_de_production(m, n=500):
    X = dossiers.sample(n, replace=True, random_state=100 + m)         # nouveaux dossiers, mêmes distributions
    p = modele.predict_proba(X)[:, 1]
    choc = 0.9 if m >= 4 else 0.0                                       # le monde change au mois 4
    risque_reel = 1 / (1 + np.exp(-(np.log(p / (1 - p)) + choc)))
    defaut = (rng.random(n) < risque_reel).astype(int)                  # connu des mois plus tard, en vrai
    return X, p, defaut`;

export default [
  {
    id: "mlops-07", section: "Surveiller", title: "Journaux, latence et objectifs de service", xp: 130, setup: NAV,
    theory: PY`<p><strong>Intuition.</strong> Un modèle en production peut se dégrader de deux façons : comme <strong>service</strong> (il répond lentement, ou en erreur) et comme <strong>modèle</strong> (il répond vite, mais mal). La première se voit tout de suite, dans les journaux et les métriques du service ; la seconde demande d'autres signaux (leçons mlops-08 et mlops-09). On commence par la première : une ligne de journal structurée par requête, et des indicateurs qui disent si le service tient sa promesse.</p>
<p><strong>Formalisation.</strong></p>
~~~text
journal        une ligne JSON par requête : horodatage, route, statut, latence, version du modèle
               jamais le dossier (données personnelles) ; un identifiant de requête pour recouper si besoin
RED            pour chaque route : débit (Rate), erreurs (Errors), durée (Duration)
latence        par percentiles : p50 (la requête typique), p95, p99 (la queue, que les utilisateurs subissent)
               la moyenne cache la queue : 1 % de requêtes à 2 s la déplace à peine
SLO            objectif chiffré, mesuré sur une fenêtre : « 99 % des requêtes /predire en moins de 200 ms sur 30 jours »
budget         1 − objectif = la part de requêtes qui peut rater (ici 1 %) ; le consommer trop vite déclenche une alerte
erreurs        5xx : le service a échoué ; 4xx : l'appelant a envoyé une requête invalide (à suivre aussi : un client
               qui envoie soudain 30 % de 422 signale un changement de son côté)
~~~
<p>Le service de la partie 2 écrit déjà ce journal (le middleware @@Journal@@ de @@app.py@@). On l'interroge 400 fois, avec une requête invalide sur 20, en gardant les lignes du journal pour les analyser :</p>
~~~py
${ENTRAINER}

modele, FICHE, _ = entrainer()

${APP}

import logging
from fastapi.testclient import TestClient

lignes = []
class Memoire(logging.Handler):                        # en production, les lignes vont dans un outil de journaux
    def emit(self, record):
        lignes.append(record.getMessage())
journal.handlers = [Memoire()]

client = TestClient(app)
donnees = pd.read_csv(DONNEES)
for i in range(400):
    l = donnees.iloc[i]
    dossier = {c: int(l[c]) for c in FICHE["num"]} | {"montant": float(l["montant"]) if i % 20 else -1.0}
    dossier["categories"] = {c: str(l[c]) for c in FICHE["categories"]}
    client.post("/predire", json=dossier)

j = pd.DataFrame([json.loads(x) for x in lignes])
print(j.columns.tolist())
print(j.groupby("statut").size().to_dict())
ok = j[j.statut == 200].latence_ms
print(f"latence de /predire (ms) : p50 {ok.quantile(0.5):.1f}, p95 {ok.quantile(0.95):.1f}, p99 {ok.quantile(0.99):.1f}, max {ok.max():.1f}")
~~~
<p>380 réponses 200 et 20 refus 422, comme prévu. Les latences dépendent de ta machine : elles mesurent le vrai temps de traitement de chaque requête. Pour juger d'un objectif, il faut du volume et une fenêtre de temps. Voici une semaine simulée, 2 000 requêtes par jour, avec un incident le vendredi : 3 % des requêtes deviennent 15 fois plus lentes (un ramasse-miettes, un disque saturé, une base lente).</p>
~~~py
import numpy as np

rng = np.random.default_rng(0)
OBJECTIF_MS, CIBLE = 200, 0.99                       # SLO : 99 % des requêtes en moins de 200 ms
jours = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
rates = 0
for jour in jours:
    lat = rng.lognormal(mean=np.log(40), sigma=0.45, size=2000)       # ms
    if jour == "vendredi":
        lentes = rng.random(2000) < 0.03
        lat[lentes] *= 15
    hors_objectif = int((lat > OBJECTIF_MS).sum())
    rates += hors_objectif
    print(f"{jour:9} moyenne {lat.mean():5.1f}  p50 {np.percentile(lat, 50):5.1f}  p95 {np.percentile(lat, 95):5.1f}  "
          f"p99 {np.percentile(lat, 99):6.1f}  hors objectif {hors_objectif / 2000:.2%}")
budget = (1 - CIBLE) * 2000 * len(jours)
print(f"budget d'erreur de la semaine : {budget:.0f} requêtes, consommé : {rates} ({rates / budget:.0%})")
~~~
<p>Le vendredi, la moyenne passe d'environ 44 ms à 64 ms : rien d'alarmant à première vue. Le p50 ne bouge presque pas, mais le p99 passe d'environ 110 ms à 764 ms, et 3 % des requêtes du jour sortent de l'objectif, alors que le budget n'en tolère que 1 %. La semaine consomme 44 % de son budget, et tout en un seul jour : c'est ce rythme de consommation (burn rate) qui déclenche l'alerte, pas une moyenne. Le cours Observabilité montre comment le faire avec Prometheus et Grafana.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Suivre la latence moyenne : elle cache la queue de distribution, celle dont les utilisateurs se plaignent.</li>
<li>Journaliser le dossier ou la réponse complète « pour déboguer » : des données personnelles se retrouvent dans un outil de journaux, conservées des mois, lues par beaucoup de monde.</li>
<li>Des journaux en texte libre (« prediction ok for client 42 ») : impossibles à agréger. Une ligne JSON par événement, avec des champs fixes.</li>
<li>Oublier la version du modèle dans chaque ligne : après un déploiement, impossible de comparer l'ancienne et la nouvelle version.</li>
<li>Croire qu'un service rapide et sans erreur fait un bon modèle : les métriques de service ne disent rien de la qualité des décisions.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi suivre le p95 ou le p99 plutôt que la latence moyenne ?</summary><p>La moyenne est dominée par la masse des requêtes rapides ; un petit pourcentage de requêtes très lentes la déplace à peine, alors que ces requêtes sont celles que les utilisateurs remarquent. Les percentiles hauts mesurent la queue, et un SLO s'exprime naturellement ainsi (99 % sous 200 ms).</p></details>
<details><summary>Que mets-tu dans le journal d'un service de scoring ?</summary><p>Une ligne structurée par requête : horodatage, route, statut, latence, version du modèle, un identifiant de requête, éventuellement la décision et le score. Pas les données personnelles du dossier ; si on doit pouvoir rejouer une décision, on conserve les entrées dans un stockage dédié, protégé, avec une durée de conservation définie.</p></details>`,
    quiz: [
      { q: "Le vendredi, la moyenne passe de 44 à 64 ms et le p99 de 110 à 764 ms. Que conclure ?", options: ["Rien de grave : la moyenne reste basse", "Une petite part des requêtes est devenue très lente : la queue de distribution, que la moyenne cache", "Toutes les requêtes ont ralenti de 45 %", "Le modèle est moins bon"], answer: 1, explain: "Le p50 n'a presque pas bougé : seules 3 % des requêtes ont ralenti, mais fortement." },
      { q: "SLO de 99 % sous 200 ms sur 14 000 requêtes : quel est le budget d'erreur ?", options: ["14 requêtes", "140 requêtes", "1 400 requêtes", "200 requêtes"], answer: 1, explain: "1 − 0,99 = 1 % de 14 000 = 140 requêtes peuvent dépasser l'objectif." },
      { q: "Un client envoie soudain 30 % de requêtes refusées en 422. Que signale ce chiffre ?", options: ["Une panne du service", "Un changement côté appelant (nouveau format, nouvelle version de son application) : à suivre et à signaler", "Une attaque, forcément", "Rien"], answer: 1, explain: "Un 4xx n'est pas une panne du service, mais une hausse brutale révèle souvent un changement chez l'appelant." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@resume(lignes)@@ : @@lignes@@ est une liste de lignes de journal JSON (champs @@route@@, @@statut@@, @@latence_ms@@). Renvoie un dictionnaire : @@"requetes"@@ (nombre total), @@"erreurs_5xx"@@ (nombre de statuts ≥ 500), @@"taux_4xx"@@ (part des statuts de 400 à 499, arrondie à 3 décimales) et @@"p95_ms"@@ : le 95ᵉ percentile des latences des réponses 200, calculé avec @@np.percentile@@ et arrondi à 1 décimale.</p>`,
      starter: "import json\nimport numpy as np\n\ndef resume(lignes):\n    lat = [json.loads(l)[\"latence_ms\"] for l in lignes]\n    return {\"requetes\": len(lignes), \"p95_ms\": round(float(np.mean(lat)), 1)}\n",
      solution: PY`import json
import numpy as np

def resume(lignes):
    j = [json.loads(l) for l in lignes]
    n = len(j)
    ok = [x["latence_ms"] for x in j if x["statut"] == 200]
    return {"requetes": n,
            "erreurs_5xx": sum(x["statut"] >= 500 for x in j),
            "taux_4xx": round(sum(400 <= x["statut"] < 500 for x in j) / n, 3),
            "p95_ms": round(float(np.percentile(ok, 95)), 1)}`,
      tests: PY`import json
lignes = [json.dumps({"route": "/predire", "statut": 200, "latence_ms": float(10 + i)}) for i in range(19)]
lignes += [json.dumps({"route": "/predire", "statut": 422, "latence_ms": 0.4}),
           json.dumps({"route": "/predire", "statut": 500, "latence_ms": 3000.0}),
           json.dumps({"route": "/predire", "statut": 200, "latence_ms": 900.0})]
print(resume(lignes))
print(resume(lignes[:5]))`,
      expected: "{'requetes': 22, 'erreurs_5xx': 1, 'taux_4xx': 0.045, 'p95_ms': 71.6}\n{'requetes': 5, 'erreurs_5xx': 0, 'taux_4xx': 0.0, 'p95_ms': 13.8}",
      hint: "Décode chaque ligne avec json.loads, puis compte par statut. Le p95 ne porte que sur les réponses 200 : np.percentile(liste, 95)."
    }
  },
  {
    id: "mlops-08", section: "Surveiller", title: "Dérive des données : PSI et test de Kolmogorov-Smirnov", xp: 140, setup: NAV,
    theory: PY`<p><strong>Intuition.</strong> Le modèle a appris sur une population ; s'il reçoit une autre population, ses décisions ne valent plus ce qu'on a mesuré. La <strong>dérive des données</strong> (data drift, ou covariate shift) est un changement de la distribution des entrées : des montants plus élevés après une hausse des prix, un nouveau canal de vente qui amène d'autres clients. Elle a un avantage : elle se mesure <strong>tout de suite</strong>, sans attendre de savoir qui rembourse.</p>
<p><strong>Formalisation.</strong></p>
~~~text
référence      la distribution vue à l'entraînement (ici : les 800 dossiers d'apprentissage)
fenêtre        la production sur une période (ici : un mois de 300 dossiers)
PSI            indice de stabilité de la population (Population Stability Index), par variable :
               PSI = Σ (p_i − r_i) × ln(p_i / r_i) sur des classes fixées sur la référence (déciles)
               r_i, p_i : parts de la référence et de la production dans la classe i (un plancher évite ln 0)
               usage courant en crédit : < 0,1 stable ; 0,1 à 0,25 à surveiller ; > 0,25 changement important
               (une convention, pas une loi : le bruit d'une petite fenêtre peut à lui seul donner 0,03 à 0,05)
variable       même formule, avec une classe par catégorie
catégorielle
KS             test de Kolmogorov-Smirnov à deux échantillons : écart maximal entre les deux fonctions de
               répartition, et une p-valeur ; sur de gros volumes, tout écart devient « significatif »
~~~
<p>Trois mois de production simulés : octobre ressemble à la référence ; en novembre les montants montent de 10 % ; en décembre de 35 %, et une campagne de publicité amène 30 % de dossiers « voiture neuve » en plus :</p>
~~~py
import numpy as np
import pandas as pd
from scipy.stats import ks_2samp
from sklearn.model_selection import train_test_split

df = pd.read_csv("data/german_credit.csv")
reference = train_test_split(df, test_size=0.2, stratify=df["defaut"], random_state=0)[0]

def mois(n, hausse, part_voiture, graine):
    m = df.sample(n, replace=True, random_state=graine).copy()
    m["montant"] = (m["montant"] * hausse).round()
    campagne = np.random.default_rng(graine).random(n) < part_voiture
    m.loc[campagne, "objet"] = "voiture neuve"
    return m

production = {"octobre": mois(300, 1.00, 0.0, 1), "novembre": mois(300, 1.10, 0.0, 2), "décembre": mois(300, 1.35, 0.3, 3)}

def psi_numerique(r, p, classes=10):
    bornes = np.unique(np.quantile(r, np.linspace(0, 1, classes + 1))[1:-1])
    a = np.bincount(np.searchsorted(bornes, r, side="right"), minlength=len(bornes) + 1) / len(r)
    b = np.bincount(np.searchsorted(bornes, p, side="right"), minlength=len(bornes) + 1) / len(p)
    a, b = np.clip(a, 1e-4, None), np.clip(b, 1e-4, None)
    return float(((b - a) * np.log(b / a)).sum())

def psi_categoriel(r, p):
    cats = sorted(set(r) | set(p))
    a = np.clip(r.value_counts(normalize=True).reindex(cats, fill_value=0).to_numpy(), 1e-4, None)
    b = np.clip(p.value_counts(normalize=True).reindex(cats, fill_value=0).to_numpy(), 1e-4, None)
    return float(((b - a) * np.log(b / a)).sum())

def niveau(x):
    return "stable" if x < 0.1 else ("à surveiller" if x < 0.25 else "CHANGEMENT")

for nom, m in production.items():
    psi_m, psi_d, psi_o = psi_numerique(reference.montant, m.montant), psi_numerique(reference.duree_mois, m.duree_mois), psi_categoriel(reference.objet, m.objet)
    print(f"{nom:9} montant {psi_m:.3f} {niveau(psi_m):12} durée {psi_d:.3f} {niveau(psi_d):12} objet {psi_o:.3f} {niveau(psi_o):12} "
          f"KS montant p = {ks_2samp(reference.montant, m.montant).pvalue:.3f}")

grand = df.sample(20000, replace=True, random_state=9)
leger = grand.montant * 1.02                                   # +2 % seulement, sur 20 000 dossiers
print(f"+2 % sur 20 000 dossiers : PSI {psi_numerique(reference.montant, leger):.3f}, "
      f"KS p = {ks_2samp(grand.montant, leger).pvalue:.1e}")
~~~
<p>Octobre reste stable sur les trois variables (PSI de 0,03 à 0,05 : le bruit d'un échantillon de 300 dossiers). En novembre, la hausse de 10 % des montants passe inaperçue : PSI de 0,036, du même ordre que le bruit d'octobre, et test KS sans conclusion (p = 0,68) ; une petite dérive se confond avec le bruit d'un mois de 300 dossiers. En décembre, montant (0,41) et objet (0,27) dépassent 0,25 : la population servie n'est plus celle de l'entraînement. La durée, qui n'a pas changé, reste stable chaque mois. Sur 20 000 dossiers, une hausse de 2 % donne un PSI négligeable, mais une p-valeur KS minuscule : avec beaucoup de données, un test statistique détecte des écarts réels mais sans importance. On fixe donc les alertes sur une <strong>taille d'effet</strong> (PSI, distance), pas sur une p-valeur.</p>
<p>Une dérive des données n'est pas forcément une baisse de qualité : le modèle peut très bien classer des montants plus élevés. Elle dit seulement que les performances mesurées à l'entraînement ne sont plus garanties. Elle sert d'<strong>alerte précoce</strong>, avant que les défauts ne soient connus (leçon mlops-09). Les bibliothèques comme Evidently ou NannyML calculent ces indicateurs et leurs rapports ; le calcul de fond est celui-ci.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Recalculer les classes du PSI sur la production : elles doivent être fixées une fois, sur la référence, sinon chaque mois se compare à lui-même.</li>
<li>Alerter sur une p-valeur : avec des milliers de dossiers par jour, tout « dérive ».</li>
<li>Surveiller toutes les variables avec le même seuil : une dérive sur une variable qui pèse peu dans le modèle compte moins qu'une petite dérive sur la plus importante.</li>
<li>Oublier les valeurs manquantes et les catégories nouvelles : ce sont souvent les premiers signes d'un changement en amont (un formulaire modifié, une source cassée).</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Comment détectes-tu une dérive des données en production ?</summary><p>On garde une référence (les données d'entraînement), on compare chaque fenêtre de production variable par variable avec une taille d'effet (PSI, distance de Wasserstein, Jensen-Shannon) sur des classes fixées sur la référence, on suit aussi la distribution des scores du modèle, et on alerte au-delà d'un seuil, en tenant compte du bruit de la taille de fenêtre.</p></details>
<details><summary>Le PSI d'une variable dépasse 0,25. Faut-il réentraîner ?</summary><p>Pas automatiquement. On vérifie d'abord la cause (vrai changement de population, ou bug en amont), le poids de la variable dans le modèle, et si possible l'effet sur les performances dès que des étiquettes arrivent. Réentraîner sur des données cassées propagerait le bug.</p></details>`,
    quiz: [
      { q: "Le PSI d'une variable vaut 0,04 sur un mois de 300 dossiers. Que conclure ?", options: ["Une dérive importante", "Rien de notable : c'est de l'ordre du bruit d'un petit échantillon", "Le modèle est faux", "Il faut réentraîner"], answer: 1, explain: "Octobre, qui ne change rien, donne déjà 0,03 à 0,05 par simple tirage." },
      { q: "Sur 20 000 dossiers, une hausse de 2 % des montants donne une p-valeur KS minuscule. Pourquoi ne pas alerter là-dessus ?", options: ["Le test KS est faux", "Avec beaucoup de données, un test détecte des écarts réels mais sans importance : on alerte sur une taille d'effet", "La p-valeur est trop grande", "Il faut un test du χ²"], answer: 1, explain: "Significatif ne veut pas dire important." },
      { q: "Où fixe-t-on les classes (déciles) du PSI ?", options: ["Sur chaque mois de production", "Une fois, sur la référence", "Au hasard", "Sur le jeu de test"], answer: 1, explain: "Des classes recalculées sur la production compareraient chaque mois à lui-même." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@psi(reference, production, bornes)@@ : les classes sont définies par la liste triée @@bornes@@ (une valeur @@x@@ tombe dans la classe @@i@@, nombre de bornes ≤ x, comme @@np.searchsorted(bornes, x, side="right")@@, soit @@len(bornes) + 1@@ classes). Calcule les parts de chaque échantillon par classe, remplace les parts nulles par 0,0001, et renvoie Σ (p − r) × ln(p / r), arrondi à 4 décimales.</p>`,
      starter: "import numpy as np\n\ndef psi(reference, production, bornes):\n    r = np.histogram(reference, bins=10)[0]\n    p = np.histogram(production, bins=10)[0]\n    return float(np.sum(p - r))\n",
      solution: PY`import numpy as np

def psi(reference, production, bornes):
    k = len(bornes) + 1
    r = np.bincount(np.searchsorted(bornes, reference, side="right"), minlength=k) / len(reference)
    p = np.bincount(np.searchsorted(bornes, production, side="right"), minlength=k) / len(production)
    r, p = np.where(r == 0, 1e-4, r), np.where(p == 0, 1e-4, p)
    return round(float(((p - r) * np.log(p / r)).sum()), 4)`,
      tests: PY`import numpy as np
ref = np.array([1, 2, 3, 4, 5, 6, 7, 8])
print(psi(ref, ref, [2.5, 4.5, 6.5]))
print(psi(ref, np.array([1, 1, 2, 2, 3, 5, 7, 8]), [2.5, 4.5, 6.5]))
print(psi(ref, np.array([9, 9, 10, 12]), [2.5, 4.5, 6.5]))`,
      expected: "0.0\n0.3466\n6.9054",
      hint: "np.searchsorted(bornes, x, side=\"right\") donne la classe de chaque valeur ; np.bincount(…, minlength=k) / n les parts. Remplace les zéros avant le logarithme."
    }
  },
  {
    id: "mlops-09", section: "Surveiller", title: "Dérive de concept et étiquettes tardives", xp: 140, setup: NAV,
    theory: PY`<p><strong>Intuition.</strong> Parfois les dossiers ne changent pas, mais le monde, si : une récession fait défaillir des clients qui auraient remboursé un an plus tôt. La relation entre les entrées et le résultat a changé ; c'est la <strong>dérive de concept</strong> (concept drift). Aucun indicateur sur les entrées ne la voit, puisque les entrées sont les mêmes. Seule la comparaison entre ce que le modèle prédit et ce qui arrive la révèle, et en crédit ce qui arrive se sait <strong>tard</strong> : un défaut se constate des mois après l'octroi.</p>
<p><strong>Formalisation.</strong></p>
~~~text
dérive des données   P(X) change, P(y | X) reste           → se voit sur les entrées, tout de suite
dérive de concept    P(y | X) change, P(X) peut rester     → se voit seulement avec les étiquettes, en retard
étiquettes           en crédit, on n'observe le défaut que pour les dossiers ACCEPTÉS (biais de sélection) ;
                     et seulement après la période d'observation (souvent 12 mois)
calibration          par cohorte (le mois d'octroi) : probabilité moyenne prédite vs taux de défaut observé
                     chez les acceptés ; un intervalle de confiance (Wilson) dit si l'écart dépasse le bruit
indicateurs avancés  les retards de paiement à 30 ou 60 jours arrivent bien avant le défaut ; la distribution
                     des scores (et le taux de refus) se suit dès le premier jour
~~~
<p>Six mois de production simulés pour le modèle du service. À partir du mois 4, le risque réel monte pour tout le monde (une récession), sans que les dossiers changent :</p>
~~~py
${ENTRAINER}

modele, FICHE, _ = entrainer()
SEUIL = FICHE["seuil"]

${PRODUCTION}

def wilson(k, n, z=1.96):
    f = k / n
    centre = (f + z * z / (2 * n)) / (1 + z * z / n)
    demi = z * np.sqrt(f * (1 - f) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return centre - demi, centre + demi

_, p_ref, _ = mois_de_production(0)
bornes = np.quantile(p_ref, np.linspace(0, 1, 11))[1:-1]
def psi_scores(p):
    a = np.clip(np.bincount(np.searchsorted(bornes, p_ref, side="right"), minlength=10) / len(p_ref), 1e-4, None)
    b = np.clip(np.bincount(np.searchsorted(bornes, p, side="right"), minlength=10) / len(p), 1e-4, None)
    return float(((b - a) * np.log(b / a)).sum())

print("mois  refus  PSI scores | acceptés  prédit  observé  intervalle 95 %   écart")
for m in range(1, 7):
    X, p, defaut = mois_de_production(m)
    acc = p <= SEUIL
    bas, haut = wilson(defaut[acc].sum(), acc.sum())
    alerte = "ÉCART" if bas > p[acc].mean() else ""
    print(f"{m:4}  {1 - acc.mean():.2f}   {psi_scores(p):.3f}     | {acc.sum():8}  {p[acc].mean():.3f}   {defaut[acc].mean():.3f}   "
          f"[{bas:.3f} ; {haut:.3f}]  {alerte}")
~~~
<p>Le taux de refus et la distribution des scores ne bougent pas (PSI des scores de 0,02 à 0,05) : du point de vue des entrées, rien ne se passe. Chez les acceptés, le modèle prédit environ 8 % de défauts chaque mois. Les trois premiers mois, le taux observé (de 5 % à 7 %) reste dans le bruit ; à partir du mois 4, il passe à 16 %, 22 % puis 15 %, et l'intervalle de confiance ne contient plus la prédiction : le modèle sous-estime le risque. C'est le seul signal, et dans la réalité il arriverait avec un an de retard, sauf à suivre des indicateurs avancés comme les retards de paiement.</p>
<p>Ce tableau ne porte que sur les dossiers acceptés : on ne saura jamais si les refusés auraient remboursé. Comparer le modèle à un autre sur ces seules données favorise celui qui a pris les décisions (biais de sélection) ; certaines banques acceptent pour cette raison une petite part de dossiers au hasard, ou utilisent des méthodes d'inférence des refusés (reject inference).</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Conclure « pas de dérive » parce que les entrées sont stables : la dérive de concept ne s'y voit pas.</li>
<li>Comparer prédit et observé sans intervalle de confiance : sur 200 acceptés, un écart de 3 points peut n'être que du hasard.</li>
<li>Évaluer un mois récent dont les défauts ne sont pas encore connus : il paraît excellent, puisque personne n'a encore eu le temps de faire défaut.</li>
<li>Oublier que les étiquettes ne concernent que les acceptés : les décisions du modèle façonnent les données qui serviront à le juger et à le réentraîner.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Quelle différence entre dérive des données et dérive de concept ? Comment détecter la seconde ?</summary><p>La dérive des données change la distribution des entrées ; la dérive de concept change la relation entre entrées et résultat. La seconde ne se voit qu'en comparant les prédictions aux résultats réels : calibration par cohorte, coût réalisé, avec des intervalles de confiance ; et, en attendant les étiquettes, des indicateurs avancés.</p></details>
<details><summary>Les étiquettes arrivent avec 12 mois de retard. Comment surveilles-tu le modèle en attendant ?</summary><p>Avec des signaux immédiats (distribution des entrées et des scores, taux de refus, valeurs manquantes), des indicateurs avancés de la cible (retards de paiement à 30 ou 60 jours), et en suivant chaque cohorte d'octroi dès que ses premiers résultats arrivent.</p></details>`,
    quiz: [
      { q: "Les entrées et les scores sont stables, mais le taux de défaut observé chez les acceptés double. De quoi s'agit-il ?", options: ["D'une dérive des données", "D'une dérive de concept : la relation entre dossier et défaut a changé", "D'un bug du service", "De rien : c'est du bruit"], answer: 1, explain: "Les entrées ne bougent pas, le résultat si : c'est P(y | X) qui a changé." },
      { q: "Pourquoi le tableau ne porte-t-il que sur les dossiers acceptés ?", options: ["Par choix", "Parce qu'on n'observe le défaut que si le crédit a été accordé", "Parce que les refusés n'ont pas de score", "Pour aller plus vite"], answer: 1, explain: "Un dossier refusé n'a pas de crédit, donc pas de remboursement à observer : c'est le biais de sélection." },
      { q: "Sur 200 acceptés, le modèle prédit 8 % de défauts et on en observe 11 %. Que faire ?", options: ["Réentraîner tout de suite", "Regarder l'intervalle de confiance du taux observé : un écart de cette taille peut être du hasard", "Ignorer définitivement", "Changer de seuil"], answer: 1, explain: "C'est le rôle de l'intervalle de Wilson : distinguer un écart réel du bruit d'un petit échantillon." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@wilson(k, n, z=1.96)@@ : l'intervalle de confiance de Wilson d'une proportion (k succès sur n), renvoyé comme un tuple @@(bas, haut)@@ arrondi à 3 décimales. Avec f = k / n : centre = (f + z²/(2n)) / (1 + z²/n) et demi-largeur = z × √(f(1 − f)/n + z²/(4n²)) / (1 + z²/n).</p>`,
      starter: "import math\n\ndef wilson(k, n, z=1.96):\n    f = k / n\n    e = z * math.sqrt(f * (1 - f) / n)\n    return round(f - e, 3), round(f + e, 3)\n",
      solution: PY`import math

def wilson(k, n, z=1.96):
    f = k / n
    centre = (f + z * z / (2 * n)) / (1 + z * z / n)
    demi = z * math.sqrt(f * (1 - f) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return round(centre - demi, 3), round(centre + demi, 3)`,
      tests: PY`print(wilson(16, 200), wilson(42, 200))
print(wilson(0, 50), wilson(50, 50))
lo, hi = wilson(16, 200)
print(lo <= 0.08 <= hi, wilson(42, 200)[0] > 0.08)`,
      expected: "(0.05, 0.126) (0.159, 0.272)\n(0.0, 0.071) (0.929, 1.0)\nTrue True",
      hint: "Recopie les deux formules ; contrairement à l'intervalle « f ± z√(f(1 − f)/n) », celui de Wilson reste dans [0 ; 1] et n'est pas vide quand k vaut 0."
    }
  },
  {
    id: "mlops-10", section: "Surveiller", title: "Alertes et réentraînement", xp: 140, setup: NAV,
    theory: PY`<p><strong>Intuition.</strong> Mesurer ne suffit pas : il faut décider quand réveiller quelqu'un, et quoi faire ensuite. Une alerte qui sonne pour du bruit est vite ignorée, et l'alerte suivante, la vraie, avec elle. Une bonne règle d'alerte demande un écart <strong>net</strong> et <strong>durable</strong>, et dit quoi faire. Et réagir à une dérive n'est pas toujours réentraîner : parfois il suffit de <strong>recalibrer</strong>, parfois il faut d'abord réparer une source de données.</p>
~~~schema
cycle-mlops
~~~
<p><strong>Formalisation.</strong></p>
~~~text
règle d'alerte   seuil + persistance : « PSI > 0,25 trois jours de suite », « écart de calibration hors
                 intervalle deux cohortes de suite » ; puis une période de repos (pas de nouvelle alerte pour
                 le même épisode) ; chaque alerte renvoie vers une procédure (runbook)
sévérité         page (réveiller quelqu'un : le service est en panne) / ticket (à traiter dans la journée :
                 dérive, calibration) ; la plupart des alertes de modèle sont des tickets
réactions        bug en amont → réparer la source, ne surtout pas réentraîner dessus
                 dérive de concept simple (le risque monte pour tous) → recalibrer : décaler le logit
                 relation qui change en profondeur → réentraîner sur des données récentes
                 dans tous les cas : passer par la même CI (porte de qualité, tests : leçon mlops-06)
réentraînement   planifié (tous les mois) ou déclenché (par une alerte) ; le premier est simple et prévisible,
                 le second réagit plus vite mais demande des alertes fiables
~~~
<p>D'abord la règle d'alerte, sur 20 jours de PSI d'une variable : un pic isolé le jour 4 (un lot de données incomplet), puis une vraie dérive à partir du jour 11 :</p>
~~~py
def alertes(serie, seuil, consecutifs, repos):
    """Indices des jours où l'alerte se déclenche : seuil dépassé « consecutifs » jours de suite, puis silence
    pendant « repos » jours pour le même épisode."""
    declenchees, suite, silence_jusqu = [], 0, -1
    for i, x in enumerate(serie):
        suite = suite + 1 if x > seuil else 0
        if suite >= consecutifs and i > silence_jusqu:
            declenchees.append(i)
            silence_jusqu = i + repos
    return declenchees

psi = [0.03, 0.04, 0.02, 0.41, 0.03, 0.05, 0.04, 0.03, 0.06, 0.04,
       0.12, 0.27, 0.31, 0.35, 0.38, 0.36, 0.40, 0.39, 0.42, 0.41]
print("alerte naïve (un jour suffit) :", [i + 1 for i, x in enumerate(psi) if x > 0.25])
print("seuil 0,25, 3 jours de suite, 7 jours de repos :", [i + 1 for i in alertes(psi, 0.25, 3, 7)])
~~~
<p>La règle naïve sonne dix fois, dont une pour rien (le jour 4) ; la règle avec persistance et repos sonne une seule fois, au jour 14 : la période de repos couvre la suite de l'épisode (jusqu'au jour 21), et le pic isolé ne déclenche rien. Le prix : trois jours de délai. Pour une panne du service, on veut l'inverse (alerter vite) : la règle dépend du coût d'un retard.</p>
<p>Ensuite la réaction. Sur la production simulée de la leçon mlops-09, l'alerte de calibration se déclenche au mois 5 (deux cohortes de suite hors intervalle). Le risque a monté pour tout le monde : on estime le décalage du logit sur les acceptés des mois 4 à 6, on recalibre, et on compare les deux modèles sur un mois 7 qu'aucun n'a vu :</p>
~~~py
${ENTRAINER}
from scipy.optimize import brentq

modele, FICHE, _ = entrainer()
SEUIL = FICHE["seuil"]

${PRODUCTION}

prod = {m: mois_de_production(m) for m in range(1, 8)}
P = np.concatenate([prod[m][1][prod[m][1] <= SEUIL] for m in (4, 5, 6)])      # acceptés, mois 4 à 6
Y = np.concatenate([prod[m][2][prod[m][1] <= SEUIL] for m in (4, 5, 6)])
logit = np.log(P / (1 - P))
decalage = brentq(lambda d: (1 / (1 + np.exp(-(logit + d)))).mean() - Y.mean(), -5, 5)
print(f"{len(P)} acceptés : défaut prédit {P.mean():.3f}, observé {Y.mean():.3f} → décalage du logit {decalage:+.2f}")

def recalibre(p):
    return 1 / (1 + np.exp(-(np.log(p / (1 - p)) + decalage)))

X7, p7, y7 = prod[7]
for nom, p in (("modèle actuel", p7), ("modèle recalibré", recalibre(p7))):
    print(f"mois 7, {nom:16} : coût moyen {cout_moyen(y7, p):.3f}, refus {(p > SEUIL).mean():.0%}")
~~~
<p>Le décalage estimé (+1,01) est proche du vrai choc simulé (+0,9). Sur le mois 7, le modèle recalibré coûte 0,496 par dossier contre 0,604 : il refuse beaucoup plus (81 % des dossiers au lieu de 58 %), parce que le risque a vraiment monté. Cette dernière ligne est une décision commerciale autant que statistique : refuser 81 % des demandes change l'activité, et la direction des risques doit la valider. Techniquement, le modèle recalibré repasse par la même chaîne que tout candidat : porte de qualité, tests, image, déploiement progressif.</p>
<p>La recalibration a suffi parce que le choc simulé touche tout le monde de la même façon. Si le risque montait seulement pour certains profils (les longues durées, un secteur d'emploi), il faudrait réentraîner sur des données récentes ; et ces données ne contiendraient que des acceptés (leçon mlops-09).</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Des alertes sans persistance ni repos : trop d'alertes, puis plus personne ne les lit (fatigue d'alerte).</li>
<li>Une alerte sans procédure : la personne réveillée ne sait pas quoi regarder ni quoi décider.</li>
<li>Réentraîner automatiquement à chaque alerte : si la cause est une source de données cassée, on apprend le bug.</li>
<li>Déployer un modèle réentraîné sans la porte de qualité ni comparaison sur des données qu'il n'a pas vues.</li>
<li>Juger la réaction sur les mois qui ont servi à l'estimer : la comparaison se fait sur une période suivante.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Comment évites-tu la fatigue d'alerte sur la surveillance d'un modèle ?</summary><p>Des seuils fondés sur la taille d'effet et le bruit mesuré, une persistance (plusieurs fenêtres de suite), une période de repos par épisode, peu d'alertes « page » (réservées aux pannes du service) et un runbook pour chacune ; on revoit régulièrement les alertes qui n'ont mené à rien.</p></details>
<details><summary>Réentraînement planifié ou déclenché par une alerte ?</summary><p>Planifié : simple, prévisible, facile à auditer, mais il peut réagir tard ou réentraîner pour rien. Déclenché : réagit vite, mais dépend de la qualité des alertes. Souvent les deux : un réentraînement régulier, et une procédure déclenchée pour les dérives fortes, avec dans les deux cas la même porte de qualité.</p></details>`,
    quiz: [
      { q: "Le PSI dépasse 0,25 un seul jour, puis redevient normal. Que fait la règle « 3 jours de suite » ?", options: ["Elle alerte", "Rien : un pic isolé ne suffit pas", "Elle réentraîne le modèle", "Elle coupe le service"], answer: 1, explain: "La persistance filtre les pics isolés, au prix de quelques jours de délai." },
      { q: "Une alerte de dérive vient d'une source de données cassée (un champ toujours vide). Que faire ?", options: ["Réentraîner sur les nouvelles données", "Réparer la source ; réentraîner apprendrait le bug", "Recalibrer", "Ignorer"], answer: 1, explain: "La cause d'abord : réentraîner sur des données cassées propage l'erreur dans le modèle." },
      { q: "Pourquoi comparer les modèles sur le mois 7 plutôt que sur les mois 4 à 6 ?", options: ["Parce que le mois 7 est plus grand", "Parce que les mois 4 à 6 ont servi à estimer la recalibration : il faut une période que le modèle recalibré n'a pas vue", "Par habitude", "Parce que le mois 7 a plus de défauts"], answer: 1, explain: "Évaluer sur les données qui ont servi à ajuster favorise l'ajustement." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@premier_episode(serie, seuil, consecutifs)@@ : le numéro de jour (à partir de 1) où une alerte se déclenche pour la première fois, c'est-à-dire le premier jour qui termine une suite de @@consecutifs@@ valeurs strictement supérieures à @@seuil@@ ; @@None@@ s'il n'y en a pas.</p>`,
      starter: "def premier_episode(serie, seuil, consecutifs):\n    for i, x in enumerate(serie):\n        if x > seuil:\n            return i + 1\n    return None\n",
      solution: PY`def premier_episode(serie, seuil, consecutifs):
    suite = 0
    for i, x in enumerate(serie):
        suite = suite + 1 if x > seuil else 0
        if suite == consecutifs:
            return i + 1
    return None`,
      tests: PY`psi = [0.03, 0.41, 0.03, 0.12, 0.27, 0.31, 0.35, 0.38]
print(premier_episode(psi, 0.25, 3), premier_episode(psi, 0.25, 1), premier_episode(psi, 0.25, 5))
print(premier_episode([0.3, 0.3, 0.1, 0.3, 0.3], 0.25, 2), premier_episode([0.25, 0.25, 0.25], 0.25, 2))`,
      expected: "7 2 None\n2 None",
      hint: "Compte la longueur de la suite en cours (remise à zéro dès qu'une valeur ne dépasse pas le seuil) et renvoie le jour où elle atteint « consecutifs ». « Strictement supérieure » : 0,25 ne compte pas pour un seuil de 0,25."
    }
  }
];
