/* ROS 2 simulé dans le terminal (Jazzy) : graphe de nœuds, topics, services, paramètres, fichiers de lancement YAML,
   transformations statiques (TF), rosbag2. Nœuds disponibles : turtlesim (turtlesim_node, mimic, draw_square,
   turtle_teleop_key), demo_nodes_cpp et demo_nodes_py (talker, listener), tf2_ros (static_transform_publisher,
   tf2_echo), tf2_tools (view_frames). Les nœuds lancés par ros2 run ou ros2 launch « tournent dans un autre terminal » :
   la commande rend la main et le nœud reste dans le graphe. Chaque commande ros2 fait avancer l'horloge d'une seconde.
   Mise en place : setup.ros2 = { distro, sourced, run: ["turtlesim turtlesim_node", …], params: {"/turtlesim": {…}} }.
   Critère : EXTRA_CHECKS.ros2 (voir en bas). */
import { COMMANDS, EXTRA_CHECKS, SETUP_HOOKS } from "../shell/commands.js";
import { load } from "../../vendor/js-yaml.mjs";

export const DISTRO = "jazzy";
const EPOCH = 1765617000;
const W = 11.088889; // largeur de la fenêtre de turtlesim
const HOME_POSE = 5.544445;

export class RosErr extends Error { constructor(msg, code = 1) { super(msg); this.code = code; } }

/* ----- interfaces : champs [nom, type, défaut] ----- */
const F64 = "float64", F32 = "float32", U8 = "uint8", STR = "string";
const MSG = {
  "std_msgs/msg/String": { doc: "# This was originally provided as an example message.\n# It is deprecated as of Foxy\n# It is recommended to create your own semantically meaningful message.\n# However if you would like to continue using this please use the equivalent in example_msgs.\n", f: [["data", STR]] },
  "std_msgs/msg/Float64": { f: [["data", F64]] },
  "geometry_msgs/msg/Vector3": { doc: "# This represents a vector in free space.\n", f: [["x", F64], ["y", F64], ["z", F64]] },
  "geometry_msgs/msg/Twist": { doc: "# This expresses velocity in free space broken into its linear and angular parts.\n", f: [["linear", "geometry_msgs/msg/Vector3"], ["angular", "geometry_msgs/msg/Vector3"]] },
  "turtlesim/msg/Pose": { f: [["x", F32], ["y", F32], ["theta", F32], ["linear_velocity", F32], ["angular_velocity", F32]] },
  "turtlesim/msg/Color": { f: [["r", U8], ["g", U8], ["b", U8]] },
  "sensor_msgs/msg/LaserScan": { doc: "# Single scan from a planar laser range-finder\n", f: [["header", "std_msgs/msg/Header"], ["angle_min", F32], ["angle_max", F32], ["angle_increment", F32], ["time_increment", F32], ["scan_time", F32], ["range_min", F32], ["range_max", F32], ["ranges", F32 + "[]"], ["intensities", F32 + "[]"]] },
  "std_msgs/msg/Header": { doc: "# Standard metadata for higher-level stamped data types.\n", f: [["stamp", "builtin_interfaces/msg/Time"], ["frame_id", STR]] },
  "builtin_interfaces/msg/Time": { f: [["sec", "int32"], ["nanosec", "uint32"]] },
  "geometry_msgs/msg/Quaternion": { f: [["x", F64, 0], ["y", F64, 0], ["z", F64, 0], ["w", F64, 1]] },
  "geometry_msgs/msg/Transform": { f: [["translation", "geometry_msgs/msg/Vector3"], ["rotation", "geometry_msgs/msg/Quaternion"]] },
  "geometry_msgs/msg/TransformStamped": { f: [["header", "std_msgs/msg/Header"], ["child_frame_id", STR], ["transform", "geometry_msgs/msg/Transform"]] },
  "tf2_msgs/msg/TFMessage": { f: [["transforms", "geometry_msgs/msg/TransformStamped[]"]] },
  "rcl_interfaces/msg/Log": { f: [["stamp", "builtin_interfaces/msg/Time"], ["level", U8], ["name", STR], ["msg", STR], ["file", STR], ["function", STR], ["line", "uint32"]] },
  "rcl_interfaces/msg/ParameterEvent": { f: [["stamp", "builtin_interfaces/msg/Time"], ["node", STR]] }
};
const SRV = {
  "std_srvs/srv/Empty": { req: [], res: [] },
  "turtlesim/srv/Spawn": { req: [["x", F32], ["y", F32], ["theta", F32], ["name", STR]], res: [["name", STR]] },
  "turtlesim/srv/Kill": { req: [["name", STR]], res: [] },
  "turtlesim/srv/SetPen": { req: [["r", U8], ["g", U8], ["b", U8], ["width", U8], ["off", U8]], res: [] },
  "turtlesim/srv/TeleportAbsolute": { req: [["x", F32], ["y", F32], ["theta", F32]], res: [] },
  "turtlesim/srv/TeleportRelative": { req: [["linear", F32], ["angular", F32]], res: [] },
  "example_interfaces/srv/AddTwoInts": { req: [["a", "int64"], ["b", "int64"]], res: [["sum", "int64"]] }
};
const ACTION = { "turtlesim/action/RotateAbsolute": { goal: [["theta", F32]], result: [["delta", F32]], feedback: [["remaining", F32]] } };
const PARAM_SRV = ["describe_parameters", "get_parameter_types", "get_parameters", "get_type_description", "list_parameters", "set_parameters", "set_parameters_atomically"];
const PARAM_SRV_T = { describe_parameters: "rcl_interfaces/srv/DescribeParameters", get_parameter_types: "rcl_interfaces/srv/GetParameterTypes", get_parameters: "rcl_interfaces/srv/GetParameters", get_type_description: "type_description_interfaces/srv/GetTypeDescription", list_parameters: "rcl_interfaces/srv/ListParameters", set_parameters: "rcl_interfaces/srv/SetParameters", set_parameters_atomically: "rcl_interfaces/srv/SetParametersAtomically" };

const isNum = (t) => /^(float|int|uint)\d+$/.test(t);
const isFloat = (t) => /^float/.test(t);
function defaults(fields) {
  const o = {};
  for (const [n, t, d] of fields) {
    if (t.endsWith("[]")) o[n] = [];
    else if (MSG[t]) o[n] = defaults(MSG[t].f);
    else o[n] = d !== undefined ? d : t === STR ? "" : t === "bool" ? false : 0;
  }
  return o;
}
/** Remplit un message à partir du YAML de la ligne de commande, comme rosidl : champ inconnu = erreur. */
function populate(fields, typeName, given, path = "") {
  const o = defaults(fields);
  if (given == null) return o;
  if (typeof given !== "object" || Array.isArray(given)) throw new RosErr("Failed to populate field: The passed value must be a dict, got " + JSON.stringify(given));
  const short = typeName.split("/").pop();
  for (const [k, v] of Object.entries(given)) {
    const f = fields.find((x) => x[0] === k);
    if (!f) throw new RosErr("Failed to populate field: '" + short + "' object has no attribute '" + k + "'");
    const t = f[1];
    if (MSG[t] && !t.endsWith("[]")) o[k] = populate(MSG[t].f, t, v, path + k + ".");
    else if (isNum(t)) {
      if (typeof v !== "number") throw new RosErr("Failed to populate field: The '" + k + "' field must be of type '" + (isFloat(t) ? "float" : "int") + "'");
      if (!isFloat(t) && !Number.isInteger(v)) throw new RosErr("Failed to populate field: The '" + k + "' field must be of type 'int'");
      if (t === U8 && (v < 0 || v > 255)) throw new RosErr("Failed to populate field: The '" + k + "' field must be an unsigned integer in [0, 255]");
      o[k] = isFloat(t) ? +v : v;
    } else if (t === STR) o[k] = String(v);
    else o[k] = v;
  }
  return o;
}
const pyNum = (v, t) => (isFloat(t) && Number.isInteger(v) ? v.toFixed(1) : String(v));
function repr(fields, typeName, o, suffix = "") {
  const [pkg, kind, name] = typeName.split("/");
  return pkg + "." + kind + "." + name + suffix + "(" + fields.map(([n, t]) => n + "=" + (MSG[t] && !t.endsWith("[]") ? repr(MSG[t].f, t, o[n]) : t === STR ? "'" + o[n] + "'" : Array.isArray(o[n]) ? "[]" : pyNum(o[n], t))).join(", ") + ")";
}
function yamlOf(fields, o, ind = "") {
  return fields.map(([n, t]) => {
    if (MSG[t] && !t.endsWith("[]")) return ind + n + ":\n" + yamlOf(MSG[t].f, o[n], ind + "  ");
    if (t === STR) return ind + n + ": " + (o[n] === "" ? "''" : /^[\w ./:-]+$/.test(o[n]) && !/^\d/.test(o[n]) ? o[n] : "'" + o[n] + "'");
    if (Array.isArray(o[n])) return ind + n + (o[n].length ? ":\n" + o[n].map((x) => ind + "- " + x).join("\n") : ": []");
    return ind + n + ": " + pyNum(isFloat(t) && t === F32 ? Math.fround(o[n]) : o[n], t);
  }).join("\n");
}
function showFields(fields, ind = "\t", top = true) {
  let s = "";
  for (const [n, t, d] of fields) {
    const base = t.replace("[]", ""); const arr = t.endsWith("[]") ? "[]" : "";
    const short = MSG[base] ? base.split("/").pop() + arr : t;
    s += (top ? "" : ind) + short + (MSG[base] ? "  " : " ") + n + (d !== undefined && !MSG[base] ? " " + pyNum(d, t) : "") + "\n";
    if (MSG[base]) s += showFields(MSG[base].f, top ? "\t" : ind + "\t", false);
  }
  return s;
}
export function interfaceShow(type) {
  if (MSG[type]) return (MSG[type].doc ? MSG[type].doc + "\n" : "") + showFields(MSG[type].f);
  if (SRV[type]) return showFields(SRV[type].req) + "---\n" + showFields(SRV[type].res);
  if (ACTION[type]) { const a = ACTION[type]; return "# The desired heading in radians\n" + showFields(a.goal) + "---\n# The angular displacement in radians to the starting position\n" + showFields(a.result) + "---\n# The remaining rotation in radians\n" + showFields(a.feedback); }
  return null;
}
const PACKAGES = {
  turtlesim: ["draw_square", "mimic", "turtle_teleop_key", "turtlesim_node"],
  demo_nodes_cpp: ["add_two_ints_client", "add_two_ints_server", "listener", "talker"],
  demo_nodes_py: ["add_two_ints_client", "add_two_ints_server", "listener", "talker"],
  tf2_ros: ["static_transform_publisher", "tf2_echo", "tf2_monitor"],
  tf2_tools: ["view_frames"],
  ros2bag: [], rclpy: [], rclcpp: [], std_msgs: [], geometry_msgs: [], sensor_msgs: [], nav_msgs: [], example_interfaces: [], launch_ros: [], rviz2: ["rviz2"]
};
const DEFAULT_NAME = { turtlesim_node: "turtlesim", mimic: "mimic", draw_square: "draw_square", turtle_teleop_key: "teleop_turtle", talker: "talker", listener: "listener", add_two_ints_server: "add_two_ints_server", add_two_ints_client: "add_two_ints_client", static_transform_publisher: "static_transform_publisher", rviz2: "rviz2" };

