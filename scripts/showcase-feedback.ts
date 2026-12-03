/**
 * Demo feedback for the public Feedback page, so visitors see how it works (portfolio).
 *
 *   npx tsx scripts/showcase-feedback.ts           add it (once; run --remove first to redo)
 *   npx tsx scripts/showcase-feedback.ts --remove  delete it all
 *
 * The authors are demo accounts tagged `showcase+<name>@dinkndrive.test`. The e2e cleanup only
 * deletes `e2e+…` accounts, so this stays. Remove it before the real owner starts using the
 * site: visitors would read these as real players.
 */
import { randomBytes } from "node:crypto";
import { admin } from "../e2e/support/admin";

const TAG = /^showcase\+[a-z-]+@dinkndrive\.test$/;
const DAY = 24 * 3_600_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

const people = ["Kristine Tan", "Rafael Garcia", "Miguel Fernandez", "Bea Lim", "Joshua Tan"] as const;
type Person = (typeof people)[number];

const items: {
  by: Person;
  message: string;
  status: "open" | "in_progress" | "resolved";
  reply?: string;
  anonymous?: boolean;
  days: number;
  likes: number;
  comments?: [Person, string][];
}[] = [
  {
    by: "Kristine Tan",
    message: "Can I check the free hours on other days without going back to the start?",
    status: "resolved",
    reply: "Yes! Use the day picker at the top of the Book page to check any day up to 30 days ahead.",
    days: 9,
    likes: 3,
  },
  {
    by: "Joshua Tan",
    message: "I paid with GCash but forgot to upload the screenshot. Can I still do it?",
    status: "resolved",
    reply: "Yes. Open My bookings and upload it while the booking is still on hold. If the hold ran out, just book the hours again.",
    days: 6,
    likes: 2,
  },
  {
    by: "Rafael Garcia",
    message: "The lights on the far side flicker a bit after 10 PM.",
    status: "in_progress",
    reply: "Thanks for telling us. We'll have them checked this week.",
    anonymous: true,
    days: 3,
    likes: 4,
  },
  {
    by: "Bea Lim",
    message: "Would love a beginners' open play on weekend mornings!",
    status: "open",
    days: 2,
    likes: 4,
    comments: [
      ["Kristine Tan", "Same here, count me in."],
      ["Miguel Fernandez", "Saturday 8 AM would be perfect."],
    ],
  },
  {
    by: "Miguel Fernandez",
    message: "Booking from my phone took less than a minute, and uploading the GCash receipt was easy.",
    status: "open",
    days: 1,
    likes: 2,
  },
];

async function showcaseUsers() {
  const found: { id: string; email: string }[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin().auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`list users: ${error.message}`);
    for (const u of data.users) if (u.email && TAG.test(u.email)) found.push({ id: u.id, email: u.email });
    if (data.users.length < 1000) break;
  }
  return found;
}

async function remove() {
  const users = await showcaseUsers();
  // Their feedback, reactions and comments go with them (cascade).
  for (const u of users) {
    const { error } = await admin().auth.admin.deleteUser(u.id);
    if (error) throw new Error(`delete ${u.email}: ${error.message}`);
  }
  console.log(`Removed ${users.length} demo accounts and their feedback.`);
}

async function add() {
  if ((await showcaseUsers()).length) {
    console.log("Demo feedback is already there. Run with --remove first to start over.");
    return;
  }
  const db = admin();
  const ids = {} as Record<Person, string>;
  for (const name of people) {
    const email = `showcase+${name.toLowerCase().replace(/\s+/g, "-")}@dinkndrive.test`;
    const { data, error } = await db.auth.admin.createUser({
      email,
      password: randomBytes(24).toString("base64url"), // nobody logs in as these
      email_confirm: true,
      user_metadata: { full_name: name },
    });
    if (error || !data.user) throw new Error(`create ${email}: ${error?.message}`);
    await db.from("profiles").update({ full_name: name }).eq("id", data.user.id).throwOnError();
    ids[name] = data.user.id;
  }

  for (const item of items) {
    const { data } = await db
      .from("feedback")
      .insert({
        user_id: ids[item.by],
        message: item.message,
        is_anonymous: item.anonymous ?? false,
        status: item.status,
        owner_reply: item.reply ?? null,
        replied_at: item.reply ? ago(item.days - 0.3) : null,
        created_at: ago(item.days),
      })
      .select("id")
      .single()
      .throwOnError();
    const likers = people.filter((p) => p !== item.by).slice(0, item.likes);
    await db
      .from("reactions")
      .insert(likers.map((p) => ({ user_id: ids[p], feedback_id: data.id, type: "like" as const })))
      .throwOnError();
    for (const [k, [who, body]] of (item.comments ?? []).entries()) {
      await db
        .from("comments")
        .insert({ user_id: ids[who], feedback_id: data.id, body, created_at: ago(item.days - 0.1 - k * 0.05) })
        .throwOnError();
    }
  }
  console.log(`Added ${items.length} feedback items from ${people.length} demo accounts.`);
}

(process.argv.includes("--remove") ? remove() : add()).catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
