/* Projets capstone de la roadmap DevOps (US-10a #106) ; projet fil rouge (F10). */
export default [
  {
    id: "pj-fil-rouge", roadmap: "devops", titre: "Fil rouge : la chaîne DevOps complète", niveau: "Avancé", duree: "6 à 8 semaines",
    resume: "Les neuf outils du parcours assemblés en une seule chaîne : Ansible prépare la machine de CI, Jenkins construit l'image Docker, Argo CD déploie le chart Helm sur Kubernetes, Prometheus et Grafana surveillent, et AWS en option.",
    technos: ["Ansible", "Jenkins", "Docker", "Helm", "Kubernetes (kind)", "Argo CD", "Prometheus", "Grafana", "AWS (optionnel)"],
    contexte: `<p>Chaque module du parcours DevOps se termine par un mini-projet sur un seul outil. En entreprise, ces outils ne vivent jamais seuls : un changement de code traverse toute la chaîne, et c'est cette chaîne qu'un recruteur te demandera d'expliquer. Ce projet assemble l'API de la boutique de bout en bout, <strong>entièrement gratuit</strong> sur ta machine (kind, Jenkins en conteneur, registre local ou GitHub Container Registry).</p><p>Le principe : la CI <em>construit</em> et <em>publie</em>, Git <em>décrit</em> ce qui tourne, Argo CD <em>applique</em>, la supervision <em>prouve</em> que ça marche. Personne ne lance @@kubectl apply@@ à la main. La dernière étape, sur EKS, est optionnelle et payante : ne la fais qu'avec un budget et ses alertes déjà en place, et détruis le cluster le jour même.</p>`,
    exigences: [
      "Deux dépôts Git : le code de l'API (avec son Dockerfile et son Jenkinsfile) et le dépôt GitOps (chart Helm, valeurs par environnement, Applications Argo CD).",
      "Un playbook Ansible idempotent qui prépare la machine de CI : Docker, Jenkins en conteneur avec ses plugins, les outils (kubectl, helm, kind) ; une seconde exécution ne change rien.",
      "Un Jenkinsfile déclaratif : tests, construction de l'image multi-étapes non root, scan Trivy bloquant sur les vulnérabilités critiques, publication étiquetée par le SHA du commit, puis mise à jour du tag dans le dépôt GitOps (commit ou pull request). Aucun secret en clair : credentials Jenkins.",
      "Un cluster kind à deux nœuds et un chart Helm de l'API : sondes, requêtes et limites, valeurs de staging et de production ; @@helm lint@@ et @@helm template@@ passent dans la CI.",
      "Argo CD installé dans le cluster, une Application par environnement (synchronisation automatique, prune et selfHeal en staging, synchronisation manuelle en production) ; une dérive créée à la main est corrigée seule.",
      "Prometheus (kube-prometheus-stack ou manifestes) qui collecte les métriques de l'API, une règle d'alerte sur le taux d'erreurs et la latence, routée par Alertmanager ; un tableau Grafana provisionné depuis Git (trafic, erreurs, latence au 95e centile, version déployée).",
      "Un retour arrière par @@git revert@@ dans le dépôt GitOps, chronométré, et un incident provoqué (mauvaise image) détecté par l'alerte puis documenté dans un postmortem.",
      "Optionnel et payant : la même chaîne sur EKS créé par eksctl ou Terraform, avec un budget AWS et ses alertes créés avant le cluster, et la preuve de la destruction (Cost Explorer, aucune NAT Gateway restante)."
    ],
    architecture: `Ansible ──▶ machine de CI : Docker + Jenkins (+ kubectl, helm, kind)

développeur ──push──▶ dépôt API ──webhook──▶ Jenkins : tests → build → Trivy → push image:SHA
                                                                   │
                                                                   ▼ commit du tag (ou PR)
                                                           dépôt GitOps (chart Helm, values-staging, values-prod)
                                                                   │  surveillé par
                                                                   ▼
                        cluster kind (ou EKS, optionnel) ◀── Argo CD : sync auto staging, manuel prod
                          │  API (Deployment, Service, sondes)
                          ▼  /metrics
                        Prometheus ──▶ Alertmanager ──▶ e-mail / salon
                          └──────────▶ Grafana (tableau provisionné depuis Git)`,
    jalons: [
      { id: "depots", titre: "Deux dépôts et l'application", livrables: ["Dépôt de l'API : code, tests, Dockerfile multi-étapes non root, @@/metrics@@", "Dépôt GitOps : chart Helm, @@values-staging.yaml@@, @@values-prod.yaml@@", "README : le schéma ci-dessus, à jour"] },
      { id: "ansible", titre: "Machine de CI par Ansible", livrables: ["Inventaire et playbook (rôles docker, jenkins, outils)", "Deuxième exécution : @@changed=0@@, capture à l'appui", "Jenkins démarre avec ses plugins, sans configuration à la main"] },
      { id: "jenkins", titre: "Pipeline Jenkins", livrables: ["Jenkinsfile : tests, build, Trivy, push @@image:SHA@@", "Étape finale qui met à jour le tag dans le dépôt GitOps", "Credentials Jenkins pour le registre et Git ; rien en clair dans les journaux"] },
      { id: "kind-helm", titre: "Cluster kind et chart Helm", livrables: ["Cluster kind à deux nœuds décrit dans un fichier de configuration", "Chart lint et rendu dans la CI ; installation manuelle une seule fois pour vérifier"] },
      { id: "argocd", titre: "GitOps avec Argo CD", livrables: ["Applications staging et production (App of Apps facultatif)", "Un commit dans le dépôt GitOps déploie seul en staging ; production par synchronisation manuelle", "Dérive corrigée par selfHeal, démontrée"] },
      { id: "observabilite", titre: "Prometheus et Grafana", livrables: ["Cible de l'API UP, règles d'alerte testées avec @@promtool@@", "Tableau Grafana provisionné depuis Git avec la version déployée", "Incident provoqué : alerte reçue, @@git revert@@, postmortem"] },
      { id: "eks", titre: "EKS (optionnel, payant)", livrables: ["Budget de 5 $ et alertes réelles et prévues créés avant tout", "Même dépôt GitOps pointé vers EKS ; captures de l'application et de Grafana", "Cluster détruit le jour même, Cost Explorer vérifié le lendemain"] }
    ],
    criteres: [
      "Un commit sur la branche principale de l'API arrive en staging sans aucune commande manuelle, en moins de 15 minutes.",
      "Le pipeline échoue si les tests, le scan ou le rendu du chart échouent ; l'image en production est toujours étiquetée par un SHA.",
      "Le cluster ne reçoit aucun @@kubectl apply@@ à la main : tout passe par le dépôt GitOps (vérifiable dans l'historique Git et Argo CD).",
      "Le retour arrière par @@git revert@@ prend moins de 5 minutes et l'alerte se résout seule ensuite.",
      "Tout se reconstruit depuis zéro avec le README : playbook Ansible, @@kind create cluster@@, installation d'Argo CD, une Application racine.",
      "Coût nul sur le chemin principal ; pour l'option EKS, une facture expliquée ligne par ligne."
    ],
    extensions: ["Déploiement progressif (Argo Rollouts) avec analyse automatique des métriques Prometheus.", "Secrets chiffrés dans Git (Sealed Secrets ou SOPS) au lieu de secrets créés à la main.", "Environnements de prévisualisation par pull request avec un ApplicationSet.", "Remplacer Jenkins par GitHub Actions et comparer les deux dans le README."],
    lecons: ["an-06", "jk-08", "dk-06", "hm-05", "ac-05", "ac-10", "pm-03", "gf-05", "aws-14", "aws-16"],
    liens: [["Documentation Argo CD", "https://argo-cd.readthedocs.io/en/stable/"], ["kind : démarrage rapide", "https://kind.sigs.k8s.io/docs/user/quick-start/"], ["kube-prometheus-stack", "https://github.com/prometheus-community/helm-charts/tree/main/charts/kube-prometheus-stack"], ["Documentation Jenkins : Pipeline", "https://www.jenkins.io/doc/book/pipeline/"]]
  },
  {
    id: "pj-plateforme", roadmap: "devops", titre: "Plateforme de déploiement d'une API", niveau: "Intermédiaire", duree: "4 à 6 semaines",
    resume: "Une API conteneurisée, testée et déployée automatiquement sur Kubernetes, avec infrastructure en Terraform et tableau de bord de supervision.",
    technos: ["FastAPI", "Docker", "GitHub Actions", "Kubernetes", "Helm", "Terraform", "Prometheus", "Grafana"],
    contexte: `<p>Une petite équipe produit veut livrer son API plusieurs fois par jour sans incident. Tu construis toute la chaîne : du commit à la production, avec la possibilité de revenir en arrière en une commande et de voir immédiatement si une version se comporte mal. C'est le projet qui montre en une fois Linux, conteneurs, CI/CD, IaC, Kubernetes et observabilité.</p>`,
    exigences: [
      "Une API REST (FastAPI) avec au moins trois routes, une base PostgreSQL et des tests pytest (couverture d'au moins 80 %).",
      "Une image Docker multi-étapes, non root, de moins de 200 Mo, scannée (Trivy) sans vulnérabilité critique.",
      "Un pipeline GitHub Actions : lint, tests, construction de l'image étiquetée par le SHA du commit, scan, publication, déploiement.",
      "Un cluster Kubernetes (kind ou minikube en local, ou EKS), l'application déployée par un chart Helm avec sondes de vivacité et de disponibilité, requêtes et limites de ressources.",
      "L'infrastructure (registre, cluster ou machines, base) décrite en Terraform, state distant verrouillé.",
      "Des métriques Prometheus exposées par l'API (/metrics) et un tableau Grafana : trafic, erreurs, latence au 95e centile.",
      "Une alerte sur un SLO (par exemple 99 % des requêtes en moins de 300 ms sur 30 jours) et un runbook d'incident.",
      "Un retour arrière documenté et testé (helm rollback ou redéploiement de l'image précédente)."
    ],
    architecture: `développeur ──push──▶ GitHub ──▶ Actions : lint → tests → build → scan → push image (tag = SHA)
                                                                 │
                                                                 ▼ helm upgrade
   utilisateurs ──▶ Ingress ──▶ Service ──▶ Deployment api (3 réplicas, sondes, limites)
                                                 │                 │
                                                 ▼                 ▼ /metrics
                                            PostgreSQL        Prometheus ──▶ Grafana, alertes
   Terraform : réseau, cluster, base, registre (state distant + verrou)`,
    jalons: [
      { id: "api", titre: "API et tests", livrables: ["Routes, modèle de données et migrations", "Tests pytest et couverture ≥ 80 % dans la CI", "README : lancer le projet en une commande (@@docker compose up@@)"] },
      { id: "image", titre: "Image et pipeline", livrables: ["Dockerfile multi-étapes, utilisateur non root", "Workflow : lint, tests, build, scan Trivy, push sur le registre", "Image étiquetée par le SHA du commit, jamais @@latest@@ en production"] },
      { id: "k8s", titre: "Déploiement Kubernetes", livrables: ["Chart Helm : Deployment, Service, Ingress, ConfigMap, Secret", "Sondes et ressources réglées, 3 réplicas, mise à jour progressive sans coupure", "Déploiement automatique depuis la branche principale"] },
      { id: "iac", titre: "Infrastructure as code", livrables: ["Modules Terraform, variables par environnement", "State distant avec verrou ; @@terraform plan@@ publié dans les pull requests", "Tout se détruit et se recrée en une commande"] },
      { id: "obs", titre: "Observabilité et fiabilité", livrables: ["/metrics, tableau Grafana des quatre signaux d'or", "Une alerte sur le SLO, un runbook, un postmortem d'un incident provoqué volontairement", "Retour arrière testé et chronométré"] }
    ],
    criteres: [
      "Un commit sur la branche principale arrive en production en moins de 15 minutes, sans intervention manuelle.",
      "Un retour arrière prend moins de 5 minutes et est décrit dans le README.",
      "Le pipeline échoue si les tests, le lint ou le scan échouent.",
      "Aucun secret dans le dépôt ; les secrets viennent du gestionnaire de secrets ou de variables chiffrées.",
      "Un inconnu peut cloner le dépôt et tout reproduire en suivant le README."
    ],
    extensions: ["GitOps avec Argo CD au lieu d'un déploiement poussé par la CI.", "Déploiement canary avec analyse automatique des métriques.", "Environnements de prévisualisation par pull request."],
    lecons: ["dk-06", "ci-11", "k8s-07", "tf-08", "ex-06"],
    liens: [["Documentation Helm", "https://helm.sh/docs/"], ["Prometheus", "https://prometheus.io/docs/introduction/overview/"]]
  },
  {
    id: "pj-incidents", roadmap: "devops", titre: "Laboratoire d'incidents et d'astreinte", niveau: "Avancé", duree: "3 à 4 semaines",
    resume: "Un système volontairement fragile, des pannes injectées, et toute la boucle SRE : détection, astreinte, diagnostic, postmortem, correction durable.",
    technos: ["Docker Compose", "Prometheus", "Alertmanager", "Grafana", "Loki", "k6", "chaos"],
    contexte: `<p>Les recruteurs SRE demandent « raconte-moi un incident ». Ce projet t'en donne cinq, documentés. Tu montes un petit système à plusieurs services, tu le mets sous charge, puis tu provoques des pannes réalistes et tu les traites comme en production : alerte, diagnostic, rétablissement, postmortem, correctif.</p>`,
    exigences: [
      "Trois services au moins (une API, un worker, une base ou un cache) orchestrés par Docker Compose ou Kubernetes.",
      "Des métriques (Prometheus), des journaux centralisés (Loki ou équivalent) et un tableau de bord par service.",
      "Des SLO écrits pour deux parcours utilisateurs, et des alertes sur la consommation du budget d'erreur (Alertmanager).",
      "Un générateur de charge (k6 ou Locust) qui reproduit un trafic réaliste avec pics.",
      "Cinq scénarios de panne injectés et reproductibles : base saturée, fuite mémoire, disque plein, dépendance lente, mauvaise configuration déployée.",
      "Pour chaque scénario : chronologie, détection, diagnostic, rétablissement, postmortem sans blâme et action corrective livrée."
    ],
    architecture: `k6 (charge) ──▶ API ──▶ worker ──▶ file ──▶ base / cache
                 │         │                 │
                 └── métriques, journaux ────┴──▶ Prometheus, Loki ──▶ Grafana
                                                   │
                                          Alertmanager ──▶ notification (e-mail, webhook)
   scripts/chaos/ : un script par panne, reproductible`,
    jalons: [
      { id: "systeme", titre: "Système et charge", livrables: ["Services et Compose (ou manifestes Kubernetes)", "Scénario de charge k6 avec pics, résultats de référence"] },
      { id: "observer", titre: "Observer", livrables: ["Métriques, journaux et tableaux de bord", "SLO écrits et alertes sur le budget d'erreur"] },
      { id: "pannes", titre: "Injecter les pannes", livrables: ["Cinq scripts de panne reproductibles", "Pour chacun, l'alerte qui doit se déclencher"] },
      { id: "postmortems", titre: "Postmortems et correctifs", livrables: ["Cinq postmortems sans blâme (chronologie, impact, causes, actions)", "Les actions correctives livrées, et la panne rejouée pour prouver qu'elle est corrigée"] }
    ],
    criteres: [
      "Chaque panne déclenche une alerte en moins de 5 minutes, sans faux positif sous charge normale.",
      "Chaque postmortem a au moins une action corrective livrée et vérifiée.",
      "Le README permet de rejouer n'importe quel incident en une commande.",
      "Tu peux raconter chaque incident en méthode STAR en deux minutes."
    ],
    extensions: ["Automatiser une partie de la remédiation (redémarrage, bascule) et en mesurer l'effet.", "Ajouter le traçage distribué avec OpenTelemetry."],
    lecons: ["ex-02", "ex-06", "ex-10", "ex-11"],
    liens: [["Google SRE Book", "https://sre.google/sre-book/table-of-contents/"], ["k6", "https://grafana.com/docs/k6/latest/"]]
  },
  {
    id: "pj-site-durci", roadmap: "devops", titre: "Site statique installable, hors ligne et durci", niveau: "Intermédiaire", duree: "2 à 3 semaines",
    resume: "Prendre un site statique (portfolio, documentation) et le rendre installable, utilisable sans réseau et protégé par des en-têtes de sécurité stricts, le tout vérifié par la CI.",
    technos: ["Service worker", "Web App Manifest", "Content-Security-Policy", "HSTS", "GitHub Actions", "Playwright", "Lighthouse"],
    contexte: `<p>Ton portfolio sera ouvert par des recruteurs, parfois dans le métro, parfois par un outil d'audit de sécurité. Le projet reprend ce qui a été fait sur Boucle lui-même (versions 0.41 et 0.42) : un site qui s'installe, s'ouvre hors ligne et reçoit la meilleure note aux audits d'en-têtes, sans casser au déploiement suivant. Ce qui compte : chaque garantie est vérifiée par un test en CI, pas seulement constatée à la main.</p>`,
    exigences: [
      "Un manifeste complet (nom, icônes 192 et 512 dont une maskable, couleurs, affichage autonome) : Lighthouse ne signale aucun problème d'installabilité.",
      "Un service worker : précache de tout le site à l'installation, réseau d'abord pour les pages, cache d'abord pour les fichiers versionnés, suppression des anciens caches à l'activation.",
      "La liste de précache et sa version (empreinte du contenu) générées par un script ; la CI échoue si elles sont périmées.",
      "Une Content-Security-Policy sans 'unsafe-inline' ni 'unsafe-eval' pour les scripts, introduite d'abord en Report-Only, avec frame-ancestors en en-tête.",
      "HSTS d'au moins 180 jours, X-Content-Type-Options, Referrer-Policy et Permissions-Policy, servis par l'hébergeur (Vercel, Netlify, Cloudflare ou nginx).",
      "Des tests Playwright en CI : site ouvert réseau coupé, aucune violation de CSP dans la console, un script inline injecté qui ne s'exécute pas."
    ],
    architecture: `dépôt ──push──▶ GitHub Actions ─┬─ script de précache (--check)
                                ├─ tests Playwright : hors ligne, CSP
                                └─ déploiement ──▶ hébergeur
                                                      │ en-têtes : CSP, HSTS, nosniff…
navigateur ◀────────────────────────────────────────────┘
   └─ service worker : précache │ réseau d'abord (pages) │ cache d'abord (versionné)`,
    jalons: [
      { id: "installable", titre: "Installable", livrables: ["Manifeste et icônes, lien dans la page", "Rapport Lighthouse sans problème d'installabilité"] },
      { id: "hors-ligne", titre: "Hors ligne", livrables: ["Service worker avec ses trois stratégies, script de précache vérifié en CI", "Test Playwright réseau coupé"] },
      { id: "csp", titre: "Content-Security-Policy", livrables: ["Inventaire des ressources chargées, politique en Report-Only, violations corrigées", "Politique appliquée, test d'un script inline bloqué"] },
      { id: "entetes", titre: "En-têtes et audit", livrables: ["En-têtes configurés chez l'hébergeur, vérifiés avec curl -I", "Note A ou mieux sur securityheaders.com et Mozilla Observatory, captures dans le README"] }
    ],
    criteres: [
      "Le site s'ouvre réseau coupé, y compris une page jamais visitée, et un correctif publié arrive au visiteur dès sa visite suivante en ligne.",
      "La CI échoue si un fichier change sans que la liste de précache soit régénérée.",
      "Aucune violation de CSP dans la console sur l'ensemble des pages (test automatisé).",
      "securityheaders.com et Mozilla Observatory donnent A ou mieux ; le README explique chaque en-tête et chaque exception gardée."
    ],
    extensions: ["Signaler les violations de CSP vers un point de collecte (report-to).", "Un bandeau « nouvelle version disponible » piloté par le service worker.", "Remplacer les styles inline par des classes pour retirer 'unsafe-inline' de style-src."],
    lecons: ["ci-23", "ci-24", "ci-07", "ci-16"],
    liens: [["web.dev : PWA", "https://web.dev/learn/pwa/"], ["MDN : Content-Security-Policy", "https://developer.mozilla.org/fr/docs/Web/HTTP/Headers/Content-Security-Policy"], ["Mozilla Observatory", "https://developer.mozilla.org/en-US/observatory"]]
  }
];
