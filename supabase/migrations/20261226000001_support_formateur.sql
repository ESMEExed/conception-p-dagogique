-- Support de cours à partir du support du formateur (remise au format ESME, ou remise au
-- format et enrichissement) et support final déposé tel quel.

-- Texte extrait du support du formateur et mode choisi ; null : support rédigé de zéro
alter table public.programme_livrables add column if not exists source jsonb;

-- Fichier déposé désigné comme version finale de la rubrique (déjà au format ESME et complet)
alter table public.programme_fichiers add column if not exists final boolean not null default false;
create unique index if not exists programme_fichiers_un_final on public.programme_fichiers (programme_id, rubrique) where final;

drop policy if exists fichiers_update on public.programme_fichiers;
create policy fichiers_update on public.programme_fichiers for update to authenticated
  using (public.est_equipe() and public.peut_lire_programme(programme_id))
  with check (public.est_equipe() and public.peut_lire_programme(programme_id));

drop trigger if exists programme_fichiers_journal on public.programme_fichiers;
create trigger programme_fichiers_journal after insert or delete or update of final on public.programme_fichiers
  for each row execute function public.journaliser_trigger();
