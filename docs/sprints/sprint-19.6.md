# Sprint 19.6

**Objectif** : donner au navigateur un Keras assez complet pour enseigner l'entraînement des réseaux profonds, prouver qu'il calcule comme TensorFlow, puis écrire le chapitre qui s'en sert.

| Story | Points | Statut |
|-------|--------|--------|
| #255 IA-2a Deep learning : minikeras étendu et entraînement des réseaux profonds | 13 | Terminé |

## Conception

- **Le plan du module 2** (18 leçons, deux de plus que l'estimation du plan, pour séparer la vision par ordinateur et la compression) se livre en cinq fragments :
  - 2a, entraîner un réseau profond (ce sprint) ;
  - 2b, architectures convolutives modernes (stride et padding, pooling global, API fonctionnelle et connexions résiduelles, détection et segmentation) ;
  - 2c, séquences (RNN, LSTM et GRU, plongements, attention) ;
  - 2d, modèles génératifs et graphes (autoencodeurs et VAE, GAN et diffusion, GNN) ;
  - 2e, pratique et projet (tf.data, TensorBoard et précision mixte, aperçu de PyTorch, élagage et distillation, mini-projet et jalon J2 du fil rouge).
- **L'infrastructure avant les leçons**, comme prévu à la rétrospective précédente. Chaque ajout à minikeras a été écrit à partir du code source de Keras 3.16 (ordre décroissance puis pas dans l'optimiseur, calcul du rappel ReduceLROnPlateau, formules des planifications), puis comparé numériquement : `tests/tf` construit le même modèle des deux côtés, avec les mêmes poids, et compare les poids après entraînement, l'historique et les taux d'apprentissage.
- **Deux écarts de fidélité trouvés par ces tests**, et corrigés : RMSprop mettait epsilon hors de la racine ; `fit` rapportait une passe d'inférence en fin d'époque au lieu de la moyenne des lots en mode entraînement. Un troisième écart n'en était pas un : avec un biais devant BatchNorm, le gradient de ce biais est nul au bruit d'arrondi près, et Adam amplifie ce bruit différemment en float32 et en float64. La leçon dl-23 en tire la bonne pratique (`use_bias=False` avant BatchNorm).
- **Les démonstrations valent dans les deux moteurs.** Chaque extrait a été exécuté avec minikeras et avec TensorFlow ; le texte ne cite que des ordres de grandeur communs aux deux. Le réseau profond de dl-21 a été passé de SGD à Adam : avec SGD et un taux de 0,1, ReLU échouait selon la graine, dans un moteur comme dans l'autre ; la leçon le dit.

## Journal

- 20 déc. : milestone 34, issue #255. Extension de minikeras, 32 tests de parité, test de gradients par différences finies ; vérificateur TensorFlow étendu aux tests des défis et aux exercices (deux comparaisons de sortie corrigées au passage : le vérificateur ne normalisait pas les fins de ligne comme le validateur).
- 20 déc. : 4 leçons, 8 exercices ; roadmap ML reliée aux leçons du cours. PR #256, CI verte au premier passage (25 vérifications TensorFlow, 32 tests de parité). Fusionnée ; version 0.66.0.

## Revue de sprint

13 points livrés sur 13. 4 leçons, 4 défis (dont 2 comparés à un vrai Keras par leurs tests), 12 quiz, 8 exercices. Validation 1871 vérifications, 0 problème ; unitaires 217/217 ; e2e 51 réussis, 6 ignorés hors ligne ; TensorFlow : 25 vérifications et 32 tests de parité.

## Rétrospective

**Ce qui a marché.** Lire le code source de Keras avant d'écrire chaque ajout, puis le tester contre Keras : deux écarts anciens de minikeras sont apparus, que les leçons existantes ne pouvaient pas révéler.

**À améliorer.** Les démonstrations d'entraînement varient d'un moteur et d'une graine à l'autre ; il faut les prototyper dans les deux moteurs avant d'écrire le texte, pas après.

**À essayer.** Pour 2b, tester l'API fonctionnelle et les connexions résiduelles par parité avant d'écrire la moindre leçon, avec une architecture ResNet minimale.
