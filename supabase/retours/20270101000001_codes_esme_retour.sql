-- Retour arrière de 20270101000001_codes_esme.sql : retire uniquement ce que la migration a créé.
-- Les codes ESME déjà portés par les formations (colonne ref) restent tels quels ; le registre
-- des codes, les colonnes client / code client / parcours et le code de base sont perdus.
drop trigger if exists programmes_code_publie on public.programmes;
drop function if exists public.proteger_code_publie();
drop function if exists public.valider_code_base(uuid);
drop function if exists public.noter_codes_tableau(text[], text);
drop function if exists public.enregistrer_code_impose(uuid, text);
drop function if exists public.attribuer_code_esme(uuid, text, boolean);
drop function if exists public.reserver_code_esme(text, uuid, text);
drop function if exists public.numero_code_esme(text, text);
drop table if exists public.codes_esme;
alter table public.programmes
  drop column if exists parcours_ordre,
  drop column if exists code_client,
  drop column if exists client,
  drop column if exists code_base_a_valider,
  drop column if exists code_base;
