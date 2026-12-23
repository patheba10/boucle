/* Schémas des leçons, suite : machine learning, deep learning, LLM et MLOps. Voir ../schemas.js.
   Les nombres affichés sont calculés ici, avec les mêmes entrées que la leçon. */
import { boite, dessin, fil, fleche, txt } from "../../assets/js/lib/schema.js";

const C = { c: "s-c" }, M = { c: "s-m s-p1" }, F = { c: "s-f" };
const G = (c = "") => ({ a: "start", c }), D = (c = "") => ({ a: "end", c });
const fr = (x, n = 2) => x.toFixed(n).replace(".", ",").replace("-", "−");
const rond = (x, y, r, s, c = "s-comp", t = "s-c s-p1") => `<circle cx="${x}" cy="${y}" r="${r}" class="${c}"/>` + txt(x, y + 4, s, { c: t });

/* Leçon dl-31 : première requête, quatre clés, quatre valeurs. */
const attention = (() => { const q = [0.1, 0, 2.9, 0.2], s = q.map((x) => (x * 3) / 2), e = s.map(Math.exp), t = e.reduce((a, b) => a + b), p = e.map((x) => x / t); return { p, sortie: p.reduce((a, x, i) => a + x * (i + 1) * 10, 0) }; })();
/* Leçon dl-01 : premier logement. */
const neurone = (() => { const x = [1.2, 0.5], w = [0.8, -0.5], b = -0.1; return { x, w, b, z: x[0] * w[0] + x[1] * w[1] + b }; })();

