/* Cours LLM — fragment 3b-2 « Faire tourner un LLM » : quantification et distillation, décodage, service (cache KV,
   lots, débit et coût), questions d'entretien des fragments 3a et 3b. Conception : docs/conception/module-3-llm.md. */
import { MINI_GPT, CHARGER } from "./fondations.js";

const PY = String.raw;
const NIVEAU_A = `<p><strong>Dans cette leçon</strong>, tout s'exécute dans ton navigateur avec NumPy : rien n'est simulé.</p>`;
const LAB = `<p><strong>Sur ta machine</strong> : @@pip install tensorflow@@ (TensorFlow 2.21 avec Keras 3.16). Dans le navigateur, Boucle exécute ce Keras 3 avec une version écrite en NumPy, vérifiée contre TensorFlow.</p>`;

/* Le mini-GPT pré-entraîné et ses fenêtres de test (les 10 % de fin du corpus), communs aux leçons llm-14 et llm-15. */
const PREPARER = PY`${MINI_GPT}

${CHARGER}

def distribution(s):
    """Distribution du caractère suivant, d'après les T derniers caractères de s (une liste d'identifiants)."""
    ctx = s[-T:]
    x = np.zeros((1, T), dtype=int)
    x[0, :len(ctx)] = ctx
    return modele.predict([x, np.arange(T)[None]], verbose=0)[0, len(ctx) - 1].astype(float)`;

