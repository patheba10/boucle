/* Cours Machine Learning — section Non supervisé : k-means, clustering hiérarchique et DBSCAN, mélanges gaussiens,
   PCA / t-SNE / UMAP, détection d'anomalies. UMAP (umap-learn) n'est pas dans le navigateur : théorie et guide. */
const R = String.raw;

export default [
  {
    id: "mc-18", section: "Non supervisé", title: "k-means : partitionner en groupes", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Sans étiquette, on cherche des groupes (clusters) d'exemples qui se ressemblent : des segments de clients, des familles de pannes, des zones de capteurs. k-means place k centres et répète deux gestes jusqu'à stabilité : rattacher chaque point au centre le plus proche, puis déplacer chaque centre au milieu de ses points.</p>
~~~text
objectif (inertie)   J = Σᵢ ‖xᵢ − μ_c(i)‖²      somme des distances au carré à son centre
algorithme de Lloyd  1. affectation : c(i) = argminₖ ‖xᵢ − μₖ‖
                     2. mise à jour : μₖ = moyenne des points du groupe k
                     J baisse à chaque étape → convergence, mais vers un minimum LOCAL
k-means++            initialisation : chaque nouveau centre est tiré avec une probabilité ∝ distance² au centre le plus proche
                     → des centres écartés ; n_init relances, on garde la meilleure inertie
choisir k            méthode du coude (inertie selon k) ; coefficient de silhouette (−1 à 1, plus haut = mieux)
silhouette d'un point  s = (b − a) / max(a, b)   a : distance moyenne à son groupe, b : au groupe voisin le plus proche
~~~
~~~py
import numpy as np
from sklearn.cluster import KMeans
from sklearn.datasets import make_blobs
from sklearn.metrics import silhouette_score

X, vrais = make_blobs(n_samples=600, centers=4, cluster_std=1.0, random_state=0)
for k in range(2, 8):
    km = KMeans(n_clusters=k, n_init=10, random_state=0).fit(X)
    print(k, "inertie", round(km.inertia_), "silhouette", round(silhouette_score(X, km.labels_), 3))
~~~
<p>L'inertie baisse toujours quand k augmente (avec k = n, elle vaut 0) : on cherche le « coude », ici à k = 4, où la silhouette est aussi la plus haute. Appliqué aux prêts, k-means propose des segments qu'il faut ensuite <em>nommer</em> en regardant leurs profils :</p>
~~~py
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

df = pd.read_csv("data/prets.csv").drop_duplicates()
df = df[df["revenu_annuel"].between(1, 1_000_000)]
cols = ["age", "revenu_annuel", "montant", "utilisation_credit"]
X = StandardScaler().fit_transform(np.log1p(df[cols]))      # log pour les montants, puis même échelle
df["segment"] = KMeans(n_clusters=3, n_init=10, random_state=0).fit_predict(X)
profil = df.groupby("segment").agg({**{c: "median" for c in cols}, "defaut": "mean"})   # médianes, taux de défaut
print(profil.round(2).assign(taille=df["segment"].value_counts()))
~~~
<p>Trois profils apparaissent : des emprunteurs jeunes aux revenus modestes, les gros prêts (surtout immobiliers), et des clients plus âgés et plus aisés, nettement moins souvent en défaut. Le taux de défaut n'a pas servi à former les groupes : c'est en le regardant après coup qu'on juge si la segmentation est utile.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Oublier la mise à l'échelle : la distance est dominée par la variable aux plus grandes valeurs (le montant).</li>
<li>Croire que k-means trouve des formes quelconques : il suppose des groupes à peu près sphériques et de tailles comparables. Sur des croissants ou des anneaux, il échoue (leçon suivante).</li>
<li>Les valeurs aberrantes tirent les centres (une moyenne) ; @@KMedoids@@ ou DBSCAN sont plus robustes.</li>
<li>Comparer deux exécutions : les numéros de groupes sont arbitraires ; le groupe 0 d'une exécution peut être le groupe 2 de l'autre. On compare avec l'indice de Rand ajusté (@@adjusted_rand_score@@), qui ignore la numérotation.</li>
<li>Sur de très gros jeux, @@MiniBatchKMeans@@ met à jour les centres sur des mini-lots, comme la descente de gradient (mc-09).</li></ul>`,
    quiz: [
      { q: "Pourquoi relance-t-on k-means plusieurs fois (n_init) ?", options: ["Pour changer k", "Il converge vers un minimum local qui dépend de l'initialisation : on garde la meilleure inertie", "Pour calculer la silhouette", "Pour standardiser"], answer: 1, explain: "Chaque relance part d'autres centres ; k-means++ rend les mauvais départs rares, sans les supprimer." },
      { q: "L'inertie baisse de k = 2 à k = 10. Faut-il prendre k = 10 ?", options: ["Oui, l'inertie la plus basse", "Non : l'inertie baisse toujours avec k ; on cherche le coude, ou la meilleure silhouette, et un sens métier", "Oui si la silhouette baisse", "On prend toujours k = 3"], answer: 1, explain: "À la limite k = n, chaque point est son propre centre et l'inertie est nulle, sans aucun intérêt." },
      { q: "k-means est-il adapté à deux groupes en forme de croissants imbriqués ?", options: ["Oui", "Non : il découpe l'espace en régions convexes autour des centres ; DBSCAN ou le clustering hiérarchique à lien simple conviennent mieux", "Oui avec k-means++", "Oui avec n_init = 100"], answer: 1, explain: "Les frontières de k-means sont des médiatrices entre centres : des régions convexes." }
    ],
    challenge: {
      prompt: R`<p>Code l'algorithme de Lloyd. @@kmeans(X, centres, n_iter=100)@@ part des centres donnés, alterne affectation (centre le plus proche, distance euclidienne) et mise à jour (moyenne), s'arrête quand les affectations ne changent plus, et renvoie le tuple @@(etiquettes, centres, inertie)@@. Un groupe qui se vide garde son centre. Le résultat doit égaler @@KMeans(init=centres, n_init=1)@@ de scikit-learn.</p>`,
      starter: R`import numpy as np

def kmeans(X, centres, n_iter=100):
    centres = np.asarray(centres, dtype=float)
    d = np.linalg.norm(X[:, None, :] - centres[None, :, :], axis=2)
    return d.argmin(axis=1), centres, 0.0
`,
      solution: R`import numpy as np

def kmeans(X, centres, n_iter=100):
    X = np.asarray(X, dtype=float)
    centres = np.asarray(centres, dtype=float).copy()
    etiquettes = None
    for _ in range(n_iter):
        d = np.linalg.norm(X[:, None, :] - centres[None, :, :], axis=2)
        nouvelles = d.argmin(axis=1)
        if etiquettes is not None and np.array_equal(nouvelles, etiquettes):
            break
        etiquettes = nouvelles
        for k in range(len(centres)):
            if np.any(etiquettes == k):
                centres[k] = X[etiquettes == k].mean(axis=0)
    inertie = float(((X - centres[etiquettes]) ** 2).sum())
    return etiquettes, centres, inertie
`,
      tests: R`import warnings
warnings.filterwarnings("ignore")      # dans le navigateur, KMeans peut avertir sur le parallélisme (threadpoolctl)
from sklearn.cluster import KMeans
from sklearn.datasets import make_blobs
X, _ = make_blobs(n_samples=300, centers=3, random_state=4)
depart = X[[0, 1, 2]]
e, c, j = kmeans(X, depart)
ref = KMeans(n_clusters=3, init=depart, n_init=1, algorithm="lloyd").fit(X)
print(np.array_equal(e, ref.labels_), np.allclose(c, ref.cluster_centers_), abs(j - ref.inertia_) < 1e-6 * ref.inertia_)
print(sorted(np.bincount(e).tolist()))`,
      expected: "True True True\n[96, 100, 104]",
      hint: "Distances : np.linalg.norm(X[:, None, :] − centres[None, :, :], axis=2), puis argmin(axis=1). Mets à jour chaque centre avec X[etiquettes == k].mean(axis=0) ; arrête-toi quand les étiquettes ne changent plus."
    }
  },
  {
    id: "mc-19", section: "Non supervisé", title: "Clustering hiérarchique et DBSCAN", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Deux autres façons de grouper, sans fixer de forme à l'avance. Le <strong>clustering hiérarchique</strong> fusionne pas à pas les groupes les plus proches et garde tout l'historique (un dendrogramme) : on coupe à la hauteur voulue. <strong>DBSCAN</strong> définit un groupe comme une zone <em>dense</em> : il suit les formes quelconques et déclare « bruit » les points isolés.</p>
~~~text
hiérarchique ascendant (agglomératif) : chaque point est un groupe ; on fusionne les deux groupes les plus proches ; on recommence
   distance entre groupes (linkage) : single = plus proche paire (suit les formes allongées, effet de chaîne)
                                       complete = plus lointaine paire ; average = moyenne
                                       ward = hausse minimale de l'inertie (groupes compacts, le défaut de scikit-learn)
DBSCAN (eps, min_samples) :
   point cœur (core)    : au moins min_samples points (lui compris) à distance ≤ eps
   point de bord        : à distance ≤ eps d'un point cœur, sans en être un
   bruit                : ni l'un ni l'autre → étiquette −1
   un groupe = des points cœurs reliés de proche en proche, et leurs points de bord
   pas de k à choisir ; eps se choisit avec la courbe des distances au k-ième voisin (le « coude »)
HDBSCAN (scikit-learn ≥ 1.3) : DBSCAN à densités variables, sans eps
~~~
~~~py
import numpy as np
from sklearn.cluster import KMeans, DBSCAN, AgglomerativeClustering
from sklearn.datasets import make_moons
from sklearn.metrics import adjusted_rand_score
from sklearn.neighbors import NearestNeighbors

X, vrais = make_moons(n_samples=400, noise=0.06, random_state=0)
X = np.vstack([X, [[2.5, 1.5], [-1.5, -0.8]]])                 # deux points isolés
vrais = np.r_[vrais, [-1, -1]]

d5 = np.sort(NearestNeighbors(n_neighbors=5).fit(X).kneighbors(X)[0][:, -1])
print("distance au 5e voisin, quantiles 50/90/99 %", np.quantile(d5, [0.5, 0.9, 0.99]).round(3))

for nom, m in [("k-means", KMeans(2, n_init=10, random_state=0)),
               ("hiérarchique ward", AgglomerativeClustering(2, linkage="ward")),
               ("hiérarchique single", AgglomerativeClustering(2, linkage="single")),
               ("DBSCAN eps=0.2", DBSCAN(eps=0.2, min_samples=5))]:
    e = m.fit_predict(X)
    print(f"{nom:20s} ARI {adjusted_rand_score(vrais[:-2], e[:-2]):.3f}   groupes {sorted(set(e.tolist()))}   bruit {int((e == -1).sum())}")
~~~
<p>Sur deux croissants, k-means et ward coupent en deux moitiés compactes, à côté de la vraie structure. Le lien simple suit les formes, mais les deux points isolés le piègent : couper en deux groupes revient à isoler un de ces points, d'où un ARI nul. DBSCAN retrouve exactement les croissants et marque les deux points isolés comme bruit. L'indice de Rand ajusté (ARI) vaut 1 pour une partition identique à la vérité, environ 0 pour du hasard.</p>
<table><tr><th>Méthode</th><th>Formes</th><th>Paramètre</th><th>Bruit</th><th>Taille de données</th></tr>
<tr><td>k-means</td><td>sphériques, tailles proches</td><td>k</td><td>tout est affecté</td><td>très grande</td></tr>
<tr><td>Hiérarchique</td><td>selon le lien ; dendrogramme lisible</td><td>hauteur de coupe ou nombre de groupes</td><td>tout est affecté</td><td>moyenne (mémoire en n²)</td></tr>
<tr><td>DBSCAN / HDBSCAN</td><td>quelconques</td><td>eps et min_samples (HDBSCAN : min_cluster_size)</td><td>détecté (−1)</td><td>grande</td></tr>
<tr><td>Mélange gaussien (mc-20)</td><td>ellipses</td><td>k, type de covariance</td><td>par probabilité faible</td><td>grande</td></tr></table>
<p><strong>Pièges courants.</strong></p>
<ul><li>DBSCAN avec des densités très différentes : un seul eps ne convient à aucun groupe ; HDBSCAN règle ce cas.</li>
<li>Ne pas mettre à l'échelle : eps est une distance, il n'a de sens que si les variables sont comparables.</li>
<li>Le lien simple enchaîne deux groupes reliés par quelques points intermédiaires (effet de chaîne).</li>
<li>DBSCAN n'a pas de @@predict@@ : pour de nouveaux points, on les rattache au groupe de leur point cœur le plus proche, ou on utilise un classifieur entraîné sur les groupes trouvés.</li></ul>`,
    quiz: [
      { q: "Quelle étiquette DBSCAN donne-t-il à un point isolé ?", options: ["0", "−1 (bruit)", "Celle du groupe le plus proche", "Il le supprime"], answer: 1, explain: "Un point qui n'est ni cœur ni à distance eps d'un cœur est du bruit : c'est un détecteur d'anomalies gratuit." },
      { q: "Quel critère de lien du clustering hiérarchique retrouve des groupes allongés ?", options: ["ward", "single (plus proche paire)", "complete", "Aucun"], answer: 1, explain: "Le lien simple suit les chaînes de points proches, au risque de relier deux groupes par un pont de quelques points." },
      { q: "Comment choisir eps pour DBSCAN ?", options: ["Toujours 0,5", "Tracer les distances triées au k-ième voisin (k = min_samples − 1 ou min_samples) et prendre le coude", "Par validation croisée sur les étiquettes", "eps = nombre de groupes"], answer: 1, explain: "Le coude sépare les points dans des zones denses (petites distances) des points isolés (grandes distances)." }
    ],
    challenge: {
      prompt: R`<p>Écris @@types_dbscan(X, eps, min_samples)@@ qui renvoie la liste des types de chaque point : @@"coeur"@@ (au moins @@min_samples@@ points, lui compris, à distance ≤ eps), @@"bord"@@ (pas cœur, mais à distance ≤ eps d'un cœur) ou @@"bruit"@@. Les points cœurs doivent être exactement ceux de @@DBSCAN(eps, min_samples).core_sample_indices_@@.</p>`,
      starter: R`import numpy as np

def types_dbscan(X, eps, min_samples):
    return ["coeur"] * len(X)
`,
      solution: R`import numpy as np

def types_dbscan(X, eps, min_samples):
    X = np.asarray(X, dtype=float)
    d = np.linalg.norm(X[:, None, :] - X[None, :, :], axis=2)
    voisins = d <= eps
    coeur = voisins.sum(axis=1) >= min_samples
    types = []
    for i in range(len(X)):
        if coeur[i]:
            types.append("coeur")
        elif np.any(voisins[i] & coeur):
            types.append("bord")
        else:
            types.append("bruit")
    return types
`,
      tests: R`from sklearn.cluster import DBSCAN
from sklearn.datasets import make_moons
X, _ = make_moons(n_samples=150, noise=0.08, random_state=1)
X = np.vstack([X, [[3.0, 3.0]]])
t = types_dbscan(X, 0.15, 5)
ref = DBSCAN(eps=0.15, min_samples=5).fit(X)
mes_coeurs = [i for i, v in enumerate(t) if v == "coeur"]
print(mes_coeurs == sorted(ref.core_sample_indices_.tolist()), t[-1])
print(sorted(i for i, v in enumerate(t) if v == "bruit") == sorted(np.where(ref.labels_ == -1)[0].tolist()))`,
      expected: "True bruit\nTrue",
      hint: "Matrice des distances, puis voisins = d <= eps (la diagonale compte : un point est son propre voisin). Un cœur a au moins min_samples voisins ; un bord a un voisin cœur."
    }
  },
  {
    id: "mc-20", section: "Non supervisé", title: "Mélanges gaussiens et algorithme EM", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Un mélange gaussien (GMM, Gaussian mixture model) suppose que les données viennent de k nuages gaussiens, chacun avec son centre, sa forme (une ellipse) et son poids. Au lieu de rattacher chaque point à un seul groupe, il donne la <em>probabilité</em> qu'il vienne de chacun : une affectation douce. Il sert à grouper, à estimer une densité, et donc à détecter les points improbables.</p>
~~~text
densité        p(x) = Σₖ πₖ 𝒩(x ; μₖ, Σₖ)          πₖ : poids (somme 1), μₖ : moyenne, Σₖ : covariance
algorithme EM (espérance-maximisation), qui augmente la vraisemblance à chaque tour (ma-08) :
   E : responsabilités  rᵢₖ = πₖ 𝒩(xᵢ ; μₖ, Σₖ) / Σⱼ πⱼ 𝒩(xᵢ ; μⱼ, Σⱼ)       (Bayes, ma-07)
   M : Nₖ = Σᵢ rᵢₖ ;  πₖ = Nₖ / n ;  μₖ = Σᵢ rᵢₖ xᵢ / Nₖ ;  Σₖ = Σᵢ rᵢₖ (xᵢ − μₖ)(xᵢ − μₖ)ᵀ / Nₖ
k-means = cas limite : affectation dure, covariances sphériques identiques
choisir k : critère BIC = −2 log L + (nombre de paramètres) · log n   (plus bas = mieux ; pénalise la complexité)
covariance_type : "full" (ellipses libres), "diag", "spherical", "tied" (une seule forme partagée)
~~~
~~~py
import numpy as np
from sklearn.mixture import GaussianMixture

rng = np.random.default_rng(0)
x = np.r_[rng.normal(-2, 0.6, 300), rng.normal(1.5, 1.2, 700)]        # 30 % / 70 %
gm = GaussianMixture(n_components=2, random_state=0).fit(x.reshape(-1, 1))
ordre = np.argsort(gm.means_.ravel())
print("poids", gm.weights_[ordre].round(2), "moyennes", gm.means_.ravel()[ordre].round(2),
      "écarts-types", np.sqrt(gm.covariances_.ravel()[ordre]).round(2))
print("responsabilités en x = −0,5 :", gm.predict_proba([[-0.5]]).round(3)[0][ordre])
for k in range(1, 5):
    print(k, "BIC", round(GaussianMixture(n_components=k, random_state=0).fit(x.reshape(-1, 1)).bic(x.reshape(-1, 1)), 1))
print("log-densité de x = 8 (point improbable) :", round(float(gm.score_samples([[8.0]])[0]), 2))
~~~
<p>EM retrouve les poids, centres et dispersions du mélange. Un point situé entre les deux nuages reçoit une responsabilité partagée, et le BIC est le plus bas à k = 2. La log-densité d'un point très éloigné est très basse : seuiller @@score_samples@@ donne un détecteur d'anomalies.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>Une composante qui se resserre sur un seul point : sa variance tend vers 0 et la vraisemblance vers l'infini. @@reg_covar@@ (petite valeur ajoutée à la diagonale) l'empêche.</li>
<li>Comme k-means, EM converge vers un maximum local : @@n_init@@ &gt; 1 et une initialisation par k-means (par défaut).</li>
<li>Covariance @@"full"@@ en grande dimension : p(p + 1)/2 paramètres par composante, beaucoup trop pour peu de données ; @@"diag"@@ ou réduire la dimension d'abord (PCA).</li>
<li>Les données ne sont pas forcément gaussiennes : un groupe en croissant demandera plusieurs composantes.</li></ul>`,
    quiz: [
      { q: "Quelle différence principale entre k-means et un mélange gaussien ?", options: ["Aucune", "Le GMM donne des probabilités d'appartenance (affectation douce) et des groupes elliptiques de tailles différentes", "Le GMM ne demande pas k", "k-means est probabiliste"], answer: 1, explain: "k-means est le cas limite d'un GMM à covariances sphériques identiques et affectation dure." },
      { q: "Que calcule l'étape E de l'algorithme EM ?", options: ["Les nouvelles moyennes", "Les responsabilités : la probabilité que chaque point vienne de chaque composante, par la formule de Bayes", "Le BIC", "Les distances aux centres"], answer: 1, explain: "L'étape M utilise ensuite ces responsabilités comme poids pour mettre à jour poids, moyennes et covariances." },
      { q: "Pourquoi préférer le BIC à la vraisemblance seule pour choisir k ?", options: ["Il est plus rapide", "La vraisemblance augmente toujours avec k ; le BIC pénalise le nombre de paramètres", "Il ne dépend pas des données", "Il donne toujours k = 2"], answer: 1, explain: "Comme l'inertie de k-means, la vraisemblance seule pousse vers un k maximal." }
    ],
    challenge: {
      prompt: R`<p>Code EM pour un mélange gaussien à une dimension. @@etape_em(x, poids, moyennes, ecarts)@@ fait une étape E puis une étape M et renvoie les nouveaux @@(poids, moyennes, ecarts)@@ (tableaux NumPy ; @@ecarts@@ = écarts-types). Utilise @@scipy.stats.norm.pdf@@. Puis @@em(x, poids, moyennes, ecarts, n_iter=200)@@ qui répète l'étape et renvoie les paramètres finaux.</p>`,
      starter: R`import numpy as np
from scipy.stats import norm

def etape_em(x, poids, moyennes, ecarts):
    return np.asarray(poids), np.asarray(moyennes), np.asarray(ecarts)

def em(x, poids, moyennes, ecarts, n_iter=200):
    return etape_em(x, poids, moyennes, ecarts)
`,
      solution: R`import numpy as np
from scipy.stats import norm

def etape_em(x, poids, moyennes, ecarts):
    x = np.asarray(x, dtype=float)
    poids, moyennes, ecarts = (np.asarray(a, dtype=float) for a in (poids, moyennes, ecarts))
    dens = poids * norm.pdf(x[:, None], moyennes, ecarts)        # (n, k)
    r = dens / dens.sum(axis=1, keepdims=True)
    nk = r.sum(axis=0)
    nouvelles_moyennes = (r * x[:, None]).sum(axis=0) / nk
    variances = (r * (x[:, None] - nouvelles_moyennes) ** 2).sum(axis=0) / nk
    return nk / len(x), nouvelles_moyennes, np.sqrt(variances)

def em(x, poids, moyennes, ecarts, n_iter=200):
    for _ in range(n_iter):
        poids, moyennes, ecarts = etape_em(x, poids, moyennes, ecarts)
    return poids, moyennes, ecarts
`,
      tests: R`x = np.array([-2.0, -1.0, 0.0, 4.0, 5.0, 6.0])
p, m, s = etape_em(x, [0.5, 0.5], [-1.0, 5.0], [1.0, 1.0])
print(p.round(3), m.round(3), s.round(3))
rng = np.random.default_rng(3)
y = np.r_[rng.normal(0, 1, 400), rng.normal(5, 0.5, 600)]
p, m, s = em(y, [0.5, 0.5], [-1.0, 1.0], [1.0, 1.0])
print(p.round(2), m.round(1), s.round(1))`,
      expected: "[0.5 0.5] [-1.  5.] [0.817 0.817]\n[0.4 0.6] [0. 5.] [1.  0.5]",
      hint: "E : dens = poids · norm.pdf(x[:, None], moyennes, ecarts), puis r = dens / dens.sum(axis=1, keepdims=True). M : nk = r.sum(axis=0) ; poids = nk / n ; moyennes = Σ r·x / nk ; variances = Σ r·(x − μ)² / nk."
    }
  },
  {
    id: "mc-21", section: "Non supervisé", title: "Réduire la dimension : PCA, t-SNE et UMAP", xp: 120,
    theory: R`<p><strong>Intuition.</strong> Un chiffre manuscrit de 8 × 8 pixels est un point en 64 dimensions, mais les vrais chiffres n'occupent qu'une petite partie de cet espace. Réduire la dimension, c'est trouver quelques coordonnées qui résument l'essentiel : pour visualiser, compresser, débruiter, ou accélérer un modèle.</p>
<table><tr><th>Méthode</th><th>Principe</th><th>Usage</th><th>Limites</th></tr>
<tr><td><strong>PCA</strong> (analyse en composantes principales)</td><td>linéaire : les directions de plus grande variance, par la SVD des données centrées (ma-04)</td><td>compression, débruitage, prétraitement dans un Pipeline, première visualisation</td><td>ne voit que des structures linéaires</td></tr>
<tr><td><strong>t-SNE</strong> (2008)</td><td>non linéaire : garde les voisinages ; les points proches en 64 D restent proches en 2 D</td><td>visualisation seulement</td><td>lent, aléatoire ; tailles et distances entre groupes sans signification ; pas de @@transform@@ pour de nouveaux points</td></tr>
<tr><td><strong>UMAP</strong> (2018)</td><td>non linéaire, fondé sur un graphe des voisins ; garde mieux la structure globale que t-SNE</td><td>visualisation, et prétraitement (il a un @@transform@@)</td><td>bibliothèque @@umap-learn@@, absente du navigateur ; plusieurs réglages (@@n_neighbors@@, @@min_dist@@)</td></tr></table>
~~~text
PCA : X centrée = U Σ Vᵀ ;  composantes = lignes de Vᵀ ;  coordonnées = X Vₖ = Uₖ Σₖ
      part de variance expliquée par la composante j = σⱼ² / Σ σᵢ²
      garder k composantes pour 90 à 95 % de la variance, ou selon la tâche (validation croisée)
t-SNE : perplexité ≈ nombre effectif de voisins (5 à 50) ; minimise la divergence de Kullback-Leibler entre voisinages
~~~
~~~py
import numpy as np
from sklearn.datasets import load_digits
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE
from sklearn.model_selection import cross_val_score
from sklearn.neighbors import KNeighborsClassifier

X, y = load_digits(return_X_y=True)                      # 1 797 chiffres, 64 pixels
pca = PCA().fit(X)
cumul = np.cumsum(pca.explained_variance_ratio_)
print("composantes pour 90 % / 95 % de la variance :", int(np.argmax(cumul >= 0.9)) + 1, int(np.argmax(cumul >= 0.95)) + 1)

X_pca2 = PCA(n_components=2).fit_transform(X)
X_tsne = TSNE(n_components=2, perplexity=30, init="pca", random_state=0).fit_transform(X[:600])
knn = KNeighborsClassifier(5)
print("k-NN sur les 2 axes de la PCA :", round(cross_val_score(knn, X_pca2, y, cv=5).mean(), 3))
print("k-NN sur les 2 axes de t-SNE (600 chiffres) :", round(cross_val_score(knn, X_tsne, y[:600], cv=5).mean(), 3))
print("k-NN sur les 64 pixels :", round(cross_val_score(knn, X, y, cv=5).mean(), 3))
~~~
<p>Il faut une trentaine de composantes sur 64 pour garder 95 % de la variance. En 2 dimensions, la PCA mélange les chiffres, alors que t-SNE les sépare presque aussi bien que les 64 pixels : c'est l'outil pour <em>voir</em> des groupes. Mais seule la PCA peut ensuite projeter de nouvelles images.</p>
<p>Avec UMAP, sur ta machine (@@pip install umap-learn@@) : @@umap.UMAP(n_neighbors=15, min_dist=0.1).fit_transform(X)@@.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>PCA sans standardisation, sur des variables d'unités différentes : la première composante est simplement la variable aux plus grands nombres. On standardise d'abord (sauf si toutes ont la même unité, comme des pixels).</li>
<li>Ajuster la PCA sur toutes les données puis évaluer un modèle : fuite. La PCA va dans le Pipeline.</li>
<li>Lire un graphique t-SNE comme une carte : la taille d'un groupe et la distance entre deux groupes n'y veulent rien dire ; changer la perplexité change l'image.</li>
<li>Utiliser t-SNE comme prétraitement d'un modèle : il n'a pas de @@transform@@, et sa sortie est aléatoire.</li></ul>`,
    quiz: [
      { q: "Pourquoi ne pas lire les distances entre groupes sur un graphique t-SNE ?", options: ["Elles sont exactes", "t-SNE ne préserve que les voisinages locaux : tailles et écarts entre groupes n'ont pas de sens fiable", "Les axes sont inversés", "t-SNE est linéaire"], answer: 1, explain: "Deux groupes éloignés sur la figure ne sont pas forcément plus différents que deux groupes proches." },
      { q: "Les 10 premières composantes d'une PCA expliquent 95 % de la variance de 200 variables. On peut…", options: ["Supprimer 190 variables d'origine", "Représenter les données par 10 coordonnées en perdant 5 % de la variance", "Conclure que 190 variables sont inutiles pour la cible", "Rien conclure"], answer: 1, explain: "Chaque composante combine toutes les variables. Et variance ne veut pas dire utilité pour prédire y : une direction de faible variance peut être décisive." },
      { q: "Quelle méthode utiliser comme prétraitement dans un Pipeline de production ?", options: ["t-SNE", "PCA (ou UMAP), qui savent transformer de nouveaux points", "Aucune", "t-SNE avec random_state fixé"], answer: 1, explain: "t-SNE n'a pas de transform : il ne sait pas projeter un point qu'il n'a pas vu." }
    ],
    challenge: {
      prompt: R`<p>Code la PCA par la SVD. @@pca_svd(X, k)@@ centre X, calcule la SVD, et renvoie le tuple @@(coordonnees, composantes, ratio)@@ : les coordonnées des points sur les k premières composantes (n × k), les composantes (k × p, lignes de Vᵀ) et la part de variance expliquée par chacune. Le résultat doit égaler @@sklearn.decomposition.PCA@@ au signe près de chaque composante.</p>`,
      starter: R`import numpy as np

def pca_svd(X, k):
    U, s, Vt = np.linalg.svd(X, full_matrices=False)
    return X @ Vt[:k].T, Vt[:k], s[:k] / s.sum()
`,
      solution: R`import numpy as np

def pca_svd(X, k):
    X = np.asarray(X, dtype=float)
    Xc = X - X.mean(axis=0)
    U, s, Vt = np.linalg.svd(Xc, full_matrices=False)
    ratio = (s ** 2) / (s ** 2).sum()
    return Xc @ Vt[:k].T, Vt[:k], ratio[:k]
`,
      tests: R`from sklearn.datasets import load_iris
from sklearn.decomposition import PCA
X, _ = load_iris(return_X_y=True)
coord, comp, ratio = pca_svd(X, 2)
ref = PCA(n_components=2).fit(X)
signes = np.sign(np.sum(comp * ref.components_, axis=1))
print(coord.shape, np.allclose(ratio, ref.explained_variance_ratio_), np.allclose(comp * signes[:, None], ref.components_))
print(np.allclose(coord * signes, ref.transform(X)), ratio.round(3))`,
      expected: "(150, 2) True True\nTrue [0.925 0.053]",
      hint: "Centre d'abord (X − X.mean(axis=0)). Les variances expliquées sont proportionnelles à s² ; les coordonnées sont Xc @ Vt[:k].T."
    }
  },
  {
    id: "mc-22", section: "Non supervisé", title: "Détection d'anomalies : Isolation Forest et autres", xp: 110,
    theory: R`<p><strong>Intuition.</strong> Une anomalie est un exemple rare et différent : une fraude, une panne de capteur, une erreur de saisie. On a rarement assez d'exemples étiquetés pour un classifieur, alors on modélise le « normal » et on signale ce qui s'en écarte. L'<strong>Isolation Forest</strong> part d'une idée simple : un point anormal est <em>facile à isoler</em>. Avec des coupures aléatoires, il faut peu de coupures pour l'isoler, beaucoup pour un point noyé dans la masse.</p>
<table><tr><th>Méthode</th><th>Principe</th><th>Forces</th><th>Limites</th></tr>
<tr><td>Règles statistiques (z-score, IQR, mc-03)</td><td>une variable à la fois</td><td>simples, lisibles</td><td>ne voient pas les combinaisons anormales</td></tr>
<tr><td>Distance de Mahalanobis</td><td>distance au centre, corrigée par la covariance</td><td>voit les combinaisons (taille normale, poids normal, mais pas ensemble)</td><td>suppose un nuage elliptique ; sensible aux anomalies elles-mêmes</td></tr>
<tr><td><strong>Isolation Forest</strong></td><td>longueur moyenne du chemin d'isolation dans des arbres aléatoires</td><td>rapide, grande dimension, pas d'hypothèse de forme</td><td>paramètre @@contamination@@ à fixer ; moins bon sur des anomalies locales</td></tr>
<tr><td>LOF (local outlier factor)</td><td>densité locale comparée à celle des voisins</td><td>anomalies locales, groupes de densités différentes</td><td>lent sur de gros jeux</td></tr>
<tr><td>Mélange gaussien (mc-20), autoencodeur (module 2)</td><td>densité faible ou erreur de reconstruction élevée</td><td>modélise un « normal » complexe</td><td>à régler, plus coûteux</td></tr></table>
~~~text
Isolation Forest : arbres d'isolation (variable et seuil tirés au hasard) sur des sous-échantillons de 256 lignes
   score ∝ 2^(−E[h(x)] / c(n))     h(x) : profondeur à laquelle x est isolé ; c(n) : profondeur moyenne attendue
   proche de 1 : anomalie ;  nettement sous 0,5 : normal
   scikit-learn : score_samples (plus bas = plus anormal), predict (−1 = anomalie) selon contamination
Mahalanobis      d(x) = √((x − μ)ᵀ Σ⁻¹ (x − μ))
~~~
~~~py
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

df = pd.read_csv("data/prets.csv").drop_duplicates().dropna(subset=["revenu_annuel"])
erreurs = (df["age"] > 100) | (df["revenu_annuel"] > 1_000_000)  # les fautes de saisie connues du jeu
print("fautes de saisie connues :", int(erreurs.sum()))
for cols in [["age", "revenu_annuel"], ["age", "revenu_annuel", "taux", "utilisation_credit"],
             ["age", "revenu_annuel", "montant", "taux", "utilisation_credit"]]:
    iso = IsolationForest(n_estimators=300, random_state=0).fit(df[cols])
    score = pd.Series(iso.score_samples(df[cols]), index=df.index)   # plus bas = plus anormal
    top = score.nsmallest(20).index
    print(len(cols), "variables : retrouvées dans les 20 plus anormaux :", int(erreurs[top].sum()))

iso = IsolationForest(n_estimators=300, contamination=0.01, random_state=0).fit(df[["age", "revenu_annuel"]])
print("signalés par predict (contamination 1 %) :", int((iso.predict(df[["age", "revenu_annuel"]]) == -1).sum()))
~~~
<p>Sur les deux variables où les fautes se trouvent, l'Isolation Forest les retrouve toutes dans ses 20 premiers signalements, sans qu'on lui ait jamais dit ce qu'est une erreur. Avec plus de variables, d'autres cas extrêmes mais légitimes (de gros prêts immobiliers, des taux élevés) prennent leur place : un détecteur d'anomalies dépend beaucoup des variables qu'on lui donne, et ce qu'il signale reste à examiner, pas à supprimer d'office.</p>
<p><strong>Pièges courants.</strong></p>
<ul><li>@@contamination@@ ne s'apprend pas : c'est une hypothèse sur la proportion d'anomalies, qui fixe le seuil de @@predict@@. Mieux vaut trier par @@score_samples@@ et fixer le seuil selon la capacité de vérification (les 50 cas qu'un analyste peut examiner par jour).</li>
<li>Évaluer sans étiquettes : on mesure ensuite la précision sur les k premiers signalements (precision@k) quand des experts les ont vérifiés.</li>
<li>Une anomalie n'est pas forcément une erreur : retirer automatiquement les points « anormaux » d'un jeu d'entraînement retire parfois les cas les plus importants.</li>
<li>Le « normal » change avec le temps (saisons, nouveaux produits) : un détecteur se réentraîne et se surveille (module MLOps).</li></ul>`,
    quiz: [
      { q: "Pourquoi un point anormal a-t-il un chemin court dans un arbre d'isolation ?", options: ["Il a des valeurs plus grandes", "Isolé dans une zone vide, il est séparé des autres en peu de coupures aléatoires", "L'arbre est plus court pour lui", "Il est retiré de l'échantillon"], answer: 1, explain: "Un point au milieu de la masse demande beaucoup de coupures pour être seul dans sa feuille." },
      { q: "Taille 1,80 m et poids 50 kg : chaque valeur est normale, la combinaison ne l'est pas. Quelle méthode la détecte ?", options: ["Un z-score par variable", "Une méthode multivariée : Mahalanobis, Isolation Forest, LOF", "La règle IQR par variable", "Aucune"], answer: 1, explain: "Les règles par variable regardent chaque colonne seule ; la combinaison demande une distance ou un modèle multivarié." },
      { q: "Que règle le paramètre contamination d'IsolationForest ?", options: ["La profondeur des arbres", "Le seuil de predict : la part des points déclarés anormaux", "Le nombre d'arbres", "La graine aléatoire"], answer: 1, explain: "Les scores ne changent pas ; seul le seuil qui transforme le score en décision dépend de contamination." }
    ],
    challenge: {
      prompt: R`<p>Écris @@mahalanobis(X)@@ qui renvoie, pour chaque ligne, sa distance de Mahalanobis au centre du nuage (moyenne et covariance de X, inverse par @@np.linalg.pinv@@), puis @@plus_anormaux(X, k)@@ qui renvoie la liste des indices des k lignes les plus éloignées, de la plus éloignée à la moins éloignée.</p>`,
      starter: R`import numpy as np

def mahalanobis(X):
    X = np.asarray(X, dtype=float)
    return np.linalg.norm(X - X.mean(axis=0), axis=1)

def plus_anormaux(X, k):
    return list(np.argsort(mahalanobis(X))[:k])
`,
      solution: R`import numpy as np

def mahalanobis(X):
    X = np.asarray(X, dtype=float)
    ecart = X - X.mean(axis=0)
    inv = np.linalg.pinv(np.cov(X, rowvar=False))
    return np.sqrt(np.einsum("ij,jk,ik->i", ecart, inv, ecart))

def plus_anormaux(X, k):
    return [int(i) for i in np.argsort(-mahalanobis(X))[:k]]
`,
      tests: R`from scipy.spatial.distance import mahalanobis as ref_maha
rng = np.random.default_rng(0)
taille = rng.normal(170, 8, 300)
poids = 0.9 * (taille - 170) + rng.normal(70, 4, 300)
X = np.column_stack([taille, poids])
X = np.vstack([X, [[185.0, 55.0], [150.0, 95.0], [200.0, 100.0]]])   # deux combinaisons anormales, un géant cohérent
d = mahalanobis(X)
inv = np.linalg.inv(np.cov(X, rowvar=False))
print(np.allclose(d[:5], [ref_maha(x, X.mean(axis=0), inv) for x in X[:5]]))
print(plus_anormaux(X, 2), round(float(np.linalg.norm(X[302] - X.mean(axis=0)) > np.linalg.norm(X[300] - X.mean(axis=0))), 0))`,
      expected: "True\n[301, 300] 1.0",
      hint: "Écarts au centre, inverse de la covariance (np.linalg.pinv(np.cov(X, rowvar=False))), puis pour chaque ligne √(e · Σ⁻¹ · e) : np.einsum(\"ij,jk,ik->i\", e, inv, e) le fait d'un coup."
    }
  }
];
