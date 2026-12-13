/* Cours Robotique et ROS 2 : nœuds Python (rclpy simulé par minirclpy), puis les mathématiques du mouvement
   (odométrie, PID, filtre complémentaire, cinématique d'un bras) et une mission sur le robot du couloir. */
const R = String.raw;

/* ---------- ro-05 : publier ---------- */
const COMPTEUR_DEBUT = `import rclpy
from rclpy.node import Node
from std_msgs.msg import Int32


class Compteur(Node):
    def __init__(self):
        super().__init__("compteur")
        # crée l'éditeur sur /compteur et un minuteur de 0,2 s


    def tic(self):
        pass  # publie 1, puis 2, 3…


rclpy.init()
noeud = Compteur()
rclpy.spin(noeud)
`;
const COMPTEUR = `import rclpy
from rclpy.node import Node
from std_msgs.msg import Int32


class Compteur(Node):
    def __init__(self):
        super().__init__("compteur")
        self.pub = self.create_publisher(Int32, "/compteur", 10)
        self.timer = self.create_timer(0.2, self.tic)
        self.n = 0

    def tic(self):
        self.n += 1
        msg = Int32()
        msg.data = self.n
        self.pub.publish(msg)
        if self.n % 5 == 0:
            self.get_logger().info(f"{self.n} messages publiés")


rclpy.init()
noeud = Compteur()
rclpy.spin(noeud)
`;
const COMPTEUR_TESTS = `from rclpy import boucle
h = boucle.historique.get("/compteur", [])
print(len(h), [m.data for _, m in h[:5]], [t for t, _ in h[:3]])
print(type(h[0][1]).__name__ if h else None)`;

/* ---------- ro-06 : s'abonner ---------- */
const SURV_DEBUT = `import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Temperature
from std_msgs.msg import Bool

rclpy.boucle.scene("thermometre")   # Boucle : le capteur simulé de cette leçon


class Surveillance(Node):
    def __init__(self):
        super().__init__("surveillance")
        # paramètre « seuil » (28.0), abonnement à /temperature, éditeur sur /alerte


    def mesure(self, msg):
        pass


rclpy.init()
rclpy.spin(Surveillance())
`;
const SURV = `import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Temperature
from std_msgs.msg import Bool

rclpy.boucle.scene("thermometre")   # Boucle : le capteur simulé de cette leçon


class Surveillance(Node):
    def __init__(self):
        super().__init__("surveillance")
        self.declare_parameter("seuil", 28.0)
        self.create_subscription(Temperature, "/temperature", self.mesure, 10)
        self.pub = self.create_publisher(Bool, "/alerte", 10)
        self.en_alerte = False

    def mesure(self, msg):
        seuil = self.get_parameter("seuil").value
        alerte = msg.temperature > seuil
        if alerte and not self.en_alerte:
            self.get_logger().warn(f"Surchauffe : {msg.temperature} °C (seuil {seuil} °C)")
        self.en_alerte = alerte
        self.pub.publish(Bool(data=alerte))


rclpy.init()
rclpy.spin(Surveillance())
`;
const SURV_TESTS = `from rclpy import boucle
print([m.data for _, m in boucle.historique.get("/alerte", [])])
print([n for niv, n, _ in boucle.journal if niv == "WARN"])
noeud = [n for n in boucle.etat.noeuds if n.get_name() == "surveillance"]
print(noeud[0].get_parameter("seuil").value if noeud else None)`;

/* ---------- ro-08 : odométrie ---------- */
const ODO_DEBUT = `import math


def odometrie(x, y, theta, v_gauche, v_droite, entraxe, dt):
    """Nouvelle pose (x, y, theta) après dt secondes, à partir des vitesses des roues (m/s)."""
    return x, y, theta
`;
const ODO = `import math


def odometrie(x, y, theta, v_gauche, v_droite, entraxe, dt):
    """Nouvelle pose (x, y, theta) après dt secondes, à partir des vitesses des roues (m/s)."""
    v = (v_droite + v_gauche) / 2
    w = (v_droite - v_gauche) / entraxe
    x += v * math.cos(theta + w * dt / 2) * dt
    y += v * math.sin(theta + w * dt / 2) * dt
    theta = math.atan2(math.sin(theta + w * dt), math.cos(theta + w * dt))
    return x, y, theta
`;
const ODO_TESTS = `import math
import matplotlib.pyplot as plt
p = (0.0, 0.0, 0.0)
for _ in range(100):
    p = odometrie(*p, 0.2, 0.2, 0.3, 0.02)
print("ligne droite :", [round(v, 3) for v in p])
p = (0.0, 0.0, 0.0)
for _ in range(100):
    p = odometrie(*p, -0.1, 0.1, 0.3, 0.02)
print("sur place :", [round(v, 3) for v in p])
p, xs, ys = (0.0, 0.0, 0.0), [0.0], [0.0]
for k in range(round(2 * math.pi / (0.1 / 0.3) / 0.01)):     # un tour complet
    p = odometrie(*p, 0.2, 0.3, 0.3, 0.01)
    xs.append(p[0]); ys.append(p[1])
print("cercle : rayon", round((max(ys) - min(ys)) / 2, 2), "· retour au départ :", abs(p[0]) < 0.01 and abs(p[1]) < 0.01)
plt.figure(figsize=(4, 4)); plt.plot(xs, ys); plt.axis("equal"); plt.title("Trajectoire estimée"); plt.xlabel("x (m)"); plt.ylabel("y (m)"); plt.show()`;

