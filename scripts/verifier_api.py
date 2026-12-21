"""Vérifie les API citées dans les extraits « non exécutés » (```py norun) du cours LLM.

Ces extraits appellent des bibliothèques absentes du navigateur (transformers, tokenizers, tiktoken…) et des modèles
qu'on ne télécharge pas. On ne peut donc pas les exécuter, mais on peut vérifier, aux versions épinglées dans
requirements-api.txt, que tout ce qu'ils nomment existe :
  - chaque extrait est du Python valide (compile) ;
  - chaque module importé est installé, et chaque nom importé (from m import nom) existe dans ce module ;
  - chaque chaîne d'attributs partant d'un module ou d'un nom importé (tiktoken.get_encoding,
    AutoTokenizer.from_pretrained, pre_tokenizers.ByteLevel.alphabet) se résout ;
  - les arguments nommés d'un appel à une fonction ou classe ainsi résolue figurent dans sa signature, quand Python
    peut la lire et qu'elle n'accepte pas **kwargs.
Les méthodes appelées sur des objets construits à l'exécution (enc.encode, modele.generate) ne sont pas vérifiables
statiquement : la leçon les cite d'après la documentation de la version indiquée.

Usage : pip install -r requirements-api.txt && python scripts/verifier_api.py
"""
import ast
import importlib
import inspect
import json
import pathlib
import subprocess
import sys
import warnings

RACINE = pathlib.Path(__file__).resolve().parent.parent
COURS = ["llm"]
EXTRAIRE = """
import { COURSES } from "./public/content/index.js";
const sortie = [];
for (const c of COURSES) if (%s.includes(c.id)) for (const l of c.lessons)
  for (const [, lang, opts, code] of (l.theory || "").matchAll(/~~~(\\w+)([^\\n]*)\\n([\\s\\S]*?)\\n~~~/g))
    if (lang === "py" && /norun/.test(opts)) sortie.push({ id: l.id, code });
console.log(JSON.stringify(sortie));
"""


def extraits():
    r = subprocess.run(["node", "--input-type=module", "-e", EXTRAIRE % json.dumps(COURS)], cwd=RACINE,
                       capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def chaine(noeud):
    """a.b.c → ["a", "b", "c"] ; None si la chaîne ne part pas d'un simple nom."""
    morceaux = []
    while isinstance(noeud, ast.Attribute):
        morceaux.append(noeud.attr)
        noeud = noeud.value
    if isinstance(noeud, ast.Name):
        return [noeud.id] + morceaux[::-1]
    return None


def valeur_connue(obj, chemin, valeur):
    """Les noms passés en premier argument qu'on peut vérifier : tâches de pipeline, encodages de tiktoken."""
    module = getattr(obj, "__module__", "") or ""
    if module.startswith("transformers") and getattr(obj, "__name__", "") == "pipeline":
        from transformers.pipelines import SUPPORTED_TASKS
        if valeur not in SUPPORTED_TASKS:
            return [f"{chemin}() : tâche inconnue {valeur!r} à cette version"]
    if module.startswith("tiktoken") and getattr(obj, "__name__", "") == "get_encoding":
        import tiktoken
        if valeur not in tiktoken.list_encoding_names():
            return [f"{chemin}() : encodage inconnu {valeur!r}"]
    return []


def verifier(code):
    problemes = []
    try:
        arbre = ast.parse(code)
        compile(arbre, "<extrait>", "exec")
    except SyntaxError as e:
        return [f"syntaxe : {e}"]
    connus = {}  # nom local → objet Python réel
    for n in ast.walk(arbre):
        if isinstance(n, ast.Import):
            for a in n.names:
                try:
                    module = importlib.import_module(a.name)
                except ImportError as e:
                    problemes.append(f"module introuvable : {a.name} ({e})")
                    continue
                if a.asname:
                    connus[a.asname] = module
                else:
                    connus[a.name.split(".")[0]] = importlib.import_module(a.name.split(".")[0])
        elif isinstance(n, ast.ImportFrom) and n.module:
            try:
                module = importlib.import_module(n.module)
            except ImportError as e:
                problemes.append(f"module introuvable : {n.module} ({e})")
                continue
            for a in n.names:
                try:
                    connus[a.asname or a.name] = getattr(module, a.name)
                except AttributeError:
                    try:
                        connus[a.asname or a.name] = importlib.import_module(f"{n.module}.{a.name}")
                    except ImportError:
                        problemes.append(f"{n.module} n'a pas de {a.name}")
    resolus = {}
    for n in ast.walk(arbre):
        if isinstance(n, ast.Attribute) and not isinstance(getattr(n, "_parent", None), ast.Attribute):
            c = chaine(n)
            if not c or c[0] not in connus:
                continue
            obj, chemin = connus[c[0]], c[0]
            for nom in c[1:]:
                chemin += "." + nom
                try:
                    obj = getattr(obj, nom)
                except AttributeError:
                    problemes.append(f"{chemin} n'existe pas")
                    break
                except ImportError as e:  # objet factice de transformers sans PyTorch : on s'arrête là
                    obj = None
                    break
            else:
                resolus[id(n)] = (chemin, obj)
        for enfant in ast.iter_child_nodes(n):
            enfant._parent = n
    for n in ast.walk(arbre):
        if not isinstance(n, ast.Call):
            continue
        if isinstance(n.func, ast.Name) and n.func.id in connus:
            chemin, obj = n.func.id, connus[n.func.id]
        elif id(n.func) in resolus:
            chemin, obj = resolus[id(n.func)]
        else:
            continue
        premier = n.args[0].value if n.args and isinstance(n.args[0], ast.Constant) and isinstance(n.args[0].value, str) else None
        if premier is not None:
            problemes += valeur_connue(obj, chemin, premier)
        try:
            sig = inspect.signature(obj)
        except (TypeError, ValueError, ImportError):
            continue
        if any(p.kind is p.VAR_KEYWORD for p in sig.parameters.values()):
            continue
        for k in n.keywords:
            if k.arg and k.arg not in sig.parameters:
                problemes.append(f"{chemin}() n'accepte pas l'argument {k.arg}=")
    return problemes


def main():
    warnings.filterwarnings("ignore")
    total, erreurs = 0, 0
    for e in extraits():
        total += 1
        for p in verifier(e["code"]):
            erreurs += 1
            print(f"✗ {e['id']} — {p}")
    print(f"{total} extraits non exécutés vérifiés, {erreurs} problème(s).")
    sys.exit(1 if erreurs else 0)


if __name__ == "__main__":
    main()