/* ----- état ----- */
export function st(sh) {
  if (!sh.ros) sh.ros = { t: 0, nodes: [], tf: [], pid: 4100, bags: {}, logs: [] };
  return sh.ros;
}
const stamp = (r) => (EPOCH + r.t).toFixed(9);
const log = (r, lvl, name, msg) => "[" + lvl + "] [" + stamp(r) + "] [" + name.replace(/^\//, "").split("/").pop() + "]: " + msg + "\n";
function resolve(name, ns, nodeFq) {
  if (name.startsWith("/")) return name;
  if (name.startsWith("~")) return nodeFq + name.slice(1);
  return (ns === "/" ? "" : ns) + "/" + name;
}
const fqOf = (n) => (n.ns === "/" ? "" : n.ns) + "/" + n.name;
function topicName(n, rel) {
  const full = resolve(rel, n.ns, fqOf(n));
  for (const [from, to] of Object.entries(n.remaps)) if (resolve(from, n.ns, fqOf(n)) === full) return resolve(to, n.ns, fqOf(n));
  return full;
}

const TURTLE_PARAMS = () => ({ background_b: 255, background_g: 86, background_r: 69, holonomic: false, start_type_description_service: true, use_sim_time: false });
const BASE_PARAMS = () => ({ start_type_description_service: true, use_sim_time: false });
function newTurtle(x = HOME_POSE, y = HOME_POSE, theta = 0) { return { x, y, theta, lin: 0, ang: 0, pen: { r: 179, g: 184, b: 255, width: 3, off: 0 }, path: 0, moved: false }; }

/** Interfaces d'un nœud : { pubs, subs, srvs, clients, actions } (noms complets). */
export function interfaces(n) {
  const T = (rel) => topicName(n, rel);
  const o = { pubs: [], subs: [], srvs: [], clients: [], actions: [] };
  const fq = fqOf(n);
  o.pubs.push(["/parameter_events", "rcl_interfaces/msg/ParameterEvent"], ["/rosout", "rcl_interfaces/msg/Log"]);
  for (const s of PARAM_SRV) o.srvs.push([fq + "/" + s, PARAM_SRV_T[s]]);
  if (n.exe === "turtlesim_node") {
    for (const name of Object.keys(n.turtles)) {
      o.subs.push([T(name + "/cmd_vel"), "geometry_msgs/msg/Twist"]);
      o.pubs.push([T(name + "/color_sensor"), "turtlesim/msg/Color"], [T(name + "/pose"), "turtlesim/msg/Pose"]);
      o.srvs.push([T(name + "/set_pen"), "turtlesim/srv/SetPen"], [T(name + "/teleport_absolute"), "turtlesim/srv/TeleportAbsolute"], [T(name + "/teleport_relative"), "turtlesim/srv/TeleportRelative"]);
      o.actions.push([T(name + "/rotate_absolute"), "turtlesim/action/RotateAbsolute"]);
    }
    o.srvs.push([T("clear"), "std_srvs/srv/Empty"], [T("kill"), "turtlesim/srv/Kill"], [T("reset"), "std_srvs/srv/Empty"], [T("spawn"), "turtlesim/srv/Spawn"]);
  } else if (n.exe === "mimic") {
    o.subs.push([T("input/pose"), "turtlesim/msg/Pose"]); o.pubs.push([T("output/cmd_vel"), "geometry_msgs/msg/Twist"]);
  } else if (n.exe === "turtle_teleop_key" || n.exe === "draw_square") {
    o.pubs.push([T("turtle1/cmd_vel"), "geometry_msgs/msg/Twist"]);
    if (n.exe === "draw_square") { o.subs.push([T("turtle1/pose"), "turtlesim/msg/Pose"]); o.clients.push([T("reset"), "std_srvs/srv/Empty"]); }
  } else if (n.exe === "talker") o.pubs.push([T("chatter"), "std_msgs/msg/String"]);
  else if (n.exe === "listener") o.subs.push([T("chatter"), "std_msgs/msg/String"]);
  else if (n.exe === "add_two_ints_server") o.srvs.push([T("add_two_ints"), "example_interfaces/srv/AddTwoInts"]);
  else if (n.exe === "static_transform_publisher") o.pubs.push(["/tf_static", "tf2_msgs/msg/TFMessage"]);
  for (const k of ["pubs", "subs", "srvs", "clients", "actions"]) o[k].sort((a, b) => a[0].localeCompare(b[0]));
  return o;
}
function graph(r) {
  const topics = new Map(), services = new Map();
  for (const n of r.nodes) {
    const i = interfaces(n);
    for (const [t, ty] of i.pubs) { const e = topics.get(t) || { types: new Set(), pubs: [], subs: [] }; e.types.add(ty); e.pubs.push(n); topics.set(t, e); }
    for (const [t, ty] of i.subs) { const e = topics.get(t) || { types: new Set(), pubs: [], subs: [] }; e.types.add(ty); e.subs.push(n); topics.set(t, e); }
    for (const [s, ty] of i.srvs) services.set(s, { type: ty, node: n });
  }
  for (const [t, e] of r.cliPubs || []) { const g = topics.get(t) || { types: new Set(), pubs: [], subs: [] }; g.types.add(e); topics.set(t, g); }
  return { topics, services };
}
export const findNode = (r, fq) => r.nodes.find((n) => fqOf(n) === fq);

/* ----- turtlesim ----- */
function turtleOf(r, fullTopicPrefix) {
  for (const n of r.nodes) if (n.exe === "turtlesim_node") for (const [name, t] of Object.entries(n.turtles)) if (topicName(n, name) === fullTopicPrefix) return { node: n, name, t };
  return null;
}
/** La tortue applique une consigne de vitesse pendant 1 s (comme turtlesim), à 62,5 Hz. */
function drive(r, node, name, t, v, w, out) {
  const dt = 0.016; let hit = null;
  for (let k = 0; k < 62; k++) {
    t.theta += w * dt; t.theta = Math.atan2(Math.sin(t.theta), Math.cos(t.theta));
    let x = t.x + v * Math.cos(t.theta) * dt, y = t.y + v * Math.sin(t.theta) * dt;
    if (x < 0 || x > W || y < 0 || y > W) { hit = hit || { x, y }; x = Math.min(W, Math.max(0, x)); y = Math.min(W, Math.max(0, y)); }
    if (!t.pen.off) t.path += Math.hypot(x - t.x, y - t.y);
    t.x = x; t.y = y;
  }
  if (v || w) t.moved = true;
  t.lin = 0; t.ang = 0;
  if (hit) out.push(log(r, "WARN", fqOf(node), "Oh no! I hit the wall! (Clamping from [x=" + hit.x.toFixed(6) + ", y=" + hit.y.toFixed(6) + "])"));
  // mimic : chaque nœud abonné à cette pose recopie la consigne sur sa sortie
  const pose = topicName(node, name + "/pose");
  for (const m of r.nodes) if (m.exe === "mimic" && topicName(m, "input/pose") === pose) {
    const target = turtleOf(r, topicName(m, "output/cmd_vel").replace(/\/cmd_vel$/, ""));
    if (target && target.t !== t && !m.busy) { m.busy = true; try { drive(r, target.node, target.name, target.t, v, w, out); } finally { m.busy = false; } }
  }
}

/* ----- lancement d'un nœud ----- */
function parseRosArgs(list) {
  const o = { remaps: {}, params: {}, name: null, ns: null, paramsFile: null };
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a === "-r" || a === "--remap") { const [f, t] = (list[++i] || "").split(":="); if (f === "__node" || f === "__name") o.name = t; else if (f === "__ns") o.ns = t; else if (f && t) o.remaps[f] = t; }
    else if (a === "-p" || a === "--param") { const s = list[++i] || ""; const k = s.indexOf(":="); if (k < 0) throw new RosErr("Couldn't parse parameter override rule: '-p " + s + "'. Expected format: name:=value"); o.params[s.slice(0, k)] = parseValue(s.slice(k + 2)); }
    else if (a === "--params-file") o.paramsFile = list[++i];
  }
  return o;
}
export function parseValue(s) {
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (/^-?\d*\.\d+(e-?\d+)?$|^-?\d+e-?\d+$/i.test(s)) return { double: parseFloat(s) };
  if (/^(true|false)$/i.test(s)) return /^true$/i.test(s);
  return String(s).replace(/^(['"])(.*)\1$/, "$2");
}
const typeOf = (v) => (typeof v === "boolean" ? "bool" : typeof v === "number" ? "integer" : v && v.double !== undefined ? "double" : typeof v === "string" ? "string" : "not set");
const plain = (v) => (v && v.double !== undefined ? v.double : v);

export function startNode(sh, pkg, exe, opts = {}, out = []) {
  const r = st(sh);
  if (!PACKAGES[pkg]) throw new RosErr("Package '" + pkg + "' not found", 1);
  if (!PACKAGES[pkg].includes(exe)) throw new RosErr("No executable found", 1);
  if (exe === "tf2_echo" || exe === "view_frames" || exe === "tf2_monitor") return oneShot(sh, exe, opts, out);
  const ns = opts.ns ? (opts.ns.startsWith("/") ? opts.ns : "/" + opts.ns).replace(/\/$/, "") || "/" : "/";
  let name = opts.name || DEFAULT_NAME[exe];
  if (exe === "static_transform_publisher" && !opts.name) name = "static_transform_publisher_" + Math.abs(hashCode(JSON.stringify(opts.tfArgs || []))).toString(36).slice(0, 6);
  const n = { pkg, exe, name, ns, remaps: opts.remaps || {}, params: { ...(exe === "turtlesim_node" ? TURTLE_PARAMS() : BASE_PARAMS()) }, pid: ++r.pid, started: r.t, label: opts.label || exe };
  if (exe === "turtlesim_node") n.turtles = { turtle1: newTurtle() };
  for (const [k, v] of Object.entries(opts.params || {})) {
    if (exe === "turtlesim_node" && k in n.params && typeOf(n.params[k]) !== typeOf(v)) throw new RosErr("terminate called after throwing an instance of 'rclcpp::exceptions::InvalidParameterTypeException'\n  what():  parameter '" + k + "' has invalid type: Wrong parameter type, parameter {" + k + "} is of type {" + typeOf(n.params[k]) + "}, setting it to {" + typeOf(v) + "} is not allowed.\n[ros2run]: Aborted", 134);
    n.params[k] = v;
  }
  const fq = fqOf(n);
  if (findNode(r, fq)) out.push(log(r, "WARN", "rcl.logging_rosout", "Publisher already registered for node name: '" + fq.replace(/^\//, "") + "'. If this is due to multiple nodes with the same name then all logs for the logger named '" + fq.replace(/^\//, "") + "' will go out over the existing publisher. As soon as any node with that name is destructed it will unregister the publisher, preventing any further logs for that name from being published on the rosout topic."));
  r.nodes.push(n);
  if (exe === "turtlesim_node") {
    out.push(log(r, "INFO", fq, "Starting turtlesim with node name " + fq));
    out.push(log(r, "INFO", fq, "Spawning turtle [turtle1] at x=[5.544445], y=[5.544445], theta=[0.000000]"));
  } else if (exe === "talker") out.push(log(r, "INFO", fq, "Publishing: '" + (pkg === "demo_nodes_py" ? "Hello World: 0" : "Hello World: 1") + "'"));
  else if (exe === "turtle_teleop_key") out.push("Reading from keyboard\n---------------------------\nUse arrow keys to move the turtle.\nUse g|b|v|c|d|e|r|t keys to rotate to absolute orientations. 'f' to cancel a rotation.\n'q' to quit.\n");
  else if (exe === "draw_square") {
    const tu = turtleOf(r, topicName(n, "turtle1"));
    if (tu) { Object.assign(tu.t, newTurtle(), { pen: tu.t.pen }); for (let k = 0; k < 4; k++) { drive(r, tu.node, tu.name, tu.t, 2, 0, out); drive(r, tu.node, tu.name, tu.t, 0, Math.PI / 2, out); } }
  } else if (exe === "static_transform_publisher") {
    const tf = opts.tf; if (!tf) throw new RosErr("static_transform_publisher: --frame-id et --child-frame-id sont obligatoires");
    r.tf = r.tf.filter((x) => x.child !== tf.child);
    r.tf.push({ ...tf, node: fq });
    out.push(log(r, "INFO", fq, "Spawning static_transform_publisher with parent " + tf.parent + " and child " + tf.child));
  }
  return n;
}
function hashCode(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

/* ----- transformations ----- */
function rpyToMat(roll, pitch, yaw) {
  const [cr, sr, cp, sp, cy, sy] = [Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)];
  return [[cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr], [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr], [-sp, cp * sr, cp * cr]];
}
const tfMat = (t) => { const R = rpyToMat(t.roll, t.pitch, t.yaw); return [[...R[0], t.x], [...R[1], t.y], [...R[2], t.z], [0, 0, 0, 1]]; };
const mul = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
function inv(M) { const R = [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]]; const t = [0, 1, 2].map((i) => -(R[i][0] * M[0][3] + R[i][1] * M[1][3] + R[i][2] * M[2][3])); return [[...R[0], t[0]], [...R[1], t[1]], [...R[2], t[2]], [0, 0, 0, 1]]; }
/** Matrice qui exprime le repère `child` dans `parent`, en remontant l'arbre jusqu'à une racine commune. */
export function lookup(r, target, source) {
  const toRoot = (f) => { let M = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]; const seen = new Set(); let cur = f; while (true) { const e = r.tf.find((x) => x.child === cur); if (!e || seen.has(cur)) return { root: cur, M }; seen.add(cur); M = mul(tfMat(e), M); cur = e.parent; } };
  const known = (f) => r.tf.some((x) => x.child === f || x.parent === f);
  if (!known(target)) return { err: 'Invalid frame ID "' + target + '" passed to canTransform argument target_frame - frame does not exist' };
  if (!known(source)) return { err: 'Invalid frame ID "' + source + '" passed to canTransform argument source_frame - frame does not exist' };
  const a = toRoot(target), b = toRoot(source);
  if (a.root !== b.root) return { err: "Could not find a connection between '" + target + "' and '" + source + "' because they are not part of the same tree.Tf has two or more unconnected trees." };
  return { M: mul(inv(a.M), b.M) };
}
function matToQuatRpy(M) {
  const tr = M[0][0] + M[1][1] + M[2][2]; let x, y, z, w;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = 0.25 * s; x = (M[2][1] - M[1][2]) / s; y = (M[0][2] - M[2][0]) / s; z = (M[1][0] - M[0][1]) / s; }
  else if (M[0][0] > M[1][1] && M[0][0] > M[2][2]) { const s = Math.sqrt(1 + M[0][0] - M[1][1] - M[2][2]) * 2; w = (M[2][1] - M[1][2]) / s; x = 0.25 * s; y = (M[0][1] + M[1][0]) / s; z = (M[0][2] + M[2][0]) / s; }
  else if (M[1][1] > M[2][2]) { const s = Math.sqrt(1 + M[1][1] - M[0][0] - M[2][2]) * 2; w = (M[0][2] - M[2][0]) / s; x = (M[0][1] + M[1][0]) / s; y = 0.25 * s; z = (M[1][2] + M[2][1]) / s; }
  else { const s = Math.sqrt(1 + M[2][2] - M[0][0] - M[1][1]) * 2; w = (M[1][0] - M[0][1]) / s; x = (M[0][2] + M[2][0]) / s; y = (M[1][2] + M[2][1]) / s; z = 0.25 * s; }
  const roll = Math.atan2(M[2][1], M[2][2]), pitch = Math.asin(Math.max(-1, Math.min(1, -M[2][0]))), yaw = Math.atan2(M[1][0], M[0][0]);
  return { q: [x, y, z, w], rpy: [roll, pitch, yaw] };
}
const f3 = (v) => { const s = (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3); return s === "-0.000" ? "0.000" : s; };
function oneShot(sh, exe, opts, out) {
  const r = st(sh); const a = opts.positional || [];
  if (exe === "tf2_echo") {
    if (a.length < 2) throw new RosErr("Usage: tf2_echo source_frame target_frame [echo_rate]\n\nThis will echo the transform from the coordinate frame of the source_frame\nto the coordinate frame of the target_frame. \nNote: This is the transform to get data from target_frame into the source_frame.\nDefault echo rate is 1 if echo_rate is not given.", 255);
    const L = lookup(r, a[0], a[1]);
    if (L.err) { out.push(log(r, "INFO", "tf2_echo", "Waiting for transform " + a[0] + " ->  " + a[1] + ": " + L.err)); out.push("(simulateur : tf2_echo attend indéfiniment sur une vraie machine ; Ctrl+C pour l'arrêter)\n"); return null; }
    const M = L.M; const { q, rpy } = matToQuatRpy(M);
    out.push("At time 0.0\n- Translation: [" + [M[0][3], M[1][3], M[2][3]].map(f3).join(", ") + "]\n- Rotation: in Quaternion (xyzw) [" + q.map(f3).join(", ") + "]\n- Rotation: in RPY (radian) [" + rpy.map(f3).join(", ") + "]\n- Rotation: in RPY (degree) [" + rpy.map((v) => f3(v * 180 / Math.PI)).join(", ") + "]\n- Matrix:\n" + M.map((row) => " " + row.map((v) => f3(v).padStart(7)).join("")).join("\n") + "\n");
    out.push("(simulateur : tf2_echo affiche la transformation une fois par seconde ; Ctrl+C pour l'arrêter)\n");
    return null;
  }
  if (exe === "view_frames") {
    const name = "frames_2026-12-13_08.30.00";
    const lines = r.tf.map((e) => '"' + e.parent + '" -> "' + e.child + '"[label=" Broadcaster: ' + e.node + '\\nAverage rate: 10000.0\\nBuffer length: 0.0\\nMost recent transform: 0.0\\nOldest transform: 0.0\\n"];');
    sh.fs.write(sh.abs(name + ".gv"), "digraph G {\n" + lines.join("\n") + "\n}\n", sh.user);
    sh.fs.write(sh.abs(name + ".pdf"), "%PDF-1.4 (arbre TF simulé)\n" + r.tf.map((e) => e.parent + " -> " + e.child).join("\n") + "\n", sh.user);
    out.push(log(r, "INFO", "view_frames", "Listening to tf data for 5.0 seconds..."), log(r, "INFO", "view_frames", "Generating graph in " + name + ".pdf file..."));
    out.push(log(r, "INFO", "view_frames", "Result:tf2_msgs.srv.FrameGraph_Response(frame_yaml=\"" + r.tf.map((e) => e.child + ": \\n  parent: '" + e.parent + "'").join("\\n") + "\")"));
    return null;
  }
  out.push("(tf2_monitor n'est pas simulé ici.)\n"); return null;
}
function parseTfArgs(list) {
  const o = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0, parent: null, child: null }; const pos = [];
  let quat = null;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; const m = /^--(x|y|z|roll|pitch|yaw|qx|qy|qz|qw|frame-id|child-frame-id)$/.exec(a);
    if (m) { const v = list[++i]; if (m[1] === "frame-id") o.parent = v; else if (m[1] === "child-frame-id") o.child = v; else if (m[1][0] === "q") { quat = quat || { qx: 0, qy: 0, qz: 0, qw: 1 }; quat[m[1]] = parseFloat(v); } else o[m[1]] = parseFloat(v); }
    else pos.push(a);
  }
  if (pos.length === 8 || pos.length === 9) {
    // ancienne syntaxe positionnelle : x y z yaw pitch roll parent child (dépréciée)
    [o.x, o.y, o.z, o.yaw, o.pitch, o.roll] = pos.slice(0, 6).map(Number); o.parent = pos[6]; o.child = pos[7]; o.legacy = true;
  }
  if (quat) { const { qx, qy, qz, qw } = quat; o.roll = Math.atan2(2 * (qw * qx + qy * qz), 1 - 2 * (qx * qx + qy * qy)); o.pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (qw * qy - qz * qx)))); o.yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz)); }
  return o;
}

