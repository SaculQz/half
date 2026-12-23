-- Full accounts: profile details, pictures, preferences, onboarding, permanent achievements, guest imports, rate limits.
-- Run once in the Supabase SQL editor, after 0003_members.sql.
--
-- Same rule as before: every table is closed to visitors and to signed-in browsers. Only the site's server calls the
-- functions below, after checking who is asking. Nothing here can change a membership.

alter table public.profiles
  add column first_name    text check (length(first_name) between 1 and 40),
  add column display_name  text check (length(display_name) between 1 and 30),
  add column favorite_team int  check (favorite_team between 1 and 30),
  add column avatar        text not null default 'ball' check (avatar ~ '^[a-z]{2,20}$'),   -- a drawn avatar, or 'photo'
  add column banner        text not null default 'team' check (banner ~ '^[a-z]{2,20}$'),
  add column is_public     boolean not null default false,
  add column on_boards     boolean not null default true,
  add column show          jsonb not null default '{"team": true, "stats": true, "badges": true, "scores": true, "ranks": true, "favorites": false, "since": true}',
  add column prefs         jsonb not null default '{"streak": true, "badges": true, "friends": true, "news": false}',
  add column terms_at      timestamptz,
  add column onboarded_at  timestamptz,
  add column pro_intro_at  timestamptz;

-- Uploaded pictures, already cut to size and stripped of hidden data by the server. The id changes with every upload.
create table public.avatars (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  id         uuid not null unique default gen_random_uuid(),
  image      bytea not null check (octet_length(image) between 100 and 200000),
  updated_at timestamptz not null default now()
);

-- Once earned, always earned. The server may add rows but not change or remove them.
create table public.achievements (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  key       text not null check (key ~ '^[a-z0-9]{2,20}$'),
  earned_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Counts attempts by a hashed key, for sign-in, sign-up, email and upload limits.
create table public.rate_limits (
  key   text primary key check (length(key) between 8 and 100),
  since timestamptz not null default now(),
  n     int not null default 1
);

-- How many questions a round asked and how many were right, and the day a guest played a daily before joining.
alter table public.plays
  add column hits      int not null default 0 check (hits >= 0),
  add column asked     int not null default 0 check (asked >= hits),
  add column guest_day date,
  add check (day is null or guest_day is null);

create or replace function public.guard_play() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.day is not null and (new.day <> public.et_today() or new.round <> new.day::text) then
      raise exception 'a daily only counts on its own day';
    end if;
    if new.guest_day is not null and (new.guest_day > public.et_today() or new.round <> new.guest_day::text) then
      raise exception 'that is not the day of this round';
    end if;
    return new;
  end if;
  if old.finished_at is not null then raise exception 'this round is already finished'; end if;
  if (new.user_id, new.mode, new.round, new.day, new.guest_day, new.created_at) is distinct from (old.user_id, old.mode, old.round, old.day, old.guest_day, old.created_at) then
    raise exception 'a round cannot be reassigned';
  end if;
  if new.version <> old.version + 1 then raise exception 'out of date'; end if;
  if old.day is not null and old.day < public.et_today() - 1 then raise exception 'that day is over'; end if;
  return new;
end $$;

-- ---------------------------------------------------------------- profile

create or replace function public.profile_get(p_user uuid) returns jsonb language sql stable as $$
  select to_jsonb(p) || jsonb_build_object('plan', public.plan_of(id), 'limits', public.limits_of(public.plan_of(id)),
    'avatar_id', (select a.id from public.avatars a where a.user_id = p.id),
    'asks', (select count(*) from public.friendships f where f.addressee = p.id and not f.accepted),
    'membership', (select jsonb_build_object('status', m.status, 'period', m.period, 'provider', m.provider, 'until', m.current_until, 'ends', m.ends, 'since', m.started_at)
                   from public.memberships m where m.user_id = p.id))
  from public.profiles p where id = p_user $$;

/* Changes only the fields named here. Anything else, the plan above all, is refused. */
create function public.profile_update(p_user uuid, p_changes jsonb) returns text language plpgsql as $$
declare k text;
begin
  for k in select jsonb_object_keys(p_changes) loop
    if k not in ('username', 'first_name', 'display_name', 'favorite_team', 'avatar', 'banner', 'is_public', 'on_boards', 'show', 'prefs', 'onboarded', 'intro') then
      raise exception '% cannot be changed here', k;
    end if;
  end loop;
  if p_changes->>'avatar' = 'photo' and not exists (select 1 from public.avatars where user_id = p_user) then return 'no picture'; end if;
  update public.profiles set
    username      = coalesce(p_changes->>'username', username),
    first_name    = coalesce(p_changes->>'first_name', first_name),
    display_name  = coalesce(p_changes->>'display_name', display_name),
    favorite_team = case when p_changes ? 'favorite_team' then (p_changes->>'favorite_team')::int else favorite_team end,
    avatar        = coalesce(p_changes->>'avatar', avatar),
    banner        = coalesce(p_changes->>'banner', banner),
    is_public     = coalesce((p_changes->>'is_public')::boolean, is_public),
    on_boards     = coalesce((p_changes->>'on_boards')::boolean, on_boards),
    show          = show || coalesce(p_changes->'show', '{}'),
    prefs         = prefs || coalesce(p_changes->'prefs', '{}'),
    terms_at      = case when p_changes ? 'onboarded' then coalesce(terms_at, now()) else terms_at end,
    onboarded_at  = case when p_changes ? 'onboarded' then coalesce(onboarded_at, now()) else onboarded_at end,
    pro_intro_at  = case when p_changes ? 'intro' then coalesce(pro_intro_at, now()) else pro_intro_at end
  where id = p_user;
  return case when found then 'ok' else 'no profile' end;
exception when unique_violation then return 'taken';
end $$;
drop function public.profile_rename(uuid, text);

/* Of these names, the ones nobody has. Someone's own name counts as free for them. */
create function public.names_free(p_user uuid, p_names jsonb) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(n order by i), '[]') from jsonb_array_elements_text(p_names) with ordinality x(n, i)
  where not exists (select 1 from public.profiles p where lower(p.username) = lower(n) and p.id is distinct from p_user) $$;