export default [
  {
    id: "llm-14", section: "Faire tourner un LLM", title: "Quantification et distillation", xp: 130, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un modèle de 8 milliards de paramètres pèse 16 Go en bf16 ; servir un jeton demande de relire tous ces octets (leçon llm-16). Stocker chaque poids sur 8 ou 4 bits au lieu de 16 divise la mémoire et le temps de lecture par 2 ou 4, au prix d'une erreur d'arrondi. Toute la difficulté est de bien choisir l'<strong>échelle</strong> : un seul poids très grand dans un tenseur écrase la précision de tous les autres. La distillation, elle, réduit le nombre de paramètres : un petit modèle (l'élève) apprend à imiter les distributions d'un grand (le professeur), comme dans la leçon dl-37.</p>
<p><strong>Formalisation.</strong></p>
~~~text
quantification symétrique   s = max|w| / (2^(b−1) − 1) ;  q = round(w / s) ∈ {−(2^(b−1)−1) … 2^(b−1)−1} ;  ŵ = q · s
                            b = 8 : 255 niveaux ; b = 4 : 15 niveaux
granularité                 une échelle par tenseur, par canal de sortie, ou par groupe de g poids consécutifs
                            (g = 32 à 128) : plus fine, plus précise, mais plus d'échelles à stocker
                            (en int4 avec g = 128 et des échelles en 16 bits : 4 + 16/128 = 4,125 bits par poids)
valeurs aberrantes          quelques dimensions d'activation sont des dizaines de fois plus grandes que les autres
(outliers)                  (Dettmers et al., 2022, LLM.int8()) : on les garde en 16 bits, ou on les compense
méthodes                    après entraînement (post-training quantization) : GPTQ (corrige l'erreur colonne par
                            colonne avec un peu de données), AWQ (protège les poids des canaux d'activation forts),
                            formats GGUF de llama.cpp (groupes, 2 à 8 bits) ; NF4 de QLoRA (leçon llm-13)
distillation                L = KL(softmax(z_prof / τ) ‖ softmax(z_élève / τ)) · τ², souvent mêlée à la perte sur les
                            vrais jetons ; DistilBERT (Sanh et al., 2019) : 40 % de paramètres en moins
~~~
<p>On quantifie les matrices du mini-GPT pré-entraîné (les petits tenseurs, biais et normalisations, restent tels quels), puis on mesure la perplexité sur 64 fenêtres du texte de test (un sous-ensemble plus facile que celui de la leçon llm-08 : seule la comparaison entre lignes compte) :</p>
~~~py
${MINI_GPT}

${CHARGER}

texte = open("data/corpus-boucle.txt", encoding="utf-8").read()
ids = np.array([idx[c] for c in texte])
fen = np.arange(int(len(ids) * 0.9), len(ids) - T - 1, T)[:64]       # 64 fenêtres de test (4 096 caractères)
X = np.stack([ids[s:s + T] for s in fen])
Y = np.stack([ids[s + 1:s + T + 1] for s in fen])
P = np.tile(np.arange(T), (len(fen), 1))
modele.compile(loss="sparse_categorical_crossentropy")
originaux = [w.astype(float) for w in modele.get_weights()]

def quantifier(w, bits, axe=None, groupe=None):
    """Symétrique, échelle absmax : par tenseur (défaut), par canal de sortie (axe=0) ou par groupe."""
    qmax = 2 ** (bits - 1) - 1
    if groupe:
        g = w.reshape(-1, groupe)
        s = np.abs(g).max(axis=1, keepdims=True) / qmax
        return (np.round(g / np.where(s == 0, 1, s)) * s).reshape(w.shape)
    s = np.abs(w).max(axis=axe, keepdims=True) / qmax if axe is not None else np.abs(w).max() / qmax
    return np.round(w / np.where(s == 0, 1, s)) * s

def perplexite(poids):
    modele.set_weights(poids)
    return float(np.exp(modele.evaluate([X, P], Y, verbose=0)))

print(f"float16 (référence)   : {perplexite(originaux):.2f}")
for nom, reglage in [("int8 par tenseur", dict(bits=8)), ("int4 par tenseur", dict(bits=4)),
                     ("int4 par canal", dict(bits=4, axe=0)), ("int4 par groupes de 32", dict(bits=4, groupe=32)),
                     ("int3 par groupes de 32", dict(bits=3, groupe=32))]:
    poids = [quantifier(w, **reglage) if w.size >= 1024 else w for w in originaux]
    print(f"{nom:22s}: {perplexite(poids):.2f}")
~~~
<p>En int8, la perte est invisible, même avec une seule échelle par tenseur. En int4, une échelle par tenseur fait plus que doubler la perplexité : les 15 niveaux sont étalés jusqu'au plus grand poids, et la plupart des poids, petits, tombent sur 0. Des échelles par canal, puis par groupes de 32, récupèrent l'essentiel. À 3 bits, même par groupes, le modèle se dégrade fortement. C'est la hiérarchie qu'on observe sur les vrais LLM, avec un seuil plus favorable : les grands modèles supportent mieux la quantification que ce petit modèle, où chaque poids compte davantage.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Mesurer la qualité d'un modèle quantifié sur trois prompts : la dégradation est diffuse. On mesure une perplexité et quelques tâches, avant et après.</li>
<li>Quantifier aussi les activations (int8 « W8A8 ») sans traiter les valeurs aberrantes : c'est là que les erreurs explosent, bien plus que sur les poids.</li>
<li>Croire que 4 bits divise toujours le temps par 4 : il faut des noyaux de calcul adaptés au format sur le matériel visé ; sinon on déquantifie à la volée, et on gagne surtout de la mémoire.</li>
<li>Distiller avec la seule étiquette du professeur (le jeton le plus probable) au lieu de toute sa distribution : on perd l'information sur les alternatives (la « connaissance sombre » de Hinton et al., 2015).</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi quantifier par groupes plutôt que par tenseur ?</summary><p>L'échelle est fixée par le plus grand poids de son ensemble ; un seul poids aberrant rend tous les autres imprécis. Avec des groupes de 32 à 128 poids, chaque échelle s'adapte localement, pour un surcoût d'environ 0,1 à 0,5 bit par poids.</p></details>
<details><summary>Quantification ou distillation : laquelle choisir pour réduire le coût d'un modèle ?</summary><p>La quantification est rapide (minutes à heures, peu ou pas de données) et garde l'architecture ; elle réduit mémoire et bande passante. La distillation demande un entraînement complet de l'élève, mais réduit vraiment le calcul. On combine souvent les deux : un petit modèle distillé, puis quantifié.</p></details>`,
    quiz: [
      { q: "En quantification symétrique sur 4 bits, combien de niveaux distincts peut prendre un poids ?", options: ["16", "15 : de −7 à 7", "4", "256"], answer: 1, explain: "qmax = 2³ − 1 = 7 ; la grille symétrique va de −7 à 7, soit 15 valeurs." },
      { q: "Pourquoi l'int4 avec une seule échelle par tenseur dégrade-t-il autant le mini-GPT ?", options: ["L'arrondi est faux", "L'échelle est fixée par le plus grand poids : la plupart des poids, bien plus petits, sont arrondis à 0 ou à ±1", "Les biais sont quantifiés", "Le modèle est trop grand"], answer: 1, explain: "Avec 7 niveaux de chaque côté répartis jusqu'au maximum, la résolution est trop grossière pour les petits poids." },
      { q: "Que transfère la distillation d'un professeur à un élève ?", options: ["Ses poids", "Ses distributions de sortie complètes (adoucies par une température), qui contiennent l'information sur les alternatives", "Son architecture", "Ses données d'entraînement"], answer: 1, explain: "L'élève apprend que « chien » est une erreur plus vraisemblable que « voiture », ce qu'une étiquette seule ne dit pas." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@quantifier_groupes(w, bits, groupe)@@ : quantification symétrique absmax par groupes de @@groupe@@ poids consécutifs (dans l'ordre de @@w.ravel()@@). Renvoie @@(q, echelles)@@ : @@q@@ tableau d'entiers de la forme de @@w@@ (valeurs dans [−qmax, qmax], qmax = 2^(bits−1) − 1) et @@echelles@@, une échelle par groupe (max|w| / qmax, ou 1 si le groupe est nul). Puis @@dequantifier(q, echelles, groupe)@@, qui reconstruit ŵ.</p>`,
      starter: "import numpy as np\n\ndef quantifier_groupes(w, bits, groupe):\n    qmax = 2 ** bits - 1\n    s = np.abs(w).max() / qmax\n    return np.round(w / s).astype(int), np.array([s])\n\ndef dequantifier(q, echelles, groupe):\n    return q * echelles[0]\n",
      solution: PY`import numpy as np

def quantifier_groupes(w, bits, groupe):
    qmax = 2 ** (bits - 1) - 1
    g = np.asarray(w, dtype=float).reshape(-1, groupe)
    s = np.abs(g).max(axis=1) / qmax
    s = np.where(s == 0, 1.0, s)
    q = np.clip(np.round(g / s[:, None]), -qmax, qmax).astype(int)
    return q.reshape(np.shape(w)), s

def dequantifier(q, echelles, groupe):
    return (q.reshape(-1, groupe) * echelles[:, None]).reshape(q.shape)`,
      tests: PY`import numpy as np
w = np.array([[0.1, -0.2, 0.05, 7.0], [0.3, 0.3, -0.3, 0.0]])
q, s = quantifier_groupes(w, 4, 2)
print(q.tolist(), np.round(s, 4).tolist())
print(np.round(dequantifier(q, s, 2), 4).tolist())
q, s = quantifier_groupes(np.zeros((2, 2)), 8, 4)
print(q.tolist(), s.tolist())
rng = np.random.default_rng(0)
w = rng.normal(size=(64, 64))
for bits in (8, 4):
    q, s = quantifier_groupes(w, bits, 32)
    print(bits, int(np.abs(q).max()), round(float(np.abs(dequantifier(q, s, 32) - w).max() / np.abs(w).max()), 3))`,
      expected: "[[4, -7, 0, 7], [7, 7, -7, 0]] [0.0286, 1.0, 0.0429, 0.0429]\n[[0.1143, -0.2, 0.0, 7.0], [0.3, 0.3, -0.3, 0.0]]\n[[0, 0], [0, 0]] [1.0]\n8 127 0.004\n4 7 0.071",
      hint: "Remets w en (n_groupes, groupe), une échelle par ligne : max|ligne| / qmax, avec qmax = 2^(bits−1) − 1 (7 en 4 bits). Remplace une échelle nulle par 1 pour ne pas diviser par zéro."
    }
  },
  {
    id: "llm-15", section: "Faire tourner un LLM", title: "Décoder : glouton, température, top-k, top-p", xp: 130, setup: LAB,
    theory: PY`<p><strong>Intuition.</strong> Un LLM ne produit pas du texte, mais une distribution sur le jeton suivant. La façon d'en tirer un jeton, le <strong>décodage</strong>, change beaucoup le résultat, pour un même modèle. Toujours prendre le plus probable (glouton) donne un texte sûr mais répétitif, comme on l'a vu à la leçon llm-08. Tirer au hasard selon la distribution donne de la variété, mais les jetons improbables de la longue traîne finissent par sortir et font dérailler le texte. Les réglages usuels (température, top-k, top-p) servent à garder la variété tout en coupant cette traîne.</p>
<p><strong>Formalisation.</strong></p>
~~~text
glouton             x_t = argmax p(x | x_<t)                       déterministe ; boucles fréquentes
température τ       p_τ(x) ∝ exp(z_x / τ) = p(x)^(1/τ)             τ < 1 durcit (τ → 0 : glouton), τ > 1 aplatit
top-k               ne garder que les k jetons les plus probables, renormaliser
top-p (nucleus)     ne garder que le plus petit ensemble de jetons dont la probabilité cumulée atteint p
(Holtzman et al., 2019)                                             la taille s'adapte : 2 jetons si le modèle est sûr, 50 sinon
pénalité de         diviser les logits positifs (multiplier les négatifs) des jetons déjà produits par un facteur
répétition          > 1 (CTRL, Keskar et al., 2019)
faisceau (beam)     garder les b meilleures séquences partielles : utile en traduction, peu pour du texte libre
décodage spéculatif un petit modèle propose k jetons, le grand les vérifie en une passe : même distribution,
(Leviathan et al., 2023)                                            plusieurs jetons par passe du grand modèle
~~~
<p>Sur une même distribution du mini-GPT, après « La descente de gra », puis sur des générations entières de 150 caractères (taux de répétition : part des 4-grammes de caractères déjà vus dans le texte) :</p>
~~~py
${PREPARER}

def filtrer(p, temperature=1.0, top_k=None, top_p=None):
    q = p ** (1 / temperature)
    q /= q.sum()
    if top_k:
        q = np.where(q >= np.sort(q)[-top_k], q, 0.0)
    if top_p:
        ordre = np.argsort(-q)
        garde = ordre[:np.searchsorted(np.cumsum(q[ordre]), top_p) + 1]   # le plus petit noyau qui atteint top_p
        q = np.where(np.isin(np.arange(len(q)), garde), q, 0.0)
    return q / q.sum()

def generer(debut, n, graine=0, **reglages):
    rng = np.random.default_rng(graine)
    s = [idx[c] for c in debut]
    for _ in range(n):
        p = distribution(s)
        s.append(int(np.argmax(p)) if not reglages else int(rng.choice(len(p), p=filtrer(p, **reglages))))
    return "".join(vocab[j] for j in s)

def repetition(texte, n=4):
    g = [texte[i:i + n] for i in range(len(texte) - n + 1)]
    return 1 - len(set(g)) / len(g)

p = distribution([idx[c] for c in "La descente de gra"])
for nom, reglage in [("brute", {}), ("τ = 0,5", dict(temperature=0.5)), ("τ = 1,5", dict(temperature=1.5)),
                     ("top-k 5", dict(top_k=5)), ("top-p 0,9", dict(top_p=0.9))]:
    q = filtrer(p, **reglage)
    plus = np.argsort(-q)[:3]
    print(f"{nom:9s} jetons au-dessus de 10⁻⁴ : {int((q > 1e-4).sum()):3d}  entropie {-(q[q > 0] * np.log(q[q > 0])).sum():.2f}  ",
          [(vocab[i], round(float(q[i]), 2)) for i in plus])
for nom, reglage in [("glouton", {}), ("τ = 0,8", dict(temperature=0.8)), ("τ = 1,5", dict(temperature=1.5)),
                     ("top-p 0,9", dict(top_p=0.9)), ("top-k 10, τ = 0,8", dict(top_k=10, temperature=0.8))]:
    t = generer("Le modèle ", 150, **reglage)
    print(f"{nom:17s} répétition {repetition(t[10:]):.2f} | {t[:100]!r}")
~~~
<p>Le modèle hésite surtout entre « d » (descente de gra<strong>d</strong>ient), « n » et « p » ; top-p 0,9 ne garde que 4 caractères, top-k 5 en garde 5 quelle que soit la situation. En génération, le glouton répète deux tiers de ses 4-grammes. τ = 1,5 ne répète plus rien mais n'écrit plus le français (« ncaatégorme »). Les réglages raisonnables (τ = 0,8 avec top-k, ou top-p 0,9) gardent des mots plausibles sans boucler. Quand on sert soi-même un modèle ouvert (transformers, vLLM), on choisit ces réglages : une température basse quand il faut de l'exactitude (extraction, code), plus haute pour écrire ou proposer des idées. Les API commerciales ne les exposent pas toutes : dans le SDK Python d'Anthropic 2.x, @@temperature@@, @@top_p@@ et @@top_k@@ ont quitté la signature de @@messages.create@@, et les modèles Claude récents refusent les valeurs autres que celles par défaut ; on agit alors sur la consigne, le format de sortie imposé et les exemples (leçon llm-18).</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Comparer deux modèles avec des réglages de décodage différents : on fixe le décodage (et la graine) avant de comparer.</li>
<li>Croire que la température 0 (là où elle existe) rend un service strictement déterministe : les calculs en parallèle sur GPU, le regroupement des requêtes et les mises à jour du modèle peuvent encore changer la sortie.</li>
<li>Appliquer top-p avant la température : l'ordre change le noyau. Les bibliothèques appliquent d'ordinaire la température d'abord.</li>
<li>Une pénalité de répétition trop forte : le modèle évite les mots nécessaires (« le », les noms propres déjà cités) et le texte se dégrade.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Quelle différence entre top-k et top-p ?</summary><p>Top-k garde toujours k candidats, même quand le modèle est sûr de lui (on garde des jetons absurdes) ou très hésitant (on en coupe de bons). Top-p garde un noyau de probabilité fixée, dont la taille s'adapte à la forme de la distribution.</p></details>
<details><summary>Comment le décodage spéculatif accélère-t-il la génération sans changer le résultat ?</summary><p>Un petit modèle propose plusieurs jetons ; le grand modèle les évalue tous en une seule passe et accepte chaque proposition avec une probabilité qui corrige l'écart entre les deux distributions. La sortie suit exactement la distribution du grand modèle, avec moins de passes séquentielles.</p></details>`,
    quiz: [
      { q: "Que fait une température τ = 0,5 à une distribution ?", options: ["Elle l'aplatit", "Elle la durcit : p^(1/τ) = p² renormalisé renforce les jetons déjà probables", "Elle ne change rien", "Elle coupe la moitié des jetons"], answer: 1, explain: "Diviser les logits par τ < 1 les écarte : le plus probable devient plus probable encore (0,55 → 0,81 dans l'exemple)." },
      { q: "Le modèle est très sûr de lui (le meilleur jeton a 0,97 de probabilité). Combien de jetons garde top-p 0,9 ?", options: ["90 % du vocabulaire", "Un seul : il atteint déjà 0,9 à lui seul", "Toujours 10", "Aucun"], answer: 1, explain: "Le noyau est le plus petit ensemble dont la probabilité cumulée atteint p." },
      { q: "Pourquoi le décodage glouton produit-il des boucles ?", options: ["Un bogue", "Une fois engagé dans un motif fréquent, le motif reste le plus probable à chaque pas, et rien ne l'en fait sortir", "La température est trop haute", "Le cache KV"], answer: 1, explain: "Le glouton maximise chaque pas localement ; la répétition s'auto-renforce." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@noyau(p, top_p)@@ : à partir d'une distribution @@p@@ (tableau NumPy qui somme à 1), renvoie la distribution filtrée par top-p : on trie les jetons par probabilité décroissante, on garde le plus petit préfixe dont la somme atteint au moins @@top_p@@, on met les autres à 0 et on renormalise. En cas d'égalité de probabilité, l'ordre d'origine des jetons décide (tri stable : @@np.argsort(-p, kind="stable")@@).</p>`,
      starter: "import numpy as np\n\ndef noyau(p, top_p):\n    q = np.where(p >= top_p, p, 0.0)\n    return q / q.sum()\n",
      solution: PY`import numpy as np

def noyau(p, top_p):
    ordre = np.argsort(-p, kind="stable")
    cumul = np.cumsum(p[ordre])
    n = int(np.searchsorted(cumul, top_p - 1e-12)) + 1
    q = np.zeros_like(p, dtype=float)
    q[ordre[:n]] = p[ordre[:n]]
    return q / q.sum()`,
      tests: PY`import numpy as np
print(noyau(np.array([0.1, 0.6, 0.3]), 0.8).round(4).tolist())
print(noyau(np.array([0.1, 0.6, 0.3]), 0.9).round(4).tolist())
print(noyau(np.array([0.97, 0.02, 0.01]), 0.9).round(4).tolist())
print(noyau(np.array([0.25, 0.25, 0.25, 0.25]), 0.5).round(4).tolist())
print(noyau(np.array([0.5, 0.3, 0.2]), 1.0).round(4).tolist())`,
      expected: "[0.0, 0.6667, 0.3333]\n[0.0, 0.6667, 0.3333]\n[1.0, 0.0, 0.0]\n[0.5, 0.5, 0.0, 0.0]\n[0.5, 0.3, 0.2]",
      hint: "Trie par probabilité décroissante, cumule, et trouve le premier rang où le cumul atteint top_p (np.searchsorted). Garde les jetons jusqu'à ce rang compris. Attention aux arrondis quand le cumul vaut exactement top_p."
    }
  },
  {
    id: "llm-16", section: "Faire tourner un LLM", title: "Servir un LLM : cache KV, lots, débit et coût", xp: 140, setup: NIVEAU_A,
    theory: PY`<p><strong>Intuition.</strong> Générer, c'est enchaîner des passes : un jeton par passe, chacune dépendant de la précédente. Deux idées rendent cela abordable. Le <strong>cache KV</strong> : les clés et valeurs des jetons déjà traités ne changent pas (masque causal), on les garde au lieu de les recalculer. Le <strong>traitement par lots</strong> (batching) : à chaque pas, le GPU relit tous les poids du modèle pour un seul jeton par séquence ; il passe plus de temps à lire la mémoire qu'à calculer. Servir 64 requêtes à la fois coûte presque le même temps par pas qu'en servir une, d'où un débit et un coût par jeton bien meilleurs. La limite devient la mémoire du cache.</p>
<p><strong>Formalisation.</strong></p>
~~~text
deux phases         préremplissage (prefill) : le prompt entier en une passe, limité par le calcul ;
                    décodage (decode) : un jeton par passe, limité par la bande passante mémoire
cache KV            au pas t, on calcule q, k, v du seul nouveau jeton ; K, V ← K, V + [k, v] ;
                    sortie = softmax(q Kᵀ / √d) V        calcul O(t d) par pas au lieu de O(t d² + t² d)
temps d'un pas      ≈ max( (octets des poids + octets du cache KV) / bande passante ,  lot × 2 N / calcul )
métriques           TTFT (time to first token, latence du premier jeton : le préremplissage),
                    TPOT (time per output token), débit (jetons/s, tous utilisateurs confondus)
lots continus       continuous batching : on insère une requête dès qu'une autre se termine, au lieu d'attendre
                    que tout le lot ait fini
PagedAttention      vLLM (Kwon et al., 2023) : le cache KV est découpé en blocs de taille fixe, comme la mémoire
                    virtuelle d'un système d'exploitation ; presque plus de mémoire perdue en réservations
coût par jeton      prix horaire du GPU / jetons produits par heure
~~~
<p>Le cache KV pour une tête d'attention : mêmes sorties, beaucoup moins de calcul. Puis un modèle de temps pour un GPU, avec des hypothèses <strong>arrondies et déclarées</strong> (3 To/s de bande passante, 400 TFLOP/s effectifs, 2 $ de l'heure ; ordres de grandeur d'un GPU de centre de données récent, pas une mesure), pour Llama 3 8B en bf16 et des séquences de 2 048 jetons :</p>
~~~py
import numpy as np

rng = np.random.default_rng(0)
d, N = 16, 40
Wq, Wk, Wv = (rng.normal(0, d ** -0.5, (d, d)) for _ in range(3))
X = rng.normal(size=(N, d))                                      # un vecteur par jeton, dans l'ordre de génération

def softmax(z):
    e = np.exp(z - z.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)

def sans_cache(X):
    sorties, ops = [], 0
    for t in range(1, len(X) + 1):                               # à chaque pas, tout le préfixe est recalculé
        Q, K, V = X[:t] @ Wq, X[:t] @ Wk, X[:t] @ Wv
        S = np.where(np.tril(np.ones((t, t), dtype=bool)), Q @ K.T / np.sqrt(d), -np.inf)
        sorties.append((softmax(S) @ V)[-1])
        ops += 3 * t * d * d + 2 * t * t * d                     # projections, puis Q Kᵀ et A V
    return np.array(sorties), ops

def avec_cache(X):
    K, V, sorties, ops = np.zeros((0, d)), np.zeros((0, d)), [], 0
    for x in X:                                                  # seul le nouveau jeton est projeté
        q = x @ Wq
        K, V = np.vstack([K, x @ Wk]), np.vstack([V, x @ Wv])
        sorties.append(softmax(q @ K.T / np.sqrt(d)) @ V)
        ops += 3 * d * d + 2 * len(K) * d
    return np.array(sorties), ops

a, ops_a = sans_cache(X)
b, ops_b = avec_cache(X)
print(f"mêmes sorties : {np.allclose(a, b)} ; multiplications : {ops_a:,} sans cache, {ops_b:,} avec ({ops_a / ops_b:.0f} fois moins)")

poids, bande, calcul, prix = 16e9, 3e12, 4e14, 2.0             # octets ; octets/s ; FLOP/s ; $ par heure (hypothèses)
kv = 128 * 1024 * 2048                                          # cache d'une séquence : 128 Kio par jeton × 2 048 jetons
print(" lot   ms/pas   jetons/s   $ / million de jetons   mémoire (Gio)")
for lot in (1, 8, 32, 64, 128, 256):
    t = max((poids + lot * kv) / bande, lot * 2 * 8e9 / calcul)
    debit = lot / t
    print(f"{lot:4d} {1000 * t:8.1f} {debit:10,.0f} {prix / (debit * 3600 / 1e6):18.3f} {(poids + lot * kv) / 2 ** 30:14.1f}")
~~~
<p>Le cache divise ici le calcul par 23 (et le gain croît avec la longueur). Pour le service : passer d'une à 64 requêtes simultanées ne fait que doubler le temps d'un pas (5,4 à 11,1 ms), mais multiplie le débit par 31 et divise d'autant le coût par jeton. Au-delà, le cache KV devient la moitié de la mémoire puis la majorité ; avec 80 Go, 256 séquences de 2 048 jetons ne tiennent plus. C'est exactement le terrain de PagedAttention et des lots continus, et la raison de l'attention à requêtes groupées (leçon llm-04).</p>
<p>Avec vLLM (d'après la documentation de vLLM ; non vérifié par la CI de Boucle, car vLLM s'installe avec un GPU) : un serveur compatible avec l'API d'OpenAI, puis une requête :</p>
~~~text
pip install vllm
vllm serve Qwen/Qwen2.5-1.5B-Instruct
curl http://localhost:8000/v1/chat/completions -H "Content-Type: application/json" \
     -d '{"model": "Qwen/Qwen2.5-1.5B-Instruct", "messages": [{"role": "user", "content": "Bonjour"}]}'
~~~
<p>En Python, la classe @@vllm.LLM@@ et @@SamplingParams(temperature=…, top_p=…)@@ font la même chose hors ligne, pour traiter un gros lot de prompts d'un coup.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Mesurer la latence avec une seule requête et en déduire la capacité : le débit d'un serveur se mesure sous charge, avec des longueurs de prompt et de réponse réalistes.</li>
<li>Oublier le préremplissage : un prompt de 50 000 jetons (un long document dans un RAG) coûte bien plus que la réponse. Le cache de préfixes (prefix caching) réutilise le cache KV d'un préfixe commun à plusieurs requêtes, comme un long prompt système.</li>
<li>Comparer un prix par jeton d'API et un coût de GPU sans le taux d'utilisation : un GPU loué qui attend des requêtes coûte quand même.</li>
<li>Réserver le cache pour la longueur maximale de chaque requête : la mémoire est épuisée bien avant que le GPU soit occupé. C'est le gaspillage que PagedAttention évite.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi le décodage est-il limité par la mémoire et non par le calcul ?</summary><p>À chaque pas, on relit tous les poids (16 Go pour 8 G de paramètres en bf16) pour ne faire que 2 N opérations par séquence : l'intensité arithmétique est d'environ 1 opération par octet, bien en dessous de ce qu'un GPU peut calculer pendant qu'il lit. Le traitement par lots remonte cette intensité.</p></details>
<details><summary>Qu'est-ce que le continuous batching ?</summary><p>Plutôt que de former des lots fixes qui attendent la plus longue génération, le serveur décide à chaque pas quelles séquences composent le lot : une requête terminée libère aussitôt sa place pour une nouvelle. L'occupation du GPU et le débit augmentent fortement.</p></details>
<details><summary>Comment réduire le coût d'un service de LLM ?</summary><p>Un modèle plus petit (ou distillé) et quantifié, des lots continus, le cache de préfixes, des réponses plus courtes (consignes, max_tokens), le routage des requêtes simples vers un petit modèle, et le cache des réponses fréquentes.</p></details>`,
    quiz: [
      { q: "Qu'est-ce que le cache KV évite de recalculer ?", options: ["Les poids du modèle", "Les clés et valeurs des jetons déjà traités, qui ne changent pas grâce au masque causal", "La softmax de sortie", "Le tokeniseur"], answer: 1, explain: "Chaque pas ne projette que le nouveau jeton et réutilise K et V accumulés." },
      { q: "Pourquoi servir 64 requêtes à la fois coûte-t-il presque le même temps par pas qu'une seule ?", options: ["Le GPU devine les réponses", "Le pas est limité par la lecture des poids, faite une seule fois pour tout le lot ; le calcul supplémentaire est petit", "Les requêtes sont plus courtes", "Le cache KV est partagé"], answer: 1, explain: "La lecture de 16 Go domine ; on la rentabilise sur 64 jetons au lieu d'un." },
      { q: "Que mesure le TTFT ?", options: ["Le débit total", "Le temps jusqu'au premier jeton, dominé par le préremplissage du prompt", "Le temps par jeton de sortie", "Le coût"], answer: 1, explain: "C'est la latence perçue au début d'une réponse ; le TPOT mesure ensuite le rythme de génération." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@lot_maximal(memoire_gio, poids_gio, couches, tetes_kv, d_tete, contexte, octets)@@ : le nombre maximal de séquences de @@contexte@@ jetons qu'on peut servir à la fois, si la mémoire du GPU (en Gio) doit contenir les poids et le cache KV complet de chaque séquence (K et V, toutes les couches). Renvoie un entier, 0 si les poids ne tiennent pas. Puis @@cout_million(prix_heure, jetons_par_seconde)@@ : le coût en dollars d'un million de jetons produits.</p>`,
      starter: "def lot_maximal(memoire_gio, poids_gio, couches, tetes_kv, d_tete, contexte, octets):\n    par_sequence = couches * tetes_kv * d_tete * contexte * octets / 2 ** 30\n    return int(memoire_gio / par_sequence)\n\ndef cout_million(prix_heure, jetons_par_seconde):\n    return prix_heure / jetons_par_seconde\n",
      solution: PY`def lot_maximal(memoire_gio, poids_gio, couches, tetes_kv, d_tete, contexte, octets):
    libre = memoire_gio - poids_gio
    if libre <= 0:
        return 0
    par_sequence = 2 * couches * tetes_kv * d_tete * contexte * octets / 2 ** 30
    return int(libre // par_sequence)

def cout_million(prix_heure, jetons_par_seconde):
    return prix_heure / (jetons_par_seconde * 3600) * 1e6`,
      tests: PY`print(lot_maximal(80, 15, 32, 8, 128, 8192, 2))
print(lot_maximal(80, 15, 32, 32, 128, 8192, 2))
print(lot_maximal(24, 30, 32, 8, 128, 2048, 2))
print(round(cout_million(2.0, 5787), 3), round(cout_million(3.6, 1000), 2))`,
      expected: "65\n16\n0\n0.096 1.0",
      hint: "Mémoire libre = mémoire − poids ; une séquence occupe 2 × couches × têtes_kv × d_tête × contexte × octets. Un million de jetons prend 10⁶ / débit secondes, soit 10⁶ / (débit × 3 600) heures."
    }
  },
  {
    id: "llm-17", section: "Faire tourner un LLM", title: "Questions d'entretien : fonctionnement et entraînement des LLM", xp: 80, theoryOnly: true,
    theory: PY`<p>En entretien sur les LLM, on vérifie qu'on sait ce qui se passe entre le texte et la réponse : jetons, attention, entraînement, coût. Réponds avec tes mots, puis donne un ordre de grandeur ou un exemple. Les questions renvoient aux leçons llm-01 à llm-16.</p>
<div class="qa">
<details><summary>Décris le chemin d'un prompt jusqu'à la réponse dans un LLM décodeur.</summary><p>Tokenisation (BPE), plongements des jetons, puis L blocs (attention causale multi-têtes avec RoPE, FFN, résidus et normalisations), une dernière normalisation et une projection vers le vocabulaire : une distribution sur le jeton suivant. Le prompt est traité en une passe (préremplissage, qui remplit le cache KV), puis un jeton est tiré à chaque pas (décodage), jusqu'au jeton de fin ou à la limite de longueur.</p></details>
<details><summary>Pourquoi l'attention est-elle quadratique, et que fait-on contre ?</summary><p>Chaque position compare sa requête à toutes les clés : T² scores par tête. FlashAttention calcule le même résultat par blocs sans stocker la matrice ; l'attention à fenêtre glissante et les mécanismes linéaires changent le calcul ; la GQA réduit le cache KV ; et le RAG évite de mettre des documents entiers dans le contexte.</p></details>
<details><summary>Qu'est-ce que la perplexité, et pourquoi ne suffit-elle pas à juger un assistant ?</summary><p>L'exponentielle de l'entropie croisée moyenne par jeton sur un texte de test. Elle mesure la qualité de la modélisation de la langue, pas l'utilité, l'exactitude ou la sûreté des réponses d'un modèle affiné et aligné ; on évalue ceux-ci sur des tâches, avec des juges humains ou des LLM juges (leçon llm-24).</p></details>
<details><summary>Explique les trois étapes qui font d'un modèle pré-entraîné un assistant.</summary><p>Le pré-entraînement sur du texte brut (connaissances, langue), l'affinage supervisé sur des paires consigne-réponse dans un gabarit (format, arrêt), puis l'alignement sur des préférences (RLHF avec un modèle de récompense et PPO, ou DPO directement sur les paires), qui rend les réponses plus utiles et plus sûres.</p></details>
<details><summary>DPO ou PPO : lequel choisir ?</summary><p>DPO quand on a un jeu fixe de paires de préférences : plus simple, stable, deux modèles seulement. PPO, ou une méthode en ligne, quand on peut générer et noter pendant l'entraînement, en particulier avec des récompenses vérifiables (tests de code, solutions mathématiques).</p></details>
<details><summary>Tu dois adapter un modèle de 8 G de paramètres à une tâche interne, avec un seul GPU de 24 Go. Comment fais-tu ?</summary><p>QLoRA : le modèle de base en 4 bits (environ 4 à 5 Go), des adaptateurs LoRA de rang 8 à 16 sur les projections d'attention, un SFT de quelques milliers d'exemples relus, un taux d'apprentissage faible, et une évaluation avant et après, sur la tâche et sur des capacités générales (oubli). Si les connaissances changent souvent, plutôt du RAG que de l'affinage.</p></details>
<details><summary>Combien de mémoire faut-il pour servir un modèle de 70 G de paramètres à 50 utilisateurs avec 4 096 jetons de contexte ?</summary><p>Poids : 140 Go en bf16 (35 en int4). Cache KV : 2 × couches × têtes_kv × d_tête × 2 octets par jeton ; pour une architecture à 80 couches et 8 têtes KV de 128 dimensions, 320 Kio par jeton, soit 1,25 Gio par séquence de 4 096 jetons et environ 62 Gio pour 50. Plusieurs GPU, ou une quantification, sont nécessaires.</p></details>
<details><summary>Comment rendre la génération plus rapide sans changer de modèle ?</summary><p>Cache KV (toujours), lots continus et PagedAttention pour le débit, quantification des poids (moins d'octets à lire par pas), décodage spéculatif (plusieurs jetons par passe du grand modèle), cache de préfixes pour les prompts communs, et des réponses plus courtes.</p></details>
<details><summary>Pourquoi la température 0 ne garantit-elle pas des réponses identiques ?</summary><p>Le glouton est déterministe en théorie, mais les calculs en virgule flottante sur GPU ne sont pas associatifs : l'ordre des réductions dépend du regroupement des requêtes et du matériel, et deux jetons presque à égalité peuvent s'échanger. Sans compter les mises à jour du modèle côté fournisseur. Et certaines API n'exposent plus du tout la température : la reproductibilité se cherche alors dans la consigne, le format imposé et l'évaluation.</p></details>
<details><summary>Qu'est-ce qu'une loi d'échelle, et à quoi sert-elle concrètement ?</summary><p>Une relation empirique en loi de puissance entre la perte et la taille du modèle, les données et le calcul (Kaplan 2020, Chinchilla 2022). Elle sert à choisir, avant un entraînement coûteux, la taille du modèle et le nombre de jetons pour un budget donné, et à prévoir la perte atteinte ; on s'en écarte volontairement quand l'inférence domine le coût.</p></details>
</div>`,
    practice: { title: "S'entraîner", body: PY`<p>Choisis un modèle ouvert réel (par exemple Llama 3 8B ou Qwen 2.5 7B) et, à partir de son fichier @@config.json@@ publié sur le Hub, refais à la main : son nombre de paramètres, la mémoire de ses poids en bf16 et en int4, la taille de son cache KV pour 8 192 jetons, et le nombre de requêtes simultanées sur un GPU de 80 Go. Explique ensuite à voix haute, sans notes, le chemin d'un prompt jusqu'à la réponse, puis la différence entre SFT, RLHF et DPO.</p>` },
    quiz: [
      { q: "Quel enchaînement fait d'un modèle pré-entraîné un assistant ?", options: ["Quantification puis distillation", "Affinage supervisé sur des instructions, puis alignement sur des préférences (RLHF ou DPO)", "Plus de pré-entraînement", "Un prompt système"], answer: 1, explain: "Le SFT apprend le format, l'alignement apprend ce que les humains préfèrent." },
      { q: "Quelle phase d'une requête est limitée par la bande passante mémoire ?", options: ["Le préremplissage du prompt", "Le décodage, un jeton par passe", "La tokenisation", "Aucune"], answer: 1, explain: "Chaque pas relit tous les poids pour un seul jeton par séquence ; le préremplissage traite tout le prompt en une passe, il est limité par le calcul." }
    ]
  }
];
