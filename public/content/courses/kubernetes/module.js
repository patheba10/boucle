/* Cours Kubernetes — leçons du gabarit de module (F4) : à quoi ça sert, pièges et erreurs classiques, mini-projet. */
import { R } from "./commun.js";

export const aQuoiCaSert = {
  id: "k8s-00", section: "Les bases", title: "À quoi sert Kubernetes ?", xp: 40, theoryOnly: true,
  theory: R`<p><strong>Le problème.</strong> Avec Docker, une application tient dans une image et démarre en une commande. Mais en production, il faut bien plus :</p>
<ul><li>faire tourner plusieurs copies sur plusieurs serveurs, et les relancer si l'une plante ou si un serveur tombe ;</li>
<li>répartir le trafic entre elles ;</li>
<li>mettre à jour sans coupure, et revenir en arrière en une commande ;</li>
<li>ajouter des copies quand la charge monte ;</li>
<li>donner à chacune sa configuration et ses secrets.</li></ul>
<p>Avec des scripts et des @@docker run@@, cela devient vite ingérable.</p>
<p><strong>Ce que fait Kubernetes.</strong> On lui décrit l'<strong>état voulu</strong> dans des manifestes YAML (« trois copies de l'image @@api:1.4@@, joignables sous le nom @@api@@, avec 256 Mo de mémoire chacune »). Ses contrôleurs comparent sans cesse cet état à la réalité et corrigent l'écart : un conteneur meurt, il est recréé ; un nœud disparaît, ses Pods repartent ailleurs. C'est la <strong>boucle de réconciliation</strong>.</p>
<p><strong>Sa place dans la chaîne :</strong></p>
<ol><li><strong>Code et build</strong> : la CI (GitHub Actions, Jenkins) construit l'image et la pousse dans un registre.</li>
<li><strong>Déploiement</strong> : on met à jour le manifeste (le tag de l'image). Directement avec @@kubectl apply@@, ou via Helm et Argo CD, qui appliquent ce qui est dans Git.</li>
<li><strong>Exécution</strong> : Kubernetes place les Pods sur les nœuds, les relie par des Services, les expose par un Ingress, les remplace progressivement à chaque version.</li>
<li><strong>Surveillance</strong> : Prometheus découvre les Pods et mesure l'application ; l'autoscaling s'appuie sur ces métriques.</li></ol>
<p><strong>L'architecture en une phrase.</strong> Un <strong>plan de contrôle</strong> (API server, etcd, scheduler, contrôleurs) décide ; des <strong>nœuds</strong> (kubelet, runtime de conteneurs, kube-proxy) exécutent. On ne parle qu'à l'API server, avec @@kubectl@@.</p>
<p><strong>Quand ne pas l'utiliser.</strong> Pour une seule petite application sur un serveur, Docker Compose ou un service managé (Cloud Run, App Runner, ECS) suffit : Kubernetes a un vrai coût d'apprentissage et d'exploitation. Il devient rentable avec plusieurs services, plusieurs équipes, et un besoin de disponibilité.</p>
<p>Dans ce cours, le terminal est relié à un cluster kind simulé. Chez toi, un vrai cluster kind est gratuit : <a href="#installer-devops">guide des outils DevOps</a>.</p>`,
  quiz: [
    { q: "Un conteneur de ton Deployment plante. Qui le remplace ?", options: ["Toi, avec kubectl run", "Le contrôleur, qui voit trois Pods voulus et deux présents, et en recrée un", "Docker Compose", "La CI"], answer: 1, explain: "C'est la boucle de réconciliation : l'état réel est ramené à l'état voulu." },
    { q: "Avec quel composant kubectl communique-t-il ?", options: ["Directement avec chaque nœud", "Avec l'API server, seul point d'entrée du cluster", "Avec etcd", "Avec le registre d'images"], answer: 1, explain: "L'API server authentifie, valide, enregistre dans etcd ; les autres composants le surveillent." },
    { q: "Une petite équipe a une seule API et une base. Kubernetes est-il le bon choix ?", options: ["Oui, toujours", "Pas forcément : Compose ou un service managé suffit souvent ; Kubernetes paie quand les services et les équipes se multiplient", "Non, Kubernetes ne gère pas les API", "Oui, c'est le seul moyen d'avoir HTTPS"], answer: 1, explain: "Savoir dire quand ne pas utiliser un outil est apprécié en entretien." }
  ]
};

