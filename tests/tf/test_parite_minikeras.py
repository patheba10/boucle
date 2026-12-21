"""Parité numérique entre minikeras (le Keras en NumPy du navigateur) et le vrai Keras 3 sur TensorFlow.

Lancé par le job CI « Vérifier le code Keras avec TensorFlow » : python -m pytest tests/tf
Chaque test construit le même modèle des deux côtés, avec les mêmes poids, et compare les sorties,
les poids après entraînement, les taux d'apprentissage et l'historique. TensorFlow calcule en float32,
minikeras en float64 : les comparaisons tolèrent une erreur relative de l'ordre de 1e-4.
"""
import os
import sys

import numpy as np
import pytest

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
keras = pytest.importorskip("keras")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "public", "assets", "py"))
import minikeras as mk  # noqa: E402  (importé directement : on n'appelle pas mk.installer(), qui masquerait le vrai keras)

RNG = np.random.default_rng(0)
X = RNG.normal(size=(24, 4))
Y = RNG.normal(size=(24, 2))
TOL = dict(rtol=2e-4, atol=2e-5)


def paire(couches_k, couches_mk, forme=(4,)):
    k = keras.Sequential([keras.Input(shape=forme)] + couches_k)
    m = mk.Sequential([mk.Input(shape=forme)] + couches_mk)
    m.set_weights([np.array(w, dtype=float) for w in k.get_weights()])
    return k, m


def poids_egaux(k, m):
    return all(np.allclose(a, b, **TOL) for a, b in zip(k.get_weights(), m.get_weights())) and len(k.get_weights()) == len(m.get_weights())


@pytest.mark.parametrize("nom", ["relu", "sigmoid", "tanh", "softmax", "gelu", "silu", "leaky_relu", "elu", "linear"])
def test_activations(nom):
    z = np.linspace(-4, 4, 41).reshape(1, -1)
    attendu = np.asarray(keras.activations.get(nom)(z.astype("float32")))
    assert np.allclose(mk._forward_act(mk._act(nom), z), attendu, rtol=1e-5, atol=1e-6)


@pytest.mark.parametrize("nom", ["glorot_uniform", "glorot_normal", "he_uniform", "he_normal", "lecun_normal"])
def test_initialiseurs_meme_loi(nom):
    forme = (400, 300)
    wk = np.asarray(keras.initializers.get(nom)(forme))
    wm = mk._initialiseur(nom)(forme, 400, 300)
    assert abs(wk.std() / wm.std() - 1) < 0.03
    assert abs(np.abs(wk).max() / np.abs(wm).max() - 1) < 0.05


OPTIMISEURS = [
    ("sgd", lambda o: o.SGD(0.05)),
    ("sgd-momentum", lambda o: o.SGD(0.05, momentum=0.9)),
    ("sgd-nesterov", lambda o: o.SGD(0.05, momentum=0.9, nesterov=True)),
    ("rmsprop", lambda o: o.RMSprop(0.01)),
    ("adam", lambda o: o.Adam(0.01)),
    ("adamw", lambda o: o.AdamW(0.01, weight_decay=0.1)),
    ("adam-decay", lambda o: o.Adam(0.01, weight_decay=0.05)),
    ("sgd-clipnorm", lambda o: o.SGD(0.1, clipnorm=0.05)),
    ("sgd-global", lambda o: o.SGD(0.1, global_clipnorm=0.05)),
    ("sgd-clipvalue", lambda o: o.SGD(0.1, clipvalue=0.01)),
    ("adam-exp", lambda o: o.Adam(o.schedules.ExponentialDecay(0.02, decay_steps=3, decay_rate=0.5))),
    ("sgd-cos", lambda o: o.SGD(o.schedules.CosineDecay(0.0, decay_steps=10, warmup_target=0.1, warmup_steps=4))),
]


