"""minirust : un interpréteur pédagogique d'un sous-ensemble de Rust, pour le navigateur (Pyodide).

Rust ne s'exécute pas dans le navigateur sans un compilateur de plusieurs centaines de Mo. minirust analyse le programme,
refuse ce que le compilateur refuserait sur les points que l'on apprend (possession, emprunts, mutabilité, durées de vie,
types de base) avec des messages au format de rustc, puis l'interprète : entiers avec débordement, String, Vec, HashMap,
structures, énumérations, match, Option et Result, traits, génériques, closures et itérateurs.

La validation (scripts/validate.mjs) exécute chaque solution du cours avec le vrai rustc et avec minirust, et exige la même
sortie. Ce fichier contient l'analyse lexicale et syntaxique et le point d'entrée ; minirust_verif.py les vérifications du
compilateur, minirust_vm.py l'exécution.
"""
import sys

# ------------------------------------------------------------------ erreurs


class ErreurRust(Exception):
    """Erreur de compilation, affichée comme rustc."""

    def __init__(self, code, msg, line=None, col=None, label="", notes=(), lignes=None, longueur=1):
        super().__init__(msg)
        self.code, self.msg, self.line, self.col, self.label, self.notes = code, msg, line, col, label, list(notes)
        self.longueur = longueur
        self.lignes = lignes

    def rendu(self, lignes):
        tete = "error" + ("[%s]" % self.code if self.code else "") + ": " + self.msg
        if self.line is None:
            return tete + "\n" + "".join("  = %s\n" % n for n in self.notes)
        n = str(self.line)
        pad = " " * len(n)
        src = lignes[self.line - 1] if 0 < self.line <= len(lignes) else ""
        s = "%s\n%s--> src/main.rs:%d:%d\n%s |\n%s | %s\n%s | %s%s %s\n" % (
            tete, pad, self.line, self.col or 1, pad, n, src, pad, " " * ((self.col or 1) - 1), "^" * max(1, self.longueur), self.label)
        for note in self.notes:
            s += "%s = %s\n" % (pad, note)
        return s.rstrip(" \n") + "\n"


class Panique(Exception):
    def __init__(self, msg, line=None, col=None):
        super().__init__(msg)
        self.msg, self.line, self.col = msg, line, col


