"""miniflow a la forme du vrai MLflow épinglé dans requirements-mlflow.txt.

Chaque fonction, classe et méthode de miniflow existe dans MLflow, et chacun de ses arguments existe dans la signature
du vrai (miniflow en accepte moins, jamais d'autres). Le comportement, lui, est comparé en rejouant le code des leçons
avec les deux (scripts/verifier_mlflow.mjs). Lancé par le job CI « Vérifier le code MLflow ».
"""
import importlib
import inspect
import pathlib
import sys

import mlflow
import mlflow.pyfunc
import mlflow.sklearn
import pytest
from mlflow import MlflowClient

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "public" / "assets" / "py"))
miniflow = importlib.import_module("miniflow")

FONCTIONS = ["set_tracking_uri", "get_tracking_uri", "set_experiment", "start_run", "end_run", "active_run", "log_param",
             "log_params", "log_metric", "log_metrics", "set_tag", "set_tags", "log_dict", "log_text", "search_runs",
             "register_model"]
METHODES = ["get_run", "get_metric_history", "create_experiment", "set_registered_model_alias",
            "delete_registered_model_alias", "get_model_version_by_alias", "get_model_version", "search_model_versions"]


def _arguments(f):
    return {n for n, p in inspect.signature(f).parameters.items() if p.kind not in (p.VAR_KEYWORD, p.VAR_POSITIONAL)} - {"self"}


@pytest.mark.parametrize("nom", FONCTIONS)
def test_fonctions(nom):
    assert _arguments(getattr(miniflow, nom)) <= _arguments(getattr(mlflow, nom))


@pytest.mark.parametrize("nom", METHODES)
def test_methodes_du_client(nom):
    assert _arguments(getattr(miniflow.MlflowClient, nom)) <= _arguments(getattr(MlflowClient, nom))


def test_saveurs_et_exception():
    assert _arguments(miniflow._charger_pyfunc) <= _arguments(mlflow.pyfunc.load_model)
    assert _arguments(miniflow._charger_sklearn) <= _arguments(mlflow.sklearn.load_model)
    reels = _arguments(mlflow.sklearn.log_model) | {"name"}          # name : argument nommé de MLflow 3 (après **kwargs)
    assert _arguments(miniflow._log_model) <= reels
    assert "name" in inspect.signature(mlflow.sklearn.log_model).parameters or "name" in inspect.getsource(mlflow.sklearn.log_model)
    from mlflow.exceptions import MlflowException
    assert issubclass(miniflow.MlflowException, Exception) and hasattr(MlflowException("x"), "message")


def test_version():
    assert miniflow.__version__ == mlflow.__version__
