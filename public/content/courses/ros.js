/* Cours « Robotique et ROS 2 » : ROS 2 dans le terminal (lib/ros2/ros2.js), nœuds Python avec un rclpy simulé
   (assets/py/minirclpy.py), mathématiques du mouvement (odométrie, PID, filtre, cinématique), mission, pièges, entretien. */
import terminal from "./ros/terminal.js";
import python from "./ros/python.js";
import fin from "./ros/fin.js";

export default {
  id: "ros", route: "ros2", badge: "ROS", name: "Robotique et ROS 2", tag: "rclpy · PID · TF", lang: "py",
  blurb: "ROS 2 dans le terminal (topics, services, paramètres, lancement, TF, rosbag2), des nœuds Python, puis l'odométrie, le PID, la fusion de capteurs et la cinématique d'un bras, jusqu'à une mission sur un robot simulé.",
  note: "Le terminal contient un ROS 2 Jazzy simulé avec turtlesim et tf2. En Python, rclpy est simulé avec un temps virtuel : rclpy.spin s'arrête après quelques secondes simulées, et rclpy.boucle.scene(…) ajoute un monde simulé (capteur, robot à roues). Le même code tourne sur un vrai ROS 2, sans la ligne scene.",
  lessons: [...terminal, ...python, ...fin]
};
