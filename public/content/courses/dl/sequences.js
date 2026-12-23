/* Cours Deep learning — chapitre « Séquences » (module 2 de la section IA, fragment 2c, #261) : réseaux récurrents,
   LSTM et GRU, plongements et classification de texte, mécanisme d'attention. Dans le navigateur, « keras » est
   minikeras ; la CI vérifie les solutions avec le vrai TensorFlow (scripts/verifier_tf.mjs) et la parité numérique des
   couches récurrentes pas à pas (tests/tf). */
const PY = String.raw;

const LAB = `<p><strong>Sur ta machine</strong> : @@pip install tensorflow@@ (versions vérifiées : TensorFlow 2.21 avec Keras 3.16, pour Python 3.10 à 3.13), ou Google Colab sans rien installer. Le code est du vrai Keras 3 : dans le navigateur, Boucle l'exécute avec une version de Keras écrite en NumPy, dont la CI vérifie qu'elle calcule comme TensorFlow.</p>`;

/* Avis de restaurant générés : quand la phrase contient « mais », c'est la seconde partie qui donne le sentiment.
   Un modèle qui ignore l'ordre des mots ne peut pas le savoir. */
const AVIS = PY`import numpy as np
import keras
from keras import layers

rng = np.random.default_rng(0)
SUJETS = ["le repas", "le service", "le dessert", "l'accueil", "le vin", "le cadre", "la cuisine", "le personnel"]
POSITIFS = ["bon", "excellent", "délicieux", "rapide", "agréable", "parfait", "chaleureux", "généreux"]
NEGATIFS = ["mauvais", "lent", "fade", "froid", "décevant", "bruyant", "cher", "médiocre"]
def avis():
    p1, p2 = rng.integers(0, 2, 2)
    a1, a2 = rng.choice(POSITIFS if p1 else NEGATIFS), rng.choice(POSITIFS if p2 else NEGATIFS)
    s1, s2 = rng.choice(SUJETS, 2, replace=False)
    if rng.random() < 0.3:
        return f"{s1} était {a1}", int(p1)
    return f"{s1} était {a1} mais {s2} était {a2}", int(p2)      # c'est la seconde partie qui compte
textes, y = zip(*[avis() for _ in range(3000)])
y = np.array(y)
mots = sorted({m for t in textes for m in t.split()})
index = {m: i + 1 for i, m in enumerate(mots)}                     # 0 est réservé au remplissage
L = max(len(t.split()) for t in textes)
X = np.zeros((len(textes), L), dtype=int)
for i, t in enumerate(textes):
    ids = [index[m] for m in t.split()]
    X[i, L - len(ids):] = ids                                        # remplissage à gauche : les vrais mots finissent la séquence`;

