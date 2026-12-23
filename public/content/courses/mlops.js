/* Cours « MLOps : du modèle à la production » (module MLOps de la section IA). Partie 1 : suivre et versionner
   (mlops-01 à mlops-03), partie 2 : servir et tester (mlops-04 à mlops-06), partie 3 : surveiller (mlops-07 à mlops-10),
   partie 4 : gouverner (mlops-11 à mlops-13, jalon J4). Dans le navigateur, « mlflow » est miniflow ; la CI rejoue le code avec le vrai MLflow. */
import suivre from "./mlops/suivre.js";
import servir from "./mlops/servir.js";
import surveiller from "./mlops/surveiller.js";
import gouverner from "./mlops/gouverner.js";

export default {
  id: "mlops", route: "mlops", badge: "MLOps", name: "MLOps : du modèle à la production", tag: "MLflow · FastAPI · Docker", lang: "py",
  blurb: "Ce qu'il faut pour qu'un modèle serve vraiment : des résultats reproductibles (graines, environnement, données versionnées), des expériences suivies avec MLflow, un registre de modèles avec ses versions et ses alias, puis l'API, les tests, la surveillance de la dérive et la gouvernance.",
  note: "MLflow ne tourne pas dans un navigateur : Boucle le remplace par miniflow, qui a la même API pour ce que le cours utilise. La CI exécute le même code avec le vrai MLflow 3.19 et vérifie les mêmes résultats.",
  lessons: [...suivre, ...servir, ...surveiller, ...gouverner]
};
