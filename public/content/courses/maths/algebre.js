/* Cours Maths pour le ML — algèbre linéaire : vecteurs et similarité, matrices et systèmes, valeurs propres, SVD.
   Les vecteurs propres et singuliers sont définis au signe près : les tests comparent des valeurs, des produits ou
   des vecteurs dont le signe est fixé, jamais un résultat brut de eig ou svd. */
const R = String.raw;

export const SETUP_MATHS = R`<p>Dans le navigateur, NumPy et SciPy se chargent tout seuls. Sur ta machine, dans un environnement virtuel :</p>
~~~ps
pip install numpy scipy matplotlib
~~~
<p>Ce cours suppose les bases de NumPy (np-01 à np-05 du cours Python data). Pour l'intuition géométrique, la série vidéo <em>Essence of linear algebra</em> de 3Blue1Brown accompagne bien les quatre premières leçons.</p>`;

export default [
  {
    id: "ma-01", section: "Algèbre linéaire", title: "Vecteurs, normes et similarité cosinus", xp: 70, setup: SETUP_MATHS,
    theory: R`<p><strong>Intuition.</strong> En ML, tout devient vecteur : un client (âge, revenu, ancienneté), une image (ses pixels), une phrase (son plongement, ou embedding, de 768 nombres). Comparer deux objets revient alors à comparer deux vecteurs, et c'est la base de la recherche de documents, de la recommandation et du RAG.</p>
<p><strong>Formalisation.</strong> Pour deux vecteurs @@a@@ et @@b@@ de dimension @@n@@ :</p>
~~~text
produit scalaire      a · b = a₁b₁ + a₂b₂ + … + aₙbₙ = ‖a‖ ‖b‖ cos θ
norme L2 (longueur)   ‖a‖₂ = √(a · a) = √(a₁² + … + aₙ²)
norme L1              ‖a‖₁ = |a₁| + … + |aₙ|
distance euclidienne  d(a, b) = ‖a − b‖₂
similarité cosinus    cos θ = (a · b) / (‖a‖ ‖b‖)      entre −1 et 1
~~~
<p>Le cosinus ne regarde que la <em>direction</em> : deux vecteurs proportionnels ont un cosinus de 1, quelle que soit leur longueur. La distance euclidienne, elle, dépend aussi de la longueur.</p>
~~~py
import numpy as np

# trois documents décrits par le nombre d'occurrences de 3 mots : « crédit », « taux », « recette »
doc_court = np.array([2, 1, 0])
doc_long  = np.array([20, 10, 0])     # même sujet, dix fois plus long
cuisine   = np.array([0, 1, 5])

def cosinus(a, b):
    return a @ b / (np.linalg.norm(a) * np.linalg.norm(b))

print(round(cosinus(doc_court, doc_long), 3), round(cosinus(doc_court, cuisine), 3))
print(round(np.linalg.norm(doc_court - doc_long), 2), round(np.linalg.norm(doc_court - cuisine), 2))
print(np.linalg.norm(doc_court, ord=1), round(np.linalg.norm(doc_court), 3))

# Sur une matrice (une ligne par document), tout se fait d'un coup
D = np.array([doc_court, doc_long, cuisine], dtype=float)
unitaires = D / np.linalg.norm(D, axis=1, keepdims=True)   # chaque ligne ramenée à une longueur de 1
print((unitaires @ unitaires.T).round(2))                  # matrice de toutes les similarités
~~~
<p>Le cosinus dit que le document long parle du même sujet que le court (1,0), la distance dit l'inverse (elle préfère la recette). C'est pourquoi les moteurs de recherche sémantique utilisent le cosinus, ou le produit scalaire de vecteurs normalisés, qui revient au même.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Le vecteur nul n'a pas de direction : son cosinus est une division par zéro (@@nan@@). Il faut le traiter à part.</li>
<li>@@keepdims=True@@ garde la norme en colonne @@(n, 1)@@ : sans lui, la division par un vecteur @@(n,)@@ s'aligne sur les colonnes et le résultat est faux en silence, ou lève une erreur de forme.</li>
<li>Variables d'échelles différentes : un revenu en dollars écrase un âge en années dans une distance. On standardise d'abord (module 1).</li>
<li>En grande dimension, toutes les distances euclidiennes se ressemblent (malédiction de la dimension) : la similarité cosinus et les index approchés (HNSW) prennent le relais.</li></ul>
<p><strong>Quand utiliser quoi.</strong> Distance euclidienne : k plus proches voisins sur des variables standardisées, k-means. Cosinus : texte, embeddings, recommandation. Norme L1 : distance « de Manhattan », plus robuste aux valeurs extrêmes ; régularisation Lasso. Norme L2 : régularisation Ridge, longueur d'un gradient.</p>`,
    quiz: [
      { q: "Deux vecteurs a et b = 3a (même direction, trois fois plus long). Que vaut leur similarité cosinus ?", options: ["0", "1", "3", "1/3"], answer: 1, explain: "Le cosinus ne dépend que de l'angle, nul ici : cos 0 = 1. La longueur ne compte pas." },
      { q: "Pourquoi normaliser les embeddings (longueur 1) avant une recherche ?", options: ["Pour gagner de la mémoire", "Le produit scalaire de vecteurs unitaires est leur cosinus : une seule multiplication matricielle suffit", "Pour supprimer les valeurs négatives", "C'est obligatoire en NumPy"], answer: 1, explain: "Avec ‖a‖ = ‖b‖ = 1, a · b = cos θ : on calcule toutes les similarités d'un coup avec requête @ documents.T." },
      { q: "Quelle norme utilise la régularisation Lasso ?", options: ["L2", "L1", "La norme infinie", "Aucune"], answer: 1, explain: "Lasso pénalise la somme des valeurs absolues des poids (L1), ce qui en met certains exactement à zéro. Ridge pénalise L2." }
    ],
    challenge: {
      prompt: R`<p>Écris @@plus_proches(requete, documents, k)@@ : @@documents@@ est une matrice (une ligne par document), @@requete@@ un vecteur. Renvoie la liste des indices des @@k@@ documents les plus similaires à la requête au sens du <strong>cosinus</strong>, du plus similaire au moins similaire, <strong>sans boucle</strong>. Un document nul a une similarité de 0.</p>`,
      starter: R`import numpy as np

def plus_proches(requete, documents, k):
    distances = np.linalg.norm(documents - requete, axis=1)
    return list(np.argsort(distances)[:k])
`,
      solution: R`import numpy as np

def plus_proches(requete, documents, k):
    normes = np.linalg.norm(documents, axis=1) * np.linalg.norm(requete)
    produits = documents @ requete
    sims = np.divide(produits, normes, out=np.zeros(len(documents)), where=normes > 0)
    return [int(i) for i in np.argsort(-sims, kind="stable")[:k]]
`,
      tests: R`docs = np.array([[2, 1, 0], [0, 1, 5], [20, 9, 0], [0, 0, 0], [1, 1, 1]], dtype=float)
print(plus_proches(np.array([4.0, 2.0, 0.0]), docs, 3))
print(plus_proches(np.array([0.0, 0.0, 1.0]), docs, 2))
print(plus_proches(np.array([1.0, 1.0, 1.0]), docs, 1))`,
      expected: "[0, 2, 4]\n[1, 4]\n[4]",
      hint: "Similarités : documents @ requete, divisé par le produit des normes (np.linalg.norm(documents, axis=1) et np.linalg.norm(requete)). np.argsort(-sims) trie du plus grand au plus petit ; np.divide(..., where=normes > 0) évite la division par zéro."
    }
  },
  {
    id: "ma-02", section: "Algèbre linéaire", title: "Matrices, produit matriciel et systèmes linéaires", xp: 80,
    theory: R`<p><strong>Intuition.</strong> Une matrice est une <em>transformation</em> : multipliée par un vecteur, elle le tourne, l'étire, le projette. Un jeu de données est aussi une matrice @@X@@ (une ligne par exemple, une colonne par variable), et un modèle linéaire calcule @@X @ w@@ : une prédiction par ligne.</p>
<p><strong>Formalisation.</strong></p>
~~~text
produit   (A B)ᵢⱼ = Σₖ Aᵢₖ Bₖⱼ        formes : (n, k) @ (k, m) → (n, m)
          A B ≠ B A en général         (A B)ᵀ = Bᵀ Aᵀ
inverse   A⁻¹ A = I                    existe seulement si A est carrée et de rang plein (det A ≠ 0)
rang      nombre de lignes (ou de colonnes) linéairement indépendantes
système   A x = b                      une solution unique si A est carrée et inversible
~~~
~~~py
import numpy as np

theta = np.pi / 2
rotation = np.array([[np.cos(theta), -np.sin(theta)],
                     [np.sin(theta),  np.cos(theta)]])   # tourne de 90°
etirement = np.array([[2.0, 0.0],
                      [0.0, 1.0]])                        # double les abscisses
v = np.array([1.0, 0.0])
print((rotation @ v).round(3))                            # [0. 1.]
print((etirement @ rotation @ v).round(3), (rotation @ etirement @ v).round(3))   # l'ordre compte

# Un système : 2 cafés + 1 muffin = 7,50 $ ; 1 café + 3 muffins = 10,00 $
A = np.array([[2.0, 1.0], [1.0, 3.0]])
b = np.array([7.5, 10.0])
print(np.linalg.solve(A, b).round(2))                     # prix du café, du muffin

# Variables redondantes : la 3e colonne = 2 × la 1re
X = np.array([[1.0, 4.0, 2.0], [2.0, 5.0, 4.0], [3.0, 7.0, 6.0], [4.0, 9.0, 8.0]])
print(np.linalg.matrix_rank(X), X.shape[1])               # rang 2 pour 3 colonnes
print(np.linalg.cond(X.T @ X) > 1e10)                       # conditionnement énorme : XᵀX est (presque) non inversible
~~~
<p>Quand il y a plus d'équations que d'inconnues (plus de paniers que de produits, plus d'exemples que de variables), le système n'a en général pas de solution exacte : on cherche le @@x@@ qui minimise @@‖A x − b‖²@@, les <strong>moindres carrés</strong> (least squares), avec @@np.linalg.lstsq@@. C'est exactement la régression linéaire.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>@@A * B@@ multiplie élément par élément ; le produit matriciel est @@A @ B@@.</li>
<li>Ne calcule jamais @@inv(A) @ b@@ pour résoudre un système : @@solve@@ est plus rapide et plus précis.</li>
<li>Des colonnes redondantes (multicolinéarité : un prix en dollars et le même en cents) rendent @@XᵀX@@ non inversible ou mal conditionnée : les coefficients d'une régression deviennent instables. Remèdes : supprimer la colonne, ou régulariser (Ridge, module 1).</li>
<li>Vérifie les formes avant de multiplier : la moitié des bogues de ML sont des @@(n,)@@ pris pour des @@(n, 1)@@.</li></ul>`,
    quiz: [
      { q: "A est de forme (100, 5) et B de forme (5, 3). Quelle est la forme de A @ B ?", options: ["(5, 5)", "(100, 3)", "(3, 100)", "Erreur"], answer: 1, explain: "Les dimensions intérieures (5 et 5) se simplifient : (100, 5) @ (5, 3) donne (100, 3)." },
      { q: "Pourquoi préférer np.linalg.solve(A, b) à np.linalg.inv(A) @ b ?", options: ["inv n'existe pas", "solve est plus rapide et numériquement plus stable", "solve gère les matrices non carrées", "Les deux donnent des résultats différents"], answer: 1, explain: "solve factorise A sans former l'inverse : moins d'opérations et moins d'erreurs d'arrondi. Pour un système rectangulaire, c'est lstsq." },
      { q: "Le rang de X (1 000 lignes, 10 colonnes) vaut 9. Qu'en déduire ?", options: ["Une ligne est en double", "Une colonne est combinaison linéaire des autres : XᵀX n'est pas inversible", "X a 9 lignes utiles", "Rien de particulier"], answer: 1, explain: "Un rang inférieur au nombre de colonnes signale une variable redondante : l'équation normale de la régression échoue." }
    ],
    challenge: {
      prompt: R`<p>Une épicerie a noté plusieurs paniers : @@Q[i, j]@@ est la quantité du produit @@j@@ dans le panier @@i@@, et @@t[i]@@ le total payé. Écris @@prix_unitaires(Q, t)@@ qui retrouve le prix de chaque produit, arrondi au cent (liste de floats) : avec @@solve@@ si @@Q@@ est carrée et de rang plein, sinon par moindres carrés avec @@lstsq@@. Si le rang est inférieur au nombre de produits, lève une @@ValueError@@ (les prix ne sont pas identifiables).</p>`,
      starter: R`import numpy as np

def prix_unitaires(Q, t):
    return list(np.linalg.inv(Q) @ t)
`,
      solution: R`import numpy as np

def prix_unitaires(Q, t):
    Q = np.asarray(Q, dtype=float)
    t = np.asarray(t, dtype=float)
    n_produits = Q.shape[1]
    if np.linalg.matrix_rank(Q) < n_produits:
        raise ValueError("prix non identifiables : paniers redondants")
    if Q.shape[0] == n_produits:
        p = np.linalg.solve(Q, t)
    else:
        p = np.linalg.lstsq(Q, t, rcond=None)[0]
    return [round(float(x), 2) for x in p]
`,
      tests: R`print(prix_unitaires([[2, 1], [1, 3]], [7.5, 10.0]))
print(prix_unitaires([[1, 0, 2], [0, 1, 1], [1, 1, 0], [2, 1, 1]], [6.95, 4.85, 4.0, 8.35]))
try:
    prix_unitaires([[1, 2], [2, 4], [3, 6]], [5, 10, 15])
except ValueError:
    print("non identifiables")`,
      expected: "[2.5, 2.5]\n[1.75, 2.25, 2.6]\nnon identifiables",
      hint: "np.linalg.matrix_rank(Q) compare au nombre de colonnes ; np.linalg.solve pour le cas carré ; np.linalg.lstsq(Q, t, rcond=None)[0] sinon."
    }
  },
  {
    id: "ma-03", section: "Algèbre linéaire", title: "Valeurs propres et vecteurs propres", xp: 90,
    theory: R`<p><strong>Intuition.</strong> Une matrice déforme l'espace, mais certaines directions sont seulement étirées, sans tourner : ce sont ses <strong>vecteurs propres</strong> (eigenvectors), et le facteur d'étirement est la <strong>valeur propre</strong> (eigenvalue). Pour la matrice de covariance d'un jeu de données, ces directions sont celles où les données varient le plus : c'est l'idée de l'analyse en composantes principales (PCA).</p>
<p><strong>Formalisation.</strong></p>
~~~text
A v = λ v        v ≠ 0 vecteur propre, λ valeur propre
somme des λ = trace(A)          produit des λ = det(A)
A symétrique (covariance, XᵀX) : λ réelles, vecteurs propres orthogonaux
A = Q Λ Qᵀ       Q : vecteurs propres en colonnes, Λ : valeurs propres sur la diagonale
~~~
~~~py
import numpy as np

rng = np.random.default_rng(0)
taille = rng.normal(170, 10, 500)
poids = 0.9 * (taille - 170) + rng.normal(70, 4, 500)      # poids corrélé à la taille
X = np.column_stack([taille, poids])

C = np.cov(X, rowvar=False)                                 # covariance 2 × 2, symétrique
valeurs, vecteurs = np.linalg.eigh(C)                       # eigh : pour les matrices symétriques
ordre = np.argsort(valeurs)[::-1]                           # eigh les rend en ordre croissant
valeurs, vecteurs = valeurs[ordre], vecteurs[:, ordre]
print((valeurs / valeurs.sum()).round(3))                   # part de la variance par direction
v = vecteurs[:, 0] * np.sign(vecteurs[0, 0])                # le signe d'un vecteur propre est arbitraire
print(v.round(3))
print(np.allclose(C @ v, valeurs[0] * v))                   # vérifie A v = λ v
print(round(valeurs.sum(), 6) == round(np.trace(C), 6))
~~~
<p>Une seule direction porte presque toute la variance : on pourrait résumer chaque personne par un seul nombre sans perdre grand-chose. C'est la réduction de dimension.</p>
<p><strong>La méthode de la puissance itérée.</strong> Multiplier un vecteur au hasard par @@A@@, encore et encore, en le renormalisant, le fait converger vers le vecteur propre de plus grande valeur propre (en valeur absolue). C'est l'algorithme du PageRank de Google et une question d'entretien classique. Sa vitesse dépend de l'écart entre les deux plus grandes valeurs propres.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Un vecteur propre est défini au signe et à l'échelle près : @@v@@ et @@−v@@ sont aussi justes l'un que l'autre. Ne compare jamais deux résultats bruts : fixe le signe d'abord.</li>
<li>@@np.linalg.eig@@ sur une matrice non symétrique peut renvoyer des nombres complexes (une rotation n'a pas de direction réelle invariante). Pour une matrice symétrique, utilise @@eigh@@ : plus rapide, réel, mais trié par ordre <em>croissant</em>.</li>
<li>La décomposition en valeurs propres n'existe que pour les matrices carrées ; pour une matrice quelconque (un jeu de données), on passe par la SVD, leçon suivante.</li></ul>`,
    quiz: [
      { q: "Que signifie A v = 3 v ?", options: ["A vaut 3", "Appliquer A au vecteur v le multiplie par 3 sans changer sa direction", "v est nul", "A est inversible"], answer: 1, explain: "v est un vecteur propre de A, de valeur propre 3." },
      { q: "Pourquoi utiliser eigh plutôt que eig sur une matrice de covariance ?", options: ["eig n'accepte pas les flottants", "La covariance est symétrique : eigh garantit des valeurs réelles, des vecteurs orthogonaux, et calcule plus vite", "eigh trie par ordre décroissant", "Il n'y a aucune différence"], answer: 1, explain: "Attention : eigh renvoie les valeurs propres par ordre croissant, il faut retourner l'ordre pour la PCA." },
      { q: "Deux exécutions de la PCA donnent des vecteurs de signes opposés. Est-ce un bogue ?", options: ["Oui, le calcul est instable", "Non : v et −v sont tous deux vecteurs propres ; on fixe une convention de signe", "Oui, il faut changer de graine", "Non, mais les valeurs propres sont aussi de signe opposé"], answer: 1, explain: "Le signe est arbitraire. scikit-learn fixe lui-même une convention pour rendre la PCA reproductible." }
    ],
    challenge: {
      prompt: R`<p>Écris @@puissance_iteree(A, n_iter=200)@@ qui renvoie le tuple @@(lam, v)@@ : la valeur propre dominante de @@A@@ et son vecteur propre de norme 1, dont la plus grande composante en valeur absolue est positive. Pars du vecteur @@np.ones(n)@@, renormalise à chaque itération, et calcule @@lam@@ par le quotient de Rayleigh @@v · (A v)@@ (avec @@v@@ de norme 1).</p>`,
      starter: R`import numpy as np

def puissance_iteree(A, n_iter=200):
    v = np.ones(A.shape[0])
    for _ in range(n_iter):
        v = A @ v
    return float(v.max()), v
`,
      solution: R`import numpy as np

def puissance_iteree(A, n_iter=200):
    A = np.asarray(A, dtype=float)
    v = np.ones(A.shape[0])
    v = v / np.linalg.norm(v)
    for _ in range(n_iter):
        w = A @ v
        v = w / np.linalg.norm(w)
    if v[np.argmax(np.abs(v))] < 0:
        v = -v
    lam = float(v @ (A @ v))
    return lam, v
`,
      tests: R`A = np.array([[4.0, 1.0], [2.0, 3.0]])
lam, v = puissance_iteree(A)
print(round(lam, 4), v.round(4), round(float(np.linalg.norm(v)), 6))
S = np.array([[2.0, 1.0, 0.0], [1.0, 3.0, 1.0], [0.0, 1.0, 4.0]])
lam, v = puissance_iteree(S)
ref = np.linalg.eigvalsh(S).max()
print(round(lam, 4) == round(float(ref), 4), np.allclose(S @ v, lam * v, atol=1e-6))`,
      expected: "5.0 [0.7071 0.7071] 1.0\nTrue True",
      hint: "À chaque tour : w = A @ v puis v = w / np.linalg.norm(w). À la fin, si la composante de plus grande valeur absolue est négative, prends -v. lam = v @ (A @ v)."
    }
  },
  {
    id: "ma-04", section: "Algèbre linéaire", title: "SVD et approximation de rang faible", xp: 90,
    theory: R`<p><strong>Intuition.</strong> La décomposition en valeurs singulières (SVD, singular value decomposition) écrit <em>n'importe quelle</em> matrice, même rectangulaire, comme une somme de couches simples classées par importance. Garder seulement les premières couches donne la meilleure approximation possible avec peu de nombres : compression d'images, systèmes de recommandation, PCA, et l'adaptation LoRA des LLM (module 3) reposent sur cette idée.</p>
<p><strong>Formalisation.</strong></p>
~~~text
A = U Σ Vᵀ          A : (m, n)   U : (m, r)   Σ = diag(σ₁ ≥ σ₂ ≥ … ≥ 0)   Vᵀ : (r, n)
A = σ₁ u₁v₁ᵀ + σ₂ u₂v₂ᵀ + …       une somme de matrices de rang 1
A_k = σ₁ u₁v₁ᵀ + … + σₖ uₖvₖᵀ     la meilleure approximation de rang k (théorème d'Eckart-Young)
part de « l'énergie » gardée = (σ₁² + … + σₖ²) / (σ₁² + … + σᵣ²)
lien avec la PCA : sur X centrée, les directions principales sont les lignes de Vᵀ, les variances σᵢ² / (n − 1)
~~~
~~~py
import numpy as np

# une « image » 60 × 80 : un dégradé, un rectangle et un peu de bruit
i, j = np.mgrid[0:60, 0:80]
image = i / 60 + (j > 30) * (j < 55) * (i > 15) * (i < 45) + np.random.default_rng(0).normal(0, 0.05, (60, 80))

U, s, Vt = np.linalg.svd(image, full_matrices=False)
print(U.shape, s.shape, Vt.shape)
print(s[:5].round(2))                                    # quelques valeurs singulières dominent
for k in [1, 2, 5, 20]:
    approx = U[:, :k] @ np.diag(s[:k]) @ Vt[:k, :]
    erreur = np.linalg.norm(image - approx) / np.linalg.norm(image)
    stockage = k * (60 + 80 + 1) / (60 * 80)
    print(k, round(erreur, 3), f"{stockage:.0%}")
~~~
<p>Avec 2 composantes (6 % des nombres), l'erreur relative est déjà faible : la structure de l'image tient en deux couches, le reste est surtout du bruit. C'est aussi un débruitage.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>@@np.linalg.svd@@ renvoie @@s@@ comme un <em>vecteur</em> : pour reconstruire, il faut @@np.diag(s)@@ (ou @@U * s@@, qui multiplie chaque colonne).</li>
<li>Sans @@full_matrices=False@@, @@U@@ est carrée @@(m, m)@@ : énorme et inutile pour un jeu de données de 100 000 lignes.</li>
<li>Pour une PCA, centre les colonnes d'abord : sinon la première composante pointe vers la moyenne au lieu de la direction de plus grande variance.</li>
<li>Comme pour les vecteurs propres, les signes de @@U@@ et @@V@@ sont arbitraires (par paire) : compare les reconstructions, pas les vecteurs.</li>
<li>La SVD complète coûte cher sur de grandes matrices : on calcule seulement les @@k@@ premières composantes (SVD tronquée, @@TruncatedSVD@@ de scikit-learn, ou @@scipy.sparse.linalg.svds@@).</li></ul>
<p><strong>Valeurs propres ou SVD ?</strong> Les valeurs propres ne concernent que les matrices carrées ; la SVD marche pour toutes, et les valeurs singulières de @@X@@ sont les racines des valeurs propres de @@XᵀX@@. En pratique, la PCA de scikit-learn passe par la SVD de @@X@@ centrée, plus stable que de former @@XᵀX@@.</p>`,
    quiz: [
      { q: "Combien de nombres faut-il pour stocker l'approximation de rang k d'une matrice m × n ?", options: ["m × n", "k × (m + n + 1)", "k²", "m + n"], answer: 1, explain: "k colonnes de U (m nombres), k valeurs singulières, k lignes de Vᵀ (n nombres)." },
      { q: "Pourquoi centrer les données avant une PCA par SVD ?", options: ["Pour accélérer la SVD", "Sans centrage, la première composante capte la moyenne au lieu de la direction de plus grande variance", "Pour rendre les valeurs singulières positives", "Ce n'est pas utile"], answer: 1, explain: "La PCA décrit la variance autour de la moyenne : il faut retirer la moyenne de chaque colonne." },
      { q: "Quel lien entre la SVD de X et les valeurs propres de XᵀX ?", options: ["Aucun", "Les valeurs propres de XᵀX sont les carrés des valeurs singulières de X", "Elles sont égales", "Les valeurs propres sont les racines des valeurs singulières"], answer: 1, explain: "XᵀX = V Σ² Vᵀ : mêmes directions (V), valeurs propres σᵢ²." }
    ],
    challenge: {
      prompt: R`<p>Écris @@approx_rang_k(A, k)@@ qui renvoie l'approximation de rang @@k@@ de @@A@@ par la SVD, et @@energie(A, k)@@ qui renvoie la part de l'énergie gardée, @@(σ₁² + … + σₖ²) / Σσᵢ²@@, en float. @@k@@ ne doit pas dépasser le nombre de valeurs singulières : sinon, lève une @@ValueError@@.</p>`,
      starter: R`import numpy as np

def approx_rang_k(A, k):
    U, s, Vt = np.linalg.svd(A)
    return U[:, :k] @ s[:k] @ Vt[:k, :]

def energie(A, k):
    return 0.0
`,
      solution: R`import numpy as np

def approx_rang_k(A, k):
    U, s, Vt = np.linalg.svd(A, full_matrices=False)
    if k > len(s):
        raise ValueError("k trop grand")
    return U[:, :k] @ np.diag(s[:k]) @ Vt[:k, :]

def energie(A, k):
    s = np.linalg.svd(A, compute_uv=False)
    if k > len(s):
        raise ValueError("k trop grand")
    return float((s[:k] ** 2).sum() / (s ** 2).sum())
`,
      tests: R`A = np.outer([1.0, 2.0, 3.0], [1.0, 0.0, 2.0, 1.0]) + np.outer([0.0, 1.0, 0.0], [0.0, 1.0, 0.0, 0.0]) * 3
A1 = approx_rang_k(A, 1)
print(A1.shape, np.linalg.matrix_rank(A1), round(energie(A, 1), 4), round(energie(A, 2), 4))
print(np.allclose(approx_rang_k(A, 3), A), round(float(np.linalg.norm(A - A1)), 4))
try:
    approx_rang_k(A, 4)
except ValueError:
    print("k trop grand")`,
      expected: "(3, 4) 1 0.9331 1.0\nTrue 2.4946\nk trop grand",
      hint: "np.linalg.svd(A, full_matrices=False) ; reconstruis avec U[:, :k] @ np.diag(s[:k]) @ Vt[:k, :]. Pour l'énergie, np.linalg.svd(A, compute_uv=False) ne renvoie que les valeurs singulières."
    }
  }
];
