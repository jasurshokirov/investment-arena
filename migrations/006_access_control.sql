alter table users add column if not exists email text;
alter table users add column if not exists email_verified boolean not null default false;
alter table users add column if not exists image text;
alter table users add column if not exists google_sub text;
alter table users add column if not exists updated_at timestamptz not null default now();
alter table users add column if not exists last_login_at timestamptz;

create unique index if not exists users_google_sub_uidx
  on users (google_sub)
  where google_sub is not null;

create unique index if not exists users_email_lower_uidx
  on users (lower(email))
  where email is not null;

create table if not exists access_requests (
  id text primary key,
  user_id text not null unique references users(id),
  status text not null check (status in ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'REVOKED')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  rejection_reason text,
  notification_status text not null default 'pending' check (notification_status in ('pending', 'sent', 'failed', 'skipped')),
  notification_attempts integer not null default 0,
  notification_last_error text,
  notification_sent_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists access_requests_status_idx on access_requests (status, requested_at desc);

create table if not exists access_audit_log (
  id text primary key,
  actor_user_id text,
  target_user_id text not null,
  action text not null,
  previous_status text,
  new_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists access_audit_log_created_idx on access_audit_log (created_at desc);
create index if not exists access_audit_log_target_idx on access_audit_log (target_user_id, created_at desc);

create table if not exists access_rate_limits (
  bucket_key text primary key,
  window_started_at timestamptz not null,
  hit_count integer not null
);