@pytest.mark.parametrize("nom,fabrique", OPTIMISEURS, ids=[n for n, _ in OPTIMISEURS])
def test_optimiseurs_meme_trajectoire(nom, fabrique):
    keras.utils.set_random_seed(1)
    k, m = paire([keras.layers.Dense(3, activation="tanh"), keras.layers.Dense(2)], [mk.Dense(3, activation="tanh"), mk.Dense(2)])
    k.compile(optimizer=fabrique(keras.optimizers), loss="mse")
    m.compile(optimizer=fabrique(mk), loss="mse")
    hk = k.fit(X, Y, batch_size=8, epochs=4, shuffle=False, verbose=0)
    hm = m.fit(X, Y, batch_size=8, epochs=4, shuffle=False, verbose=0)
    assert poids_egaux(k, m)
    assert np.allclose(hk.history["loss"], hm.history["loss"], **TOL)
    assert sorted(hk.history) == sorted(hm.history)
    assert np.isclose(float(k.optimizer.learning_rate), float(m.optimizer.learning_rate), rtol=1e-5)
    assert int(k.optimizer.iterations) == m.optimizer.iterations == 12


def test_planifications():
    s = keras.optimizers.schedules
    cas = [(s.ExponentialDecay(0.1, 5, 0.5), mk.ExponentialDecay(0.1, 5, 0.5)),
           (s.ExponentialDecay(0.1, 5, 0.5, staircase=True), mk.ExponentialDecay(0.1, 5, 0.5, staircase=True)),
           (s.PiecewiseConstantDecay([3, 7], [0.1, 0.05, 0.01]), mk.PiecewiseConstantDecay([3, 7], [0.1, 0.05, 0.01])),
           (s.CosineDecay(0.1, 10), mk.CosineDecay(0.1, 10)),
           (s.CosineDecay(0.1, 10, alpha=0.2), mk.CosineDecay(0.1, 10, alpha=0.2)),
           (s.CosineDecay(0.0, 10, warmup_target=0.1, warmup_steps=5), mk.CosineDecay(0.0, 10, warmup_target=0.1, warmup_steps=5))]
    for a, b in cas:
        assert np.allclose([float(a(t)) for t in range(20)], [float(b(t)) for t in range(20)], rtol=1e-5, atol=1e-8)


def test_normalisations():
    xb = RNG.normal(2, 3, size=(16, 5, 5, 3))
    for ck, cm in [(keras.layers.BatchNormalization(momentum=0.9), mk.BatchNormalization(momentum=0.9)),
                   (keras.layers.LayerNormalization(), mk.LayerNormalization())]:
        ck.build((None, 5, 5, 3))
        poids = [RNG.normal(size=w.shape) if i < 2 else np.abs(RNG.normal(size=w.shape)) for i, w in enumerate(ck.get_weights())]
        ck.set_weights(poids)
        cm.build((None, 5, 5, 3))
        cm.set_weights(poids)
        assert np.allclose(np.asarray(ck(xb, training=True)), cm(xb, training=True), **TOL)
        assert np.allclose(np.asarray(ck(xb, training=False)), cm(xb, training=False), **TOL)
        assert all(np.allclose(a, b, **TOL) for a, b in zip(ck.get_weights(), cm.get_weights()))
        assert ck.count_params() == cm.count_params()


def test_entrainement_avec_batchnorm():
    keras.utils.set_random_seed(2)
    # pas de biais avant BatchNorm : son gradient est nul au bruit d'arrondi près, et Adam amplifierait ce bruit
    k, m = paire([keras.layers.Dense(6, use_bias=False), keras.layers.BatchNormalization(), keras.layers.Dense(2)],
                 [mk.Dense(6, use_bias=False), mk.BatchNormalization(), mk.Dense(2)])
    k.compile(optimizer=keras.optimizers.Adam(0.01), loss="mse")
    m.compile(optimizer=mk.Adam(0.01), loss="mse")
    hk = k.fit(X, Y, batch_size=8, epochs=3, shuffle=False, verbose=0, validation_data=(X[:6], Y[:6]))
    hm = m.fit(X, Y, batch_size=8, epochs=3, shuffle=False, verbose=0, validation_data=(X[:6], Y[:6]))
    assert poids_egaux(k, m)
    for cle in ("loss", "val_loss"):
        assert np.allclose(hk.history[cle], hm.history[cle], **TOL)
    assert np.allclose(k.predict(X, verbose=0), m.predict(X, verbose=0), **TOL)


