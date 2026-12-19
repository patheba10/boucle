"""minirust : bibliothèque standard simulée (macros, méthodes des types intégrés, itérateurs, formatage, fonctions
de std utilisées dans les leçons)."""
import math

from minirust import Panique, Sortie, Ty, ecrire_type, err
from minirust_vm import (
    BORNES,
    FLOTTANTS,
    UNIT,
    Cell,
    Ch,
    Env,
    F,
    I,
    PlaceIndex,
    PlaceMap,
    RArray,
    RClos,
    Ref,
    REnum,
    RErr,
    RFn,
    RFormatter,
    RIter,
    RMap,
    RNatif,
    RRange,
    RSlice,
    RStruct,
    RTuple,
    RVec,
    S,
    Unit,
    analyser_format,
    cle,
    cle_tri,
    cloner,
    copier,
    deref,
    echapper_debug,
    est_copie,
    float_debug,
    float_display,
    nom_type,
)

# ------------------------------------------------------------------ outils


def opt(prog, v):
    return REnum(prog.OPTION, "Some", [v]) if v is not None else REnum(prog.OPTION, "None")


def ok(prog, v):
    return REnum(prog.RESULT, "Ok", [v])


def ko(prog, v):
    return REnum(prog.RESULT, "Err", [v])


def usize(n):
    return I(n, "usize")


def chaine(v, node, attendu="&str"):
    x = deref(v)
    if isinstance(x, S):
        return x.s
    if isinstance(x, Ch):
        return str(x)
    raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (attendu, nom_type(v)))


def exiger_ref(v, node, attendu):
    if not isinstance(v, Ref) and not (isinstance(v, S) and not v.owned) and not isinstance(v, RSlice):
        raise err("E0308", "mismatched types", node, "expected `&%s`, found `%s`" % (attendu, nom_type(v)), ["help: consider borrowing here: `&…`"])


def entier(v, node, t=None):
    x = deref(v)
    if not isinstance(x, I):
        raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (t or "usize", nom_type(v)))
    if t and x.t and x.t != t:
        raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (t, x.t))
    return x.v


def args_n(args, n, nom, node):
    if len(args) != n:
        raise err("E0061", "this method takes %d argument%s but %d argument%s supplied" % (n, "" if n == 1 else "s", len(args), " was" if len(args) == 1 else "s were"), node,
                  "", ["note: method `%s`" % nom])


def appel(prog, f, args, node):
    return prog.appeler(f, args, node)


def verite(v, node):
    x = deref(v)
    if not isinstance(x, bool):
        raise err("E0308", "mismatched types", node, "expected `bool`, found `%s`" % nom_type(v))
    return x


def ordre(prog, c):
    return REnum(prog.ORDERING, "Less" if c < 0 else "Greater" if c > 0 else "Equal")


def de_ordre(v, node):
    x = deref(v)
    if not (isinstance(x, REnum) and x.defn.nom == "Ordering"):
        raise err("E0308", "mismatched types", node, "expected `Ordering`, found `%s`" % nom_type(v))
    return {"Less": -1, "Equal": 0, "Greater": 1}[x.var]


def hint_cible(hint, turbo):
    if turbo:
        return turbo[0]
    return hint

# ------------------------------------------------------------------ formatage


def formater(prog, v, genre, node, alt=False, prec=None):
    x = deref(v)
    if genre == "?":
        return debug(prog, x, node, alt, prec)
    if genre in ("x", "X", "b", "o"):
        if not isinstance(x, I):
            raise err("E0277", "the trait bound `%s: %s` is not satisfied" % (nom_type(x), {"x": "LowerHex", "X": "UpperHex", "b": "Binary", "o": "Octal"}[genre]), node)
        n = x.v
        if n < 0:
            t = x.t or "i32"
            largeur = int(t[1:]) if t[1:].isdigit() else 64
            n += 1 << largeur
        s = {"x": "%x", "X": "%X", "o": "%o"}.get(genre, None)
        s = (s % n) if s else bin(n)[2:]
        if alt:
            s = {"x": "0x", "X": "0x", "b": "0b", "o": "0o"}[genre] + s
        return s
    if genre in ("e", "E"):
        f = x.v if isinstance(x, (I, F)) else 0
        s = "%e" % f
        m, ex = s.split("e")
        m = m.rstrip("0").rstrip(".") if prec is None else ("%.*e" % (prec, f)).split("e")[0]
        r = m + "e" + str(int(ex))
        return r.upper() if genre == "E" else r
    return display(prog, x, node, prec)


def display(prog, x, node, prec=None):
    if isinstance(x, bool):
        return "true" if x else "false"
    if isinstance(x, I):
        return str(x.v)
    if isinstance(x, F):
        if prec is not None:
            if math.isnan(x.v):
                return "NaN"
            if math.isinf(x.v):
                return "inf" if x.v > 0 else "-inf"
            s = "%.*f" % (prec, x.v)
            return s
        return float_display(x.v, x.t)
    if isinstance(x, Ch):
        return str(x)
    if isinstance(x, S):
        return x.s if prec is None else x.s[:prec]
    if isinstance(x, RErr):
        return x.texte
    if isinstance(x, RIter) and getattr(x, "liste", None) is not None and all(isinstance(c, Ch) for c in x.liste):
        return "".join(x.liste)
    if isinstance(x, (RStruct, REnum)):
        d = x.defn
        f = d.traits.get("Display", {}).get("fmt")
        if f is not None:
            return appeler_fmt(prog, f, x, node)
    n = nom_type(x)
    raise err("E0277", "`%s` doesn't implement `std::fmt::Display`" % n, node, "`%s` cannot be formatted with the default formatter" % n,
              ["help: the trait `std::fmt::Display` is not implemented for `%s`" % n,
               "note: in format strings you may be able to use `{:?}` (or {:#?} for pretty-print) instead"])


def appeler_fmt(prog, f, x, node):
    fmt = RFormatter()
    r = prog.appeler_fn(f, [Ref(Cell(fmt), True)], node, recepteur=Ref(Cell(x)))
    r = deref(r)
    if isinstance(r, REnum) and r.var == "Err":
        raise Panique("a Display implementation returned an error unexpectedly: Error", node.line, node.col)
    return "".join(fmt.buf)


def debug(prog, x, node, alt=False, prec=None, ind=0):
    x = deref(x)
    p = "    "

    def liste(ouv, ferm, elems):
        if not elems:
            return ouv + ferm
        if alt:
            return ouv + "\n" + "".join(p * (ind + 1) + e + ",\n" for e in elems) + p * ind + ferm
        return ouv + ", ".join(elems) + ferm

    def sous(v):
        return debug(prog, v, node, alt, prec, ind + 1)
    if isinstance(x, bool):
        return "true" if x else "false"
    if isinstance(x, I):
        return str(x.v)
    if isinstance(x, F):
        if prec is not None:
            return "%.*f" % (prec, x.v)
        return float_debug(x.v, x.t)
    if isinstance(x, Ch):
        return "'" + echapper_debug(str(x), "'") + "'"
    if isinstance(x, S):
        return '"' + echapper_debug(x.s, '"') + '"'
    if isinstance(x, Unit):
        return "()"
    if isinstance(x, (RVec, RArray, RSlice)):
        return liste("[", "]", [sous(v) for v in x.items])
    if isinstance(x, RTuple):
        if len(x.items) == 1 and not alt:
            return "(" + sous(x.items[0]) + ",)"
        return liste("(", ")", [sous(v) for v in x.items])
    if isinstance(x, RMap):
        if x.ens:
            return liste("{", "}", [sous(k) for k, _ in x.entrees()])
        return liste("{", "}", [sous(k) + ": " + sous(v) for k, v in x.entrees()])
    if isinstance(x, RErr):
        return "%s { kind: %s }" % (x.nom, x.kind)
    if isinstance(x, (RStruct, REnum)):
        d = x.defn
        f = d.traits.get("Debug", {}).get("fmt")
        if f is not None:
            return appeler_fmt(prog, f, x, node)
        if "Debug" not in d.derive:
            raise err("E0277", "`%s` doesn't implement `Debug`" % d.nom, node, "`%s` cannot be formatted using `{:?}`" % d.nom,
                      ["help: the trait `Debug` is not implemented for `%s`" % d.nom,
                       "note: add `#[derive(Debug)]` to `%s` or manually `impl Debug for %s`" % (d.nom, d.nom)])
        if isinstance(x, RStruct):
            if d.tuple is not None:
                return liste(d.nom + "(", ")", [sous(v) for v in x.champs.values()])
            if d.champs is None:
                return d.nom
            if not x.champs:
                return d.nom
            if alt:
                return d.nom + " {\n" + "".join(p * (ind + 1) + k + ": " + sous(v) + ",\n" for k, v in x.champs.items()) + p * ind + "}"
            return d.nom + " { " + ", ".join(k + ": " + sous(v) for k, v in x.champs.items()) + " }"
        if x.data is None:
            return x.var
        if isinstance(x.data, dict):
            if alt:
                return x.var + " {\n" + "".join(p * (ind + 1) + k + ": " + sous(v) + ",\n" for k, v in x.data.items()) + p * ind + "}"
            return x.var + " { " + ", ".join(k + ": " + sous(v) for k, v in x.data.items()) + " }"
        return liste(x.var + "(", ")", [sous(v) for v in x.data])
    if isinstance(x, RRange):
        return (debug(prog, x.a, node) if x.a is not None else "") + ("..=" if x.incl else "..") + (debug(prog, x.b, node) if x.b is not None else "")
    if isinstance(x, (RClos, RFn, RNatif)):
        raise err("E0277", "`{closure}` doesn't implement `Debug`", node)
    if isinstance(x, RIter):
        return "Iter(" + liste("[", "]", [sous(v) for v in x.materialiser()]) + ")"
    return "?"


def aligner(s, sp, nombre):
    w = sp.largeur
    if w is None or len(s) >= w:
        return s
    if sp.zero and nombre and sp.align is None:
        signe = s[0] if s[:1] in "+-" else ""
        corps = s[len(signe):]
        prefixe = ""
        if corps.startswith(("0x", "0b", "0o")):
            prefixe, corps = corps[:2], corps[2:]
        return signe + prefixe + "0" * (w - len(s)) + corps
    align = sp.align or (">" if nombre else "<")
    manque = w - len(s)
    if align == "<":
        return s + sp.fill * manque
    if align == ">":
        return sp.fill * manque + s
    g = manque // 2
    return sp.fill * g + s + sp.fill * (manque - g)


