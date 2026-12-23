"""minirust : exécution. Valeurs, entiers typés avec débordement, String, Vec, HashMap, structures, énumérations,
motifs, traits, closures, itérateurs et formatage, au plus près de Rust."""
import math
import struct as _struct

from minirust import ErreurRust, N, Panique, Sortie, Ty, ecrire_type, err

BORNES = {"i8": (-2**7, 2**7 - 1), "i16": (-2**15, 2**15 - 1), "i32": (-2**31, 2**31 - 1), "i64": (-2**63, 2**63 - 1),
          "i128": (-2**127, 2**127 - 1), "isize": (-2**63, 2**63 - 1), "u8": (0, 2**8 - 1), "u16": (0, 2**16 - 1),
          "u32": (0, 2**32 - 1), "u64": (0, 2**64 - 1), "u128": (0, 2**128 - 1), "usize": (0, 2**64 - 1)}
FLOTTANTS = ("f32", "f64")
LIMITE_PAS = 3_000_000

# ------------------------------------------------------------------ valeurs


class I:
    __slots__ = ("v", "t")

    def __init__(self, v, t=None):
        self.v, self.t = v, t


class F:
    __slots__ = ("v", "t")

    def __init__(self, v, t=None):
        self.v, self.t = (_struct.unpack("<f", _struct.pack("<f", v))[0] if t == "f32" and math.isfinite(v) else v), t


class Ch(str):
    pass


class S:
    """String (owned=True) ou &str (owned=False)."""
    __slots__ = ("s", "owned")

    def __init__(self, s, owned=True):
        self.s, self.owned = s, owned


class Unit:
    pass


UNIT = Unit()


class RTuple:
    __slots__ = ("items",)

    def __init__(self, items):
        self.items = items


class RArray:
    __slots__ = ("items",)

    def __init__(self, items):
        self.items = items


class RVec:
    __slots__ = ("items",)

    def __init__(self, items):
        self.items = items


class RSlice:
    """Tranche &v[a..b] : vue sur un Vec ou un tableau."""
    __slots__ = ("base", "a", "b")

    def __init__(self, base, a, b):
        self.base, self.a, self.b = base, a, b

    @property
    def items(self):
        return self.base.items[self.a:self.b]


class RMap:
    __slots__ = ("d", "trie", "ens")

    def __init__(self, trie=False, ens=False):
        self.d, self.trie, self.ens = {}, trie, ens

    def entrees(self):
        if self.trie:
            return sorted(self.d.values(), key=lambda kv: cle_tri(kv[0]))
        return list(self.d.values())


class RStruct:
    __slots__ = ("defn", "champs")

    def __init__(self, defn, champs):
        self.defn, self.champs = defn, champs


class REnum:
    __slots__ = ("defn", "var", "data")

    def __init__(self, defn, var, data=None):
        self.defn, self.var, self.data = defn, var, data   # data : liste (tuple) ou dict (struct) ou None


class Cell:
    __slots__ = ("v",)

    def __init__(self, v):
        self.v = v

    def get(self):
        return self.v

    def set(self, v):
        self.v = v


class PlaceChamp:
    __slots__ = ("obj", "nom")

    def __init__(self, obj, nom):
        self.obj, self.nom = obj, nom

    def get(self):
        if isinstance(self.obj, (RTuple,)):
            return self.obj.items[int(self.nom)]
        if isinstance(self.obj, REnum):
            return self.obj.data[self.nom] if isinstance(self.obj.data, dict) else self.obj.data[int(self.nom)]
        return self.obj.champs[self.nom]

    def set(self, v):
        if isinstance(self.obj, RTuple):
            self.obj.items[int(self.nom)] = v
        elif isinstance(self.obj, REnum):
            if isinstance(self.obj.data, dict):
                self.obj.data[self.nom] = v
            else:
                self.obj.data[int(self.nom)] = v
        else:
            self.obj.champs[self.nom] = v


class PlaceIndex:
    __slots__ = ("seq", "i")

    def __init__(self, seq, i):
        self.seq, self.i = seq, i

    def get(self):
        if isinstance(self.seq, RSlice):
            return self.seq.base.items[self.seq.a + self.i]
        return self.seq.items[self.i]

    def set(self, v):
        if isinstance(self.seq, RSlice):
            self.seq.base.items[self.seq.a + self.i] = v
        else:
            self.seq.items[self.i] = v


class PlaceMap:
    __slots__ = ("m", "hk")

    def __init__(self, m, hk):
        self.m, self.hk = m, hk

    def get(self):
        return self.m.d[self.hk][1]

    def set(self, v):
        k = self.m.d[self.hk][0]
        self.m.d[self.hk] = (k, v)


class Ref:
    __slots__ = ("place", "mut")

    def __init__(self, place, mut=False):
        self.place, self.mut = place, mut


class RClos:
    __slots__ = ("params", "corps", "env", "node")

    def __init__(self, params, corps, env, node):
        self.params, self.corps, self.env, self.node = params, corps, env, node


class RFn:
    __slots__ = ("f", "lie")

    def __init__(self, f, lie=None):
        self.f, self.lie = f, lie


class RNatif:
    __slots__ = ("nom", "py")

    def __init__(self, nom, py):
        self.nom, self.py = nom, py


class RIter:
    """Itérateur paresseux : un générateur Python, et éventuellement la liste complète (pour rev, len…)."""
    __slots__ = ("g", "liste")

    def __init__(self, g, liste=None):
        self.g, self.liste = g, liste

    def materialiser(self):
        if self.liste is None:
            self.liste = list(self.g)
            self.g = iter(self.liste)
        return self.liste


class RRange:
    __slots__ = ("a", "b", "incl")

    def __init__(self, a, b, incl):
        self.a, self.b, self.incl = a, b, incl


class RFormatter:
    __slots__ = ("buf",)

    def __init__(self):
        self.buf = []


class RBox:
    pass


class RErr:
    """Erreur standard (ParseIntError, ParseFloatError)."""
    __slots__ = ("nom", "kind", "texte")

    def __init__(self, nom, kind, texte):
        self.nom, self.kind, self.texte = nom, kind, texte


class Defn:
    def __init__(self, nom, genre, node=None):
        self.nom, self.genre, self.node = nom, genre, node
        self.derive = set(node.derive) if node is not None else set()
        self.champs = []
        self.tuple = None
        self.variantes = []
        self.methodes = {}
        self.traits = {}


def deref(v):
    while isinstance(v, Ref):
        v = v.place.get()
    return v


def cle(v):
    v = deref(v)
    if isinstance(v, I):
        return ("i", v.v)
    if isinstance(v, S):
        return ("s", v.s)
    if isinstance(v, Ch):
        return ("c", str(v))
    if isinstance(v, bool):
        return ("b", v)
    if isinstance(v, (RTuple, RArray, RVec)):
        return ("t",) + tuple(cle(x) for x in v.items)
    if isinstance(v, REnum):
        return ("e", v.defn.nom, v.var) + (tuple(cle(x) for x in v.data) if isinstance(v.data, list) else ())
    if isinstance(v, RStruct):
        return ("st", v.defn.nom) + tuple(cle(x) for x in v.champs.values())
    if isinstance(v, F):
        return ("f", v.v)
    return ("?", id(v))


class _Inverse:
    """Clé de tri inversée (std::cmp::Reverse)."""
    __slots__ = ("k",)

    def __init__(self, k):
        self.k = k

    def __lt__(self, o):
        return o.k < self.k

    def __gt__(self, o):
        return o.k > self.k

    def __eq__(self, o):
        return self.k == o.k


def cle_tri(v):
    v = deref(v)
    if isinstance(v, (I, F)):
        return (0, v.v)
    if isinstance(v, S):
        return (1, v.s.encode())
    if isinstance(v, Ch):
        return (1, ord(v))
    if isinstance(v, bool):
        return (0, int(v))
    if isinstance(v, (RTuple, RArray, RVec, RSlice)):
        return (2, tuple(cle_tri(x) for x in v.items))
    if isinstance(v, REnum) and v.defn.nom == "Reverse" and v.var == "Reverse":
        return (3, _Inverse(cle_tri(v.data[0])))
    if isinstance(v, REnum):
        idx = [x[0] for x in v.defn.variantes].index(v.var) if v.defn.variantes else 0
        return (3, idx, tuple(cle_tri(x) for x in v.data) if isinstance(v.data, list) else tuple(cle_tri(x) for x in (v.data or {}).values()))
    if isinstance(v, RStruct):
        return (4, tuple(cle_tri(x) for x in v.champs.values()))
    return (9, 0)


class Controle(Exception):
    pass


class Break(Controle):
    def __init__(self, label, v):
        self.label, self.v = label, v


class Continue(Controle):
    def __init__(self, label):
        self.label = label


class Retour(Controle):
    def __init__(self, v):
        self.v = v


class Env:
    __slots__ = ("vars", "parent")

    def __init__(self, parent=None):
        self.vars, self.parent = {}, parent

    def chercher(self, nom):
        e = self
        while e is not None:
            c = e.vars.get(nom)
            if c is not None:
                return c
            e = e.parent
        return None

    def definir(self, nom, v):
        self.vars[nom] = Cell(v)

# ------------------------------------------------------------------ noms de types (pour les messages)


def nom_type(v, court=False):
    if isinstance(v, Ref):
        return "&" + ("mut " if v.mut else "") + nom_type(v.place.get())
    if isinstance(v, bool):
        return "bool"
    if isinstance(v, I):
        return v.t or "{integer}"
    if isinstance(v, F):
        return v.t or "{float}"
    if isinstance(v, Ch):
        return "char"
    if isinstance(v, S):
        return "String" if v.owned else "&str"
    if isinstance(v, Unit):
        return "()"
    if isinstance(v, RVec):
        return "Vec<%s>" % (nom_type(v.items[0]) if v.items else "_")
    if isinstance(v, RArray):
        return "[%s; %d]" % (nom_type(v.items[0]) if v.items else "_", len(v.items))
    if isinstance(v, RSlice):
        return "[%s]" % (nom_type(v.items[0]) if v.items else "_")
    if isinstance(v, RTuple):
        return "(" + ", ".join(nom_type(x) for x in v.items) + ")"
    if isinstance(v, RStruct):
        return v.defn.nom
    if isinstance(v, REnum):
        if v.defn.nom in ("Option", "Result"):
            if v.data:
                if v.defn.nom == "Option":
                    return "Option<%s>" % nom_type(v.data[0])
                return "Result<%s, _>" % nom_type(v.data[0]) if v.var == "Ok" else "Result<_, %s>" % nom_type(v.data[0])
            return v.defn.nom + "<_>"
        return v.defn.nom
    if isinstance(v, RMap):
        if v.ens:
            return ("BTreeSet" if v.trie else "HashSet") + "<_>"
        return ("BTreeMap" if v.trie else "HashMap") + "<_, _>"
    if isinstance(v, (RClos, RFn)):
        return "closure"
    if isinstance(v, RIter):
        return "Iter<'_, _>"
    if isinstance(v, RRange):
        return "Range<%s>" % nom_type(v.a or v.b)
    if isinstance(v, RErr):
        return v.nom
    if isinstance(v, RFormatter):
        return "Formatter<'_>"
    return "_"

# ------------------------------------------------------------------ formatage