def test_rappels_taux():
    keras.utils.set_random_seed(3)
    k, m = paire([keras.layers.Dense(2)], [mk.Dense(2)])
    k.compile(optimizer=keras.optimizers.SGD(0.1), loss="mse")
    m.compile(optimizer=mk.SGD(0.1), loss="mse")
    pas = lambda epoch, lr: lr * 0.5 if epoch >= 2 else lr
    hk = k.fit(X, Y, batch_size=8, epochs=5, shuffle=False, verbose=0, callbacks=[keras.callbacks.LearningRateScheduler(pas)])
    hm = m.fit(X, Y, batch_size=8, epochs=5, shuffle=False, verbose=0, callbacks=[mk.LearningRateScheduler(pas)])
    assert sorted(hk.history) == sorted(hm.history) == ["learning_rate", "loss"]
    assert np.allclose(hk.history["learning_rate"], hm.history["learning_rate"])
    assert poids_egaux(k, m)
    plateau = dict(monitor="loss", factor=0.5, patience=1, min_delta=10)  # jamais d'amélioration de 10 : réduction à chaque époque
    hk = k.fit(X, Y, epochs=4, shuffle=False, verbose=0, callbacks=[keras.callbacks.ReduceLROnPlateau(**plateau)])
    hm = m.fit(X, Y, epochs=4, shuffle=False, verbose=0, callbacks=[mk.ReduceLROnPlateau(**plateau)])
    assert np.allclose(hk.history["learning_rate"], hm.history["learning_rate"])


def test_augmentation_inactive_en_inference():
    images = RNG.normal(size=(4, 6, 6, 1))
    for ck, cm in [(keras.layers.RandomFlip("horizontal"), mk.RandomFlip("horizontal")), (keras.layers.GaussianNoise(0.5), mk.GaussianNoise(0.5))]:
        assert np.allclose(np.asarray(ck(images, training=False)), images) and np.allclose(cm(images, training=False), images)
        assert np.asarray(ck(images, training=True)).shape == cm(images, training=True).shape


def test_dense_sans_biais_et_initialiseurs():
    k, m = paire([keras.layers.Dense(5, use_bias=False, kernel_initializer="he_normal")], [mk.Dense(5, use_bias=False, kernel_initializer="he_normal")])
    assert k.count_params() == m.count_params() == 20
    assert np.allclose(k.predict(X, verbose=0), m.predict(X, verbose=0), **TOL)


# ---------------------------------------------------------------- fragment 2b : convolutions, pooling, API fonctionnelle
IMG = RNG.normal(size=(6, 9, 9, 2))
Y_IMG = RNG.normal(size=(6, 3))


@pytest.mark.parametrize("k,s,pad", [(3, 1, "same"), (3, 2, "same"), (3, 2, "valid"), (2, 2, "valid"), (5, 3, "same"), (4, 2, "same")])
def test_conv2d_pas_et_remplissage(k, s, pad):
    keras.utils.set_random_seed(4)
    k_, m = paire([keras.layers.Conv2D(4, k, strides=s, padding=pad, activation="relu"), keras.layers.Flatten(), keras.layers.Dense(3)],
                  [mk.Conv2D(4, k, strides=s, padding=pad, activation="relu"), mk.Flatten(), mk.Dense(3)], forme=(9, 9, 2))
    assert k_.layers[0].output.shape == m.layers[0].output_shape
    assert np.allclose(k_.predict(IMG, verbose=0), m.predict(IMG, verbose=0), **TOL)
    k_.compile(optimizer=keras.optimizers.SGD(0.05), loss="mse")
    m.compile(optimizer=mk.SGD(0.05), loss="mse")
    k_.fit(IMG, Y_IMG, batch_size=3, epochs=3, shuffle=False, verbose=0)
    m.fit(IMG, Y_IMG, batch_size=3, epochs=3, shuffle=False, verbose=0)
    assert poids_egaux(k_, m)


