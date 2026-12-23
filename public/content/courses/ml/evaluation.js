/* Cours Machine Learning — section Évaluation et validation : métriques de régression ; courbes ROC et
   précision-rappel, log-loss et seuil selon les coûts ; calibration ; stratégies de validation croisée ;
   recherche d'hyperparamètres ; interprétabilité. Les leçons sk-03 et sk-05 s'y insèrent (voir ml.js).
   Optuna, SHAP et LIME ne sont pas dans Pyodide : leurs extraits sont marqués norun, avec la commande d'installation. */
const R = String.raw;

/* Préparation commune des prêts (la même qu'en mc-17), reprise dans plusieurs extraits. */
const PRETS = R`df = pd.read_csv("data/prets.csv").drop_duplicates()
df = df[df["revenu_annuel"].between(1, 1_000_000)]           # retire les revenus saisis en centimes
r = df["taux"] / 1200
df["endettement"] = 12 * df["montant"] * r / (1 - (1 + r) ** -df["duree_mois"]) / df["revenu_annuel"]
cols = ["endettement", "retards_12m", "utilisation_credit", "age", "anciennete_emploi", "montant", "duree_mois", "taux"]
X, y = df[cols].fillna(df[cols].median()), df["defaut"]`;

/* En-têtes repris dans les extraits qui suivent un premier extrait : chaque extrait s'exécute seul. */
const CLASSIF = R`import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression

${PRETS}
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)`;

