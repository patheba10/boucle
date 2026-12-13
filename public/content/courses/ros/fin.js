/* Cours Robotique et ROS 2 : pièges et erreurs classiques, mini-projet, questions d'entretien. */
const R = String.raw;

export default [
  {
    id: "ro-12", section: "Pièges et entretien", title: "Pièges et erreurs classiques en robotique", xp: 70, theoryOnly: true,
    theory: R`<p>Ce qui casse le plus souvent, sur le banc comme sur le robot.</p>
<div class="qa">
<details><summary>« ros2: command not found », ou un paquet introuvable après colcon build</summary><p><strong>Cause :</strong> l'environnement n'est pas chargé dans ce terminal, ou on a oublié @@source install/setup.bash@@ après la construction. <strong>Correction :</strong> @@source /opt/ros/jazzy/setup.bash@@ dans @@~/.bashrc@@ ; après chaque @@colcon build@@, sourcer @@install/setup.bash@@ (dans un nouveau terminal de préférence).</p></details>
<details><summary>Deux machines ne se voient pas (ros2 topic list vide côté PC)</summary><p><strong>Cause :</strong> @@ROS_DOMAIN_ID@@ différent, réseau qui bloque le multicast (Wi-Fi d'école, WSL), pare-feu. <strong>Correction :</strong> même @@ROS_DOMAIN_ID@@ des deux côtés, même sous-réseau, @@ros2 doctor@@ et @@ros2 multicast receive/send@@ ; sinon un serveur de découverte Fast DDS ou Zenoh.</p></details>
<details><summary>L'abonné ne reçoit rien alors que le topic existe</summary><p><strong>Cause :</strong> nom différent (une barre oblique, un espace de noms), type différent, ou QoS incompatible : un capteur en @@BEST_EFFORT@@ et un abonné en @@RELIABLE@@. <strong>Correction :</strong> @@ros2 topic info -v@@ montre les types et les profils QoS des deux côtés ; utiliser @@qos_profile_sensor_data@@ pour les capteurs.</p></details>
<details><summary>Un callback lent bloque tout le nœud</summary><p><strong>Cause :</strong> calcul lourd ou @@time.sleep@@ dans un callback, avec l'exécuteur à un seul thread. <strong>Correction :</strong> callbacks courts ; minuteurs plutôt que @@sleep@@ ; travail lourd dans un autre nœud, ou un @@MultiThreadedExecutor@@ avec des groupes de callbacks.</p></details>
<details><summary>Le robot part dans la mauvaise direction ou les repères sont décalés dans RViz</summary><p><strong>Cause :</strong> conventions non respectées (degrés au lieu de radians, y vers la droite), transformation TF manquante ou en double, deux nœuds qui publient @@odom → base_link@@. <strong>Correction :</strong> REP 103 (SI, x avant, y gauche, z haut) ; @@view_frames@@ pour vérifier l'arbre ; un seul parent par repère.</p></details>
<details><summary>Le microcontrôleur redémarre quand les moteurs démarrent</summary><p><strong>Cause :</strong> moteurs alimentés par la même source que la logique, chute de tension, masse mal reliée. <strong>Correction :</strong> alimentation séparée pour les moteurs, masse commune, condensateurs de découplage, pilote de moteur adapté au courant de démarrage.</p></details>
<details><summary>Le PID oscille ou ne rejoint jamais la consigne</summary><p><strong>Cause :</strong> gain P trop fort, intégrale qui s'emballe pendant la saturation, dérivée sur une mesure bruitée, boucle à fréquence irrégulière. <strong>Correction :</strong> régler à partir de mesures enregistrées, anti-saturation, dérivée filtrée, @@dt@@ mesuré et boucle à fréquence fixe.</p></details>
<details><summary>Ce qui marche en simulation échoue sur le vrai robot</summary><p><strong>Cause :</strong> frottements, latence, bruit, capteurs moins bons que dans le simulateur (écart simulation-réel). <strong>Correction :</strong> ajouter du bruit et des délais en simulation, valider chaque brique sur le matériel tôt, enregistrer des rosbags réels pour rejouer les cas difficiles.</p></details>
</div>`,
    quiz: [
      { q: "Le lidar publie en BEST_EFFORT et ton abonné est en RELIABLE. Que se passe-t-il ?", options: ["Tout fonctionne", "Les profils sont incompatibles : l'abonné ne reçoit rien", "Les messages arrivent en double", "Le lidar plante"], answer: 1, explain: "Un abonné fiable exige un éditeur fiable ; ros2 topic info -v le montre." },
      { q: "Ton PC et le robot sont sur le même réseau mais ne se voient pas. Première vérification ?", options: ["Réinstaller ROS", "ROS_DOMAIN_ID identique des deux côtés et multicast autorisé", "Changer de distribution", "Redémarrer le routeur"], answer: 1, explain: "Le domaine sépare les groupes de nœuds ; la découverte DDS passe par le multicast." }
    ]
  },
  {
    id: "ro-13", section: "Pièges et entretien", title: "Mini-projet : un robot qui suit le mur", xp: 150, theoryOnly: true,
    theory: R`<p><strong>Objectif.</strong> Un robot mobile simulé qui longe un mur à distance constante, avec toute la chaîne ROS 2 : paquet Python, paramètres, fichier de lancement, enregistrement et graphique de performance. Tout est gratuit : ROS 2 Jazzy et Gazebo (ou le simulateur léger de ton choix) sur Ubuntu, WSL 2 ou Docker.</p>
<p><strong>Ce que tu construis :</strong></p>
<ol><li>un paquet @@ament_python@@ @@suivi_mur@@ avec un nœud qui lit @@/scan@@ et publie @@/cmd_vel@@ ;</li>
<li>un régulateur PID sur la distance latérale (rayons à +90°), une vitesse d'avance réduite quand un obstacle est devant ;</li>
<li>tous les réglages en paramètres (@@distance@@, @@vitesse@@, gains), dans un fichier @@config/suivi.yaml@@ ;</li>
<li>un fichier @@launch/suivi.launch.yaml@@ qui lance le simulateur, le robot (par exemple TurtleBot 3 ou 4 en simulation) et ton nœud ;</li>
<li>un rosbag d'un tour complet et un script qui trace l'erreur de distance au cours du temps ;</li>
<li>des tests @@pytest@@ du régulateur (sans ROS) et une CI GitHub Actions qui construit le paquet avec @@colcon@@ dans l'image @@ros:jazzy@@.</li></ol>
<p><strong>Liste de vérification :</strong></p>
~~~bash
colcon build --packages-select suivi_mur && source install/setup.bash
ros2 launch suivi_mur suivi.launch.yaml distance:=0.6
ros2 param set /suivi_mur kp 1.5              # réglage en direct
ros2 bag record -o tour1 /scan /cmd_vel /odom
colcon test --packages-select suivi_mur && colcon test-result --verbose
~~~
<p><strong>Pour aller plus loin :</strong> le même nœud sur un vrai robot (base à ESP32 avec micro-ROS, lidar à bas coût), une carte avec @@slam_toolbox@@, puis la navigation autonome avec Nav2.</p>`,
    practice: { title: "Montrer ton travail", body: R`<p>Dans le README : une vidéo de 30 secondes, le graphique de l'erreur de distance (moyenne et maximum), le graphe des nœuds (@@rqt_graph@@), les réglages finaux et ce qui a mal marché avant (oscillations, collisions dans les coins) avec la correction apportée.</p>` },
    quiz: [
      { q: "Pourquoi tester le régulateur avec pytest sans ROS ?", options: ["ROS ne supporte pas pytest", "La logique de décision est une fonction pure : la tester seule est rapide et fiable, ROS ne sert qu'à la brancher", "Pour éviter colcon", "C'est obligatoire"], answer: 1, explain: "Séparer le calcul de la plomberie ROS rend le code testable et réutilisable." }
    ]
  },
  {
    id: "ro-14", section: "Pièges et entretien", title: "Questions d'entretien : robotique et ROS 2", xp: 80, theoryOnly: true,
    theory: R`<p>Les questions qui reviennent en entretien pour un poste de développeur robotique ou d'ingénieur ROS. Réponds à voix haute avant d'ouvrir.</p>
<div class="qa">
<details><summary>Topic, service, action : lequel choisir ?</summary><p>Topic pour un flux continu sans réponse (capteurs, commandes de vitesse). Service pour une requête courte qui attend une réponse (réinitialiser, demander une valeur). Action pour une tâche longue, annulable, avec un retour en cours de route (aller à un point, saisir un objet).</p></details>
<details><summary>Qu'apporte DDS à ROS 2 par rapport à ROS 1 ?</summary><p>Plus de nœud central (roscore) : découverte décentralisée ; profils QoS (fiabilité, durabilité, profondeur) ; temps réel et sécurité (SROS2) mieux supportés ; plusieurs implémentations (Fast DDS, Cyclone DDS, Zenoh).</p></details>
<details><summary>Qu'est-ce que TF, et pourquoi deux topics /tf et /tf_static ?</summary><p>L'arbre des repères du robot et du monde, avec les transformations entre eux, horodatées. Ce qui est fixé sur le châssis ne change jamais : publié une fois sur /tf_static (durabilité TRANSIENT_LOCAL). Ce qui bouge (odométrie, articulations) est republié en continu sur /tf.</p></details>
<details><summary>Expliquez un PID et comment vous le réglez.</summary><p>Commande = P (erreur actuelle) + I (erreur cumulée, annule l'erreur statique) + D (variation, amortit). Réglage : P seul jusqu'à une oscillation légère, I pour l'erreur finale, D si dépassement ; bornes, anti-saturation et dérivée filtrée ; toujours sur des mesures enregistrées.</p></details>
<details><summary>Pourquoi l'odométrie dérive-t-elle, et comment la corriger ?</summary><p>Elle intègre des vitesses de roues imparfaites (glissement, diamètre, entraxe) : l'erreur s'accumule. On la fusionne avec la centrale inertielle (robot_localization, filtre de Kalman étendu) et on la recale sur la carte avec le lidar (SLAM, AMCL).</p></details>
<details><summary>Cinématique directe et inverse : différence ? Qu'est-ce qu'une singularité ?</summary><p>Directe : angles → position de l'outil (unique). Inverse : position → angles (zéro, une ou plusieurs solutions). Une singularité est une configuration (bras tendu, axes alignés) où l'on perd un degré de liberté : de petits déplacements demandent des vitesses articulaires énormes.</p></details>
<details><summary>Le robot fonctionne en simulation mais pas en vrai. Votre démarche ?</summary><p>Isoler : capteurs (rosbag réel rejoué), actionneurs (consignes simples), timing (fréquences, latences avec ros2 topic hz). Vérifier TF, unités et QoS. Ajouter bruit et retards à la simulation pour la rapprocher du réel.</p></details>
<details><summary>Raconte un bug matériel que tu as résolu.</summary><p>Méthode STAR : situation, tâche, action, résultat. Les recruteurs veulent la démarche de diagnostic (mesure au multimètre, oscilloscope, journaux) plus que le bug lui-même : garde un journal de tes pannes pendant la roadmap.</p></details>
</div>`,
    quiz: [
      { q: "Aller à un point de la carte, avec annulation possible et suivi de progression :", options: ["Topic", "Service", "Action", "Paramètre"], answer: 2, explain: "Nav2 expose justement l'action NavigateToPose." }
    ]
  }
];
