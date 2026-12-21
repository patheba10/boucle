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
  ]
};
