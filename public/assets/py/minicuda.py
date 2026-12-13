"""minicuda : CUDA C émulé sur le processeur, au-dessus de minic (pas de GPU dans le navigateur ni en CI).

Pris en charge : noyaux __global__ et fonctions __device__, lancement noyau<<<grille, bloc>>>(…) asynchrone (exécuté
à la prochaine synchronisation, comme sur un GPU : printf du noyau compris), dim3, threadIdx / blockIdx / blockDim /
gridDim, warpSize, cudaMalloc / cudaMallocManaged / cudaMemcpy / cudaMemset / cudaFree / cudaDeviceSynchronize /
cudaGetLastError / cudaPeekAtLastError / cudaGetErrorString / cudaGetDeviceCount / cudaGetDeviceProperties,
mémoire __shared__ et __syncthreads(), atomicAdd / Sub / Max / Min / Exch / CAS.

Les threads d'un bloc s'exécutent l'un après l'autre, par phases séparées par __syncthreads() (méthode des
émulateurs CPU de CUDA, comme MCUDA) : une barrière doit être atteinte par tout le bloc (pas dans une branche
divergente). Pour que les erreurs se voient comme sur un vrai GPU, minicuda :
- sépare la mémoire du CPU et celle du GPU : le CPU qui lit une adresse de cudaMalloc plante (segmentation fault),
  le noyau qui lit une adresse de malloc ou sort d'un tableau alloué provoque cudaErrorIllegalAddress (erreur
  collante, signalée de façon asynchrone par les appels CUDA suivants) ;
- détecte les courses critiques (deux threads sur la même adresse sans barrière ni opération atomique) et en
  reproduit l'effet le plus courant : les lectures concurrentes voient l'ancienne valeur, des mises à jour se perdent ;
- signale en fin de programme, en notes « (Boucle : …) », ce qu'un développeur ne verrait qu'avec compute-sanitizer.
"""
import re
import struct

from pycparser import c_ast, c_parser

import minic
from minic import (BRK, CONT, DEBUT_GLOBALES, DEBUT_PILE, DEBUT_TAS, INT, LIMITE_PAS, PRELUDE, RET, TAILLE_MEMOIRE,
                   ULONG, VOID, CHAR, Cadre, ErreurC, Preprocesseur, Programme, SortieProgramme, T, _err, ptr)

DEV_DEBUT, DEV_FIN = 0x700000, TAILLE_MEMOIRE
MAX_THREADS_BLOC = 1024

CUDA_PRELUDE = """typedef struct { unsigned int x, y, z; } dim3;
typedef dim3 uint3;
typedef int cudaError_t;
typedef int cudaMemcpyKind;
typedef struct { char name[256]; size_t totalGlobalMem; size_t sharedMemPerBlock; int warpSize; int maxThreadsPerBlock;
  int maxThreadsDim[3]; int maxGridSize[3]; int multiProcessorCount; int major; int minor; int clockRate; } cudaDeviceProp;
dim3 threadIdx, blockIdx, blockDim, gridDim;
static dim3 __boucle_dim3(unsigned int x, unsigned int y, unsigned int z) { dim3 d; d.x = x; d.y = y; d.z = z; return d; }
"""
MACROS_CUDA = {
    "__global__": "", "__device__": "", "__host__": "", "__forceinline__": "", "__noinline__": "",
    "__shared__": "static", "__restrict__": "", "__constant__": "", "warpSize": "32",
    "cudaSuccess": "0", "cudaErrorInvalidValue": "1", "cudaErrorMemoryAllocation": "2",
    "cudaErrorInvalidConfiguration": "9", "cudaErrorInvalidMemcpyDirection": "21",
    "cudaErrorIllegalAddress": "700", "cudaErrorLaunchFailure": "719",
    "cudaMemcpyHostToHost": "0", "cudaMemcpyHostToDevice": "1", "cudaMemcpyDeviceToHost": "2",
    "cudaMemcpyDeviceToDevice": "3", "cudaMemcpyDefault": "4",
}
MESSAGES = {0: "no error", 1: "invalid argument", 2: "out of memory", 9: "invalid configuration argument",
            21: "invalid copy direction for memcpy", 700: "an illegal memory access was encountered",
            719: "unspecified launch failure"}
NOMS_ERREURS = {0: "cudaSuccess", 1: "cudaErrorInvalidValue", 2: "cudaErrorMemoryAllocation", 9: "cudaErrorInvalidConfiguration",
                21: "cudaErrorInvalidMemcpyDirection", 700: "cudaErrorIllegalAddress", 719: "cudaErrorLaunchFailure"}
ATOMIQUES = {"atomicAdd", "atomicSub", "atomicMax", "atomicMin", "atomicExch", "atomicCAS", "atomicAnd", "atomicOr", "atomicXor"}


class FauteNoyau(ErreurC):
    """Erreur pendant l'exécution d'un noyau : arrête le noyau, pas le programme (erreur CUDA collante)."""