/* ----- ros2 run ----- */
function run(sh, args, out) {
  const [pkg, exe, ...rest] = args;
  if (!pkg) throw new RosErr("usage: ros2 run [-h] [--prefix PREFIX] package_name executable_name ...\nros2 run: error: the following arguments are required: package_name, executable_name", 2);
  if (!PACKAGES[pkg]) throw new RosErr("Package '" + pkg + "' not found", 1);
  if (!exe) throw new RosErr("usage: ros2 run [-h] [--prefix PREFIX] package_name executable_name ...\nros2 run: error: the following arguments are required: executable_name, argv", 2);
  if (!PACKAGES[pkg].includes(exe)) throw new RosErr("No executable found", 1);
  const k = rest.indexOf("--ros-args");
  const before = k < 0 ? rest : rest.slice(0, k); const ra = parseRosArgs(k < 0 ? [] : rest.slice(k + 1));
  if (ra.paramsFile) Object.assign(ra.params, paramsFromFile(sh, ra.paramsFile, ra.name || DEFAULT_NAME[exe]));
  const opts = { name: ra.name, ns: ra.ns, remaps: ra.remaps, params: ra.params, positional: before };
  if (exe === "static_transform_publisher") { opts.tf = parseTfArgs(before); if (!opts.tf.parent || !opts.tf.child) throw new RosErr("[ERROR] [static_transform_publisher]: cannot publish a transform without --frame-id and --child-frame-id"); if (opts.tf.legacy) out.push("[WARN] [" + stamp(st(sh)) + "] [static_transform_publisher]: Old-style arguments are deprecated; see --help for new-style arguments\n"); opts.tfArgs = before; }
  const n = startNode(sh, pkg, exe, opts, out);
  if (n) out.push("(simulateur : le nœud " + fqOf(n) + " tourne dans un autre terminal ; tu peux continuer à taper des commandes ici)\n");
  return 0;
}
function paramsFromFile(sh, file, nodeName) {
  let doc; try { doc = load(sh.fs.read(sh.abs(file), sh.user)); } catch (e) { throw new RosErr("Failed to parse yaml params file '" + file + "': " + (e.reason || e.message)); }
  const o = {};
  for (const [k, v] of Object.entries(doc || {})) if (k === "/**" || k.replace(/^\//, "") === nodeName || k.endsWith("/" + nodeName)) for (const [p, val] of Object.entries((v || {}).ros__parameters || {})) o[p] = typeof val === "number" && !Number.isInteger(val) ? { double: val } : val;
  return o;
}

/* ----- ros2 launch (fichiers YAML et lancement intégré multisim) ----- */
const BUILTIN_LAUNCH = { "turtlesim/multisim.launch.py": [{ node: { pkg: "turtlesim", exec: "turtlesim_node", namespace: "turtlesim1" } }, { node: { pkg: "turtlesim", exec: "turtlesim_node", namespace: "turtlesim2" } }] };
function launch(sh, args, out) {
  const r = st(sh);
  const pos = args.filter((a) => !a.includes(":=")); const sets = Object.fromEntries(args.filter((a) => a.includes(":=")).map((a) => a.split(":=")));
  let items, label;
  if (pos.length >= 2 && BUILTIN_LAUNCH[pos[0] + "/" + pos[1]]) { items = BUILTIN_LAUNCH[pos[0] + "/" + pos[1]]; label = pos[1]; }
  else if (pos.length >= 2 && PACKAGES[pos[0]]) throw new RosErr("file '" + pos[1] + "' was not found in the share directory of package '" + pos[0] + "' which is at '/opt/ros/" + DISTRO + "/share/" + pos[0] + "'", 1);
  else if (pos.length >= 2) throw new RosErr("Package '" + pos[0] + "' not found: \"package '" + pos[0] + "' not found, searching: ['/opt/ros/" + DISTRO + "']\"", 1);
  else if (pos.length === 1) {
    const p = sh.abs(pos[0]); let text;
    try { text = sh.fs.read(p, sh.user); } catch { throw new RosErr("Package '" + pos[0] + "' not found: \"package '" + pos[0] + "' not found, searching: ['/opt/ros/" + DISTRO + "']\"", 1); }
    if (!/\.launch\.ya?ml$|\.ya?ml$/.test(p)) throw new RosErr("(simulateur) seuls les fichiers de lancement YAML (.launch.yaml) sont simulés ici ; les fichiers Python et XML existent aussi sur une vraie machine.", 1);
    let doc; try { doc = load(text); } catch (e) { throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): " + (e.reason || e.message) + (e.mark ? " (line " + (e.mark.line + 1) + ")" : ""), 1); }
    if (!doc || !Array.isArray(doc.launch)) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): Invalid file: the root of a launch file must be a 'launch' key containing a list", 1);
    items = doc.launch; label = pos[0].split("/").pop();
  } else throw new RosErr("usage: ros2 launch [-h] [-n] [-d] [-p | -s] [-a] package_name [launch_file_name] [launch_arguments ...]\nros2 launch: error: the following arguments are required: package_name", 2);
  // arguments et substitutions $(var x)
  const vars = {};
  for (const it of items) if (it && it.arg) { const a = it.arg; if (!a.name) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): 'arg' needs a 'name'", 1); vars[a.name] = sets[a.name] !== undefined ? sets[a.name] : a.default !== undefined ? String(a.default) : undefined; }
  const sub = (v) => typeof v !== "string" ? v : v.replace(/\$\(var ([\w-]+)\)/g, (_, k) => { if (vars[k] === undefined) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): launch configuration '" + k + "' does not exist", 1); return vars[k]; });
  const nodes = [];
  for (const it of items) {
    if (!it || it.arg) continue;
    const key = Object.keys(it)[0];
    if (key !== "node") throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): (simulateur) action « " + key + " » non simulée ; utilise arg et node", 1);
    const nd = it.node || {};
    for (const k of Object.keys(nd)) if (!["pkg", "exec", "name", "namespace", "param", "remap", "output", "args", "ros_args"].includes(k)) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): Unexpected attribute(s) found in `node`: {'" + k + "'}", 1);
    if (!nd.pkg || !nd.exec) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): Attribute " + (!nd.pkg ? "pkg" : "exec") + " of type <class 'str'> not found in Entity node", 1);
    const pkg = sub(nd.pkg), exe = sub(nd.exec);
    if (!PACKAGES[pkg]) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): \"package '" + pkg + "' not found, searching: ['/opt/ros/" + DISTRO + "']\"", 1);
    if (!PACKAGES[pkg].includes(exe)) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): executable '" + exe + "' not found on the libexec directory '/opt/ros/" + DISTRO + "/lib/" + pkg + "' ", 1);
    const params = {};
    for (const p of [].concat(nd.param || [])) {
      if (p.from) Object.assign(params, paramsFromFile(sh, sub(p.from), sub(nd.name) || DEFAULT_NAME[exe]));
      else { if (!p.name) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): a 'param' needs a 'name' and a 'value'", 1); const v = sub(p.value); params[p.name] = typeof v === "string" ? parseValue(v) : typeof v === "number" && !Number.isInteger(v) ? { double: v } : v; }
    }
    const remaps = {};
    for (const m of [].concat(nd.remap || [])) { if (!m.from || !m.to) throw new RosErr("[ERROR] [launch]: Caught exception in launch (see debug for traceback): a 'remap' needs 'from' and 'to'", 1); remaps[sub(m.from)] = sub(m.to); }
    nodes.push({ pkg, exe, name: sub(nd.name), ns: sub(nd.namespace), params, remaps, positional: nd.args ? String(sub(nd.args)).split(/\s+/) : [] });
  }
  out.push("[INFO] [launch]: All log files can be found below /home/eleve/.ros/log/2026-12-13-08-30-00-000000-boucle-" + (r.pid + 1) + "\n[INFO] [launch]: Default logging verbosity is set to INFO\n");
  const count = {};
  for (const d of nodes) {
    count[d.exe] = (count[d.exe] || 0) + 1; const proc = d.exe + "-" + Object.values(count).reduce((a, b) => a + b, 0);
    const local = [];
    const opts = { name: d.name, ns: d.ns, params: d.params, remaps: d.remaps, positional: d.positional };
    if (d.exe === "static_transform_publisher") { opts.tf = parseTfArgs(d.positional); opts.tfArgs = d.positional; }
    const n = startNode(sh, d.pkg, d.exe, opts, local);
    out.push("[INFO] [" + proc + "]: process started with pid [" + (n ? n.pid : st(sh).pid) + "]\n");
    for (const l of local) for (const line of l.replace(/\n$/, "").split("\n")) out.push("[" + proc + "] " + line + "\n");
  }
  out.push("(simulateur : ros2 launch reste au premier plan sur une vraie machine ; ici les " + nodes.length + " nœud(s) de " + label + " tournent en arrière-plan)\n");
  r.lastLaunch = label;
  return 0;
}

