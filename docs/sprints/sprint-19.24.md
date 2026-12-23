# Sprint 19.24

**Objectif** : mettre les comptes en service, pour que la progression suive d'un appareil à l'autre.

| Story | Points | Statut |
|-------|--------|--------|
| Comptes en service avec GitHub | 3 | Terminé |

## Conception

- **GitHub seulement pour commencer.** Google et l'envoi d'e-mails demandent des réglages de plus, sans utilité pour l'instant.
- **Le site demande à Supabase quels fournisseurs sont actifs** (`/auth/v1/settings`) et retire les autres boutons. Activer Google plus tard ne demandera aucun changement de code.

## Journal

- 23 déc. : projet Supabase créé au Canada (forfait gratuit), migration appliquée, règles d'accès vérifiées sur la vraie base avec deux utilisateurs fictifs, dans une transaction annulée.
- 23 déc. : le guide citait un bouton « Run workflow » qui n'existait pas, et un champ que GitHub a renommé : les deux sont corrigés.

## Revue de sprint

3 points livrés sur 3. Unitaires 244/244 ; les sept tests e2e des comptes passent.

## Rétrospective

**Ce qui a marché.** Tout était prêt depuis le sprint 16 : aucune ligne de la base n'a changé.

**À améliorer.** Le guide n'avait jamais été suivi en vrai.

**À essayer.** Suivre un guide de mise en service une fois avant de le dire terminé.
