-- Newsletter mensuelle rédigée en arrière-plan : le numéro existe dès le lancement
-- (« en rédaction »), puis devient un brouillon, ou passe en échec avec le motif.

alter table public.newsletters drop constraint if exists newsletters_statut_check;
alter table public.newsletters
  add constraint newsletters_statut_check check (statut in ('en_redaction', 'echec', 'brouillon', 'publiee'));
alter table public.newsletters add column if not exists erreur text;
