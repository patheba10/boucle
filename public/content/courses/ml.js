/* Cours « Machine Learning » (module 1 de la section IA). Il reprend les leçons scikit-learn du cours Python data
   (identifiants sk-* conservés : la progression des apprenants est intacte) et les complète, section par section.
   Les leçons sk-03 et sk-05 rejoindront la section Évaluation dans la dernière livraison du module. */
import cadre from "./ml/cadre.js";
import donnees from "./ml/donnees.js";
import lineaires from "./ml/lineaires.js";
import autres from "./ml/autres.js";
import ensembles from "./ml/ensembles.js";
import nonsup from "./ml/nonsup.js";
import sklearn from "./data/sklearn.js";

const sk = (id, section) => ({ ...sklearn.find((l) => l.id === id), section });
const parId = (liste, id) => liste.find((l) => l.id === id);

export default {
  id: "apprentissage", route: "machine-learning", badge: "ML", name: "Machine Learning", tag: "model.fit(X, y)", lang: "py",
  blurb: "Le machine learning classique avec scikit-learn, de façon rigoureuse : cadre et risque empirique, biais et variance, préparation des données sans fuite (valeurs manquantes, encodage, mise à l'échelle, sélection, classes déséquilibrées), puis les modèles, leur évaluation et un mini-projet.",
  note: "Ce cours suppose « Maths pour le ML » et les bases de pandas. Les données de prêts sont fictives, générées pour Boucle avec les défauts des vraies données. Le premier lancement charge scikit-learn : compte quelques secondes.",
  lessons: [
    parId(cadre, "mc-01"), sk("sk-01", "Cadre"), parId(cadre, "mc-02"),
    ...["mc-03", "mc-04", "mc-05"].map((id) => parId(donnees, id)), sk("sk-04", "Préparer les données"),
    parId(donnees, "mc-06"), parId(donnees, "mc-07"), sk("sk-07", "Préparer les données"),
    ...lineaires,
    sk("sk-02", "Autres modèles"), ...autres,
    sk("sk-06", "Méthodes d'ensemble"), ...ensembles,
    ...nonsup,
    ...["sk-03", "sk-05"].map((id) => sk(id, "Évaluation : premières leçons"))
  ]
};
