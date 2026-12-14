-- Rattache chaque idée à une thématique du catalogue, pour la cartographie par domaine.
alter table public.idees add column thematique text references public.thematiques (code);
create index on public.idees (thematique);