def format_args(prog, node, args, env, debut=0):
    """Évalue les arguments d'une macro de formatage et produit le texte."""
    if len(args) <= debut:
        raise err(None, "requires at least a format string argument", node)
    f = args[debut]
    if f.k != "str":
        raise err(None, "format argument must be a string literal", f, "", ["help: you might be missing a string literal to format with: `\"{}\", `"])
    morceaux = analyser_format(f.v, f)
    positionnels = [a for a in args[debut + 1:] if a.k != "nomme"]
    nommes = {a.nom: a.e for a in args[debut + 1:] if a.k == "nomme"}
    utilises = set()
    valeurs = {}

    def valeur(cle_arg, n):
        if isinstance(cle_arg, int):
            if cle_arg >= len(positionnels):
                nb = sum(1 for m in morceaux if not isinstance(m, str) and isinstance(m.arg, int))
                raise err(None, "%d positional argument%s in format string, but %s" % (
                    nb, "" if nb == 1 else "s", "no arguments were given" if not positionnels else "there %s %d argument%s" % ("is" if len(positionnels) == 1 else "are", len(positionnels), "" if len(positionnels) == 1 else "s")), f)
            utilises.add(cle_arg)
            if cle_arg not in valeurs:
                valeurs[cle_arg] = prog.eval(positionnels[cle_arg], env)
            return valeurs[cle_arg]
        if cle_arg in nommes:
            utilises.add(cle_arg)
            if cle_arg not in valeurs:
                valeurs[cle_arg] = prog.eval(nommes[cle_arg], env)
            return valeurs[cle_arg]
        c = env.chercher(cle_arg)
        if c is None:
            if cle_arg in prog.consts:
                return prog.valeur_const(cle_arg)
            raise err("E0425", "cannot find value `%s` in this scope" % cle_arg, f, "not found in this scope")
        return c.v

    out = []
    for m in morceaux:
        if isinstance(m, str):
            out.append(m)
            continue
        if isinstance(m.largeur, tuple):
            w = valeur(int(m.largeur[0]) if m.largeur[0].isdigit() else m.largeur[0], f)
            m.largeur = deref(w).v
        prec = m.precision
        if isinstance(prec, tuple):
            if prec[0] == "*":
                prec = None
            else:
                prec = deref(valeur(int(prec[0]) if prec[0].isdigit() else prec[0], f)).v
        v = valeur(m.arg, f)
        genre = m.genre.rstrip("?") if m.genre in ("x?", "X?") else m.genre
        s = formater(prog, v, genre, positionnels[m.arg] if isinstance(m.arg, int) else f, m.alt, prec)
        x = deref(v)
        nombre = isinstance(x, (I, F)) and genre != "?" or genre in ("x", "X", "b", "o", "e", "E") or isinstance(x, (I, F)) and genre == "?"
        if m.signe and isinstance(x, (I, F)) and not s.startswith("-"):
            s = "+" + s
        out.append(aligner(s, m, nombre))
    for i, a in enumerate(positionnels):
        if i not in utilises:
            raise err(None, "argument never used" if len(positionnels) - len(utilises) == 1 else "multiple unused formatting arguments", a, "argument never used",
                      ["help: format specifiers use curly braces: `{}`"])
    for k, e in nommes.items():
        if k not in utilises:
            raise err(None, "named argument never used", e, "named argument never used")
    return "".join(out)

# ------------------------------------------------------------------ macros


def texte_expr(e):
    k = e.k
    if k == "path":
        return "::".join(e.segs)
    if k in ("int",):
        return str(e.v)
    if k == "float":
        return repr(e.v)
    if k == "bool":
        return "true" if e.v else "false"
    if k == "str":
        return '"%s"' % e.v
    if k == "char":
        return "'%s'" % e.v
    if k == "bin":
        return "%s %s %s" % (texte_expr(e.a), e.op, texte_expr(e.b))
    if k == "unary":
        return e.op + texte_expr(e.e)
    if k == "ref":
        return "&" + ("mut " if e.mut else "") + texte_expr(e.e)
    if k == "field":
        return texte_expr(e.e) + "." + e.nom
    if k == "method":
        return "%s.%s(%s)" % (texte_expr(e.e), e.nom, ", ".join(texte_expr(a) for a in e.args))
    if k == "call":
        return "%s(%s)" % (texte_expr(e.f), ", ".join(texte_expr(a) for a in e.args))
    if k == "index":
        return "%s[%s]" % (texte_expr(e.e), texte_expr(e.idx))
    if k == "paren":
        return "(%s)" % texte_expr(e.e)
    if k == "macro":
        return "%s!(%s)" % (e.nom, ", ".join(texte_expr(a) for a in e.args))
    return "…"


def macro(prog, e, env, hint):
    nom = e.nom
    if nom in ("println", "print", "eprintln", "eprint"):
        texte = format_args(prog, e, e.args, env) if e.args else ""
        if nom.endswith("ln"):
            texte += "\n"
        prog.sortie.append(texte)
        return UNIT
    if nom == "format":
        return S(format_args(prog, e, e.args, env), True)
    if nom in ("panic",):
        msg = format_args(prog, e, e.args, env) if e.args else "explicit panic"
        raise Panique(msg, e.line, e.col)
    if nom == "todo":
        raise Panique("not yet implemented" + (": " + format_args(prog, e, e.args, env) if e.args else ""), e.line, e.col)
    if nom == "unimplemented":
        raise Panique("not implemented" + (": " + format_args(prog, e, e.args, env) if e.args else ""), e.line, e.col)
    if nom == "unreachable":
        raise Panique("internal error: entered unreachable code" + (": " + format_args(prog, e, e.args, env) if e.args else ""), e.line, e.col)
    if nom in ("assert", "debug_assert"):
        if not e.args:
            raise err(None, "macro requires a boolean expression as an argument", e)
        c = verite(prog.eval(e.args[0], env), e.args[0])
        if not c:
            msg = format_args(prog, e, e.args, env, 1) if len(e.args) > 1 else "assertion failed: " + texte_expr(e.args[0])
            raise Panique(msg, e.line, e.col)
        return UNIT
    if nom in ("assert_eq", "assert_ne", "debug_assert_eq"):
        if len(e.args) < 2:
            raise err(None, "unexpected end of macro invocation", e)
        a = prog.eval(e.args[0], env)
        b = prog.eval(e.args[1], env, Ty("path", nom=deref(a).t) if isinstance(deref(a), I) and deref(a).t else None)
        egal = prog.egal(a, b, e, strict=True)
        if egal != (nom != "assert_ne"):
            op = "==" if nom != "assert_ne" else "!="
            extra = (": " + format_args(prog, e, e.args, env, 2)) if len(e.args) > 2 else ""
            raise Panique("assertion `left %s right` failed%s\n  left: %s\n right: %s" % (op, extra, debug(prog, a, e), debug(prog, b, e)), e.line, e.col)
        return UNIT
    if nom == "vec":
        if getattr(e, "rep", None):
            v, n = e.rep
            x = prog.eval(v, env, hint.args[0] if hint is not None and hint.k == "path" and hint.args else None)
            nb = deref(prog.eval(n, env))
            return RVec([copier(x) if est_copie(x) else cloner(x) for _ in range(nb.v)])
        h = hint.args[0] if hint is not None and hint.k == "path" and hint.nom == "Vec" and hint.args else None
        items = [copier(prog.eval(a, env, h)) for a in e.args]
        prog.unifier_entiers(items, e, h)
        return RVec(items)
    if nom in ("write", "writeln"):
        if not e.args:
            raise err(None, "unexpected end of macro invocation", e)
        cible = deref(prog.eval(e.args[0], env))
        texte = format_args(prog, e, e.args, env, 1) if len(e.args) > 1 else ""
        if nom == "writeln":
            texte += "\n"
        if isinstance(cible, RFormatter):
            cible.buf.append(texte)
        elif isinstance(cible, S):
            cible.s += texte
        else:
            raise err("E0599", "cannot write into `%s`" % nom_type(cible), e.args[0])
        return ok(prog, UNIT)
    if nom == "matches":
        v = prog.eval(e.args[0], env)
        sous = Env(env)
        if not prog.filtrer(e.pat, v, sous):
            return False
        return verite(prog.eval(e.garde, sous), e.garde) if e.garde is not None else True
    if nom == "dbg":
        v = prog.eval(e.args[0], env) if e.args else UNIT
        prog.sortie.append("[src/main.rs:%d:%d] %s = %s\n" % (e.line, e.col, texte_expr(e.args[0]) if e.args else "", debug(prog, v, e, True)))
        return v
    raise err(None, "cannot find macro `%s` in this scope" % nom, e)

# ------------------------------------------------------------------ itérateurs


def vers_iter(prog, v, node, pour_for=False):
    if isinstance(v, Ref):
        x = deref(v)
        if isinstance(x, (RVec, RArray, RSlice)):
            base = x
            if isinstance(x, RSlice):
                return RIter((Ref(PlaceIndex(x, i), v.mut) for i in range(x.b - x.a)))
            return RIter((Ref(PlaceIndex(base, i), v.mut) for i in range(len(base.items))))
        if isinstance(x, RMap):
            return iter_map(x, v.mut)
        if isinstance(x, RIter):
            return x
        if isinstance(x, RRange):
            return iter_range(x, node)
        return vers_iter(prog, x, node, pour_for)
    if isinstance(v, RIter):
        return v
    if isinstance(v, RRange):
        return iter_range(v, node)
    if isinstance(v, (RVec, RArray)):
        return RIter(iter(list(v.items)), list(v.items))
    if isinstance(v, RSlice):
        return RIter((Ref(PlaceIndex(v, i)) for i in range(v.b - v.a)))
    if isinstance(v, RMap):
        if v.ens:
            return RIter(iter([k for k, _ in v.entrees()]))
        return RIter(iter([RTuple([k, x]) for k, x in v.entrees()]))
    if isinstance(v, REnum) and v.defn is prog.OPTION:
        return RIter(iter(v.data or []))
    if isinstance(v, RStruct):
        f = prog.methode_utilisateur(v.defn, "next")
        if f is not None:
            cellule = Cell(v)

            def gen():
                while True:
                    r = deref(prog.appeler_fn(f, [], node, recepteur=Ref(cellule, True)))
                    if r.var == "None":
                        return
                    yield r.data[0]
            return RIter(gen())
    if isinstance(v, S):
        raise err("E0277", "`String` is not an iterator", node, "`String` is not an iterator", ["help: the trait `Iterator` is not implemented for `String`", "note: try calling `.chars()` or `.bytes()`"])
    raise err("E0277", "`%s` is not an iterator" % nom_type(v), node, "`%s` is not an iterator" % nom_type(v))


def iter_map(m, mut=False):
    def gen():
        for hk in list(m.d.keys()) if not m.trie else [cle_k for cle_k, _ in sorted(m.d.items(), key=lambda kv: cle_tri(kv[1][0]))]:
            if hk not in m.d:
                continue
            k, _ = m.d[hk]
            if m.ens:
                yield Ref(Cell(k))
            else:
                yield RTuple([Ref(Cell(k)), Ref(PlaceMap(m, hk), mut)])
    return RIter(gen())


def iter_range(r, node):
    a, b = r.a, r.b
    if isinstance(a, Ch) or isinstance(b, Ch):
        fin = ord(b) + (1 if r.incl else 0)
        return RIter((Ch(chr(c)) for c in range(ord(a), fin)))
    if a is None:
        raise err("E0277", "`RangeTo<{integer}>` is not an iterator", node)
    if not isinstance(a, I):
        raise err("E0277", "the trait bound `%s: Step` is not satisfied" % nom_type(a), node)
    t = a.t or (b.t if b is not None else None)
    if b is None:
        def infini():
            k = a.v
            while True:
                yield I(k, t)
                k += 1
        return RIter(infini())
    fin = b.v + (1 if r.incl else 0)
    return RIter((I(k, t) for k in range(a.v, fin)), None)


