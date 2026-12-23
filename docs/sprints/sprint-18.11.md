# Sprint 18.11

**Objectif** : un onglet Robotique construit à partir de l'article « How to become a Robotics Engineer in 6 months (Full-Course) » de Movez, complété des technologies qui manquent pour un poste en robotique.

| Story | Points | Statut |
|-------|--------|--------|
| #222 Onglet Robotique : roadmap en six mois et projet SO-101 | 5 | Terminé |

## Conception

- **Une roadmap, pas une nouvelle page.** Le programme de l'article est une progression par paliers : il entre tel quel dans le format des roadmaps (un palier par mois, des étapes cochables reliées aux leçons). Il apparaît donc aussi dans la page Roadmaps, avec la progression de l'élève.
- **Un champ `guide` facultatif** pour ce que les autres roadmaps n'ont pas : budget, matériel avec prix indicatifs, règles de sécurité, prompt de binôme copiable, ajouts, embauche. Les autres roadmaps ne changent pas.
- **Reformuler, citer, compléter.** Le contenu est réécrit en français, la source est citée en tête, et chaque technologie ajoutée est marquée « Ajout Boucle » avec la raison de l'ajout : PlatformIO, micro-ROS, Docker pour ROS 2, RViz2, Foxglove et rosbag2, arbres de comportement, AprilTag, Webots, CI ROS 2.
- **Gratuit d'abord.** Le budget à 0 $ (simulateurs) est présenté en premier ; les prix sont indicatifs et datés.
- **Un onglet dédié**, entre Projets et Certifs ; l'onglet Roadmaps ne s'allume pas sur cette page.

## Journal

- 13 déc. : le post X n'était pas lisible directement ; l'article complet a été lu sur le Substack de l'auteur. Milestone « Onglet Robotique », issue #222 ; captures sur ordinateur et à 390 px : le prompt passait sous le bouton Copier sur mobile, corrigé ; PR #223, CI verte, fusionnée ; version 0.57.0.

## Revue de sprint

5 points livrés sur 5. 6 paliers, 21 étapes, 7 blocs de guide, 1 projet. Validation 1491 vérifications, 0 problème ; unitaires 192/192 ; e2e 48 réussis, 5 ignorés.

## Rétrospective

**Ce qui a marché.** Réutiliser le format des roadmaps : une journée de développement évitée et la progression de l'élève gratuite.

**À améliorer.** La roadmap renvoie à des leçons existantes mais aucune leçon n'enseigne encore ROS 2, la cinématique ou le PID.

**À essayer.** Un cours Robotique interactif (PID et cinématique dans le navigateur, simulateur de topics ROS 2 dans le terminal), sur le modèle des modules DevOps.
