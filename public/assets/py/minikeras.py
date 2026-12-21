"""Un petit Keras écrit en NumPy, pour le navigateur (TensorFlow n'existe pas dans Pyodide).

Il reprend l'API de Keras 3 pour les usages du cours : Sequential, Input, Dense, Dropout, Flatten, Conv2D,
MaxPooling2D, AveragePooling2D, GlobalAveragePooling2D, GlobalMaxPooling2D, UpSampling2D, Activation, Add, Concatenate,
BatchNormalization, LayerNormalization, RandomFlip, GaussianNoise, Embedding, SimpleRNN, LSTM, GRU, Bidirectional,
GlobalAveragePooling1D, GlobalMaxPooling1D, Attention, MultiHeadAttention, l'API fonctionnelle (keras.Model), compile, fit, evaluate, predict,
summary, EarlyStopping, LearningRateScheduler, ReduceLROnPlateau, SGD, Adam, AdamW, RMSprop (avec weight_decay,
clipnorm, clipvalue, global_clipnorm et des planifications du taux d'apprentissage), initialiseurs, régularisation L2.
Comme Keras, fit rapporte la moyenne des pertes et métriques des lots, calculées en mode entraînement.
Le harnais l'installe sous les noms « keras » et « tensorflow » quand le vrai TensorFlow est absent ;
la CI vérifie aussi chaque solution avec le vrai TensorFlow, pour que le code appris soit du vrai Keras.
"""
import math
import re
import sys
import types

import numpy as np

_rng = np.random.default_rng()


def set_random_seed(seed):
    global _rng
    _rng = np.random.default_rng(seed)
    np.random.seed(seed)


# ---------------------------------------------------------------- activations
_ACTIVATIONS = ("linear", "relu", "sigmoid", "softmax", "tanh", "gelu", "silu", "swish", "leaky_relu", "elu")
def _erf(x):
    """erf vectorisée (Numerical Recipes, erfcc : erreur relative < 1,2e-7, sous la précision float32 de Keras).
    np.vectorize(math.erf) donnait la même chose, mais une boucle Python par valeur : trop lent pour un transformeur."""
    a = np.abs(x)
    t = 1 / (1 + 0.5 * a)
    c = t * np.exp(-a * a - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (
        0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))))
    return np.where(x >= 0, 1 - c, c - 1)


def _act(name):
    if name is None or callable(name):
        return name or "linear"
    if name not in _ACTIVATIONS:
        raise ValueError(f"Could not interpret activation function identifier: {name}")
    return "silu" if name == "swish" else name


def _forward_act(name, z):
    if name == "relu":
        return np.maximum(0, z)
    if name == "sigmoid":
        return 1 / (1 + np.exp(-np.clip(z, -60, 60)))
    if name == "tanh":
        return np.tanh(z)
    if name == "softmax":
        e = np.exp(z - z.max(axis=-1, keepdims=True))
        return e / e.sum(axis=-1, keepdims=True)
    if name == "gelu":  # forme exacte, comme keras.activations.gelu(approximate=False)
        return 0.5 * z * (1 + _erf(z / np.sqrt(2)))
    if name == "silu":
        return z / (1 + np.exp(-np.clip(z, -60, 60)))
    if name == "leaky_relu":  # pente négative 0,2 par défaut dans Keras 3
        return np.where(z > 0, z, 0.2 * z)
    if name == "elu":
        return np.where(z > 0, z, np.expm1(np.minimum(z, 0)))
    return z


def _backward_act(name, z, a, da):
    if name == "relu":
        return da * (z > 0)
    if name == "sigmoid":
        return da * a * (1 - a)
    if name == "tanh":
        return da * (1 - a ** 2)
    if name == "softmax":
        return a * (da - np.sum(da * a, axis=-1, keepdims=True))
    if name == "gelu":
        # Φ(z) = a / z se lit dans la sortie déjà calculée (évite un second erf) ; près de 0, on le recalcule
        petit = np.abs(z) < 1e-3
        phi = a / np.where(petit, 1, z)
        phi[petit] = 0.5 * (1 + _erf(z[petit] / np.sqrt(2)))
        return da * (phi + z * np.exp(-z ** 2 / 2) / np.sqrt(2 * np.pi))
    if name == "silu":
        s = 1 / (1 + np.exp(-np.clip(z, -60, 60)))
        return da * (s + z * s * (1 - s))
    if name == "leaky_relu":
        return da * np.where(z > 0, 1.0, 0.2)
    if name == "elu":
        return da * np.where(z > 0, 1.0, np.exp(np.minimum(z, 0)))
    return da


# ---------------------------------------------------------------- initialiseurs (comme keras.initializers)
class _Init:
    def __init__(self, nom, **kw):
        self.nom, self.kw = nom, kw

    def __call__(self, forme, fan_in, fan_out):
        nom, kw = self.nom, self.kw
        if nom == "zeros":
            return np.zeros(forme)
        if nom == "ones":
            return np.ones(forme)
        if nom == "random_normal":
            return _rng.normal(kw.get("mean", 0.0), kw.get("stddev", 0.05), forme)
        if nom == "random_uniform":
            return _rng.uniform(kw.get("minval", -0.05), kw.get("maxval", 0.05), forme)
        if nom == "orthogonal":  # comme keras.initializers.Orthogonal : Q de la décomposition QR d'une matrice gaussienne
            lignes, colonnes = int(np.prod(forme[:-1])), forme[-1]
            a = _rng.normal(size=(max(lignes, colonnes), min(lignes, colonnes)))
            q, r = np.linalg.qr(a)
            q = q * np.sign(np.diag(r))
            return (q.T if lignes < colonnes else q).reshape(forme) * kw.get("gain", 1.0)
        echelle, mode, loi = {"glorot_uniform": (1, "avg", "u"), "glorot_normal": (1, "avg", "n"), "he_uniform": (2, "in", "u"),
                              "he_normal": (2, "in", "n"), "lecun_uniform": (1, "in", "u"), "lecun_normal": (1, "in", "n")}[nom]
        n = fan_in if mode == "in" else (fan_in + fan_out) / 2
        if loi == "u":
            limite = np.sqrt(3 * echelle / n)
            return _rng.uniform(-limite, limite, forme)
        sigma = np.sqrt(echelle / n) / 0.87962566103423978  # loi normale tronquée à 2 écarts-types, comme Keras
        x = _rng.normal(0, sigma, forme)
        hors = np.abs(x) > 2 * sigma
        while hors.any():
            x[hors] = _rng.normal(0, sigma, hors.sum())
            hors = np.abs(x) > 2 * sigma
        return x


_NOMS_INIT = ("zeros", "ones", "orthogonal", "uniform", "random_normal", "random_uniform", "glorot_uniform", "glorot_normal", "he_uniform", "he_normal", "lecun_uniform", "lecun_normal")


def _initialiseur(i):
    if isinstance(i, _Init):
        return i
    if i not in _NOMS_INIT:
        raise ValueError(f"Could not interpret initializer identifier: {i}")
    return _Init("random_uniform" if i == "uniform" else i)


def _classe_init(nom):
    positionnels = {"random_normal": ("mean", "stddev"), "random_uniform": ("minval", "maxval")}.get(nom, ())

    def fabrique(*args, seed=None, **kw):
        kw.update(zip(positionnels, args))
        return _Init(nom, **kw)
    return fabrique


initializers = types.SimpleNamespace(
    Zeros=_classe_init("zeros"), Ones=_classe_init("ones"), RandomNormal=_classe_init("random_normal"), RandomUniform=_classe_init("random_uniform"),
    GlorotUniform=_classe_init("glorot_uniform"), GlorotNormal=_classe_init("glorot_normal"), HeUniform=_classe_init("he_uniform"),
    HeNormal=_classe_init("he_normal"), LecunUniform=_classe_init("lecun_uniform"), LecunNormal=_classe_init("lecun_normal"),
    Orthogonal=_classe_init("orthogonal"))


# ---------------------------------------------------------------- régularisation
class _L2:
    def __init__(self, l2=0.01):
        self.l2 = l2

    def penalite(self, w):
        return self.l2 * float(np.sum(w ** 2))

    def gradient(self, w):
        return 2 * self.l2 * w


regularizers = types.SimpleNamespace(l2=lambda l2=0.01: _L2(l2), L2=lambda l2=0.01: _L2(l2))


# ---------------------------------------------------------------- couches
class Layer:
    _compteur = {}

    def __init__(self, name=None):
        base = getattr(type(self), "_nom_keras", None) or re.sub(r"(?<!^)(?=[A-Z])", "_", type(self).__name__).lower().replace("2_d", "2d").replace("1_d", "1d")
        n = Layer._compteur.get(base, 0)
        Layer._compteur[base] = n + 1
        self.name = name or (base if n == 0 else f"{base}_{n}")
        self.params = {}
        self.non_entrainables = set()  # noms des poids qui ne s'apprennent pas par gradient (statistiques de BatchNorm)
        self.built = False
        self.output_shape = None

    def __call__(self, x, training=False):
        symbolique = isinstance(x, KerasTensor) or (isinstance(x, (list, tuple)) and x and all(isinstance(t, KerasTensor) for t in x))
        if symbolique:  # API fonctionnelle : on construit le graphe, sans calcul
            if getattr(self, "_appelee", False):
                raise NotImplementedError("minikeras : une couche ne peut être appelée qu'une fois dans un modèle fonctionnel (couches partagées non gérées)")
            self._appelee = True
            parents = list(x) if isinstance(x, (list, tuple)) else [x]
            formes = [t.shape for t in parents]
            if not self.built:
                self.build(formes if isinstance(x, (list, tuple)) else formes[0])
            return KerasTensor(self.output_shape, _Noeud(self, parents))
        if isinstance(x, (list, tuple)):
            x = [np.asarray(t, dtype=float) for t in x]
            if not self.built:
                self.build([(None,) + t.shape[1:] for t in x])
            return self.forward(x, training)
        x = np.asarray(x, dtype=float)
        if not self.built:
            self.build((None,) + x.shape[1:])
        return self.forward(x, training)

    @property
    def weights(self):
        return list(self.params.values())

    def count_trainable(self):
        return int(sum(p.size for k, p in self.params.items() if k not in self.non_entrainables))

    def build(self, input_shape):
        self.built = True
        self.output_shape = self.compute_output_shape(input_shape)

    def compute_output_shape(self, input_shape):
        return input_shape

    def count_params(self):
        return int(sum(p.size for p in self.params.values()))

    def get_weights(self):
        return [p.copy() for p in self.params.values()]

    def set_weights(self, weights):
        for k, w in zip(self.params, weights):
            self.params[k] = np.array(w, dtype=float)

    def penalite(self):
        return 0.0


