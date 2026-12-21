/* Cours Deep learning — chapitre « Entraîner un réseau profond » (module 2 de la section IA, fragment 2a, #255) :
   initialisation et gradients qui disparaissent, optimiseurs et taux d'apprentissage, normalisations, régularisation.
   Dans le navigateur, « keras » est minikeras (public/assets/py/minikeras.py) ; la CI vérifie les solutions avec le vrai
   TensorFlow (scripts/verifier_tf.mjs) et la parité numérique des couches et optimiseurs (tests/tf). */
const PY = String.raw;

const LAB = `<p><strong>Sur ta machine</strong> : @@pip install tensorflow@@ (versions vérifiées : TensorFlow 2.21 avec Keras 3.16, pour Python 3.10 à 3.13), ou Google Colab sans rien installer. Le code est du vrai Keras 3 : dans le navigateur, Boucle l'exécute avec une version de Keras écrite en NumPy, dont la CI vérifie qu'elle calcule comme TensorFlow (mêmes poids après entraînement, à 10⁻⁴ près).</p>`;

const CHIFFRES = PY`import numpy as np
import keras
from keras import layers
from sklearn.datasets import load_digits

X, y = load_digits(return_X_y=True)
X = X / 16.0
ordre = np.random.default_rng(42).permutation(len(X))
X, y = X[ordre], y[ordre]`;

