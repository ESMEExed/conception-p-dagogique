-- Déroulé pédagogique modifié à la main (ou reformulé par l'IA puis accepté) dans l'onglet
-- « Déroulé pédagogique ». Quand il existe, il prime sur le déroulé du pipeline et sur le
-- déroulé de départ construit à partir de la fiche : exports, PDF et livrables le suivent.
create table if not exists public.programme_deroules (
  programme_id uuid primary key references public.programmes(id) on delete cascade,
  deroule jsonb not null,
  maj_par uuid references public.profils(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.programme_deroules enable row level security;
drop policy if exists deroules_select on public.programme_deroules;
create policy deroules_select on public.programme_deroules for select to authenticated
  using (public.peut_lire_programme(programme_id));
-- Mêmes droits que pour la fiche : l'équipe, ou le formateur tant que le programme est modifiable
drop policy if exists deroules_insert on public.programme_deroules;
create policy deroules_insert on public.programme_deroules for insert to authenticated
  with check (public.peut_editer_programme(programme_id) or (public.est_equipe() and public.peut_lire_programme(programme_id)));
drop policy if exists deroules_update on public.programme_deroules;
create policy deroules_update on public.programme_deroules for update to authenticated
  using (public.peut_editer_programme(programme_id) or (public.est_equipe() and public.peut_lire_programme(programme_id)));
drop policy if exists deroules_delete on public.programme_deroules;
create policy deroules_delete on public.programme_deroules for delete to authenticated
  using (public.est_equipe() and public.peut_lire_programme(programme_id));

drop trigger if exists programme_deroules_maj on public.programme_deroules;
create trigger programme_deroules_maj before update on public.programme_deroules
  for each row execute function public.maj_updated_at();
drop trigger if exists programme_deroules_journal on public.programme_deroules;
create trigger programme_deroules_journal after insert or update or delete on public.programme_deroules
  for each row execute function public.journaliser_trigger();
