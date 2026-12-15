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
