/* Cours Rust : les bases, la possession et les emprunts, modéliser avec les types, puis la pratique (tests, Cargo,
   concurrence, pièges, mini-projet, entretien). Le code est exécuté par minirust (assets/py/minirust*.py), un
   interpréteur qui applique aussi les vérifications du compilateur enseignées ; en CI, chaque solution est comparée
   à rustc (scripts/validate.mjs). */
import bases from "./rust/bases.js";
import possession from "./rust/possession.js";
import modeliser from "./rust/modeliser.js";
import pratique from "./rust/pratique.js";

export default {
  id: "rust", route: "rust", badge: "RS", name: "Rust", tag: "$ cargo run", lang: "rust",
  blurb: "Un langage aussi rapide que le C, sans erreurs de mémoire : variables et types, possession et emprunts, structures, énumérations et match, erreurs avec Result, traits, itérateurs et durées de vie, jusqu'à un mini-projet.",
  note: "Le Rust est exécuté par un interpréteur pédagogique : il applique les règles du compilateur vues dans le cours (possession, emprunts, mutabilité, durées de vie, types, match exhaustif) et affiche ses erreurs au format de rustc. Il ne gère pas les threads, les macros maison ni les crates : pour ça, cargo sur ta machine.",
  lessons: [...bases, ...possession, ...modeliser, ...pratique]
};
