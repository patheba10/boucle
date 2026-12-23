# Sprint 19.4

**Objectif** : enseigner les méthodes d'ensemble et l'apprentissage non supervisé, chaque algorithme recodé puis comparé à sa bibliothèque.

| Story | Points | Statut |
|-------|--------|--------|
| #249 IA-1c Machine Learning : méthodes d'ensemble et non supervisé | 13 | Terminé |

## Conception

- **Recoder puis comparer.** Chaque défi refait le cœur d'un algorithme et le confronte à la bibliothèque : bagging et part hors sac, gradient boosting sur les résidus, prédictions hors pli du stacking contre `cross_val_predict`, Lloyd contre `KMeans`, types de points de DBSCAN, une étape d'EM, PCA par SVD, distance de Mahalanobis.
- **Les bibliothèques du navigateur.** XGBoost 2.1.4 et LightGBM 4.6.0 sont dans Pyodide 0.29.5 : leurs défis tournent dans la page, et la CI les installe aux mêmes versions. CatBoost et UMAP n'y sont pas ; les leçons donnent leur API et la commande d'installation, sans les exécuter.
- **La comparaison récapitulative sur les prêts**, prévue à la rétrospective précédente : la régression logistique (AUC 0,764) y bat les forêts, le boosting et le stacking, parce que le générateur des données est presque additif. La leçon l'explique au lieu de présenter le boosting comme toujours meilleur.

## Journal

- 20 déc. : issue #249 ; reprise de sk-06, 8 leçons, 13 exercices. Corrigés avant la PR : un arrêt précoce qui ne se déclenchait jamais (bruit d'étiquettes ajouté à l'exemple), une segmentation qui prenait la médiane d'un taux de défaut, deux textes à aligner sur les sorties (stacking, liaison simple), une Isolation Forest qui ne trouvait que 2 erreurs sur 9 (la leçon montre désormais l'effet du choix des variables), deux exercices dont la ligne fautive ne changeait pas la sortie.
- 20 déc. : PR #250. La parité navigateur a refusé mc-18 : dans Pyodide, KMeans écrit un avertissement que le harness mêle à la sortie. Avertissements filtrés dans les tests du défi ; CI verte, fusionnée ; version 0.64.0.

## Revue de sprint

13 points livrés sur 13. 8 leçons nouvelles et 1 reprise, 9 défis, 13 exercices. Validation 1787 vérifications, 0 problème ; unitaires 216/216 ; e2e 51 réussis, 6 ignorés hors ligne, 57 réussis en CI.

## Rétrospective

**Ce qui a marché.** La règle ajoutée au validateur (la ligne fautive doit changer la sortie) a attrapé deux exercices qui n'enseignaient rien.

**À améliorer.** La parité navigateur ne tourne qu'en CI pour les cours qui importent numpy ; un avertissement propre à Pyodide n'apparaît qu'à ce moment-là.

**À essayer.** Dans la dernière livraison du module (évaluation, séries temporelles), filtrer d'office les avertissements dans les tests des défis qui entraînent un modèle.
