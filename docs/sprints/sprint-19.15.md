# Sprint 19.15

**Objectif** : le RAG du cours LLM, sur un corpus où les difficultés réelles existent : des reformulations, des sigles, une annexe périmée, une note de service qui modifie deux règles et des questions sans réponse.

| Story | Points | Statut |
|-------|--------|--------|
| #283 IA-3c-2 LLM : RAG (llm-19, llm-20) | 13 | Terminé |

## Conception

- **Le corpus avant les leçons.** La politique de crédit fictive et ses 25 questions de référence ont été écrites d'abord, puis la recherche mesurée, puis seulement les conclusions rédigées. La politique fait environ 1 600 mots (33 sections), moins que les quinze pages prévues par la conception : c'est assez pour que chaque difficulté visée apparaisse, et les mesures restent lisibles question par question.
- **Les mesures ont décidé du discours.** Les n-grammes de caractères gagnent (22 questions sur 23 dans les 3 premières sections) ; BM25 échoue sur trois écarts de vocabulaire ; la LSA, apprise sur 33 paragraphes, fait moins bien que TF-IDF ; la fusion RRF n'améliore pas la meilleure méthode. La leçon le dit tel quel, y compris quand le résultat contredit ce qu'on attendrait d'un cours (« l'hybride est meilleur »).
- **Le rédacteur factice a été revu deux fois** pendant la story : il recopiait une phrase isolée, puis choisissait par simple recouvrement de mots ; il recopie maintenant le passage où les mots de la question reviennent le plus. Ses erreurs restantes sont nommées dans la leçon comme des limites du modèle factice, et séparées de la seule erreur qui est une vraie leçon de RAG : une note de service placée en tête et citée hors de son périmètre.
- **Le cas qui justifie la leçon llm-20** : sans précaution, la question la plus simple reçoit la règle de l'annexe périmée, avec une citation parfaitement valide. La correction se fait par du code, avec les métadonnées, pas par la consigne.

## Journal

- 22 déc. : issue #283 ; politique et questions de référence ; mesures de cinq recherches.
- 22 déc. : deux révisions de la règle « contexte » de boucle_llm ; leçons, 4 exercices.
- 22 déc. : PR #284, CI verte au premier passage ; fusionnée ; version 0.75.0.

## Revue de sprint

13 points livrés sur 13. 2 leçons, 2 défis, 6 quiz, 4 exercices, 4 questions d'entretien. Validation 2057 vérifications, 0 problème ; unitaires 226/226 ; API citées 8 extraits et contrat 9/9.

## Rétrospective

**Ce qui a marché.** Un jeu de questions typées (directe, reformulée, contradiction, sans réponse) : chaque type a fait apparaître une erreur différente.

**À améliorer.** Le rédacteur factice pèse sur l'évaluation de bout en bout. Ses limites sont dites dans la leçon, mais elles brouillent les totaux.

**À essayer.** Pour le jalon J3 (3c-4), évaluer la recherche et les citations séparément, comme ici, pour que la partie mesurable ne dépende pas du modèle factice.
