/* Cours « LLM et IA générative » (module 3 de la section IA, docs/conception/module-3-llm.md).
   Fragment 3a : fondations (llm-01 à llm-09). Les fragments 3b (entraînement et inférence) et 3c (applications et
   intégration) compléteront ce cours. */
import fondations from "./llm/fondations.js";

export default {
  id: "llm", route: "llm", badge: "LLM", name: "LLM et IA générative", tag: "NumPy · Keras · transformers", lang: "py",
  blurb: "Comprendre un grand modèle de langage de l'intérieur : perplexité, tokenisation BPE, plongements, attention multi-têtes, positions et RoPE, bloc transformer, BERT, GPT et T5, puis un mini-GPT entraîné sur les leçons de Boucle, et les lois d'échelle pour dimensionner un modèle.",
  note: "Tout ce qui tourne dans ton navigateur est réel : NumPy, et Keras exécuté par la version NumPy de Boucle, vérifiée contre TensorFlow. Les extraits marqués « non exécuté » (Hugging Face, tiktoken) se lancent sur ta machine ; la CI vérifie leurs API aux versions indiquées.",
  lessons: [...fondations]
};
