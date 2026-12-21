create table if not exists guest_sessions (
  id text primary key,
  token_hash text not null unique,
  stage text not null check (stage in ('production', 'preview')),
  expires_at timestamptz not null
);
