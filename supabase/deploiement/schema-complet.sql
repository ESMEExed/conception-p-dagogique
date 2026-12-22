-- ESME Forge : schéma complet de la base (fichier généré, ne pas modifier à la main).
-- À exécuter UNE fois sur un projet Supabase neuf : SQL Editor → New query → coller → Run.
-- Source : supabase/migrations (27 migrations). Regénérer : npm run db:schema-complet
begin;

-- ===== 20261214000001_socle.sql =====
-- ESME FORGE : socle (étape 1)
-- Modèle de données complet, rôles, sécurité au niveau des lignes (RLS) et journal d'audit.
-- Les tables des étapes suivantes sont créées dès maintenant pour figer le modèle ;
-- leur logique applicative arrive avec chaque étape.

-------------------------------------------------------------------------------
-- Types
-------------------------------------------------------------------------------
create type public.role_utilisateur as enum ('admin', 'concepteur', 'formateur', 'lecteur');
create type public.flux_veille as enum ('sectorielle', 'reglementaire', 'pedagogique', 'metiers');
create type public.catalogue_type as enum ('socle', 'niche');
create type public.dispositif as enum ('inter', 'intra', 'poei', 'reconversion_vae');
create type public.statut_programme as enum ('brouillon', 'revue_formateur', 'valide_pedagogie', 'publie');
create type public.origine_objet as enum ('veille', 'libre', 'import', 'mcp');

-------------------------------------------------------------------------------
-- Utilitaires
-------------------------------------------------------------------------------
create or replace function public.maj_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-------------------------------------------------------------------------------
-- Profils et rôles
-------------------------------------------------------------------------------
create table public.profils (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  nom         text not null default '',
  role        public.role_utilisateur not null default 'lecteur',
  actif       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profils_updated_at before update on public.profils
  for each row execute function public.maj_updated_at();

-- Crée le profil à la création du compte. Le rôle vient uniquement de app_metadata
-- (modifiable seulement côté serveur avec la clé service), jamais de user_metadata.
create or replace function public.creer_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r text := new.raw_app_meta_data ->> 'role';
begin
  insert into public.profils (id, email, nom, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'nom', split_part(coalesce(new.email, ''), '@', 1)),
    case when r in ('admin', 'concepteur', 'formateur', 'lecteur')
         then r::public.role_utilisateur else 'lecteur' end
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.creer_profil();

-- Auth écrit parfois app_metadata après l'insertion : on resynchronise le rôle
create or replace function public.synchroniser_role() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r text := new.raw_app_meta_data ->> 'role';
begin
  if r in ('admin', 'concepteur', 'formateur', 'lecteur')
     and r is distinct from (old.raw_app_meta_data ->> 'role') then
    update public.profils set role = r::public.role_utilisateur where id = new.id;
  end if;
  return new;
end $$;
create trigger on_auth_user_role_updated after update of raw_app_meta_data on auth.users
  for each row execute function public.synchroniser_role();

-- Fonctions d'autorisation (security definer : lisent profils sans déclencher la RLS en boucle)
create or replace function public.role_courant() returns public.role_utilisateur
language sql stable security definer set search_path = '' as $$
  select p.role from public.profils p where p.id = auth.uid() and p.actif
$$;

create or replace function public.est_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.role_courant() = 'admin', false)
$$;

create or replace function public.est_equipe() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.role_courant() in ('admin', 'concepteur'), false)
$$;

-- Équipe + lecteurs : accès en lecture à tout le portefeuille (veille, idées, programmes)
create or replace function public.lit_portefeuille() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.role_courant() in ('admin', 'concepteur', 'lecteur'), false)
$$;

-- Empêche un utilisateur non admin de changer son rôle ou son statut actif
create or replace function public.proteger_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.role is distinct from old.role or new.actif is distinct from old.actif
      or new.email is distinct from old.email)
     and auth.uid() is not null and not public.est_admin() then
    raise exception 'Seul un administrateur peut modifier le rôle, l''email ou le statut d''un compte'
      using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profils_proteger_role before update on public.profils
  for each row execute function public.proteger_role();

-------------------------------------------------------------------------------
-- Référentiels
-------------------------------------------------------------------------------
-- Familles du catalogue et leurs couleurs de fiche (relevées dans le catalogue 2027)
create table public.familles (
  code              text primary key,
  libelle           text not null,
  couleur_bandeau   text not null,
  couleur_titre     text not null,
  couleur_cartouche text not null,
  couleur_ref       text not null,
  couleur_plus      text not null,
  ordre             int not null default 0
);

create table public.thematiques (
  code       text primary key,          -- préfixe de référence : IA, PROJ, ENR…
  libelle    text not null,             -- sous-thématique affichée en tête de fiche
  famille    text not null references public.familles (code),
  ordre      int not null default 0
);

-- Formations déjà au catalogue : évite les doublons et guide la numérotation des réf.
create table public.catalogue_existant (
  ref           text primary key,
  titre         text not null,
  thematique    text not null references public.thematiques (code),
  modalite      text not null,
  duree_jours   numeric(4,1) not null,
  duree_heures  numeric(5,1) not null,
  page          int
);

create table public.score_criteres (
  code     text primary key,
  libelle  text not null,
  poids    int not null check (poids between 0 and 100),
  ordre    int not null default 0
);

create table public.reglages (
  cle         text primary key,
  valeur      jsonb not null,
  updated_at  timestamptz not null default now()
);
create trigger reglages_updated_at before update on public.reglages
  for each row execute function public.maj_updated_at();

