/* Cours LLM — fragment 3b-1 « Entraîner un LLM » : pré-entraînement, affinage sur des instructions, alignement
   (RLHF, DPO), affinage efficace (LoRA, QLoRA). Conception : docs/conception/module-3-llm.md.
   Les extraits « norun » (TRL, PEFT, transformers) sont vérifiés par le job « Vérifier les API citées ». */
import { MINI_GPT, CHARGER } from "./fondations.js";

const PY = String.raw;
const NIVEAU_A = `<p><strong>Dans cette leçon</strong>, tout s'exécute dans ton navigateur avec NumPy : rien n'est simulé.</p>`;
const LAB = `<p><strong>Sur ta machine</strong> : @@pip install tensorflow@@ (TensorFlow 2.21 avec Keras 3.16). Dans le navigateur, Boucle exécute ce Keras 3 avec une version écrite en NumPy, vérifiée contre TensorFlow.</p>`;
const HF = `<p><strong>Sur ta machine</strong>, pour les extraits marqués « non exécuté » : @@pip install transformers==5.27.1 trl==1.20.0 peft==0.22.0 datasets==5.2.0 accelerate==1.16.0@@, et PyTorch (@@pip install torch@@). Versions vérifiées par la CI de Boucle. Les modèles se téléchargent depuis le Hub de Hugging Face ; il faut un GPU pour aller au-delà d'un modèle de quelques centaines de millions de paramètres.</p>`;