@pytest.mark.parametrize("nom,kw", [("MaxPooling2D", dict(pool_size=2)), ("MaxPooling2D", dict(pool_size=3, strides=2, padding="same")),
                                     ("MaxPooling2D", dict(pool_size=3, strides=1, padding="same")), ("AveragePooling2D", dict(pool_size=2)),
                                     ("AveragePooling2D", dict(pool_size=3, strides=2, padding="same")), ("GlobalAveragePooling2D", {}),
                                     ("GlobalMaxPooling2D", {}), ("UpSampling2D", dict(size=2))])
def test_pooling_et_suréchantillonnage(nom, kw):
    keras.utils.set_random_seed(5)
    aplatir = [] if nom.startswith("Global") else [getattr(keras.layers, "Flatten")()]
    k_, m = paire([keras.layers.Conv2D(3, 3, padding="same"), getattr(keras.layers, nom)(**kw)] + aplatir + [keras.layers.Dense(3)],
                  [mk.Conv2D(3, 3, padding="same"), getattr(mk, nom)(**kw)] + ([mk.Flatten()] if aplatir else []) + [mk.Dense(3)], forme=(9, 9, 2))
    assert k_.layers[1].output.shape == m.layers[1].output_shape
    assert np.allclose(k_.predict(IMG, verbose=0), m.predict(IMG, verbose=0), **TOL)
    k_.compile(optimizer=keras.optimizers.Adam(0.01), loss="mse")
    m.compile(optimizer=mk.Adam(0.01), loss="mse")
    k_.fit(IMG, Y_IMG, batch_size=3, epochs=3, shuffle=False, verbose=0)
    m.fit(IMG, Y_IMG, batch_size=3, epochs=3, shuffle=False, verbose=0)
    assert poids_egaux(k_, m)


MK = __import__("types").SimpleNamespace(Input=mk.Input, Model=mk.Model, Sequential=mk.Sequential, layers=mk)  # mêmes noms que le module keras


def _graphe(L):
    """Le même graphe avec les deux bibliothèques : branche résiduelle, deux branches concaténées, deux entrées."""
    a = L.Input(shape=(4,))
    b = L.Input(shape=(3,))
    h = L.layers.Dense(5, activation="relu")(a)
    r = L.layers.Dense(5)(L.layers.Dense(5, activation="tanh")(h))
    h2 = L.layers.Activation("relu")(L.layers.Add()([h, r]))
    autre = L.layers.Dense(6, activation="gelu")(b)
    branche = L.layers.Dense(2)(L.layers.Dense(4, activation="relu")(a))
    z = L.layers.Concatenate()([h2, L.layers.LayerNormalization()(autre), branche])
    return L.Model(inputs=[a, b], outputs=L.layers.Dense(2)(z))


def test_api_fonctionnelle():
    keras.utils.set_random_seed(6)
    k_ = _graphe(keras)
    m = _graphe(MK)
    assert [type(l).__name__ for l in k_.layers] == [type(l).__name__ for l in m.layers]
    assert [w.shape for w in k_.get_weights()] == [w.shape for w in m.get_weights()]
    m.set_weights([np.array(w, dtype=float) for w in k_.get_weights()])
    xs = [X, RNG.normal(size=(24, 3))]
    assert np.allclose(k_.predict(xs, verbose=0), m.predict(xs, verbose=0), **TOL)
    k_.compile(optimizer=keras.optimizers.Adam(0.01), loss="mse")
    m.compile(optimizer=mk.Adam(0.01), loss="mse")
    hk = k_.fit(xs, Y, batch_size=8, epochs=3, shuffle=False, verbose=0)
    hm = m.fit(xs, Y, batch_size=8, epochs=3, shuffle=False, verbose=0)
    assert poids_egaux(k_, m)
    assert np.allclose(hk.history["loss"], hm.history["loss"], **TOL)
    assert k_.count_params() == m.count_params()


