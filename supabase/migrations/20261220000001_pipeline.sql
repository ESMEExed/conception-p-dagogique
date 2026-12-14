-- Étape 8 : pipeline de conception PROMPT4 → PROMPT19.
-- Les 16 étapes sont définies dans le code (ordre, cadre, type de sortie) avec une consigne
-- brouillon ; l'admin peut remplacer la consigne et le modèle de chaque étape ici.

create table public.pipeline_prompts (
  code          text primary key check (code ~ '^PROMPT([4-9]|1[0-9])$'),
  consigne      text not null check (length(btrim(consigne)) >= 20),
  usage_modele  text not null default 'conception' check (usage_modele in ('conception', 'courant')),
  definitif     boolean not null default false,   -- false : texte encore provisoire
  modifie_par   uuid references public.profils (id) on delete set null default auth.uid(),
  updated_at    timestamptz not null default now()
);
create trigger pipeline_prompts_updated_at before update on public.pipeline_prompts
  for each row execute function public.maj_updated_at();

alter table public.pipeline_prompts enable row level security;
create policy pipeline_prompts_select on public.pipeline_prompts for select to authenticated
  using (public.role_courant() is not null);
create policy pipeline_prompts_admin on public.pipeline_prompts for all to authenticated
  using (public.est_admin()) with check (public.est_admin());

-- Exécution d'une étape pour un programme
alter table public.pipeline_etapes
  add column consigne_relance  text not null default '',  -- précision donnée à la dernière exécution
  add column empreinte_prompt  text,                      -- empreinte de la consigne utilisée
  add column controles         jsonb not null default '{}',
  add column erreur            text,
  add column modifie_main      boolean not null default false,
  add column lance_par         uuid references public.profils (id) on delete set null,
  add column termine_le        timestamptz;

alter table public.pipeline_etapes
  add constraint pipeline_etapes_statut check (statut in ('a_faire', 'en_cours', 'termine', 'obsolete', 'erreur', 'fait'));

create trigger pipeline_etapes_updated_at before update on public.pipeline_etapes
  for each row execute function public.maj_updated_at();

do $$
declare t text;
begin
  foreach t in array array['pipeline_prompts', 'pipeline_etapes'] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.journaliser_trigger()', t || '_audit', t);
  end loop;
end $$;

-- Une étape refaite (relancée ou modifiée à la main) rend obsolètes les étapes suivantes
-- déjà terminées : elles reposaient sur l'ancienne version.
create or replace function public.pipeline_invalider_suite(p_programme uuid, p_ordre int)
returns int language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  update public.pipeline_etapes
     set statut = 'obsolete'
   where programme_id = p_programme
     and etape like 'PROMPT%'
     and ordre > p_ordre
     and statut = 'termine';
  get diagnostics n = row_count;
  return n;
end $$;