export default [
  {
    id: "mc-23", section: "Évaluation et validation", title: "Métriques de régression", xp: 90,
    theory: R`<p><strong>Intuition.</strong> Une métrique résume des milliers d'erreurs en un nombre. Chaque façon de résumer raconte une histoire différente : l'erreur typique, le poids des grosses erreurs, l'erreur relative, ou la part de variance expliquée. Choisir la métrique, c'est choisir ce qui coûte cher pour le métier, et c'est aussi choisir, sans toujours le savoir, ce que le modèle va estimer.</p>
<p><strong>Formalisation.</strong> Pour n prédictions ŷᵢ de valeurs yᵢ :</p>
<table><tr><th>Métrique</th><th>Formule</th><th>Unité</th><th>Constante optimale</th><th>Limite</th></tr>
<tr><td><strong>MAE</strong> (mean absolute error)</td><td>(1/n) Σ |yᵢ − ŷᵢ|</td><td>celle de y</td><td>la médiane</td><td>indifférente à la taille des grosses erreurs</td></tr>
<tr><td><strong>RMSE</strong> (root mean squared error)</td><td>√((1/n) Σ (yᵢ − ŷᵢ)²)</td><td>celle de y</td><td>la moyenne</td><td>dominée par quelques grosses erreurs et les valeurs aberrantes</td></tr>
<tr><td><strong>MAPE</strong> (mean absolute percentage error)</td><td>(1/n) Σ |yᵢ − ŷᵢ| / |yᵢ|</td><td>sans unité</td><td>une médiane pondérée par 1/|y|, qui favorise les prédictions basses</td><td>infinie si un yᵢ vaut 0 ; asymétrique</td></tr>
<tr><td><strong>R²</strong> (coefficient de détermination)</td><td>1 − Σ (yᵢ − ŷᵢ)² / Σ (yᵢ − ȳ)²</td><td>sans unité</td><td>0 pour la moyenne</td><td>négatif si le modèle fait pire que la moyenne ; dépend de la variance du jeu évalué</td></tr>
<tr><td><strong>Perte pinball</strong> (quantile loss) au niveau α</td><td>(1/n) Σ max(α (yᵢ − ŷᵢ), (α − 1)(yᵢ − ŷᵢ))</td><td>celle de y</td><td>le quantile α</td><td>une métrique par quantile ; α = 0,5 donne MAE / 2</td></tr></table>
<p>La colonne « constante optimale » est la clé : minimiser la MSE fait estimer la <em>moyenne</em> conditionnelle, minimiser la MAE la <em>médiane</em>, la perte pinball un <em>quantile</em>. On le vérifie sur des données asymétriques, où moyenne et médiane diffèrent :</p>
~~~py
import numpy as np
from sklearn.metrics import mean_pinball_loss

rng = np.random.default_rng(0)
y = rng.lognormal(0, 1, 1000)                     # une distribution asymétrique, comme des montants
candidats = np.linspace(0, 5, 501)
def meilleure(perte):
    return candidats[np.argmin([perte(np.full_like(y, c)) for c in candidats])]
print("MAE  minimale en", meilleure(lambda p: np.abs(y - p).mean()), "  médiane :", np.median(y).round(2))
print("MSE  minimale en", meilleure(lambda p: ((y - p) ** 2).mean()), "  moyenne :", y.mean().round(2))
print("pinball 0,9 minimale en", meilleure(lambda p: mean_pinball_loss(y, p, alpha=0.9)), "  quantile 0,9 :", np.quantile(y, 0.9).round(2))
~~~
<p>Sur les prêts, on prédit le taux à partir de trois variables, et on compare toujours à une <strong>référence</strong> (baseline) : ici, prédire la moyenne de l'entraînement.</p>
~~~py
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, mean_absolute_percentage_error, r2_score

df = pd.read_csv("data/prets.csv").drop_duplicates()
X, y = df[["retards_12m", "utilisation_credit", "duree_mois"]], df["taux"]
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=0)
p = LinearRegression().fit(X_tr, y_tr).predict(X_te)
reference = np.full_like(p, y_tr.mean())
for nom, f in [("MAE", mean_absolute_error), ("RMSE", root_mean_squared_error),
               ("MAPE", mean_absolute_percentage_error), ("R²", r2_score)]:
    print(f"{nom:5s} modèle {f(y_te, p):6.3f}   référence {f(y_te, reference):6.3f}")
~~~
<p>Le modèle se trompe d'environ 1,3 point de taux en moyenne, contre 1,9 pour la référence ; il explique environ la moitié de la variance. La MAPE de @@mean_absolute_percentage_error@@ est une fraction (0,23 = 23 %), pas un pourcentage.</p>
<p><strong>Pièges.</strong></p>
<ul><li>Comparer des R² calculés sur des jeux différents : le même modèle a un R² plus faible sur un jeu dont la variance est petite.</li>
<li>Utiliser la MAPE quand y peut valoir 0 (ventes nulles, soldes) : on préfère la WAPE, Σ|y − ŷ| / Σ|y|.</li>
<li>Entraîner avec la MSE et annoncer la MAE : le modèle estime la moyenne alors que la métrique récompense la médiane. Sur des données asymétriques, @@HistGradientBoostingRegressor(loss="absolute_error")@@ ou @@loss="quantile"@@ alignent l'entraînement et la métrique.</li>
<li>Évaluer sans référence : un R² de 0,5 n'est ni bon ni mauvais en soi.</li></ul>`,
    quiz: [
      { q: "Des délais de livraison très asymétriques : quelques colis ont des semaines de retard. On veut une prédiction « typique », robuste à ces cas. Quelle perte d'entraînement ?", options: ["La MSE", "La MAE, dont le minimiseur est la médiane", "Le R²", "La MAPE"], answer: 1, explain: "La MSE tire la prédiction vers la moyenne, que les très gros retards déplacent ; la MAE estime la médiane, insensible à leur taille." },
      { q: "Un modèle obtient R² = −0,2 sur le test. Que comprendre ?", options: ["Une erreur de calcul : R² est entre 0 et 1", "Il fait pire que prédire la moyenne du jeu de test", "Il explique 20 % de la variance", "Il est parfaitement calibré"], answer: 1, explain: "R² = 1 − SSE/SST est négatif dès que l'erreur quadratique dépasse celle de la moyenne. Il n'est borné qu'en haut, par 1." },
      { q: "Un stock doit couvrir la demande 9 jours sur 10. Que prédire ?", options: ["La moyenne de la demande", "Le quantile 0,9 de la demande, appris avec la perte pinball α = 0,9", "La médiane", "La demande maximale observée"], answer: 1, explain: "La perte pinball au niveau 0,9 a pour minimiseur le quantile 0,9 : la prédiction n'est dépassée qu'une fois sur dix." }
    ],
    challenge: {
      prompt: R`<p>Recode les métriques sans @@sklearn.metrics@@ : écris @@mae(y, p)@@, @@rmse(y, p)@@, @@r2(y, p)@@ et @@pinball(y, p, alpha)@@ (moyenne de max(α(y − p), (α − 1)(y − p))). Les entrées sont des tableaux NumPy de même taille. Les tests comparent chaque fonction à scikit-learn sur des données aléatoires.</p>`,
      starter: "import numpy as np\n\ndef mae(y, p):\n    return np.mean(y - p)\n\ndef rmse(y, p):\n    return np.mean((y - p) ** 2)\n\ndef r2(y, p):\n    return 1 - np.sum((y - p) ** 2) / np.sum(y ** 2)\n\ndef pinball(y, p, alpha):\n    return alpha * np.mean(np.abs(y - p))\n",
      solution: R`import numpy as np

def mae(y, p):
    return np.mean(np.abs(y - p))

def rmse(y, p):
    return np.sqrt(np.mean((y - p) ** 2))

def r2(y, p):
    return 1 - np.sum((y - p) ** 2) / np.sum((y - np.mean(y)) ** 2)

def pinball(y, p, alpha):
    e = y - p
    return np.mean(np.maximum(alpha * e, (alpha - 1) * e))`,
      tests: R`import numpy as np
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score, mean_pinball_loss
rng = np.random.default_rng(3)
y, p = rng.normal(10, 3, 200), rng.normal(10, 3, 200)
print(np.isclose(mae(y, p), mean_absolute_error(y, p)), np.isclose(rmse(y, p), root_mean_squared_error(y, p)),
      np.isclose(r2(y, p), r2_score(y, p)), np.isclose(pinball(y, p, 0.9), mean_pinball_loss(y, p, alpha=0.9)))
y = np.array([1.0, 2.0, 3.0, 10.0]); p = np.array([2.0, 2.0, 2.0, 2.0])
print(round(float(mae(y, p)), 3), round(float(rmse(y, p)), 3), round(float(r2(y, p)), 3), round(float(pinball(y, p, 0.5)), 3))`,
      expected: "True True True True\n2.5 4.062 -0.32 1.25",
      hint: "MAE : moyenne de |y − p|. RMSE : racine de la moyenne des carrés. R² : 1 − Σ(y − p)² / Σ(y − ȳ)². Pinball : e = y − p, puis np.maximum(alpha * e, (alpha − 1) * e)."
    }
  },
  {
    id: "mc-24", section: "Évaluation et validation", title: "Courbes ROC et précision-rappel, log-loss, seuil selon les coûts", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Un classifieur probabiliste ne dit pas « défaut » ou « pas défaut » : il donne un score. Deux questions se séparent alors. <em>Classe-t-il bien</em> (les vrais défauts ont-ils des scores plus hauts) ? C'est le rôle des courbes ROC et précision-rappel, qui balaient tous les seuils. <em>Où couper</em> pour décider ? Cela dépend du coût des erreurs, pas du modèle.</p>
<p><strong>Formalisation.</strong></p>
~~~text
pour un seuil s :      prédit positif si score ≥ s
  TVP (rappel, sensibilité) = VP / (VP + FN)        TFP = FP / (FP + VN)       précision = VP / (VP + FP)
courbe ROC           : TVP en fonction de TFP, quand s parcourt tous les scores
AUC ROC              : aire sous la courbe = P(score d'un positif > score d'un négatif)   (ex æquo : ½)
                       0,5 = hasard ; indépendante de la proportion de positifs
indice de Gini       : 2 · AUC − 1   (le nom utilisé en scoring de crédit)
courbe PR            : précision en fonction du rappel ; référence = la proportion de positifs π
précision moyenne    : average precision (AP) = Σ (Rₖ − Rₖ₋₁) Pₖ, l'aire sous la courbe PR en escalier
log-loss             : −(1/n) Σ [yᵢ log pᵢ + (1 − yᵢ) log(1 − pᵢ)]   juge les probabilités elles-mêmes
seuil de coût minimal (probabilités calibrées) : s* = C_FP / (C_FP + C_FN)
~~~
<p>Le dernier résultat vient d'un calcul simple : accepter un dossier de probabilité de défaut p coûte p · C_FN en moyenne, le refuser coûte (1 − p) · C_FP ; on refuse dès que p · C_FN ≥ (1 − p) · C_FP.</p>
~~~py
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, average_precision_score, log_loss

${PRETS}
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)
modele = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X_tr, y_tr)
p = modele.predict_proba(X_te)[:, 1]
auc = roc_auc_score(y_te, p)
print(f"AUC {auc:.3f}   Gini {2 * auc - 1:.3f}")
print(f"précision moyenne {average_precision_score(y_te, p):.3f}   (référence : π = {y_te.mean():.3f})")
print(f"log-loss {log_loss(y_te, p):.3f}   (constante π : {log_loss(y_te, np.full_like(p, y_tr.mean())):.3f})")
print("défauts dans le test :", int(y_te.sum()), "sur", len(y_te))
~~~
<p>Une AUC de 0,78 paraît confortable ; la précision moyenne de 0,41 rappelle que, parmi les dossiers les mieux classés, beaucoup sont encore des faux positifs. Avec 7,5 % de défauts, la courbe PR est la plus parlante. Et 42 défauts seulement dans le test : la troisième décimale ne veut rien dire (la leçon sur les stratégies de validation croisée montre comment afficher la variabilité).</p>
<p><strong>Choisir le seuil.</strong> Si accorder un prêt qui fera défaut coûte 5 fois plus que refuser un bon client, le seuil théorique est 1 / (1 + 5) ≈ 0,17. On peut aussi le chercher directement, par validation croisée, avec @@TunedThresholdClassifierCV@@ (scikit-learn ≥ 1.5) :</p>
~~~py
${CLASSIF}
modele = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X_tr, y_tr)
p = modele.predict_proba(X_te)[:, 1]                # (préparation identique à l'extrait précédent)

from sklearn.metrics import make_scorer
from sklearn.model_selection import TunedThresholdClassifierCV

def gain(y, pred):                                  # un gain à maximiser : moins le coût total
    fn = ((pred == 0) & (y == 1)).sum()
    fp = ((pred == 1) & (y == 0)).sum()
    return -(5 * fn + fp)

