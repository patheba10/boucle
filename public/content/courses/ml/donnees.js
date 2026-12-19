/* Cours Machine Learning — section Préparer les données : nettoyage et valeurs aberrantes, encodage des catégories,
   mise à l'échelle et création de variables, sélection de variables, classes déséquilibrées. Les leçons sk-04
   (Pipeline) et sk-07 (fuite de données) complètent la section. Données : data/prets.csv (fictives). */
const R = String.raw;

export default [
  {
    id: "mc-03", section: "Préparer les données", title: "Nettoyer : doublons, valeurs manquantes et aberrantes", xp: 100,
    theory: R`<p><strong>Intuition.</strong> Un modèle apprend ce qu'on lui montre, erreurs comprises. Avant de modéliser, on vérifie trois choses : les lignes en double, les valeurs manquantes et les valeurs aberrantes (outliers). La règle d'or : <em>comprendre pourquoi</em> une valeur manque ou détonne avant de décider quoi en faire, parce que la cause change le traitement.</p>
<p><strong>Les valeurs manquantes, en trois catégories</strong> :</p>
<table><tr><th>Mécanisme</th><th>Définition</th><th>Exemple</th><th>Conséquence</th></tr>
<tr><td>MCAR (missing completely at random)</td><td>le manque ne dépend de rien</td><td>un formulaire perdu au hasard</td><td>supprimer ou imputer ne biaise pas, on perd seulement des données</td></tr>
<tr><td>MAR (missing at random)</td><td>il dépend d'autres variables observées</td><td>le revenu manque plus souvent chez les personnes hébergées</td><td>imputer en tenant compte de ces variables ; supprimer biaise l'échantillon</td></tr>
<tr><td>MNAR (missing not at random)</td><td>il dépend de la valeur manquante elle-même</td><td>les revenus très bas ne sont pas déclarés</td><td>le manque est une information : on ajoute un indicateur « manquant »</td></tr></table>
~~~py
import pandas as pd

df = pd.read_csv("data/prets.csv")
print(df.shape, df.duplicated().sum())                       # lignes strictement identiques
print(df.isna().sum()[lambda s: s > 0].to_dict())
print(df.groupby("logement")["revenu_annuel"].apply(lambda s: s.isna().mean()).round(3).to_dict())

r = df["revenu_annuel"]
q1, q3 = r.quantile([0.25, 0.75])
seuil_haut = q3 + 1.5 * (q3 - q1)                            # règle de Tukey (IQR)
print(round(seuil_haut), (r > seuil_haut).sum(), (r > 1_000_000).sum())
print(df.loc[r > 1_000_000, "revenu_annuel"].head(3).tolist())   # 10 millions par an pour un prêt auto ?
print(df["age"].describe()[["min", "max"]].tolist())
~~~
<p>Le revenu manque 3 à 4 fois plus souvent chez les personnes hébergées : c'est du MAR, et supprimer ces lignes retirerait surtout un groupe à risque. La règle de Tukey signale 62 revenus élevés, mais la plupart sont plausibles (un revenu suit une loi à queue longue) : seules 6 valeurs dépassent un million, des revenus saisis en cents. Et un âge de 199 ans est une faute de frappe.</p>
<p><strong>Que faire de chaque problème</strong> :</p>
<ul><li><strong>Doublons</strong> : @@df.drop_duplicates()@@ ; vérifier aussi les doublons d'identifiant (@@subset="pret_id"@@), qui révèlent des saisies multiples.</li>
<li><strong>Manquants</strong> : supprimer la colonne si elle est presque vide ; sinon imputer (médiane pour un nombre, valeur la plus fréquente pour une catégorie, @@KNNImputer@@ ou @@IterativeImputer@@ pour s'appuyer sur les autres variables), et ajouter un indicateur de manque (@@SimpleImputer(add_indicator=True)@@) quand le manque peut être informatif.</li>
<li><strong>Erreurs de saisie</strong> : les corriger quand la cause est sûre (des cents), sinon les remplacer par une valeur manquante, puis imputer.</li>
<li><strong>Vraies valeurs extrêmes</strong> : les garder, mais choisir des outils robustes : médiane, @@RobustScaler@@, transformation logarithmique, écrêtage (clipping, winsorisation) aux quantiles 1 % et 99 %, ou des arbres, insensibles à l'échelle.</li></ul>
<table><tr><th>Détection</th><th>Règle</th><th>Avantage</th><th>Limite</th></tr>
<tr><td>Z-score</td><td>|x − moyenne| / écart-type &gt; 3</td><td>simple</td><td>la moyenne et l'écart-type sont eux-mêmes tirés par les valeurs extrêmes</td></tr>
<tr><td>IQR (Tukey)</td><td>x &gt; Q3 + 1,5 IQR ou x &lt; Q1 − 1,5 IQR</td><td>robuste, sans hypothèse de loi</td><td>signale beaucoup de valeurs sur une loi à queue longue</td></tr>
<tr><td>Règle métier</td><td>âge entre 18 et 100, revenu &lt; 1 M$</td><td>la plus fiable</td><td>demande de connaître le domaine</td></tr>
<tr><td>Isolation Forest</td><td>modèle d'anomalies multivariées</td><td>repère des combinaisons rares</td><td>à régler (section Non supervisé)</td></tr></table>
<p><strong>Pièges courants.</strong></p>
<ul><li>Imputer (ou calculer les seuils d'écrêtage) sur <em>toutes</em> les données avant de séparer entraînement et test : la médiane contient de l'information du test. On met l'imputation dans le Pipeline (sk-04), apprise sur l'entraînement seulement.</li>
<li>Supprimer toutes les lignes incomplètes (@@dropna()@@) : sur 15 colonnes avec chacune 5 % de manques, on peut perdre la moitié des données, et pas au hasard.</li>
<li>Supprimer les valeurs extrêmes « parce que la règle de Tukey le dit » : ce sont parfois les cas les plus importants (les plus gros prêts, les fraudes).</li>
<li>Garder une colonne qui n'existe qu'après l'événement prédit (@@date_recouvrement@@) : c'est une fuite (sk-07), pas un nettoyage.</li></ul>`,
    quiz: [
      { q: "Le revenu manque surtout chez les clients qui gagnent peu et préfèrent ne pas le dire. C'est…", options: ["MCAR", "MAR", "MNAR", "Une erreur de saisie"], answer: 2, explain: "Le manque dépend de la valeur cachée elle-même : MNAR. L'indicateur de manque devient une variable utile." },
      { q: "Pourquoi l'imputation par la médiane doit-elle être apprise sur l'entraînement seulement ?", options: ["Pour aller plus vite", "Sinon la médiane utilise des valeurs du jeu de test : une fuite qui rend l'évaluation optimiste", "La médiane du test est toujours fausse", "scikit-learn l'exige"], answer: 1, explain: "Toute statistique calculée sur les données doit l'être sur l'entraînement : c'est le rôle du Pipeline." },
      { q: "La règle de Tukey signale 62 revenus élevés sur 2 000. Que faire ?", options: ["Les supprimer tous", "Examiner : la plupart sont plausibles (queue longue) ; corriger les vraies erreurs, utiliser des méthodes robustes pour le reste", "Les remplacer par la moyenne", "Ignorer la colonne revenu"], answer: 1, explain: "Une règle statistique signale, elle ne décide pas. Ici seules 6 valeurs sont des erreurs de saisie (des cents)." }
    ],
    challenge: {
      prompt: R`<p>Écris @@nettoyer(df)@@ qui renvoie une <strong>copie</strong> nettoyée du jeu de prêts :</p><ol><li>supprime les lignes en double ;</li><li>remplace par une valeur manquante (@@np.nan@@) tout âge hors de @@[18, 100]@@ ;</li><li>divise par 100 les revenus supérieurs à 1 000 000 (saisis en cents) ;</li><li>ajoute la colonne @@revenu_manquant@@ (1 si le revenu manque, sinon 0, en entier) ;</li><li>supprime la colonne @@date_recouvrement@@, qui fuit.</li></ol><p>N'impute rien : ce sera le rôle du Pipeline.</p>`,
      starter: R`import numpy as np
import pandas as pd

def nettoyer(df):
    return df.dropna()
`,
      solution: R`import numpy as np
import pandas as pd

def nettoyer(df):
    d = df.drop_duplicates().copy()
    d["age"] = d["age"].where(d["age"].between(18, 100), np.nan)
    trop = d["revenu_annuel"] > 1_000_000
    d.loc[trop, "revenu_annuel"] = d.loc[trop, "revenu_annuel"] / 100
    d["revenu_manquant"] = d["revenu_annuel"].isna().astype(int)
    return d.drop(columns=["date_recouvrement"])
`,
      tests: R`brut = pd.read_csv("data/prets.csv")
d = nettoyer(brut)
print(len(brut), len(d), "date_recouvrement" in d.columns, d["age"].isna().sum(), d["age"].max())
print(int(d["revenu_annuel"].max()), int(d["revenu_manquant"].sum()), d["revenu_manquant"].dtype.kind)
print(len(brut.columns), brut["age"].max())`,
      expected: "2006 2000 False 4 75.0\n203300 137 i\n15 199",
      hint: "drop_duplicates() puis .copy() ; Series.where(condition, np.nan) garde les valeurs où la condition est vraie ; .isna().astype(int) pour l'indicateur ; drop(columns=[…]) pour la colonne qui fuit."
    }
  },
  {
    id: "mc-04", section: "Préparer les données", title: "Encoder les catégories : one-hot, ordinal, target encoding", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Un modèle ne calcule qu'avec des nombres. Transformer « locataire, propriétaire, hébergé » en nombres semble anodin, mais le choix de l'encodage dit au modèle des choses vraies ou fausses : un ordre, des distances, ou un lien avec la cible.</p>
<table><tr><th>Encodage</th><th>Principe</th><th>Quand l'utiliser</th><th>Piège</th></tr>
<tr><td>One-hot</td><td>une colonne 0/1 par catégorie</td><td>catégories sans ordre, peu nombreuses ; modèles linéaires, réseaux</td><td>explose avec des centaines de catégories ; catégorie inconnue en production</td></tr>
<tr><td>Ordinal</td><td>un entier par catégorie, dans un ordre choisi</td><td>catégories ordonnées (S &lt; M &lt; L, niveau d'études) ; arbres, même sans ordre réel</td><td>pour un modèle linéaire, invente des distances (« hébergé = 2 × locataire »)</td></tr>
<tr><td>Target encoding (encodage par la cible)</td><td>remplacer la catégorie par la moyenne de la cible dans cette catégorie, lissée</td><td>forte cardinalité (code postal, marchand, modèle de voiture)</td><td>fuite si la moyenne inclut la ligne elle-même : il faut un ajustement croisé</td></tr></table>
<p><strong>Formalisation du target encoding lissé.</strong> Une catégorie vue 3 fois avec 2 défauts aurait une moyenne de 0,67 : pur bruit. On la tire vers la moyenne globale, d'autant plus fort qu'elle est rare :</p>
~~~text
encodage(c) = (n_c · moyenne_c + m · moyenne_globale) / (n_c + m)
n_c : nombre de lignes de la catégorie     m : force du lissage (le poids de l'a priori, cf. ma-07)
~~~
~~~py
import numpy as np
import pandas as pd
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, TargetEncoder

df = pd.read_csv("data/prets.csv").drop_duplicates()
print(df["code_postal"].nunique(), df["code_postal"].value_counts().tail(3).to_dict())

oh = OneHotEncoder(handle_unknown="ignore", min_frequency=20, sparse_output=False)
oh.fit(df[["code_postal"]])
print(oh.transform(df[["code_postal"]]).shape)              # les codes rares regroupés dans une colonne « infrequent »
print(oh.transform(pd.DataFrame({"code_postal": ["Z9Z"]})).sum())   # inconnu en production : toutes les colonnes à 0

taille = OrdinalEncoder(categories=[["S", "M", "L", "XL"]])  # un ordre réel, donné explicitement
print(taille.fit_transform(pd.DataFrame({"t": ["M", "XL", "S"]})).ravel())

te = TargetEncoder(target_type="binary", random_state=0)
code_enc = te.fit_transform(df[["code_postal"]], df["defaut"])   # ajustement croisé : sans fuite
print(code_enc.shape, round(float(df["defaut"].mean()), 3), round(float(code_enc.min()), 3), round(float(code_enc.max()), 3))
~~~
<p>Le @@TargetEncoder@@ de scikit-learn (depuis la version 1.3) lisse automatiquement et, dans @@fit_transform@@, encode chaque ligne avec des moyennes calculées <em>sans</em> elle (validation croisée interne, 5 plis par défaut). @@fit(X, y).transform(X)@@ ne le fait pas : sur les données d'entraînement, il faut toujours @@fit_transform@@.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Encoder avec @@pd.get_dummies@@ séparément sur l'entraînement et sur le test : les colonnes ne correspondent plus si une catégorie manque d'un côté. @@OneHotEncoder@@ appris sur l'entraînement garantit les mêmes colonnes.</li>
<li>Target encoding sans ajustement croisé : le modèle voit la cible à travers la variable, et le score d'entraînement s'envole.</li>
<li>Laisser des catégories presque identiques (« Montréal », « montreal », « MTL ») : on normalise le texte avant d'encoder.</li>
<li>Pour les arbres de décision et le boosting, l'encodage ordinal arbitraire marche souvent bien ; LightGBM et CatBoost savent même traiter les catégories nativement (section Ensembles).</li></ul>`,
    quiz: [
      { q: "Une variable « marque du véhicule » a 450 valeurs. Quel encodage pour une régression logistique ?", options: ["One-hot sur les 450 valeurs", "Target encoding lissé avec ajustement croisé, ou one-hot en regroupant les marques rares", "Ordinal alphabétique", "Supprimer la variable"], answer: 1, explain: "450 colonnes creuses rendent le modèle instable ; le target encoding résume la variable en une colonne, à condition d'éviter la fuite." },
      { q: "Pourquoi le target encoding doit-il être calculé sans la ligne encodée ?", options: ["Pour aller plus vite", "Sinon la valeur encodée contient la cible de la ligne : fuite, surapprentissage", "Pour gérer les valeurs manquantes", "Ce n'est pas nécessaire"], answer: 1, explain: "Une catégorie vue une seule fois serait encodée par sa propre cible : le modèle trouverait la réponse dans la question." },
      { q: "À quoi sert handle_unknown=\"ignore\" dans OneHotEncoder ?", options: ["À ignorer les valeurs manquantes", "À ne pas planter quand une catégorie absente de l'entraînement arrive en production : toutes ses colonnes valent 0", "À supprimer les catégories rares", "À trier les catégories"], answer: 1, explain: "Sans lui, transform lève une erreur sur une catégorie inconnue." }
    ],
    challenge: {
      prompt: R`<p>Écris @@encodage_cible(categories, cible, m=10)@@ qui renvoie un dictionnaire @@{categorie: encodage}@@ (floats arrondis à 4 décimales) selon la formule lissée @@(n_c · moyenne_c + m · moyenne_globale) / (n_c + m)@@. Écris aussi @@appliquer(dico, categories, defaut)@@ qui renvoie la liste encodée, avec @@defaut@@ pour une catégorie inconnue.</p>`,
      starter: R`import pandas as pd

def encodage_cible(categories, cible, m=10):
    d = pd.DataFrame({"c": categories, "y": cible})
    return d.groupby("c")["y"].mean().round(4).to_dict()

def appliquer(dico, categories, defaut):
    return [dico[c] for c in categories]
`,
      solution: R`import pandas as pd

def encodage_cible(categories, cible, m=10):
    d = pd.DataFrame({"c": categories, "y": cible})
    globale = d["y"].mean()
    stats = d.groupby("c")["y"].agg(["count", "mean"])
    enc = (stats["count"] * stats["mean"] + m * globale) / (stats["count"] + m)
    return {c: round(float(v), 4) for c, v in enc.items()}

def appliquer(dico, categories, defaut):
    return [dico.get(c, defaut) for c in categories]
`,
      tests: R`cats = ["A"] * 40 + ["B"] * 10 + ["C"] * 2
y = [1] * 20 + [0] * 20 + [1] * 2 + [0] * 8 + [1, 1]
e = encodage_cible(cats, y)
print(e)
print(encodage_cible(cats, y, m=0)["C"], appliquer(e, ["B", "Z", "A"], 0.4615))`,
      expected: "{'A': 0.4923, 'B': 0.3308, 'C': 0.5513}\n1.0 [0.3308, 0.4615, 0.4923]",
      hint: "groupby(\"c\")[\"y\"].agg([\"count\", \"mean\"]) donne n_c et la moyenne de chaque catégorie ; la moyenne globale est d[\"y\"].mean(). dico.get(c, defaut) gère les catégories inconnues."
    }
  },
  {
    id: "mc-05", section: "Préparer les données", title: "Mise à l'échelle et création de variables", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Deux gestes distincts. La <strong>mise à l'échelle</strong> (scaling) ramène les variables à des ordres de grandeur comparables, pour les modèles qui mesurent des distances ou descendent un gradient. La <strong>création de variables</strong> (feature engineering) traduit la connaissance du métier en colonnes : un banquier ne regarde pas le revenu et la mensualité séparément, il regarde leur rapport. C'est souvent ce qui améliore le plus un modèle tabulaire.</p>
<table><tr><th>Transformation</th><th>Formule</th><th>Quand</th></tr>
<tr><td>Standardisation (@@StandardScaler@@)</td><td>(x − moyenne) / écart-type</td><td>le choix par défaut : modèles linéaires, SVM, k-NN, réseaux, PCA</td></tr>
<tr><td>Min-max (@@MinMaxScaler@@)</td><td>(x − min) / (max − min), dans [0, 1]</td><td>entrées bornées (pixels) ; très sensible aux valeurs extrêmes</td></tr>
<tr><td>Robuste (@@RobustScaler@@)</td><td>(x − médiane) / IQR</td><td>valeurs extrêmes nombreuses</td></tr>
<tr><td>Logarithme (@@np.log1p@@)</td><td>log(1 + x)</td><td>variables à queue longue et positives : revenus, montants, comptages</td></tr></table>
<p><strong>Qui en a besoin ?</strong> Les modèles fondés sur des distances ou des gradients : k-NN, SVM, régression logistique et linéaire régularisées (la pénalité compare des poids d'échelles différentes), réseaux de neurones, PCA, k-means. Les arbres, forêts et boosting n'en ont pas besoin : ils comparent une variable à un seuil.</p>
<p><strong>Créer des variables</strong> : ratios (endettement = mensualité annuelle / revenu), différences, informations de date (mois, jour de la semaine, ancienneté du client), agrégats (nombre de prêts passés), interactions, découpage en tranches (@@KBinsDiscretizer@@). La mensualité d'un prêt se calcule par la formule de l'annuité :</p>
~~~text
mensualité = M · r / (1 − (1 + r)^(−n))      M : montant, r : taux annuel / 12, n : durée en mois
endettement = 12 · mensualité / revenu annuel
~~~
~~~py
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

df = pd.read_csv("data/prets.csv").drop_duplicates()
df = df[df["revenu_annuel"].between(1, 1_000_000)]           # nettoyage minimal (mc-03)
r = df["taux"] / 100 / 12
df["mensualite"] = df["montant"] * r / (1 - (1 + r) ** -df["duree_mois"])
df["endettement"] = 12 * df["mensualite"] / df["revenu_annuel"]
print(df[["revenu_annuel", "montant", "endettement"]].describe().loc[["mean", "50%", "max"]].round(2))

plis = StratifiedKFold(5, shuffle=True, random_state=0)
modele = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
brutes = ["revenu_annuel", "montant", "duree_mois", "retards_12m", "utilisation_credit"]
construites = ["endettement", "retards_12m", "utilisation_credit"]
for nom, cols in [("variables brutes", brutes), ("endettement construit", construites)]:
    auc = cross_val_score(modele, df[cols], df["defaut"], cv=plis, scoring="roc_auc").mean()
    print(nom, round(auc, 3))
~~~
<p>Trois variables bien choisies battent cinq variables brutes : le modèle linéaire ne peut pas fabriquer seul un rapport entre deux colonnes. (L'AUC, entre 0,5 pour le hasard et 1 pour un classement parfait, est détaillée dans la section Évaluation.)</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Apprendre la moyenne et l'écart-type sur tout le jeu de données : fuite. Le scaler va dans le Pipeline.</li>
<li>Créer une variable avec une information du futur (le nombre de relances <em>après</em> la demande) : fuite déguisée en feature engineering.</li>
<li>Diviser par une valeur qui peut être nulle ou manquante (revenu à 0) : infini ou @@nan@@ silencieux. On nettoie d'abord, on borne ensuite.</li>
<li>Ajouter des dizaines de variables sans validation : plus de variance, plus de risque de surapprentissage (leçon suivante).</li></ul>`,
    quiz: [
      { q: "Quel modèle n'a pas besoin de variables mises à l'échelle ?", options: ["k plus proches voisins", "SVM à noyau gaussien", "Forêt aléatoire", "Régression logistique régularisée"], answer: 2, explain: "Un arbre compare chaque variable à un seuil : multiplier une variable par 1 000 déplace le seuil, sans changer les découpages." },
      { q: "Les revenus vont de 15 000 à 900 000 $, très asymétriques. Quelle transformation essayer d'abord ?", options: ["MinMaxScaler", "Un logarithme (log1p), puis une standardisation", "Aucune", "Un one-hot"], answer: 1, explain: "Le log réduit la queue longue ; MinMax serait écrasé par les quelques très hauts revenus." },
      { q: "Pourquoi le ratio d'endettement aide-t-il une régression logistique plus que revenu et mensualité séparés ?", options: ["Il a moins de valeurs manquantes", "Le modèle linéaire additionne des effets : il ne peut pas former un rapport entre deux colonnes", "Les ratios sont toujours meilleurs", "Il est déjà standardisé"], answer: 1, explain: "Un modèle linéaire combine w₁·revenu + w₂·mensualité ; le risque dépend de leur quotient. La connaissance métier comble ce que le modèle ne sait pas faire." }
    ],
    challenge: {
      prompt: R`<p>Écris @@ajouter_variables(df)@@ qui renvoie une copie du jeu de prêts avec quatre colonnes de plus : @@mensualite@@ (formule de l'annuité, taux annuel en pourcentage), @@endettement@@ (12 × mensualité / revenu), @@log_revenu@@ (@@np.log1p@@ du revenu) et @@mois_demande@@ (le mois de @@date_demande@@, de 1 à 12).</p>`,
      starter: R`import numpy as np
import pandas as pd

def ajouter_variables(df):
    d = df.copy()
    d["mensualite"] = d["montant"] / d["duree_mois"]
    return d
`,
      solution: R`import numpy as np
import pandas as pd

def ajouter_variables(df):
    d = df.copy()
    r = d["taux"] / 100 / 12
    d["mensualite"] = d["montant"] * r / (1 - (1 + r) ** -d["duree_mois"])
    d["endettement"] = 12 * d["mensualite"] / d["revenu_annuel"]
    d["log_revenu"] = np.log1p(d["revenu_annuel"])
    d["mois_demande"] = pd.to_datetime(d["date_demande"]).dt.month
    return d
`,
      tests: R`df = pd.DataFrame({"montant": [20000.0, 6000.0], "taux": [6.0, 12.0], "duree_mois": [60, 24],
                   "revenu_annuel": [50000.0, 30000.0], "date_demande": ["2024-03-15", "2025-11-02"]})
d = ajouter_variables(df)
print(d["mensualite"].round(2).tolist(), d["endettement"].round(4).tolist())
print(d["log_revenu"].round(3).tolist(), d["mois_demande"].tolist(), len(df.columns))`,
      expected: "[386.66, 282.44] [0.0928, 0.113]\n[10.82, 10.309] [3, 11] 5",
      hint: "r = taux / 100 / 12 ; mensualité = montant · r / (1 − (1 + r) ** −durée). pd.to_datetime(…).dt.month donne le mois."
    }
  },
  {
    id: "mc-06", section: "Préparer les données", title: "Sélection de variables", xp: 100,
    theory: R`<p><strong>Intuition.</strong> Plus de variables n'est pas toujours mieux : chaque variable inutile ajoute de la variance (le modèle peut s'y accrocher par hasard), du temps de calcul, des données à collecter en production et de la difficulté à expliquer le modèle. Sélectionner, c'est garder ce qui apporte de l'information nouvelle.</p>
<table><tr><th>Famille</th><th>Principe</th><th>Outils scikit-learn</th><th>Limite</th></tr>
<tr><td>Filtres</td><td>un score par variable, sans modèle</td><td>@@VarianceThreshold@@, corrélation, @@mutual_info_classif@@, @@f_classif@@, @@SelectKBest@@</td><td>rapide, mais ignore les combinaisons de variables</td></tr>
<tr><td>Enveloppes (wrappers)</td><td>essayer des sous-ensembles avec un modèle</td><td>@@RFE@@, @@RFECV@@, @@SequentialFeatureSelector@@</td><td>coûteux, risque de surapprentissage de la sélection</td></tr>
<tr><td>Intégrées (embedded)</td><td>le modèle sélectionne en apprenant</td><td>régularisation L1 (Lasso, @@LogisticRegression(penalty="l1")@@), importances des arbres, @@SelectFromModel@@</td><td>dépend du modèle ; L1 choisit arbitrairement entre deux variables corrélées</td></tr></table>
~~~py
import numpy as np
import pandas as pd
from sklearn.feature_selection import mutual_info_classif
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

df = pd.read_csv("data/prets.csv").drop_duplicates()
df = df[df["revenu_annuel"].between(1, 1_000_000)]
r = df["taux"] / 1200
df["endettement"] = 12 * df["montant"] * r / (1 - (1 + r) ** -df["duree_mois"]) / df["revenu_annuel"]
rng = np.random.default_rng(0)
df["bruit_1"], df["bruit_2"] = rng.normal(size=len(df)), rng.normal(size=len(df))   # deux variables inutiles
df["montant_k"] = df["montant"] / 1000 + rng.normal(0, 0.01, len(df))              # quasi-copie de montant

cols = ["endettement", "retards_12m", "utilisation_credit", "montant", "montant_k", "age", "bruit_1", "bruit_2"]
X, y = df[cols], df["defaut"]
print(X.corr().loc["montant", "montant_k"].round(3))                        # redondance
mi = mutual_info_classif(X, y, random_state=0)
print(pd.Series(mi, index=cols).sort_values(ascending=False).round(3).to_dict())

l1 = LogisticRegression(penalty="l1", solver="liblinear", C=0.05).fit(StandardScaler().fit_transform(X), y)
print({c: round(float(w), 2) + 0.0 for c, w in zip(cols, l1.coef_[0])})     # des coefficients exactement nuls
~~~
<p>L'information mutuelle met l'endettement nettement en tête et les variables de bruit près de zéro ; avec une cible rare, son estimation est bruitée (les retards, pourtant utiles au modèle, sortent bas) : un filtre se lit avec prudence. La pénalité L1 met des coefficients exactement à zéro, et entre @@montant@@ et sa quasi-copie, elle en garde au plus une.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li><strong>Sélectionner avant la validation croisée</strong> : choisir les variables les plus liées à la cible sur toutes les données, puis évaluer, est une fuite. Sur des données de pur bruit, cela peut donner une exactitude bien supérieure au hasard (démonstration dans sk-07). La sélection va <em>dans</em> le Pipeline.</li>
<li>Juger une variable seule : deux variables inutiles séparément peuvent être utiles ensemble (le XOR de dl-06).</li>
<li>Deux variables très corrélées se partagent l'importance : chacune paraît faible, alors que l'information est forte. Regarde la matrice de corrélation avant de supprimer.</li>
<li>L'information mutuelle est estimée avec du hasard (plus proches voisins) : fixe @@random_state@@.</li></ul>`,
    quiz: [
      { q: "Pourquoi mettre SelectKBest dans le Pipeline plutôt que de l'appliquer avant ?", options: ["Pour la lisibilité", "Sinon la sélection voit les données de validation : fuite et score optimiste", "SelectKBest ne marche que dans un Pipeline", "Pour aller plus vite"], answer: 1, explain: "Dans le Pipeline, la sélection est refaite dans chaque pli, sur l'entraînement seulement." },
      { q: "Que fait la régularisation L1 aux poids d'un modèle linéaire ?", options: ["Elle les rend tous petits mais non nuls", "Elle en met certains exactement à zéro : une sélection de variables intégrée", "Elle les rend positifs", "Rien"], answer: 1, explain: "C'est la différence avec L2 (Ridge), qui rétrécit tous les poids sans les annuler." },
      { q: "Deux variables corrélées à 0,99 ont chacune une importance faible dans une forêt. Conclusion ?", options: ["Les supprimer toutes les deux", "Elles se partagent l'importance ; en garder une et vérifier le score", "Elles sont inutiles", "La forêt est mal réglée"], answer: 1, explain: "L'information est là, mais divisée entre deux colonnes redondantes." }
    ],
    challenge: {
      prompt: R`<p>Écris @@paires_correlees(df, seuil)@@ qui renvoie la liste des paires de colonnes numériques dont la corrélation de Pearson dépasse @@seuil@@ en valeur absolue, sous forme de tuples @@(col1, col2, corr)@@ avec @@col1@@ avant @@col2@@ dans l'ordre des colonnes, @@corr@@ arrondie à 3 décimales, triées par corrélation absolue décroissante. Chaque paire une seule fois.</p>`,
      starter: R`import numpy as np
import pandas as pd

def paires_correlees(df, seuil):
    c = df.corr()
    return [(a, b, round(c.loc[a, b], 3)) for a in c.columns for b in c.columns if abs(c.loc[a, b]) > seuil]
`,
      solution: R`import numpy as np
import pandas as pd

def paires_correlees(df, seuil):
    c = df.select_dtypes("number").corr()
    cols = list(c.columns)
    paires = []
    for i, a in enumerate(cols):
        for b in cols[i + 1:]:
            v = c.loc[a, b]
            if abs(v) > seuil:
                paires.append((a, b, round(float(v), 3)))
    return sorted(paires, key=lambda p: -abs(p[2]))
`,
      tests: R`rng = np.random.default_rng(0)
x = rng.normal(size=200)
df = pd.DataFrame({"a": x, "texte": ["t"] * 200, "b": 2 * x + rng.normal(0, 0.1, 200), "c": rng.normal(size=200),
                   "d": -x + rng.normal(0, 0.5, 200)})
for p in paires_correlees(df, 0.8):
    print(p)
print(paires_correlees(df, 0.999))`,
      expected: "('a', 'b', 0.999)\n('a', 'd', -0.88)\n('b', 'd', -0.876)\n[]",
      hint: "df.select_dtypes(\"number\").corr() ; parcours les paires (i, j) avec j > i pour ne garder chaque paire qu'une fois ; sorted(..., key=lambda p: -abs(p[2]))."
    }
  },
  {
    id: "mc-07", section: "Préparer les données", title: "Classes déséquilibrées : pondération, SMOTE et seuil", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Dans nos prêts, 7,6 % seulement font défaut. Un modèle qui répond toujours « pas de défaut » a 92 % d'exactitude et ne sert à rien. Avec des classes déséquilibrées (imbalanced classes), il faut changer trois choses : la métrique, l'apprentissage, et le seuil de décision.</p>
<table><tr><th>Levier</th><th>Méthodes</th><th>Effet</th><th>Attention</th></tr>
<tr><td>Métrique</td><td>rappel, précision, F1, PR-AUC, coût métier</td><td>mesure enfin ce qui compte</td><td>l'exactitude et même l'AUC ROC peuvent rester flatteuses</td></tr>
<tr><td>Pondération</td><td>@@class_weight="balanced"@@ : poids n / (k · n_classe)</td><td>chaque erreur sur la classe rare coûte plus cher</td><td>les probabilités prédites ne sont plus calibrées</td></tr>
<tr><td>Rééchantillonnage</td><td>sous-échantillonner la majorité ; sur-échantillonner la minorité ; SMOTE</td><td>rééquilibre les données d'entraînement</td><td>uniquement sur l'entraînement, dans chaque pli</td></tr>
<tr><td>Seuil</td><td>prédire « défaut » si P(défaut) ≥ s, avec s choisi</td><td>arbitre précision et rappel selon le coût des erreurs</td><td>choisir s en validation, pas sur le test</td></tr></table>
<p><strong>SMOTE</strong> (synthetic minority over-sampling technique) crée des exemples minoritaires artificiels : on prend un exemple de la classe rare, un de ses k plus proches voisins de la même classe, et un point au hasard sur le segment qui les relie.</p>
~~~text
x_nouveau = x_i + λ · (x_voisin − x_i)      λ tiré uniformément dans [0, 1]
~~~
~~~py
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, recall_score, precision_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

df = pd.read_csv("data/prets.csv").drop_duplicates()
df = df[df["revenu_annuel"].between(1, 1_000_000)]
r = df["taux"] / 1200
df["endettement"] = 12 * df["montant"] * r / (1 - (1 + r) ** -df["duree_mois"]) / df["revenu_annuel"]
X, y = df[["endettement", "retards_12m", "utilisation_credit", "age"]], df["defaut"]
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)

for poids in [None, "balanced"]:
    m = make_pipeline(StandardScaler(), LogisticRegression(class_weight=poids, max_iter=1000)).fit(X_tr, y_tr)
    p = m.predict(X_te)
    print(poids, round(accuracy_score(y_te, p), 3), round(recall_score(y_te, p), 3), round(precision_score(y_te, p, zero_division=0), 3))

m = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X_tr, y_tr)
proba = m.predict_proba(X_te)[:, 1]
for s in [0.5, 0.2, 0.1]:
    p = (proba >= s).astype(int)
    print(s, round(recall_score(y_te, p), 3), round(precision_score(y_te, p, zero_division=0), 3))
~~~
<p>Sans pondération, le modèle détecte peu de défauts malgré une belle exactitude. La pondération, ou un seuil plus bas sur le modèle non pondéré, échangent de la précision contre du rappel. Le bon point dépend des coûts : un défaut non détecté coûte le capital prêté, un bon client refusé coûte la marge perdue.</p>
<p>La bibliothèque @@imbalanced-learn@@ (@@pip install imbalanced-learn@@) fournit SMOTE et ses variantes, avec un @@Pipeline@@ qui ne rééchantillonne que pendant @@fit@@. Elle n'est pas disponible dans le navigateur : le défi te fait coder SMOTE avec NumPy.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Rééchantillonner <em>avant</em> de séparer entraînement et test (ou avant la validation croisée) : des points synthétiques fabriqués à partir d'exemples du test se retrouvent à l'entraînement. Fuite.</li>
<li>Évaluer sur un jeu de test rééquilibré : le test doit garder la proportion réelle, celle que le modèle verra en production.</li>
<li>Oublier @@stratify=y@@ : avec 7 % de positifs, un découpage au hasard peut donner un test presque sans défaut.</li>
<li>Lire @@predict_proba@@ d'un modèle pondéré ou entraîné sur des données rééquilibrées comme une vraie probabilité : elle est gonflée. Si on a besoin de probabilités (prix, provisions), on recalibre (section Évaluation).</li></ul>`,
    quiz: [
      { q: "1 % de fraudes. Un modèle a 99 % d'exactitude. Que vérifier d'abord ?", options: ["Rien, il est excellent", "Son rappel et sa précision sur la classe fraude : il répond peut-être toujours « pas de fraude »", "Son temps de calcul", "Son nombre de paramètres"], answer: 1, explain: "Répondre toujours la classe majoritaire donne 99 % d'exactitude et un rappel nul." },
      { q: "À quel moment appliquer SMOTE ?", options: ["Sur tout le jeu de données, avant de séparer", "Sur l'entraînement seulement, dans chaque pli de validation croisée", "Sur le jeu de test", "Après la prédiction"], answer: 1, explain: "Le test doit rester intact et représentatif ; les points synthétiques ne doivent rien devoir au test." },
      { q: "Baisser le seuil de décision de 0,5 à 0,2 a pour effet…", options: ["D'augmenter la précision", "D'augmenter le rappel, au prix de plus de fausses alertes", "De ne rien changer", "D'augmenter l'exactitude à coup sûr"], answer: 1, explain: "On déclare positifs plus de cas : on rate moins de vrais positifs, mais on se trompe plus souvent." }
    ],
    challenge: {
      prompt: R`<p>Code SMOTE. Écris @@smote(X_min, n_nouveaux, k=5, graine=0)@@ : @@X_min@@ est la matrice des exemples minoritaires. Pour chaque nouveau point, tire un exemple au hasard, un de ses @@k@@ plus proches voisins <strong>parmi les autres exemples minoritaires</strong> (distance euclidienne, l'exemple lui-même exclu), puis @@λ@@ uniforme dans @@[0, 1]@@, et renvoie la matrice @@(n_nouveaux, p)@@ des points @@x_i + λ (x_voisin − x_i)@@. Utilise @@rng = np.random.default_rng(graine)@@.</p>`,
      starter: R`import numpy as np

def smote(X_min, n_nouveaux, k=5, graine=0):
    rng = np.random.default_rng(graine)
    return X_min[rng.integers(0, len(X_min), n_nouveaux)]
`,
      solution: R`import numpy as np

def smote(X_min, n_nouveaux, k=5, graine=0):
    rng = np.random.default_rng(graine)
    X_min = np.asarray(X_min, dtype=float)
    d = np.linalg.norm(X_min[:, None, :] - X_min[None, :, :], axis=2)
    np.fill_diagonal(d, np.inf)
    voisins = np.argsort(d, axis=1)[:, :k]
    nouveaux = np.empty((n_nouveaux, X_min.shape[1]))
    for t in range(n_nouveaux):
        i = rng.integers(len(X_min))
        j = voisins[i, rng.integers(min(k, len(X_min) - 1))]
        lam = rng.random()
        nouveaux[t] = X_min[i] + lam * (X_min[j] - X_min[i])
    return nouveaux
`,
      tests: R`X = np.array([[0.0, 0.0], [1.0, 0.0], [0.0, 1.0], [10.0, 10.0], [11.0, 10.0]])
S = smote(X, 200, k=1, graine=1)
print(S.shape, bool(((S >= 0) & (S <= 11)).all()))
# avec k = 1, chaque point synthétique est sur un segment entre un exemple et son plus proche voisin :
# aucun ne peut tomber entre les deux groupes, éloignés l'un de l'autre
print(bool((((S < 1.01).all(axis=1)) | ((S > 9.99).all(axis=1))).all()))
print(len({tuple(p) for p in S.round(6)}) > 150, np.allclose(smote(X, 5, 2, 7), smote(X, 5, 2, 7)))`,
      expected: "(200, 2) True\nTrue\nTrue True",
      hint: "Matrice des distances : np.linalg.norm(X[:, None, :] − X[None, :, :], axis=2), avec la diagonale à l'infini (np.fill_diagonal) ; np.argsort(d, axis=1)[:, :k] donne les k voisins de chaque point."
    }
  }
];
