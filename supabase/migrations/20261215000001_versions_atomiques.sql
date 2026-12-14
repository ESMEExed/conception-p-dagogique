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
