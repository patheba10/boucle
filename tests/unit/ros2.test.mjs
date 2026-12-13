/* ROS 2 simulé : CLI ros2 dans le terminal (graphe, turtlesim, launch YAML, TF, rosbag2) et minirclpy en Python. */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createShell, evaluate } from "../../public/assets/js/lib/shell/shell.js";

const RUNNER = fileURLToPath(new URL("../../scripts/run_py.py", import.meta.url));
const py = (code) => JSON.parse(spawnSync("python3", [RUNNER], { input: JSON.stringify({ code, stdin: "" }), encoding: "utf8" }).stdout);
const shell = (setup = {}) => createShell({ ros2: { run: ["turtlesim turtlesim_node"] }, ...setup });

test("sans source, ros2 est introuvable ; après source, il répond", () => {
  const sh = createShell({ ros2: { sourced: false } });
  assert.equal(sh.run("ros2 node list").code, 127);
  assert.equal(sh.run("source /opt/ros/jazzy/setup.bash").code, 0);
  assert.equal(sh.run("ros2 node list").code, 0);
});

test("turtlesim : graphe, consigne de vitesse pendant 1 s, mur, champ inconnu refusé", () => {
  const sh = shell();
  assert.match(sh.run("ros2 topic list").out, /\/turtle1\/cmd_vel\n\/turtle1\/color_sensor\n\/turtle1\/pose/);
  sh.run("ros2 topic pub --once /turtle1/cmd_vel geometry_msgs/msg/Twist '{linear: {x: 2.0}}'");
  assert.match(sh.run("ros2 topic echo --once /turtle1/pose --field x").out, /^7\.5/);
  assert.match(sh.run("ros2 topic pub -t 4 /turtle1/cmd_vel geometry_msgs/msg/Twist '{linear: {x: 2.0}}'").out, /Oh no! I hit the wall!/);
  const r = sh.run("ros2 topic pub --once /turtle1/cmd_vel geometry_msgs/msg/Twist '{linear: {xx: 1}}'");
  assert.equal(r.code, 1); assert.match(r.err, /'Vector3' object has no attribute 'xx'/);
});

test("services et paramètres : spawn, set_pen, types de paramètres stricts", () => {
  const sh = shell();
  assert.match(sh.run("ros2 service call /spawn turtlesim/srv/Spawn \"{x: 2, y: 3}\"").out, /Spawn_Response\(name='turtle2'\)/);
  sh.run("ros2 service call /turtle2/set_pen turtlesim/srv/SetPen \"{r: 255, g: 0, b: 0, width: 4}\"");
  assert.match(sh.run("ros2 param set /turtlesim background_r 1.5").out, /is of type \{integer\}, setting it to \{double\}/);
  assert.equal(sh.run("ros2 param set /turtlesim background_r 10").code, 0);
  const res = evaluate(sh, { ros2: { nodes: { "/turtlesim": { params: { background_r: 10 } } }, turtles: { "/turtle2": { pen: { r: 255, g: 0, b: 0 }, minX: 1.9, maxX: 2.1 } } } });
  assert.ok(res.every((x) => x.ok), JSON.stringify(res));
});