/* ---------- ro-09 : PID ---------- */
const PID_DEBUT = `class PID:
    def __init__(self, kp, ki, kd, u_min=-1.0, u_max=1.0):
        self.kp, self.ki, self.kd = kp, ki, kd
        self.u_min, self.u_max = u_min, u_max

    def commande(self, erreur, dt):
        """Renvoie la commande bornée entre u_min et u_max."""
        return self.kp * erreur
`;
const PID = `class PID:
    def __init__(self, kp, ki, kd, u_min=-1.0, u_max=1.0):
        self.kp, self.ki, self.kd = kp, ki, kd
        self.u_min, self.u_max = u_min, u_max
        self.integrale = 0.0
        self.erreur_prec = None

    def commande(self, erreur, dt):
        """Renvoie la commande bornée entre u_min et u_max."""
        derivee = 0.0 if self.erreur_prec is None else (erreur - self.erreur_prec) / dt
        self.erreur_prec = erreur
        u = self.kp * erreur + self.ki * (self.integrale + erreur * dt) + self.kd * derivee
        if self.u_min < u < self.u_max:
            self.integrale += erreur * dt      # anti-saturation : on n'intègre pas quand la sortie est bornée
        return max(self.u_min, min(self.u_max, u))
`;
const PID_TESTS = `import matplotlib.pyplot as plt

def moteur(pid, cible=1.0, duree=4.0, dt=0.01, couple_resistant=0.0):
    """Vitesse d'un moteur : dv/dt = (2·u - v - couple) / 0,5 ; u est la commande (tension normalisée)."""
    v, vs = 0.0, []
    for _ in range(int(duree / dt)):
        u = pid.commande(cible - v, dt)
        v += (2 * u - v - couple_resistant) / 0.5 * dt
        vs.append(v)
    return vs

p = moteur(PID(1.0, 0.0, 0.0), couple_resistant=0.3)
pi = moteur(PID(1.0, 2.0, 0.0), couple_resistant=0.3)
pid = moteur(PID(1.2, 2.5, 0.02), couple_resistant=0.3)
print("P seul, erreur finale > 0,2 :", 1 - p[-1] > 0.2)
print("PI, erreur finale < 1 % :", abs(1 - pi[-1]) < 0.01)
print("PID, dépassement < 10 % :", max(pid) < 1.10, "et bornes respectées :", PID(50, 0, 0).commande(10, 0.01) == 1.0)
sat = PID(1.0, 5.0, 0.0)
for _ in range(300):
    sat.commande(5.0, 0.01)                 # sortie saturée pendant 3 s
print("pas d'emballement de l'intégrale :", abs(sat.commande(-0.1, 0.01)) < 1.0)
t = [k * 0.01 for k in range(400)]
plt.plot(t, p, label="P"); plt.plot(t, pi, label="PI"); plt.plot(t, pid, label="PID"); plt.axhline(1.0, ls="--", c="gray")
plt.xlabel("temps (s)"); plt.ylabel("vitesse"); plt.legend(); plt.title("Réponse à un échelon"); plt.show()`;