def test_resnet_minimal():
    def bloc(L, x, filtres, pas):
        h = L.layers.Conv2D(filtres, 3, strides=pas, padding="same", use_bias=False)(x)
        h = L.layers.Activation("relu")(L.layers.BatchNormalization()(h))
        h = L.layers.BatchNormalization()(L.layers.Conv2D(filtres, 3, padding="same", use_bias=False)(h))
        raccourci = x if pas == 1 else L.layers.Conv2D(filtres, 1, strides=pas, use_bias=False)(x)
        return L.layers.Activation("relu")(L.layers.Add()([h, raccourci]))

    def resnet(L):
        e = L.Input(shape=(9, 9, 2))
        x = L.layers.Conv2D(4, 3, padding="same", activation="relu")(e)
        x = bloc(L, bloc(L, x, 4, 1), 6, 2)
        return L.Model(e, L.layers.Dense(3)(L.layers.GlobalAveragePooling2D()(x)))
    keras.utils.set_random_seed(7)
    k_, m = resnet(keras), resnet(MK)
    m.set_weights([np.array(w, dtype=float) for w in k_.get_weights()])
    assert np.allclose(k_.predict(IMG, verbose=0), m.predict(IMG, verbose=0), **TOL)
    k_.compile(optimizer=keras.optimizers.SGD(0.05), loss="mse")
    m.compile(optimizer=mk.SGD(0.05), loss="mse")
    k_.fit(IMG, Y_IMG, batch_size=3, epochs=2, shuffle=False, verbose=0)
    m.fit(IMG, Y_IMG, batch_size=3, epochs=2, shuffle=False, verbose=0)
    assert poids_egaux(k_, m)


# ---------------------------------------------------------------- fragment 2c : séquences
SEQ = RNG.normal(size=(6, 7, 3))
Y_SEQ = RNG.normal(size=(6, 2))


def _copier(k_, m):
    m.set_weights([np.array(w, dtype=float) for w in k_.get_weights()])


@pytest.mark.parametrize("nom,kw", [("SimpleRNN", {}), ("SimpleRNN", dict(return_sequences=True)), ("LSTM", {}), ("LSTM", dict(return_sequences=True, go_backwards=True)),
                                     ("GRU", {}), ("GRU", dict(return_sequences=True)), ("SimpleRNN", dict(activation="relu"))])
def test_recurrentes(nom, kw):
    keras.utils.set_random_seed(9)
    queue_k = [keras.layers.GlobalAveragePooling1D()] if kw.get("return_sequences") else []
    queue_m = [mk.GlobalAveragePooling1D()] if kw.get("return_sequences") else []
    k_ = keras.Sequential([keras.Input(shape=(7, 3)), getattr(keras.layers, nom)(4, **kw)] + queue_k + [keras.layers.Dense(2)])
    m = mk.Sequential([mk.Input(shape=(7, 3)), getattr(mk, nom)(4, **kw)] + queue_m + [mk.Dense(2)])
    assert [w.shape for w in k_.get_weights()] == [w.shape for w in m.get_weights()]
    _copier(k_, m)
    assert np.allclose(k_.predict(SEQ, verbose=0), m.predict(SEQ, verbose=0), **TOL)
    k_.compile(optimizer=keras.optimizers.Adam(0.01), loss="mse")
    m.compile(optimizer=mk.Adam(0.01), loss="mse")
    k_.fit(SEQ, Y_SEQ, batch_size=3, epochs=3, shuffle=False, verbose=0)
    m.fit(SEQ, Y_SEQ, batch_size=3, epochs=3, shuffle=False, verbose=0)
    assert poids_egaux(k_, m)


