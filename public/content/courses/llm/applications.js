/* Cours LLM — fragment 3c « Construire avec un LLM » : prompts et sorties structurées (3c-1), puis RAG (3c-2), agents
   et sécurité (3c-3), évaluation et intégration (3c-4). Conception : docs/conception/module-3-llm.md.
   Dans le navigateur, le LLM est boucle_llm (public/assets/py/boucle_llm.py) : un modèle factice et déterministe dont
   l'API a la forme de celle d'Anthropic ; tests/api/test_contrat_boucle_llm.py vérifie cette forme contre le SDK. */
const PY = String.raw;
const FACTICE = `<p><strong>Dans cette leçon</strong>, le LLM est <strong>boucle_llm</strong>, un modèle factice qui tourne dans ton navigateur : ses réponses viennent de règles simples (remplir un schéma à partir du texte, choisir une étiquette, appeler un outil), pas d'un vrai modèle de langage. Ce qui est réel, c'est l'interface : la même que le SDK Python d'Anthropic (version 2.23.0, vérifiée par la CI de Boucle). Le code d'intégration que tu écris ici marche avec un vrai client en changeant une ligne : @@client = anthropic.Anthropic()@@.</p>`;
const API = `<p><strong>Sur ta machine</strong>, avec un vrai modèle : @@pip install anthropic==2.23.0 pydantic@@, une clé d'API dans la variable d'environnement @@ANTHROPIC_API_KEY@@ (jamais dans le code), et un nom de modèle de la documentation d'Anthropic. Chaque appel est facturé selon les jetons d'entrée et de sortie.</p>`;

/* La politique de crédit fictive, découpée en sections (un identifiant, un titre, un paragraphe), et son jeu de
   questions de référence : communs aux leçons llm-19, llm-20 et au jalon J3. */
