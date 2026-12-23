/* Cours « Helm » (module F5) : charts, gabarits et valeurs, releases et environnements. Terminal relié au
   cluster kind simulé, avec helm (lib/helm/) ; chaque chapitre se refait sur un vrai cluster kind. */
import lecons from "./helm/lecons.js";

export default {
  id: "helm", route: "helm", badge: "HM", name: "Helm", tag: "helm upgrade", lang: "sh",
  blurb: "Empaqueter une application Kubernetes : charts, gabarits et valeurs, helpers et conditions, releases versionnées, retour arrière et valeurs par environnement.",
  note: "Le terminal est relié à un cluster kind simulé (Kubernetes 1.31) avec helm 3 : les gabarits sont rendus comme par Helm (mêmes messages d'erreur), chaque release est versionnée dans des Secrets, et kubectl montre les objets créés. Chaque défi vérifie la release et l'état du cluster.",
  lessons: lecons
};
