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
  ]
};
