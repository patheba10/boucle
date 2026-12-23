/* Cours Machine Learning — section Cadre : types d'apprentissage, perte et risque empirique ; biais-variance,
   sous-apprentissage et surapprentissage, courbes d'apprentissage. La leçon sk-01 (premier modèle) s'y insère. */
const R = String.raw;

export const SETUP_ML = R`<p>Dans le navigateur, scikit-learn, pandas et NumPy se chargent tout seuls (quelques secondes au premier lancement). Sur ta machine, dans un environnement virtuel :</p>
~~~ps
pip install scikit-learn pandas matplotlib
python -c "import sklearn; print(sklearn.__version__)"
~~~
<p>Ce cours suppose le cours « Maths pour le ML » (gradient, probabilités, maximum de vraisemblance) et les bases de pandas. Les données de prêts (@@data/prets.csv@@) sont <strong>fictives</strong>, générées pour Boucle avec les défauts des vraies données : valeurs manquantes, aberrantes, doublons, classes déséquilibrées.</p>`;

export default [
  {
    id: "mc-01", section: "Cadre", title: "Types d'apprentissage, perte et risque empirique", xp: 80, setup: SETUP_ML,
    theory: R`<p><strong>Intuition.</strong> Un modèle de ML est une fonction qu'on ne programme pas à la main : on lui montre des exemples et un algorithme règle ses paramètres pour qu'elle se trompe le moins possible. Tout le vocabulaire du domaine découle de trois questions : quelles données a-t-on, que doit-on prédire, et comment mesure-t-on l'erreur ?</p>
<table><tr><th>Type</th><th>Données</th><th>But</th><th>Exemples</th></tr>
<tr><td><strong>Supervisé</strong> (supervised)</td><td>des entrées X et la bonne réponse y</td><td><em>Régression</em> si y est un nombre, <em>classification</em> si c'est une catégorie</td><td>prédire un défaut de paiement (classification), un prix (régression)</td></tr>
<tr><td><strong>Non supervisé</strong> (unsupervised)</td><td>X seulement</td><td>trouver une structure : groupes, directions, anomalies</td><td>segmenter des clients, compresser des variables (PCA), détecter des fraudes</td></tr>
<tr><td><strong>Semi-supervisé</strong> (semi-supervised)</td><td>peu d'exemples étiquetés, beaucoup sans étiquette</td><td>profiter des données non étiquetées, moins chères</td><td>classer des documents quand l'étiquetage coûte un expert</td></tr>
<tr><td><strong>Par renforcement</strong> (reinforcement learning)</td><td>un agent agit, reçoit des récompenses</td><td>maximiser la récompense cumulée</td><td>robots, jeux, RLHF pour aligner un LLM (module 3)</td></tr></table>
<p><strong>Formalisation (apprentissage supervisé).</strong></p>
~~~text
modèle               ŷ = f_θ(x)            θ : les paramètres appris (poids, seuils d'un arbre…)
perte                ℓ(y, ŷ) ≥ 0           le coût d'une erreur sur un exemple
risque (vrai)        R(f) = E[ℓ(y, f(x))]  l'erreur moyenne sur toutes les données possibles : inconnue
risque empirique     R̂(f) = (1/n) Σ ℓ(yᵢ, f(xᵢ))   l'erreur moyenne sur l'échantillon d'entraînement
minimisation du risque empirique (ERM)   θ̂ = argmin R̂(f_θ)     (souvent + une pénalité : la régularisation)
écart de généralisation  R(f̂) − R̂(f̂)    ce que l'on mesure sur des données jamais vues
~~~
<table><tr><th>Perte</th><th>Formule</th><th>Utilisée pour</th><th>Remarque</th></tr>
<tr><td>Quadratique</td><td>(y − ŷ)²</td><td>régression (MSE)</td><td>punit fort les grosses erreurs ; bruit normal (ma-08)</td></tr>
<tr><td>Absolue</td><td>|y − ŷ|</td><td>régression (MAE)</td><td>robuste aux valeurs extrêmes, prédit la médiane</td></tr>
<tr><td>0-1</td><td>1 si ŷ ≠ y, sinon 0</td><td>mesurer une classification</td><td>pas dérivable : on ne l'optimise jamais directement</td></tr>
<tr><td>Log-loss (entropie croisée)</td><td>−[y log p + (1 − y) log(1 − p)]</td><td>classification probabiliste</td><td>régression logistique, réseaux ; punit les erreurs sûres d'elles</td></tr>
<tr><td>Charnière (hinge)</td><td>max(0, 1 − y·s), y ∈ {−1, 1}</td><td>SVM</td><td>nulle au-delà de la marge</td></tr></table>
~~~py
import numpy as np

y_reel = np.array([200.0, 150.0, 320.0, 90.0])          # régression : des loyers d'appoint, en $
y_pred = np.array([210.0, 140.0, 250.0, 95.0])
print("MSE", ((y_reel - y_pred) ** 2).mean(), "MAE", np.abs(y_reel - y_pred).mean())

defaut = np.array([1, 0, 0, 1, 0])                      # classification : probabilité de défaut prédite
proba = np.array([0.8, 0.1, 0.4, 0.3, 0.05])
classe = (proba >= 0.5).astype(int)
print("erreur 0-1", (classe != defaut).mean())
p = np.clip(proba, 1e-15, 1 - 1e-15)
print("log-loss", round(float(-np.mean(defaut * np.log(p) + (1 - defaut) * np.log(1 - p))), 4))
~~~
<p>La MSE est dominée par la seule grosse erreur (70 $) ; la MAE la pèse comme les autres. La log-loss distingue deux modèles qui ont la même erreur 0-1 mais pas la même confiance : c'est pourquoi on l'optimise.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Minimiser le risque empirique n'est pas le but : un modèle qui apprend par cœur a un risque empirique nul et généralise mal. Le but est le risque <em>vrai</em>, qu'on estime sur des données de validation et de test.</li>
<li>La perte d'entraînement (dérivable, ex. log-loss) et la métrique métier (rappel, coût d'un défaut) ne sont pas la même chose : on optimise l'une, on décide avec l'autre.</li>
<li>Une étiquette @@y@@ mal définie ruine tout : « défaut » à 30, 60 ou 90 jours de retard ? La question se règle avant de toucher au modèle.</li></ul>`,
    quiz: [
      { q: "Prédire le montant d'une réclamation d'assurance, c'est…", options: ["De la classification", "De la régression", "Du non supervisé", "Du renforcement"], answer: 1, explain: "La cible est un nombre continu : régression supervisée." },
      { q: "Pourquoi n'optimise-t-on jamais directement la perte 0-1 ?", options: ["Elle est trop lente à calculer", "Elle est constante par morceaux : son gradient est nul presque partout", "Elle n'existe pas en scikit-learn", "Elle punit trop les erreurs"], answer: 1, explain: "Une petite modification des poids ne change pas les classes prédites : aucune direction de descente. On optimise une perte dérivable (log-loss, hinge) qui la majore." },
      { q: "Risque empirique nul, mais 40 % d'erreurs sur des données nouvelles. Que s'est-il passé ?", options: ["Le modèle est parfait", "Surapprentissage : le modèle a mémorisé l'échantillon, l'écart de généralisation est énorme", "Sous-apprentissage", "La perte est mal codée"], answer: 1, explain: "ERM seule ne suffit pas : il faut contrôler la complexité (régularisation, validation)." }
    ],
    challenge: {
      prompt: R`<p>Écris @@risque_empirique(y, pred, perte)@@ qui renvoie la perte moyenne (float arrondi à 4 décimales) pour @@perte@@ dans @@"quadratique"@@, @@"absolue"@@, @@"zero_un"@@ (pred sont des classes) et @@"log"@@ (pred sont des probabilités de la classe 1, à borner dans @@[1e-15, 1 − 1e-15]@@). Toute autre perte lève une @@ValueError@@. Pas de boucle.</p>`,
      starter: R`import numpy as np

def risque_empirique(y, pred, perte):
    y, pred = np.asarray(y, dtype=float), np.asarray(pred, dtype=float)
    return round(float(np.sum((y - pred) ** 2)), 4)
`,
      solution: R`import numpy as np

def risque_empirique(y, pred, perte):
    y, pred = np.asarray(y, dtype=float), np.asarray(pred, dtype=float)
    if perte == "quadratique":
        r = np.mean((y - pred) ** 2)
    elif perte == "absolue":
        r = np.mean(np.abs(y - pred))
    elif perte == "zero_un":
        r = np.mean(y != pred)
    elif perte == "log":
        p = np.clip(pred, 1e-15, 1 - 1e-15)
        r = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
    else:
        raise ValueError("perte inconnue : " + str(perte))
    return round(float(r), 4)
`,
      tests: R`print(risque_empirique([3, 5, 2], [2, 5, 4], "quadratique"), risque_empirique([3, 5, 2], [2, 5, 4], "absolue"))
print(risque_empirique([1, 0, 1, 1], [1, 1, 1, 0], "zero_un"))
print(risque_empirique([1, 0, 1], [0.9, 0.2, 0.6], "log"), risque_empirique([1, 0], [1.0, 0.0], "log"))
try:
    risque_empirique([1], [1], "hinge")
except ValueError:
    print("refusée")`,
      expected: "1.6667 1.0\n0.5\n0.2798 0.0\nrefusée",
      hint: "Une branche par perte : np.mean((y − pred) ** 2), np.mean(np.abs(y − pred)), np.mean(y != pred), et pour la log-loss, np.clip(pred, 1e-15, 1 − 1e-15) avant le logarithme."
    }
  },
  {
    id: "mc-02", section: "Cadre", title: "Biais, variance et courbes d'apprentissage", xp: 100,
    theory: R`<p><strong>Intuition.</strong> Un modèle trop simple se trompe de la même façon quel que soit l'échantillon : il a un <strong>biais</strong> (bias) élevé, c'est le <em>sous-apprentissage</em> (underfitting). Un modèle trop souple change beaucoup d'un échantillon à l'autre, parce qu'il apprend aussi le bruit : il a une <strong>variance</strong> élevée, c'est le <em>surapprentissage</em> (overfitting). Régler un modèle, c'est trouver le point où la somme des deux est la plus petite.</p>
<p><strong>Formalisation.</strong> Pour la perte quadratique, en un point x, en moyennant sur les échantillons d'entraînement possibles :</p>
~~~text
E[(y − f̂(x))²] = (E[f̂(x)] − f(x))²  +  E[(f̂(x) − E[f̂(x)])²]  +  σ²
                     biais²                   variance               bruit irréductible
~~~
<p>On peut le mesurer : on tire 200 échantillons de la même loi, on ajuste un polynôme de degré 1, 4 ou 9 sur chacun (30 points), et on regarde la moyenne et la dispersion des prédictions.</p>
~~~py
import numpy as np

rng = np.random.default_rng(0)
vraie = lambda x: np.sin(2 * np.pi * x)
x_test = np.linspace(0.05, 0.95, 50)
for degre in [1, 4, 9]:
    preds = []
    for _ in range(200):
        x = rng.uniform(0, 1, 30)
        y = vraie(x) + rng.normal(0, 0.3, 30)
        coefs = np.polynomial.polynomial.polyfit(x, y, degre)
        preds.append(np.polynomial.polynomial.polyval(x_test, coefs))
    preds = np.array(preds)
    biais2 = np.mean((preds.mean(axis=0) - vraie(x_test)) ** 2)
    variance = np.mean(preds.var(axis=0))
    print(degre, round(biais2, 3), round(variance, 3))
~~~
<p>Le degré 1 a un gros biais (une droite ne suit pas une sinusoïde), le degré 9 une variance cent fois plus grande que les autres. Le degré 4 a la plus petite somme.</p>
<p><strong>Le diagnostic en pratique</strong> : on ne connaît pas la vraie fonction, mais on compare l'erreur d'entraînement à l'erreur de validation. Les <strong>courbes d'apprentissage</strong> (learning curves) tracent les deux en fonction de la taille de l'échantillon (@@learning_curve@@ de scikit-learn) ; les <strong>courbes de validation</strong> en fonction d'un hyperparamètre (@@validation_curve@@).</p>
~~~py
import numpy as np
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import validation_curve

rng = np.random.default_rng(1)
x = rng.uniform(0, 1, 60).reshape(-1, 1)
y = np.sin(2 * np.pi * x[:, 0]) + rng.normal(0, 0.3, 60)
modele = make_pipeline(PolynomialFeatures(), LinearRegression())
degres = [1, 3, 5, 9, 15]
train, val = validation_curve(modele, x, y, param_name="polynomialfeatures__degree", param_range=degres,
                              cv=5, scoring="neg_mean_squared_error")
for d, t, v in zip(degres, -train.mean(axis=1), -val.mean(axis=1)):
    print(d, round(t, 3), round(v, 3))
~~~
<table><tr><th>Symptôme</th><th>Diagnostic</th><th>Remèdes</th></tr>
<tr><td>Erreur d'entraînement élevée, validation proche et élevée</td><td>Biais élevé (sous-apprentissage)</td><td>Modèle plus riche, meilleures variables, moins de régularisation. Plus de données n'aide pas.</td></tr>
<tr><td>Entraînement très bon, validation nettement moins bonne</td><td>Variance élevée (surapprentissage)</td><td>Plus de données, régularisation, modèle plus simple, ensembles (bagging), arrêt précoce</td></tr>
<tr><td>Les deux bonnes et proches</td><td>Bon compromis</td><td>Vérifier une dernière fois sur le jeu de test, utilisé une seule fois</td></tr></table>
<p><strong>Pièges courants.</strong></p>
<ul><li>Choisir l'hyperparamètre sur le jeu de test : le test devient un jeu de validation, et son score est optimiste. On choisit en validation croisée, on mesure une fois sur le test.</li>
<li>Juger sur un seul découpage : avec peu de données, l'écart entre deux découpages peut dépasser l'écart entre deux modèles.</li>
<li>Croire que « plus de données » règle tout : contre un biais élevé, c'est inutile.</li>
<li>Le compromis classique a des exceptions : les très grands réseaux de neurones, au-delà du point où ils mémorisent l'entraînement, peuvent de nouveau mieux généraliser (« double descente », double descent). Le module 2 y revient.</li></ul>`,
    quiz: [
      { q: "Erreur d'entraînement 0,30, validation 0,31, objectif 0,10. Que faire en premier ?", options: ["Ajouter des données", "Un modèle plus riche ou de meilleures variables : c'est un biais élevé", "Plus de régularisation", "Rien"], answer: 1, explain: "Les deux erreurs sont proches et hautes : le modèle est trop simple. Plus de données ne réduirait pas le biais." },
      { q: "Quelle méthode réduit surtout la variance ?", options: ["Ajouter des variables polynomiales", "Moyenner de nombreux arbres entraînés sur des échantillons différents (bagging)", "Réduire la régularisation", "Retirer des données"], answer: 1, explain: "La moyenne de modèles instables est plus stable : c'est l'idée de la forêt aléatoire." },
      { q: "Que contient la composante « bruit irréductible » ?", options: ["L'erreur due au mauvais modèle", "La variabilité de y qu'aucune fonction de x ne peut prédire", "L'erreur d'arrondi", "La variance du modèle"], answer: 1, explain: "Même le meilleur modèle possible la subit : c'est un plancher pour l'erreur." }
    ],
    challenge: {
      prompt: R`<p>Écris @@choisir_degre(x, y, degres)@@ qui évalue, pour chaque degré de la liste, un pipeline @@PolynomialFeatures(degre)@@ puis @@LinearRegression()@@ en validation croisée à 5 plis (@@KFold(5, shuffle=True, random_state=0)@@, erreur quadratique moyenne). Renvoie le tuple @@(meilleur_degre, erreurs)@@ où @@erreurs@@ est un dictionnaire @@{degre: MSE moyenne}@@.</p>`,
      starter: R`import numpy as np
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures
from sklearn.linear_model import LinearRegression

def choisir_degre(x, y, degres):
    erreurs = {}
    for d in degres:
        m = make_pipeline(PolynomialFeatures(d), LinearRegression()).fit(x, y)
        erreurs[d] = float(np.mean((m.predict(x) - y) ** 2))
    return min(erreurs, key=erreurs.get), erreurs
`,
      solution: R`import numpy as np
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import KFold, cross_val_score

def choisir_degre(x, y, degres):
    plis = KFold(5, shuffle=True, random_state=0)
    erreurs = {}
    for d in degres:
        m = make_pipeline(PolynomialFeatures(d), LinearRegression())
        erreurs[d] = float(-cross_val_score(m, x, y, cv=plis, scoring="neg_mean_squared_error").mean())
    return min(erreurs, key=erreurs.get), erreurs
`,
      tests: R`rng = np.random.default_rng(3)
x = rng.uniform(0, 1, 80).reshape(-1, 1)
y = np.sin(2 * np.pi * x[:, 0]) + rng.normal(0, 0.3, 80)
meilleur, e = choisir_degre(x, y, [1, 3, 5, 12])
print(meilleur in (3, 5), sorted(e), e[12] > e[meilleur], e[1] > e[meilleur])`,
      expected: "True [1, 3, 5, 12] True True",
      hint: "cross_val_score(modele, x, y, cv=KFold(5, shuffle=True, random_state=0), scoring=\"neg_mean_squared_error\") renvoie des MSE négatives : prends l'opposé de la moyenne."
    }
  }
];
