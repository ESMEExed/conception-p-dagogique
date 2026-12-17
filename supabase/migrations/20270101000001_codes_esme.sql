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
