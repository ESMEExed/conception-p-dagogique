-- Retour arrière de 20270104000001_assistant_apprenants.sql : retire l'assistant des apprenants.
-- Les liens déjà donnés cessent de fonctionner. Aucune autre table n'est touchée.
drop function if exists public.consommer_question_assistant(text);
drop table if exists public.assistants_apprenants;
