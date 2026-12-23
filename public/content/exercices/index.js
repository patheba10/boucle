/* Exercices courts, rangés par cours et rattachés aux leçons par leur id (voir content/index.js). */
import py from "./py.js";
import embarque from "./embarque.js";
import devops from "./devops.js";
import algo from "./algo.js";
import robotique from "./robotique.js";
import cuda from "./cuda.js";
import rust from "./rust.js";
import maths from "./maths.js";
import ml from "./ml.js";
import dl from "./dl.js";
import llm from "./llm.js";
import mlops from "./mlops.js";

export const EXERCICES = { ...py, ...algo, ...embarque, ...devops, ...robotique, ...cuda, ...rust, ...maths, ...ml, ...dl, ...llm, ...mlops };
