-- Retour arrière de 20261231000002_elearning_production.sql : retire seulement les deux colonnes
-- ajoutées (les activités produites sont perdues ; le storyboard et les écrans restent).
alter table public.elearning_ecrans drop column if exists activite_modifiee;
alter table public.elearning_ecrans drop column if exists activite;
