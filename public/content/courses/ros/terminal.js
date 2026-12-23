/* Cours Robotique et ROS 2 : à quoi sert ROS 2, puis ROS 2 dans le terminal (graphe, topics, services, paramètres,
   fichiers de lancement, repères TF, rosbag2). Terminal relié au ROS 2 Jazzy simulé (lib/ros2/ros2.js). */
const R = String.raw;
const TURTLE = "turtlesim turtlesim_node";
export const rosSetup = (ros2 = {}, extra = {}) => ({ ros2: { run: [TURTLE], ...ros2 }, ...extra });
const PUB = "ros2 topic pub --once /turtle1/cmd_vel geometry_msgs/msg/Twist";

const LAUNCH_DEBUT = `launch:
- arg:
    name: vert
    default: "120"
- node:
    pkg: turtlesim
    exec: turtlesim_node
    name: sim
    namespace: turtlesim1
# Ajoute la seconde simulation (namespace turtlesim2), le paramètre background_g de la première,
# puis le nœud mimic qui recopie la tortue 1 sur la tortue 2.
`;
const LAUNCH = `launch:
- arg:
    name: vert
    default: "120"
- node:
    pkg: turtlesim
    exec: turtlesim_node
    name: sim
    namespace: turtlesim1
    param:
    - name: background_g
      value: $(var vert)
- node:
    pkg: turtlesim
    exec: turtlesim_node
    name: sim
    namespace: turtlesim2
- node:
    pkg: turtlesim
    exec: mimic
    name: mimic
    remap:
    - from: /input/pose
      to: /turtlesim1/turtle1/pose
    - from: /output/cmd_vel
      to: /turtlesim2/turtle1/cmd_vel
`;

