/* Cours Maths pour le ML — calcul différentiel : dérivées partielles, gradient, règle de la chaîne et une
   différentiation automatique miniature (le principe de TensorFlow et PyTorch). */
const R = String.raw;

export default [
  {
    id: "ma-05", section: "Calcul différentiel", title: "Dérivées partielles, gradient et règle de la chaîne", xp: 100,
    theory: R`<p><strong>Intuition.</strong> Entraîner un modèle, c'est régler des milliers de boutons (les poids) pour faire baisser une erreur. La <strong>dérivée</strong> dit dans quel sens tourner chaque bouton, et de combien l'erreur bouge en retour. Le <strong>gradient</strong> rassemble toutes ces dérivées dans un vecteur, et la <strong>règle de la chaîne</strong> (chain rule) permet de les calculer à travers les couches d'un réseau : c'est la rétropropagation.</p>
<p><strong>Formalisation.</strong></p>
~~~text
dérivée         f'(x) = lim (f(x + h) − f(x)) / h   quand h → 0      (pente de la tangente)
dérivée partielle   ∂f/∂xᵢ : on dérive par rapport à xᵢ, les autres variables étant fixées
gradient        ∇f(x) = (∂f/∂x₁, …, ∂f/∂xₙ)   pointe vers la plus forte montée ; −∇f vers la plus forte descente
règle de la chaîne  si y = f(u) et u = g(x) :  dy/dx = dy/du · du/dx
                    si x influence y par plusieurs chemins, on additionne les contributions
différence finie centrée   ∂f/∂xᵢ ≈ (f(x + h·eᵢ) − f(x − h·eᵢ)) / 2h     erreur en h²
~~~
<p>Exemple : @@f(x, y) = x²y + 3y@@. En fixant @@y@@, @@∂f/∂x = 2xy@@ ; en fixant @@x@@, @@∂f/∂y = x² + 3@@. Au point @@(2, 1)@@, le gradient vaut @@(4, 7)@@ : augmenter @@y@@ fait monter @@f@@ presque deux fois plus vite qu'augmenter @@x@@.</p>
<p><strong>La différentiation automatique</strong> (autodiff) applique la règle de la chaîne mécaniquement. Chaque opération retient ses entrées et ses dérivées locales ; un parcours à rebours, de la sortie vers les entrées, multiplie et additionne. Voici le principe de TensorFlow et PyTorch en 25 lignes :</p>
~~~py
class Valeur:
    """Un nombre qui se souvient de la façon dont il a été calculé."""
    def __init__(self, v, parents=(), derivees=()):
        self.v, self.grad = v, 0.0
        self.parents, self.derivees = parents, derivees   # d(ce nœud) / d(chaque parent)

    def __add__(self, o):
        o = o if isinstance(o, Valeur) else Valeur(o)
        return Valeur(self.v + o.v, (self, o), (1.0, 1.0))

    def __mul__(self, o):
        o = o if isinstance(o, Valeur) else Valeur(o)
        return Valeur(self.v * o.v, (self, o), (o.v, self.v))

    def retropropager(self):
        ordre, vus = [], set()
        def visiter(n):                       # tri topologique : chaque nœud après ses parents
            if id(n) not in vus:
                vus.add(id(n))
                for p in n.parents:
                    visiter(p)
                ordre.append(n)
        visiter(self)
        self.grad = 1.0
        for n in reversed(ordre):             # de la sortie vers les entrées
            for p, d in zip(n.parents, n.derivees):
                p.grad += d * n.grad          # règle de la chaîne ; += car un nœud peut servir plusieurs fois

x, y = Valeur(2.0), Valeur(1.0)
f = x * x * y + y * 3                         # x²y + 3y
f.retropropager()
print(f.v, x.grad, y.grad)                    # 7.0 4.0 7.0

# Vérification par différences finies : le réflexe pour tout gradient écrit à la main
def g(a, b):
    return a * a * b + 3 * b
h = 1e-5
print(round((g(2 + h, 1) - g(2 - h, 1)) / (2 * h), 6), round((g(2, 1 + h) - g(2, 1 - h)) / (2 * h), 6))
~~~
<p>Une seule passe arrière donne la dérivée par rapport à <em>toutes</em> les entrées : c'est pour cela que le mode inverse (reverse mode) sert à l'entraînement, où il y a des millions de poids et une seule perte. Les différences finies, elles, demandent deux évaluations de la fonction par variable : trop lent pour entraîner, parfait pour vérifier.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Écrire @@p.grad = …@@ au lieu de @@p.grad += …@@ : quand une variable sert à plusieurs endroits (@@x * x@@), une contribution écrase l'autre. Le gradient est faux sans aucune erreur.</li>
<li>Un pas @@h@@ trop petit (@@1e-12@@) : la soustraction de deux nombres presque égaux perd toute précision. Entre @@1e-4@@ et @@1e-6@@ en float64.</li>
<li>Oublier de remettre les gradients à zéro entre deux pas d'entraînement : ils s'accumulent (c'est le @@optimizer.zero_grad()@@ de PyTorch).</li>
<li>Une fonction non dérivable en un point (@@|x|@@ ou ReLU en 0) : les bibliothèques choisissent une convention (souvent 0), sans conséquence pratique.</li></ul>`,
    quiz: [
      { q: "Que vaut ∂f/∂y pour f(x, y) = 3x + xy² au point (1, 2) ?", options: ["3", "4", "5", "7"], answer: 1, explain: "∂f/∂y = 2xy (le terme 3x ne dépend pas de y) : 2 × 1 × 2 = 4." },
      { q: "Dans quelle direction faut-il modifier les poids pour faire baisser la perte le plus vite ?", options: ["Celle du gradient", "L'opposé du gradient", "Perpendiculaire au gradient", "Au hasard"], answer: 1, explain: "Le gradient pointe vers la plus forte montée : la descente de gradient fait un pas vers −∇L." },
      { q: "Pourquoi l'entraînement utilise-t-il le mode inverse (rétropropagation) plutôt que les différences finies ?", options: ["Les différences finies sont fausses", "Une passe arrière donne le gradient par rapport à tous les poids, contre deux évaluations par poids avec les différences finies", "Le mode inverse n'utilise pas la règle de la chaîne", "Les différences finies ne marchent pas sur GPU"], answer: 1, explain: "Avec un million de poids, les différences finies demanderaient deux millions de passes. Elles restent idéales pour vérifier un gradient." }
    ],
    challenge: {
      prompt: R`<p>Écris @@gradient_numerique(f, x, h=1e-5)@@ qui renvoie le gradient de @@f@@ (une fonction d'un tableau NumPy vers un nombre) au point @@x@@, par <strong>différences finies centrées</strong>, sous forme de tableau NumPy. Puis @@verifier_gradient(f, grad_f, x)@@ qui renvoie @@True@@ si le gradient analytique @@grad_f(x)@@ est proche du gradient numérique : erreur relative @@‖a − n‖ / (‖a‖ + ‖n‖)@@ inférieure à @@1e-6@@ (vraie aussi si les deux gradients sont nuls).</p>`,
      starter: R`import numpy as np

def gradient_numerique(f, x, h=1e-5):
    return (f(x + h) - f(x)) / h

def verifier_gradient(f, grad_f, x):
    return True
`,
      solution: R`import numpy as np

def gradient_numerique(f, x, h=1e-5):
    x = np.asarray(x, dtype=float)
    g = np.zeros_like(x)
    for i in range(x.size):
        e = np.zeros_like(x)
        e[i] = h
        g[i] = (f(x + e) - f(x - e)) / (2 * h)
    return g

def verifier_gradient(f, grad_f, x):
    a = np.asarray(grad_f(np.asarray(x, dtype=float)), dtype=float)
    n = gradient_numerique(f, x)
    denom = np.linalg.norm(a) + np.linalg.norm(n)
    if denom == 0:
        return True
    return bool(np.linalg.norm(a - n) / denom < 1e-6)
`,
      tests: R`f = lambda v: v[0] ** 2 * v[1] + 3 * v[1]
print(gradient_numerique(f, np.array([2.0, 1.0])).round(6))
mse = lambda w: np.mean((np.array([1.0, 2.0, 3.0]) * w[0] + w[1] - np.array([2.0, 4.1, 5.9])) ** 2)
bon = lambda w: np.array([np.mean(2 * (np.array([1.0, 2.0, 3.0]) * w[0] + w[1] - np.array([2.0, 4.1, 5.9])) * np.array([1.0, 2.0, 3.0])),
                          np.mean(2 * (np.array([1.0, 2.0, 3.0]) * w[0] + w[1] - np.array([2.0, 4.1, 5.9])))])
faux = lambda w: bon(w) / 2
print(verifier_gradient(mse, bon, np.array([0.5, 0.0])), verifier_gradient(mse, faux, np.array([0.5, 0.0])))
print(verifier_gradient(lambda v: float(v @ v), lambda v: 2 * v, np.zeros(3)))`,
      expected: "[4. 7.]\nTrue False\nTrue",
      hint: "Pour chaque composante i, un vecteur e nul sauf e[i] = h : (f(x + e) − f(x − e)) / (2h). Puis compare avec np.linalg.norm, en traitant à part le cas où les deux normes sont nulles."
    }
  }
];
