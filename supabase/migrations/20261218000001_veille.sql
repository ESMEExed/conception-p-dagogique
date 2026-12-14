-- Étape 6 : veille sourcée (recherche web), exécutions manuelles ou planifiées.

-------------------------------------------------------------------------------
-- Notes et sources
-------------------------------------------------------------------------------
alter table public.veille_notes
  add column thematique   text references public.thematiques (code) on delete set null,
  add column origine      text not null default 'manuelle' check (origine in ('manuelle', 'recherche_web', 'cron')),
  add column modele       text,
  add column aucune_source boolean not null default false;

alter table public.veille_notes
  add constraint veille_notes_statut check (statut in ('nouvelle', 'lue', 'archivee'));

create index on public.veille_notes (flux, date_veille desc);
create index on public.veille_notes (thematique);

-- Chaque source porte le fait qu'elle étaye : pas d'URL, pas de fait.
alter table public.veille_sources
  add column fait text not null default '';

-- Une note qui affirme avoir des sources doit en avoir au moins une (vérifié à la fin de la transaction).
create or replace function public.verifier_sources_note() returns trigger
language plpgsql set search_path = '' as $$
declare v_note uuid;
begin
  v_note := coalesce(new.id, old.id);
  if tg_table_name = 'veille_sources' then
    v_note := coalesce(new.note_id, old.note_id);
  end if;
  if exists (
    select 1 from public.veille_notes n
    where n.id = v_note and not n.aucune_source
      and not exists (select 1 from public.veille_sources s where s.note_id = n.id)
  ) then
    raise exception 'Une note de veille doit citer au moins une source (URL), ou indiquer qu’aucune source n’a été trouvée.'
      using errcode = 'check_violation';
  end if;
  return null;
end $$;

create constraint trigger veille_notes_sources after insert or update on public.veille_notes
  deferrable initially deferred for each row execute function public.verifier_sources_note();
create constraint trigger veille_sources_presence after delete or update on public.veille_sources
  deferrable initially deferred for each row execute function public.verifier_sources_note();

/**
 * Enregistre une note et ses sources en une transaction (invocateur : la RLS s'applique).
 * p_sources : [{ fait, url, titre, extrait_cite }]. La contrainte de table refuse une URL non http(s).
 */
create or replace function public.enregistrer_note_veille(p_note jsonb, p_sources jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.veille_notes (
    flux, titre, resume, date_publication, thematique, tags_enjeux, tags_secteurs, tags_metiers,
    tags_dispositifs, origine, modele, aucune_source, cree_par
  ) values (
    (p_note ->> 'flux')::public.flux_veille,
    p_note ->> 'titre',
    coalesce(p_note ->> 'resume', ''),
    nullif(p_note ->> 'date_publication', '')::date,
    nullif(p_note ->> 'thematique', ''),
    coalesce(array(select jsonb_array_elements_text(p_note -> 'tags_enjeux')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p_note -> 'tags_secteurs')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p_note -> 'tags_metiers')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p_note -> 'tags_dispositifs'))::public.dispositif[], '{}'),
    coalesce(p_note ->> 'origine', 'manuelle'),
    p_note ->> 'modele',
    coalesce((p_note ->> 'aucune_source')::boolean, false),
    auth.uid()
  ) returning id into v_id;

  insert into public.veille_sources (note_id, fait, url, titre, extrait_cite)
  select v_id, coalesce(s ->> 'fait', ''), s ->> 'url', coalesce(s ->> 'titre', ''), coalesce(s ->> 'extrait_cite', '')
  from jsonb_array_elements(coalesce(p_sources, '[]'::jsonb)) s;

  return v_id;
end $$;

-------------------------------------------------------------------------------
-- Exécutions (journal des lancements, manuels ou planifiés)
-------------------------------------------------------------------------------
create table public.veille_executions (
  id             uuid primary key default gen_random_uuid(),
  declencheur    text not null check (declencheur in ('manuel', 'cron')),
  flux           public.flux_veille not null,
  statut         text not null default 'en_cours' check (statut in ('en_cours', 'reussie', 'sans_source', 'echec')),
  debut          timestamptz not null default now(),
  fin            timestamptz,
  message        text not null default '',
  modele         text,
  usage          jsonb not null default '{}',
  faits_retenus  int not null default 0,
  faits_rejetes  int not null default 0,
  note_id        uuid references public.veille_notes (id) on delete set null,
  lance_par      uuid references public.profils (id) on delete set null
);
create index on public.veille_executions (debut desc);

alter table public.veille_executions enable row level security;
create policy veille_executions_select on public.veille_executions for select to authenticated
  using (public.lit_portefeuille());
create policy veille_executions_ecriture on public.veille_executions for all to authenticated
  using (public.est_equipe()) with check (public.est_equipe());

create trigger veille_executions_audit after insert or update or delete on public.veille_executions
  for each row execute function public.journaliser_trigger();

-- Consignes de recherche par flux, modifiables par l'administrateur
update public.reglages
set valeur = valeur || '{"heure_utc": 5, "faits_max": 8}'::jsonb
where cle = 'veille';
