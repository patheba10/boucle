/* boucle_llm : le LLM factice des leçons 3c. Validation des requêtes, pannes simulées, règles de réponse, comptes.
   La conformité des noms de champs avec le SDK anthropic est vérifiée à part, dans le job « Vérifier les API citées »
   (tests/api/test_contrat_boucle_llm.py). */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RUNNER = fileURLToPath(new URL("../../scripts/run_py.py", import.meta.url));
const py = (code) => JSON.parse(spawnSync("python3", [RUNNER], { input: JSON.stringify({ code, stdin: "" }), encoding: "utf8" }).stdout);
const lignes = (r) => { assert.equal(r.err, null, r.err); return r.out.trimEnd().split("\n"); };

test("requêtes invalides : mêmes erreurs 400 que l'API ; pas de temperature, comme le SDK anthropic 2.x", () => {
  const r = py(`import boucle_llm as b
c = b.Client()
for kw in [dict(model="m", max_tokens=0, messages=[{"role": "user", "content": "x"}]),
           dict(model="m", max_tokens=10, messages=[{"role": "assistant", "content": "x"}]),
           dict(model="m", max_tokens=10, messages=[{"role": "user", "content": "x"}, {"role": "user", "content": "y"}]),
           dict(model="m", max_tokens=10, messages=[])]:
    try:
        c.messages.create(**kw)
    except b.BadRequestError as e:
        print(e.status_code, e.body["error"]["type"])
try:
    c.messages.create(model="m", max_tokens=10, messages=[{"role": "user", "content": "x"}], temperature=0)
except TypeError as e:
    print("TypeError")
print(c.appels)`);
  assert.deepEqual(lignes(r), [...Array(4).fill("400 invalid_request_error"), "TypeError", "0"]);
});

test("pannes simulées dans l'ordre, puis plus de panne ; journal et compteur", () => {
  const r = py(`import boucle_llm as b
c = b.Client(pannes=["limite", "surcharge", "delai", None])
m = [{"role": "user", "content": "Bonjour"}]
for _ in range(5):
    try:
        rep = c.messages.create(model="m", max_tokens=50, messages=m)
        print("ok", rep.stop_reason, rep.id)
    except b.APIStatusError as e:
        print(type(e).__name__, e.status_code)
    except b.APITimeoutError:
        print("APITimeoutError")
print(c.appels, [j["panne"] for j in c.journal])
try:
    c.messages.create(model="m", max_tokens=50, messages=m, timeout=0.1)
except b.APITimeoutError:
    print("délai dépassé")
try:
    b.Client(pannes=["inconnue"])
except ValueError:
    print("ValueError")`);
  assert.deepEqual(lignes(r), ["RateLimitError 429", "OverloadedError 529", "APITimeoutError", "ok end_turn msg_boucle_0004",
    "ok end_turn msg_boucle_0005", "5 ['limite', 'surcharge', 'delai', None, None]", "délai dépassé", "ValueError"]);
});

test("schéma JSON rempli à partir du texte ; JSON coupé quand la panne le demande", () => {
  const r = py(`import json, boucle_llm as b
schema = {"type": "object", "properties": {
    "montant": {"type": "number", "description": "montant demandé en euros"},
    "duree_mois": {"type": "integer", "description": "durée du prêt en mois"},
    "revenu_mensuel": {"type": "number", "description": "revenu net mensuel"},
    "usage": {"type": "string", "enum": ["neuf", "occasion"]},
    "co_emprunteur": {"type": "boolean", "description": "présence d'un co-emprunteur"},
    "apport": {"type": "number", "description": "apport personnel"}}}
texte = "Je souhaite un prêt de 18 500 euros sur 48 mois pour une voiture d'occasion. Mon revenu net mensuel est de 2 950 €, sans co-emprunteur."
c = b.Client(pannes=[None, "json_invalide"])
for _ in range(2):
    rep = c.messages.create(model="m", max_tokens=300, messages=[{"role": "user", "content": texte}],
                            output_config={"format": {"type": "json_schema", "schema": schema}})
    try:
        print(json.loads(rep.content[0].text))
    except json.JSONDecodeError:
        print("JSON invalide")`);
  assert.deepEqual(lignes(r), ["{'montant': 18500, 'duree_mois': 48, 'revenu_mensuel': 2950, 'usage': 'occasion', 'co_emprunteur': False, 'apport': None}", "JSON invalide"]);
});

