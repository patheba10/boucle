# Sprint 19.16

**Objectif** : les agents, le protocole MCP et la sécurité des applications de LLM, avec des démonstrations où l'attaque réussit avant d'être bloquée.

| Story | Points | Statut |
|-------|--------|--------|
| #286 IA-3c-3 LLM : agents, MCP et sécurité (llm-21 à llm-23) | 13 | Terminé |

## Conception

- **Un agent factice, mais une vraie boucle.** boucle_llm appelle l'outil le plus proche de la demande parmi ceux dont il sait remplir les arguments obligatoires avec la conversation. C'est assez pour qu'il demande le taux du jour avant de calculer une mensualité, ce qui montre l'enchaînement, la croissance des jetons d'entrée et le traitement des erreurs d'outil. La leçon dit que c'est une règle, pas un raisonnement.
- **MCP : protocole réel, transport simulé.** Le serveur et le client de la leçon s'échangent les vrais messages JSON-RPC. `tests/api/test_contrat_mcp.py` les valide contre les modèles du SDK officiel. Installer le SDK a montré que la version 2 a renommé `FastMCP` en `MCPServer` : la leçon le dit, et l'extrait non exécuté utilise le nouveau nom.
- **L'attaque d'abord.** L'injection indirecte réussit malgré une consigne explicite et des balises de délimitation. Les deux défenses qui la bloquent sont dans le code : moindre privilège et liste blanche. Vient ensuite ce qu'on vérifie automatiquement : les chiffres non sourcés, le masquage des données personnelles.

## Journal

- 22 déc. : issue #286 ; boucle_llm devient un petit agent ; 3 leçons, 6 exercices ; test de contrat MCP.
- 22 déc. : PR #287, CI verte au premier passage ; fusionnée ; version 0.76.0.

## Revue de sprint

13 points livrés sur 13. 3 leçons, 3 défis, 9 quiz, 6 exercices, 6 questions d'entretien. Validation 2073 vérifications, 0 problème ; unitaires 226/226 ; API citées 10 extraits ; contrats 13/13.

## Rétrospective

**Ce qui a marché.** Installer chaque SDK avant d'écrire la leçon : pour la troisième fois dans le fragment 3c (température, `FastMCP`, `processing_class`), une API avait changé depuis les tutoriels courants.

**À améliorer.** Les messages de la leçon MCP sont validés par un test à part, qui recopie leurs valeurs : si la leçon change, le test ne le voit pas.

**À essayer.** Pour 3c-4, faire importer par les tests de contrat les extraits mêmes de la leçon, plutôt qu'une copie.