/* ----- sous-commandes ----- */
function argsOf(args) { const flags = new Set(); const pos = []; const opts = {}; for (let i = 0; i < args.length; i++) { const a = args[i]; if (/^--?(r|rate|t|times|w|wait-matching-subscriptions|qos-profile|field|o|output|max-duration|s|storage)$/.test(a)) opts[a.replace(/^-+/, "")] = args[++i]; else if (a.startsWith("-") && a !== "-") flags.add(a); else pos.push(a); } return { flags, pos, opts }; }
const RATES = { "turtlesim/msg/Pose": 62.5, "turtlesim/msg/Color": 62.5, "std_msgs/msg/String": 1 };

function topic(sh, args, out) {
  const r = st(sh); const sub = args[0]; const { flags, pos, opts } = argsOf(args.slice(1)); const g = graph(r);
  const typeOfTopic = (t) => { const e = g.topics.get(t); return e ? [...e.types][0] : null; };
  if (sub === "list") {
    const ts = [...g.topics.keys()].sort();
    out.push(ts.map((t) => t + (flags.has("-t") || flags.has("--show-types") ? " [" + [...g.topics.get(t).types].join(", ") + "]" : "")).join("\n") + "\n"); return 0;
  }
  const t = pos[0];
  if (["info", "echo", "hz", "type", "pub", "bw"].includes(sub) && !t) throw new RosErr("usage: ros2 topic " + sub + " [-h] topic_name ...\nros2 topic " + sub + ": error: the following arguments are required: topic_name", 2);
  if (sub === "type") { const ty = typeOfTopic(t); if (!ty) throw new RosErr("Unknown topic '" + t + "'", 1); out.push(ty + "\n"); return 0; }
  if (sub === "info") {
    const e = g.topics.get(t); if (!e) throw new RosErr("Unknown topic '" + t + "'", 1);
    let s = "Type: " + [...e.types].join(", ") + "\nPublisher count: " + e.pubs.length + "\n";
    if (flags.has("-v") || flags.has("--verbose")) s += "\n" + e.pubs.map((n) => "Node name: " + n.name + "\nNode namespace: " + n.ns + "\nTopic type: " + [...e.types][0] + "\nTopic type hash: RIHS01_…\nEndpoint type: PUBLISHER\nGID: 01.0f.…\nQoS profile:\n  Reliability: RELIABLE\n  History (Depth): KEEP_LAST (10)\n  Durability: " + (t === "/tf_static" ? "TRANSIENT_LOCAL" : "VOLATILE") + "\n").join("\n") + "\n";
    s += "Subscription count: " + e.subs.length + "\n";
    if (flags.has("-v") || flags.has("--verbose")) s += "\n" + e.subs.map((n) => "Node name: " + n.name + "\nNode namespace: " + n.ns + "\nTopic type: " + [...e.types][0] + "\nEndpoint type: SUBSCRIPTION\n").join("\n");
    out.push(s); return 0;
  }
  if (sub === "echo" || sub === "hz") {
    const e = g.topics.get(t); const ty = pos[1] || (e ? [...e.types][0] : null);
    if (!e && !pos[1]) { out.push("WARNING: topic [" + t + "] does not appear to be published yet\nCould not determine the type for the passed topic\n"); return 1; }
    const live = e && e.pubs.filter((n) => interfaces(n).pubs.some(([x]) => x === t));
    if (!live || !live.length || !RATES[ty] && t !== "/tf_static") { out.push(sub === "hz" ? "WARNING: topic [" + t + "] does not appear to be published yet\n" : ""); out.push("(simulateur : personne ne publie sur " + t + " pour l'instant ; sur une vraie machine la commande attend jusqu'à Ctrl+C)\n"); return 0; }
    if (sub === "hz") { const hz = RATES[ty]; out.push(["average rate: " + hz.toFixed(3), "\tmin: " + (1 / hz).toFixed(3) + "s max: " + (1 / hz).toFixed(3) + "s std dev: 0.00012s window: " + Math.round(hz + 2), "average rate: " + hz.toFixed(3), "\tmin: " + (1 / hz).toFixed(3) + "s max: " + (1 / hz).toFixed(3) + "s std dev: 0.00011s window: " + Math.round(2 * hz + 2)].join("\n") + "\n(simulateur : arrêté par Ctrl+C)\n"); return 0; }
    const msgs = []; const once = flags.has("--once"); const field = opts.field;
    for (let k = 0; k < (once ? 1 : 3); k++) msgs.push(sample(r, t, ty, k, live[0]));
    const fmt = (m) => { if (!m) return ""; if (field) { let v = m.o; for (const f of field.split(".")) v = v == null ? undefined : v[f]; if (v === undefined) throw new RosErr("Invalid field '" + field + "': '" + ty.split("/").pop() + "' object has no attribute '" + field.split(".")[0] + "'", 1); return (typeof v === "object" ? JSON.stringify(v) : typeof v === "number" && !Number.isInteger(v) ? String(v) : String(v)) + "\n---\n"; } return m.text + "\n---\n"; };
    out.push(msgs.map(fmt).join("") + (once ? "" : "(simulateur : arrêté par Ctrl+C après 3 messages)\n")); return 0;
  }
  if (sub === "pub") {
    const ty = pos[1]; const vals = pos[2];
    if (!ty) throw new RosErr("usage: ros2 topic pub [-h] [-r N] [-p N] [-1 | -t TIMES] [-w WAIT_MATCHING_SUBSCRIPTIONS] [--keep-alive N] [-n NODE_NAME] [--qos-profile {…}] topic_name message_type [values]\nros2 topic pub: error: the following arguments are required: message_type", 2);
    if (!MSG[ty]) throw new RosErr("The passed message type is invalid", 1);
    let given = null; if (vals) { try { given = load(vals); } catch (e) { throw new RosErr("The passed value needs to be a dictionary in YAML format", 1); } }
    const msg = populate(MSG[ty].f, ty, given);
    const n = flags.has("--once") || flags.has("-1") ? 1 : opts.t || opts.times ? +(opts.t || opts.times) : 3;
    const lines = ["publisher: beginning loop"];
    const existing = typeOfTopic(t);
    for (let k = 1; k <= n; k++) lines.push("publishing #" + k + ": " + repr(MSG[ty].f, ty, msg) + "\n");
    out.push(lines.join("\n") + "\n");
    if (n > 1 && !(opts.t || opts.times)) out.push("(simulateur : publication à 1 Hz arrêtée par Ctrl+C après 3 messages ; utilise --once ou --times N)\n");
    if (existing && existing !== ty) { out.push("(simulateur : " + t + " a le type " + existing + ". Un message " + ty + " n'est reçu par aucun abonné : les types doivent correspondre.)\n"); return 0; }
    r.cliPubs = r.cliPubs || []; if (!r.cliPubs.some(([x]) => x === t)) r.cliPubs.push([t, ty]);
    if (ty === "geometry_msgs/msg/Twist") {
      const tu = turtleOf(r, t.replace(/\/cmd_vel$/, ""));
      if (t.endsWith("/cmd_vel") && tu) for (let k = 0; k < n; k++) drive(r, tu.node, tu.name, tu.t, msg.linear.x, msg.angular.z, out);
    }
    if (ty === "std_msgs/msg/String") for (const l of r.nodes.filter((x) => x.exe === "listener" && topicName(x, "chatter") === t)) for (let k = 0; k < n; k++) out.push(log(r, "INFO", fqOf(l), "I heard: [" + msg.data + "]"));
    r.t += n; return 0;
  }
  throw new RosErr("usage: ros2 topic [-h] [--include-hidden-topics] Call `ros2 topic <command> -h` for more detailed usage. ...\n\nros2 topic: error: argument Call `ros2 topic <command> -h` for more detailed usage.: invalid choice: '" + sub + "' (choose from 'bw', 'delay', 'echo', 'find', 'hz', 'info', 'list', 'pub', 'type')", 2);
}
function sample(r, t, ty, k, node) {
  if (ty === "turtlesim/msg/Pose") { const tu = turtleOf(r, t.replace(/\/pose$/, "")); const p = tu.t; const o = { x: p.x, y: p.y, theta: p.theta, linear_velocity: 0, angular_velocity: 0 }; return { o, text: yamlOf(MSG[ty].f, o) }; }
  if (ty === "turtlesim/msg/Color") { const n = r.nodes.find((x) => x === node); const o = { r: n.params.background_r, g: n.params.background_g, b: n.params.background_b }; return { o, text: yamlOf(MSG[ty].f, o) }; }
  if (ty === "std_msgs/msg/String") { const n0 = Math.floor(r.t - node.started) + (node.pkg === "demo_nodes_py" ? 0 : 1) + k; const o = { data: "Hello World: " + n0 }; return { o, text: "data: 'Hello World: " + n0 + "'" }; }
  if (t === "/tf_static") { const o = { transforms: r.tf }; return { o, text: "transforms:\n" + r.tf.map((e) => { const { q } = matToQuatRpy(tfMat(e)); return "- header:\n    stamp:\n      sec: " + EPOCH + "\n      nanosec: 0\n    frame_id: " + e.parent + "\n  child_frame_id: " + e.child + "\n  transform:\n    translation:\n      x: " + e.x + "\n      y: " + e.y + "\n      z: " + e.z + "\n    rotation:\n      x: " + q[0] + "\n      y: " + q[1] + "\n      z: " + q[2] + "\n      w: " + q[3]; }).join("\n") }; }
  return null;
}