class Allocation:
    __slots__ = ("debut", "taille", "geree", "libre")

    def __init__(self, debut, taille, geree):
        self.debut, self.taille, self.geree, self.libre = debut, taille, geree, False


class Trace:
    __slots__ = ("orig", "ecrivain", "lecteurs", "epoque")

    def __init__(self, orig, epoque):
        self.orig, self.ecrivain, self.lecteurs, self.epoque = orig, None, {}, epoque


class Th:
    __slots__ = ("f", "idx", "gid", "fini", "sig", "bloc")

    def __init__(self, f, idx, gid, bloc):
        self.f, self.idx, self.gid, self.fini, self.sig, self.bloc = f, idx, gid, False, None, bloc

    def nom(self):
        return "le thread (%d, %d, %d) du bloc (%d, %d, %d)" % (self.idx + self.bloc)


def _barriere(node):
    """Vrai si le sous-arbre appelle __syncthreads()."""
    if isinstance(node, c_ast.FuncCall) and isinstance(node.name, c_ast.ID) and node.name.name == "__syncthreads":
        return True
    return any(_barriere(c) for _, c in node.children())


def _decouper(s):
    """Découpe une liste d'arguments au niveau supérieur des parenthèses."""
    parts, prof, cur = [], 0, ""
    for c in s:
        if c in "([{":
            prof += 1
        elif c in ")]}":
            prof -= 1
        if c == "," and prof == 0:
            parts.append(cur.strip())
            cur = ""
        else:
            cur += c
    if cur.strip():
        parts.append(cur.strip())
    return parts


def _fermante(s, i):
    """Indice de la parenthèse fermante qui correspond à celle ouverte en s[i]."""
    prof = 0
    for j in range(i, len(s)):
        if s[j] == "(":
            prof += 1
        elif s[j] == ")":
            prof -= 1
            if prof == 0:
                return j
    raise ErreurC("parenthèse non fermée")


def _dim3_args(texte):
    p = _decouper(texte)
    if not 1 <= len(p) <= 3:
        raise ErreurC("dim3 attend 1 à 3 dimensions")
    return ", ".join(p + ["1"] * (3 - len(p)))


def transformer(texte):
    """Syntaxe CUDA (C++) → C que pycparser comprend, sans changer le nombre de lignes."""
    # dim3 nom(a, b);  →  dim3 nom = __boucle_dim3(a, b, 1);       dim3 nom;  →  … (1, 1, 1)
    def decl(m):
        i = m.end() - 1
        j = _fermante(texte_courant[0], i)
        return m.group(1) + " = __boucle_dim3(" + _dim3_args(texte_courant[0][i + 1:j]) + ")", j + 1

    sortie, i = "", 0
    texte_courant = [texte]
    motif = re.compile(r"(\bdim3\s+[A-Za-z_]\w*)\s*\(")
    while True:
        m = motif.search(texte, i)
        if not m:
            sortie += texte[i:]
            break
        rempl, fin = decl(m)
        sortie += texte[i:m.start()] + rempl
        i = fin
    texte = re.sub(r"\bdim3\s+([A-Za-z_]\w*)\s*;", r"dim3 \1 = __boucle_dim3(1, 1, 1);", sortie)
    # dim3(a, b) dans une expression
    sortie, i = "", 0
    while True:
        m = re.compile(r"\bdim3\s*\(").search(texte, i)
        if not m:
            sortie += texte[i:]
            break
        k = m.end() - 1
        j = _fermante(texte, k)
        sortie += texte[i:m.start()] + "__boucle_dim3(" + _dim3_args(texte[k + 1:j]) + ")"
        i = j + 1
    texte = sortie
    # noyau<<<grille, bloc>>>(args)  →  __boucle_lancer(noyau, grille, bloc, args)
    sortie, i = "", 0
    while True:
        m = re.compile(r"([A-Za-z_]\w*)\s*<<<").search(texte, i)
        if not m:
            sortie += texte[i:]
            break
        fin = texte.find(">>>", m.end())
        if fin < 0:
            raise ErreurC("<<< sans >>> : la configuration de lancement doit être fermée")
        cfg = _decouper(texte[m.end():fin])
        if len(cfg) < 2:
            raise ErreurC("lancement de « %s » : il faut <<<nombre_de_blocs, threads_par_bloc>>>" % m.group(1))
        if len(cfg) > 2 and cfg[2] not in ("0",) or len(cfg) > 3 and cfg[3] not in ("0",):
            raise ErreurC("lancement de « %s » : la mémoire partagée dynamique et les flux (3e et 4e paramètres) ne sont pas simulés ici" % m.group(1))
        k = fin + 3
        while k < len(texte) and texte[k] in " \t":
            k += 1
        if k >= len(texte) or texte[k] != "(":
            raise ErreurC("lancement de « %s » : les arguments du noyau doivent suivre >>>" % m.group(1))
        j = _fermante(texte, k)
        args = texte[k + 1:j].strip()
        sortie += texte[i:m.start()] + "__boucle_lancer(" + m.group(1) + ", " + cfg[0] + ", " + cfg[1] + (", " + args if args else "") + ")"
        i = j + 1
    return sortie


