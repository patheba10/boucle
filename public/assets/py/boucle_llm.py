"""boucle_llm : un LLM factice, déterministe, pour apprendre à intégrer un LLM sans réseau ni clé d'API.

Le navigateur ne peut joindre aucune API (politique de sécurité du site) et un vrai LLM ne tient pas dans une page.
Ce module imite donc la forme de l'API Messages d'Anthropic (SDK Python « anthropic » 2.23.0, champs vérifiés dans
le code du SDK) : le code d'intégration écrit contre lui (construction des messages, validation des sorties, outils,
reprises sur erreur, journalisation, coûts) se transpose tel quel à un vrai client, en remplaçant

    client = boucle_llm.Client()          par        client = anthropic.Anthropic()

Ce qu'il fait, et ne fait pas. Ses réponses sont produites par des règles simples et documentées, pas par un modèle
de langage : extraire des nombres et des mots-clés, remplir un schéma JSON, choisir une étiquette parmi celles qu'on lui
donne, appeler un outil dont la description correspond à la demande, répondre à partir d'un contexte fourni en citant la
phrase la plus proche. Pour du texte libre, il peut continuer le texte avec le mini-GPT du cours (leçon llm-08), si on
lui donne le fichier de poids. Il sait aussi tomber en panne exprès (limite de débit, surcharge, délai, JSON invalide),
pour apprendre à écrire du code qui y résiste. Ce n'est pas un modèle intelligent : ce qu'il illustre, c'est le
contrat d'interface d'un LLM, pas ses capacités.

Utilisation :
    import boucle_llm
    client = boucle_llm.Client(graine=0, pannes=["surcharge", None])
    rep = client.messages.create(model="boucle-mini", max_tokens=300, system="…",
                                 messages=[{"role": "user", "content": "…"}])
    rep.content[0].text, rep.stop_reason, rep.usage.input_tokens, rep.usage.output_tokens
"""
import json
import math
import re
import unicodedata

__all__ = ["Client", "TextBlock", "ToolUseBlock", "Message", "Usage", "APIError", "APIStatusError",
           "BadRequestError", "RateLimitError", "OverloadedError", "APITimeoutError", "compter_jetons"]

PANNES = ("limite", "surcharge", "delai", "json_invalide", "coupe")
_MOTS_VIDES = set("le la les l de des du d un une et en à a au aux est sont il elle on qui que quoi quel quelle "
                  "quels quelles pour par dans sur ce cet cette ces se sa son ses leur leurs ne pas plus ou y "
                  "avec sans je tu nous vous mon ma mes ton ta tes the of to is in and what which".split())


# ---------------------------------------------------------------- objets de réponse (mêmes noms de champs que le SDK)
class _Objet:
    def __repr__(self):
        champs = ", ".join(f"{k}={v!r}" for k, v in self.__dict__.items())
        return f"{type(self).__name__}({champs})"

    def model_dump(self):
        def conv(v):
            if isinstance(v, _Objet):
                return v.model_dump()
            if isinstance(v, list):
                return [conv(x) for x in v]
            return v
        return {k: conv(v) for k, v in self.__dict__.items()}


class TextBlock(_Objet):
    def __init__(self, text):
        self.type, self.text, self.citations = "text", text, None


class ToolUseBlock(_Objet):
    def __init__(self, id, name, input):
        self.type, self.id, self.name, self.input = "tool_use", id, name, input


class Usage(_Objet):
    def __init__(self, input_tokens, output_tokens):
        self.input_tokens, self.output_tokens = input_tokens, output_tokens


class Message(_Objet):
    def __init__(self, id, model, content, stop_reason, stop_sequence, usage):
        self.id, self.type, self.role, self.model = id, "message", "assistant", model
        self.content, self.stop_reason, self.stop_sequence, self.usage = content, stop_reason, stop_sequence, usage


# ---------------------------------------------------------------- erreurs (mêmes noms et codes HTTP que le SDK)
class APIError(Exception):
    def __init__(self, message):
        super().__init__(message)
        self.message = message


class APIStatusError(APIError):
    status_code = 500

    def __init__(self, message):
        super().__init__(message)
        self.body = {"type": "error", "error": {"type": self.type_erreur, "message": message}}

    type_erreur = "api_error"


class BadRequestError(APIStatusError):
    status_code, type_erreur = 400, "invalid_request_error"


class RateLimitError(APIStatusError):
    status_code, type_erreur = 429, "rate_limit_error"


