/* Construit public/datasets/corpus-boucle.txt : le texte en français des leçons de Boucle, sans code ni balises.
   C'est le corpus du mini-GPT du module LLM (docs/conception/module-3-llm.md, décision 3).
   Usage : node scripts/extraire_corpus.mjs
   Le fichier est un instantané : les poids pré-entraînés (scripts/entrainer_minigpt.py) en dépendent, on ne le régénère
   donc qu'avec eux. On garde un alphabet fixe (lettres, accents du français, chiffres, ponctuation courante) : les
   autres caractères (symboles mathématiques, flèches…) sont retirés, pour un vocabulaire d'une centaine de caractères. */
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { COURSES } from "../public/content/index.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SORTIE = join(ROOT, "public", "datasets", "corpus-boucle.txt");
// Cours dont la prose sert de corpus : les cours d'IA et de Python, où le vocabulaire est le plus homogène.
export const COURS = ["py", "data", "apprentissage", "dl", "maths"];
export const ALPHABET = " \n" + "abcdefghijklmnopqrstuvwxyz" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ" + "0123456789" +
  "àâäçéèêëîïôöùûüÿœæÀÂÇÉÈÊÎÔÙÛŒ" + ".,;:!?'\"()[]-_/%+=*«»…·×";
const ENTITES = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&nbsp;": " ", "&quot;": '"', "&#39;": "'", "&rarr;": "→", "&times;": "×" };

export function nettoyer(theorie) {
  return theorie
    .replace(/~~~[\s\S]*?\n~~~/g, " ")                 // blocs de code
    .replace(/<(table|pre|details)[\s\S]*?<\/\1>/g, " ") // tableaux, code, questions repliées
    .replace(/@@([^@]*)@@/g, "$1")                      // code en ligne : on garde le mot
    .replace(/<[^>]+>/g, " ")                           // balises restantes
    .replace(/&[a-z#0-9]+;/g, (e) => ENTITES[e] ?? " ")
    .replace(/\$[^$\n]*\$/g, " ")                        // formules
    .replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[−–—]/g, "-")
    .split(/\n\s*\n/).map((p) => [...p].filter((ch) => ALPHABET.includes(ch)).join("").replace(/\s+/g, " ").trim()).filter((p) => p.length > 40 && /[a-zé]/.test(p))
    .join("\n");
}

export function corpus() {
  const morceaux = [];
  for (const c of COURSES) if (COURS.includes(c.id)) for (const l of c.lessons) morceaux.push(nettoyer(l.theory));
  return morceaux.filter(Boolean).join("\n") + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const texte = corpus();
  writeFileSync(SORTIE, texte);
  console.log(`${texte.length} caractères, ${new Set(texte).size} caractères distincts.`);
}
