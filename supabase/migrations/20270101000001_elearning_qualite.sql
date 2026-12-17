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
