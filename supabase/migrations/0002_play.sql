-- Accounts, daily challenges, results, leaderboards and friends for the Games section.
-- Run once in the Supabase SQL editor, after 0001_init.sql.
--
-- Every table here is closed to visitors. Only the site's own server (service_role) can touch it, and it goes
-- through the functions below, so nobody can read answers early or write a score directly.

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null check (username ~ '^[A-Za-z0-9_]{3,16}$'),
  plan        text not null default 'free' check (plan in ('free', 'pro')),
  friend_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_at  timestamptz not null default now()
);
create unique index profiles_username on public.profiles (lower(username));

-- One row per day and game, answers included. Written once, then frozen, so everyone gets the same round.
create table public.daily_challenges (
  day        date not null,
  mode       text not null check (mode in ('trivia', 'mystery', 'grid', 'duel', 'career', 'five')),
  content    jsonb not null,
  created_at timestamptz not null default now(),
  primary key (day, mode)
);

create table public.plays (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  mode        text not null check (mode in ('trivia', 'mystery', 'grid', 'duel', 'career', 'five', 'survival')),
  round       text not null check (length(round) <= 60),
  day         date,                                   -- set only for a daily played on its own day; these count on leaderboards
  state       jsonb not null,
  version     int not null default 1,
  score       int not null default 0 check (score between 0 and 100),
  finished_at timestamptz,
  created_at  timestamptz not null default now(),
  primary key (user_id, mode, round)                  -- one result per person per round: no second submission is possible
);
create index plays_board on public.plays (day, mode) where finished_at is not null and day is not null;
create index plays_round on public.plays (round, mode) where finished_at is not null;

create table public.friendships (
  requester  uuid not null references public.profiles (id) on delete cascade,
  addressee  uuid not null references public.profiles (id) on delete cascade,
  accepted   boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create index friendships_addressee on public.friendships (addressee);

create function public.et_today() returns date language sql stable as $$ select (now() at time zone 'America/New_York')::date $$;

-- Rules that hold for every caller, including the secret key.
create function public.guard_daily() returns trigger language plpgsql as $$
begin raise exception 'daily challenges cannot be changed'; end $$;
create trigger daily_frozen before update or delete on public.daily_challenges for each row execute function public.guard_daily();

create function public.guard_play() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.day is not null and (new.day <> public.et_today() or new.round <> new.day::text) then
      raise exception 'a daily only counts on its own day';
    end if;
    return new;
  end if;
  if old.finished_at is not null then raise exception 'this round is already finished'; end if;
  if (new.user_id, new.mode, new.round, new.day, new.created_at) is distinct from (old.user_id, old.mode, old.round, old.day, old.created_at) then
    raise exception 'a round cannot be reassigned';
  end if;
  if new.version <> old.version + 1 then raise exception 'out of date'; end if;
  -- A daily started before midnight may be finished afterwards, but not days later.
  if old.day is not null and old.day < public.et_today() - 1 then raise exception 'that day is over'; end if;
  return new;
end $$;
create trigger plays_guard before insert or update on public.plays for each row execute function public.guard_play();

-- ---------------------------------------------------------------- functions the server calls

create function public.profile_get(p_user uuid) returns jsonb language sql stable as $$
  select to_jsonb(p) from public.profiles p where id = p_user $$;

create function public.profile_create(p_user uuid, p_name text) returns jsonb language plpgsql as $$
declare r public.profiles;
begin
  insert into public.profiles (id, username) values (p_user, p_name)
    on conflict (id) do nothing returning * into r;
  if r.id is null then select * into r from public.profiles where id = p_user; end if;
  return to_jsonb(r);
end $$;

create function public.name_taken(p_name text) returns boolean language sql stable as $$
  select exists (select 1 from public.profiles where lower(username) = lower(p_name)) $$;

/* The first request of the day stores the round; everybody after that gets the stored one. */
create function public.daily_content(p_day date, p_mode text, p_content jsonb) returns jsonb language plpgsql as $$
declare c jsonb;
begin
  if p_day > public.et_today() then raise exception 'not yet'; end if;
  select content into c from public.daily_challenges where day = p_day and mode = p_mode;
  if c is null then
    insert into public.daily_challenges (day, mode, content) values (p_day, p_mode, p_content) on conflict do nothing;
    select content into c from public.daily_challenges where day = p_day and mode = p_mode;
  end if;
  return c;
end $$;

create function public.play_get(p_user uuid, p_mode text, p_round text) returns jsonb language sql stable as $$
  select to_jsonb(p) from public.plays p where user_id = p_user and mode = p_mode and round = p_round $$;

/* Saves a round after a move. p_version is the version the move was based on; 0 means a new round. */
create function public.play_save(p_user uuid, p_mode text, p_round text, p_daily boolean, p_version int, p_state jsonb, p_score int, p_done boolean)
returns boolean language plpgsql as $$
declare n int;
begin
  if p_version = 0 then
    insert into public.plays (user_id, mode, round, day, state, score, finished_at)
      values (p_user, p_mode, p_round, case when p_daily then p_round::date end, p_state, p_score, case when p_done then now() end)
      on conflict do nothing;
  else
    update public.plays set state = p_state, score = p_score, version = version + 1, finished_at = case when p_done then now() end
      where user_id = p_user and mode = p_mode and round = p_round and version = p_version and finished_at is null;
  end if;
  get diagnostics n = row_count;
  return n = 1;
end $$;

create function public.plays_list(p_user uuid) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
    select mode, round, day, score, finished_at as at, state from public.plays
    where user_id = p_user and finished_at is not null order by finished_at desc limit 3000) x $$;

