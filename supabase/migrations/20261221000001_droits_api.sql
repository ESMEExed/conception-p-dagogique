-- Droits explicites des rôles de l'API sur le schéma public.
-- Les nouveaux projets Supabase cloud n'accordent plus ces droits par défaut :
-- sans eux, l'API répond 403 même pour un utilisateur connecté.
-- La sécurité ligne à ligne (RLS, activée sur toutes les tables) reste le vrai contrôle.
-- Le rôle anon n'a aucun droit sur les tables (cf. migration socle).

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;

revoke all on all tables in schema public from anon;
