-- Phase 8 · Open Play (SPEC v2.0 §13)
--
-- The owner posts open-play sessions; signed-in players register and pay a fee
-- by GCash (screenshot → owner accepts/rejects), like bookings.
--
--   admin_create_open_play(start, hours, level, note, fee?, max_players?)  owner   session + court block
--   admin_update_open_play(id, level, note, fee, max_players, start?, hours?)  owner
--   admin_cancel_open_play(id)                       owner   frees the court, unpaid → cancelled, paid → full refunds
--   admin_approve_registration(id)                   owner   pending_review → confirmed
--   admin_reject_registration(id, reason)            owner   pending_review → rejected (spot frees)
--   open_play_feed(id?)                              anyone  upcoming sessions with spots taken (+ the caller's registration)
--   open_play_players(id)                            anyone  confirmed players as "Maria S."
--   register_open_play(id)                           member  → pending_payment with a hold (spot held)
--   check_registration_upload(id) / submit_registration_proof(id, path) / cancel_registration(id)
--
-- A session reserves the court with an owner block (bookings.kind = 'block',
-- note "Open play"), so the exclusion constraint keeps bookings off its hours.
-- That block can't be removed on its own; cancelling the session removes it.
--
-- Player limit is the owner's choice per session: max_players null = no limit.
-- A spot is taken by a confirmed registration, one waiting for review, or an
-- unpaid one whose hold hasn't run out. The limit can be raised or removed any
-- time, lowered only down to the spots taken. Date/time can change only while
-- nobody holds a spot. Registration closes when the session starts.
--
-- Refunds: refunds rows now point at a booking OR a registration. Paid players
-- of a cancelled session get a full refund (Refunds → To send); a player
-- cancelling a paid registration isn't offered (no refunds unless the owner
-- cancels). Earnings (Overview, chart, exports, Customers) are Part E.

-- ---------------------------------------------------------------------------
-- settings: default fee for new sessions
-- ---------------------------------------------------------------------------
alter table public.settings
  add column open_play_fee integer not null default 100 check (open_play_fee >= 0);

-- ---------------------------------------------------------------------------
-- types and tables
-- ---------------------------------------------------------------------------
create type public.open_play_level as enum ('all', 'beginner', 'intermediate', 'advanced');
create type public.open_play_status as enum ('scheduled', 'cancelled');
create type public.registration_status as enum (
  'pending_payment', 'pending_review', 'confirmed', 'rejected', 'expired', 'cancelled'
);

create table public.open_plays (
  id            uuid primary key default gen_random_uuid(),
  -- the court reservation; null once the session is cancelled (the block is deleted)
  block_id      uuid unique references public.bookings (id) on delete set null,
  start_at      timestamptz not null,
  end_at        timestamptz not null,
  hours         integer not null check (hours >= 1),
  level         public.open_play_level not null default 'all',
  note          text check (note is null or char_length(note) between 1 and 300),
  fee           integer not null check (fee >= 0),          -- for new registrations
  max_players   integer check (max_players is null or max_players between 2 and 100),  -- null = no limit
  status        public.open_play_status not null default 'scheduled',
  created_by    uuid references public.profiles (id) on delete set null,
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint open_plays_on_hour check (extract(epoch from start_at) % 3600 = 0),
  constraint open_plays_end check (end_at = start_at + make_interval(hours => hours)),
  constraint open_plays_cancelled check ((status = 'cancelled') = (cancelled_at is not null)),
  constraint open_plays_block check (status = 'cancelled' or block_id is not null)
);

comment on table public.open_plays is 'Open-play sessions posted by the owner. Read through open_play_feed(); the owner reads the table.';

create index open_plays_start_at_idx on public.open_plays (start_at);

