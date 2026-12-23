# Sprint 19.14

**Objectif** : poser la base du fragment 3c. Un LLM factice, fidèle à l'interface d'une vraie API et testé contre elle, puis la première leçon qui s'en sert : prompts et sorties structurées.

| Story | Points | Statut |
|-------|--------|--------|
| #280 IA-3c-1 LLM : le LLM factice boucle_llm et llm-18 | 13 | Terminé |

## Conception

- **Ce qu'imite le modèle factice, et ce qu'il n'imite pas.** boucle_llm reproduit le contrat d'interface : requête, blocs de contenu, raisons d'arrêt, comptes de jetons, erreurs et pannes. Il ne reproduit pas l'intelligence d'un modèle : ses réponses viennent de règles documentées. Chaque leçon le dit en tête, et ne lui fait faire que ce que ses règles savent faire.
- **Un test de contrat plutôt qu'une promesse.** Les leçons disent qu'un code écrit contre boucle_llm marche avec `anthropic.Anthropic()`. `tests/api/test_contrat_boucle_llm.py` le vérifie : chaque champ des objets factices existe dans les modèles du SDK, chaque argument de `create` dans sa signature, et les erreurs ont les mêmes noms et codes HTTP.
- **Ce que ce test a trouvé.** `temperature` n'existe plus dans `messages.create` du SDK 2.23.0. Une recherche l'a confirmé : les paramètres d'échantillonnage ont quitté les signatures du SDK 2.x, et les modèles Claude récents refusent les valeurs autres que celles par défaut. Le faux client a été aligné, et les leçons llm-15 et llm-17, publiées la veille, corrigées : elles présentaient la température comme un réglage universel des API.
- **Le texte libre** passe par le mini-GPT, recodé en NumPy pur dans le module (sans Keras). Il génère exactement le même texte que le modèle Keras de la leçon llm-08, et un test le vérifie.
- **La leçon montre ce qu'on attend d'une intégration** : refuser une demande incomplète plutôt que de laisser passer des valeurs inventées, et borner les reprises.

## Journal

- 22 déc. : découpage du fragment 3c en quatre parties ; issue #280.
- 22 déc. : boucle_llm, 6 tests unitaires, test de contrat, test e2e ; deux ajustements des règles d'extraction trouvés sur l'exemple de la leçon (les balises de délimitation comptaient comme des mots-clés ; le premier nombre d'une proposition n'était pas toujours le bon).
- 22 déc. : PR #281, CI verte au premier passage ; fusionnée ; version 0.74.0.

## Revue de sprint

13 points livrés sur 13. Validation 2047 vérifications, 0 problème ; unitaires 226/226 ; API citées 7 extraits et contrat 9/9.

## Rétrospective

**Ce qui a marché.** Vérifier le SDK avant d'écrire le module : la disparition de `temperature` est apparue avant qu'une leçon ne repose dessus.

**À améliorer.** Les leçons llm-15 et llm-17 citaient un fait d'API (la température) sans l'avoir vérifié sur l'API visée : la règle « aucune API sans vérification » valait aussi pour ce paragraphe de cours.

**À essayer.** Pour 3c-2, écrire la politique de crédit fictive et son jeu de questions avant les leçons, et mesurer la recherche avant de rédiger les conclusions.
