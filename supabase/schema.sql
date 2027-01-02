-- =============================================================================
-- Quản lý tài chính — Hardened Multi-Layer Supabase Schema (v2.2)
-- Run this entire script ONCE inside Supabase Dashboard -> SQL Editor -> New query
-- Safe to re-run (idempotent). Compatible with clean/wiped AND legacy tables.
-- =============================================================================

-- 0. Extensions
create extension if not exists pgcrypto;

-- 1. User Profiles & Role-Based Access Control (RBAC)
--    The FIRST registered user automatically receives role = 'admin'.
--    Subsequent users receive role = 'user' and cannot self-escalate.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  primary_currency text not null default 'VND',
  role text not null default 'user' check (role in ('user', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Upgrade-safe column checks for pre-existing tables
alter table public.profiles add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.profiles add column if not exists email text not null default '';
alter table public.profiles add column if not exists full_name text not null default '';
alter table public.profiles add column if not exists primary_currency text not null default 'VND';
alter table public.profiles add column if not exists role text not null default 'user';
alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
alter table public.profiles add column if not exists phone text not null default '';
alter table public.profiles add column if not exists avatar_url text not null default '';
alter table public.profiles add column if not exists preferred_language text not null default 'vi';
alter table public.profiles add column if not exists timezone text not null default 'Asia/Ho_Chi_Minh';
alter table public.profiles add column if not exists terms_accepted_at timestamptz;
alter table public.profiles add column if not exists terms_version text not null default '2026-12';

-- Server-side constraints guarding avatar URL scheme & language values
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chk_profiles_language') then
    alter table public.profiles
      add constraint chk_profiles_language check (preferred_language in ('vi', 'en'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_profiles_avatar_safe') then
    alter table public.profiles
      add constraint chk_profiles_avatar_safe check (
        avatar_url = ''
        or avatar_url ~* '^https://'
        or avatar_url ~* '^data:image/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$'
      );
  end if;
exception
  when others then
    raise notice 'Skipped optional profile check constraint: %', sqlerrm;
end $$;

create index if not exists idx_profiles_email on public.profiles (email);
create index if not exists idx_profiles_phone on public.profiles (phone) where phone <> '';
create index if not exists idx_profiles_role on public.profiles (role);

-- Helper: check if current authenticated user is an active admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.role = 'admin'
      and p.is_active = true
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Auto-create profile when a new auth user signs up (first user becomes admin)
-- Validates and sanitizes display name, phone, avatar URL, language, timezone, and terms metadata on the server.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_has_admin boolean;
  v_role text;
  v_name text;
  v_phone text;
  v_avatar text;
  v_lang text;
  v_tz text;
  v_terms_at timestamptz;
  v_terms_ver text;
begin
  select exists (select 1 from public.profiles where role = 'admin') into v_has_admin;
  v_role := case when v_has_admin then 'user' else 'admin' end;
  v_name := coalesce(
    nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
    split_part(coalesce(new.email, 'user'), '@', 1)
  );
  v_phone := left(regexp_replace(coalesce(new.phone, new.raw_user_meta_data->>'phone', ''), '[^0-9+]', '', 'g'), 20);
  v_avatar := coalesce(trim(coalesce(new.raw_user_meta_data->>'avatar_url', '')), '');
  if not (
    v_avatar = ''
    or v_avatar ~* '^https://'
    or v_avatar ~* '^data:image/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$'
  ) then
    v_avatar := '';
  end if;
  v_lang := case when lower(coalesce(new.raw_user_meta_data->>'preferred_language', 'vi')) = 'en' then 'en' else 'vi' end;
  v_tz := case
    when coalesce(new.raw_user_meta_data->>'timezone', '') in (
      'Asia/Ho_Chi_Minh','Asia/Singapore','Asia/Tokyo','Asia/Bangkok','Europe/London','America/New_York','America/Los_Angeles','UTC'
    ) then new.raw_user_meta_data->>'timezone'
    else 'Asia/Ho_Chi_Minh'
  end;
  v_terms_ver := left(coalesce(nullif(trim(coalesce(new.raw_user_meta_data->>'terms_version', '')), ''), '2026-12'), 20);
  begin
    v_terms_at := nullif(new.raw_user_meta_data->>'terms_accepted_at', '')::timestamptz;
  exception when others then
    v_terms_at := now();
  end;

  insert into public.profiles (
    user_id, email, full_name, phone, avatar_url, preferred_language, timezone,
    terms_accepted_at, terms_version, role, is_active
  )
  values (
    new.id,
    coalesce(lower(trim(new.email)), ''),
    left(v_name, 80),
    v_phone,
    v_avatar,
    v_lang,
    v_tz,
    coalesce(v_terms_at, now()),
    v_terms_ver,
    v_role,
    true
  )
  on conflict (user_id) do update
    set email = excluded.email,
        phone = case when excluded.phone <> '' then excluded.phone else public.profiles.phone end,
        updated_at = now();
  return new;
exception
  when others then
    -- Never block auth signup if a pre-existing legacy table needs repair
    raise warning 'handle_new_user skipped for %: %', new.id, sqlerrm;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

-- Ensure user_id is unique even on migrated legacy public.profiles tables
do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'profiles'
      and c.contype in ('p', 'u')
      and (
        select array_agg(a.attname::text order by a.attname::text)
        from unnest(c.conkey) as k
        join pg_attribute a on a.attrelid = t.oid and a.attnum = k
      ) = array['user_id']
  ) then
    execute 'create unique index if not exists idx_profiles_user_id_uidx on public.profiles (user_id)';
  end if;
exception
  when others then
    raise notice 'Skipped idx_profiles_user_id_uidx creation: %', sqlerrm;
end $$;

-- Backfill profiles for any existing auth.users (if DB schema was re-created)
do $$
begin
  insert into public.profiles (user_id, email, full_name, role, is_active)
  select
    u.id,
    coalesce(lower(trim(u.email)), ''),
    coalesce(
      nullif(trim(coalesce(u.raw_user_meta_data->>'full_name', '')), ''),
      split_part(coalesce(u.email, 'user'), '@', 1)
    ),
    case
      when not exists (select 1 from public.profiles where role = 'admin')
        and row_number() over (order by u.created_at asc) = 1
      then 'admin'
      else 'user'
    end,
    true
  from auth.users u
  on conflict (user_id) do nothing;
exception
  when others then
    raise notice 'Skipped profiles backfill (check legacy columns): %', sqlerrm;
end $$;

-- Prevent non-admins from escalating their own role or active flag
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    new.role := old.role;
    new.is_active := old.is_active;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
before update on public.profiles
for each row
execute function public.protect_profile_privileges();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

revoke all on public.profiles from anon, public;
grant select, insert, update on public.profiles to authenticated;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own_or_admin" on public.profiles;

create policy "profiles_select_own_or_admin"
on public.profiles
for select
to authenticated
using ((select auth.uid()) = user_id or public.is_admin());

create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check ((select auth.uid()) = user_id and role = 'user');

create policy "profiles_update_own_or_admin"
on public.profiles
for update
to authenticated
using ((select auth.uid()) = user_id or public.is_admin())
with check ((select auth.uid()) = user_id or public.is_admin());

-- 2. Main per-user workspace store (JSONB snapshot with optimistic version counter)
create table if not exists public.user_ledgers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  state jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint user_ledgers_state_is_object check (jsonb_typeof(state) = 'object'),
  constraint user_ledgers_state_size_limit check (pg_column_size(state) <= 5242880)
);

alter table public.user_ledgers add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.user_ledgers add column if not exists full_name text not null default '';
alter table public.user_ledgers add column if not exists email text not null default '';
alter table public.user_ledgers add column if not exists state jsonb not null default '{}'::jsonb;
alter table public.user_ledgers add column if not exists version integer not null default 1;
alter table public.user_ledgers add column if not exists updated_at timestamptz not null default now();

-- Ensure user_id supports upsert even on migrated legacy public.user_ledgers tables
do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'user_ledgers'
      and c.contype in ('p', 'u')
      and (
        select array_agg(a.attname::text order by a.attname::text)
        from unnest(c.conkey) as k
        join pg_attribute a on a.attrelid = t.oid and a.attnum = k
      ) = array['user_id']
  ) then
    execute 'create unique index if not exists idx_user_ledgers_user_id_uidx on public.user_ledgers (user_id)';
  end if;
exception
  when others then
    raise notice 'Skipped idx_user_ledgers_user_id_uidx creation: %', sqlerrm;
end $$;

create or replace function public.touch_user_ledger_metadata()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    new.version := coalesce(old.version, 0) + 1;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_touch_user_ledger_metadata on public.user_ledgers;
create trigger trg_touch_user_ledger_metadata
before insert or update on public.user_ledgers
for each row
execute function public.touch_user_ledger_metadata();

alter table public.user_ledgers enable row level security;
alter table public.user_ledgers force row level security;

revoke all on public.user_ledgers from anon, public;
grant select, insert, update, delete on public.user_ledgers to authenticated;

drop policy if exists "Users can manage own ledger" on public.user_ledgers;
drop policy if exists "user_ledgers_select_own" on public.user_ledgers;
drop policy if exists "user_ledgers_select_own_or_admin" on public.user_ledgers;
drop policy if exists "user_ledgers_insert_own" on public.user_ledgers;
drop policy if exists "user_ledgers_update_own" on public.user_ledgers;
drop policy if exists "user_ledgers_delete_own" on public.user_ledgers;

create policy "user_ledgers_select_own_or_admin"
on public.user_ledgers
for select
to authenticated
using ((select auth.uid()) = user_id or public.is_admin());

create policy "user_ledgers_insert_own"
on public.user_ledgers
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "user_ledgers_update_own"
on public.user_ledgers
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "user_ledgers_delete_own"
on public.user_ledgers
for delete
to authenticated
using ((select auth.uid()) = user_id);

-- 3. Normalized relational transactions mirror table
--    Directly visible and editable in Supabase Table Editor.
--    Rows inserted here automatically sync into the app via Realtime & "Đồng bộ ngay".
create table if not exists public.transactions (
  id text not null default ('tx-' || gen_random_uuid()::text),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id text not null default 'default',
  tx_date date not null default current_date,
  type text not null default 'EXPENSE' check (type in ('INCOME', 'EXPENSE', 'TRANSFER')),
  amount numeric(18, 2) not null default 0 check (amount >= 0),
  currency text not null default 'VND',
  category text not null default 'Khác',
  description text not null default '' check (char_length(description) <= 400),
  counterparty text not null default '' check (char_length(counterparty) <= 160),
  status text not null default 'POSTED' check (status in ('DRAFT', 'POSTED', 'VOID')),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Upgrade-safe column checks for pre-existing public.transactions tables
alter table public.transactions add column if not exists id text not null default ('tx-' || gen_random_uuid()::text);
alter table public.transactions add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.transactions add column if not exists workspace_id text not null default 'default';
alter table public.transactions add column if not exists tx_date date not null default current_date;
alter table public.transactions add column if not exists type text not null default 'EXPENSE';
alter table public.transactions add column if not exists amount numeric(18, 2) not null default 0;
alter table public.transactions add column if not exists currency text not null default 'VND';
alter table public.transactions add column if not exists category text not null default 'Khác';
alter table public.transactions add column if not exists description text not null default '';
alter table public.transactions add column if not exists counterparty text not null default '';
alter table public.transactions add column if not exists status text not null default 'POSTED';
alter table public.transactions add column if not exists updated_at timestamptz not null default now();

-- If an older schema used a "date" column instead of "tx_date", copy values safely
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'transactions'
      and column_name = 'date'
  ) then
    execute $sql$
      update public.transactions
      set tx_date = coalesce(nullif(date::text, '')::date, current_date)
      where date is not null
    $sql$;
  end if;
exception
  when others then
    raise notice 'Skipped legacy date -> tx_date copy: %', sqlerrm;
end $$;

-- Warn clearly if a legacy public.transactions.id column uses uuid instead of text
do $$
declare
  v_id_type text;
begin
  select data_type into v_id_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'transactions'
    and column_name = 'id';
  if v_id_type is not null and v_id_type <> 'text' then
    raise notice 'WARNING: public.transactions.id is type "%" (app expects "text"). If sync fails with invalid uuid syntax, drop/rename the old empty table and re-run this script.', v_id_type;
  end if;
end $$;

-- Repair legacy pre-existing columns (date, note, wallet, etc.) that may still block inserts with NOT NULL
do $$
declare
  legacy_col text;
  chk record;
begin
  foreach legacy_col in array array['date', 'note', 'wallet', 'account', 'memo', 'title'] loop
    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'transactions'
        and column_name = legacy_col
        and is_nullable = 'NO'
    ) then
      execute format('alter table public.transactions alter column %I drop not null', legacy_col);
      raise notice 'Relaxed NOT NULL on legacy column public.transactions.%', legacy_col;
    end if;
  end loop;

  -- If a legacy table enforced lowercase type ('income'/'expense'), replace that CHECK safely
  for chk in
    select c.conname, pg_get_constraintdef(c.oid) as condef
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'transactions'
      and c.contype = 'c'
      and lower(pg_get_constraintdef(c.oid)) like '%type%'
      and lower(pg_get_constraintdef(c.oid)) like '%income%'
      and pg_get_constraintdef(c.oid) not like '%INCOME%'
  loop
    execute format('alter table public.transactions drop constraint if exists %I', chk.conname);
    raise notice 'Dropped legacy lowercase type check constraint: %', chk.conname;
  end loop;

  update public.transactions
  set type = upper(type)
  where type in ('income', 'expense', 'transfer');