def adaptateur(prog, it, nom, args, node, hint, turbo):
    """Adaptateurs et consommateurs d'itérateurs."""
    g = it.g

    def f1(x):
        return appel(prog, args[0], [x], node)

    def par_ref(x):
        return Ref(Cell(x))
    if nom == "map":
        args_n(args, 1, nom, node)
        return RIter((f1(x) for x in g))
    if nom == "filter":
        args_n(args, 1, nom, node)
        return RIter((x for x in g if verite(f1(par_ref(x)), node)))
    if nom == "filter_map":
        def fm():
            for x in g:
                r = deref(f1(x))
                if r.var == "Some":
                    yield r.data[0]
        return RIter(fm())
    if nom == "flat_map":
        def fl():
            for x in g:
                yield from vers_iter(prog, f1(x), node).g
        return RIter(fl())
    if nom == "flatten":
        def fl2():
            for x in g:
                yield from vers_iter(prog, x, node).g
        return RIter(fl2())
    if nom == "enumerate":
        return RIter((RTuple([usize(i), x]) for i, x in enumerate(g)))
    if nom == "zip":
        autre = vers_iter(prog, args[0], node)
        return RIter((RTuple([a, b]) for a, b in zip(g, autre.g)))
    if nom == "chain":
        autre = vers_iter(prog, args[0], node)

        def ch():
            yield from g
            yield from autre.g
        return RIter(ch())
    if nom == "rev":
        return RIter(iter(list(reversed(it.materialiser()))))
    if nom == "skip":
        n = entier(args[0], node)
        return RIter((x for i, x in enumerate(g) if i >= n))
    if nom == "take":
        n = entier(args[0], node)

        def tk():
            if n == 0:
                return
            for i, x in enumerate(g):
                yield x
                if i + 1 >= n:
                    return
        return RIter(tk())
    if nom == "step_by":
        n = entier(args[0], node)
        if n == 0:
            raise Panique("assertion failed: step != 0", node.line, node.col)
        return RIter((x for i, x in enumerate(g) if i % n == 0))
    if nom == "take_while":
        def tw():
            for x in g:
                if not verite(f1(par_ref(x)), node):
                    return
                yield x
        return RIter(tw())
    if nom == "skip_while":
        def sw():
            passe = False
            for x in g:
                if not passe and verite(f1(par_ref(x)), node):
                    continue
                passe = True
                yield x
        return RIter(sw())
    if nom in ("cloned", "copied"):
        return RIter((cloner(deref(x)) if nom == "cloned" else copier(deref(x)) for x in g))
    if nom == "peekable":
        return it
    if nom == "inspect":
        def ins():
            for x in g:
                f1(par_ref(x))
                yield x
        return RIter(ins())
    # consommateurs
    if nom == "collect":
        return collecter(prog, list(g), hint_cible(hint, turbo), node)
    if nom in ("sum", "product"):
        cible = hint_cible(hint, turbo)
        items = [deref(x) for x in g]
        if cible is None or cible.k == "infer":
            raise err("E0283", "type annotations needed", node, "cannot infer type of the type parameter `S` declared on the method `%s`" % nom,
                      ["help: consider specifying the generic argument: `%s::<S>`" % nom, "help: or give the variable an explicit type: `let total: i32 = …`"])
        t = cible.nom if cible.k == "path" else None
        if t in FLOTTANTS:
            acc = 0.0 if nom == "sum" else 1.0
            for x in items:
                if not isinstance(x, F):
                    raise err("E0277", "a value of type `%s` cannot be made by %s an iterator over elements of type `%s`" % (t, "summing" if nom == "sum" else "multiplying", nom_type(x)), node)
                acc = acc + x.v if nom == "sum" else acc * x.v
            return F(acc, t)
        if t in BORNES:
            lo, hi = BORNES[t]
            acc = 0 if nom == "sum" else 1
            for x in items:
                if not isinstance(x, I) or x.t and x.t != t:
                    raise err("E0277", "a value of type `%s` cannot be made by %s an iterator over elements of type `%s`" % (t, "summing" if nom == "sum" else "multiplying", nom_type(x)), node)
                acc = acc + x.v if nom == "sum" else acc * x.v
                if not lo <= acc <= hi:
                    raise Panique("attempt to %s with overflow" % ("add" if nom == "sum" else "multiply"), node.line, node.col)
            return I(acc, t)
        raise err("E0277", "a value of type `%s` cannot be made by summing an iterator" % ecrire_type(cible), node)
    if nom == "count":
        return usize(sum(1 for _ in g))
    if nom == "last":
        x = None
        for x in g:
            pass
        return opt(prog, x)
    if nom == "nth":
        n = entier(args[0], node)
        for i, x in enumerate(g):
            if i == n:
                return opt(prog, x)
        return opt(prog, None)
    if nom == "next":
        try:
            return opt(prog, next(g))
        except StopIteration:
            return opt(prog, None)
    if nom in ("max", "min"):
        items = list(g)
        if not items:
            return opt(prog, None)
        if any(isinstance(deref(x), F) for x in items):
            raise err("E0277", "the trait bound `f64: Ord` is not satisfied", node, "the trait `Ord` is not implemented for `f64`",
                      ["help: use `.fold(f64::NEG_INFINITY, f64::max)` or `max_by(|a, b| a.total_cmp(b))`"])
        meilleur = items[0]
        for x in items[1:]:
            c = prog.comparer(x, meilleur, node)
            if nom == "max" and c >= 0 or nom == "min" and c < 0:
                meilleur = x
        return opt(prog, meilleur)
    if nom in ("max_by_key", "min_by_key"):
        items = list(g)
        if not items:
            return opt(prog, None)
        cles = [f1(par_ref(x)) for x in items]
        k = 0
        for i in range(1, len(items)):
            c = prog.comparer(cles[i], cles[k], node)
            if nom == "max_by_key" and c >= 0 or nom == "min_by_key" and c < 0:
                k = i
        return opt(prog, items[k])
    if nom in ("max_by", "min_by"):
        items = list(g)
        if not items:
            return opt(prog, None)
        k = 0
        for i in range(1, len(items)):
            c = de_ordre(appel(prog, args[0], [par_ref(items[i]), par_ref(items[k])], node), node)
            if nom == "max_by" and c >= 0 or nom == "min_by" and c < 0:
                k = i
        return opt(prog, items[k])
    if nom == "fold":
        acc = args[0]
        for x in g:
            acc = appel(prog, args[1], [acc, x], node)
        return acc
    if nom == "reduce":
        items = list(g)
        if not items:
            return opt(prog, None)
        acc = items[0]
        for x in items[1:]:
            acc = appel(prog, args[0], [acc, x], node)
        return opt(prog, acc)
    if nom == "any":
        return any(verite(f1(x), node) for x in g)
    if nom == "all":
        return all(verite(f1(x), node) for x in g)
    if nom == "find":
        for x in g:
            if verite(f1(par_ref(x)), node):
                return opt(prog, x)
        return opt(prog, None)
    if nom == "find_map":
        for x in g:
            r = deref(f1(x))
            if r.var == "Some":
                return r
        return opt(prog, None)
    if nom == "position":
        for i, x in enumerate(g):
            if verite(f1(x), node):
                return opt(prog, usize(i))
        return opt(prog, None)
    if nom == "for_each":
        for x in g:
            f1(x)
        return UNIT
    if nom == "len":
        return usize(len(it.materialiser()))
    if nom == "into_iter" or nom == "iter" or nom == "by_ref":
        return it
    raise err("E0599", "no method named `%s` found for struct `Iter` in the current scope" % nom, node, "method not found")


def collecter(prog, items, cible, node):
    if cible is None or cible.k == "infer":
        raise err("E0282", "type annotations needed", node, "cannot infer type",
                  ["help: consider specifying the generic argument: `collect::<Vec<_>>()`", "help: or give the variable a type: `let v: Vec<_> = …`"])
    nom = cible.nom if cible.k == "path" else None
    if nom in ("Vec", "VecDeque") or cible.k == "slice":
        sous = cible.args[0] if cible.args else None
        if sous is not None and sous.k == "path" and sous.nom in BORNES:
            items = [I(deref(x).v, sous.nom) if isinstance(x, I) and x.t is None else x for x in items]
        return RVec(items)
    if nom == "String":
        out = []
        for x in items:
            y = deref(x)
            if isinstance(y, (Ch, S)):
                out.append(str(y) if isinstance(y, Ch) else y.s)
            else:
                raise err("E0277", "a value of type `String` cannot be built from an iterator over elements of type `%s`" % nom_type(x), node)
        return S("".join(out), True)
    if nom in ("HashMap", "BTreeMap"):
        m = RMap(nom == "BTreeMap")
        for x in items:
            k, v = deref(x).items
            m.d[cle(k)] = (k, v)
        return m
    if nom in ("HashSet", "BTreeSet"):
        m = RMap(nom == "BTreeSet", ens=True)
        for x in items:
            m.d[cle(x)] = (x, UNIT)
        return m
    if nom in ("Result", "Option"):
        out = []
        for x in items:
            y = deref(x)
            if y.var in ("Err", "None"):
                return y
            out.append(y.data[0])
        inner = collecter(prog, out, cible.args[0] if cible.args else None, node)
        return ok(prog, inner) if nom == "Result" else opt(prog, inner)
    raise err("E0277", "a value of type `%s` cannot be built from an iterator" % ecrire_type(cible), node)

# ------------------------------------------------------------------ méthodes des types intégrés


