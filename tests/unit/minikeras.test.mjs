/* minikeras : le Keras en NumPy du navigateur. Gradients vérifiés par différences finies, API et noms comme Keras 3. */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RUNNER = fileURLToPath(new URL("../../scripts/run_py.py", import.meta.url));
const py = (code) => JSON.parse(spawnSync("python3", [RUNNER], { input: JSON.stringify({ code, stdin: "" }), encoding: "utf8" }).stdout);

test("gradients de Dense (softmax), Conv2D (same) et MaxPooling2D : rétropropagation = différences finies", () => {
  const r = py(`import numpy as np
import keras
from keras import layers
keras.utils.set_random_seed(3)
import minikeras as mk
def verifier(model, x, y, perte):
    model.compile(optimizer="sgd", loss=perte)
    p = model._avant(x); _, d = mk._perte(perte, y, p)
    grads = []
    for l in reversed(model.layers):
        d, g = l.backward(d); grads.append((l, g))
    pire = 0.0
    for l, g in grads:
        for nom, G in g.items():
            W = l.params[nom]; idx = tuple(np.unravel_index(np.argmax(np.abs(G)), W.shape))
            W[idx] += 1e-6; lp = mk._perte(perte, y, model._avant(x))[0] + sum(c.penalite() for c in model.layers)
            W[idx] -= 2e-6; lm = mk._perte(perte, y, model._avant(x))[0] + sum(c.penalite() for c in model.layers); W[idx] += 1e-6
            pire = max(pire, abs((lp - lm) / 2e-6 - G[idx]) / max(1e-8, abs(G[idx])))
    return pire < 1e-4
rng = np.random.default_rng(0)
m1 = keras.Sequential([keras.Input(shape=(5,)), layers.Dense(4, activation="tanh"), layers.Dense(3, activation="softmax")])
print(verifier(m1, rng.normal(size=(6, 5)), keras.utils.to_categorical([0, 1, 2, 1, 0, 2], 3), "categorical_crossentropy"))
m2 = keras.Sequential([keras.Input(shape=(6, 6, 2)), layers.Conv2D(3, 3, activation="relu", padding="same"), layers.MaxPooling2D(2), layers.Flatten(), layers.Dense(1, activation="sigmoid")])
print(verifier(m2, rng.normal(size=(4, 6, 6, 2)), np.array([0, 1, 1, 0]), "binary_crossentropy"))
m3 = keras.Sequential([keras.Input(shape=(3,)), layers.Dense(2, kernel_regularizer=keras.regularizers.l2(0.1)), layers.Dense(1)])
print(verifier(m3, rng.normal(size=(5, 3)), rng.normal(size=(5, 1)), "mse"))`);
  assert.equal(r.err, null);
  assert.equal(r.out, "True\nTrue\nTrue\n");
});

test("API de Keras 3 : noms des couches, paramètres, formes, historique, arrêt précoce, erreurs", () => {
  const r = py(`import numpy as np
import tensorflow as tf
from tensorflow import keras
from keras import layers
print(tf.__version__.endswith("NumPy)"))
keras.utils.set_random_seed(0)
m = keras.Sequential([keras.Input(shape=(8, 8, 1)), layers.Conv2D(4, 3, activation="relu"), layers.MaxPooling2D(2), layers.Flatten(), layers.Dense(3, activation="softmax")])
print([l.name for l in m.layers], [l.count_params() for l in m.layers], m.output_shape)
X = np.random.default_rng(0).normal(size=(60, 8, 8, 1)); y = np.arange(60) % 3
try:
    m.fit(X, y)
except RuntimeError as e:
    print(e)
m.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"])
arret = keras.callbacks.EarlyStopping(patience=1, restore_best_weights=True)
h = m.fit(X, y, epochs=50, validation_split=0.25, verbose=0, callbacks=[arret])
print(sorted(h.history), round(m.evaluate(X[45:], y[45:], verbose=0)[0], 6) == round(min(h.history["val_loss"]), 6))
h2 = m.fit(X, y, epochs=50, verbose=0, callbacks=[keras.callbacks.EarlyStopping(monitor="loss", min_delta=10, patience=1)])
print(len(h2.history["loss"]))
print(m.predict(X[:2], verbose=0).sum(axis=1).round(6).tolist())
m.fit(X[:3], y[:3], epochs=1, verbose=1)`);
  assert.equal(r.err, null);
  assert.match(r.out, /^True\n\['conv2d', 'max_pooling2d', 'flatten', 'dense'\] \[40, 0, 0, 111\] \(None, 3\)\nYou must call `compile\(\)` before using the model\.\n\['accuracy', 'loss', 'val_accuracy', 'val_loss'\] True\n2\n\[1\.0, 1\.0\]\nEpoch 1\/1\n1\/1 ━+ accuracy: [0-9.]+ - loss: [0-9.]+\n$/);
});

