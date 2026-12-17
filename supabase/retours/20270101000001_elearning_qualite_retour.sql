-- Retour arrière de 20270101000001_elearning_qualite.sql : retire la colonne de relecture et les
-- droits de l'espace de stockage des médias (plus personne n'y accède depuis l'application).
-- Supabase interdit de supprimer un espace de stockage en SQL : l'espace « elearning-medias » et
-- ses fichiers restent, à vider puis supprimer depuis le tableau de bord Supabase si on le souhaite.
drop policy if exists elearning_medias_retrait on storage.objects;
drop policy if exists elearning_medias_maj on storage.objects;
drop policy if exists elearning_medias_depot on storage.objects;
drop policy if exists elearning_medias_lecture on storage.objects;
alter table public.elearnings drop column if exists relecture;

drop trigger if exists elearning_ecrans_invalide_controle on public.elearning_ecrans;
drop function if exists public.elearning_invalider_controle();
-- Contrôle d'origine (20261230000001_elearning.sql)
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
