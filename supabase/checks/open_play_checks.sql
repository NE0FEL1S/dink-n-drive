-- Open play checks (Phase 8). Runs in one transaction and ROLLS BACK (leaves no data).
-- Run after the migration is applied:
--   npx supabase db query --remote --yes -o table -f supabase/checks/open_play_checks.sql
-- Settings are pinned inside the transaction (8 AM–midnight, 15-min hold, ₱100 open-play fee,
-- 365 days ahead). Sessions sit on days with nothing booked, ~330 days ahead.

begin;

create temp table _results (n serial, check_name text, ok boolean, detail text) on commit drop;
grant all on _results to anon, authenticated;
grant usage, select on sequence _results_n_seq to anon, authenticated;

create function pg_temp.chk(p_name text, p_ok boolean, p_detail text default null) returns void
language sql as $$ insert into _results (check_name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail) $$;

create function pg_temp.try(p_sql text) returns text
language plpgsql as $$
begin
  execute p_sql;
  return 'OK';
exception when others then
  return sqlerrm;
end $$;

create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end $$;
create function pg_temp.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Manila wall-clock hour h on day d
create function pg_temp.at(d date, h int) returns timestamptz
language sql immutable as $$ select (d + make_interval(hours => h))::timestamp at time zone 'Asia/Manila' $$;

-- a day ≥ p_from days ahead with nothing on it
create function pg_temp.free_day(p_from int) returns date
language sql as $$
  select x::date
  from generate_series((now() at time zone 'Asia/Manila')::date + p_from, (now() at time zone 'Asia/Manila')::date + p_from + 30, interval '1 day') x
  where not exists (
    select 1 from public.bookings b
    where b.status in ('pending_payment', 'pending_review', 'confirmed', 'cancel_requested', 'blocked')
      and b.start_at < ((x::date + 1)::timestamp at time zone 'Asia/Manila')
      and b.end_at > (x::date::timestamp at time zone 'Asia/Manila'))
  limit 1
$$;

update public.settings
   set open_hour = 8, close_hour = 24, hold_minutes = 15, open_play_fee = 100, max_advance_days = 365,
       hourly_rate = 250, paddle_fee = 50, max_unpaid_bookings = 5;

do $$
declare
  uo uuid := gen_random_uuid();   -- owner
  ua uuid := gen_random_uuid();   -- Ana Cruz
  ub uuid := gen_random_uuid();   -- Ben Lim
  uc uuid := gen_random_uuid();   -- Cy
  un uuid := gen_random_uuid();   -- no phone yet
  d  date := pg_temp.free_day(330);
  d2 date;
  s1 uuid; s2 uuid; s3 uuid; s0 uuid; s4 uuid; d3 date; sm record; e record; cu record;
  ga uuid; gb uuid; gc uuid; g0 uuid;
  r text; cnt int; v_status text; v_refund uuid;
  f record; g public.open_play_registrations; rf public.refunds; op public.open_plays;