export const IA = {
  "validation-croisee": {
    legende: "Chaque dossier sert une fois à tester et quatre fois à entraîner. Le score annoncé est la moyenne des cinq.",
    description: "Les données sont découpées en cinq plis. Cinq tours : au premier, le pli 1 sert de validation et les plis 2 à 5 à l'entraînement ; au deuxième, c'est le pli 2 qui valide, et ainsi de suite jusqu'au pli 5. Chaque tour donne un score ; on en prend la moyenne.",
    svg: dessin(200, [1, 2, 3, 4, 5].map((k) => txt(89 + (k - 1) * 46, 16, "pli " + k, M)).join("") + [0, 1, 2, 3, 4].map((t) => txt(4, 40 + t * 28, "tour " + (t + 1), G("s-m s-p1")) + [0, 1, 2, 3, 4].map((k) => boite(68 + k * 46, 24 + t * 28, 42, 23, k === t ? "test" : "", { c: k === t ? "s-actif" : "", t: "s-a s-p1", r: 3 })).join("") + txt(354, 40 + t * 28, "score " + (t + 1), D("s-p1"))).join("") +
      boite(68, 176, 16, 14, "", { r: 2 }) + txt(90, 187, "entraînement", G("s-m s-p1")) + txt(354, 187, "→ moyenne", D("s-f s-p1")))
  },
  "neurone": {
    legende: `z = 0,8 × 1,2 − 0,5 × 0,5 − 0,1 = ${fr(neurone.z)}. z est positif\u00a0: le perceptron répond 1.`,
    description: "Deux entrées, la surface, 1,2, et la distance au centre, 0,5. Elles sont multipliées par leurs poids, 0,8 et moins 0,5, puis additionnées avec le biais, moins 0,1. La somme z vaut 0,61. L'activation, une marche, la transforme en 1.",
    svg: dessin(176, rond(62, 42, 20, fr(1.2, 1)) + rond(62, 108, 20, fr(0.5, 1)) + txt(62, 14, "surface", M) + txt(62, 144, "distance", M) + fleche("M83 46 L166 70", "s-a") + txt(122, 46, "× 0,8", { c: "s-c s-a s-p1" }) + fleche("M83 104 L166 84", "s-a") + txt(122, 114, "× −0,5", { c: "s-c s-a s-p1" }) +
      rond(192, 77, 25, "Σ", "s-comp", "s-f") + fleche("M192 138 L192 104") + txt(192, 154, "biais −0,1", { c: "s-c s-p1" }) + fleche("M218 77 L254 77") + txt(236, 68, "z", { c: "s-c s-p1" }) + txt(236, 95, fr(neurone.z), { c: "s-c s-p1" }) + boite(256, 54, 48, 46, "", { c: "s-actif" }) + fil("263,90 280,90 280,64 297,64", "s-a s-g") + txt(280, 118, "activation", M) + fleche("M306 77 L332 77") + txt(344, 82, "1", { c: "s-c s-f" }))
  },
  "retropropagation": {
    legende: "À l'aller, on calcule la prédiction et la perte. Au retour, l'erreur traverse les couches et donne à chaque poids son gradient.",
    description: "Trois étapes de gauche à droite : l'entrée X, la couche 1 avec ses poids W1, la couche 2 avec ses poids W2, puis la perte L. La passe avant va de X vers la perte. La passe arrière revient de la perte vers la couche 2, qui en tire dW2, puis vers la couche 1, qui en tire dW1. Chaque poids est ensuite corrigé : W moins le taux d'apprentissage fois dW.",
    svg: dessin(200, txt(4, 18, "passe avant →", G("s-m s-p1")) + txt(16, 72, "X", F) + fleche("M28 67 L54 67") + boite(56, 44, 82, 46, "") + txt(97, 64, "couche 1", F) + txt(97, 81, "W₁", C) + fleche("M140 58 L176 58") + txt(158, 48, "A₁", { c: "s-c s-p1" }) + boite(178, 44, 82, 46, "") + txt(219, 64, "couche 2", F) + txt(219, 81, "W₂", C) + fleche("M262 58 L298 58") + txt(280, 48, "P", { c: "s-c s-p1" }) + boite(300, 44, 54, 46, "perte", { c: "s-actif" }) +
      fleche("M298 78 L262 78", "s-a") + fleche("M176 78 L140 78", "s-a") + fleche("M97 92 L97 122", "s-a") + fleche("M219 92 L219 122", "s-a") + txt(97, 138, "dW₁", { c: "s-c s-a" }) + txt(219, 138, "dW₂", { c: "s-c s-a" }) + txt(354, 116, "← passe arrière", D("s-a s-p1")) + txt(180, 178, "W ← W − taux × dW", { c: "s-c s-f" }))
  },
  "convolution": {
    legende: "Le même filtre de 9 poids glisse partout. Sans remplissage, une image de 8 × 8 donne une carte de 6 × 6.",
    description: "À gauche, une image de 8 pixels sur 8, avec une fenêtre de 3 sur 3 en haut à gauche. Un filtre de 3 sur 3 est multiplié par cette fenêtre, et la somme donne une seule valeur de la carte de sortie, à droite, de 6 sur 6. La fenêtre se décale ensuite d'un pixel.",
    svg: (() => { const grille = (x, y, n, p, on) => Array.from({ length: n * n }, (_, i) => { const l = Math.floor(i / n), k = i % n; return `<rect x="${x + k * p}" y="${y + l * p}" width="${p}" height="${p}" class="s-b ${on(l, k) ? "s-actif" : ""}"/>`; }).join("");
      return dessin(182, txt(76, 16, "image 8 × 8", F) + grille(12, 26, 8, 16, (l, k) => l < 3 && k < 3) + txt(182, 16, "filtre", F) + grille(158, 26, 3, 16, () => false) + txt(182, 92, "3 × 3", M) + txt(182, 108, "9 poids", M) + fleche("M62 50 L154 50", "s-a") + fleche("M208 50 L242 36", "s-a") + txt(300, 16, "carte 6 × 6", F) + grille(246, 26, 6, 18, (l, k) => !l && !k) + fleche("M62 88 L98 88") + txt(76, 172, "la fenêtre glisse", M) + txt(300, 152, "une valeur", M) + txt(300, 167, "par position", M)); })()
  },
  "attention": {
    legende: `La requête ressemble à la troisième clé : elle reçoit ${fr(attention.p[2])} du poids, et la sortie est presque 30.`,
    description: "Une requête est comparée à quatre clés, une par position. Le softmax transforme les ressemblances en poids : " + attention.p.map((x) => fr(x)).join(", ") + ". Les valeurs rangées sous les clés sont 10, 20, 30 et 40. La sortie est leur moyenne pondérée, " + fr(attention.sortie, 1) + ".",
    svg: dessin(224, boite(118, 8, 124, 30, "requête q", { c: "s-actif", t: "s-f" }) + [0, 1, 2, 3].map((i) => { const x = 58 + i * 84, fort = i === 2; return `<path d="M180 40 L${x} 72" class="s-l${fort ? " s-a s-g" : ""}"/>` + boite(x - 32, 72, 64, 28, "clé " + (i + 1), { t: "s-p1" }) + txt(x, 122, fr(attention.p[i]), { c: fort ? "s-c s-a s-f" : "s-c s-m" }) + boite(x - 32, 132, 64, 28, (i + 1) * 10, { t: "s-c s-f", c: fort ? "s-actif" : "" }) + `<path d="M${x} 162 L180 192" class="s-l${fort ? " s-a s-g" : ""}"/>`; }).join("") +
      txt(4, 122, "×", G("s-m s-p1")) + txt(150, 212, "sortie = " + fr(attention.sortie, 1), { c: "s-c s-f" }) + txt(354, 60, "ressemblance", D("s-m s-p1")) + txt(354, 212, "moyenne pondérée", D("s-m s-p1")))
  },
  "rag": {
    legende: "Le modèle ne voit que les passages trouvés. Si la recherche rate le bon, il ne peut que s'abstenir, ou inventer.",
    description: "Avant : les documents sont découpés en morceaux et rangés dans un index. À chaque question : la recherche compare la question à l'index et renvoie les k meilleurs passages ; ils sont ajoutés à la question dans le prompt ; le LLM répond en citant la section utilisée ; le code vérifie enfin que la citation existe.",
    svg: dessin(238, txt(4, 16, "une fois : indexation", G("s-m s-p1")) + boite(6, 24, 96, 34, "documents") + fleche("M104 41 L130 41") + boite(132, 24, 96, 34, "morceaux") + fleche("M230 41 L256 41") + boite(258, 24, 96, 34, "index", { c: "s-actif" }) + fil("4,76 356,76", "s-fin") + txt(4, 94, "à chaque question", G("s-m s-p1")) +
      boite(6, 104, 96, 34, "question") + fleche("M104 121 L256 121") + boite(258, 104, 96, 34, "recherche") + fleche("M306 60 L306 102", "s-a") + fleche("M306 140 L306 158", "s-a") + txt(298, 153, "k passages", D("s-a s-p1")) + boite(258, 160, 96, 34, "prompt") + fleche("M54 140 C54 176 160 166 256 172") + fleche("M306 196 L306 214 L238 214") + boite(152, 200, 84, 32, "LLM", { t: "s-f" }) + fleche("M150 216 L112 216") + boite(6, 200, 104, 32, "réponse + source", { t: "s-p1" }))
  },
  "cycle-mlops": {
    legende: "Le déploiement n'est pas la fin : ce que la surveillance observe relance l'entraînement, par la même chaîne de contrôles.",
    description: "Une boucle de six étapes. Données versionnées ; entraînement et suivi des essais ; registre de modèles ; tests et porte de qualité ; service, en production ; surveillance de la latence, de la dérive et des coûts. La surveillance ramène aux données, pour réentraîner ou recalibrer.",
    svg: dessin(196, [["données", "versionnées", 8, 14], ["entraînement", "essais suivis", 130, 14], ["registre", "versions, alias", 252, 14], ["contrôles", "tests, porte", 252, 128], ["service", "API, conteneur", 130, 128], ["surveillance", "dérive, latence", 8, 128]].map(([t, s, x, y], i) => boite(x, y, 100, 50, "", { c: i === 5 ? "s-actif" : "" }) + txt(x + 50, y + 22, t, F) + txt(x + 50, y + 39, s, M)).join("") +
      fleche("M110 39 L128 39") + fleche("M232 39 L250 39") + fleche("M302 66 L302 126") + fleche("M250 153 L232 153") + fleche("M128 153 L110 153") + fleche("M58 126 L58 66", "s-a") + txt(68, 100, "alerte : réentraîner ou recalibrer", G("s-a s-p1")))
  }
};
