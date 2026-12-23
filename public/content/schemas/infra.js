/* Schémas des leçons, suite : réseaux, conteneurs, Kubernetes, CI/CD et cloud. Voir ../schemas.js. */
import { boite, dessin, fil, fleche, txt } from "../../assets/js/lib/schema.js";

const C = { c: "s-c" }, M = { c: "s-m s-p1" }, F = { c: "s-f" }, A = { c: "s-a s-p1" };
const G = (c = "") => ({ a: "start", c }), D = (c = "") => ({ a: "end", c });

export const INFRA = {
  /* ---------- Réseaux ---------- */
  "dns-resolution": {
    legende: "Le résolveur descend la hiérarchie du DNS, puis garde la réponse en cache le temps du TTL.",
    description: "Ta machine demande au résolveur l'adresse de api.exemple.ca. Le résolveur interroge un serveur racine, qui l'envoie vers les serveurs de .ca ; ceux-ci l'envoient vers les serveurs de exemple.ca ; ces derniers donnent l'adresse 203.0.113.10. Le résolveur la renvoie à ta machine et la garde en cache.",
    svg: dessin(224, boite(4, 84, 92, 48, "", { c: "s-actif" }) + txt(50, 105, "ta machine", F) + txt(50, 121, "dig, navigateur", M) + boite(128, 84, 76, 48, "", {}) + txt(166, 105, "résolveur", F) + txt(166, 121, "+ cache", M) +
      fleche("M96 98 L126 98", "s-a") + txt(111, 90, "1", A) + fleche("M128 120 L98 120") + txt(112, 137, "5", M) +
      [["racine", "va voir .ca", "2"], [".ca", "va voir exemple.ca", "3"], ["exemple.ca", "203.0.113.10", "4"]].map(([n, r, k], i) => boite(246, 8 + i * 74, 110, 48, "") + txt(301, 28 + i * 74, n, { c: "s-c s-f" }) + txt(301, 45 + i * 74, r, i === 2 ? { c: "s-c s-a s-p1" } : M) +
        fleche(`M206 ${98 + i * 10} L244 ${[36, 108, 176][i]}`) + txt([216, 226, 216][i], [62, 100, 160][i], k, M)).join("") + txt(4, 160, "question :", G("s-m s-p1")) + txt(4, 176, "api.exemple.ca ?", G("s-c s-p1")))
  },
  "tcp-connexion": {
    legende: "Trois messages pour ouvrir la connexion, avant le premier octet de HTTP. Sans SYN-ACK en retour, curl attend : souvent un pare-feu.",
    description: "Le client et le serveur, de haut en bas dans le temps. Le client envoie SYN, le serveur répond SYN-ACK, le client répond ACK : la connexion est ouverte. Le client envoie alors sa requête GET /health, et le serveur répond 200 OK.",
    svg: dessin(246, txt(60, 18, "client", F) + txt(300, 18, "serveur :80", F) + fil("60,28 60,238") + fil("300,28 300,238") +
      [["SYN", 1], ["SYN-ACK", 0], ["ACK", 1]].map(([t, aller], i) => { const y = 44 + i * 32; return (aller ? fleche(`M62 ${y} L298 ${y + 14}`, "s-a") : fleche(`M298 ${y} L62 ${y + 14}`, "s-a")) + txt(180, y + 1, t, { c: "s-c s-a" }); }).join("") +
      fil("20,138 340,138", "s-fin") + txt(180, 154, "connexion ouverte", M) + fleche("M62 172 L298 186") + txt(180, 173, "GET /health", C) + fleche("M298 206 L62 220") + txt(180, 207, "200 OK", C))
  },
  "couches-tcpip": {
    legende: "Chaque couche emballe la précédente et ajoute son adresse : le port pour TCP, l'IP pour la machine, la MAC pour le lien local.",
    description: "Quatre couches emboîtées. Application : la requête HTTP. Transport : TCP l'emballe avec les ports, par exemple 80. Internet : IP l'emballe avec les adresses des machines, par exemple 203.0.113.10. Accès réseau : Ethernet ou Wi-Fi l'emballe avec les adresses MAC du lien local.",
    svg: dessin(182, [["Application", 236, 118, "HTTP", "GET /health"], ["Transport", 188, 166, "TCP", "port 80"], ["Internet", 140, 214, "IP", "203.0.113.10"], ["Accès réseau", 92, 262, "Eth.", "adresse MAC"]].map(([n, x, w, p, s], i) =>
      txt(4, 26 + i * 44, n, G("s-f s-p1")) + txt(4, 41 + i * 44, s, G("s-m s-p1")) + boite(x, 12 + i * 44, i ? 46 : w, 32, p, { t: "s-c", c: "s-actif", r: 3 }) + (i ? boite(x + 48, 12 + i * 44, w - 48, 32, ["", "requête HTTP", "segment TCP", "paquet IP"][i], { t: "s-m s-p1", r: 3 }) : "")).join(""))
  },
  "sous-reseaux": {
    legende: "/16 fixe les 16 premiers bits ; /24 en fixe 24 et laisse 8 bits aux machines : 256 adresses, 251 utilisables sur AWS.",
    description: "Le bloc 10.0.0.0/16 contient 65 536 adresses. On y découpe des sous-réseaux /24 de 256 adresses : 10.0.1.0/24 dans la zone ca-central-1a, 10.0.2.0/24 dans la zone ca-central-1b ; le reste du bloc est libre. Pour l'adresse 10.0.1.37 dans un /24, les trois premiers nombres désignent le réseau et le dernier, 37, la machine.",
    svg: dessin(206, boite(6, 10, 348, 34, "10.0.0.0/16 : 65 536 adresses", { t: "s-c", c: "s-actif" }) + fleche("M62 46 L62 64") + fleche("M178 46 L178 64") + boite(6, 66, 112, 44, "") + txt(62, 85, "10.0.1.0/24", C) + txt(62, 101, "ca-central-1a", M) + boite(122, 66, 112, 44, "") + txt(178, 85, "10.0.2.0/24", C) + txt(178, 101, "ca-central-1b", M) +
      `<rect x="238" y="66" width="116" height="44" rx="5" class="s-l s-fin"/>` + txt(296, 92, "libre", M) + txt(6, 142, "une adresse du /24", G("s-m s-p1")) +
      ["10", "0", "1", "37"].map((v, i) => boite(6 + i * 66, 152, 58, 30, v, { t: "s-c s-f", c: i === 3 ? "s-actif" : "" })).join("") + txt(101, 199, "réseau : 24 bits", M) + txt(233, 199, "machine : 8 bits", A))
  },

  /* ---------- Conteneurs ---------- */
  "docker-couches": {
    legende: "Les couches de l'image sont en lecture seule et partagées. Chaque conteneur n'ajoute qu'une mince couche à lui, perdue avec lui.",
    description: "En bas, l'image, en lecture seule : la base python:3.12-slim, puis la couche de pip install, puis la couche du code copié. Au-dessus, deux conteneurs lancés depuis cette image ont chacun leur propre couche en écriture. Quand un conteneur est supprimé, sa couche disparaît, l'image reste.",
    svg: dessin(200, [["conteneur api-1", 40], ["conteneur api-2", 184]].map(([n, x]) => boite(x, 24, 136, 32, "couche en écriture", { t: "s-a s-p1", c: "s-actif" }) + txt(x + 68, 16, n, { c: "s-c s-p1" }) + fleche(`M${x + 68} 58 L${x + 68} 82`)).join("") +
      [["COPY . .", "ton code"], ["RUN pip install -r …", "les dépendances"], ["FROM python:3.12-slim", "la base, partagée"]].map(([t, s], i) => boite(40, 84 + i * 36, 280, 32, "", { r: 3 }) + txt(50, 104 + i * 36, t, G("s-c s-p1")) + txt(312, 104 + i * 36, s, D("s-m s-p1"))).join(""))
  },
  "docker-reseau": {
    legende: "Sur un réseau à toi, les conteneurs s'appellent par leur nom. Seul un port publié avec -p est visible de ta machine.",
    description: "Sur la machine hôte, un réseau Docker nommé boutique contient deux conteneurs, api et db. api joint la base par db:5432, grâce au DNS de Docker. Le port 8000 de api est publié : curl localhost:8000 depuis la machine l'atteint. La base n'a pas de port publié : elle est inaccessible depuis la machine.",
    svg: dessin(214, boite(4, 70, 352, 138, "", { c: "s-cadre" }) + txt(14, 200, "réseau boutique (DNS de Docker)", G("s-m s-p1")) + txt(104, 18, "ta machine", F) + txt(104, 36, "curl localhost:8000", { c: "s-c s-p1" }) + fleche("M104 42 L104 106", "s-a") + txt(112, 62, "-p 8000:8000", G("s-c s-a s-p1")) +
      boite(44, 108, 120, 56, "") + txt(104, 132, "api", { c: "s-c s-f" }) + txt(104, 150, "port 8000", { c: "s-m s-p1" }) + boite(248, 108, 96, 56, "") + txt(296, 132, "db", { c: "s-c s-f" }) + txt(296, 150, "PostgreSQL", M) + fleche("M166 136 L246 136") + txt(206, 128, "db:5432", { c: "s-c s-p1" }) +
      fil("296,42 296,84", "s-vide") + txt(296, 100, "✕", { c: "s-x" }) + txt(296, 34, "port non publié", { c: "s-x s-p1" }))
  },
  "k8s-architecture": {
    legende: "Tout passe par l'API server. Les contrôleurs comparent sans fin l'état voulu, dans etcd, à l'état réel.",
    description: "kubectl parle à l'API server, dans le plan de contrôle. Autour de lui : etcd, qui stocke l'état voulu ; le scheduler, qui place les Pods ; le controller manager, qui corrige les écarts. Sur chaque nœud, le kubelet reçoit ses Pods de l'API server et fait lancer les conteneurs par containerd ; kube-proxy gère le réseau des Services.",
    svg: dessin(276, txt(180, 16, "kubectl", { c: "s-c s-f" }) + fleche("M180 22 L180 56", "s-a") + boite(4, 38, 352, 112, "", { c: "s-cadre" }) + txt(14, 54, "plan de contrôle", G("s-m s-p1")) + boite(130, 58, 100, 32, "API server", { c: "s-actif", t: "s-f" }) +
      [["etcd", "état voulu"], ["scheduler", "place les Pods"], ["controllers", "corrigent"]].map(([n, s], i) => boite(14 + i * 114, 106, 104, 38, "") + txt(66 + i * 114, 122, n, { c: "s-c s-p1" }) + txt(66 + i * 114, 137, s, M)).join("") + fil("66,106 66,98 294,98 294,106") + fil("180,90 180,106") +
      [4, 184].map((x, k) => boite(x, 176, 172, 96, "", { c: "s-cadre" }) + txt(x + 10, 192, "nœud " + (k + 1), G("s-m s-p1")) + boite(x + 58, 180, 104, 24, "kubelet", { t: "s-c s-p1" }) + boite(x + 10, 210, 72, 28, "Pod", { c: "s-actif", t: "s-p1" }) + boite(x + 90, 210, 72, 28, "Pod", { c: "s-actif", t: "s-p1" }) + txt(x + 86, 260, "containerd, kube-proxy", { c: "s-c s-m s-p1" })).join("") +
      fil("230,74 350,74 350,160 294,160") + fil("294,160 114,160") + fleche("M114 160 L114 178", "") + fleche("M294 160 L294 178", ""))
  },
  "k8s-rollout": {
    legende: "maxSurge ajoute un Pod neuf ; un ancien ne s'arrête que quand le neuf est prêt. Il y a toujours au moins trois Pods qui servent.",
    description: "Un Deployment de trois répliques passe de v1 à v2, avec un Pod en plus et aucun en moins. Étape 1 : trois Pods v1. Étape 2 : trois v1 et un v2. Étape 3 : deux v1 et deux v2. Étape 4 : un v1 et trois v2. Étape 5 : trois v2.",
    svg: dessin(196, [["départ", "111"], ["", "1112"], ["", "1122"], ["", "1222"], ["fin", "222"]].map(([n, p], i) => txt(4, 28 + i * 34, n || "étape " + (i + 1), G("s-m s-p1")) + [...p].map((v, k) => boite(64 + k * 56, 10 + i * 34, 50, 26, "v" + v, { t: v === "2" ? "s-c s-f s-a" : "s-c", c: v === "2" ? "s-actif" : "" })).join("") +
      (i > 0 && i < 4 ? txt(354, 28 + i * 34, "4 Pods", D("s-m s-p1")) : txt(354, 28 + i * 34, "3 Pods", D("s-m s-p1")))).join("") + txt(180, 190, "kubectl rollout undo refait le chemin inverse", { c: "s-c s-p1" }))
  },
  "k8s-requete": {
    legende: "L'Ingress choisit le Service selon le chemin ; le Service choisit un Pod prêt.",
    description: "Un navigateur demande boutique.localhost/api/health. L'Ingress, contrôleur nginx, lit le chemin : ce qui commence par /api va au Service api, tout le reste au Service web. Chaque Service répartit les requêtes entre ses Pods prêts : ici, api a trois Pods, dont un pas encore prêt qui ne reçoit rien, et web en a deux.",
    svg: dessin(248, txt(180, 16, "boutique.localhost/api/health", { c: "s-c" }) + fleche("M180 22 L180 38", "s-a") + boite(110, 40, 140, 34, "Ingress (nginx)", { t: "s-f" }) + fleche("M150 76 L98 112", "s-a") + txt(106, 94, "/api", D("s-c s-a")) + fleche("M210 76 L276 112") + txt(258, 94, "/", G("s-c")) +
      boite(34, 114, 128, 34, "Service api", { c: "s-actif", t: "s-c" }) + boite(222, 114, 116, 34, "Service web", { t: "s-c" }) + fleche("M80 150 L36 190", "s-a") + fleche("M98 150 L98 190", "s-a") + fil("116,150 158,188", "s-fin") +
      [["Pod", 8, ""], ["Pod", 70, ""], ["Pod", 132, "s-vide"]].map(([n, x, c]) => boite(x, 192, 56, 30, n, { c, t: c ? "s-x" : "" })).join("") + txt(160, 240, "pas prêt", { c: "s-x s-p1" }) + fleche("M264 150 L246 190") + fleche("M296 150 L314 190") + boite(216, 192, 60, 30, "Pod") + boite(286, 192, 60, 30, "Pod"))
  },

  /* ---------- CI/CD et cloud ---------- */
  "pipeline-ci": {
    legende: "La même image, construite une seule fois, traverse les environnements. Une étape rouge arrête tout ce qui suit.",
    description: "Sur une pull request ou un push, deux jobs tournent en parallèle : lint, et tests sur deux versions de Python. S'ils réussissent tous les deux, et seulement sur main, le job image construit et publie l'image Docker. Puis vient le déploiement en préproduction, automatique, et enfin la production, après approbation.",
    svg: dessin(248, txt(180, 16, "pull request ou push", { c: "s-f" }) + fleche("M160 22 L104 42") + fleche("M200 22 L256 42") + boite(44, 44, 116, 32, "lint", { t: "s-c" }) + boite(200, 44, 116, 32, "tests × 2", { t: "s-c" }) + fleche("M104 78 L160 108") + fleche("M256 78 L200 108") +
      fil("8,94 352,94", "s-fin") + txt(8, 112, "main seulement ↓", G("s-m s-p1")) + boite(116, 110, 128, 32, "image", { t: "s-c", c: "s-actif" }) + txt(254, 130, "ghcr.io, un tag", G("s-m s-p1")) + fleche("M180 144 L180 160") + boite(94, 162, 172, 32, "deploy-staging", { t: "s-c" }) + fleche("M180 196 L180 212", "s-a") + txt(190, 209, "approbation", G("s-a s-p1")) + boite(94, 214, 172, 32, "deploy-production", { t: "s-c" }))
  },
  "blue-green-canary": {
    legende: "Blue/green : tout le trafic bascule d'un coup, et revient d'un coup. Canary : une petite part essaie d'abord.",
    description: "À gauche, blue/green : la version 1, bleue, et la version 2, verte, tournent côte à côte ; le routeur envoie 100 % du trafic à la version 2, la version 1 reste prête pour un retour arrière. À droite, canary : le routeur envoie 95 % du trafic à la version 1 et 5 % à la version 2, puis augmente cette part si les erreurs et la latence restent bonnes.",
    svg: dessin(208, fil("180,8 180,200", "s-fin") + [["Blue/green", 0], ["Canary", 184]].map(([t, x], k) => txt(x + 88, 18, t, F) + boite(x + 48, 30, 80, 30, "routeur") + boite(x + 6, 116, 76, 40, "v1", { t: "s-c s-f" }) + boite(x + 94, 116, 76, 40, "v2", { t: "s-c s-f s-a", c: "s-actif" }) +
      (k ? fleche(`M${x + 74} 62 L${x + 48} 114`) + txt(x + 52, 90, "95 %", D("s-c")) + fleche(`M${x + 102} 62 L${x + 128} 114`, "s-a") + txt(x + 124, 90, "5 %", G("s-c s-a")) + txt(x + 88, 180, "puis 25, 50, 100 %", M) + txt(x + 88, 196, "si tout va bien", M)
        : fil(`${x + 74},62 ${x + 48},114`, "s-fin") + txt(x + 52, 90, "0 %", D("s-c s-m")) + fleche(`M${x + 102} 62 L${x + 128} 114`, "s-a") + txt(x + 122, 90, "100 %", G("s-c s-a")) + txt(x + 88, 180, "v1 reste allumée :", M) + txt(x + 88, 196, "retour immédiat", M))).join(""))
  },
  "vpc-aws": {
    legende: "Public : une route vers la passerelle Internet. Privé : on sort par la passerelle NAT, personne n'entre.",
    description: "Un VPC 10.0.0.0/16, relié à Internet par une passerelle Internet, IGW. Le sous-réseau public 10.0.1.0/24 contient un équilibreur de charge et une passerelle NAT ; sa table de routage envoie 0.0.0.0/0 vers l'IGW. Le sous-réseau privé 10.0.11.0/24 contient l'application et la base ; sa route 0.0.0.0/0 va vers la passerelle NAT, qui permet de sortir mais pas d'entrer.",
    svg: dessin(282, txt(180, 14, "Internet", F) + fleche("M168 20 L168 34", "s-a") + fleche("M192 34 L192 20") + boite(4, 49, 352, 226, "", { c: "s-cadre" }) + boite(130, 36, 100, 26, "IGW", { t: "s-c", c: "s-actif" }) + txt(14, 66, "VPC 10.0.0.0/16", G("s-c s-p1")) +
      boite(14, 76, 332, 84, "", { c: "s-cadre" }) + txt(24, 154, "public 10.0.1.0/24", G("s-c s-p1")) + txt(338, 154, "0.0.0.0/0 → IGW", D("s-c s-a s-p1")) + boite(30, 94, 124, 38, "équilibreur") + boite(214, 94, 116, 38, "NAT", { t: "s-c" }) + fleche("M140 64 L112 92", "s-a") + fleche("M250 92 L220 64") +
      boite(14, 172, 332, 96, "", { c: "s-cadre" }) + txt(24, 262, "privé 10.0.11.0/24", G("s-c s-p1")) + txt(338, 262, "0.0.0.0/0 → NAT", D("s-c s-a s-p1")) + boite(30, 196, 124, 38, "application") + boite(214, 196, 116, 38, "base") + fil("20,133 20,204", "s-a") + fil("30,126 20,126 20,133", "s-a") + fleche("M20 204 L28 204", "s-a") + fleche("M156 222 L212 222") + fil("154,204 184,204 184,120", "") + fleche("M184 120 L212 120") + txt(192, 188, "sortie seulement", G("s-m s-p1")))
  }
};
