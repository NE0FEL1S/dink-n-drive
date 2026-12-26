import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database";
import { loadTestEnv, requireEnv } from "./env";

/**
 * Test-data helpers. They use the Supabase secret key, so they only ever run in
 * the test runner (never in the app). Everything they create is tagged
 * `e2e+<run>-…@dinkndrive.test`, and cleanup only touches tagged data.
 */

loadTestEnv();

export const TEST_EMAIL_DOMAIN = "dinkndrive.test";
export const TEST_PASSWORD = "e2e-Passw0rd!";

const TAG_PATTERN = new RegExp(`^e2e\\+[a-z0-9-]+@${TEST_EMAIL_DOMAIN.replace(".", "\\.")}$`);

let client: SupabaseClient<Database> | undefined;

export function admin(): SupabaseClient<Database> {
  client ??= createClient<Database>(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}

export function runId(): string {
  return requireEnv("E2E_RUN_ID");
}

/**
 * Marks what one attempt of a test posts. A retry gets its own tag: with the same one it found
 * the first attempt's posts too, so one slow response failed the test twice.
 */
export function attemptTag(info: { project: { name: string }; repeatEachIndex: number; retry: number }): string {
  return `${runId()}-${info.project.name}-${info.repeatEachIndex}${info.retry}`;
}

/** A unique tagged email for this run, e.g. `e2e+lq3k9a1f2-signup-x8k2@dinkndrive.test`. */
export function testEmail(label: string): string {
  const safe = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);
  return `e2e+${runId()}-${safe}-${randomBytes(2).toString("hex")}@${TEST_EMAIL_DOMAIN}`;
}

/** A random valid PH mobile number in the local format the forms expect (09XXXXXXXXX). */
export function testPhone(): string {
  const digits = Array.from(randomBytes(9), (b) => b % 10).join("");
  return `09${digits}`;
}

export type TestUser = { id: string; email: string; password: string; fullName: string; phone: string | null };

/**
 * Creates a confirmed account through the admin API.
 * `complete: true` also fills the profile (name + phone) so sign-in skips the welcome step.
 */
export async function createTestUser(label: string, { complete = true } = {}): Promise<TestUser> {
  const email = testEmail(label);
  const fullName = `E2E ${label}`;
  const create = () =>
    admin().auth.admin.createUser({ email, password: TEST_PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } });
  let { data, error } = await create();
  // one retry on a network blip (seen in CI as "fetch failed"); a half-done first try shows up as
  // "already registered", so look the user up instead of failing
  if (error?.message === "fetch failed") {
    ({ data, error } = await create());
    if (error && /already (been )?registered|email_exists/i.test(`${error.code} ${error.message}`)) {
      const existing = await findUserByEmail(email);
      if (existing) ({ data, error } = { data: { user: existing }, error: null });
    }
  }
  if (error || !data.user) throw new Error(`createTestUser(${label}): ${error?.message}`);

  let phone: string | null = null;
  if (complete) {
    phone = testPhone();
    const { error: profileError } = await admin()
      .from("profiles")
      .update({ full_name: fullName, phone: `+63${phone.slice(1)}` })
      .eq("id", data.user.id);
    if (profileError) throw new Error(`createTestUser(${label}) profile: ${profileError.message}`);
  }
  return { id: data.user.id, email, password: TEST_PASSWORD, fullName, phone };
}

/** The auth user with this email, or null (pages through every user). */
async function findUserByEmail(email: string) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin().auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return null;
    const found = data.users.find((u) => u.email === email);
    if (found) return found;
    if (data.users.length < 1000) return null;
  }
}

/** A tagged account with the owner role (deleted with the rest of the run's users). */
export async function createTestOwner(label: string): Promise<TestUser> {
  const user = await createTestUser(label);
  const { error } = await admin().from("profiles").update({ role: "owner" }).eq("id", user.id);
  if (error) throw new Error(`createTestOwner(${label}): ${error.message}`);
  return user;
}

/** A note that tags an owner block as test data (cleanup deletes blocks by it). */
export function testBlockNote(label: string): string {
  return `e2e+${runId()}-${label}`.slice(0, 200);
}

/**
 * Deletes tagged test data:
 * - `scope: "run"`   → everything from this run (global teardown)
 * - `scope: "stale"` → leftovers from crashed runs older than an hour (global setup),
 *                      so a run happening at the same time is left alone.
 * Deleting a user cascades to their profile and account bookings; guest bookings
 * have no user, so they are found by their tagged contact email.
 */
