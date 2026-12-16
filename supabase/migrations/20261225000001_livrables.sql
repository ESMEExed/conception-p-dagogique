-- Formations : suppression par l'admin même publiée, livrables générés (support de cours,
-- fiche mémo, exercices) et fichiers déposés par l'équipe (stockage « livrables »).

drop policy if exists programmes_delete on public.programmes;
create policy programmes_delete on public.programmes for delete to authenticated
  using (public.est_equipe() and (statut <> 'publie' or public.est_admin()));

-- Livrable généré par l'IA, rédigé partie par partie (une partie = un module) en arrière-plan.
create table if not exists public.programme_livrables (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references public.programmes(id) on delete cascade,
  type text not null check (type in ('support', 'memo', 'exercices')),
  statut text not null default 'en_redaction' check (statut in ('en_redaction', 'pret', 'echec')),
  -- Parties à rédiger (titre, durée, objectifs, contenus) et parties rédigées
  plan jsonb not null default '[]',
  parties jsonb not null default '[]',
  erreur text,
  modele text,
  usage jsonb not null default '{}',
  -- Un seul processus rédige à la fois ; au-delà de cette heure, un autre peut reprendre
  verrou_jusqua timestamptz,
  cree_par uuid references public.profils(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (programme_id, type)
);

alter table public.programme_livrables enable row level security;
create policy livrables_select on public.programme_livrables for select to authenticated
  using (public.peut_lire_programme(programme_id));
create policy livrables_insert on public.programme_livrables for insert to authenticated
  with check (public.est_equipe() and public.peut_lire_programme(programme_id));
create policy livrables_update on public.programme_livrables for update to authenticated
  using (public.est_equipe() and public.peut_lire_programme(programme_id));
create policy livrables_delete on public.programme_livrables for delete to authenticated
  using (public.est_equipe() and public.peut_lire_programme(programme_id));

drop trigger if exists programme_livrables_updated_at on public.programme_livrables;
create trigger programme_livrables_updated_at before update on public.programme_livrables
  for each row execute function public.maj_updated_at();
-- Journal : création, fin de rédaction, suppression (pas chaque partie rédigée)
drop trigger if exists programme_livrables_journal on public.programme_livrables;
create trigger programme_livrables_journal after insert or delete or update of statut on public.programme_livrables
  for each row execute function public.journaliser_trigger();

-- Fichiers déposés (support PowerPoint retravaillé, déroulé, exercices…) : métadonnées
create table if not exists public.programme_fichiers (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references public.programmes(id) on delete cascade,
  rubrique text not null check (rubrique in ('fiche', 'deroule', 'support', 'exercices')),
  nom text not null check (length(nom) between 1 and 200),
  chemin text not null unique,
  taille bigint not null check (taille >= 0),
  type_mime text,
  depose_par uuid references public.profils(id) on delete set null,
  created_at timestamptz not null default now()
);
drop trigger if exists programme_fichiers_journal on public.programme_fichiers;
create trigger programme_fichiers_journal after insert or delete on public.programme_fichiers
  for each row execute function public.journaliser_trigger();
create index if not exists programme_fichiers_programme on public.programme_fichiers (programme_id, rubrique);

alter table public.programme_fichiers enable row level security;
create policy fichiers_select on public.programme_fichiers for select to authenticated
  using (public.peut_lire_programme(programme_id));
create policy fichiers_insert on public.programme_fichiers for insert to authenticated
  with check (public.peut_editer_programme(programme_id) or (public.est_equipe() and public.peut_lire_programme(programme_id)));
create policy fichiers_delete on public.programme_fichiers for delete to authenticated
  using (public.est_equipe() and public.peut_lire_programme(programme_id));

-- Stockage privé : chemin « <programme_id>/<fichier> », droits du programme
insert into storage.buckets (id, name, public, file_size_limit)
values ('livrables', 'livrables', false, 52428800)
on conflict (id) do nothing;

drop policy if exists livrables_lecture on storage.objects;
create policy livrables_lecture on storage.objects for select to authenticated
  using (bucket_id = 'livrables' and public.peut_lire_programme(((storage.foldername(name))[1])::uuid));
drop policy if exists livrables_depot on storage.objects;
create policy livrables_depot on storage.objects for insert to authenticated
  with check (bucket_id = 'livrables' and (
    public.peut_editer_programme(((storage.foldername(name))[1])::uuid)
    or (public.est_equipe() and public.peut_lire_programme(((storage.foldername(name))[1])::uuid))));
drop policy if exists livrables_suppression on storage.objects;
create policy livrables_suppression on storage.objects for delete to authenticated
  using (bucket_id = 'livrables' and public.est_equipe() and public.peut_lire_programme(((storage.foldername(name))[1])::uuid));
