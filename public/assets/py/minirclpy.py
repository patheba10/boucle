"""minirclpy : un rclpy simulé pour le navigateur (Pyodide n'a pas ROS 2).

Même API que rclpy pour l'essentiel : Node, create_publisher / create_subscription / create_timer,
create_service / create_client, paramètres (declare_parameter, --ros-args -p), get_logger, spin / spin_once /
spin_until_future_complete, executors. Messages : std_msgs, geometry_msgs, sensor_msgs, nav_msgs, example_interfaces,
std_srvs.

Différences assumées, signalées dans les leçons :
- le temps est simulé : rclpy.spin s'arrête après `rclpy.boucle.duree` secondes simulées (5 s par défaut) ;
- un « monde » optionnel fournit des nœuds simulés : rclpy.boucle.scene("couloir") (robot à roues, lidar, mur)
  ou rclpy.boucle.scene("thermometre") (capteur de température) ;
- tout ce qui est publié est enregistré dans rclpy.boucle.historique[topic] = [(t, message), ...] pour les tests.
"""
import copy
import heapq
import math
import sys
import types

EPOCH = 1765617000

# ---------------------------------------------------------------- messages
class _Msg:
    _champs = ()

    def __init__(self, **kw):
        for nom, defaut in self._champs:
            setattr(self, nom, defaut() if callable(defaut) else defaut)
        for k, v in kw.items():
            if k not in dict(self._champs):
                raise TypeError(f"{type(self).__name__}.__init__() got an unexpected keyword argument '{k}'")
            setattr(self, k, v)

    def __setattr__(self, k, v):
        if self._champs and k not in dict(self._champs):
            raise AttributeError(f"'{type(self).__name__}' object has no attribute '{k}'")
        object.__setattr__(self, k, v)

    def __repr__(self):
        mod = type(self)._module
        return f"{mod}.{type(self).__name__}(" + ", ".join(f"{k}={getattr(self, k)!r}" for k, _ in self._champs) + ")"

    def __eq__(self, autre):
        return type(self) is type(autre) and all(getattr(self, k) == getattr(autre, k) for k, _ in self._champs)


def _type(module, nom, champs):
    cls = type(nom, (_Msg,), {"_champs": tuple(champs), "_module": module})
    return cls


String = _type("std_msgs.msg", "String", [("data", "")])
Float64 = _type("std_msgs.msg", "Float64", [("data", 0.0)])
Float32 = _type("std_msgs.msg", "Float32", [("data", 0.0)])
Int32 = _type("std_msgs.msg", "Int32", [("data", 0)])
Bool = _type("std_msgs.msg", "Bool", [("data", False)])
Time = _type("builtin_interfaces.msg", "Time", [("sec", 0), ("nanosec", 0)])
Header = _type("std_msgs.msg", "Header", [("stamp", Time), ("frame_id", "")])
Vector3 = _type("geometry_msgs.msg", "Vector3", [("x", 0.0), ("y", 0.0), ("z", 0.0)])
Point = _type("geometry_msgs.msg", "Point", [("x", 0.0), ("y", 0.0), ("z", 0.0)])
Quaternion = _type("geometry_msgs.msg", "Quaternion", [("x", 0.0), ("y", 0.0), ("z", 0.0), ("w", 1.0)])
Twist = _type("geometry_msgs.msg", "Twist", [("linear", Vector3), ("angular", Vector3)])
Pose = _type("geometry_msgs.msg", "Pose", [("position", Point), ("orientation", Quaternion)])
PoseWithCovariance = _type("geometry_msgs.msg", "PoseWithCovariance", [("pose", Pose), ("covariance", lambda: [0.0] * 36)])
TwistWithCovariance = _type("geometry_msgs.msg", "TwistWithCovariance", [("twist", Twist), ("covariance", lambda: [0.0] * 36)])
Odometry = _type("nav_msgs.msg", "Odometry", [("header", Header), ("child_frame_id", ""), ("pose", PoseWithCovariance), ("twist", TwistWithCovariance)])
LaserScan = _type("sensor_msgs.msg", "LaserScan", [("header", Header), ("angle_min", 0.0), ("angle_max", 0.0), ("angle_increment", 0.0), ("time_increment", 0.0), ("scan_time", 0.0), ("range_min", 0.0), ("range_max", 0.0), ("ranges", list), ("intensities", list)])
Temperature = _type("sensor_msgs.msg", "Temperature", [("header", Header), ("temperature", 0.0), ("variance", 0.0)])


