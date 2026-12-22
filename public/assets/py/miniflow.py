"""miniflow : le sous-ensemble de MLflow utilisé par le cours MLOps, en Python pur, pour le navigateur.

MLflow n'existe pas dans Pyodide (il lui faut un serveur, une base SQL et des dizaines de dépendances). Comme minikeras
pour Keras, ce module prend sa place quand le code importe « mlflow » (voir harness._prepare_mlflow) ; en CI, le même
code est exécuté avec le vrai MLflow 3.19 (scripts/verifier_mlflow.mjs), et tests/mlflow/test_contrat_miniflow.py
vérifie que chaque fonction et chaque argument d'ici existent dans le vrai.

Ce qui est imité : expériences et runs (paramètres, métriques avec leur historique, tags, artefacts texte et JSON),
search_runs (un DataFrame pandas aux mêmes noms de colonnes, filtres et tris simples), log_model pour scikit-learn
(le modèle est sérialisé par pickle, comme le format par défaut), le registre (versions, alias) et le chargement par
URI (models:/nom@alias, models:/nom/version, models:/m-…, runs:/…/nom). Tout est en mémoire, le temps d'une exécution.
Ce qui ne l'est pas : le serveur et l'interface web, les signatures de modèles, l'autolog, les traces de LLM.
"""
import copy
import hashlib
import json
import pickle
import re
import sys
import time
import types

__version__ = "3.19.0"
_OPS = {"=": lambda a, b: a == b, "!=": lambda a, b: a != b, ">": lambda a, b: a > b, ">=": lambda a, b: a >= b,
        "<": lambda a, b: a < b, "<=": lambda a, b: a <= b}


class MlflowException(Exception):
    def __init__(self, message, error_code="INVALID_PARAMETER_VALUE"):
        super().__init__(message)
        self.message, self.error_code = message, error_code


class _Etat:
    def __init__(self):
        self.compteur = 0
        self.uri = "sqlite:///mlflow.db"
        self.experiences = {"Default": "0"}
        self.active_exp = "0"
        self.runs, self.pile = {}, []
        self.modeles, self.registre = {}, {}

    def identifiant(self):
        self.compteur += 1
        return hashlib.sha256(f"miniflow-{self.compteur}".encode()).hexdigest()[:32]


_E = _Etat()


def _reinitialiser():
    """Pour les tests : repart d'un état vide (le vrai MLflow repart d'une base vide dans un nouveau dossier)."""
    global _E
    _E = _Etat()


# ---------------------------------------------------------------- entités
class _Info:
    def __init__(self, run):
        self.run_id = run["run_id"]
        self.run_name = run["run_name"]
        self.experiment_id = run["experiment_id"]
        self.status = run["status"]
        self.start_time, self.end_time = run["start_time"], run["end_time"]
        self.artifact_uri = f"mlflow-artifacts:/{run['experiment_id']}/{run['run_id']}/artifacts"


class _Donnees:
    def __init__(self, run):
        self.params = dict(run["params"])
        self.metrics = {k: v[-1][1] for k, v in run["metrics"].items()}
        self.tags = dict(run["tags"])


class Run:
    def __init__(self, run):
        self.info, self.data = _Info(run), _Donnees(run)


class ActiveRun(Run):
    def __enter__(self):
        return self

    def __exit__(self, type_exc, *_):
        end_run("FAILED" if type_exc else "FINISHED")
        return False


class Experiment:
    def __init__(self, name, experiment_id):
        self.name, self.experiment_id = name, experiment_id


class ModelInfo:
    def __init__(self, model_id, run_id, name):
        self.model_id, self.run_id, self.name = model_id, run_id, name
        self.model_uri = f"models:/{model_id}"
        self.artifact_path = name


class ModelVersion:
    def __init__(self, v):
        self.name, self.version, self.run_id, self.source = v["name"], v["version"], v["run_id"], v["source"]
        self.aliases = list(v["aliases"])
        self.creation_timestamp = v["creation_timestamp"]


# ---------------------------------------------------------------- suivi
def set_tracking_uri(uri):
    _E.uri = str(uri)


def get_tracking_uri():
    return _E.uri


