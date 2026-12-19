"""minirust : vérifications du compilateur, faites avant l'exécution, sur les règles que l'on apprend.

Possession (E0382 utilisation après déplacement, E0505, E0507), emprunts (E0499, E0502, E0506, E0597), mutabilité
(E0384, E0594, E0596), durées de vie (E0106, E0515), noms inconnus (E0425), variables non initialisées (E0381),
match non exhaustif (E0004), point-virgule qui annule la valeur de retour (E0308), lignes `use`.

L'analyse est volontairement prudente : quand le type d'une variable n'est pas connu, elle ne signale rien.
"""
import difflib
import re

from minirust import N, Ty, ecrire_type, err

ENTIERS = {"i8", "i16", "i32", "i64", "i128", "isize", "u8", "u16", "u32", "u64", "u128", "usize"}
COPIE_PRIM = ENTIERS | {"f32", "f64", "bool", "char", "()"}
DEPLACE_STD = {"String", "Vec", "HashMap", "HashSet", "BTreeMap", "BTreeSet", "Box", "Rc", "Arc", "VecDeque"}
MUTANTES = {"push", "push_str", "pop", "insert", "remove", "clear", "sort", "sort_by", "sort_by_key", "sort_unstable", "sort_unstable_by",
            "reverse", "truncate", "extend", "retain", "dedup", "drain", "append", "swap", "iter_mut", "get_mut", "entry", "values_mut",
            "first_mut", "last_mut", "resize", "fill", "next", "swap_remove", "insert_str", "push_back", "push_front", "pop_back", "pop_front",
            "as_mut", "get_or_insert"}
CONSOMMANTES = {"into_iter", "unwrap", "expect", "unwrap_or", "unwrap_or_else", "unwrap_or_default", "into_bytes", "into_keys", "into_values",
                "unwrap_err", "expect_err", "ok", "err", "map", "and_then", "ok_or", "ok_or_else", "map_err", "into"}
EMPRUNTANTES = {"iter", "first", "last", "get", "as_str", "as_slice", "trim", "trim_start", "trim_end", "chars", "keys", "values",
                "split_whitespace", "lines", "split", "char_indices", "bytes", "windows", "chunks", "as_ref", "as_bytes"}
EMPRUNTANTES_MUT = {"iter_mut", "get_mut", "first_mut", "last_mut", "values_mut", "as_mut"}
RESULTAT_POSSEDE = {"collect", "sum", "product", "count", "len", "to_vec", "to_string", "to_owned", "clone", "position", "any", "all", "is_empty",
                    "contains", "join", "to_uppercase", "to_lowercase", "parse", "fold", "eq", "cmp", "starts_with", "ends_with", "contains_key",
                    "is_some", "is_none", "copied", "cloned", "map_or", "for_each", "concat", "repeat", "replace", "unwrap_or_default"}
DIVERGENTES = {"panic", "todo", "unimplemented", "unreachable"}


class Var:
    __slots__ = ("id", "nom", "mut", "kind", "ty", "node", "prof", "param", "pos")

    def __init__(self, vid, nom, mut, kind, ty, node, prof, param=False):
        self.id, self.nom, self.mut, self.kind, self.ty, self.node, self.prof, self.param = vid, nom, mut, kind, ty, node, prof, param
        self.pos = pos(node)


class Emprunt:
    __slots__ = ("proprio", "mut", "pos", "fin", "ref", "node", "fin_node")

    def __init__(self, proprio, mut, p, fin, ref, node, fin_node):
        self.proprio, self.mut, self.pos, self.fin, self.ref, self.node, self.fin_node = proprio, mut, p, fin, ref, node, fin_node


def pos(n):
    return (getattr(n, "line", 0) or 0, getattr(n, "col", 0) or 0)


def enfants(n):
    """Sous-nœuds d'un nœud (expressions, instructions, blocs, motifs)."""
    for k, v in n.__dict__.items():
        if k in ("k", "line", "col", "longueur", "fin_line", "fin_col", "label", "nom", "op", "v", "suf", "segs", "turbo", "mut", "incl", "delim", "pv", "move"):
            continue
        if isinstance(v, N):
            yield v
        elif isinstance(v, (list, tuple)):
            for x in v:
                if isinstance(x, N):
                    yield x
                elif isinstance(x, (list, tuple)):
                    for y in x:
                        if isinstance(y, N):
                            yield y


def occurrences(n, acc):
    """(nom, position) de chaque chemin à un segment et de chaque nom capturé dans une chaîne de format."""
    if n.k == "path" and len(n.segs) == 1:
        acc.append((n.segs[0], pos(n)))
    if n.k == "macro" and n.args and n.args[0].k == "str":
        for nom in re.findall(r"(?<!\{)\{([A-Za-z_]\w*)(?=[}:])", n.args[0].v):
            acc.append((nom, pos(n)))
    if n.k == "structlit":
        for nom, e, tok in n.champs:
            occurrences(e, acc)
        if n.base is not None:
            occurrences(n.base, acc)
        return
    for c in enfants(n):
        occurrences(c, acc)


def diverge(n):
    if n is None:
        return False
    k = n.k
    if k in ("return", "break", "continue"):
        return True
    if k == "macro" and n.nom in DIVERGENTES:
        return True
    if k == "call" and n.f.k == "path" and n.f.segs[-1] == "exit" and "process" in n.f.segs:
        return True
    if k == "expr":
        return diverge(n.e)
    if k == "block":
        if n.queue is not None and diverge(n.queue):
            return True
        return any(diverge(s) for s in n.stmts)
    if k == "if":
        return n.non is not None and diverge(n.oui) and diverge(n.non)
    if k == "iflet":
        return n.non is not None and diverge(n.oui) and diverge(n.non)
    if k == "match":
        return bool(n.bras) and all(diverge(c) for _, _, c, _ in n.bras)
    if k == "loop":
        return not contient_break(n.corps, n.label, 0)
    return False


def contient_break(n, label, prof):
    if n.k == "break" and (n.label is None and prof == 0 or n.label is not None and n.label == label):
        return True
    if n.k == "closure":
        return False
    for c in enfants(n):
        p = prof + (1 if c.k in ("loop", "while", "whilelet", "for") else 0)
        if contient_break(c, label, p):
            return True
    return False


def type_contient_ref_sans_vie(t):
    if t is None:
        return None
    if t.k == "ref":
        if t.vie is None:
            return t
        return type_contient_ref_sans_vie(t.inner)
    for a in list(t.args or []) + list(t.elems or []) + ([t.inner] if t.inner is not None else []):
        r = type_contient_ref_sans_vie(a)
        if r is not None:
            return r
    return None


def compte_refs(t):
    if t is None:
        return 0
    n = 1 if t.k == "ref" else 0
    for a in list(t.args or []) + list(t.elems or []) + ([t.inner] if t.inner is not None else []):
        n += compte_refs(a)
    return n