class _Noeud:
    """Un appel de couche dans le graphe d'un modèle fonctionnel."""
    _compte = 0

    def __init__(self, couche, parents):
        self.couche, self.parents = couche, parents
        _Noeud._compte += 1
        self.ordre = _Noeud._compte


class KerasTensor:
    """Tenseur symbolique : une forme et le nœud qui le produit (comme keras.KerasTensor)."""

    def __init__(self, shape, noeud):
        self.shape, self.noeud = tuple(shape), noeud

    def __repr__(self):
        return f"<KerasTensor shape={self.shape}, name={self.noeud.couche.name}>"


class InputLayer(Layer):
    def __init__(self, shape=None, name=None, **_):
        super().__init__(name)
        self.shape = tuple(shape)
        self.built, self.output_shape = True, (None,) + self.shape

    def forward(self, x, training=False):
        return x

    def backward(self, da):
        return da, {}


def Input(shape=None, name=None, **_):
    couche = InputLayer(shape, name=name)
    return KerasTensor((None,) + tuple(shape), _Noeud(couche, []))


class Dense(Layer):
    def __init__(self, units, activation=None, use_bias=True, kernel_initializer="glorot_uniform", bias_initializer="zeros",
                 kernel_regularizer=None, name=None, input_shape=None, **_):
        super().__init__(name)
        self.units = int(units)
        self.activation = _act(activation)
        self.use_bias = use_bias
        self.k_init, self.b_init = _initialiseur(kernel_initializer), _initialiseur(bias_initializer)
        self.reg = kernel_regularizer
        self.input_shape = input_shape

    def build(self, input_shape):
        n_in = input_shape[-1]
        self.params = {"kernel": self.k_init((n_in, self.units), n_in, self.units)}
        if self.use_bias:
            self.params["bias"] = self.b_init((self.units,), n_in, self.units)
        super().build(input_shape)

    def compute_output_shape(self, input_shape):
        return tuple(input_shape[:-1]) + (self.units,)

    def forward(self, x, training=False):
        self.x = x
        self.z = x @ self.params["kernel"] + (self.params["bias"] if self.use_bias else 0)
        self.a = _forward_act(self.activation, self.z)
        return self.a

    def backward(self, da):
        dz = _backward_act(self.activation, self.z, self.a, da)
        x2 = self.x.reshape(-1, self.x.shape[-1])
        dz2 = dz.reshape(-1, dz.shape[-1])
        g = {"kernel": x2.T @ dz2}
        if self.use_bias:
            g["bias"] = dz2.sum(axis=0)
        if self.reg is not None:
            g["kernel"] = g["kernel"] + self.reg.gradient(self.params["kernel"])
        return dz @ self.params["kernel"].T, g

    def penalite(self):
        return self.reg.penalite(self.params["kernel"]) if self.reg is not None else 0.0


class Dropout(Layer):
    def __init__(self, rate, name=None, **_):
        super().__init__(name)
        self.rate = float(rate)

    def forward(self, x, training=False):
        if not training or self.rate == 0:
            self.masque = None
            return x
        self.masque = (_rng.random(x.shape) >= self.rate) / (1 - self.rate)
        return x * self.masque

    def backward(self, da):
        return (da if self.masque is None else da * self.masque), {}


class Activation(Layer):
    def __init__(self, activation, name=None, **_):
        super().__init__(name)
        self.activation = _act(activation)

    def forward(self, x, training=False):
        self.z, self.a = x, _forward_act(self.activation, x)
        return self.a

    def backward(self, da):
        return _backward_act(self.activation, self.z, self.a, da), {}


class Flatten(Layer):
    def compute_output_shape(self, input_shape):
        return (input_shape[0], int(np.prod(input_shape[1:])))

    def forward(self, x, training=False):
        self.forme = x.shape
        return x.reshape(x.shape[0], -1)

    def backward(self, da):
        return da.reshape(self.forme), {}


def _paire(v):
    return (v, v) if isinstance(v, int) else tuple(v)


