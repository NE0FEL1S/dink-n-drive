-- Phase 8 part D · a player's own open-play registrations (My bookings, SPEC §13)
--
--   my_open_play_registrations()   signed in   the caller's registrations with their session
--                                              and the refund of a cancelled session, if any
--
-- open_plays stays owner-only (RLS); this hands a player just their sessions' public details.
-- An unpaid hold past its deadline shows as expired, like my_bookings.

create or replace function public.my_open_play_registrations()
returns table (
  id               uuid,
  ref_code         text,
  status           public.registration_status,
  fee              integer,
  hold_expires_at  timestamptz,
  reject_reason    text,
  created_at       timestamptz,
  open_play_id     uuid,
  start_at         timestamptz,
  end_at           timestamptz,
  hours            integer,
  level            public.open_play_level,
  session_status   public.open_play_status,
  refund_status    public.refund_status,
  refund_amount    integer,
  has_refund_proof boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.ref_code,
         case when g.status = 'pending_payment' and g.hold_expires_at <= now() then 'expired'::public.registration_status else g.status end,
         g.fee, g.hold_expires_at, g.reject_reason, g.created_at,
         s.id, s.start_at, s.end_at, s.hours, s.level, s.status,
         r.status, r.refund_amount, r.refund_proof_path is not null
  from public.open_play_registrations g
  join public.open_plays s on s.id = g.open_play_id
  left join lateral (
    select x.status, x.refund_amount, x.refund_proof_path
    from public.refunds x
    where x.registration_id = g.id
    order by x.created_at desc
    limit 1
  ) r on true
  where g.user_id = auth.uid()
  order by s.start_at desc, g.created_at desc;
$$;

revoke all on function public.my_open_play_registrations() from public, anon;
grant execute on function public.my_open_play_registrations() to authenticated, service_role;