export default [
  {
    id: "ro-00", section: "ROS 2 dans le terminal", title: "À quoi sert ROS 2 ?", xp: 40, theoryOnly: true,
    theory: R`<p><strong>Le problème.</strong> Un robot, même petit, c'est une dizaine de programmes qui doivent se parler en continu : le pilote des moteurs, celui du lidar, la caméra, la localisation, la planification, l'interface. Écrire à la main les échanges entre eux (sockets, formats, horloges, enregistrement, visualisation) prend plus de temps que le robot lui-même.</p>
<p><strong>Ce que fait ROS 2.</strong> ROS 2 (Robot Operating System) n'est pas un système d'exploitation : c'est un <em>intergiciel</em> et un ensemble d'outils. Chaque programme est un <strong>nœud</strong> ; les nœuds échangent des <strong>messages</strong> typés sur des <strong>topics</strong> (flux continus, par exemple @@/scan@@ du lidar), s'appellent par des <strong>services</strong> (question-réponse) et des <strong>actions</strong> (tâches longues avec suivi), et se règlent par des <strong>paramètres</strong>. Tout passe par DDS, un protocole réseau standard : les nœuds se découvrent seuls, sur la même machine ou entre le robot et ton PC.</p>
~~~text
  /lidar_driver ──/scan──▶ /slam ──/map──▶ /nav2 ──/cmd_vel──▶ /base_controller ──▶ moteurs
        │                                     ▲
        └──────────────/tf─────────────────────┘   (où est chaque capteur sur le robot)
~~~
<p>Autour : des milliers de paquets libres (pilotes de capteurs, Nav2 pour la navigation, MoveIt 2 pour les bras, ros2_control), des outils (RViz2 pour voir, rosbag2 pour enregistrer et rejouer, @@ros2@@ en ligne de commande) et deux langages officiels, Python (@@rclpy@@) et C++ (@@rclcpp@@).</p>
<p><strong>Sa place dans le parcours.</strong> C'est le mois 4 de la <a href="#robotique">roadmap Robotique</a> : après l'électronique, les moteurs et le bras SO-101, ROS 2 relie tout. La plupart des offres d'emploi en robotique le demandent.</p>
<p><strong>Les versions.</strong> Une distribution sort chaque année en mai ; celles des années paires sont supportées cinq ans (LTS). Ce cours utilise <strong>Jazzy Jalisco</strong> (LTS, sur Ubuntu 24.04). Les tutoriels ROS 1 (@@catkin@@, @@roscore@@, @@rosrun@@) sont d'une autre époque : ROS 1 n'est plus maintenu depuis mai 2025.</p>
<h3>Installer ROS 2 (gratuit)</h3>
<ul><li><strong>Ubuntu 24.04</strong> : les paquets officiels (@@sudo apt install ros-jazzy-desktop@@ après avoir ajouté le dépôt ROS), puis @@source /opt/ros/jazzy/setup.bash@@ dans chaque terminal, ou dans @@~/.bashrc@@.</li>
<li><strong>Windows</strong> : WSL 2 avec Ubuntu 24.04, puis les mêmes paquets ; les fenêtres (turtlesim, RViz2) s'affichent directement sous Windows 11. L'installation native Windows existe mais reste fragile.</li>
<li><strong>Partout, avec Docker</strong> : @@docker run -it --rm osrf/ros:jazzy-desktop@@ donne un terminal ROS 2 prêt à l'emploi (voir le <a href="#docker">cours Docker</a>).</li></ul>
<p>Dans ce cours, le terminal contient un ROS 2 Jazzy simulé (turtlesim, rosbag2, TF) et le Python des défis a un @@rclpy@@ à temps simulé : tout fonctionne dans le navigateur, et chaque leçon dit ce qui change sur une vraie machine.</p>`,
    quiz: [
      { q: "Un nœud publie la position du robot 50 fois par seconde, et trois autres nœuds s'en servent. Quel mécanisme ROS 2 ?", options: ["Un service", "Un topic", "Un paramètre", "Un fichier partagé"], answer: 1, explain: "Un flux continu, un éditeur, plusieurs abonnés : c'est un topic. Un service sert à une question ponctuelle qui attend une réponse." },
      { q: "Tu trouves un tutoriel qui commence par « roscore » et « catkin_make ». Que fais-tu ?", options: ["Je le suis tel quel", "C'est du ROS 1, arrêté en 2025 : je cherche l'équivalent ROS 2 (colcon, ros2 run)", "J'installe les deux", "Je passe à Python 2"], answer: 1, explain: "ROS 2 n'a pas de roscore (découverte par DDS) et se construit avec colcon." },
      { q: "Pourquoi ROS 2 plutôt que des programmes qui se parlent par sockets ?", options: ["Il est plus rapide que tout", "Messages typés, découverte automatique, outils (enregistrement, visualisation) et milliers de paquets prêts", "Il remplace Linux", "Il évite d'écrire du code"], answer: 1, explain: "On gagne l'infrastructure et l'écosystème ; le code du robot reste à écrire." }
    ]
  },
  {
    id: "ro-01", section: "ROS 2 dans le terminal", title: "Explorer un graphe ROS 2", xp: 100, lang: "sh",
    theory: R`<p>Premier réflexe dans un nouveau terminal : <strong>charger l'environnement</strong>. Sans lui, la commande @@ros2@@ n'existe pas.</p>
~~~bash
source /opt/ros/jazzy/setup.bash      # à mettre dans ~/.bashrc
ros2 node list                          # les nœuds vivants
ros2 node info /turtlesim               # ce qu'un nœud publie, écoute, propose
ros2 topic list -t                      # les topics et leur type
ros2 topic echo --once /turtle1/pose    # lire un message
ros2 topic hz /turtle1/pose             # fréquence de publication
ros2 interface show geometry_msgs/msg/Twist   # la forme d'un message
~~~
<p>Un nom de type a trois parties : <em>paquet</em>/<em>msg</em>/<em>Type</em>. @@geometry_msgs/msg/Twist@@ est la commande de vitesse universelle : @@linear.x@@ (m/s vers l'avant) et @@angular.z@@ (rad/s, rotation autour de l'axe vertical, positive vers la gauche).</p>
<p>On peut <strong>publier depuis le terminal</strong>, en YAML :</p>
~~~bash
ros2 topic pub --once /turtle1/cmd_vel geometry_msgs/msg/Twist "{linear: {x: 2.0}, angular: {z: 1.8}}"
ros2 topic pub -t 3 /turtle1/cmd_vel geometry_msgs/msg/Twist "{linear: {x: 1.0}}"   # 3 messages, à 1 Hz
~~~
<p>turtlesim applique chaque consigne pendant une seconde, puis la tortue s'arrête : c'est une sécurité que l'on retrouve sur les vrais robots (sans nouvelle consigne, on freine). Un champ mal écrit est refusé (@@'Vector3' object has no attribute 'xx'@@) ; un type différent de celui du topic n'atteint personne.</p>
<p><strong>Différence avec une vraie machine :</strong> @@turtlesim_node@@ ouvre une fenêtre et tourne dans un autre terminal ; @@echo@@ et @@hz@@ tournent jusqu'à Ctrl+C. Ici, ils s'arrêtent seuls.</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : terminal 1, @@ros2 run turtlesim turtlesim_node@@ ; terminal 2, les commandes de la leçon. @@ros2 run turtlesim turtle_teleop_key@@ dans un troisième terminal pilote la tortue au clavier, et @@rqt_graph@@ dessine le graphe.</p>`,
    quiz: [
      { q: "« ros2: command not found » dans un nouveau terminal. Cause la plus probable ?", options: ["ROS 2 n'est pas installé", "L'environnement n'est pas chargé : source /opt/ros/jazzy/setup.bash", "Le nœud est arrêté", "Il manque sudo"], answer: 1, explain: "Chaque terminal doit charger l'environnement ; on l'ajoute à ~/.bashrc pour ne plus y penser." },
      { q: "Que contient angular.z dans un Twist ?", options: ["La hauteur", "La vitesse de rotation autour de l'axe vertical, en rad/s", "L'angle absolu", "La vitesse en km/h"], answer: 1, explain: "Unités SI partout dans ROS (REP 103) : mètres, secondes, radians." }
    ],
    challenge: {
      prompt: R`<p>turtlesim tourne dans un autre terminal, mais celui-ci n'a pas encore l'environnement ROS 2.</p><ol><li>charge l'environnement Jazzy ;</li><li>trouve le nœud, ses topics et la pose de la tortue ;</li><li>amène la tortue dans le quart haut droit de la fenêtre (x et y supérieurs à 7) en publiant des commandes de vitesse.</li></ol>`,
      setup: rosSetup({ sourced: false }),
      checks: { ros2: { sourced: true, turtles: { "/turtle1": { moved: true, minX: 7, minY: 7 } } } },
      solution: ["source /opt/ros/jazzy/setup.bash", "ros2 node list", "ros2 topic list -t", "ros2 topic echo --once /turtle1/pose", "ros2 topic pub -t 2 /turtle1/cmd_vel geometry_msgs/msg/Twist \"{linear: {x: 2.0}, angular: {z: 0.8}}\"", "ros2 topic echo --once /turtle1/pose"],
      hint: "source /opt/ros/jazzy/setup.bash, puis par exemple : ros2 topic pub -t 2 /turtle1/cmd_vel geometry_msgs/msg/Twist \"{linear: {x: 2.0}, angular: {z: 0.8}}\" (deux arcs de cercle vers la gauche). Vérifie avec ros2 topic echo --once /turtle1/pose."
    }
  },
  {
    id: "ro-02", section: "ROS 2 dans le terminal", title: "Services et paramètres", xp: 100, lang: "sh",
    theory: R`<p>Un <strong>service</strong> est une question-réponse : le client envoie une requête, le serveur répond une fois. On s'en sert pour les actions ponctuelles (réinitialiser, créer, changer un réglage).</p>
~~~bash
ros2 service list -t
ros2 interface show turtlesim/srv/Spawn          # requête --- réponse
ros2 service call /spawn turtlesim/srv/Spawn "{x: 2.0, y: 2.0, theta: 0.0, name: 'chef'}"
ros2 service call /turtle1/set_pen turtlesim/srv/SetPen "{r: 255, g: 0, b: 0, width: 5, off: 0}"
ros2 service call /clear std_srvs/srv/Empty
~~~
<p>Un <strong>paramètre</strong> est un réglage d'un nœud (vitesse maximale, nom du port série, gain d'un régulateur), lisible et modifiable pendant qu'il tourne :</p>
~~~bash
ros2 param list /turtlesim
ros2 param get /turtlesim background_r
ros2 param set /turtlesim background_r 150
ros2 param dump /turtlesim > turtlesim.yaml      # sauvegarder
ros2 run turtlesim turtlesim_node --ros-args --params-file turtlesim.yaml   # recharger au démarrage
ros2 run turtlesim turtlesim_node --ros-args -p background_r:=150           # ou un seul
~~~
<p>Les paramètres sont <strong>typés</strong> : @@background_r@@ est un entier, @@150.0@@ est refusé (@@is of type {integer}, setting it to {double} is not allowed@@). Les noms de services et de topics d'une tortue commencent par son nom (@@/chef/cmd_vel@@, @@/chef/set_pen@@).</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : mêmes commandes avec turtlesim ouvert ; la couleur du fond et du trait change dans la fenêtre. @@rqt@@ propose aussi un « Service Caller » et un « Parameter Reconfigure » graphiques.</p>`,
    quiz: [
      { q: "Réinitialiser l'odométrie d'un robot : topic ou service ?", options: ["Topic", "Service : action ponctuelle qui attend une confirmation", "Paramètre", "Fichier de lancement"], answer: 1, explain: "On veut savoir si c'est fait : requête, puis réponse." },
      { q: "ros2 param set /turtlesim background_r 150.0 échoue. Pourquoi ?", options: ["150 est trop grand", "Le paramètre est déclaré entier ; 150.0 est un nombre à virgule", "Il faut sudo", "turtlesim est arrêté"], answer: 1, explain: "Les types de paramètres sont stricts ; écris 150." }
    ],
    challenge: {
      prompt: R`<p>turtlesim tourne.</p><ol><li>crée une tortue nommée @@chef@@ en x = 2, y = 2 ;</li><li>donne à @@turtle1@@ un crayon rouge pur de largeur 5 ;</li><li>passe le fond en bleu nuit : @@background_r@@ 20, @@background_g@@ 30, @@background_b@@ 80 ;</li><li>avance @@chef@@ d'un mètre vers la droite.</li></ol>`,
      setup: rosSetup(),
      checks: { ros2: { nodes: { "/turtlesim": { params: { background_r: 20, background_g: 30, background_b: 80 } } }, turtles: { "/turtle1": { pen: { r: 255, g: 0, b: 0, width: 5 } }, "/chef": { moved: true, minX: 2.9, maxX: 3.1, minY: 1.9, maxY: 2.1 } } } },
      solution: ["ros2 service call /spawn turtlesim/srv/Spawn \"{x: 2.0, y: 2.0, theta: 0.0, name: 'chef'}\"", "ros2 service call /turtle1/set_pen turtlesim/srv/SetPen \"{r: 255, g: 0, b: 0, width: 5, off: 0}\"", "ros2 param set /turtlesim background_r 20", "ros2 param set /turtlesim background_g 30", "ros2 param set /turtlesim background_b 80", "ros2 topic pub --once /chef/cmd_vel geometry_msgs/msg/Twist \"{linear: {x: 1.0}}\""],
      hint: "ros2 service call /spawn turtlesim/srv/Spawn \"{x: 2.0, y: 2.0, theta: 0.0, name: 'chef'}\" ; /turtle1/set_pen avec turtlesim/srv/SetPen ; trois ros2 param set avec des entiers ; enfin ros2 topic pub --once /chef/cmd_vel geometry_msgs/msg/Twist \"{linear: {x: 1.0}}\"."
    }
  },
  {
    id: "ro-03", section: "ROS 2 dans le terminal", title: "Fichiers de lancement", xp: 120, lang: "sh",
    theory: R`<p>Un vrai robot démarre vingt nœuds, avec leurs paramètres et leurs remappages. On ne tape pas vingt @@ros2 run@@ : on écrit un <strong>fichier de lancement</strong>. ROS 2 accepte Python, XML et YAML ; le YAML est le plus lisible :</p>
~~~yaml norun
launch:
- arg:                       # argument modifiable : ros2 launch f.launch.yaml vitesse:=0.3
    name: vitesse
    default: "0.2"
- node:
    pkg: turtlesim
    exec: turtlesim_node
    name: sim                # renomme le nœud
    namespace: atelier       # préfixe ses topics : /atelier/turtle1/pose
    param:
    - name: background_r
      value: 30
- node:
    pkg: turtlesim
    exec: mimic
    remap:                   # branche les entrées et sorties sur d'autres topics
    - from: /input/pose
      to: /atelier/turtle1/pose
~~~
<p>Trois outils pour assembler des nœuds écrits par d'autres :</p>
<ul><li>l'<strong>espace de noms</strong> (@@namespace@@) lance deux copies du même nœud sans collision ;</li>
<li>le <strong>remappage</strong> (@@remap@@) change un nom de topic sans toucher au code : @@mimic@@ lit @@/input/pose@@ et publie @@/output/cmd_vel@@, on les relie à ce qu'on veut ;</li>
<li>les <strong>arguments</strong> (@@arg@@, @@$(var nom)@@) rendent le fichier réutilisable.</li></ul>
~~~bash
ros2 launch turtlesim multisim.launch.py      # un fichier fourni par un paquet
ros2 launch ./simu.launch.yaml vert:=200      # ton fichier, avec un argument
~~~
<p>Dans un paquet, les fichiers de lancement vont dans @@launch/@@ et s'installent avec le paquet (@@ros2 launch mon_paquet robot.launch.yaml@@).</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : le même fichier ouvre deux fenêtres turtlesim ; publie sur la première tortue et regarde la seconde la suivre.</p>`,
    quiz: [
      { q: "Deux caméras identiques publient toutes deux sur image_raw. Comment les distinguer sans toucher à leur code ?", options: ["Les renommer à la main", "Les lancer dans deux espaces de noms (/cam_gauche, /cam_droite) ou remapper image_raw", "Changer leur type de message", "Impossible"], answer: 1, explain: "Namespace et remappage sont faits pour ça." }
    ],
    challenge: {
      kind: "script", file: "/home/eleve/simu.launch.yaml", editorLang: "yaml",
      run: ["ros2 launch simu.launch.yaml", PUB.replace("/turtle1/", "/turtlesim1/turtle1/") + " \"{linear: {x: 2.0}, angular: {z: -1.8}}\"", "ros2 node list"],
      checkLabel: "Lancer et piloter", checkNote: "ros2 launch, une commande de vitesse sur la tortue 1, puis la liste des nœuds", okMsg: "Bravo : un fichier, trois nœuds, et la seconde tortue copie la première.",
      prompt: R`<p>Complète @@simu.launch.yaml@@ pour lancer :</p><ul><li>deux turtlesim nommés @@sim@@, dans les espaces de noms @@turtlesim1@@ et @@turtlesim2@@ ;</li><li>sur la première, le paramètre @@background_g@@ égal à l'argument @@vert@@ ;</li><li>le nœud @@mimic@@ (paquet turtlesim), nommé @@mimic@@, qui lit la pose de la tortue 1 (@@/input/pose@@) et commande la tortue 2 (@@/output/cmd_vel@@).</li></ul>`,
      starter: LAUNCH_DEBUT,
      solution: LAUNCH,
      setup: { ros2: {} },
      tests: [{ label: "Trois nœuds, paramètre et remappages", outHas: ["/mimic", "/turtlesim1/sim", "/turtlesim2/sim"],
        checks: { ros2: { nodes: { "/turtlesim1/sim": { pkg: "turtlesim", exe: "turtlesim_node", params: { background_g: 120 } }, "/turtlesim2/sim": { pkg: "turtlesim" }, "/mimic": { exe: "mimic", remaps: { "/input/pose": "/turtlesim1/turtle1/pose", "/output/cmd_vel": "/turtlesim2/turtle1/cmd_vel" } } }, mimicSync: [["/turtlesim1/turtle1", "/turtlesim2/turtle1"]] } } }],
      hint: "Copie le bloc node de turtlesim1 pour turtlesim2. Sous le premier, param: une liste avec name: background_g et value: $(var vert). Le troisième node : pkg turtlesim, exec mimic, name mimic, et remap: deux éléments from/to."
    }
  },
  {
    id: "ro-04", section: "ROS 2 dans le terminal", title: "Repères, TF et enregistrements", xp: 110, lang: "sh",
    theory: R`<p>Le lidar voit un obstacle à 1,2 m <em>de lui</em>. Où est-il par rapport aux roues ? Par rapport à la carte ? ROS 2 répond avec <strong>TF</strong> : un arbre de <strong>repères</strong> (@@map@@ → @@odom@@ → @@base_link@@ → @@base_laser@@, @@camera_link@@…) reliés par des transformations (translation + rotation), publiées sur @@/tf@@ (mobiles) et @@/tf_static@@ (fixes).</p>
<p>Les capteurs vissés sur le châssis ont une transformation <strong>statique</strong> :</p>
~~~bash
# le lidar est 20 cm devant le centre, 15 cm plus haut
ros2 run tf2_ros static_transform_publisher --x 0.2 --z 0.15 --frame-id base_link --child-frame-id base_laser
# la caméra regarde un peu vers le bas (tangage de 0,3 rad)
ros2 run tf2_ros static_transform_publisher --x 0.1 --z 0.3 --pitch 0.3 --frame-id base_link --child-frame-id camera_link
ros2 run tf2_ros tf2_echo base_laser camera_link     # la caméra vue depuis le lidar
ros2 run tf2_tools view_frames                       # dessine l'arbre (frames_….pdf)
~~~
<p>Conventions (REP 103) : x vers l'avant, y vers la gauche, z vers le haut ; angles en radians ; roulis (x), tangage (y), lacet (z). Sur un vrai robot, ces transformations viennent du modèle URDF, publié par @@robot_state_publisher@@.</p>
<p><strong>Enregistrer pour déboguer.</strong> rosbag2 enregistre des topics pour les rejouer plus tard, sans le robot :</p>
~~~bash
ros2 bag record -o essai /scan /tf /tf_static /odom     # Ctrl+C pour arrêter
ros2 bag info essai
ros2 bag play essai
~~~`,
    setup: R`<p><strong>Sur ta machine</strong> : lance RViz2 (@@rviz2@@), règle « Fixed Frame » sur @@base_link@@ et ajoute l'affichage « TF » : les repères apparaissent en 3D.</p>`,
    quiz: [
      { q: "Le lidar est fixé sur le châssis. Quelle transformation publier ?", options: ["Une transformation dynamique sur /tf, 50 fois par seconde", "Une transformation statique (/tf_static), une seule fois", "Aucune", "Un paramètre"], answer: 1, explain: "Ce qui ne bouge pas est statique ; /tf sert à ce qui bouge (odométrie, articulations)." },
      { q: "Sur un robot ROS, l'axe y de base_link pointe :", options: ["vers l'avant", "vers la gauche", "vers le haut", "vers la droite"], answer: 1, explain: "REP 103 : x avant, y gauche, z haut." }
    ],
    challenge: {
      prompt: R`<p>Décris les capteurs du robot et enregistre l'arbre :</p><ol><li>@@base_laser@@ : 20 cm devant @@base_link@@, 15 cm plus haut ;</li><li>@@camera_link@@ : 10 cm devant, 30 cm plus haut, inclinée vers le bas d'un tangage de 0,3 rad ;</li><li>affiche la caméra vue depuis le lidar ;</li><li>enregistre @@/tf_static@@ dans un enregistrement @@capteurs@@ et affiche son résumé.</li></ol>`,
      setup: { ros2: {} },
      checks: { ros2: { tf: { "base_link>base_laser": { x: 0.2, y: 0, z: 0.15, roll: 0, pitch: 0, yaw: 0 }, "base_link>camera_link": { x: 0.1, y: 0, z: 0.3, pitch: 0.3, yaw: 0 } }, bags: { capteurs: { topics: ["/tf_static"] } } } },
      solution: ["ros2 run tf2_ros static_transform_publisher --x 0.2 --z 0.15 --frame-id base_link --child-frame-id base_laser", "ros2 run tf2_ros static_transform_publisher --x 0.1 --z 0.3 --pitch 0.3 --frame-id base_link --child-frame-id camera_link", "ros2 run tf2_ros tf2_echo base_laser camera_link", "ros2 bag record -o capteurs /tf_static", "ros2 bag info capteurs"],
      hint: "ros2 run tf2_ros static_transform_publisher --x … --z … [--pitch 0.3] --frame-id base_link --child-frame-id …, deux fois ; ros2 run tf2_ros tf2_echo base_laser camera_link ; ros2 bag record -o capteurs /tf_static puis ros2 bag info capteurs."
    }
  }
];