export default [
  {
    id: "dl-28", section: "Séquences", title: "Réseaux récurrents (RNN)", xp: 120, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un texte, un signal, une série de transactions : l'ordre porte l'information et la longueur varie. Un réseau récurrent (recurrent neural network, RNN) lit la séquence un pas à la fois et garde un <strong>état caché</strong> h, un résumé de tout ce qu'il a vu, mis à jour à chaque pas avec <em>les mêmes poids</em>. Il peut donc traiter des séquences de n'importe quelle longueur avec un nombre fixe de paramètres.</p>
<p><strong>Formalisation.</strong></p>
~~~text
entrée Keras       (lot, temps T, variables d)
pas t              h_t = tanh(x_t W + h_{t−1} U + b)         h_0 = 0 ; W : (d, u), U : (u, u), b : (u)
paramètres         d·u + u² + u                              indépendant de T
sortie             return_sequences=False : h_T (lot, u)     return_sequences=True : h_1 … h_T (lot, T, u)
apprentissage      rétropropagation dans le temps (backpropagation through time, BPTT) : on « déroule » le réseau
                   sur T pas, et le gradient de W et U est la somme de leurs gradients à chaque pas
mémoire            ∂h_T/∂h_0 = Π_t diag(1 − h_t²) U   : un produit de T matrices
                   → disparaît si U contracte (norme < 1), explose si U dilate : la mémoire longue est difficile
~~~
<p>Le RNN en NumPy, et la sensibilité de l'état final à l'état initial selon la « taille » de U :</p>
~~~py
import numpy as np

rng = np.random.default_rng(0)
u = 16
for gain in (0.8, 1.0, 1.5):
    Q, _ = np.linalg.qr(rng.normal(size=(u, u)))
    U = gain * Q                                         # matrice orthogonale multipliée par un gain
    W, b = rng.normal(0, 0.5, (1, u)), np.zeros(u)
    x = rng.normal(size=(1, 60, 1))
    h, J, normes = np.zeros((1, u)), np.eye(u), {}
    for t in range(60):
        h = np.tanh(x[:, t] @ W + h @ U + b)
        J = J @ U @ np.diag(1 - h[0] ** 2)              # ∂h_t / ∂h_0, accumulé pas à pas
        if t + 1 in (10, 30, 60):
            normes[t + 1] = float(np.linalg.norm(J, 2))
    print(f"gain {gain} : ‖∂h_t/∂h_0‖ pour t = 10, 30, 60 :", {k: f"{v:.1e}" for k, v in normes.items()})
~~~
<p>Avec un gain de 0,8, l'influence du début tombe à 10⁻⁹ en 60 pas. Même avec un gain de 1 (U orthogonale, l'initialisation de Keras), la dérivée de tanh la ramène à 10⁻⁶. Avec 1,5, elle ne disparaît plus : U amplifie, tanh sature et compense. C'est la zone instable où, pendant l'entraînement, le gradient peut exploser d'un lot à l'autre : écrêter le gradient (@@clipnorm@@, leçon dl-21) est la règle pour les RNN.</p>
<p><strong>Avec Keras</strong>, sur une série : prévoir la valeur suivante d'une somme de deux sinusoïdes bruitées, à partir des 30 dernières.</p>
~~~py
import numpy as np
import keras
from keras import layers

t = np.arange(1200) * 0.1
serie = np.sin(t) + 0.5 * np.sin(0.31 * t) + 0.1 * np.random.default_rng(0).normal(size=t.size)
L = 30
X = np.stack([serie[i:i + L] for i in range(len(serie) - L)])[..., None]   # (exemples, 30 pas, 1 variable)
y = serie[L:]
keras.utils.set_random_seed(0)
modele = keras.Sequential([keras.Input(shape=(L, 1)), layers.SimpleRNN(16), layers.Dense(1)])
modele.compile(optimizer=keras.optimizers.Adam(0.01), loss="mse")
modele.fit(X[:900], y[:900], epochs=10, verbose=0)                         # les 900 premières fenêtres ; le test vient après
p = modele.predict(X[900:], verbose=0).ravel()
print(f"paramètres : {modele.count_params()} (1·16 + 16² + 16 = 288, plus la couche dense)")
print(f"MAE persistance {np.abs(y[900:] - X[900:, -1, 0]).mean():.3f}   MAE RNN {np.abs(y[900:] - p).mean():.3f}")
print("formes : séquence", keras.Sequential([keras.Input(shape=(L, 1)), layers.SimpleRNN(16, return_sequences=True)]).output_shape)
~~~
<p>Le RNN descend vers 0,10, près du plancher du bruit (un bruit d'écart-type 0,1 donne une erreur absolue moyenne d'environ 0,08), contre 0,13 pour la persistance.</p>
<p><strong>Pièges.</strong> Confondre les axes : Keras attend (lot, temps, variables), et une série univariée a donc une dernière dimension 1. Mélanger les fenêtres de test et d'entraînement dans le temps (leçon mc-31). Oublier que @@return_sequences=True@@ est nécessaire pour empiler deux couches récurrentes (la seconde lit une séquence). Attendre d'un RNN simple qu'il retienne une information pendant des dizaines de pas : c'est le problème que règlent LSTM et GRU.</p>`,
    quiz: [
      { q: "Combien de paramètres a SimpleRNN(32) sur des séquences de 10 variables ?", options: ["320", "1 376 : 10·32 + 32² + 32", "Cela dépend de la longueur des séquences", "64"], answer: 1, explain: "W (10 × 32), U (32 × 32) et b (32) sont partagés entre tous les pas : la longueur T n'intervient pas." },
      { q: "Pourquoi un RNN simple a-t-il du mal à retenir une information sur 50 pas ?", options: ["Il n'a pas assez de paramètres", "Le gradient qui remonte jusqu'au début est un produit de 50 jacobiennes, qui tend à disparaître (ou à exploser)", "Il ne voit que la dernière entrée", "Keras limite les séquences à 50"], answer: 1, explain: "∂h_T/∂h_0 = Π diag(1 − h²) U : chaque facteur a une norme souvent inférieure à 1, et le produit décroît exponentiellement." },
      { q: "On veut empiler deux couches LSTM. Que doit renvoyer la première ?", options: ["Son dernier état seulement", "Toute la séquence de ses états : return_sequences=True", "Rien, Keras s'en charge", "Ses poids"], answer: 1, explain: "La seconde couche récurrente attend une entrée (lot, temps, variables) ; sans return_sequences, la première ne renvoie qu'un vecteur par exemple." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@rnn_avant(x, W, U, b)@@ qui calcule tous les états d'un RNN simple : x a la forme (lot, T, d), h_0 = 0 et h_t = tanh(x_t W + h_{t−1} U + b). Renvoie un tableau (lot, T, u). Les tests comparent ta sortie à celle d'une vraie couche Keras @@SimpleRNN(return_sequences=True)@@ à qui on donne les mêmes poids.</p>`,
      starter: "import numpy as np\n\ndef rnn_avant(x, W, U, b):\n    return np.tanh(x @ W + b)\n",
      solution: PY`import numpy as np

def rnn_avant(x, W, U, b):
    lot, T, _ = x.shape
    h = np.zeros((lot, U.shape[0]))
    etats = []
    for t in range(T):
        h = np.tanh(x[:, t] @ W + h @ U + b)
        etats.append(h)
    return np.stack(etats, axis=1)`,
      tests: PY`import numpy as np
import keras
from keras import layers
rng = np.random.default_rng(0)
x = rng.normal(size=(4, 6, 3))
W, U, b = rng.normal(0, 0.5, (3, 5)), rng.normal(0, 0.5, (5, 5)), rng.normal(0, 0.1, 5)
couche = layers.SimpleRNN(5, return_sequences=True)
couche.build((None, 6, 3))
couche.set_weights([W, U, b])
attendu = np.asarray(couche(x))
mien = rnn_avant(x, W, U, b)
print(mien.shape, np.allclose(mien, attendu, atol=1e-5))
print(np.round(rnn_avant(np.ones((1, 2, 1)), np.ones((1, 1)), np.ones((1, 1)), np.zeros(1)), 3).ravel().tolist())`,
      expected: "(4, 6, 5) True\n[0.762, 0.943]",
      hint: "Une boucle sur t : h = np.tanh(x[:, t] @ W + h @ U + b), en partant de h = 0, et on garde chaque h. np.stack(…, axis=1) met le temps en deuxième axe."
    }
  },
  {
    id: "dl-29", section: "Séquences", title: "LSTM et GRU", xp: 130, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Le LSTM (long short-term memory, Hochreiter et Schmidhuber, 1997) ajoute à l'état caché une <strong>cellule mémoire</strong> c, modifiée par addition plutôt que par multiplication, et trois <strong>portes</strong> apprises qui décident quoi oublier, quoi écrire et quoi lire. Tant que la porte d'oubli reste proche de 1, l'information et le gradient traversent les pas presque intacts : c'est une connexion résiduelle dans le temps. Le GRU (Cho et al., 2014) simplifie à deux portes et un seul état.</p>
<p><strong>Formalisation</strong> (ordre des blocs de poids dans Keras : i, f, c, o pour le LSTM ; z, r, h pour le GRU) :</p>
~~~text
LSTM   i = σ(x W_i + h U_i + b_i)     porte d'entrée
       f = σ(x W_f + h U_f + b_f)     porte d'oubli   (Keras : unit_forget_bias=True, b_f initialisé à 1)
       g = tanh(x W_c + h U_c + b_c)  candidat
       o = σ(x W_o + h U_o + b_o)     porte de sortie
       c_t = f ⊙ c_{t−1} + i ⊙ g      ;  h_t = o ⊙ tanh(c_t)
       ∂c_t/∂c_{t−1} = f : le gradient sur la cellule est multiplié par f, pas par une jacobienne pleine
       paramètres 4 (d·u + u² + u)
GRU    z = σ(x W_z + b_z + h U_z + b′_z)       porte de mise à jour
(Keras r = σ(x W_r + b_r + h U_r + b′_r)       porte de réinitialisation
 3)    ĥ = tanh(x W_h + b_h + r ⊙ (h U_h + b′_h))
       h_t = z ⊙ h_{t−1} + (1 − z) ⊙ ĥ
       paramètres 3 (d·u + u² + 2u)  (reset_after=True : deux vecteurs de biais)
~~~
<p>Pourquoi la cellule retient mieux : avec f constante, l'information écrite au pas 0 garde une part f^t au pas t.</p>
~~~py
import numpy as np

for f in (0.5, 0.9, 0.99, 0.999):
    print(f"porte d'oubli {f} : part restante après 10, 100, 1000 pas :", [f"{f ** t:.1e}" for t in (10, 100, 1000)])
~~~
<p>Une porte d'oubli apprise à 0,999 conserve un tiers de l'information après 1 000 pas ; un RNN simple l'aurait perdue en quelques dizaines. Le réseau apprend lui-même quand ouvrir et fermer la porte.</p>
<p><strong>Comparaison sur un vrai cas</strong> : prévoir la température maximale de Seattle du lendemain à partir des 14 derniers jours (la série de la leçon mc-31), contre la persistance et une régression Ridge sur les mêmes 14 valeurs.</p>
~~~py
import numpy as np
import pandas as pd
import keras
from keras import layers
from sklearn.linear_model import Ridge

temp = pd.read_csv("data/meteo-seattle.csv")["temp_max"].to_numpy()
L = 14
X = np.stack([temp[i:i + L] for i in range(len(temp) - L)])[..., None]
y = temp[L:]
coupe = len(X) - 365                                              # la dernière année sert de test
moy, ec = temp[:coupe].mean(), temp[:coupe].std()                 # normalisation apprise sur le passé seulement
Xn, yn = (X - moy) / ec, (y - moy) / ec
mae = lambda p: np.abs(p - y[coupe:]).mean()
print(f"persistance            MAE {mae(X[coupe:, -1, 0]):.2f} °C")
ridge = Ridge(1.0).fit(Xn[:coupe, :, 0], yn[:coupe])
print(f"Ridge sur 14 jours     MAE {mae(ridge.predict(Xn[coupe:, :, 0]) * ec + moy):.2f} °C")
for nom in ("SimpleRNN", "LSTM", "GRU"):
    keras.utils.set_random_seed(0)
    m = keras.Sequential([keras.Input(shape=(L, 1)), getattr(layers, nom)(16), layers.Dense(1)])
    m.compile(optimizer=keras.optimizers.Adam(0.005), loss="mae")
    m.fit(Xn[:coupe], yn[:coupe], epochs=15, verbose=0)
    print(f"{nom:10s} {m.count_params():4d} p.  MAE {mae(m.predict(Xn[coupe:], verbose=0).ravel() * ec + moy):.2f} °C")
~~~
<p>Résultat honnête : le LSTM et le GRU font à peu près jeu égal avec la régression linéaire (environ 2,1 °C), qui a 15 paramètres. Sur une série courte, univariée et presque linéaire, un réseau récurrent n'apporte rien ; il devient utile avec beaucoup de séries, beaucoup de variables, des dépendances longues ou non linéaires. Toujours comparer à la persistance et à un modèle linéaire (leçons mc-30 et mc-31).</p>
<p><strong>Comparaison des architectures de séquences.</strong></p>
<table><tr><th></th><th>RNN simple</th><th>LSTM</th><th>GRU</th><th>Transformer (module 3)</th></tr>
<tr><td>mémoire longue</td><td>faible</td><td>bonne</td><td>bonne</td><td>directe : chaque position voit toutes les autres</td></tr>
<tr><td>paramètres (même u)</td><td>1×</td><td>4×</td><td>3×</td><td>—</td></tr>
<tr><td>calcul</td><td colspan="3">séquentiel en T : impossible de paralléliser les pas</td><td>parallèle, mais O(T²) en mémoire</td></tr>
<tr><td>usage actuel</td><td>pédagogie</td><td>séries, signaux, embarqué</td><td>idem, un peu plus léger</td><td>texte, et de plus en plus tout le reste</td></tr></table>
<p><strong>Bidirectionnel.</strong> @@layers.Bidirectional(layers.LSTM(32))@@ lit la séquence dans les deux sens et concatène les deux résumés : utile quand toute la séquence est connue (classer une phrase), interdit pour prévoir le futur (le sens inverse lirait l'avenir).</p>
<p><strong>Pièges.</strong> Utiliser un bidirectionnel pour de la prévision (fuite du futur) ; ne pas normaliser la série ; oublier l'écrêtage du gradient sur de longues séquences ; dans le navigateur, Boucle ne gère pas @@dropout@@ et @@recurrent_dropout@@ des couches récurrentes (une couche @@Dropout@@ après la couche récurrente les remplace) ; avec TensorFlow et un GPU, garder les réglages par défaut (activation tanh, @@recurrent_activation="sigmoid"@@) pour profiter de l'implémentation cuDNN, beaucoup plus rapide.</p>`,
    quiz: [
      { q: "Pourquoi le LSTM propage-t-il mieux le gradient dans le temps qu'un RNN simple ?", options: ["Il a plus de paramètres", "La cellule est mise à jour par addition, c_t = f ⊙ c_{t−1} + i ⊙ g : le gradient sur c est multiplié par f, qui peut rester proche de 1", "Il utilise ReLU", "Il lit la séquence à l'envers"], answer: 1, explain: "C'est l'équivalent temporel d'une connexion résiduelle : un chemin presque direct entre c_t et c_{t−1}." },
      { q: "Combien de paramètres a LSTM(16) sur une entrée de 1 variable ?", options: ["288", "1 152 : 4 × (1·16 + 16² + 16)", "64", "1 088"], answer: 1, explain: "Quatre blocs (i, f, c, o), chacun avec W (1 × 16), U (16 × 16) et b (16)." },
      { q: "Un LSTM et une régression Ridge font la même erreur sur une série univariée. Que conclure ?", options: ["Le LSTM est mal codé", "Que la série n'a pas de structure que le LSTM sache exploiter mieux qu'un modèle linéaire ; on garde le plus simple", "Qu'il faut un LSTM plus gros", "Que Ridge surapprend"], answer: 1, explain: "Le modèle simple, plus rapide, plus stable et plus explicable, l'emporte à performance égale." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@pas_lstm(x, h, c, W, U, b)@@ : un pas de LSTM avec l'ordre des portes de Keras (i, f, c, o dans les blocs de colonnes de W, U et b). x : (lot, d), h et c : (lot, u), W : (d, 4u), U : (u, 4u), b : (4u). Renvoie @@(h, c)@@. Les tests déroulent ta fonction sur une séquence et comparent le dernier état à celui d'une vraie couche Keras @@LSTM@@ à qui on donne les mêmes poids.</p>`,
      starter: "import numpy as np\n\ndef pas_lstm(x, h, c, W, U, b):\n    z = x @ W + h @ U + b\n    u = h.shape[1]\n    i, f, g, o = (z[:, k * u:(k + 1) * u] for k in range(4))\n    c = c + np.tanh(g)\n    return np.tanh(c), c\n",
      solution: PY`import numpy as np

def pas_lstm(x, h, c, W, U, b):
    sigmoide = lambda v: 1 / (1 + np.exp(-v))
    z = x @ W + h @ U + b
    u = h.shape[1]
    i, f, o = sigmoide(z[:, :u]), sigmoide(z[:, u:2 * u]), sigmoide(z[:, 3 * u:])
    g = np.tanh(z[:, 2 * u:3 * u])
    c = f * c + i * g
    return o * np.tanh(c), c`,
      tests: PY`import numpy as np
import keras
from keras import layers
rng = np.random.default_rng(1)
x = rng.normal(size=(3, 8, 2))
W, U, b = rng.normal(0, 0.5, (2, 12)), rng.normal(0, 0.5, (3, 12)), rng.normal(0, 0.3, 12)
couche = layers.LSTM(3)
couche.build((None, 8, 2))
couche.set_weights([W, U, b])
h, c = np.zeros((3, 3)), np.zeros((3, 3))
for t in range(8):
    h, c = pas_lstm(x[:, t], h, c, W, U, b)
print(np.allclose(h, np.asarray(couche(x)), atol=1e-5))
h1, c1 = pas_lstm(np.zeros((1, 1)), np.zeros((1, 1)), np.ones((1, 1)), np.zeros((1, 4)), np.zeros((1, 4)), np.zeros(4))
print(round(float(h1[0, 0]), 4), round(float(c1[0, 0]), 4))`,
      expected: "True\n0.2311 0.5",
      hint: "Sigmoïde pour i, f et o (blocs 0, 1 et 3), tanh pour le candidat g (bloc 2). Puis c = f·c + i·g et h = o·tanh(c). Avec tout à zéro, chaque porte vaut 0,5 : c = 0,5 · 1 = 0,5."
    }
  },
  {
    id: "dl-30", section: "Séquences", title: "Plongements et classification de texte", xp: 130, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un réseau ne lit pas des mots, mais des nombres. On découpe le texte en <strong>jetons</strong> (tokens), on numérote le vocabulaire, et une couche de <strong>plongement</strong> (embedding) associe à chaque numéro un vecteur appris. Les mots qui jouent le même rôle dans la tâche finissent avec des vecteurs proches. Reste à combiner les vecteurs d'une phrase : en faisant leur moyenne (un « sac de mots », qui oublie l'ordre) ou avec un réseau récurrent (qui le garde).</p>
