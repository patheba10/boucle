/* Projets capstone, par roadmap (étape 9). Format : voir lib/projets.js et scripts/validate.mjs. */
import devops from "./devops.js";
import cloud from "./cloud.js";
import ml from "./ml.js";
import iot from "./iot.js";
import robotique from "./robotique.js";

export const PROJETS = [...devops, ...cloud, ...ml, ...iot, ...robotique];
