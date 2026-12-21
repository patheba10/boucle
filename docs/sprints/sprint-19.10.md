# Sprint 19.10

**Objectif** : finir le module 2 par ce qu'un ingénieur ML fait en pratique (entraîner vite, lire du PyTorch, compresser un modèle) et par le jalon J2 du fil rouge : un réseau de neurones comparé honnêtement au modèle du jalon J1.

| Story | Points | Statut |
|-------|--------|--------|
| #267 IA-2e Deep learning : pratique, compression et jalon J2 | 13 | Terminé |

## Conception

- **Les extraits impossibles dans le navigateur ont tout de même été exécutés.** tf.data, la précision mixte, XLA et TensorBoard l'ont été avec TensorFlow 2.21 ; l'exemple PyTorch avec PyTorch 2.16. Ces environnements locaux ont été installés pour l'occasion, et les sorties citées dans les leçons viennent de ces exécutions. Deux faits ont été découverts ainsi, et sont enseignés : TensorFlow 2.21 n'installe plus TensorBoard ; TF Model Optimization 0.8.1 s'appuie sur `tf_keras` (Keras 2), d'après son propre code de compatibilité.
- **Le jalon J2 reprend exactement le cadre du J1** : même jeu de développement, mêmes plis (`StratifiedKFold(5, shuffle=True, random_state=0)`), même matrice de coûts, normalisation et vocabulaires appris pli par pli. Le réseau à plongements fait jeu égal avec la régression logistique (0,786–0,788 contre 0,792, pour un écart-type de 0,023). La leçon conclut qu'on garde la logistique, en citant l'étude de Grinsztajn et al. (2022) sur les données tabulaires.
- **Le défi PyTorch se fait sans PyTorch** : un autograd en Python pur (graphe, ordre topologique, accumulation des gradients). C'est ce que fait `backward()`, et c'est exécutable dans le navigateur.
- **Organisation** : pendant la CI de la release 0.69.0, le fragment 2e a été préparé dans un arbre de travail séparé (`git worktree`), puis rebranché sur `main` après la fusion.

## Journal

- 21 déc. : issue #267 ; 4 leçons, 8 exercices, 8 questions d'entretien ; roadmap et fil rouge reliés au jalon J2. Corrigés avant la PR : des probabilités affichées en float32 avec TensorFlow (17 chiffres), un texte sur la distillation aligné sur les deux moteurs, une sortie attendue d'exercice.
- 21 déc. : PR #268, CI verte au premier passage (vérification TensorFlow 60/60) ; fusionnée ; version 0.70.0. Milestone 34 clos.

## Revue de sprint

13 points livrés sur 13. 4 leçons, 4 défis, 12 quiz, 8 exercices. Validation 1951 vérifications, 0 problème ; unitaires 219/219 ; e2e 51 réussis, 6 ignorés hors ligne.

**Bilan du module 2** (sprints 19.6 à 19.10) : 18 leçons nouvelles (dl-21 à dl-38) ajoutées aux 20 existantes ; minikeras passe de 10 couches à 32, avec l'API fonctionnelle, 4 optimiseurs, 3 planifications et 2 rappels de taux, tous vérifiés par 60 tests de parité numérique avec Keras 3 ; 44 exercices ; le jalon J2 du fil rouge.

## Rétrospective

**Ce qui a marché.** Exécuter localement les extraits non exécutés dans le navigateur, comme prévu, a fait apparaître deux faits qu'aucune documentation lue de mémoire n'aurait donnés.

**À améliorer.** Le module 3 (LLM) ne pourra pas s'appuyer sur minikeras pour les transformers : il faudra décider tôt de ce qui est écrit en NumPy, de ce qui est simulé (le LLM factice prévu au plan) et de ce qui est seulement montré.

**À essayer.** Ouvrir le module 3 par un court document de conception (ce qui tourne dans le navigateur, ce qui ne tourne pas, comment c'est vérifié), validé avant la première leçon.