create table public.open_play_registrations (
  id                    uuid primary key default gen_random_uuid(),
  ref_code              text not null unique check (ref_code ~ '^DND-[2-9A-HJ-NP-Z]{5}$'),
  open_play_id          uuid not null references public.open_plays (id) on delete cascade,
  user_id               uuid not null references public.profiles (id) on delete cascade,
  -- snapshot from the profile when registering (the owner's view; never public)
  player_name           text not null check (char_length(player_name) between 1 and 100),
  contact_phone         text not null check (contact_phone ~ '^\+639[0-9]{9}$'),
  contact_email         text,
  fee                   integer not null check (fee >= 0),   -- copied from the session
  status                public.registration_status not null default 'pending_payment',
  hold_expires_at       timestamptz,
  payment_proof_path    text,                               -- payment-proofs/<registration id>/…
  payment_submitted_at  timestamptz,
  reviewed_by           uuid references public.profiles (id) on delete set null,
  reviewed_at           timestamptz,
  reject_reason         text check (reject_reason is null or char_length(reject_reason) <= 500),
  cancelled_by          public.booking_actor,
  cancelled_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint registrations_hold check (status <> 'pending_payment' or hold_expires_at is not null),
  constraint registrations_cancelled check ((status = 'cancelled') = (cancelled_at is not null and cancelled_by is not null))
);

comment on table public.open_play_registrations is 'Players registered for open play. Players read their own rows; the owner reads all. Writes only through functions.';

-- one live registration per player per session
create unique index registrations_one_live_per_player
  on public.open_play_registrations (open_play_id, user_id)
  where status in ('pending_payment', 'pending_review', 'confirmed');
create index registrations_open_play_idx on public.open_play_registrations (open_play_id);
create index registrations_user_idx on public.open_play_registrations (user_id);
create index registrations_status_idx on public.open_play_registrations (status);
create index registrations_hold_idx on public.open_play_registrations (hold_expires_at) where status = 'pending_payment';

create trigger open_plays_set_updated_at
  before update on public.open_plays
  for each row execute function public.set_updated_at();
create trigger registrations_set_updated_at
  before update on public.open_play_registrations
  for each row execute function public.set_updated_at();

-- refunds: a booking's OR a registration's
alter table public.refunds alter column booking_id drop not null;
alter table public.refunds
  add column registration_id uuid references public.open_play_registrations (id) on delete cascade,
  add constraint refunds_one_target check (num_nonnulls(booking_id, registration_id) = 1);
create unique index refunds_one_live_per_registration on public.refunds (registration_id) where status <> 'declined';
create index refunds_registration_id_idx on public.refunds (registration_id) where registration_id is not null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.open_plays enable row level security;
alter table public.open_play_registrations enable row level security;

revoke all on public.open_plays from anon, authenticated;
revoke all on public.open_play_registrations from anon, authenticated;
grant select on public.open_plays to authenticated;
grant select on public.open_play_registrations to authenticated;
grant all on public.open_plays, public.open_play_registrations to service_role;

create policy "open_plays: owner reads"
  on public.open_plays for select
  to authenticated
  using ((select private.is_owner()));

create policy "registrations: read own or owner"
  on public.open_play_registrations for select
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));

drop policy "refunds: read own or owner" on public.refunds;
create policy "refunds: read own or owner"
  on public.refunds for select
  to authenticated
  using (
    (select private.is_owner())
    or exists (
      select 1 from public.bookings b
      where b.id = refunds.booking_id and b.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.open_play_registrations g
      where g.id = refunds.registration_id and g.user_id = (select auth.uid())
    )
  );

-- storage: a registration's receipt and refund screenshot sit under <registration id>/
create policy "payment-proofs: open play player reads own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and exists (
      select 1 from public.open_play_registrations g
      where g.id::text = (storage.foldername(name))[1]
        and g.user_id = (select auth.uid())
    )
  );

