-- Return opted-in participants' selected public profile photos with the
-- weekly leaderboard. Apply after schema.sql and profile_pictures.sql.

alter table public.profiles
  add column if not exists avatar_url text;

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
