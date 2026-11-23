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
drop policy if exists "Users manage own profile" on public.profiles;
create policy "Users manage own profile"
  on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

alter table public.profiles
  add column if not exists leaderboard_cohort text
    check (leaderboard_cohort in ('gym', 'home')),
  add column if not exists leaderboard_gym_id uuid,
  add column if not exists leaderboard_opt_in boolean not null default false,
  add column if not exists avatar_url text;

create table if not exists public.leaderboard_gyms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  city text not null check (char_length(city) between 2 and 100),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index if not exists leaderboard_gyms_normalized_name_city
  on public.leaderboard_gyms (lower(name), lower(city));
alter table public.leaderboard_gyms enable row level security;

alter table public.profiles
  drop constraint if exists profiles_leaderboard_gym_id_fkey;
alter table public.profiles
  add constraint profiles_leaderboard_gym_id_fkey
    foreign key (leaderboard_gym_id) references public.leaderboard_gyms(id)
    on delete set null;

create or replace function public.search_leaderboard_gyms(search_query text)
returns table (id uuid, name text, city text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if char_length(trim(coalesce(search_query, ''))) < 2 then
    return;
  end if;

  return query
    select g.id, g.name, g.city
    from public.leaderboard_gyms g
    where g.name ilike '%' || trim(search_query) || '%'
       or g.city ilike '%' || trim(search_query) || '%'
    order by g.name, g.city
    limit 20;
end;
$$;

create or replace function public.create_leaderboard_gym(gym_name text, gym_city text)
returns table (id uuid, name text, city text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  normalized_name text := trim(coalesce(gym_name, ''));
  normalized_city text := trim(coalesce(gym_city, ''));
  gym_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if char_length(normalized_name) not between 2 and 100
     or char_length(normalized_city) not between 2 and 100 then
    raise exception 'Gym name and city must be between 2 and 100 characters';
  end if;

  insert into public.leaderboard_gyms (name, city, created_by)
  values (normalized_name, normalized_city, auth.uid())
  on conflict (lower(name), lower(city)) do nothing
  returning leaderboard_gyms.id into gym_id;

  if gym_id is null then
    select g.id into gym_id
    from public.leaderboard_gyms g
    where lower(g.name) = lower(normalized_name)
      and lower(g.city) = lower(normalized_city);
  end if;

  return query
    select g.id, g.name, g.city
    from public.leaderboard_gyms g
    where g.id = gym_id;
end;
$$;

create or replace function public.get_leaderboard_settings()
returns table (cohort text, gym_id uuid, gym_name text, gym_city text, opt_in boolean)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  return query
    select p.leaderboard_cohort,
           p.leaderboard_gym_id,
           g.name,
           g.city,
           p.leaderboard_opt_in
    from public.profiles p
    left join public.leaderboard_gyms g on g.id = p.leaderboard_gym_id
    where p.id = caller_id;
end;
$$;

drop function if exists public.get_workout_leaderboard(text, text);
create function public.get_workout_leaderboard(requested_scope text, requested_period text)
returns table (rank bigint, display_name text, avatar_url text, workouts bigint, is_current_user boolean)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  caller_gym_id uuid;
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;
  if requested_scope not in ('global', 'gym', 'home') then
    raise exception 'Invalid leaderboard scope';
  end if;
  if requested_period not in ('weekly', 'monthly', 'world') then
    raise exception 'Invalid leaderboard period';
  end if;

  select p.leaderboard_gym_id
    into caller_gym_id
  from public.profiles p
  where p.id = caller_id;

  return query
    with participants as (
      select p.id,
             coalesce(nullif(trim(p.name), ''), 'Athlete') as display_name,
             p.avatar_url
      from public.profiles p
      where p.leaderboard_opt_in
        and (
          requested_scope = 'global'
          or (requested_scope = 'gym' and p.leaderboard_gym_id = caller_gym_id)
          or (requested_scope = 'home' and p.leaderboard_gym_id is null)
        )
    ), period_counts as (
      select s.user_id, count(*)::bigint as workouts
      from public.sync_records s
      where s.entity = 'session'
        and s.deleted_at is null
        and s.data->>'deletedAt' is null
        and s.data->>'status' = 'completed'
        and (
          requested_period = 'world'
          or (
            requested_period = 'monthly'
            and coalesce((s.data->>'endedAt')::timestamptz, (s.data->>'startedAt')::timestamptz)
              >= date_trunc('month', now() at time zone 'UTC')
          )
          or (
            requested_period = 'weekly'
            and coalesce((s.data->>'endedAt')::timestamptz, (s.data->>'startedAt')::timestamptz)
              >= date_trunc('week', now() at time zone 'UTC')
          )
        )
      group by s.user_id
    ), ranked as (
      select p.id,
             p.display_name,
             p.avatar_url,
             coalesce(w.workouts, 0)::bigint as workouts,
             row_number() over (
               order by coalesce(w.workouts, 0) desc, lower(p.display_name), p.id
             ) as rank
      from participants p
      left join period_counts w on w.user_id = p.id
    )
    select r.rank, r.display_name, r.avatar_url, r.workouts, r.id = caller_id
    from ranked r
    order by r.rank, r.display_name;
end;
$$;
revoke all on function public.get_workout_leaderboard(text, text) from public, anon;
grant execute on function public.get_workout_leaderboard(text, text) to authenticated;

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
drop policy if exists "Users sync own records" on public.sync_records;
create policy "Users sync own records"
  on public.sync_records for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists sync_records_user_seq
  on public.sync_records (user_id, server_seq);
drop index if exists public.sync_records_completed_session_completion_at;
create index if not exists sync_records_completed_sessions_user
  on public.sync_records (user_id)
  where entity = 'session'
    and deleted_at is null
    and data->>'deletedAt' is null
    and data->>'status' = 'completed'
    and coalesce(data->>'endedAt', data->>'startedAt') is not null;

create table if not exists public.processed_mutations (
  user_id uuid not null references auth.users(id) on delete cascade,
  mutation_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, mutation_id)
);
alter table public.processed_mutations enable row level security;
drop policy if exists "Users manage own mutation ledger" on public.processed_mutations;
create policy "Users manage own mutation ledger"
  on public.processed_mutations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