def set_experiment(experiment_name=None, experiment_id=None):
    if experiment_name is None and experiment_id is None:
        raise MlflowException("Must specify exactly one of: `experiment_id` or `experiment_name`.")
    if experiment_name is not None:
        if experiment_name not in _E.experiences:
            _E.experiences[experiment_name] = str(len(_E.experiences))
        experiment_id = _E.experiences[experiment_name]
    _E.active_exp = experiment_id
    nom = next(n for n, i in _E.experiences.items() if i == experiment_id)
    return Experiment(nom, experiment_id)


def _run_actif():
    if not _E.pile:
        start_run()
    return _E.runs[_E.pile[-1]]


def start_run(run_id=None, experiment_id=None, run_name=None, nested=False, tags=None, description=None):
    if _E.pile and not nested:
        raise MlflowException(f"Run with UUID {_E.pile[-1]} is already active. To start a new run, first end the "
                              "current run with mlflow.end_run(). To start a nested run, call start_run with nested=True")
    if run_id is not None:
        run = _E.runs[run_id]
        run["status"] = "RUNNING"
    else:
        rid = _E.identifiant()
        run = {"run_id": rid, "run_name": run_name or f"run-{_E.compteur}", "experiment_id": experiment_id or _E.active_exp,
               "status": "RUNNING", "start_time": int(time.time() * 1000) + _E.compteur, "end_time": None,
               "params": {}, "metrics": {}, "tags": {"mlflow.runName": run_name or f"run-{_E.compteur}"}, "artifacts": {}}
        if nested and _E.pile:
            run["tags"]["mlflow.parentRunId"] = _E.pile[-1]
        run["tags"].update({k: str(v) for k, v in (tags or {}).items()})
        _E.runs[rid] = run
    _E.pile.append(run["run_id"])
    return ActiveRun(run)


def end_run(status="FINISHED"):
    if _E.pile:
        run = _E.runs[_E.pile.pop()]
        run["status"], run["end_time"] = status, int(time.time() * 1000) + _E.compteur


def active_run():
    return ActiveRun(_E.runs[_E.pile[-1]]) if _E.pile else None


def log_param(key, value, synchronous=None):
    run = _run_actif()
    v = str(value)
    if key in run["params"] and run["params"][key] != v:
        raise MlflowException(f"Changing param values is not allowed. Param with key='{key}' was already logged with "
                              f"value='{run['params'][key]}' for run ID='{run['run_id']}'. Attempted logging new value '{v}'.")
    run["params"][key] = v
    return value


def log_params(params, synchronous=None, run_id=None):
    for k, v in params.items():
        log_param(k, v)


def log_metric(key, value, step=None, synchronous=None, timestamp=None, run_id=None):
    run = _E.runs[run_id] if run_id else _run_actif()
    run["metrics"].setdefault(key, []).append((step or 0, float(value)))


def log_metrics(metrics, step=None, synchronous=None, run_id=None, timestamp=None):
    for k, v in metrics.items():
        log_metric(k, v, step=step, run_id=run_id)


def set_tag(key, value, synchronous=None):
    _run_actif()["tags"][key] = str(value)


def set_tags(tags, synchronous=None):
    for k, v in tags.items():
        set_tag(k, v)


def log_dict(dictionary, artifact_file, run_id=None):
    (_E.runs[run_id] if run_id else _run_actif())["artifacts"][artifact_file] = json.dumps(dictionary, ensure_ascii=False)


def log_text(text, artifact_file, run_id=None):
    (_E.runs[run_id] if run_id else _run_actif())["artifacts"][artifact_file] = text


def _valeur_run(run, cle):
    espace, _, nom = cle.partition(".")
    if espace == "metrics":
        return run["metrics"][nom][-1][1] if nom in run["metrics"] else None
    if espace == "params":
        return run["params"].get(nom)
    if espace == "tags":
        return run["tags"].get(nom)
    if cle in ("attributes.run_name", "run_name"):
        return run["run_name"]
    if cle in ("attributes.status", "status"):
        return run["status"]
    return run.get(cle)


def _filtrer(runs, filtre):
    for clause in [c for c in re.split(r"\s+(?:AND|and)\s+", filtre.strip()) if c]:
        m = re.match(r"\s*([\w.]+|`[^`]+`)\s*(=|!=|>=|<=|>|<)\s*(.+?)\s*$", clause)
        if not m:
            raise MlflowException(f"Invalid filter string '{filtre}'")
        cle, op, val = m.group(1).strip("`"), m.group(2), m.group(3)
        texte = val[0] in "'\""
        val = val.strip("'\"") if texte else float(val)
        garde = []
        for r in runs:
            x = _valeur_run(r, cle)
            if x is None:
                continue
            if not texte and isinstance(x, str):
                x = float(x)
            if _OPS[op](x, val):
                garde.append(r)
        runs = garde
    return runs


