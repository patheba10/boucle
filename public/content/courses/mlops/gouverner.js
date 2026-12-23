/* Cours MLOps — partie 4 « Gouverner » : fiche du modèle, équité, cadre réglementaire et jalon J4 du fil rouge.
   Le service est celui de exemples/service-credit (constantes de servir.js) ; la fiche du modèle est écrite par
   fiche_modele.py, que la CI exécute à chaque entraînement. Les dates du règlement européen sur l'IA ont été vérifiées
   le 22 décembre 2026 (règlement (UE) 2026/1744, dit « omnibus numérique », en vigueur depuis le 27 juillet 2026). */
import { ENTRAINER, APP, CARTE } from "./servir.js";

const PY = String.raw;

const NAV = `<p><strong>Dans cette leçon</strong>, tout s'exécute dans ton navigateur. Le code est celui du service de crédit du dépôt (@@exemples/service-credit@@), que la CI entraîne et teste à chaque modification.</p>`;

const WILSON = PY`def wilson(k, n, z=1.96):
    f = k / n
    c = (f + z * z / (2 * n)) / (1 + z * z / n)
    d = z * np.sqrt(f * (1 - f) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return f"{f:.1%} [{c - d:.0%} ; {c + d:.0%}]"`;

export default [
  {
    id: "mlops-11", section: "Gouverner", title: "La fiche du modèle (model card)", xp: 120, setup: NAV,
    theory: PY`<p><strong>Intuition.</strong> Un modèle en production finit par être utilisé, contrôlé et contesté par des gens qui ne l'ont pas construit : un analyste crédit, un auditeur, un régulateur, un client qui demande pourquoi on lui a refusé un prêt. La <strong>fiche du modèle</strong> (model card, Mitchell et al., 2019) leur dit en une page ce que fait le modèle, pour quoi il est prévu (et pour quoi il ne l'est pas), sur quelles données il a appris, ce qu'il vaut, pour qui il fonctionne moins bien, et comment il est surveillé. Le pendant pour les données s'appelle une fiche de données (datasheet, Gebru et al., 2021).</p>
<p><strong>Formalisation.</strong></p>
~~~text
détails          type de modèle, version, seuil et règle de décision, empreinte des données
usage prévu      la décision aidée, qui l'utilise, avec quelle intervention humaine
hors du champ    ce pour quoi le modèle ne doit pas servir (autre produit, autre population)
données          origine, période, taille, échantillonnage, variables exclues et pourquoi
performances     la métrique du métier, avec la taille de l'échantillon (et donc l'incertitude)
analyse par      les performances et les décisions par groupe (leçon mlops-12)
groupe
limites          ce qu'on sait être faux ou fragile
surveillance     ce qui est suivi en production, avec les seuils d'alerte
~~~
<p>Une fiche écrite à la main se périme au premier réentraînement. Celle du service est <strong>générée</strong> par @@fiche_modele.py@@ à partir de ce que l'entraînement produit (la fiche technique @@modele.json@@ et les métriques), et la CI l'écrit à chaque fois. Le texte qui ne dépend pas des chiffres (usage, limites) reste dans le code, revu comme le code :</p>
~~~py norun
${CARTE}
~~~
<p>On entraîne, puis on écrit la fiche :</p>
~~~py
${ENTRAINER}

${CARTE}

modele, FICHE, metriques = entrainer()
texte = ecrire_fiche(FICHE, metriques)
print(texte)
titres = [l[3:] for l in texte.splitlines() if l.startswith("## ")]
print("sections manquantes :", [s for s in SECTIONS if s not in titres] or "aucune")
~~~
<p>Les chiffres viennent de l'entraînement qui vient d'avoir lieu : la version de la fiche est celle du modèle (@@logistique-d5fc0503@@), et la changer demande de réentraîner. Le test @@test_fiche_du_modele_complete@@ du service vérifie que toutes les sections sont là. Deux phrases de la section « Limites connues » viennent d'un travail sur les données elles-mêmes : Grömping (2019) a montré que plusieurs variables du jeu Statlog sont mal codées, et que la variable qui mêle sexe et situation familiale ne permet pas de retrouver le sexe. Une fiche honnête le dit, plutôt que de présenter une analyse impossible.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Une fiche écrite une fois, à la main, qui décrit un modèle remplacé depuis trois versions.</li>
<li>Des performances sans taille d'échantillon ni intervalle : 0,485 sur 200 dossiers n'est pas un chiffre précis.</li>
<li>Une section « limites » vide ou de pure forme : c'est la plus utile à celui qui doit décider d'utiliser le modèle.</li>
<li>Oublier le hors-champ : un modèle de crédit à la consommation réutilisé pour du crédit aux entreprises, « parce qu'il existe ».</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Qu'est-ce qu'une model card, et qui la lit ?</summary><p>Une fiche courte, jointe au modèle : usage prévu et hors champ, données, performances avec leur incertitude, analyse par groupe, limites connues, surveillance. Elle sert aux équipes qui intègrent le modèle, aux personnes qui valident les risques et la conformité, aux auditeurs, et à celle qui le reprendra dans un an.</p></details>
<details><summary>Comment éviter qu'une documentation de modèle se périme ?</summary><p>En la générant à partir des artefacts de l'entraînement (métriques, version, données) dans la CI, en la versionnant avec le modèle, et en testant qu'elle est complète ; seuls les jugements humains (usage, limites) s'écrivent à la main, et ils sont revus comme le code.</p></details>`,
    quiz: [
      { q: "À quoi sert la section « hors du champ » d'une fiche du modèle ?", options: ["À rien", "À dire pour quels usages le modèle ne doit pas servir (autre produit, autre population)", "À lister les variables", "À donner le code"], answer: 1, explain: "Un modèle est souvent réutilisé hors de son domaine : la fiche le dit noir sur blanc." },
      { q: "Pourquoi générer la fiche dans la CI plutôt que l'écrire à la main ?", options: ["C'est plus joli", "Pour que ses chiffres et sa version soient toujours ceux du modèle déployé", "Parce que la loi l'impose", "Pour la traduire"], answer: 1, explain: "Une fiche manuelle se périme au premier réentraînement." },
      { q: "Les données ne permettent pas de retrouver le sexe des emprunteurs. Que met-on dans la fiche ?", options: ["Une analyse par sexe quand même", "Que cette analyse est impossible avec ces données, et pourquoi", "Rien", "Une estimation du sexe à partir du prénom"], answer: 1, explain: "Une limite connue se documente ; une analyse sur une variable mal codée serait fausse." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@sections_manquantes(texte, attendues)@@ : la liste, dans l'ordre de @@attendues@@, des titres de section absents du document Markdown @@texte@@. Un titre de section est une ligne qui commence par @@## @@ (deux dièses et une espace) ; on compare le reste de la ligne sans les espaces en trop autour, et sans tenir compte des majuscules.</p>`,
      starter: "def sections_manquantes(texte, attendues):\n    return [s for s in attendues if s not in texte]\n",
      solution: PY`def sections_manquantes(texte, attendues):
    titres = {l[3:].strip().lower() for l in texte.splitlines() if l.startswith("## ")}
    return [s for s in attendues if s.strip().lower() not in titres]`,
      tests: PY`fiche = """# Fiche du modèle v3

## Détails du modèle
Régression logistique.

## Performances  
Coût 0,535 (validation).

Les limites connues sont décrites plus bas.
### Surveillance
PSI mensuel."""
print(sections_manquantes(fiche, ["Détails du modèle", "Performances", "Limites connues", "Surveillance"]))
print(sections_manquantes(fiche, ["détails du modèle", " PERFORMANCES "]))`,
      expected: "['Limites connues', 'Surveillance']\n[]",
      hint: "Garde seulement les lignes qui commencent par « ## » (pas « ### »), enlève les trois premiers caractères, puis strip() et lower() des deux côtés. Une phrase qui contient le mot ne compte pas."
    }
  },
  {
    id: "mlops-12", section: "Gouverner", title: "Équité : mesurer les écarts entre groupes", xp: 140, setup: NAV,
    theory: PY`<p><strong>Intuition.</strong> Retirer une variable sensible du modèle ne suffit pas à le rendre équitable : d'autres variables portent la même information (l'ancienneté dans l'emploi, le logement disent beaucoup de l'âge). On ne peut donc pas juger l'équité en regardant les variables ; on la <strong>mesure sur les décisions</strong>, groupe par groupe. Et il n'existe pas une seule définition de l'équité : plusieurs, raisonnables, qui ne peuvent pas être vraies en même temps dès que les groupes n'ont pas le même taux de défaut.</p>
<p><strong>Formalisation.</strong></p>
~~~text
parité des décisions   même taux d'accord dans chaque groupe (demographic parity)
                       ratio d'impact = accord du groupe / accord du groupe de référence ; un ratio sous 0,8
                       (la « règle des quatre cinquièmes », venue du droit du travail américain) sert souvent de repère
égalité des chances    même taux d'accord chez les BONS clients de chaque groupe (equal opportunity)
parité prédictive      même taux de défaut chez les acceptés de chaque groupe (le même score veut dire le même risque)
impossibilité          si les taux de défaut réels diffèrent entre groupes, un modèle bien calibré ne peut pas
                       satisfaire aussi l'égalité des taux d'erreur (Chouldechova, 2017 ; Kleinberg et al., 2016)
incertitude            un petit groupe a de grands intervalles : on donne toujours n et l'intervalle
~~~
<p>Le modèle du service n'utilise pas l'âge. On mesure quand même ses décisions par tranche d'âge, sur les prédictions hors pli des 1 000 dossiers (la fiche du modèle, elle, se limite aux 800 d'apprentissage, d'où des chiffres un peu différents) :</p>
~~~py
${ENTRAINER}
from sklearn.base import clone
from sklearn.model_selection import StratifiedKFold, cross_val_predict

modele, FICHE, metriques = entrainer()
df = pd.read_csv(DONNEES)
X, y = df[FICHE["num"] + list(FICHE["categories"])], df["defaut"].to_numpy()
p = cross_val_predict(clone(modele), X, y, cv=StratifiedKFold(5, shuffle=True, random_state=0), method="predict_proba")[:, 1]
jeune = (df["age"] < 25).to_numpy()

${WILSON}

def tableau(accord):
    print(f"{'groupe':16} {'n':>4}  {'défaut réel':>11}  {'prédit':>6}  {'accord':>18}  {'bons clients acceptés':>22}  défaut chez acceptés")
    for nom, g in (("moins de 25 ans", jeune), ("25 ans et plus", ~jeune)):
        bons = g & (y == 0)
        print(f"{nom:16} {g.sum():4}  {y[g].mean():11.1%}  {p[g].mean():6.1%}  {wilson(accord[g].sum(), g.sum()):>18}  "
              f"{wilson(accord[bons].sum(), bons.sum()):>22}  {y[g & accord].mean():.1%}")
    cout = float((5 * (accord & (y == 1)) + 1 * (~accord & (y == 0))).mean())
    print(f"ratio des taux d'accord : {accord[jeune].mean() / accord[~jeune].mean():.2f} ; coût moyen : {cout:.3f}")

tableau(p <= FICHE["seuil"])

cible = (p[~jeune & (y == 0)] <= FICHE["seuil"]).mean()           # accord des bons clients de 25 ans et plus
seuils = np.linspace(0.1, 0.5, 401)
s_jeunes = seuils[np.argmin([abs((p[jeune & (y == 0)] <= s).mean() - cible) for s in seuils])]
print(f"\nseuil séparé pour les moins de 25 ans : {s_jeunes:.3f}")
tableau(np.where(jeune, p <= s_jeunes, p <= FICHE["seuil"]))
~~~
<p>Le modèle accorde 26,8 % des demandes des moins de 25 ans contre 41,8 % pour les autres : un ratio de 0,64, sous le repère de 0,8. Chez les seuls bons clients, l'écart demeure (40,9 % contre 52,9 %) : à profil de remboursement égal, un jeune est plus souvent refusé. En revanche, le défaut chez les acceptés est le même (10,0 % contre 9,0 %), et dans ces données les moins de 25 ans font réellement plus souvent défaut (40,9 % contre 28,1 %) ; le modèle sous-estime même un peu leur risque (35,8 % prédit).</p>
<p>Égaliser l'accord des bons clients demande un seuil séparé pour les moins de 25 ans (0,251 au lieu de 0,167). Le ratio monte à 0,93, mais le défaut chez les jeunes acceptés double (19,0 %) et le coût moyen passe de 0,520 à 0,544 : c'est exactement l'impossibilité annoncée, avec des chiffres. Et ce seuil utilise l'âge dans la décision elle-même, ce qui peut constituer une discrimination directe selon le droit applicable. Choisir entre ces définitions n'est pas une décision d'ingénieur : on mesure, on documente (la fiche du modèle), on présente les options et leurs coûts à la conformité et aux risques, et on surveille l'écart en production. Les intervalles rappellent enfin que 149 dossiers ne permettent pas de conclusions fines : l'accord des moins de 25 ans est connu à ± 7 points.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Croire qu'un modèle sans variable sensible est équitable par construction : les variables corrélées portent l'information.</li>
<li>Ne regarder qu'une définition (souvent le taux d'accord) sans dire ce qu'elle coûte sur les autres.</li>
<li>Des chiffres par groupe sans n ni intervalle, sur des groupes de quelques dizaines de personnes.</li>
<li>« Corriger » en silence avec des seuils par groupe : on change la nature de la décision, et parfois sa légalité.</li>
<li>Analyser une variable mal codée (le sexe dans ces données) : la conclusion serait fausse.</li>
</ul>
<p><strong>En entretien.</strong></p>
<details><summary>Ton modèle n'utilise pas l'âge. Peut-il quand même désavantager les jeunes ?</summary><p>Oui : d'autres variables sont corrélées à l'âge (ancienneté dans l'emploi, logement, historique de crédit). C'est pourquoi on mesure les décisions par groupe (taux d'accord, accord des bons clients, défaut chez les acceptés), avec leurs intervalles, même pour des variables absentes du modèle.</p></details>
<details><summary>Peut-on avoir un modèle à la fois calibré et à taux d'erreur égaux entre groupes ?</summary><p>Pas si les taux de base diffèrent entre les groupes, sauf cas dégénérés : c'est le résultat d'impossibilité de Chouldechova et de Kleinberg et al. Il faut choisir la définition qui correspond à l'enjeu, avec les parties prenantes, et documenter ce choix et ce qu'il coûte.</p></details>`,
    quiz: [
      { q: "Accord de 26,8 % pour les moins de 25 ans et de 41,8 % pour les autres. Quel est le ratio d'impact ?", options: ["0,15", "0,64", "1,56", "0,8"], answer: 1, explain: "26,8 / 41,8 ≈ 0,64, sous le repère de 0,8." },
      { q: "Quelle mesure compare le taux d'accord des seuls bons clients de chaque groupe ?", options: ["La parité des décisions", "L'égalité des chances (equal opportunity)", "La parité prédictive", "La calibration"], answer: 1, explain: "À profil de remboursement égal (les bons clients), a-t-on la même chance d'être accepté ?" },
      { q: "Un seuil séparé pour les jeunes égalise l'accord des bons clients. Que se passe-t-il ?", options: ["Tout s'améliore", "Le défaut chez les jeunes acceptés double, le coût monte, et l'âge entre dans la décision", "Rien ne change", "Le modèle devient calibré"], answer: 1, explain: "L'impossibilité, en chiffres : améliorer une définition en dégrade une autre." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@ecarts(accord, defaut, groupe)@@ : trois listes de même longueur (@@accord@@ booléen, @@defaut@@ 0 ou 1, @@groupe@@ booléen, vrai pour le groupe étudié). Renvoie un dictionnaire, chaque valeur arrondie à 3 décimales : @@"ratio_accord"@@ (taux d'accord du groupe divisé par celui des autres) et @@"ecart_bons_clients"@@ (taux d'accord des bons clients, @@defaut == 0@@, du groupe moins celui des autres).</p>`,
      starter: "def ecarts(accord, defaut, groupe):\n    return {\"ratio_accord\": sum(accord) / len(accord), \"ecart_bons_clients\": 0}\n",
      solution: PY`def ecarts(accord, defaut, groupe):
    def taux(filtre):
        choisis = [a for a, f in zip(accord, filtre) if f]
        return sum(choisis) / len(choisis)
    autres = [not g for g in groupe]
    bons_g = [g and d == 0 for g, d in zip(groupe, defaut)]
    bons_a = [(not g) and d == 0 for g, d in zip(groupe, defaut)]
    return {"ratio_accord": round(taux(groupe) / taux(autres), 3),
            "ecart_bons_clients": round(taux(bons_g) - taux(bons_a), 3)}`,
      tests: PY`accord = [True, False, False, True, True, True, False, True, True, False]
defaut = [0, 0, 1, 0, 0, 0, 1, 0, 0, 1]
groupe = [True, True, True, True, False, False, False, False, False, False]
print(ecarts(accord, defaut, groupe))
print(ecarts([True, True, False, False], [0, 0, 0, 0], [True, False, True, False]))`,
      expected: "{'ratio_accord': 0.75, 'ecart_bons_clients': -0.333}\n{'ratio_accord': 1.0, 'ecart_bons_clients': 0.0}",
      hint: "Écris une petite fonction taux(filtre) qui donne la part d'accords parmi les dossiers retenus par le filtre, puis applique-la au groupe, aux autres, et aux bons clients de chacun."
    }
  },
  {
    id: "mlops-13", section: "Gouverner", title: "Cadre réglementaire et jalon J4 : le service complet", xp: 200, setup: NAV,
    theory: PY`<p><strong>Intuition.</strong> Un modèle qui décide d'un crédit touche la vie des gens ; le droit encadre donc ce qu'il peut faire et ce qu'on doit pouvoir montrer. La bonne nouvelle : presque tout ce que le module a construit (versions, journaux, tests, fiche, surveillance, révision humaine) correspond à une exigence. Cette leçon fait le lien, puis assemble le jalon J4 du fil rouge.</p>
<p><strong>Formalisation.</strong> (Repères pour s'orienter, vérifiés en décembre 2026 ; ils ne remplacent pas l'avis d'un juriste.)</p>
~~~text
RGPD (UE), article 22   droit de ne pas faire l'objet d'une décision fondée exclusivement sur un traitement
                        automatisé produisant des effets juridiques ou importants ; exceptions (contrat, loi,
                        consentement) avec des garanties : intervention humaine, exprimer son point de vue,
                        contester. La Cour de justice (arrêt SCHUFA, 2023) a jugé qu'un score de crédit peut être
                        une telle décision quand le prêteur s'y fie de façon déterminante.
Loi 25 (Québec),        une entreprise qui rend une décision fondée exclusivement sur un traitement automatisé doit
article 12.1 de la loi  en informer la personne ; à sa demande, lui dire les renseignements utilisés, les raisons
sur le secteur privé    et les principaux facteurs de la décision, et lui permettre de la faire réviser par une
                        personne (en vigueur depuis le 22 septembre 2023).
Règlement européen      l'évaluation de la solvabilité des personnes physiques est « à haut risque » (annexe III,
sur l'IA (AI Act)       point 5 b, sauf la détection de fraude) ; depuis le règlement (UE) 2026/1744, ces
                        obligations s'appliquent à partir du 2 décembre 2027 (au lieu du 2 août 2026)
  article 9             gestion des risques                  → tests, porte de qualité, analyse par groupe
  article 10            gouvernance des données               → données versionnées, limites documentées
  article 11            documentation technique               → fiche du modèle, registre, CHANGELOG
  article 12            journalisation                        → journal JSON par requête, version du modèle
  article 13            transparence envers l'utilisateur     → fiche du modèle, usage prévu
  article 14            contrôle humain                       → révision de tout refus contesté
  article 15            exactitude, robustesse                → tests de comportement, performance minimale
  article 72            surveillance après mise sur le marché → dérive, calibration, alertes
~~~
<p>Le jalon J4 demande : le modèle versionné dans MLflow ; une API FastAPI conteneurisée et testée dans la CI ; un rapport de dérive avec un seuil ; une fiche du modèle ; une réponse en moins de 50 ms au 95ᵉ centile ; une dérive simulée détectée. Le service du dépôt fait déjà tout cela dans la CI. Voici la vérification complète, dans ton navigateur :</p>
~~~py
${ENTRAINER}

${CARTE}

import logging
import time
import mlflow
from mlflow import MlflowClient

modele, FICHE, metriques = entrainer()
mlflow.set_experiment("credit-scoring")
with mlflow.start_run(run_name=FICHE["version"]):
    mlflow.log_params({"C": 1.0, "exclues": "telephone", "seuil": round(FICHE["seuil"], 4)})
    mlflow.log_metrics({k: v for k, v in metriques.items() if isinstance(v, float)})
    mlflow.set_tag("donnees.md5", FICHE["donnees_md5"])
    info = mlflow.sklearn.log_model(modele, name="modele")
version = mlflow.register_model(info.model_uri, "credit-scoring").version
MlflowClient().set_registered_model_alias("credit-scoring", "champion", version)
champion = MlflowClient().get_model_version_by_alias("credit-scoring", "champion").version

${APP}

journal.setLevel(logging.WARNING)
from fastapi.testclient import TestClient
client = TestClient(app)
donnees = pd.read_csv(DONNEES)
latences = []
for i in range(200):
    l = donnees.iloc[i]
    d = {c: int(l[c]) for c in FICHE["num"]} | {"montant": float(l["montant"])}
    d["categories"] = {c: str(l[c]) for c in FICHE["categories"]}
    debut = time.perf_counter()
    assert client.post("/predire", json=d).status_code == 200
    latences.append(1000 * (time.perf_counter() - debut))
p95 = float(np.percentile(latences, 95))

def psi(r, p, classes=10):
    bornes = np.unique(np.quantile(r, np.linspace(0, 1, classes + 1))[1:-1])
    a = np.clip(np.bincount(np.searchsorted(bornes, r, side="right"), minlength=len(bornes) + 1) / len(r), 1e-4, None)
    b = np.clip(np.bincount(np.searchsorted(bornes, p, side="right"), minlength=len(bornes) + 1) / len(p), 1e-4, None)
    return float(((b - a) * np.log(b / a)).sum())

reference = donnees.montant.to_numpy()
def mois(graine, hausse):                     # un mois de 300 dossiers, montants multipliés par « hausse »
    return (donnees.sample(300, replace=True, random_state=graine).montant * hausse).round().to_numpy()
def taux_alerte(hausse):                      # sur 20 mois simulés, part des mois où le PSI dépasse 0,25
    return np.mean([psi(reference, mois(g, hausse)) > 0.25 for g in range(20)])
fausses, detection_35, detection_50 = taux_alerte(1.0), taux_alerte(1.35), taux_alerte(1.5)

fiche = ecrire_fiche(FICHE, metriques)
titres = [l[3:] for l in fiche.splitlines() if l.startswith("## ")]

controles = [
    ("modèle enregistré, alias champion", champion == version),
    (f"API : p95 de {p95:.1f} ms (objectif < 50 ms, mesuré ici)", p95 < 50),
    (f"fausses alertes sur 20 mois normaux : {fausses:.0%}", fausses <= 0.05),
    (f"dérive simulée (+50 % sur les montants) détectée {detection_50:.0%} des mois", detection_50 >= 0.95),
    ("fiche du modèle complète", titres == SECTIONS),
    ("porte de qualité : battre « tout refuser » de 0,10", metriques["cout_test"] <= metriques["cout_tout_refuser"] - 0.1),
]
for nom, ok in controles:
    print("✓" if ok else "✗", nom)
print(f"pour comparaison, +35 % sur les montants : détecté {detection_35:.0%} des mois")
~~~
<p>Le modèle est enregistré et désigné par l'alias champion ; la fiche est complète ; la porte de qualité passe. Pour la dérive, un seul mois ne prouve rien : on simule 20 mois. La règle « PSI > 0,25 » ne sonne pour aucun des 20 mois normaux, et détecte une hausse de 50 % des montants 95 % des mois. Une hausse de 35 %, celle de décembre à la leçon mlops-08, n'est détectée que 45 % des mois : sur 300 dossiers, elle est à la limite du seuil, et décembre avait été un mois favorable. Détecter plus tôt demande des fenêtres plus longues ou un seuil plus bas, au prix de plus de fausses alertes : c'est ce compromis qu'on chiffre ainsi avant de fixer une alerte. La latence dépend de la machine : dans le navigateur, Python s'exécute plus lentement que sur un serveur, et c'est dans le conteneur de la CI que l'objectif de 50 ms a un sens. Le reste du jalon est dans la CI du dépôt : l'image Docker construite, démarrée et interrogée, et les 9 tests pytest.</p>
<p><strong>Pièges.</strong></p>
<ul>
<li>Laisser la conformité à la fin : retrouver après coup quelle version a décidé, sur quelles données, est souvent impossible.</li>
<li>Une révision humaine de façade, où la personne valide tout sans pouvoir changer la décision : ce n'est pas une intervention humaine au sens du droit.</li>
<li>Expliquer un refus par « le modèle a dit non » : la Loi 25 demande les raisons et les principaux facteurs (le jalon J3 les rédige à partir des contributions exactes de la régression logistique).</li>
<li>Croire qu'une date reportée laisse du temps : documentation, journaux et surveillance se construisent en même temps que le service, pas en un mois.</li>
</ul>
<p><strong>En entretien</strong> (questions de synthèse du module).</p>
<details><summary>Décris le cycle de vie complet d'un modèle de crédit que tu as mis en production.</summary><p>Données versionnées et entraînement reproductible ; expériences suivies dans MLflow ; modèle enregistré avec une version et un alias ; API FastAPI qui valide les entrées et applique le seuil métier ; tests de code, de contrat et de comportement ; porte de qualité ; image Docker construite et testée dans la CI ; journaux, dérive des données et de concept surveillées avec des alertes ; fiche du modèle et analyse par groupe générées à chaque entraînement ; révision humaine des refus contestés.</p></details>
<details><summary>Le modèle refuse un client qui conteste. Que peux-tu lui fournir, et comment ?</summary><p>La version du modèle et l'horodatage (journal), les renseignements utilisés et les principaux facteurs de la décision (contributions de la régression logistique, rédigées par l'assistant du jalon J3), puis une révision par une personne qui peut changer la décision.</p></details>
<details><summary>Ton modèle de crédit tombe-t-il sous le règlement européen sur l'IA ?</summary><p>S'il évalue la solvabilité de personnes physiques dans l'Union, oui : c'est un usage à haut risque de l'annexe III (point 5 b). Depuis l'omnibus numérique (règlement 2026/1744), ces obligations s'appliquent à partir du 2 décembre 2027 : gestion des risques, gouvernance des données, documentation, journalisation, transparence, contrôle humain, exactitude et surveillance après mise sur le marché.</p></details>
<details><summary>Quelle est la différence entre surveiller le service et surveiller le modèle ?</summary><p>Le service : disponibilité, erreurs, latence par percentiles, contre un objectif (SLO), visible tout de suite. Le modèle : dérive des entrées et des scores (tout de suite), calibration et coût réalisé (quand les étiquettes arrivent, souvent des mois plus tard, et seulement pour les acceptés).</p></details>`,
    practice: { title: "Jalon J4 du fil rouge", body: PY`<p>Dans ton propre dépôt, à partir de ton modèle J1 : reprends la structure de @@exemples/service-credit@@ (entraînement, API, tests, Dockerfile, porte de qualité, fiche du modèle) et une CI qui construit l'image et l'interroge. Ajoute le suivi MLflow et un rapport de dérive mensuel (PSI par variable, seuil 0,25). Critères : l'API répond en moins de 50 ms au 95ᵉ centile dans le conteneur ; une dérive simulée sur une variable est détectée ; la fiche du modèle contient une analyse par groupe avec ses effectifs et ses intervalles.</p>` },
    quiz: [
      { q: "À partir de quand les obligations « haut risque » du règlement européen sur l'IA s'appliquent-elles au scoring de crédit des particuliers ?", options: ["Elles s'appliquent depuis le 2 août 2026", "À partir du 2 décembre 2027, depuis le report par le règlement (UE) 2026/1744", "Jamais : le crédit n'est pas concerné", "À partir de 2030"], answer: 1, explain: "Annexe III, point 5 b ; le 2 août 2026 était la date initiale, reportée par l'omnibus numérique." },
      { q: "Au Québec, une personne demande pourquoi une décision automatisée l'a refusée. Que doit-on lui fournir ?", options: ["Rien", "Les renseignements utilisés, les raisons et les principaux facteurs, et la possibilité d'une révision par une personne", "Le code source du modèle", "Les données des autres clients"], answer: 1, explain: "Article 12.1 de la loi sur le secteur privé (Loi 25)." },
      { q: "Quel artefact du module répond à l'exigence de journalisation (article 12 du règlement sur l'IA) ?", options: ["La fiche du modèle", "Le journal JSON par requête, avec la version du modèle", "Le Dockerfile", "La porte de qualité"], answer: 1, explain: "Chaque décision est horodatée et rattachée à une version du modèle." }
    ],
    challenge: {
      prompt: PY`<p>Écris @@bilan_j4(mesures)@@ : @@mesures@@ est un dictionnaire avec @@p95_ms@@, @@psi_stable@@, @@psi_derive@@, @@sections_manquantes@@ (une liste) et @@alias_champion@@ (la version désignée, ou @@None@@). Renvoie la liste, dans cet ordre, des critères non atteints parmi : @@"latence"@@ (p95 ≥ 50), @@"fausse alerte"@@ (psi_stable ≥ 0,25), @@"dérive non détectée"@@ (psi_derive ≤ 0,25), @@"fiche"@@ (une section manque), @@"registre"@@ (pas d'alias).</p>`,
      starter: "def bilan_j4(mesures):\n    return [] if mesures[\"p95_ms\"] < 50 else [\"latence\"]\n",
      solution: PY`def bilan_j4(mesures):
    regles = [("latence", mesures["p95_ms"] >= 50), ("fausse alerte", mesures["psi_stable"] >= 0.25),
              ("dérive non détectée", mesures["psi_derive"] <= 0.25), ("fiche", bool(mesures["sections_manquantes"])),
              ("registre", mesures["alias_champion"] is None)]
    return [nom for nom, echec in regles if echec]`,
      tests: PY`bon = {"p95_ms": 12.4, "psi_stable": 0.04, "psi_derive": 0.40, "sections_manquantes": [], "alias_champion": 1}
print(bilan_j4(bon))
print(bilan_j4(bon | {"p95_ms": 50.0, "psi_derive": 0.25, "alias_champion": None}))
print(bilan_j4(bon | {"psi_stable": 0.31, "sections_manquantes": ["Limites connues"]}))`,
      expected: "[]\n['latence', 'dérive non détectée', 'registre']\n['fausse alerte', 'fiche']",
      hint: "Une liste de couples (nom, condition d'échec), dans l'ordre demandé, puis garde les noms dont la condition est vraie. Attention aux bornes : 50 ms est un échec, un PSI de 0,25 exactement n'est pas une détection."
    }
  }
];
