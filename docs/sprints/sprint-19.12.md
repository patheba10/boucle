# Sprint 19.12

**Objectif** : la première moitié du fragment 3b, « Entraîner un LLM » : pré-entraînement, affinage sur des instructions, alignement sur des préférences, affinage efficace. Le fragment 3b est livré en deux moitiés, chacune publiée avant la suivante, pour qu'une interruption ne laisse rien à moitié fait.

| Story | Points | Statut |
|-------|--------|--------|
| #274 IA-3b-1 LLM : entraîner un LLM (llm-10 à llm-13) | 13 | Terminé |

## Conception

- **Aucun entraînement hors ligne de plus.** La conception prévoyait un SFT du mini-GPT. La leçon mesure plutôt, sur le mini-GPT pré-entraîné, ce que le SFT corrige : la perte par position sur la consigne et sur la réponse, la perte masquée, et une complétion qui ne répond pas et ne s'arrête jamais. Un deuxième fichier de poids aurait coûté 314 Ko pour une démonstration moins nette.
- **Des exemples où la théorie se vérifie exactement.** Pour l'alignement : quatre réponses possibles, une récompense cachée, 2 000 comparaisons simulées selon Bradley-Terry. Le modèle de récompense retrouve la récompense cachée, et DPO atteint l'optimum calculé du RLHF pour chaque β. Pour LoRA : une tâche dont l'écart aux poids pré-entraînés est de rang 2, avec 150 exemples. L'affinage complet surapprend et fait pire que de ne rien faire ; LoRA de rang 2 divise l'erreur par 10.
- **Les API de TRL et PEFT sont vérifiées.** trl, peft, accelerate et datasets ont été épinglés et audités (aucune faille connue), et le job « Vérifier les API citées » contrôle les arguments de `SFTConfig`, `DPOConfig`, `LoraConfig` et des entraîneurs. Il confirme qu'à cette version les entraîneurs prennent `processing_class`, et non plus `tokenizer`.

## Journal

- 21 déc. : issue #274 ; 4 leçons, 8 exercices.
- 21 déc. : PR #275. Le job d'audit échoue sur CVE-2026-92786 (lightgbm), une faille publiée sans correctif et sans rapport avec la story. Elle a été examinée : elle demande de charger un fichier de modèle forgé, ce que Boucle ne fait jamais. Exception justifiée dans l'audit et dans SECURITY.md, puis CI verte ; PR fusionnée ; version 0.72.0.

## Revue de sprint

13 points livrés sur 13. 4 leçons, 4 défis, 12 quiz, 8 exercices, 9 questions d'entretien. Validation 2026 vérifications, 0 problème ; unitaires 220/220 ; API citées 6 extraits, 0 problème.

## Rétrospective

**Ce qui a marché.** Des exemples jouets mais exacts, où l'on peut comparer le résultat d'un algorithme à la solution calculée, plutôt que des démonstrations approximatives sur un vrai modèle.

**À améliorer.** Une faille publiée en dehors du sprint a bloqué la CI. C'est le but de l'audit, mais la vérification n'a lieu qu'au moment d'une PR.

**À essayer.** Lancer l'audit chaque semaine, par une exécution planifiée de la CI, pour qu'une nouvelle faille soit traitée à part, et pas au milieu d'une livraison.