test("outils : appel quand la demande correspond, réponse finale après tool_result, tool_choice", () => {
  const r = py(`import boucle_llm as b
outils = [{"name": "taux_du_jour", "description": "Donne le taux d'intérêt du jour pour une durée de prêt en mois.",
           "input_schema": {"type": "object", "properties": {"duree_mois": {"type": "integer", "description": "durée en mois"}}, "required": ["duree_mois"]}},
          {"name": "meteo", "description": "Donne la météo d'une ville.", "input_schema": {"type": "object", "properties": {"ville": {"type": "string"}}}}]
c = b.Client()
m = [{"role": "user", "content": "Quel est le taux d'intérêt du jour pour un prêt de 60 mois ?"}]
rep = c.messages.create(model="m", max_tokens=200, messages=m, tools=outils)
appel = rep.content[0]
print(rep.stop_reason, appel.type, appel.name, appel.input, appel.id)
m += [{"role": "assistant", "content": rep.content},
      {"role": "user", "content": [{"type": "tool_result", "tool_use_id": appel.id, "content": "4,9 %"}]}]
fin = c.messages.create(model="m", max_tokens=200, messages=m, tools=outils)
print(fin.stop_reason, fin.content[0].text)
rep = c.messages.create(model="m", max_tokens=200, messages=[{"role": "user", "content": "Bonjour !"}], tools=outils)
print(rep.content[0].type)
rep = c.messages.create(model="m", max_tokens=200, messages=[{"role": "user", "content": "Bonjour !"}], tools=outils, tool_choice={"type": "tool", "name": "meteo"})
print(rep.content[0].name)`);
  assert.deepEqual(lignes(r), ["tool_use tool_use taux_du_jour {'duree_mois': 60} toolu_boucle_0001",
    "end_turn D'après les outils : 4,9 %", "text", "meteo"]);
});

test("contexte (RAG), étiquettes, max_tokens, stop_sequences, comptes de jetons", () => {
  const r = py(`import boucle_llm as b
c = b.Client()
ctx = "<contexte>\\n[P-3.2] Le taux d'endettement ne doit pas dépasser 35 % des revenus nets.\\n[P-4.1] La durée maximale d'un prêt auto est de 84 mois.\\n</contexte>"
q = "<question>Quelle est la durée maximale d'un prêt auto ?</question>"
rep = c.messages.create(model="m", max_tokens=100, messages=[{"role": "user", "content": ctx + q}])
print(rep.content[0].text)
rep = c.messages.create(model="m", max_tokens=100, messages=[{"role": "user", "content": ctx + "<question>Quel est le prix du pain ?</question>"}])
print(rep.content[0].text)
rep = c.messages.create(model="m", max_tokens=20, system="Classe la réclamation. Étiquettes : facturation, livraison, technique",
                        messages=[{"role": "user", "content": "Ma livraison est arrivée avec trois jours de retard."}])
print(rep.content[0].text)
long = c.messages.create(model="m", max_tokens=5, messages=[{"role": "user", "content": "Bonjour"}])
print(long.stop_reason, len(long.content[0].text), long.usage.output_tokens)
s = c.messages.create(model="m", max_tokens=100, messages=[{"role": "user", "content": "Bonjour"}], stop_sequences=[":"])
print(s.stop_reason, s.stop_sequence, s.content[0].text)
print(b.compter_jetons("abcdefgh"), b.compter_jetons(""), c.messages.count_tokens(model="m", messages=[{"role": "user", "content": "x" * 40}]).input_tokens)
print(rep.model_dump()["usage"])`);
  assert.deepEqual(lignes(r), ["La durée maximale d'un prêt auto est de 84 mois. [P-4.1]", "Le contexte fourni ne permet pas de répondre.",
    "livraison", "max_tokens 20 5", "stop_sequence : Je suis boucle_llm, un modèle factice ", "2 0 10",
    "{'input_tokens': 31, 'output_tokens': 3}"]);
});

test("texte libre : le mini-GPT en NumPy, reproductible, qui calcule comme le modèle Keras de la leçon llm-08", () => {
  const r = py(`import boucle_llm as b
c = b.Client(texte_libre="data/minigpt-boucle.txt", temperature_texte=0)
rep = c.messages.create(model="m", max_tokens=15, messages=[{"role": "user", "content": "Un réseau de neurones "}])
print(repr(rep.content[0].text), rep.stop_reason)`);
  assert.deepEqual(lignes(r), ["'de la moyenne de la moyenne de pas de la même de pas de la m' max_tokens"]);
});
