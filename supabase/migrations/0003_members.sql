-- Membership, limits, favorites and saved items.
-- Run once in the Supabase SQL editor, after 0002_play.sql.
--
-- As before, visitors cannot touch any of these tables. The site's server is the only caller, and what a member
-- may do is always read from here, never from anything the browser sends.

-- What each plan includes. Edit these rows to change a limit: null means no limit, 0 means not included.
create table public.plan_limits (
  plan    text not null check (plan in ('free', 'pro')),
  feature text not null check (feature ~ '^[a-z_]{3,30}$'),
  quota   int check (quota >= 0),
  primary key (plan, feature)
);
insert into public.plan_limits (plan, feature, quota) values
  ('free', 'practice', 3),        ('pro', 'practice', null),
  ('free', 'saved_trade', 5),     ('pro', 'saved_trade', null),
  ('free', 'saved_comparison', 3),('pro', 'saved_comparison', null),
  ('free', 'sim_runs', 1000),     ('pro', 'sim_runs', 10000),
  ('free', 'past_seasons', 5),    ('pro', 'past_seasons', null),
  ('free', 'trade_teams', 2),     ('pro', 'trade_teams', 4),
  ('free', 'reports', 0),         ('pro', 'reports', 40);

create table public.memberships (
  user_id       uuid primary key references public.profiles (id) on delete cascade,
  status        text not null check (status in ('active', 'past_due', 'canceled', 'expired')),
  period        text not null check (period in ('month', 'year')),
  provider      text not null check (provider in ('test', 'stripe')),
  reference     text unique,
  current_until timestamptz not null,
  ends          boolean not null default false,          -- will not renew
  started_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Every message from the payment provider, once. A repeat changes nothing.
create table public.billing_events (
  id         text primary key check (length(id) between 4 and 120),
  user_id    uuid references public.profiles (id) on delete set null,
  kind       text not null,
  test       boolean not null,
  happened   timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.favorites (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('team', 'player')),
  ref        int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);

create table public.saves (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('trade', 'comparison')),
  title      text not null check (length(title) between 1 and 200),
  query      text not null check (length(query) between 1 and 800),
  created_at timestamptz not null default now(),
  unique (user_id, kind, query)
);
create index saves_user on public.saves (user_id, created_at desc);

create table public.usage_days (
  user_id uuid not null references public.profiles (id) on delete cascade,
  feature text not null,
  day     date not null,
  used    int not null default 0,
  primary key (user_id, feature, day)
);

-- ---------------------------------------------------------------- functions the server calls

/* Pro if granted by hand on the profile, or while a membership is paid up. A failed payment gets three days' grace. */
create function public.plan_of(p_user uuid) returns text language sql stable as $$
  select case when exists (select 1 from public.profiles where id = p_user and plan = 'pro')
    or exists (select 1 from public.memberships where user_id = p_user and status <> 'expired'
               and current_until + case when status = 'past_due' then interval '3 days' else interval '0' end > now())
  then 'pro' else 'free' end $$;

create function public.limits_of(p_plan text) returns jsonb language sql stable as $$
  select coalesce(jsonb_object_agg(feature, quota), '{}') from public.plan_limits where plan = p_plan $$;

create or replace function public.profile_get(p_user uuid) returns jsonb language sql stable as $$
  select to_jsonb(p) || jsonb_build_object('plan', public.plan_of(id), 'limits', public.limits_of(public.plan_of(id)),
    'membership', (select jsonb_build_object('status', m.status, 'period', m.period, 'provider', m.provider, 'until', m.current_until, 'ends', m.ends, 'since', m.started_at)
                   from public.memberships m where m.user_id = p.id))
  from public.profiles p where id = p_user $$;

create function public.profile_rename(p_user uuid, p_name text) returns boolean language plpgsql as $$
begin
  update public.profiles set username = p_name where id = p_user;
  return found;
exception when unique_violation then return false;
end $$;