class _Srv:
    pass


def _srv(module, nom, req, res):
    cls = type(nom, (_Srv,), {})
    cls.Request = _type(module, nom + "_Request", req)
    cls.Response = _type(module, nom + "_Response", res)
    return cls


AddTwoInts = _srv("example_interfaces.srv", "AddTwoInts", [("a", 0), ("b", 0)], [("sum", 0)])
Trigger = _srv("std_srvs.srv", "Trigger", [], [("success", False), ("message", "")])
SetBool = _srv("std_srvs.srv", "SetBool", [("data", False)], [("success", False), ("message", "")])
Empty = _srv("std_srvs.srv", "Empty", [], [])

# ---------------------------------------------------------------- moteur
class _Etat:
    def __init__(self):
        self.reset()

    def reset(self):
        self.ok = False
        self.t = 0.0
        self.noeuds = []
        self.file = []          # (t, n°, minuteur)
        self.messages = []      # (abonnement, message) à livrer
        self.seq = 0
        self.historique = {}
        self.duree = 5.0
        self.args = {}
        self.monde = None
        self.journal = []


_E = _Etat()


class ROSInterruptException(Exception):
    pass


class ParameterUninitializedException(Exception):
    pass


class _Logger:
    def __init__(self, nom):
        self.nom = nom

    def _ecrire(self, niveau, msg):
        ligne = f"[{niveau}] [{EPOCH + _E.t:.9f}] [{self.nom}]: {msg}"
        _E.journal.append((niveau, self.nom, str(msg)))
        print(ligne)

    def debug(self, msg, **kw):
        pass

    def info(self, msg, **kw):
        self._ecrire("INFO", msg)

    def warn(self, msg, **kw):
        self._ecrire("WARN", msg)

    warning = warn

    def error(self, msg, **kw):
        self._ecrire("ERROR", msg)

    def fatal(self, msg, **kw):
        self._ecrire("FATAL", msg)


class Publisher:
    def __init__(self, noeud, type_, topic):
        self.noeud, self.msg_type, self.topic_name = noeud, type_, topic

    def publish(self, msg):
        if not isinstance(msg, self.msg_type):
            raise TypeError(f"Expected {self.msg_type.__name__}, got {type(msg).__name__}")
        copie = copy.deepcopy(msg)
        _E.historique.setdefault(self.topic_name, []).append((round(_E.t, 6), copie))
        for n in _E.noeuds:
            for ab in n._abonnements:
                if ab.topic_name == self.topic_name:
                    if ab.msg_type is not self.msg_type:
                        continue  # types différents : le message n'arrive pas (comme en DDS)
                    _E.messages.append((ab, copy.deepcopy(msg)))

    def get_subscription_count(self):
        return sum(1 for n in _E.noeuds for ab in n._abonnements if ab.topic_name == self.topic_name and ab.msg_type is self.msg_type)


class Subscription:
    def __init__(self, noeud, type_, topic, callback):
        self.noeud, self.msg_type, self.topic_name, self.callback = noeud, type_, topic, callback


class Timer:
    def __init__(self, noeud, periode, callback):
        if periode <= 0:
            raise ValueError("timer period must be greater than 0")
        self.noeud, self.timer_period_ns, self.callback, self.annule = noeud, int(periode * 1e9), callback, False
        self.periode = periode
        _E.seq += 1
        heapq.heappush(_E.file, (round(_E.t + periode, 9), _E.seq, self))

    def cancel(self):
        self.annule = True

    def reset(self):
        self.annule = False
        _E.seq += 1
        heapq.heappush(_E.file, (round(_E.t + self.periode, 9), _E.seq, self))


class Future:
    def __init__(self):
        self._fait, self._resultat = False, None

    def done(self):
        return self._fait

    def result(self):
        return self._resultat

    def set_result(self, r):
        self._fait, self._resultat = True, r


class Service:
    def __init__(self, noeud, type_, nom, callback):
        self.noeud, self.srv_type, self.srv_name, self.callback = noeud, type_, nom, callback


