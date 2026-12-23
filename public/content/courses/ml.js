/* Cours « Machine Learning » (module 1 de la section IA). Il reprend les leçons scikit-learn du cours Python data
   (identifiants sk-* conservés : la progression des apprenants est intacte) et les complète, section par section.
   Les leçons sk-03 et sk-05 sont insérées dans la section Évaluation et validation. */
import cadre from "./ml/cadre.js";
import donnees from "./ml/donnees.js";
import lineaires from "./ml/lineaires.js";
import autres from "./ml/autres.js";
import ensembles from "./ml/ensembles.js";
import nonsup from "./ml/nonsup.js";
import evaluation from "./ml/evaluation.js";
import series from "./ml/series.js";
import projet from "./ml/projet.js";
import sklearn from "./data/sklearn.js";

const sk = (id, section) => ({ ...sklearn.find((l) => l.id === id), section });
const parId = (liste, id) => liste.find((l) => l.id === id);

export default {
  id: "apprentissage", route: "machine-learning", badge: "ML", name: "Machine Learning", tag: "model.fit(X, y)", lang: "py",
  blurb: "Le machine learning classique avec scikit-learn, de façon rigoureuse : cadre et risque empirique, biais et variance, préparation des données sans fuite (valeurs manquantes, encodage, mise à l'échelle, sélection, classes déséquilibrées), puis les modèles (linéaires, arbres, ensembles, non supervisé), leur évaluation honnête (métriques, calibration, validation croisée, réglage, interprétabilité), les séries temporelles, un mini-projet de scoring de crédit et un entraînement à l'entretien.",
  note: "Ce cours suppose « Maths pour le ML » et les bases de pandas. Les données de prêts sont fictives, générées pour Boucle avec les défauts des vraies données ; le mini-projet utilise le jeu public German Credit (UCI, CC BY 4.0). Le premier lancement charge scikit-learn : compte quelques secondes.",
  lessons: [
    parId(cadre, "mc-01"), sk("sk-01", "Cadre"), parId(cadre, "mc-02"),
    ...["mc-03", "mc-04", "mc-05"].map((id) => parId(donnees, id)), sk("sk-04", "Préparer les données"),
    parId(donnees, "mc-06"), parId(donnees, "mc-07"), sk("sk-07", "Préparer les données"),
    ...lineaires,
    sk("sk-02", "Autres modèles"), ...autres,
    sk("sk-06", "Méthodes d'ensemble"), ...ensembles,
    ...nonsup,
    parId(evaluation, "mc-23"), sk("sk-03", "Évaluation et validation"), parId(evaluation, "mc-24"), parId(evaluation, "mc-25"),
    sk("sk-05", "Évaluation et validation"), ...["mc-26", "mc-27", "mc-28"].map((id) => parId(evaluation, id)),
    ...series,
    ...projet
  ]
};
