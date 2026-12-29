# Copie de sauvegarde de la base

Chaque nuit, la base de production est copiée, compressée, chiffrée, puis déposée hors de Supabase, chez Cloudinary, en fichier privé.
La copie est relue et contrôlée aussitôt ; elle est effacée au bout de 30 jours. Code : `api/sauvegarde.cjs` et les fonctions
`copie_donnees`, `copie_structure` et `copie_remettre` de la base. État : Pilotage → Services, « Sauvegarde de la base » ; un échec
part en alerte (Pilotage → Bugs, email).

- **Dans la copie** : toutes les tables du schéma `public` (une nouvelle table y entre toute seule) et la structure de la base.
- **Pas dans la copie** : la météo gardée en mémoire et les compteurs anti-abus, les comptes (Clerk), les photos (Cloudinary), les
  paiements (Stripe), les visuels des réseaux (stockage de Supabase, `medias/` du dépôt), les secrets (coffre de Supabase, Vercel).
- **La clé** vient de la variable Vercel `EQUIPEMENTS_SECRET` : la changer rend les copies d'avant illisibles.

## Commander la sauvegarde

Dans l'éditeur SQL du projet Supabase concerné, en changeant seulement la ligne `body` :

```sql
select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name = 'adresse_app') || '/api/send?type=sauvegarde',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tache_publications')),
  body := '{"action": "liste"}'::jsonb, timeout_milliseconds := 55000);
```

Puis, quelques secondes après : `select status_code, content from net._http_response order by id desc limit 1;`

| `body` | Effet |
|---|---|
| `{"action": "liste"}` | copies gardées, la plus récente d'abord |
| `{"action": "copier"}` | copie tout de suite, avant une migration importante |
| `{"action": "controler", "copie": "2027-01-06T02h40.mg360"}` | compte les lignes qui manquent aujourd'hui, table par table ; n'écrit rien |
| `{"action": "remettre", "copie": "…"}` | remet les lignes qui manquent |
| `{"action": "structure", "copie": "…"}` | tables, fonctions, règles d'accès et tâches, en SQL |

## Des lignes ont disparu

1. `liste`, choisir la dernière copie d'avant la perte, puis `controler` : les nombres doivent correspondre à la perte.
2. `remettre`. Une ligne présente n'est jamais modifiée ni supprimée ; les comptes supprimés depuis (absents de Clerk) ne reviennent pas.
3. Lignes faussées, et non supprimées : copier la base (`copier`), supprimer les lignes fausses, puis `remettre`.
4. `controler` à nouveau : seules les lignes des comptes supprimés manquent encore.

## La base entière est perdue

1. Créer un projet Supabase en Irlande, puis y relier Clerk (Authentication → Third-party auth).
2. Dans son éditeur SQL, préparer l'appel de la sauvegarde, avec un secret tiré au hasard :

   ```sql
   create extension if not exists pg_net with schema extensions;
   select vault.create_secret('<secret au hasard>', 'tache_publications');
   select vault.create_secret('https://mongazon360.fr', 'adresse_app');
   create or replace function public.secret_tache_publications() returns text language sql stable security definer set search_path to ''
     as $$ select decrypted_secret from vault.decrypted_secrets where name = 'tache_publications' limit 1 $$;
   revoke all on function public.secret_tache_publications() from public, anon, authenticated;
   ```
3. Dans Vercel, remplacer `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL` et
   `VITE_SUPABASE_ANON_KEY`, puis redéployer.
4. `structure` : copier le SQL rendu et l'exécuter dans le nouveau projet.
5. `remettre`, puis `controler` : plus rien ne manque, sauf les comptes supprimés depuis.
6. Redéposer les épingles et les visuels des réseaux à venir (`scripts/medias.mjs`) et corriger l'adresse de `src/lib/medias.json`.

## Essais

Chaque copie est relue chez Cloudinary et rejouée à blanc la nuit même. Une fois par an, et après un gros changement de la base :
remettre une copie sur la STA après y avoir supprimé des lignes de test. Dernier essai : 29/12/2026, réussi.