class OverloadedError(APIStatusError):
    status_code, type_erreur = 529, "overloaded_error"


class APITimeoutError(APIError):
    def __init__(self, message="Request timed out."):
        super().__init__(message)


# ---------------------------------------------------------------- outils de texte
def compter_jetons(texte):
    """Approximation : un jeton pour 4 caractères (ordre de grandeur des tokeniseurs BPE en anglais ; le français en
    demande un peu plus). Les vrais comptes se lisent dans rep.usage, ou avec client.messages.count_tokens."""
    return max(1, math.ceil(len(texte) / 4)) if texte else 0


def _sans_accents(t):
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c) != "Mn")


def _mots(t):
    t = t.replace("€", " euros ").replace("$", " dollars ").replace("%", " pourcent ")
    return [m for m in re.findall(r"[a-z0-9]+", _sans_accents(t)) if m not in _MOTS_VIDES and len(m) > 1]


def _racine(m):
    """Racine grossière pour rapprocher « mensuel » et « mensuels », « durée » et « duree » : 5 premières lettres."""
    return m[:5]


def _nombre(texte):
    """Premier nombre d'un texte, en notation française ou anglaise : « 45 000 », « 3,5 », « 1 200,50 », « 12.5 »."""
    m = re.search(r"-?\d{1,3}(?:[  ]\d{3})+(?:,\d+)?|-?\d+(?:[.,]\d+)?", texte)
    if not m:
        return None
    s = m.group(0).replace(" ", "").replace(" ", "").replace(",", ".")
    v = float(s)
    return int(v) if v.is_integer() else v


_RX_NOMBRE = r"-?\d{1,3}(?:[  ]\d{3})+(?:,\d+)?|-?\d+(?:[.,]\d+)?"


def _nombre_proche(clause, cles):
    """Le nombre de la proposition le plus proche d'un mot-clé de la propriété (« 48 » pour « mois » dans « 18 500
    euros sur 48 mois ») ; à défaut de mot-clé repérable, le premier nombre."""
    nombres = [(m.start(), m.end(), m.group(0)) for m in re.finditer(_RX_NOMBRE, clause)]
    if not nombres:
        return None
    positions = [m.start() for m in re.finditer(r"[^\W\d_]+", clause) if _racine(_sans_accents(m.group(0))) in cles]
    if positions:
        nombres.sort(key=lambda n: min(min(abs(p - n[1]), abs(p - n[0])) for p in positions))
    return _nombre(nombres[0][2])


def _phrases(texte):
    return [p.strip() for p in re.split(r"(?<=[.!?;\n])\s+|\n", texte) if p.strip()]


def _contenu_texte(contenu):
    if isinstance(contenu, str):
        return contenu
    morceaux = []
    for b in contenu:
        if isinstance(b, dict):
            if b.get("type") == "text":
                morceaux.append(b.get("text", ""))
            elif b.get("type") == "tool_result":
                c = b.get("content", "")
                morceaux.append(c if isinstance(c, str) else _contenu_texte(c))
            elif b.get("type") == "tool_use":
                morceaux.append(json.dumps(b.get("input", {}), ensure_ascii=False))
        elif hasattr(b, "text"):
            morceaux.append(b.text)
    return "\n".join(morceaux)