def methode(prog, recv, x, nom, args, node, hint, turbo):
    if nom == "clone":
        if isinstance(x, (RStruct, REnum)) and x.defn.genre in ("struct", "enum") and not ({"Clone", "Clone*", "Copy"} & x.defn.derive):
            raise err("E0599", "no method named `clone` found for %s `%s` in the current scope" % (x.defn.genre, x.defn.nom), node, "method not found in `%s`" % x.defn.nom,
                      ["help: consider annotating `%s` with `#[derive(Clone)]`" % x.defn.nom])
        if isinstance(x, (RStruct, REnum)) and "Clone*" in x.defn.derive:
            return prog.appeler_fn(x.defn.traits["Clone"]["clone"], [], node, recepteur=recv if isinstance(recv, Ref) else Ref(Cell(recv)))
        return cloner(x)
    if nom == "to_string":
        if isinstance(x, (I, F, bool, Ch, S, RErr)) or isinstance(x, (RStruct, REnum)) and "fmt" in x.defn.traits.get("Display", {}):
            return S(display(prog, x, node), True)
        raise err("E0599", "the method `to_string` exists for %s `%s`, but its trait bounds were not satisfied" % ("struct" if isinstance(x, RStruct) else "type", nom_type(x)), node,
                  "", ["note: the following trait bounds were not satisfied: `%s: std::fmt::Display`" % nom_type(x)])
    if nom in ("eq", "ne"):
        r = prog.egal(recv, args[0], node)
        return r if nom == "eq" else not r
    if nom in ("cmp", "partial_cmp", "total_cmp"):
        exiger_ref(args[0], node, nom_type(x))
        if nom == "cmp" and isinstance(x, F):
            raise err("E0599", "the method `cmp` exists for type `f64`, but its trait bounds were not satisfied", node, "", ["help: use `partial_cmp` or `total_cmp` for floats"])
        c = prog.comparer(Ref(Cell(x)), args[0], node)
        if nom == "partial_cmp":
            return opt(prog, ordre(prog, c) if c is not None else None)
        return ordre(prog, c if c is not None else 0)
    if isinstance(x, RIter):
        return adaptateur(prog, x, nom, args, node, hint, turbo)
    if isinstance(x, RRange):
        if nom == "contains":
            v = deref(args[0])
            c1 = x.a is None or prog.comparer(v, x.a, node) >= 0
            c2 = x.b is None or (prog.comparer(v, x.b, node) <= 0 if x.incl else prog.comparer(v, x.b, node) < 0)
            return c1 and c2
        if nom == "len":
            return usize(max(0, x.b.v - x.a.v + (1 if x.incl else 0)))
        if nom == "is_empty":
            return not (x.b.v - x.a.v + (1 if x.incl else 0) > 0)
        if nom == "rev":
            t = x.a.t or x.b.t
            fin = x.b.v + (1 if x.incl else 0)
            return RIter((I(k, t) for k in range(fin - 1, x.a.v - 1, -1)))
        return adaptateur(prog, iter_range(x, node), nom, args, node, hint, turbo)
    if isinstance(x, I):
        return methode_entier(prog, x, nom, args, node, hint)
    if isinstance(x, F):
        return methode_flottant(prog, x, nom, args, node)
    if isinstance(x, Ch):
        return methode_char(prog, x, nom, args, node)
    if isinstance(x, bool):
        if nom == "then":
            return opt(prog, appel(prog, args[0], [], node) if x else None)
        if nom == "then_some":
            return opt(prog, args[0] if x else None)
    if isinstance(x, S):
        return methode_chaine(prog, recv, x, nom, args, node, hint, turbo)
    if isinstance(x, (RVec, RArray, RSlice)):
        return methode_vec(prog, recv, x, nom, args, node, hint, turbo)
    if isinstance(x, RMap):
        return methode_map(prog, recv, x, nom, args, node, hint)
    if isinstance(x, REnum) and x.defn is prog.OPTION:
        return methode_option(prog, recv, x, nom, args, node, hint)
    if isinstance(x, REnum) and x.defn is prog.RESULT:
        return methode_result(prog, recv, x, nom, args, node, hint)
    if isinstance(x, REnum) and x.defn is prog.ORDERING:
        c = de_ordre(x, node)
        if nom == "reverse":
            return ordre(prog, -c)
        if nom in ("then", "then_with"):
            if c != 0:
                return x
            return deref(args[0]) if nom == "then" else deref(appel(prog, args[0], [], node))
        if nom in ("is_lt", "is_le", "is_gt", "is_ge", "is_eq", "is_ne"):
            return {"is_lt": c < 0, "is_le": c <= 0, "is_gt": c > 0, "is_ge": c >= 0, "is_eq": c == 0, "is_ne": c != 0}[nom]
    if isinstance(x, RTuple) and nom in ("0", "1"):
        pass
    if isinstance(x, RErr) and nom == "kind":
        return x
    if isinstance(x, RFormatter):
        if nom == "write_str":
            x.buf.append(chaine(args[0], node))
            return ok(prog, UNIT)
        if nom in ("debug_struct",):
            raise err(None, "Formatter::debug_struct n'est pas pris en charge par l'interpréteur de Boucle", node)
    if isinstance(x, (RClos, RFn, RNatif)) and nom == "call":
        return appel(prog, x, args, node)
    if isinstance(x, Stdin):
        return x.methode(prog, nom, args, node)
    if isinstance(x, (RStruct, REnum)) and nom in ("next", "map", "filter", "collect", "sum", "take", "zip", "skip", "enumerate", "count") and prog.methode_utilisateur(x.defn, "next"):
        cellule = recv if isinstance(recv, Ref) else Ref(Cell(recv), True)
        f = prog.methode_utilisateur(x.defn, "next")

        def gen():
            while True:
                r = deref(prog.appeler_fn(f, [], node, recepteur=cellule))
                if r.var == "None":
                    return
                yield r.data[0]
        return adaptateur(prog, RIter(gen()), nom, args, node, hint, turbo)
    genre = "struct" if isinstance(x, RStruct) else "enum" if isinstance(x, REnum) else "type"
    nomt = nom_type(x)
    raise err("E0599", "no method named `%s` found for %s `%s` in the current scope" % (nom, genre, nomt), node, "method not found in `%s`" % nomt)


def methode_entier(prog, x, nom, args, node, hint):
    t = x.t or "i32"
    lo, hi = BORNES[t]

    def autre(i=0):
        y = deref(args[i])
        if not isinstance(y, I):
            raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (t, nom_type(args[i])))
        if x.t and y.t and x.t != y.t:
            raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (x.t, y.t))
        return y.v
    if nom == "abs":
        r = abs(x.v)
        if r > hi:
            raise Panique("attempt to negate with overflow", node.line, node.col)
        return I(r, x.t)
    if nom == "pow":
        e = deref(args[0])
        if isinstance(e, I) and e.t and e.t != "u32":
            raise err("E0308", "mismatched types", node, "expected `u32`, found `%s`" % e.t)
        r = x.v ** e.v
        if not lo <= r <= hi:
            raise Panique("attempt to multiply with overflow", node.line, node.col)
        return I(r, x.t)
    if nom in ("min", "max"):
        y = autre()
        return I(min(x.v, y) if nom == "min" else max(x.v, y), x.t or deref(args[0]).t)
    if nom == "clamp":
        a, b = autre(0), autre(1)
        return I(max(a, min(b, x.v)), x.t)
    if nom.startswith(("checked_", "saturating_", "wrapping_", "overflowing_")):
        mode, op = nom.split("_", 1)
        y = autre()
        if op in ("div", "rem") and y == 0:
            if mode == "checked":
                return opt(prog, None)
            raise Panique("attempt to divide by zero", node.line, node.col)
        if op == "add":
            r = x.v + y
        elif op == "sub":
            r = x.v - y
        elif op == "mul":
            r = x.v * y
        elif op == "div":
            r = int(x.v / y)
        elif op == "rem":
            r = x.v - y * int(x.v / y)
        elif op == "pow":
            r = x.v ** y
        else:
            raise err("E0599", "no method named `%s` found for type `%s`" % (nom, t), node)
        if mode == "checked":
            return opt(prog, I(r, t) if lo <= r <= hi else None)
        if mode == "saturating":
            return I(max(lo, min(hi, r)), t)
        largeur = int(t[1:]) if t[1:].isdigit() else 64
        w = r & ((1 << largeur) - 1)
        if lo < 0 and w > hi:
            w -= 1 << largeur
        if mode == "wrapping":
            return I(w, t)
        return RTuple([I(w, t), w != r])
    if nom == "is_positive":
        return x.v > 0
    if nom == "is_negative":
        return x.v < 0
    if nom == "signum":
        return I((x.v > 0) - (x.v < 0), x.t)
    if nom == "rem_euclid":
        y = autre()
        if y == 0:
            raise Panique("attempt to calculate the remainder with a divisor of zero", node.line, node.col)
        return I(x.v % abs(y), x.t)
    if nom == "div_euclid":
        y = autre()
        q = x.v // y if y > 0 else -(x.v // -y)
        return I(q, x.t)
    if nom == "abs_diff":
        y = autre()
        return I(abs(x.v - y), ("u" + t[1:]) if t.startswith("i") else t)
    if nom == "count_ones":
        return I(bin(x.v & ((1 << 64) - 1)).count("1"), "u32")
    if nom == "is_power_of_two":
        return x.v > 0 and x.v & (x.v - 1) == 0
    if nom == "to_owned":
        return x
    if nom in ("sqrt", "powi", "powf", "floor", "ceil", "round"):
        raise err("E0599", "no method named `%s` found for type `%s` in the current scope" % (nom, x.t or "{integer}"), node, "method not found",
                  ["help: convert to a float first: `(x as f64).%s(…)`" % nom])
    if nom in ("try_into",):
        cible = hint.args[0] if hint is not None and hint.k == "path" and hint.nom == "Result" and hint.args else hint
        if cible is None or cible.k != "path" or cible.nom not in BORNES:
            raise err("E0282", "type annotations needed", node)
        lo2, hi2 = BORNES[cible.nom]
        if lo2 <= x.v <= hi2:
            return ok(prog, I(x.v, cible.nom))
        return ko(prog, RErr("TryFromIntError", "()", "out of range integral type conversion attempted"))
    if nom == "into":
        return x
    raise err("E0599", "no method named `%s` found for type `%s` in the current scope" % (nom, x.t or "{integer}"), node, "method not found in `%s`" % (x.t or "{integer}"))


def methode_flottant(prog, x, nom, args, node):
    v = x.v

    def a(i=0):
        y = deref(args[i])
        if isinstance(y, F):
            return y.v
        raise err("E0308", "mismatched types", node, "expected `%s`, found `%s`" % (x.t or "f64", nom_type(args[i])))
    simples = {"sqrt": lambda: math.sqrt(v) if v >= 0 else math.nan, "abs": lambda: abs(v), "floor": lambda: float(math.floor(v)) if math.isfinite(v) else v,
               "ceil": lambda: float(math.ceil(v)) if math.isfinite(v) else v, "round": lambda: float(math.floor(abs(v) + 0.5)) * (1 if v >= 0 else -1) if math.isfinite(v) else v,
               "trunc": lambda: float(math.trunc(v)) if math.isfinite(v) else v, "fract": lambda: v - math.trunc(v), "sin": lambda: math.sin(v), "cos": lambda: math.cos(v),
               "tan": lambda: math.tan(v), "exp": lambda: math.exp(v), "ln": lambda: math.log(v) if v > 0 else (-math.inf if v == 0 else math.nan),
               "log10": lambda: math.log10(v) if v > 0 else (-math.inf if v == 0 else math.nan), "log2": lambda: math.log2(v) if v > 0 else (-math.inf if v == 0 else math.nan),
               "to_degrees": lambda: math.degrees(v), "to_radians": lambda: math.radians(v), "signum": lambda: math.copysign(1.0, v) if not math.isnan(v) else math.nan,
               "cbrt": lambda: math.copysign(abs(v) ** (1 / 3), v), "asin": lambda: math.asin(v), "acos": lambda: math.acos(v), "atan": lambda: math.atan(v),
               "recip": lambda: 1 / v if v else math.inf}
    if nom in simples:
        return F(simples[nom](), x.t)
    if nom == "powi":
        e = deref(args[0])
        if not isinstance(e, I):
            raise err("E0308", "mismatched types", node, "expected `i32`, found `%s`" % nom_type(e))
        try:
            return F(v ** e.v, x.t)
        except (OverflowError, ZeroDivisionError):
            return F(math.inf, x.t)
    if nom == "powf":
        try:
            return F(v ** a(), x.t)
        except (OverflowError, ZeroDivisionError, ValueError):
            return F(math.nan, x.t)
    if nom in ("min", "max"):
        y = a()
        if math.isnan(v):
            return F(y, x.t)
        if math.isnan(y):
            return x
        return F(min(v, y) if nom == "min" else max(v, y), x.t)
    if nom == "atan2":
        return F(math.atan2(v, a()), x.t)
    if nom == "hypot":
        return F(math.hypot(v, a()), x.t)
    if nom == "mul_add":
        return F(v * a(0) + a(1), x.t)
    if nom == "clamp":
        return F(max(a(0), min(a(1), v)), x.t)
    if nom == "is_nan":
        return math.isnan(v)
    if nom == "is_finite":
        return math.isfinite(v)
    if nom == "is_infinite":
        return math.isinf(v)
    if nom == "is_sign_negative":
        return math.copysign(1, v) < 0
    if nom == "is_sign_positive":
        return math.copysign(1, v) > 0
    raise err("E0599", "no method named `%s` found for type `%s` in the current scope" % (nom, x.t or "{float}"), node, "method not found in `%s`" % (x.t or "{float}"))


