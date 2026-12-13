# Sprint 18.13

**Objectif** : ajouter CUDA au cours C++, avec des défis exécutables alors qu'il n'y a de GPU ni dans le navigateur ni en CI.

| Story | Points | Statut |
|-------|--------|--------|
| #230 C1 minicuda : CUDA C émulé dans le navigateur | 8 | Terminé |
| #231 C2 Section CUDA du cours C++ | 5 | Terminé |

## Conception

- **Émuler plutôt que montrer.** Une section CUDA en théorie seule n'apprend pas à écrire un noyau. minicuda étend minic, l'interpréteur C déjà utilisé par le cours d'embarqué : la syntaxe propre à CUDA (`<<< >>>`, `dim3`, `__global__`, `__shared__`) est réécrite en C avant l'analyse, sans changer les numéros de ligne.
- **Les threads par phases.** Chaque thread a son propre cadre de pile ; un bloc exécute ses threads l'un après l'autre jusqu'à la prochaine `__syncthreads()`, comme les émulateurs CPU de CUDA (MCUDA). Une barrière dans une branche dont la condition diffère entre threads est refusée, car elle bloquerait un vrai GPU.
- **Les erreurs d'un vrai GPU, pas d'un interpréteur.** Mémoires séparées, lancement asynchrone, erreurs collantes signalées au prochain appel synchrone, lancement refusé visible seulement par `cudaGetLastError`. Les courses critiques sont détectées et leur effet reproduit (lectures concurrentes de l'ancienne valeur), sinon l'exécution séquentielle donnerait un résultat juste là où un GPU se trompe.
- **Des notes, pas du bruit.** Les notes « (Boucle : …) » de fin de programme n'apparaissent que pour ce que le programme n'a pas vérifié lui-même, sauf les courses critiques, qu'un GPU ne signale jamais.
- **Honnête sur les limites.** L'émulateur ne mesure pas la vitesse : la leçon de performance renvoie à Colab, à Nsight Systems et à Nsight Compute.

## Journal

- 13 déc. : milestone « Section CUDA du cours C++ », issues #230 et #231 ; PR #232 (moteur), CI verte, fusionnée.
- 13 déc. : un exercice « remettre dans l'ordre » sur des fragments de noyau ne pouvait pas s'exécuter ; remplacé par un exercice à trous sur un programme complet. PR #233, CI verte, fusionnée ; version 0.59.0.

## Revue de sprint

13 points livrés sur 13. 12 leçons, 6 défis, 7 exercices, 6 tests unitaires de l'émulateur. Validation 1546 vérifications, 0 problème ; unitaires 206/206 ; e2e 50 réussis, 6 ignorés (dont le défi CUDA dans le navigateur, qui demande pycparser depuis le CDN).

## Rétrospective

**Ce qui a marché.** minic compile chaque instruction en fonction Python qui prend un cadre : exécuter un thread par cadre a suffi, sans réécrire l'interpréteur.

**À améliorer.** Les instructions de warp (`__shfl_down_sync`) et la mémoire partagée dynamique ne sont pas émulées ; elles ne sont vues qu'en théorie.

**À essayer.** Un compteur de transactions mémoire par warp pour rendre la coalescence visible dans l'émulateur.
