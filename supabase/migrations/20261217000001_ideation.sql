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
