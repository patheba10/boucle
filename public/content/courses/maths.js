/* Cours « Maths pour le ML » (module 0 de la section IA) : algèbre linéaire, calcul différentiel, probabilités et
   maximum de vraisemblance, chaque notion appliquée avec NumPy et SciPy. Prérequis des cours Machine Learning,
   Deep learning et LLM. */
import algebre from "./maths/algebre.js";
import calcul from "./maths/calcul.js";
import probas from "./maths/probas.js";
import projet from "./maths/projet.js";

export default {
  id: "maths", route: "maths-ml", badge: "Σ", name: "Maths pour le ML", tag: "A = U Σ Vᵀ", lang: "py",
  blurb: "Les maths qui font tourner le machine learning, codées avec NumPy : vecteurs et similarité cosinus, matrices et systèmes, valeurs propres, SVD, gradient et règle de la chaîne, probabilités, Bayes et maximum de vraisemblance, jusqu'à une régression linéaire résolue de trois façons.",
  note: "Ce cours suppose les bases de NumPy (np-01 à np-05 du cours Python data). Chaque leçon part de l'intuition, puis donne les formules et les pièges ; tout le code tourne dans ton navigateur.",
  lessons: [...algebre, ...calcul, ...probas, ...projet]
};
