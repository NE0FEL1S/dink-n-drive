import { randomBytes } from "node:crypto";
import { slotStartIso } from "../../src/lib/booking-time";
import { admin, type TestUser } from "./admin";
import { REF_ALPHABET } from "./booking";

type Status = "pending_payment" | "pending_review" | "confirmed";

/**
 * An open play posted directly (secret key) on an empty test day, with its court block,
 * like admin_create_open_play does. Cleanup removes it with the owner who "posted" it.
 */
export async function insertTestOpenPlay(
  owner: Pick<TestUser, "id">,
  opts: { day: string; hour: number; hours?: number; fee?: number; maxPlayers?: number | null; level?: "all" | "beginner" | "intermediate" | "advanced"; note?: string },
) {
  const { day, hour, hours = 2, fee = 100, maxPlayers = null, level = "all", note } = opts;
  const startAt = slotStartIso(day, hour);
  const endAt = slotStartIso(day, hour + hours);
  const ref = "DND-" + Array.from(randomBytes(5), (b) => REF_ALPHABET[b % 32]).join("");
  const { data: block, error: blockError } = await admin()
    .from("bookings")
    .insert({ ref_code: ref, kind: "block", start_at: startAt, end_at: endAt, hours, status: "blocked", block_note: "Open play" })
    .select("id")
    .single();
  if (blockError) throw new Error(`insertTestOpenPlay block: ${blockError.message}`);
  const { data, error } = await admin()
    .from("open_plays")
    .insert({ block_id: block.id, start_at: startAt, end_at: endAt, hours, level, note: note ?? null, fee, max_players: maxPlayers, created_by: owner.id })
    .select("id")
    .single();
  if (error) throw new Error(`insertTestOpenPlay: ${error.message}`);
  return { id: data.id, blockId: block.id };
}

/** A player's registration, already in the given state (deleted with the player). */
export async function insertTestRegistration(player: TestUser, openPlayId: string, { status = "confirmed" as Status, fee = 100 } = {}) {
  const ref = "DND-" + Array.from(randomBytes(5), (b) => REF_ALPHABET[b % 32]).join("");
  const { data, error } = await admin()
    .from("open_play_registrations")
    .insert({
      ref_code: ref,
      open_play_id: openPlayId,
      user_id: player.id,
      player_name: player.fullName,
      contact_phone: `+63${player.phone!.slice(1)}`,
      contact_email: player.email,
      fee,
      status,
      hold_expires_at: status === "pending_payment" ? new Date(Date.now() + 15 * 60_000).toISOString() : null,
      payment_submitted_at: status === "pending_payment" ? null : new Date().toISOString(),
    })
    .select("id, ref_code")
    .single();
  if (error) throw new Error(`insertTestRegistration: ${error.message}`);
  return { id: data.id, ref: data.ref_code };
}
