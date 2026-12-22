/* Cours « LLM et IA générative » (module 3 de la section IA, docs/conception/module-3-llm.md).
   Fragments 3a : fondations (llm-01 à llm-09) ; 3b : entraîner un LLM (llm-10 à llm-13), puis inférence (llm-14 à
   llm-17) ; 3c : construire avec un LLM (llm-18 et suivantes, avec le LLM factice boucle_llm). */
import fondations from "./llm/fondations.js";
import entrainement from "./llm/entrainement.js";
import inference from "./llm/inference.js";
import applications from "./llm/applications.js";

export default {
  id: "llm", route: "llm", badge: "LLM", name: "LLM et IA générative", tag: "NumPy · Keras · transformers", lang: "py",
  blurb: "Comprendre un grand modèle de langage de l'intérieur : perplexité, tokenisation BPE, plongements, attention multi-têtes, positions et RoPE, bloc transformer, BERT, GPT et T5, un mini-GPT entraîné sur les leçons de Boucle et les lois d'échelle ; puis l'entraîner (pré-entraînement, SFT, RLHF et DPO, LoRA) le faire tourner (quantification, décodage, cache KV, coût du service) et construire avec (prompts et sorties structurées validées).",
  note: "Tout ce qui tourne dans ton navigateur est réel : NumPy, et Keras exécuté par la version NumPy de Boucle, vérifiée contre TensorFlow. Les extraits marqués « non exécuté » (Hugging Face, tiktoken) se lancent sur ta machine ; la CI vérifie leurs API aux versions indiquées.",
  lessons: [...fondations, ...entrainement, ...inference, ...applications]
};
