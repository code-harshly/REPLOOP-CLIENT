-- Server-verified per-account AI chat quotas. The aggregate row stores counts
-- only; prompts and generated content are never persisted.
create table if not exists public.ai_chat_usage_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  minute_bucket timestamptz not null,
  minute_requests integer not null default 0 check (minute_requests >= 0),
  usage_day date not null,
  daily_requests integer not null default 0 check (daily_requests >= 0),
  daily_tokens integer not null default 0 check (daily_tokens >= 0),
  usage_month date not null,
  monthly_tokens integer not null default 0 check (monthly_tokens >= 0),
  updated_at timestamptz not null default now()
);

alter table public.ai_chat_usage_limits
  add column if not exists daily_warning_level smallint not null default 0 check (daily_warning_level between 0 and 3);
alter table public.ai_chat_usage_limits
  add column if not exists monthly_warning_level smallint not null default 0 check (monthly_warning_level between 0 and 3);

alter table public.ai_chat_usage_limits enable row level security;
revoke all on public.ai_chat_usage_limits from public, anon, authenticated;

create or replace function public.reserve_ai_chat_request()
returns table (allowed boolean, reason text, retry_after_seconds integer)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  now_at timestamptz := now();
  current_minute timestamptz := date_trunc('minute', now() at time zone 'UTC') at time zone 'UTC';
  current_day date := (now() at time zone 'UTC')::date;
  current_month date := date_trunc('month', now() at time zone 'UTC')::date;
  usage_row public.ai_chat_usage_limits%rowtype;
  minute_count integer;
  day_count integer;
  day_tokens integer;
  month_tokens integer;
  daily_level smallint;
  monthly_level smallint;
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.ai_chat_usage_limits (
    user_id, minute_bucket, usage_day, usage_month
  )
  values (caller_id, current_minute, current_day, current_month)
  on conflict (user_id) do nothing;

  select *
    into usage_row
    from public.ai_chat_usage_limits
    where user_id = caller_id
    for update;

  minute_count := case
    when usage_row.minute_bucket = current_minute then usage_row.minute_requests
    else 0
  end;
  day_count := case
    when usage_row.usage_day = current_day then usage_row.daily_requests
    else 0
  end;
  day_tokens := case
    when usage_row.usage_day = current_day then usage_row.daily_tokens
    else 0
  end;
  daily_level := case
    when usage_row.usage_day = current_day then usage_row.daily_warning_level
    else 0
  end;
  month_tokens := case
    when usage_row.usage_month = current_month then usage_row.monthly_tokens
    else 0
  end;
  monthly_level := case
    when usage_row.usage_month = current_month then usage_row.monthly_warning_level
    else 0
  end;

  if minute_count >= 10 then
    update public.ai_chat_usage_limits
      set minute_bucket = current_minute,
          minute_requests = minute_count,
          usage_day = current_day,
          daily_requests = day_count,
          daily_tokens = day_tokens,
          daily_warning_level = daily_level,
          usage_month = current_month,
          monthly_tokens = month_tokens,
          monthly_warning_level = monthly_level,
          updated_at = now_at
      where user_id = caller_id;
    return query
      select false, 'RATE_LIMIT_PER_MINUTE',
        greatest(1, ceil(extract(epoch from (current_minute + interval '1 minute' - now_at)))::integer);
    return;
  end if;

  if day_count >= 100 then
    update public.ai_chat_usage_limits
      set minute_bucket = current_minute,
          minute_requests = minute_count,
          usage_day = current_day,
          daily_requests = day_count,
          daily_tokens = day_tokens,
          daily_warning_level = daily_level,
          usage_month = current_month,
          monthly_tokens = month_tokens,
          monthly_warning_level = monthly_level,
          updated_at = now_at
      where user_id = caller_id;
    return query
      select false, 'RATE_LIMIT_PER_DAY',
        greatest(1, ceil(extract(epoch from (((current_day + 1)::timestamp at time zone 'UTC') - now_at)))::integer);
    return;
  end if;

  update public.ai_chat_usage_limits
    set minute_bucket = current_minute,
        minute_requests = minute_count + 1,
        usage_day = current_day,
        daily_requests = day_count + 1,
        daily_tokens = day_tokens,
        daily_warning_level = daily_level,
        usage_month = current_month,
        monthly_tokens = month_tokens,
        monthly_warning_level = monthly_level,
        updated_at = now_at
    where user_id = caller_id;

  return query select true, null::text, null::integer;
end;
$$;

drop function if exists public.reserve_ai_chat_tokens(integer);

