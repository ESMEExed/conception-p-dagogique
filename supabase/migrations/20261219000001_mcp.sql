-- Étape 7 : serveur MCP. Jetons personnels (seul le hash est stocké), gérés par leur
-- propriétaire ; l'admin peut voir et révoquer tous les jetons (départ d'un collaborateur).

alter table public.api_tokens
  add column prefixe    text not null default '',   -- début du jeton, pour le reconnaître dans la liste
  add column expire_le  timestamptz;                -- null : sans expiration

create index on public.api_tokens (profil_id);

create policy tokens_admin_select on public.api_tokens for select to authenticated
  using (public.est_admin());
create policy tokens_admin_update on public.api_tokens for update to authenticated
  using (public.est_admin()) with check (public.est_admin());

-- Un jeton révoqué ne peut pas être réactivé
create or replace function public.jeton_revocation_definitive() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.revoque and not new.revoque then
    raise exception 'Un jeton révoqué ne peut pas être réactivé : créez-en un nouveau.';
  end if;
  if new.hash is distinct from old.hash or new.profil_id is distinct from old.profil_id then
    raise exception 'Le jeton et son propriétaire ne sont pas modifiables.';
  end if;
  return new;
end $$;
create trigger api_tokens_revocation before update on public.api_tokens
  for each row execute function public.jeton_revocation_definitive();
