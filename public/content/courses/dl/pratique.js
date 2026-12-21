/* Cours Deep learning — chapitre « Pratique et projet » (module 2 de la section IA, fragment 2e, #267) : entraîner
   efficacement (tf.data, TensorBoard, GPU, précision mixte), aperçu de PyTorch, compression (élagage, distillation),
   mini-projet de scoring sur German Credit (jalon J2 du fil rouge). Les extraits TensorFlow et PyTorch non exécutés
   dans le navigateur (norun) ont été exécutés en local avec TensorFlow 2.21 et PyTorch 2.16 avant d'en recopier les sorties. */
const PY = String.raw;

const LAB = `<p><strong>Sur ta machine</strong> : @@pip install tensorflow@@ (versions vérifiées : TensorFlow 2.21 avec Keras 3.16, pour Python 3.10 à 3.13), ou Google Colab sans rien installer. Le code est du vrai Keras 3 : dans le navigateur, Boucle l'exécute avec une version de Keras écrite en NumPy, dont la CI vérifie qu'elle calcule comme TensorFlow.</p>`;

const CHIFFRES = PY`import numpy as np
import keras
from keras import layers
from sklearn.datasets import load_digits

X, y = load_digits(return_X_y=True)
X = X / 16.0
ordre = np.random.default_rng(42).permutation(len(X))
X, y = X[ordre], y[ordre]`;

const CREDIT = PY`import numpy as np
import pandas as pd
import warnings
import keras
from keras import layers
from sklearn.model_selection import train_test_split, StratifiedKFold
from sklearn.metrics import roc_auc_score

warnings.filterwarnings("ignore")
df = pd.read_csv("data/german_credit.csv")
X, y = df.drop(columns="defaut"), df["defaut"].to_numpy()
X_dev, X_test, y_dev, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=0)   # le même découpage qu'au jalon J1
categories = [c for c in X.columns if X[c].dtype == object]
nombres = [c for c in X.columns if c not in categories]

def preparer(A, *autres):
    """Normalise les nombres et numérote les modalités, en n'apprenant que sur A (0 = modalité inconnue)."""
    moy, ec = A[nombres].mean(), A[nombres].std()
    vocab = {c: {v: i + 1 for i, v in enumerate(sorted(A[c].unique()))} for c in categories}
    f = lambda D: [((D[nombres] - moy) / ec).to_numpy()] + [D[c].map(vocab[c]).fillna(0).to_numpy()[:, None] for c in categories]
    return vocab, [f(D) for D in (A, *autres)]`;

