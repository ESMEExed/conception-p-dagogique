-- Étape 4 : compte rendu ligne par ligne des imports.
alter table public.import_lignes add column message text not null default '';
alter table public.import_lignes add column feuille text not null default '';
create index on public.import_lignes (import_id, numero);
