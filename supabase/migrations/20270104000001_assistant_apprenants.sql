-- Assistant des apprenants : lien public à jeton (aléatoire, expirant, révocable), donné aux
-- participants après la formation. L'assistant répond uniquement à partir du cours figé à la
-- création du lien (support de cours, fiche mémo, objectifs). Aucune question ni réponse
-- n'est enregistrée : seuls des compteurs (quota du jour, total) sont tenus.
-- Retour arrière : 20270104000001_assistant_apprenants_retour.sql (hors migrations).

create table if not exists public.assistants_apprenants (
  id               uuid primary key default gen_random_uuid(),
  programme_id     uuid not null references public.programmes (id) on delete cascade,
  jeton_hash       text not null unique,
  titre            text not null check (length(titre) between 1 and 300),
  -- Cours figé à la création : la « mémoire » de l'assistant
  corpus           text not null check (length(corpus) between 50 and 450000),
  source           text not null default '' check (length(source) <= 500),
  expire_le        timestamptz not null,
  revoque          boolean not null default false,
  quota_jour       integer not null default 150 check (quota_jour between 1 and 2000),
  jour             date,
  questions_jour   integer not null default 0,
  questions_total  integer not null default 0,
  cree_par         uuid references public.profils (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now()
);
create index if not exists assistants_apprenants_programme on public.assistants_apprenants (programme_id);

alter table public.assistants_apprenants enable row level security;

drop policy if exists assistants_apprenants_select on public.assistants_apprenants;
create policy assistants_apprenants_select on public.assistants_apprenants for select to authenticated
  using (public.est_equipe() and public.peut_lire_programme(programme_id));
drop policy if exists assistants_apprenants_insert on public.assistants_apprenants;
create policy assistants_apprenants_insert on public.assistants_apprenants for insert to authenticated
  with check (public.est_equipe() and public.peut_lire_programme(programme_id));
drop policy if exists assistants_apprenants_update on public.assistants_apprenants;
create policy assistants_apprenants_update on public.assistants_apprenants for update to authenticated
  using (public.est_equipe() and public.peut_lire_programme(programme_id))
  with check (public.est_equipe() and public.peut_lire_programme(programme_id));
drop policy if exists assistants_apprenants_delete on public.assistants_apprenants;
create policy assistants_apprenants_delete on public.assistants_apprenants for delete to authenticated
  using (public.est_equipe());

-- Journal : création, révocation, suppression (jamais les questions)
drop trigger if exists assistants_apprenants_journal on public.assistants_apprenants;
create trigger assistants_apprenants_journal after insert or delete or update of revoque on public.assistants_apprenants
  for each row execute function public.journaliser_trigger();

-- Compte une question si le lien est valable et que le quota du jour n'est pas atteint.
-- Atomique ; appelée uniquement par le serveur (clé de service).
create or replace function public.consommer_question_assistant(p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  update public.assistants_apprenants
     set questions_jour = case when jour = current_date then questions_jour + 1 else 1 end,
         jour = current_date,
         questions_total = questions_total + 1
   where jeton_hash = p_hash and not revoque and expire_le > now()
     and (jour is distinct from current_date or questions_jour < quota_jour)
  returning true into ok;
  return coalesce(ok, false);
end $$;
revoke all on function public.consommer_question_assistant(text) from public, anon, authenticated;
grant execute on function public.consommer_question_assistant(text) to service_role;