exception
  when others then
    raise notice 'Skipped legacy transactions repair: %', sqlerrm;
end $$;

-- Ensure (user_id, id) supports upsert even on migrated legacy tables
do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'transactions'
      and c.contype in ('p', 'u')
      and (
        select array_agg(a.attname::text order by a.attname::text)
        from unnest(c.conkey) as k
        join pg_attribute a on a.attrelid = t.oid and a.attnum = k
      ) = array['id', 'user_id']
  ) then
    execute 'create unique index if not exists idx_transactions_user_id_pair on public.transactions (user_id, id)';
  end if;
exception
  when others then
    raise notice 'Skipped idx_transactions_user_id_pair creation: %', sqlerrm;
end $$;

create index if not exists idx_transactions_user_date
on public.transactions (user_id, tx_date desc);

alter table public.transactions enable row level security;
alter table public.transactions force row level security;

revoke all on public.transactions from anon, public;
grant select, insert, update, delete on public.transactions to authenticated;

drop policy if exists "transactions_select_own_or_admin" on public.transactions;
drop policy if exists "transactions_insert_own" on public.transactions;
drop policy if exists "transactions_update_own" on public.transactions;
drop policy if exists "transactions_delete_own" on public.transactions;

create policy "transactions_select_own_or_admin"
on public.transactions
for select
to authenticated
using ((select auth.uid()) = user_id or public.is_admin());

