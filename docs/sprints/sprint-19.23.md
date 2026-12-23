# Sprint 19.23

**Objectif** : la deuxième série de schémas (réseaux, conteneurs, cloud, IA) et un `PLAN.md` qui décrit le projet tel qu'il est.

| Story | Points | Statut |
|-------|--------|--------|
| #315 Audit #8 : deuxième série de schémas, et plan à jour | 8 | Terminé |

## Conception

- **Un schéma là où l'explication demande de se représenter quelque chose.** Un par leçon en général, trois dans lx-16, où le DNS, TCP et les couches se suivent.
- **Mêmes valeurs que la leçon.** Le neurone reprend les poids de dl-01 et l'attention les vecteurs de dl-31 ; leurs résultats sont calculés dans le fichier, pas recopiés.
- **Un fichier par domaine** (`public/content/schemas/infra.js`, `ia.js`) : un seul fichier de 39 schémas devenait pénible à relire.
- **Le plan dit aussi ce qui est écarté.** Le vrai compilateur C++ et l'éditeur enrichi ne seront pas faits : le C et le C++ se pratiquent dans VS Code.

## Journal

- 23 déc. : dix-neuf schémas dessinés, relus sur planche en clair et en sombre ; sept retouchés (textes sur des flèches ou à l'étroit dans leur boîte).
- 23 déc. : aucune leçon n'expliquait l'ouverture d'une connexion TCP : courte explication ajoutée à lx-16.
- 23 déc. : `PLAN.md` n'avait pas bougé depuis le 12 novembre : étapes 10 à 14 reconstituées à partir du CHANGELOG et des comptes rendus de sprint ; version 0.83.0.

## Revue de sprint

8 points livrés sur 8. Validation 2197 vérifications, 0 problème ; unitaires 244/244.

## Rétrospective

**Ce qui a marché.** Une seule branche pour tout ce qui touche `public/` : aucun conflit sur `sw.js`, contrairement au sprint précédent.

**À améliorer.** Le test des schémas voit un texte qui sort du cadre, pas un texte traversé par une flèche : seule la relecture à l'œil l'a trouvé.

**À essayer.** Mettre `PLAN.md` à jour à la fin de chaque étape, dans la PR de release.