const SECTIONS = PY`import json
import re
import numpy as np

texte = open("data/politique-credit.txt", encoding="utf-8").read()
sections = re.findall(r"^\[([\w.-]+)\] (.+)\n(.+)$", texte, re.M)   # [P-3.2] Titre, puis le paragraphe
ids = [s[0] for s in sections]
corps = {s[0]: s[2] for s in sections}
docs = [titre + ". " + paragraphe for _, titre, paragraphe in sections]
questions = json.load(open("data/politique-qr.json", encoding="utf-8"))`;
const RECHERCHE = PY`from sklearn.feature_extraction.text import TfidfVectorizer

caracteres = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), strip_accents="unicode")
X = caracteres.fit_transform(docs)

def chercher(question, k=3):
    scores = (X @ caracteres.transform([question]).T).toarray().ravel()
    ordre = np.argsort(-scores, kind="stable")[:k]
    return [(ids[j], round(float(scores[j]), 3)) for j in ordre]`;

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
  },
  {
    id: "llm-19", section: "Construire avec un LLM", title: "RAG (1) : découper, chercher, mesurer la recherche", xp: 140, setup: PY`<p><strong>Dans cette leçon</strong>, la recherche est réelle (NumPy et scikit-learn, dans ton navigateur) ; le LLM qui rédige la réponse est boucle_llm, le modèle factice de la leçon llm-18, qui se contente de recopier le passage du contexte le plus proche de la question, avec sa source. La politique de crédit (@@data/politique-credit.txt@@, 33 sections) et le jeu de 25 questions de référence (@@data/politique-qr.json@@) sont fictifs, écrits pour Boucle.</p>`,
    theory: PY`<p><strong>Intuition.</strong> Un LLM ne connaît ni la politique de crédit de ton entreprise, ni sa dernière note de service, et il invente volontiers une règle plausible. La génération augmentée par la recherche (retrieval-augmented generation, RAG) lui donne, à chaque question, les passages pertinents d'une base documentaire, et lui demande de répondre à partir d'eux, en les citant. Sa qualité dépend d'abord de la <strong>recherche</strong> : si le bon passage n'est pas dans le contexte, le meilleur modèle ne peut que se taire, ou inventer. On mesure donc la recherche à part, avant de juger les réponses.</p>
<p><strong>Formalisation.</strong></p>
~~~text
indexation     documents → morceaux (chunks) : par section (la structure du document), ou par fenêtres de
               n caractères avec chevauchement (quand il n'y a pas de structure) ; chaque morceau garde
               ses métadonnées (identifiant, titre, date, type de texte)
recherche      score(question, morceau) → les k meilleurs
  lexicale     TF-IDF : poids = tf × log(N / df) ; similarité cosinus
               BM25 : Σ_mots idf(w) · tf(k₁ + 1) / (tf + k₁(1 − b + b·|d|/moyenne))   (k₁ ≈ 1,5, b ≈ 0,75)
  caractères   TF-IDF sur les n-grammes de caractères (3 à 5) : robuste aux pluriels, conjugaisons, accents
  sémantique   plongements denses (encodeur de phrases) et cosinus : rapproche « loyers perçus » de
               « revenus locatifs », qu'aucun mot ne relie ; ici, faute de modèle dans le navigateur, une
               LSA (SVD de la matrice TF-IDF), qui n'apprend que des cooccurrences du corpus lui-même
  hybride      fusion des classements (reciprocal rank fusion) : score = Σ_méthodes 1 / (60 + rang)
mesures        succès@k : au moins un morceau pertinent parmi les k premiers ;
               MRR : moyenne de 1 / rang du premier morceau pertinent
~~~
<p>On compare cinq recherches sur les 23 questions qui ont une réponse dans la politique :</p>
~~~py
${SECTIONS}
from collections import Counter
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer

avec_reponse = [q for q in questions if q["sections"]]
print(f"{len(docs)} sections, {np.mean([len(d) for d in docs]):.0f} caractères en moyenne ; {len(avec_reponse)} questions")

def mesurer(score):
    succes1, succes3, rr = [], [], []
    for q in avec_reponse:
        ordre = np.argsort(-score(q["question"]), kind="stable")
        rang = next(i for i, j in enumerate(ordre) if ids[j] in q["sections"])   # rang du premier pertinent
        succes1.append(rang < 1)
        succes3.append(rang < 3)
        rr.append(1 / (rang + 1))
    return np.mean(succes1), np.mean(succes3), np.mean(rr)

mots = TfidfVectorizer(strip_accents="unicode")
Xm = mots.fit_transform(docs)
tfidf_mots = lambda q: (Xm @ mots.transform([q]).T).toarray().ravel()

caracteres = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), strip_accents="unicode")
Xc = caracteres.fit_transform(docs)
tfidf_car = lambda q: (Xc @ caracteres.transform([q]).T).toarray().ravel()

jetons = lambda t: re.findall(r"\w+", t.lower())
D = [jetons(d) for d in docs]
df = Counter(w for d in D for w in set(d))
tf = [Counter(d) for d in D]
longueur_moy = np.mean([len(d) for d in D])

def bm25(q, k1=1.5, b=0.75):
    s = np.zeros(len(D))
    for w in set(jetons(q)) & set(df):
        idf = np.log(1 + (len(D) - df[w] + 0.5) / (df[w] + 0.5))
        for i, f in enumerate(tf):
            s[i] += idf * f[w] * (k1 + 1) / (f[w] + k1 * (1 - b + b * len(D[i]) / longueur_moy))
    return s

svd = TruncatedSVD(20, random_state=0)
Z = svd.fit_transform(Xm)
Z /= np.linalg.norm(Z, axis=1, keepdims=True)
def lsa(q):
    z = svd.transform(mots.transform([q]))[0]
    return Z @ (z / (np.linalg.norm(z) + 1e-12))

def fusion(*methodes):                              # reciprocal rank fusion
    def score(q):
        s = np.zeros(len(D))
        for m in methodes:
            s[np.argsort(-m(q), kind="stable")] += 1 / (60 + np.arange(1, len(D) + 1))
        return s
    return score

print("méthode                  succès@1  succès@3   MRR")
for nom, m in [("TF-IDF (mots)", tfidf_mots), ("BM25", bm25), ("TF-IDF (caractères)", tfidf_car), ("LSA (20 dimensions)", lsa),
               ("BM25 + caractères (RRF)", fusion(bm25, tfidf_car))]:
    s1, s3, mrr = mesurer(m)
    print(f"{nom:24s} {s1:8.2f} {s3:9.2f} {mrr:7.2f}")
for q in avec_reponse:
    trois = [ids[j] for j in np.argsort(-bm25(q["question"]), kind="stable")[:3]]
    if not set(trois) & set(q["sections"]):
        print(f"BM25 manque : {q['question']!r} → {trois}, attendu {q['sections']}")
~~~
<p>Ce que disent ces chiffres, sur ce corpus. Les n-grammes de caractères gagnent (22 questions sur 23 trouvées dans les 3 premières sections) : « financer » et « financement », « neuve » et « neuf » partagent des morceaux, pas des mots. BM25 échoue sur trois questions instructives : « CDD » (le texte dit « contrat à durée déterminée »), « loyers perçus » (le texte dit « revenus locatifs ») et « voiture de neuf ans » (le texte dit « moins de huit ans »). Ce sont des écarts de vocabulaire, que seuls des plongements appris sur beaucoup de texte rapprochent. La LSA, apprise sur 33 paragraphes, n'en sait pas assez pour le faire : elle fait moins bien que TF-IDF. La fusion, enfin, n'améliore pas la meilleure méthode seule : elle sert quand les méthodes se complètent, ce qu'il faut vérifier sur ses propres questions.</p>
<p>Avec un vrai encodeur de phrases et un reclassement (reranking) par un cross-encoder, qui lit la question et le passage ensemble (non exécuté par Boucle ; API vérifiée avec sentence-transformers 6.3.0, modèles multilingues du Hub) :</p>
~~~py norun
from sentence_transformers import CrossEncoder, SentenceTransformer

encodeur = SentenceTransformer("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
E = encodeur.encode(docs, normalize_embeddings=True)                       # une fois, à l'indexation
q = encodeur.encode(["Comment sont pris en compte les loyers perçus ?"], normalize_embeddings=True)
candidats = np.argsort(-(E @ q.T).ravel())[:20]                            # rappel large et rapide
juge = CrossEncoder("cross-encoder/mmarco-mMiniLMv2-L12-H384-v1")
classement = juge.rank("Comment sont pris en compte les loyers perçus ?", [docs[i] for i in candidats], top_k=3)
print([ids[candidats[r["corpus_id"]]] for r in classement])
~~~
<p>Au-delà de quelques milliers de morceaux, on range les plongements dans un index de recherche approchée (FAISS, ou une base vectorielle comme Chroma ou pgvector) ; en dessous, un produit matriciel exact comme ici suffit, et il ne se trompe jamais.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Juger un RAG sur ses réponses sans mesurer la recherche : on ne sait plus si l'erreur vient du modèle ou du contexte. On garde un jeu de questions avec leurs passages attendus, comme @@politique-qr.json@@.</li>
<li>Des morceaux trop petits (une phrase sans son sujet) ou trop grands (plusieurs règles mêlées, un contexte cher) : le découpage par section respecte le sens ; à défaut, des fenêtres avec chevauchement.</li>
<li>Perdre les métadonnées au découpage : sans identifiant ni date, impossible de citer, de filtrer les textes périmés, ou de respecter les droits d'accès.</li>
<li>Comparer des méthodes sur 5 questions : avec 23 questions, une question vaut déjà 4 points de succès@3. On compte les erreurs une par une avant de conclure.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Pourquoi combiner recherche lexicale et recherche sémantique ?</summary><p>La lexicale trouve les termes exacts (un numéro de section, un sigle, un nom de produit) que les plongements peuvent diluer ; la sémantique trouve les reformulations sans mot commun. Une fusion de classements (RRF) ou un reclassement par cross-encoder combine les deux, à vérifier sur un jeu de questions.</p></details>
<details><summary>Comment évalues-tu la partie recherche d'un RAG ?</summary><p>Avec un jeu de questions annotées par les passages qui contiennent la réponse : succès@k (ou rappel@k) et MRR, méthode par méthode, puis une lecture des échecs pour comprendre leur cause (vocabulaire, découpage, métadonnées).</p></details>`,
    quiz: [
      { q: "Le bon passage n'est pas dans le contexte donné au modèle. Que peut faire, au mieux, le LLM ?", options: ["Retrouver la réponse quand même", "Dire qu'il ne sait pas ; sinon il risque d'inventer", "Chercher lui-même dans la base", "Rien ne change"], answer: 1, explain: "Le RAG ne vaut que par sa recherche : c'est pourquoi on la mesure à part." },
      { q: "Pourquoi les n-grammes de caractères trouvent-ils « financement » pour la question « financer » ?", options: ["Ils comprennent le sens", "Les deux mots partagent des morceaux (« fin », « nan », « anc »), alors qu'ils sont deux mots différents pour TF-IDF par mots", "Ils utilisent un dictionnaire", "Par hasard"], answer: 1, explain: "La similarité porte sur des sous-chaînes : flexions, pluriels et accents ne cassent plus la correspondance." },
      { q: "Que mesure la MRR ?", options: ["Le nombre de passages trouvés", "La moyenne de 1 / rang du premier passage pertinent : 1 s'il est toujours premier, 0,5 s'il est toujours deuxième", "Le temps de recherche", "La qualité des réponses"], answer: 1, explain: "Mean reciprocal rank : elle récompense le fait de trouver le bon passage tôt." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@mesurer(classements, attendus, k)@@ : @@classements@@ est une liste de listes d'identifiants (les passages renvoyés pour chaque question, dans l'ordre), @@attendus@@ une liste d'ensembles (les passages pertinents de chaque question). Renvoie @@(succes_k, mrr)@@ : la part des questions dont au moins un passage pertinent figure dans les k premiers, et la moyenne de 1 / rang (en comptant à partir de 1) du premier passage pertinent, 0 pour une question où aucun passage pertinent n'est renvoyé. Arrondis les deux à 4 décimales.</p>`,
      starter: "def mesurer(classements, attendus, k):\n    succes = [c[0] in a for c, a in zip(classements, attendus)]\n    return round(sum(succes) / len(succes), 4), 1.0\n",
      solution: PY`def mesurer(classements, attendus, k):
    succes, rr = [], []
    for c, a in zip(classements, attendus):
        rang = next((i for i, x in enumerate(c) if x in a), None)
        succes.append(rang is not None and rang < k)
        rr.append(0.0 if rang is None else 1 / (rang + 1))
    return round(sum(succes) / len(succes), 4), round(sum(rr) / len(rr), 4)`,
      tests: PY`print(mesurer([["a", "b", "c"], ["c", "a"], ["x", "y", "z"]], [{"a"}, {"a", "b"}, {"q"}], 1))
print(mesurer([["a", "b", "c"], ["c", "a"], ["x", "y", "z"]], [{"a"}, {"a", "b"}, {"q"}], 3))
print(mesurer([["p", "q", "r", "s"]], [{"s"}], 3))`,
      expected: "(0.3333, 0.5)\n(0.6667, 0.5)\n(0.0, 0.25)",
      hint: "Pour chaque question, cherche le premier indice i tel que classement[i] est pertinent (next(…, None)). Succès si i < k ; contribution à la MRR : 1 / (i + 1), ou 0 si rien n'est trouvé."
    }
  },
  {
    id: "llm-20", section: "Construire avec un LLM", title: "RAG (2) : contexte, citations, textes périmés, abstention", xp: 140, setup: PY`<p><strong>Dans cette leçon</strong>, la recherche est réelle (NumPy et scikit-learn, dans ton navigateur) ; le LLM qui rédige la réponse est boucle_llm, le modèle factice de la leçon llm-18, qui se contente de recopier le passage du contexte le plus proche de la question, avec sa source. La politique de crédit (@@data/politique-credit.txt@@, 33 sections) et le jeu de 25 questions de référence (@@data/politique-qr.json@@) sont fictifs, écrits pour Boucle.</p>`,
    theory: PY`<p><strong>Intuition.</strong> Une fois les bons passages trouvés, il reste trois problèmes, qui font la différence entre une démonstration et un outil sur lequel un analyste peut compter. <strong>Citer</strong> : chaque affirmation doit renvoyer à une section, qu'on peut vérifier automatiquement. <strong>Hiérarchiser</strong> : une base documentaire réelle contient des textes contradictoires (une annexe de 2024, une note de service de 2026), et la recherche ne sait pas lequel s'applique. <strong>S'abstenir</strong> : à une question hors du périmètre, la bonne réponse est « la politique ne le dit pas », pas la règle la plus ressemblante.</p>
<p><strong>Formalisation.</strong></p>
~~~text
contexte       [identifiant] texte, pour chaque passage retenu, entre balises <contexte>…</contexte>,
               puis la question entre <question>…</question> ; consigne : répondre seulement à partir du
               contexte, citer l'identifiant, dire si le contexte ne permet pas de répondre
hiérarchie     métadonnées → règles de code, avant le modèle : écarter les textes remplacés (ici l'annexe A-1,
               antérieure à la politique, cf. P-1.3), mettre en tête la note de service qui modifie une règle
abstention     seuil sur le score de recherche, ou consigne au modèle ; à évaluer sur des questions sans réponse
vérification   citation valide : l'identifiant cité existe et fait partie du contexte fourni ;
               citation correcte : il fait partie des sections attendues (jeu de référence)
~~~
<p>La chaîne complète sur les 25 questions, en trois versions : brute, puis en écartant l'annexe périmée et en plaçant les notes de service en tête, puis avec un seuil d'abstention :</p>
~~~py
${SECTIONS}
${RECHERCHE}
import boucle_llm

CONSIGNE = ("Tu réponds aux questions des analystes sur la politique de crédit, uniquement à partir du contexte, "
            "en citant la section entre crochets. Si le contexte ne permet pas de répondre, dis-le.")
client = boucle_llm.Client()                 # recopie le passage du contexte le plus proche de la question

def priorite(identifiant):                    # P-1.3 : la note de service l'emporte, une annexe antérieure est remplacée
    return 0 if identifiant.startswith("NS") else 1

def repondre(question, k=3, hierarchie=False, seuil=None):
    trouves = chercher(question, k + 1)                        # un de plus, au cas où l'on en écarte un
    if hierarchie:
        trouves = sorted([t for t in trouves if t[0] != "A-1"], key=lambda t: priorite(t[0]))
    trouves = trouves[:k]
    if seuil is not None and trouves[0][1] < seuil:
        return "La politique ne permet pas de répondre à cette question.", trouves
    contexte = "\n".join(f"[{i}] {corps[i]}" for i, _ in trouves)
    rep = client.messages.create(model="boucle-mini", max_tokens=300, system=CONSIGNE, messages=[
        {"role": "user", "content": f"<contexte>\n{contexte}\n</contexte>\n<question>{question}</question>"}])
    return rep.content[0].text, trouves

def evaluer(**reglages):
    bilan = {"citation correcte": 0, "citation hors contexte": 0, "abstention juste": 0, "réponse sans citation": 0}
    for q in questions:
        texte, trouves = repondre(q["question"], **reglages)
        cite = re.findall(r"\[([\w.-]+)\]", texte)
        if not q["sections"]:
            bilan["abstention juste"] += not cite
        elif not cite:
            bilan["réponse sans citation"] += 1
        elif cite[0] not in [t[0] for t in trouves]:
            bilan["citation hors contexte"] += 1
        else:
            bilan["citation correcte"] += cite[0] in q["sections"]
    return bilan

print("brute                      :", evaluer())
print("hiérarchie des textes      :", evaluer(hierarchie=True))
print("hiérarchie + seuil de 0,23 :", evaluer(hierarchie=True, seuil=0.23))
for question in ("Quel est le taux d'endettement maximal ?", "Combien de temps peut durer le crédit d'une voiture d'occasion de sept ans ?"):
    print(question)
    print("   brute      →", repondre(question)[0])
    print("   hiérarchie →", repondre(question, hierarchie=True)[0])
~~~
<p>Sans précaution, la question la plus simple (« le taux d'endettement maximal ») reçoit la réponse de l'annexe périmée : 33 %, avec une citation parfaitement valide, puisque l'annexe figure bien dans le contexte. Rien, dans le texte de la réponse, ne permet de voir qu'elle est fausse. Écarter les textes remplacés, par du code, sur la base des métadonnées, corrige ce cas sans toucher au modèle (14 citations correctes au lieu de 13). Le seuil d'abstention, lui, montre ses limites : les scores des deux questions sans réponse (0,22 et 0,25) sont au niveau de ceux de questions légitimes, et un seuil qui écarte l'une écarte aussi des questions qui avaient une réponse. Un vrai LLM, avec une consigne d'abstention et une évaluation sur des questions hors périmètre, fait mieux qu'un seuil ; il faut le mesurer, pas le supposer.</p>
<p>Il reste 9 questions sur 23 mal citées, et leur lecture compte autant que les totaux. La plupart viennent du rédacteur factice, qui compte les mots communs : l'exemple de calcul A-2, qui répète « euros », l'emporte sur la règle P-8.1 pour « un prêt de 45 000 euros ». Un vrai LLM lit mieux. Une autre est une vraie leçon : placer la note de service en tête la fait citer pour une voiture <em>neuve</em>, qu'elle ne concerne pas. Une règle d'autorité doit tenir compte de la portée du texte, pas seulement de sa date. La méthode d'évaluation, elle, ne dépend pas du modèle : des citations vérifiées automatiquement contre le contexte et contre le jeu de référence, questions sans réponse comprises.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Laisser le modèle arbitrer entre textes contradictoires : il n'a aucune raison de préférer la date la plus récente si on ne lui donne pas les dates, et aucune garantie de le faire même si on les lui donne. Ce qui peut être réglé par du code (version, date, statut d'un texte) doit l'être.</li>
<li>Accepter une citation sans la vérifier : un modèle peut citer une section qui n'est pas dans le contexte, ou qui ne dit pas ce qu'il affirme. On contrôle au minimum que l'identifiant cité a bien été fourni.</li>
<li>Mettre trop de passages dans le contexte « pour être sûr » : le coût augmente, et les modèles exploitent moins bien les informations noyées au milieu d'un long contexte.</li>
<li>Oublier les droits : un RAG d'entreprise ne doit renvoyer que les documents que l'utilisateur a le droit de lire ; le filtre se fait à la recherche, pas dans la consigne.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Ton RAG cite une règle obsolète. Que fais-tu ?</summary><p>Je vérifie d'abord la recherche (le texte en vigueur est-il trouvé ?), puis les métadonnées : statut, date et portée de chaque texte, pour écarter les versions remplacées ou ordonner les textes par autorité avant de construire le contexte. J'ajoute la question au jeu d'évaluation pour que la régression se voie.</p></details>
<details><summary>Comment rends-tu les réponses d'un RAG vérifiables ?</summary><p>Des passages identifiés dans le contexte, une consigne qui impose de citer l'identifiant, et une vérification par programme que chaque citation renvoie à un passage fourni (au mieux, que le passage cité contient bien l'affirmation). L'interface montre les passages cités à l'utilisateur.</p></details>`,
    quiz: [
      { q: "La réponse cite [A-1], une section bien présente dans le contexte, mais périmée. La vérification « citation valide » la détecte-t-elle ?", options: ["Oui", "Non : la citation renvoie bien à un passage fourni ; c'est la hiérarchie des textes qu'il faut traiter avant, avec les métadonnées", "Oui, si le modèle est bon", "Seulement avec un seuil"], answer: 1, explain: "Une citation valide prouve que l'affirmation vient du contexte, pas que le contexte est à jour." },
      { q: "Pourquoi le seuil sur le score de recherche est-il une mauvaise façon de s'abstenir, ici ?", options: ["Il est trop lent", "Les questions sans réponse ont des scores du même ordre que des questions légitimes : on ne peut pas les séparer sans perdre de bonnes réponses", "Il n'existe pas de score", "Il faut un score négatif"], answer: 1, explain: "Mesuré sur le jeu de référence : 0,22 et 0,25 pour les questions hors périmètre, contre 0,16 pour une question légitime." },
      { q: "Où faut-il appliquer les droits d'accès dans un RAG d'entreprise ?", options: ["Dans la consigne au modèle", "À la recherche : seuls les documents autorisés pour l'utilisateur peuvent entrer dans le contexte", "Après la réponse", "Nulle part"], answer: 1, explain: "Une consigne ne protège rien : un document qui entre dans le contexte peut ressortir dans la réponse." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@verifier_citations(reponse, contexte_ids, attendus)@@ : @@reponse@@ est un texte qui peut contenir des citations entre crochets (@@[P-3.2]@@, @@[NS-2026-07]@@…), @@contexte_ids@@ la liste des identifiants fournis au modèle, @@attendus@@ l'ensemble des sections pertinentes. Renvoie un dictionnaire @@{"citations": liste dans l'ordre d'apparition, sans doublon, "hors_contexte": liste de celles qui ne sont pas dans contexte_ids, "correcte": True si au moins une citation est dans attendus et aucune n'est hors contexte}@@.</p>`,
      starter: "import re\n\ndef verifier_citations(reponse, contexte_ids, attendus):\n    cites = re.findall(r\"\\[(\\w+)\\]\", reponse)\n    return {\"citations\": cites, \"hors_contexte\": [], \"correcte\": bool(cites)}\n",
      solution: PY`import re

def verifier_citations(reponse, contexte_ids, attendus):
    cites = []
    for c in re.findall(r"\[([\w.-]+)\]", reponse):
        if c not in cites:
            cites.append(c)
    hors = [c for c in cites if c not in contexte_ids]
    return {"citations": cites, "hors_contexte": hors, "correcte": not hors and any(c in attendus for c in cites)}`,
      tests: PY`print(verifier_citations("Le plafond est de 35 % [P-3.2], 40 % par dérogation [P-3.3] [P-3.2].", ["P-3.2", "P-3.3", "A-1"], {"P-3.2"}))
print(verifier_citations("48 mois [NS-2026-07], selon [P-9.9].", ["NS-2026-07", "P-4.1"], {"NS-2026-07"}))
print(verifier_citations("Je ne sais pas.", ["P-1.1"], {"P-1.1"}))`,
      expected: "{'citations': ['P-3.2', 'P-3.3'], 'hors_contexte': [], 'correcte': True}\n{'citations': ['NS-2026-07', 'P-9.9'], 'hors_contexte': ['P-9.9'], 'correcte': False}\n{'citations': [], 'hors_contexte': [], 'correcte': False}",
      hint: "Les identifiants contiennent des tirets et des points : le motif \\[([\\w.-]+)\\] les capture en entier. Garde l'ordre d'apparition en n'ajoutant une citation que si elle n'est pas déjà dans la liste."
    }
  }
];
