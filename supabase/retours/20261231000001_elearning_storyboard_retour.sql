-- Retour arrière de la migration 20261231000001_elearning_storyboard.sql : retire le scénario
-- d'ensemble du storyboard. Les écrans (elearning_ecrans) restent ; aucune autre donnée n'est touchée.
alter table public.elearnings drop column if exists storyboard;