class Client:
    def __init__(self, noeud, type_, nom):
        self.noeud, self.srv_type, self.srv_name = noeud, type_, nom

    def _serveur(self):
        for n in _E.noeuds:
            for s in n._services:
                if s.srv_name == self.srv_name and s.srv_type is self.srv_type:
                    return s
        return None

    def service_is_ready(self):
        return self._serveur() is not None

    def wait_for_service(self, timeout_sec=None):
        if self._serveur():
            return True
        if timeout_sec is None:
            raise RuntimeError(f"(Boucle) aucun serveur pour {self.srv_name} : sur un vrai robot, wait_for_service() sans délai attendrait pour toujours")
        _E.t += timeout_sec
        return False

    def call_async(self, requete):
        f = Future()
        s = self._serveur()
        if s is not None:
            _E.messages.append((("service", s, requete, f), None))
        return f


class Parameter:
    class Type:
        NOT_SET, BOOL, INTEGER, DOUBLE, STRING = 0, 1, 2, 3, 4

    def __init__(self, nom, type_=None, value=None):
        self.name, self.value = nom, value
        self.type_ = type_ if type_ is not None else _type_param(value)

    def get_parameter_value(self):
        v = self.value
        return types.SimpleNamespace(bool_value=v if isinstance(v, bool) else False, integer_value=v if isinstance(v, int) and not isinstance(v, bool) else 0,
                                     double_value=float(v) if isinstance(v, float) else 0.0, string_value=v if isinstance(v, str) else "")


def _type_param(v):
    if v is None:
        return Parameter.Type.NOT_SET
    if isinstance(v, bool):
        return Parameter.Type.BOOL
    if isinstance(v, int):
        return Parameter.Type.INTEGER
    if isinstance(v, float):
        return Parameter.Type.DOUBLE
    return Parameter.Type.STRING


class SetParametersResult:
    def __init__(self, successful=True, reason=""):
        self.successful, self.reason = successful, reason


def _resoudre(nom, ns):
    if nom.startswith("/"):
        return nom
    return ("" if ns in ("", "/") else ns) + "/" + nom