<p><strong>Formalisation.</strong></p>
~~~text
vocabulaire          V jetons numérotés 1 … V ; 0 = remplissage (padding) ; souvent 1 = « inconnu » (hors vocabulaire)
Embedding(V+1, k)    matrice E (V+1, k) ; le jeton j devient la ligne E[j] ; équivalent à one-hot(j) · E, sans la multiplication
                     paramètres (V+1)·k ; gradient : seules les lignes des jetons vus reçoivent une mise à jour
séquences            longueur fixe L : on complète par des 0 et on tronque ; avec un RNN sans masque, compléter
                     à gauche, pour que les vrais mots soient les derniers lus
similarité           cos(E[a], E[b]) = E[a]·E[b] / (‖E[a]‖ ‖E[b]‖)
word2vec (rappel)    plongements appris sans étiquette, en prédisant les mots voisins ; « roi − homme + femme ≈ reine »
~~~
<p>Le jeu de données : 3 000 avis de restaurant générés. Quand un avis contient « mais », c'est la seconde moitié qui décide (« le repas était bon mais le service était lent » est négatif).</p>
~~~py
${AVIS}
print(len(index), "mots, séquences de", L, "jetons")
print(textes[0], "→", y[0], "\n", X[0])
def modele(corps):
    keras.utils.set_random_seed(0)
    m = keras.Sequential([keras.Input(shape=(L,)), layers.Embedding(len(index) + 1, 16), *corps, layers.Dense(1, activation="sigmoid")])
    m.compile(optimizer=keras.optimizers.Adam(0.01), loss="binary_crossentropy", metrics=["accuracy"])
    h = m.fit(X[:2400], y[:2400], validation_data=(X[2400:], y[2400:]), epochs=8, verbose=0)
    return m, h.history["val_accuracy"][-1]

