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
