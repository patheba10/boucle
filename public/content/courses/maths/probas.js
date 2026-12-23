/* Cours Maths pour le ML — probabilités et statistique : variables aléatoires et lois, Bayes, maximum de
   vraisemblance. Les simulations utilisent np.random.default_rng avec une graine fixe ; les sorties sont arrondies. */
const R = String.raw;

export default [
  {
    id: "ma-06", section: "Probabilités et statistique", title: "Variables aléatoires, espérance, variance et lois usuelles", xp: 90,
    theory: R`<p><strong>Intuition.</strong> Un modèle de ML ne prédit pas des certitudes : il estime des probabilités, et ses erreurs ont une moyenne et une dispersion. La <strong>variable aléatoire</strong> décrit une quantité incertaine (le nombre de clics demain, la durée d'un appel) ; sa <strong>loi</strong> dit quelles valeurs sont probables.</p>
<p><strong>Formalisation.</strong></p>
~~~text
discrète    P(X = x) (fonction de masse, pmf)        continue    densité f(x) (pdf), P(a ≤ X ≤ b) = aire sous f
espérance   E[X] = Σ x · P(X = x)    ou   ∫ x f(x) dx            la moyenne « à long terme »
variance    Var(X) = E[(X − E[X])²] = E[X²] − E[X]²              écart-type σ = √Var(X)
linéarité   E[aX + bY] = a E[X] + b E[Y]       toujours
            Var(aX + b) = a² Var(X)            Var(X + Y) = Var(X) + Var(Y) seulement si X et Y sont indépendantes
~~~
<table><tr><th>Loi</th><th>Valeurs</th><th>E[X]</th><th>Var(X)</th><th>Exemple</th></tr>
<tr><td>Bernoulli(p)</td><td>0 ou 1</td><td>p</td><td>p(1 − p)</td><td>un clic, un défaut de paiement</td></tr>
<tr><td>Binomiale(n, p)</td><td>0 … n</td><td>np</td><td>np(1 − p)</td><td>nombre de défauts parmi n prêts</td></tr>
<tr><td>Poisson(λ)</td><td>0, 1, 2, …</td><td>λ</td><td>λ</td><td>appels reçus par heure</td></tr>
<tr><td>Uniforme(a, b)</td><td>[a, b]</td><td>(a + b) / 2</td><td>(b − a)² / 12</td><td>tirage d'une initialisation</td></tr>
<tr><td>Exponentielle(λ)</td><td>x ≥ 0</td><td>1 / λ</td><td>1 / λ²</td><td>temps entre deux appels</td></tr>
<tr><td>Normale(μ, σ²)</td><td>ℝ</td><td>μ</td><td>σ²</td><td>erreurs de mesure, sommes de nombreux effets</td></tr></table>
~~~py
import numpy as np
from scipy import stats

de = np.arange(1, 7)
p = np.full(6, 1 / 6)
E = (de * p).sum()
print(round(E, 3), round(((de - E) ** 2 * p).sum(), 3))           # 3.5 et 2.917

rng = np.random.default_rng(0)
lancers = rng.integers(1, 7, size=100_000)
print(round(lancers.mean(), 2), round(lancers.var(), 2))           # loi des grands nombres : la moyenne s'approche de 3,5

defauts = stats.binom(n=200, p=0.03)                               # 200 prêts, 3 % de défaut chacun
print(round(defauts.mean(), 1), round(defauts.pmf(6), 4), round(1 - defauts.cdf(10), 4))
appels = stats.poisson(mu=4)                                       # 4 appels par heure en moyenne
print(round(appels.pmf(0), 4), appels.ppf(0.95))                   # aucun appel ; capacité pour 95 % des heures
taille = stats.norm(loc=170, scale=8)
print(round(taille.cdf(186) - taille.cdf(154), 4))                 # à ± 2 σ : environ 95 %

# Théorème central limite : la moyenne de 50 lancers suit presque une loi normale
moyennes = rng.integers(1, 7, size=(20_000, 50)).mean(axis=1)
print(round(moyennes.std(), 3), round(np.sqrt(35 / 12 / 50), 3))  # σ / √n
~~~
<p>Le <strong>théorème central limite</strong> explique pourquoi la loi normale est partout : une moyenne de nombreuses variables indépendantes suit approximativement une loi normale, d'écart-type @@σ / √n@@, quelle que soit la loi de départ. C'est la base des intervalles de confiance et des tests A/B.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>@@np.var(x)@@ divise par @@n@@ (variance de la population, @@ddof=0@@) ; @@pandas.Series.var()@@ divise par @@n − 1@@ (estimateur sans biais, @@ddof=1@@). Les deux ne donnent pas le même chiffre sur un petit échantillon.</li>
<li>Une densité n'est pas une probabilité : @@pdf(x)@@ peut dépasser 1 ; seule l'aire sous la courbe est une probabilité, et @@P(X = x) = 0@@ pour une loi continue.</li>
<li>Additionner des variances de variables corrélées (deux prêts du même secteur) sous-estime le risque : il faut ajouter @@2 Cov(X, Y)@@.</li>
<li>La moyenne est sensible aux valeurs extrêmes ; sur des revenus ou des latences, regarde aussi la médiane et les quantiles (p95, p99).</li></ul>`,
    quiz: [
      { q: "X compte les défauts parmi 100 prêts indépendants, chacun avec une probabilité de 0,02. E[X] et Var(X) ?", options: ["2 et 2", "2 et 1,96", "0,02 et 0,0196", "100 et 2"], answer: 1, explain: "Binomiale(100, 0,02) : E = np = 2, Var = np(1 − p) = 1,96." },
      { q: "Var(3X + 5) vaut…", options: ["3 Var(X) + 5", "9 Var(X)", "9 Var(X) + 5", "3 Var(X)"], answer: 1, explain: "Ajouter une constante ne change pas la dispersion ; multiplier par a multiplie la variance par a²." },
      { q: "np.var et pandas .var() donnent des chiffres différents sur 10 valeurs. Pourquoi ?", options: ["Un bogue de pandas", "np.var divise par n (ddof=0), pandas par n − 1 (ddof=1)", "pandas ignore la première valeur", "Arrondis"], answer: 1, explain: "Précise toujours ddof. Pour estimer la variance d'une population à partir d'un échantillon, on divise par n − 1." }
    ],
    challenge: {
      prompt: R`<p>Écris @@moments(valeurs, probas)@@ pour une variable aléatoire discrète : renvoie le tuple @@(esperance, variance)@@, chacun arrondi à 4 décimales. Lève une @@ValueError@@ si une probabilité est négative, si les deux listes n'ont pas la même longueur, ou si les probabilités ne somment pas à 1 (à @@1e-9@@ près, avec @@np.isclose@@).</p>`,
      starter: R`import numpy as np

def moments(valeurs, probas):
    v = np.asarray(valeurs, dtype=float)
    return round(float(v.mean()), 4), round(float(v.var()), 4)
`,
      solution: R`import numpy as np

def moments(valeurs, probas):
    v = np.asarray(valeurs, dtype=float)
    p = np.asarray(probas, dtype=float)
    if v.shape != p.shape:
        raise ValueError("longueurs différentes")
    if (p < 0).any() or not np.isclose(p.sum(), 1.0, atol=1e-9):
        raise ValueError("loi de probabilité invalide")
    e = float((v * p).sum())
    var = float(((v - e) ** 2 * p).sum())
    return round(e, 4), round(var, 4)
`,
      tests: R`print(moments([1, 2, 3, 4, 5, 6], [1 / 6] * 6))
print(moments([0, 10, 1000], [0.89, 0.1, 0.01]))
for v, p in [([1, 2], [0.5, 0.6]), ([1, 2], [1.2, -0.2]), ([1, 2, 3], [0.5, 0.5])]:
    try:
        moments(v, p)
    except ValueError:
        print("refusé")`,
      expected: "(3.5, 2.9167)\n(11.0, 9889.0)\nrefusé\nrefusé\nrefusé",
      hint: "E = Σ v·p, puis Var = Σ (v − E)²·p. Vérifie d'abord v.shape == p.shape, (p < 0).any() et np.isclose(p.sum(), 1.0, atol=1e-9)."
    }
  },
  {
    id: "ma-07", section: "Probabilités et statistique", title: "Probabilités conditionnelles et théorème de Bayes", xp: 90,
    theory: R`<p><strong>Intuition.</strong> Un test de dépistage est fiable à 99 %, et il est positif : quelle est la probabilité d'être malade ? La plupart des gens répondent 99 %. Si la maladie est rare, la vraie réponse peut être inférieure à 20 %. Le <strong>théorème de Bayes</strong> corrige ce réflexe : il combine ce qu'on savait avant (la fréquence de la maladie) avec ce qu'on observe (le test).</p>
<p><strong>Formalisation.</strong></p>
~~~text
probabilité conditionnelle   P(A | B) = P(A et B) / P(B)
indépendance                 P(A et B) = P(A) P(B)      ⇔   P(A | B) = P(A)
probabilités totales         P(B) = Σᵢ P(B | Hᵢ) P(Hᵢ)     (les Hᵢ couvrent tous les cas, sans chevauchement)
Bayes                        P(H | D) = P(D | H) · P(H) / P(D)
                             a posteriori ∝ vraisemblance × a priori
~~~
~~~py
prevalence = 0.01          # P(malade) : l'a priori
sensibilite = 0.99         # P(positif | malade)
specificite = 0.95         # P(négatif | sain)

p_positif = sensibilite * prevalence + (1 - specificite) * (1 - prevalence)   # probabilités totales
p_malade_si_positif = sensibilite * prevalence / p_positif
print(round(p_positif, 4), round(p_malade_si_positif, 4))                      # 0,0594 et 0,1667

# Sur 10 000 personnes : 100 malades (99 détectés) et 9 900 sains (495 faux positifs)
print(99 / (99 + 495))

# Un second test positif, indépendant : l'a posteriori devient le nouvel a priori
p2 = sensibilite * p_malade_si_positif / (sensibilite * p_malade_si_positif + (1 - specificite) * (1 - p_malade_si_positif))
print(round(p2, 4))
~~~
<p>Les faux positifs des 9 900 personnes saines sont plus nombreux que les vrais positifs. C'est l'<strong>oubli du taux de base</strong> (base rate fallacy), le même qui rend un détecteur de fraude « précis à 99 % » inutilisable quand une transaction sur 10 000 est frauduleuse : il faut regarder sa précision (module 1).</p>
<p><strong>En ML.</strong> Le classifieur <strong>Naive Bayes</strong> applique directement cette formule, en supposant les variables indépendantes sachant la classe : @@P(spam | mots) ∝ P(spam) · Π P(mot | spam)@@. Une régression logistique estime @@P(classe | x)@@, une probabilité a posteriori. Et la régularisation s'interprète comme un a priori sur les poids (leçon suivante).</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Confondre @@P(positif | malade)@@ (la sensibilité) et @@P(malade | positif)@@ : c'est le « sophisme du procureur ».</li>
<li>Multiplier des probabilités de variables dépendantes comme si elles étaient indépendantes : la naïveté de Naive Bayes marche souvent pour classer, mais ses probabilités sont mal calibrées.</li>
<li>Une vraisemblance nulle (un mot jamais vu dans les spams) annule tout le produit : on ajoute 1 à chaque comptage (lissage de Laplace).</li></ul>`,
    quiz: [
      { q: "Prévalence 1 %, sensibilité 99 %, spécificité 95 %. Le test est positif. P(malade) ≈ ?", options: ["99 %", "95 %", "17 %", "1 %"], answer: 2, explain: "0,99 × 0,01 / (0,99 × 0,01 + 0,05 × 0,99) ≈ 0,167 : les faux positifs parmi les nombreux sains dominent." },
      { q: "A et B sont indépendants, P(A) = 0,3 et P(B) = 0,5. P(A | B) ?", options: ["0,15", "0,3", "0,5", "0,6"], answer: 1, explain: "Indépendance : savoir B ne change rien, P(A | B) = P(A)." },
      { q: "Dans Naive Bayes, un mot n'apparaît dans aucun spam d'entraînement. Que se passe-t-il sans lissage ?", options: ["Rien", "Sa vraisemblance vaut 0 et annule P(spam | message) pour tout message qui le contient", "Le mot est ignoré", "Le modèle plante"], answer: 1, explain: "Le lissage de Laplace (ajouter 1 aux comptages) évite qu'un seul mot inconnu décide de tout." }
    ],
    challenge: {
      prompt: R`<p>Trois pièces sont dans un sac : une équilibrée, une truquée qui donne pile 80 % du temps, une à deux piles. On en tire une au hasard. Écris @@posterieur(a_priori, vraisemblances)@@ qui renvoie la liste des probabilités a posteriori (somme 1, arrondies à 4 décimales), puis @@apres_lancers(a_priori, p_pile, lancers)@@ qui met à jour la croyance lancer après lancer (@@lancers@@ est une chaîne de @@"P"@@ et @@"F"@@, @@p_pile[i]@@ la probabilité de pile de la pièce @@i@@) et renvoie le dernier a posteriori arrondi.</p>`,
      starter: R`def posterieur(a_priori, vraisemblances):
    return [round(v, 4) for v in vraisemblances]

def apres_lancers(a_priori, p_pile, lancers):
    return a_priori
`,
      solution: R`def posterieur(a_priori, vraisemblances):
    produits = [p * v for p, v in zip(a_priori, vraisemblances)]
    total = sum(produits)
    return [round(x / total, 4) for x in produits]

def apres_lancers(a_priori, p_pile, lancers):
    croyance = list(a_priori)
    for l in lancers:
        vraisemblances = [p if l == "P" else 1 - p for p in p_pile]
        produits = [c * v for c, v in zip(croyance, vraisemblances)]
        total = sum(produits)
        croyance = [x / total for x in produits]
    return [round(c, 4) for c in croyance]
`,
      tests: R`prior = [1 / 3, 1 / 3, 1 / 3]
print(posterieur(prior, [0.5, 0.8, 1.0]))
print(apres_lancers(prior, [0.5, 0.8, 1.0], "PPP"))
print(apres_lancers(prior, [0.5, 0.8, 1.0], "PPF"))
print(posterieur([0.99, 0.01], [0.05, 0.99]))`,
      expected: "[0.2174, 0.3478, 0.4348]\n[0.0764, 0.3128, 0.6109]\n[0.4941, 0.5059, 0.0]\n[0.8333, 0.1667]",
      hint: "A posteriori = a priori × vraisemblance, divisé par la somme de ces produits. Pour la mise à jour, l'a posteriori d'un lancer devient l'a priori du suivant ; la vraisemblance d'un face vaut 1 − p_pile."
    }
  },
  {
    id: "ma-08", section: "Probabilités et statistique", title: "Le maximum de vraisemblance", xp: 100,
    theory: R`<p><strong>Intuition.</strong> On observe des données, on suppose une loi avec un paramètre inconnu (le taux de défaut @@p@@, la moyenne @@μ@@). Le <strong>maximum de vraisemblance</strong> (maximum likelihood estimation, MLE) choisit le paramètre qui rend les données observées les plus probables. C'est le principe caché derrière presque toutes les fonctions de perte du ML.</p>
<p><strong>Formalisation.</strong> Pour des observations indépendantes @@x₁ … xₙ@@ d'une loi de densité @@f(x | θ)@@ :</p>
~~~text
vraisemblance       L(θ) = Π f(xᵢ | θ)
log-vraisemblance   ℓ(θ) = Σ log f(xᵢ | θ)          même maximum, et des sommes au lieu de produits
estimateur          θ̂ = argmax ℓ(θ) = argmin −ℓ(θ)  (la « negative log-likelihood », NLL)

Bernoulli(p)        p̂ = moyenne des xᵢ                  (la proportion observée)
Normale(μ, σ²)      μ̂ = moyenne,  σ̂² = Σ(xᵢ − μ̂)² / n    (divise par n : estimateur biaisé)
Poisson(λ)          λ̂ = moyenne
Exponentielle(λ)    λ̂ = n / Σ xᵢ = 1 / moyenne

Le lien avec les pertes du ML :
  y = f(x) + bruit normal         →  maximiser ℓ  ⇔  minimiser la MSE
  y ∈ {0, 1}, p = P(y = 1 | x)    →  −ℓ = Σ −[y log p + (1 − y) log(1 − p)] : l'entropie croisée binaire
~~~
~~~py
import numpy as np
from scipy import stats, optimize

defauts = np.array([0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0])   # 4 défauts sur 20 prêts
grille = np.linspace(0.01, 0.99, 99)
logv = [stats.bernoulli(p).logpmf(defauts).sum() for p in grille]
print(round(grille[np.argmax(logv)], 2), defauts.mean())          # le maximum est à la proportion observée

# Le produit des densités s'écrase à zéro : on travaille toujours en log
mesures = np.random.default_rng(1).normal(50, 5, 2000)
print(np.prod(stats.norm(50, 5).pdf(mesures)), round(stats.norm(50, 5).logpdf(mesures).sum(), 1))

# Quand il n'y a pas de formule, on minimise la NLL numériquement
appels = np.array([3, 5, 4, 2, 6, 4, 3, 5, 7, 4])
nll = lambda lam: -stats.poisson(lam).logpmf(appels).sum()
res = optimize.minimize_scalar(nll, bounds=(0.1, 20), method="bounded")
print(round(res.x, 3), appels.mean())

# La MLE de la variance divise par n ; ddof=1 corrige le biais
print(round(mesures.var(), 2), round(mesures.var(ddof=1), 2))
~~~
<p><strong>Pièges courants.</strong></p>
<ul><li>Multiplier des milliers de densités donne @@0.0@@ (dépassement par le bas, underflow) : on additionne toujours des log-probabilités (@@logpdf@@, @@logpmf@@).</li>
<li>Avec peu de données, la MLE colle trop à l'échantillon : 0 défaut sur 5 prêts donne @@p̂ = 0@@, une certitude absurde. Un a priori corrige cela : c'est l'estimation du maximum a posteriori (MAP), et la régularisation L2 d'un modèle linéaire correspond à un a priori normal sur ses poids.</li>
<li>La MLE suppose que le modèle de loi est le bon : des données à queue lourde ajustées par une loi normale donnent des estimations trompeuses.</li>
<li>@@minimize@@ cherche un minimum : il faut lui passer la log-vraisemblance <em>négative</em>, avec des bornes quand le paramètre doit rester positif.</li></ul>
<p><strong>Comparaison.</strong> MLE : seulement les données, simple, sans biais quand n est grand. MAP : données et a priori, plus stable sur peu de données. Bayésien complet : une loi a posteriori entière plutôt qu'une valeur, plus riche, plus coûteux.</p>`,
    quiz: [
      { q: "On observe 7 succès sur 10 essais de Bernoulli. Quelle est la MLE de p ?", options: ["0,5", "0,7", "0,77", "1"], answer: 1, explain: "La MLE d'une Bernoulli est la proportion observée : 7 / 10." },
      { q: "Pourquoi maximiser la log-vraisemblance plutôt que la vraisemblance ?", options: ["Le maximum est différent", "Même maximum (log est croissant), mais une somme stable numériquement au lieu d'un produit qui s'écrase à zéro", "Pour obtenir des valeurs positives", "Par convention seulement"], answer: 1, explain: "Le log transforme les produits en sommes, plus faciles à dériver et sans underflow." },
      { q: "À quelle hypothèse correspond l'entraînement d'une régression avec la MSE ?", options: ["Aucune", "Un bruit normal (gaussien) de variance constante autour de la prédiction", "Un bruit uniforme", "Des sorties binaires"], answer: 1, explain: "Maximiser la vraisemblance d'un bruit normal revient à minimiser la somme des carrés des écarts." }
    ],
    challenge: {
      prompt: R`<p>Les durées entre deux pannes d'un serveur suivent une loi exponentielle de paramètre @@λ@@ (densité @@λ e^(−λx)@@). Écris @@nll_exponentielle(lam, durees)@@ qui renvoie la log-vraisemblance négative, @@mle_exponentielle(durees)@@ qui renvoie la formule exacte de la MLE, et @@mle_numerique(durees)@@ qui retrouve @@λ@@ en minimisant la NLL avec @@scipy.optimize.minimize_scalar@@ (méthode @@"bounded"@@, bornes @@(1e-6, 100)@@). Les trois renvoient des floats.</p>`,
      starter: R`import numpy as np
from scipy import optimize

def nll_exponentielle(lam, durees):
    return float(np.prod(lam * np.exp(-lam * np.asarray(durees))))

def mle_exponentielle(durees):
    return float(np.mean(durees))

def mle_numerique(durees):
    return 1.0
`,
      solution: R`import numpy as np
from scipy import optimize

def nll_exponentielle(lam, durees):
    x = np.asarray(durees, dtype=float)
    return float(-(len(x) * np.log(lam) - lam * x.sum()))

def mle_exponentielle(durees):
    x = np.asarray(durees, dtype=float)
    return float(len(x) / x.sum())

def mle_numerique(durees):
    res = optimize.minimize_scalar(lambda lam: nll_exponentielle(lam, durees), bounds=(1e-6, 100), method="bounded")
    return float(res.x)
`,
      tests: R`d = [12.0, 3.5, 7.0, 20.0, 1.5, 9.0, 4.0, 15.0]
print(round(mle_exponentielle(d), 4), round(nll_exponentielle(0.1, d), 4))
print(abs(mle_numerique(d) - mle_exponentielle(d)) < 1e-4)
print(nll_exponentielle(mle_exponentielle(d), d) < nll_exponentielle(0.2, d))`,
      expected: "0.1111 25.6207\nTrue\nTrue",
      hint: "log L = n log λ − λ Σx, donc NLL = −(n log λ − λ Σx). En dérivant et en annulant : λ̂ = n / Σx. minimize_scalar(fonction, bounds=(1e-6, 100), method=\"bounded\").x donne le minimum."
    }
  }
];