/* ---------- ro-10 : filtre complémentaire ---------- */
const FILTRE_DEBUT = `def filtre_complementaire(angle, gyro, angle_accel, dt, alpha=0.98):
    """angle : estimation précédente (rad) ; gyro : vitesse angulaire (rad/s) ;
    angle_accel : angle déduit de l'accéléromètre (rad). Renvoie la nouvelle estimation."""
    return angle_accel
`;
const FILTRE = `def filtre_complementaire(angle, gyro, angle_accel, dt, alpha=0.98):
    """angle : estimation précédente (rad) ; gyro : vitesse angulaire (rad/s) ;
    angle_accel : angle déduit de l'accéléromètre (rad). Renvoie la nouvelle estimation."""
    return alpha * (angle + gyro * dt) + (1 - alpha) * angle_accel
`;
const FILTRE_TESTS = `import numpy as np
import matplotlib.pyplot as plt
rng = np.random.default_rng(7)
dt, n = 0.01, 1000
t = np.arange(n) * dt
vrai = 0.4 * np.sin(1.5 * t)
gyro = np.gradient(vrai, dt) + 0.05 + rng.normal(0, 0.02, n)     # biais de 0,05 rad/s : la dérive
accel = vrai + rng.normal(0, 0.08, n)                              # bruité mais sans dérive
integre, filtre = [0.0], [0.0]
for k in range(1, n):
    integre.append(integre[-1] + gyro[k] * dt)
    filtre.append(filtre_complementaire(filtre[-1], gyro[k], accel[k], dt))
rms = lambda e: float(np.sqrt(np.mean(np.square(e))))
e_g, e_a, e_f = rms(np.array(integre) - vrai), rms(accel - vrai), rms(np.array(filtre) - vrai)
print("le gyroscope seul dérive :", e_g > 0.15)
print("le filtre bat le gyroscope et l'accéléromètre :", e_f < e_a and e_f < e_g)
print("erreur du filtre < 0,03 rad :", e_f < 0.03)
plt.plot(t, accel, lw=0.5, alpha=0.5, label="accéléromètre"); plt.plot(t, integre, label="gyroscope intégré")
plt.plot(t, filtre, label="filtre"); plt.plot(t, vrai, "k--", label="réel"); plt.xlabel("temps (s)"); plt.ylabel("angle (rad)"); plt.legend(); plt.show()`;

/* ---------- ro-11 : cinématique ---------- */
const CINE_DEBUT = `import math


def directe(t1, t2, l1=0.12, l2=0.10):
    """Position (x, y) de la pince pour les angles t1 (épaule) et t2 (coude), en radians."""
    return 0.0, 0.0


def inverse(x, y, l1=0.12, l2=0.10):
    """Angles (t1, t2), coude vers le bas (t2 >= 0), ou None si le point est hors d'atteinte."""
    return None
`;
const CINE = `import math


def directe(t1, t2, l1=0.12, l2=0.10):
    """Position (x, y) de la pince pour les angles t1 (épaule) et t2 (coude), en radians."""
    x = l1 * math.cos(t1) + l2 * math.cos(t1 + t2)
    y = l1 * math.sin(t1) + l2 * math.sin(t1 + t2)
    return x, y


def inverse(x, y, l1=0.12, l2=0.10):
    """Angles (t1, t2), coude vers le bas (t2 >= 0), ou None si le point est hors d'atteinte."""
    c2 = (x * x + y * y - l1 * l1 - l2 * l2) / (2 * l1 * l2)
    if c2 < -1 or c2 > 1:
        return None
    t2 = math.acos(c2)
    t1 = math.atan2(y, x) - math.atan2(l2 * math.sin(t2), l1 + l2 * math.cos(t2))
    return t1, t2
`;
const CINE_TESTS = `import math
import matplotlib.pyplot as plt
r = lambda p: None if p is None else tuple(round(v, 4) for v in p)
print("tendu :", r(directe(0, 0)), " plié :", r(directe(math.pi / 2, -math.pi / 2)))
ok = True
for cible in [(0.15, 0.05), (0.05, 0.18), (-0.1, 0.12), (0.2, -0.05)]:
    a = inverse(*cible)
    ok = ok and a is not None and a[1] >= 0 and all(abs(u - v) < 1e-9 for u, v in zip(directe(*a), cible))
print("inverse puis directe redonne la cible :", ok)
print("hors d'atteinte :", inverse(0.3, 0.0), inverse(0.01, 0.0))
t1, t2 = inverse(0.15, 0.05)
coude = (0.12 * math.cos(t1), 0.12 * math.sin(t1)); pince = directe(t1, t2)
plt.figure(figsize=(4, 4)); plt.plot([0, coude[0], pince[0]], [0, coude[1], pince[1]], "o-", lw=3)
plt.plot(0.15, 0.05, "rx", ms=12); plt.gca().add_patch(plt.Circle((0, 0), 0.22, fill=False, ls="--"))
plt.axis("equal"); plt.title("Bras 2 axes : atteindre (0,15 ; 0,05)"); plt.show()`;

