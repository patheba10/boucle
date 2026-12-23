/* Projets capstone de la roadmap ML (US-10b #107). pj-ml-api est devenu le fil rouge de la section IA (#252) :
   l'identifiant est conservé, les jalons J2 à J4 sont reliés aux leçons dl-38, llm-26 et mlops-13. */
export default [
  {
    id: "pj-ml-api", roadmap: "ml", titre: "Fil rouge : plateforme de scoring de crédit assistée par IA", niveau: "Intermédiaire à avancé", duree: "8 à 10 semaines, en 4 jalons",
    resume: "Le projet qui traverse la section IA : un modèle de scoring évalué honnêtement (ML), un réseau de neurones comparé (deep learning), un assistant qui explique les décisions (LLM), puis une API surveillée en production (MLOps).",
    technos: ["pandas", "scikit-learn", "Keras ou PyTorch", "API d'un LLM", "MLflow", "FastAPI", "Docker", "GitHub Actions", "pytest"],
    contexte: `<p>Une banque veut décider plus vite des demandes de crédit à la consommation, sans perdre la maîtrise du risque ni la capacité d'expliquer ses refus. Le projet se construit en quatre jalons, un par module de la section IA, sur le jeu public <strong>German Credit</strong> (UCI, CC BY 4.0, fourni dans Boucle) et sa matrice de coûts : accorder un crédit à un mauvais payeur coûte 5, refuser un bon client coûte 1. Le recruteur ne veut pas voir un notebook isolé : il veut une métrique justifiée par le métier, une comparaison honnête, des décisions expliquées et un service qui tourne.</p>`,
    exigences: [
      "J1 (Machine Learning) : un jeu de test mis de côté au début ; une référence et au moins deux modèles comparés par validation croisée (moyenne ± écart-type) ; un Pipeline scikit-learn unique, sans fuite ; un seuil choisi par les coûts sur des prédictions hors pli ; un score de test annoncé une seule fois ; la calibration vérifiée.",
      "J1 : une page de limites (taille et ancienneté des données, erreurs de codage connues, variables sensibles) et une comparaison des taux de refus entre groupes.",
      "J2 (Deep learning, leçon dl-38) : un réseau de neurones tabulaire (plongements des variables catégorielles, API fonctionnelle à plusieurs entrées) comparé au modèle J1 sur les mêmes plis, avec arrêt précoce ; conclusion honnête, même s'il ne gagne pas.",
      "J3 (LLM, leçon llm-26) : un assistant qui rédige l'explication d'une décision à partir des contributions SHAP du dossier (exactes pour une régression logistique) et d'une politique de crédit (RAG sur un document fourni), sans inventer de chiffres ; un jeu de questions d'évaluation ; aucune clé d'API dans le dépôt.",
      "J4 (MLOps, leçon mlops-13) : le modèle versionné dans MLflow ; une API FastAPI @@POST /predire@@ validée par Pydantic, conteneurisée, testée par pytest dans la CI ; un rapport de dérive par variable avec un seuil d'alerte ; une fiche du modèle (model card)."
    ],
    architecture: `german_credit.csv ──▶ J1 : pipeline scikit-learn (référence, modèles, seuil de coût) ──┐
                     └─▶ J2 : réseau de neurones tabulaire, mêmes plis ─────────────────┤ meilleur modèle
                                                                                       ▼
                                                                                    MLflow (J4)
                                                                                       │
   client ──▶ API FastAPI (Docker, J4) ──▶ décision + valeurs SHAP ──▶ J3 : assistant LLM ──▶ explication rédigée
                     │                                                    ▲
                     └─▶ journal des entrées ──▶ rapport de dérive (J4)   └── politique de crédit (RAG)`,
    jalons: [
      { id: "j1-ml", titre: "J1 · Modèle de scoring (Machine Learning)", livrables: ["Notebook ou script : référence, modèles en validation croisée, seuil de coût, score de test unique", "Calibration, comparaison entre groupes, page de limites"] },
      { id: "j2-dl", titre: "J2 · Réseau de neurones (Deep learning)", livrables: ["Réseau tabulaire avec plongements, mêmes plis que J1", "Tableau comparatif et conclusion argumentée"] },
      { id: "j3-llm", titre: "J3 · Assistant d'explication (LLM)", livrables: ["Explication rédigée à partir des valeurs SHAP et de la politique de crédit", "Jeu d'évaluation des explications (exactitude des chiffres, absence d'invention)"] },
      { id: "j4-mlops", titre: "J4 · Mise en production (MLOps)", livrables: ["API FastAPI conteneurisée, tests pytest, CI", "Suivi MLflow, rapport de dérive avec seuil, fiche du modèle"] }
    ],
    criteres: [
      "J1 : le modèle retenu bat « tout refuser » et « tout accepter » en coût moyen, sur le test, avec un seuil choisi hors pli.",
      "Le jeu de test n'est utilisé qu'une fois par jalon, et son score est dans le README.",
      "J3 : sur le jeu d'évaluation, aucune explication ne cite un chiffre absent du dossier ou de la politique.",
      "J4 : l'API répond en moins de 50 ms au 95e centile ; une dérive simulée (une variable décalée) est détectée."
    ],
    extensions: ["Refaire J1 sur le jeu corrigé South German Credit (UCI, 2019) et comparer.", "Réentraînement automatique déclenché par la dérive.", "Optimiser directement le coût en validation croisée (TunedThresholdClassifierCV)."],
    lecons: ["mc-32", "mc-24", "mc-25", "mc-26", "mc-28", "dl-38", "dl-30", "dl-26", "llm-26", "llm-20", "llm-24", "mlops-13", "mlops-06", "mlops-08", "mlops-12", "sql-10", "api-04", "dl-15"],
    liens: [["German Credit (UCI)", "https://archive.ics.uci.edu/dataset/144/statlog+german+credit+data"], ["Guide scikit-learn", "https://scikit-learn.org/stable/user_guide.html"], ["MLflow", "https://mlflow.org/docs/latest/index.html"]]
  },
  {
    id: "pj-vision-mobile", roadmap: "ml", titre: "Classifieur d'images pour mobile, de Keras à LiteRT", niveau: "Avancé", duree: "3 à 4 semaines",
    resume: "Un réseau convolutif entraîné par transfert, quantifié en int8 et exécuté sur téléphone ou Raspberry Pi, avec la perte de précision et la latence mesurées.",
    technos: ["TensorFlow", "Keras", "MobileNet", "LiteRT", "quantification int8", "Raspberry Pi ou Android"],
    contexte: `<p>Une coopérative agricole veut reconnaître trois maladies des feuilles directement sur un téléphone, sans connexion dans les champs. Le projet relie le deep learning et l'embarqué : transfert d'apprentissage, conversion, quantification, et mesure honnête de ce qu'on perd en précision contre ce qu'on gagne en taille et en vitesse.</p>`,
    exigences: [
      "Un jeu d'images public (par exemple PlantVillage) réduit à 3 ou 4 classes, séparé en entraînement, validation et test.",
      "Un modèle par transfert d'apprentissage depuis MobileNet, avec augmentation de données et arrêt précoce.",
      "La conversion en .tflite en float32, puis en int8 complet avec un jeu représentatif.",
      "Un tableau comparatif : exactitude, taille du fichier, latence d'inférence pour Keras, float32 et int8.",
      "Une démonstration sur un vrai appareil (Raspberry Pi avec ai-edge-litert, ou application Android) avec la latence mesurée sur l'appareil.",
      "Un notebook reproductible (Colab accepté) et un README avec les résultats."
    ],
    architecture: `images ──▶ augmentation ──▶ MobileNet gelé + tête entraînée ──▶ affinage
                                                        │
                                   TFLiteConverter (float32, puis int8 + jeu représentatif)
                                                        │
                                  modele_int8.tflite ──▶ appareil : interpréteur LiteRT ──▶ classe + latence`,
    jalons: [
      { id: "donnees", titre: "Données", livrables: ["Jeu réduit et séparé, classes équilibrées ou pondérées", "Augmentation de données visualisée"] },
      { id: "modele", titre: "Modèle", livrables: ["Transfert puis affinage, courbes d'entraînement", "Exactitude de test et matrice de confusion"] },
      { id: "conversion", titre: "Conversion et quantification", livrables: ["Fichiers float32 et int8", "Tableau exactitude, taille, latence"] },
      { id: "appareil", titre: "Sur l'appareil", livrables: ["Démonstration filmée ou captures", "Latence mesurée sur l'appareil, au 95e centile"] }
    ],
    criteres: [
      "Le modèle int8 perd moins de 2 points d'exactitude par rapport à Keras.",
      "Le modèle int8 est au moins 3 fois plus petit que le float32.",
      "L'inférence sur l'appareil prend moins de 100 ms par image.",
      "Tout se reproduit depuis le notebook et le README."
    ],
    extensions: ["Entraînement conscient de la quantification si la perte dépasse 2 points.", "Délégué GPU ou NPU sur Android et comparaison."],
    lecons: ["dl-14", "dl-17", "dl-18", "dl-19"],
    liens: [["LiteRT (Google AI Edge)", "https://ai.google.dev/edge/litert"], ["Keras : transfert d'apprentissage", "https://keras.io/guides/transfer_learning/"]]
  }
];