def test_initialisation_des_recurrentes():
    keras.utils.set_random_seed(10)
    k_ = keras.layers.LSTM(5)
    k_.build((None, 4, 3))
    m = mk.LSTM(5)
    m.build((None, 4, 3))
    bk, bm = np.asarray(k_.get_weights()[2]), m.get_weights()[2]
    assert np.allclose(bk, bm)                                  # biais nul sauf la porte d'oubli à 1
    for r in (np.asarray(k_.get_weights()[1]), m.get_weights()[1]):
        assert np.allclose(r @ r.T, np.eye(5), atol=1e-5)          # (5, 20) : lignes orthonormées, comme Orthogonal
    g = mk.GRU(3)
    g.build((None, 4, 2))
    assert g.get_weights()[2].shape == (2, 9)


def test_embedding_bidirectionnel_attention():
    def construire(L):
        jetons = L.Input(shape=(6,))
        e = L.layers.Embedding(20, 5)(jetons)
        s = L.layers.Bidirectional(L.layers.GRU(4, return_sequences=True))(e)
        q = L.layers.Dense(8)(s)
        a = L.layers.Attention(use_scale=True)([q, s])
        z = L.layers.Concatenate()([L.layers.GlobalMaxPooling1D()(a), L.layers.GlobalAveragePooling1D()(s)])
        return L.Model(jetons, L.layers.Dense(2)(z))
    keras.utils.set_random_seed(11)
    k_, m = construire(keras), construire(MK)
    assert [type(l).__name__ for l in k_.layers] == [type(l).__name__ for l in m.layers]
    assert [w.shape for w in k_.get_weights()] == [w.shape for w in m.get_weights()]
    _copier(k_, m)
    x = RNG.integers(0, 20, size=(8, 6))
    assert np.allclose(k_.predict(x, verbose=0), m.predict(x, verbose=0), **TOL)
    yv = RNG.normal(size=(8, 2))
    # SGD et non Adam : avec TensorFlow, le gradient d'Embedding est creux (tf.IndexedSlices) et les opérations d'Adam
    # sur ce gradient ne mettent à jour les moments que des lignes vues, en comptant chaque occurrence ; minikeras fait
    # la mise à jour dense, comme Keras avec JAX ou PyTorch. Les trajectoires d'Adam divergent donc légèrement.
    k_.compile(optimizer=keras.optimizers.SGD(0.1), loss="mse")
    m.compile(optimizer=mk.SGD(0.1), loss="mse")
    hk = k_.fit(x, yv, batch_size=4, epochs=3, shuffle=False, verbose=0)
    hm = m.fit(x, yv, batch_size=4, epochs=3, shuffle=False, verbose=0)
    assert poids_egaux(k_, m)
    assert np.allclose(hk.history["loss"], hm.history["loss"], **TOL)


def test_bidirectionnel_somme_et_lstm_sortie_finale():
    keras.utils.set_random_seed(12)
    k_ = keras.Sequential([keras.Input(shape=(7, 3)), keras.layers.Bidirectional(keras.layers.LSTM(3), merge_mode="sum"), keras.layers.Dense(2)])
    m = mk.Sequential([mk.Input(shape=(7, 3)), mk.Bidirectional(mk.LSTM(3), merge_mode="sum"), mk.Dense(2)])
    _copier(k_, m)
    assert np.allclose(k_.predict(SEQ, verbose=0), m.predict(SEQ, verbose=0), **TOL)
    k_.compile(optimizer=keras.optimizers.SGD(0.1), loss="mse")
    m.compile(optimizer=mk.SGD(0.1), loss="mse")
    k_.fit(SEQ, Y_SEQ, batch_size=2, epochs=2, shuffle=False, verbose=0)
    m.fit(SEQ, Y_SEQ, batch_size=2, epochs=2, shuffle=False, verbose=0)
    assert poids_egaux(k_, m)


