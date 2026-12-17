-- Retour arrière de la migration 20261230000001_elearning.sql.
-- Supprime uniquement ce que cette migration a ajouté : les tables e-learning (et leur
-- contenu), leurs fonctions et le réglage « elearning ». Aucune autre donnée n'est touchée.
-- À lancer à la main (SQL editor de Supabase) si l'on veut retirer le module.

drop table if exists public.elearning_apercus;
drop table if exists public.elearning_commentaires;
drop table if exists public.elearning_propositions;
drop table if exists public.elearning_versions;
drop table if exists public.elearning_ecrans;
drop table if exists public.elearning_transpositions;
drop table if exists public.elearnings;

drop function if exists public.notifier_elearning();
drop function if exists public.controler_elearning();
drop function if exists public.peut_editer_elearning(uuid);
drop function if exists public.peut_lire_elearning(uuid);

delete from public.reglages where cle = 'elearning';

-- Les notifications déjà envoyées restent (lien vers une page qui n'existera plus) :
delete from public.notifications where lien like '/elearning/%';
