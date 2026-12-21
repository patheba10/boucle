# Sprint 19.8

**Objectif** : exécuter dans le navigateur les réseaux de séquences (récurrents, plongements, attention), vérifiés contre TensorFlow, et enseigner ce qu'ils apportent par rapport aux modèles qui ignorent l'ordre.

| Story | Points | Statut |
|-------|--------|--------|
| #261 IA-2c Deep learning : séquences (RNN, LSTM, GRU, plongements, attention) | 13 | Terminé |

## Conception

- **Les équations de Keras, lues dans son code source.** L'ordre des portes (i, f, c, o pour le LSTM ; z, r, h pour le GRU), le biais d'oubli initialisé à 1, la variante `reset_after=True` du GRU et ses deux vecteurs de biais, l'ordre des poids d'une couche bidirectionnelle : tout est repris de Keras 3.16 et vérifié par la parité. Les tests comparent d'abord les sorties (poids copiés), puis les poids après entraînement.
- **Un écart documenté plutôt que masqué.** Avec Adam, TensorFlow traite le gradient d'une couche `Embedding` comme creux (`tf.IndexedSlices`) : les opérations d'Adam n'y mettent à jour les moments que pour les lignes vues. minikeras fait la mise à jour dense, comme Keras avec JAX ou PyTorch. Le test de parité des plongements utilise donc SGD (identique au bit près), et le test d'Adam porte sur un modèle sans plongement.
- **Une tâche où l'ordre décide.** Les avis générés de dl-30 et dl-31 sont construits pour qu'un sac de mots ne puisse pas réussir : quand « mais » apparaît, c'est la seconde moitié qui compte. Les résultats (sac de mots et auto-attention sans position vers 0,84, réseaux récurrents et attention avec position à 1,0) se reproduisent dans les deux moteurs.
- **Ce qui n'a pas marché, et ce qu'on a gardé.** La tâche classique de « mémoire longue » (retenir la première valeur d'une séquence bruitée) donnait des résultats instables d'un moteur et d'une graine à l'autre, et même un RNN simple meilleur qu'un LSTM. Elle a été remplacée par des démonstrations directes du mécanisme : la norme de ∂h_t/∂h_0 sur 60 pas, et la part d'information conservée selon la porte d'oubli. Sur la température de Seattle, LSTM et GRU font jeu égal avec une régression linéaire ; la leçon le dit.

## Journal

- 21 déc. : issue #261. Extension de minikeras, 12 tests de parité, test de gradients dans le temps ; 4 leçons, 8 exercices, étape de roadmap. Corrigés avant la PR : une sortie attendue arrondie, un texte sur la jacobienne qui ne correspondait pas aux valeurs calculées, une entrée inutilisée refusée alors que Keras l'accepte, l'absence de contrôle de dimension qui empêchait un exercice d'échouer comme avec Keras.
- 21 déc. : PR #262, CI verte au premier passage (vérification TensorFlow 50/50, parité 60/60). Fusionnée ; version 0.68.0.

## Revue de sprint

13 points livrés sur 13. 4 leçons, 4 défis (tous comparés à une vraie couche Keras ou à un résultat exact), 12 quiz, 8 exercices. Validation 1914 vérifications, 0 problème ; unitaires 219/219 ; e2e 51 réussis, 6 ignorés hors ligne.

## Rétrospective

**Ce qui a marché.** Comparer les couches récurrentes sortie par sortie avant tout entraînement : les sept réglages étaient justes du premier coup, et le seul écart d'entraînement a été isolé en une itération (SGD exact, Adam différent sur les seules lignes de plongement).

**À améliorer.** Plusieurs démonstrations ont été essayées avant d'en trouver une qui montre un effet net et reproductible. Il faut prévoir ce temps de prototypage dans l'estimation des fragments.

**À essayer.** Pour 2d (modèles génératifs), fixer d'abord ce que chaque démonstration doit montrer, puis choisir la plus petite donnée qui le montre dans les deux moteurs.