begin
  d2 := pg_temp.free_day(345);
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values (uo, 'e2e+chk-op-owner@dinkndrive.test', 'authenticated', 'authenticated', '{"full_name":"Owner Op"}'),
         (ua, 'e2e+chk-op-ana@dinkndrive.test', 'authenticated', 'authenticated', '{"full_name":"Ana Maria Cruz"}'),
         (ub, 'e2e+chk-op-ben@dinkndrive.test', 'authenticated', 'authenticated', '{"full_name":"Ben Lim"}'),
         (uc, 'e2e+chk-op-cy@dinkndrive.test', 'authenticated', 'authenticated', '{"full_name":"Cy"}'),
         (un, 'e2e+chk-op-new@dinkndrive.test', 'authenticated', 'authenticated', '{"full_name":"New Person"}');
  update public.profiles set role = 'owner' where id = uo;
  update public.profiles set phone = '+639990008001' where id = ua;
  update public.profiles set phone = '+639990008002' where id = ub;
  update public.profiles set phone = '+639990008003' where id = uc;

  -- ---------------- helpers ----------------
  perform pg_temp.chk('short name: "Ana Maria Cruz" → "Ana C."', private.public_player_name('Ana Maria Cruz') = 'Ana C.', private.public_player_name('Ana Maria Cruz'));
  perform pg_temp.chk('short name: one word stays', private.public_player_name('Cy') = 'Cy', null);
  perform pg_temp.chk('short name: blank → "Player"', private.public_player_name('  ') = 'Player', null);

  -- ---------------- who may call ----------------
  perform pg_temp.as_anon();
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 2)', pg_temp.at(d, 10)));
  perform pg_temp.chk('anon cannot create a session', r like 'permission denied%', r);
  r := pg_temp.try(format('select * from public.register_open_play(%L)', gen_random_uuid()));
  perform pg_temp.chk('anon cannot register', r like 'permission denied%', r);
  r := pg_temp.try('select * from public.open_play_feed()');
  perform pg_temp.chk('anon can read the feed', r = 'OK', r);
  r := pg_temp.try('select * from public.open_plays');
  perform pg_temp.chk('anon cannot read the sessions table', r like 'permission denied%', r);

  perform pg_temp.as_user(ua);
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 2)', pg_temp.at(d, 10)));
  perform pg_temp.chk('customer create → not_owner', r = 'not_owner', r);
  r := pg_temp.try(format('select public.admin_cancel_open_play(%L)', gen_random_uuid()));
  perform pg_temp.chk('customer cancel → not_owner', r = 'not_owner', r);

  -- ---------------- create ----------------
  perform pg_temp.as_user(uo);
  s1 := public.admin_create_open_play(pg_temp.at(d, 18), 3, 'intermediate', '  Bring water  ', null, null);
  select * into op from public.open_plays where id = s1;
  perform pg_temp.chk('session: default fee from settings, no limit, trimmed note',
    op.fee = 100 and op.max_players is null and op.note = 'Bring water' and op.level = 'intermediate' and op.hours = 3, op.fee::text);
  perform pg_temp.chk('session blocks the court 6–9 PM',
    exists (select 1 from public.bookings b where b.id = op.block_id and b.kind = 'block' and b.block_note = 'Open play'
            and b.start_at = pg_temp.at(d, 18) and b.end_at = pg_temp.at(d, 21)), null);
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 1)', pg_temp.at(d, 20)));
  perform pg_temp.chk('overlapping session → slot_taken', r = 'slot_taken', r);
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 2)', pg_temp.at(d, 23)));
  perform pg_temp.chk('past midnight → outside_opening_hours', r = 'outside_opening_hours', r);
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 1)', pg_temp.at(d, 10) + interval '30 minutes'));
  perform pg_temp.chk('9:30 → not_on_the_hour', r = 'not_on_the_hour', r);
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 1)', pg_temp.at((now() at time zone 'Asia/Manila')::date - 1, 10)));
  perform pg_temp.chk('yesterday → in_the_past', r = 'in_the_past', r);
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 1, %L, null, null, 1)', pg_temp.at(d, 10), 'all'));
  perform pg_temp.chk('limit 1 → invalid_limit', r = 'invalid_limit', r);
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 1, %L, %L)', pg_temp.at(d, 10), 'all', repeat('x', 301)));
  perform pg_temp.chk('301-char note → invalid_note', r = 'invalid_note', r);
  r := pg_temp.try(format('select public.admin_create_open_play(%L, 1, %L, null, -1)', pg_temp.at(d, 10), 'all'));
  perform pg_temp.chk('negative fee → invalid_fee', r = 'invalid_fee', r);
  r := pg_temp.try(format('select public.admin_remove_block(%L)', op.block_id));
  perform pg_temp.chk('its court block can''t be removed alone → open_play_block', r = 'open_play_block', r);

  perform pg_temp.as_user(ub);
  r := pg_temp.try(format('select * from public.create_booking(%L, 1, false)', pg_temp.at(d, 19)));
  perform pg_temp.chk('a customer can''t book inside the session → slot_taken', r = 'slot_taken', r);

  -- ---------------- register (limit 2, ₱150) ----------------
  perform pg_temp.as_user(uo);
  s2 := public.admin_create_open_play(pg_temp.at(d, 8), 2, 'all', null, 150, 2);

  perform pg_temp.as_user(un);
  r := pg_temp.try(format('select * from public.register_open_play(%L)', s2));
  perform pg_temp.chk('no phone on the profile → profile_incomplete', r = 'profile_incomplete', r);

  perform pg_temp.as_user(ua);
  select registration_id into ga from public.register_open_play(s2);
  select * into g from public.open_play_registrations where id = ga;
  perform pg_temp.chk('Ana registers: unpaid with a 15-min hold, fee and contact copied',
    g.status = 'pending_payment' and g.fee = 150 and g.contact_phone = '+639990008001' and g.player_name = 'Ana Maria Cruz'
    and g.hold_expires_at between now() + interval '14 minutes' and now() + interval '16 minutes', g.status::text);
  r := pg_temp.try(format('select * from public.register_open_play(%L)', s2));
  perform pg_temp.chk('registering twice → already_registered', r = 'already_registered', r);
  select * into f from public.open_play_feed(s2);
  perform pg_temp.chk('feed: 1 of 2 taken, still open, Ana sees her unpaid spot',
    f.taken = 1 and f.is_open and f.my_status = 'pending_payment' and f.my_registration = ga, f.taken::text);

  perform pg_temp.as_user(ub);
  select registration_id into gb from public.register_open_play(s2);
  perform pg_temp.as_user(uc);
  r := pg_temp.try(format('select * from public.register_open_play(%L)', s2));
  perform pg_temp.chk('third player with 2 spots → full', r = 'full', r);
  select * into f from public.open_play_feed(s2);
  perform pg_temp.chk('feed: 2 of 2 taken → closed; Cy has no registration', f.taken = 2 and not f.is_open and f.my_status is null, f.taken::text);

  -- receipt
  perform pg_temp.as_admin();
  insert into storage.objects (bucket_id, name) values ('payment-proofs', ga::text || '/r.webp'), ('payment-proofs', gb::text || '/r.webp');
  perform pg_temp.as_user(ub);
  r := pg_temp.try(format('select public.check_registration_upload(%L)', ga));
  perform pg_temp.chk('Ben can''t upload for Ana → not_found', r = 'not_found', r);
  perform pg_temp.as_user(ua);
  r := pg_temp.try(format('select public.check_registration_upload(%L)', ga));
  perform pg_temp.chk('Ana may upload', r = 'OK', r);
  r := pg_temp.try(format('select public.submit_registration_proof(%L, %L)', ga, gb::text || '/r.webp'));
  perform pg_temp.chk('someone else''s folder → invalid_path', r = 'invalid_path', r);
  r := pg_temp.try(format('select public.submit_registration_proof(%L, %L)', ga, ga::text || '/missing.webp'));
  perform pg_temp.chk('file not uploaded → proof_missing', r = 'proof_missing', r);
  r := pg_temp.try(format('select public.submit_registration_proof(%L, %L, %L)', ga, ga::text || '/r.webp', 'cash'));
  perform pg_temp.chk('unknown way to pay → invalid_method', r = 'invalid_method', r);
  perform public.submit_registration_proof(ga, ga::text || '/r.webp', 'gotyme');
  perform pg_temp.chk('registration remembers it was paid by GoTyme', (select payment_method from public.open_play_registrations where id = ga) = 'gotyme', null);
  perform pg_temp.chk('receipt sent → pending_review', (select status from public.open_play_registrations where id = ga) = 'pending_review', null);
  select count(*) into cnt from storage.objects where bucket_id = 'payment-proofs' and name = ga::text || '/r.webp';
  perform pg_temp.chk('Ana can read her own receipt', cnt = 1, cnt::text);
  perform pg_temp.as_user(ub);
  select count(*) into cnt from storage.objects where bucket_id = 'payment-proofs' and name = ga::text || '/r.webp';
  perform pg_temp.chk('Ben can''t read Ana''s receipt', cnt = 0, cnt::text);
  select count(*) into cnt from public.open_play_registrations;
  perform pg_temp.chk('Ben sees only his own registration rows', cnt = 1, cnt::text);
  select count(*) into cnt from public.open_plays;
  perform pg_temp.chk('customers can''t read the sessions table rows', cnt = 0, cnt::text);

  -- review
  perform pg_temp.as_user(uo);
  r := pg_temp.try(format('select public.admin_approve_registration(%L)', gb));
  perform pg_temp.chk('approve an unpaid one → not_pending_review', r = 'not_pending_review', r);
  perform public.admin_approve_registration(ga);
  perform pg_temp.chk('approved → confirmed with reviewer',
    exists (select 1 from public.open_play_registrations where id = ga and status = 'confirmed' and reviewed_by = uo), null);
  perform pg_temp.as_anon();
  select count(*) into cnt from public.open_play_players(s2) where player = 'Ana C.';
  perform pg_temp.chk('public player list: "Ana C." (confirmed only)', cnt = 1 and (select count(*) from public.open_play_players(s2)) = 1, cnt::text);
  perform pg_temp.as_user(ua);
  perform pg_temp.chk('Ana is marked as "me" in the list', (select bool_and(is_me) from public.open_play_players(s2)), null);

  -- unpaid cancel frees the spot
  perform pg_temp.as_user(ub);
  perform public.cancel_registration(gb);
  perform pg_temp.chk('unpaid cancel → cancelled by customer',
    exists (select 1 from public.open_play_registrations where id = gb and status = 'cancelled' and cancelled_by = 'customer'), null);
  perform pg_temp.as_user(uc);
  select registration_id into gc from public.register_open_play(s2);
  perform pg_temp.chk('the freed spot can be taken', gc is not null, null);

  -- an expired hold frees the spot
  perform pg_temp.as_admin();
  update public.open_play_registrations set hold_expires_at = now() - interval '1 minute' where id = gc;
  perform private.expire_overdue_holds();
  perform pg_temp.chk('hold ran out → expired', (select status from public.open_play_registrations where id = gc) = 'expired', null);
  perform pg_temp.as_user(uc);
  r := pg_temp.try(format('select public.submit_registration_proof(%L, %L)', gc, gc::text || '/r.webp'));
  perform pg_temp.chk('upload after expiry → hold_expired', r = 'hold_expired', r);

  -- reject
  perform pg_temp.as_user(ub);
  select registration_id into gb from public.register_open_play(s2);   -- Ben again
  perform pg_temp.as_admin();
  insert into storage.objects (bucket_id, name) values ('payment-proofs', gb::text || '/r.webp');
  perform pg_temp.as_user(ub);
  perform public.submit_registration_proof(gb, gb::text || '/r.webp');
  perform pg_temp.as_user(uo);
  r := pg_temp.try(format('select public.admin_reject_registration(%L, %L)', gb, '  '));
  perform pg_temp.chk('reject without a reason → invalid_reason', r = 'invalid_reason', r);
  perform public.admin_reject_registration(gb, '  Amount doesn''t match ');
  perform pg_temp.chk('rejected with the trimmed reason',
    exists (select 1 from public.open_play_registrations where id = gb and status = 'rejected' and reject_reason = 'Amount doesn''t match'), null);

  -- ---------------- update ----------------
  perform pg_temp.as_user(ub);
  select registration_id into gb from public.register_open_play(s2);   -- 2 of 2 taken again (Ana confirmed + Ben unpaid)
  perform pg_temp.as_user(uo);
  r := pg_temp.try(format('select public.admin_update_open_play(%L, %L, null, 150, 1)', s2, 'all'));
  perform pg_temp.chk('limit 1 → invalid_limit', r = 'invalid_limit', r);
  r := pg_temp.try(format('select public.admin_update_open_play(%L, %L, null, 150, 2)', s2, 'beginner'));
  perform pg_temp.chk('limit kept at the taken count → OK', r = 'OK', r);
  perform public.admin_update_open_play(s2, 'all', 'More courts? No, one court!', 120, 10);
  select * into op from public.open_plays where id = s2;
  perform pg_temp.chk('limit raised to 10, fee changed for new players only',
    op.max_players = 10 and op.fee = 120 and (select fee from public.open_play_registrations where id = ga) = 150, op.max_players::text);
  perform public.admin_update_open_play(s2, 'all', null, 120, null);
  perform pg_temp.chk('limit removed (no limit)', (select max_players from public.open_plays where id = s2) is null, null);
  perform pg_temp.as_user(uc);
  select registration_id into gc from public.register_open_play(s2);
  perform pg_temp.as_user(uo);
  r := pg_temp.try(format('select public.admin_update_open_play(%L, %L, null, 120, 2)', s2, 'all'));
  perform pg_temp.chk('limit below the 3 taken → limit_below_taken (detail 3)', r = 'limit_below_taken', r);
  r := pg_temp.try(format('select public.admin_update_open_play(%L, %L, null, 120, null, %L, 2)', s2, 'all', pg_temp.at(d, 12)));
  perform pg_temp.chk('moving a session people joined → has_registrations', r = 'has_registrations', r);

  s3 := public.admin_create_open_play(pg_temp.at(d2, 10), 2, 'advanced', null, null, 8);
  perform public.admin_update_open_play(s3, 'advanced', null, 100, 8, pg_temp.at(d2, 14), 3);
  perform pg_temp.chk('an empty session moves, and its court block with it',
    exists (select 1 from public.open_plays s join public.bookings b on b.id = s.block_id
            where s.id = s3 and s.start_at = pg_temp.at(d2, 14) and s.hours = 3 and b.start_at = pg_temp.at(d2, 14) and b.hours = 3), null);
  s0 := public.admin_create_open_play(pg_temp.at(d2, 8), 2, 'all', null, 0, null);   -- free session
  r := pg_temp.try(format('select public.admin_update_open_play(%L, %L, null, 100, 8, %L, 2)', s3, 'advanced', pg_temp.at(d2, 9)));
  perform pg_temp.chk('moving onto another session → slot_taken', r = 'slot_taken', r);

  -- registration closes at the start
  perform pg_temp.as_admin();
  update public.open_plays set start_at = date_trunc('hour', now()) - interval '1 hour', end_at = date_trunc('hour', now()) + interval '1 hour', hours = 2 where id = s3;
  perform pg_temp.as_user(ua);
  r := pg_temp.try(format('select * from public.register_open_play(%L)', s3));
  perform pg_temp.chk('session already started → registration_closed', r = 'registration_closed', r);
  select is_open into f from public.open_play_feed(s3);
  perform pg_temp.chk('started session shows closed in the feed', not f.is_open, null);

  -- ---------------- cancel ----------------
  -- s2 now: Ana confirmed (₱150), Ben unpaid, Cy unpaid → paid it to review:
  perform pg_temp.as_admin();
  insert into storage.objects (bucket_id, name) values ('payment-proofs', gc::text || '/r.webp');
  perform pg_temp.as_user(uc);
  perform public.submit_registration_proof(gc, gc::text || '/r.webp');   -- Cy: pending_review (₱120)
  perform pg_temp.as_user(uo);
  select public.admin_cancel_open_play(s2) into cnt;
  perform pg_temp.chk('cancel: 2 refunds (confirmed + waiting for review)', cnt = 2, cnt::text);
  perform pg_temp.chk('all its registrations cancelled by the owner',
    not exists (select 1 from public.open_play_registrations where open_play_id = s2 and status in ('pending_payment', 'pending_review', 'confirmed'))
    and (select count(*) from public.open_play_registrations where open_play_id = s2 and status = 'cancelled' and cancelled_by = 'owner') = 3, null);
  select * into rf from public.refunds where registration_id = ga;
  perform pg_temp.chk('Ana: full ₱150 refund to send, to her phone', rf.status = 'approved' and rf.refund_amount = 150 and rf.cancel_fee = 0 and rf.gcash_number = '+639990008001', rf.status::text);
  perform pg_temp.chk('Cy: ₱120 refund', (select refund_amount from public.refunds where registration_id = gc) = 120, null);
  perform pg_temp.chk('the court is free again',
    not exists (select 1 from public.bookings where start_at = pg_temp.at(d, 8) and status = 'blocked'), null);
  select * into op from public.open_plays where id = s2;
  perform pg_temp.chk('session cancelled, block gone', op.status = 'cancelled' and op.block_id is null and op.cancelled_at is not null, null);
  r := pg_temp.try(format('select public.admin_cancel_open_play(%L)', s2));
  perform pg_temp.chk('cancel twice → open_play_cancelled', r = 'open_play_cancelled', r);
  perform pg_temp.as_user(ub);
  r := pg_temp.try(format('select * from public.register_open_play(%L)', s2));
  perform pg_temp.chk('register for a cancelled session → open_play_cancelled', r = 'open_play_cancelled', r);
  select count(*) into cnt from public.open_play_feed() where id = s2;
  perform pg_temp.chk('cancelled session leaves the public list', cnt = 0, cnt::text);
  select status::text into v_status from public.open_play_feed(s2);
  perform pg_temp.chk('…but its link still says it''s cancelled', v_status = 'cancelled', v_status);
  perform pg_temp.as_user(ua);
  select count(*) into cnt from public.refunds where registration_id = ga;
  perform pg_temp.chk('Ana can read her refund', cnt = 1, cnt::text);

  -- ₱0 session: the refund completes at once
  perform pg_temp.as_user(ua);
  select registration_id into g0 from public.register_open_play(s0);
  perform pg_temp.as_admin();
  insert into storage.objects (bucket_id, name) values ('payment-proofs', g0::text || '/r.webp');
  perform pg_temp.as_user(ua);
  perform public.submit_registration_proof(g0, g0::text || '/r.webp');
  perform pg_temp.as_user(uo);
  perform public.admin_approve_registration(g0);
  perform public.admin_cancel_open_play(s0);
  select * into rf from public.refunds where registration_id = g0;
  perform pg_temp.chk('₱0 refund is completed at once, no number kept',
    rf.status = 'completed' and rf.refund_amount = 0 and rf.completed_at is not null and rf.gcash_number is null, rf.status::text);

  -- complete a refund with the screenshot under the registration's folder
  perform pg_temp.as_admin();
  insert into storage.objects (bucket_id, name) values ('refund-proofs', ga::text || '/sent.webp'), ('refund-proofs', gc::text || '/sent.webp');
  perform pg_temp.as_user(uo);
  select id into v_refund from public.refunds where registration_id = ga;
  r := pg_temp.try(format('select public.admin_complete_refund(%L, %L)', v_refund, gc::text || '/sent.webp'));
  perform pg_temp.chk('refund screenshot in another folder → invalid_path', r = 'invalid_path', r);
  perform public.admin_complete_refund(v_refund, ga::text || '/sent.webp');
  perform pg_temp.chk('refund completed, number erased',
    exists (select 1 from public.refunds where id = v_refund and status = 'completed' and gcash_number is null and refund_proof_path = ga::text || '/sent.webp'), null);
  perform pg_temp.as_user(ua);
  select count(*) into cnt from storage.objects where bucket_id = 'refund-proofs' and name = ga::text || '/sent.webp';
  perform pg_temp.chk('Ana can open her refund screenshot', cnt = 1, cnt::text);
  perform pg_temp.as_user(ub);
  select count(*) into cnt from storage.objects where bucket_id = 'refund-proofs' and name = ga::text || '/sent.webp';
  perform pg_temp.chk('Ben can''t', cnt = 0, cnt::text);

  -- My bookings: a player's own registrations with their sessions (Phase 8 part D)
  perform pg_temp.as_user(ua);
  select count(*) into cnt from public.my_open_play_registrations();
  perform pg_temp.chk('Ana sees her own registrations (s2 + s0)', cnt = 2, cnt::text);
  select count(*) into cnt from public.my_open_play_registrations() where id = ga and session_status = 'cancelled'
    and refund_status = 'completed' and refund_amount = 150 and has_refund_proof;
  perform pg_temp.chk('…with the cancelled session and its completed refund', cnt = 1, cnt::text);
  perform pg_temp.as_user(uc);
  select count(*) into cnt from public.my_open_play_registrations() where status = 'expired';
  perform pg_temp.chk('Cy''s run-out hold shows as expired', cnt = 1, cnt::text);
  select count(*) into cnt from public.my_open_play_registrations() where id = ga;
  perform pg_temp.chk('…and he never sees Ana''s', cnt = 0, cnt::text);
  perform pg_temp.as_anon();
  r := pg_temp.try('select * from public.my_open_play_registrations()');
  perform pg_temp.chk('anon can''t call it', r like 'permission denied%', r);

  -- ---------------- earnings (Phase 8 part E) ----------------
  perform pg_temp.as_admin();
  d3 := pg_temp.free_day(300);
  perform pg_temp.as_user(uo);
  s4 := public.admin_create_open_play(pg_temp.at(d3, 18), 2, 'all', null, 120, null);
  perform pg_temp.as_user(ua);
  select registration_id into ga from public.register_open_play(s4);
  perform pg_temp.as_user(ub);
  select registration_id into gb from public.register_open_play(s4);
  perform pg_temp.as_admin();
  insert into storage.objects (bucket_id, name) values ('payment-proofs', ga::text || '/e.webp'), ('payment-proofs', gb::text || '/e.webp');
  perform pg_temp.as_user(ua);
  perform public.submit_registration_proof(ga, ga::text || '/e.webp');
  perform pg_temp.as_user(ub);
  perform public.submit_registration_proof(gb, gb::text || '/e.webp');
  perform pg_temp.as_user(uo);
  perform public.admin_approve_registration(ga);

  select * into sm from public.admin_summary(d3, d3);
  perform pg_temp.chk('summary: confirmed open-play fee counts (₱120, 1 player)', sm.open_play_fees = 120 and sm.open_play_players = 1, sm.open_play_fees::text);
  perform pg_temp.chk('summary: total earnings include it', sm.total_earnings = 120 and sm.court_revenue = 0, sm.total_earnings::text);
  perform pg_temp.chk('summary: Ben''s receipt is a payment to review (₱120)', sm.pending_review = 1 and sm.pending_review_amount = 120, sm.pending_review::text);
  select * into e from public.admin_daily_earnings(d3, d3);
  perform pg_temp.chk('chart: the day earns ₱120 from open play', e.earnings = 120 and e.open_play_fees = 120 and e.bookings = 0, e.earnings::text);
  select * into sm from public.admin_summary(d, d);
  perform pg_temp.chk('summary: the completed open-play refund (₱150) shows under refunds; a cancelled session earns ₱0',
    sm.refunds = 150 and sm.open_play_fees = 0, sm.refunds::text);
  select * into cu from public.admin_customers('+639990008001');
  perform pg_temp.chk('customers: Ana''s open play counts in total spent', cu.total_spent = 120 and cu.open_plays = 1 and cu.bookings = 0, cu.total_spent::text);

  -- booking refunds still work (refunds now take either target)
  perform pg_temp.as_admin();
  r := pg_temp.try(format('insert into public.refunds (booking_id, registration_id, cancel_fee, refund_amount) values (null, null, 0, 0)'));
  perform pg_temp.chk('a refund needs exactly one target', r like '%refunds_one_target%', r);

  perform pg_temp.as_admin();
end $$;

select n, case when ok then 'PASS' else 'FAIL' end as result, check_name, left(detail, 70) as detail from _results order by n;

rollback;
