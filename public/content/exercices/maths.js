/* Exercices courts du cours Maths pour le ML. Les exercices « ligne fautive » portent sur des bogues silencieux :
   le code s'exécute mais calcule faux ; scripts/validate.mjs vérifie que la correction donne la sortie attendue
   (attendu) et que la version fautive ne la donne pas. */
const R = String.raw;

export default {
  "ma-01": [
    { type: "ligne", consigne: "Ce code doit afficher la similarité cosinus de chaque document avec le premier. Une ligne calcule faux sans lever d'erreur : laquelle ?", code: R`import numpy as np

D = np.array([[3.0, 4.0], [6.0, 8.0], [4.0, -3.0]])
normes = np.linalg.norm(D, axis=0)
unitaires = D / normes
print((unitaires @ unitaires[0]).round(2))`, ligne: 4, correction: R`normes = np.linalg.norm(D, axis=1, keepdims=True)`, attendu: "[1. 1. 0.]",
      explain: R`La norme de chaque document se calcule le long de ses colonnes, @@axis=1@@, et @@keepdims=True@@ la garde en colonne pour diviser chaque ligne. Avec @@axis=0@@, on divise par la norme de chaque <em>variable</em> : un résultat faux, sans erreur.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

a = np.array([1.0, 2.0, 2.0])
b = np.array([2.0, 4.0, 4.0])
print(np.linalg.norm(a), np.linalg.norm(a, ord=1), a @ b)`, reponse: "3.0 5.0 18.0",
      explain: R`‖a‖₂ = √(1 + 4 + 4) = 3, ‖a‖₁ = 1 + 2 + 2 = 5, et a · b = 2 + 8 + 8 = 18. b = 2a : leur cosinus vaut 1.` }
  ],
  "ma-02": [
    { type: "ligne", consigne: "On veut résoudre le système A x = b (deux cafés et un muffin…). Quelle ligne est fausse ?", code: R`import numpy as np

A = np.array([[2.0, 1.0], [1.0, 3.0]])
b = np.array([7.5, 10.0])
x = np.linalg.inv(A) * b
print(x.round(2).tolist())`, ligne: 5, correction: R`x = np.linalg.solve(A, b)`, attendu: "[2.5, 2.5]",
      explain: R`@@*@@ multiplie élément par élément : @@inv(A) * b@@ n'est pas un produit matriciel et donne une matrice 2 × 2. Le bon calcul est @@np.linalg.solve(A, b)@@, plus précis que @@inv(A) @ b@@.` },
    { type: "trous", consigne: "Complète pour obtenir la forme du produit, puis le rang de la matrice de variables.", code: R`import numpy as np

X = np.ones((100, 4))
w = np.ones(4)
print((X ⟦@⟧ w).shape)
X[:, 3] = 2 * X[:, 0]
print(np.linalg.⟦matrix_rank⟧(X))`, attendu: "(100,)\n1",
      explain: R`@@(100, 4) @ (4,)@@ donne @@(100,)@@ : une prédiction par ligne. Toutes les colonnes de X sont proportionnelles à la première : son rang vaut 1.` }
  ],
  "ma-03": [
    { type: "ligne", consigne: "Ce code doit afficher la plus grande valeur propre de la matrice de covariance (la variance de la première composante principale). Quelle ligne est fautive ?", code: R`import numpy as np

C = np.array([[4.0, 2.0], [2.0, 3.0]])
valeurs, vecteurs = np.linalg.eigh(C)
premiere = valeurs[0]
print(round(float(premiere), 4))`, ligne: 5, correction: R`premiere = valeurs[-1]`, attendu: "5.5616",
      explain: R`@@eigh@@ renvoie les valeurs propres par ordre <em>croissant</em> : la plus grande est la dernière (@@valeurs[-1]@@), ou on retrie avec @@np.argsort(valeurs)[::-1]@@.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

A = np.array([[3.0, 0.0], [0.0, 2.0]])
valeurs = np.linalg.eigvalsh(A)
print(valeurs.tolist(), float(valeurs.sum()), float(np.prod(valeurs)))`, reponse: "[2.0, 3.0] 5.0 6.0",
      explain: R`Pour une matrice diagonale, les valeurs propres sont sur la diagonale, ici triées par ordre croissant. Leur somme est la trace (5), leur produit le déterminant (6).` }
  ],
  "ma-04": [
    { type: "ligne", consigne: "On reconstruit une matrice à partir de sa SVD. Le code s'exécute mais la reconstruction est fausse : quelle ligne ?", code: R`import numpy as np

A = np.array([[3.0, 1.0], [1.0, 3.0], [2.0, 2.0]])
U, s, Vt = np.linalg.svd(A, full_matrices=False)
B = U @ s @ Vt
print(np.allclose(A, B))`, ligne: 5, correction: R`B = U @ np.diag(s) @ Vt`, attendu: "True",
      explain: R`@@svd@@ renvoie les valeurs singulières sous forme de vecteur. @@U @ s@@ fait un produit matrice-vecteur au lieu de mettre chaque σ sur la diagonale : il faut @@np.diag(s)@@ (ou @@(U * s) @ Vt@@).` },
    { type: "trous", consigne: "Complète pour calculer la part de l'énergie gardée par l'approximation de rang 1.", code: R`import numpy as np

A = np.array([[2.0, 0.0], [0.0, 1.0]])
s = np.linalg.svd(A, compute_uv=⟦False⟧)
print(float(s[0] ⟦**⟧ 2 / (s ** 2).sum()))`, attendu: "0.8",
      explain: R`Avec @@compute_uv=False@@, @@svd@@ ne renvoie que les valeurs singulières (2 et 1). L'énergie gardée vaut 2² / (2² + 1²) = 0,8.` }
  ],
  "ma-05": [
    { type: "ligne", consigne: "Cette différentiation automatique miniature doit donner d(x · x)/dx = 2x = 6 au point x = 3. Elle affiche 3. Quelle ligne corriger ?", code: R`class V:
    def __init__(self, v, parents=(), derivees=()):
        self.v, self.grad, self.parents, self.derivees = v, 0.0, parents, derivees
    def __mul__(self, o):
        return V(self.v * o.v, (self, o), (o.v, self.v))
    def retro(self):
        self.grad = 1.0
        for p, d in zip(self.parents, self.derivees):
            p.grad = d * self.grad

x = V(3.0)
y = x * x
y.retro()
print(x.grad)`, ligne: 9, correction: R`            p.grad += d * self.grad`, attendu: "6.0",
      explain: R`x sert deux fois dans le produit : ses deux contributions (3 et 3) doivent s'additionner. Avec @@=@@, la seconde écrase la première. C'est le même @@+=@@ qui oblige PyTorch à remettre les gradients à zéro entre deux pas.` },
    { type: "ligne", consigne: "On vérifie la dérivée de f(x) = x³ en 2 (elle vaut 12) par une différence finie centrée. Quelle ligne est fausse ?", code: R`def f(x):
    return x ** 3

h = 1e-5
derivee = (f(2 + h) - f(2 - h)) / h
print(round(derivee, 4))`, ligne: 5, correction: R`derivee = (f(2 + h) - f(2 - h)) / (2 * h)`, attendu: "12.0",
      explain: R`La différence centrée couvre un intervalle de largeur 2h : il faut diviser par @@2 * h@@, sinon le résultat est doublé (24).` }
  ],
  "ma-06": [
    { type: "ligne", consigne: "On veut l'estimateur sans biais de la variance d'un échantillon, comme pandas le calcule par défaut. Quelle ligne corriger ?", code: R`import numpy as np
import pandas as pd

x = np.array([2.0, 4.0, 4.0, 6.0])
variance = x.var()
print(variance, pd.Series(x).var())`, ligne: 5, correction: R`variance = x.var(ddof=1)`, attendu: "2.6666666666666665 2.6666666666666665",
      explain: R`NumPy divise par n (@@ddof=0@@ : 2,0), pandas par n − 1 (@@ddof=1@@ : 2,67). Pour estimer la variance d'une population à partir d'un échantillon, on divise par n − 1.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`from scipy import stats

X = stats.binom(n=10, p=0.5)
print(X.mean(), X.var(), round(X.pmf(5), 4))`, reponse: "5.0 2.5 0.2461",
      explain: R`Binomiale(10, 0,5) : E = np = 5, Var = np(1 − p) = 2,5, et P(X = 5) = C(10, 5) / 2¹⁰ = 252 / 1 024 ≈ 0,2461.` }
  ],
  "ma-07": [
    { type: "ligne", consigne: "Le test est positif : on veut P(malade | positif). Quelle ligne confond les deux probabilités conditionnelles ?", code: R`prevalence = 0.01
sensibilite = 0.99
specificite = 0.95
p_positif = sensibilite * prevalence + (1 - specificite) * (1 - prevalence)
p_malade = sensibilite
print(round(p_malade, 4))`, ligne: 5, correction: R`p_malade = sensibilite * prevalence / p_positif`, attendu: "0.1667",
      explain: R`La sensibilité est P(positif | malade). Bayes donne P(malade | positif) = P(positif | malade) · P(malade) / P(positif) ≈ 0,17 : les faux positifs des nombreux sains dominent.` },
    { type: "trous", consigne: "Complète la règle de Bayes pour deux hypothèses.", code: R`a_priori = [0.5, 0.5]
vraisemblance = [0.9, 0.3]
produits = [p * v for p, v in zip(a_priori, ⟦vraisemblance⟧)]
total = ⟦sum⟧(produits)
print([round(x / total, 2) for x in produits])`, attendu: "[0.75, 0.25]",
      explain: R`A posteriori = a priori × vraisemblance, normalisé pour sommer à 1 : 0,45 / 0,6 et 0,15 / 0,6.` }
  ],
  "ma-08": [
    { type: "ligne", consigne: "On compare deux valeurs de μ par leur vraisemblance sur 2 000 mesures. Le code affiche « False » : le produit s'écrase à zéro. Quelle ligne remplacer ?", code: R`import numpy as np
from scipy import stats

x = np.random.default_rng(0).normal(10, 2, 2000)
score = lambda mu: np.prod(stats.norm(mu, 2).pdf(x))
print(score(10) > score(12))`, ligne: 5, correction: R`score = lambda mu: stats.norm(mu, 2).logpdf(x).sum()`, attendu: "True",
      explain: R`2 000 densités inférieures à 1 multipliées donnent 0.0 pour les deux valeurs (dépassement par le bas). La log-vraisemblance, une somme, garde toute l'information et a le même maximum.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

x = np.array([1.0, 0.0, 1.0, 1.0])
p = x.mean()
print(p, round(float(-np.mean(x * np.log(p) + (1 - x) * np.log(1 - p))), 4))`, reponse: "0.75 0.5623",
      explain: R`La MLE d'une Bernoulli est la proportion observée, 0,75. La NLL moyenne est l'entropie croisée binaire : −(0,75 ln 0,75 + 0,25 ln 0,25) ≈ 0,5623.` }
  ],
  "ma-09": [
    { type: "ligne", consigne: "La régression doit retrouver ŷ = 1 + 2x. Elle renvoie un seul coefficient faux : quelle ligne corriger ?", code: R`import numpy as np

x = np.array([1.0, 2.0, 3.0, 4.0])
y = 1 + 2 * x
A = x.reshape(-1, 1)
theta = np.linalg.lstsq(A, y, rcond=None)[0]
print(theta.round(3).tolist())`, ligne: 5, correction: R`A = np.column_stack([np.ones(len(x)), x])`, attendu: "[1.0, 2.0]",
      explain: R`Sans colonne de 1, le modèle est forcé de passer par l'origine : il n'a pas de biais, et la pente compense (2,33). La matrice de conception est @@[1 | x]@@.` }
  ]
};