class Node:
    def __init__(self, node_name, *, namespace="", parameter_overrides=None, **kw):
        if not _E.ok:
            raise RuntimeError("rclpy.init() n'a pas été appelé : appelle rclpy.init() avant de créer un nœud")
        if not node_name or not all(c.isalnum() or c == "_" for c in node_name) or node_name[0].isdigit():
            raise ValueError(f"Invalid node name: node name must not contain characters other than alphanumerics or '_': '{node_name}'")
        self._nom, self._ns = node_name, namespace or "/"
        self._abonnements, self._publications, self._minuteurs, self._services, self._clients = [], [], [], [], []
        self._params, self._rappels_params = {}, []
        self._surcharges = dict(_E.args.get(node_name, {}))
        self._surcharges.update(_E.args.get("/**", {}))
        for p in parameter_overrides or []:
            self._surcharges[p.name] = p.value
        self._logger = _Logger(node_name)
        _E.noeuds.append(self)

    def get_name(self):
        return self._nom

    def get_namespace(self):
        return self._ns

    def get_fully_qualified_name(self):
        return _resoudre(self._nom, self._ns)

    def get_logger(self):
        return self._logger

    def get_clock(self):
        return _Horloge()

    def create_publisher(self, msg_type, topic, qos_profile=10, **kw):
        _verifier_type(msg_type)
        p = Publisher(self, msg_type, _resoudre(topic, self._ns))
        self._publications.append(p)
        return p

    def create_subscription(self, msg_type, topic, callback, qos_profile=10, **kw):
        _verifier_type(msg_type)
        if not callable(callback):
            raise TypeError("callback doit être une fonction (sans parenthèses : self.ma_fonction, pas self.ma_fonction())")
        s = Subscription(self, msg_type, _resoudre(topic, self._ns), callback)
        self._abonnements.append(s)
        return s

    def create_timer(self, timer_period_sec, callback, **kw):
        if not callable(callback):
            raise TypeError("callback doit être une fonction (sans parenthèses : self.ma_fonction, pas self.ma_fonction())")
        t = Timer(self, timer_period_sec, callback)
        self._minuteurs.append(t)
        return t

    def create_service(self, srv_type, srv_name, callback, **kw):
        s = Service(self, srv_type, _resoudre(srv_name, self._ns), callback)
        self._services.append(s)
        return s

    def create_client(self, srv_type, srv_name, **kw):
        c = Client(self, srv_type, _resoudre(srv_name, self._ns))
        self._clients.append(c)
        return c

    def declare_parameter(self, name, value=None, descriptor=None, ignore_override=False):
        if name in self._params:
            raise ParameterAlreadyDeclaredException(f"('{name}',)")
        v = self._surcharges.get(name, value) if not ignore_override else value
        if value is not None and v is not None and _type_param(v) != _type_param(value) and not (isinstance(value, float) and isinstance(v, int)):
            raise InvalidParameterTypeException(f"Trying to set parameter '{name}' to '{v}' of type '{type(v).__name__.upper()}', expecting type '{type(value).__name__.upper()}'")
        if isinstance(value, float) and isinstance(v, int) and not isinstance(v, bool):
            v = float(v)
        self._params[name] = Parameter(name, value=v)
        return self._params[name]

    def declare_parameters(self, namespace, parameters):
        return [self.declare_parameter((namespace + "." if namespace else "") + n, v) for n, v, *_ in parameters]

    def has_parameter(self, name):
        return name in self._params

    def get_parameter(self, name):
        if name not in self._params:
            raise ParameterNotDeclaredException(f"('{name}',)")
        return self._params[name]

    def get_parameters(self, names):
        return [self.get_parameter(n) for n in names]

    def set_parameters(self, params):
        res = []
        for p in params:
            for cb in self._rappels_params:
                r = cb([p])
                if not r.successful:
                    res.append(r)
                    break
            else:
                self._params[p.name] = Parameter(p.name, value=p.value)
                res.append(SetParametersResult(True))
        return res

    def add_on_set_parameters_callback(self, cb):
        self._rappels_params.append(cb)

    def destroy_node(self):
        if self in _E.noeuds:
            _E.noeuds.remove(self)
        for t in self._minuteurs:
            t.annule = True
        return True

    def destroy_timer(self, t):
        t.annule = True

    def destroy_subscription(self, s):
        if s in self._abonnements:
            self._abonnements.remove(s)

    def destroy_publisher(self, p):
        pass

    def count_subscribers(self, topic):
        return sum(1 for n in _E.noeuds for ab in n._abonnements if ab.topic_name == _resoudre(topic, self._ns))

    def count_publishers(self, topic):
        return sum(1 for n in _E.noeuds for p in n._publications if p.topic_name == _resoudre(topic, self._ns))


class ParameterAlreadyDeclaredException(Exception):
    pass


class ParameterNotDeclaredException(Exception):
    pass


class InvalidParameterTypeException(Exception):
    pass


