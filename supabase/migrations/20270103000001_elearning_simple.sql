-- E-learning, mode simple : un module peut partir d'un support de cours ou d'un déroulé de
-- départ (construit depuis la fiche). On élargit seulement la liste des origines acceptées ;
-- aucune donnée existante n'est modifiée.
alter table public.elearnings drop constraint if exists elearnings_source_origine_check;
alter table public.elearnings add constraint elearnings_source_origine_check
  check (source_origine in ('modifie', 'pipeline', 'depart'));
