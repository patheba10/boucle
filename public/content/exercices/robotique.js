/* Exercices courts du cours Robotique et ROS 2. En Python, chaque réponse est vérifiée par exécution (rclpy simulé
   compris) ; en bash et en YAML, le code complété ou corrigé doit s'analyser sans erreur (scripts/validate.mjs). */
const R = String.raw;

export default {
  "ro-01": [
    { type: "trous", lang: "bash", consigne: "Charge l'environnement, puis affiche les topics avec leur type et un seul message de pose.", code: R`⟦source§.⟧ /opt/ros/jazzy/setup.bash
ros2 topic list ⟦-t⟧
ros2 topic echo ⟦--once⟧ /turtle1/pose`,
      explain: R`Sans @@source@@, la commande @@ros2@@ n'existe pas. @@-t@@ ajoute le type ; @@--once@@ s'arrête après un message.` },
    { type: "ligne", lang: "bash", consigne: "La tortue ne bouge pas : « 'Vector3' object has no attribute 'speed' ». Quelle ligne corriger ?", code: R`source /opt/ros/jazzy/setup.bash
ros2 topic info /turtle1/cmd_vel
ros2 topic pub --once /turtle1/cmd_vel geometry_msgs/msg/Twist "{linear: {speed: 1.0}}"`, ligne: 3, correction: R`ros2 topic pub --once /turtle1/cmd_vel geometry_msgs/msg/Twist "{linear: {x: 1.0}}"`,
      explain: R`Un Twist contient deux Vector3 dont les champs sont @@x@@, @@y@@, @@z@@ : @@ros2 interface show geometry_msgs/msg/Twist@@ le montre.` }
  ],
  "ro-02": [
    { type: "ordre", lang: "bash", consigne: "Sauvegarde les réglages de turtlesim, puis relance-le avec ces réglages.", lignes: [
      "ros2 param set /turtlesim background_r 20",
      "ros2 param dump /turtlesim > turtlesim.yaml",
      "ros2 run turtlesim turtlesim_node --ros-args --params-file turtlesim.yaml"],
      explain: R`On règle, on enregistre avec @@dump@@, puis @@--params-file@@ recharge le fichier au démarrage du nœud.` }
  ],
  "ro-03": [
    { type: "trous", lang: "yaml", consigne: "Lance turtlesim dans l'espace de noms atelier, avec un fond dont le rouge vient de l'argument r.", code: R`launch:
- arg:
    name: r
    default: "100"
- node:
    pkg: turtlesim
    exec: ⟦turtlesim_node⟧
    ⟦namespace⟧: atelier
    param:
    - name: background_r
      value: $(⟦var⟧ r)`,
      explain: R`@@exec@@ est le nom de l'exécutable, @@namespace@@ préfixe tous ses noms, @@$(var r)@@ lit l'argument.` }
  ],
  "ro-04": [
    { type: "trous", lang: "bash", consigne: "Le lidar est 20 cm devant le centre et 15 cm plus haut.", code: R`ros2 run tf2_ros ⟦static_transform_publisher⟧ --x 0.2 --z ⟦0.15⟧ --frame-id ⟦base_link⟧ --child-frame-id base_laser`,
      explain: R`Le parent est le repère du robot (@@base_link@@), l'enfant celui du capteur ; distances en mètres.` }
  ],
  "ro-05": [
    { type: "sortie", consigne: "Combien de messages ce nœud publie-t-il en 5 secondes simulées ?", code: R`import rclpy
from rclpy.node import Node
from std_msgs.msg import String

class N(Node):
    def __init__(self):
        super().__init__("n")
        self.p = self.create_publisher(String, "t", 10)
        self.create_timer(0.25, lambda: self.p.publish(String(data="x")))

rclpy.init()
rclpy.spin(N())
print(len(rclpy.boucle.historique["/t"]))`, reponse: "(Boucle : spin arrêté après 5 s simulées ; sur un vrai robot il tourne jusqu'à Ctrl+C)\n20",
      explain: R`Une publication toutes les 0,25 s pendant 5 s : 20 messages (à 0,25 ; 0,5 ; … ; 5,0).` },
    { type: "ligne", consigne: "Le nœud ne publie jamais. Quelle ligne corriger ?", code: R`import rclpy
from rclpy.node import Node

class N(Node):
    def __init__(self):
        super().__init__("n")
        self.create_timer(1.0, self.tic())

    def tic(self):
        self.get_logger().info("tic")

rclpy.init()
rclpy.spin(N())`, ligne: 7, correction: R`        self.create_timer(1.0, self.tic)`,
      explain: R`@@self.tic()@@ appelle la fonction tout de suite et donne son résultat (None) au minuteur ; il faut passer la fonction elle-même.` }
  ],
  "ro-07": [
    { type: "sortie", consigne: "Vitesse d'avance et vitesse de rotation du robot (entraxe 0,4 m) ?", code: R`v_g, v_d, entraxe = 0.1, 0.5, 0.4
v = (v_d + v_g) / 2
w = (v_d - v_g) / entraxe
print(round(v, 2), round(w, 2))`, reponse: "0.3 1.0",
      explain: R`v est la moyenne des roues ; ω leur différence divisée par l'entraxe, positive : le robot tourne à gauche.` }
  ],
  "ro-08": [
    { type: "trous", consigne: "Un régulateur proportionnel borné à ±1.", code: R`def commande(consigne, mesure, kp=2.0):
    u = kp * (consigne ⟦-⟧ mesure)
    return max(⟦-1§-1.0⟧, min(1, u))

print(commande(1.0, 0.2), commande(1.0, 0.9))`, attendu: "1 0.19999999999999996",
      explain: R`L'erreur est consigne moins mesure ; loin de la consigne, la commande sature à 1, près d'elle elle devient proportionnelle.` }
  ],
  "ro-10": [
    { type: "sortie", consigne: "Où est la pince ? (segments de 1 et 1, épaule à 90°, coude à −90°)", code: R`import math
t1, t2 = math.pi / 2, -math.pi / 2
x = math.cos(t1) + math.cos(t1 + t2)
y = math.sin(t1) + math.sin(t1 + t2)
print(round(x, 3), round(y, 3))`, reponse: "1.0 1.0",
      explain: R`Le premier segment monte (0 ; 1), le second part à l'horizontale (t1 + t2 = 0) : la pince est en (1 ; 1).` }
  ],
  "ro-11": [
    { type: "trous", consigne: "La distance devant le robot : le minimum des 11 rayons centraux d'un scan.", code: R`ranges = [3.0] * 30 + [1.2, 1.1, 0.9, 1.0, 1.3, 1.1, 1.2, 1.0, 1.4, 1.2, 1.1] + [3.0] * 20
milieu = len(ranges) // 2
devant = ⟦min⟧(ranges[milieu - 5:milieu + ⟦6⟧])
print(devant)`, attendu: "0.9",
      explain: R`Avec 61 rayons, le centre est l'indice 30 ; la tranche [25:36] prend les 11 rayons de −5° à +5°. Le minimum ignore les rayons qui passent à côté de l'obstacle.` }
  ]
};
