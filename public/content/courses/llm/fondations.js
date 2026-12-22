/* Cours LLM — fragment 3a « Fondations » (module 3 de la section IA) : modèles de langage et perplexité, tokenisation,
   plongements, attention, positions, bloc transformer, familles d'architectures, mini-GPT, lois d'échelle.
   Conception : docs/conception/module-3-llm.md. Dans le navigateur, « keras » est minikeras (NumPy) ; la CI vérifie les
   solutions avec le vrai TensorFlow (scripts/verifier_tf.mjs) et la parité numérique de MultiHeadAttention (tests/tf).
   Les extraits « norun » (tiktoken, transformers, tokenizers) sont vérifiés par le job « Vérifier les API citées »
   (scripts/verifier_api.py) aux versions de requirements-api.txt. */
const PY = String.raw;

const NIVEAU_A = `<p><strong>Dans cette leçon</strong>, tout s'exécute dans ton navigateur avec NumPy : rien n'est simulé.</p>`;
const LAB = `<p><strong>Sur ta machine</strong> : @@pip install tensorflow@@ (TensorFlow 2.21 avec Keras 3.16, Python 3.10 à 3.13). Dans le navigateur, Boucle exécute ce Keras 3 avec une version écrite en NumPy ; la CI vérifie qu'elle calcule comme TensorFlow, couche d'attention comprise.</p>`;
const HF = `<p><strong>Sur ta machine</strong>, pour les extraits marqués « non exécuté » : @@pip install transformers==5.27.1 tokenizers==0.23.3 tiktoken==0.14.0@@ (versions vérifiées par la CI de Boucle ; transformers 5.27 impose tokenizers 0.23, pas 1.0). Les modèles se téléchargent depuis le Hub de Hugging Face au premier appel ; il faut PyTorch pour les exécuter (@@pip install torch@@).</p>`;

/* Le mini-GPT de la leçon llm-08 : le même code que scripts/entrainer_minigpt.py (sans dropout, qui n'a pas de poids). */
export const MINI_GPT = PY`import numpy as np
import keras
from keras import layers

def mini_gpt(V, T, d, tetes, blocs):
    """Décodeur seul, pré-normalisé : plongements des caractères + positions apprises, blocs, softmax sur V."""
    jetons = keras.Input(shape=(T,), dtype="int32")
    positions = keras.Input(shape=(T,), dtype="int32")
    x = layers.Add()([layers.Embedding(V, d)(jetons), layers.Embedding(T, d)(positions)])
    for _ in range(blocs):
        h = layers.LayerNormalization()(x)
        x = layers.Add()([x, layers.MultiHeadAttention(num_heads=tetes, key_dim=d // tetes)(h, h, use_causal_mask=True)])
        h = layers.LayerNormalization()(x)
        x = layers.Add()([x, layers.Dense(d)(layers.Dense(4 * d, activation="gelu")(h))])
    sortie = layers.Dense(V, activation="softmax")(layers.LayerNormalization()(x))
    return keras.Model([jetons, positions], sortie)`;

/* Charge les poids entraînés hors ligne (en-tête JSON, puis float16 en base64 dans l'ordre de get_weights()). */
export const CHARGER = PY`import base64
import json

with open("data/minigpt-boucle.txt", encoding="utf-8") as f:
    entete = json.loads(f.readline())
    brut = np.frombuffer(base64.b64decode(f.readline()), dtype=np.float16)
vocab, T = entete["vocab"], entete["contexte"]
idx = {c: i for i, c in enumerate(vocab)}
modele = mini_gpt(len(vocab), T, entete["dim"], entete["tetes"], entete["blocs"])
poids, i = [], 0
for forme in entete["formes"]:
    n = int(np.prod(forme))
    poids.append(brut[i:i + n].reshape(forme).astype("float32"))
    i += n
modele.set_weights(poids)`;