class _Instant:
    def __init__(self, ns):
        self.nanoseconds = ns

    def to_msg(self):
        return Time(sec=self.nanoseconds // 10**9, nanosec=self.nanoseconds % 10**9)

    def __sub__(self, autre):
        return types.SimpleNamespace(nanoseconds=self.nanoseconds - autre.nanoseconds)


class _Horloge:
    def now(self):
        return _Instant(round((EPOCH + _E.t) * 1e9))


def _verifier_type(t):
    if not (isinstance(t, type) and issubclass(t, _Msg)):
        raise TypeError(f"Le type de message doit être une classe de message (par exemple String), pas {t!r}")


def _livrer():
    n = 0
    while _E.messages:
        cible, msg = _E.messages.pop(0)
        if isinstance(cible, tuple):
            _, s, req, fut = cible
            reponse = s.srv_type.Response()
            r = s.callback(req, reponse)
            if r is None:
                raise TypeError(f"Le callback du service {s.srv_name} doit retourner la réponse (return response)")
            fut.set_result(r)
        elif cible.noeud in _E.noeuds:
            cible.callback(msg)
        n += 1
        if n > 100000:
            raise RuntimeError("(Boucle) trop de messages en chaîne : un nœud republie-t-il sur le topic qu'il écoute ?")


def _pas(jusqua):
    """Exécute les minuteurs jusqu'à l'instant `jusqua` (secondes simulées). Renvoie True si un callback a tourné."""
    _livrer()
    travail = False
    while _E.file and _E.file[0][0] <= jusqua + 1e-9:
        t, _, m = heapq.heappop(_E.file)
        if m.annule or m.noeud not in _E.noeuds:
            continue
        _E.t = t
        _E.seq += 1
        heapq.heappush(_E.file, (round(t + m.periode, 9), _E.seq, m))
        m.callback()
        _livrer()
        travail = True
    _E.t = max(_E.t, jusqua)
    return travail


def init(args=None, context=None, **kw):
    if _E.ok:
        raise RuntimeError("Context.init() must only be called once")
    monde, historique, duree = _E.monde, _E.historique, _E.duree
    _E.reset()
    _E.monde, _E.historique, _E.duree = monde, historique, duree
    _E.ok = True
    _E.args = _analyser_args(args or [])
    if _E.monde:
        _E.monde.demarrer()


def _analyser_args(args):
    surcharges = {}
    if "--ros-args" not in args:
        return surcharges
    a = args[args.index("--ros-args") + 1:]
    i = 0
    while i < len(a):
        if a[i] in ("-p", "--param") and i + 1 < len(a):
            k, _, v = a[i + 1].partition(":=")
            cible = "/**"
            if ":" in k:
                cible, k = k.split(":", 1)
            surcharges.setdefault(cible, {})[k] = _valeur(v)
            i += 2
        else:
            i += 1
    return surcharges


def _valeur(s):
    for conv in (int, float):
        try:
            return conv(s)
        except ValueError:
            pass
    if s.lower() in ("true", "false"):
        return s.lower() == "true"
    return s


def ok(context=None):
    return _E.ok and _E.t < _E.duree - 1e-9


def shutdown(context=None):
    _E.ok = False


def try_shutdown(context=None):
    _E.ok = False


def spin_once(node=None, *, executor=None, timeout_sec=None):
    pas = 0.1 if timeout_sec is None else max(timeout_sec, 1e-3)
    if _E.file:
        prochain = _E.file[0][0]
        _pas(min(prochain, _E.t + pas) if timeout_sec is not None else prochain)
    else:
        _pas(_E.t + pas)


def spin(node=None, executor=None):
    if not _E.ok:
        raise RuntimeError("rclpy.init() n'a pas été appelé")
    _pas(_E.duree)
    print(f"(Boucle : spin arrêté après {_E.duree:g} s simulées ; sur un vrai robot il tourne jusqu'à Ctrl+C)")


def spin_until_future_complete(node, future, executor=None, timeout_sec=None):
    _livrer()
    fin = _E.t + (10.0 if timeout_sec is None else timeout_sec)
    while not future.done() and _E.t < fin - 1e-9:
        _livrer()
        if future.done():
            break
        if not _pas(min(fin, _E.file[0][0]) if _E.file else fin) and not _E.file:
            break


class SingleThreadedExecutor:
    def __init__(self, context=None):
        self.noeuds = []

    def add_node(self, n):
        self.noeuds.append(n)
        return True

    def remove_node(self, n):
        self.noeuds.remove(n)

    def spin(self):
        spin()

    def spin_once(self, timeout_sec=None):
        spin_once(timeout_sec=timeout_sec)

    def spin_until_future_complete(self, future, timeout_sec=None):
        spin_until_future_complete(None, future, timeout_sec=timeout_sec)

    def shutdown(self, timeout_sec=None):
        return True


MultiThreadedExecutor = SingleThreadedExecutor


class QoSProfile:
    def __init__(self, depth=10, **kw):
        self.depth = depth
        for k, v in kw.items():
            setattr(self, k, v)


class ReliabilityPolicy:
    RELIABLE, BEST_EFFORT = 1, 2


class HistoryPolicy:
    KEEP_LAST, KEEP_ALL = 1, 2


class DurabilityPolicy:
    VOLATILE, TRANSIENT_LOCAL = 2, 1


qos_profile_sensor_data = QoSProfile(depth=5, reliability=ReliabilityPolicy.BEST_EFFORT)

# ---------------------------------------------------------------- mondes simulés
def quaternion_depuis_lacet(lacet):
    return Quaternion(z=math.sin(lacet / 2), w=math.cos(lacet / 2))


def lacet_depuis_quaternion(q):
    return math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z))