for nom, corps in [("sac de mots (moyenne)", [layers.GlobalAveragePooling1D(), layers.Dense(16, activation="relu")]),
                   ("LSTM", [layers.LSTM(16)]), ("GRU", [layers.GRU(16)]), ("LSTM bidirectionnel", [layers.Bidirectional(layers.LSTM(8))])]:
    m, exactitude = modele(corps)
    print(f"{nom:22s} {m.count_params():5d} paramètres   validation {exactitude:.2f}")
~~~
<p>Le sac de mots plafonne vers 0,85 : il voit « bon » et « lent », mais pas lequel vient après « mais ». Les réseaux récurrents atteignent 1,0. C'est exactement la limite des modèles à sac de mots (TF-IDF compris) sur la négation et les oppositions.</p>
<p><strong>Ce que les plongements ont appris</strong> :</p>
~~~py
${AVIS}
keras.utils.set_random_seed(0)
m = keras.Sequential([keras.Input(shape=(L,)), layers.Embedding(len(index) + 1, 16), layers.LSTM(16), layers.Dense(1, activation="sigmoid")])
m.compile(optimizer=keras.optimizers.Adam(0.01), loss="binary_crossentropy")
m.fit(X[:2400], y[:2400], epochs=8, verbose=0)
E = m.layers[0].get_weights()[0]
E = E / np.linalg.norm(E, axis=1, keepdims=True)
for mot in ("excellent", "lent", "dessert"):
    similarites = E @ E[index[mot]]
    voisins = [mots[i - 1] for i in np.argsort(-similarites) if i > 0 and mots[i - 1] != mot][:4]
    print(f"plus proches de « {mot} » :", voisins)