def methode_char(prog, c, nom, args, node):
    s = str(c)
    tests = {"is_alphabetic": s.isalpha(), "is_numeric": s.isnumeric(), "is_alphanumeric": s.isalnum(), "is_whitespace": s.isspace(),
             "is_uppercase": s.isupper(), "is_lowercase": s.islower(), "is_ascii": ord(s) < 128, "is_ascii_digit": "0" <= s <= "9",
             "is_ascii_alphabetic": s.isascii() and s.isalpha(), "is_ascii_alphanumeric": s.isascii() and s.isalnum(),
             "is_ascii_uppercase": "A" <= s <= "Z", "is_ascii_lowercase": "a" <= s <= "z", "is_ascii_punctuation": s.isascii() and not s.isalnum() and 33 <= ord(s) <= 126,
             "is_ascii_whitespace": s in " \t\n\r\x0c", "is_control": ord(s) < 32 or 127 <= ord(s) < 160}
    if nom in tests:
        return tests[nom]
    if nom == "to_digit":
        base = entier(args[0], node, "u32")
        try:
            d = int(s, base)
            return opt(prog, I(d, "u32"))
        except ValueError:
            return opt(prog, None)
    if nom == "to_ascii_uppercase":
        return Ch(s.upper() if s.isascii() else s)
    if nom == "to_ascii_lowercase":
        return Ch(s.lower() if s.isascii() else s)
    if nom in ("to_uppercase", "to_lowercase"):
        r = s.upper() if nom == "to_uppercase" else s.lower()
        lst = [Ch(ch) for ch in r]
        return RIter(iter(list(lst)), lst)
    if nom == "len_utf8":
        return usize(len(s.encode()))
    if nom == "eq_ignore_ascii_case":
        return s.lower() == str(deref(args[0])).lower()
    raise err("E0599", "no method named `%s` found for type `char` in the current scope" % nom, node, "method not found in `char`")


def lire_entier(prog, s, t, node):
    lo, hi = BORNES[t]
    if s == "":
        return ko(prog, RErr("ParseIntError", "Empty", "cannot parse integer from empty string"))
    corps = s
    signe = 1
    if corps[0] in "+-":
        if corps[0] == "-":
            if lo == 0:
                return ko(prog, RErr("ParseIntError", "InvalidDigit", "invalid digit found in string"))
            signe = -1
        corps = corps[1:]
        if corps == "":
            return ko(prog, RErr("ParseIntError", "InvalidDigit", "invalid digit found in string"))
    if not corps.isascii() or not corps.isdigit():
        return ko(prog, RErr("ParseIntError", "InvalidDigit", "invalid digit found in string"))
    v = signe * int(corps)
    if v > hi:
        return ko(prog, RErr("ParseIntError", "PosOverflow", "number too large to fit in target type"))
    if v < lo:
        return ko(prog, RErr("ParseIntError", "NegOverflow", "number too small to fit in target type"))
    return ok(prog, I(v, t))


def lire_flottant(prog, s, t):
    if s == "":
        return ko(prog, RErr("ParseFloatError", "Empty", "cannot parse float from empty string"))
    import re
    if re.fullmatch(r"[+-]?(\d+\.?\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?|inf|infinity|nan|NaN|Infinity|INF)", s, re.IGNORECASE):
        try:
            return ok(prog, F(float(s), t))
        except ValueError:
            pass
    return ko(prog, RErr("ParseFloatError", "Invalid", "invalid float literal"))


def motif_chaine(prog, p, node):
    """Motif de recherche dans une chaîne : &str, char, ou closure sur char."""
    x = deref(p)
    if isinstance(x, (RClos, RFn, RNatif)):
        return lambda c: verite(appel(prog, x, [Ch(c)], node), node)
    if isinstance(x, Ch):
        return str(x)
    if isinstance(x, S):
        return x.s
    if isinstance(x, (RArray, RVec, RSlice)) and all(isinstance(deref(c), Ch) for c in x.items):
        ens = {str(deref(c)) for c in x.items}
        return lambda c: c in ens
    raise err("E0277", "the trait bound `%s: Pattern` is not satisfied" % nom_type(p), node, "the trait `Pattern` is not implemented for `%s`" % nom_type(p),
              ["help: use a `&str`, a `char` or a closure on `char`"])


def trouver(s, motif, debut=0):
    if callable(motif):
        for i in range(debut, len(s)):
            if motif(s[i]):
                return i, 1
        return -1, 0
    i = s.find(motif, debut)
    return i, len(motif)


def octet(s, i):
    return len(s[:i].encode())


def methode_chaine(prog, recv, x, nom, args, node, hint, turbo):
    s = x.s
    mutantes = ("push", "push_str", "pop", "clear", "insert", "insert_str", "remove", "truncate", "retain")
    if nom in mutantes and not x.owned:
        raise err("E0599", "no method named `%s` found for reference `&str` in the current scope" % nom, node, "method not found in `&str`",
                  ["help: create an owned `String` first: `String::from(…)` or `….to_string()`"])
    if nom == "len":
        return usize(len(s.encode()))
    if nom == "is_empty":
        return s == ""
    if nom == "push":
        args_n(args, 1, nom, node)
        c = deref(args[0])
        if not isinstance(c, Ch):
            raise err("E0308", "mismatched types", node, "expected `char`, found `%s`" % nom_type(args[0]), ["help: if you meant to write a `char` literal, use single quotes: `'…'`"])
        x.s += str(c)
        return UNIT
    if nom == "push_str":
        args_n(args, 1, nom, node)
        a = args[0]
        y = deref(a)
        if isinstance(y, Ch):
            raise err("E0308", "mismatched types", node, "expected `&str`, found `char`", ["help: if you meant to write a string literal, use double quotes"])
        if isinstance(a, S) and a.owned:
            raise err("E0308", "mismatched types", node, "expected `&str`, found `String`", ["help: consider borrowing here: `&…`"])
        if not isinstance(y, S):
            raise err("E0308", "mismatched types", node, "expected `&str`, found `%s`" % nom_type(a))
        x.s += y.s
        return UNIT
    if nom == "pop":
        if not s:
            return opt(prog, None)
        x.s = s[:-1]
        return opt(prog, Ch(s[-1]))
    if nom == "clear":
        x.s = ""
        return UNIT
    if nom == "truncate":
        n = entier(args[0], node)
        b = s.encode()
        if n < len(b):
            x.s = b[:n].decode(errors="strict")
        return UNIT
    if nom in ("insert", "insert_str"):
        i = entier(args[0], node)
        b = s.encode()
        if i > len(b):
            raise Panique("assertion failed: self.is_char_boundary(idx)", node.line, node.col)
        x.s = (b[:i] + chaine(args[1], node).encode() + b[i:]).decode()
        return UNIT
    if nom == "remove":
        i = entier(args[0], node)
        b = s.encode()
        if i >= len(b):
            raise Panique("cannot remove a char from the end of a string", node.line, node.col)
        reste = b[i:].decode()
        c = reste[0]
        x.s = (b[:i] + reste[1:].encode()).decode()
        return Ch(c)
    if nom == "retain":
        x.s = "".join(c for c in s if verite(appel(prog, args[0], [Ch(c)], node), node))
        return UNIT
    if nom == "chars":
        lst = [Ch(c) for c in s]
        return RIter(iter(lst), lst)
    if nom == "bytes":
        lst = [I(b, "u8") for b in s.encode()]
        return RIter(iter(lst), lst)
    if nom == "as_bytes":
        return RSlice(RArray([I(b, "u8") for b in s.encode()]), 0, len(s.encode()))
    if nom == "char_indices":
        lst, pos = [], 0
        for c in s:
            lst.append(RTuple([usize(pos), Ch(c)]))
            pos += len(c.encode())
        return RIter(iter(lst), lst)
    if nom == "split_whitespace":
        lst = [S(p, False) for p in s.split()]
        return RIter(iter(lst), lst)
    if nom == "lines":
        lst = [S(p.rstrip("\r"), False) for p in s.split("\n")]
        if lst and lst[-1].s == "" and s.endswith("\n"):
            lst.pop()
        if s == "":
            lst = []
        return RIter(iter(lst), lst)
    if nom in ("split", "split_terminator"):
        m = motif_chaine(prog, args[0], node)
        morceaux, i = [], 0
        while True:
            j, n = trouver(s, m, i)
            if j < 0 or n == 0 and not callable(m):
                morceaux.append(s[i:])
                break
            morceaux.append(s[i:j])
            i = j + n
        if nom == "split_terminator" and morceaux and morceaux[-1] == "":
            morceaux.pop()
        lst = [S(p, False) for p in morceaux]
        return RIter(iter(lst), lst)
    if nom == "splitn":
        n = entier(args[0], node)
        sep = chaine(args[1], node)
        lst = [S(p, False) for p in s.split(sep, n - 1)]
        return RIter(iter(lst), lst)
    if nom == "split_once":
        sep = chaine(args[0], node)
        if sep in s:
            a, b = s.split(sep, 1)
            return opt(prog, RTuple([S(a, False), S(b, False)]))
        return opt(prog, None)
    if nom in ("trim", "trim_start", "trim_end"):
        return S({"trim": s.strip, "trim_start": s.lstrip, "trim_end": s.rstrip}[nom](), False)
    if nom in ("trim_matches", "trim_start_matches", "trim_end_matches"):
        m = chaine(args[0], node)
        r = s
        if nom != "trim_end_matches":
            while m and r.startswith(m):
                r = r[len(m):]
        if nom != "trim_start_matches":
            while m and r.endswith(m):
                r = r[:-len(m)]
        return S(r, False)
    if nom in ("strip_prefix", "strip_suffix"):
        m = chaine(args[0], node)
        if nom == "strip_prefix" and s.startswith(m):
            return opt(prog, S(s[len(m):], False))
        if nom == "strip_suffix" and s.endswith(m):
            return opt(prog, S(s[:len(s) - len(m)], False))
        return opt(prog, None)
    if nom == "to_uppercase":
        return S(s.upper(), True)
    if nom == "to_lowercase":
        return S(s.lower(), True)
    if nom == "to_ascii_uppercase":
        return S("".join(c.upper() if c.isascii() else c for c in s), True)
    if nom == "to_ascii_lowercase":
        return S("".join(c.lower() if c.isascii() else c for c in s), True)
    if nom in ("contains", "starts_with", "ends_with"):
        m = motif_chaine(prog, args[0], node)
        if callable(m):
            if nom == "contains":
                return any(m(c) for c in s)
            if nom == "starts_with":
                return bool(s) and m(s[0])
            return bool(s) and m(s[-1])
        return {"contains": m in s, "starts_with": s.startswith(m), "ends_with": s.endswith(m)}[nom]
    if nom in ("find", "rfind"):
        m = motif_chaine(prog, args[0], node)
        if callable(m):
            idx = [i for i, c in enumerate(s) if m(c)]
            i = (idx[0] if nom == "find" else idx[-1]) if idx else -1
        else:
            i = s.find(m) if nom == "find" else s.rfind(m)
        return opt(prog, usize(octet(s, i)) if i >= 0 else None)
    if nom in ("replace", "replacen"):
        a = chaine(args[0], node)
        b = chaine(args[1], node)
        if nom == "replacen":
            return S(s.replace(a, b, entier(args[2], node)), True)
        return S(s.replace(a, b), True)
    if nom == "repeat":
        return S(s * entier(args[0], node), True)
    if nom == "parse":
        cible = turbo[0] if turbo else None
        if cible is None and hint is not None:
            cible = hint.args[0] if hint.k == "path" and hint.nom in ("Result", "Option") and hint.args else hint
        if cible is None or cible.k == "infer":
            # le type viendra du contexte (closure, collect…) : on devine d'après le texte
            import re as _re
            if _re.fullmatch(r"[+-]?\d*\.\d*(e[+-]?\d+)?|[+-]?\d+e[+-]?\d+", s) and _re.search(r"\d", s):
                return lire_flottant(prog, s, "f64")
            r = lire_entier(prog, s, "i64", node)
            if isinstance(r, REnum) and r.var == "Ok" and isinstance(r.data[0], I):
                r.data[0] = I(r.data[0].v, None)
            return r
            raise err("E0284", "type annotations needed", node, "cannot infer type of the type parameter `F` declared on the method `parse`",
                      ["help: consider specifying the generic argument: `parse::<F>`", "help: or give the variable a type: `let n: i32 = s.parse().unwrap();`"])
        t = cible.nom if cible.k == "path" else ""
        if t in BORNES:
            return lire_entier(prog, s, t, node)
        if t in FLOTTANTS:
            return lire_flottant(prog, s, t)
        if t == "bool":
            if s in ("true", "false"):
                return ok(prog, s == "true")
            return ko(prog, RErr("ParseBoolError", "()", "provided string was not `true` or `false`"))
        if t == "char":
            if len(s) == 1:
                return ok(prog, Ch(s))
            return ko(prog, RErr("ParseCharError", "TooManyChars" if s else "EmptyString", "too many characters in string" if s else "cannot parse char from empty string"))
        if t == "String":
            return ok(prog, S(s, True))
        raise err("E0277", "the trait bound `%s: FromStr` is not satisfied" % ecrire_type(cible), node)
    if nom in ("to_string", "to_owned", "into", "clone"):
        return S(s, True)
    if nom == "as_str":
        return S(s, False)
    if nom == "capacity":
        return usize(len(s.encode()))
    if nom == "get":
        r = deref(args[0])
        if isinstance(r, RRange):
            b = s.encode()
            a_ = r.a.v if r.a else 0
            z = (r.b.v + (1 if r.incl else 0)) if r.b else len(b)
            if a_ <= z <= len(b):
                try:
                    return opt(prog, S(b[a_:z].decode(), False))
                except UnicodeDecodeError:
                    return opt(prog, None)
            return opt(prog, None)
    if nom == "eq_ignore_ascii_case":
        return s.lower() == chaine(args[0], node).lower()
    if nom == "is_char_boundary":
        i = entier(args[0], node)
        b = s.encode()
        return i == len(b) or i < len(b) and (b[i] & 0xC0) != 0x80
    if nom == "matches":
        m = chaine(args[0], node)
        lst = [S(m, False)] * s.count(m)
        return RIter(iter(lst), lst)
    if nom in ("cmp",):
        return ordre(prog, prog.comparer(x, args[0], node))
    raise err("E0599", "no method named `%s` found for %s `%s` in the current scope" % (nom, "struct" if x.owned else "reference", "String" if x.owned else "&str"), node,
              "method not found in `%s`" % ("String" if x.owned else "&str"))