export const pieges = {
  id: "k8s-13", section: "Pièges et erreurs classiques", title: "Pièges et erreurs classiques avec Kubernetes", xp: 70, theoryOnly: true,
  theory: R`<p>Les erreurs qui reviennent en revue de manifestes et en astreinte. Pour chacune : le symptôme, la cause, la correction.</p>
<div class="qa">
<details><summary>Le Service ne répond pas, alors que les Pods tournent</summary><p><strong>Cause :</strong> le sélecteur du Service ne correspond pas aux labels des Pods (@@kubectl get endpoints api@@ est vide), ou @@targetPort@@ ne vise pas le port où l'application écoute. <strong>Correction :</strong> mêmes labels partout, et des ports nommés (@@targetPort: http@@).</p></details>
<details><summary>Le Pod redémarre en boucle juste après son démarrage</summary><p><strong>Cause :</strong> une @@livenessProbe@@ qui commence avant que l'application soit prête, ou qui vérifie la base de données : un ralentissement de la base fait redémarrer toutes les API. <strong>Correction :</strong> une @@startupProbe@@ pour les démarrages lents, une liveness qui ne teste que le processus lui-même, et la readiness pour les dépendances.</p></details>
<details><summary>OOMKilled, ou un nœud qui sature</summary><p><strong>Cause :</strong> pas de @@resources@@, ou une limite mémoire trop basse. Sans @@requests@@, le scheduler place les Pods à l'aveugle et l'autoscaling n'a pas de référence. <strong>Correction :</strong> @@requests@@ mesurées et @@limits.memory@@ réaliste ; prudence avec @@limits.cpu@@, qui bride l'application même quand le nœud est libre.</p></details>
<details><summary>Une mise à jour fait tourner une autre version que prévu</summary><p><strong>Cause :</strong> @@image: api:latest@@. Le tag bouge, deux nœuds n'ont pas la même image, et @@kubectl rollout undo@@ ne revient sur rien. <strong>Correction :</strong> un tag immuable par version (@@api:1.4.2@@ ou le SHA du commit), éventuellement épinglé par empreinte.</p></details>
<details><summary>« Les Secrets sont chiffrés, non ? »</summary><p><strong>Cause :</strong> un Secret est seulement encodé en base64 : quiconque peut le lire (RBAC, sauvegarde d'etcd, dépôt Git) a la valeur. <strong>Correction :</strong> RBAC strict, chiffrement d'etcd au repos, jamais de Secret en clair dans Git : Sealed Secrets, SOPS ou External Secrets.</p></details>
<details><summary>La correction faite à la main a disparu</summary><p><strong>Cause :</strong> un @@kubectl edit@@ ou @@kubectl scale@@ en production, écrasé au déploiement suivant (ou aussitôt par Argo CD). L'état réel ne correspond plus à ce qui est dans Git. <strong>Correction :</strong> toute modification passe par le manifeste versionné.</p></details>
<details><summary>Une maintenance de nœud coupe le service</summary><p><strong>Cause :</strong> une seule réplique, ou toutes sur le même nœud, sans @@PodDisruptionBudget@@ : @@kubectl drain@@ les arrête toutes. <strong>Correction :</strong> au moins deux répliques, un PDB (@@minAvailable: 1@@), et des règles d'anti-affinité ou de répartition.</p></details>
<details><summary>Tout tourne dans le namespace default, avec les droits d'administrateur</summary><p><strong>Cause :</strong> pas de séparation entre applications ni entre environnements. <strong>Correction :</strong> un namespace par application ou équipe, des @@ResourceQuota@@, des comptes de service avec le moindre privilège (RBAC), des @@NetworkPolicy@@.</p></details>
<details><summary>L'Ingress est créé, mais rien ne répond</summary><p><strong>Cause :</strong> aucun contrôleur d'Ingress installé (ingress-nginx, Traefik), ou un @@ingressClassName@@ qui ne correspond à aucun. Un objet Ingress seul ne fait rien. <strong>Correction :</strong> installer le contrôleur, vérifier la classe, puis @@kubectl describe ingress@@.</p></details>
</div>`,
  quiz: [
    { q: "kubectl get endpoints api ne liste aucune adresse, alors que trois Pods tournent. Cause la plus probable ?", options: ["Le cluster est en panne", "Le sélecteur du Service ne correspond pas aux labels des Pods (ou les Pods ne sont pas prêts)", "Il manque un Ingress", "L'image est trop grosse"], answer: 1, explain: "Les Endpoints sont les Pods prêts qui portent les labels du sélecteur." },
    { q: "Pourquoi une livenessProbe ne doit-elle pas vérifier la base de données ?", options: ["C'est interdit par Kubernetes", "Si la base ralentit, toutes les API seraient redémarrées en boucle, ce qui aggrave la panne", "Elle serait trop lente à écrire", "La base n'a pas de port HTTP"], answer: 1, explain: "La liveness répond à « faut-il redémarrer ce processus ? », la readiness à « peut-il recevoir du trafic ? »." },
    { q: "Comment versionner un Secret dans Git sans exposer sa valeur ?", options: ["L'encoder en base64", "Le chiffrer (Sealed Secrets, SOPS) ou le référencer dans un coffre externe (External Secrets)", "Le mettre dans un ConfigMap", "Le compresser"], answer: 1, explain: "Le base64 n'est qu'un encodage, réversible par tout le monde." }
  ]
};