/* Somebody's public profile, or nothing at all when it is private. */
create function public.profile_public(p_name text) returns jsonb language sql stable as $$
  select public.profile_get(id) from public.profiles where lower(username) = lower(p_name) and is_public $$;

create function public.avatar_set(p_user uuid, p_image text) returns uuid language plpgsql as $$
declare r uuid;
begin
  insert into public.avatars (user_id, image) values (p_user, decode(p_image, 'base64'))
    on conflict (user_id) do update set image = excluded.image, id = gen_random_uuid(), updated_at = now() returning id into r;
  update public.profiles set avatar = 'photo' where id = p_user;
  return r;
end $$;
create function public.avatar_remove(p_user uuid) returns void language sql as $$
  delete from public.avatars where user_id = p_user;
  update public.profiles set avatar = 'ball' where id = p_user and avatar = 'photo' $$;
/* The picture, but only for its owner or when the profile is public. */
create function public.avatar_get(p_id uuid, p_viewer uuid) returns text language sql stable as $$
  select encode(a.image, 'base64') from public.avatars a join public.profiles p on p.id = a.user_id
  where a.id = p_id and (p.is_public or p.id = p_viewer) $$;

-- ---------------------------------------------------------------- games

drop function public.play_save(uuid, text, text, boolean, int, jsonb, int, boolean);
create function public.play_save(p_user uuid, p_mode text, p_round text, p_daily boolean, p_version int, p_state jsonb, p_score int, p_done boolean, p_hits int, p_asked int)
returns boolean language plpgsql as $$
declare n int;
begin
  if p_version = 0 then
    insert into public.plays (user_id, mode, round, day, state, score, hits, asked, finished_at)
      values (p_user, p_mode, p_round, case when p_daily then p_round::date end, p_state, p_score, p_hits, p_asked, case when p_done then now() end)
      on conflict do nothing;
  else
    update public.plays set state = p_state, score = p_score, hits = p_hits, asked = p_asked, version = version + 1, finished_at = case when p_done then now() end
      where user_id = p_user and mode = p_mode and round = p_round and version = p_version and finished_at is null;
  end if;
  get diagnostics n = row_count;
  return n = 1;
end $$;

/* A round somebody played as a guest. It counts for their streak, badges and history, never for a leaderboard: `day` stays empty. */
create function public.play_import(p_user uuid, p_mode text, p_round text, p_day date, p_state jsonb, p_score int, p_done boolean, p_hits int, p_asked int, p_at timestamptz)
returns boolean language plpgsql as $$
declare n int;
begin
  if (select count(*) from public.plays where user_id = p_user) >= 5000 then return false; end if;
  insert into public.plays (user_id, mode, round, guest_day, state, score, hits, asked, finished_at)
    values (p_user, p_mode, p_round, p_day, p_state, p_score, p_hits, p_asked, case when p_done then least(p_at, now()) end) on conflict do nothing;
  get diagnostics n = row_count;
  return n = 1;