export default [
  {
    id: "llm-01", section: "Fondations", title: "Modèles de langage et perplexité", xp: 110, setup: NIVEAU_A,
    theory: PY`<p><strong>Intuition.</strong> Un modèle de langage (language model) donne une probabilité à n'importe quel texte. C'est la même chose que savoir prédire la suite : un texte probable est un texte dont chaque mot, ou chaque caractère, était facile à deviner à partir de ce qui précède. Générer du texte, c'est tirer le mot suivant selon ces probabilités, l'ajouter, et recommencer. Tous les LLM (large language models) font exactement cela ; ce qui change d'un modèle à l'autre, c'est la façon d'estimer P(suivant | passé).</p>
<p><strong>Formalisation.</strong></p>
~~~text
règle de la chaîne      P(w₁ … w_n) = P(w₁) · P(w₂ | w₁) · … · P(w_n | w₁ … w_{n−1})      (exact, sans hypothèse)
n-grammes (Markov)      P(w_t | w₁ … w_{t−1}) ≈ P(w_t | w_{t−n+1} … w_{t−1})               on ne garde que n − 1 jetons
estimation              P(b | a) = compte(a b) / compte(a)                                maximum de vraisemblance
lissage additif         P(b | a) = (compte(a b) + k) / (compte(a) + k·V)                  k = 1 : Laplace ; V = taille du vocabulaire
entropie croisée        H = −(1/N) Σ_t log P(w_t | passé)                                 en nats (log népérien)
perplexité (perplexity) PP = exp(H)                                                       ⇔ bits par jeton = H / ln 2
~~~
<p>La perplexité se lit comme un <strong>nombre de choix équivalent</strong> : PP = 10 signifie que le modèle est, en moyenne, aussi hésitant que s'il choisissait uniformément entre 10 jetons. Un modèle uniforme sur V jetons a une perplexité V ; un modèle parfait, 1. C'est aussi, exactement, l'exponentielle de la perte d'entropie croisée qu'on minimise en entraînant un réseau (leçon dl-05) : baisser la perte, c'est baisser la perplexité.</p>
<p>Un modèle de bigrammes de mots, estimé par comptage sur cinq phrases :</p>
~~~py
from collections import Counter

phrases = ["le chat dort", "le chien dort", "le chat mange", "un chat dort", "le chien mange vite"]
mots = [["<d>"] + p.split() + ["<f>"] for p in phrases]          # marqueurs de début et de fin de phrase
paires = Counter((a, b) for m in mots for a, b in zip(m, m[1:]))
contextes = Counter(a for m in mots for a in m[:-1])

def proba(phrase):
    m = ["<d>"] + phrase.split() + ["<f>"]
    p = 1.0
    for a, b in zip(m, m[1:]):
        p *= paires[a, b] / contextes[a]                           # P(b | a) estimée par les comptes
    return p

for p in ("le chat dort", "le chien dort", "un chien dort", "dort le chat"):
    print(f"P({p!r}) = {proba(p):.4f}")
~~~
<p>P(« le chat dort ») = P(le | début) · P(chat | le) · P(dort | chat) · P(fin | dort) = 4/5 · 2/4 · 2/3 · 3/3. Mais « un chien dort », parfaitement correcte, reçoit une probabilité nulle : la paire « un chien » n'a jamais été vue. C'est le défaut fondamental des n-grammes : ils ne <strong>généralisent</strong> pas d'un mot à un mot voisin (« chat » et « chien » sont pour eux deux symboles sans rapport). Les plongements (leçon llm-03) et les réseaux de neurones règlent ce problème.</p>
<p>Sur un vrai corpus : les leçons de Boucle (le fichier @@data/corpus-boucle.txt@@, 139 000 caractères, celui du mini-GPT de la leçon llm-08), avec des n-grammes de caractères. On estime sur les 90 premiers pour cent et on mesure la perplexité sur les 10 derniers, jamais vus :</p>
~~~py
import numpy as np
from collections import Counter

texte = open("data/corpus-boucle.txt", encoding="utf-8").read()
coupe = int(len(texte) * 0.9)
appr, test = texte[:coupe], texte[coupe:]
V = len(set(texte))

def perplexite(n, k=0.1):
    """n-grammes de caractères, lissage additif de k."""
    contextes = Counter(appr[i:i + n - 1] for i in range(len(appr) - n + 1))
    ngrammes = Counter(appr[i:i + n] for i in range(len(appr) - n + 1))
    vus, log_p = 0, []
    for i in range(n - 1, len(test)):
        g = test[i - n + 1:i + 1]
        vus += ngrammes[g] > 0
        log_p.append(np.log((ngrammes[g] + k) / (contextes[g[:-1]] + k * V)))
    return np.exp(-np.mean(log_p)), 1 - vus / len(log_p)

print(f"{V} caractères distincts : la perplexité d'un modèle uniforme vaut {V}")
for n in (1, 2, 3, 4, 5, 6, 8):
    pp, inconnus = perplexite(n)
    print(f"n = {n} : perplexité {pp:6.2f}   n-grammes du test jamais vus à l'entraînement : {inconnus:5.1%}")
~~~
<p>La perplexité baisse jusqu'à n = 4 (moins de 7 choix équivalents par caractère), puis remonte : avec un contexte plus long, la plupart des n-grammes du test n'ont jamais été vus (58 % à n = 8) et le modèle retombe sur son lissage. Plus de contexte aide, à condition de savoir généraliser : c'est exactement ce qu'apporte un réseau. Le mini-GPT de la leçon llm-08, avec un contexte de 64 caractères, sera mesuré sur ces mêmes 10 %.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Comparer des perplexités calculées avec des <strong>tokenisations</strong> différentes : par caractère, par mot ou par jeton BPE, les nombres n'ont pas la même unité. On compare des bits par caractère, ou des perplexités sur le même découpage et le même jeu de test.</li>
<li>Multiplier des probabilités : le produit de milliers de nombres inférieurs à 1 vaut 0 en virgule flottante. On additionne des logarithmes.</li>
<li>Une seule probabilité nulle donne une perplexité infinie : il faut un lissage, ou un modèle qui ne donne jamais zéro (une softmax).</li>
<li>Évaluer sur des textes vus pendant l'entraînement (contamination) : la perplexité est alors optimiste, exactement comme une exactitude mesurée sur le jeu d'entraînement.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Qu'est-ce que la perplexité, et quel lien avec la perte ?</summary><p>L'exponentielle de l'entropie croisée moyenne par jeton sur un texte de test : le nombre de choix équivalent entre lesquels le modèle hésite. Minimiser la perte d'entropie croisée, c'est minimiser le logarithme de la perplexité.</p></details>
<details><summary>Pourquoi ne pas simplement prendre des n-grammes très longs ?</summary><p>Le nombre de n-grammes possibles croît en Vⁿ : la plupart ne sont jamais observés, et le modèle ne sait rien en dire. Il faut un modèle qui généralise entre contextes semblables, ce que font les plongements et les réseaux de neurones.</p></details>
<details><summary>Peut-on comparer la perplexité de GPT-2 et celle d'un modèle au niveau des caractères ?</summary><p>Pas directement : un jeton BPE couvre plusieurs caractères. On ramène les deux à des bits par caractère (ou par octet), sur le même texte.</p></details>`,
    quiz: [
      { q: "Un modèle a une perplexité de 8 sur un texte de test. Que signifie ce nombre ?", options: ["Il se trompe 8 fois sur 100", "Il est en moyenne aussi incertain que s'il choisissait uniformément entre 8 jetons", "Il utilise un contexte de 8 jetons", "Son vocabulaire a 8 jetons"], answer: 1, explain: "PP = exp(H) : une entropie croisée de ln 8 nats, soit 3 bits par jeton, la même incertitude qu'un tirage uniforme parmi 8." },
      { q: "Pourquoi la perplexité d'un modèle de n-grammes remonte-t-elle quand n devient grand ?", options: ["Le calcul déborde", "La plupart des n-grammes du test n'ont jamais été vus : le modèle ne peut plus s'appuyer que sur le lissage", "Le vocabulaire grandit", "Le texte de test raccourcit"], answer: 1, explain: "Le nombre de contextes possibles explose ; sans capacité à généraliser, un contexte jamais vu ne donne aucune information." },
      { q: "Quelle est la perplexité d'un modèle qui donne la même probabilité à chacun des 102 caractères ?", options: ["1", "102", "log 102", "Elle dépend du texte"], answer: 1, explain: "H = −log(1/102) = log 102, donc PP = 102, quel que soit le texte." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@perplexite_bigrammes(appr, test, k)@@ : un modèle de bigrammes <strong>de caractères</strong> estimé sur @@appr@@ avec un lissage additif de k, puis sa perplexité sur @@test@@. Le vocabulaire V est l'ensemble des caractères de @@appr + test@@ ; le contexte d'un caractère est le caractère qui le précède : P(b | a) = (compte(ab) + k) / (compte(a) + k·V), où compte(a) est le nombre de fois où a est suivi d'un caractère dans @@appr@@. Le premier caractère du test n'est pas prédit.</p>`,
      starter: "import numpy as np\nfrom collections import Counter\n\ndef perplexite_bigrammes(appr, test, k):\n    V = len(set(appr + test))\n    compte = Counter(appr)\n    log_p = [np.log((compte[c] + k) / (len(appr) + k * V)) for c in test[1:]]\n    return float(np.exp(-np.mean(log_p)))\n",
      solution: PY`import numpy as np
from collections import Counter

def perplexite_bigrammes(appr, test, k):
    V = len(set(appr + test))
    paires = Counter(appr[i:i + 2] for i in range(len(appr) - 1))
    contextes = Counter(appr[:-1])
    log_p = [np.log((paires[test[i - 1:i + 1]] + k) / (contextes[test[i - 1]] + k * V)) for i in range(1, len(test))]
    return float(np.exp(-np.mean(log_p)))`,
      tests: PY`print(round(perplexite_bigrammes("abab", "ab", 1.0), 4))
print(round(perplexite_bigrammes("abab", "ba", 1.0), 4))
print(round(perplexite_bigrammes("aaab", "ac", 0.5), 4))
t = open("data/corpus-boucle.txt", encoding="utf-8").read()
print(round(perplexite_bigrammes(t[:100000], t[100000:110000], 0.1), 2))`,
      expected: "1.3333\n1.5\n9.0\n11.46",
      hint: "Compte les paires appr[i:i+2] et, séparément, les contextes appr[:-1] (chaque caractère sauf le dernier). Pour chaque i ≥ 1 du test, ajoute log P(test[i] | test[i−1])."
    }
  },
  {
    id: "llm-02", section: "Fondations", title: "Tokenisation : BPE et ses variantes", xp: 130, setup: NIVEAU_A + HF,
    theory: PY`<p><strong>Intuition.</strong> Un réseau ne lit pas des lettres mais des entiers : il faut découper le texte en <strong>jetons</strong> (tokens) pris dans un vocabulaire fixe. Par caractère, les séquences sont très longues ; par mot, le vocabulaire est immense et tout mot nouveau est inconnu. Le BPE (byte pair encoding, Sennrich et al., 2016) trouve un compromis appris sur les données : on part des caractères et on fusionne, encore et encore, la paire de symboles voisins la plus fréquente. Les mots courants deviennent un seul jeton, les mots rares se décomposent en morceaux, et rien n'est jamais inconnu.</p>
<p><strong>Formalisation.</strong></p>
~~~text
apprentissage   vocabulaire ← caractères ; répéter m fois :
                    (a, b) ← paire voisine la plus fréquente dans le corpus
                    remplacer chaque « a b » par le nouveau symbole « ab » ; noter la fusion n° i
                → vocabulaire final : caractères + m fusions
pré-découpage   on coupe d'abord en « mots » (GPT-2 : l'espace reste collé au mot qui suit, « ␣chat ») :
                une fusion ne franchit jamais la frontière d'un mot, ni celle d'un chiffre ou d'une ponctuation
encodage        sur un mot, appliquer les fusions dans l'ordre où elles ont été apprises (la plus ancienne d'abord)
décodage        concaténer les jetons : decode(encode(t)) = t exactement
~~~
<p>Le BPE complet, appris sur une partie des leçons de Boucle (200 fusions) :</p>
~~~py
import re
from collections import Counter

texte = open("data/corpus-boucle.txt", encoding="utf-8").read()
coupe = int(len(texte) * 0.9)

def pre_decouper(t):
    """Comme GPT-2 : des mots (l'espace qui précède reste collé), des nombres, des ponctuations, des espaces."""
    return re.findall(r" ?[^\W\d_]+| ?\d+| ?[^\s\w]+|\s+", t)

def appliquer(m, a, b):
    """Remplace chaque paire voisine (a, b) du mot m (un tuple de symboles) par le symbole a + b."""
    s, i = [], 0
    while i < len(m):
        if i + 1 < len(m) and m[i] == a and m[i + 1] == b:
            s.append(a + b); i += 2
        else:
            s.append(m[i]); i += 1
    return tuple(s)

def apprendre_bpe(t, n_fusions):
    mots = Counter(tuple(m) for m in pre_decouper(t))     # chaque mot distinct, découpé en caractères, avec sa fréquence
    fusions = []
    for _ in range(n_fusions):
        paires = Counter()
        for m, f in mots.items():
            for a, b in zip(m, m[1:]):
                paires[a, b] += f
        if not paires:
            break
        (a, b), _ = max(paires.items(), key=lambda kv: (kv[1], kv[0]))   # la plus fréquente ; égalité : ordre fixe
        fusions.append((a, b))
        nouveaux = Counter()
        for m, f in mots.items():
            nouveaux[appliquer(m, a, b)] += f
        mots = nouveaux
    return fusions

def encoder(t, fusions):
    rang = {p: r for r, p in enumerate(fusions)}
    jetons = []
    for mot in pre_decouper(t):
        s = tuple(mot)
        while len(s) > 1:                                 # la fusion apprise le plus tôt parmi les paires présentes
            r, a, b = min((rang.get((x, y), len(rang)), x, y) for x, y in zip(s, s[1:]))
            if r == len(rang):
                break
            s = appliquer(s, a, b)
        jetons += s
    return jetons

fusions = apprendre_bpe(texte[:40000], 200)
print("premières fusions :", ["".join(f) for f in fusions[:10]])
print("|".join(encoder("La rétropropagation calcule le gradient.", fusions)))
test = texte[coupe:coupe + 2000]
jetons = encoder(test, fusions)
print(f"{len(test)} caractères → {len(jetons)} jetons, {len(test) / len(jetons):.2f} caractères par jeton ; "
      f"décodage exact : {''.join(jetons) == test}")
for phrase in ("Le modèle apprend à prédire le caractère suivant.", "The model learns to predict the next character."):
    print(f"{len(encoder(phrase, fusions)):2d} jetons pour {len(phrase)} caractères : {phrase}")
~~~
<p>Les premières fusions sont les paires les plus fréquentes du français : « es », « ␣d », « ␣l », « en ». Les mots fréquents dans le corpus (« ␣le », « ation ») sont devenus des jetons, « rétropropagation », rare, est découpé. Et la phrase anglaise coûte plus de jetons que la française, pour une longueur voisine : le vocabulaire a été appris sur du français. C'est le <strong>biais de tokenisation</strong> des vrais LLM, dans l'autre sens : leurs vocabulaires, appris sur des corpus majoritairement anglais, découpent davantage les autres langues. Plus de jetons, c'est une facture plus élevée, une fenêtre de contexte qui se remplit plus vite et une génération plus lente.</p>
<p><strong>Les variantes</strong> (toutes produisent un vocabulaire de sous-mots ; elles diffèrent par l'unité de base et par le critère de fusion) :</p>
<table><tr><th>Méthode</th><th>Unité de départ</th><th>Critère</th><th>Utilisée par</th></tr>
<tr><td>BPE au niveau des octets (byte-level BPE)</td><td>les 256 octets de l'UTF-8</td><td>paire la plus fréquente</td><td>GPT-2 et suivants, Llama 3 (via tiktoken)</td></tr>
<tr><td>WordPiece</td><td>caractères ; @@##@@ marque la suite d'un mot</td><td>fusion qui augmente le plus la vraisemblance : compte(ab) / (compte(a) · compte(b))</td><td>BERT</td></tr>
<tr><td>SentencePiece (BPE ou unigramme)</td><td>caractères Unicode, espace remplacé par @@▁@@ : pas de pré-découpage, adapté au japonais ou au chinois</td><td>BPE, ou modèle unigramme : on part d'un grand vocabulaire et on retire les jetons qui coûtent le moins à la vraisemblance</td><td>T5, Llama 1 et 2</td></tr></table>
<p>Partir des <strong>octets</strong> garantit qu'aucun texte n'est inconnu, emoji et caractères chinois compris : au pire, un caractère devient plusieurs jetons. La bibliothèque @@tokenizers@@ de Hugging Face entraîne le même BPE en quelques millisecondes (non exécuté par Boucle ; sortie relevée en local avec tokenizers 0.23.3) :</p>
~~~py norun
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

tok = Tokenizer(models.BPE())
tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
tok.decoder = decoders.ByteLevel()
entraineur = trainers.BpeTrainer(vocab_size=500, initial_alphabet=pre_tokenizers.ByteLevel.alphabet())
tok.train(["corpus-boucle.txt"], entraineur)
e = tok.encode("La rétropropagation calcule le gradient.")
print(e.tokens)          # ['L', 'a', 'ĠrÃ©', 't', 'rop', 'rop', 'a', 'g', 'ation', 'Ġc', 'al', 'c', 'u', 'le', 'Ġle', ...]
print(tok.decode(e.ids)) # La rétropropagation calcule le gradient.
~~~
<p>@@Ġ@@ est l'espace et @@Ã©@@ les deux octets de « é » en UTF-8, affichés avec la table de GPT-2 qui donne à chaque octet un caractère imprimable. Pour les vocabulaires des modèles d'OpenAI, @@tiktoken@@ (non exécuté par Boucle : il télécharge le vocabulaire au premier appel) :</p>
~~~py norun
import tiktoken

enc = tiktoken.get_encoding("o200k_base")       # aussi : "cl100k_base", ou tiktoken.encoding_for_model("gpt-4o")
ids = enc.encode("La rétropropagation calcule le gradient.")
print(len(ids), enc.n_vocab)
print([enc.decode_single_token_bytes(i) for i in ids])
assert enc.decode(ids) == "La rétropropagation calcule le gradient."
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Utiliser un tokeniseur différent de celui du modèle : les identifiants n'ont plus aucun sens. On charge toujours le tokeniseur du même point de contrôle (@@AutoTokenizer.from_pretrained(nom)@@).</li>
<li>Compter en mots ou en caractères pour estimer un coût ou une limite de contexte : les API facturent et limitent en jetons.</li>
<li>Les nombres : « 1234 » peut devenir « 12 » « 34 » ou « 123 » « 4 » selon le vocabulaire, ce qui gêne l'arithmétique des LLM. Certains tokeniseurs (Llama 3) découpent les nombres par groupes de trois chiffres au plus.</li>
<li>Les espaces comptent : « chat » et « ␣chat » sont deux jetons différents. Un prompt qui finit par une espace change la distribution du jeton suivant.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi des sous-mots plutôt que des mots ou des caractères ?</summary><p>Les mots donnent un vocabulaire énorme et des mots inconnus ; les caractères donnent des séquences très longues, donc une attention coûteuse et un contexte qui couvre peu de texte. Les sous-mots gardent un vocabulaire de 30 000 à 200 000 jetons, sans mot inconnu, avec environ 4 caractères anglais par jeton.</p></details>
<details><summary>Quelle différence entre BPE et WordPiece ?</summary><p>Le même schéma de fusions successives ; BPE fusionne la paire la plus fréquente, WordPiece celle qui augmente le plus la vraisemblance du corpus (fréquence de la paire rapportée à celle de ses deux parties).</p></details>
<details><summary>Que se passe-t-il si on augmente la taille du vocabulaire ?</summary><p>Séquences plus courtes (moins de calcul d'attention, plus de texte dans le contexte), mais une matrice de plongement et une couche de sortie plus grosses, et des jetons rares mal appris.</p></details>`,
    quiz: [
      { q: "Pendant l'apprentissage du BPE, quelle paire fusionne-t-on à chaque étape ?", options: ["Une paire au hasard", "La paire de symboles voisins la plus fréquente dans le corpus", "Les deux symboles les plus rares", "La paire qui forme un mot du dictionnaire"], answer: 1, explain: "C'est un algorithme glouton et déterministe : compter les paires voisines, fusionner la plus fréquente, recommencer." },
      { q: "Pourquoi le BPE au niveau des octets n'a-t-il jamais de jeton inconnu ?", options: ["Son vocabulaire contient tous les mots", "Il part des 256 octets : tout texte UTF-8 se décompose au pire en octets, qui sont tous dans le vocabulaire", "Il remplace les inconnus par <unk>", "Il apprend en continu"], answer: 1, explain: "Le vocabulaire de base couvre toutes les valeurs d'octet ; les fusions ne font qu'ajouter des raccourcis." },
      { q: "Un tokeniseur appris surtout sur de l'anglais découpe une phrase française en 40 % de jetons de plus que sa traduction. Conséquence ?", options: ["Aucune", "La même requête en français coûte plus cher, remplit plus vite la fenêtre de contexte et se génère plus lentement", "Le modèle comprend mieux le français", "Le modèle refuse le français"], answer: 1, explain: "Coût, limite de contexte et latence se comptent en jetons." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@encoder_mot(mot, fusions)@@ : la liste des jetons d'un mot, en appliquant les fusions apprises. @@fusions@@ est une liste de paires @@(a, b)@@ dans leur ordre d'apprentissage. Règle du BPE : tant qu'une paire voisine du mot figure dans les fusions, on fusionne <strong>celle qui a été apprise le plus tôt</strong> (à toutes ses occurrences), puis on recommence.</p>`,
      starter: "def encoder_mot(mot, fusions):\n    s = list(mot)\n    for a, b in fusions:\n        for i in range(len(s) - 1):\n            if s[i] == a and s[i + 1] == b:\n                s[i:i + 2] = [a + b]\n                break\n    return s\n",
      solution: PY`def encoder_mot(mot, fusions):
    rang = {p: r for r, p in enumerate(fusions)}
    s = list(mot)
    while len(s) > 1:
        candidates = [(rang[(x, y)], x, y) for x, y in zip(s, s[1:]) if (x, y) in rang]
        if not candidates:
            break
        _, a, b = min(candidates)
        t, i = [], 0
        while i < len(s):
            if i + 1 < len(s) and s[i] == a and s[i + 1] == b:
                t.append(a + b); i += 2
            else:
                t.append(s[i]); i += 1
        s = t
    return s`,
      tests: PY`F = [("e", "s"), ("l", "es"), ("t", "r"), ("tr", "es"), ("s", "s")]
print(encoder_mot("les", F))
print(encoder_mot("tresses", F))
print(encoder_mot("ssss", F))
print(encoder_mot("abc", F), encoder_mot("", F))`,
      expected: "['les']\n['tres', 's', 'es']\n['ss', 'ss']\n['a', 'b', 'c'] []",
      hint: "À chaque tour, cherche parmi les paires voisines présentes celle de plus petit rang dans fusions ; remplace toutes ses occurrences de gauche à droite (sans chevauchement), puis recommence. Arrête quand aucune paire n'est une fusion connue."
    }
  },
  {
    id: "llm-03", section: "Fondations", title: "Plongements : word2vec", xp: 120, setup: NIVEAU_A,
    theory: PY`<p><strong>Intuition.</strong> « On connaît un mot à ses fréquentations » (Firth, 1957). Si « chat » et « chien » apparaissent dans les mêmes contextes (« le … dort », « nourrir le … »), ils doivent avoir des représentations proches. word2vec (Mikolov et al., 2013) apprend pour chaque mot un vecteur dense, un <strong>plongement</strong> (embedding), en entraînant un modèle minuscule à reconnaître les vrais voisins. C'est la couche @@Embedding@@ de Keras (leçon dl-30) et la première couche de tout LLM : une table de vecteurs indexée par les jetons.</p>
<p><strong>Formalisation</strong> (skip-gram avec échantillonnage négatif, SGNS) :</p>
~~~text
données       paires (mot centre c, mot contexte o) prises dans une fenêtre de ± f mots
paramètres    E : (V, d) plongements des mots centres ; C : (V, d) plongements des contextes
score         σ(e_c · c_o)     probabilité que o soit un vrai voisin de c
perte         −log σ(e_c · c_o) − Σ_{j=1..k} log σ(−e_c · c_{n_j})     n_j : k mots tirés au hasard (« négatifs »),
                                                                           selon la fréquence^0,75
gradients     ∂/∂e_c = (σ(e_c·c_o) − 1) c_o + Σ_j σ(e_c·c_{n_j}) c_{n_j}     (et symétriquement pour c_o, c_{n_j})
similarité    cosinus(u, v) = u·v / (‖u‖ ‖v‖)
lien          à l'optimum, e_c · c_o ≈ PMI(c, o) − log k  (Levy et Goldberg, 2014) : SGNS factorise implicitement
              la matrice d'information mutuelle ponctuelle des cooccurrences
~~~
<p>word2vec en NumPy, sur les mots des leçons de Boucle (1 500 mots les plus fréquents, mots outils retirés) :</p>
~~~py
import re
import numpy as np
from collections import Counter

texte = open("data/corpus-boucle.txt", encoding="utf-8").read().lower()
mots = re.findall(r"[a-zàâçéèêëîïôöùûüœ]+", texte)
OUTILS = set("le la les de des du un une et en à a est on qui que pour par dans sur au aux il elle ce se ne pas plus ou "
             "son sa ses avec sont d l c qu s n y t mais si être tout fait comme cette ces leur".split())
vocab = [m for m, _ in Counter(mots).most_common() if m not in OUTILS][:1500]
idx = {m: i for i, m in enumerate(vocab)}
seq = np.array([idx[m] for m in mots if m in idx])
V, d, fenetre, k = len(vocab), 48, 3, 5
centres = np.concatenate([seq[:-j] for j in range(1, fenetre + 1)] + [seq[j:] for j in range(1, fenetre + 1)])
contextes = np.concatenate([seq[j:] for j in range(1, fenetre + 1)] + [seq[:-j] for j in range(1, fenetre + 1)])
print(f"{len(mots)} mots, vocabulaire {V}, {len(centres)} paires (centre, contexte)")

rng = np.random.default_rng(0)
loi = np.bincount(seq, minlength=V) ** 0.75
loi /= loi.sum()                                           # les négatifs suivent la fréquence^0,75
E, C = rng.normal(0, 0.1, (V, d)), np.zeros((V, d))
sigma = lambda z: 1 / (1 + np.exp(-z))
lr, lot = 0.05, 256
for epoque in range(5):
    ordre, perte = rng.permutation(len(centres)), 0.0
    for s in range(0, len(ordre), lot):
        i = ordre[s:s + lot]
        c, o, neg = centres[i], contextes[i], rng.choice(V, size=(len(i), k), p=loi)
        ec = E[c]
        sp = sigma(np.sum(ec * C[o], axis=1))                 # vrais voisins : on veut sp → 1
        sn = sigma(np.einsum("bd,bkd->bk", ec, C[neg]))       # négatifs : on veut sn → 0
        perte -= np.log(sp + 1e-9).sum() + np.log(1 - sn + 1e-9).sum()
        gp, gn = (sp - 1)[:, None], sn[:, :, None]
        dE = gp * C[o] + np.sum(gn * C[neg], axis=1)
        np.add.at(C, o, -lr * gp * ec)                        # add.at : un mot peut apparaître plusieurs fois dans le lot
        np.add.at(C, neg, -lr * gn * ec[:, None, :])
        np.add.at(E, c, -lr * dE)
    print(f"époque {epoque + 1} : perte moyenne {perte / len(centres):.3f}")

En = E / np.linalg.norm(E, axis=1, keepdims=True)
def voisins(m, n=5):
    sim = En @ En[idx[m]]
    return [vocab[j] for j in np.argsort(-sim)[1:n + 1]]
for m in ("gradient", "couche", "perte", "liste"):
    print(f"{m:9s} → {', '.join(voisins(m))}")
~~~
<p>Sans qu'on lui dise rien du sens des mots, le modèle rapproche « gradient » de « descente » et des optimiseurs, « couche » de « dense » et « flatten ». D'autres voisins sont du bruit : 22 000 mots, c'est minuscule (word2vec a été entraîné sur 100 milliards de mots). Les célèbres analogies (roi − homme + femme ≈ reine) demandent de tels volumes, et même alors elles sont fragiles : on exclut les mots de la question des réponses possibles, et beaucoup de relations ne marchent pas.</p>
<p><strong>Limites</strong>, qui ont mené aux transformers :</p>
<ul>
<li>Un seul vecteur par mot, quel que soit le contexte : « avocat » (le fruit, le métier) ou « batterie » ont une représentation unique, mélange de leurs sens. Les plongements <strong>contextuels</strong> d'un transformer dépendent de toute la phrase.</li>
<li>Les mots hors du vocabulaire n'ont pas de vecteur (fastText y remédie avec des n-grammes de caractères ; les LLM, avec les sous-mots de la leçon llm-02).</li>
<li>Les biais du corpus se retrouvent dans la géométrie (associations entre métiers et genre, par exemple) : un plongement n'est pas neutre.</li>
</ul>
<p><strong>Pièges.</strong> Comparer des plongements par la distance euclidienne alors que leur norme dépend surtout de la fréquence du mot : on utilise le cosinus. Garder les mots outils (« le », « de »), voisins de tout. Oublier que E et C sont deux tables : on garde E (ou E + C) comme plongement final.</p>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi l'échantillonnage négatif ?</summary><p>La vraie softmax sur tout le vocabulaire coûte O(V) par paire. On la remplace par k classifications binaires : le vrai voisin contre k mots tirés au hasard, soit O(k).</p></details>
<details><summary>Quelle différence entre les plongements de word2vec et ceux de BERT ?</summary><p>word2vec donne un vecteur fixe par mot ; BERT donne un vecteur par occurrence, qui dépend de toute la phrase. La première couche de BERT est une table de plongements comme celle de word2vec ; ce sont les couches d'attention qui la rendent contextuelle.</p></details>`,
    quiz: [
      { q: "Dans le skip-gram avec échantillonnage négatif, que prédit le modèle ?", options: ["Le mot suivant parmi tout le vocabulaire", "Si un mot o est un vrai voisin du mot c ou un mot tiré au hasard", "La catégorie grammaticale du mot", "La fréquence du mot"], answer: 1, explain: "Une classification binaire, σ(e_c · c_o), contre k négatifs : beaucoup moins coûteuse qu'une softmax sur V mots." },
      { q: "Pourquoi mesure-t-on la proximité de deux plongements par le cosinus ?", options: ["C'est plus rapide", "La norme d'un plongement dépend surtout de la fréquence du mot ; le cosinus ne garde que la direction", "Les vecteurs sont binaires", "Le cosinus est toujours positif"], answer: 1, explain: "Deux mots de sens voisin peuvent avoir des normes très différentes ; leur angle reste petit." },
      { q: "Quel défaut des plongements de word2vec les transformers corrigent-ils ?", options: ["Ils sont trop grands", "Un seul vecteur par mot, quel que soit le sens dans la phrase", "Ils ne sont pas appris", "Ils ne marchent qu'en anglais"], answer: 1, explain: "Les plongements contextuels d'un transformer changent selon les mots voisins : « avocat » n'a pas le même vecteur au marché et au tribunal." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@plus_proches(E, vocab, mot, n)@@ : les n mots dont le plongement a le plus grand <strong>cosinus</strong> avec celui de @@mot@@, le mot lui-même exclu, du plus proche au moins proche. @@E@@ a une ligne par mot de @@vocab@@ (une liste). Puis @@analogie(E, vocab, a, b, c)@@ : le mot x qui maximise cos(x, b − a + c), en excluant a, b et c (« a est à b ce que c est à x »).</p>`,
      starter: "import numpy as np\n\ndef plus_proches(E, vocab, mot, n):\n    d = np.linalg.norm(E - E[vocab.index(mot)], axis=1)\n    return [vocab[j] for j in np.argsort(d)[:n]]\n\ndef analogie(E, vocab, a, b, c):\n    v = E[vocab.index(b)] - E[vocab.index(a)] + E[vocab.index(c)]\n    return vocab[int(np.argmax(E @ v))]\n",
      solution: PY`import numpy as np

def _cos(E, v):
    return (E @ v) / (np.linalg.norm(E, axis=1) * np.linalg.norm(v))

def plus_proches(E, vocab, mot, n):
    i = vocab.index(mot)
    s = _cos(E, E[i])
    s[i] = -np.inf
    return [vocab[j] for j in np.argsort(-s)[:n]]

def analogie(E, vocab, a, b, c):
    ia, ib, ic = (vocab.index(m) for m in (a, b, c))
    s = _cos(E, E[ib] - E[ia] + E[ic])
    s[[ia, ib, ic]] = -np.inf
    return vocab[int(np.argmax(s))]`,
      tests: PY`import numpy as np
vocab = ["roi", "reine", "homme", "femme", "pomme", "poire"]
E = np.array([[3.0, 3.0, 0.1], [3.0, -3.0, 0.1], [1.0, 1.0, 0.0], [1.0, -1.0, 0.0], [0.1, 0.0, 2.0], [0.0, 0.2, 9.0]])
print(plus_proches(E, vocab, "roi", 2))
print(plus_proches(E, vocab, "pomme", 1))
print(analogie(E, vocab, "homme", "roi", "femme"))
print(analogie(E, vocab, "roi", "reine", "homme"))`,
      expected: "['homme', 'pomme']\n['poire']\nreine\nfemme",
      hint: "cos = (E @ v) / (‖lignes de E‖ · ‖v‖). Mets −inf aux mots à exclure avant argsort ou argmax. Attention : la distance euclidienne ou le produit scalaire seul favorisent les grands vecteurs."
    }
  },
  {
    id: "llm-04", section: "Fondations", title: "Attention multi-têtes et masque causal", xp: 140, setup: NIVEAU_A + LAB,
    theory: PY`<p><strong>Intuition.</strong> Dans « le chat que le chien poursuit dort », pour comprendre « dort » il faut retrouver « chat », six mots plus tôt. L'auto-attention (self-attention, Vaswani et al., 2017) laisse chaque position <strong>consulter directement toutes les autres</strong> : elle émet une requête (query), chaque position expose une clé (key), et la position récupère une moyenne des valeurs (values), pondérée par l'accord entre sa requête et chaque clé. Pas de récurrence : le chemin entre deux mots a une longueur 1, quelle que soit leur distance, et tous les calculs se font en parallèle. Le mécanisme d'attention de la leçon dl-31 était déjà celui-ci ; on y ajoute les projections apprises, les têtes multiples et le masque causal.</p>
<p><strong>Formalisation.</strong></p>
~~~text
entrée              X : (T, d)        T positions, d dimensions
projections         Q = X W_Q,  K = X W_K,  V = X W_V          W_Q, W_K : (d, d_k) ; W_V : (d, d_v)
attention           Attention(Q, K, V) = softmax(Q Kᵀ / √d_k + M) V
                    poids A = softmax(…) : (T, T), chaque ligne somme à 1
masque causal       M[t, s] = 0 si s ≤ t, −∞ si s > t : la position t ne voit pas l'avenir (indispensable pour
                    prédire le jeton suivant : sinon le modèle lirait la réponse)
facteur 1/√d_k      si q et k ont des composantes indépendantes de variance 1, q·k a une variance d_k :
                    sans l'échelle, les scores grandissent avec d_k et la softmax sature (gradients ≈ 0)
multi-têtes         h têtes de dimension d_k = d / h, calculées en parallèle sur des projections différentes :
                    MHA(X) = concat(tête₁ … tête_h) W_O          W_O : (h·d_v, d)
paramètres          4 d² + 4 d   (W_Q, W_K, W_V, W_O et leurs biais, avec d_k = d_v = d / h)
coût                O(T² d) en calcul, O(T²) en mémoire par tête : c'est la limite des longs contextes
~~~
<p>Pourquoi diviser par √d_k :</p>
~~~py
import numpy as np

def softmax(z):
    e = np.exp(z - z.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)

rng = np.random.default_rng(0)
for d in (4, 64, 512):
    q, k = rng.normal(size=(1000, d)), rng.normal(size=(1000, 16, d))    # 1 000 requêtes, 16 clés chacune
    s = np.einsum("nd,nkd->nk", q, k)
    print(f"d_k = {d:3d} : écart-type de q·k {s.std():5.1f} ; plus grand poids, en moyenne : "
          f"{softmax(s).max(axis=1).mean():.2f} sans échelle, {softmax(s / np.sqrt(d)).max(axis=1).mean():.2f} avec 1/√d_k")
~~~
<p>Sans l'échelle, à d_k = 512, la softmax met 94 % du poids sur une seule clé : elle est presque un argmax, et son gradient presque nul. Avec 1/√d_k, la répartition ne dépend plus de la dimension.</p>
<p>L'attention multi-têtes écrite en NumPy, comparée à la couche @@MultiHeadAttention@@ de Keras à qui on donne les mêmes poids. Keras range ses noyaux en (d, têtes, d_k) ; on les aplatit en (d, têtes · d_k) :</p>
~~~py
import numpy as np
import keras
from keras import layers

def softmax(z):
    e = np.exp(z - z.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)

def mha(x, Wq, bq, Wk, bk, Wv, bv, Wo, bo, h, causal):
    """x : (lot, T, d). Noyaux au format Keras : Wq (d, h, dk), Wo (h, dv, d)."""
    lot, T, d = x.shape
    dk = Wq.shape[2]
    def tetes(W, b):                                       # (lot, T, d) → (lot, h, T, dk)
        return (x @ W.reshape(d, -1) + b.reshape(-1)).reshape(lot, T, h, -1).transpose(0, 2, 1, 3)
    Q, K, V = tetes(Wq, bq), tetes(Wk, bk), tetes(Wv, bv)
    scores = Q @ K.transpose(0, 1, 3, 2) / np.sqrt(dk)     # (lot, h, T, T)
    if causal:
        scores = np.where(np.tril(np.ones((T, T), dtype=bool)), scores, -np.inf)
    A = softmax(scores)
    O = (A @ V).transpose(0, 2, 1, 3).reshape(lot, T, -1)   # on recolle les têtes
    return O @ Wo.reshape(-1, Wo.shape[-1]) + bo, A

rng = np.random.default_rng(0)
x = rng.normal(size=(2, 5, 8))
couche = layers.MultiHeadAttention(num_heads=2, key_dim=4)
couche(x, x)                                                # construit la couche (crée les poids)
couche.set_weights([rng.normal(0, 0.5, w.shape) for w in couche.get_weights()])
print([tuple(w.shape) for w in couche.get_weights()])
print("paramètres :", couche.count_params(), "= 4·8² + 4·8")
attendu, poids_k = couche(x, x, use_causal_mask=True, return_attention_scores=True)
mien, A = mha(x, *couche.get_weights(), h=2, causal=True)
print("même sortie que Keras :", np.allclose(mien, np.asarray(attendu), atol=1e-5),
      "; mêmes poids d'attention :", np.allclose(A, np.asarray(poids_k), atol=1e-5))
print("poids de la tête 1 (masque causal : rien au-dessus de la diagonale) :")
print(np.round(A[0, 0], 2))
~~~
<p>La première ligne ne voit que la position 1 (poids 1), la deuxième se partage entre 1 et 2, et ainsi de suite. Chaque tête a sa propre matrice de poids : avec des poids appris, certaines suivent la syntaxe, d'autres la position précédente, d'autres des mots répétés (les « têtes d'induction » qui copient un motif déjà vu, Olsson et al., 2022).</p>
<p><strong>Variantes utilisées par les LLM récents</strong> : l'attention à requêtes groupées (grouped-query attention, GQA) partage chaque tête de clés et de valeurs entre plusieurs têtes de requêtes (Llama 3 8B : 32 têtes de requêtes, 8 têtes de clés et valeurs) pour réduire le cache KV de la leçon llm-16 ; la multi-query attention pousse jusqu'à une seule tête de clés et valeurs. FlashAttention calcule exactement la même chose, par blocs, sans jamais stocker la matrice T × T.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Le masque à l'envers (@@np.triu@@ au lieu de @@np.tril@@) : le modèle voit l'avenir, la perte d'entraînement s'effondre, et le modèle ne sait rien générer.</li>
<li>Masquer avec 0 au lieu de −∞ (ou d'un grand négatif) <em>avant</em> la softmax : exp(0) = 1, la position masquée garde du poids.</li>
<li>Oublier 1/√d_k : l'entraînement marche à petite dimension et se dégrade quand on agrandit le modèle.</li>
<li>Confondre l'ordre des arguments de Keras : @@couche(query, value, key)@@ ; sans @@key@@, la clé est la valeur. Pour l'auto-attention, @@couche(x, x)@@.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi plusieurs têtes plutôt qu'une grande ?</summary><p>Une tête produit une seule moyenne pondérée par position : elle ne peut suivre qu'un type de relation à la fois. h têtes de dimension d/h, pour le même coût, suivent h relations différentes (syntaxe, coréférence, position voisine) dans des sous-espaces différents.</p></details>
<details><summary>Quelle est la complexité de l'auto-attention, et pourquoi est-ce un problème ?</summary><p>O(T² d) en calcul et O(T²) en mémoire : doubler le contexte quadruple le coût de l'attention. D'où FlashAttention (même résultat, mémoire linéaire), l'attention à fenêtre glissante, et les méthodes de cache.</p></details>
<details><summary>Pourquoi un masque causal ?</summary><p>Un décodeur apprend à prédire le jeton t + 1 à partir des jetons 1 à t, pour toutes les positions d'une séquence en une seule passe. Sans masque, la position t verrait le jeton t + 1 et recopierait la réponse.</p></details>`,
    quiz: [
      { q: "Pourquoi divise-t-on les scores Q Kᵀ par √d_k ?", options: ["Pour économiser du calcul", "Parce que la variance de q·k croît comme d_k : sans l'échelle, la softmax sature et son gradient s'annule", "Pour que les poids somment à 1", "Pour normaliser les valeurs V"], answer: 1, explain: "Avec des composantes de variance 1, q·k est une somme de d_k termes de variance 1 ; diviser par √d_k ramène la variance à 1." },
      { q: "Quelle forme a la matrice de poids d'une tête d'attention sur une séquence de T jetons ?", options: ["(T, d)", "(T, T), chaque ligne sommant à 1", "(d, d)", "(T,)"], answer: 1, explain: "Un poids pour chaque couple (position qui lit, position lue) : c'est l'origine du coût O(T²)." },
      { q: "Combien de paramètres a MultiHeadAttention(num_heads=8, key_dim=64) sur des vecteurs de dimension 512 ?", options: ["262 144", "1 050 624 : 4 · 512² + 4 · 512", "4 096", "2 097 152"], answer: 1, explain: "Quatre projections 512 × (8 · 64) = 512 × 512, et quatre vecteurs de biais de 512." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@attention(Q, K, V, causal)@@ pour une tête : Q, K et V ont la forme (lot, T, d) ; renvoie la sortie (lot, T, d) et les poids (lot, T, T). Échelle 1/√d ; si @@causal@@, la position t ne voit que les positions ≤ t. Les tests comparent ta fonction à une couche Keras @@MultiHeadAttention@@ à une tête, sans biais, dont toutes les projections sont l'identité : elle calcule alors exactement softmax(X Xᵀ/√d) X.</p>`,
      starter: "import numpy as np\n\ndef attention(Q, K, V, causal):\n    s = Q @ K.transpose(0, 2, 1)\n    if causal:\n        s = s * np.tril(np.ones(s.shape[-2:]))\n    e = np.exp(s - s.max(axis=-1, keepdims=True))\n    A = e / e.sum(axis=-1, keepdims=True)\n    return A @ V, A\n",
      solution: PY`import numpy as np

def attention(Q, K, V, causal):
    d = Q.shape[-1]
    s = Q @ K.transpose(0, 2, 1) / np.sqrt(d)
    if causal:
        T, S = s.shape[-2:]
        s = np.where(np.tril(np.ones((T, S), dtype=bool)), s, -np.inf)
    e = np.exp(s - s.max(axis=-1, keepdims=True))
    A = e / e.sum(axis=-1, keepdims=True)
    return A @ V, A`,
      tests: PY`import numpy as np
import keras
from keras import layers
rng = np.random.default_rng(1)
x = rng.normal(size=(2, 4, 3))
c = layers.MultiHeadAttention(num_heads=1, key_dim=3, use_bias=False)
c(x, x)
I = np.eye(3)
c.set_weights([I.reshape(3, 1, 3)] * 3 + [I.reshape(1, 3, 3)])
for causal in (False, True):
    y, A = attention(x, x, x, causal)
    yk, Ak = c(x, x, use_causal_mask=causal, return_attention_scores=True)
    print(causal, y.shape, A.shape, np.allclose(y, np.asarray(yk), atol=1e-5), np.allclose(A, np.asarray(Ak)[:, 0], atol=1e-5))
y, A = attention(np.ones((1, 3, 2)), np.ones((1, 3, 2)), np.arange(6.0).reshape(1, 3, 2), True)
print(np.round(A[0], 3).tolist())
print(np.round(y[0], 3).tolist())`,
      expected: "False (2, 4, 3) (2, 4, 4) True True\nTrue (2, 4, 3) (2, 4, 4) True True\n[[1.0, 0.0, 0.0], [0.5, 0.5, 0.0], [0.333, 0.333, 0.333]]\n[[0.0, 1.0], [1.0, 2.0], [2.0, 3.0]]",
      hint: "Scores Q Kᵀ / √d ; pour le masque causal, np.where(np.tril(…), s, −inf) avant la softmax (multiplier par 0 laisse un poids exp(0) = 1). Soustrais le maximum de chaque ligne avant l'exponentielle."
    }
  },
  {
    id: "llm-05", section: "Fondations", title: "Encoder la position : sinusoïdes, positions apprises, RoPE", xp: 130, setup: NIVEAU_A,
    theory: PY`<p><strong>Intuition.</strong> L'attention ne voit pas l'ordre : elle compare des vecteurs deux à deux et fait des moyennes, ce qui ne change pas si on mélange les mots. Pour elle, « le chien mord l'homme » et « l'homme mord le chien » sont le même sac de mots. Il faut donc injecter la position : en l'<strong>ajoutant</strong> au plongement de chaque jeton (sinusoïdes du transformer d'origine, positions apprises de GPT-2 et BERT), ou en <strong>tournant</strong> les requêtes et les clés d'un angle qui dépend de la position (RoPE, utilisé par Llama, Mistral, Qwen et la plupart des LLM ouverts).</p>
<p><strong>Formalisation.</strong></p>
~~~text
équivariance        sans position, Attn(P X) = P Attn(X) pour toute permutation P des lignes
sinusoïdal          PE[p, 2i] = sin(p / 10000^(2i/d)),  PE[p, 2i+1] = cos(p / 10000^(2i/d)) ;  entrée = X + PE
                    des fréquences géométriques, de 2π à 10000·2π positions ; PE[p+k] = R_k · PE[p] (rotation)
appris              une table (T_max, d) entraînée comme un plongement (Keras : Embedding(T_max, d) sur 0 … T−1)
                    simple, mais rien n'est appris au-delà de T_max (GPT-2 : 1 024 positions ; BERT : 512)
RoPE                pour chaque paire de dimensions (2i, 2i+1), rotation d'angle p·θ_i, θ_i = base^(−2i/d) :
(Su et al., 2021)       [x₂ᵢ, x₂ᵢ₊₁] ← [x₂ᵢ cos pθᵢ − x₂ᵢ₊₁ sin pθᵢ,  x₂ᵢ sin pθᵢ + x₂ᵢ₊₁ cos pθᵢ]
                    appliqué à q (position m) et k (position n), jamais à v
propriété           ⟨R_m q, R_n k⟩ = ⟨q, R_{n−m} k⟩ : le score ne dépend que de la distance relative n − m
base                10 000 dans RoFormer et Llama 2 ; 500 000 dans Llama 3 (longueurs d'onde plus longues, pour un
                    contexte de 8 192 jetons puis 128 000 avec un réajustement des fréquences)
~~~
<p>L'attention sans position est aveugle à l'ordre :</p>
~~~py
import numpy as np

def auto_attention(X):
    s = X @ X.T / np.sqrt(X.shape[1])
    A = np.exp(s - s.max(axis=1, keepdims=True))
    return (A / A.sum(axis=1, keepdims=True)) @ X

rng = np.random.default_rng(0)
plongement = {m: rng.normal(size=8) for m in ["le", "chien", "mord", "l'homme"]}
phrase1 = np.stack([plongement[m] for m in "le chien mord l'homme".split()])
phrase2 = np.stack([plongement[m] for m in "l'homme mord le chien".split()])
y1, y2 = auto_attention(phrase1), auto_attention(phrase2)
print("même vecteur pour « chien » dans les deux phrases :", np.allclose(y1[1], y2[3]))
print("même résumé de phrase (moyenne) :", np.allclose(y1.mean(axis=0), y2.mean(axis=0)))
~~~
<p>Les encodages sinusoïdal et RoPE, et la propriété qui fait le succès de RoPE : le score entre une requête et une clé ne dépend que de leur écart.</p>
~~~py
import numpy as np

def sinusoidal(T, d):
    p = np.arange(T)[:, None]
    freq = 10000.0 ** (-np.arange(0, d, 2) / d)
    PE = np.zeros((T, d))
    PE[:, 0::2], PE[:, 1::2] = np.sin(p * freq), np.cos(p * freq)
    return PE

def rope(x, positions, base=10000.0):
    """x : (T, d), d pair ; tourne chaque paire (2i, 2i+1) de l'angle position · base^(−2i/d)."""
    d = x.shape[1]
    angle = np.asarray(positions)[:, None] * base ** (-np.arange(0, d, 2) / d)
    c, s = np.cos(angle), np.sin(angle)
    y = np.empty_like(x)
    y[:, 0::2] = x[:, 0::2] * c - x[:, 1::2] * s
    y[:, 1::2] = x[:, 0::2] * s + x[:, 1::2] * c
    return y

PE = sinusoidal(200, 16)
print("PE · PE ne dépend que de l'écart :", round(PE[10] @ PE[13], 4), round(PE[150] @ PE[153], 4))
rng = np.random.default_rng(0)
q, k = rng.normal(size=(1, 16)), rng.normal(size=(1, 16))
score = lambda m, n: float((rope(q, [m]) @ rope(k, [n]).T)[0, 0])
print("RoPE, écart 2 :", round(score(5, 3), 4), round(score(105, 103), 4), round(score(1005, 1003), 4))
print("RoPE, écart 40 :", round(score(50, 10), 4), "; la norme est conservée :",
      np.isclose(np.linalg.norm(rope(q, [77])), np.linalg.norm(q)))
for base in (10000.0, 500000.0):
    onde = 2 * np.pi * base ** (np.arange(0, 128, 2) / 128)
    print(f"base {base:>8.0f}, d_k = 128 : longueur d'onde la plus longue ≈ {onde.max():,.0f} positions")
~~~
<p>Un même écart (2) donne le même score à la position 5 ou 1 005 : RoPE encode une position <em>relative</em>, ce qui généralise mieux qu'une table de positions absolues. Avec une base de 10 000 et des têtes de dimension 128, la plus lente des rotations fait un tour en 54 000 positions environ ; Llama 3 a porté la base à 500 000 pour viser des contextes plus longs. Les techniques d'extension de contexte (interpolation de positions, YaRN) jouent sur ces fréquences.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Deux conventions de RoPE coexistent : paires de dimensions voisines (2i, 2i+1), comme ci-dessus et dans l'article, ou moitiés (i, i + d/2), comme dans l'implémentation Llama de Hugging Face (@@rotate_half@@). Elles ne sont pas interchangeables : charger des poids entraînés avec l'une dans un code qui utilise l'autre donne un modèle qui ne marche plus, sans erreur.</li>
<li>Appliquer RoPE aux valeurs, ou après la projection de sortie : on ne tourne que q et k, après leur projection.</li>
<li>Dépasser la longueur d'entraînement : une table apprise n'a pas de ligne pour la position 2 000 si on s'est arrêté à 1 024 ; RoPE ne plante pas, mais la qualité se dégrade au-delà des écarts vus à l'entraînement.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi un transformer a-t-il besoin d'un encodage de position ?</summary><p>L'auto-attention est équivariante par permutation : sans information de position, mélanger les jetons mélange les sorties de la même façon, et le modèle ne peut pas distinguer « le chien mord l'homme » de l'inverse. (Un décodeur causal reçoit un peu d'information d'ordre par son masque, mais beaucoup moins.)</p></details>
<details><summary>Qu'apporte RoPE par rapport à des positions absolues apprises ?</summary><p>Le score d'attention ne dépend que de la distance relative, sans paramètre à apprendre ; le modèle généralise mieux d'une position à l'autre, et on peut étendre le contexte en ajustant les fréquences (interpolation, YaRN) plutôt qu'en réentraînant une table.</p></details>`,
    quiz: [
      { q: "On permute les jetons d'une phrase donnée à une auto-attention sans encodage de position. Que deviennent les sorties ?", options: ["Elles changent de façon imprévisible", "Elles sont permutées de la même façon : l'attention ne voit pas l'ordre", "Elles restent dans le même ordre", "Le modèle refuse l'entrée"], answer: 1, explain: "Attn(P X) = P Attn(X) : chaque jeton reçoit la même sortie, quelle que soit sa place." },
      { q: "Avec RoPE, de quoi dépend le score entre la requête en position m et la clé en position n ?", options: ["De m seulement", "De q, k et de l'écart n − m", "De m + n", "De la longueur de la séquence"], answer: 1, explain: "⟨R_m q, R_n k⟩ = ⟨q, R_{n−m} k⟩ : les rotations se composent, seul l'écart reste." },
      { q: "À quels vecteurs applique-t-on la rotation de RoPE ?", options: ["Aux plongements d'entrée", "Aux requêtes et aux clés, après projection", "Aux valeurs", "À la sortie de l'attention"], answer: 1, explain: "Seul le score q·k doit dépendre de la position relative ; les valeurs transportent le contenu." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@rope(x, positions, base)@@ : x a la forme (T, d) avec d pair, @@positions@@ une liste de T entiers. Pour chaque paire de dimensions voisines (2i, 2i+1), applique la rotation d'angle p · base^(−2i/d), où p est la position de la ligne : x₂ᵢ ← x₂ᵢ cos − x₂ᵢ₊₁ sin, x₂ᵢ₊₁ ← x₂ᵢ sin + x₂ᵢ₊₁ cos (avec les valeurs d'avant la rotation). Ne modifie pas x.</p>`,
      starter: "import numpy as np\n\ndef rope(x, positions, base):\n    d = x.shape[1]\n    angle = np.asarray(positions)[:, None] * base ** (-np.arange(0, d, 2) / d)\n    y = x.copy()\n    y[:, 0::2] = x[:, 0::2] * np.cos(angle) - x[:, 1::2] * np.sin(angle)\n    y[:, 1::2] = y[:, 0::2] * np.sin(angle) + x[:, 1::2] * np.cos(angle)\n    return y\n",
      solution: PY`import numpy as np

def rope(x, positions, base):
    d = x.shape[1]
    angle = np.asarray(positions, dtype=float)[:, None] * base ** (-np.arange(0, d, 2) / d)
    c, s = np.cos(angle), np.sin(angle)
    y = np.empty_like(x, dtype=float)
    y[:, 0::2] = x[:, 0::2] * c - x[:, 1::2] * s
    y[:, 1::2] = x[:, 0::2] * s + x[:, 1::2] * c
    return y`,
      tests: PY`import numpy as np
print(np.round(rope(np.array([[1.0, 0.0]]), [1], 10000.0), 4).tolist())
print(np.round(rope(np.array([[1.0, 2.0, 3.0, 4.0]]), [2], 100.0), 4).tolist())
rng = np.random.default_rng(0)
q, k = rng.normal(size=(1, 8)), rng.normal(size=(1, 8))
a = (rope(q, [7], 10000.0) @ rope(k, [4], 10000.0).T)[0, 0]
b = (rope(q, [307], 10000.0) @ rope(k, [304], 10000.0).T)[0, 0]
x = rng.normal(size=(3, 8)); avant = x.copy()
y = rope(x, [0, 5, 9], 10000.0)
print(np.isclose(a, b), np.allclose(y[0], x[0]), np.allclose(np.linalg.norm(y, axis=1), np.linalg.norm(x, axis=1)), np.array_equal(x, avant))`,
      expected: "[[0.5403, 0.8415]]\n[[-2.2347, 0.077, 2.1455, 4.5163]]\nTrue True True True",
      hint: "angle a la forme (T, d/2). Calcule les deux nouvelles moitiés à partir de x (pas de y déjà modifié) : y[:, 0::2] et y[:, 1::2] utilisent tous deux x[:, 0::2] et x[:, 1::2]."
    }
  },
  {
    id: "llm-06", section: "Fondations", title: "Le bloc transformer", xp: 130, setup: NIVEAU_A + LAB,
    theory: PY`<p><strong>Intuition.</strong> Un transformer empile des blocs identiques. Chacun fait deux choses : l'attention <strong>mélange</strong> l'information entre positions, puis un petit réseau dense, le même pour toutes les positions (feed-forward network, FFN), la <strong>transforme</strong> position par position. Autour de chaque sous-couche, une connexion résiduelle (x + f(x), leçon dl-25) et une normalisation. Le vecteur qui traverse le modèle, enrichi par chaque bloc sans jamais être remplacé, s'appelle le flux résiduel (residual stream).</p>
<p><strong>Formalisation.</strong></p>
~~~text
pré-normalisation      x ← x + MHA(Norm(x))           GPT-2 et après, Llama : l'entraînement profond est stable
(pre-norm)             x ← x + FFN(Norm(x))           ; une normalisation finale avant la couche de sortie
post-normalisation     x ← Norm(x + MHA(x))           transformer d'origine, BERT : demande un échauffement du taux
(post-norm)            x ← Norm(x + FFN(x))           d'apprentissage, instable au-delà de quelques dizaines de couches
FFN classique          FFN(x) = W₂ · gelu(W₁ x + b₁) + b₂            couche cachée de 4 d
SwiGLU (Llama)         FFN(x) = W₂ · (silu(W₁ x) ⊙ W₃ x)              trois matrices, couche cachée ≈ 8 d / 3, sans biais
LayerNorm              y = γ ⊙ (x − μ) / √(σ² + ε) + β                 μ, σ² : moyenne et variance sur les d composantes
RMSNorm                y = γ ⊙ x / √(mean(x²) + ε)                     ni centrage ni β : plus simple, aussi bon (Zhang et
(Llama, T5)                                                            Sennrich, 2019)
paramètres d'un bloc   attention 4d² + 4d ; FFN 8d² + 5d ; 2 LayerNorm 4d   → 12 d² + 13 d
~~~
<p>RMSNorm et LayerNorm, comparées à la couche Keras :</p>
~~~py
import numpy as np
import keras
from keras import layers

def layer_norm(x, g, b, eps=1e-3):                          # epsilon par défaut de Keras : 0,001
    mu, var = x.mean(axis=-1, keepdims=True), x.var(axis=-1, keepdims=True)
    return g * (x - mu) / np.sqrt(var + eps) + b

def rms_norm(x, g, eps=1e-6):
    return g * x / np.sqrt(np.mean(x ** 2, axis=-1, keepdims=True) + eps)

rng = np.random.default_rng(0)
x = rng.normal(3.0, 2.0, size=(4, 8))                       # des vecteurs décentrés
g, b = rng.normal(1.0, 0.1, 8), rng.normal(0.0, 0.1, 8)
ln = layers.LayerNormalization()
ln.build((None, 8))
ln.set_weights([g, b])
print("LayerNorm comme Keras :", np.allclose(layer_norm(x, g, b), np.asarray(ln(x)), atol=1e-5))
y = rms_norm(x, np.ones(8))
print("RMSNorm : moyenne", np.round(y.mean(axis=1), 2), "; racine de la moyenne des carrés", np.round(np.sqrt((y ** 2).mean(axis=1)), 3))
~~~
<p>LayerNorm centre et réduit chaque vecteur ; RMSNorm le ramène seulement à une norme fixe, sans le centrer (les moyennes restent entre 0,7 et 1 ici). Llama s'en contente, et gagne un peu de calcul.</p>
<p>Le bloc complet, en Keras (API fonctionnelle), et le compte de ses paramètres. Puis le même compte pour GPT-2 (version 124M : 12 blocs, d = 768, vocabulaire de 50 257 jetons, 1 024 positions, matrice de sortie partagée avec celle des plongements) :</p>
~~~py
import keras
from keras import layers

def bloc(x, d, tetes):
    h = layers.LayerNormalization()(x)
    x = layers.Add()([x, layers.MultiHeadAttention(num_heads=tetes, key_dim=d // tetes)(h, h, use_causal_mask=True)])
    h = layers.LayerNormalization()(x)
    f = layers.Dense(d)(layers.Dense(4 * d, activation="gelu")(h))
    return layers.Add()([x, f])

d = 64
entree = keras.Input(shape=(32, d))
modele = keras.Model(entree, bloc(entree, d, tetes=4))
print("un bloc, d = 64 :", modele.count_params(), "paramètres ; formule 12d² + 13d =", 12 * d ** 2 + 13 * d)

def params_gpt2(V, T, d, L):
    return V * d + T * d + L * (12 * d ** 2 + 13 * d) + 2 * d   # plongements, positions, blocs, LayerNorm finale
n = params_gpt2(50257, 1024, 768, 12)
print(f"GPT-2 : {n:,} paramètres, dont {50257 * 768 / n:.0%} dans la table des plongements")
~~~
<p>On retrouve les 124 millions de paramètres de GPT-2, dont près d'un tiers dans la seule table des plongements. Les deux tiers des paramètres d'un bloc sont dans le FFN (8d² contre 4d²) : c'est là, selon les travaux d'interprétabilité, que le modèle stocke l'essentiel de ses « connaissances ».</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Normaliser le flux résiduel lui-même (post-norm) dans un modèle profond, sans échauffement du taux d'apprentissage : la perte diverge dès les premiers pas.</li>
<li>Oublier la normalisation finale en pré-norm : le flux résiduel grandit de bloc en bloc, et la couche de sortie reçoit des vecteurs d'échelle arbitraire.</li>
<li>Confondre les ε : 10⁻³ par défaut dans Keras, 10⁻⁵ dans PyTorch et dans Llama 3 (@@rms_norm_eps@@). Recharger des poids avec un autre ε change légèrement les sorties.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi la pré-normalisation est-elle devenue la norme ?</summary><p>Avec x + f(Norm(x)), le flux résiduel est un chemin d'identité de l'entrée à la sortie : le gradient le traverse sans être renormalisé à chaque couche. L'entraînement de modèles très profonds est stable sans échauffement délicat.</p></details>
<details><summary>À quoi sert le FFN, si l'attention fait déjà le travail ?</summary><p>L'attention ne fait que des moyennes pondérées de vecteurs de valeurs : un mélange presque linéaire. Le FFN, appliqué à chaque position, apporte la non-linéarité et la majorité des paramètres.</p></details>
<details><summary>Combien de paramètres a un bloc de dimension d ?</summary><p>Environ 12 d² : 4 d² pour l'attention (Q, K, V, sortie) et 8 d² pour un FFN de largeur 4 d. Un modèle de L blocs a donc environ 12 L d² paramètres, plus les plongements.</p></details>`,
    quiz: [
      { q: "Dans un bloc pré-normalisé, où se trouve la normalisation ?", options: ["Après l'addition résiduelle : Norm(x + f(x))", "À l'entrée de chaque sous-couche : x + f(Norm(x))", "Seulement à la fin du modèle", "Nulle part"], answer: 1, explain: "Le flux résiduel x n'est jamais normalisé lui-même ; seule l'entrée de l'attention et du FFN l'est." },
      { q: "Quelle différence entre RMSNorm et LayerNorm ?", options: ["Aucune", "RMSNorm ne soustrait pas la moyenne et n'a pas de biais β : elle divise par la racine de la moyenne des carrés", "RMSNorm normalise sur le lot", "RMSNorm n'a pas de paramètres"], answer: 1, explain: "y = γ x / √(mean(x²) + ε) : un calcul de moins, et en pratique la même qualité." },
      { q: "Dans un bloc avec un FFN de largeur 4d, quelle part des paramètres est dans le FFN ?", options: ["Environ un tiers", "Environ deux tiers : 8d² contre 4d² pour l'attention", "La moitié", "Presque rien"], answer: 1, explain: "W₁ (d × 4d) et W₂ (4d × d) font 8d² ; Q, K, V et la sortie, 4d²." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@rms_norm(x, g, eps)@@ (normalisation sur le dernier axe) et @@params_llama(V, d, L, ffn, tetes, tetes_kv)@@ : le nombre de paramètres d'un modèle de type Llama, sans aucun biais. Par bloc : Q et la sortie font d × d chacune ; K et V font d × (tetes_kv · d / tetes) chacune (attention à requêtes groupées) ; le FFN SwiGLU a trois matrices d × ffn ; deux RMSNorm de d paramètres. En plus : la table des plongements (V × d), une RMSNorm finale (d) et une matrice de sortie <strong>non partagée</strong> (d × V). Les tests vérifient ton compte sur la configuration publiée de Llama 3 8B.</p>`,
      starter: "import numpy as np\n\ndef rms_norm(x, g, eps):\n    return g * (x - x.mean(axis=-1, keepdims=True)) / np.sqrt(x.var(axis=-1, keepdims=True) + eps)\n\ndef params_llama(V, d, L, ffn, tetes, tetes_kv):\n    return V * d + L * (12 * d * d)\n",
      solution: PY`import numpy as np

def rms_norm(x, g, eps):
    return g * x / np.sqrt(np.mean(x ** 2, axis=-1, keepdims=True) + eps)

def params_llama(V, d, L, ffn, tetes, tetes_kv):
    d_kv = tetes_kv * d // tetes
    bloc = 2 * d * d + 2 * d * d_kv + 3 * d * ffn + 2 * d
    return V * d + L * bloc + d + d * V`,
      tests: PY`import numpy as np
print(np.round(rms_norm(np.array([[3.0, 4.0]]), np.ones(2), 0.0), 4).tolist())
print(np.round(rms_norm(np.array([[1.0, 1.0, 1.0, 5.0]]), np.array([1.0, 2.0, 1.0, 1.0]), 1e-6), 4).tolist())
n = params_llama(V=128256, d=4096, L=32, ffn=14336, tetes=32, tetes_kv=8)   # Llama 3 8B (config.json publiée)
print(f"{n:,}", round(n / 1e9, 2))
print(params_llama(V=10, d=8, L=1, ffn=16, tetes=2, tetes_kv=2))`,
      expected: "[[0.8485, 1.1314]]\n[[0.378, 0.7559, 0.378, 1.8898]]\n8,030,261,248 8.03\n824",
      hint: "rms_norm : g · x / √(mean(x²) + ε), sans soustraire la moyenne. Pour Llama 3 8B, d_kv = 8 · 4096 / 32 = 1 024 ; le total doit approcher 8,03 milliards."
    }
  },
  {
    id: "llm-07", section: "Fondations", title: "Encodeur, décodeur, encodeur-décodeur : BERT, GPT, T5", xp: 120, setup: NIVEAU_A + HF,
    theory: PY`<p><strong>Intuition.</strong> Le même bloc transformer donne trois familles de modèles, selon ce que chaque position a le droit de voir et selon l'exercice sur lequel on l'entraîne. Un <strong>encodeur</strong> (BERT) voit toute la phrase et apprend à boucher des trous : excellent pour comprendre (classer, extraire, comparer). Un <strong>décodeur</strong> (GPT) ne voit que le passé et apprend à prédire la suite : il sait générer. Un <strong>encodeur-décodeur</strong> (T5, le transformer d'origine) lit une entrée entière, puis écrit une sortie : traduction, résumé. Presque tous les LLM actuels sont des décodeurs seuls : un seul objectif simple, qui passe à l'échelle et qui couvre toutes les tâches en les écrivant comme du texte à continuer.</p>
<p><strong>Formalisation.</strong></p>
<table><tr><th></th><th>Encodeur seul</th><th>Décodeur seul</th><th>Encodeur-décodeur</th></tr>
<tr><td>exemples</td><td>BERT (2018), RoBERTa, DeBERTa</td><td>GPT-2, GPT-3, Llama, Mistral, Qwen</td><td>T5 (2019), BART, le transformer d'origine</td></tr>
<tr><td>masque d'attention</td><td>aucun : bidirectionnel</td><td>causal</td><td>encodeur bidirectionnel ; décodeur causal, plus une attention croisée vers toute la sortie de l'encodeur</td></tr>
<tr><td>objectif de pré-entraînement</td><td>modèle de langue masqué (masked language modeling, MLM) : 15 % des jetons à retrouver</td><td>prédire le jeton suivant (causal LM), à toutes les positions</td><td>corruption de segments (span corruption) : retrouver des groupes de jetons remplacés par des sentinelles</td></tr>
<tr><td>usage actuel</td><td>classification, extraction d'entités, plongements de phrases et reranking pour le RAG (leçons llm-19 et llm-20)</td><td>génération, assistants, code, agents</td><td>traduction, résumé ; moins répandu aujourd'hui</td></tr></table>
<p>Les trois masques, et les deux objectifs « à trous » :</p>
~~~py
import numpy as np

T = 5
print("encodeur (BERT) : chaque position voit tout\n", np.ones((T, T), dtype=int), sep="")
print("décodeur (GPT) : seulement le passé et soi-même\n", np.tril(np.ones((T, T), dtype=int)), sep="")
print("attention croisée de T5 : chacun des 3 jetons du décodeur lit les 5 jetons de l'encodeur\n", np.ones((3, T), dtype=int), sep="")

def masquer_mlm(ids, rng, id_masque, V, p=0.15):
    """BERT : p des positions à prédire ; parmi elles 80 % → [MASK], 10 % → un jeton au hasard, 10 % inchangées."""
    ids = np.asarray(ids)
    choisi = rng.random(ids.shape) < p
    r = rng.random(ids.shape)
    entree = ids.copy()
    entree[choisi & (r < 0.8)] = id_masque
    hasard = choisi & (r >= 0.8) & (r < 0.9)
    entree[hasard] = rng.integers(0, V, hasard.sum())
    cibles = np.where(choisi, ids, -100)                # -100 : « pas de perte ici », convention de Hugging Face
    return entree, cibles

rng = np.random.default_rng(0)
ids = rng.integers(5, 1000, 200_000)
entree, cibles = masquer_mlm(ids, rng, id_masque=4, V=1000)
c = cibles != -100
print(f"à prédire : {c.mean():.3f} des positions ; parmi elles [MASK] {np.mean(entree[c] == 4):.3f}, "
      f"inchangées {np.mean(entree[c] == ids[c]):.3f}, autre jeton {np.mean((entree[c] != 4) & (entree[c] != ids[c])):.3f}")

def corruption_t5(mots, segments):
    """T5 : chaque segment (début, longueur) est remplacé par une sentinelle ; la cible liste les segments retirés."""
    entree, cible, i = [], [], 0
    for k, (debut, longueur) in enumerate(segments):
        entree += mots[i:debut] + [f"<extra_id_{k}>"]
        cible += [f"<extra_id_{k}>"] + mots[debut:debut + longueur]
        i = debut + longueur
    return " ".join(entree + mots[i:]), " ".join(cible + [f"<extra_id_{len(segments)}>"])

e, c = corruption_t5("le chat que le chien poursuit dort sur le canapé".split(), [(1, 1), (4, 2), (8, 1)])
print("entrée T5 :", e)
print("cible T5  :", c)
~~~
<p>Pourquoi 10 % de jetons laissés tels quels et 10 % remplacés au hasard ? Le jeton @@[MASK]@@ n'apparaît jamais quand on utilise le modèle ; si on ne masquait qu'avec lui, BERT apprendrait que « le jeton visible est toujours juste » et ne construirait une bonne représentation que pour les positions masquées. Le défaut de l'objectif MLM : on n'apprend que sur 15 % des positions, contre 100 % pour un décodeur, qui calcule une perte à chaque position en une seule passe.</p>
<p>Avec Hugging Face (non exécuté par Boucle ; identifiants de modèles du Hub, API vérifiée avec transformers 5.27.1). La tâche @@text2text-generation@@ des versions 4 n'existe plus dans les pipelines de la version 5 : pour T5, on appelle @@generate@@ directement.</p>
~~~py norun
from transformers import AutoModelForCausalLM, AutoModelForSeq2SeqLM, AutoTokenizer, pipeline

remplir = pipeline("fill-mask", model="google-bert/bert-base-uncased")          # encodeur : boucher un trou
print(remplir("The capital of France is [MASK].")[0]["token_str"])

tok = AutoTokenizer.from_pretrained("openai-community/gpt2")                    # décodeur : continuer un texte
gpt2 = AutoModelForCausalLM.from_pretrained("openai-community/gpt2")
entree = tok("The transformer architecture", return_tensors="pt")
print(tok.decode(gpt2.generate(**entree, max_new_tokens=20, do_sample=False)[0]))

tok5 = AutoTokenizer.from_pretrained("google-t5/t5-small")                      # encodeur-décodeur : transformer une entrée
t5 = AutoModelForSeq2SeqLM.from_pretrained("google-t5/t5-small")
entree = tok5("translate English to French: The model is learning.", return_tensors="pt")
print(tok5.decode(t5.generate(**entree, max_new_tokens=20)[0], skip_special_tokens=True))
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Utiliser BERT pour générer du texte : il n'a jamais appris à continuer une phrase de gauche à droite.</li>
<li>Prendre le vecteur du jeton @@[CLS]@@ d'un BERT brut comme plongement de phrase : sans entraînement spécifique (Sentence-BERT), la similarité cosinus de ces vecteurs est médiocre.</li>
<li>Croire qu'un décodeur « ne comprend pas » faute d'attention bidirectionnelle : à la dernière position, il a vu tout le texte. C'est seulement pour les positions intermédiaires que la vue est partielle.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi les LLM sont-ils presque tous des décodeurs seuls ?</summary><p>Un seul objectif (le jeton suivant) qui donne un signal à chaque position, des données sans annotation à volonté, une génération naturelle, et toutes les tâches exprimables comme une suite de texte (consigne, puis réponse). L'architecture est aussi plus simple à faire passer à l'échelle et à servir (un seul empilement, un cache KV).</p></details>
<details><summary>Quand préférer un encodeur comme BERT aujourd'hui ?</summary><p>Pour classer, extraire ou produire des plongements à grande échelle et à faible coût : un encodeur de 100 à 300 millions de paramètres, affiné sur la tâche, est rapide, bon marché et souvent aussi précis qu'un LLM interrogé par prompt.</p></details>`,
    quiz: [
      { q: "Quel est l'objectif de pré-entraînement de BERT ?", options: ["Prédire le jeton suivant", "Retrouver environ 15 % de jetons masqués, en voyant le reste de la phrase des deux côtés", "Traduire", "Classer des phrases"], answer: 1, explain: "Le modèle de langue masqué : l'encodeur bidirectionnel voit le contexte gauche et droit de chaque trou." },
      { q: "Quelle attention a le décodeur de T5 que n'a pas GPT ?", options: ["Aucune", "Une attention croisée vers toutes les sorties de l'encodeur", "Une attention bidirectionnelle sur sa propre sortie", "Une attention sur le jeton [CLS]"], answer: 1, explain: "Ses requêtes viennent du décodeur, ses clés et valeurs de l'encodeur : c'est par là qu'il lit l'entrée." },
      { q: "Pourquoi un décodeur apprend-il plus par passe qu'un encodeur entraîné en MLM ?", options: ["Il est plus gros", "Il calcule une perte à chaque position, alors que le MLM ne note que 15 % des positions", "Il utilise un meilleur optimiseur", "Ce n'est pas le cas"], answer: 1, explain: "Grâce au masque causal, chaque position est un exemple de prédiction du jeton suivant." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@masquer_mlm(ids, rng, id_masque, V, p)@@, l'objectif de BERT, en tirant les nombres <strong>exactement dans cet ordre</strong> : @@choisi = rng.random(len(ids)) < p@@, puis @@r = rng.random(len(ids))@@ ; une position choisie reçoit @@id_masque@@ si r < 0,8, un jeton @@rng.integers(0, V, n)@@ si 0,8 ≤ r < 0,9 (n jetons tirés en une fois, dans l'ordre des positions), et reste inchangée sinon. Renvoie @@(entree, cibles)@@, deux tableaux d'entiers ; @@cibles@@ vaut l'identifiant d'origine aux positions choisies et −100 ailleurs. Ne modifie pas @@ids@@.</p>`,
      starter: "import numpy as np\n\ndef masquer_mlm(ids, rng, id_masque, V, p):\n    ids = np.asarray(ids)\n    choisi = rng.random(len(ids)) < p\n    entree = ids.copy()\n    entree[choisi] = id_masque\n    cibles = np.where(choisi, -100, ids)\n    return entree, cibles\n",
      solution: PY`import numpy as np

def masquer_mlm(ids, rng, id_masque, V, p):
    ids = np.asarray(ids)
    choisi = rng.random(len(ids)) < p
    r = rng.random(len(ids))
    entree = ids.copy()
    entree[choisi & (r < 0.8)] = id_masque
    hasard = choisi & (r >= 0.8) & (r < 0.9)
    entree[hasard] = rng.integers(0, V, int(hasard.sum()))
    return entree, np.where(choisi, ids, -100)`,
      tests: PY`import numpy as np
ids = np.arange(10, 30)
e, c = masquer_mlm(ids, np.random.default_rng(3), id_masque=1, V=50, p=0.3)
print(e.tolist())
print(c.tolist())
print(ids.tolist() == list(range(10, 30)))
grand = np.random.default_rng(0).integers(2, 500, 100_000)
e, c = masquer_mlm(grand, np.random.default_rng(1), id_masque=1, V=500, p=0.15)
m = c != -100
print(round(m.mean(), 2), round(np.mean(e[m] == 1), 2), np.all(e[~m] == grand[~m]), np.all(c[m] == grand[m]))`,
      expected: "[1, 11, 12, 13, 19, 15, 16, 1, 18, 1, 20, 21, 22, 23, 24, 25, 1, 27, 28, 1]\n[10, 11, -100, -100, 14, -100, -100, 17, -100, 19, -100, -100, -100, -100, -100, -100, 26, -100, -100, 29]\nTrue\n0.15 0.8 True True",
      hint: "Deux tirages rng.random de même longueur, dans cet ordre, puis rng.integers seulement pour les positions « hasard ». Les cibles : np.where(choisi, ids, -100)."
    }
  },
  {
    id: "llm-08", section: "Fondations", title: "Entraîner un mini-GPT", xp: 160, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> On assemble tout : des caractères comme jetons (leçon llm-02, au plus simple), des plongements et des positions apprises (llm-03, llm-05), deux blocs pré-normalisés avec une attention causale (llm-04, llm-06), et une softmax sur les 102 caractères. L'objectif est celui de tous les GPT : à chaque position, prédire le caractère suivant. Une séquence de 64 caractères donne donc 64 exemples d'un coup, grâce au masque causal. Le corpus : les leçons de Boucle (139 000 caractères). Le modèle apprend à « écrire comme Boucle ».</p>
<p><strong>Formalisation.</strong></p>
~~~text
données       fenêtres de T = 64 caractères : entrée x = c_s … c_{s+63}, cible y = c_{s+1} … c_{s+64} (décalée de 1)
modèle        jetons (lot, T) → plongements (lot, T, 64) + positions → 2 blocs (4 têtes de 16) → LayerNorm
              → Dense(102, softmax) : (lot, T, 102), une distribution par position
perte         entropie croisée moyenne sur lot × T positions (sparse_categorical_crossentropy, cibles entières)
paramètres    102·64 + 64·64 (plongements) + 2 × (12·64² + 13·64) + 2·64 + 64·102 + 102 = 117 350
génération    contexte → distribution du caractère suivant → choisir (le plus probable, ou tirer) → ajouter → recommencer,
              en ne gardant que les T derniers caractères (au-delà, le modèle n'a pas de position)
~~~
<p><strong>Dans ton navigateur</strong>, un modèle réduit (une couche, d = 32, contexte 32) apprend pendant quelques secondes. La perte part de ln 102 ≈ 4,6 (un tirage uniforme) :</p>
~~~py
${MINI_GPT}

texte = open("data/corpus-boucle.txt", encoding="utf-8").read()
vocab = sorted(set(texte))
ids = np.array([vocab.index(c) for c in texte])
T = 32
rng = np.random.default_rng(0)
debuts = rng.integers(0, int(len(ids) * 0.9) - T - 1, 1600)          # 1 600 fenêtres tirées dans les 90 % d'entraînement
X = np.stack([ids[s:s + T] for s in debuts])
Y = np.stack([ids[s + 1:s + T + 1] for s in debuts])                 # la cible : la même fenêtre, décalée d'un caractère
P = np.tile(np.arange(T), (len(X), 1))                               # les positions 0 … T−1
keras.utils.set_random_seed(0)
petit = mini_gpt(len(vocab), T, d=32, tetes=2, blocs=1)
petit.compile(optimizer=keras.optimizers.Adam(0.01), loss="sparse_categorical_crossentropy")
print("paramètres :", petit.count_params(), f"; perte d'un tirage uniforme : ln {len(vocab)} = {np.log(len(vocab)):.2f}")
h = petit.fit([X, P], Y, batch_size=32, epochs=2, verbose=0)
print("perte après chaque époque :", [round(v, 2) for v in h.history["loss"]])
~~~
<p>Il faudrait des milliers de pas pour aller au bout, et une exécution est limitée à 20 secondes dans le navigateur. Le modèle complet a donc été entraîné hors ligne par @@scripts/entrainer_minigpt.py@@, avec le même code et Keras 3 sur TensorFlow : 4 000 pas de 64 fenêtres, du dropout de 0,2, un taux d'apprentissage en cosinus, environ 5 minutes sur un processeur. Ses poids (117 350 nombres en float16 : 235 Ko, 314 Ko une fois encodés en texte) sont dans @@data/minigpt-boucle.txt@@ ; on les charge dans le même modèle, et on le mesure sur les 10 % du corpus qu'il n'a jamais vus, comme les n-grammes de la leçon llm-01 :</p>
~~~py
${MINI_GPT}

${CHARGER}

print("entraînement hors ligne :", entete["historique"]["loss"][-1], "en perte d'entraînement,",
      entete["historique"]["val_loss"][-1], "en validation")
texte = open("data/corpus-boucle.txt", encoding="utf-8").read()
ids = np.array([idx[c] for c in texte])
debut_test = int(len(ids) * 0.9)
fen = np.arange(debut_test, len(ids) - T - 1, T)                     # fenêtres disjointes sur les 10 % de test
X = np.stack([ids[s:s + T] for s in fen])
Y = np.stack([ids[s + 1:s + T + 1] for s in fen])
P = np.tile(np.arange(T), (len(fen), 1))
modele.compile(loss="sparse_categorical_crossentropy")
perte = modele.evaluate([X, P], Y, verbose=0)
print(f"{modele.count_params()} paramètres ; perplexité sur le test : {np.exp(perte):.2f} (4-grammes : 6,89)")

def generer(debut, n, temperature=None, graine=0):
    rng = np.random.default_rng(graine)
    s = [idx[c] for c in debut]
    for _ in range(n):
        ctx = s[-T:]
        x = np.zeros((1, T), dtype=int)
        x[0, :len(ctx)] = ctx                                        # les positions après le contexte sont ignorées (masque causal)
        p = modele.predict([x, np.arange(T)[None]], verbose=0)[0, len(ctx) - 1].astype(float)
        if temperature is None:
            s.append(int(np.argmax(p)))                              # glouton : le plus probable
        else:
            q = p ** (1 / temperature)
            s.append(int(rng.choice(len(q), p=q / q.sum())))         # tirage, adouci ou durci par la température
    return "".join(vocab[j] for j in s)

print("glouton :", generer("Un réseau de neurones ", 100))
print("tirage  :", generer("La perte ", 120, temperature=0.8))
~~~
<p>La perplexité tombe à 5,1 contre 6,9 pour le meilleur modèle de n-grammes, avec un contexte de 64 caractères au lieu de 3 : le réseau généralise là où les comptes s'épuisaient. Le texte a l'allure du français de Boucle (des mots le plus souvent existants, quelques inventions comme « réellèbre », la ponctuation) sans avoir de sens : 117 000 paramètres et 125 000 caractères d'entraînement, contre des milliards de paramètres et des milliers de milliards de jetons pour un vrai LLM. Le décodage glouton tourne en boucle (« de la moyenne de la moyenne ») : c'est un défaut classique, que la leçon llm-15 traite avec la température, top-k et top-p.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Oublier de décaler la cible : avec y = x, le modèle apprend à recopier le caractère courant, la perte tombe à zéro et il ne sait rien prédire.</li>
<li>Lire la prédiction à la dernière position de la fenêtre alors que le contexte est plus court : il faut la position du dernier caractère réel, @@len(ctx) − 1@@ (le défi).</li>
<li>Juger un modèle sur sa perte d'entraînement : ici 1,47 contre 1,63 en validation ; sans dropout, l'écart était de 1,27 contre 1,85. Sur un petit corpus, un transformer apprend vite par cœur.</li>
<li>Comparer cette perplexité à celle d'un LLM : par caractère, sur un corpus minuscule, elle n'a pas la même unité qu'une perplexité par jeton BPE (leçon llm-01).</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Comment un GPT apprend-il sur toutes les positions d'une séquence en une passe ?</summary><p>Grâce au masque causal : la sortie à la position t ne dépend que des jetons 1 à t, on peut donc lui demander de prédire le jeton t + 1, pour tous les t à la fois. La perte est la moyenne des T entropies croisées (teacher forcing : on donne toujours le vrai contexte, pas les prédictions du modèle).</p></details>
<details><summary>Que se passe-t-il quand le texte dépasse la fenêtre de contexte ?</summary><p>Le modèle n'a pas de position au-delà : on ne garde que les T derniers jetons (fenêtre glissante), et tout ce qui précède est oublié. D'où l'intérêt des longs contextes, et du RAG pour n'y mettre que l'utile.</p></details>`,
    quiz: [
      { q: "Sur une fenêtre de 64 caractères, combien d'exemples de prédiction le mini-GPT reçoit-il ?", options: ["1", "64 : une prédiction du caractère suivant à chaque position", "64²", "Cela dépend du lot"], answer: 1, explain: "Le masque causal rend chaque position indépendante de l'avenir : chacune est un exemple." },
      { q: "Quelle perte a un modèle de 102 caractères qui n'a encore rien appris (sorties uniformes) ?", options: ["0", "ln 102 ≈ 4,62", "102", "1"], answer: 1, explain: "−log(1/102). C'est le point de départ de la courbe d'entraînement." },
      { q: "Le décodage glouton répète « de la moyenne de la moyenne ». Pourquoi ?", options: ["Le modèle est cassé", "Choisir toujours le plus probable mène souvent à une boucle : une fois dans un motif fréquent, le motif reste le plus probable", "La température est trop haute", "Le contexte est trop long"], answer: 1, explain: "C'est un défaut connu du glouton ; on tire plutôt dans la distribution, avec température, top-k ou top-p (leçon llm-15)." }
    ],
    challenge: {
      prompt: PY`<p>Le mini-GPT pré-entraîné est chargé dans @@modele@@ (avec @@vocab@@, @@idx@@ et @@T = 64@@), exactement comme dans la théorie. Écris @@glouton(modele, debut, n)@@ : ajoute n caractères au texte @@debut@@, en choisissant chaque fois le plus probable. Le contexte est formé des T derniers caractères au plus, placés au début d'un tableau (1, T) complété par des zéros ; la prédiction à lire est celle de la position du <strong>dernier caractère réel</strong>. Renvoie le texte complet.</p>`,
      starter: PY`def glouton(modele, debut, n):
    s = [idx[c] for c in debut]
    for _ in range(n):
        ctx = s[-T:]
        x = np.zeros((1, T), dtype=int)
        x[0, :len(ctx)] = ctx
        p = modele.predict([x, np.arange(T)[None]], verbose=0)[0, -1]
        s.append(int(np.argmax(p)))
    return "".join(vocab[j] for j in s)
`,
      solution: PY`def glouton(modele, debut, n):
    s = [idx[c] for c in debut]
    for _ in range(n):
        ctx = s[-T:]
        x = np.zeros((1, T), dtype=int)
        x[0, :len(ctx)] = ctx
        p = modele.predict([x, np.arange(T)[None]], verbose=0)[0, len(ctx) - 1]
        s.append(int(np.argmax(p)))
    return "".join(vocab[j] for j in s)`,
      tests: PY`${MINI_GPT}

${CHARGER}

print(glouton(modele, "La couche ", 40))
print(len(glouton(modele, "x" * 70, 3)))`,
      expected: "La couche de la moyenne de la moyenne de la moyenn\n73",
      hint: "Avec un contexte de k caractères, ce sont les positions 0 à k − 1 qui contiennent du vrai texte : la distribution du caractère suivant est en position k − 1, pas en T − 1 (les zéros de remplissage ne sont pas du texte)."
    }
  },
  {
    id: "llm-09", section: "Fondations", title: "Lois d'échelle, contexte et dimensionnement", xp: 130, setup: NIVEAU_A,
    theory: PY`<p><strong>Intuition.</strong> La perte d'un modèle de langage baisse de façon remarquablement régulière quand on augmente sa taille N (paramètres), ses données D (jetons) et le calcul C, selon des lois de puissance (Kaplan et al., 2020). Pour un budget de calcul fixé, il existe donc un meilleur partage entre « un modèle plus gros » et « plus de données ». Hoffmann et al. (2022, le modèle Chinchilla) ont montré que les grands modèles de l'époque étaient trop gros pour leurs données : le bon ordre de grandeur est d'environ 20 jetons par paramètre. Ces lois servent à prévoir, avant de dépenser des millions, ce qu'un entraînement va donner ; la même arithmétique simple dimensionne la mémoire, le calcul et le coût d'un modèle en service.</p>
<p><strong>Formalisation.</strong></p>
~~~text
calcul d'entraînement   C ≈ 6 N D FLOP          (2 N par jeton pour la passe avant, 4 N pour la passe arrière)
loi de Chinchilla       L(N, D) = E + A / N^α + B / D^β        E : perte irréductible (l'entropie du texte)
optimum à C fixé        minimiser L sous C = 6 N D :  N* = G (C/6)^(β/(α+β)),  D* = C / (6 N*),  G = (αA / (βB))^(1/(α+β))
mémoire des poids       N × octets par paramètre : 2 en bf16, 1 en int8, ½ en int4
entraînement (Adam)     ≈ 16 octets par paramètre en précision mixte : poids et gradients bf16 (2 + 2), copie float32 des
                        poids (4), deux moments d'Adam (4 + 4) ; plus les activations
cache KV (inférence)    2 (K et V) × couches × têtes_kv × d_tête × octets, par jeton de contexte et par séquence
part de l'attention     par couche et par jeton : 24 d² FLOP pour les projections et le FFN, 4 T d pour Q Kᵀ et A V
                        → part de l'attention ≈ T / (6 d + T)
~~~
<p>L'optimum de Chinchilla calculé avec les constantes publiées, puis avec celles de Besiroglu et al. (2024), qui ont réajusté la même loi sur les données de l'article et trouvé des estimations plus cohérentes avec ses autres méthodes :</p>
~~~py
def perte(N, D, E, A, B, a, b):
    return E + A / N ** a + B / D ** b

def optimum(C, E, A, B, a, b):
    """Minimise L(N, D) sous la contrainte C = 6 N D."""
    G = (a * A / (b * B)) ** (1 / (a + b))
    N = G * (C / 6) ** (b / (a + b))
    return N, C / (6 * N)

AJUSTEMENTS = {"Hoffmann et al. (2022)": (1.6934, 406.4, 410.7, 0.3392, 0.2849),
               "Besiroglu et al. (2024)": (1.8172, 482.01, 2085.43, 0.3478, 0.3658)}
C = 6 * 70e9 * 1.4e12                     # le budget de Chinchilla : 70 milliards de paramètres, 1 400 milliards de jetons
print(f"budget : {C:.2e} FLOP")
for nom, p in AJUSTEMENTS.items():
    N, D = optimum(C, *p)
    print(f"{nom:24s} N* = {N / 1e9:5.1f} G  D* = {D / 1e12:4.2f} T  soit {D / N:4.1f} jetons par paramètre ; "
          f"perte prédite pour Llama 3 8B (8 G, 15 T) : {perte(8.03e9, 15e12, *p):.3f}")
~~~
<p>Les constantes publiées donnent un optimum à 59 jetons par paramètre, en contradiction avec les 20 jetons par paramètre de Chinchilla lui-même ; le réajustement retombe sur 18. Une loi d'échelle est un ajustement statistique, sensible à la façon de l'estimer : on s'en sert pour des ordres de grandeur, pas pour la troisième décimale. Et l'optimum « à calcul fixé » n'est pas le seul critère : Llama 3 8B a vu 15 000 milliards de jetons, près de 1 900 par paramètre, bien au-delà de l'optimum. Un modèle plus petit entraîné plus longtemps coûte plus cher à entraîner mais beaucoup moins à servir, ce qui compte davantage quand il répond à des millions de requêtes.</p>
<p>Le dimensionnement de Llama 3 8B (32 couches, d = 4 096, 8 têtes de clés et valeurs de 128 dimensions, contexte de 8 192 jetons) :</p>
~~~py
N, D = 8.03e9, 15e12
C = 6 * N * D
Gio = 2 ** 30
print(f"calcul d'entraînement : {C:.1e} FLOP, soit {C / 400e12 / 3600:,.0f} heures-GPU à 400 TFLOP/s effectifs par GPU")
print(f"poids : {2 * N / Gio:.1f} Gio en bf16, {N / Gio:.1f} en int8, {N / 2 / Gio:.1f} en int4 ; "
      f"entraînement avec Adam : {16 * N / Gio:.0f} Gio, sans les activations")
couches, tetes_kv, d_tete = 32, 8, 128
par_jeton = 2 * couches * tetes_kv * d_tete * 2                 # K et V, toutes les couches, en bf16
print(f"cache KV : {par_jeton // 1024} Kio par jeton ; une séquence de 8 192 jetons : {par_jeton * 8192 / Gio:.2f} Gio ; "
      f"32 requêtes simultanées : {32 * par_jeton * 8192 / Gio:.0f} Gio ; sans GQA (32 têtes KV) : {4 * par_jeton * 8192 / Gio:.0f} Gio par séquence")
d = 4096
for T in (2048, 8192, 32768, 131072):
    print(f"contexte de {T:6d} jetons : l'attention fait {T / (6 * d + T):.0%} du calcul d'une couche")
~~~
<p>Le modèle tient en 15 Gio de poids, mais 32 conversations de 8 192 jetons en demandent encore 32 de plus en cache KV : en service, c'est souvent le cache, pas les poids, qui limite le nombre de requêtes simultanées. D'où l'attention à requêtes groupées (4 fois moins de cache ici) et la gestion fine du cache des serveurs comme vLLM (leçon llm-16). Et au-delà de quelques dizaines de milliers de jetons, l'attention, quadratique, domine le calcul.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Lire 6 N D comme un temps : c'est un nombre d'opérations. Le temps dépend du débit réellement atteint (souvent 30 à 50 % du pic annoncé du GPU) et du nombre de GPU.</li>
<li>Oublier l'optimiseur : un modèle qui tient en mémoire pour l'inférence ne tient pas pour l'entraînement complet (8 fois plus avec Adam). C'est l'une des raisons de LoRA (leçon llm-13).</li>
<li>Croire que la fenêtre de contexte est gratuite : le cache KV croît linéairement avec elle, le calcul d'attention quadratiquement.</li>
<li>Confondre Go (10⁹ octets) et Gio (2³⁰) : 7 % d'écart, qui suffit à faire déborder une carte annoncée à « 16 Go ».</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Que disent les lois d'échelle de Chinchilla ?</summary><p>Qu'à budget de calcul fixé, il faut augmenter paramètres et données à peu près dans la même proportion, autour de 20 jetons par paramètre ; les modèles comme GPT-3 (175 G de paramètres, 300 G de jetons) étaient sous-entraînés.</p></details>
<details><summary>Pourquoi entraîner un petit modèle bien au-delà de l'optimum de Chinchilla ?</summary><p>L'optimum minimise le coût d'entraînement seul. Si le modèle doit servir beaucoup, le coût d'inférence, proportionnel à N, domine : on préfère un modèle plus petit et plus longuement entraîné (Llama 3 8B : environ 1 900 jetons par paramètre).</p></details>
<details><summary>Estime la mémoire nécessaire pour servir un modèle de 70 G de paramètres.</summary><p>140 Go de poids en bf16 (35 en int4), plus le cache KV : 2 × couches × têtes_kv × d_tête × 2 octets par jeton et par séquence, à multiplier par la longueur de contexte et le nombre de requêtes simultanées.</p></details>`,
    quiz: [
      { q: "Combien de FLOP faut-il, environ, pour entraîner un modèle de 1 milliard de paramètres sur 20 milliards de jetons ?", options: ["2 · 10¹⁰", "1,2 · 10²⁰ : 6 N D", "10¹²", "4 · 10¹⁸"], answer: 1, explain: "6 × 10⁹ × 2 · 10¹⁰ = 1,2 · 10²⁰ : 2 N par jeton pour la passe avant, 4 N pour la passe arrière." },
      { q: "Pourquoi le cache KV, plutôt que les poids, limite-t-il souvent le nombre de requêtes servies en parallèle ?", options: ["Il est stocké sur disque", "Il croît avec la longueur du contexte et avec le nombre de séquences, alors que les poids sont partagés par toutes les requêtes", "Il est en float64", "Il dépend du vocabulaire"], answer: 1, explain: "Les poids sont chargés une fois ; chaque requête a son propre cache, proportionnel à sa longueur." },
      { q: "Llama 3 8B a été entraîné sur environ 1 900 jetons par paramètre, loin des 20 de Chinchilla. Pourquoi ?", options: ["Une erreur", "Un modèle plus petit et plus longuement entraîné coûte plus à entraîner mais moins à servir", "Les lois de Chinchilla sont fausses", "Pour réduire le cache KV"], answer: 1, explain: "L'optimum de Chinchilla ne compte que le calcul d'entraînement ; en production, l'inférence domine souvent le coût total." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@cache_kv(couches, tetes_kv, d_tete, contexte, lot, octets)@@ : la taille du cache KV en octets (K et V, toutes les couches, pour @@lot@@ séquences de @@contexte@@ jetons). Puis @@optimum(C, E, A, B, a, b)@@ : le couple (N*, D*) qui minimise L(N, D) = E + A/Nᵃ + B/Dᵇ sous la contrainte C = 6 N D (formules de la théorie).</p>`,
      starter: "def cache_kv(couches, tetes_kv, d_tete, contexte, lot, octets):\n    return couches * tetes_kv * d_tete * contexte * octets\n\ndef optimum(C, E, A, B, a, b):\n    N = (C / 6) ** 0.5\n    return N, C / (6 * N)\n",
      solution: PY`def cache_kv(couches, tetes_kv, d_tete, contexte, lot, octets):
    return 2 * couches * tetes_kv * d_tete * contexte * lot * octets

def optimum(C, E, A, B, a, b):
    G = (a * A / (b * B)) ** (1 / (a + b))
    N = G * (C / 6) ** (b / (a + b))
    return N, C / (6 * N)`,
      tests: PY`print(cache_kv(32, 8, 128, 8192, 1, 2) / 2 ** 30)
print(cache_kv(80, 8, 128, 4096, 16, 2) / 2 ** 30)
N, D = optimum(6 * 70e9 * 1.4e12, 1.8172, 482.01, 2085.43, 0.3478, 0.3658)
print(round(N / 1e9, 1), round(D / 1e12, 2), round(D / N, 1))
N, D = optimum(6e20, 1.0, 1.0, 1.0, 0.5, 0.5)
print(round(N / 1e10, 3), round(D / 1e10, 3))`,
      expected: "1.0\n20.0\n73.0 1.34 18.4\n1.0 1.0",
      hint: "Le cache : 2 (K et V) × couches × têtes_kv × d_tête × jetons × séquences × octets. Pour l'optimum, calcule G puis N* = G · (C/6)^(b/(a+b)), et D* = C / (6 N*)."
    }
  }
];
