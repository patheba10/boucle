# Sprint 18.14

**Objectif** : ajouter l'apprentissage du Rust, avec des défis exécutables dans le navigateur et les erreurs du compilateur, qui font l'essentiel de l'apprentissage de ce langage.

| Story | Points | Statut |
|-------|--------|--------|
| #235 R1 minirust : l'interpréteur Rust du navigateur | 13 | Terminé |
| #236 R2 Cours Rust | 8 | Terminé |

## Conception

- **Le compilateur fait partie du cours.** En Rust, on apprend surtout en lisant les refus du compilateur. Un interpréteur qui accepterait tout ne servirait à rien : minirust applique d'abord les règles enseignées (possession, emprunts, mutabilité, durées de vie, match exhaustif), puis exécute. Les messages reprennent le format et les codes de rustc, pour que l'apprenant retrouve les mêmes sur sa machine.
- **Pas de rustc en WebAssembly.** Il pèse des dizaines de mégaoctets et ne tourne pas dans un worker sans serveur. minirust est écrit en Python et tourne dans le worker Pyodide déjà utilisé par le C et CUDA : rien de plus à télécharger qu'environ 250 ko de sources.
- **Prudent plutôt que faux.** L'analyse des emprunts est lexicale (dernière utilisation d'une référence), avec le genre des variables déduit de leur initialisation. Quand le type n'est pas connu, minirust ne signale rien : il peut accepter un programme que rustc refuserait, jamais l'inverse sur le contenu du cours.
- **rustc reste la référence.** En CI, chaque solution et chaque extrait passe par rustc et par minirust : même sortie, même verdict. Les extraits « erreur » doivent être refusés par les deux.

## Journal

- 19 déc. : milestone « Cours Rust », issues #235 et #236.
- 19 déc. : parité testée sur une cinquantaine de programmes et d'erreurs classiques. Corrigés en route : priorité de `as` dans une division, instruction-bloc suivie d'une référence (`for … { } &s[..]`), littéraux d'octets, modules imbriqués, surcharge d'opérateurs, `std::cmp::Reverse`, et un faux E0505 quand une variable masquée empruntait son ancienne valeur. PR #237, CI verte, fusionnée.
- 19 déc. : les 18 leçons, exercices et roadmap ; un faux E0594 sur une liaison `&mut` issue d'un motif, corrigé. PR #238, CI verte, fusionnée ; version 0.60.0.

## Revue de sprint

21 points livrés sur 21. 18 leçons, 14 défis, 13 exercices, 10 tests unitaires de l'interpréteur. Validation 1629 vérifications, 0 problème ; unitaires 216/216 ; e2e 51 réussis, 6 ignorés.

## Rétrospective

**Ce qui a marché.** Comparer à rustc dès le premier jour : chaque écart trouvé sur un programme de test devenait une correction ciblée.

**À améliorer.** L'inférence de type à travers les closures est approximative : une closure utilisée avec deux types différents est acceptée, là où rustc la refuse.

**À essayer.** Un mode « explique l'erreur » qui relie chaque code d'erreur à la leçon qui l'enseigne.