export default [
  {
    id: "llm-10", section: "Entraîner un LLM", title: "Le pré-entraînement : données, empaquetage, optimisation", xp: 130, setup: NIVEAU_A + LAB,
    theory: PY`<p><strong>Intuition.</strong> Le pré-entraînement (pretraining) est la phase où le modèle apprend la langue et ses connaissances, en prédisant le jeton suivant sur des milliers de milliards de jetons. C'est le mini-GPT de la leçon llm-08 à une échelle cent millions de fois plus grande, et à cette échelle deux choses décident de la qualité : <strong>les données</strong> (ce qu'on garde du web, sans doublons ni pages de faible qualité), et <strong>la stabilité de l'optimisation</strong> (une divergence au milieu d'un entraînement de plusieurs semaines coûte très cher).</p>
<p><strong>Formalisation.</strong></p>
~~~text
chaîne de données   collecte (Common Crawl…) → extraction du texte → filtre de langue → filtres de qualité
                    (règles, classifieur) → déduplication exacte et approchée → retrait des jeux de test
                    (décontamination) → retrait de données personnelles → tokenisation → empaquetage
exemple public      FineWeb (Hugging Face, 2024) : 15 000 milliards de jetons anglais tirés de Common Crawl
doublons exacts     empreinte (SHA-256) du texte normalisé
quasi-doublons      Jaccard(A, B) = |A ∩ B| / |A ∪ B| sur les « bardeaux » (shingles) : les k-grammes de caractères
MinHash             pour une fonction de hachage h tirée au hasard, P(min h(A) = min h(B)) = Jaccard(A, B) :
                    avec 128 fonctions, la proportion d'égalités estime le Jaccard ; LSH regroupe les signatures
                    pour ne comparer que les candidats, au lieu de toutes les paires
empaquetage         documents concaténés, séparés par un jeton de fin, puis découpés en fenêtres de T jetons :
(packing)           aucune place perdue en remplissage
optimisation        AdamW (β₂ = 0,95, décroissance des poids 0,1), écrêtage du gradient (norme 1), bf16,
                    taux : échauffement linéaire (warmup) puis décroissance en cosinus
~~~
<p>Les doublons font du mal : un texte vu cent fois est appris par cœur, ressort mot pour mot à la génération, et gaspille du calcul (Lee et al., 2022, ont montré que dédupliquer améliore les modèles). Déduplication exacte et approchée, sur les paragraphes des leçons de Boucle, auxquels on ajoute une copie exacte et une copie retouchée :</p>
~~~py
import hashlib
import re
import numpy as np

texte = open("data/corpus-boucle.txt", encoding="utf-8").read()
docs = [p for p in texte.split("\n") if len(p) > 200]
docs = docs + [docs[3], docs[10][:-40] + " On y revient dans la leçon suivante."]   # une copie, une retouche

def normaliser(t):
    return re.sub(r"\s+", " ", t.lower()).strip()

vus, doublons = {}, []
for i, d in enumerate(docs):
    h = hashlib.sha256(normaliser(d).encode()).hexdigest()
    if h in vus:
        doublons.append((vus[h], i))
    vus.setdefault(h, i)
print(f"{len(docs)} documents ; doublons exacts : {doublons}")

def bardeaux(t, k=5):
    t = normaliser(t)
    return {t[i:i + k] for i in range(len(t) - k + 1)}

P = (1 << 61) - 1                                                    # un nombre premier
rng = np.random.default_rng(0)
coef = [(int(a), int(b)) for a, b in zip(rng.integers(1, 2 ** 60, 128), rng.integers(0, 2 ** 60, 128))]

def signature(t):
    """128 minima de fonctions de hachage h(x) = (a·x + b) mod P, sur les bardeaux du texte."""
    h = [int.from_bytes(hashlib.md5(s.encode()).digest()[:7], "big") for s in bardeaux(t)]
    return np.array([min((a * x + b) % P for x in h) for a, b in coef])

jaccard = lambda a, b: len(a & b) / len(a | b)
s10, retouche, s11 = signature(docs[10]), signature(docs[-1]), signature(docs[11])
print(f"document 10 et sa retouche : Jaccard {jaccard(bardeaux(docs[10]), bardeaux(docs[-1])):.2f}, estimé par MinHash {np.mean(s10 == retouche):.2f}")
print(f"documents 10 et 11        : Jaccard {jaccard(bardeaux(docs[10]), bardeaux(docs[11])):.2f}, estimé par MinHash {np.mean(s10 == s11):.2f}")
~~~
<p>L'empreinte exacte trouve la copie, pas la retouche : une seule phrase changée suffit à changer l'empreinte. MinHash estime le Jaccard (0,68 pour 0,73 ; l'écart-type de l'estimation, avec 128 fonctions, est d'environ 0,04) à partir de signatures de taille fixe, qu'on peut comparer par milliards. Au-delà d'un seuil (0,8 par exemple), on ne garde qu'un exemplaire.</p>
<p>Le taux d'apprentissage des LLM suit presque toujours le même profil : il monte linéairement pendant l'échauffement (au départ, les moments d'Adam sont mal estimés et de grands pas déstabilisent le modèle), puis décroît en cosinus jusqu'à une fraction du maximum :</p>
~~~py
import keras

plan = keras.optimizers.schedules.CosineDecay(initial_learning_rate=0.0, decay_steps=9000, alpha=0.1,
                                              warmup_target=3e-4, warmup_steps=1000)
for pas in (0, 500, 1000, 4000, 7000, 10000):
    print(f"pas {pas:5d} : taux {float(plan(pas)):.1e}")
optimiseur = keras.optimizers.AdamW(learning_rate=plan, beta_2=0.95, weight_decay=0.1, global_clipnorm=1.0)
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Évaluer sur un test présent dans les données d'entraînement (contamination) : des benchmarks publics circulent sur le web, et donc dans les corpus. On retire les n-grammes des jeux de test avant d'entraîner.</li>
<li>Empaqueter sans séparateur : le modèle croit que la fin d'un document et le début du suivant se suivent. Avec un jeton de fin, il apprend à reconnaître la frontière ; certains entraînements masquent aussi l'attention entre documents d'une même fenêtre.</li>
<li>Les pics de perte (loss spikes) : une perte qui bondit soudain, parfois sans redescendre. Parades courantes : écrêtage du gradient, β₂ plus petit, taux plus faible, et reprise depuis le dernier point de sauvegarde en sautant les lots en cause.</li>
<li>Plusieurs passes sur les mêmes données : au-delà de quelques époques, le gain s'effondre (Muennighoff et al., 2023) ; mieux vaut plus de données différentes.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi dédupliquer les données de pré-entraînement ?</summary><p>Les doublons sont appris par cœur (et régurgités, ce qui pose des problèmes de vie privée et de droit d'auteur), faussent les évaluations quand ils recoupent les tests, et gaspillent du calcul. On déduplique exactement (empreintes) et approximativement (MinHash et LSH sur des n-grammes).</p></details>
<details><summary>À quoi sert l'échauffement du taux d'apprentissage ?</summary><p>Au début, les estimations des moments d'Adam reposent sur très peu de pas et les gradients sont grands et bruités : de grands pas peuvent faire diverger le modèle. On monte le taux progressivement sur quelques centaines ou milliers de pas.</p></details>`,
    quiz: [
      { q: "Pourquoi une empreinte SHA-256 ne suffit-elle pas pour dédupliquer le web ?", options: ["Elle est trop lente", "Elle ne trouve que les copies exactes : une page recopiée avec une phrase changée a une autre empreinte", "Elle a trop de collisions", "Elle ne marche que sur l'anglais"], answer: 1, explain: "Les quasi-doublons (gabarits, citations, pages recopiées) demandent une similarité, estimée par MinHash." },
      { q: "Que vaut la probabilité que deux ensembles aient le même minimum pour une fonction de hachage tirée au hasard ?", options: ["1/2", "Leur indice de Jaccard |A ∩ B| / |A ∪ B|", "0", "La taille de A ∩ B"], answer: 1, explain: "Le plus petit élément de A ∪ B selon h est dans A ∩ B avec cette probabilité : c'est le principe de MinHash." },
      { q: "Qu'est-ce que l'empaquetage (packing) ?", options: ["Compresser le modèle", "Concaténer des documents séparés par un jeton de fin et les découper en fenêtres pleines, sans remplissage", "Trier les documents par longueur", "Grouper les GPU"], answer: 1, explain: "Aucune position n'est gaspillée en remplissage : tout le calcul sert à apprendre." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@empaqueter(docs, T, fin)@@ : @@docs@@ est une liste de documents déjà tokenisés (listes d'entiers). Concatène-les en ajoutant le jeton @@fin@@ <strong>après chaque document</strong>, découpe le flux en blocs consécutifs de T + 1 jetons (le reste trop court est abandonné), et renvoie @@(X, Y)@@ : deux tableaux NumPy (n, T), l'entrée étant les T premiers jetons de chaque bloc et la cible les T derniers.</p>`,
      starter: "import numpy as np\n\ndef empaqueter(docs, T, fin):\n    flux = [j for d in docs for j in d]\n    n = len(flux) // T\n    blocs = np.array(flux[:n * T]).reshape(n, T)\n    return blocs, blocs\n",
      solution: PY`import numpy as np

def empaqueter(docs, T, fin):
    flux = [j for d in docs for j in list(d) + [fin]]
    n = len(flux) // (T + 1)
    blocs = np.array(flux[:n * (T + 1)], dtype=int).reshape(n, T + 1)
    return blocs[:, :-1], blocs[:, 1:]`,
      tests: PY`X, Y = empaqueter([[1, 2, 3], [4, 5], [6, 7, 8, 9]], 3, 0)
print(X.tolist())
print(Y.tolist())
X, Y = empaqueter([[5] * 10], 4, 9)
print(X.shape, Y.shape, X.tolist())`,
      expected: "[[1, 2, 3], [4, 5, 0], [7, 8, 9]]\n[[2, 3, 0], [5, 0, 6], [8, 9, 0]]\n(2, 4) (2, 4) [[5, 5, 5, 5], [5, 5, 5, 5]]",
      hint: "Le flux du premier test est 1 2 3 0 4 5 0 6 7 8 9 0 : trois blocs de 4. L'entrée est bloc[:-1], la cible bloc[1:] (décalée d'un jeton, comme dans la leçon llm-08)."
    }
  },
  {
    id: "llm-11", section: "Entraîner un LLM", title: "Affinage sur des instructions (SFT)", xp: 130, setup: LAB + HF,
    theory: PY`<p><strong>Intuition.</strong> Un modèle pré-entraîné sait continuer un texte, pas répondre à une question : interrogé, il peut poursuivre par une autre question, un paragraphe hors sujet, ou ne jamais s'arrêter. L'affinage supervisé (supervised fine-tuning, SFT, ou instruction tuning) le réentraîne, avec la même perte, sur quelques milliers à quelques millions d'exemples « consigne, réponse » mis dans un <strong>gabarit</strong> fixe (chat template). Il apprend un format, un ton et le moment de s'arrêter, bien plus que de nouvelles connaissances : LIMA (Zhou et al., 2023) obtenait déjà un bon assistant avec 1 000 exemples soignés.</p>
<p><strong>Formalisation.</strong></p>
~~~text
exemple            messages : [{"role": "system" | "user" | "assistant", "content": …}, …]
gabarit            texte = marqueurs de rôle + contenus + jeton de fin de tour, propre à chaque famille de modèles
                   (tokenizer.apply_chat_template) ; à l'inférence, on s'arrête au jeton de fin de tour
perte masquée      L = − Σ_t m_t log p(x_t | x_<t) / Σ_t m_t      m_t = 1 sur les jetons de la réponse, 0 ailleurs
                   on ne note que ce que le modèle doit produire, pas la consigne qu'on lui donne
réglages typiques  taux 10 à 100 fois plus faible qu'au pré-entraînement, 1 à 3 époques, empaquetage possible
oubli              un affinage trop long ou trop fort dégrade des capacités générales (oubli catastrophique) :
                   on évalue sur des tâches générales, pas seulement sur la tâche visée
~~~
<p>Le mini-GPT pré-entraîné de la leçon llm-08, face à un gabarit « Question / Réponse » minimal. On mesure sa perte caractère par caractère, sur la consigne et sur la réponse, puis ce qu'il produit tout seul :</p>
~~~py
${MINI_GPT}

${CHARGER}

def gabarit(question, reponse):
    return f"Question : {question}\nRéponse : ", f"{reponse}\n"

invite, reponse = gabarit("que mesure la perte ?", "l'erreur du modèle.")
ids = [idx[c] for c in invite + reponse]
cibles = np.array(ids[1:])
masque = np.array([0] * (len(invite) - 1) + [1] * len(reponse))      # 1 : la cible est un caractère de la réponse
x = np.zeros((1, T), dtype=int)
x[0, :len(ids)] = ids
p = modele.predict([x, np.arange(T)[None]], verbose=0)[0, :len(cibles)].astype(float)
perte = -np.log(p[np.arange(len(cibles)), cibles])                   # une perte par position
print(f"{len(cibles)} positions ; perte moyenne : {perte.mean():.3f} sur tout, {perte[masque == 0].mean():.3f} sur la consigne, "
      f"{(perte * masque).sum() / masque.sum():.3f} masquée (réponse seule)")

s = [idx[c] for c in invite]
for _ in range(60):
    ctx = s[-T:]
    x = np.zeros((1, T), dtype=int)
    x[0, :len(ctx)] = ctx
    s.append(int(np.argmax(modele.predict([x, np.arange(T)[None]], verbose=0)[0, len(ctx) - 1])))
print(repr("".join(vocab[j] for j in s)))
~~~
<p>Le modèle de base ne répond pas : il enchaîne des mots du corpus, sans fin. Un SFT sur des milliers de paires construites sur ce gabarit lui apprendrait à répondre puis à émettre le saut de ligne final. La perte masquée ne garde que les 20 positions de la réponse : sans masque, plus des deux tiers du signal porteraient sur la consigne, que le modèle n'aura jamais à écrire (et, pour des consignes longues et des réponses courtes, il apprendrait surtout à recopier des consignes).</p>
<p>Avec TRL (non exécuté par Boucle ; API vérifiée avec trl 1.20.0). Un jeu au format « prompt / completion » ; @@completion_only_loss=True@@ applique le masque ci-dessus. Pour un jeu de conversations (colonne @@messages@@), c'est @@assistant_only_loss=True@@, qui suppose un gabarit capable de marquer les tours de l'assistant.</p>
~~~py norun
from datasets import Dataset
from transformers import AutoTokenizer
from trl import SFTConfig, SFTTrainer

donnees = Dataset.from_list([
    {"prompt": [{"role": "user", "content": "Que mesure la perplexité ?"}],
     "completion": [{"role": "assistant", "content": "L'exponentielle de l'entropie croisée moyenne par jeton."}]},
    # … quelques milliers d'exemples relus
])
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
print(tok.apply_chat_template([{"role": "user", "content": "Bonjour"}], tokenize=False, add_generation_prompt=True))

config = SFTConfig(output_dir="sft-boucle", learning_rate=2e-5, num_train_epochs=2, max_length=1024,
                   completion_only_loss=True, packing=False)
entraineur = SFTTrainer(model="Qwen/Qwen2.5-0.5B", args=config, train_dataset=donnees, processing_class=tok)
entraineur.train()
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Un gabarit différent à l'entraînement et à l'inférence (une espace, un saut de ligne, un marqueur de rôle) : le modèle affiné se comporte comme un modèle de base. On utilise toujours @@apply_chat_template@@ du tokeniseur du modèle.</li>
<li>Oublier le jeton de fin de tour dans les cibles : le modèle n'apprend jamais à s'arrêter.</li>
<li>Des données d'affinage générées par un autre LLM sans relecture : on en hérite les erreurs et le style, et les conditions d'utilisation de certains modèles l'interdisent.</li>
<li>Croire qu'un SFT ajoute des connaissances de façon fiable : il apprend surtout un comportement. Pour des faits qui changent, le RAG (leçons llm-19 et llm-20) est plus sûr.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi masquer la consigne dans la perte du SFT ?</summary><p>Le modèle n'aura jamais à produire la consigne : la noter gaspille du signal et l'incite à imiter les consignes. On ne calcule la perte que sur les jetons de la réponse (et le jeton de fin).</p></details>
<details><summary>Quelle différence entre pré-entraînement et SFT, techniquement ?</summary><p>Aucune dans la perte (le jeton suivant). Tout est dans les données (des paires consigne-réponse dans un gabarit, au lieu de texte brut), le masque de perte, la quantité (des milliers d'exemples contre des milliers de milliards de jetons) et un taux d'apprentissage beaucoup plus faible.</p></details>`,
    quiz: [
      { q: "Qu'apprend surtout un modèle pendant l'affinage sur des instructions ?", options: ["De nouvelles connaissances encyclopédiques", "Un format de réponse, un ton et le moment de s'arrêter", "Un nouveau vocabulaire", "À calculer plus vite"], answer: 1, explain: "Les connaissances viennent du pré-entraînement ; quelques milliers d'exemples suffisent à changer le comportement (LIMA)." },
      { q: "Dans la perte masquée du SFT, quelles positions comptent ?", options: ["Toutes", "Seulement celles dont la cible est un jeton de la réponse (et le jeton de fin)", "Seulement la consigne", "Seulement le dernier jeton"], answer: 1, explain: "m_t = 1 sur la réponse, 0 sur la consigne : on ne note que ce que le modèle devra écrire." },
      { q: "Un modèle affiné répond comme un modèle de base dès qu'on l'utilise en production. Cause la plus probable ?", options: ["Le GPU", "Le gabarit utilisé à l'inférence diffère de celui de l'entraînement", "La température", "Le modèle a oublié"], answer: 1, explain: "Le modèle a appris un format exact ; une différence de marqueurs ou d'espaces le fait sortir de ce qu'il a vu." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@formater(messages)@@ : transforme une conversation (liste de dictionnaires @@role@@ / @@content@@) en un texte et un masque. Chaque message devient @@"<" + role + ">" + content + "</>"@@, et les messages sont concaténés. Le masque est une liste d'entiers, un par caractère du texte : 1 pour les caractères du <strong>contenu</strong> d'un message de l'assistant et pour son marqueur de fin @@</>@@ (le modèle doit apprendre à s'arrêter), 0 partout ailleurs. Renvoie @@(texte, masque)@@.</p>`,
      starter: "def formater(messages):\n    texte, masque = \"\", []\n    for m in messages:\n        bloc = \"<\" + m[\"role\"] + \">\" + m[\"content\"] + \"</>\"\n        texte += bloc\n        masque += [1] * len(bloc)\n    return texte, masque\n",
      solution: PY`def formater(messages):
    texte, masque = "", []
    for m in messages:
        debut, fin = "<" + m["role"] + ">", "</>"
        note = 1 if m["role"] == "assistant" else 0
        texte += debut + m["content"] + fin
        masque += [0] * len(debut) + [note] * (len(m["content"]) + len(fin))
    return texte, masque`,
      tests: PY`t, m = formater([{"role": "user", "content": "2+2 ?"}, {"role": "assistant", "content": "4"}])
print(t)
print("".join(map(str, m)))
t, m = formater([{"role": "system", "content": "Sois bref."}, {"role": "user", "content": "Salut"}, {"role": "assistant", "content": "Bonjour."}, {"role": "user", "content": "Merci"}])
print(len(t) == len(m), sum(m), "".join(c for c, k in zip(t, m) if k))`,
      expected: "<user>2+2 ?</><assistant>4</>\n00000000000000000000000001111\nTrue 11 Bonjour.</>",
      hint: "Pour chaque message : le marqueur de rôle compte toujours 0 ; le contenu et « </> » comptent 1 seulement si le rôle est assistant."
    }
  },
  {
    id: "llm-12", section: "Entraîner un LLM", title: "Aligner sur des préférences : RLHF et DPO", xp: 140, setup: NIVEAU_A + HF,
    theory: PY`<p><strong>Intuition.</strong> Après le SFT, le modèle répond, mais pas toujours comme on le voudrait : vague, trop long, parfois faux ou désagréable. Écrire la réponse idéale est difficile ; dire laquelle de deux réponses est la meilleure est facile. L'alignement sur des préférences exploite ces comparaisons. Le RLHF (reinforcement learning from human feedback, Ouyang et al., 2022, InstructGPT) apprend d'abord un <strong>modèle de récompense</strong> qui imite les préférences humaines, puis optimise le LLM par apprentissage par renforcement pour maximiser cette récompense, sans trop s'éloigner du modèle de départ. DPO (direct preference optimization, Rafailov et al., 2023) montre qu'on peut obtenir le même optimum <strong>directement</strong>, avec une simple perte de classification sur les paires, sans modèle de récompense ni renforcement.</p>
<p><strong>Formalisation.</strong></p>
~~~text
données            triplets (x consigne, y_c réponse préférée, y_r réponse rejetée)
Bradley-Terry      P(y_c ≻ y_r) = σ(r(x, y_c) − r(x, y_r))
modèle de récompense   L_R = −log σ(r(y_c) − r(y_r))      (un LLM avec une tête scalaire)
objectif du RLHF   max_π  E_{y∼π}[r(x, y)] − β KL(π ‖ π_ref)      π_ref : le modèle après SFT ; optimisé avec PPO
                   le terme KL empêche le modèle de « tricher » la récompense (reward hacking) en dérivant
optimum exact      π*(y | x) ∝ π_ref(y | x) · exp(r(x, y) / β)
DPO                en inversant cette relation, r = β log(π / π_ref) + constante, et la perte devient :
                   L_DPO = −log σ(β [ (log π(y_c) − log π_ref(y_c)) − (log π(y_r) − log π_ref(y_r)) ])
                   deux modèles seulement (π entraîné, π_ref figé), une perte supervisée, pas d'échantillonnage
~~~
<p>Un exemple où tout se calcule exactement : une consigne, quatre réponses possibles. Le modèle après SFT préfère la réponse vague ; les humains, sans le dire, notent selon une récompense cachée. On simule 2 000 comparaisons, on apprend le modèle de récompense, on calcule l'optimum du RLHF, puis on entraîne le modèle avec DPO :</p>
~~~py
import numpy as np

reponses = ["vague", "exacte et sourcée", "exacte mais sèche", "refus injustifié"]
r_cachee = np.array([0.0, 3.0, 1.0, -1.0])                  # ce que préfèrent les humains (inconnu du modèle)
logits_ref = np.array([1.5, 0.5, 0.8, 1.0])                 # le modèle après SFT
softmax = lambda z: np.exp(z - z.max()) / np.exp(z - z.max()).sum()
pi_ref = softmax(logits_ref)
sigma = lambda z: 1 / (1 + np.exp(-z))

rng = np.random.default_rng(0)
c, r = [], []
for _ in range(2000):                                        # deux réponses du modèle, un humain choisit
    a, b = rng.choice(4, 2, replace=False, p=pi_ref)
    gagne = rng.random() < sigma(r_cachee[a] - r_cachee[b])  # Bradley-Terry
    c.append(a if gagne else b)
    r.append(b if gagne else a)
c, r = np.array(c), np.array(r)

rh = np.zeros(4)                                             # modèle de récompense : un score par réponse
for _ in range(500):
    w = 1 - sigma(rh[c] - rh[r])
    g = np.zeros(4)
    np.add.at(g, c, -w)
    np.add.at(g, r, w)
    rh -= 0.5 * g / len(c)
print("récompense apprise :", np.round(rh - rh.mean(), 2), " cachée :", np.round(r_cachee - r_cachee.mean(), 2))
print("référence (SFT)    :", np.round(pi_ref, 2), f" récompense moyenne {pi_ref @ r_cachee:.2f}")

kl = lambda p, q: float(np.sum(p * np.log(p / q)))
for beta in (0.1, 1.0, 5.0):
    optimum = softmax(np.log(pi_ref) + rh / beta)            # π* ∝ π_ref · exp(r / β)
    theta = logits_ref.copy()                                # DPO : on part du modèle SFT
    for _ in range(2000):
        pi = softmax(theta)
        z = beta * ((np.log(pi[c]) - np.log(pi_ref[c])) - (np.log(pi[r]) - np.log(pi_ref[r])))
        w = sigma(-z)                                        # poids de chaque paire dans le gradient
        g = np.zeros(4)
        np.add.at(g, c, w)
        np.add.at(g, r, -w)
        theta += 2 * (g - pi * g.sum()) / len(c)             # −∂L/∂θ = β Σ w (e_c − e_r) ; pas de taille 2/β
    pi = softmax(theta)
    print(f"β = {beta:3.1f} : optimum {np.round(optimum, 2)}  DPO {np.round(pi, 2)}  "
          f"KL(π ‖ π_ref) {kl(pi, pi_ref):.2f}  récompense moyenne {pi @ r_cachee:.2f}")
~~~
<p>Trois enseignements. Le modèle de récompense retrouve la récompense cachée (à une constante près : seules les différences comptent). DPO atteint exactement l'optimum du RLHF, sans jamais avoir construit de modèle de récompense. Et β règle le compromis : petit, le modèle met tout sur la meilleure réponse et s'éloigne beaucoup de la référence ; grand, il bouge à peine. En vrai, la « meilleure réponse » est celle que <em>préfère le modèle de récompense</em> : un β trop petit invite à exploiter ses défauts (des réponses plus longues, plus flatteuses), d'où le terme KL.</p>
<p>Avec TRL (non exécuté par Boucle ; API vérifiée avec trl 1.20.0). Le jeu de données a trois colonnes, @@prompt@@, @@chosen@@ et @@rejected@@ ; sans @@ref_model@@, TRL prend une copie figée du modèle comme référence :</p>
~~~py norun
from datasets import Dataset
from transformers import AutoModelForCausalLM, AutoTokenizer
from trl import DPOConfig, DPOTrainer

paires = Dataset.from_list([
    {"prompt": "Que mesure la perplexité ?",
     "chosen": "L'exponentielle de l'entropie croisée moyenne par jeton, sur un texte de test.",
     "rejected": "C'est une mesure de la qualité."},
])
modele = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
config = DPOConfig(output_dir="dpo-boucle", beta=0.1, learning_rate=5e-7, num_train_epochs=1)
DPOTrainer(model=modele, ref_model=None, args=config, train_dataset=paires, processing_class=tok).train()
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Le piratage de la récompense (reward hacking) : le modèle trouve ce que le modèle de récompense surestime (longueur, assurance, flatterie) au lieu de ce que veulent les humains. Le KL, l'évaluation humaine et des récompenses plus robustes le limitent.</li>
<li>Des préférences bruitées ou incohérentes entre annotateurs : on mesure l'accord entre annotateurs avant d'entraîner.</li>
<li>DPO et la longueur : la perte compare des log-probabilités de séquences, qui favorisent mécaniquement certaines longueurs ; plusieurs variantes de DPO normalisent ou pénalisent la longueur (option @@loss_type@@ de TRL).</li>
<li>Un taux d'apprentissage de SFT pour DPO : DPO se règle avec des taux bien plus faibles (de l'ordre de 10⁻⁷ à 10⁻⁶).</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi un terme KL dans l'objectif du RLHF ?</summary><p>Le modèle de récompense n'est fiable que près des réponses sur lesquelles il a été entraîné. Sans contrainte, la politique dérive vers des sorties qu'il surestime (reward hacking) et perd la fluidité du modèle SFT. Le KL vers la référence borne cette dérive ; β règle le compromis.</p></details>
<details><summary>Qu'est-ce que DPO apporte par rapport à PPO ?</summary><p>La même solution optimale sans modèle de récompense séparé, sans échantillonnage pendant l'entraînement et sans boucle d'apprentissage par renforcement : une perte de classification sur des paires, avec le modèle entraîné et une copie figée. C'est plus simple, plus stable et moins cher ; PPO reste utile quand on peut générer et noter en ligne (récompenses vérifiables : tests de code, mathématiques).</p></details>`,
    quiz: [
      { q: "Qu'apprend le modèle de récompense du RLHF ?", options: ["À générer du texte", "À donner un score tel que σ(r(y_c) − r(y_r)) prédise quelle réponse un humain préfère", "À traduire", "À classer des jetons"], answer: 1, explain: "C'est le modèle de Bradley-Terry : seules les différences de score comptent." },
      { q: "Dans DPO, que joue le modèle de référence π_ref ?", options: ["Il génère les réponses", "Il sert de point d'ancrage : la perte compare les log-probabilités du modèle à celles de π_ref, ce qui remplace le terme KL", "Il note les réponses", "Il n'existe pas"], answer: 1, explain: "La récompense implicite est β log(π / π_ref) : sans référence, il n'y aurait plus de frein." },
      { q: "On baisse β dans DPO. Que se passe-t-il ?", options: ["Le modèle reste plus près de la référence", "Le modèle s'éloigne davantage de la référence pour suivre les préférences, au risque d'en exploiter les défauts", "Rien", "L'entraînement s'arrête"], answer: 1, explain: "β est le poids du KL : petit, la contrainte se relâche (KL de 1,90 à β = 0,1 contre 0,04 à β = 5 dans l'exemple)." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@perte_dpo(lp_c, lp_r, ref_c, ref_r, beta)@@ : la perte DPO moyenne sur un lot. Les quatre premiers arguments sont des tableaux de même longueur : log-probabilités (de toute la réponse) des réponses préférées et rejetées, selon le modèle entraîné puis selon la référence. Calcule −log σ(β [(lp_c − ref_c) − (lp_r − ref_r)]) pour chaque paire, de façon <strong>numériquement stable</strong> (log σ(z) = −log(1 + e^(−z)), avec @@np.logaddexp@@), et renvoie la moyenne (un float).</p>`,
      starter: "import numpy as np\n\ndef perte_dpo(lp_c, lp_r, ref_c, ref_r, beta):\n    z = beta * (lp_c - lp_r)\n    return float(np.mean(-np.log(1 / (1 + np.exp(-z)))))\n",
      solution: PY`import numpy as np

def perte_dpo(lp_c, lp_r, ref_c, ref_r, beta):
    z = beta * ((np.asarray(lp_c) - ref_c) - (np.asarray(lp_r) - ref_r))
    return float(np.mean(np.logaddexp(0.0, -z)))`,
      tests: PY`import numpy as np
print(round(perte_dpo(np.array([-5.0]), np.array([-5.0]), np.array([-5.0]), np.array([-5.0]), 0.1), 4))
print(round(perte_dpo(np.array([-3.0, -10.0]), np.array([-6.0, -4.0]), np.array([-4.0, -9.0]), np.array([-5.0, -5.0]), 0.5), 4))
print(round(perte_dpo(np.array([-2000.0]), np.array([0.0]), np.array([0.0]), np.array([0.0]), 1.0), 1))`,
      expected: "0.6931\n0.8133\n2000.0",
      hint: "Les log-probabilités de la référence comptent : à log-probabilités égales à la référence, la perte vaut ln 2. −log σ(z) = log(1 + e^(−z)) = np.logaddexp(0, −z), qui ne déborde pas pour z très négatif."
    }
  },
  {
    id: "llm-13", section: "Entraîner un LLM", title: "Affinage efficace : LoRA, QLoRA et PEFT", xp: 140, setup: NIVEAU_A + HF,
    theory: PY`<p><strong>Intuition.</strong> Affiner tous les paramètres d'un modèle de 8 milliards demande environ 128 Gio de mémoire (leçon llm-09) et produit une copie complète de 16 Gio par tâche. Or le changement utile est souvent « simple » : une petite correction de chaque matrice. LoRA (low-rank adaptation, Hu et al., 2021) gèle les poids d'origine W₀ et n'apprend qu'une mise à jour de <strong>rang faible</strong> ΔW = B A, avec A et B étroites. On entraîne moins de 1 % des paramètres, l'adaptateur pèse quelques dizaines de Mo, et on peut le fusionner dans W₀ pour ne rien perdre en vitesse. QLoRA (Dettmers et al., 2023) va plus loin : W₀ est stocké en 4 bits, ce qui a permis d'affiner un modèle de 65 milliards de paramètres sur un seul GPU de 48 Go.</p>
<p><strong>Formalisation.</strong></p>
~~~text
LoRA            h = W₀ x + (α / r) · B A x          W₀ : (d_out, d_in) gelé ; A : (r, d_in) ; B : (d_out, r) ; r ≪ d
initialisation  A aléatoire, B = 0 : au départ, le modèle est exactement le modèle d'origine
paramètres      r · (d_in + d_out) par matrice adaptée, au lieu de d_in · d_out
fusion          W = W₀ + (α / r) B A : même coût d'inférence qu'avant ; ou garder l'adaptateur séparé et en changer
                par requête (plusieurs tâches sur un même modèle de base)
où              d'ordinaire les projections d'attention (q, k, v, o), souvent aussi celles du FFN
QLoRA           W₀ quantifié en NF4 (4 bits, niveaux répartis selon une loi normale, adaptée aux poids),
                double quantification (les échelles elles-mêmes quantifiées), optimiseur « paginé » qui déborde
                en mémoire du processeur ; A et B restent en bf16, le gradient traverse W₀ déquantifié à la volée
~~~
<p>LoRA en NumPy. Des poids « pré-entraînés » W₀ (64 × 64) ; la nouvelle tâche demande une correction de rang 2, et on n'a que 150 exemples bruités. On compare l'affinage complet à LoRA de différents rangs, sur 2 000 exemples de test :</p>
~~~py
import numpy as np

rng = np.random.default_rng(0)
d, n = 64, 150
W0 = rng.normal(0, 1 / np.sqrt(d), (d, d))                         # pré-entraîné, gelé
W_tache = W0 + 0.3 * rng.normal(size=(d, 2)) @ rng.normal(size=(2, d)) / d   # la tâche : W0 + un écart de rang 2
X, X_test = rng.normal(size=(n, d)), rng.normal(size=(2000, d))
Y = X @ W_tache.T + 0.1 * rng.normal(size=(n, d))                  # 150 exemples bruités
Y_test = X_test @ W_tache.T
erreur = lambda W: float(np.mean((X_test @ W.T - Y_test) ** 2))

def affiner(r, pas=3000, lr=0.05):
    if r is None:                                                  # affinage complet : les 4 096 poids bougent
        W = W0.copy()
        for _ in range(pas):
            W -= lr * (X @ W.T - Y).T @ X / n
        return W, d * d
    A, B, s = rng.normal(0, 1 / np.sqrt(d), (r, d)), np.zeros((d, r)), 1.0   # α = r : échelle α/r = 1
    for _ in range(pas):
        gW = (X @ (W0 + s * B @ A).T - Y).T @ X / n                # gradient par rapport à W, puis règle de la chaîne
        B, A = B - lr * s * gW @ A.T, A - lr * s * B.T @ gW
    return W0 + s * B @ A, r * 2 * d                               # fusion : une seule matrice à l'inférence

print(f"sans affinage           : erreur de test {erreur(W0):.4f}")
for r in (None, 1, 2, 8):
    W, p = affiner(r)
    nom = "affinage complet" if r is None else f"LoRA, rang {r}"
    print(f"{nom:23s} : {p:5d} paramètres entraînés, erreur de test {erreur(W):.4f}")
~~~
<p>Avec si peu d'exemples, l'affinage complet apprend le bruit et finit <em>pire</em> que le modèle de départ. LoRA de rang 2, avec 16 fois moins de paramètres, divise l'erreur par 10 ; le rang 1 ne peut pas représenter toute la correction, le rang 8 recommence à apprendre du bruit. Le rang faible agit comme une régularisation. Sur un vrai LLM, le compte pour Llama 3 8B, avec LoRA de rang 8 sur les projections q et v des 32 couches :</p>
~~~py
d, d_kv, couches, r = 4096, 1024, 32, 8
lora = couches * r * ((d + d) + (d + d_kv))                         # q : 4096 → 4096 ; v : 4096 → 1024
total = 8_030_261_248
print(f"{lora:,} paramètres entraînés, {lora / total:.3%} du modèle ; adaptateur en bf16 : {2 * lora / 2 ** 20:.1f} Mio")
print(f"poids gelés : {2 * total / 2 ** 30:.1f} Gio en bf16, {0.5 * total / 2 ** 30:.1f} Gio en NF4 (QLoRA, hors échelles)")
~~~
<p>Avec PEFT et transformers (non exécuté par Boucle ; API vérifiée avec peft 0.22.0 et transformers 5.27.1 ; @@BitsAndBytesConfig@@ demande aussi la bibliothèque bitsandbytes et un GPU NVIDIA) :</p>
~~~py norun
import torch
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM, BitsAndBytesConfig

quant = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True,
                           bnb_4bit_compute_dtype=torch.bfloat16)                  # QLoRA ; sans quant : LoRA simple
base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B", quantization_config=quant)
config = LoraConfig(r=8, lora_alpha=16, lora_dropout=0.05, target_modules=["q_proj", "v_proj"],
                    bias="none", task_type="CAUSAL_LM")
modele = get_peft_model(base, config)
modele.print_trainable_parameters()      # quelques centaines de milliers sur un demi-milliard
# … entraîner (par exemple avec SFTTrainer de la leçon llm-11), puis :
modele.save_pretrained("adaptateur-boucle")                                       # quelques Mo
fusionne = modele.merge_and_unload()                                              # W0 + (α/r) B A (sans quant)
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Initialiser B au hasard : le modèle ne part plus du modèle pré-entraîné, et les premiers pas le dégradent.</li>
<li>Changer r sans ajuster α : l'échelle α/r change la taille effective des mises à jour ; on fixe souvent α = 2r, ou on garde α et on relit le taux d'apprentissage.</li>
<li>Des noms de modules cibles qui n'existent pas dans le modèle (@@q_proj@@ chez Llama et Qwen, @@c_attn@@ chez GPT-2) : PEFT lève une erreur si aucun ne correspond, mais un seul nom correct sur deux passe sans prévenir.</li>
<li>Fusionner un adaptateur dans un modèle quantifié en 4 bits : la fusion arrondit à nouveau. On fusionne dans une copie du modèle en bf16.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi LoRA marche-t-il avec un rang aussi faible ?</summary><p>L'adaptation à une tâche modifie surtout quelques directions des matrices d'un modèle déjà très capable : le changement utile a un rang intrinsèque faible (observation de l'article). Le rang faible limite aussi le surapprentissage quand on a peu de données.</p></details>
<details><summary>Que fait QLoRA de plus que LoRA ?</summary><p>Il stocke le modèle gelé en 4 bits (NF4, double quantification) et pagine les états de l'optimiseur ; seuls les adaptateurs sont en précision normale. La mémoire des poids est divisée par 4 par rapport au bf16, pour une qualité proche d'un affinage LoRA en 16 bits.</p></details>
<details><summary>LoRA ralentit-il l'inférence ?</summary><p>Non si on fusionne B A dans W₀. Si on garde l'adaptateur séparé (pour en servir plusieurs avec un seul modèle de base), il ajoute deux petits produits matriciels par couche adaptée.</p></details>`,
    quiz: [
      { q: "Pourquoi initialise-t-on B à zéro dans LoRA ?", options: ["Pour économiser de la mémoire", "Pour que B A = 0 au départ : le modèle commence exactement comme le modèle pré-entraîné", "Pour accélérer la convergence de A", "Par convention, sans effet"], answer: 1, explain: "L'affinage part du modèle d'origine ; A aléatoire et B nul donnent un gradient non nul sur B dès le premier pas." },
      { q: "Combien de paramètres entraîne LoRA de rang 8 sur une matrice 4 096 × 4 096 ?", options: ["16 777 216", "65 536 : 8 × (4 096 + 4 096)", "4 096", "32 768"], answer: 1, explain: "A : 8 × 4 096 et B : 4 096 × 8, soit 256 fois moins que la matrice." },
      { q: "Dans l'exemple, l'affinage complet fait pire que pas d'affinage du tout. Pourquoi ?", options: ["Le taux d'apprentissage est trop faible", "Avec 150 exemples bruités pour 4 096 paramètres libres, il apprend le bruit ; le rang faible de LoRA agit comme une régularisation", "Les données de test sont différentes", "LoRA triche"], answer: 1, explain: "Plus de paramètres que d'exemples utiles : surapprentissage. La correction réelle était de rang 2." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@lora(x, W0, A, B, alpha)@@ : la sortie d'une couche linéaire adaptée par LoRA pour un lot @@x@@ (n, d_in), avec W₀ (d_out, d_in), A (r, d_in), B (d_out, r) et l'échelle α / r (r est le nombre de lignes de A). Calcule-la <strong>sans former</strong> la matrice d_out × d_in de B A (c'est tout l'intérêt de LoRA quand d est grand). Puis @@fusionner(W0, A, B, alpha)@@ : la matrice unique W₀ + (α / r) B A, qui doit donner la même sortie.</p>`,
      starter: "import numpy as np\n\ndef lora(x, W0, A, B, alpha):\n    return x @ W0.T + alpha * x @ (B @ A).T\n\ndef fusionner(W0, A, B, alpha):\n    return W0 + B @ A\n",
      solution: PY`import numpy as np

def lora(x, W0, A, B, alpha):
    r = A.shape[0]
    return x @ W0.T + (alpha / r) * (x @ A.T) @ B.T

def fusionner(W0, A, B, alpha):
    return W0 + (alpha / A.shape[0]) * B @ A`,
      tests: PY`import numpy as np
rng = np.random.default_rng(0)
x, W0 = rng.normal(size=(5, 6)), rng.normal(size=(3, 6))
A, B = rng.normal(size=(2, 6)), rng.normal(size=(3, 2))
print(np.allclose(lora(x, W0, A, B, 4.0), x @ fusionner(W0, A, B, 4.0).T))
print(np.allclose(lora(x, W0, A, np.zeros((3, 2)), 4.0), x @ W0.T))
print(np.round(lora(np.ones((1, 2)), np.eye(2), np.ones((1, 2)), np.array([[1.0], [0.0]]), 3.0), 3).tolist())
print(np.round(fusionner(np.zeros((2, 2)), np.array([[1.0, 2.0], [0.0, 1.0]]), np.eye(2), 1.0), 3).tolist())`,
      expected: "True\nTrue\n[[7.0, 1.0]]\n[[0.5, 1.0], [0.0, 0.5]]",
      hint: "r = A.shape[0]. Pour ne pas former B A : (x @ A.T) a la forme (n, r), puis @ B.T donne (n, d_out). N'oublie pas l'échelle α / r, ni dans la fusion."
    }
  }
];
