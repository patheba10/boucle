/* Cours « Observabilité et SRE » (ancien cours « Exploitation ») : Prometheus, PromQL, alertes, tableaux de
   bord, SLO, incidents. Exercices dans le terminal relié à un Prometheus simulé (lib/prom/) et en Python pour
   les calculs de SLO. Les identifiants de leçon (ex-01…) ne changent pas : la progression est conservée. */
import observabilite from "./exploitation/observabilite.js";
import sre from "./exploitation/sre.js";
import { debut, collecte, alertes, fin } from "./exploitation/prometheus.js";
import * as gf from "./exploitation/grafana.js";
import historique from "./exploitation/ansible.js";

export default {
  id: "observabilite", route: "observabilite", badge: "OB", name: "Observabilité et SRE", tag: "SLO", lang: "sh",
  blurb: "Faire tourner un service en production : Prometheus (collecte, exporters, PromQL, alertes, Alertmanager), tableaux de bord Grafana, SLO et budget d'erreur, incidents et post-mortems.",
  note: "Le terminal est relié à un Prometheus qui surveille une boutique en ligne, avec un incident en cours ; node_exporter et Alertmanager s'installent avec apt. Chaque défi vérifie le résultat des requêtes, l'état des cibles ou le trajet des alertes.",
  lessons: [...debut, ...observabilite.slice(0, 3), ...collecte, observabilite[3], ...alertes, ...fin, ...gf.debut, observabilite[4], ...gf.suite, ...gf.fin, ...sre, ...historique.filter((l) => l.id === "ex-11")]
};
