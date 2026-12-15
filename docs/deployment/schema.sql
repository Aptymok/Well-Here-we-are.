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

-- Supabase Data API roles must not access the private archive.
alter table wha_archive enable row level security;
alter table wha_asset enable row level security;
alter table wha_login_limit enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on wha_archive,wha_asset,wha_login_limit from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on wha_archive,wha_asset,wha_login_limit from authenticated;
  end if;
end $$;