class Sortie(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def err(code, msg, node=None, label="", notes=(), longueur=None):
    if node is not None and getattr(node, "line", None) is None and getattr(node, "tok", None) is not None:
        node = node.tok
    line = getattr(node, "line", None) if node is not None else None
    col = getattr(node, "col", None) if node is not None else None
    if longueur is None:
        longueur = getattr(node, "longueur", 1) if node is not None else 1
    return ErreurRust(code, msg, line, col, label, notes, longueur=longueur)

# ------------------------------------------------------------------ lexique


class Tok:
    __slots__ = ("k", "v", "line", "col", "fin")

    def __init__(self, k, v, line, col, fin=None):
        self.k, self.v, self.line, self.col, self.fin = k, v, line, col, fin

    def __repr__(self):
        return "%s:%r@%d:%d" % (self.k, self.v, self.line, self.col)


PONCTUATION = ["..=", "...", "<<=", ">>=", "::", "->", "=>", "==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "%=",
               "^=", "&=", "|=", "<<", ">>", ".."] + list("+-*/%^!&|=<>@.,;:#$?~{}[]()")
SUFFIXES_ENTIERS = ("i8", "i16", "i32", "i64", "i128", "isize", "u8", "u16", "u32", "u64", "u128", "usize")
MOTS_CLES = {"as", "break", "const", "continue", "crate", "else", "enum", "false", "fn", "for", "if", "impl", "in", "let", "loop",
             "match", "mod", "move", "mut", "pub", "ref", "return", "self", "Self", "static", "struct", "super", "trait", "true",
             "type", "unsafe", "use", "where", "while", "dyn"}


def lexer(src):
    toks = []
    i, line, col0 = 0, 1, 0
    n = len(src)

    def position(j):
        return line, j - col0 + 1

    while i < n:
        c = src[i]
        if c == "\n":
            line += 1
            i += 1
            col0 = i
            continue
        if c in " \t\r":
            i += 1
            continue
        if src.startswith("//", i):
            while i < n and src[i] != "\n":
                i += 1
            continue
        if src.startswith("/*", i):
            prof = 0
            while i < n:
                if src.startswith("/*", i):
                    prof += 1
                    i += 2
                elif src.startswith("*/", i):
                    prof -= 1
                    i += 2
                    if prof == 0:
                        break
                else:
                    if src[i] == "\n":
                        line += 1
                        col0 = i + 1
                    i += 1
            continue
        l, cl = position(i)
        if c.isdigit():
            j = i
            if src.startswith(("0x", "0b", "0o"), i):
                base = {"x": 16, "b": 2, "o": 8}[src[i + 1]]
                j = i + 2
                while j < n and (src[j].isalnum() or src[j] == "_"):
                    j += 1
                texte = src[i + 2:j].replace("_", "")
                suffixe = None
                for s in SUFFIXES_ENTIERS:
                    if texte.endswith(s) and base != 16 or base == 16 and texte.endswith(s) and len(texte) > len(s):
                        if base == 16 and s in ("i8",):
                            continue
                        suffixe, texte = s, texte[:-len(s)]
                        break
                toks.append(Tok("int", (int(texte, base), suffixe), l, cl, j - i))
                i = j
                continue
            while j < n and (src[j].isdigit() or src[j] == "_"):
                j += 1
            flottant = False
            if j < n and src[j] == "." and not src.startswith("..", j) and not (j + 1 < n and (src[j + 1].isalpha() or src[j + 1] == "_")):
                flottant = True
                j += 1
                while j < n and (src[j].isdigit() or src[j] == "_"):
                    j += 1
            if j < n and src[j] in "eE" and (j + 1 < n and (src[j + 1].isdigit() or src[j + 1] in "+-")):
                flottant = True
                j += 1
                if src[j] in "+-":
                    j += 1
                while j < n and src[j].isdigit():
                    j += 1
            texte = src[i:j].replace("_", "")
            k = j
            while k < n and (src[k].isalnum() or src[k] == "_"):
                k += 1
            suffixe = src[j:k] or None
            if suffixe in ("f32", "f64"):
                toks.append(Tok("float", (float(texte), suffixe), l, cl, k - i))
            elif flottant:
                if suffixe:
                    raise ErreurRust(None, "invalid suffix `%s` for float literal" % suffixe, l, cl)
                toks.append(Tok("float", (float(texte), None), l, cl, k - i))
            else:
                if suffixe and suffixe not in SUFFIXES_ENTIERS:
                    raise ErreurRust(None, "invalid suffix `%s` for number literal" % suffixe, l, cl)
                toks.append(Tok("int", (int(texte), suffixe), l, cl, k - i))
            i = k
            continue
        if c == "b" and i + 2 < n and src[i + 1] == "'":
            if src[i + 2] == "\\":
                e, j = echappement(src, i + 2, l, cl)
            else:
                e, j = src[i + 2], i + 3
            if j >= n or src[j] != "'" or e is None or ord(e) > 127:
                raise ErreurRust(None, "invalid byte literal", l, cl)
            toks.append(Tok("int", (ord(e), "u8"), l, cl, j + 1 - i))
            i = j + 1
            continue
        if c.isalpha() or c == "_":
            if c in "rb" and i + 1 < n and (src[i + 1] == '"' or src[i + 1] == "#" and i + 2 < n and src[i + 2] in '#"'):
                if c == "b":
                    raise ErreurRust(None, "les chaînes d'octets (b\"…\") ne sont pas prises en charge par l'interpréteur de Boucle", l, cl)
                j = i + 1
                dieses = 0
                while src[j] == "#":
                    dieses += 1
                    j += 1
                fin = '"' + "#" * dieses
                k = src.find(fin, j + 1)
                if k < 0:
                    raise ErreurRust(None, "unterminated raw string", l, cl)
                texte = src[j + 1:k]
                line += texte.count("\n")
                if "\n" in texte:
                    col0 = j + 1 + texte.rfind("\n") + 1
                toks.append(Tok("str", texte, l, cl, k + len(fin) - i))
                i = k + len(fin)
                continue
            j = i
            while j < n and (src[j].isalnum() or src[j] == "_"):
                j += 1
            toks.append(Tok("id", src[i:j], l, cl, j - i))
            i = j
            continue
        if c == '"':
            j = i + 1
            out = []
            while True:
                if j >= n:
                    raise ErreurRust(None, "unterminated double quote string", l, cl)
                ch = src[j]
                if ch == '"':
                    j += 1
                    break
                if ch == "\\":
                    e, j = echappement(src, j, l, cl)
                    if e is None:
                        while j < n and src[j] in " \t\r\n":
                            if src[j] == "\n":
                                line += 1
                                col0 = j + 1
                            j += 1
                        continue
                    out.append(e)
                    continue
                if ch == "\n":
                    line += 1
                    col0 = j + 1
                out.append(ch)
                j += 1
            toks.append(Tok("str", "".join(out), l, cl, j - i))
            i = j
            continue
        if c == "'":
            # caractère ou durée de vie
            if i + 2 < n and src[i + 1] == "\\":
                e, j = echappement(src, i + 1, l, cl)
                if j >= n or src[j] != "'":
                    raise ErreurRust(None, "unterminated character literal", l, cl)
                toks.append(Tok("char", e, l, cl, j + 1 - i))
                i = j + 1
                continue
            if i + 2 < n and src[i + 2] == "'":
                toks.append(Tok("char", src[i + 1], l, cl, 3))
                i += 3
                continue
            if i + 1 < n and ord(src[i + 1]) > 0xFFFF:
                pass
            j = i + 1
            while j < n and (src[j].isalnum() or src[j] == "_"):
                j += 1
            if j == i + 1:
                raise ErreurRust(None, "caractère invalide", l, cl)
            toks.append(Tok("life", src[i + 1:j], l, cl, j - i))
            i = j
            continue
        for p in PONCTUATION:
            if src.startswith(p, i):
                toks.append(Tok("p", p, l, cl, len(p)))
                i += len(p)
                break
        else:
            raise ErreurRust(None, "unknown start of token: %s" % c, l, cl)
    toks.append(Tok("eof", None, line, i - col0 + 1))
    return toks


def echappement(src, j, l, cl):
    """src[j] == '\\' ; renvoie (caractère, indice suivant) ; None pour une continuation de ligne."""
    e = src[j + 1]
    simples = {"n": "\n", "t": "\t", "r": "\r", "0": "\0", "\\": "\\", "'": "'", '"': '"'}
    if e in simples:
        return simples[e], j + 2
    if e == "\n":
        return None, j + 2
    if e == "x":
        return chr(int(src[j + 2:j + 4], 16)), j + 4
    if e == "u":
        k = src.index("}", j)
        return chr(int(src[j + 3:k].replace("_", ""), 16)), k + 1
    raise ErreurRust(None, "unknown character escape: `%s`" % e, l, cl)

# ------------------------------------------------------------------ arbre syntaxique


class N:
    """Nœud de l'arbre : un genre (k), une position, et des champs libres."""

    def __init__(self, k, tok=None, **kw):
        self.k = k
        self.line = tok.line if tok is not None else None
        self.col = tok.col if tok is not None else None
        self.longueur = (getattr(tok, "fin", None) or getattr(tok, "longueur", 1) or 1) if tok is not None else 1
        self.__dict__.update(kw)

    def __repr__(self):
        return "N(%s %s)" % (self.k, {k: v for k, v in self.__dict__.items() if k not in ("k", "line", "col", "longueur")})


class Ty:
    """Type écrit dans le source : chemin avec arguments, référence, tuple, tableau, tranche, impl/dyn Trait, inféré."""

    def __init__(self, k, nom=None, args=(), mut=False, inner=None, elems=(), taille=None, vie=None, bornes=()):
        self.k, self.nom, self.args, self.mut, self.inner, self.elems, self.taille, self.vie, self.bornes = (
            k, nom, list(args), mut, inner, list(elems), taille, vie, list(bornes))

    def __repr__(self):
        return ecrire_type(self)


def ecrire_type(t):
    if t is None:
        return "_"
    if t.k == "path":
        return t.nom + ("<%s>" % ", ".join(ecrire_type(a) for a in t.args) if t.args else "")
    if t.k == "ref":
        return "&" + ("'%s " % t.vie if t.vie else "") + ("mut " if t.mut else "") + ecrire_type(t.inner)
    if t.k == "tuple":
        return "(" + ", ".join(ecrire_type(a) for a in t.elems) + ("," if len(t.elems) == 1 else "") + ")"
    if t.k == "array":
        return "[%s; %s]" % (ecrire_type(t.inner), t.taille.v if t.taille is not None and t.taille.k == "int" else "_")
    if t.k == "slice":
        return "[%s]" % ecrire_type(t.inner)
    if t.k in ("impl", "dyn"):
        return t.k + " " + " + ".join(t.bornes)
    if t.k == "fn":
        return "fn(...)"
    return "_"


BLOCS_EXPR = ("block", "if", "iflet", "match", "loop", "while", "whilelet", "for", "unsafe")
BP = {"=": 1, "+=": 1, "-=": 1, "*=": 1, "/=": 1, "%=": 1, "^=": 1, "&=": 1, "|=": 1, "<<=": 1, ">>=": 1,
      "..": 2, "..=": 2, "||": 3, "&&": 4, "==": 5, "!=": 5, "<": 5, ">": 5, "<=": 5, ">=": 5,
      "|": 6, "^": 7, "&": 8, "<<": 9, ">>": 9, "+": 10, "-": 10, "*": 11, "/": 11, "%": 11, "as": 12}


class Parseur:
    def __init__(self, toks):
        self.t = toks
        self.i = 0
        self.nostruct = False

    # outils
    @property
    def tok(self):
        return self.t[self.i]

    def voir(self, v, k="p", d=0):
        t = self.t[min(self.i + d, len(self.t) - 1)]
        return t.v == v and (t.k == k or k == "p" and t.k == "p" or k == "id" and t.k == "id")

    def est(self, *vals):
        t = self.tok
        return (t.k == "p" or t.k == "id") and t.v in vals

    def avancer(self):
        t = self.t[self.i]
        self.i += 1
        return t

    def attendre(self, v):
        t = self.tok
        if t.v == v and t.k in ("p", "id"):
            self.i += 1
            return t
        if v == ">" and t.k == "p" and t.v in (">>", ">=", ">>="):
            # « >> » qui ferme deux génériques
            reste = t.v[1:]
            self.t[self.i] = Tok("p", reste, t.line, t.col + 1, len(reste))
            return t
        attendu = "`%s`" % v
        trouve = "`%s`" % t.v if t.k != "eof" else "end of file"
        raise ErreurRust(None, "expected %s, found %s" % (attendu, trouve), t.line, t.col, longueur=t.fin or 1)

    def ident(self):
        t = self.tok
        if t.k != "id":
            raise ErreurRust(None, "expected identifier, found `%s`" % t.v, t.line, t.col, longueur=t.fin or 1)
        self.i += 1
        return t

    # éléments
    def fichier(self):
        items = []
        while self.tok.k != "eof":
            it = self.item()
            if it is not None:
                items.extend(it if isinstance(it, list) else [it])
        return items

    def attributs(self):
        attrs = []
        while self.voir("#"):
            interne = self.voir("!", d=1)
            self.avancer()
            if interne:
                self.avancer()
            debut = self.attendre("[")
            prof, mots = 1, []
            while prof:
                t = self.avancer()
                if t.k == "eof":
                    raise ErreurRust(None, "attribut non fermé", debut.line, debut.col)
                if t.v == "[":
                    prof += 1
                elif t.v == "]":
                    prof -= 1
                elif t.k == "id":
                    mots.append(t.v)
            attrs.append(mots)
        return attrs

    def visibilite(self):
        if self.voir("pub", "id"):
            self.avancer()
            if self.voir("("):
                while not self.voir(")"):
                    self.avancer()
                self.avancer()

    def item(self):
        attrs = self.attributs()
        cfg_test = any(a[:2] == ["cfg", "test"] for a in attrs)
        self.visibilite()
        t = self.tok
        if t.k == "eof":
            return None
        if t.v == "use":
            self.avancer()
            debut = t
            chemin = []
            prof = 0
            while not (self.voir(";") and prof == 0):
                x = self.avancer()
                if x.k == "eof":
                    raise ErreurRust(None, "expected `;`", debut.line, debut.col)
                if x.v == "{":
                    prof += 1
                elif x.v == "}":
                    prof -= 1
                chemin.append(x.v)
            self.avancer()
            return N("use", t, chemin=chemin)
        if t.v == "fn" or t.v in ("const", "unsafe", "async", "extern") and self.voir("fn", "id", 1):
            if t.v != "fn":
                self.avancer()
            f = self.fonction()
            f.attrs = attrs
            return None if cfg_test or any(a[:1] == ["test"] for a in attrs) else f
        if t.v == "struct":
            return self.structure(attrs)
        if t.v == "enum":
            return self.enumeration(attrs)
        if t.v == "impl":
            return self.impl()
        if t.v == "trait":
            return self.trait()
        if t.v in ("const", "static"):
            self.avancer()
            if self.voir("mut", "id"):
                self.avancer()
            nom = self.ident()
            self.attendre(":")
            ty = self.type_()
            self.attendre("=")
            e = self.expr()
            self.attendre(";")
            return N("const", nom, nom=nom.v, ty=ty, e=e)
        if t.v == "type":
            self.avancer()
            nom = self.ident()
            self.generiques()
            self.attendre("=")
            ty = self.type_()
            self.attendre(";")
            return N("alias", nom, nom=nom.v, ty=ty)
        if t.v == "mod":
            self.avancer()
            nom = self.ident()
            if self.voir(";"):
                self.avancer()
                raise ErreurRust(None, "les modules dans d'autres fichiers ne sont pas pris en charge ici : écris `mod %s { … }`" % nom.v, nom.line, nom.col)
            self.attendre("{")
            items = []
            while not self.voir("}"):
                it = self.item()
                if it is not None:
                    items.extend(it if isinstance(it, list) else [it])
            self.attendre("}")
            if cfg_test:
                return None
            for it in items:
                it.module = nom.v if getattr(it, "module", None) is None else nom.v + "::" + it.module
            return items
        if t.k == "id" and t.v == "macro_rules":
            raise ErreurRust(None, "macro_rules! n'est pas pris en charge par l'interpréteur de Boucle (essaie sur ta machine avec cargo)", t.line, t.col)
        raise ErreurRust(None, "expected item, found `%s`" % t.v, t.line, t.col, longueur=t.fin or 1)

    def generiques(self):
        params, vies = [], []
        if not self.voir("<"):
            return params, vies
        self.avancer()
        while not self.voir(">"):
            if self.tok.k == "life":
                vies.append(self.avancer().v)
                if self.voir(":"):
                    self.avancer()
                    while self.tok.k == "life" or self.voir("+"):
                        self.avancer()
            elif self.voir("const", "id"):
                self.avancer()
                nom = self.ident()
                self.attendre(":")
                self.type_()
                params.append((nom.v, []))
            else:
                nom = self.ident()
                bornes = []
                if self.voir(":"):
                    self.avancer()
                    bornes = self.bornes()
                if self.voir("="):
                    self.avancer()
                    self.type_()
                params.append((nom.v, bornes))
            if not self.voir(">"):
                self.attendre(",")
        self.attendre(">")
        return params, vies

    def bornes(self):
        bs = []
        while True:
            if self.tok.k == "life":
                self.avancer()
            elif self.voir("?"):
                self.avancer()
                bs.append("?" + self.chemin_type_texte())
            elif self.voir("("):
                self.avancer()
                bs.extend(self.bornes())
                self.attendre(")")
            else:
                bs.append(self.chemin_type_texte())
            if not self.voir("+"):
                return bs
            self.avancer()

    def chemin_type_texte(self):
        t = self.type_()
        return ecrire_type(t)

    def clause_where(self):
        bornes = {}
        if self.voir("where", "id"):
            self.avancer()
            while not (self.voir("{") or self.voir(";")):
                if self.tok.k == "life":
                    self.avancer()
                    self.attendre(":")
                    while self.tok.k == "life" or self.voir("+"):
                        self.avancer()
                else:
                    t = self.type_()
                    self.attendre(":")
                    bornes.setdefault(ecrire_type(t), []).extend(self.bornes())
                if self.voir(","):
                    self.avancer()
        return bornes

    def fonction(self):
        debut = self.attendre("fn")
        nom = self.ident()
        gen, vies = self.generiques()
        self.attendre("(")
        params, recepteur = [], None
        while not self.voir(")"):
            self.attributs()
            t = self.tok
            if self.voir("self", "id") or self.voir("mut", "id") and self.voir("self", "id", 1):
                mut = False
                if self.voir("mut", "id"):
                    self.avancer()
                    mut = True
                self.avancer()
                recepteur = ("valeur", mut)
                if self.voir(":"):
                    self.avancer()
                    ty = self.type_()
                    recepteur = ("mut" if ty.k == "ref" and ty.mut else "ref" if ty.k == "ref" else "valeur", mut)
            elif self.voir("&") and (self.voir("self", "id", 1) or self.voir("mut", "id", 1) and self.voir("self", "id", 2)
                                     or self.t[self.i + 1].k == "life"):
                self.avancer()
                if self.tok.k == "life":
                    self.avancer()
                m = False
                if self.voir("mut", "id"):
                    self.avancer()
                    m = True
                self.attendre("self")
                recepteur = ("mut" if m else "ref", False)
            else:
                pat = self.motif_simple()
                self.attendre(":")
                ty = self.type_()
                params.append((pat, ty, t))
            if not self.voir(")"):
                self.attendre(",")
        self.attendre(")")
        ret = None
        if self.voir("->"):
            self.avancer()
            ret = self.type_()
        bornes_where = self.clause_where()
        corps = None
        if self.voir(";"):
            self.avancer()
        else:
            corps = self.bloc()
        return N("fn", nom, nom=nom.v, gen=gen, vies=vies, params=params, recepteur=recepteur, ret=ret, corps=corps,
                 where=bornes_where, debut=debut, attrs=[])

    def structure(self, attrs):
        self.attendre("struct")
        nom = self.ident()
        gen, _ = self.generiques()
        self.clause_where()
        derive = [m for a in attrs if a[:1] == ["derive"] for m in a[1:]]
        if self.voir(";"):
            self.avancer()
            return N("struct", nom, nom=nom.v, champs=None, tuple=None, derive=derive, gen=gen)
        if self.voir("("):
            self.avancer()
            tys = []
            while not self.voir(")"):
                self.attributs()
                self.visibilite()
                tys.append(self.type_())
                if not self.voir(")"):
                    self.attendre(",")
            self.attendre(")")
            self.clause_where()
            self.attendre(";")
            return N("struct", nom, nom=nom.v, champs=None, tuple=tys, derive=derive, gen=gen)
        self.attendre("{")
        champs = []
        while not self.voir("}"):
            self.attributs()
            self.visibilite()
            c = self.ident()
            self.attendre(":")
            champs.append((c.v, self.type_()))
            if not self.voir("}"):
                self.attendre(",")
        self.attendre("}")
        return N("struct", nom, nom=nom.v, champs=champs, tuple=None, derive=derive, gen=gen)

    def enumeration(self, attrs):
        self.attendre("enum")
        nom = self.ident()
        gen, _ = self.generiques()
        derive = [m for a in attrs if a[:1] == ["derive"] for m in a[1:]]
        self.attendre("{")
        variantes = []
        while not self.voir("}"):
            self.attributs()
            v = self.ident()
            if self.voir("("):
                self.avancer()
                tys = []
                while not self.voir(")"):
                    tys.append(self.type_())
                    if not self.voir(")"):
                        self.attendre(",")
                self.attendre(")")
                variantes.append((v.v, "tuple", tys))
            elif self.voir("{"):
                self.avancer()
                champs = []
                while not self.voir("}"):
                    c = self.ident()
                    self.attendre(":")
                    champs.append((c.v, self.type_()))
                    if not self.voir("}"):
                        self.attendre(",")
                self.attendre("}")
                variantes.append((v.v, "struct", champs))
            else:
                if self.voir("="):
                    self.avancer()
                    self.expr()
                variantes.append((v.v, "unit", None))
            if not self.voir("}"):
                self.attendre(",")
        self.attendre("}")
        return N("enum", nom, nom=nom.v, variantes=variantes, derive=derive, gen=gen)

    def impl(self):
        debut = self.attendre("impl")
        gen, _ = self.generiques()
        if self.voir("!"):
            self.avancer()
        ty = self.type_()
        trait = None
        if self.voir("for", "id"):
            self.avancer()
            trait, ty = ty, self.type_()
        self.clause_where()
        self.attendre("{")
        fns, assoc = [], []
        while not self.voir("}"):
            attrs = self.attributs()
            self.visibilite()
            if self.voir("type", "id"):
                self.avancer()
                n = self.ident()
                self.attendre("=")
                assoc.append((n.v, self.type_()))
                self.attendre(";")
                continue
            if self.voir("const", "id") and not self.voir("fn", "id", 1):
                self.avancer()
                n = self.ident()
                self.attendre(":")
                cty = self.type_()
                self.attendre("=")
                e = self.expr()
                self.attendre(";")
                assoc.append((n.v, N("const", n, nom=n.v, ty=cty, e=e)))
                continue
            if self.voir("const", "id") or self.voir("unsafe", "id"):
                self.avancer()
            f = self.fonction()
            f.attrs = attrs
            fns.append(f)
        self.attendre("}")
        return N("impl", debut, ty=ty, trait=trait, fns=fns, gen=gen, assoc=assoc)

    def trait(self):
        debut = self.attendre("trait")
        nom = self.ident()
        self.generiques()
        supers = []
        if self.voir(":"):
            self.avancer()
            supers = self.bornes()
        self.clause_where()
        self.attendre("{")
        fns = []
        while not self.voir("}"):
            self.attributs()
            if self.voir("type", "id") or self.voir("const", "id"):
                while not self.voir(";"):
                    self.avancer()
                self.avancer()
                continue
            fns.append(self.fonction())
        self.attendre("}")
        return N("trait", nom, nom=nom.v, fns=fns, supers=supers, debut=debut)

    # types
    def type_(self):
        t = self.tok
        if self.voir("&") or self.voir("&&"):
            double = self.voir("&&")
            self.avancer()
            vie = None
            if self.tok.k == "life":
                vie = self.avancer().v
            mut = False
            if self.voir("mut", "id"):
                self.avancer()
                mut = True
            inner = self.type_()
            r = Ty("ref", mut=mut, inner=inner, vie=vie)
            r.tok = t
            return Ty("ref", inner=r) if double else r
        if self.voir("*"):
            self.avancer()
            self.avancer()
            return Ty("ptr", inner=self.type_())
        if self.voir("("):
            self.avancer()
            elems = []
            while not self.voir(")"):
                elems.append(self.type_())
                if not self.voir(")"):
                    self.attendre(",")
            self.attendre(")")
            return Ty("tuple", elems=elems)
        if self.voir("["):
            self.avancer()
            inner = self.type_()
            if self.voir(";"):
                self.avancer()
                taille = self.expr()
                self.attendre("]")
                return Ty("array", inner=inner, taille=taille)
            self.attendre("]")
            return Ty("slice", inner=inner)
        if self.voir("!"):
            self.avancer()
            return Ty("path", nom="!")
        if self.voir("_", "id"):
            self.avancer()
            return Ty("infer")
        if self.voir("impl", "id") or self.voir("dyn", "id"):
            k = self.avancer().v
            return Ty(k, bornes=self.bornes())
        if self.voir("fn", "id") or self.voir("Fn", "id") or self.voir("FnMut", "id") or self.voir("FnOnce", "id"):
            nom = self.avancer().v
            self.attendre("(")
            while not self.voir(")"):
                self.type_()
                if not self.voir(")"):
                    self.attendre(",")
            self.attendre(")")
            if self.voir("->"):
                self.avancer()
                self.type_()
            return Ty("fn", nom=nom)
        segs = []
        while True:
            if self.voir("::"):
                self.avancer()
            n = self.ident()
            segs.append(n.v)
            args = []
            if self.voir("<") or self.voir("::") and self.voir("<", d=1):
                if self.voir("::"):
                    self.avancer()
                self.avancer()
                while not self.voir(">") and not self.voir(">>") and not self.voir(">=") and not self.voir(">>="):
                    if self.tok.k == "life":
                        self.avancer()
                    else:
                        a = self.type_()
                        if self.voir("="):
                            self.avancer()
                            a = self.type_()
                        args.append(a)
                    if not (self.voir(">") or self.voir(">>") or self.voir(">=") or self.voir(">>=")):
                        self.attendre(",")
                self.attendre(">")
            if not (self.voir("::") and self.t[self.i + 1].k == "id"):
                break
        ty = Ty("path", nom=segs[-1], args=args)
        ty.chemin = segs
        ty.tok = t
        return ty

    # blocs et instructions
    def bloc(self):
        debut = self.attendre("{")
        sauve = self.nostruct
        self.nostruct = False
        stmts, queue = [], None
        while not self.voir("}"):
            if self.voir(";"):
                self.avancer()
                continue
            t = self.tok
            if t.v == "let" and t.k == "id":
                stmts.append(self.let())
                continue
            if t.k == "id" and t.v in ("fn", "struct", "enum", "impl", "trait", "use", "const", "static", "mod") or self.voir("#"):
                it = self.item()
                if it is not None:
                    stmts.extend(N("item", t, item=x) for x in (it if isinstance(it, list) else [it]))
                continue
            if t.k == "id" and t.v in ("if", "match", "for", "while", "loop", "unsafe") or t.k == "life" or self.voir("{"):
                # une expression-bloc en début d'instruction termine l'instruction (`for … { } &s[..]`)
                depart = self.i
                e = self.prefixe()
                if self.voir(".") or self.voir("?"):
                    self.i = depart
                    e = self.expr()
            else:
                e = self.expr()
            if self.voir(";"):
                self.avancer()
                stmts.append(N("expr", t, e=e, pv=True))
            elif self.voir("}"):
                queue = e
            elif e.k in BLOCS_EXPR or e.k == "macro" and e.delim == "{":
                stmts.append(N("expr", t, e=e, pv=False))
            else:
                x = self.tok
                raise ErreurRust(None, "expected one of `.`, `;`, `?`, `}`, or an operator, found `%s`" % x.v, x.line, x.col, longueur=x.fin or 1)
        fin = self.attendre("}")
        self.nostruct = sauve
        b = N("block", debut, stmts=stmts, queue=queue)
        b.fin_line, b.fin_col = fin.line, fin.col
        return b

    def let(self):
        t = self.attendre("let")
        pat = self.motif(haut=False)
        ty = None
        if self.voir(":"):
            self.avancer()
            ty = self.type_()
        init = sinon = None
        if self.voir("="):
            self.avancer()
            init = self.expr()
            if self.voir("else", "id"):
                self.avancer()
                sinon = self.bloc()
        if not self.voir(";"):
            x = self.tok
            raise ErreurRust(None, "expected `;`, found `%s`" % x.v, x.line, x.col, longueur=x.fin or 1)
        self.avancer()
        return N("let", t, pat=pat, ty=ty, init=init, sinon=sinon)

    # expressions
    def expr(self, bp_min=0):
        t = self.tok
        gauche = self.prefixe()
        while True:
            t = self.tok
            op = t.v if t.k == "p" or t.k == "id" and t.v == "as" else None
            if op == "?":
                self.avancer()
                gauche = N("try", t, e=gauche)
                continue
            if op == "." :
                self.avancer()
                gauche = self.point(gauche, t)
                continue
            if op == "(":
                self.avancer()
                args = self.liste_args(")")
                gauche = N("call", t, f=gauche, args=args)
                continue
            if op == "[":
                self.avancer()
                sauve = self.nostruct
                self.nostruct = False
                idx = self.expr()
                self.nostruct = sauve
                self.attendre("]")
                gauche = N("index", t, e=gauche, idx=idx)
                continue
            if op not in BP:
                break
            bp = BP[op]
            if bp < bp_min:
                break
            self.avancer()
            if op == "as":
                gauche = N("cast", t, e=gauche, ty=self.type_())
                continue
            if op in ("..", "..="):
                fin = None
                if not self.fin_expr():
                    fin = self.expr(bp + 1)
                gauche = N("range", t, a=gauche, b=fin, incl=op == "..=")
                continue
            if bp == 1:
                droite = self.expr(1)
                gauche = N("assign", t, op=op, cible=gauche, e=droite)
                continue
            droite = self.expr(bp + 1)
            if bp == 5 and self.tok.k == "p" and self.tok.v in ("==", "!=", "<", ">", "<=", ">="):
                x = self.tok
                raise ErreurRust(None, "comparison operators cannot be chained", x.line, x.col)
            gauche = N("bin", t, op=op, a=gauche, b=droite)
        return gauche

    def fin_expr(self):
        t = self.tok
        return t.k == "eof" or t.k == "p" and t.v in (")", "]", "}", ",", ";", "=>") or t.k == "p" and t.v == "{" and self.nostruct

    def point(self, gauche, t):
        if self.tok.k == "int":
            x = self.avancer()
            return N("field", t, e=gauche, nom=str(x.v[0]))
        if self.tok.k == "float":
            x = self.avancer()
            a, b = repr(x.v[0]).split(".") if "." in repr(x.v[0]) else (str(int(x.v[0])), "0")
            return N("field", t, e=N("field", t, e=gauche, nom=a), nom=b)
        nom = self.ident()
        turbo = []
        if self.voir("::"):
            self.avancer()
            self.attendre("<")
            while not self.voir(">"):
                turbo.append(self.type_())
                if not self.voir(">"):
                    self.attendre(",")
            self.attendre(">")
        if self.voir("("):
            self.avancer()
            args = self.liste_args(")")
            return N("method", nom, e=gauche, nom=nom.v, args=args, turbo=turbo)
        return N("field", nom, e=gauche, nom=nom.v)

    def liste_args(self, fin):
        sauve = self.nostruct
        self.nostruct = False
        args = []
        while not self.voir(fin):
            args.append(self.expr())
            if not self.voir(fin):
                self.attendre(",")
        self.attendre(fin)
        self.nostruct = sauve
        return args

    def prefixe(self):
        t = self.tok
        k, v = t.k, t.v
        if k == "int":
            self.avancer()
            return N("int", t, v=v[0], suf=v[1])
        if k == "float":
            self.avancer()
            return N("float", t, v=v[0], suf=v[1])
        if k == "str":
            self.avancer()
            return N("str", t, v=v)
        if k == "char":
            self.avancer()
            return N("char", t, v=v)
        if k == "life":
            self.avancer()
            self.attendre(":")
            e = self.prefixe()
            if e.k not in ("loop", "while", "whilelet", "for", "block"):
                raise ErreurRust(None, "une étiquette doit précéder une boucle ou un bloc", t.line, t.col)
            e.label = v
            return e
        if k == "p":
            if v in ("-", "!", "*"):
                self.avancer()
                e = self.expr(13)
                return N("unary", t, op=v, e=e)
            if v in ("&", "&&"):
                self.avancer()
                mut = False
                if self.voir("mut", "id"):
                    self.avancer()
                    mut = True
                e = self.expr(13)
                r = N("ref", t, mut=mut, e=e)
                return N("ref", t, mut=False, e=r) if v == "&&" else r
            if v == "(":
                self.avancer()
                sauve = self.nostruct
                self.nostruct = False
                if self.voir(")"):
                    self.avancer()
                    self.nostruct = sauve
                    return N("tuple", t, elems=[])
                e = self.expr()
                if self.voir(")"):
                    self.avancer()
                    self.nostruct = sauve
                    return N("paren", t, e=e)
                elems = [e]
                while self.voir(","):
                    self.avancer()
                    if self.voir(")"):
                        break
                    elems.append(self.expr())
                self.attendre(")")
                self.nostruct = sauve
                return N("tuple", t, elems=elems)
            if v == "[":
                self.avancer()
                sauve = self.nostruct
                self.nostruct = False
                if self.voir("]"):
                    self.avancer()
                    self.nostruct = sauve
                    return N("array", t, elems=[])
                e = self.expr()
                if self.voir(";"):
                    self.avancer()
                    n = self.expr()
                    self.attendre("]")
                    self.nostruct = sauve
                    return N("arrayrep", t, e=e, n=n)
                elems = [e]
                while self.voir(","):
                    self.avancer()
                    if self.voir("]"):
                        break
                    elems.append(self.expr())
                self.attendre("]")
                self.nostruct = sauve
                return N("array", t, elems=elems)
            if v == "{":
                return self.bloc()
            if v in ("|", "||"):
                return self.closure(False)
            if v in ("..", "..="):
                self.avancer()
                fin = None if self.fin_expr() else self.expr(3)
                return N("range", t, a=None, b=fin, incl=v == "..=")
        if k == "id":
            if v in ("true", "false"):
                self.avancer()
                return N("bool", t, v=v == "true")
            if v == "if":
                return self.si()
            if v == "match":
                return self.match()
            if v == "loop":
                self.avancer()
                return N("loop", t, corps=self.bloc(), label=None)
            if v == "while":
                self.avancer()
                if self.voir("let", "id"):
                    self.avancer()
                    pat = self.motif()
                    self.attendre("=")
                    e = self.cond_expr()
                    return N("whilelet", t, pat=pat, e=e, corps=self.bloc(), label=None)
                c = self.cond_expr()
                return N("while", t, cond=c, corps=self.bloc(), label=None)
            if v == "for":
                self.avancer()
                pat = self.motif()
                self.attendre("in")
                it = self.cond_expr()
                return N("for", t, pat=pat, it=it, corps=self.bloc(), label=None)
            if v == "unsafe":
                self.avancer()
                return self.bloc()
            if v == "move":
                self.avancer()
                return self.closure(True)
            if v == "break":
                self.avancer()
                label = None
                if self.tok.k == "life":
                    label = self.avancer().v
                e = None if self.fin_expr() else self.expr()
                return N("break", t, label=label, e=e)
            if v == "continue":
                self.avancer()
                label = None
                if self.tok.k == "life":
                    label = self.avancer().v
                return N("continue", t, label=label)
            if v == "return":
                self.avancer()
                e = None if self.fin_expr() else self.expr()
                return N("return", t, e=e)
            if v == "let":
                raise ErreurRust(None, "expected expression, found `let` statement", t.line, t.col, longueur=3)
            return self.chemin_expr()
        raise ErreurRust(None, "expected expression, found `%s`" % (v if k != "eof" else "end of file"), t.line, t.col, longueur=t.fin or 1)

    def cond_expr(self):
        sauve = self.nostruct
        self.nostruct = True
        e = self.expr()
        self.nostruct = sauve
        return e

    def closure(self, move):
        t = self.tok
        params = []
        if self.voir("||"):
            self.avancer()
        else:
            self.attendre("|")
            while not self.voir("|"):
                pat = self.motif_simple()
                ty = None
                if self.voir(":"):
                    self.avancer()
                    ty = self.type_()
                params.append((pat, ty))
                if not self.voir("|"):
                    self.attendre(",")
            self.attendre("|")
        if self.voir("->"):
            self.avancer()
            self.type_()   # type de retour d'une closure : non vérifié
            corps = self.bloc()
        else:
            sauve = self.nostruct
            self.nostruct = False
            corps = self.expr()
            self.nostruct = sauve
        return N("closure", t, params=params, corps=corps, move=move)

    def si(self):
        t = self.attendre("if")
        if self.voir("let", "id"):
            self.avancer()
            pat = self.motif()
            self.attendre("=")
            e = self.cond_expr()
            oui = self.bloc()
            non = self.sinon()
            return N("iflet", t, pat=pat, e=e, oui=oui, non=non)
        c = self.cond_expr()
        oui = self.bloc()
        return N("if", t, cond=c, oui=oui, non=self.sinon())

    def sinon(self):
        if not self.voir("else", "id"):
            return None
        self.avancer()
        if self.voir("if", "id"):
            return self.si()
        return self.bloc()

    def match(self):
        t = self.attendre("match")
        e = self.cond_expr()
        self.attendre("{")
        bras = []
        while not self.voir("}"):
            self.attributs()
            pat = self.motif()
            garde = None
            if self.voir("if", "id"):
                self.avancer()
                garde = self.expr()
            fleche = self.attendre("=>")
            corps = self.expr()
            bras.append((pat, garde, corps, fleche))
            if self.voir(","):
                self.avancer()
            elif not self.voir("}") and corps.k not in BLOCS_EXPR:
                x = self.tok
                raise ErreurRust(None, "expected one of `,`, `.`, `?`, `}`, or an operator, found `%s`" % x.v, x.line, x.col)
        self.attendre("}")
        return N("match", t, e=e, bras=bras)

    def chemin_expr(self):
        t = self.tok
        segs, turbo = [], []
        while True:
            n = self.ident()
            segs.append(n.v)
            if self.voir("::"):
                if self.voir("<", d=1):
                    self.avancer()
                    self.avancer()
                    while not self.voir(">"):
                        turbo.append(self.type_())
                        if not self.voir(">"):
                            self.attendre(",")
                    self.attendre(">")
                    if self.voir("::"):
                        self.avancer()
                        continue
                    break
                self.avancer()
                continue
            if self.voir("<") and segs[-1][:1].isupper() and len(segs) == 1 and self.voir("::", d=0) is False and self.generique_type_suivi():
                # Vec<i32>::new() est écrit Vec::<i32>::new() en Rust ; on accepte les deux par tolérance
                self.avancer()
                while not self.voir(">"):
                    turbo.append(self.type_())
                    if not self.voir(">"):
                        self.attendre(",")
                self.attendre(">")
                if self.voir("::"):
                    self.avancer()
                    continue
            break
        if self.voir("!") and len(segs) == 1 and not self.voir("=", d=1):
            return self.macro(t, segs[0])
        p = N("path", t, segs=segs, turbo=turbo)
        p.longueur = sum(len(s) for s in segs) + 2 * (len(segs) - 1)
        if self.voir("{") and not self.nostruct and (segs[-1][:1].isupper()):
            return self.struct_lit(p)
        return p

    def generique_type_suivi(self):
        return False

    def struct_lit(self, p):
        self.attendre("{")
        sauve = self.nostruct
        self.nostruct = False
        champs, base = [], None
        while not self.voir("}"):
            if self.voir(".."):
                self.avancer()
                base = self.expr()
                break
            c = self.tok
            if c.k == "int":
                self.avancer()
                nom = str(c.v[0])
            else:
                nom = self.ident().v
            if self.voir(":"):
                self.avancer()
                e = self.expr()
            else:
                e = N("path", c, segs=[nom], turbo=[])
                e.longueur = len(nom)
            champs.append((nom, e, c))
            if not self.voir("}"):
                self.attendre(",")
        self.attendre("}")
        self.nostruct = sauve
        return N("structlit", p, chemin=p, champs=champs, base=base)

    def macro(self, t, nom):
        self.attendre("!")
        ouvrant = self.tok.v
        fermant = {"(": ")", "[": "]", "{": "}"}.get(ouvrant)
        if fermant is None:
            raise ErreurRust(None, "expected one of `(`, `[`, or `{`, found `%s`" % ouvrant, self.tok.line, self.tok.col)
        self.avancer()
        sauve = self.nostruct
        self.nostruct = False
        args = []
        if nom == "vec" and not self.voir(fermant):
            e = self.expr()
            if self.voir(";"):
                self.avancer()
                n = self.expr()
                self.attendre(fermant)
                self.nostruct = sauve
                return N("macro", t, nom=nom, args=[], rep=(e, n), delim=ouvrant)
            args.append(e)
            if not self.voir(fermant):
                self.attendre(",")
        if nom == "matches":
            e = self.expr()
            self.attendre(",")
            pat = self.motif()
            garde = None
            if self.voir("if", "id"):
                self.avancer()
                garde = self.expr()
            if self.voir(","):
                self.avancer()
            self.attendre(fermant)
            self.nostruct = sauve
            return N("macro", t, nom=nom, args=[e], pat=pat, garde=garde, delim=ouvrant)
        while not self.voir(fermant):
            if nom in ("println", "print", "eprintln", "eprint", "format", "panic", "write", "writeln", "assert", "assert_eq", "assert_ne",
                       "todo", "unimplemented", "unreachable", "vec", "dbg", "debug_assert", "debug_assert_eq"):
                a = self.expr()
                if self.voir("=") and a.k == "path" and len(a.segs) == 1:
                    self.avancer()
                    a = N("nomme", a, nom=a.segs[0], e=self.expr())
                args.append(a)
            else:
                raise ErreurRust(None, "la macro `%s!` n'est pas prise en charge par l'interpréteur de Boucle" % nom, t.line, t.col, longueur=len(nom) + 1)
            if not self.voir(fermant):
                self.attendre(",")
        self.attendre(fermant)
        self.nostruct = sauve
        m = N("macro", t, nom=nom, args=args, delim=ouvrant)
        m.longueur = len(nom) + 1
        return m

    # motifs
    def motif_simple(self):
        return self.motif(haut=False)

    def motif(self, haut=True):
        t = self.tok
        if haut and self.voir("|"):
            self.avancer()
        alts = [self.motif_un()]
        while haut and self.voir("|"):
            self.avancer()
            alts.append(self.motif_un())
        return alts[0] if len(alts) == 1 else N("p_or", t, alts=alts)

    def motif_litteral(self):
        t = self.tok
        neg = False
        if self.voir("-"):
            self.avancer()
            neg = True
            t2 = self.tok
            if t2.k not in ("int", "float"):
                raise ErreurRust(None, "expected pattern", t2.line, t2.col)
        x = self.avancer()
        v = x.v
        if x.k == "int":
            return N("int", t, v=-v[0] if neg else v[0], suf=v[1])
        if x.k == "float":
            return N("float", t, v=-v[0] if neg else v[0], suf=v[1])
        if x.k == "char":
            return N("char", t, v=v)
        return N("str", t, v=v)

    def motif_un(self):
        t = self.tok
        if t.k in ("int", "float", "char", "str") or self.voir("-") and self.t[self.i + 1].k in ("int", "float"):
            lit = self.motif_litteral()
            if self.voir("..=") or self.voir("..") or self.voir("..."):
                op = self.avancer().v
                if self.fin_motif():
                    return N("p_range", t, a=lit, b=None, incl=False)
                fin = self.motif_litteral()
                return N("p_range", t, a=lit, b=fin, incl=op != "..")
            return N("p_lit", t, lit=lit)
        if self.voir("..=") and not False:
            self.avancer()
            fin = self.motif_litteral()
            return N("p_range", t, a=None, b=fin, incl=True)
        if t.k == "id" and t.v in ("true", "false"):
            self.avancer()
            return N("p_lit", t, lit=N("bool", t, v=t.v == "true"))
        if self.voir("_", "id"):
            self.avancer()
            return N("p_wild", t)
        if self.voir(".."):
            self.avancer()
            return N("p_rest", t)
        if self.voir("&") or self.voir("&&"):
            double = self.voir("&&")
            self.avancer()
            mut = False
            if self.voir("mut", "id"):
                self.avancer()
                mut = True
            p = N("p_ref", t, p=self.motif_un(), mut=mut)
            return N("p_ref", t, p=p, mut=False) if double else p
        if self.voir("("):
            self.avancer()
            elems = []
            while not self.voir(")"):
                elems.append(self.motif())
                if not self.voir(")"):
                    self.attendre(",")
            fin = self.attendre(")")
            if len(elems) == 1 and self.t[self.i - 2].v != ",":
                return elems[0]
            return N("p_tuple", t, elems=elems)
        if self.voir("["):
            self.avancer()
            elems = []
            while not self.voir("]"):
                elems.append(self.motif())
                if not self.voir("]"):
                    self.attendre(",")
            self.attendre("]")
            return N("p_slice", t, elems=elems)
        if t.k == "id":
            ref = mut = False
            if self.voir("ref", "id"):
                self.avancer()
                ref = True
            if self.voir("mut", "id"):
                self.avancer()
                mut = True
            if ref or mut:
                n = self.ident()
                sub = None
                if self.voir("@"):
                    self.avancer()
                    sub = self.motif_un()
                return N("p_bind", n, nom=n.v, mut=mut, ref=ref, sub=sub)
            segs = [self.ident().v]
            while self.voir("::"):
                self.avancer()
                segs.append(self.ident().v)
            if self.voir("("):
                self.avancer()
                elems = []
                while not self.voir(")"):
                    elems.append(self.motif())
                    if not self.voir(")"):
                        self.attendre(",")
                self.attendre(")")
                return N("p_tstruct", t, segs=segs, elems=elems)
            if self.voir("{"):
                self.avancer()
                champs, reste = [], False
                while not self.voir("}"):
                    if self.voir(".."):
                        self.avancer()
                        reste = True
                        break
                    ref = mut = False
                    if self.voir("ref", "id"):
                        self.avancer()
                        ref = True
                    if self.voir("mut", "id"):
                        self.avancer()
                        mut = True
                    c = self.ident()
                    if self.voir(":"):
                        self.avancer()
                        champs.append((c.v, self.motif()))
                    else:
                        champs.append((c.v, N("p_bind", c, nom=c.v, mut=mut, ref=ref, sub=None)))
                    if not self.voir("}"):
                        self.attendre(",")
                self.attendre("}")
                return N("p_struct", t, segs=segs, champs=champs, reste=reste)
            if len(segs) == 1 and not segs[0][:1].isupper():
                sub = None
                if self.voir("@"):
                    self.avancer()
                    sub = self.motif_un()
                b = N("p_bind", t, nom=segs[0], mut=False, ref=False, sub=sub)
                return b
            if self.voir("..=") or self.voir(".."):
                op = self.avancer().v
                fin = self.motif_litteral() if not self.fin_motif() else None
                return N("p_range", t, a=N("path", t, segs=segs, turbo=[]), b=fin, incl=op != "..")
            return N("p_path", t, segs=segs)
        raise ErreurRust(None, "expected pattern, found `%s`" % t.v, t.line, t.col, longueur=t.fin or 1)

    def fin_motif(self):
        t = self.tok
        return t.k == "p" and t.v in ("=>", ",", ")", "]", "|", "}") or t.k == "id" and t.v == "if"

# ------------------------------------------------------------------ point d'entrée


def analyser(source):
    toks = lexer(source)
    return Parseur(toks).fichier()


class CompilationEchouee(Exception):
    """rustc refuse le programme : rien ne s'exécute."""


class ProgrammePanique(Exception):
    """Le programme a paniqué (code de sortie 101)."""


class SortieNonNulle(Exception):
    """Le programme s'est arrêté avec un code de sortie non nul."""


def executer(source, entree=""):
    """Analyse, vérifie et exécute un programme Rust. La sortie standard est écrite au fur et à mesure du résultat ;
    une erreur de compilation ou une panique lève une exception dont le message est celui de rustc ou de Rust."""
    import minirust_verif
    import minirust_vm
    lignes = source.split("\n")
    fin = "\nerror: could not compile `boucle` (bin \"boucle\") due to 1 previous error"
    try:
        items = analyser(source)
        prog = minirust_vm.Programme(items, entree)
        minirust_verif.verifier(prog)
    except ErreurRust as e:
        raise CompilationEchouee(e.rendu(lignes) + fin) from None
    try:
        prog.lancer()
    except Panique as p:
        sys.stdout.write(prog.sortie_texte())
        raise ProgrammePanique("thread 'main' panicked at src/main.rs:%d:%d:\n%s" % (p.line or 1, p.col or 1, p.msg)) from None
    except Sortie as s:
        sys.stdout.write(prog.sortie_texte())
        if s.code:
            raise SortieNonNulle(getattr(prog, "sortie_erreur", "") or "le programme s'est arrêté avec le code %d" % s.code) from None
        return 0
    except ErreurRust as e:
        # rustc l'aurait refusé à la compilation : rien ne s'affiche
        raise CompilationEchouee(e.rendu(lignes) + fin) from None
    except RecursionError:
        sys.stdout.write(prog.sortie_texte())
        raise ProgrammePanique("thread 'main' has overflowed its stack\nfatal runtime error: stack overflow") from None
    sys.stdout.write(prog.sortie_texte())
    return 0
