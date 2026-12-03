import { createHash, randomBytes, randomUUID } from "node:crypto";
import { addDays, manilaDay, slotStartIso } from "../../src/lib/booking-time";
import { admin, createTestOwner, createTestUser, testEmail, testPhone, type TestUser } from "../support/admin";
import { REF_ALPHABET } from "../support/booking";
import { communityPhotos, receiptPng } from "./images";

/**
 * Demo data for the portfolio screenshots: made-up players, a month of games, payments to
 * review, refunds at every step, open plays, posts and feedback. Everything is tagged test
 * data (`e2e+…@dinkndrive.test` emails, sessions posted by a tagged owner), so the usual
 * e2e teardown deletes it all, files included.
 */

const PLAYERS = [
  "Maria Santos",
  "Paolo Reyes",
  "Angelica Cruz",
  "Jun Villanueva",
  "Bea Lim",
  "Carlo Mendoza",
  "Kristine Tan",
  "Rafael Garcia",
  "Liza Ramos",
  "Miguel Fernandez",
  "Jasmine Uy",
  "Nico Bautista",
  "Trisha Navarro",
  "Enzo Castillo",
] as const;
type Name = (typeof PLAYERS)[number];

/** Made-up guests (no account), for bookings only. */
const GUESTS = ["Mark Dizon", "Rina Flores", "Joshua Tan", "Carla Ong", "Vince Aquino", "Ella Sy", "Dan Morales", "Pia Lopez"];

export type Demo = {
  today: string;
  owner: TestUser;
  players: Record<Name, TestUser>;
  /** tagged email → the made-up address shown in the screenshots */
  emails: Record<string, string>;
  /** the day the booking grid screenshot uses (some hours taken, 6–9 PM free) */
  gridDay: string;
  openPlayId: string;
};