for s in [0.5, 0.3, 1 / 6, 0.1]:
    print(f"seuil {s:.2f} : coût {-gain(y_te.values, (p >= s).astype(int))}")
reglé = TunedThresholdClassifierCV(modele, scoring=make_scorer(gain), cv=5).fit(X_tr, y_tr)
print("seuil trouvé par validation croisée :", round(reglé.best_threshold_, 2),
      "  coût sur le test :", -gain(y_te.values, reglé.predict(X_te)))
~~~
<p>Le seuil par défaut de 0,5 coûte bien plus cher que les seuils proches de 1/6. Le seuil réglé sur l'entraînement retombe dans cette zone.</p>
<p><strong>Comparaison.</strong></p>
<table><tr><th>Mesure</th><th>Répond à</th><th>Sensible au déséquilibre</th><th>Quand l'utiliser</th></tr>
<tr><td>AUC ROC</td><td>le classement est-il bon ?</td><td>non (c'est sa force et sa faiblesse)</td><td>comparer des modèles ; scoring de crédit (Gini)</td></tr>
<tr><td>précision moyenne (PR AUC)</td><td>les premiers du classement sont-ils de vrais positifs ?</td><td>oui</td><td>positifs rares : fraude, défaut, maladie</td></tr>
<tr><td>log-loss, Brier</td><td>les probabilités sont-elles justes ?</td><td>oui</td><td>quand on utilise p (prix, provision, seuil de coût)</td></tr>
<tr><td>précision, rappel, F1, coût</td><td>la décision à un seuil est-elle bonne ?</td><td>oui</td><td>l'évaluation finale, au seuil retenu</td></tr></table>
<p><strong>Pièges.</strong> Calculer l'AUC sur @@predict@@ (des 0 et 1) au lieu de @@predict_proba@@ : on n'évalue plus qu'un seul seuil. Choisir le seuil sur le jeu de test : il devient optimiste, comme tout réglage fait sur le test. Lire une AUC de 0,9 comme « 90 % de bonnes réponses » : c'est une probabilité de bon classement d'une paire.</p>`,
    quiz: [
      { q: "Deux modèles de fraude (0,2 % de fraudes) ont la même AUC ROC, 0,95. Le premier a une précision moyenne de 0,60, le second de 0,15. Lequel choisir ?", options: ["Indifférent : même AUC", "Le premier : ses alertes du haut du classement sont bien plus souvent de vraies fraudes", "Le second : son AUC est plus stable", "Aucun : l'AUC est trop faible"], answer: 1, explain: "Avec des positifs très rares, une petite fraction de négatifs mal classés suffit à noyer les vrais positifs ; l'AUC ROC le voit à peine, la précision moyenne oui." },
      { q: "Refuser un bon client coûte 1, accorder un prêt qui fera défaut coûte 4. Les probabilités sont bien calibrées. Quel seuil de refus ?", options: ["0,5", "0,2", "0,8", "0,25"], answer: 1, explain: "s* = C_FP / (C_FP + C_FN) = 1 / (1 + 4) = 0,2 : on refuse dès que la probabilité de défaut atteint 20 %." },
      { q: "Pourquoi la log-loss d'un modèle peut-elle être mauvaise alors que son AUC est excellente ?", options: ["C'est impossible", "L'AUC ne dépend que de l'ordre des scores ; des probabilités toutes multipliées par 3 gardent l'ordre mais sont fausses", "La log-loss ignore les positifs", "L'AUC se calcule au seuil 0,5"], answer: 1, explain: "Toute transformation croissante des scores laisse l'AUC inchangée. La log-loss, elle, juge les valeurs des probabilités : c'est la calibration, sujet de la leçon suivante." }
    ],
    challenge: {
      prompt: R`<p>Écris @@auc_par_paires(y, score)@@ qui calcule l'AUC ROC par sa définition : la proportion de paires (positif, négatif) où le positif a le score le plus haut, un ex æquo comptant ½. Utilise NumPy (une comparaison de toutes les paires par diffusion suffit). Puis @@seuil_cout_min(y, p, cout_fn, cout_fp, seuils)@@ qui renvoie le seuil de la liste au coût total minimal (prédit positif si p ≥ seuil ; en cas d'égalité, le premier).</p>`,
      starter: "import numpy as np\n\ndef auc_par_paires(y, score):\n    y, score = np.asarray(y), np.asarray(score)\n    return np.mean((score >= 0.5) == y)\n\ndef seuil_cout_min(y, p, cout_fn, cout_fp, seuils):\n    return 0.5\n",
      solution: R`import numpy as np

def auc_par_paires(y, score):
    y, score = np.asarray(y), np.asarray(score)
    pos, neg = score[y == 1], score[y == 0]
    diff = pos[:, None] - neg[None, :]
    return np.mean((diff > 0) + 0.5 * (diff == 0))

def seuil_cout_min(y, p, cout_fn, cout_fp, seuils):
    y, p = np.asarray(y), np.asarray(p)
    couts = [cout_fn * np.sum((p < s) & (y == 1)) + cout_fp * np.sum((p >= s) & (y == 0)) for s in seuils]
    return seuils[int(np.argmin(couts))]`,
      tests: R`import numpy as np
from sklearn.metrics import roc_auc_score
rng = np.random.default_rng(0)
y = rng.integers(0, 2, 300)
score = np.round(y * 0.8 + rng.normal(size=300), 1)          # des ex æquo, exprès
print(np.isclose(auc_par_paires(y, score), roc_auc_score(y, score)), auc_par_paires([0, 0, 1, 1], [0.1, 0.4, 0.4, 0.9]))
p = np.clip(y * 0.3 + rng.uniform(0, 0.6, 300), 0, 1)
seuils = [round(s, 2) for s in np.arange(0.05, 0.95, 0.05)]
print(seuil_cout_min(y, p, 5, 1, seuils), seuil_cout_min(y, p, 1, 5, seuils))`,
      expected: "True 0.875\n0.3 0.6",
      hint: "pos[:, None] − neg[None, :] donne la matrice de toutes les différences. (diff > 0) vaut 1 pour une paire bien classée, (diff == 0) pour un ex æquo. Pour le seuil : FN = p < s et y = 1 ; FP = p ≥ s et y = 0."
    }
  },
  {
    id: "mc-25", section: "Évaluation et validation", title: "Calibration des probabilités", xp: 100,
    theory: R`<p><strong>Intuition.</strong> Un modèle est <strong>calibré</strong> quand ses probabilités se réalisent : parmi les dossiers auxquels il donne 20 % de risque, environ 20 % font défaut. C'est indispensable dès qu'on utilise la valeur de p et pas seulement l'ordre : seuil de coût (leçon précédente), prix d'un crédit, provision pour pertes, combinaison avec d'autres modèles.</p>
<p><strong>Formalisation.</strong></p>
~~~text
calibration parfaite :   P(y = 1 | p̂ = p) = p     pour tout p
courbe de fiabilité (reliability diagram) : on range les p̂ dans des intervalles, et pour chacun
                         on compare la moyenne des p̂ (abscisse) à la fréquence observée de y = 1 (ordonnée)
score de Brier       :   (1/n) Σ (p̂ᵢ − yᵢ)²     = calibration + raffinement : il juge les deux à la fois
recalibrer           :   apprendre g telle que g(p̂) soit calibrée, sur des données NON vues par le modèle
   sigmoïde (Platt)  :   g(s) = 1 / (1 + exp(a·s + b))   2 paramètres, peu de données suffisent, forme imposée
   isotone           :   g croissante en escalier              souple, mais demande des centaines de positifs
~~~
<p>Sur les prêts, trois modèles, et une régression logistique entraînée avec @@class_weight="balanced"@@ (leçon sur les classes déséquilibrées) :</p>
~~~py
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import GaussianNB
from sklearn.ensemble import RandomForestClassifier
from sklearn.calibration import calibration_curve
from sklearn.metrics import brier_score_loss, roc_auc_score

${PRETS}
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)
modeles = {
    "logistique": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
    "Naive Bayes": make_pipeline(StandardScaler(), GaussianNB()),
    "forêt": RandomForestClassifier(n_estimators=200, min_samples_leaf=5, random_state=0),
    "logistique balanced": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, class_weight="balanced")),
}
print("taux de défaut réel du test :", round(y_te.mean(), 3))
for nom, m in modeles.items():
    p = m.fit(X_tr, y_tr).predict_proba(X_te)[:, 1]
    frequence, moyenne_p = calibration_curve(y_te, p, n_bins=5, strategy="quantile")
    print(f"{nom:20s} Brier {brier_score_loss(y_te, p):.4f}  AUC {roc_auc_score(y_te, p):.3f}  p moyen {p.mean():.3f}")
    print("   p prédit :", np.round(moyenne_p, 3), "\n   observé  :", np.round(frequence, 3))
~~~
<p>La logistique et la forêt suivent la diagonale. Naive Bayes pousse ses probabilités vers les extrêmes (son hypothèse d'indépendance compte plusieurs fois la même information) : il annonce 47 % dans le dernier groupe pour 20 % observés. La version @@balanced@@ a la même AUC que la logistique, mais ses probabilités sont environ 5 fois trop hautes : la pondération change la proportion de classes que le modèle croit voir. C'est normal, et cela se corrige.</p>
<p>Un détail vérifié en écrivant cette leçon : sans le @@StandardScaler@@, l'AUC de @@GaussianNB@@ tombe de 0,74 à 0,58. Son lissage @@var_smoothing@@ ajoute à chaque variance une fraction de la <em>plus grande</em> variance, celle du montant, qui écrase les variables de petite échelle.</p>
~~~py
${CLASSIF}
from sklearn.naive_bayes import GaussianNB
from sklearn.metrics import brier_score_loss
from sklearn.calibration import CalibratedClassifierCV

for methode in ["sigmoid", "isotonic"]:
    c = CalibratedClassifierCV(make_pipeline(StandardScaler(), GaussianNB()), method=methode, cv=5).fit(X_tr, y_tr)
    p = c.predict_proba(X_te)[:, 1]
    print(f"Naive Bayes + {methode:8s}  Brier {brier_score_loss(y_te, p):.4f}  p moyen {p.mean():.3f}")
~~~
<p>@@CalibratedClassifierCV@@ entraîne le modèle sur 4/5 des données et le calibrateur sur le cinquième restant, 5 fois, puis moyenne. Le Brier passe de 0,090 à environ 0,062. Pour calibrer un modèle déjà entraîné, on l'enveloppe dans @@FrozenEstimator@@ (scikit-learn ≥ 1.6, qui remplace l'ancien @@cv="prefit"@@) et on passe un jeu de calibration séparé.</p>
<p><strong>Pièges.</strong> Calibrer sur les données d'entraînement du modèle : il y paraît sûr de lui, le calibrateur apprend une correction fausse. Choisir l'isotone avec quelques dizaines de positifs : l'escalier colle au bruit. Juger la calibration avec 5 intervalles et 42 positifs comme ici : les écarts de quelques points ne sont pas significatifs. Et se rappeler que la calibration ne change pas l'ordre (à des ex æquo près pour l'isotone) : elle n'améliore pas l'AUC.</p>`,
    quiz: [
      { q: "Un modèle a une excellente AUC, mais ses probabilités moyennes sont trois fois le taux de défaut réel. Que faire avant de fixer un seuil de coût ?", options: ["Rien, l'AUC suffit", "Le recalibrer (sigmoïde ou isotone) sur des données qu'il n'a pas vues", "Changer de modèle", "Diviser le seuil par trois au hasard"], answer: 1, explain: "Le seuil s* = C_FP / (C_FP + C_FN) suppose des probabilités calibrées. La recalibration corrige les valeurs sans toucher à l'ordre." },
      { q: "Pourquoi la régression logistique est-elle souvent bien calibrée sans rien faire ?", options: ["Elle est toujours parfaite", "Elle minimise la log-loss, une règle de score propre (proper scoring rule) qui récompense les probabilités justes", "Elle utilise peu de variables", "Elle est linéaire"], answer: 1, explain: "Minimiser la log-loss (ou le Brier) pousse le modèle vers les vraies probabilités, si le modèle est bien spécifié et sans pondération." },
      { q: "On a 300 exemples de calibration dont 25 positifs. Quelle méthode ?", options: ["Isotone, plus souple", "Sigmoïde : 2 paramètres seulement, l'isotone surapprendrait", "Aucune", "Les deux à la suite"], answer: 1, explain: "Avec peu de positifs, une forme paramétrique simple est plus sûre. L'isotone devient intéressante avec des centaines de positifs." }
    ],
    challenge: {
      prompt: R`<p>Écris @@courbe_fiabilite(y, p, n_bins)@@ qui reproduit @@calibration_curve(y, p, n_bins=n_bins, strategy="uniform")@@ : intervalles de largeur égale sur [0, 1] ; pour chaque intervalle non vide, la fréquence observée de y = 1 et la moyenne de p. Renvoie le couple @@(frequences, moyennes)@@ en tableaux NumPy, intervalles vides retirés. Pour ranger les p, utilise @@np.searchsorted(bords[1:-1], p)@@ comme scikit-learn. Écris aussi @@brier(y, p)@@.</p>`,
      starter: "import numpy as np\n\ndef courbe_fiabilite(y, p, n_bins):\n    return np.array([np.mean(y)]), np.array([np.mean(p)])\n\ndef brier(y, p):\n    return np.mean(np.abs(np.asarray(p) - np.asarray(y)))\n",
      solution: R`import numpy as np

def courbe_fiabilite(y, p, n_bins):
    y, p = np.asarray(y), np.asarray(p)
    bords = np.linspace(0, 1, n_bins + 1)
    ids = np.searchsorted(bords[1:-1], p)
    frequences, moyennes = [], []
    for b in range(n_bins):
        dans = ids == b
        if dans.any():
            frequences.append(y[dans].mean())
            moyennes.append(p[dans].mean())
    return np.array(frequences), np.array(moyennes)

def brier(y, p):
    return np.mean((np.asarray(p) - np.asarray(y)) ** 2)`,
      tests: R`import numpy as np
from sklearn.calibration import calibration_curve
from sklearn.metrics import brier_score_loss
rng = np.random.default_rng(1)
p = rng.beta(1, 4, 500)
y = (rng.uniform(size=500) < p).astype(int)
f, m = courbe_fiabilite(y, p, 10)
f2, m2 = calibration_curve(y, p, n_bins=10, strategy="uniform")
print(len(f) == len(f2), np.allclose(f, f2), np.allclose(m, m2), np.isclose(brier(y, p), brier_score_loss(y, p)))
print(courbe_fiabilite([0, 1, 1, 0], [0.1, 0.15, 0.9, 0.95], 4))`,
      expected: "True True True True\n(array([0.5, 0.5]), array([0.125, 0.925]))",
      hint: "bords = np.linspace(0, 1, n_bins + 1) ; ids = np.searchsorted(bords[1:-1], p) donne l'intervalle de chaque p. Pour chaque b, garde y[ids == b].mean() et p[ids == b].mean() s'il y a au moins un point."
    }
  },
  {
    id: "mc-26", section: "Évaluation et validation", title: "Stratégies de validation croisée", xp: 110,
    theory: R`<p><strong>Intuition.</strong> La validation croisée simule l'arrivée de données nouvelles. Elle n'est honnête que si chaque pli de test ressemble à ce que le modèle rencontrera en production. Si un même client a plusieurs lignes, il ne doit pas être à la fois en entraînement et en test ; si les données sont datées, le test doit être dans le futur de l'entraînement. Le découpage doit reproduire la façon dont le modèle sera utilisé.</p>
<table><tr><th>Découpage</th><th>Règle</th><th>Quand</th></tr>
<tr><td>@@KFold(shuffle=True)@@</td><td>k plis au hasard</td><td>lignes indépendantes et de même loi (i.i.d.), régression</td></tr>
<tr><td>@@StratifiedKFold@@</td><td>chaque pli garde la proportion des classes</td><td>classification, surtout déséquilibrée (par défaut dans @@cross_val_score@@ pour un classifieur)</td></tr>
<tr><td>@@GroupKFold@@, @@StratifiedGroupKFold@@</td><td>toutes les lignes d'un groupe dans le même pli</td><td>plusieurs lignes par client, patient, appareil, magasin</td></tr>
<tr><td>@@TimeSeriesSplit@@</td><td>test toujours après l'entraînement, fenêtre qui s'agrandit</td><td>données datées, prévision</td></tr>
<tr><td>@@RepeatedStratifiedKFold@@</td><td>répète le découpage avec d'autres graines</td><td>petits jeux : réduire la variance de l'estimation</td></tr>
<tr><td>validation croisée imbriquée (nested)</td><td>une boucle interne règle, une boucle externe évalue</td><td>annoncer le score d'une procédure qui inclut un réglage</td></tr></table>
<p><strong>La fuite par groupes.</strong> 60 patients, 10 mesures chacun. L'étiquette est tirée au hasard <em>par patient</em> : rien dans les mesures ne permet de la prédire pour un nouveau patient. Mais chaque patient a une « signature » que le modèle peut reconnaître.</p>
~~~py
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import KFold, GroupKFold, cross_val_score

rng = np.random.default_rng(0)
groupes = np.repeat(np.arange(60), 10)                 # patient de chaque ligne
signature = rng.normal(size=(60, 5))
X = signature[groupes] + 0.3 * rng.normal(size=(600, 5))
y = rng.integers(0, 2, 60)[groupes]                      # étiquette de hasard, par patient
foret = RandomForestClassifier(n_estimators=100, random_state=0)
print("KFold mélangé :", cross_val_score(foret, X, y, cv=KFold(5, shuffle=True, random_state=0)).mean().round(3))
print("GroupKFold    :", cross_val_score(foret, X, y, cv=GroupKFold(5), groups=groupes).mean().round(3))
~~~
<p>Le KFold annonce 85 % : le modèle reconnaît des patients déjà vus. Le GroupKFold dit la vérité, environ 50 %.</p>
<p><strong>Le temps.</strong> @@TimeSeriesSplit@@ n'entraîne jamais sur le futur :</p>
~~~py
import numpy as np
from sklearn.model_selection import TimeSeriesSplit

for entrainement, test in TimeSeriesSplit(n_splits=4, test_size=2).split(np.arange(12)):
    print("entraînement", entrainement, " test", test)
~~~
<p><strong>Le réglage fait partie du modèle.</strong> Si on essaie 20 réglages et qu'on annonce le meilleur score de validation croisée, ce score est biaisé vers le haut : on a choisi le maximum de 20 estimations bruitées. Sur des données de pur hasard (vrai score 0,5), moyenné sur 8 tirages :</p>
~~~py
import numpy as np
from sklearn.model_selection import GridSearchCV, cross_val_score, StratifiedKFold
from sklearn.neighbors import KNeighborsClassifier

grille = {"n_neighbors": list(range(1, 40, 4)), "p": [1, 2]}      # 20 réglages
interne, imbrique = [], []
for graine in range(4):
    rng = np.random.default_rng(graine)
    X, y = rng.normal(size=(80, 20)), np.tile([0, 1], 40)
    recherche = GridSearchCV(KNeighborsClassifier(), grille, cv=StratifiedKFold(5, shuffle=True, random_state=0))
    interne.append(recherche.fit(X, y).best_score_)
    imbrique.append(cross_val_score(recherche, X, y, cv=StratifiedKFold(5, shuffle=True, random_state=1)).mean())
print(f"meilleur score de la grille   : {np.mean(interne):.3f}")
print(f"validation croisée imbriquée  : {np.mean(imbrique):.3f}")
~~~
<p>La grille annonce un modèle meilleur que le hasard ; la validation croisée imbriquée, qui refait la recherche à l'intérieur de chaque pli externe, ne se laisse pas tromper. En pratique : on règle par validation croisée, puis on évalue <em>une fois</em> sur un jeu de test mis de côté au début ; la validation imbriquée sert quand les données sont trop peu nombreuses pour ce test.</p>
<p><strong>Annoncer un intervalle.</strong> Les k scores de validation croisée donnent un ordre de grandeur de la variabilité : on affiche moyenne ± écart-type. Ce n'est pas un vrai intervalle de confiance (les plis partagent des données d'entraînement), mais c'est bien mieux qu'un nombre seul.</p>
<p><strong>Pièges.</strong> Un @@StandardScaler@@ ou une sélection de variables ajustés avant la validation croisée (leçon sur les fuites) ; oublier @@groups=@@ ; mélanger des données datées ; comparer deux modèles évalués sur des plis différents (fixer @@random_state@@ du découpage).</p>`,
    quiz: [
      { q: "Un jeu de 50 000 transactions venant de 800 commerçants. Le modèle servira pour de nouveaux commerçants. Quel découpage ?", options: ["KFold mélangé", "GroupKFold (ou StratifiedGroupKFold) avec le commerçant comme groupe", "TimeSeriesSplit", "Un seul train_test_split"], answer: 1, explain: "Le test doit contenir des commerçants jamais vus, comme en production. Sinon le modèle profite des habitudes de commerçants qu'il a déjà rencontrés." },
      { q: "Pourquoi le meilleur score d'une GridSearchCV est-il optimiste ?", options: ["Il est calculé sur l'entraînement", "C'est le maximum de plusieurs estimations bruitées : le hasard qui a favorisé ce réglage est compté comme du talent", "GridSearchCV n'utilise pas de validation croisée", "Il ne l'est pas"], answer: 1, explain: "Même sur des données de hasard, le meilleur de 20 réglages dépasse 0,5. La validation imbriquée ou un jeu de test final corrige ce biais de sélection." },
      { q: "Pourquoi ne pas mélanger les lignes avant de valider un modèle de prévision ?", options: ["C'est plus lent", "Le modèle verrait des jours postérieurs au test : il interpole entre des voisins connus au lieu de prévoir", "Les dates seraient perdues", "scikit-learn l'interdit"], answer: 1, explain: "En production, le futur n'est jamais connu. Un découpage aléatoire laisse le modèle voir la veille et le lendemain de chaque jour de test." }
    ],
    challenge: {
      prompt: R`<p>Écris @@plis_par_groupe(groupes, k)@@ : les groupes distincts, triés, sont répartis à tour de rôle dans k plis (le 1er groupe dans le pli 0, le 2e dans le pli 1… le (k+1)e de nouveau dans le pli 0). Renvoie une liste de k couples @@(indices_entrainement, indices_test)@@ en tableaux NumPy triés. Les tests vérifient qu'aucun groupe n'est des deux côtés et que chaque ligne est testée une fois.</p>`,
      starter: "import numpy as np\n\ndef plis_par_groupe(groupes, k):\n    n = len(groupes)\n    indices = np.arange(n)\n    plis = []\n    for i in range(k):\n        test = indices[i::k]\n        plis.append((np.setdiff1d(indices, test), test))\n    return plis\n",
      solution: R`import numpy as np

def plis_par_groupe(groupes, k):
    groupes = np.asarray(groupes)
    distincts = np.unique(groupes)
    indices = np.arange(len(groupes))
    plis = []
    for i in range(k):
        test = indices[np.isin(groupes, distincts[i::k])]
        plis.append((np.setdiff1d(indices, test), test))
    return plis`,
      tests: R`import numpy as np
groupes = np.array(["c3", "c1", "c1", "c2", "c3", "c4", "c2", "c5", "c1", "c4"])
plis = plis_par_groupe(groupes, 2)
print(len(plis), all(not set(groupes[tr]) & set(groupes[te]) for tr, te in plis),
      sorted(np.concatenate([te for _, te in plis]).tolist()) == list(range(10)))
print([sorted(set(groupes[te].tolist())) for _, te in plis])
print(plis[0][1].tolist())`,
      expected: "2 True True\n[['c1', 'c3', 'c5'], ['c2', 'c4']]\n[0, 1, 2, 4, 7, 8]",
      hint: "distincts = np.unique(groupes) est trié ; distincts[i::k] donne les groupes du pli i ; np.isin(groupes, …) sélectionne leurs lignes."
    }
  },
  {
    id: "mc-27", section: "Évaluation et validation", title: "Recherche d'hyperparamètres", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Les hyperparamètres (C d'une SVM, profondeur d'un arbre, taux d'apprentissage) ne s'apprennent pas avec les données d'entraînement : on les choisit en comparant des scores de validation croisée. La question est de dépenser intelligemment un budget d'entraînements.</p>
<table><tr><th>Méthode</th><th>Principe</th><th>Avantage</th><th>Limite</th></tr>
<tr><td>grille (@@GridSearchCV@@)</td><td>toutes les combinaisons d'une liste de valeurs</td><td>simple, exhaustive, reproductible</td><td>coût multiplicatif ; ne teste que quelques valeurs de chaque paramètre</td></tr>
<tr><td>aléatoire (@@RandomizedSearchCV@@)</td><td>n tirages dans des lois choisies</td><td>budget fixé ; teste n valeurs distinctes de chaque paramètre (Bergstra et Bengio, 2012)</td><td>ne profite pas des essais passés</td></tr>
<tr><td>par divisions successives (@@HalvingRandomSearchCV@@)</td><td>beaucoup de candidats sur peu de données, on garde le meilleur tiers et on triple les données</td><td>élimine vite les mauvais réglages</td><td>un réglage lent à démarrer peut être éliminé à tort ; API expérimentale</td></tr>
<tr><td>bayésienne (Optuna, TPE)</td><td>un modèle des essais passés propose les suivants</td><td>moins d'essais pour un même résultat ; élagage des essais mauvais</td><td>dépendance externe ; séquentielle par nature</td></tr></table>
<p><strong>Formalisation.</strong> On cherche λ* = argmax_λ CV(λ). Pour un paramètre d'échelle (C, γ, α, taux d'apprentissage), on tire en <strong>log-uniforme</strong> : log₁₀ λ uniforme. Entre 10⁻³ et 10³, un tirage uniforme ordinaire tomberait à 99,9 % au-dessus de 1, et ne testerait jamais les petites valeurs.</p>
~~~py
import numpy as np
from scipy.stats import loguniform
from sklearn.datasets import load_breast_cancer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.model_selection import GridSearchCV, RandomizedSearchCV, StratifiedKFold
from sklearn.experimental import enable_halving_search_cv  # noqa: F401  (rend HalvingRandomSearchCV importable)
from sklearn.model_selection import HalvingRandomSearchCV

X, y = load_breast_cancer(return_X_y=True)
pipe = make_pipeline(StandardScaler(), SVC())
cv = StratifiedKFold(5, shuffle=True, random_state=0)
lois = {"svc__C": loguniform(1e-2, 1e3), "svc__gamma": loguniform(1e-4, 1)}

grille = GridSearchCV(pipe, {"svc__C": np.logspace(-2, 3, 6), "svc__gamma": np.logspace(-4, 0, 5)}, cv=cv).fit(X, y)
alea = RandomizedSearchCV(pipe, lois, n_iter=30, cv=cv, random_state=0).fit(X, y)
halving = HalvingRandomSearchCV(pipe, lois, n_candidates=30, factor=3, cv=cv, random_state=0).fit(X, y)
for nom, r in [("grille (30)", grille), ("aléatoire (30)", alea), ("halving (30 candidats)", halving)]:
    reglage = {k.split("__")[1]: float(f"{v:.3g}") for k, v in r.best_params_.items()}
    print(f"{nom:24s} {reglage}  score {r.best_score_:.4f}")
print("halving : données par tour", halving.n_resources_)
~~~
<p>Les trois méthodes finissent au même niveau, autour de 98 % : sur ce jeu, beaucoup de réglages se valent. La différence est ailleurs. La recherche aléatoire a testé 30 valeurs distinctes de C au lieu de 6. La recherche par divisions successives a entraîné ses 30 candidats sur 20 lignes seulement au premier tour, puis 60, 180 et 540.</p>
<p><strong>Optuna</strong> (pas disponible dans le navigateur ; version 5.1.0 vérifiée) :</p>
~~~ps
pip install optuna
~~~
~~~py norun
import optuna
from sklearn.model_selection import cross_val_score

optuna.logging.set_verbosity(optuna.logging.WARNING)

def objectif(trial):
    C = trial.suggest_float("C", 1e-2, 1e3, log=True)          # log=True : tirage log-uniforme
    gamma = trial.suggest_float("gamma", 1e-4, 1, log=True)
    return cross_val_score(make_pipeline(StandardScaler(), SVC(C=C, gamma=gamma)), X, y, cv=cv).mean()

etude = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=0))
etude.optimize(objectif, n_trials=30)
print(etude.best_params, round(etude.best_value, 4))       # {'C': 186.96…, 'gamma': 0.0020…} 0.9807
~~~
<p><strong>Où chercher.</strong> Commencer large et en log, regarder si le meilleur réglage est au bord de l'espace (il faut alors l'élargir), puis resserrer. Pour le gradient boosting, fixer un taux d'apprentissage modéré (0,05 à 0,1) et laisser l'arrêt précoce choisir le nombre d'arbres, puis régler profondeur et régularisation.</p>
<p><strong>Pièges.</strong> Mettre le prétraitement hors du Pipeline (fuite dans chaque essai) ; tirer C ou γ en uniforme ; annoncer @@best_score_@@ comme performance finale (biais de sélection, leçon précédente) ; régler des dizaines de paramètres sur 500 lignes : on finit par apprendre le bruit des plis.</p>`,
    quiz: [
      { q: "On cherche C entre 10⁻³ et 10³ avec 20 tirages uniformes ordinaires. Que se passe-t-il ?", options: ["Les petites et grandes valeurs sont également testées", "Presque tous les tirages tombent entre 1 et 1000 : les valeurs inférieures à 1 ne sont quasiment jamais essayées", "La recherche échoue", "C'est équivalent à une grille"], answer: 1, explain: "L'intervalle [10⁻³, 1] ne fait que 0,1 % de la longueur de [10⁻³, 10³]. Le tirage log-uniforme donne autant de chances à chaque ordre de grandeur." },
      { q: "Pourquoi la recherche aléatoire bat-elle souvent la grille à budget égal ?", options: ["Elle utilise plus de données", "Quand un seul des paramètres compte vraiment, elle en teste n valeurs distinctes, la grille seulement √n (pour 2 paramètres)", "Elle est bayésienne", "Elle ne fait pas de validation croisée"], answer: 1, explain: "C'est l'argument de Bergstra et Bengio (2012) : une grille 5 × 5 ne teste que 5 valeurs du paramètre important, 25 tirages aléatoires en testent 25." },
      { q: "Le meilleur réglage trouvé est C = 1000, la borne haute de l'espace. Que faire ?", options: ["Le garder", "Élargir l'espace au-delà de 1000 et relancer : l'optimum est peut-être plus loin", "Réduire l'espace", "Passer à une grille"], answer: 1, explain: "Un optimum au bord signale que l'espace de recherche est trop étroit." }
    ],
    challenge: {
      prompt: R`<p>Écris @@recherche_aleatoire(evaluer, espace, n, graine)@@. @@espace@@ associe à chaque nom un couple @@(bas, haut)@@ ; chaque essai tire, dans l'ordre des clés, une valeur <strong>log-uniforme</strong> : @@10 ** rng.uniform(log10(bas), log10(haut))@@, avec @@rng = np.random.default_rng(graine)@@ créé une fois. @@evaluer(reglage)@@ renvoie un score à maximiser. Renvoie @@(meilleur_reglage, meilleur_score, historique)@@, où historique est la liste des @@(reglage, score)@@ dans l'ordre.</p>`,
      starter: "import numpy as np\n\ndef recherche_aleatoire(evaluer, espace, n, graine):\n    rng = np.random.default_rng(graine)\n    historique = []\n    for _ in range(n):\n        reglage = {nom: rng.uniform(bas, haut) for nom, (bas, haut) in espace.items()}\n        historique.append((reglage, evaluer(reglage)))\n    meilleur = max(historique, key=lambda e: e[1])\n    return meilleur[0], meilleur[1], historique\n",
      solution: R`import numpy as np

