-- E-learning, étape storyboard : scénario d'ensemble (fil rouge, modules, plan d'évaluation).
-- Les écrans du storyboard sont des lignes de elearning_ecrans (déjà créée).
-- Migration additive. Retour arrière : supabase/retours/20261231000001_elearning_storyboard_retour.sql
alter table public.elearnings add column if not exists storyboard jsonb not null default '{}';
