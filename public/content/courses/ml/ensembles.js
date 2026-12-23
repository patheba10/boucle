/* Cours Machine Learning — section Méthodes d'ensemble (après sk-06, bagging et forêt) : boosting, XGBoost /
   LightGBM / CatBoost / HistGradientBoosting, stacking et comparaison récapitulative. xgboost et lightgbm tournent
   dans le navigateur (Pyodide) ; CatBoost n'y est pas : théorie et guide d'installation. */
const R = String.raw;

export default [
  {
    id: "mc-15", section: "Méthodes d'ensemble", title: "Boosting : AdaBoost et gradient boosting", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Le bagging entraîne des arbres indépendants et les moyenne. Le <strong>boosting</strong> les entraîne <em>l'un après l'autre</em> : chaque nouvel arbre, petit et faible, se concentre sur ce que les précédents ont raté. Le modèle final est une somme de petites corrections. C'est la famille de modèles qui gagne le plus souvent sur les données tabulaires.</p>
~~~text
AdaBoost (classes ±1) : pondère les exemples ; après chaque arbre faible hₘ d'erreur pondérée εₘ,
   αₘ = ½ ln((1 − εₘ) / εₘ)          les exemples mal classés voient leur poids augmenter
   F(x) = signe(Σ αₘ hₘ(x))

Gradient boosting : une descente de gradient dans l'espace des fonctions
   F₀(x) = constante (la moyenne de y en régression)
   pour m = 1 … M :
      rᵢ = −∂L(yᵢ, F(xᵢ)) / ∂F        les « pseudo-résidus » (pour la MSE : rᵢ = yᵢ − F(xᵢ))
      hₘ = petit arbre ajusté sur (xᵢ, rᵢ)
      F ← F + η · hₘ                  η : taux d'apprentissage (learning rate, shrinkage), 0,01 à 0,3
   en classification, L est la log-loss et F(x) un logit
~~~
<p>Coder le gradient boosting pour la régression tient en quelques lignes : chaque arbre apprend les résidus du modèle courant.</p>
~~~py
import numpy as np
from sklearn.tree import DecisionTreeRegressor

rng = np.random.default_rng(0)
x = np.sort(rng.uniform(0, 1, 200)).reshape(-1, 1)
y = np.sin(2 * np.pi * x[:, 0]) + rng.normal(0, 0.2, 200)

eta, F = 0.1, np.full(200, y.mean())             # F₀ : la moyenne
for m in range(1, 201):
    residus = y - F                              # pour la MSE, les pseudo-résidus sont les résidus
    arbre = DecisionTreeRegressor(max_depth=2).fit(x, residus)
    F += eta * arbre.predict(x)
    if m in (1, 10, 50, 200):
        print(m, "MSE d'entraînement", round(float(np.mean((y - F) ** 2)), 4))
~~~
<p>Sur un problème très non linéaire (le jeu « Hastie » : 10 variables, une frontière sphérique), le boosting fait mieux qu'une forêt avec le même nombre d'arbres :</p>
~~~py
import numpy as np
from sklearn.datasets import make_hastie_10_2
from sklearn.model_selection import train_test_split
from sklearn.ensemble import AdaBoostClassifier, GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression

X, y = make_hastie_10_2(n_samples=3000, random_state=0)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.5, random_state=0)
for nom, m in [("logistique", LogisticRegression()),
               ("forêt, 150 arbres", RandomForestClassifier(n_estimators=150, random_state=0)),
               ("AdaBoost, 150 souches", AdaBoostClassifier(n_estimators=150, random_state=0)),
               ("gradient boosting, 150", GradientBoostingClassifier(n_estimators=150, max_depth=3, random_state=0))]:
    print(f"{nom:24s} test {m.fit(X_tr, y_tr).score(X_te, y_te):.3f}")

gb = GradientBoostingClassifier(n_estimators=400, learning_rate=0.1, max_depth=3, random_state=0).fit(X_tr, y_tr)
scores = [np.mean(p == y_te) for p in gb.staged_predict(X_te)]       # le score après chaque arbre
print("meilleur nombre d'arbres :", int(np.argmax(scores)) + 1, "score", round(max(scores), 3), "| après 400 :", round(scores[-1], 3))
~~~
<p>Le modèle linéaire ne fait pas mieux que le hasard sur une frontière sphérique. @@staged_predict@@ montre le score après chaque arbre : au-delà d'un certain nombre d'arbres, le boosting commence à surapprendre. Contrairement à la forêt, <strong>le nombre d'arbres d'un boosting se règle</strong>, idéalement par arrêt précoce (early stopping, leçon suivante).</p>
<p><strong>Les réglages qui comptent</strong> : le taux d'apprentissage η et le nombre d'arbres M vont ensemble (η deux fois plus petit demande environ deux fois plus d'arbres, et généralise souvent un peu mieux) ; la profondeur des arbres (2 à 8 : elle fixe l'ordre des interactions captées) ; @@subsample@@ &lt; 1 (chaque arbre sur une fraction des lignes : le boosting stochastique, qui régularise) ; les contraintes sur les feuilles (@@min_samples_leaf@@).</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Un taux d'apprentissage de 1 avec des arbres profonds : le modèle colle au bruit en quelques itérations.</li>
<li>Choisir le nombre d'arbres sur le jeu de test (en regardant @@staged_predict@@ sur le test, comme ci-dessus à titre de démonstration) : en vrai, on le choisit sur une validation.</li>
<li>AdaBoost est sensible aux valeurs aberrantes et aux étiquettes fausses : leur poids grandit à chaque tour. Le gradient boosting avec une perte robuste (Huber) l'est moins.</li>
<li>Le boosting est séquentiel : impossible de paralléliser les arbres entre eux (les bibliothèques parallélisent la construction de chaque arbre).</li></ul>`,
    quiz: [
      { q: "Que fait chaque nouvel arbre dans un gradient boosting pour la MSE ?", options: ["Il prédit y directement", "Il apprend les résidus du modèle courant, puis on l'ajoute avec un facteur η", "Il vote avec les autres arbres", "Il remplace l'arbre précédent"], answer: 1, explain: "Les pseudo-résidus −∂L/∂F valent y − F pour la MSE : le nouvel arbre corrige l'erreur restante." },
      { q: "Divise-t-on le taux d'apprentissage par deux sans rien changer d'autre : que faut-il ajuster ?", options: ["Rien", "Environ deux fois plus d'arbres, pour atteindre le même niveau d'ajustement", "Deux fois moins d'arbres", "La profondeur"], answer: 1, explain: "Chaque arbre corrige moitié moins : il en faut davantage, mais le modèle final est souvent un peu meilleur." },
      { q: "Pourquoi le nombre d'arbres se règle-t-il pour un boosting, et pas pour une forêt ?", options: ["Ce n'est pas le cas", "Le boosting ajoute des corrections qui finissent par apprendre le bruit ; la forêt moyenne des arbres indépendants, ce qui ne fait que stabiliser", "La forêt a moins d'arbres", "Le boosting n'utilise pas d'arbres"], answer: 1, explain: "Chaque itération de boosting réduit l'erreur d'entraînement : trop d'itérations, c'est du surapprentissage. D'où l'arrêt précoce." }
    ],
    challenge: {
      prompt: R`<p>Code le gradient boosting pour la régression (perte MSE). @@gb_entrainer(X, y, n_arbres, eta, profondeur)@@ part de la moyenne de @@y@@, ajuste à chaque tour un @@DecisionTreeRegressor(max_depth=profondeur, random_state=0)@@ sur les résidus, et renvoie le tuple @@(F0, arbres)@@. @@gb_predire(modele, X, eta)@@ renvoie @@F0 + η Σ arbre.predict(X)@@.</p>`,
      starter: R`import numpy as np
from sklearn.tree import DecisionTreeRegressor

def gb_entrainer(X, y, n_arbres, eta, profondeur):
    return float(np.mean(y)), []

def gb_predire(modele, X, eta):
    F0, arbres = modele
    return np.full(len(X), F0)
`,
      solution: R`import numpy as np
from sklearn.tree import DecisionTreeRegressor

def gb_entrainer(X, y, n_arbres, eta, profondeur):
    y = np.asarray(y, dtype=float)
    F0 = float(y.mean())
    F = np.full(len(y), F0)
    arbres = []
    for _ in range(n_arbres):
        arbre = DecisionTreeRegressor(max_depth=profondeur, random_state=0).fit(X, y - F)
        F += eta * arbre.predict(X)
        arbres.append(arbre)
    return F0, arbres

def gb_predire(modele, X, eta):
    F0, arbres = modele
    return F0 + eta * sum(a.predict(X) for a in arbres)
`,
      tests: R`rng = np.random.default_rng(1)
X = rng.uniform(-2, 2, size=(300, 2))
y = X[:, 0] ** 2 + np.sin(3 * X[:, 1]) + rng.normal(0, 0.1, 300)
X_tr, y_tr, X_te, y_te = X[:200], y[:200], X[200:], y[200:]
mse = lambda m: float(np.mean((gb_predire(m, X_te, 0.1) - y_te) ** 2))
m10, m100 = gb_entrainer(X_tr, y_tr, 10, 0.1, 3), gb_entrainer(X_tr, y_tr, 100, 0.1, 3)
print(len(m100[1]), round(m100[0], 4) == round(float(y_tr.mean()), 4))
print(mse(m100) < mse(m10) < float(np.var(y_te)), mse(m100) < 0.1)`,
      expected: "100 True\nTrue True",
      hint: "F commence à la moyenne ; à chaque tour, arbre.fit(X, y − F), puis F += eta * arbre.predict(X). La prédiction additionne eta × la prédiction de chaque arbre à F0."
    }
  },
  {
    id: "mc-16", section: "Méthodes d'ensemble", title: "XGBoost, LightGBM, CatBoost et HistGradientBoosting", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Le gradient boosting de la leçon précédente est lent sur de gros jeux : il essaie tous les seuils de toutes les variables à chaque nœud. Quatre implémentations l'ont rendu rapide et robuste, avec des idées différentes. Les connaître, c'est savoir expliquer en entretien pourquoi on en choisit une.</p>
<table><tr><th>Bibliothèque</th><th>Idées clés</th><th>Points forts</th><th>Attention</th></tr>
<tr><td><strong>XGBoost</strong> (2014)</td><td>objectif régularisé (pénalités L1 et L2 sur les poids des feuilles, coût γ par feuille), approximation du second ordre (gradient et dérivée seconde), histogrammes (@@tree_method="hist"@@), direction apprise pour les valeurs manquantes</td><td>très éprouvé, précis, GPU, nombreux langages</td><td>beaucoup de réglages</td></tr>
<tr><td><strong>LightGBM</strong> (Microsoft, 2017)</td><td>croissance feuille par feuille (leaf-wise) : on découpe la feuille qui réduit le plus la perte ; histogrammes ; échantillonnage des gradients (GOSS) ; regroupement de variables creuses (EFB) ; catégories natives</td><td>le plus rapide sur de gros jeux</td><td>arbres déséquilibrés qui surapprennent sur de petits jeux : régler @@num_leaves@@ et @@min_child_samples@@</td></tr>
<tr><td><strong>CatBoost</strong> (Yandex, 2017)</td><td>catégories natives encodées par la cible de façon « ordonnée » (sans fuite), boosting ordonné, arbres symétriques</td><td>excellent sur les données très catégorielles, bonnes valeurs par défaut</td><td>entraînement plus lent ; absent du navigateur (@@pip install catboost@@)</td></tr>
<tr><td><strong>HistGradientBoosting</strong> (scikit-learn)</td><td>inspiré de LightGBM : histogrammes, valeurs manquantes natives, catégories natives, arrêt précoce automatique au-delà de 10 000 lignes</td><td>aucune dépendance, API scikit-learn standard</td><td>moins d'options avancées</td></tr></table>
<p><strong>L'arrêt précoce</strong> (early stopping) est le réglage le plus utile : on surveille la perte sur un jeu de validation et on arrête quand elle ne baisse plus pendant N itérations. Il fixe le nombre d'arbres à notre place.</p>
~~~py
import warnings
import numpy as np
import xgboost as xgb
import lightgbm as lgb
from sklearn.datasets import make_hastie_10_2
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split

warnings.filterwarnings("ignore", message="X does not have valid feature names")
X, y = make_hastie_10_2(n_samples=4000, random_state=0)
y = (y > 0).astype(int)
y = np.where(np.random.default_rng(0).random(len(y)) < 0.15, 1 - y, y)   # 15 % d'étiquettes fausses : des données réalistes
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=0)
X_fit, X_val, y_fit, y_val = train_test_split(X_tr, y_tr, test_size=0.2, random_state=0)   # validation pour l'arrêt

m_xgb = xgb.XGBClassifier(n_estimators=1000, learning_rate=0.1, max_depth=3, subsample=0.8,
                          colsample_bytree=0.8, eval_metric="logloss", early_stopping_rounds=50, random_state=0)
m_xgb.fit(X_fit, y_fit, eval_set=[(X_val, y_val)], verbose=False)
print("XGBoost   arbres", m_xgb.best_iteration + 1, "AUC test", round(roc_auc_score(y_te, m_xgb.predict_proba(X_te)[:, 1]), 3))

m_lgb = lgb.LGBMClassifier(n_estimators=1000, learning_rate=0.1, num_leaves=8, min_child_samples=20,
                           subsample=0.8, subsample_freq=1, colsample_bytree=0.8, random_state=0, verbose=-1)
m_lgb.fit(X_fit, y_fit, eval_set=[(X_val, y_val)], callbacks=[lgb.early_stopping(50, verbose=False)])
print("LightGBM  arbres", m_lgb.best_iteration_, "AUC test", round(roc_auc_score(y_te, m_lgb.predict_proba(X_te)[:, 1]), 3))

m_hgb = HistGradientBoostingClassifier(learning_rate=0.1, max_iter=1000, max_leaf_nodes=8, early_stopping=True,
                                       validation_fraction=0.2, n_iter_no_change=50, random_state=0).fit(X_tr, y_tr)
print("HistGB    arbres", m_hgb.n_iter_, "AUC test", round(roc_auc_score(y_te, m_hgb.predict_proba(X_te)[:, 1]), 3))
~~~
<p>Les trois bibliothèques arrivent à des scores proches (environ 0,82 d'AUC, le plafond étant fixé par les 15 % d'étiquettes fausses), chacune avec son propre nombre d'arbres, de 100 à 300, choisi par la validation au lieu des 1 000 autorisés. Sur un problème réel, l'écart entre elles est souvent plus petit que l'effet d'une bonne variable construite.</p>
<p><strong>Les réglages, par ordre d'importance</strong> : le taux d'apprentissage et le nombre d'arbres (avec arrêt précoce) ; la complexité des arbres (@@max_depth@@ pour XGBoost, @@num_leaves@@ pour LightGBM) ; l'échantillonnage (@@subsample@@, @@colsample_bytree@@) ; la régularisation (@@reg_lambda@@, @@min_child_weight@@ / @@min_child_samples@@) ; @@scale_pos_weight@@ (ou @@class_weight@@) pour des classes déséquilibrées.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Utiliser le jeu de test pour l'arrêt précoce : le nombre d'arbres est alors choisi sur le test, et son score est optimiste. Il faut trois jeux : entraînement, validation (arrêt), test (mesure finale).</li>
<li>Encoder les catégories en one-hot pour LightGBM ou CatBoost : on perd leur traitement natif, souvent meilleur.</li>
<li>Croire qu'un boosting n'a pas besoin de préparation : les fuites, les doublons et une cible mal définie le trompent comme les autres.</li>
<li>Les versions changent les API : depuis XGBoost 2, @@early_stopping_rounds@@ se passe au constructeur (plus à @@fit@@) ; LightGBM passe par un callback (@@lgb.early_stopping@@). Vérifie la documentation de ta version.</li></ul>`,
    quiz: [
      { q: "Quelle est la particularité de la croissance des arbres de LightGBM ?", options: ["Niveau par niveau, comme XGBoost par défaut", "Feuille par feuille : il découpe la feuille qui réduit le plus la perte, d'où des arbres déséquilibrés", "Arbres symétriques", "Un seul nœud par arbre"], answer: 1, explain: "Leaf-wise : plus efficace, mais il faut limiter num_leaves et min_child_samples sur de petits jeux." },
      { q: "Pourquoi faut-il un jeu de validation distinct du test pour l'arrêt précoce ?", options: ["Pour aller plus vite", "Sinon le nombre d'arbres est choisi en regardant le test, dont le score devient optimiste", "XGBoost l'exige", "Pour équilibrer les classes"], answer: 1, explain: "L'arrêt précoce est une sélection d'hyperparamètre : comme toute sélection, il doit se faire hors du test." },
      { q: "Données avec de nombreuses variables catégorielles à forte cardinalité : quel choix est le plus naturel ?", options: ["XGBoost avec one-hot", "CatBoost ou LightGBM, avec leurs catégories natives", "Une régression linéaire", "Un k-NN"], answer: 1, explain: "CatBoost encode les catégories par la cible de façon ordonnée, sans fuite ; LightGBM les découpe nativement." }
    ],
    challenge: {
      prompt: R`<p>Écris @@entrainer_xgb(X_fit, y_fit, X_val, y_val)@@ qui entraîne un @@xgb.XGBClassifier@@ (1 000 arbres au plus, taux 0,1, profondeur 3, @@eval_metric="logloss"@@, arrêt précoce après 30 itérations sans progrès, @@random_state=0@@) avec la validation comme @@eval_set@@, et renvoie le tuple @@(modele, nombre_d_arbres_retenus)@@ (soit @@best_iteration + 1@@).</p>`,
      starter: R`import xgboost as xgb

def entrainer_xgb(X_fit, y_fit, X_val, y_val):
    m = xgb.XGBClassifier(n_estimators=1000, learning_rate=0.1, max_depth=3).fit(X_fit, y_fit)
    return m, 1000
`,
      solution: R`import xgboost as xgb

def entrainer_xgb(X_fit, y_fit, X_val, y_val):
    m = xgb.XGBClassifier(n_estimators=1000, learning_rate=0.1, max_depth=3, eval_metric="logloss",
                          early_stopping_rounds=30, random_state=0)
    m.fit(X_fit, y_fit, eval_set=[(X_val, y_val)], verbose=False)
    return m, m.best_iteration + 1
`,
      tests: R`from sklearn.datasets import make_hastie_10_2
from sklearn.metrics import roc_auc_score
X, y = make_hastie_10_2(n_samples=3000, random_state=2)
y = (y > 0).astype(int)
m, n = entrainer_xgb(X[:1800], y[:1800], X[1800:2400], y[1800:2400])
print(10 < n < 1000, roc_auc_score(y[2400:], m.predict_proba(X[2400:])[:, 1]) > 0.9)`,
      expected: "True True",
      hint: "Depuis XGBoost 2, early_stopping_rounds=30 et eval_metric=\"logloss\" se passent au constructeur ; fit(..., eval_set=[(X_val, y_val)], verbose=False) ; le meilleur tour est m.best_iteration (compté à partir de 0)."
    }
  },
  {
    id: "mc-17", section: "Méthodes d'ensemble", title: "Stacking et comparaison des modèles", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Des modèles différents se trompent sur des exemples différents. Le <strong>vote</strong> (voting) moyenne leurs probabilités ; le <strong>stacking</strong> (empilement) entraîne un modèle de second niveau, le méta-modèle, qui apprend <em>comment</em> combiner leurs prédictions. Mais il ne faut pas l'entraîner sur des prédictions faites sur les données mêmes qui ont servi à entraîner les modèles : il faut des prédictions <strong>hors pli</strong> (out-of-fold).</p>
~~~text
prédictions hors pli : on découpe l'entraînement en K plis ; chaque pli est prédit par un modèle entraîné sur les K − 1 autres
   → chaque ligne a une prédiction faite par un modèle qui ne l'a jamais vue
stacking : niveau 1 = modèles de base ; leurs prédictions hors pli deviennent les variables du niveau 2 (souvent une régression logistique)
           à la prédiction, les modèles de base (réentraînés sur tout l'entraînement) alimentent le méta-modèle
vote doux (soft voting) : moyenne des probabilités, sans apprentissage
~~~
<p><strong>Aucun modèle n'est le meilleur partout</strong> (le théorème « pas de repas gratuit », no free lunch). Sur nos prêts fictifs, le risque a été généré par une formule presque linéaire en log-cote, avec peu de défauts : voyons ce que donnent les modèles du cours.</p>
~~~py
import numpy as np
import pandas as pd
import warnings
from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier, StackingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier
warnings.filterwarnings("ignore")

df = pd.read_csv("data/prets.csv").drop_duplicates()
df = df[df["revenu_annuel"].between(1, 1_000_000)]
r = df["taux"] / 1200
df["endettement"] = 12 * df["montant"] * r / (1 - (1 + r) ** -df["duree_mois"]) / df["revenu_annuel"]
cols = ["endettement", "retards_12m", "utilisation_credit", "age", "anciennete_emploi", "montant", "duree_mois", "taux"]
X, y = df[cols].fillna(df[cols].median()), df["defaut"]

logistique = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
modeles = {
    "k-NN (k = 25)": make_pipeline(StandardScaler(), KNeighborsClassifier(25)),
    "arbre (profondeur 4)": DecisionTreeClassifier(max_depth=4, random_state=0),
    "forêt aléatoire": RandomForestClassifier(n_estimators=60, min_samples_leaf=5, random_state=0),
    "HistGradientBoosting": HistGradientBoostingClassifier(learning_rate=0.1, max_iter=60, max_depth=3, random_state=0),
    "régression logistique": logistique,
}
modeles["stacking"] = StackingClassifier(
    estimators=[("lr", logistique), ("rf", modeles["forêt aléatoire"]), ("hgb", modeles["HistGradientBoosting"])],
    final_estimator=LogisticRegression(), cv=3, stack_method="predict_proba")
plis = StratifiedKFold(5, shuffle=True, random_state=0)
for nom, m in modeles.items():
    print(f"{nom:24s} AUC {cross_val_score(m, X, y, cv=plis, scoring='roc_auc').mean():.3f}")
~~~
<p>La régression logistique, avec une seule variable construite (l'endettement), fait mieux que tous les ensembles : la structure des données est presque linéaire et les défauts sont rares (environ 150). Le stacking, qui l'inclut pourtant, ne fait pas mieux qu'elle seule. Sur des interactions complexes et beaucoup de données (mc-15), le boosting l'emporte nettement. La leçon : on compare toujours à une référence simple, avec la même validation croisée.</p>
<table><tr><th>Situation</th><th>Premier choix</th><th>Pourquoi</th></tr>
<tr><td>Données tabulaires, assez de lignes, interactions</td><td>boosting (LightGBM, XGBoost, HistGB)</td><td>meilleur score dans la plupart des compétitions et en production</td></tr>
<tr><td>Besoin d'explications réglementaires (crédit)</td><td>régression logistique, ou boosting expliqué par SHAP</td><td>coefficients lisibles ; contraintes de monotonie possibles en boosting</td></tr>
<tr><td>Référence rapide et robuste sans réglage</td><td>forêt aléatoire</td><td>bonnes valeurs par défaut, score OOB</td></tr>
<tr><td>Texte, images, son</td><td>réseaux de neurones (module 2)</td><td>apprennent eux-mêmes les représentations</td></tr>
<tr><td>Dernier point de score en compétition</td><td>stacking de modèles variés</td><td>combine des erreurs différentes ; coûteux à maintenir</td></tr></table>
<p><strong>Pièges courants.</strong></p>
<ul><li>Entraîner le méta-modèle sur des prédictions « dans l'échantillon » : les modèles de base, qui ont mémorisé l'entraînement, y paraissent parfaits, et le méta-modèle leur fait trop confiance. @@StackingClassifier@@ utilise des prédictions hors pli (ici @@cv=3@@).</li>
<li>Empiler des modèles très semblables (trois boosting) : leurs erreurs sont corrélées, le gain est nul.</li>
<li>Oublier le coût : cinq modèles à entraîner, surveiller et expliquer pour un point d'AUC. En production, la simplicité a une valeur.</li></ul>`,
    quiz: [
      { q: "Pourquoi le méta-modèle d'un stacking doit-il apprendre sur des prédictions hors pli ?", options: ["Pour aller plus vite", "Sur leurs propres données d'entraînement, les modèles de base paraissent trop bons : le méta-modèle leur ferait une confiance excessive", "Pour équilibrer les classes", "Ce n'est pas nécessaire"], answer: 1, explain: "C'est une fuite : chaque prédiction utilisée par le niveau 2 doit venir d'un modèle qui n'a pas vu la ligne." },
      { q: "Sur les prêts, la régression logistique égale les ensembles. Pourquoi est-ce plausible ?", options: ["Les ensembles sont mal codés", "Le risque suit une structure presque linéaire en log-cote, avec peu d'exemples positifs : un modèle simple bien nourri suffit", "La logistique est toujours meilleure", "L'AUC favorise la logistique"], answer: 1, explain: "Les ensembles brillent quand il y a des interactions et des seuils à découvrir, et assez de données pour les apprendre." },
      { q: "Quand le stacking apporte-t-il le plus ?", options: ["Avec trois modèles identiques", "Avec des modèles de natures différentes, dont les erreurs sont peu corrélées", "Avec un seul modèle", "Sans validation croisée"], answer: 1, explain: "Le méta-modèle exploite la complémentarité : sans diversité, rien à combiner." }
    ],
    challenge: {
      prompt: R`<p>Écris @@hors_pli(modele, X, y, n_plis=5)@@ qui renvoie un tableau NumPy : pour chaque ligne, la probabilité de la classe 1 prédite par un clone du modèle entraîné sur les autres plis (@@StratifiedKFold(n_plis, shuffle=True, random_state=0)@@, @@sklearn.base.clone@@). Le résultat doit être identique à @@cross_val_predict(..., method="predict_proba")[:, 1]@@ avec les mêmes plis.</p>`,
      starter: R`import numpy as np
from sklearn.base import clone
from sklearn.model_selection import StratifiedKFold

def hors_pli(modele, X, y, n_plis=5):
    return clone(modele).fit(X, y).predict_proba(X)[:, 1]
`,
      solution: R`import numpy as np
from sklearn.base import clone
from sklearn.model_selection import StratifiedKFold

def hors_pli(modele, X, y, n_plis=5):
    X, y = np.asarray(X), np.asarray(y)
    proba = np.zeros(len(y))
    for i_fit, i_pred in StratifiedKFold(n_plis, shuffle=True, random_state=0).split(X, y):
        m = clone(modele).fit(X[i_fit], y[i_fit])
        proba[i_pred] = m.predict_proba(X[i_pred])[:, 1]
    return proba
`,
      tests: R`from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
X, y = load_breast_cancer(return_X_y=True)
m = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
p = hors_pli(m, X, y)
ref = cross_val_predict(m, X, y, cv=StratifiedKFold(5, shuffle=True, random_state=0), method="predict_proba")[:, 1]
dans = clone(m).fit(X, y).predict_proba(X)[:, 1]
print(p.shape, np.allclose(p, ref), np.mean((dans > 0.5) == y) >= np.mean((p > 0.5) == y))`,
      expected: "(569,) True True",
      hint: "Pour chaque (i_fit, i_pred) de StratifiedKFold(...).split(X, y) : clone(modele).fit(X[i_fit], y[i_fit]), puis remplis proba[i_pred] avec predict_proba(X[i_pred])[:, 1]."
    }
  }
];
