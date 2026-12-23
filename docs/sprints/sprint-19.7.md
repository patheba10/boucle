# Sprint 19.7

**Objectif** : permettre au navigateur d'exécuter des architectures qui ne sont pas des files de couches (branches, connexions résiduelles, encodeur-décodeur), et enseigner les architectures convolutives modernes.

| Story | Points | Statut |
|-------|--------|--------|
| #258 IA-2b Deep learning : architectures convolutives et API fonctionnelle | 13 | Terminé |

## Conception

- **L'API fonctionnelle reproduit l'ordre des couches de Keras.** `model.layers` et `get_weights()` suivent l'ordre calculé par `keras.src.ops.function.map_graph` : parcours en profondeur depuis la sortie, couches rangées par profondeur décroissante puis par ordre de visite. C'est ce qui permet de copier les poids d'un modèle Keras dans minikeras ; le test de parité à deux entrées (où Keras range une branche avant l'autre) le vérifie.
- **Les conventions de TensorFlow, pas seulement ses formules.** En « same », les zéros en trop vont après ; la moyenne en « same » ignore les cases de remplissage ; le gradient du max va au premier maximum. Chaque point est couvert par un test de parité.
- **Une limite assumée** : une couche ne peut être appelée qu'une fois dans un modèle fonctionnel (pas de couches partagées). minikeras lève une erreur explicite, et la leçon dl-26 le signale.
- **Les démonstrations ont été cherchées jusqu'à ce qu'elles montrent quelque chose de net dans les deux moteurs.** Des blocs résiduels sans normalisation explosaient, et donc ne démontraient rien. Avec des blocs pré-normalisés (comme dans un transformer), 51 couches denses donnent environ 0,1 sans la connexion et 0,91 à 0,96 avec, à paramètres identiques.
- **Outils cités vérifiés à la source** : ultralytics 8.4.251 (paquet PyPI inspecté) fournit YOLO26, de bout en bout, sans NMS (`end2end: True`, 2,6 millions de paramètres en version n), ainsi que YOLO11. Sa licence AGPL-3.0 est signalée.

## Journal

- 20 déc. : issue #258. Extension de minikeras, 16 tests de parité, test de gradients ; 3 leçons, 6 exercices. Corrigés avant la PR : deux sorties attendues (un champ récepteur mal additionné, une NMS au seuil 0), un texte sur le pooling global qui sous-estimait sa perte sur de petites images, un contrôle de formes ajouté à Add et Concatenate pour qu'un exercice échoue comme avec Keras.
- 21 déc. : la vérification TensorFlow locale dépassant 10 minutes, le délai du job CI passe de 20 à 30 minutes. PR #259, CI verte au premier passage ; fusionnée ; version 0.67.0.

## Revue de sprint

13 points livrés sur 13. 3 leçons, 3 défis, 9 quiz, 6 exercices. Validation 1890 vérifications, 0 problème ; unitaires 218/218 ; e2e 51 réussis, 6 ignorés hors ligne ; TensorFlow : 37 vérifications et 48 tests de parité.

## Rétrospective

**Ce qui a marché.** Écrire les tests de parité avant les leçons, comme prévu : l'ordre des couches du modèle fonctionnel, le point le plus fragile, a été réglé avant d'écrire la première leçon.

**À améliorer.** Les extraits d'entraînement des leçons rallongent la vérification TensorFlow ; il faudra surveiller la durée du job.

**À essayer.** Pour 2c (séquences), comparer les couches récurrentes pas de temps par pas de temps avec Keras, avant tout entraînement.