/* ---------- ro-12 : mission ---------- */
const MISSION_DEBUT = `import rclpy
from rclpy.node import Node
from geometry_msgs.msg import Twist
from sensor_msgs.msg import LaserScan

rclpy.boucle.scene("couloir", mur=2.0)   # Boucle : robot simulé, mur à 2 m devant


class ArretMur(Node):
    def __init__(self):
        super().__init__("arret_mur")
        self.declare_parameter("distance_cible", 0.5)
        self.declare_parameter("vitesse_max", 0.3)
        self.cmd = self.create_publisher(Twist, "/cmd_vel", 10)
        self.create_subscription(LaserScan, "/scan", self.scan, 10)

    def scan(self, msg):
        t = Twist()
        t.linear.x = 0.5          # fonce tout droit : à remplacer
        self.cmd.publish(t)


rclpy.init()
rclpy.spin(ArretMur())
`;
const MISSION = `import rclpy
from rclpy.node import Node
from geometry_msgs.msg import Twist
from sensor_msgs.msg import LaserScan

rclpy.boucle.scene("couloir", mur=2.0)   # Boucle : robot simulé, mur à 2 m devant


class ArretMur(Node):
    def __init__(self):
        super().__init__("arret_mur")
        self.declare_parameter("distance_cible", 0.5)
        self.declare_parameter("vitesse_max", 0.3)
        self.declare_parameter("kp", 0.8)
        self.cmd = self.create_publisher(Twist, "/cmd_vel", 10)
        self.create_subscription(LaserScan, "/scan", self.scan, 10)

    def scan(self, msg):
        milieu = len(msg.ranges) // 2
        devant = min(msg.ranges[milieu - 5:milieu + 6])      # le plus proche dans un cône de ±5°
        erreur = devant - self.get_parameter("distance_cible").value
        vmax = self.get_parameter("vitesse_max").value
        t = Twist()
        t.linear.x = max(-vmax, min(vmax, self.get_parameter("kp").value * erreur))
        self.cmd.publish(t)


rclpy.init()
rclpy.spin(ArretMur())
`;
const MISSION_TESTS = `import matplotlib.pyplot as plt
from rclpy import boucle
m = boucle.monde
cmds = [c.linear.x for _, c in boucle.historique.get("/cmd_vel", [])]
print("collision :", m.collision)
print("arrêt à 0,5 m du mur (± 3 cm) :", abs((m.mur - m.x) - 0.5) < 0.03)
print("vitesse demandée ≤ 0,3 m/s :", bool(cmds) and max(abs(c) for c in cmds) <= 0.3 + 1e-9)
print("le robot reste au milieu :", abs(m.y) < 0.01)
t = [p[0] for p in m.trajectoire]; d = [m.mur - p[1] for p in m.trajectoire]
plt.plot(t, d, label="distance au mur"); plt.axhline(0.5, ls="--", c="gray", label="cible"); plt.axhline(m.rayon, c="r", lw=0.8, label="contact")
plt.xlabel("temps (s)"); plt.ylabel("m"); plt.legend(); plt.title("Approche du mur"); plt.show()`;