/* Applies one provider message. Out-of-order and repeated messages are ignored. */
create function public.billing_apply(p_id text, p_user uuid, p_kind text, p_test boolean, p_at timestamptz, p_period text, p_until timestamptz, p_reference text)
returns text language plpgsql as $$
declare last timestamptz;
begin
  if p_kind not in ('started', 'renewed', 'payment_failed', 'cancel_scheduled', 'resumed', 'ended') then raise exception 'unknown event'; end if;
  perform 1 from public.profiles where id = p_user for update;
  if not found then return 'no such member'; end if;
  select max(happened) into last from public.billing_events where user_id = p_user;
  insert into public.billing_events (id, user_id, kind, test, happened) values (p_id, p_user, p_kind, p_test, p_at) on conflict do nothing;
  if not found then return 'repeat'; end if;
  if last is not null and p_at < last then return 'late'; end if;
  if p_kind in ('started', 'renewed') then
    insert into public.memberships (user_id, status, period, provider, reference, current_until)
      values (p_user, 'active', p_period, case when p_test then 'test' else 'stripe' end, p_reference, p_until)
      on conflict (user_id) do update set status = 'active', period = excluded.period, provider = excluded.provider, reference = excluded.reference,
        current_until = excluded.current_until, ends = false, updated_at = now(),
        started_at = case when p_kind = 'started' then now() else memberships.started_at end;
  else
    update public.memberships set updated_at = now(),
      status = case p_kind when 'payment_failed' then 'past_due' when 'ended' then 'expired' when 'cancel_scheduled' then 'canceled' else 'active' end,
      ends = p_kind in ('cancel_scheduled', 'ended'),
      current_until = case when p_kind = 'ended' then least(current_until, now()) else current_until end
      where user_id = p_user;
    if not found then return 'no membership'; end if;
  end if;
  return 'ok';
end $$;

/* Counts one use of a daily allowance. False when it is used up. */
create function public.use_quota(p_user uuid, p_feature text) returns boolean language plpgsql as $$
declare q int; known boolean; n int;
begin
  select quota, true into q, known from public.plan_limits where plan = public.plan_of(p_user) and feature = p_feature;
  if known is null or q = 0 then return false; end if;
  insert into public.usage_days (user_id, feature, day, used) values (p_user, p_feature, public.et_today(), 1)
    on conflict (user_id, feature, day) do update set used = usage_days.used + 1 where q is null or usage_days.used < q
    returning used into n;
  return n is not null;
end $$;

create function public.favorites_list(p_user uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('teams', coalesce(jsonb_agg(ref order by created_at) filter (where kind = 'team'), '[]'),
                            'players', coalesce(jsonb_agg(ref order by created_at) filter (where kind = 'player'), '[]')) from public.favorites where user_id = p_user $$;

create function public.favorite_set(p_user uuid, p_kind text, p_ref int, p_on boolean) returns boolean language plpgsql as $$
begin
  if not p_on then delete from public.favorites where user_id = p_user and kind = p_kind and ref = p_ref; return true; end if;
  perform 1 from public.profiles where id = p_user for update;
  if (select count(*) from public.favorites where user_id = p_user and kind = p_kind) >= 30 then return false; end if;
  insert into public.favorites (user_id, kind, ref) values (p_user, p_kind, p_ref) on conflict do nothing;
  return true;
end $$;

create function public.saves_list(p_user uuid) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'query', query, 'at', created_at) order by created_at desc), '[]')
  from (select * from public.saves where user_id = p_user order by created_at desc limit 1000) s $$;

/* False when the plan's allowance for this kind is full. */
create function public.save_add(p_user uuid, p_kind text, p_title text, p_query text) returns boolean language plpgsql as $$
declare q int; known boolean;
begin
  perform 1 from public.profiles where id = p_user for update;       -- two saves at once cannot both take the last place
  select quota, true into q, known from public.plan_limits where plan = public.plan_of(p_user) and feature = 'saved_' || p_kind;
  if known is null then return false; end if;
  if not exists (select 1 from public.saves where user_id = p_user and kind = p_kind and query = p_query)
     and (select count(*) from public.saves where user_id = p_user and kind = p_kind) >= least(coalesce(q, 1000), 1000) then return false; end if;
  insert into public.saves (user_id, kind, title, query) values (p_user, p_kind, p_title, p_query)
    on conflict (user_id, kind, query) do update set title = excluded.title, created_at = now();
  return true;
end $$;

create function public.save_remove(p_user uuid, p_id uuid) returns void language sql as $$
  delete from public.saves where id = p_id and user_id = p_user $$;

-- ---------------------------------------------------------------- access

do $$ declare t text; f text; begin
  foreach t in array array['plan_limits', 'memberships', 'billing_events', 'favorites', 'saves', 'usage_days'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
  foreach f in array array['plan_of(uuid)', 'limits_of(text)', 'profile_get(uuid)', 'profile_rename(uuid,text)', 'billing_apply(text,uuid,text,boolean,timestamptz,text,timestamptz,text)',
    'use_quota(uuid,text)', 'favorites_list(uuid)', 'favorite_set(uuid,text,int,boolean)', 'saves_list(uuid)', 'save_add(uuid,text,text,text)', 'save_remove(uuid,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
