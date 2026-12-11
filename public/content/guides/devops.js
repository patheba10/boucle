/* Guide « Installer les outils DevOps » (page #installer-devops) : tout ce qui ne tourne pas dans le navigateur.
   Windows d'abord (WSL 2), puis Linux et macOS. Uniquement des options gratuites ; les services AWS payants sont signalés. */
const R = String.raw;

export default {
  title: "Installer les outils DevOps",
  intro: R`Les simulateurs de Boucle suffisent pour apprendre les commandes. Pour les mini-projets et le projet fil rouge, il te faut les vrais outils. Tout ce qui suit est gratuit et tourne sur ton PC. Sous Windows, presque tout passe par <strong>WSL 2</strong> : les outils DevOps sont pensés pour Linux, et c'est ce que tu retrouveras en entreprise. Compte environ 16 Go de mémoire vive et 30 Go d'espace disque libres.`,
  sections: [
    {
      id: "d-wsl",
      title: "WSL 2 : Linux dans Windows",
      body: R`<p>Dans PowerShell <strong>en administrateur</strong> :</p>
~~~ps
wsl --install -d Ubuntu-24.04
~~~
<p>Redémarre, ouvre « Ubuntu » dans le menu Démarrer et choisis un nom d'utilisateur et un mot de passe Linux. Vérifie ensuite dans PowerShell que la distribution tourne bien en version 2 :</p>
~~~ps
wsl -l -v        # Ubuntu-24.04   Running   2
~~~
<p>Kubernetes, Jenkins et Prometheus consomment de la mémoire. Donne-en assez à WSL avec un fichier @@%UserProfile%\.wslconfig@@, puis @@wsl --shutdown@@ pour l'appliquer :</p>
~~~text
[wsl2]
memory=8GB
processors=4
~~~
<p>À partir d'ici, les commandes marquées « Ubuntu » se tapent dans le terminal Ubuntu (WSL). Sous Linux, tu es déjà chez toi. Sous macOS, le terminal suffit, avec <strong>Homebrew</strong> (brew.sh) pour installer les outils.</p>`
    },
    {
      id: "d-docker",
      title: "Docker",
      body: R`<p><strong>Windows</strong> : installe Docker Desktop, puis active son intégration avec Ubuntu.</p>
~~~ps
winget install -e --id Docker.DockerDesktop
~~~
<p>Au premier lancement, garde le moteur WSL 2. Dans <strong>Settings, Resources, WSL integration</strong>, active Ubuntu-24.04. La commande @@docker@@ marche alors aussi dans Ubuntu. Docker Desktop est gratuit pour un usage personnel, pour l'enseignement et pour les petites entreprises.</p>
<p><strong>Ubuntu natif</strong> (sans Docker Desktop) : suis docs.docker.com/engine/install/ubuntu, puis autorise ton utilisateur à lancer docker sans sudo :</p>
~~~bash
sudo usermod -aG docker $USER     # puis ferme et rouvre la session
~~~
<p><strong>macOS</strong> : @@brew install --cask docker@@ (Docker Desktop), ou Colima comme alternative libre.</p>
<p>Vérifie (Ubuntu ou PowerShell) :</p>
~~~bash
docker version
docker run --rm hello-world
docker compose version
~~~`
    },
    {
      id: "d-k8s",
      title: "Kubernetes en local : kubectl et kind",
      body: R`<p><strong>kind</strong> (Kubernetes in Docker) crée un cluster complet dans des conteneurs : gratuit, jetable, et c'est ce qu'utilisent beaucoup de CI. Dans Ubuntu :</p>
~~~bash
# kubectl, dernière version stable
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install -m 0755 kubectl /usr/local/bin/kubectl && rm kubectl

# kind : prends la dernière version sur kind.sigs.k8s.io (rubrique Quick Start)
curl -Lo ./kind https://kind.sigs.k8s.io/dl/latest/kind-linux-amd64
sudo install -m 0755 kind /usr/local/bin/kind && rm kind
~~~
<p>Si le lien @@latest@@ ne répond pas, remplace-le par le numéro de la dernière version publiée. Sous Windows sans WSL : @@winget install -e --id Kubernetes.kubectl@@ et @@winget install -e --id Kubernetes.kind@@. Sous macOS : @@brew install kubectl kind@@.</p>
<p>Crée un cluster et vérifie :</p>
~~~bash
kind create cluster --name boucle
kubectl get nodes          # boucle-control-plane   Ready
kubectl cluster-info
~~~
<p>Quand tu as fini : @@kind delete cluster --name boucle@@ libère la mémoire. <strong>minikube</strong> est une alternative équivalente ; Docker Desktop propose aussi un Kubernetes intégré (Settings, Kubernetes).</p>`
    },
    {
      id: "d-helm",
      title: "Helm",
      body: R`~~~bash
# Ubuntu : script d'installation officiel
curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
helm version
~~~
<p>Sous Windows sans WSL : @@winget install -e --id Helm.Helm@@. Sous macOS : @@brew install helm@@. Helm utilise le contexte courant de @@kubectl@@ : avec le cluster kind lancé, @@helm list -A@@ doit répondre sans erreur.</p>`
    },
    {
      id: "d-argocd",
      title: "Argo CD dans le cluster kind",
      body: R`<p>Argo CD s'installe <em>dans</em> le cluster. Avec le cluster kind lancé :</p>
~~~bash
kubectl create namespace argocd
kubectl apply -n argocd --server-side -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
kubectl -n argocd rollout status deploy/argocd-server
~~~
<p>Récupère le mot de passe initial de l'utilisateur @@admin@@, puis ouvre l'interface sur @@https://localhost:8443@@ (certificat auto-signé : accepte l'avertissement) :</p>
~~~bash
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d; echo
kubectl -n argocd port-forward svc/argocd-server 8443:443
~~~
<p>La CLI, dans Ubuntu :</p>
~~~bash
curl -sSL -o argocd https://github.com/argoproj/argo-cd/releases/latest/download/argocd-linux-amd64
sudo install -m 0555 argocd /usr/local/bin/argocd && rm argocd
argocd version --client
~~~
<p>Sous macOS : @@brew install argocd@@.</p>`
    },
    {
      id: "d-jenkins",
      title: "Jenkins dans un conteneur",
      body: R`<p>Pas besoin d'installer Java : l'image officielle contient tout. Le volume @@jenkins_home@@ garde la configuration et les jobs d'un redémarrage à l'autre. On publie l'interface sur le port 8081, pour laisser 8080 aux applications.</p>
~~~bash
docker run -d --name jenkins --restart unless-stopped \
  -p 8081:8080 -p 50000:50000 \
  -v jenkins_home:/var/jenkins_home \
  jenkins/jenkins:lts-jdk21
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
~~~
<p>Ouvre @@http://localhost:8081@@, colle le mot de passe, choisis « Installer les plugins suggérés » et crée ton compte administrateur. Le module Jenkins explique comment donner à un pipeline l'accès à Docker pour construire des images.</p>`
    },
    {
      id: "d-ansible",
      title: "Ansible",
      body: R`<p>Ansible ne s'installe pas comme poste de contrôle sous Windows : on l'utilise depuis Ubuntu (WSL). Avec <strong>pipx</strong>, chaque outil Python a son environnement isolé :</p>
~~~bash
sudo apt update && sudo apt install -y pipx
pipx install --include-deps ansible
pipx ensurepath          # puis ferme et rouvre le terminal
ansible --version
ansible localhost -m ping     # "ping": "pong"
~~~
<p>Sous macOS : @@brew install ansible@@. Pour t'entraîner sur des « serveurs » sans rien louer, le module Ansible cible des conteneurs Docker ou ta propre machine (@@localhost@@).</p>`
    },
    {
      id: "d-obs",
      title: "Prometheus et Grafana",
      body: R`<p>Le plus simple pour commencer : les deux avec Docker Compose. Dans un dossier @@observabilite@@, crée @@prometheus.yml@@ :</p>
~~~yaml
global:
  scrape_interval: 15s
scrape_configs:
  - job_name: prometheus
    static_configs:
      - targets: ["localhost:9090"]
~~~
<p>puis @@compose.yaml@@ :</p>
~~~yaml
services:
  prometheus:
    image: prom/prometheus
    ports: ["9090:9090"]
    volumes: ["./prometheus.yml:/etc/prometheus/prometheus.yml:ro"]
  grafana:
    image: grafana/grafana
    ports: ["3000:3000"]
    volumes: ["grafana:/var/lib/grafana"]
volumes:
  grafana:
~~~
~~~bash
docker compose up -d
~~~
<p>Prometheus répond sur @@http://localhost:9090@@ (menu Status, Targets : la cible doit être UP). Grafana répond sur @@http://localhost:3000@@ (identifiants @@admin@@ / @@admin@@ à changer au premier accès). Dans Grafana, ajoute la source de données Prometheus avec l'adresse @@http://prometheus:9090@@ : les deux conteneurs se parlent par leur nom de service.</p>
<p>Dans Kubernetes, on installe plutôt la pile complète avec Helm (modules Prometheus et projet fil rouge) :</p>
~~~bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm install monitoring prometheus-community/kube-prometheus-stack -n monitoring --create-namespace
~~~`
    },
    {
      id: "d-aws",
      title: "AWS : compte, sécurité, budget et CLI",
      body: R`<p><strong>Le compte.</strong> Depuis le 15 juillet 2025, un nouveau compte AWS choisit à l'inscription entre deux plans. Le <strong>plan gratuit</strong> donne 100 $ de crédits à l'inscription, et jusqu'à 100 $ de plus en essayant certains services. Il dure 6 mois ou jusqu'à épuisement des crédits, et rien n'est facturé tant que tu ne passes pas au plan payant. Certains services gourmands n'y sont pas accessibles. Une carte bancaire est demandée dans les deux cas. Choisis le plan gratuit pour apprendre. Ces conditions changent : vérifie-les sur aws.amazon.com/free avant de t'inscrire.</p>
<p><strong>Les trois réglages à faire avant tout le reste :</strong></p>
<ol><li><strong>MFA sur le compte racine</strong> (IAM, Security credentials) ; ensuite, on ne se connecte plus avec ce compte au quotidien.</li>
<li><strong>Un budget avec alerte e-mail</strong> : Billing and Cost Management, Budgets, modèle « Zero spend budget » (alerte dès le premier centime), ou un budget mensuel de 5 $.</li>
<li><strong>Un utilisateur de travail</strong> via IAM Identity Center, plutôt que des clés d'accès permanentes.</li></ol>
<p><strong>La CLI.</strong> Windows : @@winget install -e --id Amazon.AWSCLI@@. Ubuntu :</p>
~~~bash
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o awscliv2.zip
unzip -q awscliv2.zip && sudo ./aws/install && rm -rf aws awscliv2.zip
aws configure sso          # se connecter avec l'utilisateur Identity Center
aws sts get-caller-identity
~~~
<p>Sous macOS : @@brew install awscli@@.</p>
<p><strong>Ce qui coûte, même pour un essai.</strong> Une <strong>NAT Gateway</strong> est facturée à l'heure et au Go transféré, qu'elle serve ou non. Le plan de contrôle d'un cluster <strong>EKS</strong> est facturé à l'heure, sans compter ses nœuds EC2. Une IP élastique non attachée est facturée aussi. Les modules de Boucle font tout le parcours principal sur kind, en local ; EKS reste une étape optionnelle, avec une commande de suppression à lancer le jour même.</p>`
    },
    {
      id: "d-verifier",
      title: "Tout vérifier",
      body: R`<p>Dans Ubuntu (ou ton terminal Linux ou macOS), chaque ligne doit afficher une version sans erreur :</p>
~~~bash
docker version --format '{{.Server.Version}}'
docker compose version
kubectl version --client
kind version
helm version --short
argocd version --client --short
ansible --version | head -1
aws --version
~~~
<p>Et pour libérer la machine quand tu ne t'en sers plus :</p>
~~~bash
kind delete cluster --name boucle
docker compose down            # dans le dossier observabilite
docker stop jenkins
~~~`
    }
  ]
};