class ProgrammeCuda(Programme):
    def __init__(self, noyaux, sortie=None):
        self.noyaux = set(noyaux)
        super().__init__(sortie)
        self.en_noyau = False
        self.cur = None
        self.allocs = []            # triées par adresse
        self.dev = DEV_DEBUT
        self.file = []              # lancements en attente (asynchrones)
        self.collante = 0           # erreur collante (noyau planté)
        self.derniere = 0           # dernière erreur non collante
        self.notes = []
        self.traces = {}
        self.phase = 0
        self.bloc_id = 0
        self.pile_noyau = DEBUT_TAS
        self.noyau_nom = ""
        self.course = None
        self.sortis = False
        self.chaine_err = {}
        self.non_vues = []          # notes d'erreurs que le programme n'a pas (encore) consultées


    # ---------------------------------------------------------- accès mémoire surveillés
    def allocation(self, a):
        for al in self.allocs:
            if al.debut <= a < al.debut + max(al.taille, 1):
                return al
        return None

    def _qui(self):
        return self.cur.nom()

    def _acces(self, a, n, ecr, node, atomique=False):
        if not self.en_noyau:
            if DEV_DEBUT <= a < DEV_FIN:
                al = self.allocation(a)
                if al is None or not al.geree:
                    raise _err(node, "le processeur %s la mémoire du GPU (adresse 0x%x obtenue avec cudaMalloc) : Segmentation fault sur une vraie machine. "
                               "Copie les données avec cudaMemcpy, ou alloue avec cudaMallocManaged." % ("écrit dans" if ecr else "lit", a))
                if al.libre:
                    raise _err(node, "accès à de la mémoire libérée par cudaFree")
            return None
        if DEV_DEBUT <= a < DEV_FIN:
            al = self.allocation(a)
            if al is None or al.libre or a + n > al.debut + al.taille:
                quoi = "écriture" if ecr else "lecture"
                if al is None:
                    avant = [x for x in self.allocs if x.debut <= a]
                    al = avant[-1] if avant else None
                if al is not None and not al.libre:
                    detail = "après la fin d'un tableau de %d octets (élément %d)" % (al.taille, (a - al.debut) // max(n, 1))
                elif al is not None:
                    detail = "dans un tableau déjà libéré"
                else:
                    detail = "hors de toute allocation"
                raise FauteNoyau("%s illégale de %d octets à l'adresse 0x%x, %s, par %s" % (quoi, n, a, detail, self._qui()))
            zone = "g"
        elif DEBUT_GLOBALES <= a < DEBUT_PILE:
            zone = "s"
        elif self.pile_noyau <= a < DEBUT_TAS:
            return None
        else:
            raise FauteNoyau("le noyau %s la mémoire du processeur (adresse 0x%x : malloc ou variable de main), par %s ; il faut passer un pointeur obtenu avec cudaMalloc"
                             % ("écrit dans" if ecr else "lit", a, self._qui()))
        return self._course(a, n, ecr, zone, atomique)

    def _conflit(self, autre, zone):
        b, ph = autre
        if zone == "s":
            return b == self.bloc_id and ph == self.phase
        return b != self.bloc_id or ph == self.phase

    def _course(self, a, n, ecr, zone, atomique):
        moi = self.cur.gid
        tr = self.traces.get(a)
        if zone == "s" and tr is not None and tr.epoque != (self.bloc_id, self.phase):
            tr.orig, tr.epoque = bytes(self.mem[a:a + n]), (self.bloc_id, self.phase)
        w = tr.ecrivain if tr else None
        conflit_w = w is not None and w[0] != moi and self._conflit((w[1], w[2]), zone) and not (atomique and w[3])
        if ecr:
            if conflit_w:
                self._signaler(a, "écriture", "écriture", w[4])
            if tr is not None and not atomique:
                for lecteur, (b, ph, at, th) in tr.lecteurs.items():
                    if lecteur != moi and self._conflit((b, ph), zone):
                        self._signaler(a, "écriture", "lecture", th)
                        break
            if tr is None:
                tr = self.traces[a] = Trace(bytes(self.mem[a:a + n]), (self.bloc_id, self.phase))
            tr.ecrivain = (moi, self.bloc_id, self.phase, atomique, self.cur)
            return None
        if tr is None:
            tr = self.traces[a] = Trace(bytes(self.mem[a:a + n]), (self.bloc_id, self.phase))
        if len(tr.lecteurs) < 256:
            tr.lecteurs[moi] = (self.bloc_id, self.phase, atomique, self.cur)
        if conflit_w and not atomique:
            self._signaler(a, "lecture", "écriture", w[4])
            return tr.orig                      # lecture concurrente : l'ancienne valeur
        return None

    def _signaler(self, a, moi_quoi, autre_quoi, autre):
        if self.course is None:
            self.course = "%s à l'adresse 0x%x par %s, en même temps qu'une %s par %s, sans __syncthreads() ni opération atomique entre les deux" % (
                moi_quoi, a, self._qui(), autre_quoi, autre.nom())

    def chargeur(self, t, node=None):
        ld = super().chargeur(t, node)
        if t.k not in ("int", "ptr", "float"):
            return ld
        n = 8 if t.k == "ptr" else t.size
        prog = self
        if t.k == "float":
            fmt = "<f" if n == 4 else "<d"
            dec = lambda b: struct.unpack(fmt, b)[0]
        else:
            s = t.signed and t.k == "int"
            dec = lambda b: int.from_bytes(b, "little", signed=s)

        def ld2(a):
            if prog.en_noyau or DEV_DEBUT <= a < DEV_FIN:
                ancien = prog._acces(a, n, False, node)
                if ancien is not None:
                    return dec(ancien)
            return ld(a)
        return ld2

    def ecriveur(self, t, node=None):
        st = super().ecriveur(t, node)
        n = 8 if t.k == "ptr" else t.size
        prog = self

        def st2(a, v):
            if prog.en_noyau or DEV_DEBUT <= a < DEV_FIN:
                prog._acces(a, n, True, node)
            st(a, v)
        return st2

    def verifier_zone(self, a, n, node):
        super().verifier_zone(a, n, node)
        if DEV_DEBUT <= a < DEV_FIN or a < DEV_DEBUT <= a + n - 1:
            al = self.allocation(a)
            if not self.en_noyau and (al is None or not al.geree):
                raise _err(node, "fonction de la bibliothèque C (memset, memcpy…) appelée sur de la mémoire du GPU : utilise cudaMemset ou cudaMemcpy")

    # ---------------------------------------------------------- compilation des noyaux
    def definir(self, node):
        nom = node.decl.name
        if nom not in self.noyaux:
            return super().definir(node)
        if not isinstance(node.decl.type.type, c_ast.TypeDecl) or node.decl.type.type.type.names != ["void"]:
            raise _err(node, "le noyau __global__ « %s » doit renvoyer void" % nom)
        self.declarer(node.decl, True)
        fn = self.portees[0][nom][1]
        if fn.corps is not None:
            raise _err(node, "fonction « %s » définie deux fois" % nom)
        fn.t = self.type_de(node.decl.type)
        fn.taille = 0
        self.fonction_courante = fn
        self.portees.append({})
        self.etiquettes.append({})
        params = []
        fd = node.decl.type
        if fd.args:
            for p in fd.args.params:
                pt = self.type_de(p.type)
                if pt.k == "void":
                    continue
                if pt.k == "array":
                    pt = ptr(pt.to)
                off = (fn.taille + pt.align - 1) // pt.align * pt.align
                fn.taille = off + pt.size
                self.portees[-1][p.name] = ("var", pt, off, False)
                params.append((off, minic.Programme.ecriveur(self, pt, p)))
        fn.params = params
        fn.plan = self.plan(node.body)
        self.portees.pop()
        self.etiquettes.pop()
        self.fonction_courante = None

        def direct(f):
            raise _err(node, "le noyau « %s » s'appelle avec une configuration : %s<<<blocs, threads>>>(…)" % (nom, nom))
        fn.corps = direct
        fn.noyau = True

    def plan(self, node):
        if node is None:
            return ("simple", lambda f: None)
        if not _barriere(node):
            c = self.instr(node)
            return ("simple", c or (lambda f: None))
        if isinstance(node, c_ast.Compound):
            self.portees.append({})
            self.etiquettes.append({})
            items = [self.plan(x) for x in (node.block_items or [])]
            self.portees.pop()
            self.etiquettes.pop()
            return ("seq", items)
        if isinstance(node, c_ast.FuncCall):
            if node.args and node.args.exprs:
                raise _err(node, "__syncthreads() ne prend pas d'argument")
            return ("barriere", node)
        if isinstance(node, c_ast.If):
            cond = self.rv(node.cond)[1]
            return ("si", node, cond, self.plan(node.iftrue), self.plan(node.iffalse))
        if isinstance(node, (c_ast.For, c_ast.While, c_ast.DoWhile)):
            self.portees.append({})
            init = self.instr(node.init) if isinstance(node, c_ast.For) and node.init is not None else None
            cond = self.rv(node.cond)[1] if node.cond is not None else (lambda f: 1)
            suite = self.rv(node.next)[1] if isinstance(node, c_ast.For) and node.next is not None else None
            corps = self.plan(node.stmt)
            self.portees.pop()
            return ("boucle", node, init, cond, suite, corps, isinstance(node, c_ast.DoWhile))
        raise _err(node, "__syncthreads() doit être une instruction à part entière (dans le noyau, une boucle, un if ou un bloc)")

    def _activer(self, th):
        self.cur = th
        x, y, z = th.idx
        self.mem[self.adr_thread:self.adr_thread + 12] = struct.pack("<III", x, y, z)

    def _actifs(self, threads):
        return [t for t in threads if not t.fini and t.sig is None]

    def _uniforme(self, valeurs, node, quoi):
        if any(valeurs) and not all(valeurs):
            raise FauteNoyau("ligne %s : %s dont la condition diffère d'un thread à l'autre du même bloc, alors qu'elle contient __syncthreads() : "
                             "sur un GPU, les threads qui n'atteignent pas la barrière bloquent le bloc (interblocage) ou donnent un résultat indéfini"
                             % (node.coord.line if node.coord else "?", quoi))

    def executer_plan(self, p, threads):
        k = p[0]
        if k == "simple":
            fn = p[1]
            for th in threads:
                if th.fini or th.sig is not None:
                    continue
                self._activer(th)
                r = fn(th.f)
                if r is RET:
                    th.fini = True
                elif r is not None:
                    th.sig = r
        elif k == "seq":
            for item in p[1]:
                self.executer_plan(item, threads)
        elif k == "barriere":
            if any(t.fini for t in threads) and not self.sortis:
                self.sortis = True
                self.notes.append("dans « %s », __syncthreads() est atteint alors que des threads du bloc ont déjà quitté le noyau (return) : "
                                  "ce n'est pas garanti par CUDA ; préfère if (i < n) { … } autour du travail, sans return avant la barrière" % self.noyau_nom)
            if any(t.sig is not None for t in threads if not t.fini):
                raise FauteNoyau("__syncthreads() sauté par certains threads (break ou continue divergent)")
            self.phase += 1
        elif k == "si":
            _, node, cond, oui, non = p
            act = self._actifs(threads)
            if not act:
                return
            vals = []
            for th in act:
                self._activer(th)
                vals.append(bool(cond(th.f)))
            self._uniforme(vals, node, "un if")
            self.executer_plan(oui if vals[0] else non, threads)
        elif k == "boucle":
            _, node, init, cond, suite, corps, faire = p
            act = self._actifs(threads)
            if init:
                for th in act:
                    self._activer(th)
                    init(th.f)
            premier = faire
            while True:
                act = self._actifs(threads)
                if not act:
                    return
                if not premier:
                    vals = []
                    for th in act:
                        self._activer(th)
                        vals.append(bool(cond(th.f)))
                    self._uniforme(vals, node, "une boucle")
                    if not vals[0]:
                        return
                premier = False
                self.pas += 1
                if self.pas > LIMITE_PAS:
                    raise FauteNoyau("trop d'étapes : boucle infinie dans le noyau ?")
                self.executer_plan(corps, act)
                sigs = [t.sig for t in act if not t.fini]
                if any(s is BRK for s in sigs) and not all(s is BRK for s in sigs):
                    raise FauteNoyau("break divergent dans une boucle qui contient __syncthreads()")
                for t in act:
                    if t.sig is CONT:
                        t.sig = None
                if sigs and all(s is BRK for s in sigs):
                    for t in act:
                        t.sig = None
                    return
                if suite:
                    for th in self._actifs(act):
                        self._activer(th)
                        suite(th.f)

    # ---------------------------------------------------------- appels spéciaux
    def appel(self, node):
        nom = node.name.name if isinstance(node.name, c_ast.ID) else None
        if nom == "__boucle_lancer":
            return self._lancement(node)
        if nom == "__syncthreads":
            def hors_noyau(f):
                raise _err(node, "__syncthreads() n'est simulé ici que dans le corps du noyau (pas dans une fonction __device__ ni sur le processeur)")
            return VOID, hors_noyau
        if nom in ATOMIQUES:
            return self._atomique(nom, node)
        return super().appel(node)

    def _atomique(self, nom, node):
        args = node.args.exprs if node.args else []
        attendu = 3 if nom == "atomicCAS" else 2
        if len(args) != attendu:
            raise _err(node, "%s attend %d arguments" % (nom, attendu))
        at, af = self.rv(args[0])
        if at.k != "ptr" or at.to.k not in ("int", "float"):
            raise _err(node, "%s attend l'adresse d'un entier ou d'un float (par exemple &total)" % nom)
        vt = at.to
        if vt.k == "float" and nom not in ("atomicAdd", "atomicExch", "atomicSub"):
            raise _err(node, "%s n'existe pas pour les float" % nom)
        vals = []
        for e in args[1:]:
            et, ef = self.rv(e)
            vals.append(self.conv(ef, et, vt, e))
        ld, st = Programme.chargeur(self, vt, node), Programme.ecriveur(self, vt, node)
        n, prog = vt.size, self
        bits = vt.size * 8

        def borne(v):
            if vt.k == "float":
                return v
            v &= (1 << bits) - 1
            return v - (1 << bits) if vt.signed and v >> (bits - 1) else v

        ops = {"atomicAdd": lambda o, v: o + v, "atomicSub": lambda o, v: o - v, "atomicMax": max, "atomicMin": min,
               "atomicExch": lambda o, v: v, "atomicAnd": lambda o, v: o & v, "atomicOr": lambda o, v: o | v, "atomicXor": lambda o, v: o ^ v}

        def run(f):
            if not prog.en_noyau:
                raise _err(node, "%s ne s'utilise que dans un noyau (sur le GPU)" % nom)
            a = af(f)
            vs = [g(f) for g in vals]
            prog._acces(a, n, False, node, atomique=True)
            prog._acces(a, n, True, node, atomique=True)
            old = ld(a)
            if nom == "atomicCAS":
                nouveau = vs[1] if old == vs[0] else old
            else:
                nouveau = ops[nom](old, vs[0])
            st(a, borne(nouveau))
            return old
        return vt, run

    def _lancement(self, node):
        args = node.args.exprs
        if not isinstance(args[0], c_ast.ID):
            raise _err(node, "<<< >>> s'applique au nom d'un noyau")
        s = self.chercher(args[0].name)
        if not s or s[0] != "func":
            raise _err(node, "noyau « %s » inconnu" % args[0].name)
        fn = s[1]
        if args[0].name not in self.noyaux:
            raise _err(node, "« %s » n'est pas un noyau : seule une fonction __global__ se lance avec <<< >>>" % args[0].name)
        cfg = []
        for e in args[1:3]:
            t, g = self.rv(e)
            if t.k == "int":
                cfg.append(("n", g))
            elif t.k == "ptr" and t.to.k == "struct" and t.to.size == 12 or t.k == "struct":
                cfg.append(("d", g))
            else:
                raise _err(e, "la configuration de lancement attend un entier ou un dim3")
        params = fn.t.params
        vrais = args[3:]
        if len(vrais) != len(params):
            raise _err(node, "le noyau « %s » attend %d argument(s), %d donné(s)" % (fn.nom, len(params), len(vrais)))
        evals = []
        for pt, a in zip(params, vrais):
            at, af = self.rv(a)
            self.verifier_affectation(pt, at, a)
            evals.append(self.conv(af, at, pt, a))
        prog, mem = self, self.mem

        def dim(kind, g, f):
            v = g(f)
            if kind == "n":
                return (v, 1, 1)
            return struct.unpack_from("<III", mem, v)

        def run(f):
            grille, bloc = dim(*cfg[0], f), dim(*cfg[1], f)
            vals = [e(f) for e in evals]
            if prog.collante:
                return None
            nb = bloc[0] * bloc[1] * bloc[2]
            if nb == 0 or nb > MAX_THREADS_BLOC or bloc[2] > 64 or 0 in grille or grille[1] > 65535 or grille[2] > 65535:
                prog.derniere = 9
                prog.non_vues.append("lancement de « %s » refusé : <<<(%d, %d, %d), (%d, %d, %d)>>> (au plus %d threads par bloc, aucune dimension nulle) ; "
                                  "le noyau ne s'est pas exécuté, et seul cudaGetLastError() le dit" % ((fn.nom,) + tuple(grille) + tuple(bloc) + (MAX_THREADS_BLOC,)))
                return None
            prog.file.append((fn, grille, bloc, vals, node))
            return None
        return VOID, run

    # ---------------------------------------------------------- exécution des noyaux
    def synchroniser(self):
        while self.file:
            fn, grille, bloc, vals, node = self.file.pop(0)
            if self.collante:
                continue
            self._executer_noyau(fn, grille, bloc, vals)

    def _executer_noyau(self, fn, grille, bloc, vals):
        g = self.portees[0]
        adr = {n: g[n][2] for n in ("threadIdx", "blockIdx", "blockDim", "gridDim")}
        self.adr_thread = adr["threadIdx"]
        self.mem[adr["blockDim"]:adr["blockDim"] + 12] = struct.pack("<III", *bloc)
        self.mem[adr["gridDim"]:adr["gridDim"] + 12] = struct.pack("<III", *grille)
        taille = (fn.taille + 15) // 16 * 16 or 16
        nb = bloc[0] * bloc[1] * bloc[2]
        base = (self.sp + 15) // 16 * 16
        if base + taille * nb >= DEBUT_TAS:
            raise ErreurC("trop de threads par bloc pour la mémoire simulée")
        sp0 = self.sp
        self.pile_noyau = base
        self.noyau_nom = fn.nom
        self.traces = {}
        self.en_noyau = True
        par_bloc = nb
        try:
            bid = 0
            for bz in range(grille[2]):
                for by in range(grille[1]):
                    for bx in range(grille[0]):
                        self.bloc_courant = (bx, by, bz)
                        self.bloc_id, self.phase = bid, 0
                        self.mem[adr["blockIdx"]:adr["blockIdx"] + 12] = struct.pack("<III", bx, by, bz)
                        for a in [a for a in self.traces if DEBUT_GLOBALES <= a < DEBUT_PILE]:
                            del self.traces[a]
                        threads, i = [], 0
                        for tz in range(bloc[2]):
                            for ty in range(bloc[1]):
                                for tx in range(bloc[0]):
                                    fb = base + i * taille
                                    self.mem[fb:fb + taille] = bytes(taille)
                                    fr = Cadre(fb)
                                    for (off, st), v in zip(fn.params, vals):
                                        st(fb + off, v)
                                    threads.append(Th(fr, (tx, ty, tz), bid * par_bloc + i, (bx, by, bz)))
                                    i += 1
                        self.sp = base + taille * nb
                        self.executer_plan(fn.plan, threads)
                        bid += 1
        except FauteNoyau as e:
            self.collante = 700 if "illégale" in str(e) or "mémoire du processeur" in str(e) else 719
            self.non_vues.append("le noyau « %s » s'est arrêté : %s. Sur un vrai GPU, rien ne s'affiche : seule une vérification de cudaDeviceSynchronize() "
                              "ou de cudaGetLastError() renvoie l'erreur %s (« %s »), et compute-sanitizer donne ce détail"
                              % (fn.nom, str(e), NOMS_ERREURS[self.collante], MESSAGES[self.collante]))
        except ErreurC as e:
            self.collante = 719
            self.notes.append("le noyau « %s » a planté : %s (cudaErrorLaunchFailure)" % (fn.nom, e))
        finally:
            self.en_noyau = False
            self.cur = None
            self.sp = sp0
            if self.course:
                self.notes.append("course critique dans « %s » : %s. Sur un vrai GPU, le résultat est faux ou change d'une exécution à l'autre ; "
                                  "utilise atomicAdd, ou une réduction en mémoire partagée avec __syncthreads()" % (fn.nom, self.course))
                self.course = None

    # ---------------------------------------------------------- API CUDA
    def _natives(self):
        super()._natives()
        prog = self
        vp = ptr(VOID)

        def erreur(code):
            if prog.collante:
                return prog.collante
            return code

        def ecrire_ptr(adresse, v, node):
            Programme.ecriveur(prog, vp, node)(adresse, v)

        def malloc_dev(geree):
            def f(args, node):
                if prog.collante:
                    return prog.collante
                p, n = args[0][1], args[1][1]
                a = (prog.dev + 255) // 256 * 256
                if n <= 0 or a + n > DEV_FIN:
                    prog.derniere = 2
                    return 2
                prog.dev = a + n
                prog.mem[a:a + n] = bytes(n)
                prog.allocs.append(Allocation(a, n, geree))
                ecrire_ptr(p, a, node)
                return 0
            return f

        def cuda_free(args, node):
            prog.synchroniser()
            a = args[0][1]
            if a == 0:
                return erreur(0)
            al = prog.allocation(a)
            if al is None or al.debut != a or al.libre:
                prog.derniere = 1
                return erreur(1)
            al.libre = True
            return erreur(0)

        def zone_dev(a, n):
            al = prog.allocation(a)
            return al is not None and not al.libre and a + n <= al.debut + al.taille

        def cuda_memcpy(args, node):
            prog.synchroniser()
            if prog.collante:
                return prog.collante
            dst, src, n, sens = (x[1] for x in args)
            dev_dst, dev_src = DEV_DEBUT <= dst < DEV_FIN, DEV_DEBUT <= src < DEV_FIN
            if sens == 4:
                sens = {(False, True): 1, (True, False): 2, (True, True): 3, (False, False): 0}[(dev_dst, dev_src)]
            attendu = {0: (False, False), 1: (True, False), 2: (False, True), 3: (True, True)}.get(sens)
            if attendu is None:
                prog.derniere = 21
                return 21
            if (dev_dst, dev_src) != attendu:
                prog.derniere = 1
                prog.notes.append("cudaMemcpy a renvoyé cudaErrorInvalidValue : le sens %s ne correspond pas aux pointeurs (destination %s, source %s)" % (
                    ["cudaMemcpyHostToHost", "cudaMemcpyHostToDevice", "cudaMemcpyDeviceToHost", "cudaMemcpyDeviceToDevice"][sens],
                    "GPU" if dev_dst else "CPU", "GPU" if dev_src else "CPU"))
                return 1
            if dev_dst and not zone_dev(dst, n) or dev_src and not zone_dev(src, n):
                prog.derniere = 1
                prog.notes.append("cudaMemcpy de %d octets dépasse la zone allouée par cudaMalloc : cudaErrorInvalidValue" % n)
                return 1
            Programme.verifier_zone(prog, dst, n, node)
            Programme.verifier_zone(prog, src, n, node)
            prog.mem[dst:dst + n] = prog.mem[src:src + n]
            return 0

        def cuda_memset(args, node):
            prog.synchroniser()
            if prog.collante:
                return prog.collante
            a, v, n = (x[1] for x in args)
            if not zone_dev(a, n):
                prog.derniere = 1
                return 1
            prog.mem[a:a + n] = bytes([v & 0xFF]) * n
            return 0

        def sync(args, node):
            prog.synchroniser()
            if prog.collante:
                prog.non_vues.clear()
            return prog.collante or 0

        def last(args, node):
            e = prog.collante or prog.derniere
            prog.derniere = 0
            prog.non_vues.clear()
            return e

        def peek(args, node):
            prog.non_vues.clear()
            return prog.collante or prog.derniere

        def err_string(args, node):
            code = args[0][1]
            if code not in prog.chaine_err:
                b = (MESSAGES.get(code, "unknown error")).encode() + b"\0"
                a = prog.allouer_global(len(b), 1)
                prog.mem[a:a + len(b)] = b
                prog.chaine_err[code] = a
            return prog.chaine_err[code]

        def nb_gpu(args, node):
            Programme.ecriveur(prog, INT, node)(args[0][1], 1)
            return 0

        def proprietes(args, node):
            a = args[0][1]
            nom = b"Boucle GPU simule (comme une Tesla T4)\0"
            m = prog.mem
            m[a:a + 256] = nom.ljust(256, b"\0")
            vals = struct.pack("<QQiii3i3iiiii", 16 << 30, 49152, 32, 1024, 1024, 1024, 64, 2147483647, 65535, 65535, 40, 7, 5, 1590000, 0)
            m[a + 256:a + 256 + len(vals)] = vals
            return 0

        def rien(args, node):
            return erreur(0)

        nouvelles = {
            "cudaMalloc": (INT, [vp, ULONG], False, malloc_dev(False)),
            "cudaMallocManaged": (INT, [vp, ULONG], False, malloc_dev(True)),
            "cudaFree": (INT, [vp], False, cuda_free),
            "cudaMemcpy": (INT, [vp, vp, ULONG, INT], False, cuda_memcpy),
            "cudaMemset": (INT, [vp, INT, ULONG], False, cuda_memset),
            "cudaDeviceSynchronize": (INT, [], False, sync),
            "cudaGetLastError": (INT, [], False, last),
            "cudaPeekAtLastError": (INT, [], False, peek),
            "cudaGetErrorString": (ptr(CHAR), [INT], False, err_string),
            "cudaGetErrorName": (ptr(CHAR), [INT], False, err_string),
            "cudaGetDeviceCount": (INT, [ptr(INT)], False, nb_gpu),
            "cudaGetDeviceProperties": (INT, [vp, INT], False, proprietes),
            "cudaSetDevice": (INT, [INT], False, rien),
            "cudaDeviceReset": (INT, [], False, sync),
        }
        for nom, (ret, params, var, py) in nouvelles.items():
            t = T("func", 1, 1)
            t.ret, t.params, t.variadique = ret, params, var
            f = minic.Fonction(nom, t, minic.BASE_FONCTIONS + len(self.fonctions))
            f.native = py
            self.fonctions.append(f)
            self.portees[0][nom] = ("func", f)
            self.natives[nom] = py
        vieux_malloc = self.natives["malloc"]

        def malloc_hote(args, node):
            a = vieux_malloc(args, node)
            if a and a + args[0][1] > DEV_DEBUT:
                prog.tas = a
                return 0
            return a
        for f in self.fonctions:
            if f.nom == "malloc":
                f.native = malloc_hote
            if f.nom == "calloc":
                f.native = lambda args, node: malloc_hote([(ULONG, args[0][1] * args[1][1])], node)
        self.natives["malloc"] = malloc_hote


def preparer(source):
    noyaux = re.findall(r"__global__\s+(?:static\s+)?void\s+([A-Za-z_]\w*)\s*\(", source)
    pp = Preprocesseur({})
    for k, v in MACROS_CUDA.items():
        pp.macros[k] = (None, v)
    texte = transformer(pp.traiter(source.replace("assert(", "__boucle_assert(")))
    try:
        ast = c_parser.CParser().parse(PRELUDE + CUDA_PRELUDE + texte, filename="<code>")
    except c_parser.ParseError as e:
        m = re.match(r"(?:[^:]*):(\d+):(\d+): (.*)", str(e))
        if m:
            raise ErreurC("ligne %s : erreur de syntaxe (%s) ; un point-virgule ou une accolade manquant ? "
                          "(Boucle simule CUDA C : pas de classes, de templates ni de std::)" % (m.group(1), m.group(3).replace("before:", "avant").strip()))
        raise ErreurC("erreur de syntaxe : %s" % e)
    return ast, noyaux


def executer(source, sortie=None):
    """Compile et exécute un programme CUDA C ; écrit sa sortie puis les notes de Boucle. Renvoie le code de retour."""
    import sys
    ast, noyaux = preparer(source)
    prog = ProgrammeCuda(noyaux)
    code = 0
    try:
        prog.compiler(ast)
        code = prog.executer()
    except SortieProgramme as e:
        code = e.args[0]
    except RecursionError:
        raise ErreurC("expression ou récursion trop profonde")
    finally:
        if prog.file:
            prog.notes.append("%d lancement(s) de noyau jamais synchronisé(s) avant la fin du programme : sur un vrai GPU, leur travail et leurs printf "
                              "peuvent ne jamais apparaître ; appelle cudaDeviceSynchronize() (ou cudaMemcpy) avant de lire les résultats" % len(prog.file))
        sortie = sortie or sys.stdout
        sortie.write(prog.sortie.decode("utf-8", errors="replace"))
        for n in prog.non_vues + prog.notes:
            sortie.write("(Boucle : %s.)\n" % n)
        sortie.flush()
    return code
