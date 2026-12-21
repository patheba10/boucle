# Sprint 19.11

**Objectif** : ouvrir le module 3 par ses fondations : comprendre un LLM de l'intérieur, de la perplexité au mini-GPT, et le dimensionner. Appliquer la conception du module (`docs/conception/module-3-llm.md`), en commençant par la mesure qui décidait du mini-GPT.

| Story | Points | Statut |
|-------|--------|--------|
| #271 IA-3a LLM : fondations (llm-01 à llm-09) | 21 | Terminé |

## Conception

- **La mesure d'abord.** `MultiHeadAttention` a été ajoutée à minikeras et vérifiée contre Keras 3.16 (mêmes sorties, mêmes scores, mêmes poids après entraînement), puis un pas d'entraînement du mini-GPT a été chronométré : 0,52 s, puis 0,18 s après deux optimisations trouvées au profileur (des produits matriciels à la place d'`einsum`, et une `erf` vectorisée : `np.vectorize(math.erf)` faisait une boucle Python par valeur). Avec la limite de 20 s par exécution du navigateur, un entraînement complet est impossible : le repli prévu s'applique. Le modèle est entraîné hors ligne par `scripts/entrainer_minigpt.py`, avec exactement le code de la leçon, et le navigateur entraîne un modèle réduit pour voir la perte baisser.
- **Le corpus devient un instantané.** Les poids dépendent du vocabulaire : régénérer le corpus à chaque nouvelle leçon les rendrait faux. `corpus-boucle.txt` n'est régénéré qu'avec eux.
- **Le premier entraînement surapprenait** (perte 1,27 en entraînement, 1,85 en validation). Avec un dropout de 0,2 et un arrêt précoce : 1,47 et 1,63. La leçon cite les deux, comme piège.
- **Chaque comparaison est faite sur le même terrain** : le mini-GPT (perplexité 5,10) et les n-grammes (6,89 au mieux) sont mesurés sur les mêmes 10 % de fin du corpus. Le mini-GPT pré-entraîné génère le même texte, caractère pour caractère, avec minikeras et avec TensorFlow.
- **Ce qui n'est pas exécutable est vérifié autrement.** Le nouveau job « Vérifier les API citées » contrôle les extraits non exécutés : modules, attributs, arguments nommés, tâches de pipeline et encodages de tiktoken, aux versions épinglées. Il a trouvé deux écarts avec la conception avant même d'écrire les leçons : transformers 5.27.1 impose tokenizers 0.23 (la conception citait 1.0.0), et la tâche `text2text-generation` n'existe plus dans transformers 5. La sortie du BPE de la bibliothèque `tokenizers`, citée dans la leçon llm-02, vient d'une exécution locale.
- **Les chiffres des lois d'échelle viennent des articles** : constantes de Hoffmann et al. (2022) et du réajustement de Besiroglu et al. (2024), configuration publiée de Llama 3 8B. La leçon montre que les constantes publiées donnent 59 jetons par paramètre, contre 18 pour le réajustement : une loi d'échelle donne des ordres de grandeur.

## Journal

- 21 déc. : conception arrêtée (PR #270) ; milestone 35 et issue #271.
- 21 déc. : `MultiHeadAttention` et pertes par position dans minikeras ; découverte en route : Keras 3 range les clés des journaux par ordre alphabétique, minikeras les rangeait dans l'ordre de calcul. Corrigé et testé.
- 21 déc. : mesures, entraînement hors ligne (deux essais), 9 leçons, 19 exercices, job CI.
- 21 déc. : PR #272, CI verte au premier passage (12 vérifications) ; fusionnée ; version 0.71.0.

## Revue de sprint

21 points livrés sur 21. 9 leçons, 9 défis, 27 quiz, 19 exercices, 22 questions d'entretien. Validation 2004 vérifications, 0 problème ; unitaires 220/220 ; parité minikeras / Keras 67/67 ; vérification TensorFlow 68/68 ; API citées 3 extraits, 0 problème.

## Rétrospective

**Ce qui a marché.** Mesurer avant d'écrire : le choix du repli s'est fait sur un chiffre, et les deux optimisations trouvées au passage servent tous les modèles de minikeras. Le job d'API a justifié son coût dès le premier fragment.

**À améliorer.** Les méthodes appelées sur des objets construits à l'exécution (`enc.encode`, `modele.generate`) échappent au vérificateur statique. Le fragment 3b en citera davantage (TRL, PEFT, vLLM).

**À essayer.** Pour 3b, faire vérifier ces appels de méthodes en construisant les objets sans téléchargement quand la bibliothèque le permet (une configuration minuscule plutôt qu'un modèle du Hub).
