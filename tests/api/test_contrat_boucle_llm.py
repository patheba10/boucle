"""Le LLM factice boucle_llm a la même forme que le SDK anthropic épinglé dans requirements-api.txt.

Les leçons promettent qu'un code écrit contre boucle_llm se transpose à anthropic.Anthropic() en changeant une ligne.
Ce test le vérifie, champ par champ : chaque attribut d'un objet de réponse factice existe dans le modèle du SDK,
chaque argument accepté par messages.create aussi, et les erreurs ont les mêmes noms et codes HTTP.
Lancé par le job CI « Vérifier les API citées » : python -m pytest -q tests/api
"""
import inspect
import pathlib
import sys
import typing

import anthropic
import pytest
from anthropic.types import Message, TextBlock, ToolUseBlock, Usage

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "public" / "assets" / "py"))
import boucle_llm  # noqa: E402

CLIENT = boucle_llm.Client()
REPONSE = CLIENT.messages.create(model="m", max_tokens=50, messages=[{"role": "user", "content": "Bonjour"}])
OUTIL = CLIENT.messages.create(
    model="m", max_tokens=50, messages=[{"role": "user", "content": "Quelle météo à Gatineau ?"}],
    tools=[{"name": "meteo", "description": "météo d'une ville", "input_schema": {"type": "object", "properties": {}}}],
    tool_choice={"type": "tool", "name": "meteo"})


@pytest.mark.parametrize("factice, modele", [(REPONSE, Message), (REPONSE.content[0], TextBlock),
                                             (OUTIL.content[0], ToolUseBlock), (REPONSE.usage, Usage)])
def test_memes_champs(factice, modele):
    manquants = set(vars(factice)) - set(modele.model_fields)
    assert not manquants, f"{type(factice).__name__} : champs absents du SDK : {manquants}"


def test_valeurs_litterales():
    raisons = typing.get_args(typing.get_args(Message.model_fields["stop_reason"].annotation)[0])
    for r in ("end_turn", "max_tokens", "stop_sequence", "tool_use"):
        assert r in raisons
    assert REPONSE.type == "message" and REPONSE.role == "assistant"
    assert REPONSE.content[0].type == "text" and OUTIL.content[0].type == "tool_use"


def test_arguments_de_create():
    sdk = set(inspect.signature(anthropic.Anthropic(api_key="x").messages.create).parameters)
    factice = set(inspect.signature(CLIENT.messages.create).parameters) - {"autres"}
    assert factice <= sdk, f"arguments inconnus du SDK : {factice - sdk}"
    assert "temperature" not in factice and "temperature" not in sdk   # sortie de la signature dans le SDK 2.x


@pytest.mark.parametrize("nom, code", [("BadRequestError", 400), ("RateLimitError", 429), ("OverloadedError", 529)])
def test_erreurs(nom, code):
    assert issubclass(getattr(anthropic, nom), anthropic.APIStatusError)
    assert getattr(boucle_llm, nom).status_code == code
    assert issubclass(getattr(boucle_llm, nom), boucle_llm.APIStatusError)
    assert hasattr(anthropic, "APITimeoutError") and hasattr(anthropic, "APIError")
