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