const pretty = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`;
const ref = () => "DND-" + Array.from(randomBytes(5), (b) => REF_ALPHABET[b % 32]).join("");
const phone = () => `+63${testPhone().slice(1)}`;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const before = (iso: string, h: number) => new Date(Date.parse(iso) - h * 3_600_000).toISOString();

/** Same numbers on every run: a seeded generator. */
function rng(seed: string) {
  const h = createHash("sha256").update(seed).digest();
  let s = h.readUInt32BE(0);
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export async function seedDemo(courtPhoto: string): Promise<Demo> {
  const db = admin();
  const today = manilaDay(Date.now());
  const emails: Record<string, string> = {};
  const { data: s } = await db.from("settings").select("hourly_rate, paddle_fee, cancel_fee, open_play_fee").single().throwOnError();

  // ---------- people ----------
  const owner = await createTestOwner("demo-owner");
  await rename(owner, "Court Owner");
  emails[owner.email] = "owner@example.com";
  const players = {} as Record<Name, TestUser>;
  await Promise.all(
    PLAYERS.map(async (name) => {
      const u = await createTestUser(`demo-${name}`);
      await rename(u, name);
      players[name] = u;
      emails[u.email] = pretty(name);
    }),
  );

  // ---------- bookings ----------
  type Opts = {
    who: Name | string;
    day: string;
    hour: number;
    hours?: number;
    paddles?: boolean;
    status?: "confirmed" | "pending_review" | "cancelled" | "cancel_requested" | "rejected";
    cancelledBy?: "customer" | "owner";
    madeHoursBefore?: number;
  };
  const receipts: { bookingId: string; amount: number; when: string }[] = [];
  async function booking(o: Opts) {
    const hours = o.hours ?? 1;
    const member = (PLAYERS as readonly string[]).includes(o.who) ? players[o.who as Name] : null;
    const email = member ? member.email : testEmail(`demo-guest-${o.who}`);
    if (!member) emails[email] = pretty(o.who);
    const start = slotStartIso(o.day, o.hour);
    const created = before(Date.parse(start) < Date.now() ? start : new Date().toISOString(), o.madeHoursBefore ?? 30);
    const status = o.status ?? "confirmed";
    const courtFee = s.hourly_rate * hours;
    const paddleFee = o.paddles ? s.paddle_fee : 0;
    const paid = status !== "rejected";
    const { data, error } = await db
      .from("bookings")
      .insert({
        ref_code: ref(),
        kind: "customer",
        user_id: member?.id ?? null,
        guest_token_hash: member ? null : createHash("sha256").update(randomBytes(32)).digest("hex"),
        contact_name: o.who,
        contact_email: email,
        contact_phone: member?.phone ? `+63${member.phone.slice(1)}` : phone(),
        start_at: start,
        end_at: slotStartIso(o.day, o.hour + hours),
        hours,
        paddle_rented: !!o.paddles,
        hourly_rate: s.hourly_rate,
        court_fee: courtFee,
        paddle_fee: paddleFee,
        cancel_fee: s.cancel_fee,
        total: courtFee + paddleFee,
        status,
        status_before_request: status === "cancel_requested" ? "confirmed" : null,
        cancelled_by: status === "cancelled" ? (o.cancelledBy ?? "customer") : null,
        cancelled_at: status === "cancelled" ? before(start, 26) : null,
        created_at: created,
        payment_submitted_at: paid ? new Date(Date.parse(created) + 6 * 60_000).toISOString() : null,
        reviewed_at: status === "pending_review" ? null : new Date(Date.parse(created) + 50 * 60_000).toISOString(),
        reviewed_by: status === "pending_review" ? null : owner.id,
        reject_reason: status === "rejected" ? "The screenshot doesn't show a completed transfer." : null,
      })
      .select("id, ref_code, total")
      .single();
    if (error) {
      if (error.code === "23P01") return null; // overlaps another demo game: skip it
      throw new Error(`demo booking: ${error.message}`);
    }
    if (status === "pending_review") receipts.push({ bookingId: data.id, amount: data.total, when: created });
    return data;
  }

  // ---------- open plays (first, so games never take their hours) ----------
  async function openPlay(o: { day: string; hour: number; hours: number; level: "all" | "beginner" | "intermediate" | "advanced"; max: number | null; note: string; who: { name: Name; status: "confirmed" | "pending_review" }[] }) {
    // The court may already be taken then (e.g. a real open play the owner posted as content):
    // move to the next day with those hours free, so the real session stays and shows too.
    let start = "",
      end = "",
      blockId = "";
    for (let shift = 0; !blockId; shift++) {
      if (shift > 14) throw new Error(`demo open play: no free ${o.hour}:00 slot within two weeks of ${o.day}`);
      const day = addDays(o.day, shift);
      start = slotStartIso(day, o.hour);
      end = slotStartIso(day, o.hour + o.hours);
      const { data, error } = await db
        .from("bookings")
        .insert({ ref_code: ref(), kind: "block", start_at: start, end_at: end, hours: o.hours, status: "blocked", block_note: "Open play" })
        .select("id")
        .single();
      if (error && error.code !== "23P01") throw new Error(`demo open play block: ${error.message}`);
      if (data) blockId = data.id;
    }
    const block = { id: blockId };
    const posted = before(Date.parse(start) < Date.now() ? start : new Date().toISOString(), 24 * 6);
    const { data: op } = await db
      .from("open_plays")
      .insert({ block_id: block.id, start_at: start, end_at: end, hours: o.hours, level: o.level, note: o.note, fee: s.open_play_fee, max_players: o.max, created_by: owner.id, created_at: posted })
      .select("id")
      .single()
      .throwOnError();
    for (const [i, w] of o.who.entries()) {
      const p = players[w.name];
      const joined = new Date(Date.parse(posted) + (i + 1) * 3 * 3_600_000).toISOString();
      const { data: reg } = await db
        .from("open_play_registrations")
        .insert({
          ref_code: ref(),
          open_play_id: op.id,
          user_id: p.id,
          player_name: p.fullName,
          contact_phone: `+63${p.phone!.slice(1)}`,
          contact_email: p.email,
          fee: s.open_play_fee,
          status: w.status,
          created_at: joined,
          payment_submitted_at: new Date(Date.parse(joined) + 5 * 60_000).toISOString(),
          reviewed_at: w.status === "confirmed" ? new Date(Date.parse(joined) + 40 * 60_000).toISOString() : null,
          reviewed_by: w.status === "confirmed" ? owner.id : null,
        })
        .select("id")
        .single()
        .throwOnError();
      if (w.status === "pending_review") {
        const path = `${reg.id}/receipt.png`;
        const png = await receiptPng({ amount: s.open_play_fee, to: "Dink n' Drive", ref: refNo(), when: stamp(joined) });
        await db.storage.from("payment-proofs").upload(path, png, { contentType: "image/png" }).then(must);
        await db.from("open_play_registrations").update({ payment_proof_path: path }).eq("id", reg.id).throwOnError();
      }
    }
    return op.id;
  }

  const C = (n: Name) => ({ name: n, status: "confirmed" as const });
  await openPlay({
    day: addDays(today, -5),
    hour: 18,
    hours: 2,
    level: "all",
    max: 12,
    note: "Round-robin doubles, new partner every game.",
    who: ["Maria Santos", "Paolo Reyes", "Angelica Cruz", "Jun Villanueva", "Bea Lim", "Kristine Tan", "Miguel Fernandez", "Jasmine Uy", "Nico Bautista", "Enzo Castillo"].map((n) => C(n as Name)),
  });
  const openPlayId = await openPlay({
    day: addDays(today, 4),
    hour: 18,
    hours: 2,
    level: "intermediate",
    max: 12,
    note: "Round-robin doubles, mixed partners every game. Bring water!",
    who: [
      ...(["Maria Santos", "Paolo Reyes", "Angelica Cruz", "Jun Villanueva", "Kristine Tan", "Miguel Fernandez", "Jasmine Uy"] as Name[]).map(C),
      { name: "Carlo Mendoza", status: "pending_review" },
    ],
  });
  await openPlay({
    day: addDays(today, 11),
    hour: 9,
    hours: 2,
    level: "beginner",
    max: null,
    note: "New to pickleball? We'll teach the basics and rotate everyone in.",
    who: (["Trisha Navarro", "Enzo Castillo", "Nico Bautista"] as Name[]).map(C),
  });

  // ---------- a month of games (for the earnings chart and the tables) ----------
  const rand = rng("dink-demo");
  const who = [...PLAYERS, ...GUESTS];
  const popular = [8, 9, 10, 16, 17, 18, 19, 20, 21];
  for (let d = -29; d <= -1; d++) {
    const day = addDays(today, d);
    const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
    const count = weekend ? 3 + Math.floor(rand() * 2) : rand() < 0.25 ? 0 : 1 + Math.floor(rand() * 2);
    const taken = new Set<number>();
    for (let i = 0; i < count; i++) {
      const hour = popular[Math.floor(rand() * popular.length)];
      const hours = rand() < 0.45 ? 2 : 1;
      if (taken.has(hour) || taken.has(hour + 1) || hour + hours > 24) continue;
      taken.add(hour).add(hour + hours - 1);
      await booking({ who: who[Math.floor(rand() * who.length)], day, hour, hours, paddles: rand() < 0.35 });
    }
  }
  // Maria's own past games (My bookings → Past)
  await booking({ who: "Maria Santos", day: addDays(today, -3), hour: 8, hours: 1 });
  await booking({ who: "Maria Santos", day: addDays(today, -10), hour: 11, hours: 2, paddles: true });

  // ---------- upcoming ----------
  const gridDay = addDays(today, 3);
  await booking({ who: "Paolo Reyes", day: addDays(today, 1), hour: 19, hours: 2 });
  await booking({ who: "Angelica Cruz", day: addDays(today, 2), hour: 8, hours: 2, paddles: true });
  await booking({ who: "Maria Santos", day: addDays(today, 2), hour: 18, hours: 2, paddles: true });
  await booking({ who: "Jun Villanueva", day: gridDay, hour: 8, hours: 2 });
  await booking({ who: "Rina Flores", day: gridDay, hour: 12, hours: 1 });
  await booking({ who: "Kristine Tan", day: gridDay, hour: 16, hours: 2, paddles: true });
  await booking({ who: "Joshua Tan", day: gridDay, hour: 21, hours: 1, status: "pending_review", madeHoursBefore: 1 });
  await booking({ who: "Bea Lim", day: addDays(today, 5), hour: 10, hours: 2, status: "pending_review", madeHoursBefore: 3 });
  await booking({ who: "Miguel Fernandez", day: addDays(today, 5), hour: 17, hours: 2 });
  await booking({ who: "Maria Santos", day: addDays(today, 9), hour: 20, hours: 1, status: "pending_review", madeHoursBefore: 0.5 });
  await booking({ who: "Nico Bautista", day: addDays(today, 7), hour: 9, hours: 3, paddles: true });

  // payment receipts for the queue
  for (const r of receipts) {
    const path = `${r.bookingId}/receipt.png`;
    const png = await receiptPng({ amount: r.amount, to: "Dink n' Drive", ref: refNo(), when: stamp(r.when) });
    await db.storage.from("payment-proofs").upload(path, png, { contentType: "image/png" }).then(must);
    await db.from("bookings").update({ payment_proof_path: path }).eq("id", r.bookingId).throwOnError();
  }

  // ---------- refunds: a request, one to send, and some already sent ----------
  const requested = await booking({ who: "Rafael Garcia", day: addDays(today, 6), hour: 19, hours: 2, status: "cancel_requested" });
  await refund(requested!, { status: "requested", gcash: ["Rafael Garcia", "+639171234567"], askedHoursAgo: 2 });
  const toSend = await booking({ who: "Liza Ramos", day: addDays(today, 8), hour: 17, hours: 2, paddles: true, status: "cancelled" });
  await refund(toSend!, { status: "approved", gcash: ["Liza Ramos", "+639281112233"], askedHoursAgo: 20 });
  const sent = [
    { who: "Carla Ong", d: -4, hour: 15, hours: 2, by: "customer" as const, gcash: "+639054445566" },
    { who: "Vince Aquino", d: -12, hour: 14, hours: 1, by: "owner" as const, gcash: "+639178889900" },
    { who: "Jasmine Uy", d: -17, hour: 13, hours: 2, by: "customer" as const, gcash: "+639162223344" },
  ];
  for (const r of sent) {
    const b = await booking({ who: r.who, day: addDays(today, r.d), hour: r.hour, hours: r.hours, status: "cancelled", cancelledBy: r.by });
    if (b) await refund(b, { status: "completed", gcash: [r.who, r.gcash], askedHoursAgo: -r.d * 24 + 30, owner: r.by === "owner" });
  }

  async function refund(
    b: { id: string; total: number },
    o: { status: "requested" | "approved" | "completed"; gcash: [string, string]; askedHoursAgo: number; owner?: boolean },
  ) {
    const fee = o.owner ? 0 : s.cancel_fee;
    const amount = Math.max(b.total - fee, 0);
    const asked = hoursAgo(o.askedHoursAgo);
    const decided = o.status === "requested" ? null : new Date(Date.parse(asked) + 2 * 3_600_000).toISOString();
    const completed = o.status === "completed" ? new Date(Date.parse(asked) + 5 * 3_600_000).toISOString() : null;
    let proof: string | null = null;
    if (completed) {
      proof = `${b.id}/refund.png`;
      const png = await receiptPng({ amount, to: o.gcash[0], ref: refNo(), when: stamp(completed), title: "Refund sent" });
      await db.storage.from("refund-proofs").upload(proof, png, { contentType: "image/png" }).then(must);
    }
    await db
      .from("refunds")
      .insert({
        booking_id: b.id,
        cancel_fee: fee,
        refund_amount: amount,
        gcash_name: o.gcash[0],
        gcash_number: completed ? null : o.gcash[1], // erased once the refund is sent (refunds_number_erased)
        status: o.status,
        requested_at: asked,
        decided_at: decided,
        decided_by: decided ? owner.id : null,
        completed_at: completed,
        completed_by: completed ? owner.id : null,
        refund_proof_path: proof,
      })
      .throwOnError();
  }

  // ---------- community ----------
  const photos = await communityPhotos(courtPhoto);
  const posts = [
    { by: "Paolo Reyes" as Name, caption: "Sunday doubles were so much fun. Best seat between games is under this tree. Same time next week?", photos: [photos[0]], h: 3 },
    { by: "Angelica Cruz" as Name, caption: "First open play done! Super friendly crowd, and the floodlights make night games easy.", photos: [photos[1]], h: 26 },
    { by: "Jun Villanueva" as Name, caption: "Early morning session before work. Best way to start the day.", photos: [photos[2]], h: 74 },
  ];
  const likers = PLAYERS.map((n) => players[n]);
  for (const [i, p] of posts.entries()) {
    const id = randomUUID();
    const author = players[p.by];
    const paths: string[] = [];
    for (const [n, ph] of p.photos.entries()) {
      const path = `${author.id}/${id}/${n + 1}-${ph.name}`;
      await db.storage.from("community-photos").upload(path, ph.body, { contentType: "image/jpeg" }).then(must);
      paths.push(path);
    }
    await db.from("posts").insert({ id, user_id: author.id, caption: p.caption, created_at: hoursAgo(p.h) }).throwOnError();
    await db.from("post_photos").insert(paths.map((path, n) => ({ post_id: id, path, position: n + 1 }))).throwOnError();
    const n = [9, 6, 4][i];
    await db
      .from("reactions")
      .insert(likers.filter((u) => u.id !== author.id).slice(0, n).map((u, k) => ({ user_id: u.id, post_id: id, type: k % 4 === 3 ? ("haha" as const) : ("like" as const) })))
      .throwOnError();
    const comments = [
      [["Maria Santos", "Count me in!"], ["Kristine Tan", "That last rally though 😄"]],
      [["Miguel Fernandez", "See you at the next one!"]],
      [],
    ][i] as [Name, string][];
    for (const [k, [name, body]] of comments.entries()) {
      await db.from("comments").insert({ user_id: players[name].id, post_id: id, body, created_at: hoursAgo(p.h - 0.5 - k * 0.3) }).throwOnError();
    }
  }

  // ---------- feedback ----------
  const feedback = [
    { by: "Kristine Tan" as Name, message: "Could we get a water station near the benches? It gets really hot in the afternoon.", status: "resolved" as const, reply: "Done! There's a water station by the entrance now. Thanks for the idea, Kristine.", anonymous: false, h: 120 },
    { by: "Rafael Garcia" as Name, message: "The lights on the far side flicker a bit after 10 PM.", status: "in_progress" as const, reply: "Thanks for telling us. An electrician is coming this week.", anonymous: true, h: 30 },
    { by: "Miguel Fernandez" as Name, message: "Booking from my phone took less than a minute. Uploading the GCash receipt was easy.", status: "open" as const, reply: null, anonymous: false, h: 6 },
  ];
  // The page's lasting demo feedback (scripts/showcase-feedback.ts) is used when it's there,
  // so the same messages don't show twice.
  const { count: existing } = await db.from("feedback").select("id", { count: "exact", head: true }).is("deleted_at", null).throwOnError();
  for (const f of existing ? [] : feedback) {
    const { data } = await db
      .from("feedback")
      .insert({
        user_id: players[f.by].id,
        message: f.message,
        is_anonymous: f.anonymous,
        status: f.status,
        owner_reply: f.reply,
        replied_at: f.reply ? hoursAgo(f.h - 4) : null,
        created_at: hoursAgo(f.h),
      })
      .select("id")
      .single()
      .throwOnError();
    await db
      .from("reactions")
      .insert(likers.filter((u) => u.id !== players[f.by].id).slice(0, 5).map((u) => ({ user_id: u.id, feedback_id: data.id, type: "like" as const })))
      .throwOnError();
  }

  return { today, owner, players, emails, gridDay, openPlayId };
}

async function rename(u: TestUser, name: string) {
  await admin().from("profiles").update({ full_name: name }).eq("id", u.id).throwOnError();
  const { error } = await admin().auth.admin.updateUserById(u.id, { user_metadata: { full_name: name } });
  if (error) throw new Error(`rename: ${error.message}`);
  u.fullName = name;
}

function must({ error }: { error: { message: string } | null }) {
  if (error) throw new Error(error.message);
}

function refNo() {
  return Array.from(randomBytes(13), (b) => b % 10).join("").replace(/^(\d{4})(\d{3})(\d{6})$/, "$1 $2 $3");
}

function stamp(iso: string) {
  return new Date(iso).toLocaleString("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}
