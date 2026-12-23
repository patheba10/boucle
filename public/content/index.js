/* Point d'entrée du contenu : ajouter un cours = l'importer ici. */
import python from "./courses/python.js";
import cpp from "./courses/cpp.js";
import rust from "./courses/rust.js";
import maths from "./courses/maths.js";
import apprentissage from "./courses/ml.js";
import data from "./courses/data.js";
import git from "./courses/git.js";
import cicd from "./courses/cicd.js";
import jenkins from "./courses/jenkins.js";
import linux from "./courses/linux.js";
import docker from "./courses/docker.js";
import kubernetes from "./courses/kubernetes.js";
import helm from "./courses/helm.js";
import argocd from "./courses/argocd.js";
import ansible from "./courses/ansible.js";
import observabilite from "./courses/observabilite.js";
import terraform from "./courses/terraform.js";
import aws from "./courses/aws.js";
import ros from "./courses/ros.js";
import sql from "./courses/sql.js";
import api from "./courses/api.js";
import dl from "./courses/dl.js";
import llm from "./courses/llm.js";
import mlops from "./courses/mlops.js";
import elec from "./courses/elec.js";
import logique from "./courses/logique.js";
import embarque from "./courses/embarque.js";
import algo from "./courses/algo.js";
import sysdesign from "./courses/sysdesign.js";
import entretiens from "./courses/entretiens.js";
import roadmaps from "./roadmaps.js";
import installer from "./guides/installer.js";
import installerDevops from "./guides/devops.js";
import { CERTS as certs } from "./certifs/index.js";
import { PROJETS as projets } from "./projets/index.js";
import { EXERCICES } from "./exercices/index.js";
import { DEFIS } from "./defis/index.js";

export const COURSES = [python, data, git, cicd, jenkins, linux, docker, kubernetes, helm, argocd, ansible, observabilite, terraform, aws, sql, api, dl, elec, logique, embarque, ros, algo, sysdesign, entretiens, cpp, rust, maths, apprentissage, llm, mlops];
for (const c of COURSES) for (const l of c.lessons) {
  if (EXERCICES[l.id]) l.exercices = [...(l.exercices || []), ...EXERCICES[l.id]];
  if (DEFIS[l.id]) l.defis = [...(l.defis || []), ...DEFIS[l.id]];
}
/** Ids de leçon cités par les fichiers d'exercices et de défis gradués (npm run validate vérifie qu'ils existent). */
export const EXERCICES_IDS = [...Object.keys(EXERCICES), ...Object.keys(DEFIS)];
export const ROADMAPS = roadmaps;
/* Regroupement des cours par domaine, pour la page Cours et l'accueil (chaque cours dans un seul groupe). */
export const GROUPES = [
  { titre: "Programmer", desc: "Les langages et les bases de l'informatique.", cours: ["py", "cpp", "rust", "algo", "api"] },
  { titre: "Données et IA", desc: "Analyser des données, les interroger, entraîner et déployer des modèles.", cours: ["data", "maths", "apprentissage", "sql", "dl", "llm", "mlops"] },
  { titre: "DevOps et SRE", desc: "Livrer et exploiter : Git, Linux, conteneurs, pipelines, configuration, observabilité.", cours: ["git", "linux", "docker", "kubernetes", "helm", "argocd", "cicd", "jenkins", "ansible", "observabilite"] },
  { titre: "Cloud et architecture", desc: "L'infrastructure par le code, AWS et la conception de systèmes.", cours: ["terraform", "aws", "sysdesign"] },
  { titre: "Hardware et robotique", desc: "Du transistor au microcontrôleur, puis au robot qui se déplace.", cours: ["elec", "logique", "embarque", "ros"] },
  { titre: "Carrière", desc: "Préparer les entretiens et décrocher le poste.", cours: ["entretiens"] }
];
export const INSTALL = installer;
export const INSTALL_DEVOPS = installerDevops;
export const CERTS = certs;
export const PROJETS = projets;