end $$;

create or replace function public.plays_list(p_user uuid) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
    select mode, round, coalesce(day, guest_day) as day, score, hits, asked, finished_at as at, state from public.plays
    where user_id = p_user and finished_at is not null order by finished_at desc limit 5000) x $$;

/* Adds badges and says which ones are new. */
create function public.achievements_add(p_user uuid, p_keys jsonb) returns jsonb language sql as $$
  with new as (insert into public.achievements (user_id, key) select p_user, k from jsonb_array_elements_text(p_keys) k on conflict do nothing returning key)
  select coalesce(jsonb_agg(key), '[]') from new $$;
create function public.achievements_list(p_user uuid) returns jsonb language sql stable as $$
  select coalesce(jsonb_object_agg(key, earned_at), '{}') from public.achievements where user_id = p_user $$;

/* As before, but people can leave the boards, and `open` says whether a name leads to a public profile. */
create or replace function public.leaderboard(p_from date, p_to date, p_mode text, p_viewer uuid, p_friends boolean) returns jsonb language sql stable as $$
  with circle as (
    select p_viewer as id
    union select case when requester = p_viewer then addressee else requester end from public.friendships
      where accepted and p_viewer in (requester, addressee)),
  totals as (
    select user_id, sum(score)::int as score, count(*)::int as games from public.plays
    where day between p_from and p_to and finished_at is not null and (p_mode is null or mode = p_mode)
      and (not p_friends or user_id in (select id from circle)) group by user_id),
  ranked as (
    select t.user_id, p.username, p.is_public, t.score, t.games, rank() over (order by t.score desc)::int as rank
    from totals t join public.profiles p on p.id = t.user_id where p.on_boards)
  select jsonb_build_object(
    'players', (select count(*) from ranked),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'name', username, 'open', is_public, 'score', score, 'games', games, 'me', coalesce(user_id = p_viewer, false)) order by rank, lower(username))
                      from (select * from ranked order by rank, lower(username) limit 100) x), '[]'),
    'me', (select jsonb_build_object('rank', rank, 'name', username, 'open', is_public, 'score', score, 'games', games, 'me', true) from ranked where user_id = p_viewer)) $$;

/* Where someone stands today, this week and overall. */
create function public.ranks_of(p_user uuid) returns jsonb language sql stable as $$
  select jsonb_object_agg(k, jsonb_build_object('players', b->'players', 'rank', b->'me'->'rank', 'score', b->'me'->'score')) from (
    select k, public.leaderboard(f, public.et_today(), null, p_user, false) as b
    from (values ('day', public.et_today()), ('week', date_trunc('week', public.et_today())::date), ('all', '2026-01-01'::date)) r(k, f)) x $$;

-- ---------------------------------------------------------------- limits on attempts

/* Counts one attempt. False once there have been more than p_max in the window. */
create function public.rate_take(p_key text, p_max int, p_seconds int) returns boolean language plpgsql as $$
declare c int;
begin
  if random() < 0.01 then delete from public.rate_limits where since < now() - interval '1 day'; end if;
  insert into public.rate_limits (key) values (p_key)
    on conflict (key) do update set n = case when rate_limits.since < now() - make_interval(secs => p_seconds) then 1 else rate_limits.n + 1 end,
                                    since = case when rate_limits.since < now() - make_interval(secs => p_seconds) then now() else rate_limits.since end
    returning n into c;
  return c <= p_max;
end $$;

-- ---------------------------------------------------------------- access

do $$ declare t text; f text; begin
  foreach t in array array['avatars', 'achievements', 'rate_limits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  foreach f in array array['guard_play()', 'profile_get(uuid)', 'profile_update(uuid,jsonb)', 'names_free(uuid,jsonb)', 'profile_public(text)', 'avatar_set(uuid,text)', 'avatar_remove(uuid)', 'avatar_get(uuid,uuid)',
    'play_save(uuid,text,text,boolean,int,jsonb,int,boolean,int,int)', 'play_import(uuid,text,text,date,jsonb,int,boolean,int,int,timestamptz)', 'plays_list(uuid)', 'achievements_add(uuid,jsonb)', 'achievements_list(uuid)',
    'leaderboard(date,date,text,uuid,boolean)', 'ranks_of(uuid)', 'rate_take(text,int,int)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
grant select, insert, update, delete on public.avatars, public.rate_limits to service_role;
grant select, insert on public.achievements to service_role;