test("gradients des nouvelles couches et activations (BatchNorm en entraînement, LayerNorm, GELU, SiLU, ELU, leaky ReLU)", () => {
  const r = py(`import numpy as np
import minikeras as mk
mk.set_random_seed(5)
def verifier(couches, x, y, perte):
    m = mk.Sequential([mk.Input(shape=x.shape[1:])] + couches)
    m.compile(optimizer="sgd", loss=perte)
    f = lambda: mk._perte(perte, y, m._avant(x, training=True))[0]
    p = m._avant(x, training=True); _, d = mk._perte(perte, y, p)
    grads = []
    for l in reversed(m.layers):
        d, g = l.backward(d); grads.append((l, g))
    pire = 0.0
    for l, g in grads:
        for nom, G in g.items():
            W = l.params[nom]
            for idx in [tuple(np.unravel_index(np.argmax(np.abs(G)), W.shape)), (0,) * W.ndim]:
                W[idx] += 1e-6; lp = f(); W[idx] -= 2e-6; lm = f(); W[idx] += 1e-6
                pire = max(pire, abs((lp - lm) / 2e-6 - G[idx]) / (1e-4 * abs(G[idx]) + 1e-7))  # relatif, ou absolu près de 0
    return bool(pire < 1)
rng = np.random.default_rng(1)
x, y = rng.normal(size=(7, 4)), rng.normal(size=(7, 2))
print(verifier([mk.Dense(5, activation="gelu"), mk.BatchNormalization(), mk.Dense(2, activation="silu")], x, y, "mse"))
print(verifier([mk.Dense(5, activation="elu", use_bias=False), mk.LayerNormalization(), mk.Dense(2, activation="leaky_relu")], x, y, "mse"))
xi = rng.normal(size=(3, 4, 4, 2))
print(verifier([mk.Conv2D(3, 3, padding="same", kernel_initializer="he_normal"), mk.BatchNormalization(), mk.Flatten(), mk.Dense(1, activation="sigmoid")], xi, np.array([0, 1, 1]), "binary_crossentropy"))`);
  assert.equal(r.err, null);
  assert.equal(r.out, "True\nTrue\nTrue\n");
});

test("gradients : convolution à pas 2, pooling (max, moyenne, global, same), suréchantillonnage, graphe fonctionnel avec Add et Concatenate", () => {
  const r = py(`import numpy as np
import minikeras as mk
mk.set_random_seed(8)
def verifier(m, x, y, perte):
    m.compile(optimizer="sgd", loss=perte)
    xs = m._entree(x)
    f = lambda: mk._perte(perte, y, m._avant(xs, training=True))[0]
    _, d = mk._perte(perte, y, m._avant(xs, training=True))
    pire = 0.0
    for _, l, nom, G in m._arriere(d):
        W = l.params[nom]
        for idx in [tuple(np.unravel_index(np.argmax(np.abs(G)), W.shape)), (0,) * W.ndim]:
            W[idx] += 1e-6; lp = f(); W[idx] -= 2e-6; lm = f(); W[idx] += 1e-6
            pire = max(pire, abs((lp - lm) / 2e-6 - G[idx]) / (1e-4 * abs(G[idx]) + 1e-7))
    return bool(pire < 1)
rng = np.random.default_rng(2)
img, y = rng.normal(size=(3, 9, 9, 2)), rng.normal(size=(3, 2))
seq = lambda couches: mk.Sequential([mk.Input(shape=(9, 9, 2))] + couches)
print(verifier(seq([mk.Conv2D(3, 3, strides=2, padding="same", activation="tanh"), mk.MaxPooling2D(3, strides=2, padding="same"), mk.Flatten(), mk.Dense(2)]), img, y, "mse"))
print(verifier(seq([mk.Conv2D(3, 4, strides=2), mk.AveragePooling2D(3, strides=1, padding="same"), mk.GlobalMaxPooling2D(), mk.Dense(2)]), img, y, "mse"))
print(verifier(seq([mk.Conv2D(2, 3, strides=3), mk.UpSampling2D(3), mk.Conv2D(2, 3, padding="same"), mk.GlobalAveragePooling2D(), mk.Dense(2)]), img, y, "mse"))
a, b = mk.Input(shape=(4,)), mk.Input(shape=(3,))
h = mk.Dense(5, activation="relu")(a)
z = mk.Concatenate()([mk.Add()([h, mk.Dense(5)(h)]), mk.Dense(2, activation="tanh")(b)])
print(verifier(mk.Model([a, b], mk.Dense(2)(z)), [rng.normal(size=(5, 4)), rng.normal(size=(5, 3))], rng.normal(size=(5, 2)), "mse"))`);
  assert.equal(r.err, null);
  assert.equal(r.out, "True\nTrue\nTrue\nTrue\n");
});

