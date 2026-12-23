# Changelog

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Versions [SemVer](https://semver.org/lang/fr/).

## [Non publié]

## [0.83.2] — 2026-12-23

### Corrigé
- Déploiement : une barre finale ou un espace dans `SUPABASE_URL` ou `SUPABASE_ANON_KEY` ne bloque plus la publication sur GitHub Pages.

## [0.83.1] — 2026-12-23

Sprint 19.24 : les comptes sont en service.

### Ajouté
- **Comptes en service** avec la connexion GitHub : la progression suit d'un appareil à l'autre. Base Supabase au Canada.
- Le workflow CI se relance à la main (**Run workflow**), par exemple après un changement de variable.

### Corrigé
- Page de connexion : un fournisseur pas encore activé dans Supabase (Google) n'a plus de bouton ; il menait à une page d'erreur.
- `docs/comptes.md` : nouveau nom du champ chez GitHub (« Redirect URI »), adresses Vercel exactes, mise en pause du forfait gratuit.

## [0.83.0] — 2026-12-23

Sprint 19.23 : deuxième série de schémas et plan à jour.

### Ajouté
- **Dix-neuf schémas** (#315), 39 au total. Réseaux : DNS, connexion TCP, couches TCP/IP, sous-réseaux. Conteneurs : couches et réseau Docker, architecture, mise à jour et Ingress de Kubernetes. CI/CD et cloud : pipeline, blue/green et canary, VPC. IA : validation croisée, neurone, rétropropagation, convolution, attention, RAG, cycle MLOps.
- Leçon lx-16 : ce qui se passe avant la première ligne de HTTP (résolution DNS, puis ouverture de la connexion TCP).

### Modifié
- **PLAN.md** (#315) : étapes 10 à 14 (confort et comptes, cours DevOps, robotique et Rust, section IA, fin de l'audit) et ce qui reste ouvert.
- Audit : schémas terminés (#8) ; vrai compilateur C++ (#15) et éditeur (#18) écartés, le C et le C++ se pratiquant dans VS Code.

## [0.82.0] — 2026-12-23

Sprint 19.22 : les points restants de l'audit, hors C++ et éditeur.

### Ajouté
- **Vingt schémas dans la théorie** (#312) : mémoire et pointeurs, Git, circuits. Couleurs du thème, lisibles sur téléphone, description pour les lecteurs d'écran ; les graphes Git viennent du simulateur.
- **Mesure d'usage** (#308) : pages vues anonymes sur le site Vercel seulement, sans cookie, « Do Not Track » et Global Privacy Control respectés ; politique de confidentialité mise à jour. Le site GitHub Pages ne mesure rien.
- Test de bout en bout qui chronomètre dans Pyodide les extraits les plus lourds.

### Modifié
- **Le terminal Git utilise le shell du terminal Linux** (#306) : `cd`, `mkdir`, `grep`, tuyaux, variables et boucles y fonctionnent ; `.git` est visible.
- **Validation cinq fois plus rapide** (#304) : un interpréteur Python gardé ouvert, un processus neuf par programme, travail réparti sur les cœurs (473 s à 76–91 s sur 2 cœurs).

### Corrigé
- Un programme qui n'importe que `keras` bloquait 20 s dans le navigateur : NumPy n'était pas chargé, et l'erreur ne remontait pas.
- Extraits trop lents pour le navigateur : mc-17 (21 s avec CPython), dl-25, dl-26, dl-27 et mc-26 allégés, mêmes conclusions (#310).

## [0.81.0] — 2026-12-22

Sprint 19.21 : dernière partie du module MLOps, « gouverner ». Le cours « MLOps : du modèle à la production » est complet (13 leçons), et le jalon J4 du fil rouge est relié à ses leçons.

### Ajouté
- **Leçons mlops-11 à mlops-13** (#301) : fiche du modèle générée à chaque entraînement ; équité par tranche d'âge (taux d'accord, égalité des chances, parité prédictive, avec intervalles) et coût chiffré d'un seuil par groupe ; repères réglementaires (RGPD article 22, Loi 25 article 12.1, règlement européen sur l'IA : scoring de crédit à haut risque, obligations applicables au 2 décembre 2027 depuis le règlement (UE) 2026/1744) et vérification complète du jalon J4. 6 exercices.
- **Service de crédit** : `fiche_modele.py`, exécuté par la CI ; taux d'accord par tranche d'âge dans les métriques ; test de complétude de la fiche.

### Modifié
- Jalon J4 du fil rouge relié à la leçon mlops-13 ; l'environnement de vérification MLflow épingle FastAPI, Starlette, pydantic, joblib et httpx2 aux versions du service.

## [0.80.0] — 2026-12-22

Sprint 19.20 : troisième partie du module MLOps, « surveiller ».

### Ajouté
- **Leçons mlops-07 à mlops-10** (#298) : journaux structurés, latence par percentiles, objectif de service et budget d'erreur ; dérive des données (PSI numérique et catégoriel, test de Kolmogorov-Smirnov, taille d'effet contre p-valeur) ; dérive de concept (étiquettes tardives et limitées aux dossiers acceptés, calibration par cohorte avec intervalle de Wilson) ; règles d'alerte avec persistance et repos, recalibration du logit évaluée sur une période suivante. 8 exercices.
- `scripts/copier_service_mlops.py` : recopie les fichiers du service de crédit dans les leçons.

### Modifié
- Le service de `exemples/service-credit` écrit une ligne de journal JSON par requête (route, statut, latence, version du modèle, jamais le dossier) ; uvicorn tourne sans son journal d'accès ; le job CI vérifie la ligne dans les journaux du conteneur.

## [0.79.0] — 2026-12-22

Sprint 19.19 : deuxième partie du module MLOps, « servir et tester ».

### Ajouté
- **Leçons mlops-04 à mlops-06** (#295) : servir le modèle de crédit derrière une API FastAPI (validation pydantic, catégories contrôlées contre la fiche du modèle, décision au seuil de coût, version, point de santé) ; tester un modèle (contrat de l'API, tests directionnels et d'invariance, performance minimale, reproductibilité) ; conteneuriser (Dockerfile, utilisateur non root, point de santé) et intégrer en continu avec une porte de qualité. 6 exercices.
- **`exemples/service-credit`** : le service réel des leçons (entraînement, API, tests pytest, Dockerfile, porte de qualité), avec des dépendances épinglées et auditées.
- **Job CI « Construire et tester le service de crédit »** : entraîne le modèle, passe la porte de qualité et les tests, construit l'image Docker, la démarre et l'interroge. Un test unitaire vérifie que le code des leçons est identique aux fichiers du service.

### Modifié
- Le modèle du service exclut la variable « téléphone » : le test d'invariance de mlops-05 montre qu'elle changeait 10 % des décisions (coût de validation 0,510 → 0,535).

## [0.78.0] — 2026-12-22

Sprint 19.18 : première partie du module MLOps de la section IA, « suivre et versionner ».

### Ajouté
- **Cours « MLOps : du modèle à la production », leçons mlops-01 à mlops-03** (#292) : reproductibilité (graines, environnement, empreinte des données identique à celle de DVC) ; suivi d'expériences avec MLflow sur le fil rouge German Credit (runs, paramètres, métriques, étiquettes, recherche) ; registre de modèles (versions, alias champion et challenger, promotion avec marge, retour arrière). 6 exercices, nœud « MLOps » de la roadmap IA relié aux leçons.
- **miniflow** : le sous-ensemble de MLflow dont le cours a besoin, en Python pur, chargé dans le navigateur à la place de MLflow.
- **Job CI « Vérifier le code MLflow »** : défis, extraits et exercices rejoués avec MLflow 3.19 (mêmes sorties attendues), et test de contrat : miniflow n'utilise que des fonctions, méthodes et arguments qui existent dans MLflow.

### Sécurité
- `requirements-mlflow.txt` ajouté à l'audit des dépendances ; exception justifiée pour Pillow 13.0.0 (CVE-2026-137940, sans correctif), installé avec MLflow pour le seul job de vérification.

## [0.77.0] — 2026-12-22

Sprint 19.17 : dernière livraison du module 3 de la section IA. Le cours « LLM et IA générative » est complet (26 leçons).

### Ajouté
- **Leçons llm-24 à llm-26** (#289) : évaluer une application de LLM (jeu d'évaluation, incertitude et bootstrap apparié, LLM juge et kappa de Cohen) ; intégrer un LLM dans un service (FastAPI, reprises bornées, réponse dégradée, cache, coût, journaux) ; mini-projet et jalon J3 du fil rouge (contributions exactes d'une régression logistique sur German Credit, règle citée par le RAG, contrôle des chiffres non sourcés) avec les questions d'entretien du fragment.
- 6 exercices ; le jalon J3 du projet fil rouge et l'étape « Applications LLM » de la roadmap ML renvoient aux nouvelles leçons.

### Corrigé
- llm-20 : la note de service citée pour une voiture neuve l'est avec ou sans mise en tête des notes de service (un effet du rédacteur factice) ; la leçon disait que la mise en tête en était la cause.

## [0.76.0] — 2026-12-22

Sprint 19.16 : troisième livraison du fragment 3c du module 3.

### Ajouté
- **Leçons du cours LLM sur les agents et la sécurité** (#286) : llm-21 (appels d'outils et boucle d'agent), llm-22 (MCP : les messages JSON-RPC du protocole, le SDK officiel), llm-23 (hallucinations, garde-fous et injection de prompt, avec une injection indirecte démontrée puis bloquée dans le code).
- 6 exercices ; test de contrat des messages MCP contre le SDK mcp 2.4.0, épinglé dans `requirements-api.txt`.

### Modifié
- boucle_llm : enchaîne plusieurs outils (il appelle celui dont il sait remplir les arguments obligatoires avec ce que contient la conversation), et extrait une adresse électronique pour un argument texte.

## [0.75.0] — 2026-12-22

Sprint 19.15 : deuxième livraison du fragment 3c du module 3.

### Ajouté
- **Leçons RAG du cours LLM** (#283) : llm-19 (découpage ; recherche par TF-IDF, BM25, n-grammes de caractères, LSA et fusion de classements, mesurée en succès@k et MRR ; encodeur de phrases et cross-encoder) et llm-20 (contexte et citations vérifiées, hiérarchie des textes par les métadonnées, abstention, évaluation de bout en bout).
- Jeux de données `politique-credit.txt` (politique de crédit automobile fictive, 33 sections, avec une annexe périmée et une note de service) et `politique-qr.json` (25 questions de référence).
- 4 exercices ; sentence-transformers 6.3.0 dans `requirements-api.txt`.

### Modifié
- boucle_llm : pour répondre à partir d'un contexte, recopie le passage entier où les mots de la question reviennent le plus souvent, avec sa source (et non plus une seule phrase).

## [0.74.0] — 2026-12-22

Sprint 19.14 : première livraison du fragment 3c du module 3 (« Construire avec un LLM »).

### Ajouté
- **boucle_llm** (#280) : un LLM factice, déterministe et sans réseau, dont l'interface est celle du SDK Python d'Anthropic 2.23.0 (`messages.create`, blocs de contenu, `stop_reason`, `usage`, erreurs 400, 429 et 529, délais). Ses réponses viennent de règles simples (remplir un schéma JSON, choisir une étiquette, appeler un outil, répondre à partir d'un contexte), avec des pannes simulées et le mini-GPT du cours pour le texte libre. Chargé par le worker Python.
- Test de contrat avec le SDK anthropic dans le job « Vérifier les API citées » ; anthropic 2.23.0 et pytest dans `requirements-api.txt`.
- **Leçon llm-18 « Prompts et sorties structurées »** : consigne et délimiteurs, schéma pydantic imposé puis validé, refus des sorties incomplètes, reprises bornées sur les erreurs passagères ; 2 exercices.

### Modifié
- llm-15 et llm-17 : dans le SDK Python d'Anthropic 2.x, `temperature`, `top_p` et `top_k` ne font plus partie de `messages.create`, et les modèles Claude récents refusent les valeurs autres que celles par défaut ; les leçons le disent.

## [0.73.0] — 2026-12-21

Sprint 19.13 : troisième livraison du module 3 de la section IA ; le fragment 3b est complet.

### Ajouté
- **Cours LLM, chapitre « Faire tourner un LLM »** (#277) : quantification (par tenseur, par canal, par groupes) et distillation, mesurées sur le mini-GPT ; stratégies de décodage (glouton, température, top-k, top-p, faisceau, décodage spéculatif) ; service d'un LLM (cache KV, préremplissage et décodage, lots continus, PagedAttention, débit, mémoire et coût) ; questions d'entretien des fragments 3a et 3b.
- 6 exercices ; étape « LLM : inférence et service » de la roadmap ML.

## [0.72.0] — 2026-12-21

Sprint 19.12 : deuxième livraison du module 3 de la section IA.

### Ajouté
- **Cours LLM, chapitre « Entraîner un LLM »** (#274) : pré-entraînement (chaîne de données, déduplication exacte et MinHash, empaquetage, échauffement et cosinus) ; affinage sur des instructions et perte masquée ; alignement sur des préférences (modèle de récompense, RLHF, DPO) ; affinage efficace (LoRA, QLoRA, PEFT).
- 8 exercices ; étape « LLM : entraînement » de la roadmap ML.
- trl 1.20.0, peft 0.22.0, accelerate 1.16.0 et datasets 5.2.0 dans `requirements-api.txt`, pour le job « Vérifier les API citées ».

### Sécurité
- CVE-2026-92786 (lightgbm jusqu'à 4.7.0, sans correctif publié), signalée pendant le sprint : exception justifiée dans l'audit et dans SECURITY.md. La faille demande de charger un fichier de modèle forgé, ce que Boucle ne fait jamais.

## [0.71.0] — 2026-12-21

Sprint 19.11 : première livraison du module 3 de la section IA (milestone « IA · Module 3 : LLM »).

### Ajouté
- **Cours « LLM et IA générative », chapitre « Fondations »** (#271) : modèles de langage et perplexité ; tokenisation BPE et ses variantes ; plongements (word2vec) ; attention multi-têtes et masque causal ; encodages de position et RoPE ; bloc transformer (pré-normalisation, RMSNorm, SwiGLU) ; BERT, GPT et T5 ; un mini-GPT entraîné sur les leçons de Boucle ; lois d'échelle et dimensionnement (calcul, mémoire, cache KV).
- 20 exercices ; étape « LLM : fondations » de la roadmap ML ; le cours rejoint le groupe « Données et IA ».
- Jeux de données `corpus-boucle.txt` (texte des leçons) et `minigpt-boucle.txt` (poids du mini-GPT), produits par `scripts/extraire_corpus.mjs` et `scripts/entrainer_minigpt.py`.
- minikeras : couche `MultiHeadAttention` (masque causal, `value_dim`, `use_bias`, `output_shape`, `return_attention_scores`) et pertes par position (sorties `(lot, T, classes)`), vérifiées contre Keras 3.16.
- Job CI « Vérifier les API citées » (`scripts/verifier_api.py`, `requirements-api.txt`) : les extraits non exécutés du cours LLM sont vérifiés aux versions épinglées de transformers, tokenizers et tiktoken.

### Modifié
- minikeras : les journaux de `fit` et le dictionnaire de `evaluate(return_dict=True)` sont rangés par ordre alphabétique, comme dans Keras 3 ; GELU est environ trois fois plus rapide (erf vectorisée).
- Document de conception du module 3 : mesures du fragment 3a et repli sur des poids entraînés hors ligne.

## [0.70.0] — 2026-12-21

Sprint 19.10 : dernière livraison du module 2 de la section IA ; le milestone « IA · Module 2 : Deep learning » est clos.

### Ajouté
- **Cours Deep learning, chapitre « Pratique et projet »** (#267) : entraîner efficacement (taille des lots, tf.data, TensorBoard, GPU, précision mixte) ; aperçu de PyTorch ; compression (élagage, distillation) ; mini-projet réseau tabulaire sur German Credit, jalon J2 du fil rouge.
- 8 exercices ; questions d'entretien du module 2 dans la leçon d'entretien du cours.

### Modifié
- La leçon d'entretien devient « Questions d'entretien : deep learning » et couvre tout le cours.
- Le fil rouge « Plateforme de scoring de crédit assistée par IA » et la roadmap ML pointent vers le jalon J2.
- minikeras : `model.inputs` et `model.outputs` sur les modèles fonctionnels.

## [0.69.0] — 2026-12-21

Sprint 19.9 : quatrième livraison du module 2 de la section IA.

### Ajouté
- **Cours Deep learning, chapitre « Modèles génératifs et graphes »** (#264) : autoencodeurs et autoencodeurs variationnels ; GAN et modèles de diffusion ; réseaux de neurones sur graphes.
- 6 exercices ; étape « Modèles génératifs et graphes » de la roadmap ML.
- networkx 3.4.2 (version de Pyodide 0.29.5) dans les dépendances de la CI.

### Corrigé
- Le test de la liste de précache échouait parfois en CI : le parcours de `public/` descendait dans `__pycache__`, où Python écrit des fichiers temporaires pendant les tests.

## [0.68.0] — 2026-12-21

Sprint 19.8 : troisième livraison du module 2 de la section IA.

### Ajouté
- **Cours Deep learning, chapitre « Séquences »** (#261) : réseaux récurrents ; LSTM et GRU ; plongements et classification de texte ; mécanisme d'attention.
- **minikeras** : Embedding, SimpleRNN, LSTM, GRU, Bidirectional, GlobalAveragePooling1D, GlobalMaxPooling1D et Attention, avec la rétropropagation dans le temps ; initialiseur orthogonal.
- 12 tests de parité minikeras / Keras de plus (60) ; 8 exercices ; étape « Séquences » de la roadmap ML.

### Modifié
- minikeras nomme les couches comme Keras, accepte une entrée inutilisée dans un modèle fonctionnel et refuse, comme Keras, une couche récurrente qui ne reçoit pas de séquence.
- La vérification TensorFlow de la CI installe aussi pandas.

## [0.67.0] — 2026-12-21

Sprint 19.7 : deuxième livraison du module 2 de la section IA.

### Ajouté
- **Cours Deep learning, chapitre « Architectures convolutives »** (#258) : pas, remplissage, champ récepteur et pooling global ; API fonctionnelle et connexions résiduelles (ResNet) ; détection d'objets (IoU, NMS, YOLO) et segmentation (U-Net).
- **minikeras** : API fonctionnelle (`keras.Model`, plusieurs entrées) ; couches Add, Concatenate, AveragePooling2D, GlobalAveragePooling2D, GlobalMaxPooling2D, UpSampling2D ; convolutions et pooling avec pas et remplissage généraux.
- 16 tests de parité minikeras / Keras de plus (48), dont un ResNet minimal ; 6 exercices.

### Modifié
- Roadmap ML : l'étape « CNN et transformers » est reliée aux nouvelles leçons.
- CI : délai du job TensorFlow porté à 30 minutes.

## [0.66.0] — 2026-12-20

Sprint 19.6 : première livraison du module 2 de la section IA (milestone « IA · Module 2 : Deep learning »).

### Ajouté
- **Cours Deep learning, chapitre « Entraîner un réseau profond »** (#255) : initialisation et gradients qui disparaissent ; optimiseurs et planification du taux d'apprentissage ; BatchNorm et LayerNorm ; décroissance des poids et augmentation de données.
- **minikeras** : activations GELU, SiLU, ELU et leaky ReLU ; initialiseurs ; couches Activation, BatchNormalization, LayerNormalization, RandomFlip et GaussianNoise ; AdamW, Nesterov, décroissance des poids et écrêtage du gradient sur tous les optimiseurs ; planifications du taux d'apprentissage ; rappels LearningRateScheduler et ReduceLROnPlateau.
- Tests de parité numérique entre minikeras et Keras 3 (`tests/tf`), dans le job TensorFlow de la CI.
- 8 exercices du cours Deep learning, dont 4 « ligne fautive ».

### Modifié
- minikeras calcule la perte et les métriques d'entraînement de `fit` comme Keras (moyenne des lots, en mode entraînement), et RMSprop place epsilon sous la racine, comme Keras 3.
- Le vérificateur TensorFlow couvre aussi les défis dont seuls les tests utilisent Keras, et les exercices courts.
- Roadmap ML : les étapes « Réseaux de neurones » et « CNN et transformers » sont reliées aux leçons du cours.

## [0.65.0] — 2026-12-20

Sprint 19.5 : dernière livraison du module 1 de la section IA ; le milestone « IA · Module 1 : Machine Learning » est clos.

### Ajouté
- **Cours Machine Learning, section Évaluation et validation** (#252) : métriques de régression ; courbes ROC et précision-rappel, log-loss et seuil selon les coûts ; calibration ; stratégies de validation croisée (groupes, temps, imbriquée) ; recherche d'hyperparamètres (grille, aléatoire, halving, Optuna) ; interprétabilité (permutation, dépendance partielle, SHAP).
- **Section Séries temporelles** (statsmodels 0.14.4) : stationnarité, autocorrélation et décomposition ; ARIMA et SARIMA contre les prévisions naïves ; variables de retard et validation walk-forward.
- **Section Projet et entretien** : mini-projet de scoring de crédit sur German Credit, avec sa matrice de coûts ; questions d'entretien sur tout le module.
- Jeu de données `german_credit.csv` (UCI, CC BY 4.0), construit à partir du fichier original par un script documenté.
- Roadmap ML : nouvelle étape « Séries temporelles ».
- 21 exercices, dont 11 « ligne fautive ».
- Dépendances de la CI : statsmodels 0.14.4 et patsy 1.0.1, aux versions de Pyodide 0.29.5.

### Modifié
- sk-03 et sk-05 rejoignent la section Évaluation et validation.
- Le projet « Du jeu de données à l'API de prédiction surveillée » devient le fil rouge de la section IA, « Plateforme de scoring de crédit assistée par IA », en 4 jalons (ML, deep learning, LLM, MLOps). Les jalons cochés de l'ancienne version ne sont pas repris.
- Roadmap ML : l'étape « Évaluation et validation » est reliée à 11 leçons.

## [0.64.0] — 2026-12-20

Sprint 19.4 : troisième livraison du module 1 de la section IA (milestone « IA · Module 1 : Machine Learning »).

### Ajouté
- **Cours Machine Learning, section Méthodes d'ensemble** (#249) : boosting (AdaBoost, gradient boosting codé à la main) ; XGBoost, LightGBM, CatBoost et HistGradientBoosting avec arrêt précoce ; stacking et comparaison récapitulative des modèles sur les prêts.
- **Section Apprentissage non supervisé** : k-means ; clustering hiérarchique et DBSCAN ; mélanges gaussiens et EM ; PCA, t-SNE et UMAP ; détection d'anomalies (Isolation Forest, Mahalanobis, LOF).
- 13 exercices, dont 10 « ligne fautive ».
- Dépendances de la CI : xgboost 2.1.4 et lightgbm 4.6.0, aux versions de Pyodide 0.29.5.

### Modifié
- sk-06 devient « Bagging et forêt aléatoire » : bootstrap, score hors sac, décorrélation par `max_features`, importance par impureté contre importance par permutation ; nouveau défi.
- Roadmap ML : nouvelle étape « Apprentissage non supervisé » ; l'étape « Apprentissage supervisé » reçoit les trois leçons d'ensembles.

## [0.63.0] — 2026-12-20

Sprint 19.3 : deuxième livraison du module 1 de la section IA (milestone « IA · Module 1 : Machine Learning »).

### Ajouté
- **Cours Machine Learning, section Modèles linéaires** (#246) : régression linéaire (moindres carrés, R², RMSE, coefficients) ; descente de gradient batch, stochastique et par mini-lots ; régularisation Ridge, Lasso, ElasticNet ; régression logistique et softmax.
- **Section Autres modèles** : Naive Bayes ; SVM (marge, perte charnière, noyaux) ; arbres de décision (Gini, entropie, élagage).
- 15 exercices, dont 9 « ligne fautive ».

### Modifié
- sk-02 devient « Les k plus proches voisins (k-NN) » : théorie, choix de k, malédiction de la dimension, deux quiz de plus.
- Roadmap ML : l'étape « Apprentissage supervisé » est reliée à 12 leçons.

## [0.62.0] — 2026-12-19

Sprint 19.2 : première livraison du module 1 de la section IA (milestone « IA · Module 1 : Machine Learning », qui reste ouvert pour les trois livraisons suivantes).

### Ajouté
- **Cours « Machine Learning »** (#243) dans le groupe « Données et IA » :
  - Cadre : types d'apprentissage, pertes et risque empirique ; biais, variance et courbes d'apprentissage ;
  - Préparer les données : nettoyage et valeurs aberrantes, encodage (one-hot, ordinal, target encoding), mise à l'échelle et création de variables, sélection de variables, classes déséquilibrées (pondération, SMOTE, seuil).
- Jeu de données `prets.csv` : 2 006 demandes de prêt fictives et reproductibles, avec les défauts des vraies données.
- 15 exercices, dont 11 « ligne fautive ».

### Modifié
- Les 7 leçons scikit-learn passent du cours Python data au cours Machine Learning, avec leurs identifiants (progression conservée).
- sk-07 démontre la fuite par sélection de variables au lieu d'affirmer un gain chiffré ; sk-01 et sk-04 complétées.
- Les tableaux de la théorie ont un style commun, avec défilement horizontal sur mobile.
- Roadmap ML : les étapes « Apprentissage supervisé », « Évaluation et validation » et « Préparation des données » sont reliées aux leçons.

## [0.61.0] — 2026-12-19

Sprint 19.1 : premier module de la refonte de la section IA (milestone « IA · Module 0 : Maths pour le ML »).

### Ajouté
- **Cours « Maths pour le ML »** (#240), 9 leçons dans le groupe « Données et IA » :
  - algèbre linéaire : vecteurs et similarité cosinus, matrices et systèmes, valeurs et vecteurs propres, SVD et rang faible ;
  - calcul différentiel : dérivées partielles, gradient, règle de la chaîne, différentiation automatique miniature ;
  - probabilités : variables aléatoires et lois usuelles, théorème de Bayes, maximum de vraisemblance ;
  - mini-projet : une régression linéaire résolue par l'équation normale, la SVD et la descente de gradient, avec les questions d'entretien du module.
- 17 exercices, dont 10 « ligne fautive » sur des bogues qui calculent faux sans lever d'erreur.

### Modifié
- Validation : un exercice « ligne fautive » peut fixer la sortie attendue du code corrigé, et la version fautive doit alors donner autre chose.
- Roadmap ML : l'étape « Les maths utiles » est reliée aux leçons du nouveau cours.

## [0.60.0] — 2026-12-19

Sprint 18.14 : cours Rust. Fin du milestone « Cours Rust ».

### Ajouté
- **minirust** (#235) : un interpréteur Rust exécuté dans le navigateur, sans rien installer.
  - vérifications du compilateur enseignées dans le cours : possession (E0382, E0505, E0507), emprunts (E0499, E0502, E0506, E0597), mutabilité (E0384, E0596, E0594), durées de vie (E0106, E0515), types (E0308, E0277), match exhaustif (E0004), noms inconnus (E0425) ;
  - erreurs au format de rustc, avec une piste en français pour chaque code ;
  - paniques comme en mode debug (indice, dépassement d'entier, unwrap, chaîne coupée au milieu d'un caractère) ;
  - structures, énumérations, traits et objets trait, génériques, closures, itérateurs, Vec, String, HashMap, BTreeMap, VecDeque, formatage complet.
- **Cours Rust** (#236) : 18 leçons en quatre sections (les bases ; possession et emprunts ; modéliser avec les types ; en pratique), 14 défis, 13 exercices, un mini-projet et les questions d'entretien.

### Modifié
- La validation du contenu compare chaque solution et chaque extrait Rust à rustc : même sortie et même verdict (refus du compilateur, panique ou succès). Filtre par préfixe : `node scripts/validate.mjs 'rs-*'`.
- Roadmap Embarqué et IoT : nouveau nœud « Rust embarqué ».

## [0.59.0] — 2026-12-13

Sprint 18.13 : CUDA dans le cours C++. Fin du milestone « Section CUDA du cours C++ ».

### Ajouté
- **minicuda** (#230) : CUDA C émulé sur le processeur, faute de GPU dans le navigateur et en CI.
  - noyaux `__global__`, lancement `<<<grille, bloc>>>` asynchrone, `dim3` et indices de threads ;
  - mémoire du CPU et du GPU séparées, API `cudaMalloc`, `cudaMemcpy`, `cudaMallocManaged`, erreurs collantes et de configuration ;
  - `__shared__` et `__syncthreads()`, opérations atomiques ;
  - accès illégaux et courses critiques détectés et reproduits, signalés en fin de programme comme le ferait compute-sanitizer.
- **Section « CUDA : programmer le GPU » du cours C++** (#231) : 12 leçons, du premier noyau à la réduction en mémoire partagée, avec la performance, l'écosystème, les pièges, un mini-projet et les questions d'entretien ; 6 défis et 7 exercices.

### Modifié
- Roadmap ML : nouveau nœud « Calcul sur GPU avec CUDA » ; roadmap Robotique : l'étape de déploiement embarqué renvoie à la section CUDA.
- Le cours C++ est découpé en deux sections : « Les bases du C++ » et « CUDA : programmer le GPU ».

## [0.58.0] — 2026-12-13

Sprint 18.12 : cours Robotique et ROS 2. Fin du milestone « Cours Robotique interactif ».

### Ajouté
- **ROS 2 simulé** (#225) :
  - CLI `ros2` (Jazzy) dans le terminal : nœuds, topics (`echo`, `hz`, `pub`), services, paramètres typés, interfaces, paquets, `run` avec `--ros-args`, `launch` de fichiers YAML (arguments, espaces de noms, remappages), `bag record/info/play` ;
  - turtlesim (déplacements, murs, crayon, services), mimic, talker et listener, tf2_ros (`static_transform_publisher`, `tf2_echo` avec composition des repères), `view_frames` ;
  - `ros2: command not found` tant que l'environnement n'est pas chargé ; critère `ros2` ;
  - minirclpy : `rclpy` à temps simulé dans le navigateur (nœuds, minuteurs, topics, services, paramètres), avec un capteur de température et un robot à roues muni d'un lidar.
- **Cours Robotique et ROS 2** (#227) : 15 leçons, de ROS 2 dans le terminal aux nœuds Python, odométrie, PID, filtre complémentaire, cinématique d'un bras et mission « s'arrêter avant le mur » ; 11 défis dont 6 avec graphiques, 11 exercices, pièges, mini-projet et entretien.

### Modifié
- Le groupe « Hardware et embarqué » devient « Hardware et robotique ».
- Roadmap Robotique : les étapes ROS 2, contrôle, capteurs, cinématique et navigation renvoient aux nouvelles leçons.

## [0.57.0] — 2026-12-13

Sprint 18.11 : onglet Robotique. Fin du milestone « Onglet Robotique ».

### Ajouté
- **Onglet Robotique** (#222) :
  - roadmap en six mois, un palier par mois (circuits et soudure, moteurs et capteurs, CAO et bras SO-101, ROS 2, contrôle et vision, apprentissage robotique), 21 étapes reliées aux leçons existantes ;
  - blocs du programme : trois budgets, matériel mois par mois, règles de sécurité, prompt de binôme de laboratoire copiable, conseils de portfolio et d'embauche ;
  - technologies ajoutées à l'article source : PlatformIO, micro-ROS, Docker pour ROS 2, RViz2, Foxglove et rosbag2, BehaviorTree.CPP, AprilTag, Webots, CI ROS 2 ;
  - projet « Un bras robotique qui apprend par imitation » (SO-101 et LeRobot).

### Modifié
- Navigation : onglet « Robotique » entre Projets et Certifs.
- Les roadmaps acceptent un champ `guide` facultatif pour les programmes qui ont un budget, du matériel et des règles de sécurité.

## [0.56.0] — 2026-12-12

Sprint 18.10 : projet fil rouge. Fin du milestone « Projet fil rouge DevOps » et de l'intégration des neuf outils DevOps.

### Ajouté
- **Projet fil rouge « la chaîne DevOps complète »** (#219) : Ansible prépare la machine de CI, Jenkins construit et publie l'image Docker, Argo CD déploie le chart Helm sur kind, Prometheus, Alertmanager et Grafana surveillent ; EKS en option payante, budget d'abord. 8 exigences, 7 jalons cochables, critères de réussite, 10 leçons liées.

### Modifié
- Feuille de route DevOps : nouveau nœud « Cloud AWS » et dernière étape « Projet fil rouge » ; portfolio conseillé mis à jour.

## [0.55.0] — 2026-12-12

Sprint 18.9 : module AWS. Fin du milestone « Module AWS : coûts et Lambda ».

### Ajouté
- **Coûts et Lambda dans le compte AWS simulé** (#214) :
  - `aws budgets` (création, liste, alertes, suppression) et `aws ce get-cost-and-usage` calculé à partir des ressources du compte ;
  - NAT Gateways et adresses IP Elastic : liste, suppression, libération (`InvalidIPAddress.InUse` tant que la passerelle existe) ;
  - `aws lambda` (create-function, update-function-code, get-function, list-functions, delete-function, invoke) avec exécution du handler Python, erreurs et journaux réalistes ; `aws logs describe-log-groups` et `aws logs tail` ;
  - `zip` et `unzip` dans le terminal ; critères `awsCosts` et `lambda`.
- **Compléments du cours AWS** (#216) :
  - 7 leçons : à quoi sert AWS, Lambda en pratique, EKS (optionnel et payant), budgets et alertes, ressources oubliées, pièges, mini-projet ;
  - 3 défis (terminal Lambda, budget, chasse aux coûts) et 6 exercices courts.

### Modifié
- Feuille de route Cloud : chaque nœud renvoie aux leçons AWS correspondantes.

## [0.54.0] — 2026-12-12

Sprint 18.8 : module Grafana. Fin du milestone « Module Grafana ».

### Ajouté
- **Grafana simulé** (#209) :
  - tableaux de bord JSON lus et vérifiés (erreurs bloquantes et avertissements), variables (`label_values`, custom, « All »), panneaux calculés avec le moteur PromQL, unités et seuils ;
  - aperçu en direct du tableau de bord sous l'éditeur des défis ;
  - paquet `grafana` et service `grafana-server`, provisionnement des sources de données et des tableaux de bord, API en lecture, journal ;
  - curl accepte `-u` et `-k`.
- **Module Grafana du cours Observabilité** (#211) :
  - 8 leçons : à quoi ça sert, premier tableau de bord, variables, seuils et lisibilité, provisionnement, pièges, mini-projet, entretien ;
  - 4 défis, dont 3 avec aperçu ;
  - 10 exercices courts.

### Modifié
- Roadmap DevOps : le nœud Observabilité inclut les leçons Grafana.

## [0.53.0] — 2026-12-11

Sprint 18.7 : module Prometheus. Fin du milestone « Module Prometheus ».

### Ajouté
- **Collecte, exporters et Alertmanager simulés** (#204) :
  - `prometheus.yml` lu et validé (messages de Prometheus 2.55) ; cibles, métrique `up` et `/api/v1/targets` ; cibles locales interrogées sur leur `/metrics` et lues au format d'exposition ;
  - paquets `prometheus-node-exporter` et `prometheus-alertmanager` ;
  - Alertmanager : routage, regroupement, inhibitions, silences ; `amtool` (check-config, config routes [test], alert query, silence) ;
  - jq : tableaux, `@tsv`, `@csv`, `join`, interpolation.
- **Module Prometheus du cours Observabilité** (#206) :
  - 7 leçons : à quoi ça sert, collecte, exporters et instrumentation, Alertmanager, pièges, mini-projet, entretien ;
  - 3 défis ;
  - 9 exercices courts.

### Modifié
- Roadmap DevOps : les nœuds Observabilité et Fiabilité (SRE) sont reliés à leurs leçons.

## [0.52.0] — 2026-12-11

Sprint 18.6 : module Argo CD. Fin du milestone « Module Argo CD ».

### Ajouté
- **Simulateur Argo CD et dépôt GitOps** (#199) :
  - `git` dans le terminal, réduit au GitOps (branche main) : init, clone, status, add, rm, commit, push, pull, log, diff, revert ;
  - contrôleur Argo CD sur le cluster kind simulé : état voulu rendu tel quel ou avec Helm, Synced / OutOfSync, santé, synchronisation manuelle et automatique, prune, selfHeal, historique, retour arrière ;
  - CLI `argocd` (login, app create / get / sync / diff / history / rollback / set / delete), installation par le manifeste officiel, Applications déclaratives avec finalizer.
- **Cours Argo CD** (#201) :
  - 11 leçons : à quoi ça sert, installation, première Application, Applications déclaratives, déploiement par commit, dérive, Helm et environnements, retour arrière, pièges, mini-projet, entretien ;
  - 7 défis ;
  - 11 exercices courts.

### Modifié
- Roadmap DevOps : nouveau nœud Argo CD après Helm.
- `kubectl get applications` affiche l'état de synchronisation et la santé.

## [0.51.0] — 2026-12-11

Sprint 18.5 : module Helm. Fin du milestone « Module Helm ».

### Ajouté
- **Moteur Helm simulé** (#192) :
  - gabarits Go (conditions, boucles, `with`, `define` / `include`, fonctions Sprig courantes) avec les messages d'erreur de Helm ;
  - commande `helm` dans le terminal : create, lint, template, install, upgrade, history, rollback, get, status, uninstall ;
  - releases versionnées dans des Secrets, objets appliqués au cluster kind simulé.
- **Cours Helm** (#194) :
  - 9 leçons : à quoi ça sert, structure d'un chart, gabarits et valeurs, helpers et conditions, mises à jour et retour arrière, valeurs par environnement, pièges, mini-projet, entretien ;
  - 6 défis ;
  - 11 exercices courts.

### Modifié
- Roadmap DevOps : nouveau nœud Helm après Kubernetes.
- k8s-11 devient « Droits (RBAC) » et renvoie au cours Helm.

## [0.50.0] — 2026-12-11

Sprint 18.4 : module Kubernetes complet. Fin du milestone « Module Kubernetes ».

### Ajouté
- **Module Kubernetes** (#189) :
  - « À quoi sert Kubernetes ? » ;
  - 14 exercices courts sur de vrais manifestes et commandes ;
  - « Pièges et erreurs classiques » ;
  - mini-projet sur kind (API, PostgreSQL, Ingress, HPA, PDB) ;
  - trois questions d'entretien de plus.

### Modifié
- Roadmap DevOps : le nœud Kubernetes est relié à ses leçons.

## [0.49.0] — 2026-12-11

Sprint 18.3 : module Ansible. Fin du milestone « Module Ansible ».

### Ajouté
- **Cours Ansible** (#186) :
  - 10 leçons : à quoi ça sert, inventaire, playbooks, gabarits et handlers, rôles, idempotence et mode check, Vault, pièges, mini-projet, entretien ;
  - 6 défis ;
  - 13 exercices courts.
- **Simulateur Ansible** : rôles et priorité des variables, `vars_files`, `ansible-vault` (encrypt, decrypt, view), `ansible-galaxy init`, `no_log`.

### Modifié
- Le cours « Exploitation » devient deux cours, « Ansible » et « Observabilité et SRE ». La progression est conservée et l'ancienne adresse redirige.
- Roadmap DevOps : le nœud « Gestion de configuration » est relié à ses leçons.

### Corrigé
- Le fichier d'un défi « script » s'écrit même quand son dossier n'existe pas.
- Échappement complet des expressions régulières construites dans le simulateur Ansible (alerte CodeQL).

## [0.48.0] — 2026-12-11

Sprint 18.2 : module Jenkins. Fin du milestone « Module Jenkins ».

### Ajouté
- **Simulateur Jenkinsfile** (#181) : analyse du pipeline déclaratif avec les messages d'erreur de Jenkins, builds simulés (branche, pull request, tag, stage en échec, validation refusée), graphe des stages, blocs post, console avec secrets masqués et alerte d'interpolation Groovy. Coloration Groovy ; les extraits Jenkinsfile s'analysent dans les leçons.
- **Cours Jenkins** (#183) :
  - 11 leçons, dont 6 défis simulés ;
  - 12 exercices courts ;
  - « Pièges et erreurs classiques », mini-projet et questions d'entretien.
- Roadmap DevOps : nœud « Jenkins ».

## [0.47.0] — 2026-12-11

Sprint 18.1 : socle des modules DevOps et module Docker complet. Fin des milestones « Modules DevOps : socle » et « Module Docker ».

### Ajouté
- **Exercice « ligne fautive »** : cliquer la ligne qui casse un Dockerfile, un YAML ou une requête, avec diagnostic, indice et correction (#174).
- **Exercices courts sur YAML, Dockerfile, PromQL et commandes** : la validation analyse le code complété ou corrigé (#174).
- **Guide « Installer les outils DevOps »** (#installer-devops) : WSL 2, Docker, kind, Helm, Argo CD, Jenkins, Ansible, Prometheus et Grafana, compte AWS et CLI, Windows d'abord (#175).
- **Module Docker** (#178) :
  - « À quoi sert Docker ? » ;
  - 18 exercices courts ;
  - « Pièges et erreurs classiques » ;
  - mini-projet API + PostgreSQL ;
  - trois questions d'entretien de plus.

### Modifié
- Roadmap DevOps : le nœud « Conteneurs Docker » est relié à ses leçons.

## [0.46.0] — 2026-11-23

Sprint 17.1 : aide aux exercices. Fin du milestone « Aide aux exercices ».

### Ajouté
- **Indices progressifs** sur chaque exercice : ceux de l'auteur, puis des indices calculés à partir de la réponse, sans jamais la donner entière (#165).
- **Voir la réponse** : en deux clics, la réponse est remplie avec son explication. L'exercice compte comme fait, sans XP (#166).

### Modifié
- **Une réponse fausse dit ce qui cloche** (#164) :
  - nombre de lignes, ligne fautive ;
  - majuscules, espaces ou guillemets seuls ;
  - trous faux ou vides ;
  - lignes déjà à leur place.
- Les guillemets typographiques et les espaces insécables saisis comptent comme leur forme simple.

## [0.45.0] — 2026-11-13

Sprints 16.1 à 16.4 : comptes utilisateurs. Fin du milestone « Comptes utilisateurs » (AUDIT #16).

### Ajouté
- **Comptes** : connexion avec GitHub, Google ou une adresse e-mail (inscription, mot de passe oublié, nouveau mot de passe), avec Supabase (#155, #156).
- **Progression synchronisée** entre appareils : fusion sans perte, envoi groupé, conflits entre appareils résolus, reprise hors ligne (#157).
- **Mon compte** : profil (nom, objectif, roadmap suivie), tableau de bord, changement de mot de passe, suppression du compte et de ses données (#158).
- **Politique de confidentialité** (Loi 25 du Québec).
- Guide de mise en service : `docs/comptes.md`. Sans configuration, le site marche sans comptes, comme avant.

### Sécurité
- Règles de sécurité par ligne (RLS) sur chaque table, droits par défaut retirés, 24 tests pgTAP joués en CI sur un vrai Postgres Supabase, avec le lint de la base.
- Le déploiement refuse une clé secrète ou `service_role` ; supabase-js servi par le site ; flux PKCE.

## [0.44.0] — 2026-11-13

Sprint 15.1 : suites de l'audit de sécurité.

### Sécurité
- **js-yaml 4.3.2** (au lieu de 4.1.0) : corrige une pollution de prototype et plusieurs dénis de service, dans la CI comme dans le navigateur (#148).
- **JSCPP servi par le site** : le C++ ne dépend plus d'un CDN tiers ; les copies de bibliothèques sont vérifiées par empreinte.
- **Audit des dépendances à chaque CI** (npm audit, pip-audit), requis avant publication ; **analyse CodeQL** ; Dependabot étendu à npm et pip ; `SECURITY.md`.
- La console n'affiche une figure que si c'est une image base64 valide.

## [0.43.0] — 2026-11-13

Sprint 14.3 : exercices DevOps sur la mise en production d'un site. Fin du milestone « Hors ligne et sécurité ».

### Ajouté
- **Deux leçons dans le cours CI/CD** : « Un site qui marche hors ligne » (service worker, stratégies de cache, versionnage) et « En-têtes de sécurité et Content-Security-Policy », chacune avec quiz, exercices courts, défi et défi d'entretien (#141).
- **Projet guidé « Site statique installable, hors ligne et durci »** dans la roadmap DevOps.

## [0.42.0] — 2026-11-13

Sprint 14.2 : Content-Security-Policy.

### Sécurité
- **Content-Security-Policy stricte** : aucun script inline, d'un autre domaine ou par eval sur la page ; en en-tête sur Vercel avec `frame-ancestors 'none'` et HSTS (#140).

### Modifié
- Le C++ tourne dans un Web Worker : une boucle infinie ne fige plus l'interface.

## [0.41.0] — 2026-11-13

Sprint 14.1 : Boucle hors ligne.

### Ajouté
- **Boucle s'installe et marche hors ligne** : manifeste, icônes, service worker qui met tout le site en cache. Python et C++ restent disponibles sans réseau une fois utilisés une fois (#139).
- `npm run precache` régénère la liste des fichiers du service worker ; un test refuse une liste périmée.

## [0.40.0] — 2026-11-13

Sprint 13.1 : défis d'entretien en C embarqué et en SQL.

### Ajouté
- **Huit défis SQL de niveau entretien** (leçons 5 à 12) et **six défis d'entretien en C embarqué** : débordement signé, comptage de bits, inversion sur place, boutisme, moyenne glissante, CRC-8 (#136).

## [0.39.0] — 2026-11-12

Sprint 12.3 : défis gradués. Fin du milestone « Formats d'exercice et défis gradués ».

### Ajouté
- **Défis gradués** : en plus du défi principal, des défis facile, moyen et entretien en onglets, avec leur code, leur progression et leurs XP (#129).
- Dix problèmes d'entretien classiques en algorithmique (3-sum, histogramme, médiane d'un flux, distance d'édition…) et dix défis de niveau moyen en Python. La complexité demandée est vérifiée en comptant les lectures de liste.

## [0.38.0] — 2026-11-12

Sprint 12.2 : exercices dans les cours.

### Ajouté
- **94 exercices courts** dans les cours Python, Algorithmique et C embarqué, au moins deux par leçon à défi, tous vérifiés par exécution (#128).
- « Remettre dans l'ordre » peut entourer les lignes de code fixe, pour ne faire ordonner que la partie utile.

### Modifié
- Les trous s'écrivent `⟦réponse⟧` au lieu de `[[réponse]]`, qui apparaissait dans du vrai Python.

## [0.37.0] — 2026-11-12

Sprint 12.1 : exercices courts.

### Ajouté
- **Exercices courts** après le quiz : prédire la sortie d'un programme, compléter le code à trous, remettre des lignes dans l'ordre. Chaque exercice est vérifié par exécution dans `npm run validate` (#127).

## [0.36.0] — 2026-11-12

Sprint 11.4 : sauvegarde de la progression. Fin du milestone « Améliorations de l'audit ».

### Ajouté
- **Exporter et importer** la progression dans un fichier JSON, pour la garder ou la recharger sur un autre navigateur ; les fichiers invalides sont refusés avec un message clair (#118).

## [0.35.0] — 2026-11-12

Sprint 11.3 : indices progressifs.

### Modifié
- Les indices des défis se révèlent un par un, du plus général au plus précis (#117).

## [0.34.0] — 2026-11-12

Sprint 11.2 : révision espacée.

### Ajouté
- **Révisions** : une question de quiz ratée revient après 1, 3 puis 7 jours, et quitte la liste après trois bonnes réponses de suite ; carte sur l'accueil et page dédiée (#116).

## [0.33.0] — 2026-11-12

Sprint 11.1 : navigation.

### Modifié
- Barre de navigation réduite à 7 entrées ; nouvelle page **Cours** qui regroupe les 20 cours en 6 domaines, aussi sur l'accueil (#115).
- Chaque cours a une couleur, celle de sa famille (les badges de plusieurs cours récents étaient vides).

## [0.32.0] — 2026-11-12

Sprint 10.3 : projets Embarqué et IoT, roadmaps reliées aux leçons. L'étape 9 est terminée.

### Ajouté
- Projets **Embarqué et IoT** : station de mesure connectée sur batterie, reconnaissance de gestes TinyML (#108).

### Modifié
- Les roadmaps suivent la progression réelle : une étape affiche ses leçons terminées et se coche d'elle-même quand toutes le sont.

## [0.31.0] — 2026-11-12

Sprint 10.2 : projets capstone Cloud et ML.

### Ajouté
- Projets **Cloud** : application web hautement disponible sur AWS, traitement de fichiers événementiel et serverless (#107).
- Projets **ML** : du jeu de données à l'API de prédiction surveillée, classifieur d'images pour mobile de Keras à LiteRT.

## [0.30.0] — 2026-11-12

Sprint 10.1 : projets capstone. Début de l'étape 9.

### Ajouté
- Page **Projets** : des projets capstone de niveau portfolio, avec cahier des charges, architecture cible, jalons cochables et sauvegardés, critères de réussite et leçons liées ; chaque roadmap affiche ses projets (#106).
- Deux projets DevOps : plateforme de déploiement d'une API, laboratoire d'incidents et d'astreinte.

## [0.29.0] — 2026-11-12

Sprint 9.4 : entretiens par métier et comportemental. L'étape 8 (préparation aux entretiens) est terminée.

### Ajouté
- **Entretiens techniques blancs** : DevOps, SRE et Cloud (30 questions), ML et MLOps (20), embarqué et firmware (20), avec entraînement par domaine et passage chronométré (#97).
- Cours **Entretiens** en 6 leçons : processus de recrutement, méthode STAR, questions comportementales en français et en anglais, présenter un projet, entretiens par métier, négociation et suivi.
- Test unitaire de syntaxe de tout le JavaScript du site.

### Modifié
- La page Certifs présente les certifications et les entretiens blancs en deux sections.

## [0.28.0] — 2026-11-12

Sprint 9.3 : cours **System design**.

### Ajouté
- Cours **System design** en 9 leçons : méthode d'entretien et estimations, répartiteurs de charge, caches (LRU, expiration, invalidation), réplication, partitionnement et hachage cohérent, files de messages et idempotence, limitation de débit, disponibilité et reprise, étude d'un raccourcisseur d'URL, questions d'entretien. Huit défis où chaque brique est codée et testée (#96).

## [0.27.0] — 2026-11-12

Sprint 9.2 : patterns d'algorithmes.

### Ajouté
- Algorithmique, chapitre **Patterns d'algorithmes** (11 leçons) : hachage, deux pointeurs, fenêtre glissante, recherche binaire, pile monotone, parcours en profondeur et tri topologique, tas, intervalles, retour sur trace, programmation dynamique, et la méthode pour mener un entretien de code (#95).

## [0.26.0] — 2026-11-12

Sprint 9.1 : cours **Algorithmique**, chapitre « Structures de données ». Début de l'étape 8 (entretiens).

### Ajouté
- Cours **Algorithmique** : complexité, tableau dynamique, table de hachage, piles et files, listes chaînées, arbres binaires de recherche, tas, graphes et parcours en largeur, et une fiche d'entretien. Chaque structure codée à la main et éprouvée sur de grandes entrées (#94).

### Corrigé
- Python dans le navigateur : libérer une longue chaîne d'objets (une liste chaînée de 100 000 nœuds) bloquait l'exécution suivante dans Pyodide. Le harnais démonte désormais les objets de l'élève un par un après chaque exécution.
- Test de bout en bout de l'examen blanc instable selon la question tirée au hasard.

## [0.25.0] — 2026-11-12

Sprint 8.4 : outils et TinyML, roadmap Embarqué et IoT. L'étape 7 (hardware et embarqué) est terminée.

### Ajouté
- C embarqué, chapitre **Outils et TinyML** (4 leçons) : lire une datasheet (BME280), multimètre, oscilloscope et analyseur logique avec décodage UART, KiCad et Wokwi, une couche de réseau de neurones int8 en C comme dans LiteRT for Microcontrollers (#85).
- Roadmap **Embarqué et IoT** : 9 étapes, de l'électronique au TinyML, reliées aux leçons des cours.

### Modifié
- La page des roadmaps présente quatre parcours.

## [0.24.0] — 2026-11-12

Sprint 8.3 : cours **C embarqué**, exécuté dans le navigateur par un interpréteur C écrit pour Boucle.

### Ajouté
- Cours **C embarqué** en 13 leçons : du Python au C, types à largeur fixe et débordements, masques de bits, pointeurs et chaînes (NMEA), structures et registres mappés en mémoire, anti-rebond, timers et interruptions, PWM et servomoteurs, ADC non bloquant, UART et tampon circulaire, I2C et SPI (TMP102), ordonnancement, énergie et FreeRTOS, questions d'entretien. Douze défis (#84).
- **minic**, un interpréteur C en Python sur pycparser, et **mcu.h**, un microcontrôleur simulé façon STM32 (GPIO, timer, ADC, liaison série). Blocs `~~~c` exécutables dans la théorie.
- `npm run validate` compile chaque défi et extrait C avec gcc et exige la même sortie que dans le navigateur ; tests unitaires de parité minic / gcc. Décision expliquée dans l'ADR 0002.

## [0.23.0] — 2026-11-12

Sprint 8.2 : cours **Logique numérique**.

### Ajouté
- Cours **Logique numérique** en 10 leçons : bits et portes, algèbre de Boole et NAND universelle, formes canoniques et Karnaugh, additionneurs et complément à deux, multiplexeurs et encodeur de priorité, bascules, registres à décalage et compteurs, machines à états, ALU et drapeaux ZNCV, questions d'entretien. Neuf défis en Python pur (#83).

## [0.22.0] — 2026-11-12

Sprint 8.1 : cours **Électronique**, premier cours de l'étape 7 (hardware et embarqué).

### Ajouté
- Cours **Électronique** en 12 leçons : loi d'Ohm, puissance, résistances et série E12, lois de Kirchhoff, diviseur de tension et ADC, circuits RC, diodes et LED, transistor bipolaire et MOSFET en commutation, ampli-op, alimentations et autonomie sur batterie, questions d'entretien. Onze défis de dimensionnement en Python pur (#82).

## [0.21.0] — 2026-11-12

Sprint 7.3 : chapitre **TensorFlow Lite** (LiteRT). L'étape 6 (deep learning) est terminée.

### Ajouté
- Deep learning, chapitre **TensorFlow Lite** (5 leçons) : conversion en .tflite, quantification int8 codée en NumPy, quantifier un modèle et mesurer la perte, interpréteur `ai_edge_litert`, téléphone, Raspberry Pi et microcontrôleur ; deux questions d'entretien sur le déploiement (#75).
- Option d'extrait `~~~py tf` : code qui demande le vrai TensorFlow, affiché sans bouton Exécuter et vérifié par le job CI TensorFlow (`ai-edge-litert` ajouté).

## [0.20.0] — 2026-11-12

Sprint 7.2 : Keras dans le navigateur (minikeras), vérifié avec le vrai TensorFlow ; chapitre Keras du cours Deep learning.

### Ajouté
- Deep learning, chapitre **Keras** (6 leçons) : premier modèle, classer des chiffres, callbacks et courbes, réseaux convolutifs, transfert d'apprentissage, sauvegarder et servir un modèle (#74).
- minikeras : Keras 3 réimplémenté en NumPy pour exécuter le code Keras dans le navigateur, où TensorFlow n'existe pas ; un job CI vérifie chaque défi avec le vrai TensorFlow.

## [0.19.0] — 2026-11-12

Sprint 7.1 : cours **Deep learning**, réseaux de neurones à la main avec NumPy (9 leçons).

### Ajouté
- Cours **Deep learning**, deux premiers chapitres (9 leçons) : neurone et perceptron, activations (softmax stable), pertes, descente de gradient, rétropropagation vérifiée par différences finies, un réseau qui apprend XOR, un classifieur de chiffres manuscrits par mini-lots, surapprentissage et régularisation, questions d'entretien. Tout en NumPy, dans le navigateur (#73).

## [0.18.0] — 2026-11-12

Sprint 6.2 : cours **API et tests** (FastAPI, pytest). L'étape 5 bis est terminée : SQL, API, tests.

### Ajouté
- Cours **API et tests** en 11 leçons : HTTP et REST, appeler une API, FastAPI (routes, paramètres, validation Pydantic, CRUD et codes de statut, authentification par dépendances), pytest (premiers tests, fixtures et paramétrage, tester une API, mocks) et onze questions d'entretien (#68).
- Défis de tests vérifiés par mutation : les tests de l'élève doivent réussir sur le bon code et détecter chaque erreur glissée par le vérificateur.
- FastAPI et son client de test fonctionnent dans le navigateur (exécution sans threads), et « Exécuter » lance le vrai pytest.

## [0.17.0] — 2026-11-12

Sprint 6.1 : cours **SQL** (16 leçons), exécuté dans un vrai SQLite.

### Ajouté
- Cours **SQL** en 16 leçons sur la base d'une boutique en ligne : SELECT, WHERE, tri et limites, NULL, jointures internes et externes, GROUP BY et HAVING, sous-requêtes et CTE, fonctions fenêtres, CASE et dates, auto-jointures et CTE récursives, INSERT, UPDATE, DELETE et transactions, schéma et contraintes, index et plan d'exécution, dix questions d'entretien (#67).
- Moteur SQL : les requêtes tournent dans un vrai SQLite au navigateur, avec erreurs expliquées et comparaison au résultat de référence ; coloration SQL.

## [0.16.0] — 2026-11-12

Sprint 5.3 : moteur d'examens blancs et préparation aux certifications AWS. L'étape 5 (cloud) est terminée : Terraform, AWS, certifications.

### Ajouté
- Préparation aux certifications AWS : 69 questions pour Cloud Practitioner (CLF-C02) et 68 pour Solutions Architect Associate (SAA-C03), originales et classées par domaine officiel, avec explications ; entraînement par domaine et examens blancs complets ou courts (#56).
- Moteur d'examens blancs : tirage pondéré par domaine, chronomètre, marques pour revoir, reprise après rechargement, score et détail par domaine, revue des erreurs (#63).

## [0.15.0] — 2026-11-12

Sprint 5.2 : CLI `aws` simulée, cours **AWS** (12 leçons).

### Ajouté
- Cours **AWS** en 12 leçons : régions et responsabilité partagée, IAM et moindre privilège, diagnostic d'un AccessDenied, VPC et routage, security groups, EC2, ECS, EKS et Lambda, S3 et sa protection, RDS, DynamoDB et disques, CloudWatch et architectures résilientes, coûts, douze questions d'entretien. Chaque leçon propose aussi un lab sur un vrai compte (#55).
- CLI `aws` v2 dans le terminal, sur le même compte simulé que Terraform : `sts`, `s3`, `s3api`, `ec2`, `iam`, `rds`, sorties JSON, `--query` (JMESPath), `--output text|table`, profils, refus d'accès décidés par une évaluation IAM fidèle, joignabilité réseau d'une instance vérifiée par `curl` (#54).
- Coloration JSON dans l'éditeur et la théorie.

## [0.14.0] — 2026-11-12

Sprint 5.1 : Terraform et compte AWS simulés, cours **Terraform** (11 leçons).

### Ajouté
- Cours **Terraform** en 11 leçons : infrastructure as code, providers et ressources AWS, lire un plan (modification ou remplacement), variables, locals et outputs, réseau et dépendances, `count` et `for_each`, modules, état distant S3 et verrou, import et dérive, Terraform en équipe et en CI, dix questions d'entretien (#53).
- Terraform 1.9 et un compte AWS simulés dans le terminal : HCL, `init`, `validate`, `fmt`, `plan`, `apply`, `destroy`, `output`, `state`, `import`, backend S3 avec verrou, dérive (#52).

## [0.13.0] — 2026-11-12

Sprint 4.5 : simulateurs Prometheus et Ansible, cours **Exploitation et SRE** (11 leçons). L'étape 4 (DevOps) est terminée : Linux, Docker, Kubernetes, exploitation.

### Ajouté
- Cours **Exploitation et SRE** en 11 leçons : métriques, journaux et traces, PromQL (sélecteurs, `rate`, agrégations, taux d'erreurs, p95), alertes Prometheus, tableaux de bord et saturation, SLI, SLO et budget d'erreur (en Python), incidents et post-mortems, Ansible (inventaire, ad hoc, playbooks, gabarits et handlers), dix questions d'entretien (#35).
- Simulateurs Prometheus (PromQL, règles, alertes, `promtool`) et Ansible (`ansible-playbook`, `ansible`, idempotence, `--check --diff`) dans le terminal (#48).

## [0.12.0] — 2026-11-12

Sprint 4.4 : cluster Kubernetes simulé et cours **Kubernetes** (12 leçons).

### Ajouté
- Cours **Kubernetes** en 12 leçons : architecture et Pods, Deployments, Services et DNS, mises à jour et retours arrière, ConfigMaps et Secrets, sondes et ressources, dépannage (ImagePullBackOff, CrashLoopBackOff, CreateContainerConfigError, Pending), Ingress, base de données avec PVC, autoscaling, RBAC et Helm, dix questions d'entretien (#34).
- Cluster Kubernetes simulé et `kubectl` dans le terminal : validation des manifests, réconciliation, déploiements progressifs, pannes réalistes, Services, DNS, `port-forward`, Ingress, HPA, RBAC, panneau des Pods (#33).
- Terminal : `base64`, `kubectl top`, `kubectl autoscale`, noms en `.localhost`.

## [0.11.0] — 2026-11-12

Sprint 4.3 : simulateur Docker et cours **Docker et Compose** (12 leçons).

### Ajouté
- Cours **Docker et Compose** en 12 leçons : conteneurs et cycle de vie, images et couches, Dockerfile, cache et `.dockerignore`, images légères et sûres (non root, sans secret, hadolint, multi-étapes), réseaux, volumes et montages, Compose avec `healthcheck`, registres et CI, un incident à trois pannes et dix questions d'entretien (#32).
- Simulateur Docker dans le terminal Linux : construction avec cache, BuildKit et hadolint, conteneurs, ports, réseaux et DNS, volumes, registre, Compose v2, panneau des conteneurs (#31).
- Défis « fichier » : un Dockerfile ou un `compose.yaml` écrit dans l'éditeur, testé par une suite de commandes ; coloration des Dockerfile ; extraits de théorie avec une mise en place (`snippetSetup`).

## [0.10.0] — 2026-11-11

Sprint 4.2 : le cours **Linux et Bash** est complet (21 leçons en 10 chapitres, avec des mises en situation et des questions d'entretien).

### Ajouté
- Cours **Linux et Bash**, chapitres 6 à 10 : processus et signaux, services systemd et journaux, variables et environnement, scripts Bash testés avec des arguments, réseau (ports, DNS, HTTP), SSH par clés et durcissement, cron, un incident nginx à résoudre, un script de sauvegarde avec rotation et dix questions d'entretien avec réponses modèles. Le cours compte 21 leçons (#30).
- Terminal Linux : `find -mtime`, `ps --sort`, unités systemd écrites à la main, `trap`, `mktemp`, `ssh-keygen`, services et processus de mise en place (port occupé, service en échec et son journal), `nginx -t` qui contrôle le nombre d'arguments de `root`, `proxy_pass` et `include` (#29).

### Corrigé
- `ls -1` et les options faites de chiffres ; `xargs` laisse ses options à la commande qu'il lance (`xargs -r rm -f`).

## [0.9.0] — 2026-11-11

Sprint 4.1, début de l'étape DevOps : un terminal Linux dans le navigateur et les cinq premiers chapitres du cours **Linux et Bash** (10 leçons).

### Ajouté
- **Terminal Linux simulé** (Ubuntu 24.04) : système de fichiers avec utilisateurs, groupes et droits ; Bash avec pipes, redirections, here-docs, boucles, conditions, fonctions et `set -euo pipefail` ; une centaine de commandes aux messages GNU, dont `sed`, `awk`, `sudo`, `systemctl`, `journalctl`, `apt`, `cron` et un réseau simulé. Saisie sur plusieurs lignes comme dans bash, défis vérifiés sur l'état de la machine ou sur la sortie, défis de scripts testés avec des arguments (#29).
- Plan des étapes 4 (DevOps) et 5 (AWS et Terraform), ADR 0001 sur le choix des simulateurs.
- Cours **Linux et Bash**, chapitres 1 à 5 : se repérer, fichiers, liens, recherche et archives, droits, utilisateurs et sudo, grep, tri et comptage, sed et awk, redirections, pipes et codes de sortie, avec une mise en situation sur un journal nginx (#30).

### Modifié
- CI de Boucle : actions mises à jour par Dependabot (checkout v7, setup-node v7, setup-python v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5), toujours épinglées par SHA. Le déploiement est passé avec ces versions.

## [0.8.0] — 2026-11-11

Sprint 3.3 : le cours **CI/CD avec GitHub Actions** est complet (22 leçons en 12 chapitres, dont un projet et des questions d'entretien). La CI de Boucle applique ce qu'il enseigne : actions épinglées par SHA et Dependabot.

### Ajouté
- Cours **CI/CD avec GitHub Actions**, chapitres 4 à 12 : tests dans le pipeline (services, étude de cas de la CI de Boucle), matrices, cache, artefacts et concurrence, secrets et permissions du `GITHUB_TOKEN`, OIDC et chaîne d'approvisionnement, images Docker et registres, releases automatiques, environnements et approbations, stratégies de déploiement et rollback, Terraform plan/apply, lecture de logs d'échec, débogage et tests instables, panorama GitLab CI / Jenkins / Azure DevOps, projet de pipeline complet et questions d'entretien avec réponses modèles (#12).
- Moteur des workflows : critères `services`, `environment`, `cache`, `matrixSize`, `failFast`, `jobConcurrency`, `dispatchInputs`, `contains`, `lacks` ; avertissement « pwn request » ; environnement affiché dans le graphe ; blocs `~~~log` colorés.
- Les roadmaps DevOps et Cloud renvoient aux leçons CI/CD concernées.

### Modifié
- CI de Boucle : chaque action est épinglée sur un SHA complet, sans changement de version ; Dependabot propose chaque mois une PR groupée pour les mettre à jour.

### Corrigé
- Sur mobile, les titres longs des boutons « leçon précédente / suivante » débordaient de l'écran.

## [0.7.0] — 2026-11-11

Sprint 3.2 : collaborer sur GitHub, et premiers workflows GitHub Actions vérifiés dans le navigateur. Nouveau cours **CI/CD avec GitHub Actions** (6 leçons, chapitres 1 à 3 sur 12) ; le cours Git passe à 14 leçons.

### Ajouté
- **Exercices de workflows GitHub Actions** : éditeur YAML, erreurs en direct avec leur ligne (lint inspiré d'actionlint), simulation d'événements (PR, push sur une branche ou un tag, lancement manuel, échec d'un job) et graphe du pipeline ; critères déclaratifs et extraits « Analyser » dans la théorie (#22).
- Cours **CI/CD avec GitHub Actions**, chapitres 1 à 3 sur 12 : pourquoi la CI/CD et les métriques DORA, workflows, jobs, étapes et runners, événements et filtres, jobs parallèles et `needs`, YAML sans pièges, expressions, contextes et conditions (#12).
- Cours Git, chapitre « Collaborer sur GitHub » : pull requests et GitHub Flow, revue de code (mise à jour d'une PR par rebase et `--force-with-lease`), issues, milestones et modèles, protection de main et flux de travail, releases, SemVer et sécurité du compte ; mises en situation tirées du dépôt de Boucle et guide pour une première PR sur un dépôt d'entraînement (#11).
- Panneau « Pratique » pour les leçons sans défi, et langage d'exercice réglable par leçon.

## [0.6.0] — 2026-11-11

Sprint 3.1 : Git en ligne de commande, dans un terminal simulé. Le cours **Git et GitHub** compte 9 leçons en 3 chapitres.

### Ajouté
- **Terminal Git simulé** : simulateur Git en JavaScript pur (fusion à trois voies, conflits, rebase interruptible, reset, revert, stash, cherry-pick, tags, dépôt distant), terminal avec historique, graphe des commits et état des fichiers ; vérification par l'état du dépôt (#18).
- Cours **Git et GitHub**, chapitre « Les bases » : modèle de Git et premier commit, historique et diff, .gitignore et restore (#18).
- 16 tests unitaires du simulateur en CI (`npm run test:unit`) (#18).
- Cours Git, chapitre « Branches » : branches, fusion et résolution de conflit, rebase et historique linéaire (#10).
- Cours Git, chapitre « Réparer et collaborer » : reset, revert et stash, dépôt distant et push refusé, défi hotfix en production avec cherry-pick et tags SemVer (#10).

### Corrigé
- pd-08 : le piège `groupby().max()` passait par hasard avec pandas 3 ; le test vérifie maintenant aussi la longueur du bec, différente d'une colonne à l'autre.
- Test de parité navigateur : il nomme la leçon fautive au lieu d'échouer sur un simple délai dépassé.
- CI : le job e2e utilise le Chrome du runner ; il ne dépend plus des miroirs apt d'Ubuntu, tombés pendant le sprint (AUDIT #25).

## [0.5.0] — 2026-11-11

Fin de l'étape 2 : le cours **Data** compte 37 leçons (NumPy, pandas, visualisation, SciPy, scikit-learn, projet guidé).

### Modifié
- Limite d'exécution Python portée de 10 à 20 s, pour importer scikit-learn et entraîner un modèle en WebAssembly (#6).

### Corrigé
- Test e2e instable : le helper concluait pendant l'installation de seaborn (#5).

### Ajouté
- **Projet guidé** en 5 étapes vérifiées : prédire le sexe d'un manchot (cadrage, exploration, baseline et validation mélangée, pipeline, évaluation finale et prédiction des inconnus), avec un guide pour le publier comme projet portfolio sur GitHub (#7).
- Chapitre **scikit-learn** (7 leçons) : fit/predict et évaluation sur données non vues, classification et matrice de confusion, précision/rappel/F1 codés à la main, prétraitement et Pipeline, validation croisée et surapprentissage, forêts aléatoires et GridSearchCV, fuite de données (#6).
- Chapitre **SciPy** (4 leçons) : lois de probabilité, tests d'hypothèse (Welch, intervalles de confiance, comparaisons multiples), corrélation et paradoxe de Simpson sur les manchots, optimisation et ajustement de courbe (#5).

## [0.4.0] — 2026-11-11

### Ajouté
- Chapitre **pandas** (8 leçons) : Series et DataFrame, lecture et exploration de CSV, sélection et filtres, nettoyage, groupby, jointures, dates et séries temporelles, maximum par groupe (#3).
- Jeux de données réels : manchots de Palmer (CC0), météo de Seattle 2012-2015 (NOAA, domaine public), plus deux tables fictives clients et commandes (#3).
- Chapitre **Visualisation** (5 leçons) : figure et axes, choisir le bon graphique, sous-graphiques, pandas.plot et seaborn, graphique honnête. Les défis vérifient les propriétés des figures, pas l'image (#4).
- seaborn 0.13.2 installé à la demande dans le navigateur avec micropip (absent de Pyodide) (#4).
- Backlog de l'étape 3, dont un cours complet CI/CD (#10, #11, #12).

## [0.3.0] — 2026-11-11

### Ajouté
- Processus agile : backlog GitHub Issues, Definition of Ready / Done, modèles de PR et d'issue.
- Jeux de données lisibles via `data/<fichier>` dans le navigateur et en CI (#1).
- Chapitres dans les cours, panneau « Sur ta machine », page Installer (Python, venv, VS Code, Jupyter, Git, WSL) (#1).
- Préchargement de Python à l'ouverture d'une leçon (#1).
- Tests e2e Playwright en CI ; la publication attend la validation et les tests (#1).
- `requirements.txt` aligné sur les versions de Pyodide 0.29.5 (#1).

- Cours **Python data**, module NumPy : 8 leçons (ndarray, vectorisation, indexation et vues, broadcasting, axes, algèbre linéaire et régression par équations normales, aléatoire reproductible, moyenne mobile en O(n)) (#2).
- Test e2e de parité : chaque solution doit aussi passer dans le navigateur (Pyodide 32 bits, JSCPP) (#2).

### Modifié
- Les cours déclarent leur route et leur badge : le routeur n'a plus de cours codé en dur (#1).

## [0.2.0] — 2026-11-11

### Ajouté
- Site modulaire : un fichier de contenu par cours.
- Python réel dans le navigateur (Pyodide 0.29.5) dans un Web Worker : paquets à la demande, figures Matplotlib, arrêt des boucles infinies.
- Validation automatique de tout le contenu (CPython, g++, interpréteur du navigateur) et CI GitHub Actions.
- Publication sur GitHub Pages et Vercel.
- Documentation : README, ARCHITECTURE, AUDIT, PLAN.

## [0.1.0] — 2026-11-11

### Ajouté
- Prototype : 13 leçons Python, 11 leçons C++, roadmaps DevOps, Cloud et ML.