create policy "transactions_insert_own"
on public.transactions
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "transactions_update_own"
on public.transactions
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "transactions_delete_own"
on public.transactions
for delete
to authenticated
using ((select auth.uid()) = user_id);

-- 4. One-time hashed backup recovery codes (stores ONLY PBKDF2 hashes)
create table if not exists public.user_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.user_recovery_codes add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.user_recovery_codes add column if not exists code_hash text not null default '';
alter table public.user_recovery_codes add column if not exists used_at timestamptz;
alter table public.user_recovery_codes add column if not exists created_at timestamptz not null default now();

create index if not exists idx_recovery_codes_user
on public.user_recovery_codes (user_id);

alter table public.user_recovery_codes enable row level security;
alter table public.user_recovery_codes force row level security;

revoke all on public.user_recovery_codes from anon, public;
grant select, insert, update, delete on public.user_recovery_codes to authenticated;

drop policy if exists "recovery_codes_select_own" on public.user_recovery_codes;
drop policy if exists "recovery_codes_insert_own" on public.user_recovery_codes;
drop policy if exists "recovery_codes_update_own" on public.user_recovery_codes;
drop policy if exists "recovery_codes_delete_own" on public.user_recovery_codes;

create policy "recovery_codes_select_own"
on public.user_recovery_codes
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "recovery_codes_insert_own"
on public.user_recovery_codes
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "recovery_codes_update_own"
on public.user_recovery_codes
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "recovery_codes_delete_own"
on public.user_recovery_codes
for delete
to authenticated
using ((select auth.uid()) = user_id);