def _remplissage(n, k, st, padding):
    """Taille de sortie et remplissage (avant, après) d'un axe, avec les conventions de TensorFlow."""
    if padding == "valid":
        return (n - k) // st + 1, (0, 0)
    if padding != "same":
        raise ValueError(f"The `padding` argument must be one of 'valid', 'same'. Received: {padding}")
    sortie = -(-n // st)
    total = max((sortie - 1) * st + k - n, 0)
    return sortie, (total // 2, total - total // 2)


class Conv2D(Layer):
    """Convolution 2D, données (lot, hauteur, largeur, canaux), pas (strides) et remplissage « valid » ou « same »."""

    def __init__(self, filters, kernel_size, strides=(1, 1), padding="valid", activation=None, use_bias=True, kernel_initializer="glorot_uniform",
                 bias_initializer="zeros", kernel_regularizer=None, name=None, input_shape=None, **_):
        super().__init__(name)
        self.filters = int(filters)
        self.k, self.st = _paire(kernel_size), _paire(strides)
        self.activation, self.padding, self.use_bias = _act(activation), padding, use_bias
        self.k_init, self.b_init = _initialiseur(kernel_initializer), _initialiseur(bias_initializer)
        self.reg = kernel_regularizer
        self.input_shape = input_shape

    def build(self, input_shape):
        c = input_shape[-1]
        kh, kw = self.k
        fan_in, fan_out = kh * kw * c, kh * kw * self.filters
        self.params = {"kernel": self.k_init((kh, kw, c, self.filters), fan_in, fan_out)}
        if self.use_bias:
            self.params["bias"] = self.b_init((self.filters,), fan_in, fan_out)
        super().build(input_shape)

    def compute_output_shape(self, input_shape):
        n, h, w, _ = input_shape
        return (n, _remplissage(h, self.k[0], self.st[0], self.padding)[0], _remplissage(w, self.k[1], self.st[1], self.padding)[0], self.filters)

    def forward(self, x, training=False):
        (kh, kw), (sh, sw) = self.k, self.st
        oh, ph = _remplissage(x.shape[1], kh, sh, self.padding)
        ow, pw = _remplissage(x.shape[2], kw, sw, self.padding)
        self.forme, self.pads = x.shape, (ph, pw)
        xp = np.pad(x, ((0, 0), ph, pw, (0, 0)))
        self.xp_shape = xp.shape
        n, c = x.shape[0], x.shape[3]
        # im2col : chaque fenêtre devient une ligne
        fen = np.lib.stride_tricks.sliding_window_view(xp, (kh, kw), axis=(1, 2))[:, ::sh, ::sw][:, :oh, :ow]  # n, oh, ow, c, kh, kw
        self.cols = fen.transpose(0, 1, 2, 4, 5, 3).reshape(n * oh * ow, kh * kw * c)
        self.z = (self.cols @ self.params["kernel"].reshape(-1, self.filters) + (self.params["bias"] if self.use_bias else 0)).reshape(n, oh, ow, self.filters)
        self.a = _forward_act(self.activation, self.z)
        return self.a

    def backward(self, da):
        (kh, kw), (sh, sw) = self.k, self.st
        n, hp, wp, c = self.xp_shape
        _, oh, ow, _ = da.shape
        dz = _backward_act(self.activation, self.z, self.a, da)
        dz2 = dz.reshape(-1, self.filters)
        g = {"kernel": (self.cols.T @ dz2).reshape(self.params["kernel"].shape)}
        if self.use_bias:
            g["bias"] = dz2.sum(axis=0)
        if self.reg is not None:
            g["kernel"] = g["kernel"] + self.reg.gradient(self.params["kernel"])
        dcols = (dz2 @ self.params["kernel"].reshape(-1, self.filters).T).reshape(n, oh, ow, kh, kw, c)
        dxp = np.zeros(self.xp_shape)
        for i in range(kh):
            for j in range(kw):
                dxp[:, i:i + sh * (oh - 1) + 1:sh, j:j + sw * (ow - 1) + 1:sw, :] += dcols[:, :, :, i, j, :]
        (h0, _), (w0, _) = self.pads
        return dxp[:, h0:h0 + self.forme[1], w0:w0 + self.forme[2], :], g

    def penalite(self):
        return self.reg.penalite(self.params["kernel"]) if self.reg is not None else 0.0


class _Pooling2D(Layer):
    def __init__(self, pool_size=(2, 2), strides=None, padding="valid", name=None, **_):
        super().__init__(name)
        self.p = _paire(pool_size)
        self.st = _paire(strides) if strides is not None else self.p
        self.padding = padding

    def compute_output_shape(self, input_shape):
        n, h, w, c = input_shape
        return (n, _remplissage(h, self.p[0], self.st[0], self.padding)[0], _remplissage(w, self.p[1], self.st[1], self.padding)[0], c)

    def _fenetres(self, x, remplir):
        (ph, pw), (sh, sw) = self.p, self.st
        oh, rh = _remplissage(x.shape[1], ph, sh, self.padding)
        ow, rw = _remplissage(x.shape[2], pw, sw, self.padding)
        self.forme, self.pads, self.o = x.shape, (rh, rw), (oh, ow)
        xp = np.pad(x, ((0, 0), rh, rw, (0, 0)), constant_values=remplir)
        return [((i, j), xp[:, i:i + sh * (oh - 1) + 1:sh, j:j + sw * (ow - 1) + 1:sw, :]) for i in range(ph) for j in range(pw)], xp.shape

    def _recadrer(self, dxp):
        (h0, _), (w0, _) = self.pads
        return dxp[:, h0:h0 + self.forme[1], w0:w0 + self.forme[2], :]

    def _ajouter(self, dxp, i, j, valeur):
        (sh, sw), (oh, ow) = self.st, self.o
        dxp[:, i:i + sh * (oh - 1) + 1:sh, j:j + sw * (ow - 1) + 1:sw, :] += valeur


class MaxPooling2D(_Pooling2D):
    def forward(self, x, training=False):
        fen, self.xp_shape = self._fenetres(x, -np.inf)
        out = np.max([f for _, f in fen], axis=0)
        self.choix, deja = [], np.zeros(out.shape, dtype=bool)
        for (i, j), f in fen:  # le gradient va au premier maximum rencontré
            m = (f == out) & ~deja
            deja |= m
            self.choix.append(((i, j), m))
        return out

    def backward(self, da):
        dxp = np.zeros(self.xp_shape)
        for (i, j), m in self.choix:
            self._ajouter(dxp, i, j, m * da)
        return self._recadrer(dxp), {}


class AveragePooling2D(_Pooling2D):
    """Moyenne des fenêtres ; en « same », les cases de remplissage ne sont pas comptées (comme TensorFlow)."""

    def forward(self, x, training=False):
        fen, self.xp_shape = self._fenetres(x, 0.0)
        un, _ = self._fenetres(np.ones(x.shape[:3] + (1,)), 0.0)
        self.compte = np.sum([f for _, f in un], axis=0)
        self.offsets = [ij for ij, _ in fen]
        return np.sum([f for _, f in fen], axis=0) / self.compte

    def backward(self, da):
        dxp = np.zeros(self.xp_shape)
        for i, j in self.offsets:
            self._ajouter(dxp, i, j, da / self.compte)
        return self._recadrer(dxp), {}


class GlobalAveragePooling2D(Layer):
    def __init__(self, keepdims=False, name=None, **_):
        super().__init__(name)
        self.keepdims = keepdims

    def compute_output_shape(self, input_shape):
        return (input_shape[0], 1, 1, input_shape[3]) if self.keepdims else (input_shape[0], input_shape[3])

    def forward(self, x, training=False):
        self.forme = x.shape
        return x.mean(axis=(1, 2), keepdims=self.keepdims)

    def backward(self, da):
        n, h, w, c = self.forme
        return np.broadcast_to(da.reshape(n, 1, 1, c) / (h * w), self.forme).copy(), {}


class GlobalMaxPooling2D(GlobalAveragePooling2D):
    def forward(self, x, training=False):
        self.forme = x.shape
        out = x.max(axis=(1, 2), keepdims=True)
        m = x == out
        self.masque = self._premier(m)  # le gradient va au premier maximum, comme pour MaxPooling2D
        return out if self.keepdims else out.reshape(x.shape[0], x.shape[3])

    @staticmethod
    def _premier(m):
        n, h, w, c = m.shape
        plat = m.reshape(n, h * w, c)
        premier = np.zeros_like(plat)
        idx = plat.argmax(axis=1)
        np.put_along_axis(premier, idx[:, None, :], True, axis=1)
        return premier.reshape(m.shape)

    def backward(self, da):
        n, h, w, c = self.forme
        return self.masque * da.reshape(n, 1, 1, c), {}


class UpSampling2D(Layer):
    """Agrandit chaque image en répétant les pixels (interpolation « nearest »)."""

    def __init__(self, size=(2, 2), interpolation="nearest", name=None, **_):
        super().__init__(name)
        if interpolation != "nearest":
            raise ValueError("minikeras : UpSampling2D ne gère que interpolation=\"nearest\"")
        self.size = _paire(size)

    def compute_output_shape(self, input_shape):
        n, h, w, c = input_shape
        return (n, None if h is None else h * self.size[0], None if w is None else w * self.size[1], c)

    def forward(self, x, training=False):
        return x.repeat(self.size[0], axis=1).repeat(self.size[1], axis=2)

    def backward(self, da):
        (a, b), (n, h, w, c) = self.size, da.shape
        return da.reshape(n, h // a, a, w // b, b, c).sum(axis=(2, 4)), {}


class Add(Layer):
    _multi_entrees = True
    def compute_output_shape(self, input_shape):
        if any(tuple(f[1:]) != tuple(input_shape[0][1:]) for f in input_shape):
            raise ValueError(f"Inputs have incompatible shapes. Received shapes {' and '.join(str(tuple(f)) for f in input_shape)}")
        return input_shape[0]

    def forward(self, x, training=False):
        self.n = len(x)
        return np.sum(x, axis=0)

    def backward(self, da):
        return [da] * self.n, {}


class Concatenate(Layer):
    _multi_entrees = True
    def __init__(self, axis=-1, name=None, **_):
        super().__init__(name)
        self.axis = axis

    def compute_output_shape(self, input_shape):
        forme = list(input_shape[0])
        axe = self.axis % len(forme)
        if any(len(f) != len(forme) or any(a != b for i, (a, b) in enumerate(zip(f, forme)) if i not in (0, axe)) for f in input_shape):
            raise ValueError(f"A `Concatenate` layer requires inputs with matching shapes except for the concatenation axis. Received: input_shape={list(input_shape)}")
        forme[axe] = sum(f[axe] for f in input_shape)
        return tuple(forme)

    def forward(self, x, training=False):
        self.tailles = [t.shape[self.axis] for t in x]
        return np.concatenate(x, axis=self.axis)

    def backward(self, da):
        return np.split(da, np.cumsum(self.tailles)[:-1], axis=self.axis), {}


class BatchNormalization(Layer):
    """Normalisation par lot sur le dernier axe : statistiques du lot en entraînement, moyennes mobiles en inférence."""

    def __init__(self, axis=-1, momentum=0.99, epsilon=0.001, center=True, scale=True, name=None, **_):
        super().__init__(name)
        if axis != -1:
            raise ValueError("minikeras : BatchNormalization ne gère que axis=-1")
        self.momentum, self.epsilon, self.center, self.scale = momentum, epsilon, center, scale

    def build(self, input_shape):
        c = input_shape[-1]
        self.params = {}
        if self.scale:
            self.params["gamma"] = np.ones(c)
        if self.center:
            self.params["beta"] = np.zeros(c)
        self.params["moving_mean"], self.params["moving_variance"] = np.zeros(c), np.ones(c)
        self.non_entrainables = {"moving_mean", "moving_variance"}
        super().build(input_shape)

    def forward(self, x, training=False):
        axes = tuple(range(x.ndim - 1))
        if training:
            moy, var = x.mean(axis=axes), x.var(axis=axes)
            m = self.momentum
            self.params["moving_mean"] = self.params["moving_mean"] * m + moy * (1 - m)
            self.params["moving_variance"] = self.params["moving_variance"] * m + var * (1 - m)
        else:
            moy, var = self.params["moving_mean"], self.params["moving_variance"]
        self.entrainement, self.inv = training, 1 / np.sqrt(var + self.epsilon)
        self.xh = (x - moy) * self.inv
        return self.xh * self.params.get("gamma", 1.0) + self.params.get("beta", 0.0)

    def backward(self, da):
        axes = tuple(range(da.ndim - 1))
        g = {}
        if self.scale:
            g["gamma"] = (da * self.xh).sum(axis=axes)
        if self.center:
            g["beta"] = da.sum(axis=axes)
        dxh = da * self.params.get("gamma", 1.0)
        if not self.entrainement:
            return dxh * self.inv, g
        m = int(np.prod([da.shape[a] for a in axes]))
        dx = self.inv / m * (m * dxh - dxh.sum(axis=axes) - self.xh * (dxh * self.xh).sum(axis=axes))
        return dx, g


class LayerNormalization(Layer):
    """Normalisation de chaque exemple sur son dernier axe (même calcul en entraînement et en inférence)."""

    def __init__(self, axis=-1, epsilon=0.001, center=True, scale=True, name=None, **_):
        super().__init__(name)
        if axis != -1:
            raise ValueError("minikeras : LayerNormalization ne gère que axis=-1")
        self.epsilon, self.center, self.scale = epsilon, center, scale

    def build(self, input_shape):
        c = input_shape[-1]
        self.params = {}
        if self.scale:
            self.params["gamma"] = np.ones(c)
        if self.center:
            self.params["beta"] = np.zeros(c)
        super().build(input_shape)

    def forward(self, x, training=False):
        moy, var = x.mean(axis=-1, keepdims=True), x.var(axis=-1, keepdims=True)
        self.inv = 1 / np.sqrt(var + self.epsilon)
        self.xh = (x - moy) * self.inv
        return self.xh * self.params.get("gamma", 1.0) + self.params.get("beta", 0.0)

    def backward(self, da):
        axes = tuple(range(da.ndim - 1))
        g = {}
        if self.scale:
            g["gamma"] = (da * self.xh).sum(axis=axes)
        if self.center:
            g["beta"] = da.sum(axis=axes)
        dxh = da * self.params.get("gamma", 1.0)
        n = da.shape[-1]
        dx = self.inv / n * (n * dxh - dxh.sum(axis=-1, keepdims=True) - self.xh * (dxh * self.xh).sum(axis=-1, keepdims=True))
        return dx, g


class RandomFlip(Layer):
    """Augmentation : retourne chaque image avec une probabilité ½, en entraînement seulement."""

    def __init__(self, mode="horizontal_and_vertical", seed=None, name=None, **_):
        super().__init__(name)
        if mode not in ("horizontal", "vertical", "horizontal_and_vertical"):
            raise ValueError(f"RandomFlip layer {self.name} received an unknown mode argument {mode}")
        self.mode = mode

    def forward(self, x, training=False):
        self.h = self.v = None
        if not training:
            return x
        x = x.copy()
        if "horizontal" in self.mode:
            self.h = _rng.random(len(x)) < 0.5
            x[self.h] = x[self.h][:, :, ::-1]
        if "vertical" in self.mode:
            self.v = _rng.random(len(x)) < 0.5
            x[self.v] = x[self.v][:, ::-1]
        return x

    def backward(self, da):
        da = da.copy()
        if self.v is not None:
            da[self.v] = da[self.v][:, ::-1]
        if self.h is not None:
            da[self.h] = da[self.h][:, :, ::-1]
        return da, {}


class GaussianNoise(Layer):
    """Ajoute un bruit gaussien d'écart-type stddev, en entraînement seulement."""

    def __init__(self, stddev, seed=None, name=None, **_):
        super().__init__(name)
        self.stddev = float(stddev)

    def forward(self, x, training=False):
        return x + _rng.normal(0, self.stddev, x.shape) if training else x

    def backward(self, da):
        return da, {}


class Embedding(Layer):
    """Table de plongements : chaque entier de l'entrée devient la ligne correspondante de la matrice (input_dim, output_dim)."""

    def __init__(self, input_dim, output_dim, embeddings_initializer="uniform", mask_zero=False, name=None, **_):
        super().__init__(name)
        if mask_zero:
            raise NotImplementedError("minikeras : mask_zero n'est pas géré ; complète les séquences par 0 et laisse le modèle l'apprendre")
        self.input_dim, self.output_dim = int(input_dim), int(output_dim)
        self.e_init = _initialiseur(embeddings_initializer)

    def build(self, input_shape):
        self.params = {"embeddings": self.e_init((self.input_dim, self.output_dim), self.input_dim, self.output_dim)}
        super().build(input_shape)

    def compute_output_shape(self, input_shape):
        return tuple(input_shape) + (self.output_dim,)

    def forward(self, x, training=False):
        self.idx = np.asarray(x).astype(int)
        if self.idx.size and (self.idx.min() < 0 or self.idx.max() >= self.input_dim):
            raise IndexError(f"indices hors de [0, {self.input_dim}) dans l'entrée de {self.name}")
        return self.params["embeddings"][self.idx]

    def backward(self, da):
        g = np.zeros_like(self.params["embeddings"])
        np.add.at(g, self.idx.reshape(-1), da.reshape(-1, self.output_dim))
        return np.zeros(self.idx.shape), {"embeddings": g}


class _Recurrente(Layer):
    """Base des couches récurrentes : entrée (lot, temps, variables), état initial nul, rétropropagation dans le temps."""
    _portes = 1

    def __init__(self, units, activation="tanh", recurrent_activation="sigmoid", use_bias=True, kernel_initializer="glorot_uniform",
                 recurrent_initializer="orthogonal", bias_initializer="zeros", return_sequences=False, go_backwards=False,
                 dropout=0.0, recurrent_dropout=0.0, name=None, **kw):
        super().__init__(name)
        if dropout or recurrent_dropout:
            raise NotImplementedError("minikeras : dropout et recurrent_dropout ne sont pas gérés dans les couches récurrentes (utilise une couche Dropout)")
        self.config = dict(units=units, activation=activation, recurrent_activation=recurrent_activation, use_bias=use_bias,
                           kernel_initializer=kernel_initializer, recurrent_initializer=recurrent_initializer,
                           bias_initializer=bias_initializer, return_sequences=return_sequences, go_backwards=go_backwards, **kw)
        self.units, self.activation, self.rec_act = int(units), _act(activation), _act(recurrent_activation)
        self.use_bias, self.return_sequences, self.go_backwards = use_bias, return_sequences, go_backwards
        self.k_init, self.r_init, self.b_init = _initialiseur(kernel_initializer), _initialiseur(recurrent_initializer), _initialiseur(bias_initializer)

    def copie(self, **changements):
        return type(self)(**{**self.config, **changements})

    def build(self, input_shape):
        if len(input_shape) != 3:
            raise ValueError(f'Input 0 of layer "{self.name}" is incompatible with the layer: expected ndim=3, found ndim={len(input_shape)}. Full shape received: {tuple(input_shape)}')
        d, u, g = input_shape[-1], self.units, self._portes
        self.params = {"kernel": self.k_init((d, g * u), d, g * u), "recurrent_kernel": self.r_init((u, g * u), u, g * u)}
        if self.use_bias:
            self.params["bias"] = self._biais()
        super().build(input_shape)

    def _biais(self):
        return self.b_init((self._portes * self.units,), self.units, self.units)

    def compute_output_shape(self, input_shape):
        return (input_shape[0], input_shape[1], self.units) if self.return_sequences else (input_shape[0], self.units)

    def forward(self, x, training=False):
        x = x[:, ::-1] if self.go_backwards else x
        self.x = x
        n, T, _ = x.shape
        h = np.zeros((n, self.units))
        self.caches, sorties = [], []
        for t in range(T):
            h, cache = self._pas(x[:, t], h)
            self.caches.append(cache)
            sorties.append(h)
        return np.stack(sorties, axis=1) if self.return_sequences else h

    def backward(self, da):
        n, T, _ = self.x.shape
        grads = {k: np.zeros_like(v) for k, v in self.params.items()}
        dx = np.zeros_like(self.x)
        etat = self._etat_nul(n)
        for t in reversed(range(T)):
            dh = da[:, t] if self.return_sequences else (da if t == T - 1 else 0)
            dx[:, t], etat = self._pas_arriere(self.x[:, t], self.caches[t], dh, etat, grads)
        return (dx[:, ::-1] if self.go_backwards else dx), grads

    def _etat_nul(self, n):
        return np.zeros((n, self.units))


class SimpleRNN(_Recurrente):
    _nom_keras = "simple_rnn"

    def _pas(self, x, h_prec):
        z = x @ self.params["kernel"] + h_prec @ self.params["recurrent_kernel"] + (self.params["bias"] if self.use_bias else 0)
        h = _forward_act(self.activation, z)
        return h, (h_prec, z, h)

    def _pas_arriere(self, x, cache, dh, dh_suivant, grads):
        h_prec, z, h = cache
        dz = _backward_act(self.activation, z, h, dh + dh_suivant)
        grads["kernel"] += x.T @ dz
        grads["recurrent_kernel"] += h_prec.T @ dz
        if self.use_bias:
            grads["bias"] += dz.sum(axis=0)
        return dz @ self.params["kernel"].T, dz @ self.params["recurrent_kernel"].T


class LSTM(_Recurrente):
    """Portes dans l'ordre de Keras : entrée i, oubli f, candidat c, sortie o."""
    _nom_keras, _portes = "lstm", 4

    def __init__(self, units, unit_forget_bias=True, **kw):
        super().__init__(units, unit_forget_bias=unit_forget_bias, **kw)
        self.unit_forget_bias = unit_forget_bias

    def _biais(self):
        b = self.b_init((4 * self.units,), self.units, self.units)
        if self.unit_forget_bias:
            b[self.units:2 * self.units] = 1.0
        return b

    def forward(self, x, training=False):
        self._c = np.zeros((x.shape[0], self.units))
        return super().forward(x, training)

    def _pas(self, x, h_prec):
        u, c_prec = self.units, self._c
        z = x @ self.params["kernel"] + h_prec @ self.params["recurrent_kernel"] + (self.params["bias"] if self.use_bias else 0)
        i, f, o = (_forward_act(self.rec_act, z[:, k * u:(k + 1) * u]) for k in (0, 1, 3))
        g = _forward_act(self.activation, z[:, 2 * u:3 * u])
        c = f * c_prec + i * g
        tc = _forward_act(self.activation, c)
        self._c = c
        return o * tc, (h_prec, c_prec, z, i, f, g, o, c, tc)

    def _etat_nul(self, n):
        return (np.zeros((n, self.units)), np.zeros((n, self.units)))

    def _pas_arriere(self, x, cache, dh, etat, grads):
        dh_suivant, dc_suivant = etat
        h_prec, c_prec, z, i, f, g, o, c, tc = cache
        u = self.units
        dh = dh + dh_suivant
        do = dh * tc
        dc = dc_suivant + _backward_act(self.activation, c, tc, dh * o)
        dz = np.concatenate([_backward_act(self.rec_act, z[:, :u], i, dc * g), _backward_act(self.rec_act, z[:, u:2 * u], f, dc * c_prec),
                             _backward_act(self.activation, z[:, 2 * u:3 * u], g, dc * i), _backward_act(self.rec_act, z[:, 3 * u:], o, do)], axis=1)
        grads["kernel"] += x.T @ dz
        grads["recurrent_kernel"] += h_prec.T @ dz
        if self.use_bias:
            grads["bias"] += dz.sum(axis=0)
        return dz @ self.params["kernel"].T, (dz @ self.params["recurrent_kernel"].T, dc * f)


class GRU(_Recurrente):
    """Version de Keras 3 (reset_after=True) : portes de mise à jour z, de réinitialisation r, candidat h ; deux biais par porte."""
    _nom_keras, _portes = "gru", 3

    def __init__(self, units, reset_after=True, **kw):
        if not reset_after:
            raise NotImplementedError("minikeras : seul reset_after=True (le défaut de Keras 3) est géré")
        super().__init__(units, reset_after=reset_after, **kw)

    def _biais(self):
        return np.stack([self.b_init((3 * self.units,), self.units, self.units) for _ in range(2)])

    def _pas(self, x, h_prec):
        u, W, U = self.units, self.params["kernel"], self.params["recurrent_kernel"]
        bx, bh = (self.params["bias"][0], self.params["bias"][1]) if self.use_bias else (0, 0)
        ax, ah = x @ W + bx, h_prec @ U + bh
        z = _forward_act(self.rec_act, ax[:, :u] + ah[:, :u])
        r = _forward_act(self.rec_act, ax[:, u:2 * u] + ah[:, u:2 * u])
        pre = ax[:, 2 * u:] + r * ah[:, 2 * u:]
        hh = _forward_act(self.activation, pre)
        return z * h_prec + (1 - z) * hh, (h_prec, ax, ah, z, r, pre, hh)

    def _pas_arriere(self, x, cache, dh, dh_suivant, grads):
        h_prec, ax, ah, z, r, pre, hh = cache
        u = self.units
        dh = dh + dh_suivant
        dpre = _backward_act(self.activation, pre, hh, dh * (1 - z))
        dzp = _backward_act(self.rec_act, ax[:, :u] + ah[:, :u], z, dh * (h_prec - hh))
        drp = _backward_act(self.rec_act, ax[:, u:2 * u] + ah[:, u:2 * u], r, dpre * ah[:, 2 * u:])
        dax = np.concatenate([dzp, drp, dpre], axis=1)
        dah = np.concatenate([dzp, drp, dpre * r], axis=1)
        grads["kernel"] += x.T @ dax
        grads["recurrent_kernel"] += h_prec.T @ dah
        if self.use_bias:
            grads["bias"] += np.stack([dax.sum(axis=0), dah.sum(axis=0)])
        return dax @ self.params["kernel"].T, dh * z + dah @ self.params["recurrent_kernel"].T


class Bidirectional(Layer):
    """Deux couches récurrentes, l'une lit la séquence à l'endroit, l'autre à l'envers ; sorties concaténées (ou additionnées)."""

    def __init__(self, layer, merge_mode="concat", name=None, **_):
        if merge_mode not in ("concat", "sum"):
            raise NotImplementedError("minikeras : merge_mode « concat » ou « sum »")
        super().__init__(name)
        self.avant = layer
        self.arriere = layer.copie(go_backwards=not layer.go_backwards, name="backward_" + layer.name)  # nom explicite : pas de compteur consommé
        self.avant.name = "forward_" + layer.name
        self.merge_mode, self.return_sequences = merge_mode, layer.return_sequences

    def build(self, input_shape):
        self.avant.build(input_shape)
        self.arriere.build(input_shape)
        self.params = {**{"f/" + k: v for k, v in self.avant.params.items()}, **{"b/" + k: v for k, v in self.arriere.params.items()}}
        super().build(input_shape)

    def compute_output_shape(self, input_shape):
        forme = list(self.avant.compute_output_shape(input_shape))
        forme[-1] *= 2 if self.merge_mode == "concat" else 1
        return tuple(forme)

    def _synchroniser(self):
        self.avant.params = {k[2:]: v for k, v in self.params.items() if k.startswith("f/")}
        self.arriere.params = {k[2:]: v for k, v in self.params.items() if k.startswith("b/")}

    def forward(self, x, training=False):
        self._synchroniser()
        a, b = self.avant.forward(x, training), self.arriere.forward(x, training)
        if self.return_sequences:
            b = b[:, ::-1]
        return np.concatenate([a, b], axis=-1) if self.merge_mode == "concat" else a + b

    def backward(self, da):
        u = self.avant.units
        da_a, da_b = (da[..., :u], da[..., u:]) if self.merge_mode == "concat" else (da, da)
        if self.return_sequences:
            da_b = da_b[:, ::-1]
        dxa, ga = self.avant.backward(da_a)
        dxb, gb = self.arriere.backward(da_b)
        return dxa + dxb, {**{"f/" + k: v for k, v in ga.items()}, **{"b/" + k: v for k, v in gb.items()}}


class GlobalAveragePooling1D(Layer):
    def compute_output_shape(self, input_shape):
        return (input_shape[0], input_shape[2])

    def forward(self, x, training=False):
        self.forme = x.shape
        return x.mean(axis=1)

    def backward(self, da):
        return np.broadcast_to(da[:, None, :] / self.forme[1], self.forme).copy(), {}


class GlobalMaxPooling1D(GlobalAveragePooling1D):
    def forward(self, x, training=False):
        self.forme = x.shape
        self.idx = x.argmax(axis=1)
        return x.max(axis=1)

    def backward(self, da):
        dx = np.zeros(self.forme)
        np.put_along_axis(dx, self.idx[:, None, :], da[:, None, :], axis=1)
        return dx, {}


class Attention(Layer):
    """Attention par produit scalaire (Luong) : softmax(q · kᵀ) · v ; entrées [query, value] ou [query, value, key]."""
    _multi_entrees = True

    def __init__(self, use_scale=False, score_mode="dot", dropout=0.0, name=None, **_):
        super().__init__(name)
        if score_mode != "dot" or dropout:
            raise NotImplementedError("minikeras : Attention gère score_mode=\"dot\" sans dropout")
        self.use_scale = use_scale

    def build(self, input_shape):
        self.params = {"scale": np.ones(())} if self.use_scale else {}
        super().build(input_shape)

    def compute_output_shape(self, input_shape):
        q, v = input_shape[0], input_shape[1]
        return tuple(q[:-1]) + (v[-1],)

    def forward(self, x, training=False):
        q, v = x[0], x[1]
        k = x[2] if len(x) > 2 else v
        self.q, self.v, self.k, self.n = q, v, k, len(x)
        self.brut = q @ k.transpose(0, 2, 1)
        s = self.brut * self.params["scale"] if self.use_scale else self.brut
        self.poids = _forward_act("softmax", s)
        return self.poids @ v

    def backward(self, da):
        dp = da @ self.v.transpose(0, 2, 1)
        dv = self.poids.transpose(0, 2, 1) @ da
        ds = _backward_act("softmax", None, self.poids, dp)
        g = {}
        if self.use_scale:
            g["scale"] = np.sum(ds * self.brut)
            ds = ds * self.params["scale"]
        dq, dk = ds @ self.k, ds.transpose(0, 2, 1) @ self.q
        return ([dq, dv + dk] if self.n == 2 else [dq, dv, dk]), g


class MultiHeadAttention(Layer):
    """Attention multi-têtes, comme keras.layers.MultiHeadAttention (attention_axes par défaut, sans dropout) :
    appel layer(query, value, key=None, use_causal_mask=False). Poids dans l'ordre de Keras : requête, clé, valeur, sortie."""
    _multi_entrees = True

    def __init__(self, num_heads, key_dim, value_dim=None, dropout=0.0, use_bias=True, output_shape=None, attention_axes=None,
                 kernel_initializer="glorot_uniform", bias_initializer="zeros", name=None, **_):
        super().__init__(name)
        if dropout or attention_axes is not None:
            raise NotImplementedError("minikeras : MultiHeadAttention sans dropout ni attention_axes")
        self.h, self.kd, self.vd = int(num_heads), int(key_dim), int(value_dim or key_dim)
        self.use_bias, self.sortie = use_bias, output_shape
        self.k_init, self.b_init = _initialiseur(kernel_initializer), _initialiseur(bias_initializer)
        self.causal = False

    def __call__(self, query, value, key=None, attention_mask=None, use_causal_mask=False, return_attention_scores=False, training=False):
        if attention_mask is not None:
            raise NotImplementedError("minikeras : attention_mask n'est pas géré (use_causal_mask l'est)")
        self.causal = bool(use_causal_mask)
        x = [query, value] + ([key] if key is not None else [])
        y = super().__call__(x, training=training)
        if return_attention_scores and not isinstance(y, KerasTensor):
            return y, self.poids
        return y

    @staticmethod
    def _fans(forme):  # comme keras.src.initializers : champ récepteur = produit des premières dimensions
        rf = int(np.prod(forme[:-2])) if len(forme) > 2 else 1
        return forme[-2] * rf, forme[-1] * rf

    def build(self, input_shape):
        dq, dv = input_shape[0][-1], input_shape[1][-1]
        dk = input_shape[2][-1] if len(input_shape) > 2 else dv
        do = self.sortie or dq
        formes = {"query": (dq, self.h, self.kd), "key": (dk, self.h, self.kd), "value": (dv, self.h, self.vd), "attention_output": (self.h, self.vd, do)}
        self.params = {}
        for nom, f in formes.items():
            self.params[nom + "/kernel"] = self.k_init(f, *self._fans(f))
            if self.use_bias:
                fb = f[1:] if nom != "attention_output" else (do,)
                self.params[nom + "/bias"] = self.b_init(fb, *self._fans(f))
        super().build(input_shape)

    def compute_output_shape(self, input_shape):
        return tuple(input_shape[0][:-1]) + (self.sortie or input_shape[0][-1],)

    def _b(self, nom):
        return self.params[nom + "/bias"] if self.use_bias else 0

    def _proj(self, x, nom, taille):  # (b, t, d) → (b, têtes, t, taille), par produits matriciels (plus rapides qu'einsum)
        W = self.params[nom + "/kernel"]
        y = x @ W.reshape(W.shape[0], -1) + (self.params[nom + "/bias"].reshape(-1) if self.use_bias else 0)
        return y.reshape(x.shape[0], x.shape[1], self.h, taille).transpose(0, 2, 1, 3)

    def forward(self, x, training=False):
        q_in, v_in = x[0], x[1]
        k_in = x[2] if len(x) > 2 else v_in
        self.entrees, self.n = (q_in, k_in, v_in), len(x)
        echelle = 1 / np.sqrt(self.kd)
        self.Q = self._proj(q_in, "query", self.kd) * echelle  # Keras met la requête à l'échelle avant le produit
        self.K = self._proj(k_in, "key", self.kd)
        self.V = self._proj(v_in, "value", self.vd)
        scores = self.Q @ self.K.transpose(0, 1, 3, 2)          # (b, h, t, s)
        if self.causal:
            T, S = scores.shape[-2:]
            scores = np.where(np.tril(np.ones((T, S), dtype=bool)), scores, -1e9)
        self.poids = _forward_act("softmax", scores)
        b, t = q_in.shape[:2]
        self.O = (self.poids @ self.V).transpose(0, 2, 1, 3).reshape(b, t, self.h * self.vd)
        Wo = self.params["attention_output/kernel"]
        return self.O @ Wo.reshape(self.h * self.vd, -1) + self._b("attention_output")

    def backward(self, da):
        P, (q_in, k_in, v_in) = self.params, self.entrees
        Wo = P["attention_output/kernel"]
        b, t = q_in.shape[:2]
        da2 = da.reshape(-1, da.shape[-1])
        g = {"attention_output/kernel": (self.O.reshape(-1, self.O.shape[-1]).T @ da2).reshape(Wo.shape)}
        dO = (da @ Wo.reshape(self.h * self.vd, -1).T).reshape(b, t, self.h, self.vd).transpose(0, 2, 1, 3)
        dW = dO @ self.V.transpose(0, 1, 3, 2)
        dV = self.poids.transpose(0, 1, 3, 2) @ dO
        ds = _backward_act("softmax", None, self.poids, dW)
        echelle = 1 / np.sqrt(self.kd)
        dQ = (ds @ self.K) * echelle
        dK = ds.transpose(0, 1, 3, 2) @ self.Q
        sorties = {}
        for nom, entree, dY in (("query", q_in, dQ), ("key", k_in, dK), ("value", v_in, dV)):
            W = P[nom + "/kernel"]
            d2 = dY.transpose(0, 2, 1, 3).reshape(-1, W.shape[1] * W.shape[2])
            g[nom + "/kernel"] = (entree.reshape(-1, entree.shape[-1]).T @ d2).reshape(W.shape)
            if self.use_bias:
                g[nom + "/bias"] = d2.sum(axis=0).reshape(W.shape[1:])
            sorties[nom] = (d2 @ W.reshape(W.shape[0], -1).T).reshape(entree.shape)
        if self.use_bias:
            g["attention_output/bias"] = da2.sum(axis=0)
        g = {k: g[k] for k in self.params}  # même ordre que les poids
        if self.n == 2:
            return [sorties["query"], sorties["value"] + sorties["key"]], g
        return [sorties["query"], sorties["value"], sorties["key"]], g


# ---------------------------------------------------------------- planifications du taux d'apprentissage
class _Planification:
    pass


class ExponentialDecay(_Planification):
    def __init__(self, initial_learning_rate, decay_steps, decay_rate, staircase=False, **_):
        self.initial_learning_rate, self.decay_steps, self.decay_rate, self.staircase = initial_learning_rate, decay_steps, decay_rate, staircase

    def __call__(self, step):
        p = float(step) / self.decay_steps
        return np.float32(self.initial_learning_rate * self.decay_rate ** (math.floor(p) if self.staircase else p))


class PiecewiseConstantDecay(_Planification):
    def __init__(self, boundaries, values, **_):
        if len(values) != len(boundaries) + 1:
            raise ValueError("The length of boundaries should be 1 less than the length of values.")
        self.boundaries, self.values = list(boundaries), list(values)

    def __call__(self, step):
        for b, v in zip(self.boundaries, self.values):
            if step <= b:
                return np.float32(v)
        return np.float32(self.values[-1])


class CosineDecay(_Planification):
    def __init__(self, initial_learning_rate, decay_steps, alpha=0.0, name="CosineDecay", warmup_target=None, warmup_steps=0, **_):
        self.initial_learning_rate, self.decay_steps, self.alpha = initial_learning_rate, decay_steps, alpha
        self.warmup_target, self.warmup_steps = warmup_target, warmup_steps

    def _cosinus(self, step, depart):
        step = min(step, self.decay_steps)
        return depart * ((1 - self.alpha) * 0.5 * (1 + math.cos(math.pi * step / self.decay_steps)) + self.alpha)

    def __call__(self, step):
        step = float(step)
        if self.warmup_target is None:
            return np.float32(self._cosinus(step, self.initial_learning_rate))
        step = min(step, self.decay_steps + self.warmup_steps)
        if step < self.warmup_steps:
            return np.float32(self.initial_learning_rate + (self.warmup_target - self.initial_learning_rate) * step / self.warmup_steps)
        return np.float32(self._cosinus(step - self.warmup_steps, self.warmup_target))


schedules = types.SimpleNamespace(ExponentialDecay=ExponentialDecay, PiecewiseConstantDecay=PiecewiseConstantDecay, CosineDecay=CosineDecay,
                                  LearningRateSchedule=_Planification)


# ---------------------------------------------------------------- optimiseurs
class _Optimiseur:
    """Base commune, comme keras.optimizers.Optimizer : taux (nombre ou planification), weight_decay, écrêtage."""

    def __init__(self, learning_rate=0.001, weight_decay=None, clipnorm=None, clipvalue=None, global_clipnorm=None, **_):
        if sum(c is not None for c in (clipnorm, clipvalue, global_clipnorm)) > 1:
            raise ValueError("Only one of `clipnorm`, `clipvalue` and `global_clipnorm` can be set.")
        self._lr, self.weight_decay = learning_rate, weight_decay
        self.clipnorm, self.clipvalue, self.global_clipnorm = clipnorm, clipvalue, global_clipnorm
        self.iterations = 0

    @property
    def learning_rate(self):
        return self._lr(self.iterations) if isinstance(self._lr, _Planification) else np.float32(self._lr)

    @learning_rate.setter
    def learning_rate(self, v):
        if isinstance(self._lr, _Planification):
            raise TypeError("This optimizer was created with a `LearningRateSchedule` object as its `learning_rate` constructor argument, hence its learning rate is not settable.")
        self._lr = float(v)

    def _ecreter(self, grads):
        if self.clipnorm:
            return [g * min(1.0, self.clipnorm / max(np.sqrt(np.sum(g ** 2)), 1e-12)) for g in grads]
        if self.global_clipnorm:
            norme = np.sqrt(sum(np.sum(g ** 2) for g in grads))
            return [g * min(1.0, self.global_clipnorm / max(norme, 1e-12)) for g in grads]
        if self.clipvalue:
            return [np.clip(g, -self.clipvalue, self.clipvalue) for g in grads]
        return grads

    def appliquer(self, mises_a_jour):
        """mises_a_jour : liste de (clé, couche, nom du poids, gradient)."""
        lr = float(self.learning_rate)
        grads = self._ecreter([g for _, _, _, g in mises_a_jour])
        for (cle, couche, nom, _), g in zip(mises_a_jour, grads):
            p = couche.params[nom]
            if self.weight_decay:
                p = p - p * self.weight_decay * lr
            couche.params[nom] = self.step(cle, p, g, lr)
        self.iterations += 1


class SGD(_Optimiseur):
    def __init__(self, learning_rate=0.01, momentum=0.0, nesterov=False, **kw):
        super().__init__(learning_rate, **kw)
        self.momentum, self.nesterov, self.v = momentum, nesterov, {}

    def step(self, cle, p, g, lr):
        if not self.momentum:
            return p - lr * g
        v = self.momentum * self.v.get(cle, 0) - lr * g
        self.v[cle] = v
        return p + (self.momentum * v - lr * g if self.nesterov else v)


class Adam(_Optimiseur):
    def __init__(self, learning_rate=0.001, beta_1=0.9, beta_2=0.999, epsilon=1e-7, **kw):
        super().__init__(learning_rate, **kw)
        self.b1, self.b2, self.eps = beta_1, beta_2, epsilon
        self.m, self.v, self.t = {}, {}, {}

    def step(self, cle, p, g, lr):
        t = self.t.get(cle, 0) + 1
        self.t[cle] = t
        m = self.b1 * self.m.get(cle, 0) + (1 - self.b1) * g
        v = self.b2 * self.v.get(cle, 0) + (1 - self.b2) * g ** 2
        self.m[cle], self.v[cle] = m, v
        lr_t = lr * np.sqrt(1 - self.b2 ** t) / (1 - self.b1 ** t)
        return p - lr_t * m / (np.sqrt(v) + self.eps)


class AdamW(Adam):
    def __init__(self, learning_rate=0.001, weight_decay=0.004, beta_1=0.9, beta_2=0.999, epsilon=1e-7, **kw):
        super().__init__(learning_rate, beta_1, beta_2, epsilon, weight_decay=weight_decay, **kw)


class RMSprop(_Optimiseur):
    def __init__(self, learning_rate=0.001, rho=0.9, epsilon=1e-7, **kw):
        super().__init__(learning_rate, **kw)
        self.rho, self.eps, self.v = rho, epsilon, {}

    def step(self, cle, p, g, lr):
        v = self.rho * self.v.get(cle, 0) + (1 - self.rho) * g ** 2
        self.v[cle] = v
        return p - lr * g / np.sqrt(v + self.eps)  # comme Keras 3 : epsilon sous la racine


def _optimiseur(o):
    if isinstance(o, str):
        noms = {"sgd": SGD, "adam": Adam, "adamw": AdamW, "rmsprop": RMSprop}
        if o.lower() not in noms:
            raise ValueError(f"Could not interpret optimizer identifier: {o}")
        return noms[o.lower()]()
    return o


# ---------------------------------------------------------------- pertes et métriques
EPS = 1e-7


def _perte(nom, y, p):
    """Renvoie (valeur moyenne, gradient par rapport à p)."""
    n = p.shape[0]
    if nom in ("mse", "mean_squared_error"):
        y = y.reshape(p.shape)
        return float(np.mean((p - y) ** 2)), 2 * (p - y) / p.size
    if nom in ("mae", "mean_absolute_error"):
        y = y.reshape(p.shape)
        return float(np.mean(np.abs(p - y))), np.sign(p - y) / p.size
    pc = np.clip(p, EPS, 1 - EPS)
    if nom == "binary_crossentropy":
        y = y.reshape(p.shape)
        return float(np.mean(-(y * np.log(pc) + (1 - y) * np.log(1 - pc)))), (pc - y) / (pc * (1 - pc)) / p.size
    m = p.size // p.shape[-1]  # nombre de prédictions : lot × positions (Keras moyenne sur toutes)
    if nom == "categorical_crossentropy":
        y = y.reshape(p.shape)
        return float(np.mean(-np.sum(y * np.log(pc), axis=-1))), -y / pc / m
    if nom == "sparse_categorical_crossentropy":
        yi = y.astype(int).reshape(-1)
        p2, Y = pc.reshape(m, -1), np.zeros((m, p.shape[-1]))
        Y[np.arange(m), yi] = 1
        return float(np.mean(-np.log(p2[np.arange(m), yi]))), (-Y / p2 / m).reshape(p.shape)
    raise ValueError(f"Could not interpret loss identifier: {nom}")


def _metrique(nom, perte, y, p):
    if nom in ("accuracy", "acc"):
        if perte == "binary_crossentropy" or p.shape[-1] == 1:
            return float(np.mean((p.reshape(-1) > 0.5) == (y.reshape(-1) > 0.5)))
        if perte == "sparse_categorical_crossentropy":
            return float(np.mean(np.argmax(p, axis=-1).reshape(-1) == y.reshape(-1).astype(int)))
        return float(np.mean(np.argmax(p, axis=-1) == np.argmax(y.reshape(p.shape), axis=-1)))
    if nom in ("mae", "mean_absolute_error"):
        return float(np.mean(np.abs(p - y.reshape(p.shape))))
    if nom in ("mse", "mean_squared_error"):
        return float(np.mean((p - y.reshape(p.shape)) ** 2))
    raise ValueError(f"Could not interpret metric identifier: {nom}")


# ---------------------------------------------------------------- rappels
class Callback:
    def set_model(self, model):
        self.model = model

    def on_train_begin(self, logs=None):
        pass

    def on_epoch_begin(self, epoch, logs=None):
        pass

    def on_epoch_end(self, epoch, logs=None):
        pass

    def on_train_end(self, logs=None):
        pass


class EarlyStopping(Callback):
    def __init__(self, monitor="val_loss", patience=0, min_delta=0.0, restore_best_weights=False, mode="auto", verbose=0, **_):
        self.monitor, self.patience, self.min_delta = monitor, patience, abs(min_delta)
        self.restore = restore_best_weights
        self.plus_grand = mode == "max" or (mode == "auto" and "acc" in monitor)

    def on_train_begin(self, logs=None):
        self.meilleur, self.attente, self.poids, self.stopped_epoch, self.best_epoch = None, 0, None, 0, 0

    def on_epoch_end(self, epoch, logs=None):
        v = (logs or {}).get(self.monitor)
        if v is None:
            return
        mieux = self.meilleur is None or (v > self.meilleur + self.min_delta if self.plus_grand else v < self.meilleur - self.min_delta)
        if mieux:
            self.meilleur, self.attente, self.best_epoch = v, 0, epoch
            if self.restore:
                self.poids = self.model.get_weights()
        else:
            self.attente += 1
            if self.attente >= self.patience:
                self.stopped_epoch = epoch
                self.model.stop_training = True
                if self.restore and self.poids is not None:
                    self.model.set_weights(self.poids)


class LearningRateScheduler(Callback):
    """Fixe le taux d'apprentissage au début de chaque époque : schedule(epoch, lr) (ou schedule(epoch))."""

    def __init__(self, schedule, verbose=0):
        self.schedule, self.verbose = schedule, verbose

    def on_epoch_begin(self, epoch, logs=None):
        lr = float(self.model.optimizer.learning_rate)
        try:
            lr = self.schedule(epoch, lr)
        except TypeError:
            lr = self.schedule(epoch)
        if not isinstance(lr, (float, np.float32, np.float64)):
            raise ValueError(f"The output of the `schedule` function should be a float. Got: {lr}")
        self.model.optimizer.learning_rate = lr
        if self.verbose > 0:
            print(f"\nEpoch {epoch + 1}: LearningRateScheduler setting learning rate to {lr}.")

    def on_epoch_end(self, epoch, logs=None):
        if logs is not None:
            logs["learning_rate"] = float(self.model.optimizer.learning_rate)


class ReduceLROnPlateau(Callback):
    """Multiplie le taux par factor quand la quantité suivie ne s'améliore plus depuis patience époques."""

    def __init__(self, monitor="val_loss", factor=0.1, patience=10, verbose=0, mode="auto", min_delta=1e-4, cooldown=0, min_lr=0.0, **_):
        if factor >= 1.0:
            raise ValueError(f"ReduceLROnPlateau does not support a factor >= 1.0. Received factor={factor}")
        self.monitor, self.factor, self.patience, self.verbose = monitor, factor, patience, verbose
        self.min_delta, self.cooldown, self.min_lr = abs(min_delta), cooldown, min_lr
        self.plus_grand = mode == "max" or (mode == "auto" and "acc" in monitor)

    def on_train_begin(self, logs=None):
        self.best, self.wait, self.cooldown_counter = None, 0, 0

    def on_epoch_end(self, epoch, logs=None):
        logs = logs if logs is not None else {}
        logs["learning_rate"] = float(self.model.optimizer.learning_rate)
        v = logs.get(self.monitor)
        if v is None:
            return
        if self.cooldown_counter > 0:
            self.cooldown_counter -= 1
            self.wait = 0
        mieux = self.best is None or (v - self.min_delta > self.best if self.plus_grand else v + self.min_delta < self.best)
        if mieux:
            self.best, self.wait = v, 0
        elif self.cooldown_counter <= 0:
            self.wait += 1
            if self.wait >= self.patience:
                ancien = float(self.model.optimizer.learning_rate)
                if ancien > np.float32(self.min_lr):
                    nouveau = max(ancien * self.factor, self.min_lr)
                    self.model.optimizer.learning_rate = nouveau
                    if self.verbose > 0:
                        print(f"\nEpoch {epoch + 1}: ReduceLROnPlateau reducing learning rate to {nouveau}.")
                    self.cooldown_counter, self.wait = self.cooldown, 0


class History(Callback):
    def __init__(self):
        self.history, self.epoch = {}, []


# ---------------------------------------------------------------- modèle
def _longueur(x):
    return len(x[0]) if isinstance(x, list) else len(x)


def _prendre(x, i):
    return [t[i] for t in x] if isinstance(x, list) else x[i]


def _en_tableaux(x):
    return [np.asarray(t, dtype=float) for t in x] if isinstance(x, (list, tuple)) else np.asarray(x, dtype=float)


class _Modele:
    """Ce que Sequential et Model ont en commun : compile, fit, evaluate, predict, poids, résumé."""

    def compile(self, optimizer="rmsprop", loss=None, metrics=None, **_):
        self.optimizer = _optimiseur(optimizer)
        self.loss = loss
        self.metrics = list(metrics or [])
        self.compile_ok = True

    def __call__(self, x, training=False):
        return self._avant(self._entree(x), training)

    def _entree(self, x):
        return _en_tableaux(x)

    def count_params(self):
        return int(sum(l.count_params() for l in self.layers))

    @property
    def weights(self):
        return [w for l in self.layers for w in l.weights]

    def get_weights(self):
        return [w for l in self.layers for w in l.get_weights()]

    def set_weights(self, poids):
        i = 0
        for l in self.layers:
            n = len(l.params)
            l.set_weights(poids[i:i + n])
            i += n

    def get_layer(self, name=None, index=None):
        if index is not None:
            return self.layers[index]
        for l in self.layers:
            if l.name == name:
                return l
        raise ValueError(f"No such layer: {name}. Existing layers are: {[l.name for l in self.layers]}.")

    def _verifier(self, x):
        self._construire_depuis(x)
        if not self.compile_ok:
            raise RuntimeError("You must call `compile()` before using the model.")

    def _construire_depuis(self, x):
        pass

    def _mesures(self, x, y, batch_size=256):
        n = _longueur(x)
        p = np.concatenate([self._avant(_prendre(x, slice(i, i + batch_size))) for i in range(0, n, batch_size)])
        res = {"loss": _perte(self.loss, y, p)[0] + sum(l.penalite() for l in self.layers)}
        for m in self.metrics:
            res[m if m != "acc" else "accuracy"] = _metrique(m, self.loss, y, p)
        return res

    def fit(self, x, y, batch_size=32, epochs=1, verbose="auto", callbacks=None, validation_split=0.0, validation_data=None, shuffle=True, **_):
        x, y = self._entree(x), np.asarray(y, dtype=float)
        self._verifier(x)
        if validation_split and validation_data is None:
            coupe = int(_longueur(x) * (1 - validation_split))
            validation_data = (_prendre(x, slice(coupe, None)), y[coupe:])
            x, y = _prendre(x, slice(0, coupe)), y[:coupe]
        hist = History()
        hist.set_model(self)
        cbs = list(callbacks or [])
        for cb in cbs:
            cb.set_model(self)
            cb.on_train_begin()
        self.stop_training = False
        n = _longueur(x)
        etapes = int(np.ceil(n / batch_size))
        for epoque in range(epochs):
            for cb in cbs:
                cb.on_epoch_begin(epoque)
            ordre = _rng.permutation(n) if shuffle else np.arange(n)
            sommes, vus = {}, 0
            for debut in range(0, n, batch_size):
                i = ordre[debut:debut + batch_size]
                p = self._avant(_prendre(x, i), training=True)
                valeur, d = _perte(self.loss, y[i], p)
                # comme Keras : pertes et métriques du lot, en mode entraînement, avant la mise à jour
                lot = {"loss": valeur + sum(l.penalite() for l in self.layers)}
                for m in self.metrics:
                    lot[m if m != "acc" else "accuracy"] = _metrique(m, self.loss, y[i], p)
                for k, v in lot.items():
                    sommes[k] = sommes.get(k, 0.0) + v * len(i)
                vus += len(i)
                self.optimizer.appliquer(self._arriere(d))
            logs = {k: sommes[k] / vus for k in sorted(sommes)}  # Keras range les clés par ordre alphabétique
            if validation_data is not None:
                vx, vy = self._entree(validation_data[0]), np.asarray(validation_data[1], dtype=float)
                mesures = self._mesures(vx, vy)
                logs.update({"val_" + k: mesures[k] for k in sorted(mesures)})
            for cb in cbs:  # avant l'historique, comme Keras : un rappel peut ajouter learning_rate aux logs
                cb.on_epoch_end(epoque, logs)
            hist.epoch.append(epoque)
            for k, v in logs.items():
                hist.history.setdefault(k, []).append(v)
            if verbose not in (0, False):
                print(f"Epoch {epoque + 1}/{epochs}")
                print(f"{etapes}/{etapes} ━━━━━━━━━━━━━━━━━━━━ " + " - ".join(f"{k}: {v:.4f}" for k, v in sorted(logs.items(), key=lambda kv: (kv[0].startswith("val_"), kv[0]))))
            if self.stop_training:
                break
        for cb in cbs:
            cb.on_train_end()
        self.history = hist
        return hist

    def evaluate(self, x, y, batch_size=32, verbose="auto", return_dict=False, **_):
        x, y = self._entree(x), np.asarray(y, dtype=float)
        self._verifier(x)
        res = self._mesures(x, y)
        if return_dict:
            return {k: res[k] for k in sorted(res)}
        return res["loss"] if len(res) == 1 else [res["loss"]] + [v for k, v in res.items() if k != "loss"]

    def predict(self, x, batch_size=32, verbose="auto", **_):
        x = self._entree(x)
        self._construire_depuis(x)
        n = _longueur(x)
        return np.concatenate([self._avant(_prendre(x, slice(i, i + batch_size))) for i in range(0, n, batch_size)])

    def _lignes_resume(self):
        return [(f"{l.name} ({type(l).__name__})", str(l.output_shape), str(l.count_params())) for l in self.layers]

    def summary(self):
        lignes = self._lignes_resume()
        w = [max(len(a[i]) for a in lignes + [("Layer (type)", "Output Shape", "Param #")]) + 2 for i in range(3)]
        print(f'Model: "{self.name}"')
        print("┏" + "┳".join("━" * x for x in w) + "┓")
        print("┃" + "┃".join(f" {t:<{x - 1}}" for t, x in zip(("Layer (type)", "Output Shape", "Param #"), w)) + "┃")
        print("┡" + "╇".join("━" * x for x in w) + "┩")
        for a in lignes:
            print("│" + "│".join(f" {t:<{x - 1}}" for t, x in zip(a, w)) + "│")
        print("└" + "┴".join("─" * x for x in w) + "┘")
        entrainables = sum(l.count_trainable() for l in self.layers)
        print(f" Total params: {self.count_params()}")
        print(f" Trainable params: {entrainables}")
        print(f" Non-trainable params: {self.count_params() - entrainables}")


class Sequential(_Modele):
    def __init__(self, layers=None, name="sequential"):
        self.name = name
        self.layers, self.forme_entree, self.compile_ok, self.stop_training = [], None, False, False
        for l in layers or []:
            self.add(l)

    def add(self, layer):
        if isinstance(layer, KerasTensor) and isinstance(layer.noeud.couche, InputLayer):
            self.forme_entree = layer.shape
            return
        if isinstance(layer, InputLayer):
            self.forme_entree = (None,) + layer.shape
            return
        if not self.layers and getattr(layer, "input_shape", None) and self.forme_entree is None:
            self.forme_entree = (None,) + tuple(layer.input_shape)
        self.layers.append(layer)
        if self.forme_entree is not None:
            self._construire()

    def _construire(self):
        forme = self.forme_entree
        for l in self.layers:
            if not l.built:
                l.build(forme)
            forme = l.output_shape

    def build(self, input_shape=None):
        if input_shape is not None:
            self.forme_entree = (None,) + tuple(input_shape[1:])
        self._construire()

    def _construire_depuis(self, x):
        if self.forme_entree is None:
            self.forme_entree = (None,) + tuple(x.shape[1:])
            self._construire()

    @property
    def output_shape(self):
        return self.layers[-1].output_shape

    def _avant(self, x, training=False):
        for l in self.layers:
            x = l.forward(x, training)
        return x

    def _arriere(self, d):
        mises_a_jour = []
        for k, l in reversed(list(enumerate(self.layers))):
            d, grads = l.backward(d)
            mises_a_jour += [((k, nom), l, nom, g) for nom, g in grads.items()]
        return mises_a_jour


class Model(_Modele):
    """Modèle de l'API fonctionnelle : keras.Model(inputs, outputs). Une sortie ; une ou plusieurs entrées."""

    def __init__(self, inputs=None, outputs=None, name="functional", **_):
        self.name, self.compile_ok, self.stop_training = name, False, False
        self.entrees = list(inputs) if isinstance(inputs, (list, tuple)) else [inputs]
        self.plusieurs_entrees = isinstance(inputs, (list, tuple))
        if isinstance(outputs, (list, tuple)):
            if len(outputs) != 1:
                raise NotImplementedError("minikeras : un modèle fonctionnel n'a qu'une sortie")
            outputs = outputs[0]
        self.sortie = outputs
        self.inputs, self.outputs = list(self.entrees), [self.sortie]
        # comme keras.src.ops.function.map_graph : parcours en profondeur depuis la sortie,
        # profondeur = plus long chemin jusqu'à la sortie, couches rangées par profondeur décroissante
        finis, indices, self.noeuds = set(), {}, []

        def visiter(noeud):
            if noeud in finis:
                return
            indices.setdefault(noeud.couche, len(indices))
            for t in noeud.parents:
                visiter(t.noeud)
            finis.add(noeud)
            self.noeuds.append(noeud)
        visiter(self.sortie.noeud)
        profondeurs = {}
        for noeud in reversed(self.noeuds):
            d = profondeurs.setdefault(noeud, 0)
            for t in noeud.parents:
                profondeurs[t.noeud] = max(d + 1, profondeurs.get(t.noeud, 0))
        for t in self.entrees:  # une entrée inutilisée est gardée, à la profondeur 0, comme dans Keras
            if t.noeud not in profondeurs:
                profondeurs[t.noeud], indices[t.noeud.couche] = 0, -1
                self.noeuds.insert(0, t.noeud)
        self.layers = [n.couche for n in sorted(self.noeuds, key=lambda n: (-profondeurs[n], indices[n.couche]))]

    @property
    def output_shape(self):
        return self.sortie.shape

    def _entree(self, x):
        x = _en_tableaux(x)
        if isinstance(x, list):
            if len(x) != len(self.entrees):
                raise ValueError(f"Le modèle attend {len(self.entrees)} entrées, il en a reçu {len(x)}.")
            return x
        if len(self.entrees) != 1:
            raise ValueError(f"Le modèle attend {len(self.entrees)} entrées : passe une liste de tableaux.")
        return [x]

    def _avant(self, x, training=False):
        valeurs = {id(t.noeud): v for t, v in zip(self.entrees, x)}
        for noeud in self.noeuds:
            if id(noeud) in valeurs:
                continue
            args = [valeurs[id(t.noeud)] for t in noeud.parents]
            valeurs[id(noeud)] = noeud.couche.forward(args if getattr(noeud.couche, "_multi_entrees", False) else args[0], training)
        return valeurs[id(self.sortie.noeud)]

    def _arriere(self, d):
        grads_sortie = {id(self.sortie.noeud): d}
        mises_a_jour = []
        rang = {id(l): k for k, l in enumerate(self.layers)}
        for noeud in reversed(self.noeuds):
            g = grads_sortie.pop(id(noeud), None)
            if g is None or not noeud.parents:
                continue
            dx, grads = noeud.couche.backward(g)
            mises_a_jour += [((rang[id(noeud.couche)], nom), noeud.couche, nom, gr) for nom, gr in grads.items()]
            for t, gx in zip(noeud.parents, dx if getattr(noeud.couche, "_multi_entrees", False) else [dx]):
                grads_sortie[id(t.noeud)] = grads_sortie.get(id(t.noeud), 0) + gx
        return mises_a_jour


def to_categorical(y, num_classes=None):
    y = np.asarray(y, dtype=int).reshape(-1)
    n = num_classes or int(y.max()) + 1
    return np.eye(n)[y]


# ---------------------------------------------------------------- installation sous les noms keras et tensorflow
def installer():
    keras = types.ModuleType("keras")
    keras.__version__ = "3 (Boucle, NumPy)"
    keras.Sequential, keras.Model, keras.Input, keras.KerasTensor, keras.regularizers = Sequential, Model, Input, KerasTensor, regularizers
    keras.layers = types.ModuleType("keras.layers")
    for c in (Dense, Activation, Dropout, Flatten, Conv2D, MaxPooling2D, AveragePooling2D, GlobalAveragePooling2D, GlobalMaxPooling2D, UpSampling2D,
              Add, Concatenate, BatchNormalization, LayerNormalization, RandomFlip, GaussianNoise, Embedding, SimpleRNN, LSTM, GRU,
              Bidirectional, GlobalAveragePooling1D, GlobalMaxPooling1D, Attention, MultiHeadAttention, InputLayer, Layer):
        setattr(keras.layers, c.__name__, c)
    keras.layers.Input = Input
    keras.optimizers = types.ModuleType("keras.optimizers")
    keras.optimizers.SGD, keras.optimizers.Adam, keras.optimizers.AdamW, keras.optimizers.RMSprop = SGD, Adam, AdamW, RMSprop
    keras.optimizers.schedules = schedules
    keras.callbacks = types.ModuleType("keras.callbacks")
    keras.callbacks.EarlyStopping, keras.callbacks.Callback, keras.callbacks.History = EarlyStopping, Callback, History
    keras.callbacks.LearningRateScheduler, keras.callbacks.ReduceLROnPlateau = LearningRateScheduler, ReduceLROnPlateau
    keras.initializers = initializers
    keras.models = types.ModuleType("keras.models")
    keras.models.Sequential, keras.models.Model = Sequential, Model
    keras.utils = types.ModuleType("keras.utils")
    keras.utils.set_random_seed, keras.utils.to_categorical = set_random_seed, to_categorical
    tf = types.ModuleType("tensorflow")
    tf.__version__ = "2 (Boucle, NumPy)"
    tf.keras = keras
    tf.random = types.SimpleNamespace(set_seed=set_random_seed)
    mods = {"keras": keras, "tensorflow": tf, "tensorflow.keras": keras}
    for nom in ("layers", "optimizers", "callbacks", "models", "utils", "regularizers", "initializers"):
        mods["keras." + nom] = getattr(keras, nom) if nom not in ("regularizers", "initializers") else types.SimpleNamespace(**vars(getattr(keras, nom)))
        mods["tensorflow.keras." + nom] = mods["keras." + nom]
    keras.regularizers, keras.initializers = mods["keras.regularizers"], mods["keras.initializers"]
    mods["keras.optimizers.schedules"] = mods["tensorflow.keras.optimizers.schedules"] = schedules
    sys.modules.update(mods)