def float_display(x, t=None):
    if math.isnan(x):
        return "NaN"
    if math.isinf(x):
        return "inf" if x > 0 else "-inf"
    if t == "f32":
        r = repr(_struct.unpack("<f", _struct.pack("<f", x))[0])
        r = _f32_court(x)
    else:
        r = repr(x)
    if "e" in r or "E" in r:
        mant, ex = r.lower().split("e")
        ex = int(ex)
        neg = mant.startswith("-")
        mant = mant.lstrip("-")
        ent, _, frac = mant.partition(".")
        chiffres = ent + frac
        pos = len(ent) + ex
        if pos <= 0:
            r = "0." + "0" * (-pos) + chiffres.rstrip("0")
        elif pos >= len(chiffres):
            r = chiffres + "0" * (pos - len(chiffres))
        else:
            r = chiffres[:pos] + "." + chiffres[pos:]
        r = ("-" if neg else "") + r
    r = r.removesuffix(".0")
    return r


def _f32_court(x):
    """Plus courte écriture décimale qui redonne le même f32 (comme Rust)."""
    f = _struct.unpack("<f", _struct.pack("<f", x))[0]
    for p in range(1, 18):
        s = "%.*g" % (p, f)
        if _struct.unpack("<f", _struct.pack("<f", float(s)))[0] == f:
            if "e" in s:
                return repr(float(s))
            return s if "." in s else s + ".0"
    return repr(f)


def float_debug(x, t=None):
    s = float_display(x, t)
    if s in ("NaN", "inf", "-inf"):
        return s
    if "." not in s:
        s += ".0"
    return s


def echapper_debug(s, guillemet):
    out = []
    for c in s:
        if c == "\\":
            out.append("\\\\")
        elif c == guillemet:
            out.append("\\" + c)
        elif c == "\n":
            out.append("\\n")
        elif c == "\t":
            out.append("\\t")
        elif c == "\r":
            out.append("\\r")
        elif c == "\0":
            out.append("\\0")
        else:
            out.append(c)
    return "".join(out)


class Spec:
    __slots__ = ("arg", "fill", "align", "signe", "alt", "zero", "largeur", "precision", "genre")


def analyser_format(fmt, node):
    """Découpe une chaîne de format en morceaux de texte et en spécifications {…}."""
    morceaux = []
    i, n, txt = 0, len(fmt), []
    auto = 0
    while i < n:
        c = fmt[i]
        if c == "{":
            if i + 1 < n and fmt[i + 1] == "{":
                txt.append("{")
                i += 2
                continue
            j = fmt.find("}", i)
            if j < 0:
                raise err(None, "invalid format string: expected `}` but string was terminated", node)
            if txt:
                morceaux.append("".join(txt))
                txt = []
            contenu = fmt[i + 1:j]
            arg, _, spec = contenu.partition(":")
            sp = Spec()
            sp.fill, sp.align, sp.signe, sp.alt, sp.zero, sp.largeur, sp.precision, sp.genre = " ", None, False, False, False, None, None, ""
            arg = arg.strip()
            if arg == "":
                sp.arg = auto
                auto += 1
            elif arg.isdigit():
                sp.arg = int(arg)
            else:
                sp.arg = arg
            k = 0
            if len(spec) >= 2 and spec[1] in "<>^":
                sp.fill, sp.align = spec[0], spec[1]
                k = 2
            elif spec[:1] in ("<", ">", "^"):
                sp.align = spec[0]
                k = 1
            if spec[k:k + 1] == "+":
                sp.signe = True
                k += 1
            if spec[k:k + 1] == "#":
                sp.alt = True
                k += 1
            if spec[k:k + 1] == "0":
                sp.zero = True
                k += 1
            d = k
            while k < len(spec) and (spec[k].isalnum() or spec[k] == "_") and spec[k] not in "?xXbeoE" or k < len(spec) and spec[k] == "$":
                if spec[k] in "?xXbeoE" and spec[k] != "$":
                    break
                k += 1
            w = spec[d:k]
            if w:
                sp.largeur = (w[:-1], ) if w.endswith("$") else int(w) if w.isdigit() else None
                if sp.largeur is None:
                    k = d
            if spec[k:k + 1] == ".":
                k += 1
                d = k
                if spec[k:k + 1] == "*":
                    sp.precision = ("*",)
                    k += 1
                else:
                    while k < len(spec) and (spec[k].isalnum() or spec[k] in "_$") and not (spec[k] in "?xXbeoE" and spec[k - 1:k] != "$" and not spec[d:k].replace("_", "").isalnum()):
                        if spec[k] in "?xXbeoE" and spec[d:k].isdigit():
                            break
                        k += 1
                    p = spec[d:k]
                    sp.precision = (p[:-1],) if p.endswith("$") else int(p) if p.isdigit() else None
            sp.genre = spec[k:]
            if sp.genre not in ("", "?", "#?", "x", "X", "b", "o", "e", "E", "x?", "X?"):
                if sp.genre.startswith("?"):
                    pass
                raise err(None, "invalid format string: unknown format trait `%s`" % sp.genre, node)
            if sp.genre == "#?":
                sp.alt, sp.genre = True, "?"
            morceaux.append(sp)
            i = j + 1
            continue
        if c == "}":
            if i + 1 < n and fmt[i + 1] == "}":
                txt.append("}")
                i += 2
                continue
            raise err(None, "invalid format string: unmatched `}` found", node)
        txt.append(c)
        i += 1
    if txt:
        morceaux.append("".join(txt))
    return morceaux

# ------------------------------------------------------------------ programme