def methode_vec(prog, recv, v, nom, args, node, hint, turbo):
    items = v.items
    est_vec = isinstance(v, RVec)
    if nom in ("push", "pop", "insert", "remove", "clear", "truncate", "extend", "retain", "dedup", "drain", "append", "swap_remove", "resize") and not est_vec:
        raise err("E0599", "no method named `%s` found for %s in the current scope" % (nom, "array `%s`" % nom_type(v) if isinstance(v, RArray) else "slice"), node,
                  "method not found", ["help: a fixed-size array cannot grow: use a `Vec` (`vec![…]`)"] if isinstance(v, RArray) else [])
    if nom == "len":
        return usize(len(items))
    if nom == "is_empty":
        return not items
    if est_vec and nom in ("push_back", "push_front", "pop_back", "pop_front", "front", "back", "front_mut", "back_mut"):
        if nom == "push_back":
            items.append(copier(args[0]))
            return UNIT
        if nom == "push_front":
            items.insert(0, copier(args[0]))
            return UNIT
        if nom in ("pop_back", "pop_front"):
            return opt(prog, (items.pop() if nom == "pop_back" else items.pop(0)) if items else None)
        if not items:
            return opt(prog, None)
        k = 0 if nom.startswith("front") else len(items) - 1
        return opt(prog, Ref(PlaceIndex(v, k), nom.endswith("_mut")))
    if nom == "push":
        args_n(args, 1, nom, node)
        a = copier(args[0])
        if items and isinstance(deref(items[0]), I) and isinstance(a, I) and a.t is None:
            a = I(a.v, deref(items[0]).t)
        if items:
            prog.unifier_entiers([items[0], a], node)
        items.append(a)
        return UNIT
    if nom == "pop":
        return opt(prog, items.pop() if items else None)
    if nom == "insert":
        i = entier(args[0], node)
        if i > len(items):
            raise Panique("insertion index (is %d) should be <= len (is %d)" % (i, len(items)), node.line, node.col)
        items.insert(i, copier(args[1]))
        return UNIT
    if nom == "remove":
        i = entier(args[0], node)
        if i >= len(items):
            raise Panique("removal index (is %d) should be < len (is %d)" % (i, len(items)), node.line, node.col)
        return items.pop(i)
    if nom == "swap_remove":
        i = entier(args[0], node)
        if i >= len(items):
            raise Panique("swap_remove index (is %d) should be < len (is %d)" % (i, len(items)), node.line, node.col)
        x = items[i]
        items[i] = items[-1]
        items.pop()
        return x
    if nom == "clear":
        items.clear()
        return UNIT
    if nom == "truncate":
        del items[entier(args[0], node):]
        return UNIT
    if nom == "resize":
        n = entier(args[0], node)
        while len(items) > n:
            items.pop()
        while len(items) < n:
            items.append(cloner(args[1]))
        return UNIT
    if nom in ("extend", "append"):
        src = args[0]
        if nom == "append":
            autre = deref(src)
            items.extend(autre.items)
            autre.items.clear()
            return UNIT
        it = vers_iter(prog, src, node)
        items.extend(copier(deref(x)) if isinstance(x, Ref) and est_copie(deref(x)) else x for x in it.g)
        return UNIT
    if nom == "retain":
        v.items[:] = [x for x in items if verite(appel(prog, args[0], [Ref(Cell(x))], node), node)]
        return UNIT
    if nom == "dedup":
        out = []
        for x in items:
            if not out or not prog.egal(out[-1], x, node):
                out.append(x)
        v.items[:] = out
        return UNIT
    if nom == "drain":
        r = deref(args[0])
        a = r.a.v if r.a is not None else 0
        b = (r.b.v + (1 if r.incl else 0)) if r.b is not None else len(items)
        pris = items[a:b]
        del items[a:b]
        return RIter(iter(pris), pris)
    if nom in ("iter", "iter_mut"):
        if isinstance(v, RSlice):
            return RIter((Ref(PlaceIndex(v, i), nom == "iter_mut") for i in range(v.b - v.a)))
        return RIter((Ref(PlaceIndex(v, i), nom == "iter_mut") for i in range(len(items))))
    if nom == "into_iter":
        if isinstance(recv, Ref):
            return vers_iter(prog, recv, node)
        return RIter(iter(list(items)), list(items))
    if nom in ("get", "get_mut"):
        a = deref(args[0])
        if isinstance(a, RRange):
            debut = a.a.v if a.a else 0
            fin = (a.b.v + (1 if a.incl else 0)) if a.b else len(items)
            if debut <= fin <= len(items):
                return opt(prog, RSlice(v, debut, fin) if not isinstance(v, RSlice) else RSlice(v.base, v.a + debut, v.a + fin))
            return opt(prog, None)
        i = entier(a, node)
        if 0 <= i < len(items):
            return opt(prog, Ref(PlaceIndex(v, i), nom == "get_mut"))
        return opt(prog, None)
    if nom in ("first", "last", "first_mut", "last_mut"):
        if not items:
            return opt(prog, None)
        return opt(prog, Ref(PlaceIndex(v, 0 if nom.startswith("first") else len(items) - 1), nom.endswith("_mut")))
    if nom == "contains":
        args_n(args, 1, nom, node)
        exiger_ref(args[0], node, nom_type(items[0]) if items else "T")
        return any(prog.egal(x, deref(args[0]), node) for x in items)
    if nom in ("sort", "sort_unstable"):
        if any(isinstance(deref(x), F) for x in items):
            raise err("E0277", "the trait bound `f64: Ord` is not satisfied", node, "the trait `Ord` is not implemented for `f64`",
                      ["help: use `sort_by(|a, b| a.partial_cmp(b).unwrap())` or `sort_by(|a, b| a.total_cmp(b))`"])
        for x in items:
            y = deref(x)
            if isinstance(y, (RStruct, REnum)) and y.defn.genre in ("struct", "enum") and not ({"Ord", "Ord*"} & y.defn.derive):
                raise err("E0277", "the trait bound `%s: Ord` is not satisfied" % y.defn.nom, node, "the trait `Ord` is not implemented for `%s`" % y.defn.nom,
                          ["help: consider annotating `%s` with `#[derive(PartialEq, Eq, PartialOrd, Ord)]`" % y.defn.nom])
            break
        trier(prog, v, lambda a, b: prog.comparer(a, b, node))
        return UNIT
    if nom in ("sort_by", "sort_unstable_by"):
        trier(prog, v, lambda a, b: de_ordre(appel(prog, args[0], [Ref(Cell(a)), Ref(Cell(b))], node), node))
        return UNIT
    if nom in ("sort_by_key", "sort_unstable_by_key", "sort_by_cached_key"):
        trier(prog, v, lambda a, b: prog.comparer(appel(prog, args[0], [Ref(Cell(a))], node), appel(prog, args[0], [Ref(Cell(b))], node), node))
        return UNIT
    if nom == "reverse":
        if isinstance(v, RSlice):
            v.base.items[v.a:v.b] = list(reversed(v.base.items[v.a:v.b]))
        else:
            items.reverse()
        return UNIT
    if nom == "swap":
        i, j = entier(args[0], node), entier(args[1], node)
        n = len(items)
        for k in (i, j):
            if k >= n:
                raise Panique("index out of bounds: the len is %d but the index is %d" % (n, k), node.line, node.col)
        p, q = PlaceIndex(v, i), PlaceIndex(v, j)
        a, b = p.get(), q.get()
        p.set(b)
        q.set(a)
        return UNIT
    if nom in ("join", "concat"):
        sep = chaine(args[0], node) if nom == "join" else ""
        parts = []
        for x in items:
            y = deref(x)
            if not isinstance(y, S):
                if isinstance(y, (RVec, RArray, RSlice)) and nom == "concat":
                    return RVec([z for w in items for z in deref(w).items])
                raise err("E0599", "the method `%s` exists for %s, but its trait bounds were not satisfied" % (nom, nom_type(v)), node, "",
                          ["note: `join` needs a list of strings: convert with `.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(…)`"])
            parts.append(y.s)
        return S(sep.join(parts), True)
    if nom in ("windows", "chunks"):
        n = entier(args[0], node)
        if n == 0:
            raise Panique("window size must be non-zero" if nom == "windows" else "chunk size must be non-zero", node.line, node.col)
        base = v if not isinstance(v, RSlice) else v.base
        off = 0 if not isinstance(v, RSlice) else v.a
        if nom == "windows":
            lst = [RSlice(base, off + i, off + i + n) for i in range(len(items) - n + 1)]
        else:
            lst = [RSlice(base, off + i, off + min(i + n, len(items))) for i in range(0, len(items), n)]
        return RIter(iter(lst), lst)
    if nom in ("to_vec", "to_owned", "into_vec"):
        return RVec([cloner(x) for x in items])
    if nom == "iter_sum":
        pass
    if nom == "capacity":
        return usize(len(items))
    if nom in ("binary_search", "binary_search_by", "binary_search_by_key"):
        cible = deref(args[0])
        lo, hi = 0, len(items)
        while lo < hi:
            mid = (lo + hi) // 2
            if nom == "binary_search":
                c = prog.comparer(items[mid], cible, node)
            elif nom == "binary_search_by":
                o = deref(prog.appeler(args[0], [Ref(PlaceIndex(v, mid))], node))
                c = {"Less": -1, "Equal": 0, "Greater": 1}[o.var]
            else:
                c = prog.comparer(prog.appeler(args[1], [Ref(PlaceIndex(v, mid))], node), args[0], node)
            if c == 0:
                return ok(prog, usize(mid))
            if c < 0:
                lo = mid + 1
            else:
                hi = mid
        return ko(prog, usize(lo))
    if nom in ("split_at",):
        i = entier(args[0], node)
        if i > len(items):
            raise Panique("mid > len", node.line, node.col)
        base = v if not isinstance(v, RSlice) else v.base
        off = 0 if not isinstance(v, RSlice) else v.a
        return RTuple([RSlice(base, off, off + i), RSlice(base, off + i, off + len(items))])
    if nom == "fill":
        for i in range(len(items)):
            PlaceIndex(v, i).set(cloner(args[0]))
        return UNIT
    if nom in ("map", "filter", "sum", "collect", "enumerate", "rev", "count", "max", "min", "fold", "any", "all", "zip"):
        raise err("E0599", "`%s` is not an iterator" % nom_type(v), node, "`%s` is not an iterator" % nom_type(v),
                  ["help: call `.iter()` first: `….iter().%s(…)`" % nom])
    raise err("E0599", "no method named `%s` found for struct `%s` in the current scope" % (nom, nom_type(v)), node, "method not found")


