-- Module « E-learning » : déclinaison e-learning d'une formation, construite à partir de son
-- déroulé pédagogique (cadrage → transposition → storyboard → production → contrôle et export).
--
-- Migration additive : aucune table, colonne ni donnée existante n'est modifiée. La fiche et
-- le déroulé d'origine restent intacts ; l'e-learning en garde une copie figée.
-- Retour arrière : supabase/retours/20261230000001_elearning_retour.sql

-- Interrupteur et paramètres du module (masqué tant que l'équipe ne l'a pas validé).
--   visibilite : 'masque' (personne), 'admin' (administrateurs), 'tous' (rôles habituels)
insert into public.reglages (cle, valeur) values
  ('elearning', '{"visibilite": "masque", "mots_par_minute": 200, "seuil_reussite": 80, "essais": 2}')
on conflict (cle) do nothing;

-------------------------------------------------------------------------------
-- Tables
-------------------------------------------------------------------------------
create table if not exists public.elearnings (
  id                uuid primary key default gen_random_uuid(),
  programme_id      uuid not null references public.programmes (id) on delete cascade,
  -- Copie mot pour mot, au moment de la création : jamais reformulée
  titre             text not null,
  objectifs         jsonb not null default '[]',
  -- Copie figée du déroulé source, son origine et son empreinte (pour détecter un changement)
  source_deroule    jsonb not null,
  source_origine    text not null check (source_origine in ('modifie', 'pipeline')),
  source_empreinte  text not null,
  -- Cadrage
  format            text check (format in ('integral', 'mixte', 'avant_apres')),
  duree_visee_min   int check (duree_visee_min is null or duree_visee_min between 5 and 6000),
  public_cible      text not null default '',
  contexte_metier   text not null default '',
  equipement        text not null default '',
  recommandation    jsonb,                         -- { format, raisons[3], modele }
  benchmark         jsonb not null default '[]',   -- [{ nom, organisme, lien, retenu }]
  bilan             jsonb not null default '{}',   -- alertes par objectif, synthèse de transposition
  reglages          jsonb not null default '{}',   -- mots/minute, seuil, essais, version SCORM…
  assistance        jsonb not null default '{}',   -- contacts et délais : à remplir, jamais inventés
  -- Avancement
  etape             text not null default 'cadrage'
                    check (etape in ('cadrage', 'transposition', 'storyboard', 'production', 'controle', 'exporte')),
  statut            text not null default 'brouillon'
                    check (statut in ('brouillon', 'revue_formateur', 'valide', 'publie')),
  validations       jsonb not null default '{}',   -- { transposition: { par, nom, le }, storyboard…, controle… }
  generation        jsonb,                         -- tâche IA en cours : { tache, statut, message, par, debut, fin }
  version_courante  int not null default 0,
  cree_par          uuid references public.profils (id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists elearnings_programme on public.elearnings (programme_id);

create table if not exists public.elearning_transpositions (
  id                    uuid primary key default gen_random_uuid(),
  elearning_id          uuid not null references public.elearnings (id) on delete cascade,
  ordre                 int not null,
  bloc                  int not null,
  ligne                 int not null,
  bloc_titre            text not null default '',
  sequence              jsonb not null,               -- copie de la ligne du déroulé
  objectif              text not null default '',
  bloom                 text not null default '',
  decision              text not null default 'elearning'
                        check (decision in ('elearning', 'synchrone', 'presentiel', 'non_transposable')),
  type_activite         text not null default '',
  activite              text not null default '',
  justification         text not null default '',
  duree_presentiel_min  int not null default 0,
  duree_elearning_min   int not null default 0,
  alerte                text not null default '',
  modifie_main          boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (elearning_id, ordre)
);

create table if not exists public.elearning_ecrans (
  id            uuid primary key default gen_random_uuid(),
  elearning_id  uuid not null references public.elearnings (id) on delete cascade,
  module        int not null default 0,
  ordre         int not null default 0,
  contenu       jsonb not null,
  modifie_main  boolean not null default false,
  a_verifier    jsonb not null default '[]',   -- [{ texte, leve_par, leve_le }]
  maj_par       uuid references public.profils (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists elearning_ecrans_module on public.elearning_ecrans (elearning_id, module, ordre);

create table if not exists public.elearning_versions (
  id            uuid primary key default gen_random_uuid(),
  elearning_id  uuid not null references public.elearnings (id) on delete cascade,
  numero        int not null,
  snapshot      jsonb not null,
  motif         text not null default '',
  auteur        uuid references public.profils (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  unique (elearning_id, numero)
);

create table if not exists public.elearning_propositions (
  id          uuid primary key default gen_random_uuid(),
  ecran_id    uuid not null references public.elearning_ecrans (id) on delete cascade,
  action      text not null,
  consigne    text not null default '',
  avant       jsonb not null,
  apres       jsonb not null,
  statut      text not null default 'propose' check (statut in ('propose', 'accepte', 'modifie', 'refuse')),
  auteur      uuid references public.profils (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.elearning_commentaires (
  id            uuid primary key default gen_random_uuid(),
  elearning_id  uuid not null references public.elearnings (id) on delete cascade,
  ecran_id      uuid references public.elearning_ecrans (id) on delete cascade,
  contenu       text not null check (length(contenu) between 1 and 4000),
  resolu        boolean not null default false,
  auteur        uuid references public.profils (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists elearning_commentaires_elearning on public.elearning_commentaires (elearning_id);

-- Liens d'aperçu protégés : seule l'empreinte du jeton est conservée.
create table if not exists public.elearning_apercus (
  id            uuid primary key default gen_random_uuid(),
  elearning_id  uuid not null references public.elearnings (id) on delete cascade,
  jeton_hash    text not null unique,
  expire_le     timestamptz not null,
  revoque       boolean not null default false,
  cree_par      uuid references public.profils (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);

-------------------------------------------------------------------------------
-- Droits
-------------------------------------------------------------------------------
create or replace function public.peut_lire_elearning(p_elearning uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.elearnings e
    where e.id = p_elearning and public.peut_lire_programme(e.programme_id)
  )
$$;

-- L'équipe modifie tout ; un formateur, les modules des formations qui lui sont attribuées,
-- tant que le module n'est ni validé ni publié (le statut de la formation n'entre pas en jeu).
create or replace function public.peut_editer_elearning(p_elearning uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_equipe() or exists (
    select 1 from public.elearnings e
    where e.id = p_elearning
      and public.est_formateur_de(e.programme_id)
      and e.statut in ('brouillon', 'revue_formateur')
  )
$$;

-- Seule l'équipe change le statut, valide une étape ou touche aux copies d'origine.
create or replace function public.controler_elearning() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not public.est_equipe() then
    if new.statut is distinct from old.statut
       or new.validations is distinct from old.validations
       or new.titre is distinct from old.titre
       or new.objectifs is distinct from old.objectifs
       or new.source_deroule is distinct from old.source_deroule
       or new.programme_id is distinct from old.programme_id then
      raise exception 'Seuls l''administration et les concepteurs valident, publient ou changent la source d''un e-learning.';
    end if;
  end if;
  return new;
end $$;

alter table public.elearnings               enable row level security;
alter table public.elearning_transpositions enable row level security;
alter table public.elearning_ecrans         enable row level security;
alter table public.elearning_versions       enable row level security;
alter table public.elearning_propositions   enable row level security;
alter table public.elearning_commentaires   enable row level security;
alter table public.elearning_apercus        enable row level security;

drop policy if exists elearnings_select on public.elearnings;
create policy elearnings_select on public.elearnings for select to authenticated
  using (public.peut_lire_programme(programme_id));
drop policy if exists elearnings_insert on public.elearnings;
create policy elearnings_insert on public.elearnings for insert to authenticated
  with check (public.est_equipe() and public.peut_lire_programme(programme_id));
drop policy if exists elearnings_update on public.elearnings;
create policy elearnings_update on public.elearnings for update to authenticated
  using (public.peut_editer_elearning(id)) with check (public.peut_editer_elearning(id));
drop policy if exists elearnings_delete on public.elearnings;
create policy elearnings_delete on public.elearnings for delete to authenticated
  using (public.est_equipe());

do $$
declare t text;
begin
  foreach t in array array['elearning_transpositions', 'elearning_ecrans'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.peut_lire_elearning(elearning_id))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_ecriture', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.peut_editer_elearning(elearning_id)) with check (public.peut_editer_elearning(elearning_id))', t || '_ecriture', t);
  end loop;
end $$;

drop policy if exists elearning_versions_select on public.elearning_versions;
create policy elearning_versions_select on public.elearning_versions for select to authenticated
  using (public.peut_lire_elearning(elearning_id));
drop policy if exists elearning_versions_insert on public.elearning_versions;
create policy elearning_versions_insert on public.elearning_versions for insert to authenticated
  with check (public.peut_editer_elearning(elearning_id));

drop policy if exists elearning_propositions_select on public.elearning_propositions;
create policy elearning_propositions_select on public.elearning_propositions for select to authenticated
  using (exists (select 1 from public.elearning_ecrans e where e.id = ecran_id and public.peut_lire_elearning(e.elearning_id)));
drop policy if exists elearning_propositions_ecriture on public.elearning_propositions;
create policy elearning_propositions_ecriture on public.elearning_propositions for all to authenticated
  using (exists (select 1 from public.elearning_ecrans e where e.id = ecran_id and public.peut_editer_elearning(e.elearning_id)))
  with check (exists (select 1 from public.elearning_ecrans e where e.id = ecran_id and public.peut_editer_elearning(e.elearning_id)));

-- Commentaires : tout lecteur du module commente ; chacun modifie les siens, l'équipe tous.
drop policy if exists elearning_commentaires_select on public.elearning_commentaires;
create policy elearning_commentaires_select on public.elearning_commentaires for select to authenticated
  using (public.peut_lire_elearning(elearning_id));
drop policy if exists elearning_commentaires_insert on public.elearning_commentaires;
create policy elearning_commentaires_insert on public.elearning_commentaires for insert to authenticated
  with check (public.peut_lire_elearning(elearning_id) and auteur = auth.uid());
drop policy if exists elearning_commentaires_update on public.elearning_commentaires;
create policy elearning_commentaires_update on public.elearning_commentaires for update to authenticated
  using (auteur = auth.uid() or public.est_equipe());
drop policy if exists elearning_commentaires_delete on public.elearning_commentaires;
create policy elearning_commentaires_delete on public.elearning_commentaires for delete to authenticated
  using (auteur = auth.uid() or public.est_equipe());

drop policy if exists elearning_apercus_equipe on public.elearning_apercus;
create policy elearning_apercus_equipe on public.elearning_apercus for all to authenticated
  using (public.est_equipe()) with check (public.est_equipe());

-------------------------------------------------------------------------------
-- Triggers : horodatage, contrôle, journal, notifications
-------------------------------------------------------------------------------
drop trigger if exists elearnings_maj on public.elearnings;
create trigger elearnings_maj before update on public.elearnings
  for each row execute function public.maj_updated_at();
drop trigger if exists elearnings_controle on public.elearnings;
create trigger elearnings_controle before update on public.elearnings
  for each row execute function public.controler_elearning();
drop trigger if exists elearning_transpositions_maj on public.elearning_transpositions;
create trigger elearning_transpositions_maj before update on public.elearning_transpositions
  for each row execute function public.maj_updated_at();
drop trigger if exists elearning_ecrans_maj on public.elearning_ecrans;
create trigger elearning_ecrans_maj before update on public.elearning_ecrans
  for each row execute function public.maj_updated_at();

do $$
declare t text;
begin
  foreach t in array array['elearnings', 'elearning_transpositions', 'elearning_ecrans', 'elearning_versions', 'elearning_apercus'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_journal', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.journaliser_trigger()', t || '_journal', t);
  end loop;
end $$;

-- Une tâche IA (transposition, storyboard…) se termine : prévenir la personne qui l'a lancée.
create or replace function public.notifier_elearning() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_statut text := new.generation ->> 'statut';
  v_tache text := coalesce(new.generation ->> 'libelle', 'Tâche e-learning');
  v_par uuid := nullif(new.generation ->> 'par', '')::uuid;
  v_lien text := '/elearning/' || new.id;
begin
  if v_statut is not distinct from (old.generation ->> 'statut') or v_statut not in ('pret', 'echec') then return new; end if;
  if v_statut = 'pret' then
    perform public.notifier(coalesce(v_par, new.cree_par), 'pret', v_tache || ' prête', new.titre, v_lien);
  else
    perform public.notifier(coalesce(v_par, new.cree_par), 'echec', v_tache || ' : échec',
      new.titre || coalesce(' — ' || (new.generation ->> 'message'), ''), v_lien);
  end if;
  return new;
end $$;
revoke execute on function public.notifier_elearning() from public, anon, authenticated;

drop trigger if exists elearnings_notification on public.elearnings;
create trigger elearnings_notification after update of generation on public.elearnings
  for each row execute function public.notifier_elearning();