class Programme:
    def __init__(self, items, entree=""):
        self.items = items
        self.entree = entree
        self.sortie = []
        self.pas = 0
        self.types = {}
        self.fns = {}
        self.traits = {}
        self.consts = {}
        self.alias = {}
        self.impls_from = {}
        self.fn_courante = []
        opt = Defn("Option", "enum")
        opt.variantes = [("None", "unit", None), ("Some", "tuple", [None])]
        opt.derive = {"Debug", "Clone", "Copy", "PartialEq", "Eq", "PartialOrd", "Ord", "Hash"}
        res = Defn("Result", "enum")
        res.variantes = [("Ok", "tuple", [None]), ("Err", "tuple", [None])]
        res.derive = set(opt.derive)
        ordre = Defn("Ordering", "enum")
        ordre.variantes = [("Less", "unit", None), ("Equal", "unit", None), ("Greater", "unit", None)]
        ordre.derive = set(opt.derive)
        inv = Defn("Reverse", "enum")
        inv.variantes = [("Reverse", "tuple", [None])]
        inv.derive = set(opt.derive)
        self.REVERSE = inv
        self.types.update({"Option": opt, "Result": res, "Ordering": ordre})
        self.OPTION, self.RESULT, self.ORDERING = opt, res, ordre
        self.collecter(items)

    def sortie_texte(self):
        return "".join(self.sortie)

    def collecter(self, items):
        for it in items:
            k = it.k
            if k == "item":
                it = it.item
                k = it.k
            if k == "fn":
                if it.nom in self.fns and getattr(it, "module", None) is None:
                    raise err("E0428", "the name `%s` is defined multiple times" % it.nom, it, "`%s` redefined here" % it.nom)
                if getattr(it, "module", None) is None:
                    self.fns[it.nom] = it
                else:
                    parts = it.module.split("::")
                    for k in range(len(parts)):
                        self.fns["::".join(parts[k:]) + "::" + it.nom] = it
                    if it.nom not in self.fns:
                        self.fns[it.nom] = it
            elif k == "struct":
                d = Defn(it.nom, "struct", it)
                d.champs = it.champs
                d.tuple = it.tuple
                self.types[it.nom] = d
            elif k == "enum":
                d = Defn(it.nom, "enum", it)
                d.variantes = it.variantes
                self.types[it.nom] = d
            elif k == "trait":
                self.traits[it.nom] = it
            elif k == "const":
                self.consts[it.nom] = it
            elif k == "alias":
                self.alias[it.nom] = it.ty
        for it in items:
            if it.k == "item":
                it = it.item
            if it.k == "impl":
                nom = it.ty.nom if it.ty.k == "path" else ecrire_type(it.ty)
                nom = self.alias[nom].nom if nom in self.alias and self.alias[nom].k == "path" else nom
                d = self.types.get(nom)
                if d is None:
                    d = self.types[nom] = Defn(nom, "builtin")
                trait = it.trait.nom if it.trait is not None else None
                for f in it.fns:
                    f.impl_type = nom
                    f.impl_trait = trait
                    if trait is None:
                        if f.nom in d.methodes:
                            raise err("E0592", "duplicate definitions with name `%s`" % f.nom, f, "duplicate definitions for `%s`" % f.nom)
                        d.methodes[f.nom] = f
                    else:
                        d.traits.setdefault(trait, {})[f.nom] = f
                for nom_c, c in it.assoc:
                    if isinstance(c, N):
                        d.methodes[nom_c] = c
                if trait is not None:
                    d.traits.setdefault(trait, {})
                    if trait == "From" and it.trait.args:
                        src = it.trait.args[0]
                        self.impls_from.setdefault(nom, {})[ecrire_type(src)] = d.traits[trait].get("from")
                    if trait in self.traits:
                        tr = self.traits[trait]
                        for tf in tr.fns:
                            if tf.corps is None and tf.nom not in d.traits[trait]:
                                raise err("E0046", "not all trait items implemented, missing: `%s`" % tf.nom, it, "missing `%s` in implementation" % tf.nom)
                    if trait in ("Copy",):
                        d.derive.add("Copy")
                    if trait in ("Clone", "PartialEq", "Debug", "PartialOrd", "Ord", "Eq", "Default", "Hash"):
                        d.derive.add(trait + "*")

    # -------------------------------------------------- lancement
    def lancer(self):
        main = self.fns.get("main")
        if main is None:
            raise ErreurRust("E0601", "`main` function not found in crate `boucle`", notes=["note: consider adding a `main` function to `src/main.rs`"])
        r = self.appeler_fn(main, [], None)
        r = deref(r)
        if isinstance(r, REnum) and r.defn is self.RESULT and r.var == "Err":
            self.sortie_erreur = "Error: " + self.formater_valeur(r.data[0], "?", main)
            raise Sortie(1)

    def pas_suivant(self, node):
        self.pas += 1
        if self.pas > LIMITE_PAS:
            raise Panique("(Boucle) trop d'étapes : boucle infinie ?", node.line, node.col)

    # -------------------------------------------------- appels
    def appeler_fn(self, f, args, node, recepteur=None):
        self.pas_suivant(f)
        if len(self.fn_courante) > 2000:
            raise RecursionError()
        env = Env()
        nb = len(f.params) + (1 if f.recepteur else 0)
        if len(args) + (1 if recepteur is not None else 0) != nb:
            attendu = len(f.params)
            donne = len(args)
            raise err("E0061", "this function takes %d argument%s but %d argument%s supplied" % (
                attendu, "" if attendu == 1 else "s", donne, " was" if donne == 1 else "s were"), node, "argument%s" % ("" if attendu == 1 else "s"))
        if f.recepteur:
            env.definir("self", recepteur)
        for (pat, ty, tok), a in zip(f.params, args):
            a = self.verifier_type(a, ty, node if node is not None else pat, f)
            self.lier(pat, a, env, mut_ok=True)
        self.fn_courante.append(f)
        try:
            v = self.bloc(f.corps, env, f.ret)
        except Retour as r:
            v = r.v
        finally:
            self.fn_courante.pop()
        if f.ret is not None:
            v = self.verifier_type(v, f.ret, f.corps if f.corps.queue is None else f.corps.queue, f, retour=True)
        return v

    def appeler(self, fv, args, node):
        fv = deref(fv)
        if isinstance(fv, RFn):
            if fv.lie is not None:
                return self.appeler_fn(fv.f, args[1:], node, recepteur=args[0]) if fv.f.recepteur else self.appeler_fn(fv.f, args, node)
            return self.appeler_fn(fv.f, args, node)
        if isinstance(fv, RClos):
            if len(args) != len(fv.params):
                raise err("E0057", "this function takes %d argument%s but %d argument%s supplied" % (
                    len(fv.params), "" if len(fv.params) == 1 else "s", len(args), " was" if len(args) == 1 else "s were"), node)
            env = Env(fv.env)
            for (pat, ty), a in zip(fv.params, args):
                if ty is not None:
                    a = self.verifier_type(a, ty, node, None)
                self.lier(pat, a, env, mut_ok=True)
            try:
                return self.eval(fv.corps, env)
            except Retour as r:
                return r.v
        if isinstance(fv, RNatif):
            return fv.py(args, node)
        raise err("E0618", "expected function, found `%s`" % nom_type(fv), node, "call expression requires function")

    # -------------------------------------------------- vérification dynamique des types
    def type_entier(self, ty):
        return ty is not None and ty.k == "path" and ty.nom in BORNES

    def verifier_type(self, v, ty, node, f, retour=False):
        """Contrôle ce que rustc vérifierait statiquement, pour les cas courants ; adapte les littéraux non typés."""
        if ty is None or ty.k in ("infer",):
            return v
        if ty.k == "path" and ty.nom in self.alias:
            ty = self.alias[ty.nom]
        attendu = ecrire_type(ty)

        def faux(trouve=None, aide=()):
            trouve = trouve or nom_type(v)
            notes = list(aide)
            raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (attendu, trouve), notes)
        if ty.k == "ref":
            if not isinstance(v, Ref) and not (isinstance(v, S) and not v.owned) and not isinstance(v, RSlice):
                if isinstance(v, S) and ty.inner.k == "path" and ty.inner.nom == "str":
                    faux(aide=["help: consider borrowing here: `&%s`" % "…"])
                faux(aide=["help: consider borrowing here: `&…`"])
            if ty.mut and isinstance(v, Ref) and not v.mut:
                raise err("E0308", "mismatched types", node, "types differ in mutability", ["note: expected mutable reference `%s`\n              found reference `%s`" % (attendu, nom_type(v))])
            inner = ty.inner
            if isinstance(v, Ref) and inner.k == "path" and inner.nom in BORNES:
                x = v.place.get()
                if isinstance(x, (F, S, bool)) or isinstance(x, I) and x.t and x.t != inner.nom:
                    faux()
            if isinstance(v, Ref) and inner.k == "path" and inner.nom == "String":
                x = deref(v)
                if isinstance(x, S) and not x.owned:
                    faux()
            return v
        if isinstance(v, Ref) and ty.k == "path" and ty.nom not in ("Self",) and not self.generique(ty.nom) and ty.nom not in ("Box", "Rc", "Option"):
            x = deref(v)
            if isinstance(x, (I, F, bool, Ch, S, RStruct, REnum, RVec)):
                faux(aide=["help: consider removing the borrow" if not isinstance(x, (I, F)) else "help: consider dereferencing the borrow: `*…`"])
        if ty.k == "path":
            nom = ty.nom
            if nom in BORNES:
                if isinstance(v, I):
                    if v.t is None:
                        lo, hi = BORNES[nom]
                        if not lo <= v.v <= hi:
                            raise err(None, "literal out of range for `%s`" % nom, node, "", ["note: the literal `%d` does not fit into the type `%s` whose range is `%d..=%d`" % (v.v, nom, lo, hi)])
                        return I(v.v, nom)
                    if v.t != nom:
                        faux(aide=["help: you can convert a `%s` to a `%s`: `….try_into().unwrap()` or `as %s`" % (v.t, nom, nom)])
                    return v
                faux()
            if nom in FLOTTANTS:
                if isinstance(v, F):
                    if v.t is None or v.t == nom:
                        return F(v.v, nom)
                    faux()
                if isinstance(v, I) and v.t is None:
                    faux(aide=["help: use a float literal: `%d.0`" % v.v])
                faux()
            if nom == "bool" and not isinstance(v, bool):
                faux()
            if nom == "char" and not isinstance(v, Ch):
                faux()
            if nom == "String":
                if isinstance(v, S) and not v.owned:
                    faux(aide=["help: try using a conversion method: `.to_string()`"])
                if not isinstance(v, S):
                    faux()
            if nom == "Vec" and not isinstance(v, RVec):
                faux()
            if nom in self.types and self.types[nom].genre in ("struct", "enum") and nom not in ("Option", "Result", "Ordering"):
                if isinstance(v, (RStruct, REnum)) and v.defn.nom != nom:
                    faux()
                if not isinstance(v, (RStruct, REnum)):
                    faux()
            if nom in ("Option", "Result"):
                if not (isinstance(v, REnum) and v.defn.nom == nom):
                    if nom == "Option":
                        faux(aide=["help: try wrapping the expression in `Some`"])
                    faux(aide=["help: try wrapping the expression in `Ok`"])
                if ty.args and v.data:
                    sous = ty.args[0] if (nom == "Option" or v.var == "Ok") else (ty.args[1] if len(ty.args) > 1 else None)
                    if sous is not None:
                        nv = self.verifier_type(v.data[0], sous, node, f)
                        if nv is not v.data[0]:
                            return REnum(v.defn, v.var, [nv])
            if nom == "Vec" and ty.args and isinstance(v, RVec) and ty.args[0].k == "path" and ty.args[0].nom in BORNES + () if False else None:
                pass
            if nom == "Vec" and ty.args and isinstance(v, RVec) and ty.args[0].k == "path" and ty.args[0].nom in BORNES:
                t = ty.args[0].nom
                for k, x in enumerate(v.items):
                    if isinstance(x, I) and x.t is None:
                        v.items[k] = I(x.v, t)
            return v
        if ty.k == "tuple":
            if not ty.elems:
                if not isinstance(v, Unit):
                    faux()
                return v
            if not isinstance(v, RTuple) or len(v.items) != len(ty.elems):
                faux()
            return RTuple([self.verifier_type(x, t, node, f) for x, t in zip(v.items, ty.elems)])
        if ty.k == "array":
            if not isinstance(v, RArray):
                faux()
            if ty.inner.k == "path" and ty.inner.nom in BORNES:
                v.items = [I(x.v, ty.inner.nom) if isinstance(x, I) and x.t is None else x for x in v.items]
            if ty.taille is not None and ty.taille.k == "int" and ty.taille.v != len(v.items):
                faux("[%s; %d]" % (ecrire_type(ty.inner), len(v.items)))
            return v
        return v

    def generique(self, nom):
        for f in self.fn_courante[-1:]:
            if any(g[0] == nom for g in f.gen):
                return True
        return len(nom) == 1 and nom.isupper()

    # -------------------------------------------------- motifs
    def lier(self, pat, v, env, mut_ok=False):
        if not self.filtrer(pat, v, env):
            raise err("E0005", "refutable pattern in local binding", pat, "pattern not covered")

    def filtrer(self, p, v, env):
        k = p.k
        if k == "p_bind":
            if p.sub is not None and not self.filtrer(p.sub, v, env):
                return False
            if p.ref:
                env.definir(p.nom, v if isinstance(v, Ref) else Ref(Cell(v), p.mut))
            else:
                env.definir(p.nom, copier(v))
            return True
        if k == "p_wild" or k == "p_rest":
            return True
        if k == "p_or":
            return any(self.filtrer(a, v, env) for a in p.alts)
        if k == "p_ref":
            return self.filtrer(p.p, deref(v) if isinstance(v, Ref) else v, env)
        estref = isinstance(v, Ref)
        mut = v.mut if estref else False
        x = deref(v)

        def sous(place):
            # liaison par défaut à travers une référence (« match ergonomics »)
            return Ref(place, mut) if estref else place.get()
        if k == "p_lit":
            return self.egal(x, self.eval(p.lit, env), p, motif=True)
        if k == "p_range":
            a = self.eval(p.a, env) if p.a is not None else None
            b = self.eval(p.b, env) if p.b is not None else None
            xv = ord(x) if isinstance(x, Ch) else x.v
            av = (ord(a) if isinstance(a, Ch) else a.v) if a is not None else None
            bv = (ord(b) if isinstance(b, Ch) else b.v) if b is not None else None
            return (av is None or xv >= av) and (bv is None or (xv <= bv if p.incl else xv < bv))
        if k == "p_tuple":
            if isinstance(x, Unit):
                return not p.elems
            items = x.items
            return self.filtrer_seq(p.elems, items, lambda i: sous(PlaceChamp(x, str(i))) if isinstance(x, RTuple) else items[i], env)
        if k == "p_slice":
            items = x.items
            base = x
            return self.filtrer_seq(p.elems, items, lambda i: sous(PlaceIndex(base, i)), env, tranche=True)
        if k == "p_path":
            nom = p.segs[-1]
            if isinstance(x, REnum):
                cible = self.variante_de_chemin(p.segs, p)
                if cible is None:
                    return self.egal(x, self.chemin_valeur(p.segs, env, p), p)
                return x.var == nom and x.defn is cible
            if isinstance(x, RStruct):
                return x.defn.nom == nom
            return self.egal(x, self.chemin_valeur(p.segs, env, p), p)
        if k == "p_tstruct":
            nom = p.segs[-1]
            if isinstance(x, REnum):
                cible = self.variante_de_chemin(p.segs, p)
                if cible is None or x.defn is not cible or x.var != nom:
                    return False
                data = x.data or []
                return self.filtrer_seq(p.elems, data, lambda i: sous(PlaceChamp(x, str(i))), env)
            if isinstance(x, RStruct):
                if x.defn.nom != nom and nom != "Self":
                    return False
                return self.filtrer_seq(p.elems, list(x.champs.values()), lambda i: sous(PlaceChamp(x, str(i))), env)
            return False
        if k == "p_struct":
            nom = p.segs[-1]
            if isinstance(x, REnum):
                cible = self.variante_de_chemin(p.segs, p)
                if cible is None or x.defn is not cible or x.var != nom:
                    return False
                for c, sp in p.champs:
                    if c not in x.data:
                        raise err("E0026", "variant `%s::%s` does not have a field named `%s`" % (x.defn.nom, nom, c), sp)
                    if not self.filtrer(sp, sous(PlaceChamp(x, c)), env):
                        return False
                return True
            if isinstance(x, RStruct):
                for c, sp in p.champs:
                    if c not in x.champs:
                        raise err("E0026", "struct `%s` does not have a field named `%s`" % (x.defn.nom, c), sp)
                    if not self.filtrer(sp, sous(PlaceChamp(x, c)), env):
                        return False
                return True
            return False
        raise err(None, "motif non pris en charge", p)

    def filtrer_seq(self, pats, items, acces, env, tranche=False):
        reste = [i for i, q in enumerate(pats) if q.k == "p_rest" or q.k == "p_bind" and q.sub is not None and q.sub.k == "p_rest"]
        if not reste:
            if len(pats) != len(items):
                return False
            return all(self.filtrer(q, acces(i), env) for i, q in enumerate(pats))
        r = reste[0]
        avant, apres = pats[:r], pats[r + 1:]
        if len(items) < len(avant) + len(apres):
            return False
        for i, q in enumerate(avant):
            if not self.filtrer(q, acces(i), env):
                return False
        for j, q in enumerate(apres):
            if not self.filtrer(q, acces(len(items) - len(apres) + j), env):
                return False
        return True

    def variante_de_chemin(self, segs, node):
        nom = segs[-1]
        if len(segs) >= 2:
            t = segs[-2]
            if t == "Self" and self.fn_courante:
                t = getattr(self.fn_courante[-1], "impl_type", t)
            d = self.types.get(t)
            if d is not None and d.genre == "enum":
                if not any(v[0] == nom for v in d.variantes):
                    raise err("E0599", "no variant or associated item named `%s` found for enum `%s` in the current scope" % (nom, t), node, "variant or associated item not found in `%s`" % t)
                return d
            if d is None and t not in ("std", "cmp", "Ordering", "self", "crate", "super"):
                raise err("E0433", "failed to resolve: use of undeclared type `%s`" % t, node, "use of undeclared type `%s`" % t)
        if nom in ("Some", "None"):
            return self.OPTION
        if nom in ("Ok", "Err"):
            return self.RESULT
        if nom in ("Less", "Equal", "Greater"):
            return self.ORDERING
        for d in self.types.values():
            if d.genre == "enum" and d.nom not in ("Option", "Result", "Ordering") and any(v[0] == nom for v in d.variantes) and getattr(self, "imports_variantes", {}).get(nom) == d.nom:
                return d
        return None

    # -------------------------------------------------- blocs et instructions
    def bloc(self, b, env, hint=None):
        env = Env(env)
        for st in b.stmts:
            self.instr(st, env)
        if b.queue is not None:
            return self.eval(b.queue, env, hint)
        if b.stmts and b.stmts[-1].k == "expr" and not b.stmts[-1].pv and False:
            return UNIT
        return UNIT

    def instr(self, st, env):
        self.pas_suivant(st)
        k = st.k
        if k == "let":
            if st.init is None:
                for nom in noms_motif(st.pat):
                    env.vars[nom] = Cell(None)
                return
            v = self.eval(st.init, env, st.ty)
            if st.ty is not None:
                v = self.verifier_type(v, st.ty, st.init, None)
            v = copier(v)
            if st.sinon is not None:
                tmp = Env(env)
                if not self.filtrer(st.pat, v, tmp):
                    self.bloc(st.sinon, env)
                    raise err("E0308", "`else` clause of `let...else` does not diverge", st.sinon)
                env.vars.update(tmp.vars)
                return
            self.lier(st.pat, v, env)
            return
        if k == "expr":
            self.eval(st.e, env)
            return
        if k == "item":
            return
        raise err(None, "instruction inconnue", st)

    # -------------------------------------------------- expressions
    def eval(self, e, env, hint=None):
        m = getattr(self, "e_" + e.k, None)
        if m is None:
            raise err(None, "expression non prise en charge par l'interpréteur de Boucle : %s" % e.k, e)
        return m(e, env, hint)

    def e_int(self, e, env, hint):
        t = e.suf
        if t is None and hint is not None and hint.k == "path" and hint.nom in BORNES:
            t = hint.nom
        if t is None and hint is not None and hint.k == "path" and hint.nom in FLOTTANTS:
            return I(e.v, None)
        if t is not None:
            lo, hi = BORNES[t]
            if not lo <= e.v <= hi:
                raise err(None, "literal out of range for `%s`" % t, e, "", ["note: the literal `%d` does not fit into the type `%s` whose range is `%d..=%d`" % (e.v, t, lo, hi)])
        return I(e.v, t)

    def e_float(self, e, env, hint):
        t = e.suf
        if t is None and hint is not None and hint.k == "path" and hint.nom in FLOTTANTS:
            t = hint.nom
        return F(e.v, t)

    def e_str(self, e, env, hint):
        return S(e.v, False)

    def e_char(self, e, env, hint):
        return Ch(e.v)

    def e_bool(self, e, env, hint):
        return e.v

    def e_paren(self, e, env, hint):
        return self.eval(e.e, env, hint)

    def e_tuple(self, e, env, hint):
        if not e.elems:
            return UNIT
        hs = hint.elems if hint is not None and hint.k == "tuple" and len(hint.elems) == len(e.elems) else [None] * len(e.elems)
        return RTuple([copier(self.eval(x, env, h)) for x, h in zip(e.elems, hs)])

    def e_array(self, e, env, hint):
        h = hint.inner if hint is not None and hint.k in ("array", "slice") else None
        items = [copier(self.eval(x, env, h)) for x in e.elems]
        self.unifier_entiers(items, e, h)
        return RArray(items)

    def unifier_entiers(self, items, node, hint=None):
        if hint is not None and ("dyn" in ecrire_type(hint) or "impl" in ecrire_type(hint)):
            return
        ts = {x.t for x in items if isinstance(x, I) and x.t}
        if len(ts) > 1:
            raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % tuple(sorted(ts))[:2])
        if ts:
            t = ts.pop()
            for k, x in enumerate(items):
                if isinstance(x, I) and x.t is None:
                    items[k] = I(x.v, t)
        familles = {famille(x) for x in items}
        if len(familles) > 1:
            premier = famille(items[0])
            autre = next(x for x in items if famille(x) != premier)
            raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (nom_type(items[0]), nom_type(autre)))

    def e_arrayrep(self, e, env, hint):
        v = self.eval(e.e, env, hint.inner if hint is not None and hint.k == "array" else None)
        n = self.eval(e.n, env)
        n = deref(n)
        return RArray([copier(v) if est_copie(v) else cloner(v) for _ in range(n.v)])

    def e_block(self, e, env, hint):
        if getattr(e, "label", None):
            try:
                return self.bloc(e, env, hint)
            except Break as b:
                if b.label == e.label:
                    return b.v if b.v is not None else UNIT
                raise
        return self.bloc(e, env, hint)

    def e_unsafe(self, e, env, hint):
        return self.bloc(e, env, hint)

    def e_path(self, e, env, hint):
        segs = e.segs
        if len(segs) == 1:
            c = env.chercher(segs[0])
            if c is not None:
                if c.v is None:
                    raise err("E0381", "used binding `%s` isn't initialized" % segs[0], e, "`%s` used here but it isn't initialized" % segs[0])
                return c.v
        return self.chemin_valeur(segs, env, e, hint)

    def chemin_valeur(self, segs, env, node, hint=None):
        nom = segs[-1]
        if len(segs) == 1:
            c = env.chercher(nom) if env is not None else None
            if c is not None:
                return c.v
            if nom in self.consts:
                return self.valeur_const(nom)
            if nom in self.fns:
                return RFn(self.fns[nom])
            if nom == "None":
                return REnum(self.OPTION, "None")
            if nom in ("Some", "Ok", "Err"):
                d = self.OPTION if nom == "Some" else self.RESULT
                return RNatif(nom, lambda args, n, d=d, nom=nom: REnum(d, nom, [copier(args[0])]))
            if nom in ("Less", "Equal", "Greater") and getattr(self, "imports_variantes", {}).get(nom) == "Ordering":
                return REnum(self.ORDERING, nom)
            imp = getattr(self, "imports_variantes", {}).get(nom)
            if imp is not None:
                return self.chemin_valeur([imp, nom], env, node, hint)
            if nom in self.types and self.types[nom].genre == "struct" and self.types[nom].tuple is not None:
                d = self.types[nom]
                return RNatif(nom, lambda args, n, d=d: RStruct(d, {str(i): copier(a) for i, a in enumerate(args)}))
            if nom in self.types and self.types[nom].genre == "struct" and self.types[nom].champs is None:
                return RStruct(self.types[nom], {})
            natif = self.natif_global(nom, node)
            if natif is not None:
                return natif
            raise err("E0425", "cannot find value `%s` in this scope" % nom, node, "not found in this scope")
        t = segs[-2]
        if t == "Self" and self.fn_courante:
            t = getattr(self.fn_courante[-1], "impl_type", t)
        if t in self.alias and self.alias[t].k == "path":
            t = self.alias[t].nom
        if segs[:2] == ["std", "process"] or t == "process":
            if nom == "exit":
                def sortir(args, n):
                    raise Sortie(deref(args[0]).v)
                return RNatif("exit", sortir)
        d = self.types.get(t)
        if d is not None:
            if d.genre == "enum" and any(v[0] == nom for v in d.variantes):
                var = next(v for v in d.variantes if v[0] == nom)
                if var[1] == "unit":
                    return REnum(d, nom)
                if var[1] == "tuple":
                    return RNatif(nom, lambda args, n, d=d, nom=nom: REnum(d, nom, [copier(a) for a in args]))
                return RNatif(nom, lambda args, n: None)
            f = d.methodes.get(nom)
            if f is not None:
                if f.k == "const":
                    return self.eval(f.e, Env(), f.ty)
                return RFn(f, lie=None)
            for tr, fs in d.traits.items():
                if nom in fs:
                    return RFn(fs[nom])
            for tr, fs in d.traits.items():
                tdef = self.traits.get(tr)
                if tdef is not None:
                    for tf in tdef.fns:
                        if tf.nom == nom and tf.corps is not None:
                            tf.impl_type = d.nom
                            return RFn(tf)
            if d.genre in ("struct", "enum"):
                if nom == "default" and "Default" in d.derive:
                    return RNatif("default", lambda args, n, d=d: self.defaut_struct(d, n))
                raise err("E0599", "no function or associated item named `%s` found for %s `%s` in the current scope" % (nom, d.genre, t), node,
                          "function or associated item not found in `%s`" % t)
        if t in self.traits:
            tr = self.traits[t]
            for tf in tr.fns:
                if tf.nom == nom:
                    return RNatif(nom, lambda args, n, nom=nom: self.appel_methode(args[0], nom, args[1:], n, None))
        v = self.natif_chemin(segs, node, hint)
        if v is not None:
            return v
        if t in self.fns or any(k.startswith(t + "::") for k in self.fns):
            f = self.fns.get(t + "::" + nom)
            if f is not None:
                return RFn(f)
        if len(segs) >= 2 and segs[0] in ("crate", "self", "super"):
            return self.chemin_valeur(segs[1:], env, node, hint)
        if t in self.fns or any(it_mod == t for it_mod in [getattr(f, "module", None) for f in self.fns.values()]):
            f = self.fns.get(t + "::" + nom)
            if f is not None:
                return RFn(f)
            raise err("E0425", "cannot find function `%s` in module `%s`" % (nom, t), node, "not found in `%s`" % t)
        raise err("E0433", "failed to resolve: use of undeclared type `%s`" % t, node, "use of undeclared type `%s`" % t)

    def valeur_const(self, nom):
        c = self.consts[nom]
        if not hasattr(c, "valeur"):
            c.valeur = self.verifier_type(self.eval(c.e, Env(), c.ty), c.ty, c.e, None)
        return copier(c.valeur)

    def defaut_struct(self, d, node):
        champs = {}
        for c, ty in d.champs or []:
            champs[c] = self.defaut_type(ty, node)
        return RStruct(d, champs)

    def defaut_type(self, ty, node):
        if ty.k == "path":
            if ty.nom in BORNES:
                return I(0, ty.nom)
            if ty.nom in FLOTTANTS:
                return F(0.0, ty.nom)
            if ty.nom == "bool":
                return False
            if ty.nom == "String":
                return S("", True)
            if ty.nom == "Vec":
                return RVec([])
            if ty.nom == "Option":
                return REnum(self.OPTION, "None")
            if ty.nom in ("HashMap", "BTreeMap"):
                return RMap(ty.nom == "BTreeMap")
            d = self.types.get(ty.nom)
            if d is not None and ("Default" in d.derive or "Default*" in d.derive):
                if "Default*" in d.derive:
                    return self.appeler_fn(d.traits["Default"]["default"], [], node)
                return self.defaut_struct(d, node)
        if ty.k == "tuple":
            return RTuple([self.defaut_type(t, node) for t in ty.elems]) if ty.elems else UNIT
        if ty.k == "ref" and ty.inner.k == "path" and ty.inner.nom == "str":
            return S("", False)
        raise err("E0277", "the trait bound `%s: Default` is not satisfied" % ecrire_type(ty), node)

    def e_structlit(self, e, env, hint):
        segs = e.chemin.segs
        nom = segs[-1]
        if nom == "Self" and self.fn_courante:
            nom = getattr(self.fn_courante[-1], "impl_type", nom)
        if len(segs) >= 2:
            d = self.types.get(segs[-2] if segs[-2] != "Self" else getattr(self.fn_courante[-1], "impl_type", ""))
            if d is not None and d.genre == "enum":
                var = next((v for v in d.variantes if v[0] == nom), None)
                if var is None or var[1] != "struct":
                    raise err("E0599", "no variant named `%s` found for enum `%s`" % (nom, d.nom), e)
                data = {}
                for c, x, tok in e.champs:
                    data[c] = copier(self.eval(x, env))
                for c, ty in var[2]:
                    if c not in data:
                        raise err("E0063", "missing field `%s` in initializer of `%s::%s`" % (c, d.nom, nom), e.chemin, "missing `%s`" % c)
                return REnum(d, nom, data)
        d = self.types.get(nom)
        if d is None or d.genre != "struct":
            raise err("E0422", "cannot find struct, variant or union type `%s` in this scope" % nom, e.chemin, "not found in this scope")
        champs = {}
        types = dict(d.champs or [])
        for c, x, tok in e.champs:
            if c not in types:
                raise err("E0560", "struct `%s` has no field named `%s`" % (nom, c), tok, "`%s` does not have this field" % nom)
            if c in champs:
                raise err("E0062", "field `%s` specified more than once" % c, tok, "used more than once")
            v = self.eval(x, env, types[c])
            champs[c] = copier(self.verifier_type(v, types[c], x, None))
        if e.base is not None:
            base = deref(self.eval(e.base, env))
            for c, _ in d.champs:
                if c not in champs:
                    champs[c] = copier(base.champs[c])
        manque = [c for c, _ in d.champs if c not in champs]
        if manque:
            if len(manque) == 1:
                raise err("E0063", "missing field `%s` in initializer of `%s`" % (manque[0], nom), e.chemin, "missing `%s`" % manque[0])
            raise err("E0063", "missing fields %s in initializer of `%s`" % (" and ".join("`%s`" % m for m in manque[:2]) if len(manque) == 2 else ", ".join("`%s`" % m for m in manque), nom),
                      e.chemin, "missing %s" % ", ".join("`%s`" % m for m in manque))
        return RStruct(d, {c: champs[c] for c, _ in d.champs})

    def e_ref(self, e, env, hint):
        inner = e.e
        if inner.k == "index" and self.est_range(inner.idx):
            v = self.tranche(inner, env)
            return v
        place = self.place(inner, env, creer=True)
        return Ref(place, e.mut)

    def est_range(self, idx):
        return idx.k == "range"

    def place(self, e, env, creer=False):
        """Lieu mémoire désigné par une expression (variable, champ, indice, déréférencement)."""
        k = e.k
        if k == "path" and len(e.segs) == 1:
            c = env.chercher(e.segs[0])
            if c is not None:
                return c
        if k == "paren":
            return self.place(e.e, env, creer)
        if k == "field":
            base = self.valeur_lieu(e.e, env)
            return self.champ_place(base, e.nom, e)
        if k == "index":
            base = self.valeur_lieu(e.e, env)
            return self.index_place(base, e.idx, env, e)
        if k == "unary" and e.op == "*":
            r = self.eval(e.e, env)
            if isinstance(r, Ref):
                return r.place
            if isinstance(r, RBox):
                return r
            if isinstance(r, (I, F, bool, Ch)):
                raise err("E0614", "type `%s` cannot be dereferenced" % nom_type(r), e)
            return Cell(r)
        v = self.eval(e, env)
        return Cell(v)

    def valeur_lieu(self, e, env):
        """Valeur sur laquelle on accède à un champ ou un indice, sans copie (déréférencement automatique)."""
        if e.k == "path" and len(e.segs) == 1:
            c = env.chercher(e.segs[0])
            if c is not None:
                return deref(c.v)
        if e.k in ("field", "index") or e.k == "unary" and e.op == "*" or e.k == "paren":
            return deref(self.place(e, env).get())
        return deref(self.eval(e, env))

    def champ_place(self, base, nom, node):
        base = deref(base)
        if isinstance(base, RStruct):
            if nom not in base.champs:
                if base.defn.tuple is not None and nom.isdigit():
                    raise err("E0609", "no field `%s` on type `%s`" % (nom, base.defn.nom), node, "unknown field")
                meth = nom in base.defn.methodes
                raise err("E0609" if not meth else "E0615", ("no field `%s` on type `%s`" % (nom, base.defn.nom)) if not meth else "attempted to take value of method `%s` on type `%s`" % (nom, base.defn.nom),
                          node, "unknown field" if not meth else "method, not a field", ["available fields are: %s" % ", ".join("`%s`" % c for c in base.champs)] if not meth else ["help: use parentheses to call the method: `%s()`" % nom])
            return PlaceChamp(base, nom)
        if isinstance(base, RTuple):
            if not nom.isdigit() or int(nom) >= len(base.items):
                raise err("E0609", "no field `%s` on type `%s`" % (nom, nom_type(base)), node, "unknown field")
            return PlaceChamp(base, nom)
        if isinstance(base, REnum) and isinstance(base.data, dict):
            return PlaceChamp(base, nom)
        raise err("E0610" if isinstance(base, (I, F, bool, Ch)) else "E0609", ("`%s` is a primitive type and therefore doesn't have fields" % nom_type(base)) if isinstance(base, (I, F, bool, Ch))
                  else "no field `%s` on type `%s`" % (nom, nom_type(base)), node, "unknown field")

    def index_place(self, base, idx_e, env, node):
        base = deref(base)
        i = deref(self.eval(idx_e, env))
        if isinstance(base, RMap):
            hk = cle(i)
            if hk not in base.d:
                raise Panique("(Boucle) clé absente de la HashMap : préfère .get(&clé), qui renvoie une Option", node.line, node.col)
            return PlaceMap(base, hk)
        if isinstance(base, S):
            raise err("E0277", "the type `str` cannot be indexed by `%s`" % nom_type(i), node, "string indices are ranges of `usize`",
                      ["help: the trait `SliceIndex<str>` is not implemented for `%s`" % nom_type(i), "note: you can use `.chars().nth()` or `.bytes().nth()`"])
        if not isinstance(base, (RVec, RArray, RSlice)):
            raise err("E0608", "cannot index into a value of type `%s`" % nom_type(base), node)
        if not isinstance(i, I) or i.t not in (None, "usize"):
            raise err("E0277", "the type `[%s]` cannot be indexed by `%s`" % (nom_type(base.items[0]) if base.items else "_", nom_type(i)), idx_e,
                      "slice indices are of type `usize` or ranges of `usize`", ["help: convert the index with `as usize`"])
        n = len(base.items)
        if i.v < 0 or i.v >= n:
            raise Panique("index out of bounds: the len is %d but the index is %d" % (n, i.v), node.line, node.col)
        return PlaceIndex(base, i.v)

    def tranche(self, e, env):
        base = self.valeur_lieu(e.e, env)
        r = e.idx
        a = deref(self.eval(r.a, env)).v if r.a is not None else 0
        if isinstance(base, S):
            octets = base.s.encode()
            b = deref(self.eval(r.b, env)).v + (1 if r.incl else 0) if r.b is not None else len(octets)
            if a > b:
                raise Panique("begin <= end (%d <= %d) when slicing `%s`" % (a, b, base.s), e.line, e.col)
            if b > len(octets):
                raise Panique("byte index %d is out of bounds of `%s`" % (b, base.s), e.line, e.col)
            for x in (a, b):
                if x < len(octets) and (octets[x] & 0xC0) == 0x80:
                    d = x
                    while (octets[d] & 0xC0) == 0x80:
                        d -= 1
                    f = x
                    while f < len(octets) and (octets[f] & 0xC0) == 0x80:
                        f += 1
                    raise Panique("byte index %d is not a char boundary; it is inside '%s' (bytes %d..%d) of `%s`" % (x, octets[d:f].decode(), d, f, base.s), e.line, e.col)
            return S(octets[a:b].decode(), False)
        if isinstance(base, RSlice):
            b = deref(self.eval(r.b, env)).v + (1 if r.incl else 0) if r.b is not None else base.b - base.a
            n = base.b - base.a
            if b > n:
                raise Panique("range end index %d out of range for slice of length %d" % (b, n), e.line, e.col)
            return RSlice(base.base, base.a + a, base.a + b)
        n = len(base.items)
        b = deref(self.eval(r.b, env)).v + (1 if r.incl else 0) if r.b is not None else n
        if a > b:
            raise Panique("slice index starts at %d but ends at %d" % (a, b), e.line, e.col)
        if b > n:
            raise Panique("range end index %d out of range for slice of length %d" % (b, n), e.line, e.col)
        return RSlice(base, a, b)

    def e_field(self, e, env, hint):
        return self.champ_place(self.valeur_lieu(e.e, env), e.nom, e).get()

    def e_index(self, e, env, hint):
        if e.idx.k == "range":
            raise err("E0277", "the size for values of type `[%s]` cannot be known at compilation time" % "_", e, "doesn't have a size known at compile-time",
                      ["help: consider borrowing here: `&…[..]`"])
        return self.index_place(self.valeur_lieu(e.e, env), e.idx, env, e).get()

    def e_unary(self, e, env, hint):
        if e.op == "*":
            v = self.eval(e.e, env)
            if isinstance(v, Ref):
                return v.place.get()
            if isinstance(v, RBox):
                return v
            if isinstance(v, (I, F, bool, Ch, S)) and not (isinstance(v, S) and not v.owned):
                raise err("E0614", "type `%s` cannot be dereferenced" % nom_type(v), e)
            return v
        v = deref(self.eval(e.e, env, hint))
        if e.op == "-":
            if isinstance(v, I):
                if v.t and v.t.startswith("u"):
                    raise err("E0600", "cannot apply unary operator `-` to type `%s`" % v.t, e, "cannot apply unary operator `-`",
                              ["note: unsigned values cannot be negated"])
                r = I(-v.v, v.t)
                lo, hi = BORNES[v.t or "i32"]
                if r.v > hi:
                    raise Panique("attempt to negate with overflow", e.line, e.col)
                return r
            if isinstance(v, F):
                return F(-v.v, v.t)
            raise err("E0600", "cannot apply unary operator `-` to type `%s`" % nom_type(v), e)
        if e.op == "!":
            if isinstance(v, bool):
                return not v
            if isinstance(v, I):
                t = v.t or "i32"
                lo, hi = BORNES[t]
                if lo == 0:
                    return I(hi - v.v, t)
                return I(~v.v, v.t)
            raise err("E0600", "cannot apply unary operator `!` to type `%s`" % nom_type(v), e)

    def e_cast(self, e, env, hint):
        v = deref(self.eval(e.e, env))
        ty = e.ty
        cible = ty.nom if ty.k == "path" else None
        if cible in BORNES:
            lo, hi = BORNES[cible]
            if isinstance(v, I):
                x = v.v
                largeur = int(cible[1:]) if cible[1:].isdigit() else 64
                x &= (1 << largeur) - 1
                if lo < 0 and x > hi:
                    x -= 1 << largeur
                return I(x, cible)
            if isinstance(v, F):
                if math.isnan(v.v):
                    return I(0, cible)
                x = math.trunc(v.v) if math.isfinite(v.v) else (hi if v.v > 0 else lo)
                return I(max(lo, min(hi, x)), cible)
            if isinstance(v, bool):
                return I(int(v), cible)
            if isinstance(v, Ch):
                if cible == "u8" and ord(v) > 255:
                    return I(ord(v) & 0xFF, cible)
                return I(ord(v), cible)
            if isinstance(v, REnum) and v.data is None:
                return I([x[0] for x in v.defn.variantes].index(v.var), cible)
        if cible in FLOTTANTS:
            if isinstance(v, (I, F)):
                return F(float(v.v), cible)
        if cible == "char":
            if isinstance(v, I) and v.t == "u8":
                return Ch(chr(v.v))
            if isinstance(v, I):
                raise err("E0604", "only `u8` can be cast as `char`, not `%s`" % (v.t or "i32"), e, "invalid cast", ["help: try `char::from_u32` instead"])
        if cible == "bool":
            raise err("E0054", "cannot cast `%s` as `bool`" % nom_type(v), e, "", ["help: compare with zero instead: `x != 0`"])
        raise err("E0605", "non-primitive cast: `%s` as `%s`" % (nom_type(v), ecrire_type(ty)), e, "an `as` expression can only be used to convert between primitive types or to coerce to a specific trait object")

    def e_bin(self, e, env, hint):
        op = e.op
        if op == "&&":
            a = deref(self.eval(e.a, env))
            if not isinstance(a, bool):
                raise err("E0308", "mismatched types", e.a, "expected `bool`, found `%s`" % nom_type(a))
            if not a:
                return False
            b = deref(self.eval(e.b, env))
            if not isinstance(b, bool):
                raise err("E0308", "mismatched types", e.b, "expected `bool`, found `%s`" % nom_type(b))
            return b
        if op == "||":
            a = deref(self.eval(e.a, env))
            if not isinstance(a, bool):
                raise err("E0308", "mismatched types", e.a, "expected `bool`, found `%s`" % nom_type(a))
            if a:
                return True
            b = deref(self.eval(e.b, env))
            if not isinstance(b, bool):
                raise err("E0308", "mismatched types", e.b, "expected `bool`, found `%s`" % nom_type(b))
            return b
        a = self.eval(e.a, env, hint if op in "+-*/%" else None)
        b = self.eval(e.b, env, (hint if op in "+-*/%" else None) if not isinstance(deref(a), I) or deref(a).t is None else Ty("path", nom=deref(a).t))
        return self.operation(op, a, b, e)

    def operation(self, op, a, b, e):
        if op in ("==", "!="):
            r = self.egal(a, b, e, strict=True)
            return r if op == "==" else not r
        if op in ("<", ">", "<=", ">="):
            c = self.comparer(a, b, e)
            if c is None:
                return False
            return {"<": c < 0, ">": c > 0, "<=": c <= 0, ">=": c >= 0}[op]
        ra, rb = isinstance(a, Ref), isinstance(b, Ref)
        x, y = deref(a), deref(b)
        if isinstance(x, (RStruct, REnum)):
            trait = {"+": "Add", "-": "Sub", "*": "Mul", "/": "Div", "%": "Rem"}.get(op)
            fs = x.defn.traits.get(trait) if trait else None
            if fs and trait.lower() in fs:
                return self.appeler_fn(fs[trait.lower()], [copier(b)], e, recepteur=copier(a))
        if isinstance(x, S) and op == "+":
            if ra or not x.owned:
                raise err("E0369", "cannot add `%s` to `%s`" % (nom_type(b), nom_type(a)), e, "`+` cannot be used to concatenate two `&str` strings" if not x.owned else "",
                          ["help: create an owned `String` from a string reference: `….to_owned()`"])
            if not (isinstance(y, S) and (rb or not y.owned)):
                if isinstance(y, S):
                    raise err("E0308", "mismatched types", e.b, "expected `&str`, found `String`", ["help: consider borrowing here: `&…`"])
                raise err("E0308", "mismatched types", e.b, "expected `&str`, found `%s`" % nom_type(b))
            x.s += y.s
            return x
        if isinstance(x, I) and isinstance(y, I):
            if op in ("<<", ">>"):
                t = x.t or "i32"
                lo, hi = BORNES[t]
                largeur = int(t[1:]) if t[1:].isdigit() else 64
                if y.v < 0 or y.v >= largeur:
                    raise Panique("attempt to shift %s with overflow" % ("left" if op == "<<" else "right"), e.line, e.col)
                if op == ">>":
                    return I(x.v >> y.v, x.t)
                r = (x.v << y.v) & ((1 << largeur) - 1)
                if lo < 0 and r > hi:
                    r -= 1 << largeur
                return I(r, x.t)
            if x.t and y.t and x.t != y.t:
                raise err("E0308", "mismatched types", e.b, "expected `%s`, found `%s`" % (x.t, y.t),
                          ["error[E0277]: cannot %s `%s` %s `%s`" % ({"+": "add", "-": "subtract", "*": "multiply", "/": "divide", "%": "calculate the remainder of"}.get(op, "combine"), y.t, {"+": "to", "-": "from", "*": "by", "/": "by", "%": "divided by"}.get(op, "and"), x.t)])
            t = x.t or y.t
            lo, hi = BORNES[t or "i32"]
            if op == "+":
                r = x.v + y.v
            elif op == "-":
                r = x.v - y.v
            elif op == "*":
                r = x.v * y.v
            elif op == "/":
                if y.v == 0:
                    raise Panique("attempt to divide by zero", e.line, e.col)
                q = abs(x.v) // abs(y.v)
                r = q if (x.v >= 0) == (y.v >= 0) else -q
            elif op == "%":
                if y.v == 0:
                    raise Panique("attempt to calculate the remainder with a divisor of zero", e.line, e.col)
                q = abs(x.v) // abs(y.v)
                q = q if (x.v >= 0) == (y.v >= 0) else -q
                r = x.v - y.v * q
            elif op == "&":
                r = x.v & y.v
            elif op == "|":
                r = x.v | y.v
            elif op == "^":
                r = x.v ^ y.v
            else:
                raise err("E0369", "binary operation `%s` cannot be applied to type `%s`" % (op, nom_type(x)), e)
            if not lo <= r <= hi:
                nom = {"+": "add", "-": "subtract", "*": "multiply", "/": "divide"}.get(op, "add")
                raise Panique("attempt to %s with overflow" % nom, e.line, e.col)
            return I(r, t)
        if isinstance(x, F) and isinstance(y, F):
            if x.t and y.t and x.t != y.t:
                raise err("E0308", "mismatched types", e.b, "expected `%s`, found `%s`" % (x.t, y.t))
            t = x.t or y.t
            if op == "+":
                r = x.v + y.v
            elif op == "-":
                r = x.v - y.v
            elif op == "*":
                r = x.v * y.v
            elif op == "/":
                r = x.v / y.v if y.v != 0 else (math.nan if x.v == 0 or math.isnan(x.v) else math.copysign(math.inf, x.v) * math.copysign(1, y.v))
            elif op == "%":
                r = math.fmod(x.v, y.v) if y.v != 0 else math.nan
            else:
                raise err("E0369", "no implementation for `%s %s %s`" % (nom_type(x), op, nom_type(y)), e)
            return F(r, t)
        if isinstance(x, bool) and isinstance(y, bool) and op in ("&", "|", "^"):
            return {"&": x and y, "|": x or y, "^": x != y}[op]
        noms = {"+": "add", "-": "subtract", "*": "multiply", "/": "divide", "%": "calculate the remainder of"}
        if isinstance(x, (I, F)) and isinstance(y, (I, F)):
            def lib(v):
                if isinstance(v, I) and v.t is None:
                    return "an integer"
                if isinstance(v, F) and v.t is None:
                    return "a float"
                return "`%s`" % nom_type(v)
            prep = {"+": "to", "-": "from", "*": "by", "/": "by", "%": "divided by"}.get(op, "and")
            raise err("E0277", "cannot %s %s %s %s" % (noms.get(op, "combine"), lib(y), prep, lib(x)), e,
                      "no implementation for `%s %s %s`" % (nom_type(x), op, nom_type(y)),
                      ["help: convert one side with `as`, for example `x as f64`"])
        raise err("E0369", "cannot %s `%s` %s `%s`" % (noms.get(op, "apply `%s` to" % op), nom_type(b), {"+": "to", "-": "from"}.get(op, "and"), nom_type(a)), e,
                  "", ["note: an implementation of `std::ops::%s` might be missing for `%s`" % ({"+": "Add", "-": "Sub", "*": "Mul", "/": "Div", "%": "Rem"}.get(op, "Op"), nom_type(a))])

    def egal(self, a, b, node, strict=False, motif=False):
        if strict and (isinstance(a, Ref) != isinstance(b, Ref)):
            x, y = deref(a), deref(b)
            if not (isinstance(x, S) and isinstance(y, S)):
                raise err("E0277", "can't compare `%s` with `%s`" % (nom_type(a), nom_type(b)), node, "no implementation for `%s == %s`" % (nom_type(a), nom_type(b)),
                          ["help: consider dereferencing here: `*…`"])
        x, y = deref(a), deref(b)
        if isinstance(x, I) and isinstance(y, I):
            if strict and x.t and y.t and x.t != y.t:
                raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (x.t, y.t))
            return x.v == y.v
        if isinstance(x, F) and isinstance(y, F):
            return x.v == y.v
        if isinstance(x, (I, F)) and isinstance(y, (I, F)):
            raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (nom_type(x), nom_type(y)))
        if isinstance(x, S) and isinstance(y, S):
            return x.s == y.s
        if isinstance(x, Ch) and isinstance(y, Ch):
            return str(x) == str(y)
        if isinstance(x, bool) and isinstance(y, bool):
            return x == y
        if isinstance(x, Unit) and isinstance(y, Unit):
            return True
        if isinstance(x, (RVec, RArray, RSlice, RTuple)) and isinstance(y, (RVec, RArray, RSlice, RTuple)):
            return len(x.items) == len(y.items) and all(self.egal(p, q, node) for p, q in zip(x.items, y.items))
        if isinstance(x, REnum) and isinstance(y, REnum):
            if x.defn is not y.defn:
                raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (nom_type(x), nom_type(y)))
            if not motif and not ({"PartialEq", "PartialEq*"} & x.defn.derive):
                raise err("E0369", "binary operation `==` cannot be applied to type `%s`" % x.defn.nom, node, "",
                          ["note: an implementation of `PartialEq` might be missing for `%s`" % x.defn.nom, "help: consider annotating `%s` with `#[derive(PartialEq)]`" % x.defn.nom])
            if "PartialEq*" in x.defn.derive and not motif:
                return deref(self.appeler_fn(x.defn.traits["PartialEq"]["eq"], [Ref(Cell(y))], node, recepteur=Ref(Cell(x)))) is True
            if x.var != y.var:
                return False
            if x.data is None:
                return True
            if isinstance(x.data, dict):
                return all(self.egal(x.data[k], y.data[k], node) for k in x.data)
            return all(self.egal(p, q, node) for p, q in zip(x.data, y.data))
        if isinstance(x, RStruct) and isinstance(y, RStruct):
            if x.defn is not y.defn:
                raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (x.defn.nom, y.defn.nom))
            if "PartialEq*" in x.defn.derive:
                return deref(self.appeler_fn(x.defn.traits["PartialEq"]["eq"], [Ref(Cell(y))], node, recepteur=Ref(Cell(x)))) is True
            if "PartialEq" not in x.defn.derive:
                raise err("E0369", "binary operation `==` cannot be applied to type `%s`" % x.defn.nom, node, "",
                          ["note: an implementation of `PartialEq` might be missing for `%s`" % x.defn.nom, "help: consider annotating `%s` with `#[derive(PartialEq)]`" % x.defn.nom])
            return all(self.egal(x.champs[k], y.champs[k], node) for k in x.champs)
        if isinstance(x, RMap) and isinstance(y, RMap):
            return x.d.keys() == y.d.keys() and all(self.egal(x.d[k][1], y.d[k][1], node) for k in x.d)
        if isinstance(x, RErr) and isinstance(y, RErr):
            return x.kind == y.kind
        raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (nom_type(a), nom_type(b)))

    def comparer(self, a, b, node):
        if isinstance(a, Ref) != isinstance(b, Ref) and not (isinstance(deref(a), S) and isinstance(deref(b), S)):
            raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (nom_type(a), nom_type(b)), ["help: consider dereferencing the borrow: `*…`"])
        x, y = deref(a), deref(b)
        if isinstance(x, I) and isinstance(y, I):
            if x.t and y.t and x.t != y.t:
                raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (x.t, y.t))
            return (x.v > y.v) - (x.v < y.v)
        if isinstance(x, F) and isinstance(y, F):
            if math.isnan(x.v) or math.isnan(y.v):
                return None
            return (x.v > y.v) - (x.v < y.v)
        if isinstance(x, (I, F)) and isinstance(y, (I, F)):
            raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (nom_type(x), nom_type(y)))
        if isinstance(x, S) and isinstance(y, S):
            p, q = x.s.encode(), y.s.encode()
            return (p > q) - (p < q)
        if isinstance(x, Ch) and isinstance(y, Ch):
            return (x > y) - (x < y)
        if isinstance(x, bool) and isinstance(y, bool):
            return (x > y) - (x < y)
        if isinstance(x, (RStruct, REnum)) and not ({"PartialOrd", "PartialOrd*", "Ord"} & x.defn.derive):
            raise err("E0369", "binary operation `<` cannot be applied to type `%s`" % x.defn.nom, node, "",
                      ["help: consider annotating `%s` with `#[derive(PartialEq, PartialOrd)]`" % x.defn.nom])
        p, q = cle_tri(x), cle_tri(y)
        return (p > q) - (p < q)

    def e_assign(self, e, env, hint):
        op = e.op
        if e.cible.k == "path" and e.cible.segs == ["_"]:
            self.eval(e.e, env)
            return UNIT
        if e.cible.k == "tuple" and op == "=":
            v = deref(self.eval(e.e, env))
            for c, x in zip(e.cible.elems, v.items):
                self.place(c, env).set(copier(x))
            return UNIT
        place = self.place(e.cible, env)
        ancien = place.get()
        h = None
        a = deref(ancien) if ancien is not None else None
        if isinstance(a, I) and a.t or isinstance(a, F) and a.t:
            h = Ty("path", nom=a.t)
        v = self.eval(e.e, env, h)
        if op == "=":
            if ancien is not None:
                v = self.compatible_affectation(ancien, v, e)
            place.set(copier(v))
            return UNIT
        cible = ancien
        if isinstance(cible, Ref) and e.cible.k != "unary":
            if isinstance(deref(cible), (I, F)):
                raise err("E0368", "binary assignment operation `%s` cannot be applied to type `%s`" % (op, nom_type(cible)), e.cible, "cannot use `%s` on type `%s`" % (op, nom_type(cible)),
                          ["help: `%s` can be used on `%s` if you dereference the left-hand side: `*%s`" % (op, nom_type(deref(cible)), "…")])
        if isinstance(deref(cible), S) and op == "+=":
            x = deref(cible)
            y = deref(v)
            if not isinstance(y, S):
                raise err("E0308", "mismatched types", e.e, "expected `&str`, found `%s`" % nom_type(v))
            if isinstance(v, S) and v.owned:
                raise err("E0308", "mismatched types", e.e, "expected `&str`, found `String`", ["help: consider borrowing here: `&…`"])
            x.s += y.s
            return UNIT
        r = self.operation(op[:-1], cible, v, e)
        place.set(r)
        return UNIT

    def compatible_affectation(self, ancien, v, node):
        a, b = deref(ancien), deref(v)
        if isinstance(ancien, Ref) != isinstance(v, Ref):
            raise err("E0308", "mismatched types", node.e if hasattr(node, "e") else node, "expected `%s`, found `%s`" % (nom_type(ancien), nom_type(v)))
        if famille(a) != famille(b) and famille(a) != "?" and famille(b) != "?":
            raise err("E0308", "mismatched types", node.e if hasattr(node, "e") else node, "expected `%s`, found `%s`" % (nom_type(ancien), nom_type(v)))
        if isinstance(a, I) and isinstance(b, I):
            if a.t and b.t and a.t != b.t:
                raise err("E0308", "mismatched types", node.e, "expected `%s`, found `%s`" % (a.t, b.t))
            if a.t and b.t is None:
                lo, hi = BORNES[a.t]
                if not lo <= b.v <= hi:
                    raise err(None, "literal out of range for `%s`" % a.t, node.e)
                return I(b.v, a.t)
        if isinstance(a, S) and isinstance(b, S) and a.owned != b.owned and not isinstance(ancien, Ref):
            raise err("E0308", "mismatched types", node.e, "expected `%s`, found `%s`" % (nom_type(a), nom_type(b)),
                      ["help: try using a conversion method: `.to_string()`"] if a.owned else [])
        return v

    def e_range(self, e, env, hint):
        a = deref(self.eval(e.a, env)) if e.a is not None else None
        b = deref(self.eval(e.b, env, Ty("path", nom=a.t) if isinstance(a, I) and a.t else None)) if e.b is not None else None
        if isinstance(a, I) and isinstance(b, I):
            if a.t and b.t and a.t != b.t:
                raise err("E0308", "mismatched types", e.b, "expected `%s`, found `%s`" % (a.t, b.t))
            t = a.t or b.t
            a, b = I(a.v, t), I(b.v, t)
        return RRange(a, b, e.incl)

    def e_if(self, e, env, hint):
        c = deref(self.eval(e.cond, env))
        if not isinstance(c, bool):
            raise err("E0308", "mismatched types", e.cond, "expected `bool`, found `%s`" % nom_type(c))
        if c:
            return self.bloc(e.oui, env, hint)
        if e.non is None:
            return UNIT
        return self.eval(e.non, env, hint)

    def e_iflet(self, e, env, hint):
        v = self.eval(e.e, env)
        sous = Env(env)
        if self.filtrer(e.pat, v, sous):
            return self.bloc(e.oui, sous, hint)
        if e.non is None:
            return UNIT
        return self.eval(e.non, env, hint)

    def e_match(self, e, env, hint):
        sh = None
        if hint is not None:
            for pat, _, corps, _ in e.bras:
                if pat.k == "p_tstruct" and pat.segs[-1] in ("Ok", "Some"):
                    sh = Ty("path", nom="Result", args=[hint])
        v = self.eval(e.e, env, sh)
        for pat, garde, corps, _ in e.bras:
            sous = Env(env)
            if self.filtrer(pat, v, sous):
                if garde is not None:
                    g = deref(self.eval(garde, sous))
                    if not g:
                        continue
                return self.eval(corps, sous, hint)
        raise Panique("(Boucle) aucun bras du match ne correspond", e.line, e.col)

    def e_loop(self, e, env, hint):
        while True:
            self.pas_suivant(e)
            try:
                self.bloc(e.corps, env)
            except Break as b:
                if b.label is None or b.label == e.label:
                    return b.v if b.v is not None else UNIT
                raise
            except Continue as c:
                if c.label is None or c.label == e.label:
                    continue
                raise

    def e_while(self, e, env, hint):
        while True:
            self.pas_suivant(e)
            c = deref(self.eval(e.cond, env))
            if not isinstance(c, bool):
                raise err("E0308", "mismatched types", e.cond, "expected `bool`, found `%s`" % nom_type(c))
            if not c:
                return UNIT
            try:
                self.bloc(e.corps, env)
            except Break as b:
                if b.label is None or b.label == e.label:
                    return UNIT
                raise
            except Continue as c:
                if c.label is None or c.label == e.label:
                    continue
                raise

    def e_whilelet(self, e, env, hint):
        while True:
            self.pas_suivant(e)
            v = self.eval(e.e, env)
            sous = Env(env)
            if not self.filtrer(e.pat, v, sous):
                return UNIT
            try:
                self.bloc(e.corps, sous)
            except Break as b:
                if b.label is None or b.label == e.label:
                    return UNIT
                raise
            except Continue as c:
                if c.label is None or c.label == e.label:
                    continue
                raise

    def e_for(self, e, env, hint):
        it = self.vers_iter(self.eval(e.it, env), e.it, pour_for=True, expr=e.it)
        for x in it.g:
            self.pas_suivant(e)
            sous = Env(env)
            self.lier(e.pat, x, sous)
            try:
                self.bloc(e.corps, sous)
            except Break as b:
                if b.label is None or b.label == e.label:
                    return UNIT
                raise
            except Continue as c:
                if c.label is None or c.label == e.label:
                    continue
                raise
        return UNIT

    def e_break(self, e, env, hint):
        raise Break(e.label, self.eval(e.e, env) if e.e is not None else None)

    def e_continue(self, e, env, hint):
        raise Continue(e.label)

    def e_return(self, e, env, hint):
        f = self.fn_courante[-1] if self.fn_courante else None
        raise Retour(self.eval(e.e, env, f.ret if f is not None else None) if e.e is not None else UNIT)

    def e_try(self, e, env, hint):
        v = deref(self.eval(e.e, env, Ty("path", nom="Result", args=[hint]) if hint is not None else None))
        if isinstance(v, REnum) and v.defn is self.OPTION:
            if v.var == "Some":
                return v.data[0]
            raise Retour(REnum(self.OPTION, "None"))
        if isinstance(v, REnum) and v.defn is self.RESULT:
            if v.var == "Ok":
                return v.data[0]
            erreur = v.data[0]
            f = self.fn_courante[-1] if self.fn_courante else None
            if f is not None and f.ret is not None and f.ret.k == "path" and f.ret.nom == "Result" and len(f.ret.args) > 1:
                cible = f.ret.args[1]
                if cible.k == "path" and cible.nom in self.impls_from:
                    src = nom_type(deref(erreur))
                    conv = self.impls_from[cible.nom]
                    fn = conv.get(src) or next((g for k2, g in conv.items() if k2.split("::")[-1] == src), None)
                    if fn is not None:
                        erreur = self.appeler_fn(fn, [erreur], e)
                    elif not (isinstance(deref(erreur), (RStruct, REnum)) and deref(erreur).defn.nom == cible.nom):
                        raise err("E0277", "`?` couldn't convert the error to `%s`" % cible.nom, e, "the trait `From<%s>` is not implemented for `%s`" % (src, cible.nom))
            if f is not None and f.ret is not None and f.ret.k == "path" and f.ret.nom == "Option":
                raise err("E0277", "the `?` operator can only be used on `Option`s in a function that returns `Option`", e)
            if f is None or f.ret is None:
                raise err("E0277", "the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)", e,
                          "cannot use the `?` operator in a function that returns `()`")
            raise Retour(REnum(self.RESULT, "Err", [erreur]))
        raise err("E0277", "the `?` operator can only be applied to values that implement `Try`", e, "the `?` operator cannot be applied to type `%s`" % nom_type(v))

    def e_closure(self, e, env, hint):
        return RClos(e.params, e.corps, env, e)

    def e_call(self, e, env, hint):
        f = e.f
        if f.k == "path":
            fv = self.e_path(f, env, hint)
        else:
            fv = self.eval(f, env)
        fv = deref(fv)
        if isinstance(fv, RFn):
            g = fv.f
            if g.recepteur is not None:
                args = [self.eval(a, env, None) for a in e.args]
                if not args:
                    raise err("E0061", "this method takes 1 argument but 0 arguments were supplied", e)
                return self.appeler_fn(g, [copier(a) for a in args[1:]], e, recepteur=args[0])
            hs = [ty for _, ty, _ in g.params] + [None] * len(e.args)
            args = [copier(self.eval(a, env, h)) for a, h in zip(e.args, hs)]
            return self.appeler_fn(g, args, e)
        args = [copier(self.eval(a, env)) for a in e.args]
        return self.appeler(fv, args, e)

    def e_method(self, e, env, hint):
        rh = None
        if hint is not None and e.nom in ("unwrap", "expect", "unwrap_or", "unwrap_or_else", "unwrap_or_default"):
            rh = Ty("path", nom="Result", args=[hint])
        recv = self.recepteur(e.e, env, rh)
        h = None
        if e.nom in ("push", "insert", "contains", "push_back", "push_front"):
            x = deref(recv)
            if isinstance(x, RVec) and x.items and isinstance(deref(x.items[0]), I) and deref(x.items[0]).t:
                h = Ty("path", nom=deref(x.items[0]).t)
        args = [copier(self.eval(a, env, h)) for a in e.args]
        return self.appel_methode(recv, e.nom, args, e, hint, turbo=e.turbo, env=env)

    def recepteur(self, e, env, hint=None):
        """Valeur du récepteur sans copie : une variable, un champ ou un indice restent modifiables en place."""
        if e.k == "path" and len(e.segs) == 1:
            c = env.chercher(e.segs[0])
            if c is not None:
                if c.v is None:
                    raise err("E0381", "used binding `%s` isn't initialized" % e.segs[0], e)
                return c.v
        if e.k in ("field", "index"):
            if e.k == "index" and e.idx.k == "range":
                return self.eval(e, env)
            return self.place(e, env).get()
        return self.eval(e, env, hint)

    def e_macro(self, e, env, hint):
        import minirust_lib
        return minirust_lib.macro(self, e, env, hint)

    def e_structlit_(self, e, env, hint):
        pass

    def e_nomme(self, e, env, hint):
        return self.eval(e.e, env, hint)

    # -------------------------------------------------- méthodes
    def appel_methode(self, recv, nom, args, node, hint, turbo=(), env=None):
        import minirust_lib
        x = deref(recv)
        if isinstance(x, (RStruct, REnum)) and x.defn.genre in ("struct", "enum"):
            f = self.methode_utilisateur(x.defn, nom)
            if f is not None:
                return self.appel_methode_util(f, recv, args, node)
        nom_t = type_de_base(x)
        if nom_t is not None and nom_t in self.types:
            f = self.methode_utilisateur(self.types[nom_t], nom)
            if f is not None:
                return self.appel_methode_util(f, recv, args, node)
        return minirust_lib.methode(self, recv, x, nom, args, node, hint, turbo)

    def methode_utilisateur(self, d, nom):
        f = d.methodes.get(nom)
        if f is not None and f.k == "fn":
            return f
        for tr, fs in d.traits.items():
            if nom in fs:
                return fs[nom]
        for tr in d.traits:
            tdef = self.traits.get(tr)
            if tdef is not None:
                for tf in tdef.fns:
                    if tf.nom == nom and tf.corps is not None:
                        tf.impl_type = d.nom
                        return tf
                for sup in tdef.supers:
                    pass
        return None

    def appel_methode_util(self, f, recv, args, node):
        if f.recepteur is None:
            raise err("E0599", "no method named `%s` found" % f.nom, node, "this is an associated function, not a method",
                      ["note: found the following associated functions; to be used as methods, functions must have a `self` parameter",
                       "help: use associated function syntax instead: `%s::%s(…)`" % (getattr(f, "impl_type", "Type"), f.nom)])
        genre = f.recepteur[0]
        if genre == "valeur":
            r = deref(recv) if isinstance(recv, Ref) else recv
            if isinstance(recv, Ref) and not est_copie(r):
                pass
            r = copier(r)
        elif isinstance(recv, Ref):
            r = recv if (genre == "ref" or recv.mut) else Ref(recv.place, True)
        else:
            r = Ref(Cell(recv), genre == "mut")
            r = Ref(_PlaceValeur(recv), genre == "mut")
        return self.appeler_fn(f, args, node, recepteur=r)

    # -------------------------------------------------- itérateurs
    def vers_iter(self, v, node, pour_for=False, expr=None):
        import minirust_lib
        return minirust_lib.vers_iter(self, v, node, pour_for)

    # -------------------------------------------------- formatage
    def formater_valeur(self, v, genre, node, alt=False, prec=None):
        import minirust_lib
        return minirust_lib.formater(self, v, genre, node, alt, prec)

    def natif_global(self, nom, node):
        import minirust_lib
        return minirust_lib.natif_global(self, nom, node)

    def natif_chemin(self, segs, node, hint):
        import minirust_lib
        return minirust_lib.natif_chemin(self, segs, node, hint)


