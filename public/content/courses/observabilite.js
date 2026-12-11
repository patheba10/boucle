/* Cours « Observabilité et SRE » (ancien cours « Exploitation ») : Prometheus, PromQL, alertes, tableaux de
   bord, SLO, incidents. Exercices dans le terminal relié à un Prometheus simulé (lib/prom/) et en Python pour
   les calculs de SLO. Les identifiants de leçon (ex-01…) ne changent pas : la progression est conservée. */
import observabilite from "./exploitation/observabilite.js";
import sre from "./exploitation/sre.js";
import historique from "./exploitation/ansible.js";

export default {
  id: "observabilite", route: "observabilite", badge: "OB", name: "Observabilité et SRE", tag: "SLO", lang: "sh",
  blurb: "Faire tourner un service en production : métriques et PromQL, alertes, tableaux de bord, SLO et budget d'erreur, incidents et post-mortems.",
  note: "Le terminal est relié à un Prometheus qui surveille une boutique en ligne, avec un incident en cours. Chaque défi vérifie le résultat des requêtes ou l'état des alertes.",
  lessons: [...observabilite, ...sre, ...historique.filter((l) => l.id === "ex-11")]
};