class Verif:
    def __init__(self, prog):
        self.prog = prog
        self.n = 0
        self.methodes = {}
        for d in prog.types.values():
            for f in list(d.methodes.values()) + [g for fs in d.traits.values() for g in fs.values()]:
                if f.k == "fn":
                    self.methodes.setdefault(f.nom, set()).add(f.recepteur[0] if f.recepteur else "assoc")
        for tr in prog.traits.values():
            for f in tr.fns:
                self.methodes.setdefault(f.nom, set()).add(f.recepteur[0] if f.recepteur else "assoc")

    # ---------------------------------------------------------- types
    def genre_type(self, t, gen=()):
        if t is None:
            return "?"
        if t.k == "ref":
            return "mutref" if t.mut else "ref"
        if t.k == "tuple":
            ks = [self.genre_type(x, gen) for x in t.elems]
            if not ks or all(k in ("copy", "ref") for k in ks):
                return "copy"
            return "move" if "move" in ks else "?"
        if t.k == "array":
            k = self.genre_type(t.inner, gen)
            return "copy" if k in ("copy", "ref") else k
        if t.k in ("impl", "dyn"):
            return "move"
        if t.k == "fn":
            return "copy"
        if t.k != "path":
            return "?"
        nom = t.nom
        if nom in self.prog.alias:
            return self.genre_type(self.prog.alias[nom], gen)
        if nom in COPIE_PRIM:
            return "copy"
        if nom in DEPLACE_STD:
            return "move"
        if nom in ("Option", "Result"):
            ks = [self.genre_type(a, gen) for a in t.args]
            if ks and all(k in ("copy", "ref") for k in ks):
                return "copy" if nom == "Option" or len(ks) == 2 else "?"
            return "move" if "move" in ks else "?"
        d = self.prog.types.get(nom)
        if d is not None and d.genre in ("struct", "enum"):
            return "copy" if "Copy" in d.derive else "move"
        if nom == "Self" and self.impl_type:
            d = self.prog.types.get(self.impl_type)
            if d is not None:
                return "copy" if "Copy" in d.derive else "move"
        for g, bornes in gen:
            if g == nom:
                return "copy" if any(b.split("<")[0] in ("Copy",) for b in bornes) else "move"
        return "?"

    def type_expr(self, e, scopes):
        """(genre, nom du type) d'une expression d'initialisation, quand on peut le savoir."""
        k = e.k
        if k in ("int", "float", "bool", "char"):
            if k in ("int", "float"):
                return "copy", e.suf or ("i32" if k == "int" else "f64")
            return "copy", k
        if k == "str":
            return "copy", "&str"
        if k == "ref":
            return ("mutref" if e.mut else "ref"), None
        if k == "paren":
            return self.type_expr(e.e, scopes)
        if k == "path" and len(e.segs) == 1:
            v = self.chercher(e.segs[0])
            if v is not None:
                return v.kind, v.ty
            d = self.prog.types.get(e.segs[0])
            if d is not None and d.genre == "struct":
                return ("copy" if "Copy" in d.derive else "move"), d.nom
            return "?", None
        if k == "structlit":
            nom = e.chemin.segs[-1]
            if nom == "Self":
                nom = self.impl_type
            if len(e.chemin.segs) >= 2:
                nom = e.chemin.segs[-2]
            d = self.prog.types.get(nom)
            if d is not None:
                return ("copy" if "Copy" in d.derive else "move"), nom
            return "?", None
        if k == "macro":
            if e.nom in ("vec", "format"):
                if e.nom == "format":
                    return "move", "String"
                elem = e.args[0] if e.args else (e.rep[0] if getattr(e, "rep", None) else None)
                t = self.type_expr(elem, scopes)[1] if elem is not None else None
                return "move", "Vec<%s>" % (t if t and t != "&str" else "&str" if t == "&str" else "_")
            return "?", None
        if k == "tuple":
            ks = [self.type_expr(x, scopes)[0] for x in e.elems]
            return ("copy" if all(x in ("copy", "ref") for x in ks) else "move" if "move" in ks else "?"), None
        if k == "array":
            if e.elems:
                g = self.type_expr(e.elems[0], scopes)[0]
                return (g if g != "ref" else "copy"), None
            return "?", None
        if k == "call" and e.f.k == "path":
            segs = e.f.segs
            if len(segs) >= 2:
                t = segs[-2]
                if t == "Self":
                    t = self.impl_type
                if t in DEPLACE_STD:
                    return "move", t
                d = self.prog.types.get(t)
                if d is not None and d.genre == "enum" and any(v[0] == segs[-1] for v in d.variantes):
                    return ("copy" if "Copy" in d.derive else "move"), t
                if d is not None:
                    f = d.methodes.get(segs[-1])
                    if f is not None and f.k == "fn" and f.ret is not None:
                        if f.ret.k == "path" and f.ret.nom == "Self":
                            return ("copy" if "Copy" in d.derive else "move"), t
                        return self.genre_type(f.ret), ecrire_type(f.ret)
                return "?", None
            nom = segs[0]
            if nom in ("Some", "Ok", "Err") and e.args:
                g, t = self.type_expr(e.args[0], scopes)
                return (g if g != "ref" else "copy"), None
            f = self.prog.fns.get(nom)
            if f is not None and self.chercher(nom) is None:
                return (self.genre_type(f.ret, f.gen) if f.ret is not None else "copy"), ecrire_type(f.ret) if f.ret is not None else "()"
            d = self.prog.types.get(nom)
            if d is not None and d.genre == "struct":
                return ("copy" if "Copy" in d.derive else "move"), nom
            return "?", None
        if k == "method":
            n = e.nom
            if n in ("to_string", "to_owned", "to_uppercase", "to_lowercase", "repeat", "replace", "join", "concat", "to_vec", "into_owned"):
                return "move", "String" if n != "to_vec" else "Vec<_>"
            if n == "clone":
                return self.type_expr(e.e, scopes)
            if n in ("len", "count", "is_empty", "contains", "starts_with", "ends_with", "is_some", "is_none", "is_ok", "is_err", "contains_key"):
                return "copy", "usize" if n in ("len", "count") else "bool"
            if n == "collect" and e.turbo:
                return self.genre_type(e.turbo[0]), ecrire_type(e.turbo[0])
            return "?", None
        if k == "bin":
            if e.op in ("==", "!=", "<", ">", "<=", ">=", "&&", "||"):
                return "copy", "bool"
            g, t = self.type_expr(e.a, scopes)
            if e.op == "+" and t == "String":
                return "move", "String"
            if g == "copy":
                return "copy", t
            return "?", None
        if k == "unary":
            if e.op in ("-", "!"):
                return self.type_expr(e.e, scopes)
            return "?", None
        if k == "cast":
            return "copy", ecrire_type(e.ty)
        if k == "closure":
            return "?", None
        return "?", None

    # ---------------------------------------------------------- portées
    def chercher(self, nom):
        for s in reversed(self.scopes):
            if nom in s:
                return s[nom]
        return None

    def declarer(self, nom, mut, kind, ty, node, param=False):
        self.n += 1
        v = Var(self.n, nom, mut, kind, ty, node, len(self.scopes), param)
        self.scopes[-1][nom] = v
        self.toutes.append(v)
        return v

    def derniere_utilisation(self, v):
        """Dernière position où le nom de la variable est utilisé, avant qu'une autre déclaration ne le masque."""
        fin = None
        masque = None
        for nom, p in self.decls:
            if nom == v.nom and p > v.pos and (masque is None or p < masque):
                masque = p
        for nom, p in self.occ:
            if nom == v.nom and p > v.pos and (masque is None or p < masque):
                if fin is None or p > fin:
                    fin = p
        return fin

    # ---------------------------------------------------------- vérification d'ensemble
    def tout(self):
        self.imports()
        for d in self.prog.types.values():
            if d.node is not None and d.genre == "struct" and getattr(d.node, "champs", None):
                for c, t in d.node.champs:
                    r = type_contient_ref_sans_vie(t)
                    if r is not None:
                        raise err("E0106", "missing lifetime specifier", getattr(r, "tok", d.node), "expected named lifetime parameter",
                                  ["help: consider introducing a named lifetime parameter:\n  struct %s<'a> { %s: &'a %s, … }" % (d.nom, c, ecrire_type(r.inner))])
        for f, impl_type in self.fonctions():
            self.impl_type = impl_type
            self.fonction(f)

    def fonctions(self):
        vus = set()
        for f in self.prog.fns.values():
            if id(f) not in vus:
                vus.add(id(f))
                yield f, None
        for d in self.prog.types.values():
            for f in list(d.methodes.values()) + [g for fs in d.traits.values() for g in fs.values()]:
                if f.k == "fn" and id(f) not in vus and f.corps is not None:
                    vus.add(id(f))
                    yield f, getattr(f, "impl_type", d.nom)
        for tr in self.prog.traits.values():
            for f in tr.fns:
                if f.corps is not None and id(f) not in vus:
                    vus.add(id(f))
                    yield f, None

    def imports(self):
        variantes, fonctions = {}, {}
        for it in self.prog.items:
            if it.k == "item":
                it = it.item
            if it.k != "use":
                continue
            for chemin in deplier_use(it.chemin):
                if not chemin:
                    continue
                dernier = chemin[-1]
                if dernier == "*" and len(chemin) >= 2:
                    e = chemin[-2]
                    d = self.prog.types.get(e)
                    if d is not None and d.genre == "enum":
                        for v in d.variantes:
                            variantes[v[0]] = e
                    continue
                if len(chemin) >= 2 and chemin[-2] in self.prog.types and self.prog.types[chemin[-2]].genre == "enum":
                    variantes[dernier] = chemin[-2]
                    continue
                fonctions[dernier] = True
        self.prog.imports_variantes = variantes
        self.prog.imports_fonctions = fonctions
        self.importes = set(variantes) | set(fonctions)

    def fonction(self, f):
        self.scopes = [{}]
        self.toutes = []
        self.deplaces = {}
        self.emprunts = []
        self.fn = f
        self.occ, self.decls = [], []
        occurrences(f.corps, self.occ)
        self.collecter_decls(f.corps)
        self.signature(f)
        if f.recepteur is not None:
            genre = {"ref": "ref", "mut": "mutref", "valeur": "move"}[f.recepteur[0]]
            d = self.prog.types.get(self.impl_type or "")
            if genre == "move" and d is not None and "Copy" in d.derive:
                genre = "copy"
            self.declarer("self", f.recepteur[1], genre, self.impl_type, f, param=True)
        for pat, ty, tok in f.params:
            self.motif(pat, self.genre_type(ty, f.gen), ecrire_type(ty), param=True)
        self.dans_boucle = 0
        self.bloc(f.corps)
        self.point_virgule(f)
        self.reference_locale(f)

    def collecter_decls(self, n):
        if n.k == "let":
            for p in self.liaisons(n.pat):
                self.decls.append((p.nom, pos(n)))
        for c in enfants(n):
            self.collecter_decls(c)

    def liaisons(self, p):
        if p is None:
            return []
        if p.k == "p_bind":
            return [p] + self.liaisons(p.sub)
        out = []
        for c in enfants(p):
            out += self.liaisons(c)
        return out

    def signature(self, f):
        r = type_contient_ref_sans_vie(f.ret)
        if r is not None and (f.recepteur is None or f.recepteur[0] == "valeur"):
            refs = [(pat, ty) for pat, ty, _ in f.params if compte_refs(ty)]
            n = sum(compte_refs(ty) for _, ty, _ in f.params)
            if n != 1:
                if n == 0:
                    notes = ["help: this function's return type contains a borrowed value, but there is no value for it to be borrowed from",
                             "help: consider returning an owned value instead: `%s`" % ecrire_type(r.inner).replace("str", "String")]
                else:
                    noms = [p.nom for p, _ in refs if p.k == "p_bind"]
                    notes = ["help: this function's return type contains a borrowed value, but the signature does not say whether it is borrowed from %s"
                             % " or ".join("`%s`" % x for x in noms),
                             "help: consider introducing a named lifetime parameter: fn %s<'a>(…: &'a …) -> &'a …" % f.nom]
                raise err("E0106", "missing lifetime specifier", getattr(r, "tok", f), "expected named lifetime parameter", notes)
        if f.recepteur is None and getattr(f, "impl_type", None) is None:
            for t in [ty for _, ty, _ in f.params] + [f.ret]:
                for vie, node in vies_utilisees(t):
                    if vie not in f.vies and vie not in ("static", "_"):
                        raise err("E0261", "use of undeclared lifetime name `'%s`" % vie, node, "undeclared lifetime",
                                  ["help: consider introducing lifetime `'%s` here: `%s<'%s>`" % (vie, f.nom, vie)])

    def point_virgule(self, f):
        if f.ret is None or ecrire_type(f.ret) in ("()",) or f.ret.k == "path" and f.ret.nom == "!":
            return
        b = f.corps
        if b.queue is not None or diverge(b):
            return
        attendu = ecrire_type(f.ret)
        if b.stmts and b.stmts[-1].k == "expr" and b.stmts[-1].pv:
            dernier = b.stmts[-1].e
            raise err("E0308", "mismatched types", f.ret, "expected `%s`, found `()`" % attendu,
                      ["note: implicitly returns `()` as its body has no tail or `return` expression",
                       "help: remove this semicolon to return this value (ligne %d)" % dernier.line])
        raise err("E0308", "mismatched types", f.ret, "expected `%s`, found `()`" % attendu,
                  ["note: implicitly returns `()` as its body has no tail or `return` expression"])

    def reference_locale(self, f):
        if f.ret is None or f.ret.k != "ref":
            return
        params = {p.nom for pat, _, _ in f.params for p in self.liaisons(pat)} | {"self"}

        def examine(e):
            if e is None:
                return
            if e.k == "ref" and e.e.k == "path" and len(e.e.segs) == 1 and e.e.segs[0] not in params and e.e.segs[0] not in self.prog.consts:
                raise err("E0515", "cannot return reference to local variable `%s`" % e.e.segs[0], e, "returns a reference to data owned by the current function")
            if e.k == "method" and e.nom in ("as_str", "as_slice", "trim", "iter") and e.e.k == "path" and len(e.e.segs) == 1 and e.e.segs[0] not in params:
                raise err("E0515", "cannot return value referencing local variable `%s`" % e.e.segs[0], e, "returns a value referencing data owned by the current function")
            if e.k == "ref" and e.e.k == "macro" or e.k == "ref" and e.e.k == "call" and e.e.f.k == "path" and e.e.f.segs[-1] in ("from", "new"):
                raise err("E0515", "cannot return reference to temporary value", e, "returns a reference to data owned by the current function")
        examine(f.corps.queue)
        for r in self.retours(f.corps):
            examine(r.e)

    def retours(self, n):
        if n.k == "return":
            yield n
        if n.k == "closure":
            return
        for c in enfants(n):
            yield from self.retours(c)

    # ---------------------------------------------------------- instructions
    def bloc(self, b):
        self.scopes.append({})
        for st in b.stmts:
            self.instr(st)
        if b.queue is not None:
            self.expr(b.queue, "move")
        fin = (getattr(b, "fin_line", 0) or 0, getattr(b, "fin_col", 0) or 0)
        self.fin_portee(self.scopes[-1], fin, b)
        self.scopes.pop()

    def fin_portee(self, scope, fin, b):
        for v in scope.values():
            for e in self.emprunts:
                if e.proprio is v and e.ref is not None and e.ref.prof < v.prof:
                    der = self.derniere_utilisation(e.ref)
                    if der is not None and der > fin:
                        raise err("E0597", "`%s` does not live long enough" % v.nom, e.node, "borrowed value does not live long enough",
                                  ["note: `%s` dropped here while still borrowed (ligne %d)" % (v.nom, fin[0]),
                                   "note: borrow later used here (ligne %d)" % der[0]])

    def instr(self, st):
        k = st.k
        if k == "let":
            kind, ty = "?", None
            if st.init is not None:
                self.expr(st.init, "move")
                kind, ty = self.type_expr(st.init, self.scopes)
            if st.ty is not None:
                kind, ty = self.genre_type(st.ty, self.fn.gen), ecrire_type(st.ty)
            if st.init is not None and st.init.k == "unary" and st.init.op == "*" and st.init.e.k == "path" and len(st.init.e.segs) == 1:
                src = self.chercher(st.init.e.segs[0])
                interne = None
                if src is not None and src.ty and src.ty.startswith("&"):
                    interne = src.ty.lstrip("&").replace("mut ", "", 1)
                if kind == "move" or interne and self.genre_type(Ty("path", nom=interne.split("<")[0], args=[])) == "move":
                    nom = st.init.e.segs[0]
                    raise err("E0507", "cannot move out of `*%s` which is behind a shared reference" % nom, st.init,
                              "move occurs because `*%s` has type `%s`, which does not implement the `Copy` trait" % (nom, ty or interne or "…"),
                              ["help: consider removing the dereference here, or cloning: `%s.clone()`" % nom])
            if st.sinon is not None:
                self.bloc(st.sinon)
            sources = self.sources_emprunt(st.init) if st.init is not None else []
            vs = self.motif(st.pat, kind, ty, init=st.init is not None)
            if len(vs) == 1:
                self.enregistrer_emprunt(vs[0], st.init, sources)
            return
        if k == "expr":
            self.expr(st.e, "read")
            return

    def motif(self, p, kind, ty, param=False, init=True, deplacer=False):
        """Déclare les variables d'un motif. Renvoie les variables créées."""
        out = []
        for b in self.liaisons(p):
            k = kind if p.k == "p_bind" else ("ref" if b.ref else "?")
            if b.ref:
                k = "mutref" if b.mut else "ref"
            v = self.declarer(b.nom, b.mut, k, ty if p.k == "p_bind" else None, b, param)
            if not init:
                self.deplaces[v.id] = ("init", b, False)
            out.append(v)
        return out

    def enregistrer_emprunt(self, v, init, sources):
        """let r = &x ; let r = x.iter() … : r emprunte x tant que r est utilisée."""
        for proprio, mut, node in sources:
            fin = self.derniere_utilisation(v)
            if fin is None or proprio is v:
                continue
            self.emprunts.append(Emprunt(proprio, mut, pos(init), fin, v, node, None))

    def sources_emprunt(self, e):
        k = e.k
        if k == "ref":
            racine = self.racine(e.e)
            if racine is not None and racine.kind not in ("ref", "mutref"):
                return [(racine, e.mut, e)]
            return []
        if k == "paren":
            return self.sources_emprunt(e.e)
        if k == "method":
            chaine = []
            x = e
            while x.k == "method":
                chaine.append(x.nom)
                x = x.e
            if any(n in RESULTAT_POSSEDE for n in chaine):
                return []
            premier = chaine[-1]
            if premier in ("chars", "bytes", "char_indices", "len", "is_empty") or "map" in chaine or "filter_map" in chaine:
                return []
            racine = self.racine(x)
            if racine is not None and racine.kind not in ("ref", "mutref") and racine.kind != "copy":
                if premier in EMPRUNTANTES:
                    return [(racine, False, e)]
                if premier in EMPRUNTANTES_MUT:
                    return [(racine, True, e)]
            return []
        if k == "call" and e.f.k == "path" and len(e.f.segs) == 1:
            f = self.prog.fns.get(e.f.segs[0])
            if f is not None and f.ret is not None and f.ret.k == "ref":
                out = []
                for a in e.args:
                    out += self.sources_emprunt(a)
                return out
        return []

    def racine(self, e):
        while e.k in ("field", "index", "paren"):
            e = e.e
        if e.k == "path" and len(e.segs) == 1:
            return self.chercher(e.segs[0])
        return None

    # ---------------------------------------------------------- expressions
    def utiliser(self, v, ctx, node):
        """ctx : move, read, borrow, mutborrow, write."""
        etat = self.deplaces.get(v.id)
        if etat is not None and ctx != "write":
            genre, ou, boucle = etat
            if genre == "init":
                raise err("E0381", "used binding `%s` isn't initialized" % v.nom, node, "`%s` used here but it isn't initialized" % v.nom,
                          ["help: consider assigning a value: `let %s = …;`" % v.nom])
            emprunt = ctx in ("borrow", "mutborrow", "read")
            notes = []
            if v.ty:
                notes.append("note: move occurs because `%s` has type `%s`, which does not implement the `Copy` trait" % (v.nom, v.ty))
            notes.append(("note: value moved here, in previous iteration of loop (ligne %d)" if boucle else "note: value moved here (ligne %d)") % ou.line)
            if genre == "for":
                notes.append("note: `%s` moved due to this implicit call to `.into_iter()` ; help: consider iterating over a slice of the `%s`'s content to avoid moving into the `for` loop: `&%s`" % (v.nom, v.ty or "Vec", v.nom))
            elif genre == "partiel":
                notes.append("note: value partially moved by the binding in the pattern ; help: borrow this binding in the pattern to avoid moving the value: `ref` or match on `&%s`" % v.nom)
            else:
                notes.append("help: consider cloning the value if the performance cost is acceptable: `%s.clone()`" % v.nom)
            raise err("E0382", ("borrow of moved value: `%s`" if emprunt else "use of moved value: `%s`") % v.nom, node,
                      "value %s here after %smove" % ("borrowed" if emprunt else "used", "partial " if genre == "partiel" else ""), notes)
        p = pos(node)
        for e in self.emprunts:
            if e.proprio is not v or not (e.pos < p <= e.fin):
                continue
            if e.ref is not None and node is e.node:
                continue
            quand = "(ligne %d)" % e.fin[0]
            if ctx == "move" and v.kind == "move":
                raise err("E0505", "cannot move out of `%s` because it is borrowed" % v.nom, node, "move out of `%s` occurs here" % v.nom,
                          ["note: borrow of `%s` occurs here (ligne %d)" % (v.nom, e.pos[0]), "note: borrow later used here %s" % quand])
            if ctx == "write":
                raise err("E0506", "cannot assign to `%s` because it is borrowed" % v.nom, node, "`%s` is assigned to here but it was already borrowed" % v.nom,
                          ["note: `%s` is borrowed here (ligne %d)" % (v.nom, e.pos[0]), "note: borrow later used here %s" % quand])
            if ctx == "mutborrow":
                if e.mut:
                    raise err("E0499", "cannot borrow `%s` as mutable more than once at a time" % v.nom, node, "second mutable borrow occurs here",
                              ["note: first mutable borrow occurs here (ligne %d)" % e.pos[0], "note: first borrow later used here %s" % quand])
                raise err("E0502", "cannot borrow `%s` as mutable because it is also borrowed as immutable" % v.nom, node, "mutable borrow occurs here",
                          ["note: immutable borrow occurs here (ligne %d)" % e.pos[0], "note: immutable borrow later used here %s" % quand])
            if e.mut and ctx in ("borrow", "read", "move"):
                if ctx == "read" and v.kind == "copy":
                    raise err("E0503", "cannot use `%s` because it was mutably borrowed" % v.nom, node, "use of borrowed `%s`" % v.nom,
                              ["note: `%s` is borrowed here (ligne %d)" % (v.nom, e.pos[0]), "note: borrow later used here %s" % quand])
                raise err("E0502", "cannot borrow `%s` as immutable because it is also borrowed as mutable" % v.nom, node, "immutable borrow occurs here",
                          ["note: mutable borrow occurs here (ligne %d)" % e.pos[0], "note: mutable borrow later used here %s" % quand])
        if ctx == "move" and v.kind == "move":
            self.deplaces[v.id] = ("move", node, False)

    def deplacer_genre(self, v, genre, node):
        if v.kind == "move":
            self.deplaces[v.id] = (genre, node, False)

    def nom_inconnu(self, nom, node, fonction=False):
        connus = [x for s in self.scopes for x in s]
        proches = difflib.get_close_matches(nom, connus, 1, 0.7)
        notes = ["help: a local variable with a similar name exists: `%s`" % proches[0]] if proches else []
        if fonction:
            raise err("E0425", "cannot find function `%s` in this scope" % nom, node, "not found in this scope", notes)
        raise err("E0425", "cannot find value `%s` in this scope" % nom, node, "not found in this scope", notes)

    def chemin(self, e, ctx):
        nom = e.segs[0]
        if len(e.segs) > 1:
            return
        v = self.chercher(nom)
        if v is not None:
            self.utiliser(v, ctx, e)
            return
        p = self.prog
        if nom in p.fns or nom in p.consts or nom in p.types or nom in self.importes or nom in ("Some", "None", "Ok", "Err", "drop", "self", "Self", "_"):
            if nom == "self":
                raise err("E0424", "expected value, found module `self`", e, "`self` value is a keyword only available in methods with a `self` parameter")
            return
        if nom in ("Less", "Equal", "Greater") and "Ordering" in self.importes:
            return
        self.nom_inconnu(nom, e)

    def expr(self, e, ctx="read"):
        k = e.k
        m = getattr(self, "x_" + k, None)
        if m is not None:
            return m(e, ctx)
        for c in enfants(e):
            self.expr(c, "read")

    def x_path(self, e, ctx):
        self.chemin(e, ctx)

    def x_int(self, e, ctx):
        pass

    x_float = x_str = x_char = x_bool = x_int

    def x_paren(self, e, ctx):
        self.expr(e.e, ctx)

    def x_field(self, e, ctx):
        r = self.racine(e)
        if ctx == "move" and r is not None and e.e.k == "path":
            ty_champ = self.type_champ(r, e.nom)
            if ty_champ is not None and self.genre_type(ty_champ) == "move" and r.kind in ("ref", "mutref"):
                raise err("E0507", "cannot move out of `%s.%s` which is behind a %s reference" % (r.nom, e.nom, "shared" if r.kind == "ref" else "mutable"), e,
                          "move occurs because `%s.%s` has type `%s`, which does not implement the `Copy` trait" % (r.nom, e.nom, ecrire_type(ty_champ)),
                          ["help: consider borrowing here: `&%s.%s`, or cloning: `%s.%s.clone()`" % (r.nom, e.nom, r.nom, e.nom)])
        self.expr(e.e, "read")

    def type_champ(self, v, champ):
        nom = v.ty
        if nom is None:
            return None
        nom = nom.lstrip("&").replace("mut ", "")
        d = self.prog.types.get(nom.split("<")[0])
        if d is None or not d.champs:
            return None
        return dict(d.champs).get(champ)

    def x_index(self, e, ctx):
        r = self.racine(e)
        if ctx == "move" and r is not None and e.e.k == "path" and r.ty and e.idx.k != "range":
            m = re.match(r"^&?(?:mut )?(Vec|\[)<?(.+?)>?(?:; \d+\])?$", r.ty)
            if m:
                elem = m.group(2).rstrip(">")
                if elem in DEPLACE_STD or elem.split("<")[0] in DEPLACE_STD or elem in self.prog.types and "Copy" not in self.prog.types[elem].derive:
                    raise err("E0507", "cannot move out of index of `%s`" % r.ty.lstrip("&"), e, "move occurs because value has type `%s`, which does not implement the `Copy` trait" % elem,
                              ["help: consider borrowing here: `&%s`, or cloning: `.clone()`" % "…"])
        self.expr(e.e, "read")
        self.expr(e.idx, "read")

    def x_ref(self, e, ctx):
        inner = e.e
        r = self.racine(inner)
        if r is not None:
            if e.mut:
                self.exiger_mut(r, inner, e)
            base = inner
            while base.k in ("field", "index", "paren"):
                if base.k == "index":
                    self.expr(base.idx, "read")
                base = base.e
            self.utiliser(r, "mutborrow" if e.mut else "borrow", e)
            return
        self.expr(inner, "read")

    def exiger_mut(self, v, cible, node, assign=False, methode=None):
        if v.mut or v.kind in ("mutref", "?"):
            return
        if v.kind == "ref" and v.nom != "_":
            if cible.k == "path" and not methode and not assign:
                return
            quoi = texte(cible)
            if assign:
                raise err("E0594", "cannot assign to `%s`, which is behind a `&` reference" % quoi, node, "`%s` is a `&` reference, so the data it refers to cannot be written" % v.nom,
                          ["help: consider changing this to be a mutable reference: `&mut %s`" % (v.ty.lstrip("&") if v.ty else "…")])
            raise err("E0596", "cannot borrow `%s` as mutable, as it is behind a `&` reference" % ("*" + v.nom if cible.k == "path" else quoi), node,
                      "`%s` is a `&` reference, so the data it refers to cannot be borrowed as mutable" % v.nom,
                      ["help: consider changing this to be a mutable reference: `&mut %s`" % (v.ty.lstrip("&") if v.ty else "…")])
        if v.kind == "ref":
            return
        if assign:
            raise err("E0594", "cannot assign to `%s`, as `%s` is not declared as mutable" % (texte(cible), v.nom), node, "cannot assign",
                      ["help: consider changing this to be mutable: `mut %s`" % v.nom])
        raise err("E0596", "cannot borrow `%s` as mutable, as it is not declared as mutable" % texte(cible), node, "cannot borrow as mutable",
                  ["help: consider changing this to be mutable: `mut %s`" % v.nom])

    def x_unary(self, e, ctx):
        self.expr(e.e, "read")

    def x_cast(self, e, ctx):
        self.expr(e.e, "read")

    def x_bin(self, e, ctx):
        if e.op == "+" and e.a.k == "path" and len(e.a.segs) == 1:
            v = self.chercher(e.a.segs[0])
            if v is not None and v.ty == "String":
                self.utiliser(v, "move", e.a)
                self.expr(e.b, "read")
                return
        self.expr(e.a, "read")
        self.expr(e.b, "read")

    def x_assign(self, e, ctx):
        self.expr(e.e, "move")
        c = e.cible
        if c.k == "path" and len(c.segs) == 1:
            if c.segs[0] == "_":
                return
            v = self.chercher(c.segs[0])
            if v is None:
                self.nom_inconnu(c.segs[0], c)
            etat = self.deplaces.get(v.id)
            if e.op != "=":
                self.utiliser(v, "read", c)
            if not v.mut and v.kind != "mutref":
                if etat is None or etat[0] != "init" or e.op != "=":
                    raise err("E0384", "cannot assign twice to immutable variable `%s`" % v.nom, e, "cannot assign twice to immutable variable",
                              ["help: consider making this binding mutable: `mut %s`" % v.nom])
            self.utiliser(v, "write", c)
            if e.op == "=":
                self.deplaces.pop(v.id, None)
                if len(self.scopes) and v.kind in ("ref", "mutref", "?"):
                    for proprio, mut, node in self.sources_emprunt(e.e):
                        fin = self.derniere_utilisation_apres(v, pos(e))
                        if fin is not None:
                            self.emprunts.append(Emprunt(proprio, mut, pos(e), fin, v, node, None))
            return
        if c.k == "unary" and c.op == "*":
            r = self.racine(c.e)
            if r is not None and r.kind == "ref":
                raise err("E0594", "cannot assign to `*%s`, which is behind a `&` reference" % r.nom, e, "`%s` is a `&` reference, so the data it refers to cannot be written" % r.nom,
                          ["help: consider changing this to be a mutable reference: `&mut …`"])
            self.expr(c.e, "read")
            return
        r = self.racine(c)
        if r is not None:
            self.exiger_mut(r, c, e, assign=c.k == "field")
            if c.k == "index" and not r.mut and r.kind not in ("mutref", "?", "ref"):
                raise err("E0596", "cannot borrow `%s` as mutable, as it is not declared as mutable" % r.nom, e, "cannot borrow as mutable",
                          ["help: consider changing this to be mutable: `mut %s`" % r.nom])
            base = c
            while base.k in ("field", "index", "paren"):
                if base.k == "index":
                    self.expr(base.idx, "read")
                base = base.e
            self.utiliser(r, "write" if r.kind not in ("ref", "mutref") else "read", c)
            return
        self.expr(c, "read")

    def derniere_utilisation_apres(self, v, p):
        fin = None
        for nom, q in self.occ:
            if nom == v.nom and q > p and (fin is None or q > fin):
                fin = q
        return fin

    def x_method(self, e, ctx):
        r = e.e
        nom = e.nom
        recepteurs = self.methodes.get(nom)
        consomme = nom in CONSOMMANTES or recepteurs == {"valeur"}
        mutante = nom in MUTANTES or recepteurs == {"mut"}
        if nom in ("map", "and_then", "ok", "err") and r.k == "path":
            v = self.chercher(r.segs[0]) if len(r.segs) == 1 else None
            consomme = v is not None and v.ty is not None and v.ty.startswith(("Option", "Result"))
        if r.k == "path" and len(r.segs) == 1:
            v = self.chercher(r.segs[0])
            if v is not None:
                if mutante and not consomme:
                    self.exiger_mut(v, r, e, methode=nom)
                self.utiliser(v, "move" if consomme else "mutborrow" if mutante and v.kind not in ("mutref",) else "borrow", r)
            else:
                self.chemin(r, "read")
        elif r.k in ("field", "index"):
            v = self.racine(r)
            if v is not None and mutante:
                self.exiger_mut(v, r, e, methode=nom)
            self.expr(r, "read")
        else:
            self.expr(r, "read")
        for a in e.args:
            self.expr(a, "move")

    def x_call(self, e, ctx):
        f = e.f
        if f.k == "path" and len(f.segs) == 1:
            nom = f.segs[0]
            v = self.chercher(nom)
            if v is not None:
                self.utiliser(v, "borrow", f)
            elif not (nom in self.prog.fns or nom in self.prog.types or nom in ("Some", "Ok", "Err", "drop", "Box") or nom in self.importes):
                self.nom_inconnu(nom, f, fonction=True)
        elif f.k != "path":
            self.expr(f, "read")
        for a in e.args:
            self.expr(a, "move")

    def x_macro(self, e, ctx):
        for a in e.args:
            if a.k == "nomme":
                self.expr(a.e, "borrow")
            else:
                self.expr(a, "borrow" if e.nom not in ("vec", "dbg") else "move")
        if e.args and e.args[0].k == "str" and e.nom in ("println", "print", "eprintln", "eprint", "format", "panic", "write", "writeln", "assert", "assert_eq", "assert_ne"):
            nommes = {a.nom for a in e.args if a.k == "nomme"}
            for nom in re.findall(r"(?<!\{)\{([A-Za-z_]\w*)(?=[}:])", e.args[0].v):
                if nom in nommes:
                    continue
                v = self.chercher(nom)
                if v is not None:
                    self.utiliser(v, "borrow", e)
                elif nom not in self.prog.consts:
                    raise err("E0425", "cannot find value `%s` in this scope" % nom, e.args[0], "not found in this scope")
        if getattr(e, "rep", None):
            self.expr(e.rep[0], "move")
            self.expr(e.rep[1], "read")
        if e.nom == "matches" and getattr(e, "pat", None) is not None:
            self.scopes.append({})
            self.motif(e.pat, "?", None)
            if e.garde is not None:
                self.expr(e.garde, "read")
            self.scopes.pop()

    def x_nomme(self, e, ctx):
        self.expr(e.e, ctx)

    def x_structlit(self, e, ctx):
        for nom, x, tok in e.champs:
            self.expr(x, "move")
        if e.base is not None:
            self.expr(e.base, "read")

    def x_tuple(self, e, ctx):
        for x in e.elems:
            self.expr(x, "move")

    def x_array(self, e, ctx):
        for x in e.elems:
            self.expr(x, "move")

    def x_arrayrep(self, e, ctx):
        self.expr(e.e, "move")
        self.expr(e.n, "read")

    def x_range(self, e, ctx):
        for x in (e.a, e.b):
            if x is not None:
                self.expr(x, "read")

    def x_try(self, e, ctx):
        self.expr(e.e, "move")

    def x_return(self, e, ctx):
        if e.e is not None:
            self.expr(e.e, "move")

    def x_break(self, e, ctx):
        if e.e is not None:
            self.expr(e.e, "move")

    def x_continue(self, e, ctx):
        pass

    def x_block(self, e, ctx):
        self.bloc(e)

    def x_closure(self, e, ctx):
        self.scopes.append({})
        if e.move:
            libres = []
            occurrences(e.corps, libres)
            params = {b.nom for p, _ in e.params for b in self.liaisons(p)}
            for nom, p in libres:
                if nom in params:
                    continue
                v = self.chercher(nom)
                if v is not None and v.kind == "move":
                    self.utiliser(v, "move", e)
        for p, ty in e.params:
            self.motif(p, self.genre_type(ty) if ty is not None else "?", ecrire_type(ty) if ty is not None else None, param=True)
        sauve = dict(self.deplaces)
        if e.corps.k == "block":
            self.bloc(e.corps)
        else:
            self.expr(e.corps, "move")
        self.deplaces = sauve
        self.scopes.pop()

    # branches
    def branches(self, fonctions):
        depart = dict(self.deplaces)
        resultats = []
        for f, noeud in fonctions:
            self.deplaces = dict(depart)
            f()
            if not diverge(noeud):
                resultats.append(self.deplaces)
        fusion = dict(depart)
        if resultats:
            fusion = {}
            for r in resultats:
                fusion.update(r)
            for k in list(depart):
                if all(k not in r for r in resultats) and depart[k][0] == "init":
                    fusion.pop(k, None)
        self.deplaces = fusion

    def x_if(self, e, ctx):
        self.expr(e.cond, "read")
        fs = [(lambda: self.bloc(e.oui), e.oui)]
        if e.non is not None:
            fs.append((lambda: self.expr(e.non, ctx), e.non))
        else:
            fs.append((lambda: None, N("block", None, stmts=[], queue=None)))
        self.branches(fs)

    def scrutin(self, e, pats):
        """Une variable déplaçable filtrée par un motif qui lie par valeur est (partiellement) déplacée."""
        if e.k == "path" and len(e.segs) == 1:
            v = self.chercher(e.segs[0])
            if v is not None and v.kind == "move" and any(self.lie_par_valeur(p) for p in pats):
                return v, "partiel"
            if v is not None:
                self.utiliser(v, "borrow", e)
                return v, None
            self.chemin(e, "read")
            return None, None
        self.expr(e, "read")
        return None, None

    def lie_par_valeur(self, p):
        if p.k == "p_bind":
            return not p.ref and (p.sub is None or True)
        if p.k == "p_ref":
            return False
        return any(self.lie_par_valeur(c) for c in enfants(p))

    def x_iflet(self, e, ctx):
        v, genre = self.scrutin(e.e, [e.pat])
        if v is not None and genre:
            self.utiliser(v, "read", e.e)

        def oui():
            self.scopes.append({})
            self.motif(e.pat, "?", None)
            if v is not None and genre:
                self.deplacer_genre(v, genre, e.e)
            self.bloc(e.oui)
            self.scopes.pop()
        fs = [(oui, e.oui)]
        if e.non is not None:
            fs.append((lambda: self.expr(e.non, ctx), e.non))
        else:
            fs.append((lambda: None, N("block", None, stmts=[], queue=None)))
        self.branches(fs)

    def x_match(self, e, ctx):
        v, genre = self.scrutin(e.e, [p for p, _, _, _ in e.bras])
        if v is not None and genre:
            self.utiliser(v, "read", e.e)
        self.exhaustif(e)
        fs = []
        for pat, garde, corps, _ in e.bras:
            def bras(pat=pat, garde=garde, corps=corps):
                self.scopes.append({})
                self.motif(pat, "?", None)
                if v is not None and genre and self.lie_par_valeur(pat):
                    self.deplacer_genre(v, genre, e.e)
                if garde is not None:
                    self.expr(garde, "read")
                self.expr(corps, "move")
                self.scopes.pop()
            fs.append((bras, corps))
        self.branches(fs)

    def exhaustif(self, e):
        motifs = []
        for pat, garde, _, _ in e.bras:
            alts = pat.alts if pat.k == "p_or" else [pat]
            for a in alts:
                motifs.append((a, garde))
        for a, garde in motifs:
            if garde is None and (a.k == "p_wild" or a.k == "p_bind" and a.sub is None):
                return
        enums = set()
        couverts = set()
        for a, garde in motifs:
            if a.k in ("p_path", "p_tstruct", "p_struct"):
                segs = a.segs
                nom = segs[-1]
                d = None
                if len(segs) >= 2:
                    t = segs[-2] if segs[-2] != "Self" else self.impl_type
                    d = self.prog.types.get(t)
                elif nom in ("Some", "None"):
                    d = self.prog.OPTION
                elif nom in ("Ok", "Err"):
                    d = self.prog.RESULT
                elif nom in self.prog.imports_variantes:
                    d = self.prog.types.get(self.prog.imports_variantes[nom])
                if d is None or d.genre != "enum":
                    return
                enums.add(d)
                irrefutable = all(self.irrefutable(s) for s in (getattr(a, "elems", None) or [s for _, s in getattr(a, "champs", [])] or []))
                if garde is None and irrefutable:
                    couverts.add(nom)
            elif a.k == "p_lit" and a.lit.k == "bool":
                enums.add("bool")
                if garde is None:
                    couverts.add(a.lit.v)
            elif a.k in ("p_lit", "p_range"):
                enums.add("lit")
            else:
                return
        if len(enums) != 1:
            return
        d = enums.pop()
        if d == "bool":
            manque = [x for x in (True, False) if x not in couverts]
            if manque:
                raise err("E0004", "non-exhaustive patterns: `%s` not covered" % ("true" if manque[0] else "false"), e.e, "pattern `%s` not covered" % ("true" if manque[0] else "false"),
                          ["help: ensure that all possible cases are being handled by adding a match arm"])
            return
        if d == "lit":
            raise err("E0004", "non-exhaustive patterns: `_` not covered", e.e, "pattern `_` not covered",
                      ["note: the matched value is a number or a string: add a final arm `_ => …`"])
        manque = [v for v in d.variantes if v[0] not in couverts]
        if manque:
            def nom_motif(v):
                pre = "" if d.nom in ("Option", "Result") else d.nom + "::"
                suffixe = "(_)" if v[1] == "tuple" else " { .. }" if v[1] == "struct" else ""
                return "`" + pre + v[0] + suffixe + "`"
            liste = " and ".join(nom_motif(v) for v in manque[:2]) if len(manque) <= 2 else ", ".join(nom_motif(v) for v in manque[:3]) + " and %d more" % (len(manque) - 3) if len(manque) > 3 else ", ".join(nom_motif(v) for v in manque[:-1]) + " and " + nom_motif(manque[-1])
            raise err("E0004", "non-exhaustive patterns: %s not covered" % liste, e.e, "pattern%s %s not covered" % ("s" if len(manque) > 1 else "", liste),
                      ["note: `%s` defined here" % d.nom, "help: ensure that all possible cases are being handled by adding a match arm with a wildcard pattern%s or an explicit pattern" % ("" if len(manque) == 1 else "s")])

    def irrefutable(self, p):
        if p.k in ("p_wild", "p_rest"):
            return True
        if p.k == "p_bind":
            return p.sub is None or self.irrefutable(p.sub)
        if p.k == "p_tuple":
            return all(self.irrefutable(x) for x in p.elems)
        if p.k == "p_ref":
            return self.irrefutable(p.p)
        return False

    def boucle(self, corps_f, e):
        self.dans_boucle += 1
        avant = dict(self.deplaces)
        corps_f()
        apres = dict(self.deplaces)
        # deuxième passage : ce qui a été déplacé pendant un tour ne l'est plus au tour suivant
        nouveaux = {k: (v[0], v[1], True) for k, v in apres.items() if k not in avant and v[0] != "init"}
        if nouveaux and not diverge(e.corps):
            self.deplaces = dict(apres)
            self.deplaces.update(nouveaux)
            try:
                corps_f()
            finally:
                pass
        self.deplaces = dict(apres)
        self.deplaces.update({k: (v[0], v[1], False) for k, v in nouveaux.items()})
        self.dans_boucle -= 1

    def x_loop(self, e, ctx):
        self.boucle(lambda: self.bloc(e.corps), e)

    def x_while(self, e, ctx):
        def corps():
            self.expr(e.cond, "read")
            self.bloc(e.corps)
        self.boucle(corps, e)

    def x_whilelet(self, e, ctx):
        def corps():
            self.expr(e.e, "read")
            self.scopes.append({})
            self.motif(e.pat, "?", None)
            self.bloc(e.corps)
            self.scopes.pop()
        self.boucle(corps, e)

    def x_for(self, e, ctx):
        it = e.it
        fin = (getattr(e.corps, "fin_line", 0) or 0, getattr(e.corps, "fin_col", 0) or 0)
        if it.k == "path" and len(it.segs) == 1:
            v = self.chercher(it.segs[0])
            if v is not None:
                self.utiliser(v, "borrow" if v.kind in ("ref", "mutref") else "move", it)
                if v.kind == "move":
                    self.deplaces[v.id] = ("for", it, False)
            else:
                self.chemin(it, "read")
        else:
            self.expr(it, "read")
            for proprio, mut, node in self.sources_emprunt(it):
                self.emprunts.append(Emprunt(proprio, mut, pos(it), fin, None, node, None))

        def corps():
            self.scopes.append({})
            self.motif(e.pat, "?", None)
            self.bloc(e.corps)
            self.scopes.pop()
        self.boucle(corps, e)

    def x_unsafe(self, e, ctx):
        self.bloc(e)