export default [
  {
    id: "dl-21", section: "Entraîner un réseau profond", title: "Initialisation, activations et gradients qui disparaissent", xp: 120, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un réseau profond multiplie le signal par une matrice de poids à chaque couche, à l'aller comme au retour. Si chaque multiplication réduit un peu la variance, après 30 couches il ne reste rien : les activations s'éteignent et les gradients des premières couches deviennent nuls, ce qu'on appelle la <strong>disparition du gradient</strong> (vanishing gradient). Si chaque multiplication l'augmente, tout explose (exploding gradient). L'initialisation des poids et le choix de l'activation servent à garder cette variance constante.</p>
<p><strong>Formalisation.</strong> Pour une couche z = W x, avec des poids indépendants de variance σ² et n_in entrées : Var(z) = n_in · σ² · E[x²].</p>
~~~text
garder Var(z) = Var(x) à l'aller et au retour :
  Glorot / Xavier (2010)  σ² = 2 / (n_in + n_out)       activations symétriques : tanh, sigmoïde, linéaire
  He / Kaiming (2015)     σ² = 2 / n_in                  ReLU et variantes : ReLU annule la moitié du signal, d'où le 2
  LeCun                   σ² = 1 / n_in                  SELU
Keras : kernel_initializer="glorot_uniform" par défaut ; "he_normal" = loi normale tronquée à 2σ, d'écart-type √(2/n_in)

au retour :   ∂L/∂x₁ = (Π_k Wₖᵀ diag(f′(zₖ))) ∂L/∂x_L
  sigmoïde : f′ ≤ 0,25   → le produit de 20 dérivées est au plus 0,25²⁰ ≈ 10⁻¹²
  ReLU     : f′ ∈ {0, 1} → pas d'atténuation systématique, mais des neurones « morts » si z reste négatif
~~~
<p>Propageons 500 vecteurs dans 30 couches de 256 neurones, et mesurons l'écart-type des activations aux couches 1, 10, 20 et 30 :</p>
~~~py
import numpy as np

rng = np.random.default_rng(0)
x0 = rng.normal(size=(500, 256))
def propager(init, activation, couches=30):
    x, mesures = x0, []
    for c in range(1, couches + 1):
        sigma = {"petite (0,01)": 0.01, "Glorot": np.sqrt(2 / (256 + 256)), "He": np.sqrt(2 / 256)}[init]
        z = x @ rng.normal(0, sigma, (256, 256))
        x = np.tanh(z) if activation == "tanh" else np.maximum(0, z)
        if c in (1, 10, 20, 30):
            mesures.append(round(float(x.std()), 4))
    return mesures
for init, activation in [("petite (0,01)", "tanh"), ("Glorot", "tanh"), ("Glorot", "relu"), ("He", "relu")]:
    print(f"{init:14s} + {activation:4s} : écart-type aux couches 1, 10, 20, 30 = {propager(init, activation)}")
~~~
<p>Avec des poids trop petits, le signal meurt dès la 10e couche. Glorot convient à tanh, mais avec ReLU la variance est divisée par deux à chaque couche (0,0009 à la 20e) ; He la maintient.</p>
<p>Le même phénomène, vu de l'entraînement : un réseau de 10 couches cachées, entraîné 8 époques sur les chiffres manuscrits avec Adam (leçon suivante).</p>
~~~py
${CHIFFRES}

def profond(activation, init):
    keras.utils.set_random_seed(0)
    cachees = [layers.Dense(64, activation=activation, kernel_initializer=init) for _ in range(10)]
    m = keras.Sequential([keras.Input(shape=(64,))] + cachees + [layers.Dense(10, activation="softmax")])
    m.compile(optimizer=keras.optimizers.Adam(0.001), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    h = m.fit(X[:1500], y[:1500], validation_data=(X[1500:], y[1500:]), epochs=8, verbose=0)
    return h.history["val_accuracy"][-1]

for activation, init in [("sigmoid", "glorot_uniform"), ("relu", "he_normal"), ("gelu", "he_normal")]:
    print(f"{activation:8s} {init:15s} exactitude de validation : {profond(activation, init):.2f}")
~~~
<p>Le réseau sigmoïde reste au hasard (environ 0,1 pour 10 classes) : ses premières couches ne reçoivent aucun gradient utile, et même Adam, qui adapte la taille de chaque pas, ne le sauve pas. ReLU et GELU avec l'initialisation de He atteignent environ 0,94. Avec SGD et un taux de 0,1, le même réseau ReLU échoue une fois sur deux selon la graine : profondeur, activation, initialisation et optimiseur se règlent ensemble.</p>
<p><strong>Les activations modernes.</strong></p>
<table><tr><th>Activation</th><th>Formule</th><th>Avantage</th><th>Limite</th></tr>
<tr><td>ReLU</td><td>max(0, z)</td><td>simple, gradient 1 pour z &gt; 0</td><td>neurones morts ; non dérivable en 0</td></tr>
<tr><td>Leaky ReLU</td><td>z si z &gt; 0, sinon 0,2 z (pente par défaut de Keras 3)</td><td>pas de neurone mort</td><td>une pente à choisir</td></tr>
<tr><td>ELU</td><td>z si z &gt; 0, sinon eᶻ − 1</td><td>moyenne des sorties proche de 0</td><td>exponentielle plus coûteuse</td></tr>
<tr><td>GELU (gaussian error linear unit)</td><td>z · Φ(z), Φ la fonction de répartition normale</td><td>lisse ; standard des transformers (BERT, GPT)</td><td>plus coûteuse ; Keras a aussi une approximation par tanh</td></tr>
<tr><td>SiLU / swish</td><td>z · σ(z)</td><td>lisse, non monotone ; réseaux de vision récents</td><td>idem</td></tr></table>
<p><strong>Contre l'explosion</strong> : l'écrêtage du gradient (gradient clipping). @@keras.optimizers.Adam(clipnorm=1.0)@@ ramène la norme de chaque gradient à 1 au plus, @@global_clipnorm=1.0@@ la norme de l'ensemble, @@clipvalue=0.5@@ chaque composante. Indispensable pour les réseaux récurrents (chapitre « Séquences »).</p>
<p><strong>Pièges.</strong> Initialiser tous les poids à la même valeur : tous les neurones d'une couche restent identiques (symétrie jamais brisée). Combiner ReLU et une initialisation trop petite. Conclure qu'un réseau profond « n'apprend pas » sans regarder la norme des gradients par couche. Et ne pas confondre : les connexions résiduelles (chapitre suivant) et la normalisation (leçon dl-23) sont les autres remèdes, plus puissants, qui permettent les réseaux de 100 couches.</p>`,
    quiz: [
      { q: "Un réseau ReLU de 40 couches, initialisé avec Glorot, ne bouge pas : ses activations profondes sont presque nulles. Quelle correction ?", options: ["Passer à la sigmoïde", "Initialiser avec He (σ² = 2/n_in), qui compense la moitié du signal annulée par ReLU", "Augmenter le nombre d'époques", "Mettre tous les poids à 1"], answer: 1, explain: "ReLU met à zéro la moitié des valeurs : avec Glorot, la variance est divisée par 2 environ à chaque couche. He double la variance des poids pour compenser." },
      { q: "Pourquoi la sigmoïde provoque-t-elle la disparition du gradient dans un réseau profond ?", options: ["Elle n'est pas dérivable", "Sa dérivée vaut au plus 0,25 : le gradient est multiplié par un facteur inférieur à 0,25 à chaque couche", "Elle sort des valeurs négatives", "Elle est trop lente"], answer: 1, explain: "La rétropropagation multiplie les dérivées des couches : 0,25¹⁰ ≈ 10⁻⁶." },
      { q: "Que fait clipnorm=1.0 dans un optimiseur Keras ?", options: ["Il limite les poids à [−1, 1]", "Il ramène la norme de chaque gradient à 1 s'il la dépasse, sans changer sa direction", "Il normalise les entrées", "Il arrête l'entraînement si la perte dépasse 1"], answer: 1, explain: "C'est l'écrêtage par la norme : g ← g · min(1, 1/‖g‖). La direction est gardée, seul le pas est borné." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@ecart_type(nom, fan_in, fan_out)@@ qui renvoie l'écart-type σ d'une loi normale (non tronquée) pour @@"glorot"@@, @@"he"@@ et @@"lecun"@@. Puis @@propager(x, couches, nom, activation, graine)@@ : avec @@rng = np.random.default_rng(graine)@@, chaque couche tire @@W = rng.normal(0, ecart_type(nom, d, d), (d, d))@@ (d = nombre de colonnes de x), calcule x @ W puis l'activation @@"relu"@@ ou @@"tanh"@@ ; renvoie l'écart-type final.</p>`,
      starter: "import numpy as np\n\ndef ecart_type(nom, fan_in, fan_out):\n    return 0.01\n\ndef propager(x, couches, nom, activation, graine):\n    rng = np.random.default_rng(graine)\n    for _ in range(couches):\n        d = x.shape[1]\n        x = np.maximum(0, x @ rng.normal(0, ecart_type(nom, d, d), (d, d)))\n    return x.std()\n",
      solution: PY`import numpy as np

def ecart_type(nom, fan_in, fan_out):
    variance = {"glorot": 2 / (fan_in + fan_out), "he": 2 / fan_in, "lecun": 1 / fan_in}[nom]
    return np.sqrt(variance)

def propager(x, couches, nom, activation, graine):
    rng = np.random.default_rng(graine)
    for _ in range(couches):
        d = x.shape[1]
        z = x @ rng.normal(0, ecart_type(nom, d, d), (d, d))
        x = np.maximum(0, z) if activation == "relu" else np.tanh(z)
    return x.std()`,
      tests: PY`import numpy as np
print(round(float(ecart_type("glorot", 256, 128)), 4), round(float(ecart_type("he", 256, 128)), 4), round(float(ecart_type("lecun", 256, 128)), 4))
x = np.random.default_rng(1).normal(size=(300, 128))
he = propager(x, 50, "he", "relu", 0)
print(0.1 < he < 10, propager(x, 50, "glorot", "relu", 0) < 1e-3, 0.02 < propager(x, 50, "glorot", "tanh", 0) < 1)`,
      expected: "0.0722 0.0884 0.0625\nTrue True True",
      hint: "Glorot : √(2 / (fan_in + fan_out)) ; He : √(2 / fan_in) ; LeCun : √(1 / fan_in). Dans propager, applique ReLU ou tanh selon l'argument."
    }
  },
  {
    id: "dl-22", section: "Entraîner un réseau profond", title: "Optimiseurs et taux d'apprentissage", xp: 130, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> La descente de gradient fait un pas proportionnel à la pente. Dans une vallée étroite (une direction très raide, une autre presque plate), elle rebondit d'un bord à l'autre si le pas est grand, et avance à peine si le pas est petit. Les optimiseurs modernes corrigent cela : le <strong>momentum</strong> accumule une vitesse dans la direction qui persiste, <strong>RMSprop</strong> et <strong>Adam</strong> adaptent le pas de chaque paramètre à la taille de ses gradients récents.</p>
<p><strong>Formalisation</strong> (g le gradient, η le taux d'apprentissage ; les formules sont celles de Keras 3) :</p>
~~~text
SGD               θ ← θ − η g
momentum          v ← β v − η g ;   θ ← θ + v                     β = 0,9 typiquement
Nesterov          θ ← θ + β v − η g   (avec v mis à jour comme ci-dessus : un pas « en avance »)
RMSprop           s ← ρ s + (1 − ρ) g² ;   θ ← θ − η g / √(s + ε)
Adam              m ← β₁ m + (1 − β₁) g ;   v ← β₂ v + (1 − β₂) g²   (β₁ = 0,9, β₂ = 0,999, ε = 10⁻⁷)
                  θ ← θ − η · √(1 − β₂ᵗ)/(1 − β₁ᵗ) · m / (√v + ε)     correction du biais des débuts
AdamW             θ ← θ − η λ θ   puis le pas d'Adam                   décroissance des poids découplée (Loshchilov et Hutter, 2019)
stabilité de SGD  sur f = ½ Σ aᵢ θᵢ², il faut η < 2 / max(aᵢ)
~~~
<p>Sur la vallée f(x, y) = ½ (x² + 50 y²), partie de (−10, 1), combien d'itérations pour descendre sous 10⁻⁶ ?</p>
~~~py
import numpy as np

A = np.array([1.0, 50.0])
f = lambda w: 0.5 * np.sum(A * w ** 2)
grad = lambda w: A * w

def courir(pas, n=2000):
    w, etat = np.array([-10.0, 1.0]), {}
    for t in range(1, n + 1):
        w = pas(w, grad(w), etat, t)
        if f(w) < 1e-6:
            return t
        if not f(w) < 1e12:
            return "diverge"
    return f"plus de {n}"

def sgd(lr):
    return lambda w, g, e, t: w - lr * g
def momentum(lr, beta=0.9):
    def pas(w, g, e, t):
        e["v"] = beta * e.get("v", 0) - lr * g
        return w + e["v"]
    return pas
def adam(lr, b1=0.9, b2=0.999, eps=1e-7):
    def pas(w, g, e, t):
        e["m"] = b1 * e.get("m", 0) + (1 - b1) * g
        e["v"] = b2 * e.get("v", 0) + (1 - b2) * g * g
        return w - lr * np.sqrt(1 - b2 ** t) / (1 - b1 ** t) * e["m"] / (np.sqrt(e["v"]) + eps)
    return pas

for nom, p in [("SGD η = 0,041", sgd(0.041)), ("SGD η = 0,039", sgd(0.039)), ("SGD η = 0,02", sgd(0.02)),
               ("momentum η = 0,02", momentum(0.02)), ("Adam η = 0,1", adam(0.1)), ("Adam η = 0,5", adam(0.5))]:
    print(f"{nom:18s} : {courir(p)}")
~~~
<p>La limite théorique 2/50 = 0,04 se vérifie au millième : 0,041 diverge, 0,039 converge. Le momentum, au même taux que le SGD prudent, va presque trois fois plus vite. Adam tolère des taux bien plus grands, parce qu'il divise chaque pas par la taille typique du gradient.</p>
<p>Sur les chiffres manuscrits, cinq époques avec chaque optimiseur à son réglage habituel :</p>
~~~py
${CHIFFRES}

def essai(optimiseur):
    keras.utils.set_random_seed(0)
    m = keras.Sequential([keras.Input(shape=(64,)), layers.Dense(128, activation="relu"), layers.Dense(10, activation="softmax")])
    m.compile(optimizer=optimiseur, loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    h = m.fit(X[:1500], y[:1500], validation_data=(X[1500:], y[1500:]), epochs=5, verbose=0)
    return h.history["val_accuracy"][-1]

for nom, o in [("SGD 0,01", keras.optimizers.SGD(0.01)), ("SGD 0,01 + momentum 0,9", keras.optimizers.SGD(0.01, momentum=0.9)),
               ("RMSprop 0,001", keras.optimizers.RMSprop(0.001)), ("Adam 0,001", keras.optimizers.Adam(0.001)),
               ("AdamW 0,001, λ = 0,01", keras.optimizers.AdamW(0.001, weight_decay=0.01))]:
    print(f"{nom:24s} exactitude de validation après 5 époques : {essai(o):.2f}")
~~~
<p>Le SGD seul est encore loin (environ 0,82) ; tous les autres atteignent environ 0,92. Adam (avec ses réglages par défaut) est le choix par défaut raisonnable ; AdamW est le standard pour les transformers ; le SGD avec momentum, bien réglé, généralise souvent un peu mieux sur les grands réseaux de vision.</p>
<p><strong>Planifier le taux d'apprentissage.</strong> Un taux élevé avance vite au début, un taux faible affine à la fin. Keras accepte une planification (schedule) à la place du nombre ; elle est évaluée à chaque pas (@@optimizer.iterations@@, en lots, pas en époques).</p>
~~~py
import keras

s = keras.optimizers.schedules
exponentielle = s.ExponentialDecay(0.1, decay_steps=100, decay_rate=0.5)              # divisé par 2 tous les 100 pas
cosinus = s.CosineDecay(0.0, decay_steps=900, warmup_target=0.1, warmup_steps=100)    # échauffement puis cosinus
paliers = s.PiecewiseConstantDecay(boundaries=[300, 600], values=[0.1, 0.01, 0.001])
for nom, plan in [("exponentielle", exponentielle), ("cosinus + échauffement", cosinus), ("paliers", paliers)]:
    print(f"{nom:24s}", [round(float(plan(t)), 4) for t in (0, 50, 100, 500, 1000)])
optimiseur = keras.optimizers.AdamW(learning_rate=cosinus, weight_decay=0.01)
~~~
<p>L'échauffement (warmup) part d'un taux nul : au début, les estimations de m et v d'Adam sont bruitées et un grand pas peut tout dérégler. C'est la règle pour les transformers. Par époque, @@keras.callbacks.LearningRateScheduler(fonction)@@ fixe le taux au début de chaque époque, et @@ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=3)@@ le divise quand la validation stagne ; les deux ajoutent @@learning_rate@@ à l'historique.</p>
<p><strong>Pièges.</strong> Garder le taux d'un optimiseur en changeant d'optimiseur (0,1 est raisonnable pour SGD, catastrophique pour Adam) ; croire qu'Adam avec @@kernel_regularizer=l2(...)@@ équivaut à AdamW (leçon dl-24) ; changer la taille des lots sans revoir le taux (un lot k fois plus grand supporte souvent un taux plus grand) ; ne pas regarder la courbe de perte des premières centaines de pas : une perte qui monte dès le début signale un taux trop élevé.</p>`,
    quiz: [
      { q: "Sur f = ½(x² + 50y²), quel est le plus grand taux d'apprentissage stable pour la descente de gradient simple ?", options: ["2", "0,04, soit 2 / 50 : au-delà, la direction raide diverge", "0,5", "Il n'y a pas de limite"], answer: 1, explain: "Le pas sur y multiplie y par (1 − 50η) ; il faut |1 − 50η| < 1, soit η < 2/50." },
      { q: "Quelle est la différence entre Adam avec régularisation L2 et AdamW ?", options: ["Aucune", "Avec L2, la pénalité passe dans le gradient et est donc divisée par √v comme lui ; AdamW applique la décroissance directement aux poids, la même pour tous", "AdamW n'a pas de momentum", "L2 ne marche qu'avec SGD"], answer: 1, explain: "Pour SGD, les deux sont équivalents (λ_decay = 2 λ_L2). Pour Adam, le découplage d'AdamW donne une régularisation qui ne dépend pas de la taille des gradients." },
      { q: "Pourquoi un échauffement (warmup) au début de l'entraînement d'un transformer ?", options: ["Pour gagner du temps", "Les premières estimations des moments d'Adam sont bruitées : de grands pas au début peuvent déstabiliser le réseau", "Pour charger les données", "Pour éviter le surapprentissage"], answer: 1, explain: "Monter progressivement le taux pendant quelques centaines ou milliers de pas stabilise le départ ; une décroissance (souvent cosinus) suit." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@adamw_pas(p, g, m, v, t, lr, weight_decay, beta_1=0.9, beta_2=0.999, epsilon=1e-7)@@ qui fait un pas d'AdamW exactement comme Keras 3 : d'abord la décroissance @@p = p − p · weight_decay · lr@@, puis le pas d'Adam avec correction du biais (t commence à 1). Renvoie @@(p, m, v)@@. Les tests refont l'entraînement d'un vrai modèle Keras avec ta fonction et comparent les poids.</p>`,
      starter: "import numpy as np\n\ndef adamw_pas(p, g, m, v, t, lr, weight_decay, beta_1=0.9, beta_2=0.999, epsilon=1e-7):\n    m = beta_1 * m + (1 - beta_1) * g\n    v = beta_2 * v + (1 - beta_2) * g ** 2\n    p = p - lr * m / (np.sqrt(v) + epsilon)\n    return p, m, v\n",
      solution: PY`import numpy as np

def adamw_pas(p, g, m, v, t, lr, weight_decay, beta_1=0.9, beta_2=0.999, epsilon=1e-7):
    p = p - p * weight_decay * lr
    m = beta_1 * m + (1 - beta_1) * g
    v = beta_2 * v + (1 - beta_2) * g ** 2
    lr_t = lr * np.sqrt(1 - beta_2 ** t) / (1 - beta_1 ** t)
    return p - lr_t * m / (np.sqrt(v) + epsilon), m, v`,
      tests: PY`import numpy as np
import keras
from keras import layers
rng = np.random.default_rng(0)
X, Y = rng.normal(size=(20, 3)), rng.normal(size=(20, 1))
modele = keras.Sequential([keras.Input(shape=(3,)), layers.Dense(1, use_bias=False, kernel_initializer="ones")])
modele.compile(optimizer=keras.optimizers.AdamW(0.05, weight_decay=0.1), loss="mse")
modele.fit(X, Y, batch_size=20, epochs=6, shuffle=False, verbose=0)
w, m, v = np.ones((3, 1)), 0.0, 0.0
for t in range(1, 7):
    g = 2 / len(X) * X.T @ (X @ w - Y)                  # gradient de la MSE par rapport aux poids
    w, m, v = adamw_pas(w, g, m, v, t, 0.05, 0.1)
print(np.allclose(w, modele.get_weights()[0], rtol=1e-4, atol=1e-6))
print(adamw_pas(np.array([1.0]), np.array([0.5]), 0.0, 0.0, 1, 0.1, 0.0)[0].round(4), adamw_pas(np.array([1.0]), np.array([0.5]), 0.0, 0.0, 1, 0.1, 0.5)[0].round(4))`,
      expected: "True\n[0.9] [0.85]",
      hint: "Trois oublis possibles : la décroissance p − p·λ·η avant tout, la correction du biais √(1 − β₂ᵗ)/(1 − β₁ᵗ), et le renvoi des nouveaux m et v. Au premier pas, Adam avance exactement de η dans le sens opposé au gradient."
    }
  },
  {
    id: "dl-23", section: "Entraîner un réseau profond", title: "Normalisation : BatchNorm et LayerNorm", xp: 130, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Chaque couche apprend sur les sorties de la précédente, qui changent à chaque mise à jour. Normaliser ces sorties (moyenne 0, variance 1, puis une échelle et un décalage appris) rend l'optimisation bien plus facile : on peut entraîner plus profond, avec des taux plus grands, et l'initialisation compte moins. Deux façons de choisir sur quoi calculer la moyenne : sur le <strong>lot</strong> (BatchNorm, Ioffe et Szegedy 2015) ou sur les <strong>variables d'un même exemple</strong> (LayerNorm, Ba et al. 2016).</p>
<p><strong>Formalisation.</strong></p>
~~~text
BatchNormalization (axe des canaux, statistiques sur le lot et, pour une image, sur la hauteur et la largeur) :
  entraînement   μ, σ² = moyenne et variance (biaisée) du lot      x̂ = (x − μ) / √(σ² + ε)      y = γ x̂ + β
                 moyenne_mobile ← m · moyenne_mobile + (1 − m) · μ           (m = momentum = 0,99 dans Keras)
  inférence      on utilise les moyennes mobiles : la sortie d'un exemple ne dépend plus du lot
  paramètres     γ, β appris ; moyenne et variance mobiles non entraînables : 4 C poids dont 2 C entraînables
LayerNormalization (dernier axe, chaque exemple séparément, même calcul en entraînement et en inférence) :
  μ, σ² = moyenne et variance des d variables de l'exemple      y = γ (x − μ)/√(σ² + ε) + β       ε = 10⁻³ dans Keras
~~~
<p>Le réseau sigmoïde de 8 couches de la leçon dl-21 ne peut pas apprendre. Avec une normalisation après chaque couche dense :</p>
~~~py
${CHIFFRES}

def reseau(normaliser, momentum=0.99):
    keras.utils.set_random_seed(0)
    couches = [keras.Input(shape=(64,))]
    for _ in range(8):
        couches.append(layers.Dense(64, use_bias=not normaliser))   # le biais est inutile avant BatchNorm : β le remplace
        if normaliser:
            couches.append(layers.BatchNormalization(momentum=momentum))
        couches.append(layers.Activation("sigmoid"))
    m = keras.Sequential(couches + [layers.Dense(10, activation="softmax")])
    m.compile(optimizer=keras.optimizers.SGD(0.1), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    h = m.fit(X[:1500], y[:1500], validation_data=(X[1500:], y[1500:]), epochs=10, verbose=0)
    return round(h.history["val_accuracy"][-1], 2), m.count_params()

print("sans normalisation        :", reseau(False))
print("BatchNorm, momentum 0,99  :", reseau(True))
print("BatchNorm, momentum 0,9   :", reseau(True, 0.9))
~~~
<p>De la chance pure (environ 0,1) à environ 0,95. Le nombre de paramètres augmente de 4 × 64 par couche normalisée, dont la moitié ne s'apprend pas par gradient (les moyennes mobiles). Le momentum de 0,99 fait converger les moyennes mobiles lentement : sur de petits jeux ou au tout début, la validation peut être mauvaise alors que l'entraînement va bien ; 0,9 accélère.</p>
<p><strong>Entraînement et inférence ne calculent pas la même chose.</strong></p>
~~~py
import numpy as np
import keras
from keras import layers

bn = layers.BatchNormalization()
lot = np.array([[1.0, 10.0], [3.0, 30.0], [5.0, 50.0]])
print("entraînement :", np.asarray(bn(lot, training=True), dtype=float).round(2).tolist())     # normalisé par le lot
print("inférence    :", np.asarray(bn(lot, training=False), dtype=float).round(2).tolist())    # moyennes mobiles, encore proches de 0 et 1
print("moyenne mobile après un lot :", np.asarray(bn.get_weights()[2], dtype=float).round(3).tolist())
~~~
<p>En inférence, la sortie est presque l'entrée : les moyennes mobiles n'ont fait qu'un pas sur cent vers les statistiques du lot (0,03 au lieu de 3). C'est exactement ce qui fausse la validation des premières époques.</p>
<p><strong>Comparaison.</strong></p>
<table><tr><th></th><th>BatchNorm</th><th>LayerNorm</th></tr>
<tr><td>statistiques</td><td>sur le lot, par canal</td><td>sur les variables, par exemple</td></tr>
<tr><td>train / inférence</td><td>différents (moyennes mobiles)</td><td>identiques</td></tr>
<tr><td>petits lots (&lt; 16)</td><td>statistiques bruitées, se dégrade</td><td>indifférent</td></tr>
<tr><td>séquences de longueur variable</td><td>mal adapté</td><td>adapté</td></tr>
<tr><td>usage type</td><td>CNN (ResNet)</td><td>transformers, RNN ; variante RMSNorm dans les LLM récents</td></tr></table>
<p>Il existe aussi GroupNorm (@@layers.GroupNormalization@@, des groupes de canaux), utile en vision quand les lots sont petits.</p>
<p><strong>Pièges.</strong> Oublier @@training=False@@ en appelant le modèle directement pour prédire (@@model(x)@@ est en inférence par défaut, mais un code de boucle personnalisée peut passer @@training=True@@) ; normaliser avec des lots de 2 ou 4 ; geler un modèle pré-entraîné en laissant ses couches BatchNorm se mettre à jour (en transfert d'apprentissage, Keras les passe en inférence quand @@trainable=False@@) ; mettre un biais avant BatchNorm (inutile : la moyenne est retirée).</p>`,
    quiz: [
      { q: "Pourquoi un modèle avec BatchNorm peut-il donner une bonne exactitude d'entraînement mais une mauvaise validation dans les premières époques ?", options: ["Il surapprend toujours", "En validation, il utilise les moyennes mobiles, qui convergent lentement (momentum 0,99) vers les vraies statistiques", "La validation n'utilise pas BatchNorm", "Le taux est trop faible"], answer: 1, explain: "À l'entraînement, chaque lot est normalisé par ses propres statistiques ; à l'inférence, par des moyennes mobiles qui ont besoin de nombreux pas pour se stabiliser." },
      { q: "Combien de paramètres compte BatchNormalization() après une couche Dense(128), et combien s'apprennent par gradient ?", options: ["128, tous", "512 dont 256 entraînables (γ et β) ; les moyennes et variances mobiles ne sont pas entraînables", "256, aucun", "128 dont 64"], answer: 1, explain: "Quatre vecteurs de 128 : γ, β, moyenne mobile, variance mobile. Seuls γ et β reçoivent un gradient." },
      { q: "Pourquoi les transformers utilisent-ils LayerNorm plutôt que BatchNorm ?", options: ["LayerNorm est plus ancien", "LayerNorm normalise chaque exemple sur ses propres variables : il ne dépend ni de la taille du lot ni de la longueur des séquences, et calcule la même chose en entraînement et en inférence", "BatchNorm ne marche pas avec Adam", "LayerNorm n'a pas de paramètres"], answer: 1, explain: "Les séquences de longueurs variables et les petits lots rendent les statistiques de lot peu fiables ; LayerNorm n'en a pas besoin." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@batchnorm(x, gamma, beta, moy, var, entrainement, momentum=0.99, epsilon=1e-3)@@ pour des entrées de forme (lot, C). En entraînement : statistiques du lot (variance biaisée), mise à jour des moyennes mobiles. En inférence : moyennes mobiles, inchangées. Renvoie @@(sortie, moy, var)@@ (les moyennes mobiles après l'appel). Les tests comparent à @@keras.layers.BatchNormalization@@.</p>`,
      starter: "import numpy as np\n\ndef batchnorm(x, gamma, beta, moy, var, entrainement, momentum=0.99, epsilon=1e-3):\n    mu, s2 = x.mean(axis=0), x.var(axis=0)\n    return gamma * (x - mu) / np.sqrt(s2 + epsilon) + beta, moy, var\n",
      solution: PY`import numpy as np

def batchnorm(x, gamma, beta, moy, var, entrainement, momentum=0.99, epsilon=1e-3):
    if entrainement:
        mu, s2 = x.mean(axis=0), x.var(axis=0)
        moy = momentum * moy + (1 - momentum) * mu
        var = momentum * var + (1 - momentum) * s2
    else:
        mu, s2 = moy, var
    return gamma * (x - mu) / np.sqrt(s2 + epsilon) + beta, moy, var`,
      tests: PY`import numpy as np
import keras
rng = np.random.default_rng(0)
x = rng.normal(3, 2, size=(32, 4))
gamma, beta, moy, var = rng.normal(size=4), rng.normal(size=4), rng.normal(size=4), rng.uniform(0.5, 2, size=4)
bn = keras.layers.BatchNormalization(momentum=0.9)
bn.build((None, 4))
bn.set_weights([gamma, beta, moy, var])
inference, _, _ = batchnorm(x, gamma, beta, moy, var, False, momentum=0.9)
ok_inference = np.allclose(inference, np.asarray(bn(x, training=False)), atol=1e-4)
sortie, moy2, var2 = batchnorm(x, gamma, beta, moy, var, True, momentum=0.9)
ok_entrainement = np.allclose(sortie, np.asarray(bn(x, training=True)), atol=1e-4)
w = bn.get_weights()
print(ok_inference, ok_entrainement, np.allclose(moy2, w[2], atol=1e-5) and np.allclose(var2, w[3], atol=1e-5))
s, _, _ = batchnorm(np.array([[1.0], [3.0]]), np.ones(1), np.zeros(1), np.zeros(1), np.ones(1), True, epsilon=0.0)
print(s.ravel().tolist())`,
      expected: "True True True\n[-1.0, 1.0]",
      hint: "En entraînement, mets à jour les moyennes mobiles : momentum · ancienne + (1 − momentum) · statistique du lot, et normalise avec les statistiques du lot. En inférence, normalise avec moy et var et ne les change pas."
    }
  },
  {
    id: "dl-24", section: "Entraîner un réseau profond", title: "Régularisation : décroissance des poids, augmentation de données", xp: 120, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un réseau profond a assez de paramètres pour apprendre par cœur son jeu d'entraînement. La leçon dl-08 a présenté L2, le dropout et l'arrêt précoce. Deux outils de plus sont devenus standard : la <strong>décroissance des poids</strong> (weight decay), qui ramène les poids vers 0 à chaque pas, et l'<strong>augmentation de données</strong> (data augmentation), qui fabrique des exemples nouveaux par des transformations qui ne changent pas l'étiquette.</p>
<p><strong>Formalisation.</strong></p>
~~~text
pénalité L2 dans la perte    L' = L + λ Σ w²       ⇒ gradient + 2 λ w       (Keras : kernel_regularizer=l2(λ), noyau seulement)
décroissance des poids        w ← w − η λ_d w, appliquée à part du gradient  (Keras : weight_decay=λ_d, tous les poids)
SGD                           les deux coïncident si λ_d = 2 λ
Adam                          non : avec L2, le terme 2λw est divisé par √v comme le reste du gradient,
                              les poids à grands gradients sont moins régularisés → AdamW découple
augmentation                  x → T(x), T tirée au hasard à chaque époque, avec étiquette(T(x)) = étiquette(x)
~~~
<p>Vérifions l'équivalence, puis la non-équivalence, sur une régression sans biais :</p>
~~~py
import numpy as np
import keras
from keras import layers

rng = np.random.default_rng(0)
X, Y = rng.normal(size=(64, 5)), rng.normal(size=(64, 1))
def poids(optimiseur, l2=None):
    m = keras.Sequential([keras.Input(shape=(5,)), layers.Dense(1, use_bias=False, kernel_initializer="ones",
                          kernel_regularizer=keras.regularizers.l2(l2) if l2 else None)])
    m.compile(optimizer=optimiseur, loss="mse")
    m.fit(X, Y, batch_size=16, epochs=20, shuffle=False, verbose=0)
    return m.get_weights()[0].ravel()

sgd_l2, sgd_wd = poids(keras.optimizers.SGD(0.05), l2=0.05), poids(keras.optimizers.SGD(0.05, weight_decay=0.1))
adam_l2, adam_wd = poids(keras.optimizers.Adam(0.05), l2=0.05), poids(keras.optimizers.Adam(0.05, weight_decay=0.1))
print("SGD  : L2 = décroissance ?", np.allclose(sgd_l2, sgd_wd, rtol=1e-4))
print("Adam : L2 = décroissance ?", np.allclose(adam_l2, adam_wd, rtol=1e-4), adam_l2.round(3), adam_wd.round(3))
~~~
<p><strong>L'augmentation de données</strong> s'écrit en Keras avec des couches placées en tête du modèle, actives seulement à l'entraînement : @@RandomFlip@@, @@RandomRotation@@, @@RandomZoom@@, @@RandomTranslation@@, @@RandomContrast@@, et @@GaussianNoise@@ pour un bruit additif. Dans le navigateur, Boucle fournit @@RandomFlip@@ et @@GaussianNoise@@. Expérience sur 200 chiffres manuscrits seulement :</p>
~~~py
${CHIFFRES}
X = X.reshape(-1, 8, 8, 1)
X_tr, y_tr, X_val, y_val = X[:200], y[:200], X[1000:], y[1000:]

def essai(augmentation=(), dropout=0.0, optimiseur=None):
    keras.utils.set_random_seed(0)
    m = keras.Sequential([keras.Input(shape=(8, 8, 1)), *augmentation, layers.Flatten(),
                          layers.Dense(128, activation="relu"), layers.Dropout(dropout), layers.Dense(10, activation="softmax")])
    m.compile(optimizer=optimiseur or keras.optimizers.Adam(0.003), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    h = m.fit(X_tr, y_tr, validation_data=(X_val, y_val), epochs=60, verbose=0)
    return f"entraînement {h.history['accuracy'][-1]:.2f}   validation {h.history['val_accuracy'][-1]:.2f}"

print("aucune régularisation   ", essai())
print("dropout 0,5             ", essai(dropout=0.5))
print("bruit gaussien 0,2      ", essai([layers.GaussianNoise(0.2)]))
print("AdamW, λ = 0,05         ", essai(optimiseur=keras.optimizers.AdamW(0.003, weight_decay=0.05)))
print("retournement horizontal ", essai([layers.RandomFlip("horizontal")]))
~~~
<p>Sur ce petit jeu, dropout, bruit et décroissance changent la validation d'un point environ, dans un sens ou dans l'autre : c'est l'ordre de grandeur du bruit d'une seule exécution, et il faudrait plusieurs graines pour conclure. Le retournement, lui, fait perdre 3 à 4 points : un 2 ou un 7 retourné n'est plus un chiffre valide. Une augmentation doit respecter l'étiquette. Pour des photos d'animaux, le retournement horizontal est sûr ; pour du texte, des chiffres ou des radiographies (gauche et droite comptent), il ne l'est pas.</p>
<p><strong>Comparaison.</strong></p>
<table><tr><th>Technique</th><th>Agit sur</th><th>Quand</th></tr>
<tr><td>L2 / décroissance</td><td>la taille des poids</td><td>presque toujours ; AdamW avec λ entre 0,01 et 0,1 pour les transformers</td></tr>
<tr><td>dropout</td><td>la co-adaptation des neurones</td><td>couches denses ; moins utile avec BatchNorm</td></tr>
<tr><td>augmentation</td><td>les données elles-mêmes</td><td>vision, audio : souvent le gain le plus important</td></tr>
<tr><td>arrêt précoce</td><td>la durée</td><td>toujours, sur la validation</td></tr>
<tr><td>lissage des étiquettes (label smoothing)</td><td>la confiance des sorties</td><td>classification à beaucoup de classes : @@CategoricalCrossentropy(label_smoothing=0.1)@@</td></tr></table>
<p><strong>Pièges.</strong> Augmenter le jeu de validation ou de test (on évalue alors sur des données artificielles) ; appliquer une transformation qui change l'étiquette ; régulariser un modèle qui sous-apprend (l'entraînement est déjà mauvais : il faut un modèle plus grand, pas plus de régularisation) ; comparer deux réglages sur une seule graine quand l'écart est d'un point.</p>`,
    quiz: [
      { q: "Avec SGD, une pénalité L2 de coefficient 0,005 équivaut à quelle décroissance des poids ?", options: ["0,005", "0,01 : le gradient de λw² est 2λw", "0,0025", "Aucune"], answer: 1, explain: "La pénalité ajoute 2λw au gradient, soit un pas −η·2λ·w, identique à la décroissance −η·λ_d·w si λ_d = 2λ." },
      { q: "On classe des radiographies du thorax où le cœur est à gauche. Quelle augmentation éviter ?", options: ["Un léger changement de contraste", "Le retournement horizontal, qui place le cœur à droite et crée des images impossibles", "Un petit bruit", "Une légère translation"], answer: 1, explain: "Une augmentation doit produire des exemples plausibles de la même classe. Le retournement change l'anatomie." },
      { q: "Exactitude d'entraînement 0,72, validation 0,70. Faut-il ajouter du dropout ?", options: ["Oui, pour réduire l'écart", "Non : c'est du sous-apprentissage, il faut plus de capacité ou un meilleur entraînement, pas plus de régularisation", "Oui, et de l'augmentation", "Il faut arrêter plus tôt"], answer: 1, explain: "L'écart est petit et le niveau bas : le modèle n'arrive pas à apprendre. La régularisation aggraverait le problème." }
    ],
    challenge: {
      prompt: PY`<p>Une augmentation qui respecte l'étiquette des chiffres : la translation d'un pixel. Écris @@decaler(images, dy, dx)@@ qui décale chaque image (forme (n, h, w)) de dy lignes vers le bas et dx colonnes vers la droite (valeurs négatives : vers le haut, vers la gauche), en remplissant de zéros ce qui entre (pas de @@np.roll@@ : il ferait revenir les pixels de l'autre côté). Puis @@augmenter(images, graine)@@ : avec @@rng = np.random.default_rng(graine)@@, pour chaque image dans l'ordre, tire @@dy, dx = rng.integers(-1, 2, size=2)@@ et décale-la.</p>`,
      starter: "import numpy as np\n\ndef decaler(images, dy, dx):\n    return np.roll(images, (dy, dx), axis=(1, 2))\n\ndef augmenter(images, graine):\n    return images.copy()\n",
      solution: PY`import numpy as np

def decaler(images, dy, dx):
    n, h, w = images.shape
    sortie = np.zeros_like(images)
    sortie[:, max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = images[:, max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return sortie

def augmenter(images, graine):
    rng = np.random.default_rng(graine)
    sortie = np.empty_like(images)
    for i in range(len(images)):
        dy, dx = rng.integers(-1, 2, size=2)
        sortie[i] = decaler(images[i:i + 1], int(dy), int(dx))[0]
    return sortie`,
      tests: PY`import numpy as np
img = np.arange(1, 10, dtype=float).reshape(1, 3, 3)
print(decaler(img, 1, 0)[0].tolist())
print(decaler(img, 0, -1)[0].tolist())
lot = np.random.default_rng(5).uniform(size=(6, 4, 4))
a = augmenter(lot, 0)
rng = np.random.default_rng(0)
print(a.shape == lot.shape, all(np.allclose(a[i], decaler(lot[i:i + 1], *map(int, rng.integers(-1, 2, size=2)))[0]) for i in range(6)), np.allclose(augmenter(lot, 0), a))`,
      expected: "[[0.0, 0.0, 0.0], [1.0, 2.0, 3.0], [4.0, 5.0, 6.0]]\n[[2.0, 3.0, 0.0], [5.0, 6.0, 0.0], [8.0, 9.0, 0.0]]\nTrue True True",
      hint: "Pars d'une image de zéros et copie une tranche : pour dy = 1, les lignes 0 à h−2 de l'entrée vont aux lignes 1 à h−1 de la sortie. max(dy, 0) et h + min(dy, 0) donnent les bornes dans les deux sens."
    }
  }
];