class _PlaceValeur:
    """Lieu d'une valeur déjà obtenue (récepteur de méthode) : modifier en place l'objet modifie l'original."""
    __slots__ = ("v",)

    def __init__(self, v):
        self.v = v

    def get(self):
        return self.v

    def set(self, v):
        x = self.v
        if isinstance(x, I) or isinstance(x, F) or isinstance(x, bool):
            self.v = v
        elif hasattr(x, "__dict__") or hasattr(type(x), "__slots__"):
            nv = deref(v)
            for s in type(x).__slots__:
                setattr(x, s, getattr(nv, s))
        else:
            self.v = v


def type_de_base(x):
    if isinstance(x, I):
        return x.t or "i32"
    if isinstance(x, F):
        return x.t or "f64"
    if isinstance(x, S):
        return "String" if x.owned else "str"
    if isinstance(x, bool):
        return "bool"
    if isinstance(x, Ch):
        return "char"
    if isinstance(x, RVec):
        return "Vec"
    return None


def famille(v):
    v = deref(v)
    if isinstance(v, I):
        return "int"
    if isinstance(v, F):
        return "float"
    if isinstance(v, bool):
        return "bool"
    if isinstance(v, Ch):
        return "char"
    if isinstance(v, S):
        return "str"
    if isinstance(v, (RVec,)):
        return "vec"
    if isinstance(v, (RStruct, REnum)):
        return v.defn.nom
    return "?"


