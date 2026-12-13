/* Projet capstone de la roadmap Robotique. */
export default [
  {
    id: "pj-bras-so101", roadmap: "robotique", titre: "Un bras robotique qui apprend par imitation", niveau: "Avancé", duree: "6 mois (fil rouge du parcours)",
    resume: "Le bras libre SO-101 construit, calibré, piloté par ROS 2 et guidé par une caméra, puis entraîné avec LeRobot à réussir une tâche montrée à la main, avec un taux de réussite mesuré.",
    technos: ["ESP32", "SO-101", "KiCad", "ROS 2", "MoveIt 2", "OpenCV", "LeRobot", "Hugging Face Hub"],
    contexte: `<p>Un recruteur en robotique ne regarde pas tes certificats : il regarde ce qui bouge, ce que tu as mesuré et comment tu as réparé ce qui a cassé. Ce projet suit les six mois de la roadmap et aboutit à un bras qui exécute seul une tâche simple (ranger un cube dans un bol) après l'avoir vue une cinquantaine de fois.</p><p>Tout peut être fait d'abord en simulation (modèle du SO-101 dans MuJoCo, jeux de données publics). Avec le matériel, compte environ 230 $ pour la paire de bras, hors impression 3D. Respecte les règles de sécurité de la roadmap, en particulier l'alimentation des servomoteurs et l'arrêt d'urgence.</p>`,
    exigences: [
      "Un journal de bord versionné dans Git dès le premier mois : chaque essai, chaque mesure, chaque panne et sa cause.",
      "Le bras SO-101 suiveur assemblé et calibré avec LeRobot ; la répétabilité mesurée sur cinq poses.",
      "Une pièce conçue et imprimée par toi (doigts de pince en TPU par exemple), testée sur trois objets de formes différentes.",
      "Le bras décrit en URDF, affiché dans RViz2, piloté par ros2_control ou par LeRobot, avec la cinématique directe vérifiée contre un calcul à la main.",
      "Une caméra calibrée qui localise l'objet (couleur, AprilTag ou détecteur) et une saisie guidée par cette position.",
      "Au moins 50 démonstrations enregistrées avec le bras meneur et publiées sur le Hugging Face Hub ; une politique ACT entraînée et évaluée sur 20 essais.",
      "Une itération documentée : l'échec le plus fréquent analysé, corrigé par de nouvelles démonstrations, et le nouveau taux de réussite."
    ],
    architecture: `bras meneur ──(démonstrations)──▶ LeRobot : enregistrement ──▶ jeu de données (Hugging Face Hub)
                                                                     │
caméra ──▶ OpenCV / AprilTag : position de l'objet                   ▼ entraînement (GPU, ou Colab)
                    │                                          politique ACT
                    ▼                                                │
         PC ou Raspberry Pi : ROS 2 / LeRobot ◀──────────────────────┘
                    │ consignes d'articulations
                    ▼
         bras suiveur SO-101 (6 servomoteurs Feetech, bus série) ── alimentation séparée, arrêt d'urgence`,
    jalons: [
      { id: "bases", titre: "Électronique et outils", livrables: ["Six circuits câblés et mesurés, une carte soudée", "Dépôt Git avec le journal de bord et un script d'analyse"] },
      { id: "robot-mobile", titre: "Moteurs et capteurs", livrables: ["Un suiveur de ligne et un robot qui garde sa distance au mur, filmés", "Courbe vitesse / PWM et comparaison IMU brute et filtrée"] },
      { id: "bras", titre: "Le bras SO-101", livrables: ["Pièce conçue, imprimée et corrigée ; schéma d'une carte redessiné dans KiCad", "Bras calibré, cinq poses rejouées, répétabilité mesurée"] },
      { id: "ros2", titre: "ROS 2 et simulation", livrables: ["Le bras en URDF dans RViz2, l'arbre TF correct", "Un robot simulé qui cartographie et navigue seul"] },
      { id: "vision", titre: "Cinématique et vision", livrables: ["Cinématique directe et inverse codées et vérifiées", "Caméra calibrée, objet localisé, saisie guidée réussie"] },
      { id: "imitation", titre: "Apprentissage par imitation", livrables: ["50 démonstrations publiées, politique ACT entraînée", "Taux de réussite sur 20 essais, avant et après correction de l'échec principal"] }
    ],
    criteres: [
      "La tâche finale réussit dans au moins 70 % des essais, mesurés sur 20 essais filmés.",
      "Le jeu de données est public et réutilisable : un inconnu peut réentraîner la politique avec le README.",
      "Chaque mois a son jalon prouvé par une vidéo, une mesure ou un fichier dans le dépôt.",
      "Le README raconte au moins trois pannes réelles, leur diagnostic et leur correction.",
      "Aucune règle de sécurité violée : alimentation séparée des servomoteurs, masse commune, arrêt d'urgence."
    ],
    extensions: ["Comparer ACT avec SmolVLA ou Diffusion Policy sur la même tâche.", "Faire tourner l'inférence sur une Jetson Orin Nano et mesurer la latence.", "Monter le bras sur une base mobile pilotée par Nav2.", "Entraîner la même tâche en simulation et mesurer l'écart avec le réel."],
    lecons: ["el-05", "em-08", "em-11", "em-16", "dl-13", "dl-12", "dl-20"],
    liens: [["LeRobot : SO-101", "https://huggingface.co/docs/lerobot/so101"], ["LeRobot", "https://github.com/huggingface/lerobot"], ["MoveIt 2", "https://moveit.picknik.ai/main/index.html"]]
  }
];