-- 5. Immutable Security Audit Log (append-only; users cannot edit or delete)
create table if not exists public.security_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (char_length(action) between 1 and 80),
  details text not null default '' check (char_length(details) <= 500),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);

alter table public.security_audit_logs add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.security_audit_logs add column if not exists action text not null default '';
alter table public.security_audit_logs add column if not exists details text not null default '';
alter table public.security_audit_logs add column if not exists user_agent text not null default '';
alter table public.security_audit_logs add column if not exists created_at timestamptz not null default now();

create index if not exists idx_security_audit_logs_user_created
on public.security_audit_logs (user_id, created_at desc);

alter table public.security_audit_logs enable row level security;
alter table public.security_audit_logs force row level security;

revoke all on public.security_audit_logs from anon, public;
revoke update, delete on public.security_audit_logs from authenticated;
grant select, insert on public.security_audit_logs to authenticated;

drop policy if exists "security_audit_select_own" on public.security_audit_logs;
drop policy if exists "security_audit_select_own_or_admin" on public.security_audit_logs;
drop policy if exists "security_audit_insert_own" on public.security_audit_logs;

create policy "security_audit_select_own_or_admin"
on public.security_audit_logs
for select
to authenticated
using ((select auth.uid()) = user_id or public.is_admin());

create policy "security_audit_insert_own"
on public.security_audit_logs
for insert
to authenticated
with check ((select auth.uid()) = user_id);