test("launch YAML : arguments, espaces de noms, remappage, mimic", () => {
  const L = "launch:\n- arg: {name: r, default: '100'}\n- node: {pkg: turtlesim, exec: turtlesim_node, name: sim, namespace: t1, param: [{name: background_r, value: $(var r)}]}\n- node: {pkg: turtlesim, exec: turtlesim_node, name: sim, namespace: t2}\n- node:\n    pkg: turtlesim\n    exec: mimic\n    remap:\n    - {from: /input/pose, to: /t1/turtle1/pose}\n    - {from: /output/cmd_vel, to: /t2/turtle1/cmd_vel}\n";
  const sh = createShell({ ros2: {}, files: { "/home/eleve/a.launch.yaml": L } });
  assert.equal(sh.run("ros2 launch a.launch.yaml r:=30").code, 0);
  sh.run("ros2 topic pub --once /t1/turtle1/cmd_vel geometry_msgs/msg/Twist '{linear: {x: 1.0}, angular: {z: 1.0}}'");
  const res = evaluate(sh, { ros2: { nodes: { "/t1/sim": { params: { background_r: 30 } }, "/mimic": {} }, mimicSync: [["/t1/turtle1", "/t2/turtle1"]] } });
  assert.ok(res.every((x) => x.ok), JSON.stringify(res));
  const bad = createShell({ ros2: {}, files: { "/home/eleve/b.launch.yaml": "launch:\n- node: {pkg: turtlesim, exec: turtlesim}\n" } });
  assert.match(bad.run("ros2 launch b.launch.yaml").err, /executable 'turtlesim' not found/);
});

test("TF : chaîne de transformations statiques composée par tf2_echo", () => {
  const sh = createShell({ ros2: {} });
  sh.run("ros2 run tf2_ros static_transform_publisher --x 1 --yaw 1.5707963 --frame-id base_link --child-frame-id a");
  sh.run("ros2 run tf2_ros static_transform_publisher --x 2 --frame-id a --child-frame-id b");
  assert.match(sh.run("ros2 run tf2_ros tf2_echo base_link b").out, /Translation: \[1\.000, 2\.000, 0\.000\]/);
  assert.match(sh.run("ros2 run tf2_ros tf2_echo base_link inconnu").out, /frame does not exist/);
});

test("rosbag2 : record puis info", () => {
  const sh = shell();
  sh.run("ros2 bag record -o b1 /turtle1/pose");
  assert.match(sh.run("ros2 bag info b1").out, /Topic: \/turtle1\/pose \| Type: turtlesim\/msg\/Pose \| Count: 188/);
});

test("minirclpy : minuteur, publication, abonnement, paramètres en ligne de commande, service", () => {
  const r = py(`import rclpy
from rclpy.node import Node
from std_msgs.msg import Int32
from example_interfaces.srv import AddTwoInts
class A(Node):
    def __init__(self):
        super().__init__("a")
        self.declare_parameter("pas", 1)
        self.p = self.create_publisher(Int32, "n", 10); self.i = 0
        self.create_timer(1.0, self.t)
    def t(self):
        self.i += self.get_parameter("pas").value; self.p.publish(Int32(data=self.i))
class B(Node):
    def __init__(self):
        super().__init__("b"); self.vu = []
        self.create_subscription(Int32, "n", lambda m: self.vu.append(m.data), 10)
        self.create_service(AddTwoInts, "add", self.add)
    def add(self, req, res):
        res.sum = req.a + req.b; return res
rclpy.init(args=["--ros-args", "-p", "pas:=3"])
a, b = A(), B()
rclpy.boucle.duree = 3.0
rclpy.spin(a)
print(b.vu)
c = a.create_client(AddTwoInts, "add"); f = c.call_async(AddTwoInts.Request(a=2, b=5))
rclpy.spin_until_future_complete(a, f); print(f.result().sum)`);
  assert.equal(r.err, null);
  assert.match(r.out, /\[3, 6, 9\]\n7\n$/);
});

test("minirclpy : le robot du couloir heurte le mur sans régulation", () => {
  const r = py(`import rclpy
from rclpy.node import Node
from geometry_msgs.msg import Twist
rclpy.boucle.scene("couloir", mur=1.0, duree=6)
class F(Node):
    def __init__(self):
        super().__init__("fonce"); self.p = self.create_publisher(Twist, "/cmd_vel", 10); self.create_timer(0.1, self.t)
    def t(self):
        m = Twist(); m.linear.x = 0.5; self.p.publish(m)
rclpy.init(); rclpy.spin(F()); print(rclpy.boucle.monde.collision)`);
  assert.equal(r.err, null);
  assert.match(r.out, /Collision/); assert.match(r.out, /True\n$/);
});