-------------------------------------------------------------------------------
-- Veille
-------------------------------------------------------------------------------
create table public.veille_notes (
  id                uuid primary key default gen_random_uuid(),
  flux              public.flux_veille not null,
  titre             text not null,
  resume            text not null default '',
  date_publication  date,
  date_veille       timestamptz not null default now(),
  tags_enjeux       text[] not null default '{}',
  tags_secteurs     text[] not null default '{}',
  tags_metiers      text[] not null default '{}',
  tags_dispositifs  public.dispositif[] not null default '{}',
  statut            text not null default 'nouvelle',
  cree_par          uuid references public.profils (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger veille_notes_updated_at before update on public.veille_notes
  for each row execute function public.maj_updated_at();

create table public.veille_sources (
  id                 uuid primary key default gen_random_uuid(),
  note_id            uuid not null references public.veille_notes (id) on delete cascade,
  url                text not null check (url ~* '^https?://'),
  titre              text not null default '',
  extrait_cite       text not null default '',
  date_consultation  timestamptz not null default now()
);
create index on public.veille_sources (note_id);

-------------------------------------------------------------------------------
-- Idéation
-------------------------------------------------------------------------------
create table public.idees (
  id                uuid primary key default gen_random_uuid(),
  titre             text not null,
  catalogue         public.catalogue_type not null,
  enjeu             text not null,
  secteur           text not null default '',
  public_cible      text not null default '',
  dispositifs       public.dispositif[] not null default '{}',
  duree_indicative  text not null default '',
  arguments         jsonb not null default '[]',   -- [{texte, note_ids[]}]
  risques           text[] not null default '{}',
  statut            text not null default 'proposee',
  origine           public.origine_objet not null default 'libre',
  score_total       numeric(5,1),
  alerte_plateau    boolean not null default false,
  cree_par          uuid references public.profils (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger idees_updated_at before update on public.idees
  for each row execute function public.maj_updated_at();

create table public.idee_notes (
  idee_id  uuid not null references public.idees (id) on delete cascade,
  note_id  uuid not null references public.veille_notes (id) on delete cascade,
  primary key (idee_id, note_id)
);

create table public.scores (
  id             uuid primary key default gen_random_uuid(),
  idee_id        uuid not null references public.idees (id) on delete cascade,
  critere        text not null references public.score_criteres (code),
  poids          int not null,
  note           numeric(5,1) not null check (note >= 0),
  justification  text not null default '',
  unique (idee_id, critere),
  check (note <= poids)
);

-------------------------------------------------------------------------------
-- Programmes
-------------------------------------------------------------------------------
create table public.programmes (
  id                uuid primary key default gen_random_uuid(),
  idee_id           uuid references public.idees (id) on delete set null,
  ref               text unique,
  thematique        text references public.thematiques (code),
  titre             text not null,
  duree_jours       numeric(4,1),
  duree_heures      numeric(5,1),
  modalite          text not null default 'Présentiel',
  catalogue         public.catalogue_type,
  dispositifs       public.dispositif[] not null default '{}',
  statut            public.statut_programme not null default 'brouillon',
  version_courante  int not null default 0,
  origine           public.origine_objet not null default 'libre',
  cree_par          uuid references public.profils (id) on delete set null,
  publie_par        uuid references public.profils (id) on delete set null,
  publie_le         timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger programmes_updated_at before update on public.programmes
  for each row execute function public.maj_updated_at();

create table public.programme_formateurs (
  programme_id  uuid not null references public.programmes (id) on delete cascade,
  profil_id     uuid not null references public.profils (id) on delete cascade,
  primary key (programme_id, profil_id)
);
create index on public.programme_formateurs (profil_id);

create table public.programme_sections (
  id            uuid primary key default gen_random_uuid(),
  programme_id  uuid not null references public.programmes (id) on delete cascade,
  type          text not null,
  contenu       jsonb not null default '{}',
  ordre         int not null default 0,
  verrou_par    uuid references public.profils (id) on delete set null,
  updated_at    timestamptz not null default now(),
  unique (programme_id, type)
);
create trigger programme_sections_updated_at before update on public.programme_sections
  for each row execute function public.maj_updated_at();

create table public.versions (
  id            uuid primary key default gen_random_uuid(),
  programme_id  uuid not null references public.programmes (id) on delete cascade,
  numero        int not null,
  snapshot      jsonb not null,
  auteur        uuid references public.profils (id) on delete set null,
  motif         text not null default '',
  created_at    timestamptz not null default now(),
  unique (programme_id, numero)
);

create table public.commentaires (
  id            uuid primary key default gen_random_uuid(),
  programme_id  uuid not null references public.programmes (id) on delete cascade,
  section_id    uuid references public.programme_sections (id) on delete cascade,
  parent_id     uuid references public.commentaires (id) on delete cascade,
  ancre_texte   text not null default '',
  contenu       text not null,
  type          text not null default 'commentaire' check (type in ('commentaire', 'suggestion')),
  suggestion    jsonb,
  resolu        boolean not null default false,
  auteur        uuid references public.profils (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);
create index on public.commentaires (programme_id);

create table public.ia_propositions (
  id          uuid primary key default gen_random_uuid(),
  section_id  uuid not null references public.programme_sections (id) on delete cascade,
  action      text not null,
  consigne    text not null default '',
  avant       jsonb not null,
  apres       jsonb not null,
  statut      text not null default 'propose' check (statut in ('propose', 'accepte', 'modifie', 'refuse')),
  auteur      uuid references public.profils (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table public.pipeline_etapes (
  id            uuid primary key default gen_random_uuid(),
  programme_id  uuid not null references public.programmes (id) on delete cascade,
  etape         text not null,
  ordre         int not null default 0,
  entree        jsonb not null default '{}',
  sortie        jsonb,
  modele        text,
  statut        text not null default 'a_faire',
  updated_at    timestamptz not null default now(),
  unique (programme_id, etape)
);

-------------------------------------------------------------------------------
-- Imports
-------------------------------------------------------------------------------
create table public.imports (
  id          uuid primary key default gen_random_uuid(),
  fichier     text not null,
  type        text not null check (type in ('xlsx', 'csv', 'docx', 'pdf')),
  cible       text not null check (cible in ('veille', 'idees', 'programmes', 'deroules')),
  mapping     jsonb not null default '{}',
  nb_lignes   int not null default 0,
  statut      text not null default 'brouillon',
  cree_par    uuid references public.profils (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table public.import_lignes (
  id               uuid primary key default gen_random_uuid(),
  import_id        uuid not null references public.imports (id) on delete cascade,
  numero           int not null,
  donnees          jsonb not null,
  objet_cree_type  text,
  objet_cree_id    uuid,
  statut           text not null default 'en_attente'
);

-------------------------------------------------------------------------------
-- Jetons API (serveur MCP) et journal
-------------------------------------------------------------------------------
create table public.api_tokens (
  id             uuid primary key default gen_random_uuid(),
  profil_id      uuid not null references public.profils (id) on delete cascade default auth.uid(),
  hash           text not null unique,          -- sha-256 du jeton, jamais le jeton en clair
  libelle        text not null default '',
  dernier_usage  timestamptz,
  revoque        boolean not null default false,
  created_at     timestamptz not null default now()
);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  profil_id   uuid,
  action      text not null,
  objet_type  text not null,
  objet_id    text,
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index on public.audit_log (created_at desc);
create index on public.audit_log (objet_type, objet_id);

-- Trigger générique : qui, quand, quoi (champs modifiés)
create or replace function public.journaliser_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ancien jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  nouveau jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  ligne jsonb := coalesce(nouveau, ancien);
  champs text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into champs
    from jsonb_object_keys(nouveau) k
    where k not in ('updated_at') and nouveau -> k is distinct from ancien -> k;
    if champs is null then return new; end if;
  end if;
  insert into public.audit_log (profil_id, action, objet_type, objet_id, details)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(ligne ->> 'id', ligne ->> 'cle', ligne ->> 'code', ligne ->> 'programme_id'),
    case when tg_op = 'UPDATE' then jsonb_build_object('champs', champs) else '{}'::jsonb end
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'profils', 'reglages', 'score_criteres', 'veille_notes', 'idees', 'programmes',
    'programme_sections', 'programme_formateurs', 'versions', 'commentaires', 'imports', 'api_tokens'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.journaliser_trigger()', t || '_audit', t);
  end loop;
end $$;

-- Journalisation d'une action applicative (export, génération IA, connexion MCP…)
create or replace function public.journaliser(p_action text, p_objet_type text, p_objet_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (profil_id, action, objet_type, objet_id, details)
  select auth.uid(), p_action, p_objet_type, p_objet_id, coalesce(p_details, '{}'::jsonb)
  where public.role_courant() is not null
$$;

-------------------------------------------------------------------------------
-- Accès aux programmes
-------------------------------------------------------------------------------
create or replace function public.est_formateur_de(p_programme uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.programme_formateurs pf
    where pf.programme_id = p_programme and pf.profil_id = auth.uid()
  ) and coalesce(public.role_courant() = 'formateur', false)
$$;

create or replace function public.peut_lire_programme(p_programme uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.lit_portefeuille() or public.est_formateur_de(p_programme)
$$;

-- Le formateur édite les programmes attribués tant qu'ils ne sont ni validés ni publiés
create or replace function public.peut_editer_programme(p_programme uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_equipe() or (
    public.est_formateur_de(p_programme)
    and exists (select 1 from public.programmes p
                where p.id = p_programme and p.statut in ('brouillon', 'revue_formateur'))
  )
$$;

-- Workflow : seul l'équipe (admin / concepteur) change le statut ; la publication est tracée
create or replace function public.controler_workflow() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.statut is distinct from old.statut then
    if auth.uid() is not null and not public.est_equipe() then
      raise exception 'Seuls un administrateur ou un concepteur changent le statut d''un programme'
        using errcode = '42501';
    end if;
    if new.statut = 'publie' then
      new.publie_par := auth.uid();
      new.publie_le := now();
    end if;
  end if;
  if auth.uid() is not null and not public.est_equipe() then
    -- un formateur ne touche ni à la référence, ni au statut, ni à la traçabilité
    if new.ref is distinct from old.ref or new.cree_par is distinct from old.cree_par
       or new.publie_par is distinct from old.publie_par then
      raise exception 'Champ réservé à l''équipe pédagogique' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger programmes_workflow before update on public.programmes
  for each row execute function public.controler_workflow();

-------------------------------------------------------------------------------
-- RLS
-------------------------------------------------------------------------------
alter table public.profils              enable row level security;
alter table public.familles             enable row level security;
alter table public.thematiques          enable row level security;
alter table public.catalogue_existant   enable row level security;
alter table public.score_criteres       enable row level security;
alter table public.reglages             enable row level security;
alter table public.veille_notes         enable row level security;
alter table public.veille_sources       enable row level security;
alter table public.idees                enable row level security;
alter table public.idee_notes           enable row level security;
alter table public.scores               enable row level security;
alter table public.programmes           enable row level security;
alter table public.programme_formateurs enable row level security;
alter table public.programme_sections   enable row level security;
alter table public.versions             enable row level security;
alter table public.commentaires         enable row level security;
alter table public.ia_propositions      enable row level security;
alter table public.pipeline_etapes      enable row level security;
alter table public.imports              enable row level security;
alter table public.import_lignes        enable row level security;
alter table public.api_tokens           enable row level security;
alter table public.audit_log            enable row level security;

-- Profils : chacun voit le sien ; l'équipe voit tout le monde ; seul l'admin modifie les autres
create policy profils_select on public.profils for select to authenticated
  using (id = auth.uid() or public.est_equipe());
create policy profils_update on public.profils for update to authenticated
  using (id = auth.uid() or public.est_admin())
  with check (id = auth.uid() or public.est_admin());

-- Référentiels : lecture pour tout compte actif, écriture admin
do $$
declare t text;
begin
  foreach t in array array['familles', 'thematiques', 'catalogue_existant', 'score_criteres', 'reglages'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.role_courant() is not null)', t || '_select', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.est_admin()) with check (public.est_admin())', t || '_admin', t);
  end loop;
end $$;

-- Veille et idées : lecture équipe + lecteurs, écriture équipe
do $$
declare t text;
begin
  foreach t in array array['veille_notes', 'veille_sources', 'idees', 'idee_notes', 'scores'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.lit_portefeuille())', t || '_select', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.est_equipe()) with check (public.est_equipe())', t || '_ecriture', t);
  end loop;
end $$;

-- Programmes
create policy programmes_select on public.programmes for select to authenticated
  using (public.peut_lire_programme(id));
create policy programmes_insert on public.programmes for insert to authenticated
  with check (public.est_equipe());
create policy programmes_update on public.programmes for update to authenticated
  using (public.peut_editer_programme(id)) with check (public.peut_lire_programme(id));
create policy programmes_delete on public.programmes for delete to authenticated
  using (public.est_equipe() and statut <> 'publie');

create policy pf_select on public.programme_formateurs for select to authenticated
  using (public.lit_portefeuille() or profil_id = auth.uid());
create policy pf_ecriture on public.programme_formateurs for all to authenticated
  using (public.est_equipe()) with check (public.est_equipe());

-- Contenus rattachés à un programme
do $$
declare t text;
begin
  foreach t in array array['programme_sections', 'pipeline_etapes'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.peut_lire_programme(programme_id))', t || '_select', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.peut_editer_programme(programme_id)) with check (public.peut_editer_programme(programme_id))', t || '_ecriture', t);
  end loop;
end $$;

create policy versions_select on public.versions for select to authenticated
  using (public.peut_lire_programme(programme_id));
create policy versions_insert on public.versions for insert to authenticated
  with check (public.peut_editer_programme(programme_id));
-- pas d'update ni de delete : l'historique est immuable

create policy commentaires_select on public.commentaires for select to authenticated
  using (public.peut_lire_programme(programme_id));
create policy commentaires_insert on public.commentaires for insert to authenticated
  with check (auteur = auth.uid() and public.role_courant() <> 'lecteur'
              and public.peut_lire_programme(programme_id));
create policy commentaires_update on public.commentaires for update to authenticated
  using (auteur = auth.uid() or public.est_equipe() or public.peut_editer_programme(programme_id))
  with check (public.peut_lire_programme(programme_id));
create policy commentaires_delete on public.commentaires for delete to authenticated
  using (auteur = auth.uid() or public.est_equipe());

create policy ia_prop_select on public.ia_propositions for select to authenticated
  using (exists (select 1 from public.programme_sections s
                 where s.id = section_id and public.peut_lire_programme(s.programme_id)));
create policy ia_prop_ecriture on public.ia_propositions for all to authenticated
  using (exists (select 1 from public.programme_sections s
                 where s.id = section_id and public.peut_editer_programme(s.programme_id)))
  with check (exists (select 1 from public.programme_sections s
                      where s.id = section_id and public.peut_editer_programme(s.programme_id)));

-- Imports : équipe
create policy imports_equipe on public.imports for all to authenticated
  using (public.est_equipe()) with check (public.est_equipe());
create policy import_lignes_equipe on public.import_lignes for all to authenticated
  using (public.est_equipe()) with check (public.est_equipe());

-- Jetons : chacun gère les siens
create policy tokens_select on public.api_tokens for select to authenticated
  using (profil_id = auth.uid());
create policy tokens_insert on public.api_tokens for insert to authenticated
  with check (profil_id = auth.uid() and public.role_courant() is not null);
create policy tokens_update on public.api_tokens for update to authenticated
  using (profil_id = auth.uid()) with check (profil_id = auth.uid());

-- Journal : lecture admin uniquement ; écriture par triggers / journaliser()
create policy audit_select on public.audit_log for select to authenticated
  using (public.est_admin());

-- Aucun accès anonyme : le rôle anon n'a aucune policy, donc aucune ligne.
revoke all on all tables in schema public from anon;

-- ===== 20261214000002_referentiels.sql =====
-- Référentiels issus du catalogue ESME Executive Education 2027 et des règles de la cellule.

insert into public.familles (code, libelle, couleur_bandeau, couleur_titre, couleur_cartouche, couleur_ref, couleur_plus, ordre) values
  ('ENERGIES',   'Énergies & services',            '#3D276E', '#FFFFFF', '#F4ABBF', '#EB63A0', '#EB63A0', 1),
  ('INDUSTRIE',  'Industrie',                      '#174290', '#FFFFFF', '#F4ABBF', '#EB63A0', '#EB63A0', 2),
  ('NUMERIQUE',  'Numérique',                      '#6A2B62', '#FFFFFF', '#F4ABBF', '#EB63A0', '#EB63A0', 3),
  ('MANAGEMENT', 'Management de la transformation', '#F4ABBF', '#174290', '#FFFFFF', '#174290', '#174290', 4);

insert into public.thematiques (code, libelle, famille, ordre) values
  ('ENR',   'Smart grids – ENR',                  'ENERGIES', 1),
  ('PV',    'Smart grids – ENR',                  'ENERGIES', 2),
  ('SGRID', 'Smart grids – ENR',                  'ENERGIES', 3),
  ('STK',   'Smart grids – ENR',                  'ENERGIES', 4),
  ('HT',    'Réseaux et infrastructures',         'ENERGIES', 5),
  ('ENRJ',  'Efficacité énergétique',             'ENERGIES', 6),
  ('DATAC', 'Datacenter',                         'ENERGIES', 7),
  ('FA',    'Fabrication additive',               'INDUSTRIE', 10),
  ('DL',    'Fabrication additive',               'INDUSTRIE', 11),
  ('IA',    'Intelligence artificielle',          'NUMERIQUE', 20),
  ('CYB',   'Cybersécurité',                      'NUMERIQUE', 21),
  ('LEAD',  'Leadership',                         'MANAGEMENT', 30),
  ('INTR',  'Intrapreneuriat',                    'MANAGEMENT', 31),
  ('PROJ',  'Management de projets complexes',    'MANAGEMENT', 32),
  ('STRA',  'Stratégie',                          'MANAGEMENT', 33),
  ('SOFT',  'Soft skills',                        'MANAGEMENT', 34);

insert into public.catalogue_existant (ref, titre, thematique, modalite, duree_jours, duree_heures, page) values
  ('ENR 100',   '360° sur les modèles de production d''énergies renouvelables', 'ENR', 'Présentiel', 2, 14, 12),
  ('PV 100',    'Étude, dimensionnement et conception des installations photovoltaïques', 'PV', 'Présentiel', 3, 21, 13),
  ('PV 110',    'Photovoltaïque : performance, maintenance et maîtrise des risques', 'PV', 'Présentiel', 1, 7, 14),
  ('PV 250',    'Maîtrisez les risques de financement et d''assurance des installations photovoltaïques', 'PV', 'Présentiel', 1, 7, 15),
  ('SGRID 100', 'Smart Grids : construire les réseaux de demain', 'SGRID', 'Présentiel', 1, 7, 16),
  ('STK 100',   'Le stockage d''énergie : un nouveau relais de croissance', 'STK', 'Présentiel', 2, 14, 17),
  ('HT 100',    'Maîtrisez les ouvrages de distribution publique BT et HTA', 'HT', 'Présentiel', 3, 21, 18),
  ('HT 200',    'Concevez des installations électriques HTA/BT', 'HT', 'Présentiel', 3, 21, 19),
  ('HT 300',    'Maîtrisez l''environnement des postes HTB', 'HT', 'Présentiel', 4, 28, 20),
  ('ENRJ 200',  'Maîtrisez l''optimisation énergétique des bâtiments', 'ENRJ', 'Présentiel', 2, 14, 21),
  ('ENRJ 210',  'Concevez un système énergétique performant pour le bâtiment', 'ENRJ', 'Présentiel ou distanciel', 2, 14, 22),
  ('DATAC 200', 'Concevez les installations énergétiques d''un DATACENTER', 'DATAC', 'Présentiel', 2, 14, 23),
  ('FA 400',    'Design for additive manufacturing', 'FA', 'Présentiel', 2, 14, 26),
  ('FA 410',    'Intégrez la Fabrication additive dans vos processus de création produit', 'FA', 'Présentiel', 1, 7, 27),
  ('FA 420',    'Numérisation 3D & Fabrication additive', 'FA', 'Présentiel', 1, 7, 28),
  ('DL 100',    'Intégrez la découpe laser CO2 dans vos processus de création produit', 'DL', 'Présentiel', 1, 7, 29),
  ('IA 100',    'Executive Bootcamp : concevez votre stratégie IA', 'IA', 'Présentiel', 1, 7, 32),
  ('IA 200',    'Appels d''offres : analysez efficacement un DCE avec l''IA', 'IA', 'Présentiel', 1, 7, 33),
  ('IA 300',    'Exploitez pleinement l''IA générative grâce au prompt engineering', 'IA', 'Distanciel ou présentiel', 0.5, 3.5, 34),
  ('IA 310',    'Renforcez votre prospection commerciale avec l''IA', 'IA', 'Présentiel', 1, 7, 35),
  ('IA 400',    'IA dans le BTP : ce que l''IA change pour vous', 'IA', 'Présentiel', 0.5, 3.5, 36),
  ('IA 410',    'IA pour vos chantiers : augmentez votre productivité grâce à l''IA', 'IA', 'Présentiel', 0.5, 3.5, 37),
  ('IA 420',    'Créez une assistance IA adaptée à votre métier', 'IA', 'Présentiel', 1, 7, 38),
  ('CYB 100',   'Pilotez la cybersécurité au niveau stratégique', 'CYB', 'Présentiel', 1, 7, 39),
  ('CYB 110',   'Agir en situation de cyber-crise', 'CYB', 'Présentiel', 1, 7, 40),
  ('CYB 300',   'Sensibilisation à la cybersécurité en entreprise', 'CYB', 'Présentiel', 1, 7, 41),
  ('LEAD 100',  'Performance collective : clés relationnelles et situationnelles', 'LEAD', 'Présentiel', 2, 14, 44),
  ('LEAD 200',  'Développer son leadership', 'LEAD', 'Présentiel', 2, 14, 45),
  ('LEAD 300',  'Prospective, vision stratégique & agilité décisionnelle', 'LEAD', 'Présentiel', 3, 21, 46),
  ('INTR 100',  'Parcours Ingénieur Intrapreneur', 'INTR', 'Présentiel', 10, 70, 47),
  ('INTR 110',  'Construire une stratégie cohérente', 'INTR', 'Présentiel', 2, 14, 48),
  ('INTR 120',  'Décider en toutes circonstances', 'INTR', 'Présentiel', 2, 14, 49),
  ('INTR 130',  'Décrypter l''humain pour manager', 'INTR', 'Présentiel', 2, 14, 50),
  ('INTR 140',  'Adopter une posture adaptée', 'INTR', 'Présentiel', 2, 14, 51),
  ('INTR 150',  'Mener les changements avec succès', 'INTR', 'Présentiel', 2, 14, 52),
  ('PROJ 100',  'Les fondamentaux du management de projets complexes', 'PROJ', 'Présentiel', 4, 28, 53),
  ('PROJ 210',  'Facilitez la prise de décision dans les projets complexes', 'PROJ', 'Présentiel', 1, 7, 54),
  ('PROJ 220',  'Executive Bootcamp : simulations de projets complexes', 'PROJ', 'Présentiel', 2, 14, 55),
  ('PROJ 230',  'Les fondamentaux du Contract Management', 'PROJ', 'Présentiel', 2, 14, 56),
  ('PROJ 240',  'Executive Bootcamp : savoir négocier un contrat sous pression', 'PROJ', 'Présentiel', 1, 7, 57),
  ('PROJ 250',  'Pilotez efficacement les acteurs d''un projet de construction', 'PROJ', 'Présentiel', 2, 14, 58),
  ('STRA 100',  'Créez votre vision business et votre plan d''action', 'STRA', 'Présentiel', 2, 14, 59),
  ('STRA 101',  'Partagez votre vision avec votre CoDir pour co-construire un plan d''action opérationnel', 'STRA', 'Présentiel', 4, 28, 60),
  ('STRA 110',  'Créez un plan d''action immédiat sur un sujet critique', 'STRA', 'Présentiel', 4, 28, 61),
  ('STRA 300',  'Managez en transversal pour coordonner une équipe sans lien hiérarchique', 'STRA', 'Présentiel', 2, 14, 62),
  ('SOFT 100',  'Cohésion Intergénérationnelle', 'SOFT', 'Présentiel', 1, 7, 63),
  ('SOFT 110',  'Prendre la parole en public : l''expérience théâtrale au service de l''impact professionnel', 'SOFT', 'Présentiel', 2, 14, 64),
  ('SOFT 300',  'La communication au service du changement', 'SOFT', 'Présentiel', 2, 14, 65);

insert into public.score_criteres (code, libelle, poids, ordre) values
  ('alignement',      'Alignement avec les 6 enjeux et la signature pédagogique', 20, 1),
  ('demande',         'Demande marché (secteurs, offres d''emploi, appels d''offres)', 20, 2),
  ('urgence',         'Urgence réglementaire / obligation de compétences', 15, 3),
  ('differenciation', 'Différenciation vs offre existante (niche, à la pointe)', 15, 4),
  ('faisabilite',     'Faisabilité ESME (pas de plateau technique, intervenants experts)', 15, 5),
  ('financabilite',   'Finançabilité (OPCO, CPF, POEI, FNE…)', 15, 6);

insert into public.reglages (cle, valeur) values
  ('modeles', '{"conception": "claude-opus-5-5", "courant": "claude-sonnet-5-5"}'),
  ('mentions', '{
     "referente_handicap": "Aude Bosvieux",
     "contact_handicap": "aude.bosvieux@esme.fr",
     "nda": "11941432494",
     "nda_mention": "Cet enregistrement ne vaut pas agrément de l''État",
     "contact": "Nous contacter : 01 56 20 62 04 – executive-education@esme.fr"
   }'),
  ('veille', '{"planification": "hebdomadaire", "jour": "lundi"}');

-- ===== 20261214000003_idees_thematique.sql =====
-- Rattache chaque idée à une thématique du catalogue, pour la cartographie par domaine.
alter table public.idees add column thematique text references public.thematiques (code);
create index on public.idees (thematique);

-- ===== 20261215000001_versions_atomiques.sql =====
-- Étape 3 : numérotation atomique des versions.
-- Le verrou de ligne pris par l'UPDATE sérialise les enregistrements concurrents d'un même
-- programme ; la fonction s'exécute avec les droits de l'appelant (RLS appliquée).
create or replace function public.nouvelle_version(p_programme uuid, p_snapshot jsonb, p_motif text)
returns int
language plpgsql set search_path = '' as $$
declare v_numero int;
begin
  update public.programmes
     set version_courante = version_courante + 1
   where id = p_programme
  returning version_courante into v_numero;
  if v_numero is null then
    raise exception 'Programme introuvable ou non modifiable' using errcode = '42501';
  end if;
  insert into public.versions (programme_id, numero, snapshot, auteur, motif)
  values (p_programme, v_numero, p_snapshot, auth.uid(), coalesce(p_motif, ''));
  return v_numero;
end $$;

revoke execute on function public.nouvelle_version(uuid, jsonb, text) from anon, public;
grant execute on function public.nouvelle_version(uuid, jsonb, text) to authenticated;

-- ===== 20261216000001_import_messages.sql =====
-- Étape 4 : compte rendu ligne par ligne des imports.
alter table public.import_lignes add column message text not null default '';
alter table public.import_lignes add column feuille text not null default '';
create index on public.import_lignes (import_id, numero);

-- ===== 20261217000001_ideation.sql =====
-------------------------------------------------------------------------------
-- Étape 5 : idéation
-------------------------------------------------------------------------------
alter table public.idees
  add column description  text not null default '',
  add column motif_rejet  text,
  add column modele       text,
  add column notes_source text not null default '';

alter table public.idees
  add constraint idees_statut_check check (statut in ('proposee', 'retenue', 'rejetee', 'developpee'));
alter table public.idees
  add constraint idees_rejet_motive check (statut <> 'rejetee' or coalesce(motif_rejet, '') <> '');

create index on public.idees (statut);
create index on public.idees (score_total desc nulls last);

/*
 * Enregistre une idée, ses notes par critère et ses liens vers la veille, en une transaction.
 * p_scores : [{critere, note, justification}] ; la note est sur le poids actuel du critère
 * (bornée entre 0 et ce poids). Le total est recalculé ici, jamais fourni par l'appelant.
 * Exécutée avec les droits de l'appelant : la RLS s'applique (équipe uniquement).
 */
create or replace function public.sauver_idee(p_id uuid, p_idee jsonb, p_scores jsonb, p_notes uuid[])
returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_total numeric(5,1);
begin
  if v_id is null then
    insert into public.idees (titre, description, catalogue, enjeu, secteur, thematique, public_cible, dispositifs,
      duree_indicative, arguments, risques, statut, motif_rejet, origine, alerte_plateau, modele, notes_source, cree_par)
    values (
      p_idee->>'titre', coalesce(p_idee->>'description', ''), (p_idee->>'catalogue')::public.catalogue_type,
      p_idee->>'enjeu', coalesce(p_idee->>'secteur', ''), nullif(p_idee->>'thematique', ''),
      coalesce(p_idee->>'public_cible', ''),
      coalesce(array(select jsonb_array_elements_text(p_idee->'dispositifs'))::public.dispositif[], '{}'),
      coalesce(p_idee->>'duree_indicative', ''), coalesce(p_idee->'arguments', '[]'::jsonb),
      coalesce(array(select jsonb_array_elements_text(p_idee->'risques')), '{}'),
      coalesce(p_idee->>'statut', 'proposee'), nullif(p_idee->>'motif_rejet', ''),
      coalesce(p_idee->>'origine', 'libre')::public.origine_objet, coalesce((p_idee->>'alerte_plateau')::boolean, false),
      nullif(p_idee->>'modele', ''), coalesce(p_idee->>'notes_source', ''), auth.uid())
    returning id into v_id;
  else
    update public.idees set
      titre = p_idee->>'titre', description = coalesce(p_idee->>'description', ''),
      catalogue = (p_idee->>'catalogue')::public.catalogue_type, enjeu = p_idee->>'enjeu',
      secteur = coalesce(p_idee->>'secteur', ''), thematique = nullif(p_idee->>'thematique', ''),
      public_cible = coalesce(p_idee->>'public_cible', ''),
      dispositifs = coalesce(array(select jsonb_array_elements_text(p_idee->'dispositifs'))::public.dispositif[], '{}'),
      duree_indicative = coalesce(p_idee->>'duree_indicative', ''), arguments = coalesce(p_idee->'arguments', '[]'::jsonb),
      risques = coalesce(array(select jsonb_array_elements_text(p_idee->'risques')), '{}'),
      statut = coalesce(p_idee->>'statut', statut), motif_rejet = nullif(p_idee->>'motif_rejet', ''),
      alerte_plateau = coalesce((p_idee->>'alerte_plateau')::boolean, false)
    where id = v_id;
    if not found then
      raise exception 'Idée introuvable ou non modifiable' using errcode = '42501';
    end if;
    delete from public.scores where idee_id = v_id;
    delete from public.idee_notes where idee_id = v_id;
  end if;

  insert into public.scores (idee_id, critere, poids, note, justification)
  select v_id, c.code, c.poids,
         round(least(greatest(coalesce((s->>'note')::numeric, 0), 0), c.poids), 1),
         coalesce(s->>'justification', '')
  from jsonb_array_elements(coalesce(p_scores, '[]'::jsonb)) s
  join public.score_criteres c on c.code = s->>'critere';

  insert into public.idee_notes (idee_id, note_id)
  select v_id, n from unnest(coalesce(p_notes, '{}')) n
  on conflict do nothing;

  select round(sum(note), 1) into v_total from public.scores where idee_id = v_id;
  update public.idees set score_total = v_total where id = v_id;
  return v_id;
end;
$$;

/*
 * Nouvelle pondération (admin) : met à jour les critères et ré-échelonne les notes déjà
 * attribuées (une note de 16/20 devient 12/15 si le poids passe de 20 à 15), puis
 * recalcule les totaux. Le tout en une transaction.
 */
create or replace function public.appliquer_poids(p_poids jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_total int;
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs' using errcode = '42501';
  end if;
  select sum((value)::int) into v_total from jsonb_each_text(p_poids);
  if v_total is distinct from 100 then
    raise exception 'La somme des poids doit faire 100 (actuellement %)', coalesce(v_total, 0);
  end if;

  -- Ordre : on lève d'abord la contrainte note <= poids en mettant à jour les deux colonnes ensemble
  update public.scores s set
    note = case when s.poids = 0 then 0 else round(s.note * (p_poids->>s.critere)::int / s.poids, 1) end,
    poids = (p_poids->>s.critere)::int
  where p_poids ? s.critere and s.poids <> (p_poids->>s.critere)::int;

  update public.score_criteres c set poids = (p_poids->>c.code)::int where p_poids ? c.code;

  update public.idees i set score_total = t.total
  from (select idee_id, round(sum(note), 1) as total from public.scores group by idee_id) t
  where t.idee_id = i.id and i.score_total is distinct from t.total;

  perform public.journaliser('ponderation', 'score_criteres', null::text, p_poids);
end;
$$;
revoke all on function public.appliquer_poids(jsonb) from public, anon;
grant execute on function public.appliquer_poids(jsonb) to authenticated;

-- ===== 20261218000001_veille.sql =====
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

-- ===== 20261219000001_mcp.sql =====
-- Étape 7 : serveur MCP. Jetons personnels (seul le hash est stocké), gérés par leur
-- propriétaire ; l'admin peut voir et révoquer tous les jetons (départ d'un collaborateur).

alter table public.api_tokens
  add column prefixe    text not null default '',   -- début du jeton, pour le reconnaître dans la liste
  add column expire_le  timestamptz;                -- null : sans expiration

create index on public.api_tokens (profil_id);

create policy tokens_admin_select on public.api_tokens for select to authenticated
  using (public.est_admin());
create policy tokens_admin_update on public.api_tokens for update to authenticated
  using (public.est_admin()) with check (public.est_admin());

-- Un jeton révoqué ne peut pas être réactivé
create or replace function public.jeton_revocation_definitive() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.revoque and not new.revoque then
    raise exception 'Un jeton révoqué ne peut pas être réactivé : créez-en un nouveau.';
  end if;
  if new.hash is distinct from old.hash or new.profil_id is distinct from old.profil_id then
    raise exception 'Le jeton et son propriétaire ne sont pas modifiables.';
  end if;
  return new;
end $$;
create trigger api_tokens_revocation before update on public.api_tokens
  for each row execute function public.jeton_revocation_definitive();

-- ===== 20261220000001_pipeline.sql =====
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

-- ===== 20261221000001_droits_api.sql =====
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

-- ===== 20261222000001_idees_objectif.sql =====
-- Objectif de l'idée : ce que la formation doit permettre (résultat attendu pour l'entreprise
-- et pour le participant). Saisi à la main ou proposé par l'IA.
alter table public.idees add column objectif text not null default '';

create or replace function public.sauver_idee(p_id uuid, p_idee jsonb, p_scores jsonb, p_notes uuid[])
returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_total numeric(5,1);
begin
  if v_id is null then
    insert into public.idees (titre, description, objectif, catalogue, enjeu, secteur, thematique, public_cible, dispositifs,
      duree_indicative, arguments, risques, statut, motif_rejet, origine, alerte_plateau, modele, notes_source, cree_par)
    values (
      p_idee->>'titre', coalesce(p_idee->>'description', ''), coalesce(p_idee->>'objectif', ''), (p_idee->>'catalogue')::public.catalogue_type,
      p_idee->>'enjeu', coalesce(p_idee->>'secteur', ''), nullif(p_idee->>'thematique', ''),
      coalesce(p_idee->>'public_cible', ''),
      coalesce(array(select jsonb_array_elements_text(p_idee->'dispositifs'))::public.dispositif[], '{}'),
      coalesce(p_idee->>'duree_indicative', ''), coalesce(p_idee->'arguments', '[]'::jsonb),
      coalesce(array(select jsonb_array_elements_text(p_idee->'risques')), '{}'),
      coalesce(p_idee->>'statut', 'proposee'), nullif(p_idee->>'motif_rejet', ''),
      coalesce(p_idee->>'origine', 'libre')::public.origine_objet, coalesce((p_idee->>'alerte_plateau')::boolean, false),
      nullif(p_idee->>'modele', ''), coalesce(p_idee->>'notes_source', ''), auth.uid())
    returning id into v_id;
  else
    update public.idees set
      titre = p_idee->>'titre', description = coalesce(p_idee->>'description', ''),
      objectif = coalesce(p_idee->>'objectif', ''),
      catalogue = (p_idee->>'catalogue')::public.catalogue_type, enjeu = p_idee->>'enjeu',
      secteur = coalesce(p_idee->>'secteur', ''), thematique = nullif(p_idee->>'thematique', ''),
      public_cible = coalesce(p_idee->>'public_cible', ''),
      dispositifs = coalesce(array(select jsonb_array_elements_text(p_idee->'dispositifs'))::public.dispositif[], '{}'),
      duree_indicative = coalesce(p_idee->>'duree_indicative', ''), arguments = coalesce(p_idee->'arguments', '[]'::jsonb),
      risques = coalesce(array(select jsonb_array_elements_text(p_idee->'risques')), '{}'),
      statut = coalesce(p_idee->>'statut', statut), motif_rejet = nullif(p_idee->>'motif_rejet', ''),
      alerte_plateau = coalesce((p_idee->>'alerte_plateau')::boolean, false)
    where id = v_id;
    if not found then
      raise exception 'Idée introuvable ou non modifiable' using errcode = '42501';
    end if;
    delete from public.scores where idee_id = v_id;
    delete from public.idee_notes where idee_id = v_id;
  end if;

  insert into public.scores (idee_id, critere, poids, note, justification)
  select v_id, c.code, c.poids,
         round(least(greatest(coalesce((s->>'note')::numeric, 0), 0), c.poids), 1),
         coalesce(s->>'justification', '')
  from jsonb_array_elements(coalesce(p_scores, '[]'::jsonb)) s
  join public.score_criteres c on c.code = s->>'critere';

  insert into public.idee_notes (idee_id, note_id)
  select v_id, n from unnest(coalesce(p_notes, '{}')) n
  on conflict do nothing;

  select round(sum(note), 1) into v_total from public.scores where idee_id = v_id;
  update public.idees set score_total = v_total where id = v_id;
  return v_id;
end;
$$;

-- ===== 20261222000002_flux_veille.sql =====
-- Nouveaux flux de veille : formation professionnelle, qualité Qualiopi, opportunités de formation.
-- « sectorielle » et « pedagogique » restent valides pour les notes déjà enregistrées.
alter type public.flux_veille add value if not exists 'formation_pro';
alter type public.flux_veille add value if not exists 'qualite';
alter type public.flux_veille add value if not exists 'opportunites';

-- ===== 20261222000003_newsletters.sql =====
-- Newsletter trimestrielle des formateurs, rédigée à partir de la veille sourcée,
-- avec un quiz obligatoire. Le corrigé est rangé à part : un formateur ne le voit
-- qu'après avoir répondu, et son score est calculé par la base, pas par le navigateur.

create table public.newsletters (
  id             uuid primary key default gen_random_uuid(),
  titre          text not null check (length(trim(titre)) > 0),
  periode_debut  date not null,
  periode_fin    date not null,
  edito          text not null default '',
  -- [{ "titre": "…", "texte": "…", "sources": [{ "url": "https://…", "titre": "…" }] }]
  rubriques      jsonb not null default '[]',
  -- [{ "question": "…", "choix": ["…", "…", "…"] }] : sans les bonnes réponses
  quiz           jsonb not null default '[]',
  statut         text not null default 'brouillon' check (statut in ('brouillon', 'publiee')),
  modele         text,
  cree_par       uuid references public.profils (id) on delete set null default auth.uid(),
  publiee_le     timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (periode_fin >= periode_debut)
);
create index on public.newsletters (periode_fin desc);

create table public.newsletter_corriges (
  newsletter_id  uuid primary key references public.newsletters (id) on delete cascade,
  -- [{ "bonne": 0, "explication": "…" }], dans l'ordre des questions
  reponses       jsonb not null default '[]'
);

create table public.newsletter_reponses (
  id             uuid primary key default gen_random_uuid(),
  newsletter_id  uuid not null references public.newsletters (id) on delete cascade,
  profil_id      uuid not null references public.profils (id) on delete cascade,
  reponses       int[] not null,
  score          int not null,
  total          int not null,
  created_at     timestamptz not null default now(),
  unique (newsletter_id, profil_id)
);

create trigger newsletters_maj before update on public.newsletters
  for each row execute function public.maj_updated_at();
create trigger newsletters_audit after insert or update or delete on public.newsletters
  for each row execute function public.journaliser_trigger();
create trigger newsletter_reponses_audit after insert or update or delete on public.newsletter_reponses
  for each row execute function public.journaliser_trigger();

alter table public.newsletters         enable row level security;
alter table public.newsletter_corriges enable row level security;
alter table public.newsletter_reponses enable row level security;

-- Lecture : l'équipe et les lecteurs voient tout ; les formateurs, les numéros publiés
create policy newsletters_lecture on public.newsletters for select to authenticated
  using (public.lit_portefeuille() or (statut = 'publiee' and public.role_courant() is not null));
create policy newsletters_ecriture on public.newsletters for all to authenticated
  using (public.est_equipe()) with check (public.est_equipe());

create policy corriges_equipe on public.newsletter_corriges for all to authenticated
  using (public.est_equipe()) with check (public.est_equipe());

-- Chacun voit ses réponses ; l'équipe voit le suivi de tous. L'écriture passe par repondre_quiz.
create policy reponses_lecture on public.newsletter_reponses for select to authenticated
  using (profil_id = auth.uid() or public.est_equipe());

/*
 * Enregistre les réponses de l'utilisateur connecté à un numéro publié et calcule son score
 * avec le corrigé. Une seule participation par personne et par numéro.
 */
create or replace function public.repondre_quiz(p_newsletter uuid, p_reponses int[])
returns table (score int, total int)
language plpgsql security definer set search_path = '' as $$
declare
  v_corrige jsonb;
  v_total int;
  v_score int := 0;
  i int;
begin
  if public.role_courant() is null then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  if not exists (select 1 from public.newsletters n where n.id = p_newsletter and n.statut = 'publiee') then
    raise exception 'Newsletter introuvable ou non publiée' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.newsletter_reponses r where r.newsletter_id = p_newsletter and r.profil_id = auth.uid()) then
    raise exception 'Vous avez déjà répondu à ce quiz' using errcode = '23505';
  end if;

  select c.reponses into v_corrige from public.newsletter_corriges c where c.newsletter_id = p_newsletter;
  v_total := coalesce(jsonb_array_length(v_corrige), 0);
  if v_total = 0 then
    raise exception 'Ce numéro n’a pas de quiz' using errcode = 'P0002';
  end if;
  if coalesce(array_length(p_reponses, 1), 0) <> v_total then
    raise exception 'Répondez à toutes les questions' using errcode = '22023';
  end if;

  for i in 1 .. v_total loop
    if p_reponses[i] = (v_corrige -> (i - 1) ->> 'bonne')::int then
      v_score := v_score + 1;
    end if;
  end loop;

  insert into public.newsletter_reponses (newsletter_id, profil_id, reponses, score, total)
  values (p_newsletter, auth.uid(), p_reponses, v_score, v_total);

  return query select v_score, v_total;
end $$;

/* Corrigé d'un numéro : pour l'équipe, ou pour qui a déjà répondu. */
create or replace function public.corrige_quiz(p_newsletter uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.est_equipe() or exists (
    select 1 from public.newsletter_reponses r where r.newsletter_id = p_newsletter and r.profil_id = auth.uid()
  )) then
    raise exception 'Le corrigé est visible après avoir répondu' using errcode = '42501';
  end if;
  return coalesce((select c.reponses from public.newsletter_corriges c where c.newsletter_id = p_newsletter), '[]'::jsonb);
end $$;

revoke all on function public.repondre_quiz(uuid, int[]) from public, anon;
revoke all on function public.corrige_quiz(uuid) from public, anon;
grant execute on function public.repondre_quiz(uuid, int[]) to authenticated;
grant execute on function public.corrige_quiz(uuid) to authenticated;

grant select, insert, update, delete on public.newsletters, public.newsletter_corriges, public.newsletter_reponses
  to authenticated, service_role;

-- ===== 20261223000001_newsletter_mensuelle.sql =====
-- Newsletter mensuelle rédigée en arrière-plan : le numéro existe dès le lancement
-- (« en rédaction »), puis devient un brouillon, ou passe en échec avec le motif.

alter table public.newsletters drop constraint if exists newsletters_statut_check;
alter table public.newsletters
  add constraint newsletters_statut_check check (statut in ('en_redaction', 'echec', 'brouillon', 'publiee'));
alter table public.newsletters add column if not exists erreur text;

-- ===== 20261224000001_rubriques_fiche.sql =====
-- Fiche programme au modèle « Fiche Prog » (fiche IA 100X21) : trois rubriques facultatives.
-- Notre proposition pédagogique (texte), Intervenants (texte), Suite de parcours (liste).
-- Chaque programme existant reçoit ses sections vides, pour qu'elles soient éditables.
insert into public.programme_sections (programme_id, type, contenu, ordre)
select p.id, r.type, r.contenu, r.ordre
from public.programmes p
cross join (values
  ('proposition', '{"valeur": ""}'::jsonb, 1),
  ('intervenants', '{"valeur": ""}'::jsonb, 9),
  ('suite_parcours', '{"valeur": []}'::jsonb, 10)
) as r(type, contenu, ordre)
on conflict (programme_id, type) do nothing;

-- ===== 20261225000001_livrables.sql =====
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

-- ===== 20261226000001_support_formateur.sql =====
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

-- ===== 20261227000001_deroule_modifie.sql =====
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

-- ===== 20261228000001_oauth_mcp.sql =====
-- Connexion de Claude (claude.ai, Claude Desktop) au serveur MCP par OAuth 2.1 :
-- enregistrement dynamique des clients, codes d'autorisation à usage unique (PKCE S256).
-- Le jeton d'accès remis est un jeton personnel ordinaire (table api_tokens), visible et
-- révocable dans « Accès Claude (MCP) ». Tables lues et écrites par le serveur seulement
-- (clé service) : RLS activée, aucune politique.
create table if not exists public.oauth_clients (
  client_id     text primary key,
  nom           text not null default '',
  redirect_uris text[] not null check (cardinality(redirect_uris) between 1 and 10),
  created_at    timestamptz not null default now()
);
alter table public.oauth_clients enable row level security;

create table if not exists public.oauth_codes (
  hash            text primary key,          -- sha-256 du code, jamais le code en clair
  client_id       text not null references public.oauth_clients (client_id) on delete cascade,
  profil_id       uuid not null references public.profils (id) on delete cascade,
  redirect_uri    text not null,
  code_challenge  text not null,
  expire_le       timestamptz not null,
  utilise         boolean not null default false,
  created_at      timestamptz not null default now()
);
alter table public.oauth_codes enable row level security;
create index if not exists oauth_codes_expire on public.oauth_codes (expire_le);

-- ===== 20261229000001_notifications.sql =====
-- Centre de notifications : chaque compte est prévenu quand ce qu'il a lancé est prêt
-- (ou a échoué), avec un lien direct. Les notifications sont créées par la base
-- (déclencheurs) : quelle que soit la voie (clé API, claude.ai, tâche planifiée),
-- aucune n'est oubliée. Chacun ne lit et ne modifie que les siennes.

create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  profil_id   uuid not null references public.profils (id) on delete cascade,
  type        text not null check (type in ('pret', 'echec', 'info')),
  titre       text not null check (length(titre) between 1 and 200),
  message     text not null default '',
  lien        text check (lien is null or lien ~ '^/[^/]'),
  lue_le      timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_profil on public.notifications (profil_id, created_at desc);
create index if not exists notifications_non_lues on public.notifications (profil_id) where lue_le is null;

alter table public.notifications enable row level security;
drop policy if exists notifications_lire on public.notifications;
create policy notifications_lire on public.notifications for select
  using (profil_id = auth.uid());
drop policy if exists notifications_marquer on public.notifications;
create policy notifications_marquer on public.notifications for update
  using (profil_id = auth.uid()) with check (profil_id = auth.uid());
drop policy if exists notifications_supprimer on public.notifications;
create policy notifications_supprimer on public.notifications for delete
  using (profil_id = auth.uid());
-- Seule la date de lecture se modifie.
revoke update on public.notifications from authenticated;
grant update (lue_le) on public.notifications to authenticated;

-- Crée une notification (comptes actifs seulement). Pas d'appel direct par les clients.
create or replace function public.notifier(p_profil uuid, p_type text, p_titre text, p_message text, p_lien text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_profil is null then return; end if;
  insert into public.notifications (profil_id, type, titre, message, lien)
  select p.id, p_type, left(p_titre, 200), coalesce(p_message, ''), p_lien
  from public.profils p where p.id = p_profil and p.actif;
end $$;
revoke execute on function public.notifier(uuid, text, text, text, text) from public, anon, authenticated;

-- À toute l'équipe (admin, concepteurs) : pour ce qu'une tâche planifiée a lancé.
create or replace function public.notifier_equipe(p_type text, p_titre text, p_message text, p_lien text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (profil_id, type, titre, message, lien)
  select p.id, p_type, left(p_titre, 200), coalesce(p_message, ''), p_lien
  from public.profils p where p.actif and p.role in ('admin', 'concepteur');
end $$;
revoke execute on function public.notifier_equipe(text, text, text, text) from public, anon, authenticated;

-- Supports de cours, fiches mémo, exercices : prêts ou en échec.
create or replace function public.notifier_livrable() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_titre text;
  v_nom text := case new.type when 'support' then 'Support de cours' when 'memo' then 'Fiche mémo' else 'Exercices' end;
  v_lien text := '/programmes/' || new.programme_id || case new.type when 'exercices' then '/exercices' else '/support' end;
begin
  if new.statut is not distinct from old.statut or new.statut not in ('pret', 'echec') then return new; end if;
  select titre into v_titre from public.programmes where id = new.programme_id;
  if new.statut = 'pret' then
    perform public.notifier(new.cree_par, 'pret', v_nom || ' prêt', v_titre, v_lien);
  else
    perform public.notifier(new.cree_par, 'echec', v_nom || ' : la rédaction a échoué', coalesce(v_titre, '') || coalesce(' — ' || new.erreur, ''), v_lien);
  end if;
  return new;
end $$;
drop trigger if exists programme_livrables_notifier on public.programme_livrables;
create trigger programme_livrables_notifier after update of statut on public.programme_livrables
  for each row execute function public.notifier_livrable();

-- Newsletter rédigée en arrière-plan : brouillon prêt à relire, ou échec.
create or replace function public.notifier_newsletter() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_lien text := '/newsletters/' || new.id;
begin
  if old.statut <> 'en_redaction' or new.statut not in ('brouillon', 'echec') then return new; end if;
  if new.statut = 'brouillon' then
    if new.cree_par is null then perform public.notifier_equipe('pret', 'Newsletter prête à relire', new.titre, v_lien);
    else perform public.notifier(new.cree_par, 'pret', 'Newsletter prête à relire', new.titre, v_lien); end if;
  else
    if new.cree_par is null then perform public.notifier_equipe('echec', 'La rédaction de la newsletter a échoué', coalesce(new.erreur, new.titre), v_lien);
    else perform public.notifier(new.cree_par, 'echec', 'La rédaction de la newsletter a échoué', coalesce(new.erreur, new.titre), v_lien); end if;
  end if;
  return new;
end $$;
drop trigger if exists newsletters_notifier on public.newsletters;
create trigger newsletters_notifier after update of statut on public.newsletters
  for each row execute function public.notifier_newsletter();

-- Veille lancée à la main : note prête, aucune source, ou échec.
create or replace function public.notifier_veille() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_lien text := case when new.note_id is not null then '/veille/' || new.note_id else '/veille' end;
begin
  if old.statut <> 'en_cours' or new.statut = 'en_cours' or new.lance_par is null then return new; end if;
  perform public.notifier(
    new.lance_par,
    case new.statut when 'reussie' then 'pret' when 'echec' then 'echec' else 'info' end,
    case new.statut when 'reussie' then 'Note de veille prête' when 'echec' then 'La veille a échoué' else 'Veille : aucune source retenue' end,
    'Flux ' || new.flux || coalesce(' — ' || nullif(new.message, ''), ''),
    v_lien);
  return new;
end $$;
drop trigger if exists veille_executions_notifier on public.veille_executions;
create trigger veille_executions_notifier after update of statut on public.veille_executions
  for each row execute function public.notifier_veille();

-- Conception guidée : une étape en erreur, ou toutes les étapes terminées.
create or replace function public.notifier_pipeline() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_titre text;
  v_lien text := '/programmes/' || new.programme_id || '/pipeline';
begin
  if new.statut is not distinct from old.statut or new.lance_par is null then return new; end if;
  select titre into v_titre from public.programmes where id = new.programme_id;
  if new.statut = 'erreur' then
    perform public.notifier(new.lance_par, 'echec', 'Conception guidée : une étape a échoué', coalesce(v_titre, '') || coalesce(' — ' || new.erreur, ''), v_lien);
  elsif new.statut in ('termine', 'fait') and not exists (
    select 1 from public.pipeline_etapes e
    where e.programme_id = new.programme_id and e.id <> new.id and e.statut not in ('termine', 'fait')
  ) then
    perform public.notifier(new.lance_par, 'pret', 'Conception guidée terminée', v_titre, v_lien);
  end if;
  return new;
end $$;
drop trigger if exists pipeline_etapes_notifier on public.pipeline_etapes;
create trigger pipeline_etapes_notifier after update of statut on public.pipeline_etapes
  for each row execute function public.notifier_pipeline();

-- Formateur : une formation vient de lui être attribuée.
create or replace function public.notifier_attribution() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_titre text;
begin
  select titre into v_titre from public.programmes where id = new.programme_id;
  perform public.notifier(new.profil_id, 'info', 'Une formation vous est attribuée', v_titre, '/programmes/' || new.programme_id);
  return new;
end $$;
drop trigger if exists programme_formateurs_notifier on public.programme_formateurs;
create trigger programme_formateurs_notifier after insert on public.programme_formateurs
  for each row execute function public.notifier_attribution();

-- ===== 20261230000001_elearning.sql =====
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

-- ===== 20261231000001_elearning_storyboard.sql =====
-- E-learning, étape storyboard : scénario d'ensemble (fil rouge, modules, plan d'évaluation).
-- Les écrans du storyboard sont des lignes de elearning_ecrans (déjà créée).
-- Migration additive. Retour arrière : supabase/retours/20261231000001_elearning_storyboard_retour.sql
alter table public.elearnings add column if not exists storyboard jsonb not null default '{}';

-- ===== 20261231000002_elearning_production.sql =====
-- E-learning, étape production : forme jouable de chaque écran du storyboard (activité structurée
-- que le lecteur affiche). Migration additive.
-- Retour arrière : supabase/retours/20261231000002_elearning_production_retour.sql
alter table public.elearning_ecrans add column if not exists activite jsonb;
alter table public.elearning_ecrans add column if not exists activite_modifiee boolean not null default false;

-- ===== 20270101000001_elearning_qualite.sql =====
-- Module « E-learning », étape 6 : contrôle qualité et médias.
--
-- Migration additive : une colonne ajoutée à elearnings (la relecture critique de l'IA), un
-- espace de stockage privé pour les médias déposés (vidéo, audio) et les paquets volumineux, et
-- un déclencheur qui retire la validation du contrôle dès qu'un écran change (on ne peut pas
-- exporter un contenu que personne n'a contrôlé). Aucune donnée existante n'est modifiée.
-- Retour arrière : supabase/retours/20270101000001_elearning_qualite_retour.sql

-- Relecture critique par l'IA (appel séparé de celui qui a produit le contenu) :
-- { synthese, dehaene[], coherence, signature[], points_de_vue, tests, remarques[], modele, le, par }
alter table public.elearnings add column if not exists relecture jsonb;

-- Médias : chemin « <elearning_id>/<fichier> » ; paquets volumineux : « <elearning_id>/exports/<fichier> ».
-- Droits du module e-learning : lecture pour qui peut le lire, dépôt et retrait pour qui peut le modifier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('elearning-medias', 'elearning-medias', false, 52428800,
        array['video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'application/zip'])
on conflict (id) do nothing;

drop policy if exists elearning_medias_lecture on storage.objects;
create policy elearning_medias_lecture on storage.objects for select to authenticated
  using (bucket_id = 'elearning-medias' and public.peut_lire_elearning(((storage.foldername(name))[1])::uuid));
drop policy if exists elearning_medias_depot on storage.objects;
create policy elearning_medias_depot on storage.objects for insert to authenticated
  with check (bucket_id = 'elearning-medias' and public.peut_editer_elearning(((storage.foldername(name))[1])::uuid));
drop policy if exists elearning_medias_maj on storage.objects;
create policy elearning_medias_maj on storage.objects for update to authenticated
  using (bucket_id = 'elearning-medias' and public.peut_editer_elearning(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'elearning-medias' and public.peut_editer_elearning(((storage.foldername(name))[1])::uuid));
drop policy if exists elearning_medias_retrait on storage.objects;
create policy elearning_medias_retrait on storage.objects for delete to authenticated
  using (bucket_id = 'elearning-medias' and public.peut_editer_elearning(((storage.foldername(name))[1])::uuid));

-- Un écran ajouté, modifié ou supprimé : la validation du contrôle tombe (à refaire avant l'export).
-- Retirer cette validation est permis à toute personne qui modifie le module (formateur compris) ;
-- la donner reste réservé à l'équipe.
create or replace function public.controler_elearning() returns trigger
language plpgsql set search_path = '' as $$
declare
  -- Seul changement permis hors équipe : la validation du contrôle retirée (et le statut « validé » qui tombe)
  v_retrait boolean := new.validations = (old.validations - 'controle')
    and (new.statut is not distinct from old.statut or (old.statut = 'valide' and new.statut = 'brouillon'));
begin
  if auth.uid() is not null and not public.est_equipe() then
    if ((new.statut is distinct from old.statut or new.validations is distinct from old.validations) and not v_retrait)
       or new.titre is distinct from old.titre
       or new.objectifs is distinct from old.objectifs
       or new.source_deroule is distinct from old.source_deroule
       or new.programme_id is distinct from old.programme_id then
      raise exception 'Seuls l''administration et les concepteurs valident, publient ou changent la source d''un e-learning.';
    end if;
  end if;
  return new;
end $$;

create or replace function public.elearning_invalider_controle() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_id uuid := case when tg_op = 'DELETE' then old.elearning_id else new.elearning_id end;
begin
  update public.elearnings
     set validations = validations - 'controle',
         statut = case when statut = 'valide' then 'brouillon' else statut end
   where id = v_id and validations ? 'controle';
  return null;
end $$;

drop trigger if exists elearning_ecrans_invalide_controle on public.elearning_ecrans;
create trigger elearning_ecrans_invalide_controle after insert or update or delete on public.elearning_ecrans
  for each row execute function public.elearning_invalider_controle();

-- ===== 20270102000001_codes_esme.sql =====
-- Codification ESME des formations spécifiques (process d'enregistrement Inter / Intra) :
-- code de base + X + numéro d'ordre (« IA 100X2 »), numéro séquentiel par code de base, tous
-- clients confondus, jamais réutilisé. Les formations publiées ne sont jamais modifiées.

alter table public.programmes
  add column if not exists code_base text check (code_base ~ '^[A-Z]{2,6} [0-9]{3}$'),
  add column if not exists code_base_a_valider boolean not null default false,
  add column if not exists client text,
  add column if not exists code_client text,
  add column if not exists parcours_ordre text;

comment on column public.programmes.code_base is 'Code de base du code ESME (« IA 100 » pour IA 100X2)';
comment on column public.programmes.code_base_a_valider is 'Code de base proposé automatiquement (formation du catalogue la plus proche), à valider';
comment on column public.programmes.code_client is 'Code propre au client : jamais dans la colonne Code (réf.)';

-- Registre des codes attribués : un code reste pris même si la formation est abandonnée ou supprimée
create table if not exists public.codes_esme (
  code          text primary key check (code ~ '^[A-Z]{2,6} [0-9]{3}X[1-9][0-9]*$'),
  code_base     text not null check (code_base ~ '^[A-Z]{2,6} [0-9]{3}$'),
  numero        int not null check (numero >= 1),
  programme_id  uuid references public.programmes (id) on delete set null,
  source        text not null default 'forge' check (source in ('forge', 'tableau')),
  observation   text not null default '',
  attribue_par  uuid references public.profils (id) on delete set null default auth.uid(),
  attribue_le   timestamptz not null default now(),
  unique (code_base, numero),
  check (code = code_base || 'X' || numero)
);
create index if not exists codes_esme_programme on public.codes_esme (programme_id);

alter table public.codes_esme enable row level security;
-- Lecture : équipe et lecteurs ; écriture uniquement par les fonctions ci-dessous (équipe)
drop policy if exists codes_esme_lecture on public.codes_esme;
create policy codes_esme_lecture on public.codes_esme for select to authenticated using (public.lit_portefeuille());

do $$ begin
  execute 'create trigger codes_esme_audit after insert or update or delete on public.codes_esme
           for each row execute function public.journaliser_trigger()';
exception when duplicate_object then null; end $$;

-- Numéro d'un code ESME (« IA 100X12 » → 12), null si le texte n'en est pas un pour cette base
create or replace function public.numero_code_esme(p_ref text, p_code_base text) returns int
language sql immutable set search_path = '' as $$
  select case when p_ref like p_code_base || 'X%' and substr(p_ref, length(p_code_base) + 2) ~ '^[1-9][0-9]*$'
              then substr(p_ref, length(p_code_base) + 2)::int end
$$;

-- Réserve le prochain code libre d'une base : plus grand numéro connu (registre, formations,
-- catalogue) + 1. Verrou par base : deux attributions simultanées n'obtiennent jamais le même.
create or replace function public.reserver_code_esme(p_code_base text, p_programme uuid default null, p_observation text default '')
returns text
language plpgsql security definer set search_path = '' as $$
declare
  n int;
  v_code text;
begin
  if auth.uid() is not null and not public.est_equipe() then
    raise exception 'Seuls un administrateur ou un concepteur attribuent un code ESME' using errcode = '42501';
  end if;
  if p_code_base is null or p_code_base !~ '^[A-Z]{2,6} [0-9]{3}$' then
    raise exception 'Code de base invalide : « % » (format attendu : IA 100)', p_code_base using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('code_esme:' || p_code_base));
  select greatest(
    (select max(c.numero) from public.codes_esme c where c.code_base = p_code_base),
    (select max(public.numero_code_esme(p.ref, p_code_base)) from public.programmes p where p.ref like p_code_base || 'X%'),
    (select max(public.numero_code_esme(k.ref, p_code_base)) from public.catalogue_existant k where k.ref like p_code_base || 'X%')
  ) into n;
  n := coalesce(n, 0) + 1;
  v_code := p_code_base || 'X' || n;
  insert into public.codes_esme (code, code_base, numero, programme_id, observation)
  values (v_code, p_code_base, n, p_programme, coalesce(p_observation, ''));
  return v_code;
end $$;

-- Attribue un nouveau code ESME à une formation non publiée. L'ancien code ESME éventuel reste
-- pris dans le registre, avec la mention de son remplacement.
create or replace function public.attribuer_code_esme(p_programme uuid, p_code_base text, p_a_valider boolean default false)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_statut public.statut_programme;
  v_ancien text;
  v_code text;
begin
  if auth.uid() is not null and not public.est_equipe() then
    raise exception 'Seuls un administrateur ou un concepteur attribuent un code ESME' using errcode = '42501';
  end if;
  select statut, ref into v_statut, v_ancien from public.programmes where id = p_programme for update;
  if not found then
    raise exception 'Formation introuvable' using errcode = 'P0002';
  end if;
  if v_statut = 'publie' then
    raise exception 'Une formation publiée garde sa référence : son code ne change pas' using errcode = '42501';
  end if;
  v_code := public.reserver_code_esme(p_code_base, p_programme,
    case when v_ancien is not null then 'Remplace ' || v_ancien else '' end);
  update public.programmes
     set ref = v_code, code_base = p_code_base, code_base_a_valider = coalesce(p_a_valider, false)
   where id = p_programme;
  update public.codes_esme
     set observation = trim(both ' ' from observation || ' Abandonné : remplacé par ' || v_code || ' le ' || to_char(now(), 'DD/MM/YYYY') || '.'),
         programme_id = null
   where code = v_ancien;
  return v_code;
end $$;

-- Code ESME imposé (import d'une fiche déjà codée « IA 100X2 ») : enregistré dans le registre.
-- Un code noté depuis le Tableau de suivi sans formation est rattaché ; un code déjà utilisé est refusé.
create or replace function public.enregistrer_code_impose(p_programme uuid, p_code text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_base text := substring(p_code from '^([A-Z]{2,6} [0-9]{3})X');
  v_existant public.codes_esme;
begin
  if auth.uid() is not null and not public.est_equipe() then
    raise exception 'Seuls un administrateur ou un concepteur attribuent un code ESME' using errcode = '42501';
  end if;
  if v_base is null or public.numero_code_esme(p_code, v_base) is null then
    raise exception 'Code ESME invalide : « % »', p_code using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('code_esme:' || v_base));
  select * into v_existant from public.codes_esme where code = p_code;
  if found then
    if v_existant.programme_id is not null and v_existant.programme_id <> p_programme
       or v_existant.programme_id is null and v_existant.source <> 'tableau' then
      raise exception 'Le code % est déjà attribué', p_code using errcode = '23505';
    end if;
    update public.codes_esme set programme_id = p_programme where code = p_code;
  else
    insert into public.codes_esme (code, code_base, numero, programme_id)
    values (p_code, v_base, public.numero_code_esme(p_code, v_base), p_programme);
  end if;
  update public.programmes set code_base = v_base, code_base_a_valider = false where id = p_programme;
end $$;

-- Codes déjà attribués dans le Tableau de suivi des références (hors Forge) : notés comme pris,
-- pour que Forge ne les attribue jamais. Renvoie le nombre de codes ajoutés.
create or replace function public.noter_codes_tableau(p_codes text[], p_observation text default '')
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
  v_base text;
  n int := 0;
begin
  if auth.uid() is not null and not public.est_equipe() then
    raise exception 'Seuls un administrateur ou un concepteur notent des codes' using errcode = '42501';
  end if;
  foreach v_code in array p_codes loop
    v_base := substring(v_code from '^([A-Z]{2,6} [0-9]{3})X');
    if v_base is null or public.numero_code_esme(v_code, v_base) is null then
      raise exception 'Code ESME invalide : « % »', v_code using errcode = '22023';
    end if;
    insert into public.codes_esme (code, code_base, numero, source, observation)
    values (v_code, v_base, public.numero_code_esme(v_code, v_base), 'tableau', coalesce(p_observation, ''))
    on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Valide le code de base proposé automatiquement (sans changer le code)
create or replace function public.valider_code_base(p_programme uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.est_equipe() then
    raise exception 'Seuls un administrateur ou un concepteur valident un code de base' using errcode = '42501';
  end if;
  update public.programmes set code_base_a_valider = false where id = p_programme and statut <> 'publie';
end $$;

revoke all on function public.reserver_code_esme(text, uuid, text) from public, anon;
revoke all on function public.attribuer_code_esme(uuid, text, boolean) from public, anon;
revoke all on function public.enregistrer_code_impose(uuid, text) from public, anon;
revoke all on function public.noter_codes_tableau(text[], text) from public, anon;
revoke all on function public.valider_code_base(uuid) from public, anon;
grant execute on function public.reserver_code_esme(text, uuid, text) to authenticated, service_role;
grant execute on function public.attribuer_code_esme(uuid, text, boolean) to authenticated, service_role;
grant execute on function public.enregistrer_code_impose(uuid, text) to authenticated, service_role;
grant execute on function public.noter_codes_tableau(text[], text) to authenticated, service_role;
grant execute on function public.valider_code_base(uuid) to authenticated, service_role;

-- Les formations publiées ne changent ni de code, ni de code de base : garde-fou en base
create or replace function public.proteger_code_publie() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.statut = 'publie' and new.statut = 'publie'
     and (new.ref is distinct from old.ref or new.code_base is distinct from old.code_base) then
    raise exception 'Une formation publiée garde sa référence' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists programmes_code_publie on public.programmes;
create trigger programmes_code_publie before update on public.programmes
  for each row execute function public.proteger_code_publie();

-- ===== 20270103000001_elearning_simple.sql =====
-- E-learning, mode simple : un module peut partir d'un support de cours ou d'un déroulé de
-- départ (construit depuis la fiche). On élargit seulement la liste des origines acceptées ;
-- aucune donnée existante n'est modifiée.
alter table public.elearnings drop constraint if exists elearnings_source_origine_check;
alter table public.elearnings add constraint elearnings_source_origine_check
  check (source_origine in ('modifie', 'pipeline', 'depart'));

-- ===== 20270104000001_assistant_apprenants.sql =====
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

-- Migrations marquées comme appliquées : `npx supabase db push` n'appliquera que les suivantes.
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('20261214000001', 'socle'),
  ('20261214000002', 'referentiels'),
  ('20261214000003', 'idees_thematique'),
  ('20261215000001', 'versions_atomiques'),
  ('20261216000001', 'import_messages'),
  ('20261217000001', 'ideation'),
  ('20261218000001', 'veille'),
  ('20261219000001', 'mcp'),
  ('20261220000001', 'pipeline'),
  ('20261221000001', 'droits_api'),
  ('20261222000001', 'idees_objectif'),
  ('20261222000002', 'flux_veille'),
  ('20261222000003', 'newsletters'),
  ('20261223000001', 'newsletter_mensuelle'),
  ('20261224000001', 'rubriques_fiche'),
  ('20261225000001', 'livrables'),
  ('20261226000001', 'support_formateur'),
  ('20261227000001', 'deroule_modifie'),
  ('20261228000001', 'oauth_mcp'),
  ('20261229000001', 'notifications'),
  ('20261230000001', 'elearning'),
  ('20261231000001', 'elearning_storyboard'),
  ('20261231000002', 'elearning_production'),
  ('20270101000001', 'elearning_qualite'),
  ('20270102000001', 'codes_esme'),
  ('20270103000001', 'elearning_simple'),
  ('20270104000001', 'assistant_apprenants')
on conflict (version) do nothing;

commit;