function node(sh, args, out) {
  const r = st(sh); const sub = args[0];
  if (sub === "list") { out.push(r.nodes.map(fqOf).sort().join("\n") + (r.nodes.length ? "\n" : "")); return 0; }
  if (sub === "info") {
    const fq = args[1]; if (!fq) throw new RosErr("usage: ros2 node info [-h] node_name\nros2 node info: error: the following arguments are required: node_name", 2);
    const n = findNode(r, fq); if (!n) throw new RosErr("Unable to find node '" + fq + "'", 1);
    const i = interfaces(n); const sec = (title, xs) => "  " + title + ":\n" + xs.map(([a, b]) => "    " + a + ": " + b + "\n").join("");
    out.push(fq + "\n" + sec("Subscribers", i.subs) + sec("Publishers", i.pubs) + sec("Service Servers", i.srvs) + sec("Service Clients", i.clients) + sec("Action Servers", i.actions) + sec("Action Clients", [])); return 0;
  }
  throw new RosErr("usage: ros2 node [-h] Call `ros2 node <command> -h` for more detailed usage. ...\n\nros2 node: error: argument Call `ros2 node <command> -h` for more detailed usage.: invalid choice: '" + (sub || "") + "' (choose from 'info', 'list')", 2);
}

function service(sh, args, out) {
  const r = st(sh); const sub = args[0]; const { flags, pos } = argsOf(args.slice(1)); const g = graph(r);
  if (sub === "list") { out.push([...g.services.keys()].sort().map((s) => s + (flags.has("-t") || flags.has("--show-types") ? " [" + g.services.get(s).type + "]" : "")).join("\n") + "\n"); return 0; }
  if (sub === "type") { const s = g.services.get(pos[0]); if (!s) throw new RosErr("Unknown service '" + pos[0] + "'", 1); out.push(s.type + "\n"); return 0; }
  if (sub === "find") { out.push([...g.services.entries()].filter(([, v]) => v.type === pos[0]).map(([k]) => k).sort().join("\n") + "\n"); return 0; }
  if (sub === "call") {
    const [name, ty, vals] = pos;
    if (!name || !ty) throw new RosErr("usage: ros2 service call [-h] [-r N] service_name service_type [values]\nros2 service call: error: the following arguments are required: service_type", 2);
    if (!SRV[ty]) throw new RosErr("The passed service type is invalid", 1);
    let given = null; if (vals) { try { given = load(vals); } catch { throw new RosErr("The passed value needs to be a dictionary in YAML format", 1); } }
    const req = populate(SRV[ty].req, ty + "_Request", given);
    out.push("waiting for service to become available...\n");
    const s = g.services.get(name);
    if (!s) { out.push("(simulateur : aucun serveur ne propose " + name + " ; sur une vraie machine la commande attend indéfiniment, Ctrl+C pour l'arrêter)\n"); return 1; }
    if (s.type !== ty) { out.push("(simulateur : " + name + " attend le type " + s.type + ", pas " + ty + " ; la requête n'arrive jamais au serveur)\n"); return 1; }
    out.push("requester: making request: " + repr(SRV[ty].req, ty, req, "_Request") + "\n\n");
    const res = callService(sh, s.node, name, ty, req, out);
    out.push("response:\n" + repr(SRV[ty].res, ty, res, "_Response") + "\n\n"); r.t += 1; return 0;
  }
  throw new RosErr("usage: ros2 service [-h] [--include-hidden-services] Call `ros2 service <command> -h` for more detailed usage. ...\n\nros2 service: error: argument Call `ros2 service <command> -h` for more detailed usage.: invalid choice: '" + (sub || "") + "' (choose from 'call', 'echo', 'find', 'info', 'list', 'type')", 2);
}
function callService(sh, n, name, ty, req, out) {
  const r = st(sh); const res = defaults(SRV[ty].res); const fq = fqOf(n);
  if (ty === "example_interfaces/srv/AddTwoInts") { res.sum = req.a + req.b; out.push(log(r, "INFO", fq, "Incoming request\na: " + req.a + " b: " + req.b)); return res; }
  if (n.exe !== "turtlesim_node") return res;
  const local = name.slice(name.lastIndexOf("/") + 1); const prefix = name.slice(0, name.lastIndexOf("/"));
  const tu = turtleOf(r, prefix);
  if (local === "spawn") {
    let nm = req.name; if (!nm) { let k = 2; while (n.turtles["turtle" + k]) k++; nm = "turtle" + k; }
    if (n.turtles[nm]) { out.push(log(r, "ERROR", fq, "A turtle named [" + nm + "] already exists")); res.name = ""; return res; }
    n.turtles[nm] = newTurtle(req.x, req.y, req.theta); res.name = nm;
    out.push(log(r, "INFO", fq, "Spawning turtle [" + nm + "] at x=[" + req.x.toFixed(6) + "], y=[" + req.y.toFixed(6) + "], theta=[" + req.theta.toFixed(6) + "]")); return res;
  }
  if (local === "kill") { if (!n.turtles[req.name]) out.push(log(r, "ERROR", fq, "Tried to kill turtle [" + req.name + "], which does not exist")); else delete n.turtles[req.name]; return res; }
  if (local === "clear") { for (const t of Object.values(n.turtles)) t.path = 0; out.push(log(r, "INFO", fq, "Clearing turtlesim.")); return res; }
  if (local === "reset") { n.turtles = { turtle1: newTurtle() }; out.push(log(r, "INFO", fq, "Resetting turtlesim."), log(r, "INFO", fq, "Spawning turtle [turtle1] at x=[5.544445], y=[5.544445], theta=[0.000000]")); return res; }
  if (!tu) return res;
  if (local === "set_pen") tu.t.pen = { r: req.r, g: req.g, b: req.b, width: req.width, off: req.off };
  if (local === "teleport_absolute") { Object.assign(tu.t, { x: req.x, y: req.y, theta: req.theta }); tu.t.moved = true; }
  if (local === "teleport_relative") { tu.t.theta += req.angular; tu.t.x += req.linear * Math.cos(tu.t.theta); tu.t.y += req.linear * Math.sin(tu.t.theta); tu.t.moved = true; }
  return res;
}

