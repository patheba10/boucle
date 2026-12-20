# Sprint 19.5

**Objectif** : apprendre à évaluer un modèle honnêtement, prévoir une série temporelle contre des références naïves, et finir le module par un projet de scoring de crédit mené comme en entreprise.

| Story | Points | Statut |
|-------|--------|--------|
| #252 IA-1d Machine Learning : évaluation, séries temporelles, mini-projet et entretien | 21 | Terminé |

## Conception

- **Chaque piège est démontré, pas affirmé.** La fuite par groupes (85 % annoncés, 54 % réels), le biais du meilleur score d'une grille (0,56 sur des données de hasard, 0,48 en validation imbriquée), la fuite par une moyenne glissante non décalée (erreur nulle), les probabilités cinq fois trop hautes d'un modèle pondéré : les extraits les produisent sous les yeux de l'apprenant.
- **Les résultats décevants restent dans les leçons.** Sur la météo de Seattle, aucun SARIMA ne bat nettement la prévision naïve saisonnière, et l'AIC finit par la choisir ; le boosting fait moins bien qu'une régression Ridge en walk-forward ; sur German Credit, trois modèles sont indiscernables. Chaque fois, la leçon explique ce qu'il faut en conclure.
- **German Credit.** Licence CC BY 4.0 vérifiée sur la page de l'UCI. Le site de l'UCI n'étant pas joignable depuis l'environnement de travail, le fichier original a été repris du paquet PyPI responsibly 0.1.2, qui le redistribue, et contrôlé (taille, nombre de lignes, proportions, moyennes publiées). Le script de préparation ne fait que traduire les codes ; les erreurs de codage connues du jeu sont signalées aux apprenants.
- **Les versions citées sont vérifiées.** scikit-learn 1.7.0 (`TunedThresholdClassifierCV`, `FrozenEstimator`, `custom_values` de `partial_dependence`), statsmodels 0.14.4 et patsy 1.0.1 (présents dans Pyodide 0.29.5), Optuna 5.1.0 et SHAP 0.54.1 (absents du navigateur : extraits non exécutés en ligne, mais exécutés en local avant d'en recopier les sorties), LIME 0.2.0.1.
- **Le fil rouge.** Le projet pj-ml-api devient la « plateforme de scoring de crédit assistée par IA », en 4 jalons, un par module ; le mini-projet est son jalon J1. L'identifiant est conservé ; les nouveaux jalons ne reprennent pas les coches de l'ancienne version.

## Journal

- 20 déc. : issue #252 ; 11 leçons, 21 exercices, jeu de données, fil rouge. Corrigés avant la PR : des extraits qui dépendaient du précédent (chaque extrait s'exécute seul : en-têtes communs ajoutés), un Naive Bayes dont l'AUC tombait à 0,58 sans mise à l'échelle (le lissage `var_smoothing` dépend de la plus grande variance ; la leçon l'explique désormais), deux sorties attendues mal calculées, une phrase sur le climat de 2015 remplacée par un fait mesuré dans les données, une référence juridique précisée (Loi canadienne sur les droits de la personne, directive 2004/113/CE), un exercice d'importance par permutation au seuil trop strict.
- 20 déc. : PR #253, CI verte au premier passage (avertissements filtrés d'office dans les tests des défis qui entraînent un modèle, comme prévu à la rétrospective précédente). Fusionnée ; version 0.65.0.

## Revue de sprint

21 points livrés sur 21. 11 leçons nouvelles et 2 déplacées, 10 défis, 35 quiz, 21 exercices. Le module 1 compte 40 leçons. Validation 1846 vérifications, 0 problème ; unitaires 216/216 ; e2e 51 réussis, 6 ignorés hors ligne.

## Rétrospective

**Ce qui a marché.** Prototyper chaque démonstration avant d'écrire le texte : plusieurs démonstrations prévues ne montraient rien (validation imbriquée sur une grille trop petite, fuite par une moyenne sur 7 jours) et ont été redessinées pour que l'effet soit net.

**À améliorer.** Quand une source n'est pas joignable, il faut documenter la provenance de la copie utilisée dès le premier commit, pas après coup.

**À essayer.** Pour le module 2 (deep learning), valider chaque extension de minikeras contre TensorFlow en CI avant d'écrire les leçons qui s'en servent.
