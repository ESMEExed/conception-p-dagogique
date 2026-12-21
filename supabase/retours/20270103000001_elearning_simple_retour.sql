-- Retour arrière de 20270103000001_elearning_simple.sql : remet la liste d'origine des valeurs.
-- « not valid » : les modules déjà créés à partir d'un déroulé de départ restent tels quels
-- (aucune donnée supprimée) ; seules les nouvelles lignes sont contrôlées.
alter table public.elearnings drop constraint if exists elearnings_source_origine_check;
alter table public.elearnings add constraint elearnings_source_origine_check
  check (source_origine in ('modifie', 'pipeline')) not valid;
