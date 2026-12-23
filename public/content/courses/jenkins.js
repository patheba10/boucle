/* Cours « Jenkins » (module F2) : Jenkinsfile déclaratifs analysés et builds simulés dans le navigateur
   (lib/jenkins/), chaque chapitre se refaisant sur un vrai Jenkins (guide des outils DevOps). */
import bases from "./jenkins/bases.js";
import pro from "./jenkins/pro.js";

export default {
  id: "jenkins", route: "jenkins", badge: "JK", name: "Jenkins", tag: "pipeline {", lang: "groovy",
  blurb: "Écrire des pipelines Jenkins déclaratifs : agents et conteneurs, secrets, conditions par branche, parallélisme, validations manuelles, et passer de GitHub Actions à Jenkins.",
  note: "Chaque Jenkinsfile est vérifié comme le ferait Jenkins (mêmes messages d'erreur), puis Boucle simule des builds : branche, pull request, tag, stage en échec, validation refusée. Tu vois les stages exécutés ou sautés, les blocs post et la console, sans serveur.",
  lessons: [...bases, ...pro]
};