def trier(prog, v, cmp):
    import functools
    base = v.base if isinstance(v, RSlice) else v
    a, b = (v.a, v.b) if isinstance(v, RSlice) else (0, len(v.items))
    morceau = base.items[a:b]
    morceau.sort(key=functools.cmp_to_key(cmp))
    base.items[a:b] = morceau


def methode_map(prog, recv, m, nom, args, node, hint):
    if m.ens:
        if nom == "insert":
            k = copier(args[0])
            hk = cle(k)
            if hk in m.d:
                return False
            m.d[hk] = (k, UNIT)
            return True
        if nom == "contains":
            exiger_ref(args[0], node, "T")
            return cle(args[0]) in m.d
        if nom == "remove":
            return m.d.pop(cle(args[0]), None) is not None
        if nom == "len":
            return usize(len(m.d))
        if nom == "is_empty":
            return not m.d
        if nom == "iter":
            return iter_map(m)
        if nom == "into_iter":
            return vers_iter(prog, m, node)
        if nom in ("union", "intersection", "difference", "symmetric_difference"):
            autre = deref(args[0])
            a, b = set(m.d), set(autre.d)
            ks = {"union": a | b, "intersection": a & b, "difference": a - b, "symmetric_difference": a ^ b}[nom]
            src = dict(m.d)
            src.update(autre.d)
            ordre_k = [k for k in list(m.d) + list(autre.d) if k in ks]
            vus, lst = set(), []
            for k in ordre_k:
                if k not in vus:
                    vus.add(k)
                    lst.append(Ref(Cell(src[k][0])))
            if m.trie:
                lst.sort(key=lambda r: cle_tri(r))
            return RIter(iter(lst), lst)
        if nom == "clear":
            m.d.clear()
            return UNIT
        raise err("E0599", "no method named `%s` found for struct `%s` in the current scope" % (nom, nom_type(m)), node)
    if nom == "insert":
        args_n(args, 2, nom, node)
        k = copier(args[0])
        hk = cle(k)
        ancien = m.d.get(hk)
        m.d[hk] = (k if ancien is None else ancien[0], copier(args[1]))
        return opt(prog, ancien[1] if ancien else None)
    if nom in ("get", "get_mut", "contains_key", "remove"):
        args_n(args, 1, nom, node)
        exiger_ref(args[0], node, "K")
        hk = cle(args[0])
        if nom == "contains_key":
            return hk in m.d
        if nom == "remove":
            r = m.d.pop(hk, None)
            return opt(prog, r[1] if r else None)
        if hk in m.d:
            return opt(prog, Ref(PlaceMap(m, hk), nom == "get_mut"))
        return opt(prog, None)
    if nom == "entry":
        k = copier(args[0])
        return Entree(m, k)
    if nom == "len":
        return usize(len(m.d))
    if nom == "is_empty":
        return not m.d
    if nom in ("iter", "iter_mut"):
        return iter_map(m, nom == "iter_mut")
    if nom == "into_iter":
        return vers_iter(prog, m, node)
    if nom == "keys":
        lst = [Ref(Cell(k)) for k, _ in m.entrees()]
        return RIter(iter(lst), lst)
    if nom in ("values", "values_mut"):
        if m.trie:
            hks = [h for h, _ in sorted(m.d.items(), key=lambda kv: cle_tri(kv[1][0]))]
        else:
            hks = list(m.d)
        lst = [Ref(PlaceMap(m, h), nom == "values_mut") for h in hks]
        return RIter(iter(lst), lst)
    if nom == "into_values":
        lst = [v for _, v in m.entrees()]
        return RIter(iter(lst), lst)
    if nom == "into_keys":
        lst = [k for k, _ in m.entrees()]
        return RIter(iter(lst), lst)
    if nom == "clear":
        m.d.clear()
        return UNIT
    if nom == "retain":
        for hk in list(m.d):
            k, v = m.d[hk]
            if not verite(appel(prog, args[0], [Ref(Cell(k)), Ref(PlaceMap(m, hk), True)], node), node):
                del m.d[hk]
        return UNIT
    raise err("E0599", "no method named `%s` found for struct `%s` in the current scope" % (nom, nom_type(m)), node, "method not found")


class Entree:
    __slots__ = ("m", "k")

    def __init__(self, m, k):
        self.m, self.k = m, k


def methode_entree(prog, e, nom, args, node):
    hk = cle(e.k)
    if nom in ("or_insert", "or_insert_with", "or_default"):
        if hk not in e.m.d:
            if nom == "or_insert":
                v = copier(args[0])
            elif nom == "or_insert_with":
                v = appel(prog, args[0], [], node)
            else:
                v = I(0, None)
            e.m.d[hk] = (e.k, v)
        return Ref(PlaceMap(e.m, hk), True)
    if nom == "and_modify":
        if hk in e.m.d:
            appel(prog, args[0], [Ref(PlaceMap(e.m, hk), True)], node)
        return e
    raise err("E0599", "no method named `%s` found for enum `Entry` in the current scope" % nom, node)


def methode_option(prog, recv, o, nom, args, node, hint):
    some = o.var == "Some"
    val = o.data[0] if some else None
    if nom == "is_some":
        return some
    if nom == "is_none":
        return not some
    if nom == "is_some_and":
        return some and verite(appel(prog, args[0], [val], node), node)
    if nom == "unwrap":
        if not some:
            raise Panique("called `Option::unwrap()` on a `None` value", node.line, node.col)
        return val
    if nom == "expect":
        if not some:
            raise Panique(chaine(args[0], node), node.line, node.col)
        return val
    if nom == "unwrap_or":
        return val if some else args[0]
    if nom == "unwrap_or_else":
        return val if some else appel(prog, args[0], [], node)
    if nom == "unwrap_or_default":
        if some:
            return val
        cible = hint
        if cible is None:
            raise err("E0282", "type annotations needed", node)
        return prog.defaut_type(cible, node)
    if nom == "map":
        return opt(prog, appel(prog, args[0], [val], node) if some else None)
    if nom == "map_or":
        return appel(prog, args[1], [val], node) if some else args[0]
    if nom == "and_then":
        return appel(prog, args[0], [val], node) if some else o
    if nom == "or":
        return o if some else args[0]
    if nom == "or_else":
        return o if some else appel(prog, args[0], [], node)
    if nom == "filter":
        return o if some and verite(appel(prog, args[0], [Ref(Cell(val))], node), node) else opt(prog, None)
    if nom in ("ok_or", "ok_or_else"):
        if some:
            return ok(prog, val)
        return ko(prog, args[0] if nom == "ok_or" else appel(prog, args[0], [], node))
    if nom == "take":
        place = recv.place if isinstance(recv, Ref) else None
        r = REnum(o.defn, o.var, o.data)
        if place is not None:
            place.set(opt(prog, None))
        else:
            o.var, o.data = "None", None
        return r
    if nom in ("as_ref", "as_mut"):
        if not some:
            return o
        if isinstance(recv, Ref):
            from minirust_vm import PlaceChamp
            return opt(prog, Ref(PlaceChamp(o, "0"), nom == "as_mut"))
        return opt(prog, Ref(Cell(val), nom == "as_mut"))
    if nom in ("copied", "cloned"):
        return opt(prog, (copier(deref(val)) if nom == "copied" else cloner(deref(val))) if some else None)
    if nom == "iter":
        return RIter(iter([Ref(Cell(val))] if some else []))
    if nom in ("unwrap_unchecked",):
        return val
    if nom == "insert":
        o.var, o.data = "Some", [args[0]]
        return UNIT
    if nom == "get_or_insert":
        if not some:
            o.var, o.data = "Some", [args[0]]
        from minirust_vm import PlaceChamp
        return Ref(PlaceChamp(o, "0"), True)
    raise err("E0599", "no method named `%s` found for enum `Option` in the current scope" % nom, node, "method not found in `Option<_>`")


def methode_result(prog, recv, r, nom, args, node, hint):
    okv = r.var == "Ok"
    val = r.data[0]
    if nom == "is_ok":
        return okv
    if nom == "is_err":
        return not okv
    if nom == "unwrap":
        if not okv:
            raise Panique("called `Result::unwrap()` on an `Err` value: %s" % debug(prog, val, node), node.line, node.col)
        return val
    if nom == "expect":
        if not okv:
            raise Panique("%s: %s" % (chaine(args[0], node), debug(prog, val, node)), node.line, node.col)
        return val
    if nom == "unwrap_err":
        if okv:
            raise Panique("called `Result::unwrap_err()` on an `Ok` value: %s" % debug(prog, val, node), node.line, node.col)
        return val
    if nom == "expect_err":
        if okv:
            raise Panique("%s: %s" % (chaine(args[0], node), debug(prog, val, node)), node.line, node.col)
        return val
    if nom == "unwrap_or":
        return val if okv else args[0]
    if nom == "unwrap_or_else":
        return val if okv else appel(prog, args[0], [val], node)
    if nom == "unwrap_or_default":
        if okv:
            return val
        if hint is None:
            raise err("E0282", "type annotations needed", node)
        return prog.defaut_type(hint, node)
    if nom == "map":
        return ok(prog, appel(prog, args[0], [val], node)) if okv else r
    if nom == "map_err":
        return r if okv else ko(prog, appel(prog, args[0], [val], node))
    if nom == "and_then":
        return appel(prog, args[0], [val], node) if okv else r
    if nom == "or_else":
        return r if okv else appel(prog, args[0], [val], node)
    if nom == "ok":
        return opt(prog, val if okv else None)
    if nom == "err":
        return opt(prog, None if okv else val)
    if nom == "unwrap_or_default":
        return val
    if nom in ("as_ref",):
        return REnum(r.defn, r.var, [Ref(Cell(val))])
    raise err("E0599", "no method named `%s` found for enum `Result` in the current scope" % nom, node, "method not found in `Result<_, _>`")

# ------------------------------------------------------------------ fonctions et constantes de std


