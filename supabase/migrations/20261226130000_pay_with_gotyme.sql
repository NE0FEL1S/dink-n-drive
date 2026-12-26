-- Customers choose GCash or GoTyme when they pay. The owner uploads one QR for each, and each
-- receipt remembers which one was used, so the owner knows which app to check.
-- Existing receipts have no payment_method: they were all paid by GCash.

alter table public.settings add column gotyme_qr_path text;  -- object path in the site-assets bucket

alter table public.bookings
  add column payment_method text check (payment_method in ('gcash', 'gotyme'));
alter table public.open_play_registrations
  add column payment_method text check (payment_method in ('gcash', 'gotyme'));

-- ---------------------------------------------------------------------------
-- submit_payment_proof / submit_registration_proof: as before, plus p_method.
-- It defaults to 'gcash', so a site version that doesn't send it keeps working.
-- (Dropped first: a new parameter would otherwise make a second function.)
-- ---------------------------------------------------------------------------
drop function public.submit_payment_proof(uuid, text, text);
create function public.submit_payment_proof(
  p_booking_id  uuid,
  p_path        text,
  p_guest_token text default null,
  p_method      text default 'gcash'
)
returns public.booking_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := private.guest_token_hash(p_guest_token);
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if not found or not private.owns_booking(b.user_id, b.guest_token_hash, auth.uid(), v_hash) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if b.status = 'expired' or (b.status = 'pending_payment' and b.hold_expires_at + interval '2 minutes' <= now()) then
    raise exception 'hold_expired' using errcode = 'P0001';
  end if;
  if b.status <> 'pending_payment' then
    raise exception 'not_awaiting_payment' using errcode = 'P0001';
  end if;
  if p_method is null or p_method not in ('gcash', 'gotyme') then
    raise exception 'invalid_method' using errcode = 'P0001';
  end if;
  if p_path is null or p_path !~ ('^' || b.id::text || '/[A-Za-z0-9._-]{1,100}$') then
    raise exception 'invalid_path' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_path) then
    raise exception 'proof_missing' using errcode = 'P0001';
  end if;

  update public.bookings
     set status = 'pending_review',
         payment_method = p_method,
         payment_proof_path = p_path,
         payment_submitted_at = now()
   where id = b.id;

  return 'pending_review'::public.booking_status;
end;
$$;

drop function public.submit_registration_proof(uuid, text);
create function public.submit_registration_proof(
  p_registration_id uuid,
  p_path            text,
  p_method          text default 'gcash'
)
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
  if p_method is null or p_method not in ('gcash', 'gotyme') then
    raise exception 'invalid_method' using errcode = 'P0001';
  end if;
  if p_path is null or p_path !~ ('^' || g.id::text || '/[A-Za-z0-9._-]{1,100}$') then
    raise exception 'invalid_path' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_path) then
    raise exception 'proof_missing' using errcode = 'P0001';
  end if;

  update public.open_play_registrations
     set status = 'pending_review', payment_method = p_method, payment_proof_path = p_path, payment_submitted_at = now()
   where id = g.id;
  return 'pending_review'::public.registration_status;
end;
$$;

revoke all on function public.submit_payment_proof(uuid, text, text, text) from public;
grant execute on function public.submit_payment_proof(uuid, text, text, text) to anon, authenticated, service_role;
revoke all on function public.submit_registration_proof(uuid, text, text) from public, anon;
grant execute on function public.submit_registration_proof(uuid, text, text) to authenticated, service_role;

notify pgrst, 'reload schema';