# ---------------------------------------------------------------- le modèle factice
class _Messages:
    def __init__(self, client):
        self._client = client

    def count_tokens(self, model, messages, system=None, tools=None, **_):
        """Comme le SDK : renvoie un objet avec input_tokens."""
        texte = (system if isinstance(system, str) else "") + "".join(_contenu_texte(m["content"]) for m in messages)
        texte += json.dumps(tools, ensure_ascii=False) if tools else ""
        return Usage(compter_jetons(texte), 0)

    def create(self, *, model, max_tokens, messages, system=None, tools=None, tool_choice=None,
               stop_sequences=None, output_config=None, metadata=None, timeout=None, **autres):
        """Comme le SDK anthropic 2.x : pas de temperature, top_p ni top_k (sortis de la signature de create ; les
        modèles Claude récents refusent les valeurs autres que celles par défaut)."""
        c = self._client
        if autres:
            raise TypeError(f"create() got an unexpected keyword argument '{next(iter(autres))}'")
        self._verifier(model, max_tokens, messages, tools)
        c.appels += 1
        panne = c._panne_suivante()
        entree = compter_jetons((system if isinstance(system, str) else _contenu_texte(system or []))
                                + "".join(_contenu_texte(m["content"]) for m in messages)
                                + (json.dumps(tools, ensure_ascii=False) if tools else ""))
        c.journal.append({"appel": c.appels, "model": model, "panne": panne, "input_tokens": entree})
        if panne == "limite":
            raise RateLimitError("Number of request tokens has exceeded your per-minute rate limit.")
        if panne == "surcharge":
            raise OverloadedError("Overloaded")
        if panne == "delai" or (timeout is not None and timeout < c.latence_s):
            raise APITimeoutError()
        blocs = self._repondre(system, messages, tools, tool_choice, output_config)
        if panne == "json_invalide":
            for b in blocs:
                if b.type == "text" and b.text.startswith("{"):
                    b.text = b.text[: max(1, len(b.text) // 2)]            # JSON tronqué au milieu
        stop_reason, stop_seq = ("tool_use" if any(b.type == "tool_use" for b in blocs) else "end_turn"), None
        for b in blocs:
            if b.type != "text":
                continue
            for s in stop_sequences or []:
                if s in b.text:
                    b.text, stop_reason, stop_seq = b.text[: b.text.index(s)], "stop_sequence", s
            limite = max_tokens * 4
            if panne == "coupe" or len(b.text) > limite:
                b.text = b.text[: min(limite, max(1, len(b.text) // 2) if panne == "coupe" else limite)]
                stop_reason = "max_tokens"
        sortie = sum(compter_jetons(b.text) if b.type == "text" else compter_jetons(json.dumps(b.input)) for b in blocs)
        c.journal[-1]["output_tokens"] = sortie
        c.journal[-1]["stop_reason"] = stop_reason
        return Message(f"msg_boucle_{c.appels:04d}", model, blocs, stop_reason, stop_seq, Usage(entree, sortie))

    # -------- validation de la requête, comme l'API (erreur 400)
    @staticmethod
    def _verifier(model, max_tokens, messages, tools):
        if not isinstance(model, str) or not model:
            raise BadRequestError("model: Field required")
        if not isinstance(max_tokens, int) or max_tokens < 1:
            raise BadRequestError("max_tokens: must be an integer greater than or equal to 1")
        if not messages:
            raise BadRequestError("messages: at least one message is required")
        for i, m in enumerate(messages):
            if not isinstance(m, dict) or m.get("role") not in ("user", "assistant") or "content" not in m:
                raise BadRequestError(f"messages.{i}: each message needs a role (user or assistant) and a content")
            if i and m["role"] == messages[i - 1]["role"]:
                raise BadRequestError(f"messages.{i}: roles must alternate between \"user\" and \"assistant\"")
        if messages[0]["role"] != "user":
            raise BadRequestError("messages.0: the first message must use the \"user\" role")
        for t in tools or []:
            if not {"name", "input_schema"} <= set(t):
                raise BadRequestError("tools: each tool needs a name and an input_schema")

    # -------- les règles de réponse
    def _repondre(self, system, messages, tools, tool_choice, output_config):
        c = self._client
        dernier = messages[-1]
        texte = _contenu_texte(dernier["content"])
        consigne = (system if isinstance(system, str) else _contenu_texte(system or [])) + "\n" + texte
        # 1 et 2. les outils, comme un petit agent : on appelle l'outil le plus proche de la demande initiale parmi
        # ceux qu'on n'a pas encore appelés et dont on sait remplir les arguments obligatoires avec ce que contient la
        # conversation (demande et résultats d'outils déjà reçus) ; quand il n'y en a plus, on rédige la réponse finale.
        resultats = [b for m in messages if m["role"] == "user" and not isinstance(m["content"], str)
                     for b in m["content"] if isinstance(b, dict) and b.get("type") == "tool_result"]
        dernier_resultat = dernier["role"] == "user" and not isinstance(dernier["content"], str) and any(
            isinstance(b, dict) and b.get("type") == "tool_result" for b in dernier["content"])
        if dernier_resultat and any(b.get("is_error") for b in dernier["content"] if isinstance(b, dict)):
            return [TextBlock("L'outil a renvoyé une erreur : je ne peux pas répondre de façon fiable. "
                              + _contenu_texte([b for b in dernier["content"] if isinstance(b, dict)]))]
        if tools and (tool_choice or {}).get("type") != "none":
            demande = _contenu_texte(messages[0]["content"]) if messages[0]["role"] == "user" else texte
            deja = {b.name if hasattr(b, "name") else b.get("name") for m in messages if m["role"] == "assistant"
                    and not isinstance(m["content"], str) for b in m["content"]
                    if (getattr(b, "type", None) or (b.get("type") if isinstance(b, dict) else None)) == "tool_use"}
            connu = demande + "\n" + "\n".join(_contenu_texte([b]) for b in resultats)
            choix = self._choisir_outil(demande, [t for t in tools if t["name"] not in deja], tool_choice, connu, self)
            if choix is not None:
                c.outils_appeles += 1
                arguments = self._remplir(choix.get("input_schema", {}), connu)
                return [ToolUseBlock(f"toolu_boucle_{c.outils_appeles:04d}", choix["name"], arguments)]
        if dernier_resultat:
            return [TextBlock("D'après les outils : " + " ; ".join(_contenu_texte([b]) for b in resultats))]
        # 3. un schéma JSON imposé : on le remplit à partir du texte
        fmt = (output_config or {}).get("format") or {}
        if fmt.get("type") == "json_schema":
            return [TextBlock(json.dumps(self._remplir(fmt.get("schema", {}), texte), ensure_ascii=False))]
        # 4. un contexte fourni (RAG) : le passage du contexte le plus proche de la question, avec sa source
        if "<contexte>" in consigne or "Contexte :" in consigne:
            return [TextBlock(self._depuis_contexte(consigne, texte))]
        # 5. une liste d'étiquettes proposée : on choisit celle dont les mots-clés recouvrent le plus la demande
        etiquettes = re.search(r"(?:[ÉEé]tiquettes?|[Cc]at[ée]gories?|[Cc]lasses?)\s*:\s*([^\n]+)", consigne)
        if etiquettes:
            options = [o.strip(" .`\"'") for o in re.split(r",|\|| ou ", etiquettes.group(1)) if o.strip(" .`\"'")]
            return [TextBlock(self._etiqueter(texte, options))]
        # 6. du texte libre : le mini-GPT s'il est chargé, sinon une réponse qui dit ce qu'est ce modèle
        if c._gpt is not None:
            return [TextBlock(c._continuer(texte, c.temperature_texte))]
        return [TextBlock("Je suis boucle_llm, un modèle factice : je sais remplir un schéma JSON, choisir une "
                          "étiquette, appeler un outil ou répondre à partir d'un contexte, mais pas improviser.")]

    @staticmethod
    def _choisir_outil(texte, tools, tool_choice, connu=None, moteur=None):
        tc = tool_choice or {"type": "auto"}
        if tc.get("type") == "tool":
            return next((t for t in tools if t["name"] == tc.get("name")), None)
        demande = {_racine(m) for m in _mots(texte)}
        meilleur, score = None, 0
        for t in tools:
            cles = {_racine(m) for m in _mots(t["name"].replace("_", " ") + " " + t.get("description", ""))}
            s = len(demande & cles)
            schema = t.get("input_schema", {})
            if moteur is not None and schema.get("required"):         # arguments obligatoires remplissables ?
                valeurs = moteur._remplir(schema, connu or texte)
                if any(valeurs.get(r) is None for r in schema["required"]):
                    continue
            if s > score:
                meilleur, score = t, s
        if tc.get("type") == "any" and meilleur is None:
            meilleur = tools[0]
        return meilleur if score >= 2 or tc.get("type") == "any" else None

    def _remplir(self, schema, texte):
        """Remplit un schéma JSON (object) à partir du texte, propriété par propriété : on cherche la proposition du
        texte qui partage le plus de mots avec le nom et la description de la propriété, puis on en tire un nombre,
        une valeur d'énumération, un booléen ou une chaîne. Une propriété introuvable vaut None."""
        sortie = {}
        texte = re.sub(r"</?[\w-]+>", "\n", texte)       # les balises de délimitation (<demande>) ne sont pas du contenu
        clauses = [cl for p in _phrases(texte) for cl in re.split(r"[,;:]\s+|\s+et\s+(?=\D)", p) if cl.strip()] or [texte]
        for nom, prop in (schema.get("properties") or {}).items():
            cles = {_racine(m) for m in _mots(nom.replace("_", " ") + " " + prop.get("description", ""))}
            types = str(prop.get("type", "")) + str(prop.get("anyOf", ""))
            numerique = "number" in types or "integer" in types
            # d'abord le recouvrement de mots-clés ; à égalité, pour un nombre, une proposition qui en contient un
            classement = sorted(clauses, key=lambda cl: (-len(cles & {_racine(m) for m in _mots(cl)}),
                                                         -(numerique and bool(re.search(r"\d", cl)))))
            trouvee = classement[0] if classement and cles & {_racine(m) for m in _mots(classement[0])} else None
            sortie[nom] = self._valeur(prop, trouvee, texte, cles)
        return sortie

    @staticmethod
    def _valeur(prop, clause, texte, cles):
        if "anyOf" in prop:  # Optional[...] de pydantic : {"anyOf": [{"type": "number"}, {"type": "null"}]}
            prop = {**prop, **next((p for p in prop["anyOf"] if p.get("type") != "null"), {})}
        t = prop.get("type")
        if isinstance(t, list):
            t = next((x for x in t if x != "null"), None)
        if "enum" in prop:  # la valeur telle quelle, sinon un mot du texte de même début (« neuve » pour « neuf »)
            debuts = {m[:3] for m in _mots(texte) if len(m) >= 3}
            for v in prop["enum"]:
                if isinstance(v, str) and _sans_accents(v) in _sans_accents(texte):
                    return v
            for v in prop["enum"]:
                if isinstance(v, str) and len(v) >= 3 and _sans_accents(v)[:3] in debuts:
                    return v
            return None
        if clause is None:
            return None
        if t in ("number", "integer"):
            v = _nombre_proche(clause, cles)
            if v is None:
                return None
            if t == "integer":
                return int(round(v))
            return v
        if t == "boolean":
            return not re.search(r"\b(pas|aucun|aucune|jamais|sans|non)\b", _sans_accents(clause))
        if t == "string":
            courriel = re.search(r"[\w.+-]+@[\w-]+\.[\w.]+\w", clause)
            return courriel.group(0) if courriel else clause.strip(" .")
        return None

    @staticmethod
    def _etiqueter(texte, options):
        demande = {_racine(m) for m in _mots(texte)}
        scores = [(len(demande & {_racine(m) for m in _mots(o)}), -i, o) for i, o in enumerate(options)]
        return max(scores)[2] if scores else ""

    @staticmethod
    def _depuis_contexte(consigne, question):
        """Le passage du contexte où les mots (racines) de la question reviennent le plus souvent, recopié avec sa
        source ; à égalité, le premier dans l'ordre du contexte. Moins de deux occurrences : il dit ne pas pouvoir
        répondre."""
        bloc = re.search(r"<contexte>(.*?)</contexte>", consigne, re.S)
        contexte = bloc.group(1) if bloc else consigne.split("Contexte :", 1)[1]
        q = re.search(r"<question>(.*?)</question>", consigne, re.S)
        demande = {_racine(m) for m in _mots(q.group(1) if q else question)}
        meilleur, score, source = None, 0, None
        for ligne in contexte.splitlines():
            entete = re.match(r"\s*\[([^\]]+)\]\s*(.*)", ligne)
            doc, passage = (entete.group(1), entete.group(2)) if entete else (None, ligne.strip())
            s = sum(_racine(m) in demande for m in _mots(passage))      # occurrences des mots de la question
            if passage and s > score:
                meilleur, score, source = passage, s, doc
        if meilleur is None or score < 2:
            return "Le contexte fourni ne permet pas de répondre."
        return meilleur + (f" [{source}]" if source else "")


class Client:
    """Imite anthropic.Anthropic. Paramètres :
    graine        rend les tirages (texte libre) reproductibles ;
    pannes        liste rejouée dans l'ordre, un élément par appel : None (pas de panne), "limite" (erreur 429),
                  "surcharge" (529), "delai" (APITimeoutError), "json_invalide" (JSON coupé en deux), "coupe"
                  (réponse coupée, stop_reason = "max_tokens") ; au-delà de la liste, plus de panne ;
    latence_s     latence simulée (aucune attente réelle) : un appel avec timeout plus court lève APITimeoutError ;
    texte_libre   chemin des poids du mini-GPT (par exemple "data/minigpt-boucle.txt") pour continuer du texte ;
    temperature_texte  température du mini-GPT (0 : glouton). Réglage propre au modèle factice : le SDK anthropic 2.x
                  n'a plus de paramètre temperature.
    client.journal garde une trace de chaque appel ; client.appels les compte."""

    def __init__(self, graine=0, pannes=None, latence_s=0.8, texte_libre=None, temperature_texte=0.8, api_key=None,
                 max_retries=0):
        for p in pannes or []:
            if p is not None and p not in PANNES:
                raise ValueError(f"panne inconnue : {p!r} (possibles : {', '.join(PANNES)})")
        self.graine, self.latence_s, self.temperature_texte = graine, latence_s, temperature_texte
        self._pannes = list(pannes or [])
        self.appels, self.outils_appeles, self.journal = 0, 0, []
        self.messages = _Messages(self)
        self._gpt = None
        if texte_libre:
            self._charger_gpt(texte_libre)

    def _panne_suivante(self):
        return self._pannes.pop(0) if self._pannes else None

    def _charger_gpt(self, chemin):
        import base64
        import numpy as np
        with open(chemin, encoding="utf-8") as f:
            entete = json.loads(f.readline())
            brut = np.frombuffer(base64.b64decode(f.readline()), dtype=np.float16).astype(float)
        poids, i = [], 0
        for forme in entete["formes"]:
            n = int(np.prod(forme))
            poids.append(brut[i:i + n].reshape(forme))
            i += n
        self._gpt = (entete, poids)

    def _continuer(self, texte, temperature, n=160):
        """Continue le texte avec le mini-GPT, en NumPy pur (sans Keras) : les mêmes calculs que la leçon llm-08."""
        import numpy as np
        entete, W = self._gpt
        vocab, T, d, H, B = entete["vocab"], entete["contexte"], entete["dim"], entete["tetes"], entete["blocs"]
        idx = {ch: i for i, ch in enumerate(vocab)}
        rng = np.random.default_rng(self.graine + self.appels)
        s = [idx[ch] for ch in texte if ch in idx][-T:] or [idx[" "]]
        depart = len(s)

        def ln(x, g, b):
            m, v = x.mean(-1, keepdims=True), x.var(-1, keepdims=True)
            return g * (x - m) / np.sqrt(v + 1e-3) + b

        def gelu(z):  # GELU exacte (celle de Keras), avec erf de Numerical Recipes (erreur relative < 1,2e-7)
            a_ = np.abs(z / np.sqrt(2))
            t_ = 1 / (1 + 0.5 * a_)
            c_ = t_ * np.exp(-a_ * a_ - 1.26551223 + t_ * (1.00002368 + t_ * (0.37409196 + t_ * (0.09678418 + t_ * (
                -0.18628806 + t_ * (0.27886807 + t_ * (-1.13520398 + t_ * (1.48851587 + t_ * (-0.82215223 + t_ * 0.17087277)))))))))
            return 0.5 * z * (1 + np.where(z >= 0, 1 - c_, c_ - 1))

        for _ in range(n):
            ctx = s[-T:]
            x = W[0][ctx] + W[1][: len(ctx)]
            k = 2
            for _ in range(B):
                g1, b1 = W[k], W[k + 1]
                Wq, bq, Wk, bk, Wv, bv, Wo, bo = W[k + 2:k + 10]
                h = ln(x, g1, b1)
                q = np.einsum("td,dhk->htk", h, Wq) + bq[:, None, :]
                kk = np.einsum("td,dhk->htk", h, Wk) + bk[:, None, :]
                v = np.einsum("td,dhk->htk", h, Wv) + bv[:, None, :]
                sc = q @ kk.transpose(0, 2, 1) / np.sqrt(d // H)
                sc = np.where(np.tril(np.ones(sc.shape[1:], dtype=bool)), sc, -1e9)
                a = np.exp(sc - sc.max(-1, keepdims=True))
                a /= a.sum(-1, keepdims=True)
                x = x + np.einsum("htk,hkd->td", a @ v, Wo) + bo
                g2, b2, W1, c1, W2, c2 = W[k + 10:k + 16]
                x = x + gelu(ln(x, g2, b2) @ W1 + c1) @ W2 + c2
                k += 16
            z = ln(x, W[k], W[k + 1])[-1] @ W[k + 2] + W[k + 3]
            p = np.exp(z - z.max())
            p /= p.sum()
            t = temperature
            if t <= 0:
                s.append(int(np.argmax(p)))
            else:
                q = p ** (1 / t)
                s.append(int(rng.choice(len(q), p=q / q.sum())))
        return "".join(vocab[j] for j in s[depart:])