create policy "refund-proofs: open play player reads own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'refund-proofs'
    and exists (
      select 1 from public.open_play_registrations g
      where g.id::text = (storage.foldername(name))[1]
        and g.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- private helpers
-- ---------------------------------------------------------------------------

-- "Maria Clara Santos" → "Maria S."; a single name stays as it is.
create or replace function private.public_player_name(p_full_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when btrim(coalesce(p_full_name, '')) = '' then 'Player'
    when array_length(parts, 1) = 1 then parts[1]
    else parts[1] || ' ' || upper(left(parts[array_length(parts, 1)], 1)) || '.'
  end
  from (select regexp_split_to_array(btrim(coalesce(p_full_name, '')), '\s+') as parts) x
  where true;
$$;

-- Spots a session has taken right now.
create or replace function private.open_play_taken(p_open_play_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.open_play_registrations g
  where g.open_play_id = p_open_play_id
    and (g.status in ('pending_review', 'confirmed')
         or (g.status = 'pending_payment' and g.hold_expires_at > now()));
$$;

-- Validates a session's hours like owner blocks (on the hour, not past, inside opening hours).
create or replace function private.check_session_hours(p_start_at timestamptz, p_hours integer)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_settings    public.settings;
  v_local_start timestamp;
  v_local_end   timestamp;
begin
  select * into v_settings from public.settings where id;
  if p_hours is null or p_hours < 1 then
    raise exception 'invalid_hours' using errcode = 'P0001';
  end if;
  if p_start_at is null or p_start_at <> date_trunc('hour', p_start_at) then
    raise exception 'not_on_the_hour' using errcode = 'P0001';
  end if;
  if p_start_at < date_trunc('hour', now()) then
    raise exception 'in_the_past' using errcode = 'P0001';
  end if;
  v_local_start := p_start_at at time zone 'Asia/Manila';
  v_local_end := v_local_start + make_interval(hours => p_hours);
  if extract(hour from v_local_start) < v_settings.open_hour
     or v_local_end > v_local_start::date + make_interval(hours => v_settings.close_hour) then
    raise exception 'outside_opening_hours' using errcode = 'P0001';
  end if;
end;
$$;

-- Common field checks for create / update.
create or replace function private.check_session_fields(p_note text, p_fee integer, p_max_players integer)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_note is not null and char_length(p_note) > 300 then
    raise exception 'invalid_note' using errcode = 'P0001';
  end if;
  if p_fee is not null and (p_fee < 0 or p_fee > 100000) then
    raise exception 'invalid_fee' using errcode = 'P0001';
  end if;
  if p_max_players is not null and (p_max_players < 2 or p_max_players > 100) then
    raise exception 'invalid_limit' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function private.public_player_name(text) from public, anon, authenticated;
revoke all on function private.open_play_taken(uuid) from public, anon, authenticated;
revoke all on function private.check_session_hours(timestamptz, integer) from public, anon, authenticated;
revoke all on function private.check_session_fields(text, integer, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- expiry (replaces Phase 2): booking holds and registration holds
-- ---------------------------------------------------------------------------
create or replace function private.expire_overdue_holds()
returns integer
language sql
security definer
set search_path = ''
as $$
  with b as (
    update public.bookings
       set status = 'expired'
     where status = 'pending_payment'
       and hold_expires_at <= now()
    returning 1
  ),
  g as (
    update public.open_play_registrations
       set status = 'expired'
     where status = 'pending_payment'
       and hold_expires_at <= now()
    returning 1
  )
  select ((select count(*) from b) + (select count(*) from g))::integer;
$$;

-- ---------------------------------------------------------------------------
-- admin_remove_block (replaces Phase 3): an open play's block goes with its session
-- ---------------------------------------------------------------------------
create or replace function public.admin_remove_block(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := private.require_owner();
begin
  if exists (select 1 from public.open_plays where block_id = p_booking_id) then
    raise exception 'open_play_block' using errcode = 'P0001';
  end if;
  delete from public.bookings where id = p_booking_id and kind = 'block';
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- owner: create / update / cancel a session
-- ---------------------------------------------------------------------------
create or replace function public.admin_create_open_play(
  p_start_at    timestamptz,
  p_hours       integer,
  p_level       public.open_play_level default 'all',
  p_note        text default null,
  p_fee         integer default null,     -- null = settings.open_play_fee
  p_max_players integer default null      -- null = no limit
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner    uuid := private.require_owner();
  v_note     text := nullif(btrim(p_note), '');
  v_fee      integer;
  v_block    uuid;
  v_ref      text;
  v_attempts integer := 0;
  v_id       uuid;
begin
  perform private.expire_overdue_holds();
  perform private.check_session_hours(p_start_at, p_hours);
  perform private.check_session_fields(v_note, p_fee, p_max_players);
  if p_level is null then
    raise exception 'invalid_level' using errcode = 'P0001';
  end if;
  v_fee := coalesce(p_fee, (select open_play_fee from public.settings where id));

  loop
    v_ref := private.random_ref_code();
    begin
      insert into public.bookings (ref_code, kind, start_at, end_at, hours, status, block_note)
      values (v_ref, 'block', p_start_at, p_start_at + make_interval(hours => p_hours), p_hours, 'blocked', 'Open play')
      returning id into v_block;
      exit;
    exception
      when exclusion_violation then
        raise exception 'slot_taken' using errcode = 'P0001';
      when unique_violation then
        v_attempts := v_attempts + 1;
        if v_attempts >= 5 then
          raise;
        end if;
    end;
  end loop;

  insert into public.open_plays (block_id, start_at, end_at, hours, level, note, fee, max_players, created_by)
  values (v_block, p_start_at, p_start_at + make_interval(hours => p_hours), p_hours, p_level, v_note, v_fee, p_max_players, v_owner)
  returning id into v_id;
  return v_id;
end;
$$;

-- Level, note, fee (new registrations) and the limit can change any time; the limit
-- not below the spots taken. Date/time (p_start_at + p_hours, both or neither) only
-- while nobody holds a spot; the court block moves with it.
create or replace function public.admin_update_open_play(
  p_open_play_id uuid,
  p_level        public.open_play_level,
  p_note         text,
  p_fee          integer,
  p_max_players  integer,
  p_start_at     timestamptz default null,
  p_hours        integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := private.require_owner();
  v_note  text := nullif(btrim(p_note), '');
  v_taken integer;
  s public.open_plays;
begin
  perform private.expire_overdue_holds();
  select * into s from public.open_plays where id = p_open_play_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if s.status = 'cancelled' then
    raise exception 'open_play_cancelled' using errcode = 'P0001';
  end if;
  if s.end_at <= now() then
    raise exception 'open_play_over' using errcode = 'P0001';
  end if;
  if p_level is null then
    raise exception 'invalid_level' using errcode = 'P0001';
  end if;
  if p_fee is null then
    raise exception 'invalid_fee' using errcode = 'P0001';
  end if;
  perform private.check_session_fields(v_note, p_fee, p_max_players);

  v_taken := private.open_play_taken(s.id);
  if p_max_players is not null and p_max_players < v_taken then
    raise exception 'limit_below_taken' using errcode = 'P0001', detail = v_taken::text;
  end if;

  if (p_start_at is null) <> (p_hours is null) then
    raise exception 'invalid_hours' using errcode = 'P0001';
  end if;
  if p_start_at is not null and (p_start_at <> s.start_at or p_hours <> s.hours) then
    if v_taken > 0 then
      raise exception 'has_registrations' using errcode = 'P0001', detail = v_taken::text;
    end if;
    perform private.check_session_hours(p_start_at, p_hours);
    begin
      update public.bookings
         set start_at = p_start_at, end_at = p_start_at + make_interval(hours => p_hours), hours = p_hours
       where id = s.block_id;
    exception
      when exclusion_violation then
        raise exception 'slot_taken' using errcode = 'P0001';
    end;
    update public.open_plays
       set start_at = p_start_at, end_at = p_start_at + make_interval(hours => p_hours), hours = p_hours
     where id = s.id;
  end if;

  update public.open_plays
     set level = p_level, note = v_note, fee = p_fee, max_players = p_max_players
   where id = s.id;
end;
$$;

-- Cancels the session: the court opens up, unpaid registrations are cancelled,
-- paid ones (waiting for review or confirmed) get a full refund to the player's
-- phone number on file (Refunds → To send). Returns how many refunds were made.
create or replace function public.admin_cancel_open_play(p_open_play_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner   uuid := private.require_owner();
  v_refunds integer := 0;
  s public.open_plays;
  g public.open_play_registrations;
begin
  perform private.expire_overdue_holds();
  select * into s from public.open_plays where id = p_open_play_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if s.status = 'cancelled' then
    raise exception 'open_play_cancelled' using errcode = 'P0001';
  end if;

  for g in
    select * from public.open_play_registrations
    where open_play_id = s.id and status in ('pending_payment', 'pending_review', 'confirmed')
    for update
  loop
    update public.open_play_registrations
       set status = 'cancelled', cancelled_by = 'owner', cancelled_at = now()
     where id = g.id;
    if g.status <> 'pending_payment' then
      -- a ₱0 refund is complete at once (nothing to send)
      insert into public.refunds (registration_id, cancel_fee, refund_amount, gcash_name, gcash_number, status,
                                  decided_by, decided_at, completed_by, completed_at)
      values (g.id, 0, g.fee, left(g.player_name, 100),
              case when g.fee > 0 then g.contact_phone end,
              case when g.fee > 0 then 'approved' else 'completed' end::public.refund_status,
              v_owner, now(),
              case when g.fee = 0 then v_owner end,
              case when g.fee = 0 then now() end);
      v_refunds := v_refunds + 1;
    end if;
  end loop;

  update public.open_plays set status = 'cancelled', cancelled_at = now(), block_id = null where id = s.id;
  delete from public.bookings where id = s.block_id;
  return v_refunds;
end;
$$;

-- ---------------------------------------------------------------------------
-- owner: accept / reject a registration's payment
-- ---------------------------------------------------------------------------
create or replace function public.admin_approve_registration(p_registration_id uuid)
returns public.registration_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := private.require_owner();
  g public.open_play_registrations;
begin
  select * into g from public.open_play_registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if g.status <> 'pending_review' then
    raise exception 'not_pending_review' using errcode = 'P0001', detail = g.status::text;
  end if;
  update public.open_play_registrations
     set status = 'confirmed', reviewed_by = v_owner, reviewed_at = now(), reject_reason = null
   where id = g.id;
  return 'confirmed'::public.registration_status;
end;
$$;

create or replace function public.admin_reject_registration(p_registration_id uuid, p_reason text)
returns public.registration_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner  uuid := private.require_owner();
  v_reason text := nullif(btrim(p_reason), '');
  g public.open_play_registrations;
begin
  if v_reason is null or char_length(v_reason) > 500 then
    raise exception 'invalid_reason' using errcode = 'P0001';
  end if;
  select * into g from public.open_play_registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if g.status <> 'pending_review' then
    raise exception 'not_pending_review' using errcode = 'P0001', detail = g.status::text;
  end if;
  update public.open_play_registrations
     set status = 'rejected', reviewed_by = v_owner, reviewed_at = now(), reject_reason = v_reason
   where id = g.id;
  return 'rejected'::public.registration_status;
end;
$$;

-- ---------------------------------------------------------------------------
-- public: sessions and players
-- ---------------------------------------------------------------------------
-- Upcoming (not yet ended) scheduled sessions, soonest first; or one session by
-- id (also when it's over or cancelled, so a shared link explains itself).
-- my_* columns describe the signed-in caller's live registration, if any.
create or replace function public.open_play_feed(p_open_play_id uuid default null)
returns table (
  id               uuid,
  start_at         timestamptz,
  end_at           timestamptz,
  hours            integer,
  level            public.open_play_level,
  note             text,
  fee              integer,
  max_players      integer,
  taken            integer,
  confirmed        integer,
  status           public.open_play_status,
  is_open          boolean,       -- registration open: scheduled, not started, not full
  my_registration  uuid,
  my_status        public.registration_status,
  my_hold_expires  timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
begin
  return query
  select s.id, s.start_at, s.end_at, s.hours, s.level, s.note, s.fee, s.max_players,
         t.taken, t.confirmed, s.status,
         (s.status = 'scheduled' and s.start_at > now() and (s.max_players is null or t.taken < s.max_players)),
         m.id, m.status, m.hold_expires_at
  from public.open_plays s
  cross join lateral (
    select count(*) filter (where g.status in ('pending_review', 'confirmed')
                              or (g.status = 'pending_payment' and g.hold_expires_at > now()))::integer as taken,
           count(*) filter (where g.status = 'confirmed')::integer as confirmed
    from public.open_play_registrations g
    where g.open_play_id = s.id
  ) t
  left join lateral (
    select g.id, g.status, g.hold_expires_at
    from public.open_play_registrations g
    where v_uid is not null and g.open_play_id = s.id and g.user_id = v_uid
      and (g.status in ('pending_review', 'confirmed') or (g.status = 'pending_payment' and g.hold_expires_at > now()))
    limit 1
  ) m on true
  where case
    when p_open_play_id is not null then s.id = p_open_play_id
    else s.status = 'scheduled' and s.end_at > now()
  end
  order by s.start_at, s.id;
end;
$$;

-- Confirmed players of a session, in the order they registered, as "Maria S.".
create or replace function public.open_play_players(p_open_play_id uuid)
returns table (player text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select private.public_player_name(p.full_name), g.user_id = auth.uid()
  from public.open_play_registrations g
  join public.profiles p on p.id = g.user_id
  where g.open_play_id = p_open_play_id and g.status = 'confirmed'
  order by g.created_at, g.id;
$$;

-- ---------------------------------------------------------------------------
-- players: register, upload the receipt, cancel while unpaid
-- ---------------------------------------------------------------------------
create or replace function public.register_open_play(p_open_play_id uuid)
returns table (registration_id uuid, ref_code text, fee integer, hold_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid      uuid := auth.uid();
  v_hold     timestamptz;
  v_ref      text;
  v_attempts integer := 0;
  v_id       uuid;
  s public.open_plays;
  p public.profiles;
begin
  if v_uid is null then
    raise exception 'not_signed_in' using errcode = 'P0001';
  end if;
  select * into p from public.profiles where id = v_uid;
  if p.full_name is null or p.phone is null then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  end if;

  perform private.expire_overdue_holds();
  -- lock the session so two players can't take the last spot at once
  select * into s from public.open_plays where id = p_open_play_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if s.status = 'cancelled' then
    raise exception 'open_play_cancelled' using errcode = 'P0001';
  end if;
  if s.start_at <= now() then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.open_play_registrations g
    where g.open_play_id = s.id and g.user_id = v_uid and g.status in ('pending_payment', 'pending_review', 'confirmed')
  ) then
    raise exception 'already_registered' using errcode = 'P0001';
  end if;
  if s.max_players is not null and private.open_play_taken(s.id) >= s.max_players then
    raise exception 'full' using errcode = 'P0001';
  end if;

  v_hold := now() + make_interval(mins => (select hold_minutes from public.settings where id));
  loop
    v_ref := private.random_ref_code();
    begin
      insert into public.open_play_registrations (ref_code, open_play_id, user_id, player_name, contact_phone, contact_email, fee, status, hold_expires_at)
      values (v_ref, s.id, v_uid, p.full_name, p.phone, p.email, s.fee, 'pending_payment', v_hold)
      returning id into v_id;
      exit;
    exception
      when unique_violation then
        v_attempts := v_attempts + 1;
        if v_attempts >= 5 then
          raise;
        end if;
    end;
  end loop;

  return query select v_id, v_ref, s.fee, v_hold;
end;
$$;

create or replace function public.check_registration_upload(p_registration_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g public.open_play_registrations;
begin
  select * into g from public.open_play_registrations where id = p_registration_id;
  if not found or auth.uid() is null or g.user_id <> auth.uid() then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if g.status <> 'pending_payment' then
    raise exception 'not_awaiting_payment' using errcode = 'P0001';
  end if;
  if g.hold_expires_at <= now() then
    raise exception 'hold_expired' using errcode = 'P0001';
  end if;
  return true;
end;
$$;

-- Same 2-minute grace as bookings for an upload that finishes just after the deadline.
create or replace function public.submit_registration_proof(p_registration_id uuid, p_path text)
returns public.registration_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.open_play_registrations;
begin
  select * into g from public.open_play_registrations where id = p_registration_id for update;
  if not found or auth.uid() is null or g.user_id <> auth.uid() then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if g.status = 'expired' or (g.status = 'pending_payment' and g.hold_expires_at + interval '2 minutes' <= now()) then
    raise exception 'hold_expired' using errcode = 'P0001';
  end if;
  if g.status <> 'pending_payment' then
    raise exception 'not_awaiting_payment' using errcode = 'P0001';
  end if;
  if p_path is null or p_path !~ ('^' || g.id::text || '/[A-Za-z0-9._-]{1,100}$') then
    raise exception 'invalid_path' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_path) then
    raise exception 'proof_missing' using errcode = 'P0001';
  end if;

  update public.open_play_registrations
     set status = 'pending_review', payment_proof_path = p_path, payment_submitted_at = now()
   where id = g.id;
  return 'pending_review'::public.registration_status;
end;
$$;

create or replace function public.cancel_registration(p_registration_id uuid)
returns public.registration_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.open_play_registrations;
begin
  select * into g from public.open_play_registrations where id = p_registration_id for update;
  if not found or auth.uid() is null or g.user_id <> auth.uid() then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if g.status <> 'pending_payment' then
    raise exception 'not_awaiting_payment' using errcode = 'P0001';
  end if;
  update public.open_play_registrations
     set status = 'cancelled', cancelled_by = 'customer', cancelled_at = now()
   where id = g.id;
  return 'cancelled'::public.registration_status;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_complete_refund (replaces Phase 4): the screenshot sits under the
-- booking's or the registration's folder in refund-proofs.
-- ---------------------------------------------------------------------------
create or replace function public.admin_complete_refund(p_refund_id uuid, p_proof_path text)
returns public.refund_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := private.require_owner();
  r public.refunds;
begin
  select * into r from public.refunds where id = p_refund_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if r.status <> 'approved' then
    raise exception 'not_approved' using errcode = 'P0001', detail = r.status::text;
  end if;
  if p_proof_path is null
     or p_proof_path !~ ('^' || coalesce(r.booking_id, r.registration_id)::text || '/[A-Za-z0-9._-]{1,100}$') then
    raise exception 'invalid_path' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'refund-proofs' and o.name = p_proof_path) then
    raise exception 'proof_missing' using errcode = 'P0001';
  end if;

  update public.refunds
     set status = 'completed', refund_proof_path = p_proof_path,
         completed_by = v_owner, completed_at = now(), gcash_number = null
   where id = r.id;

  return 'completed'::public.refund_status;
end;
$$;

-- ---------------------------------------------------------------------------
-- privileges
-- ---------------------------------------------------------------------------
revoke all on function public.admin_create_open_play(timestamptz, integer, public.open_play_level, text, integer, integer) from public, anon;
revoke all on function public.admin_update_open_play(uuid, public.open_play_level, text, integer, integer, timestamptz, integer) from public, anon;
revoke all on function public.admin_cancel_open_play(uuid) from public, anon;
revoke all on function public.admin_approve_registration(uuid) from public, anon;
revoke all on function public.admin_reject_registration(uuid, text) from public, anon;
revoke all on function public.register_open_play(uuid) from public, anon;
revoke all on function public.check_registration_upload(uuid) from public, anon;
revoke all on function public.submit_registration_proof(uuid, text) from public, anon;
revoke all on function public.cancel_registration(uuid) from public, anon;
revoke all on function public.open_play_feed(uuid) from public;
revoke all on function public.open_play_players(uuid) from public;

grant execute on function public.admin_create_open_play(timestamptz, integer, public.open_play_level, text, integer, integer) to authenticated, service_role;
grant execute on function public.admin_update_open_play(uuid, public.open_play_level, text, integer, integer, timestamptz, integer) to authenticated, service_role;
grant execute on function public.admin_cancel_open_play(uuid) to authenticated, service_role;
grant execute on function public.admin_approve_registration(uuid) to authenticated, service_role;
grant execute on function public.admin_reject_registration(uuid, text) to authenticated, service_role;
grant execute on function public.register_open_play(uuid) to authenticated, service_role;
grant execute on function public.check_registration_upload(uuid) to authenticated, service_role;
grant execute on function public.submit_registration_proof(uuid, text) to authenticated, service_role;
grant execute on function public.cancel_registration(uuid) to authenticated, service_role;
grant execute on function public.open_play_feed(uuid) to anon, authenticated, service_role;
grant execute on function public.open_play_players(uuid) to anon, authenticated, service_role;
