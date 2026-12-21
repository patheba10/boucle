/* Cours Deep learning — chapitre « Modèles génératifs et graphes » (module 2 de la section IA, fragment 2d, #264) :
   autoencodeurs et autoencodeurs variationnels, GAN et modèles de diffusion, réseaux de neurones sur graphes.
   Dans le navigateur, « keras » est minikeras ; la CI vérifie les solutions avec le vrai TensorFlow. */
const PY = String.raw;

const LAB = `<p><strong>Sur ta machine</strong> : @@pip install tensorflow@@ (versions vérifiées : TensorFlow 2.21 avec Keras 3.16, pour Python 3.10 à 3.13), ou Google Colab sans rien installer. Le code est du vrai Keras 3 : dans le navigateur, Boucle l'exécute avec une version de Keras écrite en NumPy, dont la CI vérifie qu'elle calcule comme TensorFlow.</p>`;

export default [
  {
    id: "dl-32", section: "Modèles génératifs et graphes", title: "Autoencodeurs et autoencodeurs variationnels", xp: 130, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un <strong>autoencodeur</strong> apprend à recopier son entrée en passant par un goulot étroit : un <strong>encodeur</strong> la comprime en un code de petite dimension (l'espace latent), un <strong>décodeur</strong> la reconstruit. Pour réussir, le code doit garder l'essentiel. Aucune étiquette n'est nécessaire : c'est de l'apprentissage non supervisé (ou auto-supervisé). Usages : compression, débruitage, détection d'anomalies, et, dans sa version variationnelle, génération de nouveaux exemples.</p>
<p><strong>Formalisation.</strong></p>
~~~text
autoencodeur          z = f(x) (k ≪ d dimensions),  x̂ = g(z),  perte ‖x − x̂‖² (ou entropie croisée par pixel)
lien avec la PCA      encodeur et décodeur linéaires + perte quadratique : le meilleur code est le sous-espace de la PCA
débruitage            on entraîne g(f(x + bruit)) ≈ x : le réseau apprend à retirer le bruit
anomalies             erreur de reconstruction élevée = exemple qui ne ressemble pas à l'entraînement
VAE (Kingma et Welling, 2013) : l'encodeur produit une loi q(z|x) = N(μ(x), σ²(x)) au lieu d'un point
  perte  ELBO = reconstruction + KL(q(z|x) ‖ N(0, I)),   KL = ½ Σ (σ² + μ² − 1 − log σ²)
  astuce de reparamétrisation  z = μ + σ ⊙ ε,  ε ~ N(0, I) : le tirage devient dérivable par rapport à μ et σ
  génération  tirer z ~ N(0, I) et décoder : l'espace latent est régulier, sans trous
~~~
~~~py
import numpy as np
import keras
from keras import layers
from sklearn.datasets import load_digits
from sklearn.decomposition import PCA
from sklearn.metrics import roc_auc_score

X, y = load_digits(return_X_y=True)
X = X / 16.0
ordre = np.random.default_rng(42).permutation(len(X))
X, y = X[ordre], y[ordre]
X_tr, X_te, y_tr, y_te = X[:1400], X[1400:], y[:1400], y[1400:]

def autoencodeur(k):
    keras.utils.set_random_seed(0)
    m = keras.Sequential([keras.Input(shape=(64,)), layers.Dense(32, activation="relu"), layers.Dense(k, activation="relu"),   # encodeur
                          layers.Dense(32, activation="relu"), layers.Dense(64, activation="sigmoid")])                    # décodeur
    m.compile(optimizer=keras.optimizers.Adam(0.003), loss="mse")
    return m

for k in (2, 8):
    m = autoencodeur(k)
    m.fit(X_tr, X_tr, epochs=40, verbose=0)                          # la cible est l'entrée elle-même
    pca = PCA(k).fit(X_tr)
    erreur_pca = np.mean((pca.inverse_transform(pca.transform(X_te)) - X_te) ** 2)
    print(f"code de {k} : erreur de reconstruction autoencodeur {np.mean((m.predict(X_te, verbose=0) - X_te) ** 2):.4f}, PCA {erreur_pca:.4f}")

m = autoencodeur(8)
m.fit(X_tr[y_tr < 5], X_tr[y_tr < 5], epochs=40, verbose=0)          # n'a vu que des 0 à 4
erreur = np.mean((m.predict(X_te, verbose=0) - X_te) ** 2, axis=1)
print(f"détecter les chiffres 5 à 9 par l'erreur de reconstruction : AUC {roc_auc_score(y_te >= 5, erreur):.2f}")
~~~
<p>Avec un code de 2 dimensions, l'autoencodeur fait même un peu moins bien que la PCA : petit jeu, réseau mal adapté à une compression aussi forte. Avec 8 dimensions, il la dépasse légèrement. Ce n'est pas une victoire écrasante : la PCA reste la référence à battre. Entraîné sur les chiffres 0 à 4 seulement, il reconstruit mal les 5 à 9 : une AUC d'environ 0,95 pour les détecter sans jamais en avoir vu un. C'est le principe de la détection d'anomalies par reconstruction (pièces défectueuses, fraudes, pannes de capteur).</p>
<p><strong>Le VAE en deux calculs.</strong> La divergence KL entre q = N(μ, σ²) et N(0, 1) a une forme fermée ; on la vérifie par Monte-Carlo, en tirant z avec l'astuce de reparamétrisation :</p>
~~~py
import numpy as np

rng = np.random.default_rng(0)
mu, log_var = 1.5, np.log(0.5)                         # ce que l'encodeur produirait pour un exemple
sigma = np.exp(0.5 * log_var)
kl_ferme = 0.5 * (sigma ** 2 + mu ** 2 - 1 - log_var)
z = mu + sigma * rng.normal(size=200_000)              # reparamétrisation : le hasard est dans ε, pas dans μ et σ
log_q = -0.5 * ((z - mu) / sigma) ** 2 - np.log(sigma) - 0.5 * np.log(2 * np.pi)
log_p = -0.5 * z ** 2 - 0.5 * np.log(2 * np.pi)
print(f"KL forme fermée {kl_ferme:.4f}   Monte-Carlo {np.mean(log_q - log_p):.4f}")
~~~
<p>En Keras, un VAE demande une couche d'échantillonnage et une perte qui dépend des sorties intermédiaires : on l'écrit en sous-classant @@keras.Model@@ avec une méthode @@train_step@@ (exemple « Variational AutoEncoder » de keras.io, à exécuter avec TensorFlow ; le navigateur de Boucle ne gère pas les sous-classes de @@Model@@).</p>
<p><strong>Comparaison.</strong></p>
<table><tr><th>Méthode</th><th>Non linéaire</th><th>Génère</th><th>Quand</th></tr>
<tr><td>PCA</td><td>non</td><td>non</td><td>la référence : rapide, exacte, interprétable</td></tr>
<tr><td>autoencodeur</td><td>oui</td><td>mal (l'espace latent a des trous)</td><td>compression, débruitage, anomalies</td></tr>
<tr><td>VAE</td><td>oui</td><td>oui, images un peu floues</td><td>espace latent régulier, génération contrôlée</td></tr>
<tr><td>GAN, diffusion (leçon suivante)</td><td>oui</td><td>oui, très nettes</td><td>génération d'images de qualité</td></tr></table>
<p><strong>Pièges.</strong> Un code trop large : le réseau recopie sans rien apprendre d'utile ; évaluer la reconstruction sur l'entraînement ; fixer un seuil d'anomalie sans données de validation contenant quelques anomalies ; oublier que le terme KL du VAE est un compromis (trop fort, toutes les entrées ont le même code, c'est l'effondrement de la postérieure).</p>`,
    quiz: [
      { q: "Un autoencodeur linéaire entraîné avec l'erreur quadratique apprend quoi ?", options: ["Rien d'utile", "Le même sous-espace que la PCA (à une transformation près dans ce sous-espace)", "Une classification", "Des plongements de mots"], answer: 1, explain: "C'est un résultat classique : la meilleure reconstruction linéaire de rang k est la projection sur les k premières composantes principales." },
      { q: "Pourquoi l'astuce de reparamétrisation z = μ + σ ε ?", options: ["Pour accélérer le calcul", "Pour que le tirage aléatoire soit dérivable par rapport à μ et σ : le hasard est isolé dans ε, qui ne dépend d'aucun paramètre", "Pour éviter le surapprentissage", "Pour normaliser les données"], answer: 1, explain: "On ne peut pas rétropropager à travers un tirage z ~ N(μ, σ²) ; en l'écrivant comme une fonction déterministe de μ, σ et d'un bruit externe, le gradient passe." },
      { q: "On entraîne un autoencodeur sur des pièces conformes. Comment repère-t-il une pièce défectueuse ?", options: ["Il prédit la classe « défaut »", "Son erreur de reconstruction est plus élevée : le code n'a appris que ce qui ressemble aux pièces conformes", "Son espace latent est vide", "Il ne la repère pas"], answer: 1, explain: "C'est une détection d'anomalies sans exemples d'anomalies à l'entraînement ; on fixe ensuite un seuil sur l'erreur, idéalement avec quelques défauts connus en validation." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@kl_gauss(mu, log_var)@@ : la divergence KL entre N(μ, σ²) (σ² = exp(log_var)) et N(0, 1), sommée sur la dernière dimension. Puis @@echantillonner(mu, log_var, eps)@@ : l'astuce de reparamétrisation. Les entrées sont des tableaux NumPy de forme (lot, k) ; @@kl_gauss@@ renvoie un tableau (lot,).</p>`,
      starter: "import numpy as np\n\ndef kl_gauss(mu, log_var):\n    return np.sum(mu ** 2, axis=-1)\n\ndef echantillonner(mu, log_var, eps):\n    return mu + log_var * eps\n",
      solution: PY`import numpy as np

def kl_gauss(mu, log_var):
    return 0.5 * np.sum(np.exp(log_var) + mu ** 2 - 1 - log_var, axis=-1)

def echantillonner(mu, log_var, eps):
    return mu + np.exp(0.5 * log_var) * eps`,
      tests: PY`import numpy as np
print(kl_gauss(np.zeros((2, 3)), np.zeros((2, 3))).tolist(), round(float(kl_gauss(np.array([[1.0, 0.0]]), np.array([[0.0, np.log(2.0)]]))[0]), 4))
rng = np.random.default_rng(0)
mu, lv = np.array([[0.7, -1.2]]), np.array([[np.log(0.3), np.log(2.0)]])
z = echantillonner(mu, lv, rng.normal(size=(100_000, 2)))
print(np.allclose(z.mean(axis=0), mu[0], atol=0.02), np.allclose(z.var(axis=0), np.exp(lv[0]), atol=0.03))`,
      expected: "[0.0, 0.0] 0.6534\nTrue True",
      hint: "KL = ½ Σ (σ² + μ² − 1 − log σ²) avec σ² = exp(log_var). Et σ = exp(½ log_var), pas log_var lui-même."
    }
  },
  {
    id: "dl-33", section: "Modèles génératifs et graphes", title: "GAN et modèles de diffusion", xp: 140, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Deux façons d'apprendre à générer. Un <strong>GAN</strong> (generative adversarial network, Goodfellow et al., 2014) oppose un <strong>générateur</strong>, qui fabrique des exemples à partir de bruit, à un <strong>discriminateur</strong>, qui apprend à distinguer le vrai du faux ; chacun s'améliore contre l'autre. Un <strong>modèle de diffusion</strong> (Ho et al., 2020) apprend l'inverse d'un processus simple : on détruit les données en ajoutant du bruit, pas à pas, et un réseau apprend à retirer ce bruit ; pour générer, on part du bruit pur et on débruite. C'est la technique derrière Stable Diffusion et la plupart des générateurs d'images actuels.</p>
<p><strong>Formalisation.</strong></p>
~~~text
GAN       min_G max_D  E_x[log D(x)] + E_z[log(1 − D(G(z)))]
          en pratique, G maximise log D(G(z)) (perte « non saturante », gradients plus forts au début)
          on cherche un équilibre, pas un minimum : l'entraînement peut osciller, et G peut ne produire
          qu'une partie de la diversité des données (effondrement de modes, mode collapse)
diffusion (DDPM) : β₁ … β_T petits,  α_t = 1 − β_t,  ᾱ_t = Π_{s≤t} α_s
  avant   x_t = √ᾱ_t · x₀ + √(1 − ᾱ_t) · ε,   ε ~ N(0, I)       (forme fermée : pas besoin de simuler les t pas)
  appris  ε_θ(x_t, t) ≈ ε,  perte ‖ε − ε_θ(x_t, t)‖²              (une simple régression !)
  retour  x_{t−1} = (x_t − β_t / √(1 − ᾱ_t) · ε_θ(x_t, t)) / √α_t + √β_t · z,   z ~ N(0, I) (sauf au dernier pas)
~~~
<p><strong>Un GAN minuscule</strong>, écrit à la main : le générateur est G(z) = a·z + b, le discriminateur une régression logistique sur x et x². Les vraies données suivent N(4 ; 1,5²).</p>
~~~py
import numpy as np

rng = np.random.default_rng(0)
sig = lambda s: 1 / (1 + np.exp(-s))
D = lambda x, w: sig(w[0] * (x / 5) ** 2 + w[1] * (x / 5) + w[2])     # discriminateur
a, b, w = 1.0, 0.0, np.zeros(3)                                       # générateur G(z) = a·z + b
for etape in range(1, 8001):
    reel, z = rng.normal(4, 1.5, 128), rng.normal(size=128)
    faux = a * z + b
    for x, cible in ((reel, 1.0), (faux, 0.0)):                         # D : régression logistique vrai / faux
        g = cible - D(x, w)
        w += 0.05 * np.array([np.mean(g * (x / 5) ** 2), np.mean(g * x / 5), np.mean(g)])
    dlogD = (1 - D(faux, w)) * (2 * w[0] * faux / 25 + w[1] / 5)       # ∂ log D(x)/∂x en x = G(z)
    a += 0.02 * np.mean(dlogD * z)                                      # G : monter log D(G(z))
    b += 0.02 * np.mean(dlogD)
    if etape in (1, 1000, 2000, 4000, 6000, 8000):
        print(f"étape {etape:5d} : G produit moyenne {b:5.2f}, écart-type {abs(a):4.2f}   D(réel) = {np.mean(D(reel, w)):.2f}")
~~~
<p>La moyenne est trouvée vite (environ 4). L'écart-type, lui, oscille (0,4, puis 2,5, puis 1,2) autour de la bonne valeur 1,5 sans s'y fixer, et le discriminateur finit à 0,5 : il ne distingue plus rien, ce qui ne prouve pas que le générateur soit parfait. C'est la difficulté des GAN, même sur un exemple à cinq paramètres.</p>
<p><strong>Un modèle de diffusion</strong> sur des points du plan (deux demi-lunes), avec un réseau dense ordinaire qui prédit le bruit :</p>
~~~py
import numpy as np
import keras
from keras import layers
from sklearn.datasets import make_moons

x0, _ = make_moons(2000, noise=0.05, random_state=0)
x0 = (x0 - x0.mean(axis=0)) / x0.std(axis=0)
T = 50
betas = np.linspace(1e-4, 0.25, T)
alphas, abar = 1 - betas, np.cumprod(1 - betas)
rng = np.random.default_rng(0)

i, t, eps = rng.integers(0, len(x0), 20000), rng.integers(0, T, 20000), rng.normal(size=(20000, 2))
xt = np.sqrt(abar[t])[:, None] * x0[i] + np.sqrt(1 - abar[t])[:, None] * eps        # bruiter, en une formule
keras.utils.set_random_seed(0)
debruiteur = keras.Sequential([keras.Input(shape=(3,)), layers.Dense(64, activation="relu"), layers.Dense(64, activation="relu"),
                               layers.Dense(64, activation="relu"), layers.Dense(2)])
debruiteur.compile(optimizer=keras.optimizers.Adam(0.002), loss="mse")
debruiteur.fit(np.column_stack([xt, t / T]), eps, epochs=15, batch_size=128, verbose=0)  # entrée : (x_t, t/T) ; cible : ε

x = rng.normal(size=(500, 2))                                       # on part du bruit pur
for s in reversed(range(T)):
    e = debruiteur.predict(np.column_stack([x, np.full(len(x), s / T)]), batch_size=500, verbose=0)
    x = (x - betas[s] / np.sqrt(1 - abar[s]) * e) / np.sqrt(alphas[s])
    if s > 0:
        x += np.sqrt(betas[s]) * rng.normal(size=x.shape)

distance = lambda pts: np.sqrt(((pts[:, None] - x0[None]) ** 2).sum(-1)).min(axis=1).mean()
print(f"distance moyenne au vrai nuage : bruit pur {distance(rng.normal(size=(500, 2))):.3f}, points générés {distance(x):.3f}")
~~~
<p>Les points générés sont environ quatre fois plus près des demi-lunes que du bruit de départ (0,08 contre 0,28) : le modèle a appris la forme. Un vrai générateur d'images fait la même chose avec un U-Net (leçon dl-27) à la place du réseau dense, des images à la place des points, et environ 1 000 pas.</p>
<p><strong>Comparaison.</strong></p>
<table><tr><th></th><th>VAE</th><th>GAN</th><th>Diffusion</th></tr>
<tr><td>qualité des images</td><td>floues</td><td>nettes</td><td>nettes</td></tr>
<tr><td>diversité</td><td>bonne</td><td>risque d'effondrement de modes</td><td>bonne</td></tr>
<tr><td>entraînement</td><td>stable</td><td>instable (équilibre à deux joueurs)</td><td>stable : une régression du bruit</td></tr>
<tr><td>génération</td><td>une passe</td><td>une passe</td><td>des dizaines à des centaines de passes (accélérées par DDIM, la distillation)</td></tr></table>
<p><strong>Pièges.</strong> Juger un GAN à la perte de son discriminateur (elle ne mesure pas la qualité) ; évaluer un générateur à l'œil sur quelques exemples choisis (on utilise des mesures comme la FID sur des milliers d'images) ; oublier de donner le pas t au débruiteur ; confondre le nombre de pas d'entraînement et le nombre de pas de génération. Et pour les usages réels : droits sur les données d'entraînement, et contenus générés trompeurs.</p>`,
    quiz: [
      { q: "Pourquoi l'entraînement d'un GAN est-il instable ?", options: ["Parce qu'il utilise Adam", "On cherche un équilibre entre deux joueurs qui s'adaptent l'un à l'autre, pas le minimum d'une perte unique : les paramètres peuvent tourner autour de l'équilibre", "Parce que le bruit est gaussien", "Parce que le discriminateur est trop simple"], answer: 1, explain: "Chaque mise à jour change le problème de l'autre réseau. Les oscillations et l'effondrement de modes en sont les symptômes classiques." },
      { q: "Que prédit le réseau d'un modèle de diffusion de type DDPM ?", options: ["L'image finale directement", "Le bruit ε ajouté à x₀ pour obtenir x_t, à partir de x_t et du pas t", "La classe de l'image", "La probabilité que l'image soit vraie"], answer: 1, explain: "L'entraînement est une régression : ‖ε − ε_θ(x_t, t)‖². À la génération, on retire le bruit prédit pas à pas." },
      { q: "Pourquoi peut-on entraîner un modèle de diffusion sans simuler les t pas de bruitage ?", options: ["On ne peut pas", "Parce que x_t = √ᾱ_t x₀ + √(1 − ᾱ_t) ε a une forme fermée : on tire t au hasard et on bruite directement", "Parce que t est toujours petit", "Parce qu'on utilise un GAN"], answer: 1, explain: "Une somme de bruits gaussiens indépendants reste gaussienne : la loi de x_t sachant x₀ se calcule en une fois." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@bruiter(x0, t, abar, eps)@@ : x_t = √ᾱ_t · x₀ + √(1 − ᾱ_t) · ε, où @@t@@ est un tableau d'entiers (un pas par ligne de x0). Puis @@pas_inverse(x, eps_predit, t, betas, abar, z)@@ : un pas de génération DDPM, avec @@z@@ le bruit à ajouter (on ne l'ajoute pas si t = 0) ; ici t est un entier, le même pour toutes les lignes.</p>`,
      starter: "import numpy as np\n\ndef bruiter(x0, t, abar, eps):\n    return x0 + eps\n\ndef pas_inverse(x, eps_predit, t, betas, abar, z):\n    return x - eps_predit\n",
      solution: PY`import numpy as np

def bruiter(x0, t, abar, eps):
    a = abar[t][:, None]
    return np.sqrt(a) * x0 + np.sqrt(1 - a) * eps

def pas_inverse(x, eps_predit, t, betas, abar, z):
    moyenne = (x - betas[t] / np.sqrt(1 - abar[t]) * eps_predit) / np.sqrt(1 - betas[t])
    return moyenne + np.sqrt(betas[t]) * z if t > 0 else moyenne`,
      tests: PY`import numpy as np
betas = np.linspace(1e-4, 0.25, 50)
abar = np.cumprod(1 - betas)
rng = np.random.default_rng(0)
x0, eps = rng.normal(3, 0.1, size=(20000, 2)), rng.normal(size=(20000, 2))
fin = bruiter(x0, np.full(20000, 49), abar, eps)
print(np.allclose(fin.mean(axis=0), np.sqrt(abar[49]) * 3, atol=0.03), np.allclose(fin.std(axis=0), 1, atol=0.05))   # presque du bruit pur : √ᾱ₄₉ ≈ 0,04
xt = bruiter(x0[:3], np.array([5, 5, 5]), abar, eps[:3])
print(np.allclose(pas_inverse(xt, eps[:3], 0, betas, abar, eps[:3]), (xt - betas[0] / np.sqrt(1 - abar[0]) * eps[:3]) / np.sqrt(1 - betas[0])))
print(np.round(bruiter(np.array([[2.0]]), np.array([0]), np.array([0.64]), np.array([[1.0]])), 3).tolist())`,
      expected: "True True\nTrue\n[[2.2]]",
      hint: "√ᾱ_t · x₀ + √(1 − ᾱ_t) · ε avec abar[t][:, None] pour diffuser par ligne. Pour le pas inverse : (x − β_t/√(1 − ᾱ_t) · ε̂)/√α_t, puis + √β_t · z si t > 0."
    }
  },
  {
    id: "dl-34", section: "Modèles génératifs et graphes", title: "Réseaux de neurones sur graphes (GNN)", xp: 120, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Beaucoup de données sont des <strong>graphes</strong> : des personnes et leurs relations, des comptes et leurs virements (fraude), des atomes et leurs liaisons (chimie), des routes. Un réseau de neurones sur graphe (graph neural network, GNN) calcule la représentation de chaque nœud à partir de la sienne et de celles de ses voisins, couche après couche : après k couches, un nœud « voit » tout son voisinage à k sauts. C'est une convolution, mais sur une structure irrégulière.</p>
<p><strong>Formalisation</strong> (convolution de graphe, GCN, Kipf et Welling, 2017) :</p>
~~~text
graphe        n nœuds, matrice d'adjacence A (n × n), caractéristiques des nœuds X (n × d)
normalisation Â = D̃^(−1/2) (A + I) D̃^(−1/2)          A + I : chaque nœud se garde lui-même ; D̃ : degrés de A + I
couche GCN    H' = σ(Â H W)                            la moyenne pondérée des voisins, puis une couche dense partagée
SGC           (Wu et al., 2019) retirer les non-linéarités intermédiaires : Â^K X, puis un classifieur linéaire
              → le « passage de messages » devient un prétraitement, et le modèle une régression logistique
autres        GraphSAGE (échantillonne les voisins, passe à l'échelle), GAT (attention sur les voisins),
              message passing général (MPNN) ; tâches : nœuds, liens (recommandation), graphes entiers (molécules)
~~~
<p><strong>Le club de karaté de Zachary</strong> (1977) : 34 membres, 78 amitiés ; le club s'est scindé en deux camps. On ne connaît le camp que de deux membres (l'instructeur et le président). Peut-on deviner les 32 autres à partir des amitiés seulement ?</p>
~~~py
import numpy as np
import networkx as nx
import keras
from keras import layers

G = nx.karate_club_graph()                                       # fourni par networkx
A = nx.to_numpy_array(G, nodelist=range(34), weight=None)
y = np.array([G.nodes[i]["club"] == "Officer" for i in range(34)], dtype=float)
A_tilde = A + np.eye(34)
degres = A_tilde.sum(axis=1)
A_chapeau = A_tilde / np.sqrt(degres[:, None] * degres[None, :])
X = np.eye(34)                                                    # aucune information sur les membres : un indicateur par nœud
connus = [0, 33]
inconnus = [i for i in range(34) if i not in connus]

for K in (0, 1, 2, 3):
    H = np.linalg.matrix_power(A_chapeau, K) @ X                  # K tours de passage de messages
    keras.utils.set_random_seed(0)
    m = keras.Sequential([keras.Input(shape=(34,)), layers.Dense(1, activation="sigmoid")])
    m.compile(optimizer=keras.optimizers.Adam(0.1), loss="binary_crossentropy")
    m.fit(H[connus], y[connus], epochs=100, verbose=0)            # deux exemples étiquetés seulement
    p = m.predict(H, verbose=0).ravel() > 0.5
    print(f"K = {K} : exactitude sur les 32 membres inconnus {np.mean(p[inconnus] == y[inconnus]):.2f}")
~~~
<p>Sans le graphe (K = 0), on est au hasard : rien ne relie un membre inconnu aux deux connus. Dès un tour de passage de messages, l'exactitude monte à environ 0,94, et à 0,97 avec trois tours. Le graphe porte presque toute l'information. C'est de l'apprentissage <strong>semi-supervisé</strong> : les nœuds sans étiquette participent par leurs liens.</p>
<p><strong>Les outils</strong> (versions vérifiées sur PyPI ; aucun ne tourne dans le navigateur) : PyTorch Geometric 2.8.1 (@@torch-geometric@@) et DGL pour PyTorch, TF-GNN 1.0.3 (@@tensorflow-gnn@@) pour TensorFlow, Spektral 1.3.1 pour Keras. Pour un graphe de taille moyenne, la formule ci-dessus en NumPy ou SciPy (matrices creuses) suffit souvent.</p>
<p><strong>Pièges.</strong> Une matrice dense n × n pour un graphe d'un million de nœuds (il faut des matrices creuses et l'échantillonnage de voisins) ; trop de couches : toutes les représentations finissent par se ressembler (lissage excessif, over-smoothing) ; une fuite par les liens (une arête créée après l'événement à prédire, par exemple un virement de remboursement pour détecter une fraude) ; évaluer en mélangeant des nœuds de test reliés à ceux d'entraînement sans le savoir.</p>`,
    quiz: [
      { q: "Que calcule Â H dans une couche GCN ?", options: ["Une multiplication de poids", "Pour chaque nœud, une moyenne pondérée de sa propre représentation et de celles de ses voisins", "Le degré de chaque nœud", "Une attention"], answer: 1, explain: "Â = D̃^(−1/2)(A + I)D̃^(−1/2) : la ligne du nœud i a des poids non nuls sur i et ses voisins. La matrice W vient ensuite, partagée par tous les nœuds." },
      { q: "Pourquoi ajoute-t-on I à A avant de normaliser ?", options: ["Pour inverser la matrice", "Pour que chaque nœud garde sa propre information dans la moyenne, et pas seulement celle de ses voisins", "Pour rendre le graphe orienté", "C'est inutile"], answer: 1, explain: "Sans la boucle sur soi-même, la représentation d'un nœud ne dépendrait que de ses voisins." },
      { q: "On empile 20 couches GCN et toutes les représentations de nœuds deviennent presque identiques. Comment s'appelle ce phénomène ?", options: ["Le surapprentissage", "Le lissage excessif (over-smoothing) : la moyenne répétée sur les voisins efface les différences", "La disparition du gradient", "L'effondrement de modes"], answer: 1, explain: "Â^K converge vers une matrice de rang 1 (sur un graphe connexe) : après de nombreux tours, chaque nœud voit tout le graphe de la même façon." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@normaliser(A)@@ qui renvoie Â = D̃^(−1/2) (A + I) D̃^(−1/2), où D̃ est la matrice diagonale des degrés de A + I. Puis @@propager(A, X, K)@@ qui renvoie Â^K X (K tours de passage de messages ; K = 0 renvoie X). A est une matrice d'adjacence symétrique NumPy.</p>`,
      starter: "import numpy as np\n\ndef normaliser(A):\n    return A / A.sum(axis=1, keepdims=True)\n\ndef propager(A, X, K):\n    return normaliser(A) @ X\n",
      solution: PY`import numpy as np

def normaliser(A):
    A_tilde = A + np.eye(len(A))
    d = A_tilde.sum(axis=1)
    return A_tilde / np.sqrt(d[:, None] * d[None, :])

def propager(A, X, K):
    A_chapeau = normaliser(A)
    for _ in range(K):
        X = A_chapeau @ X
    return X`,
      tests: PY`import numpy as np
chemin = np.array([[0, 1, 0], [1, 0, 1], [0, 1, 0]], dtype=float)   # trois nœuds en ligne
print(np.round(normaliser(chemin), 3).tolist())
X = np.array([[1.0], [0.0], [0.0]])
print(propager(chemin, X, 0).ravel().tolist(), np.round(propager(chemin, X, 2), 3).ravel().tolist(), np.allclose(normaliser(chemin), normaliser(chemin).T))`,
      expected: "[[0.5, 0.408, 0.0], [0.408, 0.333, 0.408], [0.0, 0.408, 0.5]]\n[1.0, 0.0, 0.0] [0.417, 0.34, 0.167] True",
      hint: "A_tilde = A + I ; d = A_tilde.sum(axis=1) ; l'élément (i, j) vaut A_tilde[i, j] / √(d_i d_j). Pour K tours, multiplie K fois par Â."
    }
  }
];
