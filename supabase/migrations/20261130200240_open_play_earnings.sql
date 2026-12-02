-- Phase 8 part E · open-play fees in the earnings (SPEC §9, §13)
--
-- Accepted open-play fees count as earnings ("Open play fees") on the session's play date,
-- like bookings: a confirmed registration counts; one cancelled by the owner was refunded in
-- full and doesn't. Payments waiting for review include open-play receipts.
--
--   admin_summary(from, to)          + open_play_fees, open_play_players (fees are in total_earnings);
--                                    pending_review and refunds include open play
--   admin_daily_earnings(from, to)   + open_play_fees per day (in earnings)
--   admin_customers(...)             total_spent includes confirmed open-play fees; + open_plays (count)
--
-- The return types change, so each function is dropped and created again.

drop function public.admin_summary(date, date);
drop function public.admin_daily_earnings(date, date);
drop function public.admin_customers(text, text, integer, integer);

-- ---------------------------------------------------------------------------
-- admin_summary
-- ---------------------------------------------------------------------------
create function public.admin_summary(p_from date, p_to date)
returns table (
  total_earnings        integer,
  court_revenue         integer,
  paddle_revenue        integer,
  cancel_fees           integer,
  refunds               integer,
  bookings              integer,
  hours                 integer,
  pending_review        integer,
  pending_review_amount integer,
  open_play_fees        integer,
  open_play_players     integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner uuid := private.require_owner();
  v_from  timestamptz;
  v_to    timestamptz;
begin
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'invalid_range' using errcode = 'P0001';
  end if;
  v_from := p_from::timestamp at time zone 'Asia/Manila';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Manila';

  return query
  with in_range as (
    select b.*
    from public.bookings b
    where b.kind = 'customer' and b.start_at >= v_from and b.start_at < v_to
  ),
  counted as (
    select * from in_range b
    where b.status = 'confirmed'
       or (b.status = 'cancel_requested' and b.status_before_request = 'confirmed')
  ),
  regs as (
    select g.id, g.status, g.fee
    from public.open_play_registrations g
    join public.open_plays s on s.id = g.open_play_id
    where s.start_at >= v_from and s.start_at < v_to
  ),
  done_refunds as (
    select r.cancel_fee, r.refund_amount, b.cancelled_by
    from public.refunds r
    join in_range b on b.id = r.booking_id
    where r.status = 'completed'
  ),
  c as (
    select coalesce(sum(court_fee), 0)::integer as court,
           coalesce(sum(paddle_fee), 0)::integer as paddle,
           count(*)::integer as n,
           coalesce(sum(counted.hours), 0)::integer as h
    from counted
  ),
  f as (
    select coalesce(sum(cancel_fee) filter (where cancelled_by = 'customer'), 0)::integer as fees,
           coalesce(sum(refund_amount), 0)::integer as refunded
    from done_refunds
  ),
  o as (
    select coalesce(sum(fee) filter (where status = 'confirmed'), 0)::integer as fees,
           (count(*) filter (where status = 'confirmed'))::integer as players,
           (count(*) filter (where status = 'pending_review'))::integer as waiting,
           coalesce(sum(fee) filter (where status = 'pending_review'), 0)::integer as waiting_amount
    from regs
  ),
  orf as (
    select coalesce(sum(r.refund_amount), 0)::integer as refunded
    from public.refunds r
    join regs on regs.id = r.registration_id
    where r.status = 'completed'
  ),
  p as (
    select count(*)::integer as n, coalesce(sum(total), 0)::integer as amount
    from in_range
    where status = 'pending_review'
       or (status = 'cancel_requested' and status_before_request = 'pending_review')
  )
  select c.court + c.paddle + f.fees + o.fees, c.court, c.paddle, f.fees, f.refunded + orf.refunded, c.n, c.h,
         p.n + o.waiting, p.amount + o.waiting_amount, o.fees, o.players
  from c, f, o, orf, p;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_daily_earnings
-- ---------------------------------------------------------------------------
create function public.admin_daily_earnings(p_from date, p_to date)
returns table (
  day            date,
  earnings       integer,
  court_revenue  integer,
  paddle_revenue integer,
  cancel_fees    integer,
  bookings       integer,
  hours          integer,
  open_play_fees integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner uuid := private.require_owner();
  v_from  timestamptz;
  v_to    timestamptz;
begin
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from >= 366 then
    raise exception 'invalid_range' using errcode = 'P0001';
  end if;
  v_from := p_from::timestamp at time zone 'Asia/Manila';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Manila';

  return query
  with in_range as (
    select bk.*, (bk.start_at at time zone 'Asia/Manila')::date as play_day
    from public.bookings bk
    where bk.kind = 'customer' and bk.start_at >= v_from and bk.start_at < v_to
  ),
  counted as (
    select ir.play_day,
           count(*)::integer as n,
           sum(ir.hours)::integer as h,
           sum(ir.court_fee)::integer as court,
           sum(ir.paddle_fee)::integer as paddle
    from in_range ir
    where ir.status = 'confirmed'
       or (ir.status = 'cancel_requested' and ir.status_before_request = 'confirmed')
    group by ir.play_day
  ),
  fees as (
    select ir.play_day, sum(r.cancel_fee)::integer as fee
    from public.refunds r
    join in_range ir on ir.id = r.booking_id
    where r.status = 'completed' and ir.cancelled_by = 'customer'
    group by ir.play_day
  ),
  op as (
    select (s.start_at at time zone 'Asia/Manila')::date as play_day, sum(g.fee)::integer as fee
    from public.open_play_registrations g
    join public.open_plays s on s.id = g.open_play_id
    where g.status = 'confirmed' and s.start_at >= v_from and s.start_at < v_to
    group by 1
  )
  select d::date,
         coalesce(c.court, 0) + coalesce(c.paddle, 0) + coalesce(f.fee, 0) + coalesce(o.fee, 0),
         coalesce(c.court, 0),
         coalesce(c.paddle, 0),
         coalesce(f.fee, 0),
         coalesce(c.n, 0),
         coalesce(c.h, 0),
         coalesce(o.fee, 0)
  from generate_series(p_from, p_to, interval '1 day') as d
  left join counted c on c.play_day = d::date
  left join fees f on f.play_day = d::date
  left join op o on o.play_day = d::date
  order by d;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_customers: as in Phase 7, plus confirmed open-play sign-ups
-- ---------------------------------------------------------------------------
create function public.admin_customers(
  p_search text default null,
  p_sort   text default 'recent',
  p_limit  integer default 20,
  p_offset integer default 0
)
returns table (
  phone          text,
  name           text,
  email          text,
  accounts       jsonb,
  bookings       integer,
  guest_bookings integer,
  hours          integer,
  total_spent    integer,
  last_visit     timestamptz,
  next_visit     timestamptz,
  first_seen     timestamptz,
  total_count    integer,
  open_plays     integer       -- confirmed open-play sign-ups (Phase 8)
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner  uuid := private.require_owner();
  v_search text := lower(nullif(btrim(p_search), ''));
  v_digits text;
  v_sort   text := coalesce(nullif(btrim(p_sort), ''), 'recent');
begin
  if v_search is not null and char_length(v_search) > 100 then
    raise exception 'invalid_search' using errcode = 'P0001';
  end if;
  if v_sort not in ('recent', 'spent', 'bookings', 'name') then
    raise exception 'invalid_sort' using errcode = 'P0001';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 then
    raise exception 'invalid_page' using errcode = 'P0001';
  end if;

  -- phone search: digits only, a local "09…" becomes "639…" to match +639…
  v_digits := regexp_replace(coalesce(v_search, ''), '\D', '', 'g');
  if v_digits like '0%' then
    v_digits := '63' || substr(v_digits, 2);
  end if;
  if char_length(v_digits) < 3 then
    v_digits := null;
  end if;

  return query
  with
  b as (
    select bk.contact_phone as k,
           bk.user_id,
           bk.contact_name,
           bk.contact_email,
           bk.start_at,
           bk.created_at,
           bk.hours,
           (bk.status = 'confirmed'
             or (bk.status = 'cancel_requested' and bk.status_before_request = 'confirmed')) as counted,
           bk.court_fee + bk.paddle_fee as paid,
           coalesce((
             select sum(r.cancel_fee)
             from public.refunds r
             where r.booking_id = bk.id and r.status = 'completed' and bk.cancelled_by = 'customer'
           ), 0)::integer as fee_kept
    from public.bookings bk
    where bk.kind = 'customer' and bk.status <> 'expired' and bk.contact_phone is not null
  ),
  -- confirmed open-play sign-ups count like paid bookings (their fee is spent; Phase 8)
  op as (
    select g.contact_phone as k,
           g.user_id,
           g.player_name,
           g.contact_email,
           s.start_at,
           g.created_at,
           g.fee
    from public.open_play_registrations g
    join public.open_plays s on s.id = g.open_play_id
    where g.status = 'confirmed'
  ),
  acct as (
    select p.id,
           coalesce(p.phone, 'account:' || p.id::text) as k,
           p.full_name,
           p.email,
           p.created_at,
           exists (select 1 from auth.identities i where i.user_id = p.id and i.provider = 'email') as has_password
    from public.profiles p
    where p.role = 'customer'
  ),
  links as (
    select a.k, a.id from acct a
    union
    select b.k, b.user_id from b join acct a on a.id = b.user_id
    union
    select op.k, op.user_id from op join acct a on a.id = op.user_id
  ),
  stats as (
    select b.k,
           count(*) filter (where b.counted)::integer as n,
           count(*) filter (where b.counted and b.user_id is null)::integer as n_guest,
           coalesce(sum(b.hours) filter (where b.counted), 0)::integer as h,
           coalesce(sum(case when b.counted then b.paid else 0 end + b.fee_kept), 0)::integer as spent,
           max(b.start_at) filter (where b.counted and b.start_at <= now()) as last_at,
           min(b.start_at) filter (where b.counted and b.start_at > now()) as next_at,
           min(b.created_at) as first_at,
           (array_agg(b.contact_name order by b.created_at desc))[1] as latest_name,
           (array_agg(b.contact_email order by b.created_at desc))[1] as latest_email,
           string_agg(distinct lower(coalesce(b.contact_name, '') || ' ' || coalesce(b.contact_email, '')), ' ') as haystack
    from b
    group by b.k
  ),
  ops as (
    select op.k,
           count(*)::integer as n,
           sum(op.fee)::integer as fees,
           max(op.start_at) filter (where op.start_at <= now()) as last_at,
           min(op.start_at) filter (where op.start_at > now()) as next_at,
           min(op.created_at) as first_at,
           (array_agg(op.player_name order by op.created_at desc))[1] as latest_name,
           (array_agg(op.contact_email order by op.created_at desc))[1] as latest_email,
           string_agg(distinct lower(op.player_name || ' ' || coalesce(op.contact_email, '')), ' ') as haystack
    from op
    group by op.k
  ),
  acc as (
    select l.k,
           jsonb_agg(jsonb_build_object('id', a.id, 'name', a.full_name, 'email', a.email, 'can_reset', a.has_password)
                     order by a.created_at) as list,
           (array_agg(a.full_name order by a.created_at desc) filter (where a.full_name is not null))[1] as acc_name,
           (array_agg(a.email order by a.created_at desc) filter (where a.email is not null))[1] as acc_email,
           min(a.created_at) as first_at,
           string_agg(lower(coalesce(a.full_name, '') || ' ' || coalesce(a.email, '')), ' ') as haystack
    from links l
    join acct a on a.id = l.id
    group by l.k
  ),
  grp as (
    select stats.k from stats
    union
    select acc.k from acc
    union
    select ops.k from ops
  ),
  grp_rows as (
    select case when g.k like '+63%' then g.k end as r_phone,
           coalesce(acc.acc_name, s.latest_name, o.latest_name) as r_name,
           coalesce(acc.acc_email, s.latest_email, o.latest_email) as r_email,
           coalesce(acc.list, '[]'::jsonb) as r_accounts,
           coalesce(s.n, 0) as r_bookings,
           coalesce(s.n_guest, 0) as r_guest,
           coalesce(s.h, 0) as r_hours,
           coalesce(s.spent, 0) + coalesce(o.fees, 0) as r_spent,
           greatest(s.last_at, o.last_at) as r_last,
           least(s.next_at, o.next_at) as r_next,
           least(s.first_at, acc.first_at, o.first_at) as r_first,
           coalesce(o.n, 0) as r_open
    from grp g
    left join stats s on s.k = g.k
    left join acc on acc.k = g.k
    left join ops o on o.k = g.k
    where v_search is null
       or position(v_search in coalesce(s.haystack, '') || ' ' || coalesce(acc.haystack, '') || ' ' || coalesce(o.haystack, '')) > 0
       or (v_digits is not null and g.k like '+63%' and position(v_digits in substr(g.k, 2)) > 0)
  )
  select r.r_phone, r.r_name, r.r_email, r.r_accounts, r.r_bookings, r.r_guest, r.r_hours, r.r_spent,
         r.r_last, r.r_next, r.r_first,
         (count(*) over ())::integer,
         r.r_open
  from grp_rows r
  order by
    case when v_sort = 'spent' then r.r_spent end desc nulls last,
    case when v_sort = 'bookings' then r.r_bookings end desc nulls last,
    case when v_sort = 'name' then lower(r.r_name) end asc nulls last,
    greatest(r.r_last, r.r_next) desc nulls last,
    r.r_first desc nulls last,
    r.r_phone
  limit p_limit offset p_offset;
end;
$$;

revoke all on function public.admin_summary(date, date) from public, anon;
revoke all on function public.admin_daily_earnings(date, date) from public, anon;
revoke all on function public.admin_customers(text, text, integer, integer) from public, anon;
grant execute on function public.admin_summary(date, date) to authenticated, service_role;
grant execute on function public.admin_daily_earnings(date, date) to authenticated, service_role;
grant execute on function public.admin_customers(text, text, integer, integer) to authenticated, service_role;