export default [
  {
    id: "ro-05", section: "Nœuds Python", title: "Premier nœud : publier", xp: 110,
    theory: R`<p>Un nœud Python est une classe qui hérite de @@Node@@. Dans son constructeur, il crée ses <em>éditeurs</em>, <em>abonnements</em> et <em>minuteurs</em> ; ensuite @@rclpy.spin@@ attend les événements et appelle ses fonctions.</p>
~~~py
import rclpy
from rclpy.node import Node
from std_msgs.msg import String


class Bavard(Node):
    def __init__(self):
        super().__init__("bavard")                                   # nom du nœud
        self.pub = self.create_publisher(String, "chatter", 10)      # type, topic, profondeur de file
        self.timer = self.create_timer(0.5, self.tic)                # toutes les 0,5 s
        self.i = 0

    def tic(self):
        msg = String()
        msg.data = f"Bonjour {self.i}"
        self.pub.publish(msg)
        self.get_logger().info(f"Publié : {msg.data}")
        self.i += 1


rclpy.init()
noeud = Bavard()
rclpy.spin(noeud)          # rend la main à ROS : appelle tic() quand c'est l'heure
noeud.destroy_node()
rclpy.shutdown()
~~~
<ul><li>on passe la fonction <em>sans parenthèses</em> (@@self.tic@@) : ROS l'appellera ;</li>
<li>@@10@@ est la profondeur de file (QoS) : combien de messages garder si l'abonné est lent ;</li>
<li>le journal (@@get_logger().info@@) part à l'écran et sur @@/rosout@@ ; on évite @@print@@.</li></ul>
<p><strong>Dans Boucle</strong>, @@rclpy@@ est simulé : le temps est virtuel et @@spin@@ s'arrête après 5 secondes simulées (au lieu de Ctrl+C). Le même code tourne tel quel sur un vrai ROS 2.</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : crée un paquet (@@ros2 pkg create --build-type ament_python mon_robot --node-name bavard@@), colle le code dans @@mon_robot/bavard.py@@, puis @@colcon build@@, @@source install/setup.bash@@ et @@ros2 run mon_robot bavard@@. Dans un autre terminal : @@ros2 topic echo /chatter@@.</p>`,
    quiz: [
      { q: "Pourquoi self.create_timer(0.5, self.tic) et pas self.tic() ?", options: ["C'est pareil", "On donne la fonction à ROS, qui l'appellera toutes les 0,5 s ; self.tic() l'appellerait une seule fois tout de suite", "Pour aller plus vite", "Les parenthèses sont interdites en Python"], answer: 1, explain: "C'est un rappel (callback) : on passe la fonction elle-même." },
      { q: "Que se passe-t-il si on oublie rclpy.spin(noeud) ?", options: ["Rien de différent", "Le programme se termine aussitôt : les minuteurs ne se déclenchent jamais", "Le nœud tourne en arrière-plan", "Une erreur de syntaxe"], answer: 1, explain: "spin fait tourner la boucle d'événements du nœud." }
    ],
    challenge: {
      prompt: R`<p>Complète le nœud @@compteur@@ : toutes les 0,2 s, il publie sur @@/compteur@@ un @@std_msgs/msg/Int32@@ qui vaut 1, puis 2, 3… Toutes les 5 publications, il l'écrit dans son journal.</p>`,
      starter: COMPTEUR_DEBUT, solution: COMPTEUR, tests: COMPTEUR_TESTS,
      expected: "25 [1, 2, 3, 4, 5] [0.2, 0.4, 0.6]\nInt32\n",
      hint: "Dans __init__ : self.pub = self.create_publisher(Int32, \"/compteur\", 10), self.create_timer(0.2, self.tic) et self.n = 0. Dans tic : self.n += 1, msg = Int32(), msg.data = self.n, self.pub.publish(msg)."
    }
  },
  {
    id: "ro-06", section: "Nœuds Python", title: "S'abonner, réagir, se régler", xp: 120,
    theory: R`<p>Un abonnement appelle une fonction à chaque message reçu. Avec un <strong>paramètre</strong>, le seuil se règle sans toucher au code :</p>
~~~py
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Temperature

rclpy.boucle.scene("thermometre")      # Boucle seulement : un capteur simulé publie /temperature


class Ecoute(Node):
    def __init__(self):
        super().__init__("ecoute")
        self.declare_parameter("seuil", 25.0)
        self.create_subscription(Temperature, "/temperature", self.recu, 10)

    def recu(self, msg):
        if msg.temperature > self.get_parameter("seuil").value:
            self.get_logger().warn(f"Trop chaud : {msg.temperature} °C")


rclpy.init()
rclpy.spin(Ecoute())
~~~
<ul><li>@@declare_parameter@@ fixe le nom, la valeur par défaut et donc le <em>type</em> ; on le change au lancement avec @@--ros-args -p seuil:=30.0@@, ou pendant que le nœud tourne avec @@ros2 param set@@ ;</li>
<li>le callback doit être <strong>court</strong> : pendant qu'il s'exécute, le nœud ne traite rien d'autre ;</li>
<li>un nœud peut écouter et publier : c'est la forme de presque tous les nœuds (capteur → décision → commande).</li></ul>
<p>Pour les services en Python : @@create_service(AddTwoInts, "add", self.additionner)@@ côté serveur (le callback reçoit la requête et la réponse, et renvoie la réponse) ; @@create_client@@ puis @@call_async@@ côté client.</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : @@ros2 run mon_robot surveillance --ros-args -p seuil:=25.0@@, puis @@ros2 topic pub /temperature sensor_msgs/msg/Temperature "{temperature: 30.0}"@@ dans un autre terminal.</p>`,
    quiz: [
      { q: "Le callback d'un abonnement fait un calcul de 2 s. Conséquence ?", options: ["Aucune", "Pendant 2 s, le nœud ne traite plus ses autres messages ni ses minuteurs", "ROS lance un nouveau thread automatiquement", "Le message est perdu"], answer: 1, explain: "Avec l'exécuteur par défaut (un seul thread), un callback lent bloque tout le nœud." }
    ],
    challenge: {
      prompt: R`<p>Le capteur simulé publie la température sur @@/temperature@@ (@@sensor_msgs/msg/Temperature@@) toutes les 0,5 s. Écris le nœud @@surveillance@@ :</p><ul><li>un paramètre @@seuil@@ valant 28.0 par défaut ;</li><li>à chaque mesure, il publie sur @@/alerte@@ un @@std_msgs/msg/Bool@@ : vrai si la température dépasse le seuil ;</li><li>il écrit un avertissement (WARN) <em>une seule fois</em> quand la surchauffe commence, pas à chaque mesure.</li></ul>`,
      starter: SURV_DEBUT, solution: SURV, tests: SURV_TESTS,
      expected: "[False, False, False, False, True, True, True, False, False, False]\n['surveillance']\n28.0\n",
      hint: "Garde l'état précédent (self.en_alerte) : n'écris le WARN que si alerte est vrai et que self.en_alerte était faux. Publie Bool(data=alerte) à chaque mesure."
    }
  },
  {
    id: "ro-07", section: "Les mathématiques du mouvement", title: "Odométrie d'un robot à deux roues", xp: 110,
    theory: R`<p>Un robot à <strong>entraînement différentiel</strong> a deux roues motrices de chaque côté d'un axe (et une roue folle). Les encodeurs donnent la vitesse de chaque roue ; l'<strong>odométrie</strong> en déduit la position, pas à pas :</p>
~~~text
v = (v_droite + v_gauche) / 2          vitesse d'avance (m/s)
ω = (v_droite − v_gauche) / entraxe    vitesse de rotation (rad/s), positive vers la gauche
x ← x + v · cos(θ + ω·dt/2) · dt        on prend le cap au milieu du pas
y ← y + v · sin(θ + ω·dt/2) · dt
θ ← θ + ω · dt                           ramené dans [−π, π] avec atan2(sin θ, cos θ)
~~~
<ul><li>deux roues à la même vitesse : ligne droite ; vitesses opposées : rotation sur place ; vitesses différentes : arc de cercle ;</li>
<li>l'odométrie <strong>dérive</strong> : glissement, diamètre de roue approximatif, entraxe mal mesuré. Les erreurs s'accumulent ; on la corrige avec la centrale inertielle, le lidar (SLAM) ou des balises ;</li>
<li>dans ROS 2, le contrôleur de base publie le résultat sur @@/odom@@ (@@nav_msgs/msg/Odometry@@) et la transformation @@odom → base_link@@.</li></ul>`,
    quiz: [
      { q: "Roue gauche à 0,1 m/s, roue droite à 0,3 m/s : le robot…", options: ["avance tout droit", "tourne vers la gauche en avançant", "tourne vers la droite en avançant", "tourne sur place"], answer: 1, explain: "La roue droite va plus vite : ω > 0, le robot tourne à gauche, et v = 0,2 m/s." }
    ],
    challenge: {
      prompt: R`<p>Écris @@odometrie(x, y, theta, v_gauche, v_droite, entraxe, dt)@@ qui renvoie la nouvelle pose, avec le cap au milieu du pas et theta ramené dans [−π, π]. Le test fait rouler le robot en ligne droite, sur place, puis en cercle, et trace la trajectoire.</p>`,
      starter: ODO_DEBUT, solution: ODO, tests: ODO_TESTS,
      expected: "ligne droite : [0.4, 0.0, 0.0]\nsur place : [0.0, 0.0, 1.333]\ncercle : rayon 0.75 · retour au départ : True\n",
      hint: "v est la moyenne des deux roues, ω leur différence divisée par l'entraxe. Utilise theta + ω·dt/2 dans le cosinus et le sinus, puis math.atan2(math.sin(t), math.cos(t)) pour ramener l'angle."
    }
  },
  {
    id: "ro-08", section: "Les mathématiques du mouvement", title: "Le régulateur PID", xp: 130,
    theory: R`<p>Faire tourner un moteur à 1 m/s, maintenir un drone à 2 m, garder une pince à 30° : on mesure, on compare à la consigne, on corrige. Le <strong>PID</strong> calcule la commande à partir de l'erreur @@e = consigne − mesure@@ :</p>
~~~text
u = Kp · e  +  Ki · ∫ e dt  +  Kd · de/dt
~~~
<ul><li><strong>P</strong> (proportionnel) : corrige d'autant plus que l'erreur est grande. Seul, il laisse souvent une <em>erreur statique</em> (il faut une erreur pour produire une commande) ; trop fort, il fait osciller ;</li>
<li><strong>I</strong> (intégral) : accumule l'erreur passée et supprime l'erreur statique ; trop fort, il provoque des dépassements ;</li>
<li><strong>D</strong> (dérivé) : freine quand l'erreur diminue vite et amortit ; il amplifie le bruit de mesure, on le garde petit ou on filtre la dérivée.</li></ul>
<p>Deux détails qui distinguent un PID de livre d'un PID qui marche :</p>
<ul><li><strong>bornes</strong> : une commande moteur est limitée (tension, PWM de 0 à 100 %) ;</li>
<li><strong>anti-saturation</strong> (anti-windup) : quand la sortie est bornée, on arrête d'intégrer, sinon l'intégrale gonfle et le système dépasse largement une fois la consigne atteinte.</li></ul>
<p>Réglage pratique : I et D à zéro, monter P jusqu'à une réponse rapide qui oscille un peu ; ajouter I pour annuler l'erreur finale ; un peu de D si ça dépasse. Toujours à partir de mesures enregistrées, jamais à l'œil.</p>`,
    quiz: [
      { q: "Avec P seul, la vitesse se stabilise à 0,8 au lieu de 1. Quel terme ajouter ?", options: ["D", "I", "Augmenter la consigne", "Rien"], answer: 1, explain: "L'intégrale accumule l'erreur restante jusqu'à l'annuler." },
      { q: "À quoi sert l'anti-saturation ?", options: ["À accélérer", "À empêcher l'intégrale de grossir pendant que la commande est bornée, ce qui évite un gros dépassement ensuite", "À filtrer le bruit", "À économiser la batterie"], answer: 1, explain: "Sans elle, l'intégrale « se souvient » de toute la période saturée." }
    ],
    challenge: {
      prompt: R`<p>Écris la classe @@PID@@ : méthode @@commande(erreur, dt)@@ avec les trois termes, une sortie bornée entre @@u_min@@ et @@u_max@@, et l'anti-saturation (on n'ajoute pas l'erreur à l'intégrale quand la sortie serait hors bornes). Pas de terme dérivé au premier appel. Le test règle la vitesse d'un moteur freiné par un couple résistant et trace les réponses P, PI et PID.</p>`,
      starter: PID_DEBUT, solution: PID, tests: PID_TESTS,
      expected: "P seul, erreur finale > 0,2 : True\nPI, erreur finale < 1 % : True\nPID, dépassement < 10 % : True et bornes respectées : True\npas d'emballement de l'intégrale : True\n",
      hint: "Garde self.integrale et self.erreur_prec. Dérivée nulle au premier appel. Calcule u avec l'intégrale candidate (integrale + erreur·dt) ; ne mets à jour self.integrale que si u est strictement entre les bornes ; renvoie max(u_min, min(u_max, u))."
    }
  },
  {
    id: "ro-09", section: "Les mathématiques du mouvement", title: "Fusionner gyroscope et accéléromètre", xp: 120,
    theory: R`<p>Une centrale inertielle (MPU-6050, BNO085) donne deux mesures de l'inclinaison, toutes deux imparfaites :</p>
<ul><li>le <strong>gyroscope</strong> mesure la vitesse de rotation ; on l'intègre pour avoir l'angle. Précis sur le court terme, il <em>dérive</em> : un petit biais s'accumule sans fin ;</li>
<li>l'<strong>accéléromètre</strong> voit la gravité et donne l'angle directement (@@atan2(ay, az)@@). Juste en moyenne, il est <em>bruité</em> et perturbé par les accélérations du robot.</li></ul>
<p>Le <strong>filtre complémentaire</strong> prend le meilleur des deux : surtout le gyroscope (rapide), un peu de l'accéléromètre (pour corriger la dérive) :</p>
~~~text
angle ← α · (angle + gyro · dt) + (1 − α) · angle_accel          α ≈ 0,98
~~~
<p>C'est un filtre passe-haut sur le gyroscope et passe-bas sur l'accéléromètre, en une ligne. Le filtre de Kalman fait la même fusion en estimant aussi les incertitudes ; le BNO085 la fait déjà dans sa puce. Dans ROS 2, les mesures arrivent sur @@/imu/data@@ (@@sensor_msgs/msg/Imu@@) et le paquet @@imu_filter_madgwick@@ fait la fusion.</p>`,
    quiz: [
      { q: "Pourquoi ne pas intégrer seulement le gyroscope ?", options: ["Il est trop lent", "Son biais s'accumule : l'angle dérive sans limite", "Il ne mesure pas la rotation", "Il consomme trop"], answer: 1, explain: "Un biais de 0,05 rad/s donne 3 rad d'erreur en une minute." }
    ],
    challenge: {
      prompt: R`<p>Écris @@filtre_complementaire(angle, gyro, angle_accel, dt, alpha=0.98)@@. Le test simule une inclinaison qui oscille, un gyroscope biaisé et un accéléromètre bruité, compare les trois estimations et les trace.</p>`,
      starter: FILTRE_DEBUT, solution: FILTRE, tests: FILTRE_TESTS,
      expected: "le gyroscope seul dérive : True\nle filtre bat le gyroscope et l'accéléromètre : True\nerreur du filtre < 0,03 rad : True\n",
      hint: "Prédiction par le gyroscope (angle + gyro·dt), pondérée par alpha, plus (1 − alpha) fois l'angle de l'accéléromètre."
    }
  },
  {
    id: "ro-10", section: "Les mathématiques du mouvement", title: "Cinématique d'un bras", xp: 130,
    theory: R`<p>Un bras à deux articulations dans un plan (épaule @@t1@@, coude @@t2@@, segments @@l1@@ et @@l2@@) :</p>
<p><strong>Cinématique directe</strong> : des angles vers la position de la pince. On additionne les segments :</p>
~~~text
x = l1·cos(t1) + l2·cos(t1 + t2)
y = l1·sin(t1) + l2·sin(t1 + t2)
~~~
<p><strong>Cinématique inverse</strong> : de la position voulue vers les angles. Par la loi des cosinus :</p>
~~~text
cos(t2) = (x² + y² − l1² − l2²) / (2·l1·l2)        hors de [−1, 1] : point inatteignable
t2 = acos(…)                                         ≥ 0 : coude vers le bas (−t2 : coude vers le haut)
t1 = atan2(y, x) − atan2(l2·sin(t2), l1 + l2·cos(t2))
~~~
<ul><li>deux solutions en général (coude haut ou bas), aucune hors de l'espace de travail (trop loin ou trop près) ;</li>
<li>bras tendu ou complètement replié : <strong>singularité</strong>, un petit déplacement demande une rotation énorme ; on les évite dans les trajectoires ;</li>
<li>pour 5 ou 6 axes (SO-101, bras industriels), on écrit le modèle avec les paramètres de Denavit-Hartenberg ou on laisse MoveIt 2 et ses solveurs (KDL, TRAC-IK) faire le calcul.</li></ul>`,
    quiz: [
      { q: "cos(t2) calculé vaut 1,3. Que conclure ?", options: ["Une erreur d'arrondi", "Le point est hors d'atteinte : plus loin que l1 + l2", "Il faut prendre le coude haut", "t2 = 1,3 rad"], answer: 1, explain: "Un cosinus ne dépasse jamais 1 : aucune configuration n'atteint ce point." }
    ],
    challenge: {
      prompt: R`<p>Écris @@directe(t1, t2, l1, l2)@@ et @@inverse(x, y, l1, l2)@@ (coude vers le bas, @@t2 ≥ 0@@, @@None@@ hors d'atteinte) pour un bras de 12 cm et 10 cm. Le test vérifie que @@directe(inverse(cible))@@ redonne la cible et dessine le bras.</p>`,
      starter: CINE_DEBUT, solution: CINE, tests: CINE_TESTS,
      expected: "tendu : (0.22, 0.0)  plié : (0.1, 0.12)\ninverse puis directe redonne la cible : True\nhors d'atteinte : None None\n",
      hint: "Directe : somme des deux segments. Inverse : c2 = (x²+y²−l1²−l2²)/(2·l1·l2) ; None si c2 hors de [−1, 1] ; t2 = math.acos(c2) ; t1 = atan2(y, x) − atan2(l2·sin t2, l1 + l2·cos t2)."
    }
  },
  {
    id: "ro-11", section: "Mission", title: "Mission : s'arrêter avant le mur", xp: 150,
    theory: R`<p>Tout se rejoint : un nœud qui <em>lit un capteur</em> (lidar sur @@/scan@@), <em>décide</em> (régulateur proportionnel borné) et <em>commande</em> la base (@@/cmd_vel@@). C'est la boucle de tout robot mobile.</p>
<p>Un message @@sensor_msgs/msg/LaserScan@@ contient des distances régulièrement espacées en angle :</p>
~~~text
angle_min = −30°, angle_max = +30°, angle_increment = 1°   →   61 valeurs dans ranges
ranges[0] : à droite (−30°)      ranges[30] : droit devant      ranges[60] : à gauche (+30°)
~~~
<ul><li>un rayon isolé peut mentir (reflet, poussière) : on prend le <strong>minimum sur un petit cône</strong> devant le robot ;</li>
<li>la commande est <strong>bornée</strong> (@@vitesse_max@@) : loin du mur, le robot roule à vitesse maximale ; près du mur, la commande proportionnelle le ralentit jusqu'à l'arrêt ;</li>
<li>les réglages sont des <strong>paramètres</strong> : distance, vitesse, gain se changent sans toucher au code.</li></ul>
<p>Le monde simulé : un robot à roues dans un couloir, un mur à 2 m. Vitesse limitée à 0,5 m/s, accélération à 1 m/s², rayon de 15 cm. Au contact, il s'arrête et le journal signale la collision.</p>`,
    quiz: [
      { q: "Pourquoi borner la commande plutôt que de prendre Kp · erreur tel quel ?", options: ["Pour faire joli", "Loin du mur, Kp · erreur demanderait une vitesse dangereuse ou impossible", "ROS l'impose", "Pour économiser des messages"], answer: 1, explain: "La saturation garde le robot dans ses limites ; le proportionnel ne joue qu'à l'approche." }
    ],
    challenge: {
      prompt: R`<p>Le robot fonce dans le mur. Corrige le callback @@scan@@ : mesure la distance devant (minimum sur ±5° autour du centre), puis commande une vitesse proportionnelle à l'erreur par rapport à @@distance_cible@@, bornée à ±@@vitesse_max@@. Le robot doit s'arrêter à 50 cm du mur (à 3 cm près), sans collision.</p>`,
      starter: MISSION_DEBUT, solution: MISSION, tests: MISSION_TESTS,
      expected: "collision : False\narrêt à 0,5 m du mur (± 3 cm) : True\nvitesse demandée ≤ 0,3 m/s : True\nle robot reste au milieu : True\n",
      hint: "milieu = len(msg.ranges) // 2 ; devant = min(msg.ranges[milieu - 5:milieu + 6]) ; erreur = devant − distance_cible ; t.linear.x = max(−vmax, min(vmax, 0.8 * erreur))."
    }
  }
];
