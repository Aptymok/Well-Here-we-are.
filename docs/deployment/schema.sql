-- Dedicated WELL HERE WE ARE database only. Do not run in SFI's database.
create table if not exists wha_archive (
  name text primary key check (name in ('sfi-store','command-store','daily-field')),
  body jsonb not null check(jsonb_typeof(body)='object'),
  revision bigint not null default 1 check(revision>0),
  updated_at timestamptz not null default now()
);
create table if not exists wha_asset (
  name text primary key,
  bytes bytea not null,
  created_at timestamptz not null default now()
);
create table if not exists wha_login_limit (
  name text primary key,
  window_number bigint not null,
  attempts integer not null
);
revoke all on wha_archive,wha_asset,wha_login_limit from public;
