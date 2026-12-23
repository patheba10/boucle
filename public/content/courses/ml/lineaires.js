/* Cours Machine Learning — section Modèles linéaires : régression linéaire, descente de gradient, régularisation,
   régression logistique et softmax. Exemples sur les prêts fictifs (le taux, fixé par le prêteur, est une bonne
   cible de régression) et sur les manchots (trois espèces pour la softmax). */
const R = String.raw;

export default [
  {
    id: "mc-08", section: "Modèles linéaires", title: "Régression linéaire : moindres carrés, R² et coefficients", xp: 100,
    theory: R`<p><strong>Intuition.</strong> La régression linéaire prédit un nombre comme une somme pondérée des variables : chaque coefficient dit de combien la prédiction bouge quand sa variable augmente d'une unité, les autres restant fixes. C'est le modèle le plus simple, le plus rapide et le plus facile à expliquer : la référence (baseline) à battre avant tout modèle plus complexe.</p>
<p><strong>Formalisation.</strong></p>
~~~text
modèle        ŷ = b + w₁x₁ + … + wₚxₚ = Xθ        (θ = [b, w], X avec une colonne de 1)
perte         MSE = (1/n) Σ (yᵢ − ŷᵢ)²
solution      θ̂ = (XᵀX)⁻¹ Xᵀ y   (équation normale, ma-09) ; en pratique, moindres carrés par SVD

métriques     RMSE = √MSE            dans l'unité de y ; punit les grosses erreurs
              MAE  = (1/n) Σ |yᵢ − ŷᵢ|   dans l'unité de y ; robuste
              R²   = 1 − Σ(yᵢ − ŷᵢ)² / Σ(yᵢ − ȳ)²   part de la variance expliquée ; 0 = prédire la moyenne, 1 = parfait
~~~
<p>Les hypothèses classiques, utiles surtout pour interpréter les coefficients et leurs intervalles de confiance : relation linéaire, erreurs indépendantes, de variance constante (homoscédasticité) et à peu près normales, variables peu corrélées entre elles.</p>
~~~py
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import r2_score, mean_squared_error, mean_absolute_error

df = pd.read_csv("data/prets.csv").drop_duplicates()
X = pd.get_dummies(df[["objet", "retards_12m", "utilisation_credit"]], columns=["objet"], drop_first=True, dtype=float)
y = df["taux"]                                                     # le taux annuel fixé par le prêteur, en %
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=0)

m = LinearRegression().fit(X_tr, y_tr)
print(round(m.intercept_, 2), {c: round(float(w), 2) for c, w in zip(X.columns, m.coef_)})
p = m.predict(X_te)
print("R²", round(r2_score(y_te, p), 3), "RMSE", round(mean_squared_error(y_te, p) ** 0.5, 3), "MAE", round(mean_absolute_error(y_te, p), 3))
print("référence (prédire la moyenne) : RMSE", round(((y_te - y_tr.mean()) ** 2).mean() ** 0.5, 3))
~~~
<p>Lecture : chaque retard de paiement ajoute environ 1,15 point de taux, et un prêt à la consommation coûte 3,6 points de plus qu'un prêt auto (la catégorie de référence, retirée par @@drop_first=True@@). Le modèle explique 87 % de la variance du taux, avec une erreur typique de 0,8 point, contre 2,3 en prédisant la moyenne.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Lire un coefficient comme une cause : il mesure une association, toutes choses égales par ailleurs <em>dans le modèle</em>. Une variable oubliée peut porter l'effet.</li>
<li>Comparer des coefficients de variables d'échelles différentes pour juger leur importance : on standardise d'abord, ou on regarde l'importance par permutation (section Évaluation).</li>
<li>Variables très corrélées (multicolinéarité) : les coefficients deviennent instables, changent de signe d'un échantillon à l'autre, alors que les prédictions restent bonnes. Remède : Ridge (mc-10), ou retirer une variable.</li>
<li>Un R² élevé sur l'entraînement ne prouve rien : on le mesure sur le test. Et un R² négatif sur le test signifie : pire que prédire la moyenne.</li>
<li>Relation non linéaire : la régression linéaire peut l'apprendre si on lui donne les bonnes variables (logarithme, carré, tranches, interactions), sinon un arbre ou du boosting.</li></ul>
<table><tr><th>Modèle</th><th>Quand le préférer</th><th>Limite</th></tr>
<tr><td>Régression linéaire</td><td>référence, besoin d'expliquer, peu de données, relation à peu près linéaire</td><td>ne capte ni les seuils ni les interactions sans variables construites</td></tr>
<tr><td>Arbres et boosting</td><td>données tabulaires avec seuils et interactions</td><td>moins lisible, extrapole mal (prédiction constante hors des données)</td></tr>
<tr><td>Réseau de neurones</td><td>images, texte, très grandes données</td><td>lourd à régler, peu interprétable</td></tr></table>`,
    quiz: [
      { q: "Un R² de 0 sur le jeu de test signifie…", options: ["Un modèle parfait", "Le modèle ne fait pas mieux que prédire la moyenne", "Une erreur de calcul", "Une corrélation nulle entre toutes les variables"], answer: 1, explain: "R² = 1 − SCE / SCT : il vaut 0 quand l'erreur du modèle égale celle de la moyenne, et devient négatif quand elle la dépasse." },
      { q: "Le coefficient de « objet_consommation » vaut 3,6 avec drop_first=True. Il se lit…", options: ["Le taux moyen des prêts à la consommation", "L'écart de taux avec la catégorie de référence (auto), les autres variables étant égales", "La probabilité d'un prêt à la consommation", "L'importance de la variable"], answer: 1, explain: "Avec un encodage one-hot qui retire une catégorie, chaque coefficient est un écart par rapport à la catégorie retirée." },
      { q: "Deux variables corrélées à 0,98 ont des coefficients énormes et de signes opposés. Que faire ?", options: ["Rien, les prédictions sont bonnes", "Régulariser (Ridge) ou retirer une des deux variables pour stabiliser les coefficients", "Ajouter des variables", "Changer de métrique"], answer: 1, explain: "C'est la multicolinéarité : XᵀX est presque non inversible (ma-02). Ridge la stabilise." }
    ],
    challenge: {
      prompt: R`<p>Écris @@metriques(y, pred)@@ qui renvoie le dictionnaire @@{"rmse": …, "mae": …, "r2": …}@@ (floats arrondis à 3 décimales), <strong>sans</strong> @@sklearn.metrics@@. Puis @@ajuster(X, y)@@ qui renvoie @@(b, w)@@ : le biais (float) et les coefficients (tableau NumPy) d'une régression linéaire par moindres carrés, avec @@np.linalg.lstsq@@.</p>`,
      starter: R`import numpy as np

def metriques(y, pred):
    y, pred = np.asarray(y, dtype=float), np.asarray(pred, dtype=float)
    return {"rmse": 0.0, "mae": 0.0, "r2": float(np.corrcoef(y, pred)[0, 1])}

def ajuster(X, y):
    w = np.linalg.lstsq(np.asarray(X, dtype=float), np.asarray(y, dtype=float), rcond=None)[0]
    return 0.0, w
`,
      solution: R`import numpy as np

def metriques(y, pred):
    y, pred = np.asarray(y, dtype=float), np.asarray(pred, dtype=float)
    e = y - pred
    r2 = 1 - (e ** 2).sum() / ((y - y.mean()) ** 2).sum()
    return {"rmse": round(float(np.sqrt((e ** 2).mean())), 3), "mae": round(float(np.abs(e).mean()), 3), "r2": round(float(r2), 3)}

def ajuster(X, y):
    X = np.asarray(X, dtype=float)
    A = np.column_stack([np.ones(len(X)), X])
    theta = np.linalg.lstsq(A, np.asarray(y, dtype=float), rcond=None)[0]
    return float(theta[0]), theta[1:]
`,
      tests: R`print(metriques([3, 5, 7, 9], [2.5, 5.5, 7, 10]))
print(metriques([1, 2, 3], [2, 2, 2]))
b, w = ajuster([[1, 0], [2, 1], [3, 0], [4, 2]], [5, 9, 9, 15])
print(round(b, 3), w.round(3))`,
      expected: "{'rmse': 0.612, 'mae': 0.5, 'r2': 0.925}\n{'rmse': 0.816, 'mae': 0.667, 'r2': 0.0}\n3.0 [2. 2.]",
      hint: "R² = 1 − Σe² / Σ(y − ȳ)². Pour le biais, ajoute une colonne de 1 : np.column_stack([np.ones(len(X)), X]) ; le premier coefficient renvoyé par lstsq est b."
    }
  },
  {
    id: "mc-09", section: "Modèles linéaires", title: "Descente de gradient : batch, stochastique, mini-lots", xp: 100,
    theory: R`<p><strong>Intuition.</strong> Quand il n'y a pas de formule fermée (régression logistique, réseaux) ou quand les données ne tiennent pas en mémoire, on descend la pente de la perte pas à pas. La différence entre les variantes tient à la quantité de données utilisée pour estimer la pente à chaque pas.</p>
~~~text
pas de gradient    θ ← θ − η ∇L(θ)               η : taux d'apprentissage (learning rate)
gradient de la MSE ∇L = (2/n) Xᵀ (Xθ − y)

batch (complet)    ∇ calculé sur les n exemples          un pas exact mais coûteux par époque
stochastique (SGD) ∇ calculé sur 1 exemple tiré au hasard  n pas bruités par époque
mini-lots          ∇ calculé sur b exemples (32 à 512)    le compromis utilisé partout (et sur GPU)
époque (epoch)     un passage complet sur les données
~~~
~~~py
import numpy as np

rng = np.random.default_rng(0)
n = 1000
X = np.column_stack([np.ones(n), rng.normal(size=(n, 2))])
theta_vrai = np.array([2.0, -1.0, 0.5])
y = X @ theta_vrai + rng.normal(0, 0.5, n)

def descente(taille_lot, eta, epoques=20):
    theta = np.zeros(3)
    for _ in range(epoques):
        ordre = rng.permutation(n)                          # on mélange à chaque époque
        for debut in range(0, n, taille_lot):
            i = ordre[debut:debut + taille_lot]
            grad = 2 / len(i) * X[i].T @ (X[i] @ theta - y[i])
            theta -= eta * grad
    return theta

for nom, b, eta in [("batch", n, 0.1), ("stochastique", 1, 0.01), ("mini-lots", 32, 0.05)]:
    t = descente(b, eta)
    print(nom, t.round(2), "pas effectués :", 20 * int(np.ceil(n / b)))

for eta in [0.001, 0.1, 1.1]:                               # trop petit, bon, trop grand
    with np.errstate(over="ignore", invalid="ignore"):
        print(eta, descente(n, eta, epoques=20).round(2))
~~~
<p>Le batch fait 20 pas exacts ; le stochastique fait 20 000 petits pas bruités et arrive aussi au but ; les mini-lots combinent les deux. Un taux trop petit n'arrive pas en 20 époques, un taux trop grand diverge.</p>
<p>Dans scikit-learn, @@SGDRegressor@@ et @@SGDClassifier@@ appliquent la descente stochastique (avec un taux qui décroît, @@learning_rate="invscaling"@@ par défaut pour le régresseur) et acceptent @@partial_fit@@ pour apprendre par morceaux, sur des données trop grandes pour la mémoire.</p>
<table><tr><th>Variante</th><th>Coût d'un pas</th><th>Bruit</th><th>Usage</th></tr>
<tr><td>Batch</td><td>tout le jeu</td><td>aucun</td><td>petits jeux ; convergence lisse, mais lente sur de gros jeux</td></tr>
<tr><td>Stochastique</td><td>1 exemple</td><td>fort</td><td>apprentissage en ligne (flux) ; le bruit aide à sortir de mauvais points</td></tr>
<tr><td>Mini-lots</td><td>b exemples</td><td>modéré</td><td>le standard : vectorisé, parallélisable sur GPU (module 2)</td></tr></table>
<p><strong>Pièges courants.</strong></p>
<ul><li>Variables non standardisées : la surface de perte est étirée, le pas qui convient à une variable fait diverger les autres (ma-09).</li>
<li>Ne pas mélanger les données : si elles sont triées (par date, par classe), chaque mini-lot est biaisé et la descente oscille.</li>
<li>Juger la convergence sur un seul pas : la perte d'un mini-lot est bruitée ; on regarde la perte moyenne par époque, ou sur la validation.</li>
<li>Un taux fixe en stochastique ne converge pas exactement : le paramètre tourne autour du minimum. On fait décroître le taux (scheduling, module 2).</li></ul>`,
    quiz: [
      { q: "Avec 10 000 exemples et des mini-lots de 100, combien de pas de gradient par époque ?", options: ["1", "100", "10 000", "1 000 000"], answer: 1, explain: "Une époque parcourt toutes les données une fois : 10 000 / 100 = 100 mini-lots, donc 100 pas." },
      { q: "La perte augmente à chaque époque jusqu'à devenir infinie. Cause la plus probable ?", options: ["Un taux d'apprentissage trop petit", "Un taux d'apprentissage trop grand (ou des variables non standardisées)", "Trop d'époques", "Des mini-lots trop petits"], answer: 1, explain: "Chaque pas dépasse le minimum et rebondit plus haut : la descente diverge." },
      { q: "Pourquoi les mini-lots sont-ils le standard pour entraîner les réseaux ?", options: ["Ils donnent la solution exacte", "Ils vectorisent bien sur GPU et font beaucoup de pas par époque, avec un bruit modéré", "Ils évitent de mélanger les données", "Ils suppriment le taux d'apprentissage"], answer: 1, explain: "Un mini-lot de 64 à 512 exemples se calcule en une opération matricielle parallèle, et la mise à jour est fréquente." }
    ],
    challenge: {
      prompt: R`<p>Écris @@sgd_mini_lots(X, y, taille_lot, eta, epoques, graine=0)@@ qui entraîne une régression linéaire <strong>avec biais</strong> par descente de gradient par mini-lots sur la MSE (mélange avec @@rng.permutation@@ à chaque époque, @@rng = np.random.default_rng(graine)@@) et renvoie le tuple @@(theta, pertes)@@ : @@theta = [b, w₁, …]@@ et la liste de la MSE sur <em>tout</em> le jeu à la fin de chaque époque.</p>`,
      starter: R`import numpy as np

def sgd_mini_lots(X, y, taille_lot, eta, epoques, graine=0):
    theta = np.zeros(np.asarray(X).shape[1] + 1)
    return theta, []
`,
      solution: R`import numpy as np

def sgd_mini_lots(X, y, taille_lot, eta, epoques, graine=0):
    rng = np.random.default_rng(graine)
    X = np.asarray(X, dtype=float)
    y = np.asarray(y, dtype=float)
    A = np.column_stack([np.ones(len(X)), X])
    theta = np.zeros(A.shape[1])
    pertes = []
    for _ in range(epoques):
        ordre = rng.permutation(len(A))
        for debut in range(0, len(A), taille_lot):
            i = ordre[debut:debut + taille_lot]
            theta -= eta * 2 / len(i) * A[i].T @ (A[i] @ theta - y[i])
        pertes.append(float(np.mean((A @ theta - y) ** 2)))
    return theta, pertes
`,
      tests: R`rng = np.random.default_rng(5)
X = rng.normal(size=(500, 2))
y = 1.5 + X @ np.array([2.0, -3.0]) + rng.normal(0, 0.1, 500)
theta, pertes = sgd_mini_lots(X, y, 32, 0.05, 30)
print(theta.round(1), len(pertes), pertes[-1] < 0.02, pertes[0] > pertes[-1])
_, p_div = sgd_mini_lots(X, y, 500, 1.2, 10)
print(p_div[-1] > p_div[0])`,
      expected: "[ 1.5  2.  -3. ] 30 True True\nTrue",
      hint: "Ajoute la colonne de 1, puis pour chaque époque : ordre = rng.permutation(n) ; pour chaque tranche i de l'ordre, theta −= eta · 2/len(i) · A[i]ᵀ(A[i]θ − y[i]). Après la boucle des mini-lots, ajoute la MSE de tout le jeu."
    }
  },
  {
    id: "mc-10", section: "Modèles linéaires", title: "Régularisation : Ridge, Lasso et ElasticNet", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Un modèle linéaire avec beaucoup de variables, ou des variables corrélées, peut prendre des coefficients énormes qui s'annulent entre eux : il colle au bruit. La <strong>régularisation</strong> ajoute à la perte un prix à payer pour les gros coefficients. Le modèle accepte un peu plus d'erreur d'entraînement (plus de biais) en échange de prédictions plus stables (moins de variance).</p>
~~~text
Ridge (L2)       MSE + α Σ wⱼ²              rétrécit tous les poids, n'en annule aucun ; solution : (XᵀX + αI)⁻¹ Xᵀy
Lasso (L1)       MSE + α Σ |wⱼ|             annule des poids : sélection de variables intégrée
ElasticNet       MSE + α (ρ Σ|wⱼ| + (1 − ρ)/2 Σ wⱼ²)      mélange (l1_ratio = ρ) : sélection, mais stable sur des variables corrélées
α grand → plus de biais, moins de variance ; α = 0 → moindres carrés ordinaires
lien bayésien (ma-08) : Ridge = a priori normal sur les poids, Lasso = a priori de Laplace (MAP)
~~~
<p>Le biais @@b@@ n'est pas pénalisé, et les variables doivent être <strong>standardisées</strong> : sinon la pénalité frappe plus fort les variables exprimées en petites unités.</p>
~~~py
import numpy as np
from sklearn.linear_model import LinearRegression, Ridge, Lasso, ElasticNet, RidgeCV
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

rng = np.random.default_rng(0)
n = 60
x1 = rng.normal(size=n)
X = np.column_stack([x1, x1 + rng.normal(0, 0.05, n),          # deux variables presque identiques
                     rng.normal(size=(n, 8))])                 # huit variables inutiles
y = 3 * x1 + rng.normal(0, 1, n)

for nom, modele in [("MCO", LinearRegression()), ("Ridge", Ridge(alpha=10)), ("Lasso", Lasso(alpha=0.2)), ("ElasticNet", ElasticNet(alpha=0.2, l1_ratio=0.5))]:
    pipe = make_pipeline(StandardScaler(), modele).fit(X, y)
    w = pipe[-1].coef_
    mse = -cross_val_score(make_pipeline(StandardScaler(), modele), X, y, cv=5, scoring="neg_mean_squared_error").mean()
    print(f"{nom:10s}", w[:2].round(2), "nuls :", int(np.sum(np.abs(w) < 1e-8)), "MSE val :", round(mse, 2))

ridge = make_pipeline(StandardScaler(), RidgeCV(alphas=np.logspace(-3, 3, 13))).fit(X, y)
print("alpha choisi par validation croisée :", ridge[-1].alpha_)
~~~
<p>Les moindres carrés ordinaires (MCO) répartissent l'effet entre les deux variables jumelles de façon instable, et donnent des poids non nuls au bruit. Ridge partage l'effet à parts égales entre les jumelles, sans gagner ici en validation ; Lasso et ElasticNet écartent les variables inutiles et battent nettement les MCO.</p>
<table><tr><th>Méthode</th><th>Effet sur les poids</th><th>Variables corrélées</th><th>Quand l'utiliser</th></tr>
<tr><td>Ridge</td><td>tous rétrécis, aucun nul</td><td>partage l'effet entre elles (stable)</td><td>beaucoup de variables utiles, multicolinéarité</td></tr>
<tr><td>Lasso</td><td>beaucoup exactement nuls</td><td>en garde une, au hasard des données (instable)</td><td>on soupçonne peu de variables utiles ; besoin d'un modèle parcimonieux</td></tr>
<tr><td>ElasticNet</td><td>certains nuls</td><td>garde le groupe (effet de groupe)</td><td>beaucoup de variables corrélées et sélection souhaitée</td></tr></table>
<p><strong>Pièges courants.</strong></p>
<ul><li>Régulariser sans standardiser : la pénalité dépend des unités. @@StandardScaler@@ dans le Pipeline, toujours.</li>
<li>Choisir α sur le jeu de test : on le choisit par validation croisée (@@RidgeCV@@, @@LassoCV@@, @@GridSearchCV@@).</li>
<li>Confondre les conventions : dans @@LogisticRegression@@ et @@SVC@@, c'est @@C = 1/α@@ ; un C <em>petit</em> régularise <em>plus</em>.</li>
<li>Interpréter un poids Lasso nul comme « variable sans effet » : elle peut simplement être redondante avec une autre, gardée à sa place.</li></ul>`,
    quiz: [
      { q: "Quelle régularisation produit des coefficients exactement nuls ?", options: ["Ridge (L2)", "Lasso (L1)", "Aucune", "Les deux"], answer: 1, explain: "La pénalité |w| a un coin en 0 : l'optimum tombe souvent exactement sur zéro. La pénalité w² est lisse et rétrécit sans annuler." },
      { q: "On augmente α dans Ridge. Qu'arrive-t-il ?", options: ["Plus de variance, moins de biais", "Plus de biais, moins de variance : les poids rétrécissent vers 0", "Le modèle devient non linéaire", "Rien"], answer: 1, explain: "C'est le compromis biais-variance (mc-02) réglé par un seul paramètre." },
      { q: "Dans LogisticRegression, passer de C = 1 à C = 0,01…", options: ["Réduit la régularisation", "Augmente fortement la régularisation", "Ne change rien", "Change la perte en MSE"], answer: 1, explain: "C est l'inverse de la force de régularisation : C petit = pénalité forte." }
    ],
    challenge: {
      prompt: R`<p>Écris @@ridge(X, y, alpha)@@ qui renvoie @@(b, w)@@ pour une régression Ridge <strong>sans pénaliser le biais</strong> : centre X et y, résous @@(XcᵀXc + αI) w = Xcᵀyc@@ avec @@np.linalg.solve@@, puis @@b = ȳ − x̄ · w@@. Les résultats doivent égaler ceux de @@sklearn.linear_model.Ridge@@ (à @@1e-6@@ près).</p>`,
      starter: R`import numpy as np

def ridge(X, y, alpha):
    X = np.asarray(X, dtype=float)
    y = np.asarray(y, dtype=float)
    w = np.linalg.solve(X.T @ X + alpha, X.T @ y)
    return 0.0, w
`,
      solution: R`import numpy as np

def ridge(X, y, alpha):
    X = np.asarray(X, dtype=float)
    y = np.asarray(y, dtype=float)
    mx, my = X.mean(axis=0), y.mean()
    Xc, yc = X - mx, y - my
    w = np.linalg.solve(Xc.T @ Xc + alpha * np.eye(X.shape[1]), Xc.T @ yc)
    return float(my - mx @ w), w
`,
      tests: R`from sklearn.linear_model import Ridge
rng = np.random.default_rng(2)
X = rng.normal(5, 2, size=(40, 3))
y = 4 + X @ np.array([1.0, -2.0, 0.5]) + rng.normal(0, 1, 40)
for alpha in [0.0, 1.0, 50.0]:
    b, w = ridge(X, y, alpha)
    ref = Ridge(alpha=alpha).fit(X, y)
    print(alpha, np.allclose(w, ref.coef_, atol=1e-6), abs(b - ref.intercept_) < 1e-6, round(float(np.abs(w).sum()), 2))`,
      expected: "0.0 True True 3.24\n1.0 True True 3.22\n50.0 True True 2.35",
      hint: "Centrer retire le biais du problème : il ne reçoit donc pas de pénalité. np.eye(p) est la matrice identité ; le biais se retrouve avec b = ȳ − x̄ · w."
    }
  },
  {
    id: "mc-11", section: "Modèles linéaires", title: "Régression logistique et softmax", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Pour une classification, on veut une probabilité. La régression logistique calcule le même score linéaire qu'une régression, @@z = b + w·x@@, puis l'écrase entre 0 et 1 avec la fonction sigmoïde. Malgré son nom, c'est un modèle de classification, et le modèle de référence en scoring de crédit, en médecine et en marketing : rapide, calibré, explicable.</p>
~~~text
score            z = b + w·x                     (le « logit », la log-cote)
probabilité      p = σ(z) = 1 / (1 + e^(−z))     P(y = 1 | x)
décision         ŷ = 1 si p ≥ seuil (0,5 par défaut)   ⇔   z ≥ 0 : la frontière est un hyperplan
perte            log-loss = −(1/n) Σ [y log p + (1 − y) log(1 − p)]   (maximum de vraisemblance, ma-08)
gradient         ∇ = (1/n) Xᵀ (p − y)            même forme que la régression linéaire, sans formule fermée
lecture          e^(wⱼ) = rapport des cotes (odds ratio) quand xⱼ augmente de 1

softmax (K classes)   zₖ = bₖ + wₖ·x,   P(y = k | x) = e^(zₖ) / Σⱼ e^(zⱼ)     perte : entropie croisée
~~~
~~~py
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import log_loss, accuracy_score

# Binaire : le défaut de paiement
df = pd.read_csv("data/prets.csv").drop_duplicates()
df = df[df["revenu_annuel"].between(1, 1_000_000)]
r = df["taux"] / 1200
df["endettement"] = 12 * df["montant"] * r / (1 - (1 + r) ** -df["duree_mois"]) / df["revenu_annuel"]
X, y = df[["endettement", "retards_12m"]], df["defaut"]
m = LogisticRegression().fit(X, y)
print(round(m.intercept_[0], 2), m.coef_[0].round(2), "rapports de cotes :", np.exp(m.coef_[0]).round(2))
client = pd.DataFrame({"endettement": [0.10, 0.40], "retards_12m": [0, 2]})
print(m.predict_proba(client)[:, 1].round(3))

# Multiclasse : les trois espèces de manchots, avec la softmax
p = pd.read_csv("data/penguins.csv").dropna(subset=["bill_length_mm", "bill_depth_mm", "flipper_length_mm"])
Xp, yp = p[["bill_length_mm", "bill_depth_mm", "flipper_length_mm"]], p["species"]
X_tr, X_te, y_tr, y_te = train_test_split(Xp, yp, test_size=0.3, stratify=yp, random_state=0)
sm = make_pipeline(StandardScaler(), LogisticRegression()).fit(X_tr, y_tr)
proba = sm.predict_proba(X_te)
print(sm.classes_, proba[0].round(3), proba.sum(axis=1)[:3].round(6))
print("exactitude", round(accuracy_score(y_te, sm.predict(X_te)), 3), "log-loss", round(log_loss(y_te, proba), 3))
~~~
<p>Chaque point d'endettement (de 0 à 1) multiplie la cote de défaut par un grand facteur, chaque retard par environ 1,6. Pour les manchots, la régression logistique applique la softmax : trois probabilités qui somment à 1.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>La régularisation est activée par défaut (@@C=1.0@@, pénalité L2) : sans standardisation, elle pénalise inégalement les variables. Le Pipeline avec @@StandardScaler@@ règle la question.</li>
<li>Classes parfaitement séparables : sans régularisation, les poids partent vers l'infini (la perte baisse toujours). La pénalité l'empêche.</li>
<li>Avertissement @@ConvergenceWarning@@ : le solveur (@@lbfgs@@) n'a pas fini ; on standardise, puis on augmente @@max_iter@@.</li>
<li>Confondre probabilité et décision : le seuil 0,5 n'a rien de sacré ; on le choisit selon les coûts (mc-07).</li>
<li>Une frontière linéaire ne sépare pas des classes en anneau ou en XOR : il faut des variables construites, un noyau (SVM, mc-13), un arbre ou un réseau.</li></ul>
<table><tr><th>Modèle</th><th>Sortie</th><th>Forces</th><th>Limites</th></tr>
<tr><td>Régression logistique</td><td>probabilités plutôt bien calibrées</td><td>rapide, explicable (rapports de cotes), référence</td><td>frontière linéaire</td></tr>
<tr><td>Naive Bayes (mc-12)</td><td>probabilités souvent trop extrêmes</td><td>très rapide, bon sur du texte, peu de données</td><td>hypothèse d'indépendance</td></tr>
<tr><td>SVM (mc-13)</td><td>score (probabilités par calibration)</td><td>marge maximale, noyaux non linéaires</td><td>lent au-delà de quelques dizaines de milliers d'exemples</td></tr>
<tr><td>Arbres et boosting</td><td>probabilités à calibrer</td><td>interactions et seuils automatiques</td><td>moins lisible</td></tr></table>`,
    quiz: [
      { q: "Le coefficient d'une variable vaut 0,69. Que se passe-t-il quand elle augmente de 1 ?", options: ["La probabilité augmente de 0,69", "La cote (p / (1 − p)) est multipliée par e^0,69 ≈ 2", "La probabilité double", "La log-loss baisse de 0,69"], answer: 1, explain: "Le modèle est linéaire sur le logit : un coefficient se lit comme un rapport de cotes e^w. La variation de probabilité dépend du point de départ." },
      { q: "Quelle est la frontière de décision d'une régression logistique au seuil 0,5 ?", options: ["Une courbe en S", "L'hyperplan b + w·x = 0", "Un cercle", "Elle dépend des données de test"], answer: 1, explain: "p ≥ 0,5 ⇔ z ≥ 0 : la frontière est linéaire, la sigmoïde ne fait que transformer le score en probabilité." },
      { q: "Que garantit la softmax ?", options: ["Une seule probabilité non nulle", "Des probabilités positives qui somment à 1 sur les K classes", "Des classes indépendantes", "Une frontière non linéaire"], answer: 1, explain: "Les exponentielles sont positives, et la division par leur somme normalise." }
    ],
    challenge: {
      prompt: R`<p>Code la régression logistique. Écris @@sigmoide(z)@@ (stable : @@np.clip(z, -500, 500)@@ avant l'exponentielle), puis @@entrainer(X, y, eta=0.5, epoques=2000)@@ qui ajoute une colonne de 1, part de poids nuls, fait une descente de gradient <em>batch</em> sur la log-loss (gradient @@(1/n) Aᵀ(p − y)@@) et renvoie @@theta@@. Enfin @@softmax(Z)@@ qui transforme chaque ligne de scores en probabilités, de façon stable (soustrais le maximum de chaque ligne).</p>`,
      starter: R`import numpy as np

def sigmoide(z):
    return 1 / (1 + np.exp(-z))

def entrainer(X, y, eta=0.5, epoques=2000):
    return np.zeros(np.asarray(X).shape[1] + 1)

def softmax(Z):
    return np.exp(Z) / np.exp(Z).sum()
`,
      solution: R`import numpy as np

def sigmoide(z):
    return 1 / (1 + np.exp(-np.clip(z, -500, 500)))

def entrainer(X, y, eta=0.5, epoques=2000):
    X = np.asarray(X, dtype=float)
    y = np.asarray(y, dtype=float)
    A = np.column_stack([np.ones(len(X)), X])
    theta = np.zeros(A.shape[1])
    for _ in range(epoques):
        p = sigmoide(A @ theta)
        theta -= eta * A.T @ (p - y) / len(y)
    return theta

def softmax(Z):
    Z = np.asarray(Z, dtype=float)
    E = np.exp(Z - Z.max(axis=1, keepdims=True))
    return E / E.sum(axis=1, keepdims=True)
`,
      tests: R`from sklearn.linear_model import LogisticRegression
print(sigmoide(np.array([0.0, 1000.0, -1000.0])).round(3))
rng = np.random.default_rng(0)
X = rng.normal(size=(300, 2))
y = (X[:, 0] - 2 * X[:, 1] + rng.normal(0, 1, 300) > 0).astype(int)
t = entrainer(X, y)
ref = LogisticRegression(C=1e6).fit(X, y)
print(np.allclose(t[1:], ref.coef_[0], atol=0.05), abs(t[0] - ref.intercept_[0]) < 0.05)
P = softmax(np.array([[1.0, 2.0, 3.0], [1000.0, 1000.0, 0.0]]))
print(P.round(3), P.sum(axis=1))`,
      expected: "[0.5 1.  0. ]\nTrue True\n[[0.09  0.245 0.665]\n [0.5   0.5   0.   ]] [1. 1.]",
      hint: "Descente : p = sigmoide(A @ theta) puis theta −= eta · Aᵀ(p − y) / n. Pour la softmax : E = np.exp(Z − Z.max(axis=1, keepdims=True)), puis divise par E.sum(axis=1, keepdims=True)."
    }
  }
];
