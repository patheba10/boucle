# Sprint 19.9

**Objectif** : enseigner les modèles qui génèrent des données (autoencodeurs, VAE, GAN, diffusion) et ceux qui apprennent sur des graphes, avec des démonstrations exécutables dans le navigateur.

| Story | Points | Statut |
|-------|--------|--------|
| #264 IA-2d Deep learning : modèles génératifs et graphes | 8 | Terminé |

## Conception

- **Ce que chaque démonstration doit montrer, fixé d'abord** (comme prévu à la rétrospective précédente). Autoencodeur : la comparaison honnête avec la PCA, et la détection d'anomalies par reconstruction. VAE : la forme fermée de la KL, vérifiée par Monte-Carlo avec la reparamétrisation. GAN : la dynamique d'un jeu à deux joueurs, sur un exemple à cinq paramètres écrit à la main. Diffusion : la formule du bruitage et le pas inverse, avec un débruiteur Keras ordinaire. GNN : le passage de messages, sur un graphe réel où le graphe porte toute l'information.
- **Pas d'extension de minikeras.** Toutes les démonstrations utilisent des couches déjà vérifiées. Le VAE complet demanderait une sous-classe de `keras.Model` avec `train_step`, que minikeras ne gère pas : la leçon le dit et renvoie à l'exemple officiel de keras.io.
- **Données** : le club de karaté de Zachary est fourni par networkx (3.4.2, la version de Pyodide 0.29.5), ajouté aux dépendances de la CI. Versions des bibliothèques de GNN citées (PyTorch Geometric 2.8.1, TF-GNN 1.0.3, Spektral 1.3.1) vérifiées sur PyPI.
- **Résultats rapportés tels quels.** Avec un code de 2 dimensions, l'autoencodeur fait moins bien que la PCA. L'écart-type produit par le GAN oscille sans se fixer. Le modèle de diffusion génère des points quatre fois plus près des demi-lunes que le bruit de départ, sans être parfait.
- **Correction d'un test instable** observé après la 0.68.0 : `scripts/precache.mjs` parcourait `__pycache__`, où Python écrit des fichiers temporaires pendant les tests ; il n'y descend plus.

## Journal

- 21 déc. : issue #264 ; 3 leçons, 6 exercices, étape de roadmap ; correction de précache. Corrigés avant la PR : un test du défi de diffusion qui supposait un bruitage complet après 50 pas (√ᾱ₄₉ ≈ 0,04, pas 0), un exercice d'autoencodeur trop court pour que la ligne fautive change la sortie.
- 21 déc. : PR #265, CI verte au premier passage (vérification TensorFlow 54/54) ; fusionnée ; version 0.69.0.

## Revue de sprint

8 points livrés sur 8. 3 leçons, 3 défis, 9 quiz, 6 exercices. Validation 1931 vérifications, 0 problème ; unitaires 219/219 ; e2e 51 réussis, 6 ignorés hors ligne.

## Rétrospective

**Ce qui a marché.** Choisir d'abord ce qu'une démonstration doit prouver a évité les essais à l'aveugle du sprint précédent : chaque démonstration a marché du premier ou du deuxième coup, dans les deux moteurs.

**À améliorer.** Les sorties des démonstrations d'entraînement changent d'un moteur à l'autre au deuxième chiffre ; le texte doit citer des fourchettes, et il faut le relire contre les deux sorties.

**À essayer.** Pour 2e, exécuter les extraits TensorFlow et PyTorch non exécutés dans le navigateur dans de vrais environnements locaux avant d'en recopier les sorties.
