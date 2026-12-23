/* Cours Machine Learning — section Séries temporelles : stationnarité, autocorrélation, décomposition ;
   ARIMA et SARIMA (statsmodels 0.14.4, présent dans Pyodide) contre des références naïves ; variables de retard
   et validation walk-forward avec scikit-learn. Données : météo quotidienne de Seattle (NOAA, domaine public). */
const R = String.raw;

export const SETUP_SERIES = R`<p>Dans le navigateur, statsmodels se charge tout seul (il est fourni par Pyodide, version 0.14.4). Sur ta machine :</p>
~~~ps
pip install statsmodels==0.14.4 scikit-learn pandas matplotlib
python -c "import statsmodels; print(statsmodels.__version__)"
~~~
<p>Les extraits utilisent @@data/meteo-seattle.csv@@ : la météo quotidienne de Seattle de 2012 à 2015 (NOAA, domaine public).</p>`;

const MENSUEL = R`df = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"])
mois = df.set_index("date")["temp_max"].resample("MS").mean()     # moyenne mensuelle, mois indexés au 1er`;

export default [
  {
    id: "mc-29", section: "Séries temporelles", title: "Séries temporelles : stationnarité, autocorrélation, décomposition", xp: 110, setup: SETUP_SERIES,
    theory: R`<p><strong>Intuition.</strong> Dans une série temporelle, l'ordre des lignes est une information : la température d'aujourd'hui ressemble à celle d'hier, et janvier ressemble au janvier précédent. Les méthodes des leçons précédentes supposaient des lignes indépendantes ; ici, cette dépendance est justement ce qu'on exploite, et ce qui piège les validations naïves.</p>
<p><strong>Formalisation.</strong></p>
~~~text
série             y₁, y₂, …, y_T    observée à intervalles réguliers (jour, mois)
décomposition     y_t = tendance_t + saison_t + résidu_t          (additive ; multiplicative : produit)
stationnarité     la loi de y_t ne dépend pas de t : moyenne, variance et autocorrélations constantes
autocorrélation   ρ(k) = Σ_t (y_t − ȳ)(y_{t+k} − ȳ) / Σ_t (y_t − ȳ)²        (ACF, au retard k)
autocorrélation partielle (PACF) : corrélation entre y_t et y_{t−k} une fois retiré l'effet de y_{t−1} … y_{t−k+1}
différenciation   ∇y_t = y_t − y_{t−1}           (retire une tendance)
                  ∇₁₂ y_t = y_t − y_{t−12}       (retire une saison de 12 mois)
test ADF (Dickey-Fuller augmenté) : H₀ = « la série a une racine unitaire » (non stationnaire)
                  p-valeur petite → on rejette H₀ → série compatible avec la stationnarité
~~~
~~~py
import numpy as np
import pandas as pd
from statsmodels.tsa.stattools import adfuller, acf
from statsmodels.tsa.seasonal import seasonal_decompose

${MENSUEL}
print(len(mois), "mois, de", mois.index[0].date(), "à", mois.index[-1].date())
print("ACF retards 0 à 12 :", acf(mois, nlags=12).round(2))
print("ADF sur la série           : p =", round(adfuller(mois)[1], 3))
print("ADF après ∇₁₂ (y_t − y_t−12) : p =", round(adfuller(mois.diff(12).dropna())[1], 3))
saison = seasonal_decompose(mois, model="additive", period=12).seasonal
print("effet saisonnier de janvier à décembre (°C) :", saison.iloc[:12].round(1).tolist())
~~~
<p>L'ACF oscille avec une période de 12 : +0,79 au retard 1, −0,77 au retard 6 (l'hiver contre l'été), +0,72 au retard 12. La série brute n'est pas stationnaire (p ≈ 0,66 : on ne rejette pas la racine unitaire), la différence saisonnière l'est (p ≈ 0). La décomposition chiffre la saison : environ −8 °C en janvier et +10 °C en août autour de la tendance.</p>
<p><strong>Lire l'ACF et la PACF</strong> (sur une série rendue stationnaire) :</p>
<table><tr><th>Forme</th><th>ACF</th><th>PACF</th></tr>
<tr><td>AR(p) : y_t dépend de ses p valeurs passées</td><td>décroît progressivement</td><td>coupée après le retard p</td></tr>
<tr><td>MA(q) : y_t dépend des q derniers chocs</td><td>coupée après le retard q</td><td>décroît progressivement</td></tr>
<tr><td>saison de période m</td><td>pics aux retards m, 2m…</td><td>pics aux retards m…</td></tr></table>
<p>Sur une machine avec matplotlib, @@from statsmodels.graphics.tsaplots import plot_acf, plot_pacf@@ trace les deux avec leurs bandes de confiance.</p>
<p><strong>Pièges.</strong> Appliquer l'ADF à une série saisonnière et conclure trop vite (la saison est une non-stationnarité que l'ADF ne voit pas toujours) ; différencier trop (une série sur-différenciée a une ACF de −0,5 au retard 1) ; oublier qu'un test ne prouve pas la stationnarité, il ne fait que ne pas la rejeter ; 48 mois ne contiennent que 4 saisons : toute estimation saisonnière y est fragile.</p>`,
    quiz: [
      { q: "L'ACF d'une série mensuelle présente des pics aux retards 12, 24 et 36. Que suggère-t-elle ?", options: ["Une tendance linéaire", "Une saisonnalité annuelle, à retirer par une différence saisonnière ou à modéliser", "Du bruit blanc", "Une erreur de données"], answer: 1, explain: "Des pics réguliers aux multiples de 12 indiquent que y_t ressemble à y_{t−12}, y_{t−24}… : une saison de 12 mois." },
      { q: "Le test ADF donne p = 0,40. Que conclure ?", options: ["La série est stationnaire", "On ne peut pas rejeter la racine unitaire : il faut sans doute différencier", "La série est un bruit blanc", "Le test est invalide"], answer: 1, explain: "H₀ est la non-stationnarité (racine unitaire). Une p-valeur élevée ne permet pas de la rejeter." },
      { q: "Après différenciation, la PACF est coupée nettement après le retard 2 et l'ACF décroît lentement. Quel modèle essayer ?", options: ["MA(2)", "AR(2)", "MA(12)", "Aucun"], answer: 1, explain: "Une PACF coupée au retard p et une ACF qui décroît sont la signature d'un AR(p)." }
    ],
    challenge: {
      prompt: R`<p>Écris @@autocorrelation(x, k)@@ par la définition : Σ_t (x_t − x̄)(x_{t+k} − x̄) / Σ_t (x_t − x̄)², la moyenne étant celle de toute la série. Puis @@difference(x, retard)@@ qui renvoie le tableau x_t − x_{t−retard} (de longueur n − retard). Les tests comparent à @@statsmodels.tsa.stattools.acf@@ et à pandas.</p>`,
      starter: "import numpy as np\n\ndef autocorrelation(x, k):\n    x = np.asarray(x, dtype=float)\n    return np.corrcoef(x[:-k], x[k:])[0, 1]\n\ndef difference(x, retard):\n    x = np.asarray(x, dtype=float)\n    return x[1:] - x[:-1]\n",
      solution: R`import numpy as np

def autocorrelation(x, k):
    x = np.asarray(x, dtype=float)
    c = x - x.mean()
    return np.sum(c[:len(x) - k] * c[k:]) / np.sum(c ** 2)

def difference(x, retard):
    x = np.asarray(x, dtype=float)
    return x[retard:] - x[:-retard]`,
      tests: R`import warnings
warnings.filterwarnings("ignore")
import numpy as np
import pandas as pd
from statsmodels.tsa.stattools import acf
df = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"])
mois = df.set_index("date")["temp_max"].resample("MS").mean()
ref = acf(mois, nlags=12)
print(all(np.isclose(autocorrelation(mois, k), ref[k]) for k in (1, 6, 12)))
print(np.allclose(difference(mois, 12), mois.diff(12).dropna().values), len(difference(mois, 12)))
print(round(autocorrelation([1, 2, 3, 4], 1), 3), difference([1, 4, 9, 16], 1))`,
      expected: "True\nTrue 36\n0.25 [3. 5. 7.]",
      hint: "Centre une fois avec la moyenne globale : c = x − x.mean(). Le numérateur multiplie c[:n−k] et c[k:] ; le dénominateur est Σ c² sur toute la série (ce n'est pas np.corrcoef, qui recentre chaque morceau)."
    }
  },
  {
    id: "mc-30", section: "Séries temporelles", title: "ARIMA et SARIMA contre les références naïves", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Un modèle ARIMA décrit une série par sa propre mémoire : ses valeurs passées (partie AR), ses erreurs passées (partie MA), après l'avoir rendue stationnaire par différenciation (le I, « intégré »). SARIMA ajoute la même structure à l'échelle de la saison. Avant tout modèle, on mesure des <strong>prévisions naïves</strong> : elles sont souvent difficiles à battre.</p>
<p><strong>Formalisation.</strong></p>
~~~text
ARIMA(p, d, q)          on différencie d fois, puis
                        y′_t = c + φ₁ y′_{t−1} + … + φ_p y′_{t−p} + ε_t + θ₁ ε_{t−1} + … + θ_q ε_{t−q}
SARIMA(p,d,q)(P,D,Q,m)  ajoute D différences saisonnières (y_t − y_{t−m}) et des termes AR/MA aux retards m, 2m…
estimation              maximum de vraisemblance ; choix des ordres par AIC = 2k − 2 ln L (plus petit = mieux)
références naïves       persistance : ŷ_{T+h} = y_T
                        naïve saisonnière : ŷ_{T+h} = y_{T+h−m}  (la valeur de la même saison, l'an passé)
                        remarque : SARIMA(0,0,0)(0,1,0,m) EST la naïve saisonnière
~~~
<p>On entraîne sur 2012 à 2014 (36 mois) et on prévoit les 12 mois de 2015, puis on compare l'erreur absolue moyenne.</p>
~~~py
import numpy as np
import pandas as pd
import warnings
from statsmodels.tsa.arima.model import ARIMA

warnings.filterwarnings("ignore")                       # statsmodels prévient parfois sur la convergence
${MENSUEL}
train, test = mois[:36], mois[36:]
mae = lambda prevision: np.abs(test.values - np.asarray(prevision)).mean()

print(f"persistance (dernier mois)       MAE {mae(np.repeat(train.iloc[-1], 12)):.2f} °C")
print(f"naïve saisonnière (an passé)     MAE {mae(train.iloc[-12:].values):.2f} °C")
print(f"moyenne de chaque mois           MAE {mae(train.groupby(train.index.month).mean().values):.2f} °C")
for ordre, saison in [((0, 0, 0), (0, 1, 0, 12)), ((1, 0, 0), (0, 1, 1, 12)), ((1, 0, 0), (1, 1, 0, 12)), ((2, 0, 0), (0, 1, 1, 12))]:
    m = ARIMA(train, order=ordre, seasonal_order=saison).fit()
    print(f"SARIMA{ordre}{saison}  AIC {m.aic:6.1f}  MAE {mae(m.forecast(12)):.2f} °C")
~~~
<p>Résultat honnête : la persistance est catastrophique (7,6 °C), mais la naïve saisonnière (1,58 °C) n'est pas battue de façon nette. Un SARIMA fait un peu mieux (1,53), un autre un peu moins bien (1,70), et l'AIC préfère… la marche aléatoire saisonnière, c'est-à-dire la naïve saisonnière. Avec trois années d'entraînement, il n'y a pas assez d'information pour estimer davantage. C'est une conclusion utile, pas un échec.</p>
<p><strong>Intervalles de prévision.</strong> Un modèle statistique donne aussi l'incertitude :</p>
~~~py
import numpy as np
import pandas as pd
import warnings
from statsmodels.tsa.arima.model import ARIMA

warnings.filterwarnings("ignore")
${MENSUEL}
train, test = mois[:36], mois[36:]
prevision = ARIMA(train, order=(1, 0, 0), seasonal_order=(0, 1, 1, 12)).fit().get_forecast(12)
bornes = prevision.conf_int(alpha=0.05)
dedans = (test.values >= bornes.iloc[:, 0].values) & (test.values <= bornes.iloc[:, 1].values)
print(bornes.iloc[:3].round(1))
print(f"mois de 2015 dans l'intervalle à 95 % : {dedans.sum()} sur 12")
~~~
<p>10 mois sur 12 tombent dans l'intervalle annoncé à 95 % : un peu moins que prévu, ce qui rappelle que l'intervalle suppose le modèle juste (et dans ces données, 2015 est en moyenne 1,3 °C plus chaude que 2012 à 2014 : 7 mois sur 12 dépassent le maximum des trois années précédentes).</p>
<p><strong>Comparaison.</strong></p>
<table><tr><th>Approche</th><th>Forces</th><th>Limites</th></tr>
<tr><td>naïves (persistance, saisonnière)</td><td>gratuites, robustes ; la référence obligatoire</td><td>ne s'adaptent à rien</td></tr>
<tr><td>lissage exponentiel (@@ExponentialSmoothing@@, Holt-Winters)</td><td>simple, tendance et saison</td><td>une seule série, peu de variables explicatives</td></tr>
<tr><td>ARIMA / SARIMA (@@statsmodels.tsa.arima.model.ARIMA@@)</td><td>intervalles de prévision ; interprétable ; variables exogènes (@@exog=@@)</td><td>une série à la fois ; ordres à choisir ; suppose une structure linéaire</td></tr>
<tr><td>ML sur variables de retard (leçon suivante)</td><td>beaucoup de séries et de variables ; non-linéarités</td><td>pas d'intervalle natif ; validation délicate</td></tr></table>
<p><strong>Pièges.</strong> Ne pas comparer à la naïve saisonnière ; choisir les ordres en regardant le test ; une série sans fréquence régulière (dates manquantes) : statsmodels prévient et l'indexation des prévisions devient fausse, d'où le @@resample("MS")@@ ; évaluer sur un seul horizon de 12 mois quand on dispose de peu de données (la leçon suivante fait glisser l'origine de prévision).</p>`,
    quiz: [
      { q: "Pourquoi SARIMA(0,0,0)(0,1,0,12) donne-t-il exactement la prévision naïve saisonnière ?", options: ["C'est un hasard", "Il modélise y_t − y_{t−12} comme un bruit de moyenne nulle : la meilleure prévision est y_{t−12}", "Il n'a pas de paramètres, donc il prédit zéro", "Il prédit la moyenne"], answer: 1, explain: "Une seule différence saisonnière et aucun terme AR ou MA : la prévision de y_{T+h} est la valeur de la même saison l'année précédente." },
      { q: "Deux modèles : AIC 104,0 et 105,3. Lequel l'AIC préfère-t-il, et pourquoi ?", options: ["105,3, plus grand", "104,0 : l'AIC pénalise le nombre de paramètres, et le modèle plus riche n'améliore pas assez la vraisemblance", "Aucun, l'écart est nul", "On ne compare pas des AIC"], answer: 1, explain: "AIC = 2k − 2 ln L : plus petit est mieux. Un écart de 1 à 2 points reste faible ; la validation sur des données futures tranche." },
      { q: "Un modèle de prévision bat la persistance de 80 %. Est-ce suffisant pour le déployer ?", options: ["Oui", "Pas forcément : il faut aussi le comparer à la naïve saisonnière, souvent bien plus forte sur des données saisonnières", "Non, jamais", "Seulement si l'AIC est négatif"], answer: 1, explain: "Ici la persistance fait 7,6 °C d'erreur et la naïve saisonnière 1,6 °C : battre la première ne prouve rien." }
    ],
    challenge: {
      prompt: R`<p>Écris @@naive_saisonniere(train, h, m)@@ : la prévision des h prochaines valeurs en répétant les m dernières valeurs de @@train@@ (si h > m, on recommence au début de ces m valeurs). Renvoie un tableau NumPy. Les tests vérifient qu'elle coïncide avec la prévision de @@ARIMA(train, order=(0, 0, 0), seasonal_order=(0, 1, 0, 12))@@.</p>`,
      starter: "import numpy as np\n\ndef naive_saisonniere(train, h, m):\n    return np.repeat(np.asarray(train)[-1], h)\n",
      solution: R`import numpy as np

def naive_saisonniere(train, h, m):
    derniers = np.asarray(train, dtype=float)[-m:]
    return np.array([derniers[i % m] for i in range(h)])`,
      tests: R`import numpy as np
import pandas as pd
import warnings
from statsmodels.tsa.arima.model import ARIMA
warnings.filterwarnings("ignore")
df = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"])
mois = df.set_index("date")["temp_max"].resample("MS").mean()
train = mois[:36]
ref = ARIMA(train, order=(0, 0, 0), seasonal_order=(0, 1, 0, 12)).fit().forecast(18).values
print(np.allclose(naive_saisonniere(train, 18, 12), ref))
print(naive_saisonniere([1, 2, 3, 4, 5, 6], 5, 3))`,
      expected: "True\n[4. 5. 6. 4. 5.]",
      hint: "Garde derniers = train[-m:] et prends derniers[i % m] pour i de 0 à h − 1."
    }
  },
  {
    id: "mc-31", section: "Séries temporelles", title: "ML sur séries : variables de retard et validation walk-forward", xp: 120,
    theory: R`<p><strong>Intuition.</strong> On peut ramener une prévision à une régression ordinaire : chaque jour devient une ligne, ses variables sont des valeurs <em>passées</em> (la veille, il y a 7 jours, une moyenne des derniers jours) et des variables de calendrier. Tout l'outillage de scikit-learn devient disponible. Le prix : deux occasions de tricher sans le voir, dans la construction des variables et dans la validation.</p>
<p><strong>Formalisation.</strong></p>
~~~text
variables de retard (lags)   x_t = (y_{t−1}, y_{t−2}, y_{t−7}, moyenne(y_{t−7} … y_{t−1}), sin(2π·jour/365,25), cos(…))
cible                         y_t     (prévision à un pas ; à h pas : cible y_{t+h−1}, ou prévision récursive)
règle d'or                    toute variable de la ligne t ne doit utiliser que des valeurs connues avant t
validation walk-forward       entraîner sur [début, T], tester sur ]T, T + h], avancer T, recommencer
                              (TimeSeriesSplit de scikit-learn, ici avec un test de 180 jours)
~~~
~~~py
import numpy as np
import pandas as pd
from sklearn.model_selection import TimeSeriesSplit, KFold, cross_val_score
from sklearn.linear_model import Ridge
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error

t = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"]).set_index("date")["temp_max"]
jour = 2 * np.pi * t.index.dayofyear / 365.25
X = pd.DataFrame({
    "veille": t.shift(1), "avant_veille": t.shift(2), "il_y_a_7j": t.shift(7),
    "moy_7j": t.shift(1).rolling(7).mean(),              # shift(1) AVANT rolling : la moyenne s'arrête à la veille
    "sin_jour": np.sin(jour), "cos_jour": np.cos(jour),
}, index=t.index)
donnees = X.assign(cible=t).dropna()
X, y = donnees.drop(columns="cible"), donnees["cible"]

tss = TimeSeriesSplit(n_splits=5, test_size=180)
persistance = np.mean([mean_absolute_error(y.iloc[te], X["veille"].iloc[te]) for _, te in tss.split(X)])
print(f"persistance (la veille)   MAE {persistance:.2f} °C")
for nom, m in [("Ridge", Ridge(1.0)), ("HistGradientBoosting", HistGradientBoostingRegressor(max_iter=200, learning_rate=0.05, random_state=0))]:
    s = -cross_val_score(m, X, y, cv=tss, scoring="neg_mean_absolute_error")
    print(f"{nom:24s}  MAE par pli {s.round(2)}  moyenne {s.mean():.2f} °C")
hgb = HistGradientBoostingRegressor(max_iter=200, learning_rate=0.05, random_state=0)
kf = -cross_val_score(hgb, X, y, cv=KFold(5, shuffle=True, random_state=0), scoring="neg_mean_absolute_error").mean()
print(f"HistGradientBoosting évalué avec un KFold mélangé : {kf:.2f} °C   (optimiste)")
~~~
<p>La régression Ridge bat la persistance d'environ 0,1 °C ; le boosting fait moins bien qu'elle, et même moins bien que la persistance, en walk-forward. Évalué avec un KFold mélangé, le même boosting paraît meilleur (2,22 contre 2,38) : il a pu s'entraîner sur des jours postérieurs aux jours de test. Seule la validation walk-forward simule l'usage réel.</p>
<p><strong>La fuite par une variable.</strong> Oublier le @@shift(1)@@ dans une moyenne glissante y fait entrer la valeur du jour :</p>
~~~py
import numpy as np
import pandas as pd
from sklearn.model_selection import TimeSeriesSplit, cross_val_score
from sklearn.linear_model import Ridge

t = pd.read_csv("data/meteo-seattle.csv", parse_dates=["date"]).set_index("date")["temp_max"]
for nom, moyenne in [("décalée (correcte)", t.shift(1).rolling(3).mean()), ("non décalée (fuite)", t.rolling(3).mean())]:
    X = pd.DataFrame({"veille": t.shift(1), "avant_veille": t.shift(2), "moy_3j": moyenne})
    d = X.assign(cible=t).dropna()
    mae = -cross_val_score(Ridge(1e-6), d.drop(columns="cible"), d["cible"], cv=TimeSeriesSplit(5, test_size=180),
                           scoring="neg_mean_absolute_error").mean()
    print(f"moyenne sur 3 jours {nom:20s} MAE {mae:.3f} °C")
~~~
<p>Avec la fuite, l'erreur tombe à presque zéro : y_t = 3 · moyenne − veille − avant-veille, une identité que la régression trouve tout de suite. Une performance trop belle sur une série temporelle est presque toujours une fuite.</p>
<p><strong>Pièges.</strong> Calculer une moyenne, un écart-type ou une normalisation sur toute la série avant de découper ; utiliser des variables que l'on ne connaîtra pas au moment de prévoir (la météo réelle du lendemain pour prévoir des ventes : en production, on n'aura qu'une prévision météo) ; évaluer à un pas un modèle qui servira à 30 jours ; ignorer la persistance comme référence.</p>`,
    quiz: [
      { q: "La variable « moyenne des 7 derniers jours » est calculée avec t.rolling(7).mean(), sans décalage. Quel problème ?", options: ["Aucun", "La moyenne de la ligne t contient y_t, la cible : c'est une fuite", "Elle est trop lisse", "rolling ne marche pas sur des dates"], answer: 1, explain: "Une fenêtre glissante non décalée se termine au jour t. Il faut t.shift(1).rolling(7).mean() pour ne garder que le passé." },
      { q: "Pourquoi TimeSeriesSplit et non KFold(shuffle=True) pour évaluer une prévision ?", options: ["KFold est plus lent", "TimeSeriesSplit teste toujours sur des dates postérieures à l'entraînement, comme en production", "TimeSeriesSplit utilise plus de données", "KFold ne gère pas la régression"], answer: 1, explain: "Mélanger permet d'entraîner sur le futur des jours de test : le score est optimiste (ici 2,22 °C au lieu de 2,38)." },
      { q: "Un modèle de prévision de la demande à J+7 est évalué avec la demande réelle de la veille comme variable. Qu'est-ce qui ne va pas ?", options: ["Rien", "À J+7, la demande de J+6 ne sera pas connue : il faut des retards d'au moins 7 jours, ou une prévision récursive", "Il faut plus de retards", "Il faut normaliser la demande"], answer: 1, explain: "Les variables doivent être celles dont on disposera au moment de la prévision, à l'horizon voulu." }
    ],
    challenge: {
      prompt: R`<p>Écris @@variables_retard(serie, retards, fenetre)@@ : à partir d'une @@pd.Series@@, renvoie un @@DataFrame@@ de même index avec une colonne @@retard_k@@ pour chaque k de @@retards@@ (la valeur k pas avant) et une colonne @@moyenne@@, moyenne des @@fenetre@@ valeurs <em>précédentes</em> (sans la valeur courante). Les tests vérifient les valeurs et qu'aucune variable de la ligne t ne change si on modifie y_t.</p>`,
      starter: "import pandas as pd\n\ndef variables_retard(serie, retards, fenetre):\n    X = pd.DataFrame(index=serie.index)\n    for k in retards:\n        X[f\"retard_{k}\"] = serie.shift(k)\n    X[\"moyenne\"] = serie.rolling(fenetre).mean()\n    return X\n",
      solution: R`import pandas as pd

def variables_retard(serie, retards, fenetre):
    X = pd.DataFrame(index=serie.index)
    for k in retards:
        X[f"retard_{k}"] = serie.shift(k)
    X["moyenne"] = serie.shift(1).rolling(fenetre).mean()
    return X`,
      tests: R`import numpy as np
import pandas as pd
s = pd.Series([10.0, 12.0, 11.0, 15.0, 14.0, 16.0])
X = variables_retard(s, [1, 2], 3)
print(X.columns.tolist(), X.iloc[4].tolist())
modifiee = s.copy(); modifiee.iloc[4] = 1000.0
print(X.iloc[4].equals(variables_retard(modifiee, [1, 2], 3).iloc[4]), int(X.isna().sum().sum()))`,
      expected: "['retard_1', 'retard_2', 'moyenne'] [15.0, 11.0, 12.666666666666666]\nTrue 6",
      hint: "Décale avant la fenêtre : serie.shift(1).rolling(fenetre).mean() ne voit que les valeurs strictement passées."
    }
  }
];