create or replace function public.reserve_ai_chat_tokens(p_input_tokens integer)
returns table (
  allowed boolean,
  reason text,
  retry_after_seconds integer,
  warning_daily_percent integer,
  warning_monthly_percent integer
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  caller_id uuid := auth.uid();
  now_at timestamptz := now();
  current_day date := (now() at time zone 'UTC')::date;
  current_month date := date_trunc('month', now() at time zone 'UTC')::date;
  usage_row public.ai_chat_usage_limits%rowtype;
  day_tokens integer;
  month_tokens integer;
  daily_level smallint;
  monthly_level smallint;
  reserved_tokens integer;
  daily_used integer;
  monthly_used integer;
  notify_daily_percent integer;
  notify_monthly_percent integer;
begin
  if caller_id is null then
    raise exception 'Authentication required';
  end if;
  if p_input_tokens is null or p_input_tokens < 0 or p_input_tokens > 4000 then
    return query select false, 'INPUT_TOKEN_LIMIT', null::integer, null::integer, null::integer;
    return;
  end if;

  select *
    into usage_row
    from public.ai_chat_usage_limits
    where user_id = caller_id
    for update;

  if not found then
    raise exception 'Request quota must be reserved before token quota';
  end if;

  day_tokens := case
    when usage_row.usage_day = current_day then usage_row.daily_tokens
    else 0
  end;
  daily_level := case
    when usage_row.usage_day = current_day then usage_row.daily_warning_level
    else 0
  end;
  month_tokens := case
    when usage_row.usage_month = current_month then usage_row.monthly_tokens
    else 0
  end;
  monthly_level := case
    when usage_row.usage_month = current_month then usage_row.monthly_warning_level
    else 0
  end;
  reserved_tokens := p_input_tokens + 160;
  notify_daily_percent := case
    when day_tokens >= 22500 and daily_level < 3 then 90
    when day_tokens >= 18750 and daily_level < 2 then 75
    when day_tokens >= 12500 and daily_level < 1 then 50
    else null
  end;
  notify_monthly_percent := case
    when month_tokens >= 450000 and monthly_level < 3 then 90
    when month_tokens >= 375000 and monthly_level < 2 then 75
    when month_tokens >= 250000 and monthly_level < 1 then 50
    else null
  end;

  if day_tokens + reserved_tokens > 25000 then
    if notify_daily_percent = 50 then
      daily_level := 1;
    elsif notify_daily_percent = 75 then
      daily_level := 2;
    elsif notify_daily_percent = 90 then
      daily_level := 3;
    end if;
    if notify_monthly_percent = 50 then
      monthly_level := 1;
    elsif notify_monthly_percent = 75 then
      monthly_level := 2;
    elsif notify_monthly_percent = 90 then
      monthly_level := 3;
    end if;
    update public.ai_chat_usage_limits
      set usage_day = current_day,
          daily_tokens = day_tokens,
          daily_warning_level = daily_level,
          usage_month = current_month,
          monthly_tokens = month_tokens,
          monthly_warning_level = monthly_level,
          updated_at = now_at
      where user_id = caller_id;
    return query
      select false, 'DAILY_TOKEN_LIMIT',
        greatest(1, ceil(extract(epoch from ((((current_day + 1)::timestamp at time zone 'UTC') - now_at))))::integer),
        notify_daily_percent, notify_monthly_percent;
    return;
  end if;

  -- The 500K monthly token ceiling is a conservative proxy for the user's
  -- INR 200 plan, with headroom for price and currency changes.
  if month_tokens + reserved_tokens > 500000 then
    if notify_daily_percent = 50 then
      daily_level := 1;
    elsif notify_daily_percent = 75 then
      daily_level := 2;
    elsif notify_daily_percent = 90 then
      daily_level := 3;
    end if;
    if notify_monthly_percent = 50 then
      monthly_level := 1;
    elsif notify_monthly_percent = 75 then
      monthly_level := 2;
    elsif notify_monthly_percent = 90 then
      monthly_level := 3;
    end if;
    update public.ai_chat_usage_limits
      set usage_day = current_day,
          daily_tokens = day_tokens,
          daily_warning_level = daily_level,
          usage_month = current_month,
          monthly_tokens = month_tokens,
          monthly_warning_level = monthly_level,
          updated_at = now_at
      where user_id = caller_id;
    return query
      select false, 'MONTHLY_TOKEN_LIMIT',
        greatest(1, ceil(extract(epoch from (((current_month + interval '1 month')::timestamp at time zone 'UTC') - now_at)))::integer),
        notify_daily_percent, notify_monthly_percent;
    return;
  end if;

  daily_used := day_tokens + reserved_tokens;
  monthly_used := month_tokens + reserved_tokens;
  notify_daily_percent := case
    when daily_used >= 22500 and daily_level < 3 then 90
    when daily_used >= 18750 and daily_level < 2 then 75
    when daily_used >= 12500 and daily_level < 1 then 50
    else null
  end;
  notify_monthly_percent := case
    when monthly_used >= 450000 and monthly_level < 3 then 90
    when monthly_used >= 375000 and monthly_level < 2 then 75
    when monthly_used >= 250000 and monthly_level < 1 then 50
    else null
  end;
  if notify_daily_percent = 50 then
    daily_level := 1;
  elsif notify_daily_percent = 75 then
    daily_level := 2;
  elsif notify_daily_percent = 90 then
    daily_level := 3;
  end if;
  if notify_monthly_percent = 50 then
    monthly_level := 1;
  elsif notify_monthly_percent = 75 then
    monthly_level := 2;
  elsif notify_monthly_percent = 90 then
    monthly_level := 3;
  end if;

  update public.ai_chat_usage_limits
    set usage_day = current_day,
        daily_tokens = daily_used,
        daily_warning_level = daily_level,
        usage_month = current_month,
        monthly_tokens = monthly_used,
        monthly_warning_level = monthly_level,
        updated_at = now_at
    where user_id = caller_id;

  return query
    select true, null::text, null::integer, notify_daily_percent, notify_monthly_percent;
end;
$$;

revoke all on function public.reserve_ai_chat_request() from public, anon;
revoke all on function public.reserve_ai_chat_tokens(integer) from public, anon;
grant execute on function public.reserve_ai_chat_request() to authenticated;
grant execute on function public.reserve_ai_chat_tokens(integer) to authenticated;
