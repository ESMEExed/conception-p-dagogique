-- E-learning, étape production : forme jouable de chaque écran du storyboard (activité structurée
-- que le lecteur affiche). Migration additive.
-- Retour arrière : supabase/retours/20261231000002_elearning_production_retour.sql
alter table public.elearning_ecrans add column if not exists activite jsonb;
alter table public.elearning_ecrans add column if not exists activite_modifiee boolean not null default false;
