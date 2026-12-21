/* Exercices courts du cours Deep learning (module 2 de la section IA). Les exercices « ligne fautive » portent sur des
   bogues silencieux : scripts/validate.mjs vérifie que la correction donne la sortie attendue et que la version fautive
   ne la donne pas. Dans le navigateur et en validation, « keras » est minikeras. */
const R = String.raw;

export default {
  "dl-21": [
    { type: "ligne", consigne: "Ce réseau ReLU de 30 couches devrait garder un signal vivant. Quelle ligne l'éteint ?", code: R`import numpy as np

rng = np.random.default_rng(0)
x = rng.normal(size=(500, 256))
for _ in range(30):
    W = rng.normal(0, np.sqrt(1 / 256), (256, 256))
    x = np.maximum(0, x @ W)
print(x.std() > 0.1)`, ligne: 6, correction: R`    W = rng.normal(0, np.sqrt(2 / 256), (256, 256))`, attendu: "True",
      explain: R`ReLU annule la moitié du signal : avec une variance de 1/n, celle des activations est divisée par deux à chaque couche (2⁻³⁰ après 30 couches). L'initialisation de He, 2/n, compense.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

s = 1 / (1 + np.exp(-0.0))
print(s * (1 - s), (s * (1 - s)) ** 10 < 1e-5)`, reponse: "0.25 True",
      explain: R`La dérivée de la sigmoïde σ(1 − σ) vaut au plus 0,25, en 0. Dix couches multiplient le gradient par au plus 0,25¹⁰ ≈ 9,5·10⁻⁷.` }
  ],
  "dl-22": [
    { type: "ligne", consigne: "La descente de gradient diverge sur f(w) = ½(w₁² + 50 w₂²). Quelle ligne corriger ?", code: R`import numpy as np

A = np.array([1.0, 50.0])
w = np.array([-10.0, 1.0])
lr = 0.05
for _ in range(1000):
    w = w - lr * A * w
print(0.5 * np.sum(A * w ** 2) < 1e-6)`, ligne: 5, correction: R`lr = 0.02`, attendu: "True",
      explain: R`Le pas multiplie w₂ par 1 − 50η : il faut |1 − 50η| < 1, soit η < 0,04. Avec 0,05, le facteur vaut −1,5 et w₂ explose.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import keras

plan = keras.optimizers.schedules.ExponentialDecay(0.1, decay_steps=100, decay_rate=0.5)
print(round(float(plan(200)), 4))`, reponse: "0.025",
      explain: R`η(t) = 0,1 · 0,5^(t/100) : à 200 pas, 0,1 · 0,25 = 0,025. Le pas compte les lots, pas les époques.` }
  ],
  "dl-23": [
    { type: "ligne", consigne: "On veut que la prédiction d'un exemple seul soit la même que dans un lot. Quelle ligne corriger ?", code: R`import numpy as np
import keras
from keras import layers

m = keras.Sequential([keras.Input(shape=(3,)), layers.BatchNormalization()])
x = np.array([[1.0, 2.0, 3.0], [3.0, 2.0, 1.0]])
seul = np.asarray(m(x[:1], training=True))
print(np.allclose(seul, np.asarray(m(x, training=False))[:1]))`, ligne: 7, correction: R`seul = np.asarray(m(x[:1], training=False))`, attendu: "True",
      explain: R`En mode entraînement, BatchNorm normalise par les statistiques du lot : un exemple seul est ramené à 0. Pour prédire, on utilise le mode inférence, qui applique les moyennes mobiles.` },
    { type: "sortie", consigne: "Combien de paramètres au total ?", code: R`import keras
from keras import layers

m = keras.Sequential([keras.Input(shape=(32,)), layers.Dense(64, use_bias=False), layers.BatchNormalization()])
print(m.count_params())`, reponse: "2304",
      explain: R`32 × 64 = 2 048 poids pour la couche dense sans biais, et 4 × 64 = 256 pour BatchNorm (γ, β, moyenne et variance mobiles), dont 128 non entraînables.` }
  ],
  "dl-24": [
    { type: "ligne", consigne: "Avec SGD, ces deux modèles devraient suivre exactement la même trajectoire. Quelle ligne corriger ?", code: R`import numpy as np
import keras
from keras import layers

X = np.random.default_rng(0).normal(size=(32, 3))
Y = X @ np.array([[1.0], [-2.0], [0.5]])
poids = []
for opt, reg in [(keras.optimizers.SGD(0.05), keras.regularizers.l2(0.005)), (keras.optimizers.SGD(0.05, weight_decay=0.005), None)]:
    m = keras.Sequential([keras.Input(shape=(3,)), layers.Dense(1, use_bias=False, kernel_initializer="ones", kernel_regularizer=reg)])
    m.compile(optimizer=opt, loss="mse")
    m.fit(X, Y, batch_size=8, epochs=10, shuffle=False, verbose=0)
    poids.append(m.get_weights()[0])
print(np.allclose(poids[0], poids[1], rtol=1e-4))`, ligne: 8, correction: R`for opt, reg in [(keras.optimizers.SGD(0.05), keras.regularizers.l2(0.005)), (keras.optimizers.SGD(0.05, weight_decay=0.01), None)]:`, attendu: "True",
      explain: R`La pénalité λw² donne un gradient 2λw : avec SGD, elle équivaut à une décroissance des poids de 2λ = 0,01, pas de λ.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np
from keras import layers

print(np.asarray(layers.Dropout(0.5)(np.ones((1, 4)), training=False)).tolist())`, reponse: "[[1.0, 1.0, 1.0, 1.0]]",
      explain: R`En inférence, Dropout ne fait rien : Keras divise déjà par 1 − p pendant l'entraînement (dropout « inversé »), donc aucune correction n'est nécessaire à la prédiction.` }
  ],
  "dl-25": [
    { type: "ligne", consigne: "On veut diviser la résolution par deux exactement : 28×28 doit donner 14×14. Quelle ligne corriger ?", code: R`import keras
from keras import layers

m = keras.Sequential([keras.Input(shape=(28, 28, 1)),
                      layers.Conv2D(16, 3, strides=2)])
print(m.output_shape)`, ligne: 5, correction: R`                      layers.Conv2D(16, 3, strides=2, padding="same")])`, attendu: "(None, 14, 14, 16)",
      explain: R`Sans remplissage (« valid »), la sortie vaut ⌊(28 − 3)/2⌋ + 1 = 13. En « same », elle vaut ⌈28/2⌉ = 14.` },
    { type: "sortie", consigne: "Combien de paramètres ?", code: R`import keras
from keras import layers

m = keras.Sequential([keras.Input(shape=(64, 64, 3)), layers.Conv2D(32, 3)])
print(m.count_params())`, reponse: "896",
      explain: R`3 × 3 × 3 × 32 = 864 poids et 32 biais. La taille de l'image (64 × 64) n'intervient pas : le filtre est partagé.` }
  ],
  "dl-26": [
    { type: "ligne", consigne: "Le raccourci du bloc résiduel refuse de s'additionner. Quelle ligne corriger ?", code: R`import keras
from keras import layers

e = keras.Input(shape=(16,))
h = layers.Dense(32, activation="relu")(e)
s = layers.Add()([e, h])
print(keras.Model(e, s).output_shape)`, ligne: 5, correction: R`h = layers.Dense(16, activation="relu")(e)`, attendu: "(None, 16)",
      explain: R`Une connexion résiduelle additionne x et F(x) : ils doivent avoir la même forme. Ici F produit 32 composantes pour une entrée de 16 ; soit F garde 16 unités, soit on projette x.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import keras
from keras import layers

e = keras.Input(shape=(4,))
m = keras.Model(e, layers.Dense(2)(e))
print(len(m.layers), type(m.layers[0]).__name__)`, reponse: "2 InputLayer",
      explain: R`Dans un modèle fonctionnel, la liste des couches commence par la couche d'entrée (InputLayer). Dans un Sequential, elle n'y figure pas.` }
  ],
  "dl-27": [
    { type: "ligne", consigne: "Cette IoU est trop faible. Quelle ligne corriger ?", code: R`def iou(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    aire = lambda r: (r[2] - r[0]) * (r[3] - r[1])
    return inter / (aire(a) + aire(b))

print(round(iou((0, 0, 2, 2), (1, 1, 3, 3)), 3))`, ligne: 6, correction: R`    return inter / (aire(a) + aire(b) - inter)`, attendu: "0.143",
      explain: R`L'union compte la zone commune une seule fois : aire A + aire B − intersection = 4 + 4 − 1 = 7.` },
    { type: "sortie", consigne: "Un masque prédit a une IoU de 0,5 avec la vérité. Quel est son coefficient de Dice ?", code: R`iou = 0.5
print(round(2 * iou / (1 + iou), 3))`, reponse: "0.667",
      explain: R`Dice = 2|A ∩ B| / (|A| + |B|) = 2 IoU / (1 + IoU). Le Dice est toujours au moins égal à l'IoU.` }
  ],
  "dl-28": [
    { type: "ligne", consigne: "Le modèle refuse les fenêtres de la série. Quelle ligne corriger ?", code: R`import numpy as np
import keras
from keras import layers

serie = np.sin(np.arange(200) * 0.1)
X = np.stack([serie[i:i + 10] for i in range(190)])
m = keras.Sequential([keras.Input(shape=(10, 1)), layers.SimpleRNN(4), layers.Dense(1)])
print(m.predict(X, verbose=0).shape)`, ligne: 6, correction: R`X = np.stack([serie[i:i + 10] for i in range(190)])[..., None]`, attendu: "(190, 1)",
      explain: R`Une couche récurrente attend (lot, temps, variables). Une série univariée a donc une dernière dimension de taille 1, ajoutée par @@[..., None]@@.` },
    { type: "sortie", consigne: "Combien de paramètres ?", code: R`import keras
from keras import layers

print(keras.Sequential([keras.Input(shape=(5, 3)), layers.SimpleRNN(8)]).count_params())`, reponse: "96",
      explain: R`3 × 8 (W) + 8 × 8 (U) + 8 (b) = 96, quelle que soit la longueur des séquences.` }
  ],
  "dl-29": [
    { type: "ligne", consigne: "On empile deux LSTM, mais le modèle ne se construit pas. Quelle ligne corriger ?", code: R`import keras
from keras import layers

m = keras.Sequential([keras.Input(shape=(20, 3)),
                      layers.LSTM(16),
                      layers.LSTM(8),
                      layers.Dense(1)])
print(m.output_shape)`, ligne: 5, correction: R`                      layers.LSTM(16, return_sequences=True),`, attendu: "(None, 1)",
      explain: R`La seconde couche récurrente lit une séquence : la première doit renvoyer tous ses états (@@return_sequences=True@@), pas seulement le dernier.` },
    { type: "sortie", consigne: "Combien de paramètres ?", code: R`import keras
from keras import layers

print(keras.Sequential([keras.Input(shape=(14, 1)), layers.LSTM(16)]).count_params())`, reponse: "1152",
      explain: R`Quatre blocs (portes i, f, o et candidat), chacun 1 × 16 + 16 × 16 + 16 = 288 : 4 × 288 = 1 152.` }
  ],
  "dl-30": [
    { type: "ligne", consigne: "Après encodage, on ne distingue plus un mot du remplissage. Quelle ligne corriger ?", code: R`import numpy as np

mots = sorted({"chat", "dort", "le"})
index = {m: i for i, m in enumerate(mots)}
X = np.zeros((1, 4), dtype=int)
ids = [index[m] for m in "le chat dort".split()]
X[0, 4 - len(ids):] = ids
print(X.tolist())`, ligne: 4, correction: R`index = {m: i + 1 for i, m in enumerate(mots)}`, attendu: "[[0, 3, 1, 2]]",
      explain: R`Le numéro 0 est réservé au remplissage : le premier mot du vocabulaire doit recevoir 1. Sinon « chat » et les zéros de remplissage ont le même plongement.` },
    { type: "sortie", consigne: "Combien de paramètres ?", code: R`import keras
from keras import layers

print(keras.Sequential([keras.Input(shape=(50,)), layers.Embedding(1000, 32)]).count_params())`, reponse: "32000",
      explain: R`Une ligne de 32 nombres par jeton du vocabulaire : 1 000 × 32. La longueur des phrases (50) n'intervient pas.` }
  ],
  "dl-31": [
    { type: "ligne", consigne: "Chaque ligne de poids d'attention devrait sommer à 1. Quelle ligne corriger ?", code: R`import numpy as np

rng = np.random.default_rng(0)
Q, K = rng.normal(size=(3, 4)), rng.normal(size=(5, 4))
scores = Q @ K.T / np.sqrt(4)
e = np.exp(scores - scores.max())
poids = e / e.sum(axis=0, keepdims=True)
print(poids.shape, np.allclose(poids.sum(axis=1), 1))`, ligne: 7, correction: R`poids = e / e.sum(axis=1, keepdims=True)`, attendu: "(3, 5) True",
      explain: R`Chaque requête (une ligne) répartit son attention sur les clés (les colonnes) : le softmax se normalise sur l'axe des clés, axis=1 (ou -1).` },
    { type: "sortie", consigne: "Avec un masque causal sur 4 positions, combien de paires (requête, clé) restent autorisées ?", code: R`import numpy as np

print(int(np.tril(np.ones((4, 4))).sum()))`, reponse: "10",
      explain: R`La position i voit les positions 0 à i : 1 + 2 + 3 + 4 = 10 paires, soit T(T + 1)/2.` }
  ],
  "dl-32": [
    { type: "ligne", consigne: "Cet autoencodeur devrait apprendre à reconstruire son entrée. Quelle ligne corriger ?", code: R`import numpy as np
import keras
from keras import layers

X = np.random.default_rng(0).uniform(size=(200, 16))
m = keras.Sequential([keras.Input(shape=(16,)), layers.Dense(4, activation="relu"), layers.Dense(16, activation="sigmoid")])
m.compile(optimizer=keras.optimizers.Adam(0.01), loss="mse")
m.fit(X, np.zeros_like(X), epochs=30, verbose=0)
print(m.output_shape, float(np.mean(m.predict(X, verbose=0))) > 0.2)`, ligne: 8, correction: R`m.fit(X, X, epochs=30, verbose=0)`, attendu: "(None, 16) True",
      explain: R`Un autoencodeur a pour cible son entrée elle-même : @@fit(X, X)@@. Avec des zéros comme cible, il apprend à tout effacer.` },
    { type: "sortie", consigne: "Divergence KL entre N(0, 1) et N(0, 1) en 3 dimensions ?", code: R`import numpy as np

mu, log_var = np.zeros(3), np.zeros(3)
print(0.5 * np.sum(np.exp(log_var) + mu ** 2 - 1 - log_var))`, reponse: "0.0",
      explain: R`Deux lois identiques ont une divergence nulle : σ² = 1, μ = 0, chaque terme vaut 1 + 0 − 1 − 0 = 0.` }
  ],
  "dl-33": [
    { type: "ligne", consigne: "Le bruitage d'un modèle de diffusion doit garder une variance de 1 quand x₀ a une variance de 1. Quelle ligne corriger ?", code: R`import numpy as np

rng = np.random.default_rng(0)
x0, eps = rng.normal(size=100_000), rng.normal(size=100_000)
abar = 0.3
xt = np.sqrt(abar) * x0 + (1 - abar) * eps
print(round(float(xt.var()), 1))`, ligne: 6, correction: R`xt = np.sqrt(abar) * x0 + np.sqrt(1 - abar) * eps`, attendu: "1.0",
      explain: R`Var(√ᾱ x₀ + c ε) = ᾱ + c² : il faut c = √(1 − ᾱ) pour que la variance reste 1. Avec 1 − ᾱ, elle vaut 0,3 + 0,49 = 0,79.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

betas = np.array([0.1, 0.2, 0.5])
print(np.round(np.cumprod(1 - betas), 3).tolist())`, reponse: "[0.9, 0.72, 0.36]",
      explain: R`ᾱ_t est le produit des α_s = 1 − β_s : 0,9 ; 0,9 × 0,8 = 0,72 ; 0,72 × 0,5 = 0,36. Il décroît vers 0 : à la fin, il ne reste que du bruit.` }
  ],
  "dl-34": [
    { type: "ligne", consigne: "Après normalisation, chaque nœud doit garder sa propre information. Quelle ligne corriger ?", code: R`import numpy as np

A = np.array([[0, 1, 1], [1, 0, 0], [1, 0, 0]], dtype=float)
A_tilde = A
d = A_tilde.sum(axis=1)
A_chapeau = A_tilde / np.sqrt(d[:, None] * d[None, :])
print(np.round(np.diag(A_chapeau), 3).tolist())`, ligne: 4, correction: R`A_tilde = A + np.eye(3)`, attendu: "[0.333, 0.5, 0.5]",
      explain: R`Sans la boucle A + I, la diagonale est nulle : la nouvelle représentation d'un nœud ne dépend que de ses voisins. Avec elle, les degrés deviennent 3, 2 et 2, et la diagonale 1/3, 1/2, 1/2.` },
    { type: "sortie", consigne: "Combien de voisins à au plus 2 sauts a le nœud 0 (lui compris) sur ce chemin de 5 nœuds ?", code: R`import numpy as np

A = np.diag(np.ones(4), 1) + np.diag(np.ones(4), -1)      # chemin 0 - 1 - 2 - 3 - 4
M = np.linalg.matrix_power(A + np.eye(5), 2)
print(int((M[0] > 0).sum()))`, reponse: "3",
      explain: R`(A + I)² est non nul en (i, j) dès que j est à au plus 2 sauts de i : pour le nœud 0, les nœuds 0, 1 et 2. Deux couches de GCN voient ce voisinage.` }
  ],
  "dl-35": [
    { type: "ligne", consigne: "Avec des lots de 512 au lieu de 32, ce modèle n'a pas le temps d'apprendre en 10 époques. Quelle ligne corriger pour qu'il fasse 16 fois plus de mises à jour ?", code: R`import numpy as np

n, lot, epoques = 1500, 512, 10
mises_a_jour = int(np.ceil(n / lot)) * epoques
print(mises_a_jour >= 470)`, ligne: 3, correction: R`n, lot, epoques = 1500, 512, 160`, attendu: "True",
      explain: R`Une époque fait ⌈n / lot⌉ mises à jour : 3 avec des lots de 512, 47 avec des lots de 32. Pour garder le même nombre de pas, il faut 16 fois plus d'époques, ou un taux d'apprentissage plus grand.` },
    { type: "sortie", consigne: "Combien d'octets pour stocker 1 million de poids en float16 ?", code: R`import numpy as np

print(np.zeros(1_000_000, dtype=np.float16).nbytes)`, reponse: "2000000",
      explain: R`2 octets par nombre en float16, contre 4 en float32 : la précision mixte divise par deux la mémoire des activations et des calculs.` }
  ],
  "dl-36": [
    { type: "ligne", consigne: "Ce calcul de gradient à la main imite l'oubli de zero_grad() en PyTorch. Quelle ligne corriger pour obtenir le gradient du seul dernier lot ?", code: R`import numpy as np

w, grad = 1.0, 0.0
for x, y in [(1.0, 3.0), (2.0, 4.0)]:
    grad += 2 * (w * x - y) * x
print(grad)`, ligne: 5, correction: R`    grad = 2 * (w * x - y) * x`, attendu: "-8.0",
      explain: R`Comme .grad en PyTorch, une somme qui n'est jamais remise à zéro mélange les gradients des lots successifs (−4 puis −8, soit −12). optimiseur.zero_grad() remet le compteur à zéro avant chaque lot.` },
    { type: "sortie", consigne: "Qu'affiche ce programme ?", code: R`import numpy as np

logits = np.array([2.0, 0.0])
p = np.exp(logits) / np.exp(logits).sum()
print(round(float(-np.log(p[0])), 4))`, reponse: "0.1269",
      explain: R`C'est ce que calcule nn.CrossEntropyLoss à partir des logits : la softmax (0,881 pour la classe 0), puis −log de la probabilité de la bonne classe.` }
  ],
  "dl-37": [
    { type: "ligne", consigne: "Cet élagage doit retirer les poids de PLUS PETITE valeur absolue. Quelle ligne corriger ?", code: R`import numpy as np

w = np.array([0.5, -0.01, 2.0, 0.03, -1.5, 0.002])
seuil = np.quantile(np.abs(w), 0.5)
w[np.abs(w) > seuil] = 0
print(w.tolist())`, ligne: 5, correction: R`w[np.abs(w) < seuil] = 0`, attendu: "[0.5, 0.0, 2.0, 0.0, -1.5, 0.0]",
      explain: R`L'élagage par magnitude garde les grands poids, qui portent l'essentiel du calcul, et met à zéro les petits.` },
    { type: "sortie", consigne: "Probabilités adoucies à la température T = 2 ?", code: R`import numpy as np

z = np.array([2.0, 0.0])
p = np.exp(z / 2) / np.exp(z / 2).sum()
print(np.round(p, 3).tolist())`, reponse: "[0.731, 0.269]",
      explain: R`À T = 1, la softmax donnerait [0,881 ; 0,119] ; diviser les logits par 2 rapproche les probabilités : l'élève apprend aussi la ressemblance avec la seconde classe.` }
  ],
  "dl-38": [
    { type: "ligne", consigne: "La normalisation doit n'apprendre que sur l'entraînement. Quelle ligne contient une fuite ?", code: R`import numpy as np

rng = np.random.default_rng(0)
entrainement, test = rng.normal(10, 2, 800), rng.normal(14, 2, 200)
moy = np.concatenate([entrainement, test]).mean()
print(round(float(moy), 1))`, ligne: 5, correction: R`moy = entrainement.mean()`, attendu: "9.9",
      explain: R`La moyenne de normalisation fait partie du modèle : calculée avec le test, elle y fait entrer de l'information (ici, des valeurs plus élevées). Comme pour J1, tout ce qui s'apprend s'apprend sur l'entraînement, pli par pli.` },
    { type: "sortie", consigne: "Combien de paramètres pour un plongement de dimension 3 d'une variable à 10 modalités (plus la modalité inconnue) ?", code: R`import keras
from keras import layers

print(keras.Sequential([keras.Input(shape=(1,)), layers.Embedding(11, 3)]).count_params())`, reponse: "33",
      explain: R`11 lignes (10 modalités et la ligne 0 pour l'inconnue) de 3 nombres. Un encodage one-hot aurait créé 11 colonnes, et 11 × 32 poids dans la couche dense suivante.` }
  ]
};