class Stdin:
    def methode(self, prog, nom, args, node):
        if nom == "read_line":
            cible = deref(args[0])
            if not isinstance(args[0], Ref) or not args[0].mut:
                raise err("E0308", "mismatched types", node, "expected `&mut String`, found `%s`" % nom_type(args[0]))
            if not prog.entree:
                return ok(prog, usize(0))
            ligne, sep, reste = prog.entree.partition("\n")
            prog.entree = reste
            cible.s += ligne + sep
            return ok(prog, usize(len((ligne + sep).encode())))
        if nom == "lines":
            lignes = prog.entree.split("\n")
            if lignes and lignes[-1] == "":
                lignes.pop()
            prog.entree = ""
            return RIter(iter([ok(prog, S(x, True)) for x in lignes]))
        if nom == "lock":
            return self
        raise err("E0599", "no method named `%s` found for struct `Stdin`" % nom, node)


def natif_global(prog, nom, node):
    if nom == "drop":
        return RNatif("drop", lambda args, n: UNIT)
    if nom in ("max", "min") and getattr(prog, "imports_fonctions", {}).get(nom):
        return RNatif(nom, lambda args, n: max_min(prog, nom, args, n))
    if nom in ("swap", "replace", "take") and getattr(prog, "imports_fonctions", {}).get(nom):
        return natif_chemin(prog, ["mem", nom], node, None)
    if nom == "stdin" and getattr(prog, "imports_fonctions", {}).get(nom):
        return RNatif("stdin", lambda args, n: Stdin())
    if nom == "exit" and getattr(prog, "imports_fonctions", {}).get(nom):
        def sortir(args, n):
            raise Sortie(deref(args[0]).v)
        return RNatif("exit", sortir)
    if nom == "Reverse" and getattr(prog, "imports_fonctions", {}).get(nom):
        return RNatif("Reverse", lambda args, n: REnum(prog.REVERSE, "Reverse", [copier(args[0])]))
    if nom == "PI" and getattr(prog, "imports_fonctions", {}).get(nom):
        return F(math.pi, "f64")
    return None


def max_min(prog, nom, args, node):
    c = prog.comparer(args[0], args[1], node)
    if nom == "max":
        return args[1] if c <= 0 else args[0]
    return args[0] if c <= 0 else args[1]


CONSTANTES_NUM = {"MAX": 1, "MIN": 0}


def natif_chemin(prog, segs, node, hint):
    t, nom = segs[-2], segs[-1]
    if t == "cmp" and nom == "Reverse":
        return RNatif("Reverse", lambda args, n: REnum(prog.REVERSE, "Reverse", [copier(args[0])]))
    if t in BORNES and nom in ("MAX", "MIN", "BITS"):
        lo, hi = BORNES[t]
        if nom == "BITS":
            return I(int(t[1:]) if t[1:].isdigit() else 64, "u32")
        return I(hi if nom == "MAX" else lo, t)
    if t in FLOTTANTS or t == "consts" and segs[-3:-2] and segs[-3] in FLOTTANTS:
        ft = t if t in FLOTTANTS else segs[-3]
        consts = {"MAX": 1.7976931348623157e308 if ft == "f64" else 3.4028234663852886e38, "MIN": -1.7976931348623157e308 if ft == "f64" else -3.4028234663852886e38,
                  "EPSILON": 2.220446049250313e-16 if ft == "f64" else 1.1920929e-07, "INFINITY": math.inf, "NEG_INFINITY": -math.inf, "NAN": math.nan,
                  "PI": math.pi, "E": math.e, "TAU": math.tau, "SQRT_2": math.sqrt(2), "LN_2": math.log(2), "FRAC_PI_2": math.pi / 2, "MIN_POSITIVE": 2.2250738585072014e-308}
        if nom in consts:
            return F(consts[nom], ft)
        if nom in ("max", "min", "sqrt", "abs"):
            return RNatif(nom, lambda args, n: methode_flottant(prog, deref(args[0]), nom, args[1:], n))
    if t in BORNES and nom == "from":
        def conv(args, n):
            x = deref(args[0])
            if isinstance(x, I):
                lo, hi = BORNES[t]
                lo2, hi2 = BORNES[x.t or "i32"]
                if lo2 < lo or hi2 > hi:
                    raise err("E0277", "the trait bound `%s: From<%s>` is not satisfied" % (t, x.t or "i32"), n, "", ["help: use `try_from` or `as` for a conversion that can lose data"])
                return I(x.v, t)
            if isinstance(x, Ch):
                return I(ord(x), t)
            if isinstance(x, bool):
                return I(int(x), t)
            raise err("E0277", "the trait bound `%s: From<%s>` is not satisfied" % (t, nom_type(x)), n)
        return RNatif("from", conv)
    if t in BORNES and nom in ("pow", "abs", "max", "min"):
        return RNatif(nom, lambda args, n: methode_entier(prog, deref(args[0]), nom, args[1:], n, None))
    if t in BORNES and nom == "from_str_radix":
        def fsr(args, n):
            s, b = chaine(args[0], n), entier(args[1], n, "u32")
            try:
                return ok(prog, I(int(s, b), t))
            except ValueError:
                return ko(prog, RErr("ParseIntError", "InvalidDigit", "invalid digit found in string"))
        return RNatif(nom, fsr)
    if t in FLOTTANTS and nom == "from":
        return RNatif("from", lambda args, n: F(float(deref(args[0]).v), t))
    if t == "String":
        if nom == "new":
            return RNatif("new", lambda args, n: S("", True))
        if nom == "from":
            def de(args, n):
                args_n(args, 1, "from", n)
                x = deref(args[0])
                if isinstance(x, S):
                    return S(x.s, True)
                if isinstance(x, Ch):
                    return S(str(x), True)
                raise err("E0277", "the trait bound `String: From<%s>` is not satisfied" % nom_type(args[0]), n, "", ["help: use `.to_string()`"])
            return RNatif("from", de)
        if nom == "with_capacity":
            return RNatif(nom, lambda args, n: S("", True))
        if nom == "from_utf8":
            return RNatif(nom, lambda args, n: ok(prog, S(bytes(x.v for x in deref(args[0]).items).decode(), True)))
    if t == "VecDeque":
        if nom in ("new", "with_capacity"):
            return RNatif(nom, lambda args, n: RVec([]))
        if nom == "from":
            return RNatif(nom, lambda args, n: RVec([copier(x) for x in deref(args[0]).items]))
    if t == "Vec":
        if nom in ("new", "with_capacity"):
            return RNatif(nom, lambda args, n: RVec([]))
        if nom == "from":
            return RNatif(nom, lambda args, n: RVec([copier(x) for x in deref(args[0]).items]) if not isinstance(deref(args[0]), S) else RVec([I(b, "u8") for b in deref(args[0]).s.encode()]))
    if t in ("HashMap", "BTreeMap", "HashSet", "BTreeSet"):
        ens = t.endswith("Set")
        if nom in ("new", "with_capacity"):
            return RNatif(nom, lambda args, n: RMap(t.startswith("BTree"), ens))
        if nom == "from":
            def fm(args, n):
                m = RMap(t.startswith("BTree"), ens)
                for x in deref(args[0]).items:
                    if ens:
                        m.d[cle(x)] = (x, UNIT)
                    else:
                        k, v = deref(x).items
                        m.d[cle(k)] = (k, v)
                return m
            return RNatif(nom, fm)
    if t in ("Box", "Rc", "Arc") and nom == "new":
        return RNatif("new", lambda args, n: args[0])
    if t in ("Rc", "Arc") and nom == "clone":
        return RNatif("clone", lambda args, n: deref(args[0]) if isinstance(args[0], Ref) else args[0])
    if t == "char":
        if nom == "from_digit":
            def fd(args, n):
                d, b = entier(args[0], n, "u32"), entier(args[1], n, "u32")
                if d < b:
                    return opt(prog, Ch("0123456789abcdefghijklmnopqrstuvwxyz"[d]))
                return opt(prog, None)
            return RNatif(nom, fd)
        if nom == "from_u32":
            def fu(args, n):
                v = entier(args[0], n, "u32")
                try:
                    return opt(prog, Ch(chr(v)) if not 0xD800 <= v <= 0xDFFF else None)
                except (ValueError, OverflowError):
                    return opt(prog, None)
            return RNatif(nom, fu)
        if nom == "from":
            return RNatif(nom, lambda args, n: Ch(chr(entier(args[0], n, "u8"))))
    if t == "mem" or segs[:2] == ["std", "mem"]:
        if nom == "swap":
            def sw(args, n):
                a, b = args
                x, y = a.place.get(), b.place.get()
                a.place.set(y)
                b.place.set(x)
                return UNIT
            return RNatif(nom, sw)
        if nom == "replace":
            def rp(args, n):
                a, v = args
                old = a.place.get()
                a.place.set(v)
                return old
            return RNatif(nom, rp)
        if nom == "take":
            def tk(args, n):
                old = args[0].place.get()
                x = deref(old)
                if isinstance(x, S):
                    args[0].place.set(S("", True))
                elif isinstance(x, RVec):
                    args[0].place.set(RVec([]))
                elif isinstance(x, REnum) and x.defn is prog.OPTION:
                    args[0].place.set(opt(prog, None))
                elif isinstance(x, I):
                    args[0].place.set(I(0, x.t))
                else:
                    raise err("E0277", "the trait bound `%s: Default` is not satisfied" % nom_type(x), n)
                return old
            return RNatif(nom, tk)
        if nom == "size_of":
            return RNatif(nom, lambda args, n: usize(8))
    if t == "cmp" or segs[:2] == ["std", "cmp"]:
        if nom in ("max", "min"):
            return RNatif(nom, lambda args, n: max_min(prog, nom, args, n))
        if nom == "Ordering":
            return None
    if t == "Ordering" and nom in ("Less", "Equal", "Greater"):
        return REnum(prog.ORDERING, nom)
    if t == "io" and nom == "stdin":
        return RNatif("stdin", lambda args, n: Stdin())
    if t == "process" and nom == "exit":
        def sortir(args, n):
            raise Sortie(deref(args[0]).v)
        return RNatif("exit", sortir)
    if t == "Default" and nom == "default":
        def dft(args, n):
            if hint is None:
                raise err("E0790", "cannot call associated function on trait without specifying the corresponding `impl` type", n)
            return prog.defaut_type(hint, n)
        return RNatif(nom, dft)
    if t == "iter" and nom == "repeat":
        def rep(args, n):
            v = args[0]

            def g():
                while True:
                    yield cloner(v)
            return RIter(g())
        return RNatif(nom, rep)
    if t == "thread" or t in ("Mutex", "Arc", "RefCell", "Cell", "mpsc") and nom not in ("new",):
        raise err(None, "`%s::%s` n'est pas pris en charge par l'interpréteur de Boucle (concurrence et pointeurs intelligents : à essayer avec cargo sur ta machine)" % (t, nom), node)
    if t in ("Mutex", "RefCell", "Cell"):
        raise err(None, "`%s` n'est pas pris en charge par l'interpréteur de Boucle : à essayer avec cargo sur ta machine" % t, node)
    if t == "rand" or segs[0] == "rand":
        raise err("E0433", "failed to resolve: use of unresolved module or unlinked crate `rand`", node, "use of unresolved module or unlinked crate `rand`",
                  ["help: add `rand` to the dependencies of Cargo.toml (les crates externes ne sont pas disponibles dans le navigateur)"])
    return None


def methode_speciale(prog, recv, x, nom, args, node):
    if isinstance(x, Entree):
        return methode_entree(prog, x, nom, args, node)
    return None


_ancienne = methode


def methode(prog, recv, x, nom, args, node, hint, turbo):
    if isinstance(x, Entree):
        return methode_entree(prog, x, nom, args, node)
    if isinstance(x, Stdin):
        return x.methode(prog, nom, args, node)
    return _ancienne(prog, recv, x, nom, args, node, hint, turbo)