export const miniProjet = {
  id: "k8s-14", section: "Mini-projet", title: "Mini-projet : l'API et sa base sur un cluster kind", xp: 150, theoryOnly: true,
  theory: R`<p><strong>Objectif.</strong> Sur ta machine, gratuitement, déployer l'API conteneurisée du module Docker et sa base PostgreSQL sur un cluster kind, comme en production : plusieurs répliques, sondes, ressources, configuration, secret, Ingress, autoscaling.</p>
<p><strong>Le cluster.</strong> kind avec le port 80 publié sur ta machine, pour l'Ingress :</p>
~~~yaml norun
# kind.yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
    extraPortMappings:
      - containerPort: 80
        hostPort: 80
~~~
~~~bash
kind create cluster --name boucle --config kind.yaml
kind load docker-image api:1.0 --name boucle      # ton image locale, sans registre
~~~
<p>Installe ensuite le contrôleur ingress-nginx et metrics-server en suivant leur page « kind » (pour metrics-server dans kind, ajoute l'option @@--kubelet-insecure-tls@@).</p>
<p><strong>Ce que tu écris</strong>, dans un dossier @@k8s/@@ versionné :</p>
<ol><li>un namespace @@boutique@@ ;</li>
<li>PostgreSQL : un StatefulSet d'une réplique avec un @@volumeClaimTemplate@@, un Service, et un Secret pour le mot de passe (créé avec @@kubectl create secret@@, jamais commité en clair) ;</li>
<li>l'API : un Deployment de 3 répliques, avec une image au tag fixé, des @@requests@@ et une @@limits.memory@@, une @@readinessProbe@@ et une @@livenessProbe@@ sur @@/health@@, une configuration en ConfigMap, et le mot de passe lu depuis le Secret ;</li>
<li>un Service @@api@@ avec un port nommé, un Ingress @@boutique.localhost@@ vers ce Service ;</li>
<li>un HorizontalPodAutoscaler de 3 à 6 répliques à 70 % de CPU, et un PodDisruptionBudget @@minAvailable: 2@@.</li></ol>
<p><strong>Liste de vérification :</strong></p>
~~~bash
kubectl apply -f k8s/
kubectl -n boutique get pods,svc,ingress,hpa,pdb
curl -s http://boutique.localhost/health                          # {"status":"ok"}
kubectl -n boutique delete pod -l app=api --wait=false            # le service reste joignable
kubectl -n boutique set image deploy/api api=api:1.1 && kubectl -n boutique rollout status deploy/api
kubectl -n boutique rollout undo deploy/api                       # retour arrière
kubectl -n boutique delete pod postgres-0                         # les données survivent (volume)
~~~
<p>Quand tu as fini : @@kind delete cluster --name boucle@@.</p>
<p><strong>Pour aller plus loin :</strong> transformer ces manifestes en chart Helm (module Helm), puis les faire déployer par Argo CD (module Argo CD) : c'est le cœur du projet fil rouge DevOps.</p>`,
  practice: { title: "Montrer ton travail", body: R`<p>Dans le README : un schéma (Ingress, Service, Deployment, StatefulSet), la commande de déploiement et la sortie de @@kubectl get pods@@ pendant une mise à jour. En entretien, explique tes sondes (pourquoi la liveness ne vérifie pas la base) et tes ressources (comment tu as choisi les valeurs).</p>` },
  quiz: [
    { q: "Pourquoi un StatefulSet plutôt qu'un Deployment pour PostgreSQL ?", options: ["Il démarre plus vite", "Chaque réplique a une identité stable (postgres-0) et son propre volume, qui la suit si elle est recréée", "Les Deployment n'acceptent pas les volumes", "Pour avoir trois répliques"], answer: 1, explain: "Une base a besoin que ses données restent attachées à la même instance." },
    { q: "kind load docker-image api:1.0 sert à…", options: ["Publier l'image sur Docker Hub", "Copier l'image locale dans les nœuds du cluster kind, sans passer par un registre", "Construire l'image", "Scanner l'image"], answer: 1, explain: "Pratique en local : pas besoin de pousser l'image pour l'essayer dans kind." }
  ]
};