def search_runs(experiment_ids=None, filter_string="", run_view_type=1, max_results=100000, order_by=None,
                output_format="pandas", search_all_experiments=False, experiment_names=None):
    import pandas as pd
    if experiment_names:
        experiment_ids = [_E.experiences[n] for n in experiment_names if n in _E.experiences]
    ids = set(experiment_ids or ([] if search_all_experiments else [_E.active_exp]))
    runs = [r for r in _E.runs.values() if search_all_experiments or r["experiment_id"] in ids]
    runs = _filtrer(runs, filter_string) if filter_string else runs
    runs.sort(key=lambda r: -r["start_time"])                           # par défaut : le plus récent d'abord
    for critere in reversed(order_by or []):
        cle, _, sens = critere.partition(" ")
        desc = sens.strip().upper() == "DESC"
        avec = [r for r in runs if _valeur_run(r, cle) is not None]
        sans = [r for r in runs if _valeur_run(r, cle) is None]
        runs = sorted(avec, key=lambda r: _valeur_run(r, cle), reverse=desc) + sans
    runs = runs[:max_results]
    if output_format == "list":
        return [Run(r) for r in runs]
    lignes = []
    for r in runs:
        ligne = {"run_id": r["run_id"], "experiment_id": r["experiment_id"], "status": r["status"],
                 "artifact_uri": _Info(r).artifact_uri,
                 "start_time": pd.to_datetime(r["start_time"], unit="ms", utc=True),
                 "end_time": pd.to_datetime(r["end_time"], unit="ms", utc=True) if r["end_time"] else pd.NaT}
        ligne.update({f"metrics.{k}": v[-1][1] for k, v in r["metrics"].items()})
        ligne.update({f"params.{k}": v for k, v in r["params"].items()})
        ligne.update({f"tags.{k}": v for k, v in r["tags"].items()})
        lignes.append(ligne)
    df = pd.DataFrame(lignes)
    if df.empty:
        return pd.DataFrame(columns=["run_id", "experiment_id", "status", "artifact_uri", "start_time", "end_time"])
    fixes = ["run_id", "experiment_id", "status", "artifact_uri", "start_time", "end_time"]
    autres = [c for c in df.columns if c not in fixes]
    ordre = sorted([c for c in autres if c.startswith("metrics.")]) + sorted([c for c in autres if c.startswith("params.")]) \
        + sorted([c for c in autres if c.startswith("tags.")])
    return df[fixes + ordre]


# ---------------------------------------------------------------- modèles et registre
def _log_model(sk_model, artifact_path=None, name=None, input_example=None, signature=None, registered_model_name=None,
               **_):
    nom = name or artifact_path or "model"
    run = _run_actif()
    mid = "m-" + _E.identifiant()
    _E.modeles[mid] = {"octets": pickle.dumps(sk_model), "run_id": run["run_id"], "name": nom}
    run["tags"].setdefault("mlflow.loggedModels", nom)
    info = ModelInfo(mid, run["run_id"], nom)
    if registered_model_name:
        register_model(info.model_uri, registered_model_name)
    return info


def register_model(model_uri, name, await_registration_for=300, tags=None):
    mid = _resoudre_logged(model_uri)
    modele = _E.modeles[mid]
    entree = _E.registre.setdefault(name, {"versions": [], "aliases": {}})
    # le numéro de version est un entier, comme dans le vrai MLflow (base SQL)
    v = {"name": name, "version": len(entree["versions"]) + 1, "run_id": modele["run_id"], "source": f"models:/{mid}",
         "model_id": mid, "aliases": [], "creation_timestamp": int(time.time() * 1000)}
    entree["versions"].append(v)
    return ModelVersion(v)


