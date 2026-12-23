/* Cours Maths pour le ML — mini-projet : la régression linéaire résolue de trois façons (équation normale,
   moindres carrés par SVD, descente de gradient), sur les données des manchots. */
const R = String.raw;

export default [
  {
    id: "ma-09", section: "Mini-projet", title: "Mini-projet : une régression linéaire, trois méthodes", xp: 150,
    theory: R`<p>On assemble le module : prédire la masse d'un manchot (@@body_mass_g@@) à partir de la longueur de sa nageoire et de son bec, avec un modèle linéaire @@ŷ = b + w₁x₁ + w₂x₂@@. On ajoute une colonne de 1 à @@X@@ pour absorber le biais @@b@@ : la matrice de conception (design matrix) @@A = [1 | X]@@, et le modèle devient @@ŷ = A θ@@.</p>
~~~text
perte         L(θ) = ‖A θ − y‖² / n                          la MSE (ma-08 : bruit normal)
gradient      ∇L(θ) = (2 / n) Aᵀ (A θ − y)                    (ma-05)

1. équation normale     annuler le gradient : Aᵀ A θ = Aᵀ y     → np.linalg.solve(A.T @ A, A.T @ y)       (ma-02)
2. moindres carrés SVD  θ = V Σ⁻¹ Uᵀ y (pseudo-inverse)         → np.linalg.lstsq(A, y, rcond=None)        (ma-04)
3. descente de gradient θ ← θ − η ∇L(θ), sur des variables standardisées, puis retour aux unités d'origine
~~~
~~~py
import numpy as np
import pandas as pd

df = pd.read_csv("data/penguins.csv").dropna(subset=["flipper_length_mm", "bill_length_mm", "body_mass_g"])
X = df[["flipper_length_mm", "bill_length_mm"]].to_numpy(float)
y = df["body_mass_g"].to_numpy(float)
A = np.column_stack([np.ones(len(X)), X])
print(A.shape, f"{np.linalg.cond(A.T @ A):.0e}")       # AᵀA est mal conditionnée : colonnes d'échelles très différentes

# Descente de gradient sans standardiser : le pas qui convient au biais fait exploser les autres poids
theta = np.zeros(3)
for _ in range(20):
    theta -= 0.1 * 2 / len(y) * A.T @ (A @ theta - y)
print(abs(theta).max() > 1e10)                         # True : les poids ont explosé en 20 pas

# Avec des variables standardisées, le même pas converge
mu, sd = X.mean(axis=0), X.std(axis=0)
Z = np.column_stack([np.ones(len(X)), (X - mu) / sd])
t = np.zeros(3)
for _ in range(2000):
    t -= 0.1 * 2 / len(y) * Z.T @ (Z @ t - y)
w = t[1:] / sd                                          # retour aux unités : g par mm
b = t[0] - (w * mu).sum()
print(round(b, 1), w.round(2))
print(round(float(np.sqrt(np.mean((A @ np.r_[b, w] - y) ** 2))), 1), "g d'erreur quadratique moyenne")
~~~
<p><strong>Comparaison des trois méthodes</strong> (n exemples, p variables) :</p>
<table><tr><th>Méthode</th><th>Coût</th><th>Quand l'utiliser</th><th>Limite</th></tr>
<tr><td>Équation normale</td><td>former AᵀA : O(n p²), la résoudre : O(p³)</td><td>Peu de variables, données en mémoire</td><td>Instable si AᵀA est mal conditionnée (variables corrélées ou d'échelles très différentes) ; impossible si le rang est inférieur à p</td></tr>
<tr><td>SVD (@@lstsq@@)</td><td>O(n p²), plus lent que l'équation normale</td><td>Le choix par défaut : c'est la méthode de @@LinearRegression@@ de scikit-learn</td><td>Les données doivent tenir en mémoire</td></tr>
<tr><td>Descente de gradient</td><td>O(n p) par itération</td><td>Très grandes données (par mini-lots), modèles sans formule fermée (réseaux de neurones)</td><td>Choisir le pas, standardiser, attendre la convergence : une solution approchée</td></tr></table>
<p><strong>Pièges courants.</strong> Oublier la colonne de 1 (le modèle passe alors par l'origine) ; standardiser avec la moyenne de tout le jeu de données avant de le séparer en entraînement et test (une fuite, module 1) ; comparer des coefficients d'échelles différentes pour juger l'importance d'une variable (un gramme par millimètre n'est pas comparable à un gramme par kilogramme).</p>
<h3>Questions d'entretien du module</h3>
<div class="qa">
<details><summary>Dérive l'équation normale de la régression linéaire.</summary><p>L(θ) = ‖Aθ − y‖² ; ∇L = 2Aᵀ(Aθ − y). Le minimum annule le gradient : AᵀAθ = Aᵀy, d'où θ = (AᵀA)⁻¹Aᵀy si AᵀA est inversible (colonnes de A indépendantes). En pratique, on résout le système sans former l'inverse.</p></details>
<details><summary>Que faire si AᵀA n'est pas inversible ?</summary><p>C'est qu'une variable est combinaison linéaire des autres. On supprime la variable redondante, on utilise la pseudo-inverse (SVD, la solution de plus petite norme), ou on régularise : Ridge résout (AᵀA + λI)θ = Aᵀy, toujours inversible pour λ > 0.</p></details>
<details><summary>Pourquoi standardiser avant une descente de gradient ?</summary><p>Des variables d'échelles très différentes allongent la surface de perte : le gradient zigzague, et un pas assez petit pour la variable la plus sensible rend les autres interminables, ou un pas plus grand fait diverger. Centrer et réduire rend la surface plus ronde.</p></details>
<details><summary>Quel lien entre la PCA, les valeurs propres et la SVD ?</summary><p>La PCA cherche les directions de plus grande variance : ce sont les vecteurs propres de la covariance, ou de façon équivalente les vecteurs singuliers droits de X centrée. Les variances expliquées sont σᵢ² / (n − 1).</p></details>
<details><summary>Qu'est-ce que le maximum de vraisemblance, et quel lien avec les pertes ?</summary><p>Choisir les paramètres qui rendent les données observées les plus probables. Un bruit normal donne la MSE, une sortie Bernoulli donne l'entropie croisée binaire, une sortie catégorielle l'entropie croisée catégorielle.</p></details>
<details><summary>Expliquez le théorème de Bayes avec un exemple de fraude.</summary><p>P(fraude | alerte) = P(alerte | fraude) P(fraude) / P(alerte). Avec 0,1 % de fraudes, même un détecteur très sensible produit surtout des fausses alertes si sa spécificité n'est pas extrême : il faut regarder la précision, pas l'exactitude.</p></details>
</div>`,
    quiz: [
      { q: "Pourquoi ajouter une colonne de 1 à X ?", options: ["Pour éviter une division par zéro", "Pour que le modèle apprenne un biais (ordonnée à l'origine) au lieu de passer par 0", "Pour normaliser X", "Pour rendre AᵀA symétrique"], answer: 1, explain: "Le coefficient de la colonne de 1 est le biais b." },
      { q: "LinearRegression de scikit-learn résout les moindres carrés par…", options: ["La descente de gradient", "Une méthode fondée sur la SVD ou une factorisation (moindres carrés de SciPy), pas l'inversion de XᵀX", "L'équation normale avec inv", "Une recherche aléatoire"], answer: 1, explain: "Elle s'appuie sur scipy.linalg.lstsq, plus stable que l'équation normale. SGDRegressor utilise la descente de gradient." },
      { q: "La descente de gradient diverge (valeurs infinies). Première chose à vérifier ?", options: ["Le nombre d'itérations", "La standardisation des variables et le taux d'apprentissage", "La graine aléatoire", "Le type des données"], answer: 1, explain: "Un pas trop grand pour l'échelle des variables fait exploser les poids : on standardise, puis on réduit le pas." }
    ],
    challenge: {
      prompt: R`<p>Écris trois fonctions qui reçoivent @@X@@ (matrice @@n × p@@, <strong>sans</strong> colonne de 1) et @@y@@, et renvoient le vecteur @@θ = [b, w₁, …, wₚ]@@ dans les unités d'origine :</p><ul><li>@@equation_normale(X, y)@@, avec @@np.linalg.solve@@ ;</li><li>@@moindres_carres(X, y)@@, avec @@np.linalg.lstsq@@ ;</li><li>@@descente_gradient(X, y, pas=0.1, n_iter=2000)@@, sur des variables standardisées (moyenne et écart-type de @@X@@), puis ramenée aux unités d'origine.</li></ul><p>Les trois doivent donner le même @@θ@@ (à @@1e-3@@ près).</p>`,
      starter: R`import numpy as np

def equation_normale(X, y):
    return np.linalg.inv(X.T @ X) @ X.T @ y

def moindres_carres(X, y):
    return np.linalg.lstsq(X, y, rcond=None)[0]

def descente_gradient(X, y, pas=0.1, n_iter=2000):
    theta = np.zeros(X.shape[1])
    for _ in range(n_iter):
        theta -= pas * 2 / len(y) * X.T @ (X @ theta - y)
    return theta
`,
      solution: R`import numpy as np

def conception(X):
    X = np.asarray(X, dtype=float)
    return np.column_stack([np.ones(len(X)), X])

def equation_normale(X, y):
    A = conception(X)
    return np.linalg.solve(A.T @ A, A.T @ np.asarray(y, dtype=float))

def moindres_carres(X, y):
    return np.linalg.lstsq(conception(X), np.asarray(y, dtype=float), rcond=None)[0]

def descente_gradient(X, y, pas=0.1, n_iter=2000):
    X = np.asarray(X, dtype=float)
    y = np.asarray(y, dtype=float)
    mu, sd = X.mean(axis=0), X.std(axis=0)
    Z = conception((X - mu) / sd)
    t = np.zeros(Z.shape[1])
    for _ in range(n_iter):
        t -= pas * 2 / len(y) * Z.T @ (Z @ t - y)
    w = t[1:] / sd
    return np.r_[t[0] - (w * mu).sum(), w]
`,
      tests: R`import pandas as pd
df = pd.read_csv("data/penguins.csv").dropna(subset=["flipper_length_mm", "bill_length_mm", "body_mass_g"])
X = df[["flipper_length_mm", "bill_length_mm"]].to_numpy(float)
y = df["body_mass_g"].to_numpy(float)
a, b, c = equation_normale(X, y), moindres_carres(X, y), descente_gradient(X, y)
print(len(a), np.round(b, 1).tolist())
print(np.allclose(a, b, atol=1e-3), np.allclose(b, c, atol=1e-3))
print(np.allclose(moindres_carres([[1.0], [2.0], [3.0]], [3.0, 5.0, 7.0]), [1.0, 2.0]))`,
      expected: "3 [-5736.9, 48.1, 6.0]\nTrue True\nTrue",
      hint: "Ajoute la colonne de 1 avec np.column_stack([np.ones(len(X)), X]). Pour la descente : standardise X, entraîne t sur [1 | Z], puis w = t[1:] / sd et b = t[0] − Σ w·mu."
    }
  }
];