~~~
<p>Les adjectifs positifs se regroupent entre eux, les négatifs aussi : le réseau n'a reçu que l'étiquette de la phrase, jamais le sens des mots. Les sujets (« dessert », « service ») n'ont pas de voisins nets : la tâche ne leur demandait rien.</p>
<p><strong>En vrai</strong> : on ne découpe pas en mots séparés par des espaces. Les modèles modernes utilisent des sous-mots (BPE, WordPiece, SentencePiece : module 3), et Keras fournit @@layers.TextVectorization@@ (TensorFlow seulement) pour construire le vocabulaire et encoder les textes dans le modèle lui-même. Pour un vrai jeu de données de sentiment, @@keras.datasets.imdb.load_data(num_words=10000)@@ télécharge 50 000 critiques de films déjà encodées.</p>
<p><strong>Pièges.</strong> Construire le vocabulaire sur tout le jeu, test compris (fuite légère mais réelle) ; tronquer à droite des textes longs dont la fin compte ; compléter à droite avant un LSTM sans masque (il lit des zéros en dernier) ; comparer des plongements de deux modèles différents (leurs axes n'ont rien en commun) ; un vocabulaire énorme sans limite (la matrice de plongements domine le modèle).</p>`,
    quiz: [
      { q: "Pourquoi un modèle « sac de mots » ne peut-il pas classer correctement « le repas était bon mais le service était lent » ?", options: ["Il ne connaît pas le mot « mais »", "Il fait la moyenne des plongements : il voit les mêmes mots que pour « le service était lent mais le repas était bon », dont le sentiment est inverse", "Il est trop petit", "Il faut plus d'époques"], answer: 1, explain: "La moyenne est la même quel que soit l'ordre des mots. Un modèle séquentiel, ou une attention avec des positions, distingue les deux phrases." },
      { q: "Combien de paramètres a Embedding(10001, 64) ?", options: ["64", "640 064 : une ligne de 64 valeurs par jeton", "10 001", "Cela dépend de la longueur des phrases"], answer: 1, explain: "La couche est une table de 10 001 × 64 nombres, quelle que soit la longueur des séquences." },
      { q: "Pourquoi compléter les séquences à gauche avant un LSTM, quand on n'utilise pas de masque ?", options: ["C'est obligatoire dans Keras", "Pour que les derniers pas lus soient les vrais mots : l'état final résume alors la phrase, et pas une série de zéros", "Pour économiser de la mémoire", "Pour que les plongements soient plus petits"], answer: 1, explain: "Le LSTM renvoie son état après le dernier pas. Avec un remplissage à droite, ce dernier pas est un zéro, et l'information des mots a dû traverser tous les pas de remplissage." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@construire_index(textes)@@ qui numérote les mots distincts d'une liste de textes, triés par ordre alphabétique, à partir de 2 (0 = remplissage, 1 = mot inconnu). Puis @@encoder(textes, index, longueur)@@ qui renvoie un tableau d'entiers (n, longueur) : chaque mot devient son numéro (1 s'il est absent de l'index), on garde les <strong>longueur derniers</strong> mots si le texte est trop long, et on complète par des 0 <strong>à gauche</strong>.</p>`,
      starter: "import numpy as np\n\ndef construire_index(textes):\n    return {m: i for i, m in enumerate(sorted({m for t in textes for m in t.split()}))}\n\ndef encoder(textes, index, longueur):\n    X = np.zeros((len(textes), longueur), dtype=int)\n    for i, t in enumerate(textes):\n        ids = [index[m] for m in t.split()][:longueur]\n        X[i, :len(ids)] = ids\n    return X\n",
      solution: PY`import numpy as np

def construire_index(textes):
    return {m: i + 2 for i, m in enumerate(sorted({m for t in textes for m in t.split()}))}

def encoder(textes, index, longueur):
    X = np.zeros((len(textes), longueur), dtype=int)
    for i, t in enumerate(textes):
        ids = [index.get(m, 1) for m in t.split()][-longueur:]
        if ids:
            X[i, longueur - len(ids):] = ids
    return X`,
      tests: PY`import numpy as np
index = construire_index(["le chat dort", "le chien mange le pain"])
print(index)
print(encoder(["le chat mange", "le chien dort vite", "un oiseau"], index, 4).tolist())
print(encoder(["le chien mange le pain le chat dort"], index, 3).tolist(), encoder([""], index, 2).tolist())`,
      expected: "{'chat': 2, 'chien': 3, 'dort': 4, 'le': 5, 'mange': 6, 'pain': 7}\n[[0, 5, 2, 6], [5, 3, 4, 1], [0, 0, 1, 1]]\n[[5, 2, 4]] [[0, 0]]",
      hint: "index.get(m, 1) gère les mots inconnus ; [-longueur:] garde les derniers ; X[i, longueur − len(ids):] place les numéros à droite, les zéros restent à gauche. Attention au texte vide."
    }
  },
  {
    id: "dl-31", section: "Séquences", title: "Le mécanisme d'attention", xp: 140, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un RNN doit faire passer toute l'information par un état de taille fixe, pas après pas. L'<strong>attention</strong> (Bahdanau et al., 2014 ; Luong et al., 2015) laisse chaque position consulter directement toutes les autres : elle formule une <strong>requête</strong> (query), la compare aux <strong>clés</strong> (keys) de toutes les positions, et fait une moyenne de leurs <strong>valeurs</strong> (values), pondérée par la ressemblance. C'est une recherche dans un dictionnaire, mais douce et dérivable. Quand requêtes, clés et valeurs viennent de la même séquence, on parle d'auto-attention (self-attention) : c'est le cœur du transformer (module 3).</p>
<p><strong>Formalisation.</strong></p>
~~~text
attention par produit scalaire mis à l'échelle (scaled dot-product, Vaswani et al., 2017) :
   Attention(Q, K, V) = softmax(Q Kᵀ / √d_k) V        Q : (T_q, d_k), K : (T_v, d_k), V : (T_v, d_v)
   poids A = softmax(…) : (T_q, T_v), chaque ligne somme à 1 ; sortie : (T_q, d_v)
pourquoi √d_k     si q et k ont d_k composantes indépendantes de variance 1, q·k a une variance d_k :
                  sans division, le softmax sature et ses gradients s'annulent
masque causal     pour générer du texte, la position t ne doit pas voir t+1… : on met −∞ dans les scores interdits
multi-têtes       h attentions en parallèle sur des projections différentes, concaténées (layers.MultiHeadAttention)
coût              O(T²·d) en calcul et O(T²) en mémoire, mais tout en parallèle ; un RNN : O(T·d²), séquentiel
l'ordre           l'attention seule ignore l'ordre (permuter les positions permute la sortie) : il faut ajouter
                  une information de position (plongement de position, encodage sinusoïdal, RoPE : module 3)
~~~
<p>L'attention en NumPy, sur un petit dictionnaire : quatre clés, une requête qui ressemble à la troisième.</p>
~~~py
import numpy as np

def attention(Q, K, V):
    scores = Q @ K.T / np.sqrt(K.shape[1])
    poids = np.exp(scores - scores.max(axis=1, keepdims=True))
    poids /= poids.sum(axis=1, keepdims=True)
    return poids @ V, poids

K = np.array([[1.0, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]) * 3     # quatre clés bien séparées
V = np.array([[10.0], [20.0], [30.0], [40.0]])                                     # la valeur rangée sous chaque clé
Q = np.array([[0.1, 0.0, 2.9, 0.2], [1.5, 1.5, 0.0, 0.0]])                         # deux requêtes
sortie, poids = attention(Q, K, V)
print("poids :\n", poids.round(3))
print("sorties :", sortie.ravel().round(2))
# l'attention ignore l'ordre : permuter clés et valeurs ensemble ne change rien
p = [2, 0, 3, 1]
print("insensible à l'ordre :", np.allclose(attention(Q, K[p], V[p])[0], sortie))
~~~
<p>La première requête récupère presque exactement la valeur 30 ; la seconde, à mi-chemin entre deux clés, fait la moyenne de 10 et 20. Et permuter les positions ne change rien : sans information de position, l'attention est un sac de mots.</p>
~~~schema
attention
~~~
<p><strong>Avec Keras</strong>, sur les avis de la leçon précédente : une auto-attention, sans puis avec plongement de position. La position est une seconde entrée du modèle (0, 1, … L−1), qui a son propre plongement, additionné à celui du mot.</p>
~~~py
${AVIS}
positions = np.tile(np.arange(L), (len(X), 1))

def auto_attention(avec_positions):
    keras.utils.set_random_seed(0)
    jetons, pos = keras.Input(shape=(L,)), keras.Input(shape=(L,))
    h = layers.Embedding(len(index) + 1, 16)(jetons)
    if avec_positions:
        h = layers.Add()([h, layers.Embedding(L, 16)(pos)])            # plongement de position appris
    q, k, v = layers.Dense(16)(h), layers.Dense(16)(h), layers.Dense(16)(h)
    a = layers.Attention(use_scale=True)([q, v, k])                     # Keras : [requête, valeur, clé]
    z = layers.GlobalAveragePooling1D()(layers.Add()([h, a]))           # connexion résiduelle, puis moyenne
    m = keras.Model([jetons, pos], layers.Dense(1, activation="sigmoid")(layers.Dense(16, activation="relu")(z)))
    m.compile(optimizer=keras.optimizers.Adam(0.01), loss="binary_crossentropy", metrics=["accuracy"])
    h = m.fit([X[:2400], positions[:2400]], y[:2400], validation_data=([X[2400:], positions[2400:]], y[2400:]), epochs=10, verbose=0)
    return h.history["val_accuracy"][-1]

print(f"auto-attention sans position : {auto_attention(False):.2f}")
print(f"auto-attention avec position : {auto_attention(True):.2f}")
~~~
<p>Sans position, le modèle plafonne comme le sac de mots (environ 0,84) ; avec un plongement de position, il atteint 1,0, comme le LSTM, mais sans aucune récurrence : toutes les positions sont calculées en même temps. C'est l'idée qui a mené au transformer. @@layers.Attention@@ calcule softmax(s · Q Kᵀ) V avec un facteur s appris quand @@use_scale=True@@ ; @@layers.MultiHeadAttention(num_heads, key_dim)@@ fait les projections et les têtes multiples (TensorFlow seulement, pas dans le navigateur).</p>
<p><strong>Pièges.</strong> Oublier la division par √d_k (softmax saturé) ; oublier le masque causal en génération (le modèle « triche » en lisant le mot à prédire) ; oublier les positions ; sous-estimer le coût en T² : un contexte de 100 000 jetons demande des astuces (attention par blocs, FlashAttention, fenêtres glissantes).</p>`,
    quiz: [
      { q: "Pourquoi divise-t-on les scores par √d_k ?", options: ["Pour gagner du temps", "Le produit scalaire de deux vecteurs aléatoires de dimension d_k a une variance d_k : sans division, le softmax sature et ses gradients deviennent presque nuls", "Pour que les poids somment à 1", "Pour ajouter de la non-linéarité"], answer: 1, explain: "La division ramène les scores à une variance de 1, dans la zone où le softmax reste sensible." },
      { q: "Une auto-attention sans information de position donne le même résultat sur « A mais B » et « B mais A ». Pourquoi ?", options: ["C'est un défaut de Keras", "L'attention est équivariante par permutation : elle traite les positions comme un ensemble ; il faut ajouter un plongement ou un encodage de position", "Il faut plus de têtes", "Le softmax est symétrique"], answer: 1, explain: "Permuter les entrées permute la sortie, et la moyenne finale efface la permutation. Les transformers ajoutent donc toujours une information de position." },
      { q: "Quel est le coût mémoire de l'attention sur une séquence de T jetons ?", options: ["O(T)", "O(T²) : la matrice des poids compare chaque position à chaque autre", "O(log T)", "Constant"], answer: 1, explain: "C'est la limite principale des contextes longs ; FlashAttention réduit la mémoire nécessaire sans changer le résultat, d'autres méthodes approchent l'attention." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@attention(Q, K, V, causal=False)@@ en NumPy, pour des tableaux de forme (lot, T, d) : les poids softmax(Q Kᵀ / √d_k), calculés de façon stable (soustraire le maximum de chaque ligne), puis la sortie poids · V. Avec @@causal=True@@, la position i ne doit voir que les positions j ≤ i (score −∞ ailleurs ; on suppose T_q = T_v). Renvoie @@(sortie, poids)@@. Les tests comparent à @@keras.layers.Attention@@.</p>`,
      starter: "import numpy as np\n\ndef attention(Q, K, V, causal=False):\n    scores = Q @ K.transpose(0, 2, 1)\n    poids = scores / scores.sum(axis=-1, keepdims=True)\n    return poids @ V, poids\n",
      solution: PY`import numpy as np

def attention(Q, K, V, causal=False):
    scores = Q @ K.transpose(0, 2, 1) / np.sqrt(K.shape[-1])
    if causal:
        T = scores.shape[-1]
        scores = np.where(np.tril(np.ones((T, T), dtype=bool)), scores, -np.inf)
    poids = np.exp(scores - scores.max(axis=-1, keepdims=True))
    poids /= poids.sum(axis=-1, keepdims=True)
    return poids @ V, poids`,
      tests: PY`import numpy as np
import keras
from keras import layers
rng = np.random.default_rng(2)
Q, K, V = rng.normal(size=(2, 4, 8)), rng.normal(size=(2, 5, 8)), rng.normal(size=(2, 5, 3))
couche = layers.Attention(use_scale=True)
couche([Q, V, K])                                   # construit la couche
couche.set_weights([np.array(1 / np.sqrt(8))])      # facteur d'échelle = 1/√d_k
sortie, poids = attention(Q, K, V)
print(sortie.shape, np.allclose(sortie, np.asarray(couche([Q, V, K])), atol=1e-5), np.allclose(poids.sum(axis=-1), 1))
s, p = attention(*(rng.normal(size=(1, 3, 2)) for _ in range(3)), causal=True)
print(np.round(p[0], 3)[0].tolist(), bool(np.all(np.triu(p[0], 1) == 0)))`,
      expected: "(2, 4, 3) True True\n[1.0, 0.0, 0.0] True",
      hint: "Divise par np.sqrt(d_k), d_k = K.shape[-1]. Pour le softmax stable : exp(scores − max), puis division par la somme de la ligne. Pour le masque causal, np.tril donne les positions autorisées ; exp(−∞) = 0."
    }
  }
];
