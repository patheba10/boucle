/* Exercices courts du cours LLM (module 3 de la section IA). Les exercices « ligne fautive » portent sur des bogues
   silencieux : scripts/validate.mjs vérifie que la correction donne la sortie attendue et que la version fautive ne la
   donne pas. Dans le navigateur et en validation, « keras » est minikeras. */
const R = String.raw;

export default {
  "llm-01": [
    { type: "ligne", consigne: "Sur 1 000 jetons de probabilité 1/4 chacun, la perplexité vaut 4. Ce calcul plante. Quelle ligne corriger ?", code: R`import numpy as np

probas = np.full(1000, 0.25)
vraisemblance = float(np.prod(probas))
pp = vraisemblance ** (-1 / len(probas))
print(round(float(pp), 2))`, ligne: 5, correction: R`pp = np.exp(-np.mean(np.log(probas)))`, attendu: "4.0",
      explain: R`0,25¹⁰⁰⁰ = 2⁻²⁰⁰⁰ est trop petit pour un flottant : le produit vaut 0, et 0 à une puissance négative est une division par zéro. On travaille toujours avec la moyenne des logarithmes : PP = exp(−moyenne(log p)).` },
    { type: "sortie", consigne: "Quelle perplexité ?", code: R`import numpy as np

log_p = np.log([0.5, 0.25, 0.5, 0.125])
print(round(float(np.exp(-log_p.mean())), 4))`, reponse: "3.3636",
      explain: R`Moyenne de −log p : (ln 2 + ln 4 + ln 2 + ln 8) / 4 = 7 ln 2 / 4, donc PP = 2^(7/4) ≈ 3,36 : la moyenne géométrique des inverses des probabilités.` }
  ],
  "llm-02": [
    { type: "ligne", consigne: "Le décodage doit redonner exactement le texte. Quelle ligne casse l'aller-retour ?", code: R`import re

def pre_decouper(t):
    return re.findall(r" ?[^\W\d_]+| ?\d+| ?[^\s\w]+", t)

t = "Prix : 12 €,  soit  2 lots."
print("".join(pre_decouper(t)) == t)`, ligne: 4, correction: R`    return re.findall(r" ?[^\W\d_]+| ?\d+| ?[^\s\w]+|\s+", t)`, attendu: "True",
      explain: R`Sans l'alternative \s+, les espaces en trop (doubles espaces, sauts de ligne) ne sont capturés par aucun motif et disparaissent : decode(encode(t)) ≠ t. Un tokeniseur doit couvrir chaque caractère.` },
    { type: "sortie", consigne: "Combien d'octets UTF-8 pour ce texte (le point de départ d'un BPE au niveau des octets) ?", code: R`print(len("été".encode("utf-8")), len("🙂".encode("utf-8")))`, reponse: "5 4",
      explain: R`« é » prend 2 octets, « t » 1 : 5 au total ; un emoji, 4. Un BPE au niveau des octets n'a jamais de jeton inconnu, mais une langue ou un symbole peu représenté coûte plusieurs jetons par caractère.` },
    { type: "ordre", consigne: "Remets dans l'ordre une étape d'apprentissage du BPE : compter les paires voisines, garder la plus fréquente.", avant: "from collections import Counter\n\nmots = {(\"l\", \"e\"): 5, (\"l\", \"e\", \"s\"): 3, (\"e\", \"s\"): 4}\nfusions = []", lignes: [
      "paires = Counter()",
      "for mot, f in mots.items():",
      "    for a, b in zip(mot, mot[1:]):",
      "        paires[a, b] += f",
      "(a, b), n = max(paires.items(), key=lambda kv: kv[1])",
      "fusions.append((a, b))"
    ], apres: "print(fusions, n)", attendu: "[('l', 'e')] 8",
      explain: R`Chaque paire voisine compte autant que la fréquence du mot qui la contient : « le » vaut 5 + 3 = 8, « es » 3 + 4 = 7. On note la fusion ; il restera à la remplacer partout avant l'étape suivante.` }
  ],
  "llm-03": [
    { type: "ligne", consigne: "On veut le mot le plus proche de « chat » au sens du cosinus. Quelle ligne corriger ?", code: R`import numpy as np

vocab = ["chat", "chien", "le"]
E = np.array([[1.0, 1.0], [2.0, 1.8], [9.0, -2.0]])
s = E @ E[0]
s[0] = -np.inf
print(vocab[int(np.argmax(s))])`, ligne: 5, correction: R`s = (E @ E[0]) / (np.linalg.norm(E, axis=1) * np.linalg.norm(E[0]))`, attendu: "chien",
      explain: R`Le produit scalaire favorise les vecteurs longs : « le », très fréquent, a une grande norme. Le cosinus ne garde que la direction.` },
    { type: "sortie", consigne: "Combien de paires (centre, contexte) donne une phrase de 5 mots avec une fenêtre de ± 1 ?", code: R`mots = "le chat dort sur canapé".split()
paires = [(mots[i], mots[j]) for i in range(len(mots)) for j in (i - 1, i + 1) if 0 <= j < len(mots)]
print(len(paires))`, reponse: "8",
      explain: R`Chaque mot a deux voisins, sauf le premier et le dernier : 2 × 5 − 2 = 8.` }
  ],
  "llm-04": [
    { type: "ligne", consigne: "Ce masque doit empêcher chaque position de voir l'avenir. Quelle ligne corriger ?", code: R`import numpy as np

s = np.zeros((3, 3))
s = np.where(np.triu(np.ones((3, 3), dtype=bool)), s, -np.inf)
A = np.exp(s) / np.exp(s).sum(axis=1, keepdims=True)
print(np.round(A, 2)[0].tolist())`, ligne: 4, correction: R`s = np.where(np.tril(np.ones((3, 3), dtype=bool)), s, -np.inf)`, attendu: "[1.0, 0.0, 0.0]",
      explain: R`np.triu garde la diagonale et ce qui est au-dessus : la première position verrait les trois. np.tril garde le passé ; la première ligne ne voit plus qu'elle-même.` },
    { type: "ligne", consigne: "Les positions masquées gardent du poids. Quelle ligne corriger ?", code: R`import numpy as np

s = np.array([[2.0, 1.0, 3.0]])
masque = np.array([[True, True, False]])
s = np.where(masque, s, 0.0)
A = np.exp(s) / np.exp(s).sum(axis=1, keepdims=True)
print(round(float(A[0, 2]), 3))`, ligne: 5, correction: R`s = np.where(masque, s, -np.inf)`, attendu: "0.0",
      explain: R`Mettre un score à 0 avant la softmax lui donne un poids exp(0) = 1, pas 0. Il faut −∞ (ou un très grand négatif), dont l'exponentielle est nulle.` },
    { type: "sortie", consigne: "Combien de paramètres ?", code: R`import keras
from keras import layers

x = keras.Input(shape=(10, 32))
m = keras.Model(x, layers.MultiHeadAttention(num_heads=4, key_dim=8)(x, x))
print(m.count_params())`, reponse: "4224",
      explain: R`Q, K, V : 32 × (4 · 8) + 32 de biais chacune ; sortie : 32 × 32 + 32. Soit 4 × 32² + 4 × 32 = 4 224.` }
  ],
  "llm-05": [
    { type: "sortie", consigne: "Quel score, avant et après rotation ?", code: R`import numpy as np

def tourner(v, angle):
    c, s = np.cos(angle), np.sin(angle)
    return np.array([v[0] * c - v[1] * s, v[0] * s + v[1] * c])

q, k, th = np.array([1.0, 2.0]), np.array([3.0, -1.0]), 0.3
print(round(float(q @ k), 4), round(float(tourner(q, 5 * th) @ tourner(k, 5 * th)), 4), round(float(tourner(q, 9 * th) @ tourner(k, 7 * th)), 4) == round(float(q @ tourner(k, -2 * th)), 4))`, reponse: "1.0 1.0 True",
      explain: R`Une même rotation des deux vecteurs ne change pas leur produit scalaire ; des rotations de 9θ et 7θ équivalent à une seule rotation de −2θ de k : seul l'écart des positions compte.` },
    { type: "ligne", consigne: "Ce codage sinusoïdal doit donner la même similarité pour un même écart. Quelle ligne corriger ?", code: R`import numpy as np

p = np.arange(100)[:, None]
freq = 10000.0 ** (-np.arange(0, 8, 2) / 8)
PE = np.concatenate([np.sin(p * freq), np.sin(p * freq)], axis=1)
print(np.isclose(PE[3] @ PE[5], PE[60] @ PE[62]))`, ligne: 5, correction: R`PE = np.concatenate([np.sin(p * freq), np.cos(p * freq)], axis=1)`, attendu: "True",
      explain: R`Avec un sinus et un cosinus de même fréquence, sin a sin b + cos a cos b = cos(a − b) : le produit ne dépend que de l'écart. Deux sinus donnent un terme en cos(a + b), qui dépend de la position absolue.` }
  ],
  "llm-06": [
    { type: "ligne", consigne: "Ce bloc doit être pré-normalisé : le flux résiduel x n'est jamais normalisé lui-même. Quelle ligne corriger ?", code: R`import numpy as np

def norm(v):
    return (v - v.mean()) / v.std()

f = lambda v: 0.1 * v
x = np.array([10.0, 20.0, 30.0])
x = norm(x + f(x))
print(round(float(x[2]), 4))`, ligne: 8, correction: R`x = x + f(norm(x))`, attendu: "30.1225",
      explain: R`Norm(x + f(x)) est la post-normalisation du transformer d'origine. La pré-normalisation, x + f(Norm(x)), garde un chemin d'identité de l'entrée à la sortie.` },
    { type: "sortie", consigne: "Combien de paramètres dans un bloc de dimension 128 (attention avec biais, FFN de largeur 4d, deux LayerNorm) ?", code: R`d = 128
print(12 * d ** 2 + 13 * d)`, reponse: "198272",
      explain: R`4d² + 4d pour l'attention, 8d² + 5d pour le FFN (d·4d + 4d, puis 4d·d + d), 4d pour les deux LayerNorm.` }
  ],
  "llm-07": [
    { type: "sortie", consigne: "Combien de jetons de cette séquence de 1 000 servent à calculer la perte, pour un décodeur et pour BERT (en moyenne) ?", code: R`T = 1000
print(T - 1, round(0.15 * T))`, reponse: "999 150",
      explain: R`Un décodeur prédit le jeton suivant à chaque position (toutes sauf la dernière, qui n'a pas de suite) ; BERT n'est noté que sur les 15 % de positions masquées.` },
    { type: "ligne", consigne: "Seules les positions masquées doivent compter dans la perte. Quelle ligne corriger ?", code: R`import numpy as np

ids = np.array([7, 8, 9, 10])
choisi = np.array([False, True, False, True])
cibles = np.where(choisi, -100, ids)
print(cibles.tolist())`, ligne: 5, correction: R`cibles = np.where(choisi, ids, -100)`, attendu: "[-100, 8, -100, 10]",
      explain: R`La cible garde le jeton d'origine là où il a été masqué, et −100 (ignoré par la perte, convention de Hugging Face) ailleurs.` }
  ],
  "llm-08": [
    { type: "ligne", consigne: "Ce jeu d'entraînement d'un GPT donne une perte nulle et un modèle inutile. Quelle ligne corriger ?", code: R`import numpy as np

ids = np.arange(20)
T, debuts = 4, [0, 5, 10]
X = np.stack([ids[s:s + T] for s in debuts])
Y = np.stack([ids[s:s + T] for s in debuts])
print(Y[0].tolist())`, ligne: 6, correction: R`Y = np.stack([ids[s + 1:s + T + 1] for s in debuts])`, attendu: "[1, 2, 3, 4]",
      explain: R`La cible doit être la même fenêtre décalée d'un jeton : sans décalage, le modèle apprend à recopier son entrée.` },
    { type: "sortie", consigne: "Quelle perte au départ, quand le modèle donne la même probabilité aux 64 jetons ?", code: R`import numpy as np

print(round(float(np.log(64)), 4))`, reponse: "4.1589",
      explain: R`−log(1/64) = ln 64 ≈ 4,16 : si la première perte observée est très différente, l'initialisation ou les données ont un problème.` }
  ],
  "llm-09": [
    { type: "ligne", consigne: "Ce calcul doit donner les FLOP d'entraînement d'un modèle de 7 milliards de paramètres sur 2 000 milliards de jetons. Quelle ligne corriger ?", code: R`N, D = 7e9, 2e12
C = 2 * N * D
print(f"{C:.1e}")`, ligne: 2, correction: R`C = 6 * N * D`, attendu: "8.4e+22",
      explain: R`2 N D ne compte que la passe avant. L'entraînement ajoute la passe arrière (environ deux fois la passe avant) : 6 N D.` },
    { type: "sortie", consigne: "Combien de Gio pour les poids d'un modèle de 70 milliards de paramètres en int4 ?", code: R`print(round(70e9 * 0.5 / 2 ** 30, 1))`, reponse: "32.6",
      explain: R`Un demi-octet par paramètre : 35 milliards d'octets, soit 32,6 Gio (sans le cache KV ni les échelles de quantification).` }
  ],
  "llm-10": [
    { type: "ligne", consigne: "Ces deux pages ne diffèrent que par les espaces et la casse : la déduplication doit les reconnaître. Quelle ligne corriger ?", code: R`import hashlib
import re

def empreinte(t):
    return hashlib.sha256(t.encode()).hexdigest()

a, b = "Le  Modèle apprend.", "le modèle   apprend."
print(empreinte(a) == empreinte(b))`, ligne: 5, correction: R`    return hashlib.sha256(re.sub(r"\s+", " ", t.lower()).strip().encode()).hexdigest()`, attendu: "True",
      explain: R`Une empreinte exacte ne pardonne rien : on normalise d'abord (minuscules, espaces), sinon des copies triviales échappent à la déduplication.` },
    { type: "sortie", consigne: "Quel indice de Jaccard entre les trigrammes de caractères de ces deux mots ?", code: R`b = lambda t: {t[i:i + 3] for i in range(len(t) - 2)}
A, B = b("modèle"), b("modèles")
print(len(A & B), len(A | B), round(len(A & B) / len(A | B), 2))`, reponse: "4 5 0.8",
      explain: R`« modèle » a 4 trigrammes (mod, odè, dèl, èle), tous dans « modèles », qui en ajoute un (les) : 4 / 5.` }
  ],
  "llm-11": [
    { type: "ligne", consigne: "La perte du SFT doit ne compter que la réponse. Quelle ligne corriger ?", code: R`import numpy as np

perte = np.array([2.0, 2.0, 2.0, 0.5, 0.5])        # par position : 3 de consigne, 2 de réponse
masque = np.array([0, 0, 0, 1, 1])
moyenne = (perte * masque).sum() / len(perte)
print(moyenne)`, ligne: 5, correction: R`moyenne = (perte * masque).sum() / masque.sum()`, attendu: "0.5",
      explain: R`On divise par le nombre de positions comptées, pas par la longueur totale : sinon la perte dépend de la longueur de la consigne, et les exemples à longue consigne pèsent moins.` },
    { type: "sortie", consigne: "Quelle part des positions la perte masquée garde-t-elle ?", code: R`consigne, reponse = 300, 60
print(round(reponse / (consigne + reponse), 3))`, reponse: "0.167",
      explain: R`Un sixième seulement : sans masque, cinq sixièmes du signal apprendraient au modèle à écrire des consignes.` }
  ],
  "llm-12": [
    { type: "ligne", consigne: "La perte de Bradley-Terry doit être faible quand la réponse préférée a le plus grand score. Quelle ligne corriger ?", code: R`import numpy as np

r_c, r_r = 3.0, 1.0                                   # scores des réponses préférée et rejetée
perte = -np.log(1 / (1 + np.exp(-(r_r - r_c))))
print(round(float(perte), 4))`, ligne: 4, correction: R`perte = -np.log(1 / (1 + np.exp(-(r_c - r_r))))`, attendu: "0.1269",
      explain: R`P(préférée ≻ rejetée) = σ(r_c − r_r). Inverser l'ordre apprend au modèle de récompense à préférer les réponses rejetées.` },
    { type: "sortie", consigne: "Que vaut la perte DPO d'une paire quand le modèle entraîné est identique à la référence ?", code: R`import numpy as np

z = 0.1 * ((-12.0 - -12.0) - (-20.0 - -20.0))
print(round(float(np.logaddexp(0, -z)), 4))`, reponse: "0.6931",
      explain: R`z = 0, donc −log σ(0) = ln 2 : c'est la perte de départ de tout entraînement DPO, puisque π part de π_ref.` }
  ],
  "llm-13": [
    { type: "ligne", consigne: "Au départ, la couche adaptée doit donner exactement la sortie du modèle d'origine. Quelle ligne corriger ?", code: R`import numpy as np

rng = np.random.default_rng(0)
W0, x = rng.normal(size=(4, 4)), rng.normal(size=(1, 4))
A = rng.normal(size=(2, 4))
B = rng.normal(size=(4, 2))
print(np.allclose(x @ (W0 + B @ A).T, x @ W0.T))`, ligne: 6, correction: R`B = np.zeros((4, 2))`, attendu: "True",
      explain: R`LoRA initialise B à zéro (et A au hasard) : B A = 0, le modèle part exactement du modèle pré-entraîné.` },
    { type: "sortie", consigne: "Combien de paramètres LoRA de rang 16 sur une matrice 1 024 × 4 096 ?", code: R`r, d_out, d_in = 16, 1024, 4096
print(r * (d_in + d_out), d_in * d_out // (r * (d_in + d_out)))`, reponse: "81920 51",
      explain: R`A : 16 × 4 096, B : 1 024 × 16 ; environ 51 fois moins que la matrice complète.` }
  ],
  "llm-14": [
    { type: "ligne", consigne: "En int8 symétrique, les valeurs quantifiées doivent rester dans [−127, 127]. Quelle ligne corriger ?", code: R`import numpy as np

w = np.array([0.5, -1.0, 2.0])
s = np.abs(w).max() / 255
q = np.round(w / s)
print(q.tolist())`, ligne: 4, correction: R`s = np.abs(w).max() / 127`, attendu: "[32.0, -64.0, 127.0]",
      explain: R`Sur 8 bits signés, la grille symétrique va de −127 à 127 : qmax = 2⁷ − 1. Avec 255, les valeurs débordent du type int8.` },
    { type: "sortie", consigne: "Combien de bits par poids, en comptant les échelles ?", code: R`bits, groupe, bits_echelle = 4, 64, 16
print(bits + bits_echelle / groupe)`, reponse: "4.25",
      explain: R`Chaque groupe de 64 poids stocke une échelle de 16 bits : 0,25 bit de plus par poids. Des groupes plus petits sont plus précis mais plus coûteux.` }
  ],
  "llm-15": [
    { type: "ligne", consigne: "Une température de 0,5 doit durcir la distribution (le plus probable devient plus probable). Quelle ligne corriger ?", code: R`import numpy as np

p = np.array([0.6, 0.3, 0.1])
tau = 0.5
q = p ** tau
q /= q.sum()
print(round(float(q[0]), 3))`, ligne: 5, correction: R`q = p ** (1 / tau)`, attendu: "0.783",
      explain: R`p_τ ∝ exp(log p / τ) = p^(1/τ). Élever à τ = 0,5 (une racine) aplatit au lieu de durcir.` },
    { type: "sortie", consigne: "Combien de jetons garde top-p 0,8 ?", code: R`import numpy as np

p = np.array([0.05, 0.5, 0.2, 0.15, 0.1])
cumul = np.cumsum(np.sort(p)[::-1])
print(int(np.searchsorted(cumul, 0.8)) + 1)`, reponse: "3",
      explain: R`Triées : 0,5, 0,2, 0,15… Le cumul atteint 0,7 puis 0,85 ≥ 0,8 au troisième jeton.` }
  ],
  "llm-16": [
    { type: "ligne", consigne: "Le cache KV doit garder les clés de tous les jetons passés. Quelle ligne corriger ?", code: R`import numpy as np

K = np.zeros((0, 2))
for x in np.eye(2).tolist() * 3:
    k = np.array([x])
    K = k
print(K.shape)`, ligne: 6, correction: R`    K = np.vstack([K, k])`, attendu: "(6, 2)",
      explain: R`Remplacer le cache au lieu de l'étendre fait oublier tout le passé : chaque jeton ne verrait plus que lui-même.` },
    { type: "sortie", consigne: "Combien de Mio de cache KV pour une séquence de 1 000 jetons (16 couches, 4 têtes KV de 64 dimensions, bf16) ?", code: R`print(2 * 16 * 4 * 64 * 1000 * 2 / 2 ** 20)`, reponse: "15.625",
      explain: R`K et V (× 2), toutes les couches, toutes les têtes KV, chaque dimension sur 2 octets, pour chaque jeton.` }
  ],
  "llm-18": [
    { type: "ligne", consigne: "Ce code doit refuser une réponse coupée par la limite de longueur. Quelle ligne corriger ?", code: R`import boucle_llm

client = boucle_llm.Client(pannes=["coupe"])
rep = client.messages.create(model="boucle-mini", max_tokens=100, messages=[{"role": "user", "content": "Bonjour"}])
complete = rep.stop_reason == "end_turn" or rep.stop_reason == "max_tokens"
print("complète" if complete else "à refaire")`, ligne: 5, correction: R`complete = rep.stop_reason == "end_turn"`, attendu: "à refaire",
      explain: R`« max_tokens » veut dire que la génération a été interrompue : la réponse est incomplète, même si son début est correct.` },
    { type: "sortie", consigne: "Quel message d'erreur, et combien d'appels comptés ?", code: R`import boucle_llm

client = boucle_llm.Client()
try:
    client.messages.create(model="boucle-mini", max_tokens=100,
                           messages=[{"role": "assistant", "content": "Bonjour"}])
except boucle_llm.BadRequestError as e:
    print(e.status_code, client.appels)`, reponse: "400 0",
      explain: R`La conversation doit commencer par un message de l'utilisateur : la requête est refusée avant d'être traitée (erreur 400, inutile de réessayer).` }
  ],
  "llm-19": [
    { type: "ligne", consigne: "Le rang du premier passage pertinent doit compter à partir de 1 dans la MRR. Quelle ligne corriger ?", code: R`classement = ["P-1.1", "P-3.2", "P-3.3"]
pertinents = {"P-3.2"}
rang = next(i for i, x in enumerate(classement) if x in pertinents)
print(round(1 / rang, 2))`, ligne: 4, correction: R`print(round(1 / (rang + 1), 2))`, attendu: "0.5",
      explain: R`enumerate compte à partir de 0 : le deuxième passage a l'indice 1, donc un rang de 2 et une contribution de 1/2 à la MRR.` },
    { type: "sortie", consigne: "Combien de bardeaux de 3 caractères ont en commun « financer » et « financement » ?", code: R`b = lambda t: {t[i:i + 3] for i in range(len(t) - 2)}
print(len(b("financer") & b("financement")))`, reponse: "5",
      explain: R`fin, ina, nan, anc, nce : les n-grammes de caractères rapprochent deux mots que TF-IDF par mots tient pour différents.` }
  ],
  "llm-20": [
    { type: "ligne", consigne: "Une citation doit renvoyer à un passage fourni au modèle. Quelle ligne corriger ?", code: R`import re

contexte = ["P-3.2", "P-3.3"]
reponse = "Le plafond est de 35 % [P-3.2], et de 33 % selon [A-1]."
cites = re.findall(r"\[([\w.-]+)\]", reponse)
hors = [c for c in cites if c in contexte]
print(hors)`, ligne: 6, correction: R`hors = [c for c in cites if c not in contexte]`, attendu: "['A-1']",
      explain: R`Une citation hors contexte signale une affirmation qui ne vient pas des passages fournis : c'est le premier contrôle automatique d'un RAG.` },
    { type: "sortie", consigne: "Quels passages restent dans le contexte, et dans quel ordre ?", code: R`trouves = [("A-1", 0.44), ("P-3.2", 0.43), ("NS-2026-07", 0.30), ("P-6.3", 0.29)]
garde = sorted([t for t in trouves if t[0] != "A-1"], key=lambda t: 0 if t[0].startswith("NS") else 1)[:2]
print([i for i, _ in garde])`, reponse: "['NS-2026-07', 'P-3.2']",
      explain: R`L'annexe remplacée est écartée, la note de service passe en tête (le tri est stable : P-3.2 garde son rang parmi les autres), puis on garde les deux premiers.` }
  ],
  "llm-21": [
    { type: "ligne", consigne: "La boucle d'agent doit s'arrêter dès que le modèle ne demande plus d'outil. Quelle ligne corriger ?", code: R`import boucle_llm

client = boucle_llm.Client()
messages = [{"role": "user", "content": "Bonjour !"}]
for tour in range(1, 4):
    rep = client.messages.create(model="boucle-mini", max_tokens=100, messages=messages)
    messages.append({"role": "assistant", "content": rep.content})
    if rep.stop_reason == "tool_use":
        break
    messages.append({"role": "user", "content": "Continue."})
print(tour, client.appels)`, ligne: 8, correction: R`    if rep.stop_reason != "tool_use":`, attendu: "1 1",
      explain: R`On sort de la boucle quand stop_reason n'est plus « tool_use » : le modèle a fini. Avec la condition inversée, on le relance pour rien, et chaque appel est payé.` },
    { type: "sortie", consigne: "Quel contenu de tool_result renvoyer au modèle ?", code: R`def taux(duree_mois):
    if duree_mois > 84:
        raise ValueError("durée hors grille")
    return "4,9 %"
try:
    contenu, erreur = taux(120), False
except ValueError as e:
    contenu, erreur = f"erreur : {e}", True
print({"type": "tool_result", "tool_use_id": "t1", "content": contenu, "is_error": erreur})`, reponse: "{'type': 'tool_result', 'tool_use_id': 't1', 'content': 'erreur : durée hors grille', 'is_error': True}",
      explain: R`Une erreur d'outil revient au modèle, signalée par is_error, pour qu'il ne présente pas un résultat qui n'existe pas.` }
  ],
  "llm-22": [
    { type: "ligne", consigne: "Ce client doit convertir la liste d'outils MCP au format de l'API du modèle. Quelle ligne corriger ?", code: R`liste = {"tools": [{"name": "taux_du_jour", "description": "Taux du jour.", "inputSchema": {"type": "object"}}]}
outils = [{"name": o["name"], "description": o["description"], "inputSchema": o["inputSchema"]} for o in liste["tools"]]
print(sorted(outils[0]))`, ligne: 2, correction: R`outils = [{"name": o["name"], "description": o["description"], "input_schema": o["inputSchema"]} for o in liste["tools"]]`, attendu: "['description', 'input_schema', 'name']",
      explain: R`Le protocole MCP écrit inputSchema (camelCase, JSON-RPC) ; l'API Messages attend input_schema. C'est le client qui traduit.` },
    { type: "sortie", consigne: "Quel champ de la réponse JSON-RPC lire ?", code: R`reponse = {"jsonrpc": "2.0", "id": 2, "result": {"content": [{"type": "text", "text": "4,2 %"}], "isError": False}}
print(reponse["result"]["content"][0]["text"], reponse["result"]["isError"])`, reponse: "4,2 % False",
      explain: R`Le résultat de tools/call contient une liste de contenus (ici un texte) et isError, qui dit si l'outil a échoué.` }
  ],
  "llm-23": [
    { type: "ligne", consigne: "Ce garde-fou doit bloquer tout destinataire hors du domaine de l'entreprise. Quelle ligne corriger ?", code: R`AUTORISES = {"credit-boucle.example"}
def permis(destinataire):
    return "credit-boucle.example" in destinataire
print(permis("chef@credit-boucle.example.attaquant.net"))`, ligne: 3, correction: R`    return destinataire.rsplit("@", 1)[-1] in AUTORISES`, attendu: "False",
      explain: R`Chercher une sous-chaîne laisse passer credit-boucle.example.attaquant.net. On compare le domaine exact, après le dernier @, à une liste blanche.` },
    { type: "sortie", consigne: "Que reste-t-il après masquage ?", code: R`import re
t = "Écrire à a.ba@exemple.fr avant vendredi."
print(re.sub(r"[\w.+-]+@[\w-]+\.[\w.]+\w", "[COURRIEL]", t))`, reponse: "Écrire à [COURRIEL] avant vendredi.",
      explain: R`L'adresse est remplacée avant l'envoi au modèle et l'écriture dans les journaux : on ne transmet que ce qui sert à la tâche.` }
  ],
  "llm-24": [
    { type: "ligne", consigne: "Le kappa doit retirer l'accord attendu par hasard. Quelle ligne corriger ?", code: R`import numpy as np

a = np.array([1, 1, 1, 1, 0])
b = np.array([1, 1, 1, 1, 1])
po = np.mean(a == b)
pe = 0.5
print(round((po - pe) / (1 - pe), 2))`, ligne: 6, correction: R`pe = np.mean(a) * np.mean(b) + (1 - np.mean(a)) * (1 - np.mean(b))`, attendu: "0.0",
      explain: R`L'accord attendu par hasard dépend des proportions de chaque annotateur : un juge qui dit toujours 1 face à 80 % de 1 obtient 80 % d'accord… et un kappa nul.` },
    { type: "sortie", consigne: "Quel écart-type pour une exactitude de 0,8 mesurée sur 100 cas ?", code: R`p, n = 0.8, 100
print(round((p * (1 - p) / n) ** 0.5, 3))`, reponse: "0.04",
      explain: R`√(0,8 × 0,2 / 100) = 0,04 : deux versions à 0,78 et 0,82 ne se distinguent pas sur 100 cas.` }
  ],
  "llm-25": [
    { type: "ligne", consigne: "Deux questions identiques à la casse près doivent partager la même entrée de cache. Quelle ligne corriger ?", code: R`import hashlib

def cle(question):
    return hashlib.sha256(question.strip().encode()).hexdigest()

print(cle("Quel est le taux ?") == cle("quel est le taux ?  "))`, ligne: 4, correction: R`    return hashlib.sha256(question.strip().lower().encode()).hexdigest()`, attendu: "True",
      explain: R`La clé doit normaliser ce qui ne change pas la réponse (espaces, casse), et inclure tout ce qui la change (consigne, modèle, version des documents).` },
    { type: "sortie", consigne: "Combien coûte cet appel ?", code: R`entree, sortie = 4000, 600                 # jetons
prix_entree, prix_sortie = 1.0, 5.0         # dollars par million de jetons (valeurs d'exemple)
print(round((entree * prix_entree + sortie * prix_sortie) / 1e6, 4))`, reponse: "0.007",
      explain: R`4 000 × 1 + 600 × 5 = 7 000 millionièmes de dollar : la sortie coûte souvent plus cher au jeton, mais le contexte d'entrée d'un RAG pèse lourd.` }
  ],
  "llm-26": [
    { type: "ligne", consigne: "Le refus doit suivre la matrice de coûts du jalon J1 (accorder un mauvais payeur coûte 5, refuser un bon client coûte 1). Quelle ligne corriger ?", code: R`p_defaut = 0.30
seuil = 0.5
print("refus" if p_defaut > seuil else "accord")`, ligne: 2, correction: R`seuil = 1 / (1 + 5)`, attendu: "refus",
      explain: R`On refuse dès que le coût attendu d'un accord (5 p) dépasse celui d'un refus (1 − p), soit p > 1/6 ≈ 0,17. Le seuil de 0,5 ignore les coûts.` },
    { type: "sortie", consigne: "Les contributions recomposent-elles le logit ?", code: R`import numpy as np

w, b = np.array([0.8, -0.5]), 0.1
z, m = np.array([1.0, 2.0]), np.array([0.5, 1.0])
phi = w * (z - m)
print(np.round(phi, 2).tolist(), round(b + w @ m + phi.sum(), 2), round(b + w @ z, 2))`, reponse: "[0.4, -0.5] -0.1 -0.1",
      explain: R`Base (b + w · m = 0,1 + 0,4 − 0,5 = 0) plus contributions (0,4 − 0,5 = −0,1) = −0,1, le logit du dossier : la décomposition est exacte pour un modèle linéaire.` }
  ]
};
