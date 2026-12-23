/* Cours Deep learning — chapitre « Architectures convolutives » (module 2 de la section IA, fragment 2b, #258) :
   pas, remplissage, champ récepteur et pooling global ; API fonctionnelle et connexions résiduelles ; détection
   d'objets et segmentation. Dans le navigateur, « keras » est minikeras ; la CI vérifie les solutions avec le vrai
   TensorFlow (scripts/verifier_tf.mjs) et la parité numérique des couches (tests/tf). */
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

export default [
  {
    id: "dl-25", section: "Architectures convolutives", title: "Convolutions : pas, remplissage, champ récepteur, pooling global", xp: 120, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> La leçon dl-13 a présenté la convolution (un petit filtre qui glisse sur l'image) et le max pooling. Quatre réglages décident de ce que voit chaque neurone et de la taille des cartes : la taille du filtre, le <strong>pas</strong> (stride, de combien de pixels le filtre avance), le <strong>remplissage</strong> (padding, des zéros ajoutés autour), et la façon de résumer la carte finale avant la classification.</p>
<p><strong>Formalisation.</strong></p>
~~~text
taille de sortie (par axe), entrée n, filtre k, pas s :
  padding="valid"   ⌊(n − k) / s⌋ + 1          aucun zéro ajouté
  padding="same"    ⌈n / s⌉                      TensorFlow ajoute max((sortie − 1)·s + k − n, 0) zéros,
                                                 la moitié (arrondie en bas) avant, le reste après
paramètres d'un Conv2D       k_h · k_w · C_entrée · C_sortie + C_sortie      (indépendant de la taille de l'image)
champ récepteur              r₀ = 1 ;  r_l = r_{l−1} + (k_l − 1) · Π_{i<l} s_i
                             la zone de l'image d'entrée qui influence un neurone de la couche l
pooling global (GAP)         (n, h, w, C) → (n, C) : la moyenne de chaque carte
~~~
~~~py
import keras
from keras import layers

for k, s, pad in [(3, 1, "valid"), (3, 1, "same"), (3, 2, "same"), (3, 2, "valid"), (5, 2, "same"), (1, 1, "valid")]:
    m = keras.Sequential([keras.Input(shape=(28, 28, 3)), layers.Conv2D(16, k, strides=s, padding=pad)])
    print(f"filtre {k}×{k}, pas {s}, {pad:5s} → sortie {m.output_shape}, {m.count_params()} paramètres")
~~~
<p>Un pas de 2 divise la résolution par deux, comme un pooling, mais avec des poids appris : les architectures récentes (ResNet, MobileNet) l'utilisent à la place du max pooling. Le filtre 1×1 ne regarde aucun voisin : il mélange les canaux, pour réduire ou augmenter leur nombre à faible coût.</p>
<p><strong>Le champ récepteur grandit vite avec le pas.</strong> Trois convolutions 3×3 à pas 1 voient 7×7 pixels ; avec un pas de 2 à chaque couche, 15×15. Deux 3×3 empilées voient autant qu'une 5×5 (5×5 pixels) avec 18 poids par canal au lieu de 25, et une non-linéarité de plus : c'est l'idée de VGG.</p>
<p><strong>Aplatir ou moyenner.</strong> Avant la couche de classification, @@Flatten@@ garde la position de chaque activation ; @@GlobalAveragePooling2D@@ (GAP) ne garde que la moyenne de chaque carte : beaucoup moins de paramètres, et un réseau qui accepte des images de n'importe quelle taille.</p>
~~~py
${CHIFFRES}
X = X.reshape(-1, 8, 8, 1)

def cnn(tete, nom):
    keras.utils.set_random_seed(0)
    m = keras.Sequential([keras.Input(shape=(8, 8, 1)), layers.Conv2D(16, 3, padding="same", activation="relu"),
                          layers.Conv2D(32, 3, strides=2, padding="same", activation="relu"), *tete,
                          layers.Dense(10, activation="softmax")])
    m.compile(optimizer=keras.optimizers.Adam(0.003), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    h = m.fit(X[:1500], y[:1500], validation_data=(X[1500:], y[1500:]), epochs=4, verbose=0)
    print(f"{nom:22s} {m.count_params():6d} paramètres   validation {h.history['val_accuracy'][-1]:.2f}")

cnn([layers.Flatten(), layers.Dense(64, activation="relu")], "Flatten + Dense(64)")
cnn([layers.Flatten()], "Flatten")
cnn([layers.GlobalAveragePooling2D()], "GlobalAveragePooling")
~~~
<p>Sur ces chiffres de 8×8 pixels, la moyenne globale divise les paramètres par 2 à 7, mais coûte 20 à 30 points : après deux couches, chaque carte ne fait que 4×4 et ses neurones ne voient que 5×5 pixels, si bien que la position d'un trait compte encore et que la moyenne l'efface. Dans un réseau profond sur des images de 224×224 (ResNet, EfficientNet), les dernières cartes encodent déjà « quoi » plutôt que « où », et la moyenne globale est la règle.</p>
<p><strong>Comparaison.</strong></p>
<table><tr><th>Opération</th><th>Réduit la taille</th><th>Paramètres</th><th>Usage</th></tr>
<tr><td>max pooling 2×2</td><td>÷ 2</td><td>aucun</td><td>CNN classiques (LeNet, VGG)</td></tr>
<tr><td>convolution à pas 2</td><td>÷ 2</td><td>appris</td><td>ResNet, MobileNet, YOLO</td></tr>
<tr><td>convolution 1×1</td><td>non</td><td>C_entrée · C_sortie</td><td>changer le nombre de canaux (goulot d'étranglement)</td></tr>
<tr><td>convolution séparable en profondeur (@@SeparableConv2D@@, @@DepthwiseConv2D@@)</td><td>au choix</td><td>environ k² · C + C · C′ au lieu de k² · C · C′</td><td>MobileNet, réseaux embarqués</td></tr>
<tr><td>dilatation (@@dilation_rate@@)</td><td>non</td><td>inchangés</td><td>élargir le champ récepteur sans réduire (segmentation)</td></tr></table>
<p><strong>Pièges.</strong> Oublier @@padding="same"@@ et voir les cartes rétrécir à chaque couche ; supposer qu'un réseau à pas 1 « voit » toute l'image (calculer le champ récepteur) ; mettre une couche dense énorme après un @@Flatten@@ de grandes cartes (des millions de paramètres) ; confondre les formats (lot, hauteur, largeur, canaux) de Keras et (lot, canaux, hauteur, largeur) de PyTorch.</p>`,
    quiz: [
      { q: "Entrée 32×32, Conv2D de filtre 3, pas 2, padding=\"same\". Taille de sortie ?", options: ["15×15", "16×16 : en « same », la sortie vaut ⌈32/2⌉", "30×30", "32×32"], answer: 1, explain: "En « same », TensorFlow choisit le remplissage pour que la sortie fasse ⌈n/s⌉. En « valid », ce serait ⌊(32 − 3)/2⌋ + 1 = 15." },
      { q: "Combien de paramètres a Conv2D(64, 3) appliquée à une entrée de 32 canaux ?", options: ["576", "18 496 : 3 × 3 × 32 × 64 poids + 64 biais", "2 048", "Cela dépend de la taille de l'image"], answer: 1, explain: "Le filtre est partagé sur toute l'image : le nombre de paramètres ne dépend que de k, C_entrée et C_sortie." },
      { q: "Pourquoi remplacer Flatten par GlobalAveragePooling2D dans un grand réseau ?", options: ["Pour augmenter l'exactitude à coup sûr", "Pour réduire fortement les paramètres de la tête et accepter des images de taille quelconque, quand les dernières cartes encodent le contenu plutôt que la position", "Parce que Flatten n'existe plus", "Pour ajouter de la non-linéarité"], answer: 1, explain: "Flatten fait dépendre la tête de la taille des cartes et multiplie les poids ; la moyenne globale résume chaque carte en un nombre." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@taille_sortie(n, k, s, padding)@@ qui donne la taille de sortie d'une convolution ou d'un pooling sur un axe, avec les conventions de Keras (@@"valid"@@ ou @@"same"@@). Puis @@champ_recepteur(couches)@@, où @@couches@@ est une liste de couples (k, s) dans l'ordre : la taille du champ récepteur d'un neurone de la dernière couche. Les tests comparent tes tailles à de vraies couches Keras.</p>`,
      starter: "def taille_sortie(n, k, s, padding):\n    return n - k + 1\n\ndef champ_recepteur(couches):\n    return sum(k for k, s in couches)\n",
      solution: PY`def taille_sortie(n, k, s, padding):
    if padding == "same":
        return -(-n // s)
    return (n - k) // s + 1

def champ_recepteur(couches):
    r, saut = 1, 1
    for k, s in couches:
        r += (k - 1) * saut
        saut *= s
    return r`,
      tests: PY`import keras
from keras import layers
ok = True
for n in (7, 8, 28, 31):
    for k, s, pad in [(3, 1, "valid"), (3, 2, "same"), (5, 3, "same"), (2, 2, "valid"), (4, 2, "valid"), (3, 1, "same")]:
        m = keras.Sequential([keras.Input(shape=(n, n, 1)), layers.Conv2D(1, k, strides=s, padding=pad)])
        ok = ok and m.output_shape[1] == taille_sortie(n, k, s, pad)
print(ok)
print(champ_recepteur([(3, 1)] * 3), champ_recepteur([(3, 2)] * 3), champ_recepteur([(7, 2), (3, 2), (3, 1), (3, 1)]))`,
      expected: "True\n7 15 27",
      hint: "En « same », la sortie est le plafond de n / s : -(-n // s). Pour le champ récepteur, garde le produit des pas précédents (le « saut » entre deux neurones voisins, mesuré en pixels d'entrée) et ajoute (k − 1) × saut à chaque couche."
    }
  },
  {
    id: "dl-26", section: "Architectures convolutives", title: "API fonctionnelle et connexions résiduelles (ResNet)", xp: 130, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> @@Sequential@@ empile des couches en file. Beaucoup d'architectures ne sont pas des files : deux entrées (une image et des métadonnées), deux branches qui se rejoignent, ou une <strong>connexion résiduelle</strong> (skip connection) qui ajoute l'entrée d'un bloc à sa sortie. L'<strong>API fonctionnelle</strong> de Keras décrit ces graphes : on appelle chaque couche sur un tenseur symbolique, puis on déclare les entrées et la sortie.</p>
~~~py
import keras
from keras import layers

image = keras.Input(shape=(8, 8, 1), name="image")
infos = keras.Input(shape=(3,), name="infos")                    # par exemple âge, taille, poids
x = layers.Conv2D(8, 3, padding="same", activation="relu")(image)
x = layers.GlobalAveragePooling2D()(x)
z = layers.Concatenate()([x, layers.Dense(4, activation="relu")(infos)])
sortie = layers.Dense(1, activation="sigmoid")(z)
modele = keras.Model(inputs=[image, infos], outputs=sortie)
print([type(c).__name__ for c in modele.layers])
print("paramètres :", modele.count_params(), "| sortie :", modele.output_shape)
~~~
<p>On l'entraîne comme les autres, en passant une liste de tableaux : @@modele.fit([images, infos], y)@@. La liste @@modele.layers@@ contient aussi les couches d'entrée.</p>
<p><strong>Formalisation de la connexion résiduelle</strong> (He et al., 2015, ResNet) :</p>
~~~text
bloc classique           y = F(x)
bloc résiduel            y = x + F(x)           F apprend une correction (le « résidu ») de l'identité
gradient                 ∂y/∂x = I + ∂F/∂x      le terme I laisse passer le gradient intact, quelle que soit la profondeur
dimensions               x et F(x) doivent avoir la même forme ; sinon une projection : y = W x + F(x) (Conv 1×1, pas 2)
pré-normalisation        y = x + F(LayerNorm(x))     (transformers, réseaux denses profonds)
bloc ResNet (vision)     y = relu(x + BN(Conv(relu(BN(Conv(x))))))
~~~
<p>L'expérience décisive : 25 blocs de deux couches denses (51 couches denses en tout), avec ou sans la connexion. Les deux réseaux ont exactement les mêmes couches et les mêmes paramètres ; seul l'@@Add@@ change.</p>
~~~py
${CHIFFRES}

def reseau(residuel, blocs=25):
    keras.utils.set_random_seed(0)
    entree = keras.Input(shape=(64,))
    x = layers.Dense(32)(entree)
    for _ in range(blocs):
        h = layers.LayerNormalization()(x)
        h = layers.Dense(32, activation="relu", kernel_initializer="he_normal")(h)
        h = layers.Dense(32, kernel_initializer="he_normal")(h)
        x = layers.Add()([x, h]) if residuel else h                 # la seule différence
    m = keras.Model(entree, layers.Dense(10, activation="softmax")(layers.LayerNormalization()(x)))
    m.compile(optimizer=keras.optimizers.Adam(0.001), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    h = m.fit(X[:1500], y[:1500], validation_data=(X[1500:], y[1500:]), epochs=4, verbose=0)
    return h.history["val_accuracy"][-1], m.count_params()

for residuel in (False, True):
    exactitude, n = reseau(residuel)
    print(f"{'résiduel' if residuel else 'simple  '} : {n} paramètres, exactitude de validation {exactitude:.2f}")
~~~
<p>Le réseau simple reste au hasard (0,1 à 0,2) malgré la normalisation, l'initialisation de He et Adam ; le réseau résiduel atteint 0,9 à 0,96. C'est le résultat qui a permis les réseaux de 50, 100 puis 1 000 couches, et c'est la même structure qu'on retrouve dans chaque couche d'un transformer.</p>
<p><strong>Un vrai bloc ResNet</strong>, avec projection quand la taille change :</p>
~~~py
import keras
from keras import layers

def bloc_resnet(x, filtres, pas=1):
    h = layers.Conv2D(filtres, 3, strides=pas, padding="same", use_bias=False)(x)
    h = layers.Activation("relu")(layers.BatchNormalization()(h))
    h = layers.BatchNormalization()(layers.Conv2D(filtres, 3, padding="same", use_bias=False)(h))
    raccourci = x
    if pas != 1 or x.shape[-1] != filtres:                         # projection : même forme des deux côtés de l'Add
        raccourci = layers.BatchNormalization()(layers.Conv2D(filtres, 1, strides=pas, use_bias=False)(x))
    return layers.Activation("relu")(layers.Add()([h, raccourci]))

entree = keras.Input(shape=(32, 32, 3))
x = layers.Conv2D(16, 3, padding="same", activation="relu")(entree)
for filtres, pas in [(16, 1), (16, 1), (32, 2), (32, 1), (64, 2), (64, 1)]:
    x = bloc_resnet(x, filtres, pas)
modele = keras.Model(entree, layers.Dense(10, activation="softmax")(layers.GlobalAveragePooling2D()(x)))
print("couches :", len(modele.layers), "| paramètres :", modele.count_params(), "| sortie :", modele.output_shape)
~~~
<p>C'est un ResNet-14 pour des images de 32×32 (CIFAR-10). Keras fournit les ResNet complets pré-entraînés (@@keras.applications.ResNet50@@, leçon dl-14), à charger avec TensorFlow sur ta machine.</p>
<p><strong>Pièges.</strong> Additionner deux tenseurs de formes différentes (il faut une projection) ; réutiliser par erreur un tenseur intermédiaire et créer un autre graphe que prévu (vérifier avec @@modele.summary()@@, colonne « Connected to ») ; croire que la connexion résiduelle sert seulement aux très grands réseaux : dès 20 couches, elle change tout. Dans le navigateur, Boucle ne gère pas les couches partagées (une même couche appelée deux fois) ; Keras, si.</p>`,
    quiz: [
      { q: "Pourquoi une connexion résiduelle facilite-t-elle l'entraînement d'un réseau très profond ?", options: ["Elle ajoute des paramètres", "Le gradient de y = x + F(x) contient l'identité : il traverse le bloc sans être atténué, même si F a des gradients faibles", "Elle supprime les non-linéarités", "Elle réduit le taux d'apprentissage"], answer: 1, explain: "∂y/∂x = I + ∂F/∂x : un chemin direct relie la sortie aux premières couches. Le bloc peut aussi apprendre F ≈ 0, c'est-à-dire l'identité." },
      { q: "Dans un bloc ResNet à pas 2 qui passe de 32 à 64 canaux, que faut-il sur le raccourci ?", options: ["Rien", "Une projection, typiquement une convolution 1×1 à pas 2 vers 64 canaux, pour que les deux branches aient la même forme", "Un max pooling seul", "Un Dropout"], answer: 1, explain: "L'addition exige des formes identiques : la convolution 1×1 change le nombre de canaux, le pas 2 la résolution." },
      { q: "Quand faut-il l'API fonctionnelle plutôt que Sequential ?", options: ["Toujours", "Dès que le modèle n'est pas une simple file : plusieurs entrées ou sorties, branches, connexions résiduelles", "Seulement pour les CNN", "Seulement avec TensorFlow 1"], answer: 1, explain: "Sequential suffit pour une pile de couches. Un graphe avec des embranchements demande l'API fonctionnelle (ou une sous-classe de keras.Model)." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@bloc_residuel(x, unites)@@ avec l'API fonctionnelle : un bloc pré-normalisé qui renvoie x + F(x), où F = LayerNormalization, puis Dense(unites, relu), puis Dense(unites) sans activation. On suppose que x a déjà @@unites@@ composantes. Les tests construisent un modèle avec ton bloc, comptent ses paramètres, et vérifient qu'un bloc dont la dernière couche dense est nulle laisse passer x intact.</p>`,
      starter: "import keras\nfrom keras import layers\n\ndef bloc_residuel(x, unites):\n    h = layers.Dense(unites, activation=\"relu\")(x)\n    return layers.Dense(unites)(h)\n",
      solution: PY`import keras
from keras import layers

def bloc_residuel(x, unites):
    h = layers.LayerNormalization()(x)
    h = layers.Dense(unites, activation="relu")(h)
    h = layers.Dense(unites)(h)
    return layers.Add()([x, h])`,
      tests: PY`import numpy as np
entree = keras.Input(shape=(16,))
modele = keras.Model(entree, bloc_residuel(entree, 16))
denses = [c for c in modele.layers if type(c).__name__ == "Dense"]
derniere = denses[-1]
derniere.set_weights([np.zeros_like(w) for w in derniere.get_weights()])
x = np.random.default_rng(0).normal(size=(5, 16))
print(modele.count_params(), np.allclose(modele.predict(x, verbose=0), x, atol=1e-6), "Add" in [type(c).__name__ for c in modele.layers])`,
      expected: "576 True True",
      hint: "Garde x de côté : h = LayerNormalization()(x), puis les deux Dense sur h, et renvoie layers.Add()([x, h]). Paramètres : 2 × 16 pour LayerNorm, 2 × (16 × 16 + 16) pour les deux Dense."
    }
  },
  {
    id: "dl-27", section: "Architectures convolutives", title: "Vision : détection d'objets (YOLO) et segmentation", xp: 130, setup: LAB,
    theory: PY`<p><strong>Trois tâches.</strong> La <strong>classification</strong> dit ce que contient l'image ; la <strong>détection</strong> dit où sont les objets, par des boîtes englobantes (bounding boxes) avec une classe et un score ; la <strong>segmentation</strong> classe chaque pixel (sémantique : la classe ; par instance : chaque objet séparément ; panoptique : les deux).</p>
<p><strong>Mesurer une boîte : l'IoU.</strong></p>
~~~text
boîte (x1, y1, x2, y2)       IoU(A, B) = aire(A ∩ B) / aire(A ∪ B) = inter / (aire A + aire B − inter)
une détection est correcte si sa classe est juste et IoU ≥ seuil (0,5 souvent)
précision moyenne (AP)       aire sous la courbe précision-rappel d'une classe (leçon mc-24), détections triées par score
mAP@0.5:0.95 (COCO)          moyenne de l'AP sur les classes et sur les seuils d'IoU 0,50, 0,55 … 0,95
segmentation                 IoU des masques (Jaccard) ; Dice = 2 |A ∩ B| / (|A| + |B|) = 2 IoU / (1 + IoU)
~~~
<p><strong>Suppression des non-maximums (NMS).</strong> Un détecteur propose de nombreuses boîtes qui se recouvrent sur un même objet. On garde la plus sûre, on supprime celles qui la recouvrent trop, et on recommence avec les suivantes.</p>
~~~py
import numpy as np

def iou(a, b):
    x1, y1, x2, y2 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    aire = lambda r: (r[2] - r[0]) * (r[3] - r[1])
    return inter / (aire(a) + aire(b) - inter)

boites = np.array([[10, 10, 50, 50], [12, 12, 52, 48], [100, 100, 140, 150], [11, 9, 49, 52], [98, 102, 139, 148]])
scores = np.array([0.9, 0.75, 0.8, 0.6, 0.95])
gardees = []
for i in np.argsort(-scores):                          # du plus sûr au moins sûr
    if all(iou(boites[i], boites[j]) < 0.5 for j in gardees):
        gardees.append(int(i))
print("boîtes gardées :", gardees, "scores :", scores[gardees].tolist())
print("IoU des deux premières :", round(iou(boites[0], boites[1]), 3))
~~~
<p><strong>Les familles de détecteurs.</strong></p>
<table><tr><th>Famille</th><th>Principe</th><th>Exemples</th><th>Compromis</th></tr>
<tr><td>en deux étapes</td><td>proposer des régions, puis classer chacune</td><td>Faster R-CNN, Mask R-CNN</td><td>précis, plus lent</td></tr>
<tr><td>en une étape</td><td>une grille prédit directement boîtes, scores et classes à plusieurs échelles</td><td>YOLO, SSD, RetinaNet</td><td>temps réel ; NMS en sortie</td></tr>
<tr><td>de bout en bout</td><td>chaque objet prédit une seule fois, sans NMS</td><td>DETR, RT-DETR, YOLOv10, YOLO26</td><td>pas de seuil de NMS à régler ; latence plus prévisible</td></tr></table>
<p><strong>YOLO en pratique</strong> (paquet @@ultralytics@@, version 8.4.251 vérifiée ; il n'est pas disponible dans le navigateur). Sa licence est l'<strong>AGPL-3.0</strong> : un usage commercial dans un produit fermé demande une licence d'entreprise, un point qu'un recruteur appréciera que tu connaisses.</p>
~~~ps
pip install ultralytics
~~~
~~~py norun
from ultralytics import YOLO

modele = YOLO("yolo26n.pt")                    # la plus petite version de YOLO26 (2,6 millions de paramètres), téléchargée au premier appel
resultats = modele("rue.jpg")                  # détection sur une image ; marche aussi sur une vidéo ou une webcam
for boite in resultats[0].boxes:
    print(modele.names[int(boite.cls)], float(boite.conf), boite.xyxy.tolist())
modele.train(data="coco8.yaml", epochs=10, imgsz=640)     # réentraîner sur ses données (format YOLO : une ligne par boîte)
modele.export(format="tflite")                            # vers LiteRT, pour un téléphone ou un Raspberry Pi
# segmentation par instance : YOLO("yolo26n-seg.pt") ; YOLO11 (yolo11n.pt) reste disponible et utilise une NMS
~~~
<p><strong>Segmentation : l'architecture en U</strong> (U-Net, Ronneberger et al., 2015). Un encodeur réduit la résolution pour comprendre le contenu, un décodeur la remonte (@@UpSampling2D@@ ou @@Conv2DTranspose@@) pour produire un masque de la taille de l'image, et des <strong>raccourcis</strong> recopient les cartes fines de l'encodeur dans le décodeur (@@Concatenate@@), pour retrouver les contours précis. Un U-Net minuscule, sur des images de disques bruités :</p>
~~~py
import numpy as np
import keras
from keras import layers

rng = np.random.default_rng(0)
yy, xx = np.mgrid[:16, :16]
X, M = rng.normal(0, 0.3, (300, 16, 16, 1)), np.zeros((300, 16, 16, 1))
for i in range(300):                                     # un disque de position et de rayon aléatoires dans chaque image
    disque = (yy - rng.uniform(4, 12)) ** 2 + (xx - rng.uniform(4, 12)) ** 2 <= rng.uniform(2, 4.5) ** 2
    M[i, ..., 0] = disque
    X[i, ..., 0] += disque
X_tr, M_tr, X_te, M_te = X[:200], M[:200], X[200:], M[200:]

def unet(raccourci):
    keras.utils.set_random_seed(0)
    e = keras.Input(shape=(16, 16, 1))
    fin = layers.Conv2D(8, 3, padding="same", activation="relu")(e)                         # 16×16, détails
    b = layers.Conv2D(16, 3, strides=2, padding="same", activation="relu")(fin)             # 8×8, contexte
    b = layers.Conv2D(16, 3, padding="same", activation="relu")(b)
    u = layers.UpSampling2D(2)(b)                                                            # retour à 16×16
    if raccourci:
        u = layers.Concatenate()([u, fin])
    masque = layers.Conv2D(1, 1, activation="sigmoid")(layers.Conv2D(8, 3, padding="same", activation="relu")(u))
    m = keras.Model(e, masque)
    m.compile(optimizer=keras.optimizers.Adam(0.02), loss="binary_crossentropy")        # une probabilité par pixel
    m.fit(X_tr, M_tr, epochs=6, verbose=0)
    P, V = m.predict(X_te, verbose=0) > 0.5, M_te > 0.5
    return np.mean((P & V).sum(axis=(1, 2, 3)) / np.maximum((P | V).sum(axis=(1, 2, 3)), 1))

print(f"sans raccourci : IoU moyenne {unet(False):.3f}")
print(f"avec raccourci : IoU moyenne {unet(True):.3f}")
~~~
<p>Les deux réseaux trouvent les disques, mais le raccourci fait gagner plusieurs points d'IoU : les pixels du bord, perdus par la réduction à 8×8, reviennent par la copie des cartes fines. Sur de vraies images médicales ou satellites, cet écart devient décisif.</p>
<p><strong>Pièges.</strong> Comparer des mAP calculées avec des seuils d'IoU différents (mAP@0.5 contre mAP@0.5:0.95) ; régler le seuil de NMS trop bas (deux objets proches fusionnent) ou trop haut (doublons) ; mesurer une segmentation à l'exactitude par pixel quand l'objet occupe 2 % de l'image (prédire « fond » partout fait 98 %) ; oublier les coordonnées : certains formats donnent (x1, y1, x2, y2), d'autres (centre x, centre y, largeur, hauteur), normalisés ou non.</p>`,
    quiz: [
      { q: "Deux boîtes de 4 × 4 se recouvrent sur un carré de 2 × 2. Quelle est leur IoU ?", options: ["0,25", "4 / 28 ≈ 0,14 : l'union vaut 16 + 16 − 4 = 28", "0,5", "4 / 32 = 0,125"], answer: 1, explain: "On retire l'intersection une fois de la somme des aires pour obtenir l'union." },
      { q: "À quoi sert la suppression des non-maximums (NMS) ?", options: ["À accélérer l'entraînement", "À ne garder qu'une boîte par objet : la plus sûre, en supprimant celles qui la recouvrent au-delà d'un seuil d'IoU", "À augmenter le rappel", "À calibrer les scores"], answer: 1, explain: "Un détecteur en une étape propose plusieurs boîtes par objet ; la NMS élimine les doublons. Les détecteurs de bout en bout (DETR, YOLO26) n'en ont plus besoin." },
      { q: "Une tumeur occupe 1 % des pixels. Un modèle qui prédit « sain » partout a 99 % d'exactitude par pixel. Quelle métrique utiliser ?", options: ["L'exactitude par pixel", "Le Dice ou l'IoU du masque de la tumeur, qui valent 0 pour ce modèle", "La log-loss seule", "Le temps d'inférence"], answer: 1, explain: "Comme pour la classification déséquilibrée, il faut une mesure centrée sur la classe rare." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@iou(a, b)@@ pour deux boîtes (x1, y1, x2, y2), puis @@nms(boites, scores, seuil)@@ : parcours les boîtes par score décroissant, garde une boîte si son IoU avec chaque boîte déjà gardée est <strong>strictement inférieure</strong> au seuil, et renvoie la liste des indices gardés (dans l'ordre où tu les gardes). Les entrées sont des tableaux NumPy.</p>`,
      starter: "import numpy as np\n\ndef iou(a, b):\n    inter = (min(a[2], b[2]) - max(a[0], b[0])) * (min(a[3], b[3]) - max(a[1], b[1]))\n    return inter / ((a[2] - a[0]) * (a[3] - a[1]))\n\ndef nms(boites, scores, seuil):\n    return list(np.argsort(-scores))\n",
      solution: PY`import numpy as np

def iou(a, b):
    inter = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
    aire = lambda r: (r[2] - r[0]) * (r[3] - r[1])
    return inter / (aire(a) + aire(b) - inter)

def nms(boites, scores, seuil):
    gardees = []
    for i in np.argsort(-np.asarray(scores), kind="stable"):
        if all(iou(boites[i], boites[j]) < seuil for j in gardees):
            gardees.append(int(i))
    return gardees`,
      tests: PY`import numpy as np
print(round(iou((0, 0, 4, 4), (2, 2, 6, 6)), 4), iou((0, 0, 1, 1), (2, 2, 3, 3)), iou((0, 0, 2, 2), (0, 0, 2, 2)))
b = np.array([[0, 0, 10, 10], [1, 1, 11, 11], [20, 20, 30, 30], [0, 0, 10, 9], [21, 19, 31, 30], [50, 50, 60, 60]])
s = np.array([0.6, 0.9, 0.7, 0.8, 0.95, 0.1])
print(nms(b, s, 0.5), nms(b, s, 0.9), nms(b, s, 0.0))`,
      expected: "0.1429 0.0 1.0\n[4, 1, 5] [4, 1, 3, 2, 5] [4]",
      hint: "L'intersection est nulle si les boîtes ne se touchent pas : prends max(0, …) sur la largeur et la hauteur. Pour l'union, aire A + aire B − intersection."
    }
  }
];
