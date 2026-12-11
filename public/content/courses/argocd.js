/* Cours « Argo CD » (module F6) : GitOps, Applications, déploiement par commit, dérive, environnements et retour
   arrière. Terminal relié au cluster kind simulé, à Argo CD et au dépôt ~/gitops (lib/argocd/). */
import lecons from "./argocd/lecons.js";

export default {
  id: "argocd", route: "argocd", badge: "AC", name: "Argo CD", tag: "GitOps", lang: "sh",
  blurb: "Déployer en GitOps : Git comme source de vérité, Applications Argo CD, déploiement par commit, dérive corrigée (selfHeal, prune), Helm par environnement et retour arrière.",
  note: "Le terminal contient un cluster kind simulé, Argo CD 2.13 et un dépôt ~/gitops relié au dépôt distant que lit Argo CD (git simulé, branche main). Le contrôleur compare Git et le cluster avant chaque commande, comme sa boucle de réconciliation. Chaque défi vérifie l'Application, le dépôt et l'état du cluster.",
  lessons: lecons
};