def test_attention_et_bidirectionnel_avec_adam():
    def construire(L):
        e = L.Input(shape=(7, 3))
        s = L.layers.Bidirectional(L.layers.LSTM(4, return_sequences=True))(e)
        a = L.layers.Attention()([L.layers.Dense(8)(s), s, L.layers.Dense(8)(s)])
        return L.Model(e, L.layers.Dense(2)(L.layers.GlobalAveragePooling1D()(a)))
    keras.utils.set_random_seed(13)
    k_, m = construire(keras), construire(MK)
    _copier(k_, m)
    k_.compile(optimizer=keras.optimizers.Adam(0.01), loss="mse")
    m.compile(optimizer=mk.Adam(0.01), loss="mse")
    k_.fit(SEQ, Y_SEQ, batch_size=3, epochs=3, shuffle=False, verbose=0)
    m.fit(SEQ, Y_SEQ, batch_size=3, epochs=3, shuffle=False, verbose=0)
    assert poids_egaux(k_, m)


def test_entree_inutilisee():
    def construire(L):
        a, b = L.Input(shape=(4,)), L.Input(shape=(4,))
        return L.Model([a, b], L.layers.Dense(2)(L.layers.Dense(3)(a)))
    keras.utils.set_random_seed(14)
    k_, m = construire(keras), construire(MK)
    assert [type(l).__name__ for l in k_.layers] == [type(l).__name__ for l in m.layers]
    _copier(k_, m)
    xs = [X, RNG.normal(size=(24, 4))]
    assert np.allclose(k_.predict(xs, verbose=0), m.predict(xs, verbose=0), **TOL)


# ---------------------------------------------------------------- module 3 (LLM) : attention multi-têtes
TOK = RNG.integers(0, 11, size=(12, 6))
POS = np.tile(np.arange(6), (12, 1))


def _mini_gpt(L, causal=True, **kw_mha):
    """Un bloc de décodeur pré-normalisé, comme le mini-GPT de la leçon llm-08."""
    t, p = L.Input(shape=(6,), dtype="int32"), L.Input(shape=(6,), dtype="int32")
    x = L.layers.Add()([L.layers.Embedding(11, 8)(t), L.layers.Embedding(6, 8)(p)])
    h = L.layers.LayerNormalization()(x)
    x = L.layers.Add()([x, L.layers.MultiHeadAttention(**{"num_heads": 2, "key_dim": 4, **kw_mha})(h, h, use_causal_mask=causal)])
    h = L.layers.LayerNormalization()(x)
    x = L.layers.Add()([x, L.layers.Dense(8)(L.layers.Dense(16, activation="gelu")(h))])
    return L.Model([t, p], L.layers.Dense(11, activation="softmax")(L.layers.LayerNormalization()(x)))


@pytest.mark.parametrize("kw", [{}, dict(value_dim=3), dict(use_bias=False), dict(output_shape=5)])
def test_multi_head_attention_seule(kw):
    """Mêmes poids, mêmes sorties et mêmes scores d'attention, avec et sans masque causal, requête ≠ valeur ≠ clé."""
    q, v, k_ = RNG.normal(size=(3, 5, 6)), RNG.normal(size=(3, 7, 4)), RNG.normal(size=(3, 7, 2))
    ck = keras.layers.MultiHeadAttention(num_heads=2, key_dim=3, **kw)
    cm = mk.MultiHeadAttention(num_heads=2, key_dim=3, **kw)
    ck(q, v, key=k_)
    cm(q, v, key=k_)
    assert [w.shape for w in ck.get_weights()] == [w.shape for w in cm.weights]
    for nom, w in zip(cm.params, ck.get_weights()):
        cm.params[nom] = np.array(w, dtype=float)
    yk, sk = ck(q, v, key=k_, return_attention_scores=True)
    ym, sm = cm(q, v, key=k_, return_attention_scores=True)
    assert np.allclose(np.asarray(yk), ym, **TOL) and np.allclose(np.asarray(sk), sm, **TOL)
    q2 = RNG.normal(size=(3, 7, 6))                          # masque causal : requête et valeur de même longueur
    assert np.allclose(np.asarray(ck(q2, v, key=k_, use_causal_mask=True)), cm(q2, v, key=k_, use_causal_mask=True), **TOL)


