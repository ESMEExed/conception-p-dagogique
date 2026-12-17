-- Connexion de Claude (claude.ai, Claude Desktop) au serveur MCP par OAuth 2.1 :
-- enregistrement dynamique des clients, codes d'autorisation à usage unique (PKCE S256).
-- Le jeton d'accès remis est un jeton personnel ordinaire (table api_tokens), visible et
-- révocable dans « Accès Claude (MCP) ». Tables lues et écrites par le serveur seulement
-- (clé service) : RLS activée, aucune politique.
create table if not exists public.oauth_clients (
  client_id     text primary key,
  nom           text not null default '',
  redirect_uris text[] not null check (cardinality(redirect_uris) between 1 and 10),
  created_at    timestamptz not null default now()
);
alter table public.oauth_clients enable row level security;

create table if not exists public.oauth_codes (
  hash            text primary key,          -- sha-256 du code, jamais le code en clair
  client_id       text not null references public.oauth_clients (client_id) on delete cascade,
  profil_id       uuid not null references public.profils (id) on delete cascade,
  redirect_uri    text not null,
  code_challenge  text not null,
  expire_le       timestamptz not null,
  utilise         boolean not null default false,
  created_at      timestamptz not null default now()
);
alter table public.oauth_codes enable row level security;
create index if not exists oauth_codes_expire on public.oauth_codes (expire_le);