test("gradients dans le temps : SimpleRNN, LSTM, GRU, bidirectionnel, plongements, attention", () => {
  const r = py(`import numpy as np
import minikeras as mk
mk.set_random_seed(9)
def verifier(m, x, y):
    m.compile(optimizer="sgd", loss="mse")
    xs = m._entree(x)
    f = lambda: mk._perte("mse", y, m._avant(xs, training=True))[0]
    _, d = mk._perte("mse", y, m._avant(xs, training=True))
    pire = 0.0
    for _, l, nom, G in m._arriere(d):
        W = l.params[nom]
        for idx in [tuple(np.unravel_index(np.argmax(np.abs(G)), W.shape)), (0,) * W.ndim]:
            W[idx] += 1e-6; lp = f(); W[idx] -= 2e-6; lm = f(); W[idx] += 1e-6
            pire = max(pire, abs((lp - lm) / 2e-6 - G[idx]) / (1e-4 * abs(G[idx]) + 1e-7))
    return bool(pire < 1)
rng = np.random.default_rng(4)
x, y = rng.normal(size=(3, 5, 2)), rng.normal(size=(3, 2))
for couche in (mk.SimpleRNN(3), mk.LSTM(3, return_sequences=True), mk.GRU(3, go_backwards=True), mk.Bidirectional(mk.GRU(3, return_sequences=True))):
    queue = [mk.GlobalAveragePooling1D()] if couche.return_sequences else []
    print(verifier(mk.Sequential([mk.Input(shape=(5, 2)), couche] + queue + [mk.Dense(2)]), x, y), end=" ")
e = mk.Input(shape=(5,))
s = mk.LSTM(4, return_sequences=True)(mk.Embedding(7, 3)(e))
a = mk.Attention(use_scale=True)([mk.Dense(4)(s), s])
m = mk.Model(e, mk.Dense(2)(mk.GlobalMaxPooling1D()(a)))
print(verifier(m, rng.integers(0, 7, size=(4, 5)).astype(float), rng.normal(size=(4, 2))))`);
  assert.equal(r.err, null);
  assert.equal(r.out, "True True True True True\n");
});

test("gradients du transformeur : attention multi-têtes (causale, requête ≠ valeur ≠ clé), entropie croisée par position", () => {
  const r = py(`import numpy as np
import minikeras as mk
mk.set_random_seed(10)
def verifier(m, x, y, perte):
    m.compile(optimizer="sgd", loss=perte)
    xs = m._entree(x)
    f = lambda: mk._perte(perte, y, m._avant(xs, training=True))[0]
    _, d = mk._perte(perte, y, m._avant(xs, training=True))
    pire = 0.0
    for _, l, nom, G in m._arriere(d):
        W = l.params[nom]
        for idx in [tuple(np.unravel_index(np.argmax(np.abs(G)), W.shape)), (0,) * W.ndim]:
            W[idx] += 1e-6; lp = f(); W[idx] -= 2e-6; lm = f(); W[idx] += 1e-6
            pire = max(pire, abs((lp - lm) / 2e-6 - G[idx]) / (1e-4 * abs(G[idx]) + 1e-7))
    return bool(pire < 1)
rng = np.random.default_rng(5)
t = mk.Input(shape=(6,))
x = mk.Embedding(9, 8)(t)
h = mk.LayerNormalization()(x)
x = mk.Add()([x, mk.MultiHeadAttention(num_heads=2, key_dim=3, value_dim=5)(h, h, use_causal_mask=True)])
m = mk.Model(t, mk.Dense(9, activation="softmax")(mk.Dense(16, activation="gelu")(x)))
print(verifier(m, rng.integers(0, 9, size=(4, 6)).astype(float), rng.integers(0, 9, size=(4, 6)), "sparse_categorical_crossentropy"), end=" ")
q, v, k = mk.Input(shape=(4, 3)), mk.Input(shape=(5, 2)), mk.Input(shape=(5, 6))
a = mk.MultiHeadAttention(num_heads=3, key_dim=2, use_bias=False, output_shape=4)(q, v, key=k)
m = mk.Model([q, v, k], mk.Dense(2)(a))
xs = [rng.normal(size=(3, 4, 3)), rng.normal(size=(3, 5, 2)), rng.normal(size=(3, 5, 6))]
print(verifier(m, xs, rng.normal(size=(3, 4, 2)), "mse"))`);
  assert.equal(r.err, null);
  assert.equal(r.out, "True True\n");
});