-- 6. Admin Announcements (broadcast to all authenticated users)
create table if not exists public.admin_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 140),
  message text not null check (char_length(message) between 1 and 600),
  tone text not null default 'info' check (tone in ('info', 'success', 'warning')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.admin_announcements add column if not exists title text not null default '';
alter table public.admin_announcements add column if not exists message text not null default '';
alter table public.admin_announcements add column if not exists tone text not null default 'info';
alter table public.admin_announcements add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.admin_announcements add column if not exists created_at timestamptz not null default now();

create index if not exists idx_admin_announcements_created
on public.admin_announcements (created_at desc);

alter table public.admin_announcements enable row level security;
alter table public.admin_announcements force row level security;

revoke all on public.admin_announcements from anon, public;
grant select, insert, delete on public.admin_announcements to authenticated;

drop policy if exists "announcements_select_authenticated" on public.admin_announcements;
drop policy if exists "announcements_insert_admin" on public.admin_announcements;
drop policy if exists "announcements_delete_admin" on public.admin_announcements;

create policy "announcements_select_authenticated"
on public.admin_announcements
for select
to authenticated
using (true);

create policy "announcements_insert_admin"
on public.admin_announcements
for insert
to authenticated
with check (public.is_admin());

create policy "announcements_delete_admin"
on public.admin_announcements
for delete
to authenticated
using (public.is_admin());

-- 7. Enable Supabase Realtime publication safely (idempotent)
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['user_ledgers', 'transactions', 'admin_announcements'] loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end $$;

-- =============================================================================
-- Done! Verify 6 tables exist with:
--   select table_name from information_schema.tables where table_schema = 'public';
-- TIP: Promote any specific email to Admin manually in SQL Editor:
--   update public.profiles set role = 'admin' where email = 'you@gmail.com';
-- =============================================================================
do $$ begin raise notice 'Quan ly tai chinh schema v2.2 applied successfully.'; end $$;
