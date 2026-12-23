/* Cours Argo CD : dépôt GitOps de départ, Applications et mise en place (cluster kind simulé + Argo CD). */
import { k8sSetup, IMG } from "../kubernetes/commun.js";
import { CHART_FILES } from "../helm/lecons.js";
export { R } from "../linux/tag.js";
export { IMG };

export const URL = "https://github.com/eleve/gitops.git";
export const G = "/home/eleve/gitops";
export const PASSWORD = "Zq7vR2xK9mWp4Ld";
export const INSTALL = "https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml";
export const SERVER = "https://kubernetes.default.svc";

export const DEP = (v = "1.0", replicas = 2) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  labels:
    app: boutique
spec:
  replicas: ${replicas}
  selector:
    matchLabels:
      app: boutique
  template:
    metadata:
      labels:
        app: boutique
    spec:
      containers:
        - name: api
          image: ${IMG}:${v}
          ports:
            - name: http
              containerPort: 8000
`;
export const SVC = `apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  selector:
    app: boutique
  ports:
    - port: 80
      targetPort: http
`;
export const OLD_CM = `apiVersion: v1
kind: ConfigMap
metadata:
  name: ancienne-config
data:
  MODE: legacy
`;
const README = "# Dépôt GitOps\n\nÉtat voulu du cluster, lu par Argo CD.\n\n- apps/boutique : manifestes de l'API\n- charts/boutique : chart Helm de l'API\n- argocd : Applications Argo CD\n";
const chart = Object.fromEntries(Object.entries(CHART_FILES).map(([p, t]) => ["charts/boutique/" + p, t]));

export const C1 = { msg: "Boutique 1.0", files: { "README.md": README, "apps/boutique/deployment.yaml": DEP(), "apps/boutique/service.yaml": SVC, ...chart } };

/** Application Argo CD de la boutique (manifestes simples). */
export const APP = ({ name = "boutique", path = "apps/boutique", ns = "boutique", auto = null, finalizer = false } = {}) => `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: ${name}
  namespace: argocd
${finalizer ? "  finalizers:\n    - resources-finalizer.argocd.argoproj.io\n" : ""}spec:
  project: default
  source:
    repoURL: ${URL}
    path: ${path}
    targetRevision: HEAD
  destination:
    server: ${SERVER}
    namespace: ${ns}
  syncPolicy:
${auto ? (auto.prune || auto.selfHeal ? "    automated:\n" + (auto.prune ? "      prune: true\n" : "") + (auto.selfHeal ? "      selfHeal: true\n" : "") : "    automated: {}\n") : ""}    syncOptions:
      - CreateNamespace=true
`;

/** Mise en place : cluster kind, dépôt ~/gitops déjà poussé, Argo CD installé (ou non), Applications. */
export function gitopsSetup({ commits = [C1], apps = [], installed = true, login = true, drift, files = {}, cwd = G } = {}) {
  const base = k8sSetup({ files, cwd });
  return { ...base, gitops: { dir: G, url: URL, commits }, ...(installed ? { argocd: { apps, login, ...(drift ? { drift } : {}) } } : {}) };
}