function param(sh, args, out) {
  const r = st(sh); const sub = args[0]; const pos = args.slice(1).filter((a) => !a.startsWith("--"));
  if (sub === "list") {
    const ns = pos[0] ? [findNode(r, pos[0])].filter(Boolean) : [...r.nodes].sort((a, b) => fqOf(a).localeCompare(fqOf(b)));
    if (pos[0] && !ns.length) throw new RosErr("Node not found", 1);
    out.push(ns.map((n) => fqOf(n) + ":\n" + Object.keys(n.params).sort().map((k) => "  " + k + "\n").join("")).join("")); return 0;
  }
  const n = findNode(r, pos[0] || ""); if (!n) throw new RosErr("Node not found", 1);
  if (sub === "get") {
    const v = n.params[pos[1]]; if (v === undefined) { out.push("Parameter not set.\n"); return 1; }
    const t = typeOf(v); out.push({ bool: "Boolean value is: " + (v ? "True" : "False"), integer: "Integer value is: " + v, double: "Double value is: " + plain(v), string: "String value is: " + v }[t] + "\n"); return 0;
  }
  if (sub === "set") {
    const k = pos[1], raw = pos[2]; if (raw === undefined) throw new RosErr("usage: ros2 param set [-h] node_name parameter_name value", 2);
    const v = parseValue(raw);
    if (!(k in n.params)) { out.push("Setting parameter failed: parameter '" + k + "' cannot be set because it was not declared\n"); return 1; }
    if (typeOf(n.params[k]) !== typeOf(v)) { out.push("Setting parameter failed: Wrong parameter type, parameter {" + k + "} is of type {" + typeOf(n.params[k]) + "}, setting it to {" + typeOf(v) + "} is not allowed.\n"); return 1; }
    n.params[k] = v; out.push("Set parameter successful\n"); r.t += 1; return 0;
  }
  if (sub === "dump") {
    const y = fqOf(n) + ":\n  ros__parameters:\n" + Object.keys(n.params).sort().map((k) => "    " + k + ": " + (typeof n.params[k] === "boolean" ? String(n.params[k]) : plain(n.params[k])) + "\n").join("");
    out.push(y); return 0;
  }
  if (sub === "load") {
    const file = pos[1]; const o = paramsFromFile(sh, file, n.name);
    for (const [k, v] of Object.entries(o)) { if (k in n.params && typeOf(n.params[k]) !== typeOf(v)) out.push("Set parameter " + k + " failed: Wrong parameter type, parameter {" + k + "} is of type {" + typeOf(n.params[k]) + "}, setting it to {" + typeOf(v) + "} is not allowed.\n"); else { n.params[k] = v; out.push("Set parameter " + k + " successful\n"); } }
    return 0;
  }
  throw new RosErr("usage: ros2 param [-h] Call `ros2 param <command> -h` for more detailed usage. ...\n\nros2 param: error: argument Call `ros2 param <command> -h` for more detailed usage.: invalid choice: '" + (sub || "") + "' (choose from 'delete', 'describe', 'dump', 'get', 'list', 'load', 'set')", 2);
}

