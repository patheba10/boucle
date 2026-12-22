/* Cours LLM — fragment 3c « Construire avec un LLM » : prompts et sorties structurées (3c-1), puis RAG (3c-2), agents
   et sécurité (3c-3), évaluation et intégration (3c-4). Conception : docs/conception/module-3-llm.md.
   Dans le navigateur, le LLM est boucle_llm (public/assets/py/boucle_llm.py) : un modèle factice et déterministe dont
   l'API a la forme de celle d'Anthropic ; tests/api/test_contrat_boucle_llm.py vérifie cette forme contre le SDK. */
const PY = String.raw;
const FACTICE = `<p><strong>Dans cette leçon</strong>, le LLM est <strong>boucle_llm</strong>, un modèle factice qui tourne dans ton navigateur : ses réponses viennent de règles simples (remplir un schéma à partir du texte, choisir une étiquette, appeler un outil), pas d'un vrai modèle de langage. Ce qui est réel, c'est l'interface : la même que le SDK Python d'Anthropic (version 2.23.0, vérifiée par la CI de Boucle). Le code d'intégration que tu écris ici marche avec un vrai client en changeant une ligne : @@client = anthropic.Anthropic()@@.</p>`;
const API = `<p><strong>Sur ta machine</strong>, avec un vrai modèle : @@pip install anthropic==2.23.0 pydantic@@, une clé d'API dans la variable d'environnement @@ANTHROPIC_API_KEY@@ (jamais dans le code), et un nom de modèle de la documentation d'Anthropic. Chaque appel est facturé selon les jetons d'entrée et de sortie.</p>`;