def test_mini_gpt_sorties_et_causalite():
    keras.utils.set_random_seed(15)
    k_, m = _mini_gpt(keras), _mini_gpt(MK)
    assert [type(l).__name__ for l in k_.layers] == [type(l).__name__ for l in m.layers]
    assert [w.shape for w in k_.get_weights()] == [w.shape for w in m.get_weights()]
    _copier(k_, m)
    assert np.allclose(k_.predict([TOK, POS], verbose=0), m.predict([TOK, POS], verbose=0), **TOL)
    autre = TOK.copy()
    autre[:, -1] = (autre[:, -1] + 1) % 11                      # changer le dernier jeton ne change pas les positions précédentes
    assert np.allclose(m.predict([TOK, POS], verbose=0)[:, :-1], m.predict([autre, POS], verbose=0)[:, :-1], atol=1e-12)


def test_mini_gpt_entrainement():
    """Perte par position (sparse_categorical_crossentropy sur (lot, T, V)), exactitude et poids après entraînement.
    SGD : avec Adam, TensorFlow traite le gradient des plongements comme des IndexedSlices (voir test_embedding_bidirectionnel_attention)."""
    keras.utils.set_random_seed(16)
    k_, m = _mini_gpt(keras), _mini_gpt(MK)
    _copier(k_, m)
    Ysuiv = np.roll(TOK, -1, axis=1)
    k_.compile(optimizer=keras.optimizers.SGD(0.2), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    m.compile(optimizer=mk.SGD(0.2), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    hk = k_.fit([TOK, POS], Ysuiv, batch_size=4, epochs=3, shuffle=False, verbose=0)
    hm = m.fit([TOK, POS], Ysuiv, batch_size=4, epochs=3, shuffle=False, verbose=0)
    assert list(hk.history) == list(hm.history) == ["accuracy", "loss"]
    for cle in hk.history:
        assert np.allclose(hk.history[cle], hm.history[cle], **TOL)
    assert poids_egaux(k_, m)
    ek = k_.evaluate([TOK, POS], Ysuiv, verbose=0, return_dict=True)
    em = m.evaluate([TOK, POS], Ysuiv, verbose=0, return_dict=True)
    assert list(ek) == list(em) and np.allclose(list(ek.values()), list(em.values()), **TOL)


def test_ordre_de_l_historique():
    """Keras 3 range les clés des journaux par ordre alphabétique, celles de validation ensuite."""
    def construire(L):
        return L.Sequential([L.Input(shape=(4,)), L.layers.Dense(1, activation="sigmoid")])
    k_, m = construire(keras), construire(MK)
    _copier(k_, m)
    yb = (X[:, 0] > 0).astype(float)
    for mod, opt in ((k_, keras.optimizers.SGD(0.1)), (m, mk.SGD(0.1))):
        mod.compile(optimizer=opt, loss="binary_crossentropy", metrics=["mse", "accuracy"])
    hk = k_.fit(X, yb, validation_data=(X[:6], yb[:6]), epochs=1, verbose=0)
    hm = m.fit(X, yb, validation_data=(X[:6], yb[:6]), epochs=1, verbose=0)
    assert list(hk.history) == list(hm.history) == ["accuracy", "loss", "mse", "val_accuracy", "val_loss", "val_mse"]