function bag(sh, args, out) {
  const r = st(sh); const sub = args[0]; const { flags, pos, opts } = argsOf(args.slice(1)); const g = graph(r);
  if (sub === "record") {
    const all = flags.has("-a") || flags.has("--all");
    if (!all && !pos.length) throw new RosErr("Need to specify at least one option out of --all, --all-topics, --all-services, --topics, --services, --regex, --topic-types", 2);
    const name = opts.o || opts.output || "rosbag2_2026_12_13-08_30_00";
    const dir = sh.abs(name); if (sh.fs.exists(dir, sh.user)) throw new RosErr("[ERROR] [rosbag2_recorder]: Output folder '" + name + "' already exists.", 1);
    const topics = (all ? [...g.topics.keys()] : pos).map((t) => [t, g.topics.get(t)]).filter(([, e]) => e);
    const dur = 3; const counts = topics.map(([t, e]) => { const ty = [...e.types][0]; const live = e.pubs.length; return [t, ty, live ? Math.round((RATES[ty] || (t === "/tf_static" ? 0 : t === "/rosout" ? 1 : 0)) * dur) + (t === "/tf_static" ? 1 : 0) : 0]; });
    sh.fs.mkdir(dir, sh.user, { parents: true });
    const yaml = "rosbag2_bagfile_information:\n  version: 9\n  storage_identifier: mcap\n  duration:\n    nanoseconds: " + dur * 1e9 + "\n  starting_time:\n    nanoseconds_since_epoch: " + (EPOCH + r.t) * 1e9 + "\n  message_count: " + counts.reduce((a, c) => a + c[2], 0) + "\n  topics_with_message_count:\n" + counts.map(([t, ty, c]) => "    - topic_metadata:\n        name: " + t + "\n        type: " + ty + "\n        serialization_format: cdr\n      message_count: " + c + "\n").join("") + "  relative_file_paths:\n    - " + name.split("/").pop() + "_0.mcap\n";
    sh.fs.write(dir + "/metadata.yaml", yaml, sh.user); sh.fs.write(dir + "/" + name.split("/").pop() + "_0.mcap", "MCAP (enregistrement simulé)\n", sh.user);
    r.bags[dir] = { topics: counts, dur, start: r.t };
    out.push("[INFO] [" + stamp(r) + "] [rosbag2_recorder]: Press SPACE for pausing/resuming\n[INFO] [" + stamp(r) + "] [rosbag2_recorder]: Listening for topics...\n" + (topics.length < (all ? 0 : pos.length) ? "[WARN] [" + stamp(r) + "] [rosbag2_recorder]: (simulateur) certains topics demandés n'existent pas encore et ne seront pas enregistrés\n" : "") + counts.map(([t]) => "[INFO] [" + stamp(r) + "] [rosbag2_recorder]: Subscribed to topic '" + t + "'\n").join("") + "[INFO] [" + stamp(r) + "] [rosbag2_recorder]: Recording...\n(simulateur : arrêté par Ctrl+C après " + dur + " s)\n[INFO] [" + stamp(r) + "] [rosbag2_recorder]: Recording stopped\n");
    r.t += dur; return 0;
  }
  if (sub === "info") {
    const dir = sh.abs(pos[0] || ""); const b = r.bags[dir];
    if (!b) throw new RosErr("[ERROR] [rosbag2_storage]: No storage id specified, and no plugin found that could open URI\nNo storage could be initialized from the inputs.", 1);
    const total = b.topics.reduce((a, c) => a + c[2], 0); const nm = dir.split("/").pop();
    out.push("Files:             " + nm + "_0.mcap\nBag size:          " + (total * 0.13 + 4).toFixed(1) + " KiB\nStorage id:        mcap\nROS Distro:        " + DISTRO + "\nDuration:          " + b.dur.toFixed(9) + "s\nStart:             Dec 13 2026 08:30:" + String(b.start % 60).padStart(2, "0") + ".000000000 (" + (EPOCH + b.start) + ".000000000)\nEnd:               Dec 13 2026 08:30:" + String((b.start + b.dur) % 60).padStart(2, "0") + ".000000000 (" + (EPOCH + b.start + b.dur) + ".000000000)\nMessages:          " + total + "\nTopic information: " + b.topics.map(([t, ty, c], i) => (i ? "                   " : "") + "Topic: " + t + " | Type: " + ty + " | Count: " + c + " | Serialization Format: cdr").join("\n") + "\nService:           0\nService information: \n"); return 0;
  }
  if (sub === "play") { const b = r.bags[sh.abs(pos[0] || "")]; if (!b) throw new RosErr("[ERROR] [rosbag2_storage]: No storage could be initialized from the inputs.", 1); out.push("[INFO] [" + stamp(r) + "] [rosbag2_player]: Set rate to 1\n[INFO] [" + stamp(r) + "] [rosbag2_player]: Adding keyboard callbacks.\n[INFO] [" + stamp(r) + "] [rosbag2_player]: Press SPACE for Pause/Resume\n[INFO] [" + stamp(r) + "] [rosbag2_player]: Playback until timestamp: -1\n(simulateur : " + b.topics.reduce((a, c) => a + c[2], 0) + " messages rejoués en " + b.dur + " s)\n"); return 0; }
  throw new RosErr("usage: ros2 bag [-h] Call `ros2 bag <command> -h` for more detailed usage. ...\n\nros2 bag: error: argument Call `ros2 bag <command> -h` for more detailed usage.: invalid choice: '" + (sub || "") + "' (choose from 'convert', 'info', 'list', 'play', 'record', 'reindex')", 2);
}

