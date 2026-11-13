-- Return opted-in participants' selected public profile photos with the
-- weekly leaderboard. Apply after schema.sql and profile_pictures.sql.

alter table public.profiles
  add column if not exists avatar_url text;

drop function if exists public.get_weekly_workout_leaderboard(text);
create function public.get_weekly_workout_leaderboard(requested_cohort text)
returns table (rank bigint, display_name text, avatar_url text, workouts bigint, is_current_user boolean)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  caller_gym_id uuid;
  caller_opted_in boolean;
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;
  if requested_cohort not in ('gym', 'home') then
    raise exception 'Invalid leaderboard cohort';
  end if;

  select p.leaderboard_gym_id, p.leaderboard_opt_in
    into caller_gym_id, caller_opted_in
  from public.profiles p
  where p.id = caller_id;

  if not coalesce(caller_opted_in, false) then
    raise exception 'LEADERBOARD_OPT_IN_REQUIRED';
  end if;
  if requested_cohort = 'gym' and caller_gym_id is null then
    raise exception 'GYM_NOT_SELECTED';
  end if;

  return query
    with participants as (
      select p.id,
             coalesce(nullif(trim(p.name), ''), 'Athlete') as display_name,
             p.avatar_url
      from public.profiles p
      where p.leaderboard_opt_in
        and case
          when requested_cohort = 'home' then p.leaderboard_cohort = 'home'
          else p.leaderboard_cohort = 'gym' and p.leaderboard_gym_id = caller_gym_id
        end
    ), weekly_counts as (
      select s.user_id, count(*)::bigint as workouts
      from public.sync_records s
      where s.entity = 'session'
        and s.deleted_at is null
        and s.data->>'deletedAt' is null
        and s.data->>'status' = 'completed'
        and coalesce((s.data->>'endedAt')::timestamptz, (s.data->>'startedAt')::timestamptz)
          >= (date_trunc('week', now() at time zone 'UTC') at time zone 'UTC')
        and coalesce((s.data->>'endedAt')::timestamptz, (s.data->>'startedAt')::timestamptz)
          < (date_trunc('week', now() at time zone 'UTC') at time zone 'UTC') + interval '7 days'
      group by s.user_id
    ), ranked as (
      select p.id,
             p.display_name,
             p.avatar_url,
             coalesce(w.workouts, 0)::bigint as workouts,
             rank() over (order by coalesce(w.workouts, 0) desc) as rank
      from participants p
      left join weekly_counts w on w.user_id = p.id
    )
    select r.rank, r.display_name, r.avatar_url, r.workouts, r.id = caller_id
    from ranked r
    where r.rank <= 100 or r.id = caller_id
    order by r.rank, r.display_name;
end;
$$;

revoke all on function public.get_weekly_workout_leaderboard(text) from public, anon;
grant execute on function public.get_weekly_workout_leaderboard(text) to authenticated;