def _resoudre_logged(uri):
    if uri.startswith("models:/m-"):
        return uri.split("/", 1)[1]
    m = re.match(r"runs:/([^/]+)/(.+)$", uri)
    if m:
        return next(k for k, v in _E.modeles.items() if v["run_id"] == m.group(1) and v["name"] == m.group(2))
    m = re.match(r"models:/([^/@]+)(?:@(.+)|/(\d+))$", uri)
    if m:
        nom, alias, version = m.groups()
        if nom not in _E.registre:
            raise MlflowException(f"Registered Model with name={nom} not found", "RESOURCE_DOES_NOT_EXIST")
        entree = _E.registre[nom]
        if alias:
            if alias not in entree["aliases"]:
                raise MlflowException(f"Registered model alias {alias} not found.", "INVALID_PARAMETER_VALUE")
            version = entree["aliases"][alias]
        return entree["versions"][int(version) - 1]["model_id"]
    raise MlflowException(f"Not a valid model URI: {uri}")


class PyFuncModel:
    def __init__(self, modele):
        self._modele = modele

    def predict(self, data, params=None):
        return self._modele.predict(data)

    def unwrap_python_model(self):
        return self._modele


def _charger_sklearn(model_uri, dst_path=None):
    return pickle.loads(_E.modeles[_resoudre_logged(model_uri)]["octets"])


def _charger_pyfunc(model_uri, suppress_warnings=False, dst_path=None, model_config=None):
    return PyFuncModel(_charger_sklearn(model_uri))


class MlflowClient:
    def __init__(self, tracking_uri=None, registry_uri=None):
        pass

    def get_run(self, run_id):
        return Run(_E.runs[run_id])

    def get_metric_history(self, run_id, key):
        return [types.SimpleNamespace(key=key, value=v, step=s) for s, v in _E.runs[run_id]["metrics"].get(key, [])]

    def create_experiment(self, name, artifact_location=None, tags=None):
        if name in _E.experiences:
            raise MlflowException(f"Experiment '{name}' already exists.", "RESOURCE_ALREADY_EXISTS")
        _E.experiences[name] = str(len(_E.experiences))
        return _E.experiences[name]

    def set_registered_model_alias(self, name, alias, version):
        entree = _E.registre[name]
        ancienne = entree["aliases"].get(alias)
        if ancienne:
            entree["versions"][int(ancienne) - 1]["aliases"].remove(alias)
        entree["aliases"][alias] = int(version)
        entree["versions"][int(version) - 1]["aliases"].append(alias)

    def delete_registered_model_alias(self, name, alias):
        entree = _E.registre[name]
        version = entree["aliases"].pop(alias)
        entree["versions"][int(version) - 1]["aliases"].remove(alias)

    def get_model_version_by_alias(self, name, alias):
        entree = _E.registre[name]
        if alias not in entree["aliases"]:
            raise MlflowException(f"Registered model alias {alias} not found.", "INVALID_PARAMETER_VALUE")
        return ModelVersion(entree["versions"][int(entree["aliases"][alias]) - 1])

    def get_model_version(self, name, version):
        return ModelVersion(_E.registre[name]["versions"][int(version) - 1])

    def search_model_versions(self, filter_string=None, max_results=10000, order_by=None, page_token=None):
        m = re.match(r"\s*name\s*=\s*'([^']+)'\s*$", filter_string or "")
        noms = [m.group(1)] if m else list(_E.registre)
        return [ModelVersion(v) for n in noms if n in _E.registre for v in reversed(_E.registre[n]["versions"])]


# ---------------------------------------------------------------- installation à la place de « mlflow »
def installer():
    """Enregistre ce module sous les noms mlflow, mlflow.sklearn, mlflow.pyfunc, mlflow.tracking, mlflow.exceptions."""
    _reinitialiser()
    racine = sys.modules[__name__]
    sk = types.ModuleType("mlflow.sklearn")
    sk.log_model, sk.load_model = _log_model, _charger_sklearn
    pf = types.ModuleType("mlflow.pyfunc")
    pf.load_model, pf.PyFuncModel = _charger_pyfunc, PyFuncModel
    tr = types.ModuleType("mlflow.tracking")
    tr.MlflowClient = MlflowClient
    ex = types.ModuleType("mlflow.exceptions")
    ex.MlflowException = MlflowException
    racine.sklearn, racine.pyfunc, racine.tracking, racine.exceptions = sk, pf, tr, ex
    sys.modules.update({"mlflow": racine, "mlflow.sklearn": sk, "mlflow.pyfunc": pf, "mlflow.tracking": tr,
                        "mlflow.exceptions": ex})
