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
