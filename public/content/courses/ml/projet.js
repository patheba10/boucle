/* Cours Machine Learning — section Projet et entretien : mini-projet de scoring de crédit sur German Credit
   (UCI, CC BY 4.0, avec sa matrice de coûts), premier jalon du fil rouge « plateforme de scoring de crédit
   assistée par IA » (projet pj-ml-api), puis une leçon de questions d'entretien sur tout le module. */
const R = String.raw;

const CHARGER = R`df = pd.read_csv("data/german_credit.csv")
X, y = df.drop(columns="defaut"), df["defaut"]
X_dev, X_test, y_dev, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=0)   # le test attend la fin`;

const PREP = R`categories = make_column_selector(dtype_include=object)
nombres = make_column_selector(dtype_exclude=object)
preparation = ColumnTransformer([("num", StandardScaler(), nombres),
                                 ("cat", OneHotEncoder(handle_unknown="ignore"), categories)])`;

export default [
  {
    id: "mc-32", section: "Projet et entretien", title: "Mini-projet : un modèle de scoring de crédit, de bout en bout", xp: 200,
    theory: R`<p><strong>Le problème.</strong> Une banque veut décider d'accorder ou non un crédit à la consommation. Les données sont celles du jeu public <strong>German Credit</strong> : 1 000 demandes de crédit d'une banque allemande, 20 variables (statut du compte courant, durée, historique, objet, montant, épargne, emploi…), 30 % de mauvais payeurs. Ce mini-projet est le <strong>jalon J1</strong> du fil rouge de la section IA (page Projets, « Plateforme de scoring de crédit assistée par IA ») : les modules suivants y ajouteront un réseau de neurones, un assistant LLM et la mise en production.</p>
<p><strong>Source et licence.</strong> Hofmann, H. (1994), <em>Statlog (German Credit Data)</em>, UCI Machine Learning Repository, doi:10.24432/C5NC77, licence CC BY 4.0. Boucle n'a fait que traduire les codes (A11, A12…) en libellés de la documentation UCI. Deux mises en garde, à reprendre dans tout rapport : les montants sont en Deutsche Mark des années 1970, et la documentation de 1994 contient des erreurs de codage, corrigées en 2019 par le jeu « South German Credit » (Grömping) ; la variable « statut personnel » mêle sexe et situation familiale et n'est pas fiable.</p>
<p><strong>La démarche</strong>, dans l'ordre où on la mène en entreprise :</p>
~~~text
1. mettre de côté un jeu de test (20 %), stratifié ; ne plus y toucher
2. explorer : types, valeurs manquantes, déséquilibre, variables sensibles
3. fixer la métrique avec le métier : AUC pour le classement, COÛT pour la décision
   matrice de coûts fournie avec les données : accorder à un mauvais payeur = 5, refuser un bon = 1
4. une référence, puis des modèles, comparés par validation croisée sur le jeu de développement
5. choisir le seuil de décision sur des prédictions hors pli (jamais sur le test)
6. évaluer UNE fois sur le test ; vérifier la calibration et les écarts entre groupes
7. rédiger : métrique, résultat avec sa variabilité, limites
~~~
~~~py
import numpy as np
import pandas as pd
import warnings
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.compose import ColumnTransformer, make_column_selector
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier

warnings.filterwarnings("ignore")
${CHARGER}
print(X.shape, "| taux de défaut", y.mean(), "| valeurs manquantes", int(X.isna().sum().sum()))
print(X.dtypes.astype(str).value_counts().to_dict())

${PREP}
cv = StratifiedKFold(5, shuffle=True, random_state=0)
modeles = {
    "régression logistique": make_pipeline(preparation, LogisticRegression(C=0.3, max_iter=2000)),
    "forêt aléatoire": make_pipeline(preparation, RandomForestClassifier(n_estimators=300, min_samples_leaf=3, random_state=0)),
    "HistGradientBoosting": make_pipeline(
        ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), categories)], remainder="passthrough"),
        HistGradientBoostingClassifier(learning_rate=0.05, max_iter=200, max_depth=3, random_state=0)),
}
for nom, m in modeles.items():
    s = cross_val_score(m, X_dev, y_dev, cv=cv, scoring="roc_auc")
    print(f"{nom:22s} AUC {s.mean():.3f} ± {s.std():.3f}")
~~~
<p>Les trois modèles sont à égalité : l'écart (0,007) est bien plus petit que la variabilité entre plis (± 0,025). On retient la <strong>régression logistique</strong> : à performance égale, elle est plus simple à expliquer à un comité de crédit et à un régulateur, et ses probabilités sont calibrées sans traitement (leçon sur la calibration).</p>
<p><strong>Le seuil.</strong> L'AUC ne dit pas quoi décider. On cherche le seuil qui minimise le coût sur des prédictions <em>hors pli</em> du jeu de développement, et on le compare à des politiques simples :</p>
~~~py
import numpy as np
import pandas as pd
import warnings
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_predict
from sklearn.compose import ColumnTransformer, make_column_selector
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, brier_score_loss, confusion_matrix

warnings.filterwarnings("ignore")
${CHARGER}
${PREP}
modele = make_pipeline(preparation, LogisticRegression(C=0.3, max_iter=2000))

def cout_moyen(y, p, seuil):                       # refuser si p ≥ seuil ; coûts 5 (FN) et 1 (FP)
    refuse = p >= seuil
    return (5 * np.sum(~refuse & (y == 1)) + np.sum(refuse & (y == 0))) / len(y)

hors_pli = cross_val_predict(modele, X_dev, y_dev, cv=StratifiedKFold(5, shuffle=True, random_state=0), method="predict_proba")[:, 1]
seuils = np.round(np.arange(0.05, 0.95, 0.01), 2)
seuil = seuils[np.argmin([cout_moyen(y_dev.values, hors_pli, s) for s in seuils])]
print(f"tout accepter : coût {cout_moyen(y_dev.values, hors_pli, 2):.3f}   tout refuser : {cout_moyen(y_dev.values, hors_pli, -1):.3f}")
print(f"seuil 0,5 : {cout_moyen(y_dev.values, hors_pli, 0.5):.3f}   seuil choisi {seuil} : {cout_moyen(y_dev.values, hors_pli, seuil):.3f}   (théorie 1/6 ≈ 0,17)")

# --- une seule fois, à la fin : le jeu de test ---
p = modele.fit(X_dev, y_dev).predict_proba(X_test)[:, 1]
vn, fp, fn, vp = confusion_matrix(y_test, p >= seuil).ravel()
print(f"TEST  AUC {roc_auc_score(y_test, p):.3f}  Brier {brier_score_loss(y_test, p):.3f}  coût moyen {cout_moyen(y_test.values, p, seuil):.3f}")
print(f"      acceptés {vn + fn} (dont {fn} mauvais payeurs), refusés {fp + vp} (dont {fp} bons clients)")
femme = X_test["statut_personnel"].str.startswith("femme").values
for nom, g in [("femmes", femme), ("hommes", ~femme)]:
    print(f"      {nom:7s} n = {g.sum():3d}  défaut observé {y_test.values[g].mean():.2f}  taux de refus {(p[g] >= seuil).mean():.2f}")
~~~
<p>Le seuil choisi (0,15) est proche de la valeur théorique 1/6, signe que les probabilités sont bien calibrées. Sur les prédictions hors pli, le coût moyen passe de 0,88 au seuil 0,5 à 0,49 au seuil choisi ; sur le test, il vaut 0,58. Le modèle fait mieux que « tout refuser » (0,70) et bien mieux que « tout accepter » (1,50), mais ce seuil fait refuser 61 % des demandes du test, car accepter un mauvais payeur coûte cher. C'est une décision métier à présenter comme telle.</p>
<p>Le taux de refus est plus élevé pour les femmes (0,70 contre 0,57), avec un taux de défaut observé lui aussi plus élevé, sur 66 dossiers seulement. On ne peut pas conclure sur un écart aussi petit et sur une variable mal codée ; un vrai rapport le signale, mesure l'écart avec des intervalles et s'interroge sur l'usage même de cette variable (au Canada, la Loi canadienne sur les droits de la personne interdit la discrimination fondée sur le sexe, l'état matrimonial et la situation de famille dans la fourniture de services, banques comprises ; dans l'Union européenne, la directive 2004/113/CE interdit la discrimination fondée sur le sexe dans l'accès aux biens et services).</p>
<p><strong>Livrables du jalon J1</strong> : un notebook (ou un script) qui refait ces étapes, un tableau des modèles avec moyenne ± écart-type, le seuil et son coût, le score de test annoncé une seule fois, et une page de limites (taille du jeu, ancienneté des données, codage du statut personnel, variable « travailleur étranger »).</p>
<p><strong>Pour aller plus loin.</strong> Remplacer l'AUC par un score de coût dans la validation croisée (@@TunedThresholdClassifierCV@@) ; refaire l'étude sans les variables sensibles et mesurer ce qu'on perd ; reprendre le jeu corrigé South German Credit (UCI, 2019) et comparer.</p>`,
    quiz: [
      { q: "Les trois modèles ont des AUC de 0,792, 0,792 et 0,799 ± 0,025. Que conclure ?", options: ["Le boosting est meilleur", "Ils sont indiscernables : l'écart est bien plus petit que la variabilité entre plis ; on choisit sur d'autres critères (simplicité, explicabilité)", "La forêt est la pire", "Il faut regarder le test pour départager"], answer: 1, explain: "Départager sur le test reviendrait à régler sur le test. À performance égale, le modèle le plus simple et explicable l'emporte." },
      { q: "Pourquoi choisir le seuil sur des prédictions hors pli plutôt que sur le test ?", options: ["C'est plus rapide", "Le test doit rester une mesure non biaisée de la procédure complète, seuil compris", "Le test n'a pas assez de défauts", "On ne peut pas calculer de coût sur le test"], answer: 1, explain: "Le seuil est un réglage comme un autre. Le choisir sur le test le rend optimiste, exactement comme un hyperparamètre." },
      { q: "Le seuil optimal trouvé (0,15) est proche de 1/6. Qu'est-ce que cela indique ?", options: ["Une coïncidence", "Les probabilités du modèle sont bien calibrées : la règle théorique s* = C_FP / (C_FP + C_FN) s'applique", "Le modèle surapprend", "Le coût est mal calculé"], answer: 1, explain: "La règle 1 / (1 + 5) suppose des probabilités justes. Un modèle mal calibré aurait un seuil optimal éloigné de cette valeur." }
    ],
    challenge: {
      prompt: R`<p>Écris @@construire_modele()@@ qui renvoie un Pipeline non entraîné acceptant les colonnes <strong>brutes</strong> de @@german_credit.csv@@ (textes compris) et atteignant une AUC de validation croisée d'au moins 0,77 sur le jeu de développement. Puis @@cout_moyen(y, p, seuil)@@ : refuser si p ≥ seuil, coût 5 par mauvais payeur accepté, 1 par bon client refusé, divisé par le nombre de dossiers.</p>`,
      starter: "import numpy as np\nfrom sklearn.pipeline import make_pipeline\nfrom sklearn.linear_model import LogisticRegression\n\ndef construire_modele():\n    return make_pipeline(LogisticRegression(max_iter=2000))\n\ndef cout_moyen(y, p, seuil):\n    y, p = np.asarray(y), np.asarray(p)\n    return np.mean((p >= seuil) != y)\n",
      solution: R`import numpy as np
from sklearn.compose import ColumnTransformer, make_column_selector
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import LogisticRegression

def construire_modele():
    preparation = ColumnTransformer([
        ("num", StandardScaler(), make_column_selector(dtype_exclude=object)),
        ("cat", OneHotEncoder(handle_unknown="ignore"), make_column_selector(dtype_include=object)),
    ])
    return make_pipeline(preparation, LogisticRegression(C=0.3, max_iter=2000))

def cout_moyen(y, p, seuil):
    y, p = np.asarray(y), np.asarray(p)
    refuse = p >= seuil
    return (5 * np.sum(~refuse & (y == 1)) + np.sum(refuse & (y == 0))) / len(y)`,
      tests: R`import numpy as np
import pandas as pd
import warnings
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
warnings.filterwarnings("ignore")
df = pd.read_csv("data/german_credit.csv")
X, y = df.drop(columns="defaut"), df["defaut"]
X_dev, _, y_dev, _ = train_test_split(X, y, test_size=0.2, stratify=y, random_state=0)
try:
    auc = cross_val_score(construire_modele(), X_dev, y_dev, cv=StratifiedKFold(5, shuffle=True, random_state=0), scoring="roc_auc").mean()
    print(auc >= 0.77)
except Exception as e:
    print("Le modèle plante sur les données brutes :", type(e).__name__)
print(cout_moyen([1, 0, 1, 0], [0.9, 0.8, 0.1, 0.05], 0.5), cout_moyen([1, 1, 0], [0.2, 0.3, 0.1], 0.25))`,
      expected: "True\n1.5 1.6666666666666667",
      hint: "Un ColumnTransformer : StandardScaler sur make_column_selector(dtype_exclude=object), OneHotEncoder(handle_unknown=\"ignore\") sur dtype_include=object. Pour le coût : refuse = p ≥ seuil ; 5 × (non refusé et y = 1) + (refusé et y = 0)."
    }
  },
  {
    id: "mc-33", section: "Projet et entretien", title: "Entretien : les questions de machine learning", xp: 100, theoryOnly: true,
    theory: R`<p>Les entretiens d'ingénieur ML ou de data scientist mêlent trois types de questions : des définitions (« qu'est-ce que la régularisation ? »), des raisonnements sur un cas (« votre modèle a 99 % d'exactitude, qu'en pensez-vous ? ») et un projet à présenter. Ce qui est évalué : la précision du vocabulaire, la capacité à relier une notion à ses limites, et l'honnêteté sur ce que vous avez mesuré. Les réponses ci-dessous tiennent en une minute ; chacune renvoie à une leçon du cours.</p>
<p><strong>Fondamentaux</strong></p>
<details><summary>Expliquez le compromis biais-variance.</summary><p>L'erreur attendue sur des données nouvelles se décompose en biais² (le modèle est trop simple pour la vraie relation), variance (il change trop d'un échantillon à l'autre) et bruit irréductible. Augmenter la complexité réduit le biais et augmente la variance. On diagnostique avec les courbes d'apprentissage : deux erreurs hautes et proches = biais ; grand écart entraînement / validation = variance. (Cadre)</p></details>
<details><summary>Quelle différence entre L1 et L2 ?</summary><p>Ridge (L2) pénalise Σβ² : rétrécit tous les coefficients, stabilise les variables corrélées. Lasso (L1) pénalise Σ|β| : met des coefficients exactement à zéro, donc sélectionne, mais choisit arbitrairement parmi des variables corrélées. ElasticNet combine les deux. Les variables doivent être à la même échelle. (Modèles linéaires)</p></details>
<details><summary>Pourquoi une forêt aléatoire généralise-t-elle mieux qu'un arbre ?</summary><p>Moyenner B arbres de variance σ² corrélés à ρ donne une variance ρσ² + (1 − ρ)σ²/B. Le bootstrap et le tirage de @@max_features@@ variables par nœud réduisent ρ ; ajouter des arbres réduit le second terme. Le biais reste celui d'un arbre profond, faible. (Méthodes d'ensemble)</p></details>
<details><summary>Bagging ou boosting ?</summary><p>Le bagging entraîne des modèles en parallèle et réduit la variance ; il surapprend peu en ajoutant des arbres. Le boosting entraîne des petits arbres en série sur les erreurs (gradient de la perte) et réduit surtout le biais ; il surapprend si on ajoute trop d'arbres, d'où l'arrêt précoce et un taux d'apprentissage faible. (Méthodes d'ensemble)</p></details>
<p><strong>Évaluation</strong></p>
<details><summary>Votre modèle de fraude a 99 % d'exactitude. Qu'en pensez-vous ?</summary><p>Rien avant de connaître le taux de fraude : avec 1 % de fraudes, « jamais de fraude » fait 99 %. Je regarde la précision et le rappel à un seuil, la précision moyenne (courbe PR), et surtout le coût des deux erreurs pour fixer le seuil. (sk-03, courbes ROC et PR)</p></details>
<details><summary>AUC ROC ou précision moyenne ?</summary><p>L'AUC est la probabilité qu'un positif soit mieux classé qu'un négatif ; elle ne dépend pas de la proportion de positifs. Quand les positifs sont rares, une petite fraction de négatifs mal classés noie les vrais positifs sans que l'AUC bouge beaucoup : la précision moyenne le montre. (Courbes ROC et PR)</p></details>
<details><summary>Comment choisissez-vous le seuil de décision ?</summary><p>Par les coûts : si les probabilités sont calibrées, s* = C_FP / (C_FP + C_FN). Sinon, ou pour vérifier, je minimise le coût sur des prédictions hors pli (@@TunedThresholdClassifierCV@@), jamais sur le test. (Courbes ROC et PR, mini-projet)</p></details>
<details><summary>Qu'est-ce qu'une fuite de données ? Donnez des exemples.</summary><p>Une information indisponible au moment de la prédiction qui entre dans l'entraînement ou l'évaluation : une variable postérieure à l'événement (date de recouvrement pour prédire le défaut), un prétraitement ajusté sur tout le jeu avant la validation croisée, des lignes d'un même client des deux côtés, une moyenne glissante non décalée. Symptôme : un score trop beau. Remède : Pipeline, découpage par groupes ou par date. (Préparer les données, Stratégies de validation, Séries temporelles)</p></details>
<details><summary>Pourquoi la validation croisée imbriquée ?</summary><p>Le meilleur score d'une recherche d'hyperparamètres est le maximum de plusieurs estimations bruitées : il est biaisé vers le haut. La boucle externe évalue la procédure complète, réglage compris. En pratique, avec assez de données, un jeu de test final mis de côté joue ce rôle. (Stratégies de validation croisée)</p></details>
<p><strong>Données et production</strong></p>
<details><summary>Comment traitez-vous des classes déséquilibrées ?</summary><p>D'abord la bonne métrique et le bon seuil, ce qui suffit souvent. Ensuite, si besoin, la pondération (@@class_weight@@) ou le rééchantillonnage (SMOTE) dans le Pipeline, sur l'entraînement seulement, en sachant que cela décale les probabilités : il faut recalibrer si on les utilise. (Préparer les données, Calibration)</p></details>
<details><summary>Comment expliquez-vous une décision de refus de crédit ?</summary><p>Une explication locale : les valeurs SHAP du dossier, qui décomposent son score en contributions de chaque variable autour du score moyen. En complément, la dépendance partielle et l'importance par permutation pour le comportement global, en rappelant que ce sont des explications du modèle et non des causes. (Interprétabilité)</p></details>
<details><summary>Comment évaluez-vous un modèle de prévision ?</summary><p>Par une validation walk-forward (@@TimeSeriesSplit@@), à l'horizon réel d'usage, contre la persistance et la naïve saisonnière, avec des variables qui n'utilisent que le passé. (Séries temporelles)</p></details>
<p><strong>Présenter votre projet</strong> (le mini-projet ci-dessus) en deux minutes : le problème et la métrique métier (coût 5:1), la référence, les modèles comparés avec leur variabilité, le choix du plus simple à performance égale, le seuil fixé hors pli, le score de test annoncé une fois, et une limite que vous avez trouvée vous-même. Les entretiens techniques blancs ML, chronométrés, sont sur la page Certifs.</p>`,
    quiz: [
      { q: "Un candidat annonce « AUC 0,95 sur mon jeu de test, que j'ai utilisé pour choisir parmi 40 modèles ». Quelle objection ?", options: ["Aucune", "Le test a servi à choisir : son score est biaisé vers le haut ; il fallait choisir par validation croisée et garder le test pour la fin", "0,95 est trop faible", "Il faut utiliser la log-loss"], answer: 1, explain: "Choisir le meilleur de 40 sur le test, c'est régler sur le test. Le score annoncé n'estime plus la performance future." },
      { q: "Le score d'entraînement est 0,99, la validation 0,70. Quelles pistes, dans l'ordre ?", options: ["Un modèle plus complexe", "Régulariser ou simplifier le modèle, ajouter des données, vérifier qu'il n'y a pas de fuite qui fausse l'entraînement", "Changer de métrique", "Supprimer la validation"], answer: 1, explain: "Un grand écart est le signe d'une variance élevée : on réduit la complexité ou on augmente les données." },
      { q: "Un modèle de séries temporelles évalué avec KFold(shuffle=True) donne une erreur très faible. Que dites-vous ?", options: ["Très bon modèle", "L'évaluation laisse le modèle voir le futur des jours de test ; il faut une validation walk-forward", "Il faut plus de plis", "Il faut normaliser"], answer: 1, explain: "Mélanger des données datées crée une fuite temporelle. TimeSeriesSplit simule la vraie utilisation." },
      { q: "Pourquoi une régression logistique peut-elle être préférée à un boosting de même AUC en crédit ?", options: ["Elle est toujours plus précise", "À performance égale : plus simple à expliquer, coefficients lisibles, probabilités calibrées, exigences des régulateurs", "Le boosting est interdit", "Elle s'entraîne sur plus de données"], answer: 1, explain: "Quand la performance ne départage pas, la simplicité, l'explicabilité et la calibration décident." },
      { q: "L'importance par permutation d'une variable est quasi nulle. Peut-on la retirer sans regarder ailleurs ?", options: ["Oui, toujours", "Pas sans vérifier les corrélations : une variable jumelle peut porter la même information ; sa contribution propre est faible, pas forcément son lien avec la cible", "Non, jamais", "Seulement pour un modèle linéaire"], answer: 1, explain: "La permutation mesure ce que la variable apporte en plus des autres. Retirer les deux jumelles pourrait coûter cher." }
    ]
  }
];