export async function cleanupTestData(scope: "run" | "stale"): Promise<{ users: number; bookings: number; files: number }> {
  const prefix = `e2e+${runId()}-`;
  const staleBefore = Date.now() - 60 * 60 * 1000;
  const matches = (email: string | null | undefined, createdAt: string) =>
    !!email &&
    TAG_PATTERN.test(email) &&
    (scope === "run" ? email.startsWith(prefix) : new Date(createdAt).getTime() < staleBefore);

  // 1. Bookings (account and guest) with a tagged contact email, plus their stored files.
  const { data: bookings, error: bookingsError } = await admin()
    .from("bookings")
    .select("id, contact_email, created_at, payment_proof_path, refunds(refund_proof_path)")
    .like("contact_email", `e2e+%@${TEST_EMAIL_DOMAIN}`);
  if (bookingsError) throw new Error(`cleanup bookings: ${bookingsError.message}`);
  const doomed = (bookings ?? []).filter((b) => matches(b.contact_email, b.created_at));

  const paymentFiles = doomed.map((b) => b.payment_proof_path).filter((p): p is string => !!p);
  const refundFiles = doomed.flatMap((b) => b.refunds.map((r) => r.refund_proof_path)).filter((p): p is string => !!p);
  if (paymentFiles.length) await admin().storage.from("payment-proofs").remove(paymentFiles);
  if (refundFiles.length) await admin().storage.from("refund-proofs").remove(refundFiles);
  if (doomed.length) {
    const { error } = await admin()
      .from("bookings")
      .delete()
      .in("id", doomed.map((b) => b.id));
    if (error) throw new Error(`cleanup delete bookings: ${error.message}`);
  }

  // 1b. Owner blocks have no contact email; test blocks carry a tagged note (`e2e+<run>-…`).
  const { data: blocks, error: blocksError } = await admin()
    .from("bookings")
    .select("id, block_note, created_at")
    .eq("kind", "block")
    .like("block_note", "e2e+%");
  if (blocksError) throw new Error(`cleanup blocks: ${blocksError.message}`);
  const doomedBlocks = (blocks ?? []).filter((b) =>
    scope === "run" ? b.block_note!.startsWith(prefix) : new Date(b.created_at).getTime() < staleBefore,
  );
  if (doomedBlocks.length) {
    const { error } = await admin()
      .from("bookings")
      .delete()
      .in("id", doomedBlocks.map((b) => b.id));
    if (error) throw new Error(`cleanup delete blocks: ${error.message}`);
  }

  // 2. Users. Collect every page first (deleting while paging would shift the pages).
  const userIds: string[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin().auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`cleanup list users: ${error.message}`);
    for (const user of data.users) if (matches(user.email, user.created_at)) userIds.push(user.id);
    if (data.users.length < 1000) break;
  }
  // Their posts go with the user (cascade), but community photos sit in the public
  // bucket under <user_id>/<post_id>/ and must be removed by hand.
  let communityFiles = 0;
  for (const id of userIds) communityFiles += await removeCommunityPhotos(id);
  // Feedback photos sit under <feedback_id>/ (no user folder), so they're found through the rows.
  const feedbackFiles = await removeFeedbackPhotos(userIds);
  // Open plays posted by test owners aren't tagged by email: remove them (registrations and
  // their refunds go with them) and the court blocks they hold, before the users are deleted.
  await removeOpenPlays(userIds);

  for (const id of userIds) {
    let { error } = await admin().auth.admin.deleteUser(id);
    if (error?.message === "fetch failed") ({ error } = await admin().auth.admin.deleteUser(id)); // one retry on a network blip
    // Another run's stale cleanup (e.g. CI on staging) may have deleted it a moment ago.
    if (error && error.status !== 404 && error.code !== "user_not_found") {
      throw new Error(`cleanup delete user ${id}: ${error.message}`);
    }
  }

  return {
    users: userIds.length,
    bookings: doomed.length + doomedBlocks.length,
    files: paymentFiles.length + refundFiles.length + communityFiles + feedbackFiles,
  };
}

/** Deletes every file under community-photos/<userId>/ (one folder per post). Returns how many. */
async function removeCommunityPhotos(userId: string): Promise<number> {
  const bucket = admin().storage.from("community-photos");
  const { data: folders, error } = await bucket.list(userId, { limit: 1000 });
  if (error) throw new Error(`cleanup list community photos: ${error.message}`);
  const paths: string[] = [];
  for (const folder of folders ?? []) {
    const { data: files, error: filesError } = await bucket.list(`${userId}/${folder.name}`, { limit: 100 });
    if (filesError) throw new Error(`cleanup list community photos: ${filesError.message}`);
    for (const file of files ?? []) paths.push(`${userId}/${folder.name}/${file.name}`);
  }
  if (paths.length) {
    const { error: removeError } = await bucket.remove(paths);
    if (removeError) throw new Error(`cleanup remove community photos: ${removeError.message}`);
  }
  return paths.length;
}

/** Deletes the photo files of every feedback item (live or deleted) by these users. Returns how many. */
async function removeFeedbackPhotos(userIds: string[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < userIds.length; i += 100) {
    const { data, error } = await admin()
      .from("feedback_photos")
      .select("path, feedback!inner(user_id)")
      .in("feedback.user_id", userIds.slice(i, i + 100));
    if (error) throw new Error(`cleanup list feedback photos: ${error.message}`);
    const paths = (data ?? []).map((p) => p.path);
    if (paths.length) {
      const { error: removeError } = await admin().storage.from("feedback-photos").remove(paths);
      if (removeError) throw new Error(`cleanup remove feedback photos: ${removeError.message}`);
      removed += paths.length;
    }
  }
  return removed;
}

/** Deletes the open plays the given users posted, their court blocks, and their receipt/refund files. */
async function removeOpenPlays(userIds: string[]) {
  for (let i = 0; i < userIds.length; i += 100) {
    const { data, error } = await admin()
      .from("open_plays")
      .select("id, block_id, registrations:open_play_registrations(id)")
      .in("created_by", userIds.slice(i, i + 100));
    if (error) throw new Error(`cleanup open plays: ${error.message}`);
    if (!data.length) continue;
    const regIds = data.flatMap((s) => s.registrations.map((g) => g.id));
    for (const bucket of ["payment-proofs", "refund-proofs"] as const) {
      for (const id of regIds) {
        const { data: files } = await admin().storage.from(bucket).list(id);
        if (files?.length) await admin().storage.from(bucket).remove(files.map((f) => `${id}/${f.name}`));
      }
    }
    const blocks = data.map((s) => s.block_id).filter((b): b is string => !!b);
    const del = await admin().from("open_plays").delete().in("id", data.map((s) => s.id));
    if (del.error) throw new Error(`cleanup delete open plays: ${del.error.message}`);
    if (blocks.length) {
      const delBlocks = await admin().from("bookings").delete().in("id", blocks);
      if (delBlocks.error) throw new Error(`cleanup delete open play blocks: ${delBlocks.error.message}`);
    }
  }
}
