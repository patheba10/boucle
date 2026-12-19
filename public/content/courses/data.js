/* Cours « Python data » : NumPy, puis pandas, visualisation, SciPy, et un projet guidé. Les leçons scikit-learn
   (data/sklearn.js) sont servies par le cours Machine Learning. */
import numpy from "./data/numpy.js";
import pandas from "./data/pandas.js";
import viz from "./data/viz.js";
import scipy from "./data/scipy.js";
import projet from "./data/projet.js";

export default {
  id: "data", route: "data", badge: "np", name: "Python data", tag: "import numpy as np", lang: "py",
  blurb: "NumPy, pandas, Matplotlib et SciPy, puis un projet complet pour ton portfolio : les outils de la data science, avec les vraies bibliothèques dans ton navigateur. Le machine learning a désormais son propre cours.",
  note: "Ce cours suppose les bases du cours Python (fonctions, listes, dictionnaires). Le premier lancement charge NumPy (quelques Mo) : compte quelques secondes.",
  lessons: [...numpy, ...pandas, ...viz, ...scipy, ...projet]
};
