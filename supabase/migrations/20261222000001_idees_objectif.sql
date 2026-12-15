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
