# Sprint 19.13

**Objectif** : la seconde moitié du fragment 3b, « Faire tourner un LLM » : quantification et distillation, décodage, service et coût, et la leçon d'entretien qui clôt les fragments 3a et 3b.

| Story | Points | Statut |
|-------|--------|--------|
| #277 IA-3b-2 LLM : faire tourner un LLM (llm-14 à llm-17) | 13 | Terminé |

## Conception

- **Le mini-GPT sert encore de banc d'essai.** La quantification est mesurée sur sa perplexité, dans le navigateur, avec les deux moteurs. int8 ne coûte rien ; int4 par tenseur multiplie la perplexité par 2,4 ; par groupes de 32, par 1,18 seulement ; int3 dégrade fortement le modèle. Les stratégies de décodage sont comparées sur ses générations : le glouton répète deux tiers de ses 4-grammes, τ = 1,5 n'écrit plus le français.
- **Un budget de 20 secondes respecté.** La perplexité est mesurée sur 64 fenêtres de test au lieu de 217, et la leçon le dit : seule la comparaison entre réglages compte.
- **Un modèle de coût aux hypothèses déclarées.** Bande passante, calcul et prix horaire sont des ordres de grandeur arrondis, annoncés comme tels, et non des fiches techniques. Ce qu'on en tire ne dépend pas de leur valeur exacte : jusqu'à 64 requêtes, le temps par pas double à peine pendant que le débit est multiplié par 31, puis le cache KV devient la limite.
- **Ce qui n'est pas vérifié est dit.** vLLM s'installe avec un GPU : sa commande vient de sa documentation, en bloc de texte, et la leçon précise qu'elle n'est pas vérifiée par la CI.

## Journal

- 21 déc. : issue #277 ; 4 leçons, 6 exercices, 17 questions d'entretien.
- 21 déc. : PR #278, CI verte au premier passage ; fusionnée ; version 0.73.0.

## Revue de sprint

13 points livrés sur 13. 4 leçons (dont une d'entretien), 3 défis, 11 quiz, 6 exercices. Validation 2041 vérifications, 0 problème ; unitaires 220/220.

**Bilan du fragment 3b** (sprints 19.12 et 19.13) : 8 leçons, 14 exercices, 26 questions d'entretien. Le cours LLM compte 17 leçons sur les 26 prévues.

## Rétrospective

**Ce qui a marché.** Livrer le fragment en deux moitiés : chacune était en ligne avant que la suivante commence.

**À améliorer.** Les vérifications locales s'arrêtent avant TensorFlow et les tests e2e, laissés à la CI pour gagner du temps. Ça a tenu, mais seulement parce que les leçons n'ajoutaient aucun code Keras nouveau.

**À essayer.** Pour 3c, écrire et tester le LLM factice `boucle_llm` dans une story à part, avant les leçons qui s'en servent.