def noms_motif(p):
    if p.k == "p_bind":
        return [p.nom] + (noms_motif(p.sub) if p.sub is not None else [])
    out = []
    for attr in ("elems", "alts"):
        for q in getattr(p, attr, []) or []:
            out += noms_motif(q)
    for _, q in getattr(p, "champs", []) or []:
        out += noms_motif(q)
    if getattr(p, "p", None) is not None:
        out += noms_motif(p.p)
    return out


def est_copie(v):
    if isinstance(v, (I, F, bool, Ch, Unit)):
        return True
    if isinstance(v, S):
        return not v.owned
    if isinstance(v, Ref):
        return not v.mut
    if isinstance(v, (RTuple, RArray)):
        return all(est_copie(x) for x in v.items)
    if isinstance(v, RStruct):
        return "Copy" in v.defn.derive
    if isinstance(v, REnum):
        if "Copy" not in v.defn.derive:
            return False
        if v.data is None:
            return True
        return all(est_copie(x) for x in (v.data.values() if isinstance(v.data, dict) else v.data))
    return False


def copier(v):
    """Copie implicite des agrégats Copy (tableaux, tuples, structures #[derive(Copy)]) ; les autres valeurs sont déplacées."""
    if isinstance(v, (RTuple, RArray)) and est_copie(v):
        return type(v)([copier(x) for x in v.items])
    if isinstance(v, RStruct) and "Copy" in v.defn.derive:
        return RStruct(v.defn, {k: copier(x) for k, x in v.champs.items()})
    if isinstance(v, REnum) and "Copy" in v.defn.derive and v.data is not None and est_copie(v):
        return REnum(v.defn, v.var, {k: copier(x) for k, x in v.data.items()} if isinstance(v.data, dict) else [copier(x) for x in v.data])
    return v


def cloner(v):
    if isinstance(v, Ref):
        return v
    if isinstance(v, S):
        return S(v.s, True) if v.owned else v
    if isinstance(v, RVec):
        return RVec([cloner(x) for x in v.items])
    if isinstance(v, RArray):
        return RArray([cloner(x) for x in v.items])
    if isinstance(v, RTuple):
        return RTuple([cloner(x) for x in v.items])
    if isinstance(v, RStruct):
        return RStruct(v.defn, {k: cloner(x) for k, x in v.champs.items()})
    if isinstance(v, REnum):
        if v.data is None:
            return REnum(v.defn, v.var)
        return REnum(v.defn, v.var, {k: cloner(x) for k, x in v.data.items()} if isinstance(v.data, dict) else [cloner(x) for x in v.data])
    if isinstance(v, RMap):
        m = RMap(v.trie, v.ens)
        m.d = {k: (cloner(a), cloner(b)) for k, (a, b) in v.d.items()}
        return m
    if isinstance(v, RSlice):
        return v
    return v