create function public.practice_today(p_user uuid) returns int language sql stable as $$
  select count(*)::int from public.plays where user_id = p_user and day is null
    and created_at >= (public.et_today()::timestamp at time zone 'America/New_York') $$;

/* Totals of daily scores between two days. Ties share a rank. */
create function public.leaderboard(p_from date, p_to date, p_mode text, p_viewer uuid, p_friends boolean) returns jsonb language sql stable as $$
  with circle as (
    select p_viewer as id
    union select case when requester = p_viewer then addressee else requester end from public.friendships
      where accepted and p_viewer in (requester, addressee)),
  totals as (
    select user_id, sum(score)::int as score, count(*)::int as games from public.plays
    where day between p_from and p_to and finished_at is not null and (p_mode is null or mode = p_mode)
      and (not p_friends or user_id in (select id from circle)) group by user_id),
  ranked as (
    select t.user_id, p.username, t.score, t.games, rank() over (order by t.score desc)::int as rank
    from totals t join public.profiles p on p.id = t.user_id)
  select jsonb_build_object(
    'players', (select count(*) from ranked),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'name', username, 'score', score, 'games', games, 'me', coalesce(user_id = p_viewer, false)) order by rank, lower(username))
                      from (select * from ranked order by rank, lower(username) limit 100) x), '[]'),
    'me', (select jsonb_build_object('rank', rank, 'name', username, 'score', score, 'games', games, 'me', true) from ranked where user_id = p_viewer)) $$;

/* Everyone who finished the same friend round. Only shown to people who have finished it too. */
create function public.round_board(p_user uuid, p_mode text, p_round text) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', p.username, 'score', x.score, 'me', x.user_id = p_user) order by x.score desc, lower(p.username)), '[]')
  from (select * from public.plays where round = p_round and mode = p_mode and finished_at is not null order by score desc limit 50) x
  join public.profiles p on p.id = x.user_id
  where exists (select 1 from public.plays m where m.user_id = p_user and m.mode = p_mode and m.round = p_round and m.finished_at is not null) $$;

create function public.friends_list(p_user uuid) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', p.username, 'state', case when f.accepted then 'friend' when f.requester = p_user then 'sent' else 'asked' end) order by f.accepted, lower(p.username)), '[]')
  from public.friendships f join public.profiles p on p.id = case when f.requester = p_user then f.addressee else f.requester end
  where p_user in (f.requester, f.addressee) $$;

create function public.friend_add(p_user uuid, p_code text) returns text language plpgsql as $$
declare other uuid;
begin
  select id into other from public.profiles where friend_code = upper(trim(p_code));
  if other is null then return 'unknown'; end if;
  if other = p_user then return 'self'; end if;
  if exists (select 1 from public.friendships where requester = p_user and addressee = other) then return 'already'; end if;
  update public.friendships set accepted = true where requester = other and addressee = p_user;   -- they had asked first
  if found then return 'friend'; end if;
  if (select count(*) from public.friendships where requester = p_user) >= 200 then return 'full'; end if;
  insert into public.friendships (requester, addressee) values (p_user, other);
  return 'sent';
end $$;

create function public.friend_answer(p_user uuid, p_name text, p_accept boolean) returns void language plpgsql as $$
declare other uuid;
begin
  select id into other from public.profiles where lower(username) = lower(p_name);
  if p_accept then
    update public.friendships set accepted = true where requester = other and addressee = p_user;
  else
    delete from public.friendships where (requester, addressee) in ((other, p_user), (p_user, other));
  end if;
end $$;

-- ---------------------------------------------------------------- access

alter table public.profiles enable row level security;
alter table public.daily_challenges enable row level security;
alter table public.plays enable row level security;
alter table public.friendships enable row level security;
revoke all on public.profiles, public.daily_challenges, public.plays, public.friendships from public, anon, authenticated;
grant select, insert, update, delete on public.profiles, public.plays, public.friendships to service_role;
grant select, insert on public.daily_challenges to service_role;

do $$ declare f text; begin
  foreach f in array array['et_today()', 'profile_get(uuid)', 'profile_create(uuid,text)', 'name_taken(text)', 'daily_content(date,text,jsonb)', 'play_get(uuid,text,text)',
    'play_save(uuid,text,text,boolean,int,jsonb,int,boolean)', 'plays_list(uuid)', 'practice_today(uuid)', 'leaderboard(date,date,text,uuid,boolean)', 'round_board(uuid,text,text)',
    'friends_list(uuid)', 'friend_add(uuid,text)', 'friend_answer(uuid,text,boolean)', 'guard_daily()', 'guard_play()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