export default [
  {
    id: "dl-35", section: "Pratique et projet", title: "Entraîner efficacement : tf.data, TensorBoard, GPU, précision mixte", xp: 110, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Sur de vrais jeux de données, le temps d'entraînement se perd souvent ailleurs que dans le réseau : à lire les fichiers, à attendre le processeur pendant que la carte graphique ne fait rien, à calculer en 32 bits ce qui tiendrait en 16. Quatre outils règlent l'essentiel : un pipeline de données (@@tf.data@@), le choix de la taille des lots, la précision mixte, et un tableau de bord (TensorBoard) pour voir ce qui se passe.</p>
<p><strong>La taille des lots</strong> décide du nombre de mises à jour par époque. Dans le navigateur, sur les chiffres manuscrits :</p>
~~~py
import time
${CHIFFRES}

for lot in (8, 32, 128, 512):
    keras.utils.set_random_seed(0)
    m = keras.Sequential([keras.Input(shape=(64,)), layers.Dense(128, activation="relu"), layers.Dense(10, activation="softmax")])
    m.compile(optimizer=keras.optimizers.Adam(0.001), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    debut = time.perf_counter()
    h = m.fit(X[:1500], y[:1500], validation_data=(X[1500:], y[1500:]), batch_size=lot, epochs=10, verbose=0)
    print(f"lots de {lot:3d} : {int(np.ceil(1500 / lot)) * 10:4d} mises à jour, {time.perf_counter() - debut:.2f} s, validation {h.history['val_accuracy'][-1]:.2f}")
~~~
<p>De grands lots vont plus vite par époque (moins de mises à jour, des calculs plus gros et mieux parallélisés), mais à nombre d'époques égal ils apprennent moins : avec des lots de 512, il ne reste que 30 mises à jour. On compense en augmentant le taux d'apprentissage (à peu près proportionnellement, avec un échauffement) ou le nombre d'époques. Sur GPU, on prend en général le plus grand lot qui tient en mémoire, puis on règle le taux.</p>
<p><strong>Formalisation des outils</strong> (TensorFlow seulement, pas dans le navigateur) :</p>
~~~text
tf.data        Dataset.from_tensor_slices / from fichiers → .map(prétraitement, num_parallel_calls=AUTOTUNE)
               → .cache() → .shuffle(tampon) → .batch(n) → .prefetch(AUTOTUNE)
               prefetch : prépare le lot suivant pendant que le modèle calcule (processeur et GPU travaillent en même temps)
précision      mixed_float16 : calculs en float16 (2 fois moins de mémoire, cœurs Tensor des GPU NVIDIA récents),
mixte          poids gardés en float32 ; mise à l'échelle de la perte (loss scaling) contre les gradients trop petits
               pour float16 ; Keras enveloppe l'optimiseur dans un LossScaleOptimizer automatiquement
               mixed_bfloat16 : même idée sur TPU et GPU récents, sans mise à l'échelle (plage de float32)
XLA            compile(..., jit_compile=True) : fusionne les opérations ; gain variable selon le modèle
TensorBoard    callbacks.TensorBoard(log_dir) puis « tensorboard --logdir logs » : courbes, histogrammes, profilage
~~~
~~~ps
pip install tensorflow tensorboard
tensorboard --logdir logs
~~~
~~~py norun
import tensorflow as tf
import keras
from keras import layers

print("GPU :", tf.config.list_physical_devices("GPU"))          # [] sur une machine sans GPU NVIDIA
donnees = (tf.data.Dataset.from_tensor_slices((X[:1500].astype("float32"), y[:1500]))
           .cache().shuffle(1500, seed=0).batch(64).prefetch(tf.data.AUTOTUNE))
validation = tf.data.Dataset.from_tensor_slices((X[1500:].astype("float32"), y[1500:])).batch(256)

keras.mixed_precision.set_global_policy("mixed_float16")
modele = keras.Sequential([keras.Input(shape=(64,)), layers.Dense(128, activation="relu"),
                           layers.Dense(10), layers.Activation("softmax", dtype="float32")])   # la sortie reste en float32
print(modele.layers[0].compute_dtype, modele.layers[0].variable_dtype)                       # float16 float32
modele.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"], jit_compile=True)
modele.fit(donnees, validation_data=validation, epochs=5, callbacks=[keras.callbacks.TensorBoard(log_dir="logs")])
print(type(modele.optimizer).__name__)                                                        # LossScaleOptimizer
~~~
<p>Un détail vérifié : le paquet @@tensorflow@@ 2.21 n'installe plus TensorBoard ; sans @@pip install tensorboard@@, le rappel @@TensorBoard@@ lève une erreur @@TBNotInstalledError@@ dès la première époque.</p>
<p><strong>Pièges.</strong> Mélanger après avoir fait les lots (on mélange l'ordre des lots, pas leur contenu) ; un tampon de mélange trop petit sur des données triées par classe ; @@cache()@@ placé après une augmentation aléatoire (on fige le tirage) ; laisser la dernière couche en float16 (softmax imprécis) ; conclure qu'un GPU « ne sert à rien » sur un petit réseau dense : sur 64 entrées, le transfert coûte plus que le calcul.</p>`,
    quiz: [
      { q: "Que fait .prefetch(tf.data.AUTOTUNE) à la fin d'un pipeline tf.data ?", options: ["Il mélange les données", "Il prépare les lots suivants pendant que le modèle calcule sur le lot courant, pour que le GPU n'attende pas le processeur", "Il met les données en cache sur disque", "Il augmente la taille des lots"], answer: 1, explain: "Le chargement et le calcul se recouvrent : c'est souvent le gain le plus simple sur un pipeline lent." },
      { q: "Avec la précision mixte, pourquoi garder la dernière couche en float32 ?", options: ["Pour économiser de la mémoire", "Le softmax et la perte sont sensibles à la faible précision et à la plage réduite de float16 : on les calcule en float32 pour la stabilité", "Parce que Keras l'impose", "Pour accélérer"], answer: 1, explain: "La politique mixed_float16 calcule en 16 bits ; une couche de sortie avec dtype=\"float32\" évite les débordements et les arrondis sur les probabilités." },
      { q: "On passe de lots de 32 à des lots de 512 sans rien changer d'autre, et la validation baisse. Pourquoi ?", options: ["Les grands lots surapprennent toujours", "À nombre d'époques égal, il y a 16 fois moins de mises à jour ; il faut augmenter le taux d'apprentissage ou le nombre d'époques", "Le GPU est trop petit", "Le mélange est désactivé"], answer: 1, explain: "Chaque époque ne fait plus que n/512 pas. La règle empirique : multiplier le taux à peu près comme la taille du lot, avec un échauffement." }
    ],
    challenge: {
      prompt: PY`<p>Reproduis le @@shuffle@@ puis @@batch@@ d'un pipeline : écris @@lots(n, taille, graine, drop_remainder=False)@@ qui renvoie la liste des lots d'indices (tableaux NumPy) d'une époque : une permutation de 0 … n−1 tirée par @@np.random.default_rng(graine).permutation(n)@@, découpée en tranches de @@taille@@. Avec @@drop_remainder=True@@, le dernier lot incomplet est abandonné.</p>`,
      starter: "import numpy as np\n\ndef lots(n, taille, graine, drop_remainder=False):\n    indices = np.arange(n)\n    return [indices[i:i + taille] for i in range(0, n, taille)]\n",
      solution: PY`import numpy as np

def lots(n, taille, graine, drop_remainder=False):
    ordre = np.random.default_rng(graine).permutation(n)
    resultat = [ordre[i:i + taille] for i in range(0, n, taille)]
    if drop_remainder and resultat and len(resultat[-1]) < taille:
        resultat = resultat[:-1]
    return resultat`,
      tests: PY`import numpy as np
l = lots(10, 4, 0)
print([len(b) for b in l], sorted(np.concatenate(l).tolist()) == list(range(10)), l[0].tolist())
print([len(b) for b in lots(10, 4, 0, drop_remainder=True)], len(lots(12, 4, 1, drop_remainder=True)), lots(3, 5, 2)[0].tolist() == np.random.default_rng(2).permutation(3).tolist())`,
      expected: "[4, 4, 2] True [4, 6, 2, 7]\n[4, 4] 3 True",
      hint: "Tire la permutation une fois, puis découpe-la en tranches ordre[i:i + taille]. Pour drop_remainder, retire le dernier lot s'il est plus court que taille."
    }
  },
  {
    id: "dl-36", section: "Pratique et projet", title: "Aperçu de PyTorch", xp: 110,
    theory: PY`<p><strong>Pourquoi PyTorch.</strong> Keras décrit un modèle et laisse @@fit@@ faire la boucle ; PyTorch (Meta, aujourd'hui sous la PyTorch Foundation) donne des tenseurs qui retiennent les opérations faites sur eux, et laisse écrire la boucle soi-même. C'est la bibliothèque dominante en recherche et pour les LLM (Hugging Face), et elle apparaît dans la plupart des offres d'emploi ML. Keras 3 peut d'ailleurs s'exécuter au-dessus de PyTorch (@@KERAS_BACKEND="torch"@@).</p>
<p><strong>La différentiation automatique</strong> (autograd) : chaque tenseur créé avec @@requires_grad=True@@ enregistre le graphe des opérations ; @@backward()@@ parcourt ce graphe à l'envers avec la règle de la chaîne, exactement la rétropropagation écrite à la main dans les leçons dl-05 et dl-06.</p>
<table><tr><th></th><th>Keras</th><th>PyTorch</th></tr>
<tr><td>modèle</td><td>@@Sequential@@, API fonctionnelle</td><td>classe héritant de @@nn.Module@@, méthode @@forward@@</td></tr>
<tr><td>sortie de classification</td><td>souvent une softmax dans le modèle</td><td>des logits ; @@nn.CrossEntropyLoss@@ applique la softmax</td></tr>
<tr><td>entraînement</td><td>@@compile@@ puis @@fit@@</td><td>boucle explicite : @@zero_grad@@, perte, @@backward@@, @@step@@</td></tr>
<tr><td>données</td><td>tableaux, @@tf.data@@</td><td>@@Dataset@@ et @@DataLoader@@</td></tr>
<tr><td>mode d'évaluation</td><td>automatique dans @@predict@@</td><td>@@model.eval()@@ et @@torch.no_grad()@@ à la main (dropout, BatchNorm)</td></tr>
<tr><td>format des images</td><td>(lot, hauteur, largeur, canaux)</td><td>(lot, canaux, hauteur, largeur)</td></tr>
<tr><td>déploiement</td><td>.keras, SavedModel, LiteRT</td><td>@@state_dict@@, TorchScript, ONNX, ExecuTorch (mobile)</td></tr></table>
<p>Le réseau de la leçon dl-11, en PyTorch (version 2.16.0 vérifiée ; PyTorch ne tourne pas dans le navigateur) :</p>
~~~ps
pip install torch scikit-learn
~~~
~~~py norun
import torch
from torch import nn
from sklearn.datasets import load_digits

torch.manual_seed(0)
x = torch.tensor([2.0, 3.0], requires_grad=True)
f = (x ** 2).sum() + 3 * x[0]
f.backward()
print(x.grad)                                        # tensor([7., 6.]) : ∂f/∂x = 2x + (3, 0)

X, y = load_digits(return_X_y=True)
X, y = torch.tensor(X / 16.0, dtype=torch.float32), torch.tensor(y, dtype=torch.long)
X_tr, y_tr, X_te, y_te = X[:1500], y[:1500], X[1500:], y[1500:]

class Reseau(nn.Module):
    def __init__(self):
        super().__init__()
        self.couches = nn.Sequential(nn.Linear(64, 128), nn.ReLU(), nn.Linear(128, 10))   # des logits, pas de softmax
    def forward(self, x):
        return self.couches(x)

modele = Reseau()
optimiseur = torch.optim.Adam(modele.parameters(), lr=1e-3)
perte_fn = nn.CrossEntropyLoss()
chargeur = torch.utils.data.DataLoader(torch.utils.data.TensorDataset(X_tr, y_tr), batch_size=32, shuffle=True)
for epoque in range(5):
    modele.train()
    for xb, yb in chargeur:
        optimiseur.zero_grad()                       # sinon les gradients s'additionnent d'un lot à l'autre
        perte = perte_fn(modele(xb), yb)
        perte.backward()
        optimiseur.step()
    modele.eval()
    with torch.no_grad():
        exactitude = (modele(X_te).argmax(dim=1) == y_te).float().mean().item()
    print(f"époque {epoque + 1} : exactitude de test {exactitude:.3f}")   # 0.744 … 0.872 sur 5 époques
appareil = "cuda" if torch.cuda.is_available() else "cpu"            # modele.to(appareil), xb.to(appareil)
torch.save(modele.state_dict(), "modele.pt")
~~~
<p>Le même réseau que dans Keras (9 610 paramètres), la même exactitude à quelques points près. Ce qui change, c'est qui écrit la boucle.</p>
<p><strong>Pièges.</strong> Oublier @@optimiseur.zero_grad()@@ (les gradients s'accumulent) ; appliquer une softmax avant @@CrossEntropyLoss@@ (elle en applique déjà une : double softmax) ; oublier @@model.eval()@@ avant l'évaluation (dropout actif, BatchNorm qui met à jour ses statistiques) ; mélanger un modèle sur GPU et des données sur processeur (erreur « Expected all tensors to be on the same device ») ; permuter les axes des images en passant de Keras à PyTorch.</p>`,
    quiz: [
      { q: "Que se passe-t-il si on oublie optimiseur.zero_grad() dans une boucle PyTorch ?", options: ["Rien", "Les gradients de chaque lot s'ajoutent à ceux des lots précédents : les pas deviennent faux et de plus en plus grands", "Le modèle ne s'entraîne plus du tout", "PyTorch lève une erreur"], answer: 1, explain: "PyTorch accumule les gradients dans .grad par conception (utile pour simuler de grands lots) ; il faut les remettre à zéro à chaque pas." },
      { q: "Pourquoi un modèle PyTorch de classification renvoie-t-il des logits plutôt que des probabilités ?", options: ["Par habitude", "nn.CrossEntropyLoss combine log-softmax et log-vraisemblance de façon numériquement stable à partir des logits ; ajouter une softmax avant la fausserait", "Pour gagner de la mémoire", "Parce que la softmax n'existe pas en PyTorch"], answer: 1, explain: "C'est le même principe que from_logits=True dans Keras : on laisse la perte calculer la softmax." },
      { q: "À quoi servent model.eval() et torch.no_grad() à l'évaluation ?", options: ["À rien, c'est cosmétique", "eval() désactive le dropout et fige BatchNorm ; no_grad() évite d'enregistrer le graphe, ce qui économise mémoire et temps", "À sauvegarder le modèle", "À passer sur GPU"], answer: 1, explain: "Ce sont deux choses différentes : le comportement des couches (eval) et l'enregistrement des opérations pour la différentiation (no_grad)." }
    ],
    challenge: {
      prompt: PY`<p>Écris le cœur d'un autograd, comme celui de PyTorch, en Python pur : une classe @@Valeur(donnee)@@ avec un attribut @@grad@@ (0 au départ), les opérations @@+@@ et @@*@@ entre deux @@Valeur@@, une méthode @@tanh()@@, et @@backward()@@ qui calcule le gradient de la valeur par rapport à toutes celles dont elle dépend (règle de la chaîne, parcours du graphe dans l'ordre topologique inverse, gradients accumulés quand une valeur sert plusieurs fois).</p>`,
      starter: "import math\n\nclass Valeur:\n    def __init__(self, donnee, parents=()):\n        self.donnee, self.grad, self.parents = donnee, 0.0, parents\n        self._arriere = lambda: None\n\n    def __add__(self, autre):\n        return Valeur(self.donnee + autre.donnee, (self, autre))\n\n    def __mul__(self, autre):\n        return Valeur(self.donnee * autre.donnee, (self, autre))\n\n    def tanh(self):\n        return Valeur(math.tanh(self.donnee), (self,))\n\n    def backward(self):\n        self.grad = 1.0\n",
      solution: PY`import math

class Valeur:
    def __init__(self, donnee, parents=()):
        self.donnee, self.grad, self.parents = donnee, 0.0, parents
        self._arriere = lambda: None

    def __add__(self, autre):
        sortie = Valeur(self.donnee + autre.donnee, (self, autre))
        def arriere():
            self.grad += sortie.grad
            autre.grad += sortie.grad
        sortie._arriere = arriere
        return sortie

    def __mul__(self, autre):
        sortie = Valeur(self.donnee * autre.donnee, (self, autre))
        def arriere():
            self.grad += autre.donnee * sortie.grad
            autre.grad += self.donnee * sortie.grad
        sortie._arriere = arriere
        return sortie

    def tanh(self):
        t = math.tanh(self.donnee)
        sortie = Valeur(t, (self,))
        def arriere():
            self.grad += (1 - t ** 2) * sortie.grad
        sortie._arriere = arriere
        return sortie

    def backward(self):
        ordre, vus = [], set()
        def visiter(v):
            if id(v) not in vus:
                vus.add(id(v))
                for p in v.parents:
                    visiter(p)
                ordre.append(v)
        visiter(self)
        self.grad = 1.0
        for v in reversed(ordre):
            v._arriere()`,
      tests: PY`x, y = Valeur(2.0), Valeur(-3.0)
f = x * y + x * x                     # x sert trois fois : gradients à accumuler
f.backward()
print(f.donnee, x.grad, y.grad)
a, b = Valeur(0.5), Valeur(-1.0)
g = (a * b + a).tanh()
g.backward()
import math
t = math.tanh(0.5 * -1.0 + 0.5)
print(round(g.donnee, 4), round(a.grad, 4), round(b.grad, 4), a.grad == (1 - t ** 2) * (-1.0 + 1.0))`,
      expected: "-2.0 1.0 2.0\n0.0 0.0 0.5 True",
      hint: "Chaque opération crée une sortie et lui attache une fonction _arriere qui ajoute (+=) sa contribution au gradient de ses parents. backward trie le graphe (parcours en profondeur) puis appelle _arriere de la sortie vers les feuilles."
    }
  },
  {
    id: "dl-37", section: "Pratique et projet", title: "Compresser un modèle : élagage et distillation", xp: 120, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un modèle entraîné contient beaucoup de redondance. Trois techniques la retirent pour le déployer sur un téléphone, une carte embarquée ou un serveur moins cher : la <strong>quantification</strong> (des nombres sur 8 bits au lieu de 32, leçons dl-17 et dl-18), l'<strong>élagage</strong> (pruning, mettre à zéro les poids inutiles) et la <strong>distillation</strong> (entraîner un petit modèle à imiter un grand).</p>
<p><strong>Formalisation.</strong></p>
~~~text
élagage par magnitude   mettre à 0 la fraction s des poids de plus petite valeur absolue (s = taux de parcimonie)
                        progressif pendant l'entraînement (s passe de 0 à 0,9 en plusieurs étapes, avec réentraînement)
                        gain réel seulement avec un format creux ou un matériel qui saute les zéros ; sinon, gain à la compression
distillation            (Hinton et al., 2015) l'élève apprend les probabilités « adoucies » du professeur :
                        p_i = exp(z_i / T) / Σ_j exp(z_j / T),  T > 1 révèle les ressemblances entre classes
                        (un 4 qui ressemble un peu à un 9) ; perte = α · CE(étiquettes) + (1 − α) · T² · KL(professeur ‖ élève)
quantification          int8 : 4 fois plus petit, souvent plus rapide ; quelques dixièmes de point de perte
~~~
<p>Un professeur de 85 000 paramètres, puis élagué sans réentraînement :</p>
~~~py
${CHIFFRES}
X_tr, y_tr, X_te, y_te = X[:1400], y[:1400], X[1400:], y[1400:]
exactitude = lambda m: np.mean(np.argmax(m.predict(X_te, verbose=0), axis=1) == y_te)

keras.utils.set_random_seed(0)
logits = keras.Sequential([keras.Input(shape=(64,)), layers.Dense(256, activation="relu"), layers.Dense(256, activation="relu"), layers.Dense(10)])
professeur = keras.Sequential([keras.Input(shape=(64,)), *logits.layers, layers.Activation("softmax")])   # mêmes couches, plus la softmax
professeur.compile(optimizer="adam", loss="sparse_categorical_crossentropy")
professeur.fit(X_tr, y_tr, epochs=20, verbose=0)
print(f"professeur : {professeur.count_params()} paramètres, exactitude {exactitude(professeur):.3f}")

poids_initiaux = professeur.get_weights()
for fraction in (0.5, 0.8, 0.9, 0.95):
    poids = [w.copy() for w in poids_initiaux]
    for i in range(0, len(poids), 2):                                   # matrices de poids seulement, pas les biais
        poids[i][np.abs(poids[i]) < np.quantile(np.abs(poids[i]), fraction)] = 0
    professeur.set_weights(poids)
    print(f"élagage de {fraction:.0%} des poids : exactitude {exactitude(professeur):.3f}")
professeur.set_weights(poids_initiaux)
~~~
<p>On retire la moitié des poids sans presque rien perdre, 80 % en perdant quelques points ; au-delà, sans réentraînement, le modèle s'effondre. L'élagage progressif, qui réentraîne entre deux étapes, tient de bien plus fortes parcimonies.</p>
<p><strong>La distillation</strong>, avec seulement 200 exemples pour l'élève (le professeur a vu tout le jeu) :</p>
~~~py
${CHIFFRES}
X_tr, y_tr, X_te, y_te = X[:1400], y[:1400], X[1400:], y[1400:]
keras.utils.set_random_seed(0)
logits = keras.Sequential([keras.Input(shape=(64,)), layers.Dense(256, activation="relu"), layers.Dense(256, activation="relu"), layers.Dense(10)])
professeur = keras.Sequential([keras.Input(shape=(64,)), *logits.layers, layers.Activation("softmax")])
professeur.compile(optimizer="adam", loss="sparse_categorical_crossentropy")
professeur.fit(X_tr, y_tr, epochs=20, verbose=0)

def adoucir(z, T):
    e = np.exp((z - z.max(axis=1, keepdims=True)) / T)
    return e / e.sum(axis=1, keepdims=True)
z = logits.predict(X_tr[:200], verbose=0).astype(float)
print("exemple : probabilités à T = 1", adoucir(z[:1], 1).round(3).ravel().tolist())
print("          probabilités à T = 4", adoucir(z[:1], 4).round(3).ravel().tolist())
for nom, cibles in [("étiquettes seules", keras.utils.to_categorical(y_tr[:200], 10)), ("distillation, T = 4", adoucir(z, 4))]:
    keras.utils.set_random_seed(0)
    eleve = keras.Sequential([keras.Input(shape=(64,)), layers.Dense(16, activation="relu"), layers.Dense(10, activation="softmax")])
    eleve.compile(optimizer="adam", loss="categorical_crossentropy")          # des probabilités comme cibles
    eleve.fit(X_tr[:200], cibles, epochs=60, verbose=0)
    print(f"élève de {eleve.count_params()} paramètres ({nom}) : exactitude {np.mean(np.argmax(eleve.predict(X_te, verbose=0), axis=1) == y_te):.3f}")
~~~
<p>L'élève, 70 fois plus petit que le professeur, gagne un à trois points quand il apprend les probabilités adoucies plutôt que les seules étiquettes : à T = 4, la sortie du professeur dit aussi à quelles autres classes l'exemple ressemble. C'est ainsi qu'on obtient les petits modèles de langage à partir des grands (module 3).</p>
<p><strong>Les outils.</strong> TensorFlow Model Optimization (@@tensorflow-model-optimization@@ 0.8.1) fournit l'élagage progressif et l'entraînement conscient de la quantification ; vérifié dans son code, il s'appuie sur Keras 2 (@@tf_keras@@) et non sur Keras 3 : il faut construire le modèle avec @@tf_keras@@. Avec PyTorch : @@torch.nn.utils.prune@@ et @@torch.ao.quantization@@. Pour la quantification post-entraînement avec LiteRT, voir la leçon dl-18.</p>
<p><strong>Pièges.</strong> Mesurer le gain d'un élagage à la taille du fichier non compressé (les zéros prennent autant de place) ; élaguer d'un coup 90 % des poids ; distiller avec un professeur mal calibré ; comparer un élève distillé et un élève classique entraînés sur des données différentes ; oublier de mesurer la latence réelle sur l'appareil cible.</p>`,
    quiz: [
      { q: "On met à zéro 90 % des poids d'un modèle, mais son fichier .keras a la même taille. Pourquoi ?", options: ["L'élagage n'a pas marché", "Les zéros sont stockés comme les autres nombres dans un format dense ; le gain vient d'un format creux, de la compression du fichier ou d'un matériel qui saute les zéros", "Keras restaure les poids", "Les biais prennent toute la place"], answer: 1, explain: "Un tableau dense de float32 fait la même taille quelle que soit sa valeur. Compressé (zip), un fichier plein de zéros devient bien plus petit." },
      { q: "Pourquoi la distillation utilise-t-elle une température T > 1 ?", options: ["Pour accélérer l'entraînement", "Pour adoucir les probabilités du professeur et révéler les ressemblances entre classes (les « connaissances sombres »), invisibles quand il donne 0,99 à la bonne classe", "Pour éviter le surapprentissage du professeur", "Parce que la softmax l'exige"], answer: 1, explain: "À T = 1, la sortie est presque une étiquette ; à T = 4, les petites probabilités deviennent informatives pour l'élève." },
      { q: "Quelle technique réduit la taille d'un modèle d'un facteur 4 en changeant seulement la façon de stocker les nombres ?", options: ["La distillation", "La quantification en int8 : 8 bits au lieu de 32", "L'élagage", "Le dropout"], answer: 1, explain: "Chaque poids passe de 4 octets à 1 ; une échelle et un point zéro par tenseur (ou par canal) permettent de revenir aux valeurs réelles." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@elaguer(poids, fraction)@@ : pour une liste de tableaux NumPy (alternativement noyau, biais, noyau, biais…, comme @@get_weights()@@ d'un réseau dense), renvoie une nouvelle liste où, dans chaque <strong>noyau</strong> (indices pairs), les poids de valeur absolue strictement inférieure au quantile @@fraction@@ des valeurs absolues de ce noyau sont mis à 0 ; les biais sont recopiés tels quels et les tableaux d'entrée ne sont pas modifiés. Puis @@parcimonie(poids)@@ : la part de zéros parmi tous les éléments des noyaux.</p>`,
      starter: "import numpy as np\n\ndef elaguer(poids, fraction):\n    for w in poids:\n        w[np.abs(w) < fraction] = 0\n    return poids\n\ndef parcimonie(poids):\n    return 0.0\n",
      solution: PY`import numpy as np

def elaguer(poids, fraction):
    sortie = [w.copy() for w in poids]
    for i in range(0, len(sortie), 2):
        seuil = np.quantile(np.abs(sortie[i]), fraction)
        sortie[i][np.abs(sortie[i]) < seuil] = 0
    return sortie

def parcimonie(poids):
    noyaux = poids[0::2]
    return sum(int(np.sum(w == 0)) for w in noyaux) / sum(w.size for w in noyaux)`,
      tests: PY`import numpy as np
rng = np.random.default_rng(0)
poids = [rng.normal(size=(10, 20)), rng.normal(size=20), rng.normal(size=(20, 5)), rng.normal(size=5)]
copie = [w.copy() for w in poids]
e = elaguer(poids, 0.75)
print(round(parcimonie(e), 2), all(np.array_equal(a, b) for a, b in zip(poids, copie)), np.array_equal(e[1], poids[1]))
print(parcimonie(elaguer(poids, 0.0)), parcimonie([np.array([[0.0, 1.0], [2.0, 0.0]]), np.zeros(2)]))`,
      expected: "0.75 True True\n0.0 0.5",
      hint: "Copie chaque tableau avant de le modifier. Le seuil d'un noyau est np.quantile(np.abs(w), fraction) ; les biais sont aux indices impairs. Pour la parcimonie, ne compte que les noyaux, poids[0::2]."
    }
  },
  {
    id: "dl-38", section: "Pratique et projet", title: "Mini-projet : un réseau tabulaire pour le scoring (jalon J2)", xp: 200, setup: LAB,
    theory: PY`<p><strong>Le problème.</strong> Le jalon J1 du fil rouge (leçon mc-32) a donné une régression logistique sur German Credit : AUC de validation croisée 0,792 ± 0,024, seuil de coût 0,15. Le <strong>jalon J2</strong> pose la question qu'un comité technique posera : un réseau de neurones fait-il mieux ? On y répond dans les mêmes conditions (même jeu de développement, mêmes plis, même métrique), avec ce que le module 2 a appris : des plongements pour les variables catégorielles (dl-30), l'API fonctionnelle à plusieurs entrées (dl-26), le dropout et l'arrêt précoce (dl-12, dl-24).</p>
<p><strong>L'architecture.</strong> Les 7 variables numériques, normalisées, entrent telles quelles ; chacune des 13 variables catégorielles a son entrée et son plongement de dimension 3 (au lieu d'un encodage one-hot) ; tout est concaténé, puis une couche dense de 32 neurones avec dropout.</p>
~~~py
${CREDIT}

def reseau(vocab):
    entree_num = keras.Input(shape=(len(nombres),), name="nombres")
    entrees, parties = [entree_num], [entree_num]
    for c in categories:
        e = keras.Input(shape=(1,), name=c)
        entrees.append(e)
        parties.append(layers.Flatten()(layers.Embedding(len(vocab[c]) + 1, 3)(e)))   # un plongement par variable
    h = layers.Dropout(0.3)(layers.Dense(32, activation="relu")(layers.Concatenate()(parties)))
    m = keras.Model(entrees, layers.Dense(1, activation="sigmoid")(h))
    m.compile(optimizer=keras.optimizers.Adam(0.003), loss="binary_crossentropy")
    return m

aucs, hors_pli = [], np.zeros(len(y_dev))
for k, (tr, va) in enumerate(StratifiedKFold(5, shuffle=True, random_state=0).split(X_dev, y_dev)):   # les plis du jalon J1
    vocab, (A, B) = preparer(X_dev.iloc[tr], X_dev.iloc[va])
    keras.utils.set_random_seed(k)
    m = reseau(vocab)
    arret = keras.callbacks.EarlyStopping(monitor="val_loss", patience=10, restore_best_weights=True)
    m.fit(A, y_dev[tr], validation_split=0.2, epochs=200, verbose=0, callbacks=[arret])
    hors_pli[va] = m.predict(B, verbose=0).ravel()
    aucs.append(roc_auc_score(y_dev[va], hors_pli[va]))
print(f"réseau : {m.count_params()} paramètres, AUC {np.mean(aucs):.3f} ± {np.std(aucs):.3f}   (régression logistique du jalon J1 : 0,792 ± 0,024)")

cout = lambda p, s: (5 * np.sum((p < s) & (y_dev == 1)) + np.sum((p >= s) & (y_dev == 0))) / len(y_dev)
seuils = np.round(np.arange(0.05, 0.95, 0.01), 2)
s = seuils[np.argmin([cout(hors_pli, s) for s in seuils])]
print(f"seuil de coût hors pli {s}, coût moyen {cout(hors_pli, s):.3f}   (J1 : seuil 0,15, coût 0,494)")
~~~
<p>Résultat : une AUC d'environ 0,79, à égalité avec la régression logistique ; l'écart est bien plus petit que la variabilité entre plis. Sur 800 lignes de données tabulaires, c'est la conclusion attendue : les réseaux de neurones ne battent pas, en général, les modèles linéaires bien réglés ou le gradient boosting sur ce type de données (voir Grinsztajn et al., 2022, « Why do tree-based models still outperform deep learning on tabular data? »). On garde donc la régression logistique pour la production, et on le justifie avec ces chiffres. Le réseau n'est pas perdu pour autant : ses plongements résument chaque modalité en 3 nombres, réutilisables ailleurs.</p>
<p><strong>Livrables du jalon J2</strong> (page Projets) : le réseau, évalué sur les mêmes plis que J1 ; un tableau comparatif (AUC moyenne ± écart-type, coût au seuil choisi hors pli) ; une conclusion argumentée, même si le réseau ne gagne pas ; le score de test seulement pour le modèle retenu, une seule fois.</p>
<p><strong>Pour aller plus loin.</strong> Remplacer la dimension 3 des plongements par la règle empirique min(50, (modalités + 1) / 2) ; ajouter BatchNorm ; moyenner plusieurs graines ; essayer un empilement (stacking, leçon mc-17) du réseau et de la logistique ; regarder les plongements appris de la variable « objet » du crédit.</p>`,
    quiz: [
      { q: "Le réseau obtient une AUC de 0,787 ± 0,023, la logistique 0,792 ± 0,024. Quel modèle mettre en production ?", options: ["Le réseau, plus moderne", "La régression logistique : à performance indiscernable, elle est plus simple, plus rapide, explicable et mieux calibrée", "Aucun", "Le meilleur sur le jeu de test"], answer: 1, explain: "L'écart est 5 fois plus petit que la variabilité entre plis. Choisir sur le test reviendrait à régler sur le test." },
      { q: "Pourquoi un plongement plutôt qu'un encodage one-hot pour une variable catégorielle dans un réseau ?", options: ["C'est obligatoire", "Le plongement apprend une représentation dense et courte, où des modalités qui se comportent pareil sont proches ; utile quand il y a beaucoup de modalités", "Il est plus rapide à calculer", "Il supprime les valeurs manquantes"], answer: 1, explain: "Avec 4 à 10 modalités, le gain est faible ; avec des milliers (codes postaux, produits), le plongement évite des milliers de colonnes." },
      { q: "Pourquoi évaluer le réseau sur exactement les mêmes plis que la régression logistique du jalon J1 ?", options: ["Pour gagner du temps", "Pour que l'écart mesuré vienne des modèles et non du hasard du découpage", "Parce que StratifiedKFold l'impose", "Ce n'est pas nécessaire"], answer: 1, explain: "Avec 800 lignes, changer de découpage peut déplacer l'AUC de plusieurs centièmes : on compare sur les mêmes plis (même random_state)." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@construire(vocab, n_nombres)@@ qui renvoie un modèle Keras <strong>compilé</strong> (perte @@binary_crossentropy@@) avec l'API fonctionnelle : une entrée de @@n_nombres@@ valeurs, puis une entrée de forme (1,) par variable catégorielle de @@vocab@@ (dans l'ordre du dictionnaire), chacune avec un plongement de dimension 3 (taille du vocabulaire + 1 lignes), aplati ; tout est concaténé, puis Dense(16, relu) et une sortie sigmoïde. Les tests l'entraînent sur le jeu de développement de German Credit et vérifient son AUC sur des données qu'il n'a pas vues.</p>`,
      starter: "import keras\nfrom keras import layers\n\ndef construire(vocab, n_nombres):\n    e = keras.Input(shape=(n_nombres,))\n    m = keras.Model(e, layers.Dense(1, activation=\"sigmoid\")(e))\n    m.compile(optimizer=\"adam\", loss=\"binary_crossentropy\")\n    return m\n",
      solution: PY`import keras
from keras import layers

def construire(vocab, n_nombres):
    entree = keras.Input(shape=(n_nombres,))
    entrees, parties = [entree], [entree]
    for c in vocab:
        e = keras.Input(shape=(1,))
        entrees.append(e)
        parties.append(layers.Flatten()(layers.Embedding(len(vocab[c]) + 1, 3)(e)))
    h = layers.Dense(16, activation="relu")(layers.Concatenate()(parties))
    m = keras.Model(entrees, layers.Dense(1, activation="sigmoid")(h))
    m.compile(optimizer=keras.optimizers.Adam(0.003), loss="binary_crossentropy")
    return m`,
      tests: PY`${CREDIT}
vocab, (A, B) = preparer(X_dev, X_test)
keras.utils.set_random_seed(0)
m = construire(vocab, len(nombres))
print(len(m.inputs), sum(type(c).__name__ == "Embedding" for c in m.layers))
arret = keras.callbacks.EarlyStopping(monitor="val_loss", patience=10, restore_best_weights=True)
m.fit(A, y_dev, validation_split=0.2, epochs=200, verbose=0, callbacks=[arret])
print(roc_auc_score(y_test, m.predict(B, verbose=0).ravel()) > 0.72)`,
      expected: "14 13\nTrue",
      hint: "Une liste d'entrées : d'abord keras.Input(shape=(n_nombres,)), puis une keras.Input(shape=(1,)) par clé de vocab, chacune suivie de Embedding(len(vocab[c]) + 1, 3) et Flatten. Concatenate, Dense(16, relu), Dense(1, sigmoid), et n'oublie pas compile."
    }
  }
];