function ros2(sh, args, io) {
  const r = st(sh); const out = []; const [cmd, ...rest] = args;
  const help = "usage: ros2 [-h] [--use-python-default-buffering] Call `ros2 <command> -h` for more detailed usage. ...\n\nros2 is an extensible command-line tool for ROS 2.\n\nCommands:\n  action     Various action related sub-commands\n  bag        Various rosbag related sub-commands\n  component  Various component related sub-commands\n  daemon     Various daemon related sub-commands\n  doctor     Check ROS setup and other potential issues\n  interface  Show information about ROS interfaces\n  launch     Run a launch file\n  lifecycle  Various lifecycle related sub-commands\n  multicast  Various multicast related sub-commands\n  node       Various node related sub-commands\n  param      Various param related sub-commands\n  pkg        Various package related sub-commands\n  run        Run a package specific executable\n  security   Various security related sub-commands\n  service    Various service related sub-commands\n  topic      Various topic related sub-commands\n  wtf        Use `wtf` as alias to `doctor`\n\n  Call `ros2 <command> -h` for more detailed usage.\n";
  let code = 0;
  if (!cmd || cmd === "-h" || cmd === "--help") { io.out(help); return 0; }
  if (cmd === "run") code = run(sh, rest, out);
  else if (cmd === "launch") code = launch(sh, rest, out);
  else if (cmd === "topic") code = topic(sh, rest, out);
  else if (cmd === "node") code = node(sh, rest, out);
  else if (cmd === "service") code = service(sh, rest, out);
  else if (cmd === "param") code = param(sh, rest, out);
  else if (cmd === "bag") code = bag(sh, rest, out);
  else if (cmd === "interface") {
    const sub = rest[0];
    if (sub === "show") { const s = interfaceShow(rest[1] || ""); if (!s) throw new RosErr("Unknown interface '" + (rest[1] || "") + "'", 1); out.push(s); }
    else if (sub === "list") out.push("Messages:\n" + Object.keys(MSG).sort().map((m) => "    " + m + "\n").join("") + "Services:\n" + Object.keys(SRV).sort().map((m) => "    " + m + "\n").join("") + "Actions:\n" + Object.keys(ACTION).map((m) => "    " + m + "\n").join(""));
    else throw new RosErr("usage: ros2 interface [-h] Call `ros2 interface <command> -h` for more detailed usage. ...", 2);
  } else if (cmd === "pkg") {
    if (rest[0] === "list") out.push(Object.keys(PACKAGES).sort().join("\n") + "\n");
    else if (rest[0] === "executables") { const ps = rest[1] ? [rest[1]] : Object.keys(PACKAGES).sort(); if (rest[1] && !PACKAGES[rest[1]]) throw new RosErr("Package not found", 1); out.push(ps.flatMap((p) => PACKAGES[p].map((e) => p + " " + e)).join("\n") + "\n"); }
    else if (rest[0] === "prefix") { if (!PACKAGES[rest[1]]) throw new RosErr("Package not found", 1); out.push("/opt/ros/" + DISTRO + "\n"); }
    else if (rest[0] === "create") out.push("(simulateur : ros2 pkg create n'est pas simulé ici ; la leçon montre la structure d'un paquet)\n");
    else throw new RosErr("usage: ros2 pkg [-h] Call `ros2 pkg <command> -h` for more detailed usage. ...", 2);
  } else if (cmd === "doctor" || cmd === "wtf") out.push("All 5 checks passed\n");
  else if (cmd === "daemon") out.push(rest[0] === "stop" ? "The daemon has been stopped\n" : "The daemon has been started\n");
  else throw new RosErr("usage: ros2 [-h] [--use-python-default-buffering] Call `ros2 <command> -h` for more detailed usage. ...\nros2: error: argument Call `ros2 <command> -h` for more detailed usage.: invalid choice: '" + cmd + "' (choose from 'action', 'bag', 'component', 'daemon', 'doctor', 'interface', 'launch', 'lifecycle', 'multicast', 'node', 'param', 'pkg', 'run', 'security', 'service', 'topic', 'wtf')", 2);
  if (!["topic", "service", "param", "bag"].includes(cmd)) r.t += 1;
  io.out(out.join(""));
  return code;
}

COMMANDS.ros2 = (sh, args, io) => {
  if (!sh.ros || !sh.getVar("ROS_DISTRO")) { io.err(sh.where() + "ros2: command not found\n"); return 127; }
  try { return ros2(sh, args, io); }
  catch (e) { if (e instanceof RosErr) { io.err(e.message.replace(/\n?$/, "\n")); return e.code; } throw e; }
};

/* ----- mise en place ----- */
const SETUP_BASH = "# généré par colcon : environnement ROS 2 " + DISTRO + "\nexport ROS_DISTRO=" + DISTRO + "\nexport ROS_VERSION=2\nexport ROS_PYTHON_VERSION=3\nexport AMENT_PREFIX_PATH=/opt/ros/" + DISTRO + "\nexport PYTHONPATH=/opt/ros/" + DISTRO + "/lib/python3.12/site-packages\n";
const rosHook = (sh, setup) => {
  const s = setup.ros2; if (!s) return;
  st(sh);
  sh.fs.mkdir("/opt/ros/" + DISTRO, "root", { parents: true });
  sh.fs.write("/opt/ros/" + DISTRO + "/setup.bash", SETUP_BASH, "root");
  if (s.sourced !== false) for (const [k, v] of [["ROS_DISTRO", DISTRO], ["ROS_VERSION", "2"], ["AMENT_PREFIX_PATH", "/opt/ros/" + DISTRO]]) { sh.setVar(k, v); sh.exported.add(k); }
};
rosHook.after = (sh, setup) => {
  const s = setup.ros2; if (!s) return; const r = st(sh);
  for (const line of s.run || []) run(sh, line.split(/\s+/), []);
  for (const [fq, ps] of Object.entries(s.params || {})) { const n = findNode(r, fq); if (n) Object.assign(n.params, ps); }
  for (const [fq, ts] of Object.entries(s.turtles || {})) { const n = findNode(r, fq); if (n) for (const [name, p] of Object.entries(ts)) n.turtles[name] = Object.assign(newTurtle(), p); }
  if (s.time) r.t = s.time;
};
SETUP_HOOKS.push(rosHook);

/* ----- critères :
   { sourced, nodes: { "/fq": { pkg, exe, params: {k: v} } | null }, turtles: { "/ns/turtle": { minX, maxX, minY, maxY, moved, pen: {r,g,b}, exists } },
     mimicSync: [["/a/turtle1", "/b/turtle1"]], tf: { "parent>child": { x, y, z, roll, pitch, yaw } }, bags: { dossier: { topics: [..], minMessages } },
     topics: { "/t": { type, publishers, subscribers } } } ----- */
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;
EXTRA_CHECKS.ros2 = (sh, v, push) => {
  const r = st(sh); const g = graph(r);
  if (v.sourced) push(!!sh.getVar("ROS_DISTRO"), "L'environnement ROS 2 est chargé dans le terminal (source /opt/ros/" + DISTRO + "/setup.bash)");
  for (const [fq, spec] of Object.entries(v.nodes || {})) {
    const n = findNode(r, fq);
    if (spec === null) { push(!n, "Le nœud " + fq + " ne tourne plus"); continue; }
    push(!!n, "Le nœud " + fq + " tourne"); if (!n) continue;
    if (spec.pkg) push(n.pkg === spec.pkg && (!spec.exe || n.exe === spec.exe), "Il exécute " + spec.pkg + "/" + (spec.exe || "…"));
    for (const [k, val] of Object.entries(spec.params || {})) push(n.params[k] !== undefined && JSON.stringify(plain(n.params[k])) === JSON.stringify(val), "Son paramètre " + k + " vaut " + val);
    for (const [from, to] of Object.entries(spec.remaps || {})) push(n.remaps[from] === to || Object.entries(n.remaps).some(([f, t]) => resolve(f, n.ns, fqOf(n)) === resolve(from, n.ns, fqOf(n)) && resolve(t, n.ns, fqOf(n)) === resolve(to, n.ns, fqOf(n))), "Il remappe " + from + " vers " + to);
  }
  for (const [key, spec] of Object.entries(v.turtles || {})) {
    const tu = turtleOf(r, key);
    if (spec.exists === false) { push(!tu, "La tortue " + key + " n'existe plus"); continue; }
    push(!!tu, "La tortue " + key + " existe"); if (!tu) continue;
    const t = tu.t;
    if (spec.moved) push(t.moved, "Elle a bougé");
    const inside = (spec.minX === undefined || t.x >= spec.minX) && (spec.maxX === undefined || t.x <= spec.maxX) && (spec.minY === undefined || t.y >= spec.minY) && (spec.maxY === undefined || t.y <= spec.maxY);
    if (["minX", "maxX", "minY", "maxY"].some((k) => spec[k] !== undefined)) push(inside, "Elle est dans la zone demandée (x = " + t.x.toFixed(2) + ", y = " + t.y.toFixed(2) + ")");
    if (spec.pen) push(["r", "g", "b"].every((c) => spec.pen[c] === undefined || t.pen[c] === spec.pen[c]) && (spec.pen.width === undefined || t.pen.width === spec.pen.width), "Son crayon a la couleur demandée (r=" + spec.pen.r + ", g=" + spec.pen.g + ", b=" + spec.pen.b + ")");
  }
  for (const [a, b] of v.mimicSync || []) { const A = turtleOf(r, a), B = turtleOf(r, b); push(!!A && !!B && A.t.moved && B.t.moved && near(A.t.x, B.t.x, 0.05) && near(A.t.y, B.t.y, 0.05) && near(A.t.theta, B.t.theta, 0.05), "La tortue " + b + " a reproduit les mouvements de " + a); }
  for (const [k, spec] of Object.entries(v.tf || {})) {
    const [p, c] = k.split(">"); const e = r.tf.find((x) => x.parent === p && x.child === c);
    push(!!e, "Une transformation statique " + p + " → " + c + " est publiée"); if (!e) continue;
    const ok = ["x", "y", "z", "roll", "pitch", "yaw"].every((f) => spec[f] === undefined || near(e[f], spec[f], 1e-3));
    push(ok, "Ses valeurs sont " + ["x", "y", "z", "roll", "pitch", "yaw"].filter((f) => spec[f] !== undefined).map((f) => f + " = " + spec[f]).join(", "));
  }
  for (const [name, spec] of Object.entries(v.bags || {})) {
    const b = r.bags[sh.abs(name)]; push(!!b, "L'enregistrement " + name + " existe"); if (!b) continue;
    for (const t of spec.topics || []) push(b.topics.some(([x, , c]) => x === t && c > 0), "Il contient des messages de " + t);
  }
  for (const [t, spec] of Object.entries(v.topics || {})) {
    const e = g.topics.get(t); push(!!e, "Le topic " + t + " existe"); if (!e) continue;
    if (spec.type) push(e.types.has(spec.type), "Son type est " + spec.type);
    if (spec.publishers !== undefined) push(e.pubs.length === spec.publishers, spec.publishers + " nœud(s) y publie(nt)");
    if (spec.subscribers !== undefined) push(e.subs.length === spec.subscribers, spec.subscribers + " nœud(s) y est (sont) abonné(s)");
  }
};