def texte(e):
    if e.k == "path":
        return "::".join(e.segs)
    if e.k == "field":
        return texte(e.e) + "." + e.nom
    if e.k == "index":
        return texte(e.e) + "[..]"
    if e.k == "unary":
        return e.op + texte(e.e)
    if e.k == "paren":
        return texte(e.e)
    return "…"


def vies_utilisees(t):
    if t is None:
        return []
    out = []
    if t.k == "ref" and t.vie is not None:
        out.append((t.vie, getattr(t, "tok", None)))
    for a in list(t.args or []) + list(t.elems or []) + ([t.inner] if t.inner is not None else []):
        out += vies_utilisees(a)
    return out


def deplier_use(toks):
    """Chemins complets d'une instruction use (accolades comprises)."""
    def analyser(i, prefixe):
        chemins = []
        courant = list(prefixe)
        while i < len(toks):
            t = toks[i]
            if t == "::":
                i += 1
                continue
            if t == "{":
                i += 1
                while toks[i] != "}":
                    sous, i = analyser(i, courant)
                    chemins += sous
                    if toks[i] == ",":
                        i += 1
                i += 1
                return chemins, i
            if t in (",", "}"):
                chemins.append(courant)
                return chemins, i
            if t == "as":
                i += 2
                continue
            courant.append(t)
            i += 1
        chemins.append(courant)
        return chemins, i
    chemins, _ = analyser(0, [])
    return [c for c in chemins if c]


def verifier(prog):
    Verif(prog).tout()
