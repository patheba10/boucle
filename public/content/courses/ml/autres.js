/* Cours Machine Learning — section Autres modèles : Naive Bayes, SVM, arbres de décision. Le k-NN (sk-02) ouvre la
   section. Chaque leçon compare le modèle aux alternatives, sur les mêmes données quand c'est possible. */
const R = String.raw;

export default [
  {
    id: "mc-12", section: "Autres modèles", title: "Naive Bayes", xp: 100,
    theory: R`<p><strong>Intuition.</strong> Naive Bayes applique le théorème de Bayes (ma-07) avec une hypothèse « naïve » : sachant la classe, les variables sont indépendantes. Pour un courriel, on multiplie la probabilité de chaque mot sachant « spam », puis sachant « normal », et on compare. L'hypothèse est presque toujours fausse (« carte » et « crédit » vont ensemble), mais le classement final reste souvent bon, avec très peu de données et un entraînement instantané.</p>
~~~text
P(classe | x₁ … xₚ) ∝ P(classe) · Π P(xⱼ | classe)        on calcule en log : log P(c) + Σ log P(xⱼ | c)
variantes   GaussianNB      variables continues : P(xⱼ | c) normale (moyenne et variance par classe)
            MultinomialNB   comptages (mots d'un texte) : P(mot | c) = (n_mot,c + α) / (n_c + α · |V|)
            BernoulliNB     présence / absence (0/1) de chaque variable
α = 1 : lissage de Laplace (ma-07), qui évite qu'un mot jamais vu annule tout
~~~
~~~py
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.naive_bayes import MultinomialNB, GaussianNB
from sklearn.pipeline import make_pipeline

messages = [
    ("Gagnez un iPhone gratuit, cliquez vite", "spam"), ("Votre colis est bloqué, payez les frais ici", "spam"),
    ("Offre exclusive : crédit gratuit sans justificatif", "spam"), ("Cliquez pour réclamer votre prime gratuite", "spam"),
    ("Félicitations, vous avez gagné un bon d'achat", "spam"), ("Urgent : confirmez votre compte bancaire ici", "spam"),
    ("On se voit demain pour le projet ?", "normal"), ("Le rapport de crédit est prêt, je te l'envoie", "normal"),
    ("Merci pour le café ce matin", "normal"), ("Réunion déplacée à 14 h, salle B", "normal"),
    ("Peux-tu relire mon code avant vendredi ?", "normal"), ("Les résultats du laboratoire sont arrivés", "normal"),
]
textes, classes = zip(*messages)
nb = make_pipeline(CountVectorizer(), MultinomialNB(alpha=1.0)).fit(textes, classes)
tests = ["Cliquez ici pour un crédit gratuit", "Le projet avance, réunion demain", "Votre prime vous attend"]
for t, c, p in zip(tests, nb.predict(tests), nb.predict_proba(tests)):
    print(c, p.round(3), "|", t)

vocab = nb[0].vocabulary_
lp = nb[-1].feature_log_prob_                          # log P(mot | classe), une ligne par classe
for mot in ["gratuit", "cliquez", "projet"]:
    print(mot, round(float(lp[1, vocab[mot]] - lp[0, vocab[mot]]), 2))   # > 0 : plus probable dans un spam
~~~
<p>Avec douze phrases, le modèle classe déjà les trois tests. Le second calcul montre ce qu'il a appris : « gratuit » et « cliquez » sont beaucoup plus probables dans un spam, « projet » dans un message normal.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Lire @@predict_proba@@ comme une vraie probabilité : en multipliant des indices corrélés comme s'ils étaient indépendants, Naive Bayes est trop sûr de lui (probabilités proches de 0 ou 1). On calibre si on a besoin de probabilités (section Évaluation).</li>
<li>Mettre @@alpha=0@@ : un mot absent d'une classe à l'entraînement annule sa probabilité pour tout message qui le contient.</li>
<li>Donner des valeurs négatives (variables standardisées) à @@MultinomialNB@@ : il attend des comptages positifs. Pour des variables continues, @@GaussianNB@@.</li>
<li>Des variables très redondantes (le même mot écrit de deux façons) comptent deux fois : on nettoie et on normalise le texte.</li></ul>
<table><tr><th>Modèle</th><th>Données idéales</th><th>Force</th><th>Faiblesse</th></tr>
<tr><td>Naive Bayes</td><td>texte, beaucoup de variables, peu d'exemples</td><td>entraînement instantané, robuste au manque de données</td><td>probabilités mal calibrées, ignore les interactions</td></tr>
<tr><td>Régression logistique</td><td>le même texte avec plus d'exemples</td><td>apprend les poids sans hypothèse d'indépendance, mieux calibrée</td><td>a besoin de plus de données</td></tr>
<tr><td>LLM ou embeddings (module 3)</td><td>texte où le sens compte (paraphrases)</td><td>comprend les synonymes</td><td>beaucoup plus coûteux</td></tr></table>`,
    quiz: [
      { q: "Quelle hypothèse fait Naive Bayes ?", options: ["Les classes sont équilibrées", "Les variables sont indépendantes sachant la classe", "Les variables suivent une loi normale", "Les données sont linéairement séparables"], answer: 1, explain: "C'est ce qui permet de multiplier les P(xⱼ | classe). GaussianNB ajoute l'hypothèse normale, pas MultinomialNB." },
      { q: "Pourquoi calcule-t-on Naive Bayes en logarithmes ?", options: ["Pour la lisibilité", "Le produit de milliers de petites probabilités s'écrase à zéro ; la somme des logs reste stable", "Pour rendre le modèle linéaire", "Pour éviter le lissage"], answer: 1, explain: "Le même problème de dépassement par le bas que la vraisemblance (ma-08)." },
      { q: "Un filtre Naive Bayes donne P(spam) = 0,9999 à de nombreux messages. Faut-il croire ce chiffre ?", options: ["Oui", "Non : Naive Bayes est trop confiant ; son classement est souvent bon, ses probabilités non", "Oui si alpha = 1", "Non, il faut alpha = 0"], answer: 1, explain: "Des indices corrélés comptés comme indépendants gonflent la confiance. On calibre avant d'utiliser la probabilité." }
    ],
    challenge: {
      prompt: R`<p>Code un Naive Bayes multinomial. @@entrainer_nb(docs, etiquettes, alpha=1.0)@@ reçoit des textes (mots séparés par des espaces, déjà en minuscules) et renvoie un dictionnaire : @@"classes"@@ (triées), @@"vocab"@@ (l'ensemble des mots), @@"log_prior"@@ (@@{classe: log P(classe)}@@) et @@"log_vrais"@@ (@@{classe: {mot: log P(mot | classe)}}@@, avec le lissage de Laplace). @@predire_nb(modele, doc)@@ renvoie la classe la plus probable ; les mots hors vocabulaire sont ignorés.</p>`,
      starter: R`import math
from collections import Counter

def entrainer_nb(docs, etiquettes, alpha=1.0):
    return {"classes": sorted(set(etiquettes)), "vocab": set(), "log_prior": {}, "log_vrais": {}}

def predire_nb(modele, doc):
    return modele["classes"][0]
`,
      solution: R`import math
from collections import Counter

def entrainer_nb(docs, etiquettes, alpha=1.0):
    classes = sorted(set(etiquettes))
    vocab = {m for d in docs for m in d.split()}
    log_prior, log_vrais = {}, {}
    for c in classes:
        docs_c = [d for d, e in zip(docs, etiquettes) if e == c]
        log_prior[c] = math.log(len(docs_c) / len(docs))
        comptes = Counter(m for d in docs_c for m in d.split())
        total = sum(comptes.values())
        log_vrais[c] = {m: math.log((comptes[m] + alpha) / (total + alpha * len(vocab))) for m in vocab}
    return {"classes": classes, "vocab": vocab, "log_prior": log_prior, "log_vrais": log_vrais}

def predire_nb(modele, doc):
    mots = [m for m in doc.split() if m in modele["vocab"]]
    scores = {c: modele["log_prior"][c] + sum(modele["log_vrais"][c][m] for m in mots) for c in modele["classes"]}
    return max(scores, key=scores.get)
`,
      tests: R`docs = ["gratuit cliquez gagnez", "gratuit offre cliquez", "prime gratuit", "projet demain reunion", "rapport projet", "reunion demain"]
etiq = ["spam", "spam", "spam", "normal", "normal", "normal"]
m = entrainer_nb(docs, etiq)
print(m["classes"], len(m["vocab"]), round(m["log_prior"]["spam"], 4))
print(round(m["log_vrais"]["spam"]["gratuit"], 4), round(m["log_vrais"]["normal"]["gratuit"], 4))
print(predire_nb(m, "cliquez gratuit maintenant"), predire_nb(m, "projet reunion"), predire_nb(m, "inconnu"))`,
      expected: "['normal', 'spam'] 9 -0.6931\n-1.4469 -2.7726\nspam normal normal",
      hint: "P(mot | c) = (compte du mot dans c + α) / (total des mots de c + α · taille du vocabulaire). Le score d'une classe est log P(c) + la somme des log P(mot | c) des mots connus."
    }
  },
  {
    id: "mc-13", section: "Autres modèles", title: "SVM : marge, perte charnière et noyaux", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Parmi toutes les droites qui séparent deux classes, la machine à vecteurs de support (SVM, support vector machine) choisit celle qui passe le plus loin des points les plus proches : la <strong>marge maximale</strong>. Seuls ces points proches, les <em>vecteurs de support</em>, définissent la frontière. Avec un <strong>noyau</strong> (kernel), la même idée trace des frontières courbes.</p>
~~~text
classes y ∈ {−1, +1},  score f(x) = w·x + b,  frontière f(x) = 0,  largeur de la marge = 2 / ‖w‖
SVM à marge souple (soft margin) :
   minimiser  ½ ‖w‖²  +  C Σ max(0, 1 − yᵢ f(xᵢ))
              marge large      perte charnière (hinge) : nulle si le point est du bon côté, hors de la marge
C grand : peu d'erreurs tolérées, marge étroite (variance) ; C petit : marge large, plus d'erreurs (biais)
astuce du noyau : remplacer x·x' par K(x, x'), un produit scalaire dans un espace de plus grande dimension
   linéaire  x·x'        polynomial  (γ x·x' + r)^d        RBF (gaussien)  exp(−γ ‖x − x'‖²)
γ grand : chaque point n'influence que son voisinage immédiat (frontière très tourmentée)
~~~
~~~py
import numpy as np
from sklearn.datasets import make_circles
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC, LinearSVC

X, y = make_circles(n_samples=400, noise=0.2, factor=0.4, random_state=0)   # une classe en anneau autour de l'autre
modeles = {
    "logistique": LogisticRegression(),
    "SVM linéaire": LinearSVC(C=1.0),
    "SVM RBF": SVC(kernel="rbf", C=1.0, gamma="scale"),
}
for nom, m in modeles.items():
    print(nom, round(cross_val_score(make_pipeline(StandardScaler(), m), X, y, cv=5).mean(), 3))

svm = make_pipeline(StandardScaler(), SVC(kernel="rbf", C=1.0)).fit(X, y)
print("vecteurs de support :", svm[-1].n_support_.sum(), "sur", len(X))
for gamma in [0.1, 1, 100]:
    m = make_pipeline(StandardScaler(), SVC(kernel="rbf", gamma=gamma))
    print("gamma", gamma, "entraînement", round(m.fit(X, y).score(X, y), 3), "validation", round(cross_val_score(m, X, y, cv=5).mean(), 3))
~~~
<p>Une frontière linéaire ne fait pas mieux que le hasard sur des cercles ; le noyau RBF les sépare à plus de 90 %, et la frontière ne dépend que d'un quart des points. Un γ trop grand apprend l'entraînement par cœur : le score d'entraînement approche 1, la validation baisse.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Oublier de standardiser : le noyau RBF et la marge dépendent directement des distances.</li>
<li>Régler C et γ séparément : ils interagissent ; on les cherche ensemble sur une grille logarithmique (@@GridSearchCV@@, section Évaluation).</li>
<li>@@SVC@@ sur 200 000 lignes : l'entraînement coûte entre O(n²) et O(n³). Au-delà de quelques dizaines de milliers d'exemples, @@LinearSVC@@, @@SGDClassifier(loss="hinge")@@, ou un autre modèle.</li>
<li>@@SVC(probability=True)@@ calibre les scores par une validation croisée interne (méthode de Platt) : plus lent, et @@predict_proba@@ peut contredire @@predict@@ sur les cas limites.</li></ul>
<table><tr><th>Modèle</th><th>Frontière</th><th>Taille de données</th><th>Sortie</th></tr>
<tr><td>SVM linéaire</td><td>hyperplan à marge maximale</td><td>très grandes (LinearSVC, SGD)</td><td>score</td></tr>
<tr><td>SVM à noyau RBF</td><td>courbe, réglée par C et γ</td><td>petites à moyennes</td><td>score (probabilités par calibration)</td></tr>
<tr><td>Régression logistique</td><td>hyperplan</td><td>très grandes</td><td>probabilités</td></tr>
<tr><td>Boosting d'arbres</td><td>par morceaux, interactions</td><td>grandes</td><td>probabilités à calibrer ; le choix par défaut sur données tabulaires</td></tr></table>`,
    quiz: [
      { q: "Quels points déterminent la frontière d'une SVM ?", options: ["Tous les points", "Les vecteurs de support : les points sur la marge ou du mauvais côté", "Les points les plus éloignés", "Les centres des classes"], answer: 1, explain: "Les autres points ont une perte charnière nulle : les déplacer (sans franchir la marge) ne change rien." },
      { q: "Score d'entraînement 1,0 et de validation 0,7 avec un noyau RBF. Que régler ?", options: ["Augmenter γ et C", "Diminuer γ et/ou C : le modèle surapprend", "Passer au noyau polynomial de degré 10", "Retirer la standardisation"], answer: 1, explain: "γ grand et C grand donnent une frontière qui épouse chaque point d'entraînement." },
      { q: "Que permet l'astuce du noyau ?", options: ["Entraîner plus vite", "Séparer linéairement les données dans un espace de plus grande dimension, sans jamais calculer les coordonnées dans cet espace", "Obtenir des probabilités", "Se passer de standardisation"], answer: 1, explain: "L'algorithme n'a besoin que de produits scalaires : K(x, x') les fournit directement." }
    ],
    challenge: {
      prompt: R`<p>Écris @@objectif_svm(w, b, X, y, C)@@ qui renvoie l'objectif de la SVM à marge souple, @@½‖w‖² + C Σ max(0, 1 − yᵢ(w·xᵢ + b))@@, avec @@y@@ dans @@{−1, +1}@@ (float arrondi à 4 décimales). Puis @@vecteurs_support(w, b, X, y)@@ qui renvoie la liste des indices des points tels que @@yᵢ(w·xᵢ + b) ≤ 1@@ (sur la marge, dedans, ou mal classés), et @@largeur_marge(w)@@ = @@2 / ‖w‖@@.</p>`,
      starter: R`import numpy as np

def objectif_svm(w, b, X, y, C):
    return round(float(0.5 * np.dot(w, w)), 4)

def vecteurs_support(w, b, X, y):
    return []

def largeur_marge(w):
    return 1 / np.linalg.norm(w)
`,
      solution: R`import numpy as np

def objectif_svm(w, b, X, y, C):
    w, X, y = np.asarray(w, dtype=float), np.asarray(X, dtype=float), np.asarray(y, dtype=float)
    marges = y * (X @ w + b)
    return round(float(0.5 * w @ w + C * np.maximum(0, 1 - marges).sum()), 4)

def vecteurs_support(w, b, X, y):
    w, X, y = np.asarray(w, dtype=float), np.asarray(X, dtype=float), np.asarray(y, dtype=float)
    return [int(i) for i in np.where(y * (X @ w + b) <= 1 + 1e-9)[0]]

def largeur_marge(w):
    return float(2 / np.linalg.norm(w))
`,
      tests: R`X = np.array([[2.0, 2.0], [3.0, 3.0], [0.0, 0.0], [-1.0, 0.0], [1.0, 1.2]])
y = np.array([1, 1, -1, -1, -1])
w, b = np.array([1.0, 1.0]), -3.0
print(objectif_svm(w, b, X, y, C=1.0), objectif_svm(w, b, X, y, C=10.0))
print(vecteurs_support(w, b, X, y), round(largeur_marge(w), 4))`,
      expected: "1.2 3.0\n[0, 4] 1.4142",
      hint: "Les marges fonctionnelles sont y * (X @ w + b) ; la perte charnière vaut np.maximum(0, 1 − marges). Un point est vecteur de support si sa marge fonctionnelle est ≤ 1."
    }
  },
  {
    id: "mc-14", section: "Autres modèles", title: "Arbres de décision : Gini, entropie et élagage", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Un arbre de décision pose une suite de questions simples (« endettement &gt; 0,35 ? », « retards ≥ 2 ? ») et descend jusqu'à une feuille qui donne la réponse. Il apprend en choisissant, à chaque nœud, la question qui sépare le mieux les classes. Il gère seul les seuils, les interactions et les variables de toutes échelles, et il se lit comme un règlement. Son défaut : seul, il est instable et surapprend facilement ; c'est pourquoi on l'utilise surtout en ensembles (forêts, boosting, section suivante).</p>
~~~text
impureté d'un nœud (pₖ : part de la classe k dans le nœud)
   Gini       G = 1 − Σ pₖ²             0 si le nœud est pur ; 0,5 au plus pour deux classes
   entropie   H = − Σ pₖ log₂ pₖ         0 si pur ; 1 au plus pour deux classes
gain d'une coupure (x ≤ s) : impureté(parent) − [ n_g/n · impureté(gauche) + n_d/n · impureté(droite) ]
apprentissage glouton : à chaque nœud, la variable et le seuil de plus grand gain ; on recommence dans chaque enfant
régression : même idée avec la variance (MSE) au lieu de l'impureté ; la feuille prédit la moyenne
arrêt / élagage : max_depth, min_samples_leaf, min_impurity_decrease ; élagage a posteriori par coût-complexité (ccp_alpha)
~~~
~~~py
import pandas as pd
from sklearn.tree import DecisionTreeClassifier, export_text
from sklearn.model_selection import train_test_split
from sklearn.metrics import roc_auc_score

p = pd.read_csv("data/penguins.csv").dropna(subset=["bill_length_mm", "flipper_length_mm"])
arbre = DecisionTreeClassifier(max_depth=2, random_state=0).fit(p[["bill_length_mm", "flipper_length_mm"]], p["species"])
print(export_text(arbre, feature_names=["bec", "nageoire"]))      # l'arbre se lit comme des règles

df = pd.read_csv("data/prets.csv").drop_duplicates()
df = df[df["revenu_annuel"].between(1, 1_000_000)]
r = df["taux"] / 1200
df["endettement"] = 12 * df["montant"] * r / (1 - (1 + r) ** -df["duree_mois"]) / df["revenu_annuel"]
X = df[["endettement", "retards_12m", "utilisation_credit", "age", "anciennete_emploi"]].fillna(0)
X_tr, X_te, y_tr, y_te = train_test_split(X, df["defaut"], test_size=0.3, stratify=df["defaut"], random_state=0)
for prof in [2, 4, 8, None]:
    a = DecisionTreeClassifier(max_depth=prof, min_samples_leaf=1, random_state=0).fit(X_tr, y_tr)
    print(prof, a.get_n_leaves(), "AUC entraînement", round(roc_auc_score(y_tr, a.predict_proba(X_tr)[:, 1]), 3),
          "test", round(roc_auc_score(y_te, a.predict_proba(X_te)[:, 1]), 3))
~~~
<p>Sans limite de profondeur, l'arbre pousse jusqu'à des feuilles pures : AUC parfaite à l'entraînement, à peine mieux que le hasard en test. La profondeur 2 généralise le mieux ici : avec 7 % de défauts, un arbre seul a peu d'exemples positifs pour chaque feuille.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Laisser la profondeur par défaut (@@None@@) : l'arbre pousse jusqu'à des feuilles pures, c'est du surapprentissage garanti. On règle @@max_depth@@, @@min_samples_leaf@@ ou @@ccp_alpha@@ par validation croisée.</li>
<li>Instabilité : retirer quelques lignes peut changer la première coupure, donc tout l'arbre. C'est la variance que la forêt aléatoire corrige.</li>
<li>@@feature_importances_@@ (la réduction d'impureté) favorise les variables continues ou à nombreuses valeurs, et se calcule sur l'entraînement : l'importance par permutation sur la validation est plus fiable (section Évaluation).</li>
<li>Extrapolation : en régression, un arbre prédit une constante par feuille ; hors de la plage des données d'entraînement, il ne prolonge aucune tendance.</li>
<li>Gini ou entropie : en pratique, presque toujours les mêmes arbres ; Gini, sans logarithme, est un peu plus rapide.</li></ul>
<table><tr><th>Modèle</th><th>Lisibilité</th><th>Variance</th><th>Préparation des données</th></tr>
<tr><td>Arbre seul</td><td>excellente (des règles)</td><td>élevée</td><td>aucune mise à l'échelle ; encodage ordinal suffisant</td></tr>
<tr><td>Forêt aléatoire</td><td>faible</td><td>faible</td><td>idem</td></tr>
<tr><td>Boosting</td><td>faible</td><td>faible, si bien réglé</td><td>idem ; gère souvent les valeurs manquantes</td></tr>
<tr><td>Régression logistique</td><td>bonne (coefficients)</td><td>faible</td><td>mise à l'échelle, encodage one-hot, interactions à construire</td></tr></table>`,
    quiz: [
      { q: "Un nœud contient 8 défauts et 2 non-défauts. Son indice de Gini vaut…", options: ["0,2", "0,32", "0,5", "0,8"], answer: 1, explain: "1 − (0,8² + 0,2²) = 1 − 0,68 = 0,32." },
      { q: "Pourquoi un arbre n'a-t-il pas besoin de variables standardisées ?", options: ["Il les standardise lui-même", "Il compare chaque variable à un seuil : changer l'échelle déplace le seuil sans changer les coupures", "Il n'utilise qu'une variable", "Il ignore les nombres"], answer: 1, explain: "Toute transformation croissante d'une variable laisse les partitions possibles inchangées." },
      { q: "Un arbre sans limite a une AUC de 1,0 à l'entraînement et 0,62 en test. Que faire ?", options: ["L'approfondir encore", "Limiter sa profondeur ou élaguer (ccp_alpha), ou passer à une forêt", "Standardiser les variables", "Changer Gini pour l'entropie"], answer: 1, explain: "C'est un surapprentissage typique : on réduit la complexité ou on moyenne de nombreux arbres." }
    ],
    challenge: {
      prompt: R`<p>Écris @@gini(y)@@ et @@entropie(y)@@ (en base 2) pour une liste d'étiquettes, puis @@meilleure_coupure(x, y)@@ : pour une variable numérique @@x@@, teste chaque seuil situé au milieu de deux valeurs distinctes consécutives (triées) et renvoie le tuple @@(seuil, gain)@@ qui maximise le gain de Gini (gauche : @@x ≤ seuil@@). Arrondis gini, entropie et gain à 4 décimales.</p>`,
      starter: R`import numpy as np

def gini(y):
    return 0.0

def entropie(y):
    return 0.0

def meilleure_coupure(x, y):
    return float(np.median(x)), 0.0
`,
      solution: R`import numpy as np

def _parts(y):
    _, comptes = np.unique(np.asarray(y), return_counts=True)
    return comptes / comptes.sum()

def _gini(y):
    p = _parts(y)
    return 1 - np.sum(p ** 2)

def gini(y):
    return round(float(_gini(y)), 4)

def entropie(y):
    p = _parts(y)
    return round(float(-np.sum(p * np.log2(p))) + 0.0, 4)

def meilleure_coupure(x, y):
    x, y = np.asarray(x, dtype=float), np.asarray(y)
    valeurs = np.unique(x)
    parent = _gini(y)
    meilleur = (None, -1.0)
    for s in (valeurs[:-1] + valeurs[1:]) / 2:
        g, d = y[x <= s], y[x > s]
        gain = parent - (len(g) * _gini(g) + len(d) * _gini(d)) / len(y)
        if gain > meilleur[1] + 1e-12:
            meilleur = (float(s), gain)
    return meilleur[0], round(float(meilleur[1]), 4)
`,
      tests: R`print(gini([1, 1, 1, 1]), gini([0, 1, 0, 1]), gini([1] * 8 + [0] * 2), entropie([0, 1, 0, 1]), entropie(["a", "a"]))
x = [0.05, 0.10, 0.12, 0.20, 0.30, 0.38, 0.45, 0.50]
y = [0, 0, 0, 0, 1, 0, 1, 1]
print(meilleure_coupure(x, y))
print(meilleure_coupure([1, 2, 3, 4], ["a", "a", "b", "b"]))`,
      expected: "0.0 0.5 0.32 1.0 0.0\n(0.25, 0.2812)\n(2.5, 0.5)",
      hint: "Les parts pₖ viennent de np.unique(y, return_counts=True). Les seuils candidats sont (valeurs[:-1] + valeurs[1:]) / 2 sur les valeurs uniques triées ; le gain est Gini(parent) moins la moyenne des Gini des enfants, pondérée par leur taille."
    }
  }
];
