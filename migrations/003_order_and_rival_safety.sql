create table if not exists order_idempotency (
  portfolio_id text not null,
  session_id text not null,
  fingerprint text not null,
  bucket bigint not null,
  order_id text,
  created_at timestamptz not null default now(),
  primary key (portfolio_id, session_id, fingerprint, bucket)
);

create unique index if not exists ai_decisions_portfolio_session_uidx
  on ai_decisions (portfolio_id, session_id);

create table if not exists legacy_rival_migrations (
  game_id text primary key,
  migrated_at timestamptz not null default now(),
  note text not null
);

create table if not exists rival_turn_claims (
  portfolio_id text not null,
  session_id text not null,
  created_at timestamptz not null default now(),
  primary key (portfolio_id, session_id)
);
