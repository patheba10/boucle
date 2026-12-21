"""Entraîne le mini-GPT du cours LLM (leçon llm-08) et écrit ses poids dans public/datasets/minigpt-boucle.txt.

Le navigateur ne peut pas entraîner ce modèle jusqu'au bout : une exécution y est limitée à 20 secondes, et un pas
d'entraînement prend déjà plusieurs dixièmes de seconde (mesure du fragment 3a, docs/sprints/sprint-19.11.md). La leçon
entraîne donc quelques pas pour montrer la perte qui baisse, puis charge ces poids-ci, produits par le même code.

Usage (TensorFlow 2.21, Keras 3.16 ; environ 10 minutes sur un processeur) :
    pip install -r requirements-tf.txt
    python scripts/entrainer_minigpt.py

Format du fichier : une ligne JSON (configuration, vocabulaire, formes des poids, pertes mesurées), puis les poids en
float16, concaténés dans l'ordre de model.get_weights() et encodés en base64 : un fichier texte, que le navigateur
copie dans Pyodide comme les autres jeux de données (chemin "data/minigpt-boucle.txt").
"""
import base64
import json
import pathlib

import numpy as np
import keras
from keras import layers

ICI = pathlib.Path(__file__).resolve().parent
CORPUS = ICI.parent / "public" / "datasets" / "corpus-boucle.txt"
SORTIE = ICI.parent / "public" / "datasets" / "minigpt-boucle.txt"
CONFIG = {"contexte": 64, "dim": 64, "tetes": 4, "blocs": 2, "dropout": 0.2, "lot": 64, "pas": 4000, "epoques": 8, "lr": 3e-3, "graine": 0}


def mini_gpt(V, T, d, H, B, p=0.0):
    """Décodeur seul, pré-normalisé, au niveau des caractères : le même code que dans la leçon llm-08.
    Le dropout (p) n'a pas de poids : le modèle de la leçon, sans dropout, charge les mêmes poids."""
    jetons = keras.Input(shape=(T,), dtype="int32", name="jetons")
    positions = keras.Input(shape=(T,), dtype="int32", name="positions")
    x = layers.Add()([layers.Embedding(V, d)(jetons), layers.Embedding(T, d)(positions)])
    for _ in range(B):
        h = layers.LayerNormalization()(x)
        a = layers.MultiHeadAttention(num_heads=H, key_dim=d // H)(h, h, use_causal_mask=True)
        x = layers.Add()([x, layers.Dropout(p)(a) if p else a])
        h = layers.LayerNormalization()(x)
        f = layers.Dense(d)(layers.Dense(4 * d, activation="gelu")(h))
        x = layers.Add()([x, layers.Dropout(p)(f) if p else f])
    sortie = layers.Dense(V, activation="softmax")(layers.LayerNormalization()(x))
    return keras.Model([jetons, positions], sortie)


def fenetres(ids, debuts, T):
    X = np.stack([ids[s:s + T] for s in debuts])
    Y = np.stack([ids[s + 1:s + T + 1] for s in debuts])
    return [X, np.tile(np.arange(T), (len(debuts), 1))], Y


def main():
    texte = CORPUS.read_text(encoding="utf-8")
    vocab = sorted(set(texte))
    ids = np.array([vocab.index(c) for c in texte])
    coupe = int(len(ids) * 0.9)                       # les 10 % de la fin servent de validation
    T, c = CONFIG["contexte"], CONFIG
    keras.utils.set_random_seed(c["graine"])
    modele = mini_gpt(len(vocab), T, c["dim"], c["tetes"], c["blocs"], c["dropout"])
    plan = keras.optimizers.schedules.CosineDecay(c["lr"], c["pas"])
    modele.compile(optimizer=keras.optimizers.Adam(plan), loss="sparse_categorical_crossentropy")
    rng = np.random.default_rng(c["graine"])
    Xv, Yv = fenetres(ids, rng.integers(coupe, len(ids) - T - 1, 512), T)
    n = c["pas"] * c["lot"] // c["epoques"]           # des fenêtres tirées au hasard ; chaque époque les revoit
    X, Y = fenetres(ids, rng.integers(0, coupe - T - 1, n), T)
    arret = keras.callbacks.EarlyStopping(patience=2, restore_best_weights=True)
    h = modele.fit(X, Y, batch_size=c["lot"], epochs=c["epoques"], validation_data=(Xv, Yv), callbacks=[arret], verbose=2)
    poids = modele.get_weights()
    # la perte de validation avec les poids arrondis en float16, ceux que charge le navigateur
    modele.set_weights([w.astype(np.float16).astype(np.float32) for w in poids])
    perte16 = float(modele.evaluate(Xv, Yv, verbose=0))
    entete = {**CONFIG, "vocab": "".join(vocab), "formes": [list(w.shape) for w in poids],
              "historique": {k: [round(float(v), 4) for v in vs] for k, vs in h.history.items()}, "perte_validation": round(perte16, 4),
              "keras": keras.__version__}
    brut = np.concatenate([w.astype(np.float16).ravel() for w in poids]).tobytes()
    SORTIE.write_text(json.dumps(entete, ensure_ascii=False) + "\n" + base64.b64encode(brut).decode() + "\n", encoding="utf-8")
    print(f"{modele.count_params()} paramètres ; perte de validation {perte16:.3f} ; {SORTIE.stat().st_size} octets")


if __name__ == "__main__":
    main()