class _Couloir:
    """Robot à roues différentiel dans un couloir de 1,2 m de large, face à un mur. /cmd_vel → mouvement ; publie /odom (20 Hz)
    et /scan (10 Hz, 61 rayons de -30° à +30°). Rayon du robot : 0,15 m ; vitesse limitée à 0,5 m/s, accélération à 1 m/s²."""

    def __init__(self, mur=2.0, bruit=0.0):
        self.mur, self.bruit = mur, bruit
        self.x = self.y = self.th = self.v = self.w = 0.0
        self.consigne = (0.0, 0.0)
        self.collision = False
        self.trajectoire = []
        self.rayon = 0.15

    def demarrer(self):
        n = Node("robot_sim")
        self.noeud = n
        n.create_subscription(Twist, "/cmd_vel", self._cmd, 10)
        self.pub_odom = n.create_publisher(Odometry, "/odom", 10)
        self.pub_scan = n.create_publisher(LaserScan, "/scan", 10)
        self.k = 0
        n.create_timer(0.05, self._tic)
        self.trajectoire = [(0.0, self.x, self.y, self.th, self.v)]

    def _cmd(self, m):
        self.consigne = (m.linear.x, m.angular.z)

    def distance(self, angle):
        a = self.th + angle
        c, s = math.cos(a), math.sin(a)
        d = math.inf
        if c > 1e-9:
            d = min(d, (self.mur - self.x) / c)
        for paroi in (0.6, -0.6):
            if (paroi - self.y) * s > 1e-9:
                d = min(d, (paroi - self.y) / s)
        return min(d, 8.0)

    def _tic(self):
        dt = 0.05
        cv, cw = self.consigne
        cv = max(-0.5, min(0.5, cv))
        dv = max(-1.0 * dt, min(1.0 * dt, cv - self.v))
        self.v += dv
        self.w = max(-2.0, min(2.0, cw))
        if not self.collision:
            self.th += self.w * dt
            nx = self.x + self.v * math.cos(self.th) * dt
            ny = self.y + self.v * math.sin(self.th) * dt
            if nx + self.rayon >= self.mur or abs(ny) + self.rayon >= 0.6:
                self.collision = True
                self.v = 0.0
                self.noeud.get_logger().error("Collision ! Le robot a touché le mur.")
            else:
                self.x, self.y = nx, ny
        else:
            self.v = 0.0
        self.trajectoire.append((round(_E.t, 6), self.x, self.y, self.th, self.v))
        o = Odometry()
        o.header.frame_id, o.child_frame_id = "odom", "base_link"
        o.pose.pose.position.x, o.pose.pose.position.y = self.x, self.y
        o.pose.pose.orientation = quaternion_depuis_lacet(self.th)
        o.twist.twist.linear.x, o.twist.twist.angular.z = self.v, self.w
        self.pub_odom.publish(o)
        self.k += 1
        if self.k % 2 == 0:
            s = LaserScan()
            s.header.frame_id = "base_scan"
            s.angle_min, s.angle_max = -math.radians(30), math.radians(30)
            s.angle_increment = math.radians(1)
            s.range_min, s.range_max = 0.12, 8.0
            s.scan_time = 0.1
            s.ranges = [round(self.distance(s.angle_min + i * s.angle_increment), 4) for i in range(61)]
            self.pub_scan.publish(s)


class _Thermometre:
    """Capteur de température : publie /temperature (sensor_msgs/Temperature) toutes les 0,5 s, d'après une série."""

    def __init__(self, serie=None):
        self.serie = serie or [21.0, 22.5, 24.0, 26.5, 29.0, 31.5, 30.0, 27.0, 24.5, 23.0]

    def demarrer(self):
        n = Node("thermometre")
        self.pub = n.create_publisher(Temperature, "/temperature", 10)
        self.i = 0
        n.create_timer(0.5, self._tic)

    def _tic(self):
        v = self.serie[min(self.i, len(self.serie) - 1)]
        self.i += 1
        self.pub.publish(Temperature(temperature=v))


