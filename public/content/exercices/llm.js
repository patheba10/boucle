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
  ]
};