def recherche_aleatoire(evaluer, espace, n, graine):
    rng = np.random.default_rng(graine)
    historique = []
    for _ in range(n):
        reglage = {nom: 10 ** rng.uniform(np.log10(bas), np.log10(haut)) for nom, (bas, haut) in espace.items()}
        historique.append((reglage, evaluer(reglage)))
    meilleur = max(historique, key=lambda e: e[1])
    return meilleur[0], meilleur[1], historique`,
      tests: R`import numpy as np
appels = []
def evaluer(r):
    appels.append(r)
    return -(np.log10(r["C"]) - 1) ** 2 - (np.log10(r["gamma"]) + 2) ** 2     # optimum en C = 10, gamma = 0,01
meilleur, score, hist = recherche_aleatoire(evaluer, {"C": (1e-3, 1e3), "gamma": (1e-5, 1)}, 400, 0)
Cs = np.array([r["C"] for r, _ in hist])
print(len(appels), all(1e-3 <= c <= 1e3 for c in Cs), score == max(s for _, s in hist))
print(0.4 < np.mean(Cs < 1) < 0.6, 3 < meilleur["C"] < 30, 0.003 < meilleur["gamma"] < 0.03)`,
      expected: "400 True True\nTrue True True",
      hint: "Remplace rng.uniform(bas, haut) par 10 ** rng.uniform(np.log10(bas), np.log10(haut)) : chaque ordre de grandeur a alors la même chance."
    }
  },
  {
    id: "mc-28", section: "Évaluation et validation", title: "Interprétabilité : permutation, dépendance partielle, SHAP", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Un modèle de crédit doit pouvoir être expliqué : au régulateur (quelles variables comptent ?), à l'analyste (le modèle a-t-il appris quelque chose d'absurde ?), et au client refusé (pourquoi moi ?). On distingue les explications <strong>globales</strong> (le modèle en général) et <strong>locales</strong> (une prédiction).</p>
<table><tr><th>Méthode</th><th>Portée</th><th>Ce qu'elle mesure</th><th>Limite</th></tr>
<tr><td>coefficients standardisés</td><td>globale</td><td>effet d'un écart-type sur le logit, les autres fixés</td><td>modèles linéaires seulement ; trompeurs si les variables sont corrélées</td></tr>
<tr><td>importance par permutation</td><td>globale</td><td>baisse du score quand on mélange une variable (sur la validation)</td><td>sous-estime les variables corrélées : le modèle se rabat sur leur jumelle</td></tr>
<tr><td>dépendance partielle (PDP)</td><td>globale</td><td>prédiction moyenne quand on fixe une variable à v pour tous</td><td>crée des individus irréalistes si les variables sont corrélées ; cache les effets hétérogènes</td></tr>
<tr><td>ICE (individual conditional expectation)</td><td>locale</td><td>la même courbe, un individu à la fois</td><td>illisible au-delà de quelques dizaines de courbes</td></tr>
<tr><td>SHAP</td><td>locale (et globale en moyenne)</td><td>part de chaque variable dans l'écart entre la prédiction et la moyenne, au sens des valeurs de Shapley</td><td>coûteux hors arbres ; dépend de la loi de référence ; ce n'est pas une causalité</td></tr>
<tr><td>LIME</td><td>locale</td><td>un modèle linéaire ajusté autour du point</td><td>instable d'un tirage à l'autre ; dépend du voisinage choisi</td></tr></table>
<p><strong>Formalisation.</strong></p>
~~~text
dépendance partielle :  PD_j(v) = (1/n) Σᵢ f(v, xᵢ,−j)          xᵢ,−j : les autres variables de la ligne i
valeur de Shapley    :  φ_j = Σ_{S ⊆ F∖{j}} |S|! (|F| − |S| − 1)! / |F|!  · [ f_{S∪{j}} − f_S ]
                        la contribution marginale moyenne de j sur tous les ordres d'arrivée des variables
additivité (SHAP)    :  f(x) = E[f(X)] + Σ_j φ_j(x)                pour un modèle d'arbres, en logit
~~~
~~~py
import numpy as np
import pandas as pd
import warnings
from sklearn.model_selection import train_test_split
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.inspection import permutation_importance, partial_dependence

warnings.filterwarnings("ignore")
${PRETS}
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)
modele = HistGradientBoostingClassifier(learning_rate=0.05, max_iter=150, max_depth=3, random_state=0).fit(X_tr, y_tr)

imp = permutation_importance(modele, X_te, y_te, scoring="roc_auc", n_repeats=10, random_state=0)
print(pd.Series(imp.importances_mean, cols).sort_values(ascending=False).round(3).to_string())
print("corrélation retards / taux :", round(X["retards_12m"].corr(X["taux"]), 2))
~~~
<p>L'endettement domine. Les retards paraissent presque inutiles : c'est l'effet des variables corrélées. Dans ces données, le taux a été fixé en tenant compte des retards ; quand on mélange les retards, le modèle garde l'information à travers le taux. Conclusion juste : « les retards n'apportent rien <em>de plus</em> que le taux à ce modèle ». Conclusion fausse : « les retards n'ont pas d'effet sur le défaut ».</p>
~~~py
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.inspection import partial_dependence

${PRETS}
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)
modele = HistGradientBoostingClassifier(learning_rate=0.05, max_iter=150, max_depth=3, random_state=0).fit(X_tr, y_tr)
dp = partial_dependence(modele, X_tr, ["utilisation_credit"], grid_resolution=5)
print("utilisation du crédit :", np.round(dp["grid_values"][0], 2))
print("logit moyen           :", np.round(dp["average"][0], 2))
~~~
<p>La dépendance partielle monte avec l'utilisation du crédit : le modèle a appris un effet dans le bon sens, et non linéaire (la hausse s'accélère au-delà d'environ 60 %). Pour un modèle de boosting, @@partial_dependence@@ renvoie par défaut le logit (méthode rapide @@recursion@@) ; @@response_method="predict_proba", method="brute"@@ donne des probabilités.</p>
<p><strong>SHAP</strong> (pas disponible dans le navigateur ; version 0.54.1 vérifiée) :</p>
~~~ps
pip install shap
~~~
~~~py norun
import shap

explicateur = shap.TreeExplainer(modele)                 # exact et rapide pour les modèles d'arbres
valeurs = explicateur.shap_values(X_te.iloc[:5])         # une ligne par dossier, une colonne par variable (en logit)
print(np.allclose(explicateur.expected_value + valeurs.sum(axis=1), modele.decision_function(X_te.iloc[:5])))  # True
print(pd.Series(valeurs[0], cols).round(3))              # pourquoi le premier dossier a ce score
shap.plots.waterfall(explicateur(X_te.iloc[:1])[0])      # le graphique en cascade d'une décision
~~~
<p>LIME s'installe avec @@pip install lime@@ (version 0.2.0.1, peu maintenue) ; @@lime.lime_tabular.LimeTabularExplainer@@ explique une prédiction par un modèle linéaire local. Pour un dossier de crédit, SHAP est préféré : ses contributions s'additionnent exactement jusqu'au score.</p>
<p><strong>Pièges.</strong> Lire une importance comme une cause ; calculer la permutation sur l'entraînement (elle mesure alors ce que le modèle a mémorisé) ; oublier que SHAP explique <em>le modèle</em>, y compris ses biais ; présenter une PDP sur une zone où il n'y a presque pas de données.</p>`,
    quiz: [
      { q: "Deux variables presque identiques, revenu_net et revenu_brut. L'importance par permutation de chacune est faible. Que conclure ?", options: ["Le revenu ne compte pas", "Chacune est remplaçable par l'autre ; il faut permuter les deux ensemble pour mesurer l'importance du revenu", "Le modèle est cassé", "Il faut les supprimer toutes les deux"], answer: 1, explain: "Mélanger l'une laisse l'information dans l'autre. On regroupe les variables corrélées ou on lit l'importance comme « ce que la variable apporte de plus »." },
      { q: "Un client refusé demande pourquoi. Quelle méthode répond ?", options: ["L'importance par permutation", "Une explication locale : les valeurs SHAP de son dossier", "La courbe ROC", "La dépendance partielle moyenne"], answer: 1, explain: "Les méthodes globales décrivent le modèle en moyenne. SHAP décompose son score à lui, variable par variable." },
      { q: "Les valeurs SHAP d'un dossier s'additionnent à quoi ?", options: ["À 1", "À l'écart entre la prédiction du dossier (en logit pour un boosting) et la prédiction moyenne", "Au nombre de variables", "À l'AUC"], answer: 1, explain: "C'est la propriété d'additivité : f(x) = E[f(X)] + Σ φ_j(x)." }
    ],
    challenge: {
      prompt: R`<p>Écris @@dependance_partielle(modele, X, colonne, valeurs)@@ par sa définition : pour chaque v de @@valeurs@@, remplace la colonne par v sur <em>toutes</em> les lignes d'une copie de X, et fais la moyenne de @@predict_proba(...)[:, 1]@@. Renvoie un tableau NumPy. Les tests comparent à @@partial_dependence(..., method="brute", response_method="predict_proba", custom_values=...)@@.</p>`,
      starter: "import numpy as np\n\ndef dependance_partielle(modele, X, colonne, valeurs):\n    resultats = []\n    for v in valeurs:\n        lignes = X[X[colonne] == v]\n        resultats.append(modele.predict_proba(lignes)[:, 1].mean() if len(lignes) else np.nan)\n    return np.array(resultats)\n",
      solution: R`import numpy as np

def dependance_partielle(modele, X, colonne, valeurs):
    resultats = []
    for v in valeurs:
        copie = X.copy()
        copie[colonne] = v
        resultats.append(modele.predict_proba(copie)[:, 1].mean())
    return np.array(resultats)`,
      tests: R`import warnings
warnings.filterwarnings("ignore")
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import partial_dependence
rng = np.random.default_rng(0)
X = pd.DataFrame({"a": rng.normal(size=300), "b": rng.normal(size=300)})
X["c"] = X["a"] + 0.3 * rng.normal(size=300)
y = (X["a"] + X["b"] > 0).astype(int)
m = RandomForestClassifier(n_estimators=50, random_state=0).fit(X, y)
valeurs = np.array([-1.0, 0.0, 1.0])
ref = partial_dependence(m, X, ["b"], method="brute", response_method="predict_proba", custom_values={"b": valeurs})["average"][0]
dp = dependance_partielle(m, X, "b", valeurs)
print(np.allclose(dp, ref), bool(dp[0] < dp[1] < dp[2]))`,
      expected: "True True",
      hint: "Ne filtre pas les lignes où la colonne vaut v : on fixe la colonne à v pour tout le monde (copie = X.copy(); copie[colonne] = v), puis on moyenne les probabilités."
    }
  }
];
