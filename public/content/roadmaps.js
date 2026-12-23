/* Roadmaps métier */
import robotique from "./robotique.js";

export default [
{
  id: "devops", name: "DevOps", kicker: "Livrer vite, sans casser",
  intro: "Du terminal Linux à Kubernetes en production : le parcours d'un ingénieur DevOps / plateforme.",
  stages: [
    { title: "Fondations", nodes: [
      { id: "do-linux", title: "Linux et le shell", desc: "Navigation, permissions, processus, services systemd, journaux, SSH. La majorité des serveurs et conteneurs tournent sous Linux.",
        skills: ["bash", "chmod / chown", "ps, top, kill", "systemctl, journalctl", "ssh, scp"], project: "Écrire un script bash qui sauvegarde un dossier, compresse l'archive et supprime celles de plus de 7 jours (avec cron).",
        links: [["Linux Journey", "https://linuxjourney.com/"]] },
      { id: "do-git", title: "Git et collaboration", desc: "Branches, merge vs rebase, résolution de conflits, pull requests, revue de code, conventions de commit.",
        skills: ["branch, merge, rebase", "pull requests", "git log / bisect", ".gitignore"], project: "Publier un dépôt avec une branche protégée et une PR revue avant fusion.",
        lessons: ["git-05", "git-06", "git-10", "git-11", "git-13"], links: [["Pro Git (fr)", "https://git-scm.com/book/fr/v2"]] },
      { id: "do-net", title: "Réseau", desc: "Modèle TCP/IP, DNS, HTTP(S), TLS, ports, pare-feu, load balancing. Indispensable pour déboguer une app qui « ne répond pas ».",
        skills: ["TCP/IP, sous-réseaux CIDR", "DNS", "HTTP, codes de statut", "TLS / certificats", "curl, dig, ss"], project: "Diagnostiquer avec curl -v et dig pourquoi un domaine ne répond pas en HTTPS.",
        links: [["MDN : aperçu HTTP", "https://developer.mozilla.org/fr/docs/Web/HTTP/Overview"]] },
      { id: "do-script", title: "Scripting Python", desc: "Automatiser ce qui se répète : appels d'API, parsing de JSON et de logs, petits outils en ligne de commande.",
        skills: ["fonctions", "dictionnaires / JSON", "gestion d'erreurs", "argparse, subprocess"], project: "Un script qui interroge une API, filtre le JSON et écrit un rapport CSV.",
        lessons: ["py-08", "py-09", "py-11"], links: [["Tutoriel Python officiel", "https://docs.python.org/fr/3/tutorial/"]] }
    ]},
    { title: "Construire et livrer", nodes: [
      { id: "do-docker", title: "Conteneurs Docker", desc: "Images, couches, Dockerfile multi-stage, volumes, réseaux, Docker Compose. Images légères et non-root.",
        skills: ["Dockerfile", "multi-stage builds", "docker compose", "registres d'images"], project: "Conteneuriser une API FastAPI + PostgreSQL avec Compose, image finale < 150 Mo.",
        lessons: ["dk-00", "dk-04", "dk-06", "dk-09", "dk-13", "dk-14", "ci-13"], links: [["Docker : bien démarrer", "https://docs.docker.com/get-started/"]] },
      { id: "do-cicd", title: "CI/CD", desc: "Pipelines qui testent, construisent et déploient à chaque push. Cache, matrices, secrets, environnements, déploiement continu.",
        skills: ["GitHub Actions / GitLab CI", "tests automatisés", "build et push d'images", "gestion des secrets"], project: "Pipeline GitHub Actions : lint → tests → build Docker → push vers un registre → déploiement.",
        lessons: ["ci-02", "ci-04", "ci-06", "ci-09", "ci-15", "ci-21", "ci-23"], links: [["GitHub Actions", "https://docs.github.com/fr/actions"]] },
      { id: "do-jenkins", title: "Jenkins", desc: "Le serveur de CI/CD autohébergé des grandes entreprises : Jenkinsfile déclaratif, agents et conteneurs, credentials, multibranche, validations manuelles.",
        skills: ["Jenkinsfile déclaratif", "agents Docker", "credentials et withCredentials", "when, parallel, post", "migration depuis GitHub Actions"], project: "Un Jenkins en conteneur qui teste, construit et publie l'image de ton API à chaque push sur main.",
        lessons: ["jk-01", "jk-02", "jk-04", "jk-05", "jk-06", "jk-08", "jk-10"], links: [["Documentation Jenkins : Pipeline", "https://www.jenkins.io/doc/book/pipeline/"]] }
    ]},
    { title: "Infrastructure", nodes: [
      { id: "do-iac", title: "Infrastructure as Code", desc: "Décrire l'infrastructure dans du code versionné : plan, apply, state distant, modules réutilisables.",
        skills: ["Terraform / OpenTofu", "state distant et verrouillage", "modules", "variables et outputs"], project: "Un module Terraform qui crée réseau + VM + bucket, avec state dans un backend distant.",
        lessons: ["ci-17"], links: [["Tutoriels Terraform", "https://developer.hashicorp.com/terraform/tutorials"]] },
      { id: "do-ansible", title: "Gestion de configuration", desc: "Configurer des serveurs de façon reproductible et idempotente.",
        skills: ["Ansible playbooks", "inventaires", "rôles", "idempotence"], project: "Un playbook qui installe Nginx, déploie une config et redémarre le service seulement si elle change.",
        lessons: ["an-01", "ex-09", "ex-10", "an-02", "an-03", "an-04", "an-06"], links: [["Documentation Ansible", "https://docs.ansible.com/"]] },
      { id: "do-k8s", title: "Kubernetes", desc: "Orchestration de conteneurs : Pods, Deployments, Services, Ingress, ConfigMaps, Secrets, probes, autoscaling, Helm.",
        skills: ["kubectl", "Deployments, Services", "Ingress", "Helm", "probes et ressources"], project: "Déployer ton API sur un cluster local (kind ou k3s) avec Helm, readiness probe et HPA.",
        lessons: ["k8s-00", "k8s-02", "k8s-03", "k8s-05", "k8s-06", "k8s-07", "k8s-08", "k8s-13", "k8s-14"], links: [["Bases de Kubernetes", "https://kubernetes.io/docs/tutorials/kubernetes-basics/"], ["Helm", "https://helm.sh/docs/"]] },
      { id: "do-helm", title: "Helm", desc: "Empaqueter une application Kubernetes : charts, gabarits, valeurs par environnement, releases versionnées et retour arrière.",
        skills: ["charts et gabarits", "values.yaml par environnement", "helm upgrade --install", "rollback", "dépendances"], project: "Le chart de ton API, déployé en staging et en production sur kind avec --atomic.",
        lessons: ["hm-01", "hm-02", "hm-03", "hm-05", "hm-06", "hm-08"], links: [["Documentation Helm", "https://helm.sh/docs/"]] },
      { id: "do-aws", title: "Cloud AWS", desc: "Le fournisseur cloud le plus demandé : IAM, réseau, calcul (EC2, Lambda, EKS), stockage, supervision, et surtout la maîtrise des coûts.",
        skills: ["IAM et moindre privilège", "VPC et security groups", "Lambda", "budgets et alertes", "EKS (optionnel)"], project: "Une API sans serveur en Terraform, déployée par la CI sans clé (OIDC), protégée par un budget avec alertes.",
        lessons: ["aws-00", "aws-02", "aws-04", "aws-13", "aws-14", "aws-15", "aws-16", "aws-18"], links: [["AWS Skill Builder", "https://skillbuilder.aws/"]] },
      { id: "do-argocd", title: "Argo CD (GitOps)", desc: "Déployer en GitOps : Git comme source de vérité, synchronisation automatique, dérive corrigée, environnements et retour arrière.",
        skills: ["Applications Argo CD", "sync, prune, selfHeal", "Helm par environnement", "App of Apps", "retour arrière par git revert"], project: "La boutique déployée par Git en staging et en production, la CI ouvrant une pull request dans le dépôt GitOps.",
        lessons: ["ac-01", "ac-03", "ac-04", "ac-05", "ac-06", "ac-08", "ac-10"], links: [["Documentation Argo CD", "https://argo-cd.readthedocs.io/en/stable/"]] }
    ]},
    { title: "Exploitation", nodes: [
      { id: "do-obs", title: "Observabilité", desc: "Métriques, logs et traces pour comprendre un système en production, et des alertes utiles plutôt que bruyantes.",
        skills: ["Prometheus", "Grafana", "logs structurés", "OpenTelemetry"], project: "Instrumenter l'API, exposer /metrics, un tableau Grafana et une alerte sur le taux d'erreurs.",
        lessons: ["pm-00", "ex-01", "ex-02", "ex-03", "pm-01", "pm-02", "ex-04", "pm-03", "pm-05", "gf-00", "gf-01", "gf-02", "gf-03", "gf-04", "gf-06"], links: [["Prometheus", "https://prometheus.io/docs/introduction/overview/"], ["OpenTelemetry", "https://opentelemetry.io/docs/"]] },
      { id: "do-sec", title: "DevSecOps", desc: "Sécurité intégrée au pipeline : scans de dépendances et d'images, secrets hors du code, moindre privilège.",
        skills: ["scan d'images (Trivy)", "gestion des secrets", "moindre privilège", "OWASP Top 10"], project: "Ajouter un scan Trivy au pipeline qui bloque les vulnérabilités critiques.",
        lessons: ["ci-11", "ci-12", "ci-24"], links: [["Trivy", "https://trivy.dev/"], ["OWASP Top 10", "https://owasp.org/www-project-top-ten/"]] },
      { id: "do-sre", title: "Fiabilité (SRE)", desc: "SLI, SLO et budget d'erreur, gestion d'incidents, postmortems sans blâme, réduction du travail manuel.",
        skills: ["SLI / SLO", "budget d'erreur", "runbooks", "postmortems"], project: "Définir 2 SLO pour ton API et un runbook d'incident.",
        lessons: ["ex-06", "ex-07", "pm-06"], links: [["Google SRE Book", "https://sre.google/sre-book/table-of-contents/"]] }
    ]},
    { title: "Projet fil rouge", nodes: [
      { id: "do-fil-rouge", title: "La chaîne complète", desc: "Les outils du parcours assemblés : Ansible prépare la CI, Jenkins construit l'image Docker, Argo CD déploie le chart Helm sur kind, Prometheus et Grafana surveillent ; EKS en option payante. Cahier des charges et jalons dans le projet « Fil rouge » en bas de page.",
        skills: ["Ansible → Jenkins → Docker", "GitOps : Helm et Argo CD", "Prometheus, Alertmanager, Grafana", "retour arrière par git revert", "EKS (optionnel)"], project: "Un commit sur l'API arrive en staging sans commande manuelle, surveillé, avec un retour arrière chronométré.",
        lessons: ["an-06", "jk-08", "dk-06", "hm-05", "ac-05", "ac-10", "pm-03", "gf-05", "aws-16"], links: [["Documentation Argo CD", "https://argo-cd.readthedocs.io/en/stable/"], ["kind", "https://kind.sigs.k8s.io/"]] }
    ]}
  ],
  certs: ["Certified Kubernetes Administrator (CKA)", "HashiCorp Terraform Associate", "AWS Certified DevOps Engineer – Professional"],
  portfolio: "Le projet fil rouge : une app conteneurisée, construite par Jenkins, déployée en GitOps par Argo CD sur Kubernetes, surveillée avec Prometheus et Grafana. Un README qui explique l'architecture vaut autant que le code."
},
{
  id: "cloud", name: "Cloud", kicker: "Concevoir pour l'échelle",
  intro: "Les services cœur d'un fournisseur cloud, puis l'architecture, la sécurité et les coûts. Exemples AWS, avec les équivalents Azure et GCP.",
  stages: [
    { title: "Concepts", nodes: [
      { id: "cl-concepts", title: "Modèles et vocabulaire", desc: "IaaS, PaaS, SaaS, régions et zones de disponibilité, élasticité, modèle de responsabilité partagée, paiement à l'usage.",
        skills: ["IaaS / PaaS / SaaS", "régions et AZ", "responsabilité partagée", "CapEx vs OpEx"], project: "Comparer sur une page le coût d'une VM 24/7 et d'une fonction serverless pour la même charge.",
        lessons: ["aws-00", "aws-01"], links: [["AWS Skill Builder", "https://skillbuilder.aws/"], ["Microsoft Learn Azure", "https://learn.microsoft.com/fr-fr/training/azure/"]] },
      { id: "cl-iam", title: "Identités et accès (IAM)", desc: "Utilisateurs, rôles, politiques, MFA, moindre privilège. La première chose à bien configurer sur un compte.",
        skills: ["rôles vs utilisateurs", "politiques JSON", "MFA", "moindre privilège"], project: "Un rôle IAM qui ne peut lire qu'un seul bucket, testé avec un accès refusé ailleurs.",
        lessons: ["ci-12", "aws-02", "aws-03"], links: [["AWS IAM", "https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction.html"]] }
    ]},
    { title: "Services cœur", nodes: [
      { id: "cl-compute", title: "Calcul", desc: "Machines virtuelles, conteneurs managés, fonctions serverless. Choisir selon la charge, le démarrage et le coût.",
        skills: ["EC2 / Azure VM / Compute Engine", "Lambda / Azure Functions / Cloud Run", "auto-scaling"], project: "Une fonction serverless déclenchée par l'arrivée d'un fichier dans un bucket.",
        lessons: ["aws-06", "aws-07", "aws-13"], links: [["AWS Lambda", "https://docs.aws.amazon.com/lambda/latest/dg/welcome.html"]] },
      { id: "cl-storage", title: "Stockage et bases de données", desc: "Stockage objet, bloc et fichier ; bases relationnelles managées et NoSQL ; sauvegardes et cycles de vie.",
        skills: ["S3 / Blob Storage / Cloud Storage", "RDS / Cloud SQL", "DynamoDB / Cosmos DB", "politiques de cycle de vie"], project: "Héberger un site statique sur stockage objet derrière un CDN.",
        lessons: ["aws-08", "aws-09"], links: [["Amazon S3", "https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html"]] },
      { id: "cl-network", title: "Réseau cloud", desc: "VPC, sous-réseaux publics et privés, tables de routage, NAT, security groups, load balancers, DNS managé.",
        skills: ["VPC et CIDR", "sous-réseaux public / privé", "security groups", "load balancer"], project: "Un VPC à deux AZ : app en sous-réseau privé, load balancer en public.",
        lessons: ["aws-04", "aws-05"], links: [["Amazon VPC", "https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html"]] }
    ]},
    { title: "Architecture", nodes: [
      { id: "cl-archi", title: "Architectures résilientes", desc: "Haute disponibilité multi-AZ, découplage par files de messages, cache, reprise après sinistre (RTO / RPO).",
        skills: ["multi-AZ", "files (SQS, Pub/Sub)", "cache", "RTO / RPO"], project: "Schéma d'architecture d'une app qui survit à la perte d'une zone, avec justification de chaque choix.",
        lessons: ["aws-10"], links: [["AWS Well-Architected", "https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html"]] },
      { id: "cl-iac", title: "Déployer par le code", desc: "Toute l'infrastructure cloud décrite en Terraform ou CloudFormation, déployée par pipeline.",
        skills: ["Terraform", "CloudFormation / Bicep", "environnements dev / prod"], project: "Recréer tout ton environnement de zéro avec une seule commande.",
        lessons: ["ci-17"], links: [["Tutoriels Terraform", "https://developer.hashicorp.com/terraform/tutorials"]] }
    ]},
    { title: "Avancé", nodes: [
      { id: "cl-containers", title: "Conteneurs managés", desc: "ECS, EKS, AKS, GKE : faire tourner des conteneurs sans gérer les nœuds soi-même, ou presque.",
        skills: ["EKS / AKS / GKE", "registres (ECR, ACR)", "IAM pour pods"], project: "Déployer la même image sur un service managé et comparer coût et effort avec une VM.",
        lessons: ["aws-16"], links: [["Amazon EKS", "https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html"]] },
      { id: "cl-sec", title: "Sécurité cloud", desc: "Chiffrement au repos et en transit, gestion des clés et des secrets, journaux d'audit, détection des menaces.",
        skills: ["KMS", "Secrets Manager / Key Vault", "CloudTrail", "chiffrement"], project: "Activer les journaux d'audit et une alerte sur une connexion root.",
        lessons: ["aws-17"], links: [["AWS Security", "https://docs.aws.amazon.com/security/"]] },
      { id: "cl-finops", title: "FinOps", desc: "Visibilité et maîtrise des coûts : tags, budgets, alertes, instances réservées, arrêt automatique des environnements de dev.",
        skills: ["tags de coûts", "budgets et alertes", "rightsizing", "Savings Plans"], project: "Un budget avec alerte à 80 % et un script qui arrête les VM de dev la nuit.",
        lessons: ["aws-11", "aws-14", "aws-15"], links: [["FinOps Foundation", "https://www.finops.org/introduction/what-is-finops/"]] }
    ]}
  ],
  certs: ["AWS Certified Cloud Practitioner", "AWS Certified Solutions Architect – Associate", "Microsoft Azure Fundamentals (AZ-900)", "Microsoft Azure Administrator (AZ-104)"],
  portfolio: "Une architecture trois tiers déployée en Terraform sur deux zones, avec CDN, base managée, alertes de coûts et un schéma d'architecture dans le README."
},
{
  id: "iot", name: "Embarqué et IoT", kicker: "Du transistor à l'objet connecté",
  intro: "L'électronique et la logique, le C des microcontrôleurs, les bus et les capteurs, un RTOS, puis l'IA embarquée : le parcours d'un ingénieur firmware ou IoT.",
  stages: [
    { title: "Électronique et logique", nodes: [
      { id: "ei-elec", title: "Électronique de base", desc: "Loi d'Ohm, puissance, diviseurs, condensateurs, LED, transistors et MOSFET en commutation, alimentations. Savoir dimensionner sans rien griller.",
        skills: ["loi d'Ohm", "diviseur de tension", "MOSFET logic level", "régulateurs", "autonomie sur batterie"], project: "Dimensionner et monter sur plaque d'essai une LED et un moteur commandés par un microcontrôleur, mesures au multimètre à l'appui.",
        lessons: ["el-01", "el-05", "el-07", "el-09", "el-11"], links: [["Simulateur Falstad", "https://www.falstad.com/circuit/"]] },
      { id: "ei-logique", title: "Logique numérique", desc: "Portes, complément à deux, bascules, registres, compteurs, machines à états : ce qui se passe sous le microcontrôleur.",
        skills: ["algèbre de Boole", "complément à deux", "bascules et registres", "machines à états"], project: "Câbler dans Logisim un compteur modulo 10 relié à un afficheur 7 segments.",
        lessons: ["ln-04", "ln-07", "ln-08", "ln-09"], links: [["Nand to Tetris", "https://www.nand2tetris.org/"]] }
    ]},
    { title: "Programmer le microcontrôleur", nodes: [
      { id: "ei-c", title: "C embarqué", desc: "Types à largeur fixe, masques de bits, pointeurs, structures de registres et volatile. Lire et écrire un registre sans rien casser.",
        skills: ["stdint.h", "masques de bits", "pointeurs", "volatile", "registres CMSIS"], project: "Faire clignoter une LED sur un STM32 ou un Raspberry Pi Pico en écrivant directement dans les registres, sans bibliothèque.",
        lessons: ["em-02", "em-03", "em-04", "em-05"], links: [["Wokwi", "https://wokwi.com/"], ["Raspberry Pi Pico : documentation", "https://www.raspberrypi.com/documentation/microcontrollers/"]] },
      { id: "ei-periph", title: "Périphériques et interruptions", desc: "GPIO et anti-rebond, timers et routines d'interruption, PWM, convertisseur analogique-numérique, sans jamais bloquer.",
        skills: ["GPIO", "timers", "ISR", "PWM", "ADC"], project: "Un variateur : un potentiomètre lu par l'ADC règle la luminosité d'une LED en PWM, un bouton change de mode.",
        lessons: ["em-06", "em-07", "em-08", "em-09"], links: [["ESP-IDF", "https://docs.espressif.com/projects/esp-idf/"]] },
      { id: "ei-rust", title: "Rust embarqué", desc: "La même sûreté mémoire que sur un PC, sans système d'exploitation : possession et emprunts appliqués aux périphériques, no_std, puis Embassy pour l'asynchrone sur microcontrôleur. De plus en plus demandé pour le firmware critique.",
        skills: ["possession et emprunts", "Result plutôt que codes d'erreur", "no_std", "embedded-hal", "Embassy", "probe-rs"], project: "Réécrire en Rust le clignotant et le variateur PWM sur un Raspberry Pi Pico avec Embassy, flashés avec probe-rs.",
        lessons: ["rs-04", "rs-05", "rs-08", "rs-10", "rs-14"], links: [["The Embedded Rust Book", "https://docs.rust-embedded.org/book/"], ["Embassy", "https://embassy.dev/"]] }
    ]},
    { title: "Communiquer", nodes: [
      { id: "ei-bus", title: "Bus et capteurs", desc: "UART et tampon circulaire, I2C, SPI ; lire une datasheet ; déboguer à l'analyseur logique.",
        skills: ["UART", "I2C", "SPI", "datasheets", "analyseur logique"], project: "Lire un capteur I2C (BME280) et envoyer ses mesures sur la liaison série, trames vérifiées à l'analyseur logique.",
        lessons: ["em-10", "em-11", "em-14", "em-15"], links: [["PulseView (sigrok)", "https://sigrok.org/wiki/PulseView"]] },
      { id: "ei-iot", title: "Objets connectés", desc: "Wi-Fi et Bluetooth Low Energy, MQTT, sécurité des communications (TLS, identité de l'appareil), mises à jour à distance.",
        skills: ["MQTT", "BLE", "TLS", "mises à jour OTA"], project: "Un ESP32 publie ses mesures en MQTT vers un tableau de bord, avec reconnexion automatique et mise à jour à distance.",
        links: [["MQTT", "https://mqtt.org/"], ["AWS IoT Core", "https://docs.aws.amazon.com/iot/"]] }
    ]},
    { title: "Systèmes", nodes: [
      { id: "ei-rtos", title: "Temps réel et énergie", desc: "Super-boucle et ordonnancement, FreeRTOS (tâches, files, mutex), veille profonde, watchdog.",
        skills: ["FreeRTOS", "files et mutex", "inversion de priorité", "veille profonde", "watchdog"], project: "Porter le projet capteur sur FreeRTOS avec trois tâches et mesurer la consommation en veille.",
        lessons: ["em-12", "em-13"], links: [["FreeRTOS", "https://www.freertos.org/"]] },
      { id: "ei-pcb", title: "Conception de cartes", desc: "Schéma, empreintes, routage et fabrication avec KiCad ; prototypage dans Wokwi.",
        skills: ["KiCad", "ERC / DRC", "plan de masse", "Gerber"], project: "Dessiner et faire fabriquer la carte du capteur connecté (LDO, microcontrôleur, connecteur SWD).",
        lessons: ["em-16"], links: [["KiCad", "https://www.kicad.org/"]] }
    ]},
    { title: "IA embarquée", nodes: [
      { id: "ei-tinyml", title: "TinyML", desc: "Un modèle entraîné en Keras, quantifié en int8, converti en LiteRT et exécuté sur microcontrôleur.",
        skills: ["quantification int8", "LiteRT", "LiteRT for Microcontrollers", "CMSIS-NN"], project: "Reconnaître trois gestes avec l'accéléromètre d'une carte, le modèle tournant sur la carte elle-même.",
        lessons: ["dl-17", "dl-18", "dl-20", "em-17"], links: [["LiteRT (Google AI Edge)", "https://ai.google.dev/edge/litert"]] }
    ]}
  ],
  certs: ["IPC CID (Certified Interconnect Designer), pour la conception de circuits imprimés", "AWS Certified Solutions Architect – Associate, pour la partie cloud des objets connectés"],
  portfolio: "Un objet connecté complet : carte dessinée dans KiCad, firmware en C sans bibliothèque lourde (interruptions, bus, veille), mesures publiées en MQTT, et si possible un modèle TinyML. Montre les mesures à l'oscilloscope et la consommation : c'est ce qui distingue un ingénieur firmware."
},
{
  id: "ml", name: "ML", kicker: "Des données au modèle en production",
  intro: "Les maths utiles, le ML classique, le deep learning, puis le MLOps et les applications LLM.",
  stages: [
    { title: "Maths et outils", nodes: [
      { id: "ml-python", title: "Python pour la data", desc: "Python solide, puis NumPy (calcul vectorisé), pandas (tableaux), matplotlib (graphiques), notebooks Jupyter.",
        skills: ["NumPy", "pandas", "matplotlib", "Jupyter"], project: "Explorer un jeu de données public : nettoyage, statistiques descriptives et 3 graphiques commentés.",
        lessons: ["py-07", "py-08", "py-10"], links: [["NumPy : apprendre", "https://numpy.org/learn/"], ["pandas : démarrer", "https://pandas.pydata.org/docs/getting_started/index.html"]] },
      { id: "ml-maths", title: "Les maths utiles", desc: "Algèbre linéaire (vecteurs, matrices, valeurs propres, SVD), dérivées partielles, gradient et règle de la chaîne, probabilités, Bayes et maximum de vraisemblance.",
        skills: ["algèbre linéaire", "SVD", "gradient", "probabilités", "maximum de vraisemblance"], project: "Résoudre une régression linéaire de trois façons avec NumPy seulement : équation normale, SVD, descente de gradient.",
        lessons: ["ma-01", "ma-02", "ma-03", "ma-04", "ma-05", "ma-06", "ma-07", "ma-08", "ma-09"], links: [["3Blue1Brown : algèbre linéaire", "https://www.3blue1brown.com/topics/linear-algebra"], ["Mathematics for Machine Learning (livre gratuit)", "https://mml-book.github.io/"]] }
    ]},
    { title: "ML classique", nodes: [
      { id: "ml-supervised", title: "Apprentissage supervisé", desc: "Régression et classification : régression linéaire et logistique, arbres, forêts aléatoires, gradient boosting.",
        skills: ["scikit-learn", "régression / classification", "forêts aléatoires", "XGBoost / LightGBM"], project: "Le jalon J1 du fil rouge (page Projets) : un modèle de scoring sur German Credit, comparé à une référence, avec un seuil fixé par les coûts.",
        lessons: ["mc-01", "sk-01", "mc-02", "mc-08", "mc-09", "mc-10", "mc-11", "sk-02", "mc-12", "mc-13", "mc-14", "sk-06", "mc-15", "mc-16", "mc-17", "mc-32"], links: [["Guide scikit-learn", "https://scikit-learn.org/stable/user_guide.html"], ["Google ML Crash Course", "https://developers.google.com/machine-learning/crash-course"]] },
      { id: "ml-eval", title: "Évaluation et validation", desc: "Métriques de régression et de classification (ROC, précision-rappel, log-loss), seuil selon les coûts, calibration, stratégies de validation croisée (groupes, temps, imbriquée), recherche d'hyperparamètres, interprétabilité (permutation, dépendance partielle, SHAP), fuites de données.",
        skills: ["validation croisée", "ROC / précision-rappel", "calibration", "recherche d'hyperparamètres", "SHAP", "fuites de données"], project: "Montrer sur un jeu déséquilibré pourquoi l'exactitude seule est trompeuse.",
        lessons: ["mc-23", "sk-03", "mc-24", "mc-25", "sk-05", "mc-26", "mc-27", "mc-28", "sk-07", "mc-07", "mc-33"], links: [["Kaggle Learn", "https://www.kaggle.com/learn"]] },
      { id: "ml-features", title: "Préparation des données", desc: "Valeurs manquantes et aberrantes, encodage (one-hot, ordinal, target encoding), mise à l'échelle et création de variables, sélection de variables, classes déséquilibrées, pipelines scikit-learn sans fuite.",
        skills: ["pipelines", "encodage", "feature engineering", "valeurs manquantes", "classes déséquilibrées"], project: "Un Pipeline scikit-learn qui va des données brutes à la prédiction, sans fuite.",
        lessons: ["mc-03", "mc-04", "mc-05", "sk-04", "mc-06", "mc-07", "sk-07"], links: [["Prétraitement scikit-learn", "https://scikit-learn.org/stable/modules/preprocessing.html"]] },
      { id: "ml-unsupervised", title: "Apprentissage non supervisé", desc: "Grouper sans étiquettes (k-means, clustering hiérarchique, DBSCAN, mélanges gaussiens), réduire la dimension (PCA, t-SNE, UMAP) et détecter les anomalies (Isolation Forest).",
        skills: ["k-means", "DBSCAN", "PCA", "t-SNE / UMAP", "détection d'anomalies"], project: "Segmenter les clients d'un jeu de prêts, nommer les segments, puis repérer les demandes anormales et les faire vérifier.",
        lessons: ["mc-18", "mc-19", "mc-20", "mc-21", "mc-22"], links: [["Clustering avec scikit-learn", "https://scikit-learn.org/stable/modules/clustering.html"]] },
      { id: "ml-timeseries", title: "Séries temporelles", desc: "Stationnarité, autocorrélation et décomposition ; ARIMA et SARIMA contre les prévisions naïves ; variables de retard et validation walk-forward avec scikit-learn.",
        skills: ["ACF / PACF", "ARIMA / SARIMA", "statsmodels", "walk-forward"], project: "Prévoir une série mensuelle publique sur un an, contre la naïve saisonnière, avec des intervalles de prévision.",
        lessons: ["mc-29", "mc-30", "mc-31"], links: [["statsmodels : séries temporelles", "https://www.statsmodels.org/stable/tsa.html"], ["Forecasting: Principles and Practice (livre gratuit)", "https://otexts.com/fpp3/"]] }
    ]},
    { title: "Deep learning", nodes: [
      { id: "ml-nn", title: "Réseaux de neurones", desc: "Neurones, couches, activations, rétropropagation écrite à la main, puis Keras : initialisation, optimiseurs et planification du taux d'apprentissage, BatchNorm et LayerNorm, décroissance des poids et augmentation de données.",
        skills: ["rétropropagation", "Keras", "initialisation He / Glorot", "Adam / AdamW", "BatchNorm / LayerNorm", "régularisation"], project: "Le jalon J2 du fil rouge (page Projets) : un réseau tabulaire à plongements sur German Credit, comparé à la régression logistique du jalon J1 sur les mêmes plis.",
        lessons: ["dl-01", "dl-02", "dl-03", "dl-04", "dl-05", "dl-06", "dl-07", "dl-08", "dl-10", "dl-11", "dl-12", "dl-21", "dl-22", "dl-23", "dl-24", "dl-35", "dl-36", "dl-37", "dl-38", "dl-09"],
        links: [["Guides Keras", "https://keras.io/guides/"], ["Dive into Deep Learning (livre gratuit)", "https://d2l.ai/"]] },
      { id: "ml-seq", title: "Séquences : RNN, LSTM, attention", desc: "Réseaux récurrents et rétropropagation dans le temps, LSTM et GRU, plongements de mots et classification de texte, mécanisme d'attention et information de position.",
        skills: ["RNN / BPTT", "LSTM / GRU", "plongements", "attention"], project: "Classer des avis clients où l'ordre des mots compte, en comparant sac de mots, LSTM et auto-attention avec positions.",
        lessons: ["dl-28", "dl-29", "dl-30", "dl-31"], links: [["Understanding LSTM Networks (C. Olah)", "https://colah.github.io/posts/2015-08-Understanding-LSTMs/"]] },
      { id: "ml-gen", title: "Modèles génératifs et graphes", desc: "Autoencodeurs (compression, débruitage, anomalies) et VAE, GAN, modèles de diffusion, réseaux de neurones sur graphes.",
        skills: ["autoencodeur", "VAE", "GAN", "diffusion", "GNN"], project: "Détecter des pièces anormales par l'erreur de reconstruction d'un autoencodeur, avec un seuil fixé sur une validation.",
        lessons: ["dl-32", "dl-33", "dl-34"], links: [["Keras : exemples génératifs", "https://keras.io/examples/generative/"]] },
      { id: "ml-arch", title: "CNN et transformers", desc: "Convolutions pour l'image (pas, champ récepteur, pooling global), API fonctionnelle et connexions résiduelles, détection d'objets et segmentation, attention et transformers pour le texte, transfert d'apprentissage et fine-tuning.",
        skills: ["CNN", "attention", "transformers", "fine-tuning"], project: "Fine-tuner un petit modèle pré-entraîné sur une tâche de classification de texte.",
        lessons: ["dl-13", "dl-14", "dl-25", "dl-26", "dl-27"], links: [["Hugging Face Learn", "https://huggingface.co/learn"]] },
      { id: "ml-gpu", title: "Calcul sur GPU avec CUDA", desc: "Ce que fait la carte graphique pendant l'entraînement : grille de threads, mémoire du GPU, réduction, coalescence, et les bibliothèques (cuBLAS, cuDNN, CuPy, Triton) sur lesquelles reposent PyTorch et TensorFlow.",
        skills: ["noyaux CUDA", "mémoire hôte / GPU", "mémoire partagée", "profilage nsys et ncu"], project: "Un filtre d'image sur GPU, testé contre une version CPU, avec les temps mesurés sur Colab.",
        lessons: ["cu-00", "cu-01", "cu-02", "cu-05", "cu-07", "cu-08"], links: [["CUDA C++ Programming Guide", "https://docs.nvidia.com/cuda/cuda-c-programming-guide/"]] }
    ]},
    { title: "MLOps et LLM", nodes: [
      { id: "ml-ops", title: "MLOps", desc: "Suivi d'expériences, versionnage des données et des modèles, déploiement en API, surveillance de la dérive.",
        skills: ["MLflow", "FastAPI", "Docker", "dérive des données"], project: "Le jalon J4 du fil rouge (page Projets) : servir le modèle de crédit derrière une API FastAPI conteneurisée, suivie dans MLflow et surveillée contre la dérive.",
        lessons: ["mlops-01", "mlops-02", "mlops-03", "mlops-04", "mlops-05", "mlops-06", "mlops-07", "mlops-08", "mlops-09", "mlops-10", "mlops-11", "mlops-12", "mlops-13"],
        links: [["MLflow", "https://mlflow.org/docs/latest/index.html"], ["FastAPI (fr)", "https://fastapi.tiangolo.com/fr/"]] },
      { id: "ml-llm-base", title: "LLM : fondations", desc: "Modèles de langage et perplexité, tokenisation BPE, plongements, attention multi-têtes et masque causal, RoPE, bloc transformer, BERT, GPT et T5, un mini-GPT entraîné, lois d'échelle et dimensionnement.",
        skills: ["perplexité", "BPE", "attention", "RoPE", "transformer", "lois d'échelle"], project: "Entraîner un mini-GPT au niveau des caractères, le comparer à des n-grammes par la perplexité sur un texte jamais vu, et dimensionner la mémoire nécessaire pour servir un vrai LLM.",
        lessons: ["llm-01", "llm-02", "llm-03", "llm-04", "llm-05", "llm-06", "llm-07", "llm-08", "llm-09"],
        links: [["The Illustrated Transformer (J. Alammar)", "https://jalammar.github.io/illustrated-transformer/"], ["Hugging Face LLM Course", "https://huggingface.co/learn/llm-course"]] },
      { id: "ml-llm-train", title: "LLM : entraînement", desc: "Pré-entraînement (données, déduplication, empaquetage, taux d'apprentissage), affinage sur des instructions, alignement sur des préférences (RLHF, DPO), affinage efficace (LoRA, QLoRA).",
        skills: ["déduplication", "SFT", "DPO", "LoRA", "QLoRA"], project: "Comparer affinage complet et LoRA de plusieurs rangs sur une tâche à peu d'exemples, et retrouver l'optimum du RLHF avec DPO sur un exemple où il se calcule.",
        lessons: ["llm-10", "llm-11", "llm-12", "llm-13"],
        links: [["Documentation TRL", "https://huggingface.co/docs/trl"], ["Documentation PEFT", "https://huggingface.co/docs/peft"]] },
      { id: "ml-llm-infer", title: "LLM : inférence et service", desc: "Quantification (par tenseur, par canal, par groupes) et distillation, stratégies de décodage, cache KV, traitement par lots, débit, mémoire et coût d'un service de LLM.",
        skills: ["quantification", "décodage", "cache KV", "batching", "vLLM"], project: "Quantifier le mini-GPT en 8, 4 et 3 bits et mesurer sa perplexité, puis dimensionner un service de LLM : requêtes simultanées, débit et coût par million de jetons.",
        lessons: ["llm-14", "llm-15", "llm-16", "llm-17"],
        links: [["Documentation vLLM", "https://docs.vllm.ai/"], ["Hugging Face : stratégies de génération", "https://huggingface.co/docs/transformers/generation_strategies"]] },
      { id: "ml-llm", title: "Applications LLM", desc: "Appels d'API de modèles, RAG (recherche + génération), embeddings, évaluation, agents et outils.",
        skills: ["sorties structurées", "RAG", "agents", "MCP", "sécurité", "évaluation"], project: "Le jalon J3 du fil rouge : un assistant qui explique une décision de crédit à partir des contributions du modèle et d'une politique (RAG), vérifié par un jeu d'évaluation.",
        lessons: ["llm-18", "llm-19", "llm-20", "llm-21", "llm-22", "llm-23", "llm-24", "llm-25", "llm-26"],
        links: [["Hugging Face Learn", "https://huggingface.co/learn"], ["Documentation de l'API Claude", "https://docs.claude.com"]] }
    ]}
  ],
  certs: ["AWS Certified Machine Learning Engineer – Associate", "Google Cloud Professional Machine Learning Engineer", "Microsoft Azure AI Engineer Associate"],
  portfolio: "Un projet de bout en bout : données brutes → modèle évalué honnêtement → API déployée → suivi en production. Un notebook clair et une démo en ligne comptent beaucoup."
},
robotique
];
