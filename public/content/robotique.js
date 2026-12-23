/* Roadmap Robotique (onglet « Robotique ») : programme de six mois inspiré de l'article de Movez,
   « How to become a Robotics Engineer in 6 months (Full-Course) », reformulé et complété (ajouts marqués « Ajout Boucle »).
   Champ `guide` : blocs propres à cette roadmap (budget, matériel, sécurité, prompt, ajouts, embauche), rendus par pageRoadmap. */
export default {
  id: "robotique", name: "Robotique", kicker: "Du circuit au bras qui apprend",
  intro: "Six mois pour passer d'une LED qui clignote à un bras robotique qui apprend une tâche par imitation : électronique, moteurs et capteurs, CAO, ROS 2, contrôle et vision, puis apprentissage robotique. Tout peut commencer en simulation, sans rien acheter.",
  guide: {
    source: ["Movez, « How to become a Robotics Engineer in 6 months (Full-Course) »", "https://movez.substack.com/p/how-to-become-a-robotics-engineer"],
    rythme: "26 semaines, environ 10 à 15 heures par semaine. Chaque mois se termine par un jalon vérifiable : un circuit soudé, deux robots filmés, un bras calibré, un robot simulé qui navigue seul, un bras qui atteint un point au centimètre, puis une tâche apprise avec un taux de réussite mesuré.",
    budget: [
      { nom: "Gratuit", prix: "0 $, simulateurs", detail: "Falstad, Wokwi, Robotics Lab, Gazebo et MuJoCo sont gratuits. On apprend tous les concepts ; on rate seulement les erreurs réelles (le composant qui chauffe, la soudure froide)." },
      { nom: "Standard", prix: "≈ 339 $", detail: "Kit Arduino et fer à souder (mois 1), ESP32 (mois 2), bras SO-101 suiveur (mois 3), Raspberry Pi 4 (mois 4), bras meneur (mois 6)." },
      { nom: "Pro", prix: "≈ 553 $", detail: "Comme Standard, avec une Jetson Orin Nano Super à la place du Raspberry Pi, pour la vision et l'inférence embarquées." }
    ],
    budgetNote: "Prix relevés dans l'article (décembre 2026), hors impression 3D, livraison et taxes. Ils varient : vérifie chez le vendeur avant d'acheter.",
    materiel: [
      ["Mois 1", "Kit de démarrage Arduino Uno R3 (ELEGOO)", "≈ 43 $"],
      ["Mois 1", "Fer à souder Pinecil V2, multimètre", "≈ 26 $ + multimètre"],
      ["Mois 2", "ESP32 DevKit (ou Raspberry Pi Pico)", "≈ 4 à 5 $"],
      ["Mois 2", "Pilotes de moteur TB6612FNG ou DRV8833, capteurs HC-SR04, VL53L0X, MPU-6050 ou BNO085", "quelques dollars chacun"],
      ["Mois 3", "Bras SO-101 suiveur (pièces, impression en plus)", "≈ 122 $"],
      ["Mois 4", "Raspberry Pi 4 (optionnel), l'ESP32 restant contrôleur moteurs", "≈ 35 à 75 $"],
      ["Mois 6", "Bras SO-101 meneur, pour enregistrer des démonstrations", "≈ 108 $"]
    ],
    securite: [
      "Jamais de 5 V sur une broche 3,3 V : l'ESP32 et le Raspberry Pi ne tolèrent pas plus de 3,6 V. Adaptateur de niveau entre les deux mondes.",
      "Jamais un moteur sur une broche logique : toujours un pilote (pont en H) et une alimentation séparée.",
      "Toujours une résistance de limitation devant une LED, et une diode de roue libre sur une charge inductive (relais, moteur sans pilote).",
      "Une masse commune entre la carte, le pilote et l'alimentation des moteurs, sinon les signaux n'ont pas de référence.",
      "Batteries lithium : chargeur adapté, jamais percées ni court-circuitées, stockées dans un sac ignifuge, surveillées pendant la charge.",
      "Un bras ou un robot mobile peut blesser : bouton d'arrêt d'urgence ou coupure d'alimentation à portée de main, vitesses réduites pour les essais."
    ],
    prompt: `Tu es mon binôme de laboratoire pour un programme de robotique de 26 semaines.
Je débute. Mois en cours : <1 à 6>. Mon matériel : <liste, ou « simulateurs seulement »>.
Règles :
1. Avant d'expliquer, demande-moi ce que je pense qu'il va se passer, puis corrige-moi.
2. Pour tout circuit, précise : la broche, le niveau de tension (3,3 V ou 5 V), le chemin du courant jusqu'à la masse, et ce qui risque de griller.
3. Si je colle du code, explique-le ligne par ligne simplement, puis propose UNE modification à faire pour voir ce qui casse.
4. Rappelle toujours la sécurité : 5 V sur une broche 3,3 V, moteur sur une broche logique, résistance manquante, masse non commune, batteries lithium.
5. Termine chaque réponse par un exercice de 10 minutes.`,
    ajouts: [
      ["PlatformIO", "Compiler, téléverser et tester le code des microcontrôleurs depuis VS Code et la CI, au lieu de l'IDE Arduino seul.", "https://docs.platformio.org/"],
      ["micro-ROS", "Faire de l'ESP32 un vrai nœud ROS 2 (topics et services sur le microcontrôleur) au lieu d'un protocole série maison.", "https://micro.ros.org/"],
      ["Docker pour ROS 2", "Une image par robot : la même installation ROS 2 sur ton PC, le Raspberry Pi et la CI. Réutilise le cours Docker.", "https://hub.docker.com/_/ros"],
      ["RViz2, Foxglove et rosbag2", "Voir ce que le robot perçoit, enregistrer une séance puis la rejouer pour déboguer sans le robot.", "https://docs.foxglove.dev/"],
      ["BehaviorTree.CPP", "Les arbres de comportement qui orchestrent Nav2 et la plupart des robots de service : plus lisibles qu'une machine à états géante.", "https://www.behaviortree.dev/"],
      ["AprilTag", "Des marqueurs imprimés pour localiser un objet ou calibrer une caméra au millimètre, avant de passer aux réseaux de neurones.", "https://april.eecs.umich.edu/software/apriltag"],
      ["Webots", "Un simulateur libre, simple à installer sur Windows, avec des robots prêts à l'emploi : utile si Gazebo résiste.", "https://cyberbotics.com/doc/guide/index"],
      ["CI pour ROS 2 (industrial_ci)", "Construire et tester chaque paquet à chaque push, comme dans une équipe robotique professionnelle.", "https://github.com/ros-industrial/industrial_ci"]
    ],
    embauche: [
      "Une page portfolio avec six projets : pour chacun une courte vidéo, un graphique ou un tableau de mesures réelles, et quelques lignes sur ce qui a cassé.",
      "Un schéma de câblage propre, un jeu de données public sur le Hugging Face Hub, et un long billet sur le bogue le plus difficile.",
      "Les recruteurs en robotique demandent surtout comment tu as diagnostiqué une panne : garde un journal de tes échecs dès le premier mois.",
      "La plupart des postes sont sur site (laboratoires, usines, entrepôts) : regarde les entreprises de ta région autant que les grands noms.",
      "Les hackathons de robotique et les compétitions étudiantes (Eurobot, robots autonomes de l'université) comptent comme expérience."
    ]
  },
  stages: [
    { title: "Mois 1 · Circuits, soudure, Python et Git", nodes: [
      { id: "rb-circuits", title: "Circuits de base", desc: "Loi d'Ohm, résistance d'une LED, diviseur de tension, résistance de tirage, PWM, niveaux logiques. On simule d'abord, puis on câble sur une plaque d'essai et on compare les mesures à la théorie.",
        skills: ["loi d'Ohm", "diviseur de tension", "pull-up / pull-down", "PWM", "niveaux 3,3 V et 5 V"], project: "Six circuits simulés puis câblés, chaque mesure au multimètre comparée au calcul.",
        lessons: ["el-01", "el-03", "el-05", "el-07"], links: [["Falstad (simulateur)", "https://www.falstad.com/circuit/"], ["Wokwi", "https://wokwi.com/"], ["Robotics Lab (cartes en 3D)", "https://robotics-lab-app.vercel.app/"]] },
      { id: "rb-soudure", title: "Souder et mesurer", desc: "Souder proprement sur une carte perforée, trouver une panne au multimètre (continuité, tension, résistance), lire un composant avant de le brancher.",
        skills: ["soudure", "multimètre", "carte perforée", "recherche de panne"], project: "Un circuit soudé sur carte perforée qui fonctionne du premier coup, photographié recto verso.",
        lessons: ["em-15"], links: [["Adafruit : guide de la soudure", "https://learn.adafruit.com/adafruit-guide-excellent-soldering"]] },
      { id: "rb-python-git", title: "Python, terminal et Git", desc: "Le langage des outils robotiques (ROS 2, LeRobot, OpenCV), le terminal Linux sur lequel tourne le robot, et Git pour versionner chaque essai.",
        skills: ["Python", "shell Linux", "Git et GitHub", "scripts d'analyse"], project: "Un dépôt avec un script Python qui analyse tes mesures et au moins cinq commits.",
        lessons: ["py-01", "py-09", "lx-01", "lx-10", "git-01", "git-08"], links: [["CS50 Python", "https://cs50.harvard.edu/python/"], ["The Missing Semester", "https://missing.csail.mit.edu/"], ["Learn Git Branching", "https://learngitbranching.js.org/"]] }
    ]},
    { title: "Mois 2 · Moteurs, capteurs et rétroaction", nodes: [
      { id: "rb-mcu", title: "Microcontrôleurs : ESP32 et Pico", desc: "Entrées et sorties, conversion analogique-numérique, PWM, liaison série, adaptation de niveau. Le même programme porté d'une carte à l'autre. Ajout Boucle : PlatformIO pour compiler et tester comme un projet logiciel.",
        skills: ["GPIO", "ADC", "PWM", "liaison série", "PlatformIO"], project: "Le même programme sur l'Uno et l'ESP32, avec les différences notées (tension, broches, résolution de l'ADC).",
        lessons: ["em-06", "em-07", "em-08", "em-09", "em-10"], links: [["Random Nerd Tutorials : ESP32", "https://randomnerdtutorials.com/getting-started-with-esp32/"], ["Exemples Arduino", "https://docs.arduino.cc/built-in-examples/"], ["PlatformIO", "https://docs.platformio.org/"]] },
      { id: "rb-moteurs", title: "Moteurs, ponts en H et encodeurs", desc: "Piloter un moteur à courant continu par un pont en H (L298N pour apprendre, TB6612FNG ou DRV8833 pour construire), lire un encodeur, trouver la zone morte, découvrir la commande vectorielle avec SimpleFOC.",
        skills: ["pont en H", "MOSFET", "encodeurs", "zone morte", "SimpleFOC"], project: "La courbe vitesse en fonction du rapport cyclique PWM, zone morte comprise.",
        lessons: ["ro-07", "el-08", "el-09", "em-08"], links: [["SimpleFOC", "https://docs.simplefoc.com/"], ["DroneBot Workshop", "https://dronebotworkshop.com/"]] },
      { id: "rb-capteurs", title: "Capteurs, filtrage et commande proportionnelle", desc: "Distance (HC-SR04, VL53L0X), centrale inertielle (MPU-6050, BNO085) sur I2C, filtre complémentaire puis Kalman, et une première boucle de commande proportionnelle.",
        skills: ["I2C", "centrale inertielle", "filtre de Kalman", "commande P"], project: "Deux robots filmés : un suiveur de ligne et un robot qui garde sa distance au mur.",
        lessons: ["ro-08", "ro-09", "em-11", "em-14"], links: [["Kalman and Bayesian Filters in Python", "https://rlabbe.github.io/Kalman-and-Bayesian-Filters-in-Python/"], ["Coursera : Embedding Sensors and Motors", "https://www.coursera.org/specializations/embedding-sensors-motors"]] }
    ]},
    { title: "Mois 3 · CAO, circuits imprimés et bras à six moteurs", nodes: [
      { id: "rb-cao", title: "CAO et impression 3D", desc: "Concevoir une pièce, tenir compte des tolérances d'impression, itérer : support de moteur, doigts de pince. Onshape ou Fusion (licence personnelle gratuite), FreeCAD en libre.",
        skills: ["esquisses et contraintes", "tolérances", "impression 3D", "itérations"], project: "Un support de moteur conçu, imprimé, corrigé et réimprimé, avec les deux versions documentées.",
        links: [["Onshape Learning Center", "https://learn.onshape.com/"], ["FreeCAD", "https://www.freecad.org/"]] },
      { id: "rb-pcb", title: "Lire et dessiner un circuit imprimé", desc: "Repérer les composants d'une vraie carte (U, R, C, D), redessiner son schéma dans KiCad, comprendre le routage.",
        skills: ["KiCad", "schéma", "repères de composants", "routage"], project: "Le schéma d'une carte existante redessiné à la main dans KiCad.",
        lessons: ["em-16"], links: [["KiCad", "https://www.kicad.org/"]] },
      { id: "rb-so101", title: "Le bras SO-101", desc: "Le bras libre à cinq axes et une pince de TheRobotStudio et Hugging Face : choisir les actionneurs, estimer le couple de chaque articulation, assembler, calibrer avec LeRobot, mesurer la répétabilité.",
        skills: ["servomoteurs Feetech", "budget de couple", "calibration", "répétabilité"], project: "Le bras suiveur rejoue cinq poses enregistrées, répétabilité mesurée et documentée.",
        links: [["LeRobot : SO-101", "https://huggingface.co/docs/lerobot/so101"], ["SO-ARM100 (dépôt)", "https://github.com/TheRobotStudio/SO-ARM100"]] }
    ]},
    { title: "Mois 4 · ROS 2", nodes: [
      { id: "rb-ros2", title: "Les bases de ROS 2", desc: "Nœuds, topics, services, actions, messages personnalisés, fichiers de lancement. ROS 2 Jazzy sur Ubuntu 24.04 (ou la version récente sur Ubuntu 26.04) ; ignorer les tutoriels ROS 1 (catkin, roscore). Ajout Boucle : tout dans un conteneur Docker.",
        skills: ["nœuds et topics", "services et actions", "launch", "Docker pour ROS 2"], project: "Un système de trois nœuds avec un message personnalisé et un fichier de lancement, dans une image Docker.",
        lessons: ["ro-00", "ro-01", "ro-02", "ro-05", "ro-06", "dk-01", "dk-09", "cpp-11", "py-12"], links: [["Tutoriels ROS 2", "https://docs.ros.org/en/jazzy/Tutorials.html"], ["ETH : Programming for Robotics (ROS)", "https://rsl.ethz.ch/education-students/lectures/ros.html"]] },
      { id: "rb-urdf", title: "Décrire et observer le robot", desc: "URDF et xacro, repères TF, ros2_control. Ajout Boucle : RViz2 et Foxglove pour voir ce que le robot perçoit, rosbag2 pour enregistrer une séance et la rejouer.",
        skills: ["URDF / xacro", "TF", "ros2_control", "RViz2, Foxglove", "rosbag2"], project: "Le robot décrit en xacro, affiché dans RViz2, et un arbre TF cassé volontairement puis réparé.",
        lessons: ["ro-04"], links: [["Articulated Robotics", "https://articulatedrobotics.xyz/tutorials/"], ["ros2_control", "https://github.com/ros-controls/ros2_control"], ["Foxglove", "https://docs.foxglove.dev/"]] },
      { id: "rb-nav", title: "Simulation, cartographie et navigation", desc: "Gazebo ou MuJoCo, un lidar simulé, slam_toolbox pour la carte, Nav2 pour se déplacer. Ajout Boucle : les arbres de comportement (BehaviorTree.CPP) qui pilotent Nav2, et Webots si Gazebo résiste.",
        skills: ["Gazebo / MuJoCo", "SLAM", "Nav2", "arbres de comportement"], project: "Un robot simulé qui cartographie une pièce puis y navigue seul.",
        lessons: ["ro-03", "ro-11"], links: [["Gazebo", "https://gazebosim.org/docs/latest/getstarted/"], ["Nav2", "https://docs.nav2.org/"], ["BehaviorTree.CPP", "https://www.behaviortree.dev/"]] },
      { id: "rb-microros", title: "micro-ROS : le microcontrôleur dans ROS 2", desc: "Ajout Boucle. L'ESP32 publie ses encodeurs et reçoit ses consignes comme un nœud ROS 2, le Raspberry Pi ou le PC faisant tourner le reste. C'est l'architecture de la plupart des robots mobiles.",
        skills: ["micro-ROS", "agent micro-ROS", "FreeRTOS", "contrôleur bas niveau"], project: "L'ESP32 publie la vitesse des roues sur un topic ROS 2, visible dans RViz2.",
        lessons: ["em-12"], links: [["micro-ROS", "https://micro.ros.org/"], ["linorobot2", "https://github.com/linorobot/linorobot2"]] }
    ]},
    { title: "Mois 5 · Contrôle, cinématique et vision", nodes: [
      { id: "rb-maths", title: "Algèbre linéaire pour la robotique", desc: "Vecteurs, matrices, rotations, changements de repère : le langage de la cinématique et de la vision.",
        skills: ["matrices de rotation", "repères homogènes", "valeurs propres", "moindres carrés"], project: "Une fonction qui transforme un point du repère caméra au repère du bras, testée sur trois cas.",
        links: [["3Blue1Brown : algèbre linéaire", "https://www.3blue1brown.com/topics/linear-algebra"], ["MIT 18.06", "https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/"]] },
      { id: "rb-controle", title: "PID, espace d'état et LQR", desc: "Régler P, PD puis PID à partir de mesures enregistrées, comprendre l'oscillation, comparer PID et LQR sur un pendule inversé simulé.",
        skills: ["PID", "réglage par mesures", "espace d'état", "LQR"], project: "PID contre LQR sur un cart-pole simulé, avec les courbes de réponse.",
        lessons: ["ro-08"], links: [["Brian Douglas (vidéos)", "https://www.youtube.com/@BrianBDouglas"], ["Underactuated Robotics (MIT)", "https://underactuated.mit.edu/"]] },
      { id: "rb-cinematique", title: "Cinématique directe et inverse", desc: "Calculer la position de la pince à partir des angles, puis l'inverse, repérer les singularités, planifier avec MoveIt 2.",
        skills: ["cinématique directe", "cinématique inverse", "singularités", "MoveIt 2"], project: "Le bras atteint un point donné au centimètre ; erreur mesurée en cinq points d'une grille.",
        lessons: ["ro-10"], links: [["Modern Robotics (Coursera)", "https://www.coursera.org/specializations/modernrobotics"], ["MoveIt 2", "https://moveit.picknik.ai/main/index.html"], ["PythonRobotics", "https://github.com/AtsushiSakai/PythonRobotics"]] },
      { id: "rb-vision", title: "Vision : de la caméra à la saisie", desc: "Calibrer une caméra, détecter un objet avec OpenCV, passer du pixel à une position de saisie. Ajout Boucle : les marqueurs AprilTag pour une localisation fiable avant les réseaux de neurones.",
        skills: ["calibration caméra", "OpenCV", "AprilTag", "pixel vers saisie"], project: "La caméra trouve le cube et le bras le saisit.",
        lessons: ["dl-13", "dl-14"], links: [["OpenCV : cours gratuits", "https://opencv.org/university/free-courses/"], ["AprilTag", "https://april.eecs.umich.edu/software/apriltag"], ["Stanford CS231n", "https://cs231n.stanford.edu/"]] }
    ]},
    { title: "Mois 6 · Apprentissage robotique, portfolio et embauche", nodes: [
      { id: "rb-imitation", title: "Apprentissage par imitation avec LeRobot", desc: "Montrer la tâche avec le bras meneur une cinquantaine de fois, publier le jeu de données, entraîner une politique ACT, mesurer le taux de réussite, corriger l'échec principal avec de nouvelles démonstrations, comparer avec SmolVLA.",
        skills: ["LeRobot", "jeu de données de démonstrations", "ACT", "SmolVLA", "taux de réussite"], project: "Une tâche apprise avec un taux de réussite mesuré et un jeu de données public sur le Hugging Face Hub.",
        lessons: ["dl-07", "dl-12"], links: [["LeRobot", "https://github.com/huggingface/lerobot"], ["ACT", "https://github.com/tonyzhaozh/act"], ["Diffusion Policy", "https://github.com/real-stanford/diffusion_policy"]] },
      { id: "rb-rl", title: "Apprentissage par renforcement en simulation", desc: "Entraîner une politique en simulation (Isaac Lab, MuJoCo, legged_gym) et comprendre l'écart entre la simulation et le réel.",
        skills: ["RL", "Isaac Lab", "MuJoCo", "écart sim-réel"], project: "Une politique entraînée en simulation, avec la courbe d'apprentissage et ce qui ne passerait pas au réel.",
        links: [["Isaac Lab", "https://isaac-sim.github.io/IsaacLab/main/index.html"], ["MuJoCo", "https://github.com/google-deepmind/mujoco"]] },
      { id: "rb-deployer", title: "Déployer sur le robot", desc: "Ajout Boucle. Faire tourner le modèle sur la cible (Raspberry Pi, Jetson et ses cœurs CUDA) : quantification, image Docker, et une CI qui construit et teste les paquets ROS 2 à chaque push.",
        skills: ["quantification", "Jetson / Raspberry Pi", "image Docker", "CI ROS 2"], project: "La politique ou le détecteur tourne sur la carte embarquée, avec la latence mesurée.",
        lessons: ["dl-16", "dl-17", "dl-20", "cu-00", "cu-08", "dk-06"], links: [["industrial_ci", "https://github.com/ros-industrial/industrial_ci"]] },
      { id: "rb-portfolio", title: "Portfolio et candidatures", desc: "Six projets présentés avec vidéo, mesures et échecs, un schéma de câblage propre, un jeu de données public, puis dix candidatures envoyées.",
        skills: ["page portfolio", "vidéos courtes", "journal d'échecs", "méthode STAR"], project: "La page portfolio publiée et dix candidatures envoyées.",
        lessons: ["ro-14", "it-02", "it-04", "it-05"], links: [["Hugging Face : jeux de données LeRobot", "https://huggingface.co/datasets?other=LeRobot"]] }
    ]}
  ],
  certs: ["Modern Robotics, Northwestern University (Coursera)", "NVIDIA Deep Learning Institute : cours de robotique et d'Isaac Sim", "Certified SOLIDWORKS Associate (CSWA), pour la CAO"],
  portfolio: "Le bras SO-101 qui réussit une tâche apprise par imitation, avec son taux de réussite et son jeu de données public, plus cinq projets courts (circuits, robot suiveur, pièce imprimée, robot simulé qui navigue, saisie guidée par caméra), chacun avec une vidéo, des mesures et ce qui a cassé."
};