export default [
  {
    id: "llm-18", section: "Construire avec un LLM", title: "Prompts et sorties structurées", xp: 140, setup: FACTICE + API,
    theory: PY`<p><strong>Intuition.</strong> Dans un programme, un LLM est une fonction qui reçoit du texte et renvoie du texte, avec trois défauts qu'aucune fonction ordinaire n'a : sa sortie peut avoir une forme inattendue, il peut inventer, et il peut échouer (limite de débit, surcharge, délai). Bien l'intégrer, c'est surtout <strong>contraindre</strong> (une consigne claire, des délimiteurs, des exemples, un format imposé) puis <strong>vérifier</strong> (valider chaque sortie contre un schéma, réessayer de façon bornée, refuser plutôt qu'inventer). Le prompt est du code : il se versionne, se teste et se relit.</p>
<p><strong>Formalisation.</strong></p>
~~~text
requête        model, max_tokens (obligatoire), system (la consigne, au-dessus de la conversation),
               messages = [{"role": "user" | "assistant", "content": …}, …]   rôles alternés, en commençant par user
               output_config = {"format": {"type": "json_schema", "schema": …}}   sortie JSON conforme au schéma
réponse        content : liste de blocs ({"type": "text", "text": …} ou {"type": "tool_use", …}),
               stop_reason : end_turn | max_tokens (coupée !) | stop_sequence | tool_use | refusal …,
               usage : input_tokens, output_tokens  → le coût de l'appel
bonnes règles  une tâche par appel ; la consigne dans system, les données dans messages, entre balises
               (<demande>…</demande>) pour séparer instructions et contenu ; le format attendu, exactement ;
               des exemples (few-shot) qui couvrent les cas difficiles ; « si l'information manque, null »
boucle sûre    appeler → si stop_reason = max_tokens : la sortie est incomplète → valider (pydantic) →
               si invalide : réessayer, au plus k fois → sinon : échec explicite, jamais une valeur inventée
erreurs        429 (débit), 529 (surcharge), délai : réessayer après une attente croissante (1 s, 2 s, 4 s…,
               avec un peu de hasard) ; 400 (requête invalide) : ne pas réessayer, corriger le code
~~~
<p>Extraire une demande de crédit auto d'un courriel. Le schéma est une classe pydantic : il sert à la fois à dire au modèle quoi produire (@@model_json_schema()@@) et à vérifier ce qu'il a produit (@@model_validate_json@@) :</p>
~~~py
import json
from typing import Literal
from pydantic import BaseModel, Field, ValidationError
import boucle_llm

class Demande(BaseModel):
    montant: float = Field(gt=0, description="montant demandé en euros")
    duree_mois: int = Field(ge=12, le=96, description="durée du prêt en mois")
    revenu_mensuel: float = Field(gt=0, description="revenu net mensuel en euros")
    usage: Literal["neuf", "occasion"] = Field(description="véhicule neuf ou d'occasion")
    co_emprunteur: bool = Field(description="présence d'un co-emprunteur")
    apport: float | None = Field(default=None, description="apport personnel en euros")

CONSIGNE = ("Tu extrais les informations d'une demande de crédit auto, sans rien inventer : "
            "un champ absent de la demande vaut null.")
client = boucle_llm.Client()                       # sur ta machine : client = anthropic.Anthropic()

courriel = ("Bonjour, je voudrais financer une voiture neuve à 24 900 €, avec un apport de 4 000 €, sur 60 mois. "
            "Je gagne 3 100 € net par mois et ma conjointe sera co-emprunteuse.")
rep = client.messages.create(
    model="boucle-mini", max_tokens=400, system=CONSIGNE,
    messages=[{"role": "user", "content": f"<demande>\n{courriel}\n</demande>"}],
    output_config={"format": {"type": "json_schema", "schema": Demande.model_json_schema()}})
print(rep.stop_reason, "| jetons :", rep.usage.input_tokens, "en entrée,", rep.usage.output_tokens, "en sortie")
print(rep.content[0].text)
print(Demande.model_validate_json(rep.content[0].text))

incomplet = "Je cherche un crédit pour une petite voiture d'occasion, sur 48 mois. Je suis seul."
rep = client.messages.create(
    model="boucle-mini", max_tokens=400, system=CONSIGNE,
    messages=[{"role": "user", "content": f"<demande>\n{incomplet}\n</demande>"}],
    output_config={"format": {"type": "json_schema", "schema": Demande.model_json_schema()}})
print(rep.content[0].text)
try:
    Demande.model_validate_json(rep.content[0].text)
except ValidationError as e:
    print(f"{e.error_count()} champs invalides :", [err["loc"][0] for err in e.errors()])
~~~
<p>Le second courriel ne donne ni montant ni revenu, et ne dit pas clairement s'il y a un co-emprunteur : le modèle (ici factice, mais c'est la consigne qu'on donne à un vrai) renvoie null, et la validation refuse la demande au lieu de laisser passer des valeurs inventées. C'est le bon comportement : une demande incomplète doit revenir au client, pas devenir un dossier avec un revenu imaginaire.</p>
<p>Les pannes, maintenant. Un appel peut échouer (débit, surcharge) ou renvoyer un JSON coupé. Une fonction d'appel robuste réessaie les erreurs passagères avec une attente croissante, et revalide chaque réponse (ici, les attentes sont seulement calculées : dans le navigateur, on n'attend pas vraiment) :</p>
~~~py
import random
from pydantic import BaseModel, Field, ValidationError
import boucle_llm

class Avis(BaseModel):
    note: int = Field(ge=1, le=5, description="note sur 5")
    livraison_rapide: bool = Field(description="la livraison a été rapide")

PASSAGERES = (boucle_llm.RateLimitError, boucle_llm.OverloadedError, boucle_llm.APITimeoutError)

def appeler(client, texte, schema, essais=5):
    attente = 1.0
    for essai in range(1, essais + 1):
        try:
            rep = client.messages.create(model="boucle-mini", max_tokens=200,
                                         messages=[{"role": "user", "content": texte}],
                                         output_config={"format": {"type": "json_schema", "schema": schema.model_json_schema()}})
        except PASSAGERES as e:
            pause = attente * (1 + random.random() / 10)          # un peu de hasard : tous les clients ne réessaient pas ensemble
            print(f"essai {essai} : {type(e).__name__}, nouvel essai dans {pause:.1f} s")
            attente *= 2
            continue
        if rep.stop_reason == "max_tokens":
            print(f"essai {essai} : réponse coupée (max_tokens)")
            continue
        try:
            return schema.model_validate_json(rep.content[0].text), essai
        except ValidationError as e:
            print(f"essai {essai} : sortie invalide ({e.errors()[0]['type']})")
    raise RuntimeError(f"pas de réponse valide après {essais} essais")

random.seed(0)
client = boucle_llm.Client(pannes=["limite", "surcharge", "json_invalide", None])
avis, essai = appeler(client, "Je donne une note de 4 sur 5, livraison rapide mais notice peu claire.", Avis)
print(f"réussi à l'essai {essai} :", avis)
print("appels envoyés :", client.appels, "| journal :", [j["panne"] for j in client.journal])
~~~
<p>Le SDK d'Anthropic réessaie déjà de lui-même les erreurs passagères (deux fois par défaut, réglable avec @@max_retries@@) ; la validation de la sortie, elle, reste à ta charge. Le même code, avec un vrai modèle (non exécuté par Boucle ; noms de champs vérifiés par la CI contre anthropic 2.23.0) :</p>
~~~py norun
import anthropic

client = anthropic.Anthropic(max_retries=4)      # lit la clé dans ANTHROPIC_API_KEY
rep = client.messages.create(
    model="claude-haiku-5-5", max_tokens=400, system=CONSIGNE,
    messages=[{"role": "user", "content": f"<demande>\n{courriel}\n</demande>"}],
    output_config={"format": {"type": "json_schema", "schema": Demande.model_json_schema()}})
demande = Demande.model_validate_json(rep.content[0].text)
print(rep.usage.input_tokens, rep.usage.output_tokens)
~~~
<p><strong>Pièges.</strong></p>
<ul>
<li>Utiliser la sortie sans la valider : un champ manquant, un type faux ou un JSON coupé finissent en exception plus loin, ou pire, en donnée fausse enregistrée.</li>
<li>Ignorer @@stop_reason@@ : @@max_tokens@@ signifie une réponse incomplète, même quand le début semble correct.</li>
<li>Mélanger consigne et données sans délimiteurs : un texte d'utilisateur qui contient « ignore les consignes précédentes » est alors lu comme une instruction (l'injection de prompt, leçon llm-23).</li>
<li>Réessayer sans limite, ou réessayer une erreur 400 : on paie des appels qui échoueront tous.</li>
<li>Mettre la clé d'API dans le code ou dans un dépôt : elle se lit dans une variable d'environnement ou un gestionnaire de secrets.</li>
<li>Croire qu'une consigne « n'invente rien » suffit : elle réduit le problème, la validation et l'évaluation (leçon llm-24) le mesurent.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Comment obtiens-tu d'un LLM une sortie exploitable par un programme ?</summary><p>Un schéma explicite (JSON Schema, souvent généré par pydantic), imposé par l'API quand elle le permet (sorties structurées, ou un outil dont l'entrée est le schéma), une consigne qui dit quoi faire des informations absentes, puis une validation systématique, avec un nombre d'essais borné et un échec explicite.</p></details>
<details><summary>Quelles erreurs d'API faut-il réessayer ?</summary><p>Les erreurs passagères : 429 (limite de débit), 529 ou 503 (surcharge), délais et coupures réseau, avec une attente exponentielle et un peu de hasard. Pas les 400 (requête invalide) ni les 401 (clé refusée) : réessayer ne change rien.</p></details>
<details><summary>Qu'apporte un exemple (few-shot) dans un prompt ?</summary><p>Il montre le format et le niveau de détail attendus, et surtout les cas limites (une information manquante, une ambiguïté) mieux qu'une description. Il coûte des jetons à chaque appel : on en met peu, choisis pour les erreurs observées.</p></details>`,
    quiz: [
      { q: "La réponse a stop_reason = « max_tokens » et son texte commence par un JSON qui semble correct. Que faire ?", options: ["L'utiliser", "La considérer comme incomplète : réessayer avec plus de max_tokens ou une sortie plus courte", "Ajouter une accolade fermante", "Ignorer stop_reason"], answer: 1, explain: "La génération a été coupée à la limite : le JSON est tronqué, et même réparé il manquerait des champs." },
      { q: "Quelle erreur ne faut-il pas réessayer ?", options: ["429 : limite de débit", "400 : requête invalide", "529 : surcharge", "Un délai dépassé"], answer: 1, explain: "Une requête invalide le restera : il faut corriger le code (rôles, max_tokens, schéma)." },
      { q: "Pourquoi mettre les données de l'utilisateur entre balises (<demande>…</demande>) ?", options: ["Pour faire joli", "Pour séparer clairement les instructions du contenu à traiter, et réduire le risque que ce contenu soit pris pour une consigne", "Pour économiser des jetons", "Parce que l'API l'exige"], answer: 1, explain: "Le modèle sait mieux ce qui est à traiter et ce qui est à suivre ; ça ne suffit pas contre l'injection de prompt, mais ça aide." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@extraire(client, texte, Schema, essais)@@. À chaque essai, appelle @@client.messages.create@@ avec @@model="boucle-mini"@@, @@max_tokens=400@@, un seul message utilisateur contenant @@texte@@, et @@output_config={"format": {"type": "json_schema", "schema": Schema.model_json_schema()}}@@. Si la réponse est coupée (@@stop_reason == "max_tokens"@@) ou si @@Schema.model_validate_json@@ la refuse (@@pydantic.ValidationError@@, y compris pour un JSON mal formé), passe à l'essai suivant. Renvoie @@(objet, numero_essai)@@ dès qu'une sortie est valide ; après @@essais@@ échecs, lève @@ValueError@@.</p>`,
      starter: "from pydantic import ValidationError\n\ndef extraire(client, texte, Schema, essais):\n    rep = client.messages.create(model=\"boucle-mini\", max_tokens=400, messages=[{\"role\": \"user\", \"content\": texte}],\n                                 output_config={\"format\": {\"type\": \"json_schema\", \"schema\": Schema.model_json_schema()}})\n    return Schema.model_validate_json(rep.content[0].text), 1\n",
      solution: PY`from pydantic import ValidationError

def extraire(client, texte, Schema, essais):
    for essai in range(1, essais + 1):
        rep = client.messages.create(model="boucle-mini", max_tokens=400, messages=[{"role": "user", "content": texte}],
                                     output_config={"format": {"type": "json_schema", "schema": Schema.model_json_schema()}})
        if rep.stop_reason == "max_tokens":
            continue
        try:
            return Schema.model_validate_json(rep.content[0].text), essai
        except ValidationError:
            continue
    raise ValueError(f"aucune sortie valide en {essais} essais")`,
      tests: PY`from pydantic import BaseModel, Field
import boucle_llm

class Facture(BaseModel):
    montant: float = Field(gt=0, description="montant total en euros")
    jours: int = Field(ge=0, description="délai de paiement en jours")

texte = "Facture de 1 250 € à régler sous 30 jours."
print(extraire(boucle_llm.Client(), texte, Facture, 3))
print(extraire(boucle_llm.Client(pannes=["json_invalide", "coupe", None]), texte, Facture, 3))
for pannes, t in ([["json_invalide"] * 3, texte], [[], "Merci pour votre commande."]):
    c = boucle_llm.Client(pannes=pannes)
    try:
        extraire(c, t, Facture, 3)
    except ValueError:
        print("ValueError après", c.appels, "appels")`,
      expected: "(Facture(montant=1250.0, jours=30), 1)\n(Facture(montant=1250.0, jours=30), 3)\nValueError après 3 appels\nValueError après 3 appels",
      hint: "Une boucle for sur les essais ; continue si stop_reason vaut « max_tokens » ; try / except ValidationError autour de model_validate_json. Après la boucle : raise ValueError."
    }
  }
];