def scene(nom, **options):
    """Choisit le monde simulé de la leçon. Sur un vrai robot, cette ligne n'existe pas : les capteurs sont réels."""
    mondes = {"couloir": _Couloir, "thermometre": _Thermometre}
    if nom not in mondes:
        raise ValueError(f"scène inconnue : {nom} (choix : {', '.join(mondes)})")
    duree = options.pop("duree", 15.0 if nom == "couloir" else None)
    _E.monde = mondes[nom](**options)
    if duree:
        _E.duree = duree
    if _E.ok:
        _E.monde.demarrer()
    return _E.monde


# ---------------------------------------------------------------- installation des modules
def installer():
    """Rend importables rclpy, rclpy.node, std_msgs.msg, geometry_msgs.msg, sensor_msgs.msg, nav_msgs.msg, etc."""
    for k in [m for m in sys.modules if m.split(".")[0] in ("rclpy", "std_msgs", "geometry_msgs", "sensor_msgs", "nav_msgs", "example_interfaces", "std_srvs", "builtin_interfaces")]:
        del sys.modules[k]
    _E.reset()
    rclpy = types.ModuleType("rclpy")
    rclpy.__doc__ = "rclpy simulé par Boucle (minirclpy)"
    for nom in ("init", "shutdown", "try_shutdown", "ok", "spin", "spin_once", "spin_until_future_complete"):
        setattr(rclpy, nom, globals()[nom])
    boucle = types.ModuleType("rclpy.boucle")
    boucle.scene = scene
    boucle.etat = _E
    boucle.quaternion_depuis_lacet = quaternion_depuis_lacet
    boucle.lacet_depuis_quaternion = lacet_depuis_quaternion

    class _Vue(types.ModuleType):
        historique = property(lambda self: _E.historique)
        monde = property(lambda self: _E.monde)
        journal = property(lambda self: _E.journal)
        temps = property(lambda self: _E.t)

        @property
        def duree(self):
            return _E.duree

        @duree.setter
        def duree(self, v):
            _E.duree = v

    boucle.__class__ = _Vue
    rclpy.boucle = boucle
    sous = {
        "rclpy.node": {"Node": Node},
        "rclpy.executors": {"SingleThreadedExecutor": SingleThreadedExecutor, "MultiThreadedExecutor": MultiThreadedExecutor, "ExternalShutdownException": ROSInterruptException},
        "rclpy.qos": {"QoSProfile": QoSProfile, "ReliabilityPolicy": ReliabilityPolicy, "HistoryPolicy": HistoryPolicy, "DurabilityPolicy": DurabilityPolicy, "qos_profile_sensor_data": qos_profile_sensor_data},
        "rclpy.parameter": {"Parameter": Parameter},
        "rclpy.exceptions": {"ROSInterruptException": ROSInterruptException, "ParameterNotDeclaredException": ParameterNotDeclaredException, "ParameterAlreadyDeclaredException": ParameterAlreadyDeclaredException, "InvalidParameterTypeException": InvalidParameterTypeException, "ParameterUninitializedException": ParameterUninitializedException},
        "rcl_interfaces.msg": {"SetParametersResult": SetParametersResult},
        "std_msgs.msg": {"String": String, "Float64": Float64, "Float32": Float32, "Int32": Int32, "Bool": Bool, "Header": Header},
        "builtin_interfaces.msg": {"Time": Time},
        "geometry_msgs.msg": {"Twist": Twist, "Vector3": Vector3, "Point": Point, "Quaternion": Quaternion, "Pose": Pose},
        "sensor_msgs.msg": {"LaserScan": LaserScan, "Temperature": Temperature},
        "nav_msgs.msg": {"Odometry": Odometry},
        "example_interfaces.srv": {"AddTwoInts": AddTwoInts},
        "std_srvs.srv": {"Trigger": Trigger, "SetBool": SetBool, "Empty": Empty},
    }
    sys.modules["rclpy"] = rclpy
    sys.modules["rclpy.boucle"] = boucle
    for nom, contenu in sous.items():
        m = types.ModuleType(nom)
        for k, v in contenu.items():
            setattr(m, k, v)
        racine, _, feuille = nom.partition(".")
        if racine not in sys.modules:
            sys.modules[racine] = types.ModuleType(racine)
        setattr(sys.modules[racine], feuille, m)
        sys.modules[nom] = m
    rclpy.node = sys.modules["rclpy.node"]
