/* Schémas des leçons : ~~~schema <id> ~~~ dans la théorie (voir assets/js/lib/schema.js).
   legende : ce qu'il faut retenir ; description : le schéma en mots, pour les lecteurs d'écran.
   Les graphes Git sont produits par le simulateur, à partir de vraies commandes. */
import { boite, condV, dessin, diodeV, fil, fleche, masse, nmos, npn, point, resH, resV, source, txt } from "../assets/js/lib/schema.js";
import { runScript, snapshot } from "../assets/js/lib/gitsim.js";
import { graphSVG } from "../assets/js/lib/gitterm.js";
import { INFRA } from "./schemas/infra.js";
import { IA } from "./schemas/ia.js";

const C = { c: "s-c" }, M = { c: "s-m" }, F = { c: "s-f" }, A = { c: "s-a" }, X = { c: "s-x" }; // texte : code, discret, fort, accent, erreur

const graphe = (titre, commandes) => `<p class="sch-titre">${titre}</p>` + graphSVG(snapshot(runScript(commandes, []).sim));
const commit = (f, m) => [`echo "${m}" > ${f}`, "git add .", `git commit -m "${m}"`];

export const SCHEMAS = {
  ...INFRA,  // réseaux, conteneurs, Kubernetes, CI/CD, cloud
  ...IA,     // machine learning, deep learning, LLM, MLOps
  /* ---------- Mémoire ---------- */
  "liste-indices": {
    legende: "Les indices partent de 0 depuis le début, et de −1 depuis la fin.",
    description: "La liste notes contient 12, 15, 9 et 18. Leurs indices sont 0, 1, 2, 3 en partant du début, et −4, −3, −2, −1 en partant de la fin.",
    svg: dessin(112, [12, 15, 9, 18].map((v, i) => txt(100 + i * 68, 24, i, A) + boite(68 + i * 68, 34, 64, 38, v, { t: "s-c s-f" }) + txt(100 + i * 68, 92, "−" + (4 - i), M)).join("") + txt(56, 58, "notes", { a: "end", c: "s-c" }))
  },
  "memoire-tableau": {
    legende: "Cinq int de 4 octets, côte à côte : notes[i] est à l'adresse de départ + 4 × i. notes[5] tombe après la fin.",
    description: "Cinq cases contiguës contiennent 12, 15, 9, 18 et 11, d'indices 0 à 4, aux adresses 0x1000, 0x1004, 0x1008, 0x100C et 0x1010 (adresses d'exemple). Une sixième case en pointillés, à l'adresse 0x1014, n'appartient pas au tableau : c'est là que lirait notes[5].",
    svg: dessin(118, [12, 15, 9, 18, 11, "?"].map((v, i) => txt(38 + i * 57, 22, "[" + i + "]", i < 5 ? A : X) + boite(12 + i * 57, 32, 53, 40, v, { t: i < 5 ? "s-c s-f" : "s-c s-x", c: i < 5 ? "" : "s-vide" }) +
      txt(38 + i * 57, 92, "0x10" + (i * 4).toString(16).toUpperCase().padStart(2, "0"), { c: "s-c s-m s-p1" })).join("") + txt(238, 112, "hors du tableau : comportement indéfini", { c: "s-x s-p1" }))
  },
  "memoire-pointeur": {
    legende: "p contient l'adresse de x. doubler reçoit une copie de cette adresse : *p désigne donc le même x.",
    description: "Dans main, la variable x vaut 21 et se trouve à l'adresse 0x7010. La variable p, dans main, contient 0x7010 : une flèche va de p vers x. Dans doubler, le paramètre p est une autre variable, qui contient la même adresse et pointe donc aussi vers x.",
    svg: dessin(188, boite(10, 26, 200, 150, "", { c: "s-cadre" }) + txt(22, 18, "main", { a: "start", c: "s-c s-m" }) + txt(106, 36, "x", { a: "start", c: "s-c s-f" }) + boite(102, 42, 90, 36, 21, { t: "s-c s-f" }) + txt(147, 94, "adresse 0x7010", { c: "s-m s-p1" }) +
      txt(106, 116, "p", { a: "start", c: "s-c s-f" }) + boite(102, 122, 90, 36, "0x7010", { t: "s-c s-a" }) + fleche("M102 140 C46 136 46 66 102 60", "s-a") +
      boite(232, 26, 118, 150, "", { c: "s-cadre" }) + txt(244, 18, "doubler", { a: "start", c: "s-c s-m" }) + txt(266, 90, "p", { a: "start", c: "s-c s-f" }) + boite(262, 96, 78, 36, "0x7010", { t: "s-c s-a" }) + fleche("M320 96 C316 58 260 60 194 60", "s-a") + txt(290, 156, "*p = *p * 2", { c: "s-c s-p1" }))
  },
  "pile-recursion": {
    legende: "Chaque appel attend le résultat du suivant. Le cas de base répond, puis la pile se vide de haut en bas.",
    description: "Cinq appels empilés : factorielle(5) en bas, puis factorielle(4), (3), (2) et factorielle(1) en haut. factorielle(1) renvoie 1 ; factorielle(2) renvoie 2 fois 1, soit 2 ; factorielle(3) renvoie 6 ; factorielle(4) renvoie 24 ; factorielle(5) renvoie 120.",
    svg: dessin(224, [[1, "cas de base", 1], [2, "2 × 1", 2], [3, "3 × 2", 6], [4, "4 × 6", 24], [5, "5 × 24", 120]].map(([n, calc, r], i) =>
      boite(20, 12 + i * 38, 150, 32, "factorielle(" + n + ")", { t: "s-c", c: i ? "" : "s-actif" }) + txt(190, 33 + i * 38, calc, { a: "start", c: "s-m" }) + txt(330, 33 + i * 38, "→ " + r, { a: "end", c: "s-c s-f" })).join("") + txt(95, 214, "premier appel : bas de la pile", { c: "s-m s-p1" }))
  },
  "chaine-c": {
    legende: "Une chaîne est un tableau de char terminé par un octet nul. p + 1 avance d'un élément : ici un octet.",
    description: "La chaîne OK occupe trois octets contigus : la lettre O, code 0x4F, la lettre K, code 0x4B, puis l'octet nul, 0x00, qui marque la fin. Le pointeur p désigne le premier octet, p + 1 le deuxième, p + 2 l'octet nul, où la boucle s'arrête.",
    svg: dessin(136, [["'O'", "0x4F", "p"], ["'K'", "0x4B", "p + 1"], ["'\\0'", "0x00", "p + 2"]].map(([c, h, p], i) => txt(80 + i * 100, 18, p, { c: "s-c s-a" }) + fleche(`M${80 + i * 100} 24 L${80 + i * 100} 44`, "s-a") +
      boite(34 + i * 100, 46, 92, 40, c, { t: "s-c s-f", c: i === 2 ? "s-actif" : "" }) + txt(80 + i * 100, 104, h, { c: "s-c s-m" })).join("") + txt(280, 126, "fin de la chaîne", { c: "s-m s-p1" }))
  },
  "registres-gpio": {
    legende: "GPIOA est un pointeur vers l'adresse de base. Chaque champ de la structure tombe sur un registre, 4 octets plus loin.",
    description: "Le pointeur GPIOA vaut 0x40020000. À partir de cette adresse se suivent les registres MODER au décalage 0x00, OTYPER 0x04, OSPEEDR 0x08, PUPDR 0x0C, IDR 0x10, ODR 0x14 et BSRR 0x18. ODR est donc à l'adresse 0x40020014.",
    svg: dessin(224, txt(8, 18, "GPIOA", { a: "start", c: "s-c s-f" }) + txt(8, 34, "0x40020000", { a: "start", c: "s-c s-a" }) + fleche("M98 24 L128 24", "s-a") +
      [["MODER", "00", "mode des broches"], ["OTYPER", "04", ""], ["OSPEEDR", "08", ""], ["PUPDR", "0C", ""], ["IDR", "10", "lire les entrées"], ["ODR", "14", "0x40020014"], ["BSRR", "18", "mettre à 1 ou à 0"]].map(([n, d, s], i) =>
        boite(130, 10 + i * 30, 86, 28, n, { t: "s-c", r: 2, c: n === "ODR" ? "s-actif" : "" }) + txt(124, 29 + i * 30, i ? "+0x" + d : "", { a: "end", c: "s-c s-m s-p1" }) + txt(224, 29 + i * 30, s, { a: "start", c: n === "ODR" ? "s-c s-a s-p1" : "s-m s-p1" })).join(""))
  },
  "liste-chainee": {
    legende: "Inverser en place : chaque nœud est tourné vers le précédent. On garde le suivant avant de couper le lien.",
    description: "En haut, la liste de départ : tete désigne le nœud 1, qui pointe vers 2, qui pointe vers 3, qui pointe vers None. En bas, l'inversion en cours : le nœud 1 pointe vers None et précède ; le nœud 2, courant, va pointer vers 1 ; le nœud 3, suivant, est gardé dans une variable pour ne pas être perdu.",
    svg: dessin(196, txt(8, 46, "tete", { a: "start", c: "s-c s-a" }) + fleche("M44 42 L62 42", "s-a") + [1, 2, 3].map((v, i) => boite(64 + i * 86, 26, 32, 32, v, { t: "s-c s-f" }) + boite(96 + i * 86, 26, 16, 32, "•") + fleche(`M${104 + i * 86} 42 L${148 + i * 86} 42`)).join("") + txt(325, 46, "None", { a: "start", c: "s-c s-m" }) +
      fil("8,82 352,82", "s-fin") + txt(8, 104, "pendant l'inversion", { a: "start", c: "s-m s-p1" }) +
      txt(8, 146, "None", { a: "start", c: "s-c s-m" }) + fleche("M72 142 L44 142") + [1, 2, 3].map((v, i) => boite(74 + i * 100, 126, 40, 32, v, { t: "s-c s-f", c: i === 1 ? "s-actif" : "" })).join("") + fleche("M172 142 L116 142", "s-a") +
      txt(94, 178, "precedent", { c: "s-c s-p1" }) + txt(194, 178, "courant", { c: "s-c s-a s-p1" }) + txt(294, 178, "suivant", { c: "s-c s-p1" }))
  },

  /* ---------- Git ---------- */
  "git-zones": {
    legende: "Un fichier passe de la copie de travail à l'index, puis à l'historique. git restore fait le chemin inverse, sans toucher aux commits.",
    description: "Trois zones de gauche à droite. La copie de travail, tes fichiers ; l'index, la prochaine photo ; le dépôt, l'historique des commits. git add va de la copie de travail à l'index, git commit de l'index au dépôt. Dans l'autre sens, git restore --staged remet l'index dans l'état du dernier commit, et git restore remet un fichier de la copie de travail dans l'état de l'index.",
    svg: dessin(196, [["Copie de", "travail", "tes fichiers"], ["Index", "", "prochaine photo"], ["Dépôt", "", "les commits"]].map(([t, t2, s], i) => boite(6 + i * 122, 62, 104, 66, "", { c: i === 2 ? "s-actif" : "" }) + txt(58 + i * 122, t2 ? 84 : 92, t, F) + (t2 ? txt(58 + i * 122, 100, t2, F) : "") + txt(58 + i * 122, 118, s, { c: "s-m s-p1" })).join("") +
      fleche("M58 60 C70 26 168 26 178 58", "s-a") + txt(119, 22, "git add", { c: "s-c s-a" }) + fleche("M184 60 C196 26 290 26 300 58", "s-a") + txt(242, 22, "git commit", { c: "s-c s-a" }) +
      fleche("M174 130 C162 162 70 162 58 132") + txt(114, 176, "git restore", { c: "s-c s-p1" }) + fleche("M302 130 C290 162 198 162 186 132") + txt(256, 176, "git restore --staged", { c: "s-c s-p1" }))
  },
  "git-branches": {
    sombre: true, legende: "Une branche est une étiquette. HEAD désigne la branche courante : c'est elle qui avance au prochain commit.",
    description: "Trois commits qui se suivent. L'étiquette main est restée sur le premier ; feature/contact, la branche courante, est sur le troisième.",
    svg: () => graphe("après deux commits sur feature/contact", ["git init", ...commit("index.html", "accueil"), "git switch -c feature/contact", ...commit("contact.html", "contact"), ...commit("style.css", "style")])
  },
  "git-fusion": {
    sombre: true, legende: "Fast-forward : l'étiquette avance. Trois voies : un commit de fusion à deux parents.",
    description: "Premier graphe, fast-forward : deux commits en ligne, main et design sur le même commit. Second graphe, fusion à trois voies : depuis le commit de départ, un commit sur main et un commit sur design, réunis par un commit de fusion sur lequel se trouve main.",
    svg: () => graphe("fast-forward : main n'avait pas bougé", ["git init", ...commit("a", "a"), "git switch -c design", ...commit("b", "b"), "git switch main", "git merge design"]) +
      graphe("trois voies : les deux branches ont avancé", ["git init", ...commit("a", "a"), "git switch -c design", ...commit("b", "b"), "git switch main", ...commit("c", "c"), "git merge design"])
  },
  "git-rebase": {
    sombre: true, legende: "Le commit de feature est rejoué après main : même contenu, mais un nouvel identifiant.",
    description: "Avant : depuis le commit de départ, main a un commit et feature en a un autre. Après git rebase main : les commits sont en ligne, celui de feature vient après celui de main, avec un identifiant différent.",
    svg: () => { const s = ["git init", ...commit("a", "a"), "git switch -c feature", ...commit("f", "f"), "git switch main", ...commit("m", "m")]; return graphe("avant", s) + graphe("après git switch feature, puis git rebase main", [...s, "git switch feature", "git rebase main"]); }
  },
  "git-distant": {
    legende: "origin/main est ta dernière image du dépôt distant. fetch la met à jour ; pull fusionne en plus dans ta branche.",
    description: "En haut, le dépôt distant origin, sur GitHub, avec sa branche main. En bas, ton dépôt local avec deux références : origin/main, la dernière position connue, et main, ta branche. git push envoie main vers le dépôt distant. git fetch met à jour origin/main. git merge intègre origin/main dans main. git pull enchaîne fetch et merge.",
    svg: dessin(232, boite(70, 12, 220, 52, "", { c: "s-actif" }) + txt(180, 32, "origin (GitHub)", F) + txt(180, 52, "main", C) + boite(8, 132, 344, 92, "", { c: "s-cadre" }) + txt(20, 216, "ton dépôt local", { a: "start", c: "s-m s-p1" }) +
      boite(28, 148, 116, 40, "origin/main", { t: "s-c" }) + boite(216, 148, 116, 40, "main", { t: "s-c s-f" }) + fleche("M96 66 L86 146", "") + txt(80, 104, "git fetch", { a: "end", c: "s-c" }) + fleche("M274 146 L264 66", "s-a") + txt(280, 104, "git push", { a: "start", c: "s-c s-a" }) +
      fleche("M146 168 L214 168") + txt(180, 160, "merge", { c: "s-c s-p1" }) + txt(340, 216, "git pull = fetch + merge", { a: "end", c: "s-c s-p1" }))
  },

  /* ---------- Circuits ---------- */
  "circuit-ohm": {
    legende: "I = U / R = 5 V / 1 kΩ = 5 mA. Le courant est le même partout dans la boucle.",
    description: "Une source de 5 volts alimente une résistance de 1 kilohm. Le courant sort du pôle plus, traverse la résistance de haut en bas et revient au pôle moins : 5 milliampères. La tension aux bornes de la résistance est de 5 volts.",
    svg: dessin(170, source(90, 85, "5 V") + fil("90,51 90,24 260,24 260,55") + resV(260, 85, "R = 1 kΩ") + fil("260,115 260,146 90,146 90,119") + fleche("M140 24 L190 24", "s-a") + txt(165, 14, "I = 5 mA", A) + fleche("M236 112 L236 58") + txt(228, 90, "U = 5 V", { a: "end" }))
  },
  "serie-parallele": {
    legende: "En série, un seul chemin : les résistances s'ajoutent. En parallèle, deux chemins : le total est plus petit que la plus petite.",
    description: "À gauche, 1 kilohm et 2,2 kilohms en série, l'une après l'autre : 3,2 kilohms. À droite, les mêmes en parallèle, sur deux branches entre les mêmes points : 687,5 ohms.",
    svg: dessin(214, txt(80, 18, "Série", F) + point(60, 32) + resV(60, 62, "1 kΩ") + resV(60, 122, "2,2 kΩ") + point(60, 152) + txt(80, 190, "R = 3 200 Ω", { c: "s-c s-a" }) + txt(80, 206, "même courant", { c: "s-m s-p1" }) + fil("166,30 166,200", "s-fin") +
      txt(262, 18, "Parallèle", F) + point(252, 40) + fil("252,40 252,52") + fil("216,62 216,52 288,52 288,62") + resV(216, 92, "1 kΩ", { cote: "g" }) + resV(288, 92, "2,2 kΩ") + fil("216,122 216,132 288,132 288,122") + fil("252,132 252,152") + point(252, 152) + txt(262, 190, "R = 687,5 Ω", { c: "s-c s-a" }) + txt(262, 206, "même tension", { c: "s-m s-p1" }))
  },
  "kirchhoff-noeud": {
    legende: "Au nœud, ce qui entre ressort : 2,5 mA. Sur la maille, 5 V − 2,5 V − 2,5 V = 0.",
    description: "Une source de 5 volts est reliée au nœud V par une résistance de 1 kilohm ; une seconde résistance de 1 kilohm relie le nœud à la masse. Le nœud est à 2,5 volts : 2,5 milliampères y entrent par la première résistance et 2,5 milliampères en sortent par la seconde.",
    svg: dessin(178, source(70, 90, "5 V") + fil("70,56 70,34 110,34") + resH(140, 34, "1 kΩ", { dessous: true }) + fil("170,34 230,34 230,58") + point(230, 34) + txt(230, 20, "V = 2,5 V", F) + resV(230, 88, "1 kΩ", { cote: "g" }) + fil("230,118 230,144 70,144 70,124") + masse(150, 144) +
      fleche("M176 34 L212 34", "s-a") + txt(172, 20, "2,5 mA", { a: "end", c: "s-a s-p1" }) + fleche("M250 62 L250 112", "s-a") + txt(260, 92, "2,5 mA", { a: "start", c: "s-a s-p1" }))
  },
  "diviseur-tension": {
    legende: "Vout = 4,2 × 100 / (100 + 100) = 2,1 V : assez bas pour un ADC de 3,3 V.",
    description: "Une batterie de 4,2 volts alimente deux résistances de 100 kilohms en série, R1 en haut et R2 vers la masse. Le point milieu, à 2,1 volts, va à l'entrée ADC du microcontrôleur.",
    svg: dessin(192, txt(110, 16, "Vin = 4,2 V", F) + fil("110,22 110,32") + resV(110, 62, "R1 = 100 kΩ", { cote: "g" }) + point(110, 92) + resV(110, 122, "R2 = 100 kΩ", { cote: "g" }) + masse(110, 152) + fleche("M110 92 L236 92", "s-a") + txt(174, 82, "Vout = 2,1 V", A) + boite(238, 66, 112, 52, "", { c: "s-actif" }) + txt(294, 88, "ADC", F) + txt(294, 106, "microcontrôleur", { c: "s-m s-p1" }))
  },
  "circuit-rc": {
    legende: "La tension du condensateur monte vite, puis de plus en plus lentement : 63 % à 1τ, 95 % à 3τ, plus de 99 % à 5τ.",
    description: "En haut, une source V charge un condensateur C à travers une résistance R ; la tension v est prise aux bornes du condensateur. En bas, la courbe de v en fonction du temps : elle part de zéro, atteint 63 % de V après une constante de temps, 86 % après deux, 95 % après trois, et se rapproche de V sans la dépasser.",
    svg: (() => { const X = (t) => 44 + t * 58, Y = (v) => 296 - v * 116; let d = ""; for (let t = 0; t <= 5.2; t += 0.1) d += (d ? " " : "") + X(t).toFixed(1) + "," + Y(1 - Math.exp(-t)).toFixed(1);
      return dessin(324, source(80, 76, "V") + fil("80,42 80,28 130,28") + resH(160, 28, "R", { dessous: true }) + fil("190,28 250,28 250,46") + condV(250, 76, "C") + fil("250,106 250,122 80,122 80,110") + masse(160, 122) + point(250, 28) + txt(262, 32, "v(t)", { a: "start", c: "s-c s-a" }) +
        fleche("M44 296 L352 296") + fleche("M44 296 L44 164") + fil(`44,${Y(1)} 346,${Y(1)}`, "s-fin") + txt(38, Y(1) + 4, "V", { a: "end" }) + `<polyline points="${d}" class="s-l s-a s-g"/>` +
        [[1, "63 %"], [2, "86 %"], [3, "95 %"], [5, "99 %"]].map(([t, p]) => { const y = Y(1 - Math.exp(-t)); return fil(`${X(t)},296 ${X(t)},${y.toFixed(1)}`, "s-fin") + `<circle cx="${X(t)}" cy="${y.toFixed(1)}" r="3.5" class="s-p s-a"/>` + txt(t === 5 ? X(t) - 4 : X(t) + 4, y + 18, p, { a: t === 5 ? "end" : "start", c: "s-p1" }) + txt(X(t), 314, t + "τ", { c: "s-m s-p1" }); }).join("")); })()
  },
  "circuit-led": {
    legende: "La résistance prend ce que la LED ne prend pas : 5 − 2 = 3 V, et 3 V / 150 Ω = 20 mA.",
    description: "De haut en bas : l'alimentation de 5 volts, une résistance de 150 ohms aux bornes de laquelle il y a 3 volts, une LED rouge dont la tension directe est de 2 volts, puis la masse. Le courant, 20 milliampères, traverse les deux.",
    svg: dessin(196, txt(150, 16, "5 V", F) + fil("150,22 150,32") + resV(150, 62, "150 Ω", { cote: "g" }) + diodeV(150, 122, { led: true }) + masse(150, 152) + txt(128, 126, "LED rouge", { a: "end" }) + fleche("M196 84 L196 38") + txt(206, 66, "3 V", { a: "start", c: "s-c" }) + fleche("M196 146 L196 100") + txt(206, 128, "Vf = 2 V", { a: "start", c: "s-c" }) + fleche("M280 40 L280 146", "s-a") + txt(290, 97, "20 mA", { a: "start", c: "s-a" }))
  },
  "commande-npn": {
    legende: "3,8 mA dans la base commandent 70 mA dans la bobine. À la coupure, la diode laisse le courant de la bobine s'éteindre.",
    description: "Une broche à 3,3 volts est reliée à la base d'un transistor NPN par une résistance de 680 ohms. L'émetteur est à la masse. Le collecteur est relié à la bobine d'un relais, elle-même reliée à l'alimentation de 5 volts. Une diode de roue libre est montée en parallèle sur la bobine, cathode du côté du 5 volts.",
    svg: dessin(232, txt(236, 14, "5 V", F) + fil("236,20 236,30") + point(236, 30) + fil("236,30 236,42") + boite(216, 42, 40, 44, "", { c: "s-comp", r: 2 }) + txt(208, 60, "relais", { a: "end" }) + txt(208, 76, "70 mA", { a: "end", c: "s-a" }) + fil("236,86 236,120") + fil("236,30 296,30 296,34") + diodeV(296, 64, { sens: "haut" }) + fil("296,94 296,104 236,104") + point(236, 104) + txt(312, 62, "roue", { a: "start", c: "s-p1" }) + txt(312, 76, "libre", { a: "start", c: "s-p1" }) +
      npn(222, 154) + masse(236, 188) + fil("158,154 188,154") + resH(128, 154, "680 Ω") + txt(90, 150, "GPIO", { a: "end", c: "s-f" }) + txt(90, 166, "3,3 V", { a: "end", c: "s-m" }) + fleche("M112 180 L148 180", "s-a") + txt(130, 198, "3,8 mA", { c: "s-a s-p1" }) + txt(262, 158, "NPN", { a: "start" }))
  },
  "commande-mosfet": {
    legende: "La grille se commande en tension. La résistance vers la masse garde le MOSFET bloqué tant que la broche flotte.",
    description: "Une broche de microcontrôleur est reliée à la grille d'un MOSFET à canal N par une résistance de 100 ohms. Une résistance de 100 kilohms relie la grille à la masse. La source du MOSFET est à la masse, le drain à un moteur relié à l'alimentation, avec une diode de roue libre en parallèle sur le moteur, cathode du côté de l'alimentation.",
    svg: dessin(252, txt(246, 14, "V+", F) + fil("246,20 246,30") + point(246, 30) + fil("246,30 246,40") + `<circle cx="246" cy="62" r="22" class="s-comp"/>` + txt(246, 67, "M", F) + txt(214, 66, "moteur", { a: "end" }) + fil("246,84 246,120") + fil("246,30 304,30 304,34") + diodeV(304, 64, { sens: "haut" }) + fil("304,94 304,104 246,104") + point(246, 104) + txt(320, 62, "roue", { a: "start", c: "s-p1" }) + txt(320, 76, "libre", { a: "start", c: "s-p1" }) +
      nmos(232, 154) + fil("246,188 246,218 170,218") + masse(246, 218) + resH(110, 154, "100 Ω") + fil("140,154 198,154") + point(170, 154) + fil("170,154 170,158") + resV(170, 188, "100 kΩ", { cote: "g" }) + txt(74, 150, "GPIO", { a: "end", c: "s-f" }) + txt(74, 166, "3,3 V", { a: "end", c: "s-m" }) + txt(272, 150, "MOSFET N", { a: "start", c: "s-p1" }) + txt(272, 166, "« logic level »", { a: "start", c: "s-m s-p1" }))
  }
};
