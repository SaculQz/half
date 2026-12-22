-- Halfcourt schema. Run once in the Supabase SQL editor (or with `supabase db push`).

create table public.documents (
  key        text primary key,
  payload    jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.predictions (
  seq           bigint generated always as identity primary key,
  game_id       bigint not null,
  tip           timestamptz not null,
  home          int not null check (home between 1 and 30),
  away          int not null check (away between 1 and 30 and away <> home),
  home_prob     numeric(5,4) not null check (home_prob > 0 and home_prob < 1),
  model_version text not null,
  created_at    timestamptz not null,
  inputs_hash   text not null,
  prev_hash     text not null,
  hash          text not null unique,
  check (created_at < tip)
);
create index predictions_game on public.predictions (game_id, seq desc);

-- Predictions are append-only, pre-game only, and chained. These rules hold for every role,
-- including the secret key used by the pipeline.
create function public.guard_prediction_insert() returns trigger language plpgsql as $$
declare last_hash text;
begin
  perform pg_advisory_xact_lock(7301);
  if new.tip <= now() then
    raise exception 'Game % has already started', new.game_id;
  end if;
  if new.created_at > now() + interval '2 minutes' or new.created_at < now() - interval '30 minutes' then
    raise exception 'created_at must be the current time';
  end if;
  select hash into last_hash from public.predictions order by seq desc limit 1;
  if new.prev_hash <> coalesce(last_hash, repeat('0', 64)) then
    raise exception 'prev_hash does not match the end of the ledger';
  end if;
  return new;
end $$;

create function public.reject_change() returns trigger language plpgsql as $$
begin
  raise exception 'predictions are append-only';
end $$;

create trigger predictions_insert before insert on public.predictions
  for each row execute function public.guard_prediction_insert();
create trigger predictions_no_change before update or delete on public.predictions
  for each row execute function public.reject_change();
create trigger predictions_no_truncate before truncate on public.predictions
  for each statement execute function public.reject_change();

create function public.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger documents_touch before insert or update on public.documents
  for each row execute function public.touch();

-- The prediction that counts: the last one written before tip-off.
create view public.official_predictions with (security_invoker = true) as
  select distinct on (game_id) * from public.predictions order by game_id, seq desc;

-- Visitors can read. Only the secret key (service_role) can write.
alter table public.documents enable row level security;
alter table public.predictions enable row level security;
create policy "public read" on public.documents for select to anon, authenticated using (true);
create policy "public read" on public.predictions for select to anon, authenticated using (true);
revoke all on public.documents, public.predictions, public.official_predictions from anon, authenticated;
grant select on public.documents, public.predictions, public.official_predictions to anon, authenticated;
grant select, insert, update on public.documents to service_role;
grant select, insert on public.predictions to service_role;
grant select on public.official_predictions to service_role;
