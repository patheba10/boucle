/* Exercices courts du cours Machine Learning. Les exercices « ligne fautive » portent surtout sur des bogues
   silencieux (fuites, mauvais jeu évalué, formule fausse) : validate.mjs vérifie la sortie du code corrigé
   (attendu) et que la version fautive ne la donne pas. */
const R = String.raw;

export default {
  "mc-01": [
    { type: "ligne", consigne: "Ce calcul de log-loss renvoie une valeur fausse sans lever d'erreur. Quelle ligne corriger ?", code: R`import numpy as np

y = np.array([1, 0, 1])
p = np.array([0.9, 0.2, 0.6])
perte = -np.mean(y * np.log(p) + (1 - y) * np.log(p))
print(round(float(perte), 4))`, ligne: 5, correction: R`perte = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))`, attendu: "0.2798",
      explain: R`Pour un exemple négatif (y = 0), la perte est −log(1 − p) : la probabilité donnée à la classe 0, pas à la classe 1.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

erreurs = np.array([1.0, -1.0, 2.0, 10.0])
print(np.mean(erreurs ** 2), np.mean(np.abs(erreurs)))`, reponse: "26.5 3.5",
      explain: R`MSE = (1 + 1 + 4 + 100) / 4 = 26,5 ; MAE = (1 + 1 + 2 + 10) / 4 = 3,5. La seule grosse erreur domine la MSE.` }
  ],
  "mc-02": [
    { type: "ligne", consigne: "On choisit le degré du polynôme qui généralise le mieux. Le code choisit toujours le plus grand degré : quelle ligne est fautive ?", code: R`import numpy as np

rng = np.random.default_rng(4)
x = rng.uniform(0, 1, 60)
y = np.sin(2 * np.pi * x) + rng.normal(0, 0.3, 60)
x_tr, y_tr, x_val, y_val = x[:40], y[:40], x[40:], y[40:]
erreurs = {}
for d in [1, 3, 9]:
    c = np.polynomial.polynomial.polyfit(x_tr, y_tr, d)
    erreurs[d] = np.mean((np.polynomial.polynomial.polyval(x_tr, c) - y_tr) ** 2)
print(min(erreurs, key=erreurs.get))`, ligne: 10, correction: R`    erreurs[d] = np.mean((np.polynomial.polynomial.polyval(x_val, c) - y_val) ** 2)`, attendu: "3",
      explain: R`L'erreur d'entraînement baisse toujours quand le modèle se complexifie : elle choisit le surapprentissage. On compare les modèles sur des données de validation.` }
  ],
  "mc-03": [
    { type: "ligne", consigne: "La règle de Tukey doit signaler une seule valeur aberrante. Quelle ligne est fausse ?", code: R`import numpy as np

x = np.array([10, 12, 11, 13, 12, 14, 11, 25])
q1, q3 = np.percentile(x, [25, 75])
seuil = q3 + 1.5 * q3
print(int((x > seuil).sum()))`, ligne: 5, correction: R`seuil = q3 + 1.5 * (q3 - q1)`, attendu: "1",
      explain: R`Le seuil haut est Q3 + 1,5 × IQR, où IQR = Q3 − Q1 est l'écart interquartile. Avec 1,5 × Q3, le seuil (31,25) dépend de l'échelle des valeurs et laisse passer 25.` },
    { type: "trous", consigne: "Complète pour compter les doublons et les valeurs manquantes.", code: R`import numpy as np
import pandas as pd

df = pd.DataFrame({"a": [1, 1, 2, np.nan], "b": ["x", "x", "y", "z"]})
print(df.⟦duplicated⟧().sum(), df["a"].⟦isna⟧().sum())`, attendu: "1 1",
      explain: R`@@duplicated()@@ marque les lignes identiques à une ligne précédente ; @@isna()@@ les valeurs manquantes.` }
  ],
  "mc-04": [
    { type: "ligne", consigne: "On encode le logement séparément sur l'entraînement et le test. Le modèle recevrait des colonnes différentes : quelle ligne corriger ?", code: R`import pandas as pd

train = pd.DataFrame({"logement": ["locataire", "proprietaire", "heberge"]})
test = pd.DataFrame({"logement": ["locataire", "locataire"]})
X_tr = pd.get_dummies(train["logement"])
X_te = pd.get_dummies(test["logement"])
print(list(X_te.columns) == list(X_tr.columns))`, ligne: 6, correction: R`X_te = pd.get_dummies(test["logement"]).reindex(columns=X_tr.columns, fill_value=False)`, attendu: "True",
      explain: R`Le test n'a qu'une catégorie : @@get_dummies@@ n'y crée qu'une colonne. On aligne sur les colonnes apprises à l'entraînement, ou mieux, on utilise un @@OneHotEncoder@@ appris sur l'entraînement.` },
    { type: "sortie", consigne: "Target encoding lissé avec m = 2. Qu'affiche ce programme ?", code: R`n_c, moyenne_c = 2, 1.0
moyenne_globale, m = 0.25, 2
print((n_c * moyenne_c + m * moyenne_globale) / (n_c + m))`, reponse: "0.625",
      explain: R`(2 × 1 + 2 × 0,25) / 4 = 0,625 : avec deux exemples seulement, la catégorie est tirée à mi-chemin vers la moyenne globale.` }
  ],
  "mc-05": [
    { type: "ligne", consigne: "La mensualité d'un prêt de 20 000 $ à 6 % sur 60 mois vaut 386,66 $. Quelle ligne est fausse ?", code: R`montant, taux, duree = 20000, 6.0, 60
r = taux / 100 / 12
mensualite = montant * r / (1 - (1 + r) ** duree)
print(round(mensualite, 2))`, ligne: 3, correction: R`mensualite = montant * r / (1 - (1 + r) ** -duree)`, attendu: "386.66",
      explain: R`La formule de l'annuité utilise (1 + r)^(−n) : sans le signe moins, le dénominateur devient négatif et la mensualité aussi.` },
    { type: "trous", consigne: "Complète pour mettre à l'échelle sans fuite : apprendre sur l'entraînement, appliquer au test.", code: R`import numpy as np
from sklearn.preprocessing import StandardScaler

X_tr = np.array([[1.0], [3.0]])
X_te = np.array([[5.0]])
sc = StandardScaler()
print(sc.⟦fit_transform⟧(X_tr).ravel(), sc.⟦transform⟧(X_te).ravel())`, attendu: "[-1.  1.] [3.]",
      explain: R`Moyenne 2 et écart-type 1, appris sur l'entraînement seulement ; le test est transformé avec ces mêmes valeurs : (5 − 2) / 1 = 3.` }
  ],
  "mc-06": [
    { type: "ligne", consigne: "On veut la corrélation entre les colonnes numériques. Le code plante : quelle ligne corriger ?", code: R`import pandas as pd

df = pd.DataFrame({"a": [1, 2, 3, 4], "b": [2, 4, 6, 9], "ville": ["G", "M", "Q", "G"]})
c = df.corr()
print(round(float(c.loc["a", "b"]), 3))`, ligne: 4, correction: R`c = df.select_dtypes("number").corr()`, attendu: "0.994",
      explain: R`Depuis pandas 2, @@corr()@@ ne retire plus seul les colonnes de texte : on sélectionne les colonnes numériques (ou @@numeric_only=True@@).` }
  ],
  "mc-07": [
    { type: "ligne", consigne: "On calcule les poids de class_weight=\"balanced\" : n / (k · n_classe). Quelle ligne est fausse ?", code: R`import numpy as np

y = np.array([0] * 90 + [1] * 10)
n, k = len(y), 2
poids = {c: n / float(np.sum(y == c)) for c in [0, 1]}
print({c: round(p, 3) for c, p in poids.items()})`, ligne: 5, correction: R`poids = {c: n / (k * float(np.sum(y == c))) for c in [0, 1]}`, attendu: "{0: 0.556, 1: 5.0}",
      explain: R`On divise aussi par le nombre de classes k : ainsi, avec des classes équilibrées, tous les poids valent 1.` },
    { type: "trous", consigne: "Complète pour garder la même proportion de défauts dans l'entraînement et le test.", code: R`import numpy as np
from sklearn.model_selection import train_test_split

y = np.array([0] * 95 + [1] * 5)
X = np.arange(100).reshape(-1, 1)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, ⟦stratify⟧=y, random_state=0)
print(int(y_te.⟦sum⟧()))`, attendu: "1",
      explain: R`Avec @@stratify=y@@, 5 % des 20 exemples de test sont positifs : 1 défaut. Sans stratification, le test peut n'en contenir aucun.` }
  ],
  "mc-08": [
    { type: "ligne", consigne: "Ce calcul du R² donne un résultat faux sans lever d'erreur. Quelle ligne corriger ?", code: R`import numpy as np

y = np.array([3.0, 5.0, 7.0, 9.0])
pred = np.array([2.5, 5.5, 7.0, 10.0])
sce = ((y - pred) ** 2).sum()
sct = ((y - pred.mean()) ** 2).sum()
print(round(1 - sce / sct, 3))`, ligne: 6, correction: R`sct = ((y - y.mean()) ** 2).sum()`, attendu: "0.925",
      explain: R`La somme totale des carrés mesure la dispersion de y autour de <em>sa</em> moyenne : c'est la référence « prédire la moyenne ». Avec la moyenne des prédictions, le R² ne compare plus rien de sensé.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

y = np.array([10.0, 20.0, 30.0])
pred = np.full(3, y.mean())
print(1 - ((y - pred) ** 2).sum() / ((y - y.mean()) ** 2).sum())`, reponse: "0.0",
      explain: R`Prédire partout la moyenne donne exactement un R² de 0 : c'est la référence que tout modèle doit battre.` }
  ],
  "mc-09": [
    { type: "ligne", consigne: "Cette descente de gradient par mini-lots diverge (les poids deviennent nan), alors que le taux 0,5 convient à la MSE moyenne. Quelle ligne corriger ?", code: R`import numpy as np

x = np.linspace(0, 1, 200)
y = 3 * x + 1
A = np.column_stack([np.ones(200), x])
theta = np.zeros(2)
rng = np.random.default_rng(0)
for epoque in range(200):
    ordre = rng.permutation(200)
    for debut in range(0, 200, 20):
        i = ordre[debut:debut + 20]
        theta -= 0.5 * 2 * A[i].T @ (A[i] @ theta - y[i])
print(theta.round(1).tolist())`, ligne: 12, correction: R`        theta -= 0.5 * 2 / len(i) * A[i].T @ (A[i] @ theta - y[i])`, attendu: "[1.0, 3.0]",
      explain: R`Le gradient de la MSE est une <em>moyenne</em> : (2 / b) Aᵀ(Aθ − y). Sans diviser par la taille du lot, il est 20 fois trop grand, et le pas fait exploser les poids.` },
    { type: "trous", consigne: "Complète le nombre de pas de gradient effectués par époque.", code: R`import math

n, taille_lot = 1000, 64
pas_par_epoque = math.⟦ceil⟧(n / ⟦taille_lot⟧)
print(pas_par_epoque)`, attendu: "16",
      explain: R`15 lots complets de 64 et un dernier lot de 40 : 16 pas par époque.` }
  ],
  "mc-10": [
    { type: "ligne", consigne: "On compare la force de régularisation de deux modèles. Le code affirme que C = 0,01 régularise moins : quelle ligne est fausse ?", code: R`import numpy as np
from sklearn.linear_model import LogisticRegression

rng = np.random.default_rng(0)
X = rng.normal(size=(200, 3))
y = (X[:, 0] + rng.normal(0, 0.5, 200) > 0).astype(int)
fort = LogisticRegression(C=100).fit(X, y)
faible = LogisticRegression(C=0.01).fit(X, y)
print(np.abs(fort.coef_).sum() < np.abs(faible.coef_).sum())`, ligne: 9, correction: R`print(np.abs(fort.coef_).sum() > np.abs(faible.coef_).sum())`, attendu: "True",
      explain: R`C est l'inverse de la force de régularisation : C = 0,01 pénalise fortement et rétrécit les poids ; C = 100 laisse des poids plus grands.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np
from sklearn.linear_model import Lasso

X = np.array([[1.0, 0.0], [2.0, 0.0], [3.0, 0.0], [4.0, 0.0]])
y = 2 * X[:, 0]
print(Lasso(alpha=0.1).fit(X, y).coef_[1])`, reponse: "0.0",
      explain: R`La deuxième variable est toujours nulle : elle n'apporte rien, et Lasso met son coefficient exactement à 0.` }
  ],
  "mc-11": [
    { type: "ligne", consigne: "Cette softmax renvoie des nan sur de grands scores. Quelle ligne corriger pour la rendre stable ?", code: R`import numpy as np

def softmax(z):
    e = np.exp(z)
    return e / e.sum()

print(softmax(np.array([1000.0, 1001.0])).round(3).tolist())`, ligne: 4, correction: R`    e = np.exp(z - z.max())`, attendu: "[0.269, 0.731]",
      explain: R`exp(1000) dépasse la capacité d'un float : inf / inf = nan. Soustraire le maximum ne change pas la softmax (le facteur se simplifie) et garde les exponentielles entre 0 et 1.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

z = np.array([0.0, np.log(3)])
p = 1 / (1 + np.exp(-z))
print(p.round(2).tolist())`, reponse: "[0.5, 0.75]",
      explain: R`σ(0) = 0,5 ; un score log(3) correspond à une cote de 3 contre 1, soit p = 3 / 4.` }
  ],
  "sk-02": [
    { type: "ligne", consigne: "Le k-NN donne de mauvais résultats : le revenu, en dollars, écrase l'âge dans les distances. Quelle ligne corriger ?", code: R`import numpy as np
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X = np.array([[25, 40000], [30, 41000], [60, 40500], [65, 41500]], dtype=float)
y = np.array([0, 0, 1, 1])
knn = make_pipeline(KNeighborsClassifier(n_neighbors=1))
knn.fit(X, y)
print(knn.predict([[62, 40100]]).tolist())`, ligne: 8, correction: R`knn = make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=1))`, attendu: "[1]",
      explain: R`Sans mise à l'échelle, une différence de 400 $ pèse plus que 30 ans d'écart : le plus proche voisin est la personne de 25 ans. Standardisé, l'âge compte enfin.` }
  ],
  "mc-12": [
    { type: "ligne", consigne: "Un mot jamais vu dans les messages normaux annule leur probabilité. Quelle ligne corriger ?", code: R`from sklearn.feature_extraction.text import CountVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline

textes = ["gratuit cliquez", "gratuit prime", "projet demain", "rapport projet demain"]
classes = ["spam", "spam", "normal", "normal"]
nb = make_pipeline(CountVectorizer(), MultinomialNB(alpha=1e-10, force_alpha=True))
nb.fit(textes, classes)
print(nb.predict_proba(["projet gratuit demain"]).round(2).tolist())`, ligne: 7, correction: R`nb = make_pipeline(CountVectorizer(), MultinomialNB(alpha=1.0))`, attendu: "[[0.69, 0.31]]",
      explain: R`Avec un lissage quasi nul, « gratuit », absent des messages normaux, rend leur probabilité presque nulle, malgré « projet » et « demain ». Le lissage de Laplace (alpha = 1) garde une probabilité raisonnable.` }
  ],
  "mc-13": [
    { type: "ligne", consigne: "La perte charnière doit être nulle pour un point bien classé hors de la marge. Quelle ligne est fausse ?", code: R`import numpy as np

w, b = np.array([1.0, 1.0]), -3.0
X = np.array([[3.0, 3.0], [1.0, 1.2]])
y = np.array([1, -1])
pertes = 1 - y * (X @ w + b)
print(pertes.round(2).tolist())`, ligne: 6, correction: R`pertes = np.maximum(0, 1 - y * (X @ w + b))`, attendu: "[0.0, 0.2]",
      explain: R`La perte charnière est max(0, 1 − y·f(x)) : sans le max, un point bien classé loin de la marge reçoit une perte négative et « récompense » le modèle.` },
    { type: "trous", consigne: "Complète pour une SVM à noyau gaussien, après mise à l'échelle.", code: R`from sklearn.datasets import make_circles
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

X, y = make_circles(n_samples=200, noise=0.05, factor=0.4, random_state=0)
m = make_pipeline(⟦StandardScaler⟧(), SVC(kernel="⟦rbf⟧")).fit(X, y)
print(m.score(X, y) > 0.95)`, attendu: "True",
      explain: R`Le noyau RBF (gaussien) trace une frontière circulaire ; la standardisation met les deux axes à la même échelle.` }
  ],
  "mc-14": [
    { type: "ligne", consigne: "L'indice de Gini d'un nœud avec 8 défauts et 2 non-défauts vaut 0,32. Quelle ligne est fausse ?", code: R`import numpy as np

y = np.array([1] * 8 + [0] * 2)
_, comptes = np.unique(y, return_counts=True)
p = comptes / comptes.sum()
gini = 1 - np.sum(p)
print(round(float(gini), 2))`, ligne: 6, correction: R`gini = 1 - np.sum(p ** 2)`, attendu: "0.32",
      explain: R`Gini = 1 − Σ pₖ². Sans le carré, la somme des parts vaut toujours 1 et l'indice est toujours 0.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`from sklearn.tree import DecisionTreeClassifier

X = [[1], [2], [3], [10], [11], [12]]
y = [0, 0, 0, 1, 1, 1]
a = DecisionTreeClassifier(random_state=0).fit(X, y)
print(a.get_depth(), a.tree_.threshold[0])`, reponse: "1 6.5",
      explain: R`Une seule coupure suffit à séparer parfaitement les deux groupes ; le seuil est au milieu de 3 et 10.` }
  ],
  "sk-06": [
    { type: "ligne", consigne: "Les variables 2 à 4 sont du bruit pur, mais le code leur trouve de l'importance : elle est mesurée sur les mauvaises données. Quelle ligne corriger ?", code: R`import numpy as np
from sklearn.datasets import make_classification
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.model_selection import train_test_split

X, y = make_classification(n_samples=600, n_features=5, n_informative=2, n_redundant=0, shuffle=False, random_state=0)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, random_state=0)
foret = RandomForestClassifier(n_estimators=100, random_state=0).fit(X_tr, y_tr)
perm = permutation_importance(foret, X_tr, y_tr, n_repeats=10, random_state=0)
print(perm.importances_mean[2:].max() < 0.01)`, ligne: 10, correction: R`perm = permutation_importance(foret, X_te, y_te, n_repeats=10, random_state=0)`, attendu: "True",
      explain: R`Sur l'entraînement, la forêt a mémorisé les données : mélanger une variable semble la faire beaucoup souffrir. L'importance par permutation se mesure sur des données de validation ou de test.` },
    { type: "sortie", consigne: "Qu'affiche ce programme (arrondi au centième) ?", code: R`n = 1000
print(round((1 - 1 / n) ** n, 2))`, reponse: "0.37",
      explain: R`Probabilité qu'une ligne ne soit jamais tirée en n tirages avec remise : (1 − 1/n)ⁿ → e⁻¹ ≈ 0,368. C'est la part « hors du sac » qui sert au score OOB.` }
  ],
  "mc-15": [
    { type: "ligne", consigne: "Ce gradient boosting n'apprend rien au-delà du premier arbre. Quelle ligne corriger ?", code: R`import numpy as np
from sklearn.tree import DecisionTreeRegressor

rng = np.random.default_rng(0)
x = rng.uniform(0, 1, (200, 1))
y = np.sin(6 * x[:, 0])
F = np.full(200, y.mean())
for _ in range(100):
    arbre = DecisionTreeRegressor(max_depth=2).fit(x, y)
    F += 0.1 * arbre.predict(x)
print(round(float(np.mean((y - F) ** 2)), 2) < 0.01)`, ligne: 9, correction: R`    arbre = DecisionTreeRegressor(max_depth=2).fit(x, y - F)`, attendu: "True",
      explain: R`Chaque arbre doit apprendre les résidus du modèle courant, y − F. En apprenant y à chaque tour, on ajoute cent fois la même correction, et F dépasse sa cible.` },
    { type: "trous", consigne: "Complète la mise à jour du gradient boosting.", code: R`import numpy as np

y = np.array([3.0, 5.0])
F = np.full(2, y.⟦mean⟧())
correction = np.array([-1.0, 1.0])
eta = 0.5
F = F ⟦+⟧ eta * correction
print(F.tolist())`, attendu: "[3.5, 4.5]",
      explain: R`F₀ est la moyenne (4) ; on ajoute la correction de l'arbre, multipliée par le taux d'apprentissage.` }
  ],
  "mc-16": [
    { type: "ligne", consigne: "Le nombre d'arbres est choisi par arrêt précoce… en regardant le jeu de test. Quelle ligne corriger ?", code: R`import xgboost as xgb
from sklearn.datasets import make_classification
from sklearn.model_selection import train_test_split

X, y = make_classification(n_samples=1500, random_state=0)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, random_state=0)
X_fit, X_val, y_fit, y_val = train_test_split(X_tr, y_tr, test_size=0.25, random_state=0)
m = xgb.XGBClassifier(n_estimators=500, learning_rate=0.1, early_stopping_rounds=20, eval_metric="logloss", random_state=0)
m.fit(X_fit, y_fit, eval_set=[(X_te, y_te)], verbose=False)
print(m.best_iteration)`, ligne: 9, correction: R`m.fit(X_fit, y_fit, eval_set=[(X_val, y_val)], verbose=False)`, attendu: "37",
      explain: R`L'arrêt précoce est une sélection d'hyperparamètre : il se fait sur la validation. Le test, intact, ne sert qu'à la mesure finale. Le nombre d'arbres retenu change (41 avec le test, 37 avec la validation) : le score sur le test aurait été optimiste.` }
  ],
  "mc-17": [
    { type: "ligne", consigne: "On construit les variables du méta-modèle d'un stacking. Quelle ligne introduit une fuite ?", code: R`import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import cross_val_predict
from sklearn.tree import DecisionTreeClassifier

X, y = load_breast_cancer(return_X_y=True)
arbre = DecisionTreeClassifier(random_state=0)
meta_x = arbre.fit(X, y).predict_proba(X)[:, 1]
print(np.mean((meta_x > 0.5) == y) < 1.0)`, ligne: 8, correction: R`meta_x = cross_val_predict(arbre, X, y, cv=5, method="predict_proba")[:, 1]`, attendu: "True",
      explain: R`Prédit sur ses propres données d'entraînement, l'arbre est parfait (exactitude 1,0) : le méta-modèle lui ferait une confiance aveugle. Les prédictions hors pli montrent ses vraies erreurs.` }
  ],
  "mc-18": [
    { type: "ligne", consigne: "La mise à jour des centres de k-means est fausse : quelle ligne ?", code: R`import numpy as np

X = np.array([[0.0, 0.0], [0.0, 2.0], [10.0, 0.0], [10.0, 2.0]])
centres = np.array([[1.0, 1.0], [9.0, 1.0]])
etiquettes = np.linalg.norm(X[:, None] - centres[None], axis=2).argmin(axis=1)
centres = np.array([X[etiquettes == k].sum(axis=0) for k in range(2)])
print(centres.tolist())`, ligne: 6, correction: R`centres = np.array([X[etiquettes == k].mean(axis=0) for k in range(2)])`, attendu: "[[0.0, 1.0], [10.0, 1.0]]",
      explain: R`Chaque centre devient la <em>moyenne</em> de ses points, ce qui minimise l'inertie du groupe. La somme dépend du nombre de points.` },
    { type: "sortie", consigne: "Silhouette d'un point : distance moyenne à son groupe a = 1, au groupe voisin b = 4. Qu'affiche ce programme ?", code: R`a, b = 1.0, 4.0
print((b - a) / max(a, b))`, reponse: "0.75",
      explain: R`s = (b − a) / max(a, b) = 3 / 4 : le point est nettement plus proche de son groupe que du voisin.` }
  ],
  "mc-19": [
    { type: "ligne", consigne: "DBSCAN met tout dans un seul groupe : eps a été choisi sur des variables d'échelles très différentes. Quelle ligne corriger ?", code: R`import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.preprocessing import StandardScaler

rng = np.random.default_rng(0)
X = np.r_[rng.normal([0, 0], [1, 1000], (50, 2)), rng.normal([10, 0], [1, 1000], (50, 2))]
Z = X
etiquettes = DBSCAN(eps=0.5, min_samples=5).fit_predict(Z)
print(len(set(etiquettes) - {-1}))`, ligne: 7, correction: R`Z = StandardScaler().fit_transform(X)`, attendu: "2",
      explain: R`eps est une distance : sans mise à l'échelle, la seconde variable (en milliers) écrase la première, celle qui sépare les groupes. Standardisées, les deux comptent.` }
  ],
  "mc-20": [
    { type: "ligne", consigne: "L'étape E calcule les responsabilités de deux composantes. Elles ne somment pas à 1 : quelle ligne corriger ?", code: R`import numpy as np
from scipy.stats import norm

x = np.array([0.0, 1.0, 5.0])
poids, mu, sigma = np.array([0.5, 0.5]), np.array([0.0, 5.0]), np.array([1.0, 1.0])
dens = poids * norm.pdf(x[:, None], mu, sigma)
r = dens / dens.sum(axis=0, keepdims=True)
print(r.sum(axis=1).round(3).tolist())`, ligne: 7, correction: R`r = dens / dens.sum(axis=1, keepdims=True)`, attendu: "[1.0, 1.0, 1.0]",
      explain: R`Pour chaque point (ligne), les responsabilités se partagent entre les composantes (colonnes) : on normalise par la somme de la ligne, axis=1.` }
  ],
  "mc-21": [
    { type: "ligne", consigne: "Cette PCA « à la main » donne une première composante qui pointe vers la moyenne des données. Quelle ligne corriger ?", code: R`import numpy as np

rng = np.random.default_rng(0)
X = rng.normal([100, 50], [1, 5], (300, 2))
Xc = X
U, s, Vt = np.linalg.svd(Xc, full_matrices=False)
print(abs(Vt[0, 1]) > 0.99)`, ligne: 5, correction: R`Xc = X - X.mean(axis=0)`, attendu: "True",
      explain: R`Sans centrage, la SVD capte d'abord la position moyenne du nuage (dominée par 100) au lieu de la direction de plus grande variance (la seconde variable, d'écart-type 5).` },
    { type: "trous", consigne: "Complète pour garder 95 % de la variance avec une PCA.", code: R`import numpy as np
from sklearn.decomposition import PCA

X = np.random.default_rng(0).normal(size=(200, 10)) @ np.diag([10, 5, 1, 1, 1, 0.1, 0.1, 0.1, 0.1, 0.1])
pca = PCA(n_components=⟦0.95⟧).fit(X)
print(pca.⟦n_components_⟧ <= 5)`, attendu: "True",
      explain: R`Un n_components entre 0 et 1 demande la plus petite PCA qui garde cette part de la variance ; n_components_ donne le nombre de composantes retenues.` }
  ],
  "mc-22": [
    { type: "ligne", consigne: "On veut les 3 demandes les plus anormales selon l'Isolation Forest. Le code renvoie les plus normales : quelle ligne corriger ?", code: R`import numpy as np
from sklearn.ensemble import IsolationForest

rng = np.random.default_rng(0)
X = np.r_[rng.normal(0, 1, (200, 2)), [[8.0, 8.0], [-7.0, 9.0], [9.0, -8.0]]]
score = IsolationForest(random_state=0).fit(X).score_samples(X)
top = np.argsort(-score)[:3]
print(sorted(top.tolist()))`, ligne: 7, correction: R`top = np.argsort(score)[:3]`, attendu: "[200, 201, 202]",
      explain: R`Dans scikit-learn, score_samples est plus <em>bas</em> pour les points anormaux : on trie par ordre croissant.` }
  ],
  "mc-23": [
    { type: "ligne", consigne: "Ce R² paraît excellent. Quelle ligne est fausse ?", code: R`import numpy as np

y = np.array([3.0, 5.0, 7.0, 9.0])
p = np.array([2.5, 5.5, 6.5, 9.5])
sse = np.sum((y - p) ** 2)
sst = np.sum(y ** 2)
print(round(1 - sse / sst, 3))`, ligne: 6, correction: R`sst = np.sum((y - y.mean()) ** 2)`, attendu: "0.95",
      explain: R`Le R² compare l'erreur du modèle à celle de la <em>moyenne</em> : la somme des carrés totale se calcule sur y − ȳ, pas sur y. Sans centrage, presque tout modèle paraît excellent.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

y = np.array([1.0, 2.0, 3.0, 100.0])
print(np.median(y), np.mean(np.abs(y - np.median(y))))`, reponse: "2.5 25.0",
      explain: R`La médiane de 4 valeurs est la moyenne des deux du milieu, 2,5. Écarts absolus : 1,5 + 0,5 + 0,5 + 97,5 = 100, divisé par 4. La médiane minimise la MAE, mais la valeur 100 pèse quand même sur l'erreur.` }
  ],
  "mc-24": [
    { type: "ligne", consigne: "L'AUC annoncée sous-estime le modèle. Quelle ligne corriger ?", code: R`from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split

X, y = load_breast_cancer(return_X_y=True)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, random_state=0)
m = LogisticRegression(max_iter=5000).fit(X_tr, y_tr)
print(roc_auc_score(y_te, m.predict(X_te)) > 0.99)`, ligne: 9, correction: R`print(roc_auc_score(y_te, m.predict_proba(X_te)[:, 1]) > 0.99)`, attendu: "True",
      explain: R`@@predict@@ renvoie des 0 et des 1 : l'AUC n'évalue alors qu'un seul seuil. Elle se calcule sur les scores, @@predict_proba(...)[:, 1]@@.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`from sklearn.metrics import roc_auc_score

print(roc_auc_score([0, 0, 1, 1], [0.1, 0.4, 0.35, 0.8]))`, reponse: "0.75",
      explain: R`4 paires (positif, négatif) : 0,35 > 0,1 oui, 0,35 > 0,4 non, 0,8 > 0,1 oui, 0,8 > 0,4 oui. 3 sur 4 bien ordonnées.` }
  ],
  "mc-25": [
    { type: "ligne", consigne: "On trace la courbe de fiabilité de probabilités parfaitement calibrées. Le code plante : quelle ligne corriger ?", code: R`import numpy as np
from sklearn.calibration import calibration_curve

rng = np.random.default_rng(0)
p = rng.uniform(0, 1, 2000)
y = (rng.uniform(size=2000) < p).astype(int)
frequence, moyenne = calibration_curve(p, y, n_bins=4)
print(np.round(frequence, 1).tolist())`, ligne: 7, correction: R`frequence, moyenne = calibration_curve(y, p, n_bins=4)`, attendu: "[0.1, 0.4, 0.6, 0.9]",
      explain: R`Comme toutes les métriques de scikit-learn, @@calibration_curve@@ prend d'abord les vraies valeurs, puis les probabilités. Sur des probabilités calibrées, la fréquence observée suit le centre de chaque intervalle.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`from sklearn.metrics import brier_score_loss

print(brier_score_loss([0, 1, 1, 0], [0.5, 0.5, 0.5, 0.5]))`, reponse: "0.25",
      explain: R`Chaque écart vaut 0,5, son carré 0,25. Un modèle qui répond toujours 50 % a un Brier de 0,25 sur des classes équilibrées : c'est la référence à battre.` }
  ],
  "mc-26": [
    { type: "ligne", consigne: "Chaque patient a 5 lignes ; on veut évaluer sur des patients jamais vus. Le code plante : quelle ligne corriger ?", code: R`import numpy as np
from sklearn.model_selection import GroupKFold, cross_val_score
from sklearn.tree import DecisionTreeClassifier

rng = np.random.default_rng(0)
groupes = np.repeat(np.arange(20), 5)
X = rng.normal(size=(20, 3))[groupes] + 0.1 * rng.normal(size=(100, 3))
y = rng.integers(0, 2, 20)[groupes]
score = cross_val_score(DecisionTreeClassifier(random_state=0), X, y, cv=GroupKFold(5)).mean()
print(score < 0.75)`, ligne: 9, correction: R`score = cross_val_score(DecisionTreeClassifier(random_state=0), X, y, cv=GroupKFold(5), groups=groupes).mean()`, attendu: "True",
      explain: R`@@GroupKFold@@ a besoin de savoir à quel groupe appartient chaque ligne : on le lui passe par @@groups=@@. Sans patient commun entre entraînement et test, le score retombe près du hasard.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`from sklearn.model_selection import TimeSeriesSplit

print([len(tr) for tr, te in TimeSeriesSplit(n_splits=3, test_size=1).split(range(6))])`, reponse: "[3, 4, 5]",
      explain: R`Les tests sont les 3 dernières lignes, une par pli ; l'entraînement contient tout ce qui précède : 3, puis 4, puis 5 lignes.` }
  ],
  "mc-27": [
    { type: "ligne", consigne: "La recherche refuse le paramètre. Quelle ligne corriger ?", code: R`from sklearn.datasets import load_iris
from sklearn.model_selection import GridSearchCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

X, y = load_iris(return_X_y=True)
pipe = make_pipeline(StandardScaler(), SVC())
recherche = GridSearchCV(pipe, {"C": [0.1, 1, 10]}, cv=5).fit(X, y)
print(sorted(recherche.best_params_))`, ligne: 9, correction: R`recherche = GridSearchCV(pipe, {"svc__C": [0.1, 1, 10]}, cv=5).fit(X, y)`, attendu: "['svc__C']",
      explain: R`Dans un Pipeline, un paramètre se désigne par le nom de l'étape, deux tirets bas, puis le paramètre. @@make_pipeline@@ nomme les étapes d'après leur classe en minuscules : @@svc@@.` },
    { type: "ligne", consigne: "On veut tirer C entre 10⁻³ et 10³ en donnant sa chance à chaque ordre de grandeur. Quelle ligne corriger ?", code: R`import numpy as np
from scipy.stats import uniform, loguniform

tirages = uniform(1e-3, 1e3).rvs(1000, random_state=0)
print(np.mean(tirages < 1) > 0.3)`, ligne: 4, correction: R`tirages = loguniform(1e-3, 1e3).rvs(1000, random_state=0)`, attendu: "True",
      explain: R`En uniforme, 0,1 % des tirages seulement tombent sous 1. En log-uniforme, la moitié : 3 ordres de grandeur sur 6.` }
  ],
  "mc-28": [
    { type: "ligne", consigne: "Seule la colonne 0 compte, mais une colonne de bruit paraît importante. Quelle ligne corriger ?", code: R`import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.model_selection import train_test_split

rng = np.random.default_rng(0)
X = rng.normal(size=(600, 3))
y = ((X[:, 0] > 0) ^ (rng.uniform(size=600) < 0.2)).astype(int)     # colonne 0 + 20 % d'étiquettes inversées
X_tr, X_te, y_tr, y_te = train_test_split(X, y, random_state=0)
m = RandomForestClassifier(n_estimators=100, random_state=0).fit(X_tr, y_tr)
imp = permutation_importance(m, X_tr, y_tr, n_repeats=10, random_state=0)
print(imp.importances_mean[1:].max() < 0.05)`, ligne: 11, correction: R`imp = permutation_importance(m, X_te, y_te, n_repeats=10, random_state=0)`, attendu: "True",
      explain: R`Sur l'entraînement, la forêt a mémorisé le bruit avec les colonnes inutiles : les mélanger lui fait perdre des points. Sur le test, elles n'apportent rien : leur importance retombe près de zéro (0,18 sur l'entraînement, moins de 0,03 sur le test).` },
    { type: "sortie", consigne: "Valeur moyenne du modèle 0,2 (en logit), valeurs SHAP d'un dossier 0,3 et −0,1. Qu'affiche ce programme ?", code: R`base, contributions = 0.2, [0.3, -0.1]
print(round(base + sum(contributions), 2))`, reponse: "0.4",
      explain: R`Additivité de SHAP : la prédiction du dossier est la valeur moyenne plus la somme de ses contributions.` }
  ],
  "mc-29": [
    { type: "ligne", consigne: "On veut retirer la saison annuelle d'une série mensuelle. Quelle ligne corriger ?", code: R`import pandas as pd
from statsmodels.tsa.stattools import adfuller

df = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"])
mois = df.set_index("date")["temp_max"].resample("MS").mean()
sans_saison = mois.diff(1).dropna()
print(len(sans_saison), adfuller(sans_saison)[1] < 0.05)`, ligne: 6, correction: R`sans_saison = mois.diff(12).dropna()`, attendu: "36 True",
      explain: R`@@diff(1)@@ retire une tendance ; une saison de 12 mois se retire par @@diff(12)@@, y_t − y_{t−12}. On perd les 12 premiers mois.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`from statsmodels.tsa.stattools import acf

print(round(float(acf([1, -1, 1, -1], nlags=1)[1]), 2))`, reponse: "-0.75",
      explain: R`Moyenne 0 ; Σ y_t y_{t+1} = −1 − 1 − 1 = −3 sur 3 paires, divisé par Σ y² = 4 : −0,75. Le dénominateur porte sur toute la série.` }
  ],
  "mc-30": [
    { type: "ligne", consigne: "La prévision naïve saisonnière doit répéter la dernière année connue. Quelle ligne corriger ?", code: R`import numpy as np
import pandas as pd

df = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"])
mois = df.set_index("date")["temp_max"].resample("MS").mean()
train, test = mois[:36], mois[36:]
prevision = train.iloc[:12].values
print(round(np.abs(test.values - prevision).mean(), 2))`, ligne: 7, correction: R`prevision = train.iloc[-12:].values`, attendu: "1.58",
      explain: R`@@iloc[:12]@@ prend la première année (2012) ; la naïve saisonnière utilise la plus récente, @@iloc[-12:]@@.` },
    { type: "trous", consigne: "Complète pour que SARIMA soit exactement la prévision naïve saisonnière.", code: R`import numpy as np
import pandas as pd
import warnings
from statsmodels.tsa.arima.model import ARIMA

warnings.filterwarnings("ignore")
df = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"])
mois = df.set_index("date")["temp_max"].resample("MS").mean()
train = mois[:36]
m = ARIMA(train, order=(0, 0, 0), seasonal_order=(0, ⟦1⟧, 0, ⟦12⟧)).fit()
print(np.allclose(m.forecast(12).values, train.iloc[-12:].values))`, attendu: "True",
      explain: R`Une différence saisonnière (D = 1) de période m = 12 et aucun autre terme : y_t − y_{t−12} est un bruit, et la meilleure prévision est la valeur de l'an passé.` }
  ],
  "mc-31": [
    { type: "ligne", consigne: "Cette erreur de prévision est trop belle pour être vraie. Quelle ligne contient la fuite ?", code: R`import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.model_selection import TimeSeriesSplit, cross_val_score

t = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"]).set_index("date")["temp_max"]
X = pd.DataFrame({"veille": t.shift(1), "avant_veille": t.shift(2), "moy_3j": t.rolling(3).mean()})
d = X.assign(cible=t).dropna()
mae = -cross_val_score(Ridge(1e-6), d.drop(columns="cible"), d["cible"], cv=TimeSeriesSplit(5, test_size=180), scoring="neg_mean_absolute_error").mean()
print(mae > 1)`, ligne: 6, correction: R`X = pd.DataFrame({"veille": t.shift(1), "avant_veille": t.shift(2), "moy_3j": t.shift(1).rolling(3).mean()})`, attendu: "True",
      explain: R`Une moyenne glissante non décalée contient la valeur du jour : avec la veille et l'avant-veille, la régression retrouve la cible exactement. Il faut décaler avant de moyenner.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import pandas as pd

s = pd.Series([1.0, 2.0, 3.0, 4.0])
print(s.shift(1).rolling(2).mean().tolist())`, reponse: "[nan, nan, 1.5, 2.5]",
      explain: R`Après le décalage : [nan, 1, 2, 3]. La moyenne sur 2 demande deux valeurs : nan, nan, (1 + 2) / 2, (2 + 3) / 2. La ligne 3 ne voit que les valeurs 1 et 2, jamais la sienne.` }
  ],
  "mc-32": [
    { type: "ligne", consigne: "Accepter un mauvais payeur coûte 5, refuser un bon client coûte 1. Quelle ligne corriger ?", code: R`import numpy as np

def cout_moyen(y, p, seuil):
    refuse = p >= seuil
    return (np.sum(~refuse & (y == 1)) + 5 * np.sum(refuse & (y == 0))) / len(y)

y = np.array([1, 0, 0, 1, 1])
p = np.array([0.9, 0.2, 0.6, 0.3, 0.1])
print(cout_moyen(y, p, 0.5))`, ligne: 5, correction: R`    return (5 * np.sum(~refuse & (y == 1)) + np.sum(refuse & (y == 0))) / len(y)`, attendu: "2.2",
      explain: R`Le coefficient 5 porte sur les mauvais payeurs <em>acceptés</em> (non refusés et y = 1) : 2 × 5 + 1 bon client refusé = 11, sur 5 dossiers.` },
    { type: "sortie", consigne: "Probabilités calibrées, coût 5 pour un mauvais payeur accepté, 1 pour un bon client refusé. Quel seuil de refus ?", code: R`c_fn, c_fp = 5, 1
print(round(c_fp / (c_fp + c_fn), 3))`, reponse: "0.167",
      explain: R`On refuse dès que p · C_FN ≥ (1 − p) · C_FP, soit p ≥ C_FP / (C_FP + C_FN) = 1/6.` }
  ],
  "sk-01": [
    { type: "ligne", consigne: "On mesure l'erreur du modèle sur le jeu de test. Le code plante : quelle ligne corriger ?", code: R`import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error

df = pd.read_csv("data/penguins.csv").dropna(subset=["flipper_length_mm", "body_mass_g"])
X_train, X_test, y_train, y_test = train_test_split(df[["flipper_length_mm"]], df["body_mass_g"], test_size=0.25, random_state=42)
modele = LinearRegression().fit(X_train, y_train)
print(250 < mean_absolute_error(y_train, modele.predict(X_test)) < 320)`, ligne: 9, correction: R`print(250 < mean_absolute_error(y_test, modele.predict(X_test)) < 320)`, attendu: "True",
      explain: R`Les vraies valeurs et les prédictions doivent venir du même jeu : ici le test (86 lignes), pas l'entraînement (256).` }
  ],
  "sk-04": [
    { type: "ligne", consigne: "En production arrive l'île « Anvers », absente de l'entraînement. Quelle ligne corriger pour ne pas planter ?", code: R`import pandas as pd
from sklearn.preprocessing import OneHotEncoder

train = pd.DataFrame({"island": ["Biscoe", "Dream", "Torgersen"]})
enc = OneHotEncoder(sparse_output=False)
enc.fit(train)
print(enc.transform(pd.DataFrame({"island": ["Anvers"]})).tolist())`, ligne: 5, correction: R`enc = OneHotEncoder(handle_unknown="ignore", sparse_output=False)`, attendu: "[[0.0, 0.0, 0.0]]",
      explain: R`Par défaut, une catégorie inconnue lève une erreur. Avec @@handle_unknown="ignore"@@, toutes ses colonnes valent 0.` }
  ],
  "sk-07": [
    { type: "ligne", consigne: "Sur des données de pur hasard, ce code annonce un modèle meilleur que le hasard. Quelle ligne contient la fuite ?", code: R`import numpy as np
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline

rng = np.random.default_rng(4)
X, y = rng.normal(size=(100, 2000)), rng.integers(0, 2, 100)
modele = make_pipeline(SelectKBest(f_classif, k=20), LogisticRegression(max_iter=1000))
score = cross_val_score(modele, SelectKBest(f_classif, k=20).fit_transform(X, y), y, cv=5).mean()
print(score < 0.7)`, ligne: 10, correction: R`score = cross_val_score(modele, X, y, cv=5).mean()`, attendu: "True",
      explain: R`La sélection est faite une première fois sur toutes les données, plis de validation compris : le Pipeline ne peut plus rien protéger. On lui passe les données brutes.` }
  ]
};
