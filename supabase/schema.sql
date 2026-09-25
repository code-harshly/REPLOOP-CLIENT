-- REPLOOP Supabase schema (run in Supabase SQL editor)
-- Auth is handled by Supabase Auth (auth.users). This adds app tables.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  dob date,
  sex text check (sex in ('male','female')),
  height_cm numeric,
  weight_kg numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "Users manage own profile"
  on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

-- Generic sync ledger: one row per entity version, per user.
create table if not exists public.sync_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  entity text not null,
  entity_id text not null,
  data jsonb not null,
  server_seq bigserial,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, entity, entity_id)
);
alter table public.sync_records enable row level security;
create policy "Users sync own records"
  on public.sync_records for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists sync_records_user_seq
  on public.sync_records (user_id, server_seq);

create table if not exists public.processed_mutations (
  user_id uuid not null references auth.users(id) on delete cascade,
  mutation_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, mutation_id)
);
alter table public.processed_mutations enable row level security;
create policy "Users manage own mutation ledger"
  on public.processed_mutations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
