# Flick n' Dink

**A booking site for a single pickleball court in Luyang, Cebu (Philippines).** Players book the court by the hour and pay with GCash or GoTyme, without needing an account. They can also join open play sessions, share photos in a community feed and leave public feedback. The owner runs everything from an admin dashboard: payment checks, refunds, earnings and settings.

Built mobile-first, because most players book from their phones.

**Live site:** https://flick-n-dink.vercel.app

![Flick n' Dink landing page](docs/screenshots/desktop-landing.webp)

<table>
  <tr>
    <td><img src="docs/screenshots/phone-book-hours.webp" alt="Picking two hours and paddles on a phone" width="220"></td>
    <td><img src="docs/screenshots/phone-pay.webp" alt="Paying by GCash or GoTyme QR, with a 15-minute hold" width="220"></td>
    <td><img src="docs/screenshots/phone-open-play.webp" alt="An open play session with the player list" width="220"></td>
    <td><img src="docs/screenshots/phone-community.webp" alt="The community feed on a phone" width="220"></td>
  </tr>
  <tr>
    <td align="center"><sub>Pick your hours</sub></td>
    <td align="center"><sub>Pay by GCash or GoTyme</sub></td>
    <td align="center"><sub>Join open play</sub></td>
    <td align="center"><sub>Community feed</sub></td>
  </tr>
</table>

## What it does

**For players**
- **Book without an account.** Pick a day and tap a start hour, then extend over free hours and add paddles if needed. Choose GCash or GoTyme, scan the court's QR and upload the receipt. The hours are held for 15 minutes while you pay.
- **My bookings.** See upcoming and past games, delete unpaid bookings for free without waiting for the hold to run out, and request a refund on paid ones (the cancellation fee and cutoff come from Settings). Guests see the bookings made in their browser; accounts see theirs on any device.
- **Open play.** Join a session the owner posts, pay the fee by GCash or GoTyme and see who's going (first name and initial only).
- **Community and feedback.** Share photos, react and comment. Feedback has a status (Open, In progress, Resolved), the owner replies publicly, and you can post anonymously.

**For the owner**
- A dashboard covering:
  - a **payment queue** with each GCash or GoTyme receipt to approve or reject
  - **bookings** with filters and Excel/PDF exports
  - an **earnings** summary and chart
  - **refunds**, with a searchable history and the screenshot of every refund sent
  - **open play** sessions with player limits
  - a **customer** list with owner-assisted password resets
  - **moderation**
- Every price, hour and rule is editable in **Settings**. Nothing is hardcoded.

![The admin dashboard: overview, payments, bookings, refunds, open play and customers](docs/screenshots/admin-tour.webp)

<table>
  <tr>
    <td><img src="docs/screenshots/desktop-admin-payments.webp" alt="Payment queue with GCash and GoTyme receipts"></td>
    <td><img src="docs/screenshots/desktop-community.webp" alt="Community feed on a laptop"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/desktop-book.webp" alt="Booking page on a laptop"></td>
    <td><img src="docs/screenshots/desktop-open-play.webp" alt="Open play session on a laptop"></td>
  </tr>
</table>

## Stack

Next.js 16 (App Router, Server Components, Server Actions) · TypeScript (strict) · Tailwind CSS v4 · Supabase (Postgres, Auth, Storage, Row Level Security, pg_cron) · Vercel · Playwright · exceljs / jsPDF for exports

## How it's built

```mermaid
flowchart LR
  user["Phone or laptop"] --> proxy["proxy.ts<br/>route protection"]
  proxy --> next["Next.js on Vercel<br/>Server Components + Server Actions"]
  next -- "user session or secret-checked<br/>security definer functions" --> db[("Postgres<br/>RLS on every table")]
  next -- "signed upload URLs" --> storage[("Storage<br/>private receipts + refund proofs")]
  user -- "receipt upload" --> storage
  cron["pg_cron, every minute"] -- "expire unpaid holds" --> db
```

**The database enforces the rules, not just the UI.**
- Bookings, limits, holds, cancellation cutoffs and refund amounts live in Postgres functions.
- The Next.js server calls them through Server Actions, validated with `zod`.
- **Row Level Security is on every table.** Customers only reach their own rows, and public feeds expose only non-sensitive columns.

## Interesting problems

**Double booking is impossible, even under a race.** Two people tapping the same hour at the same moment can't both get it. A `btree_gist` exclusion constraint on `tstzrange(start_at, end_at)` covers every active booking and every owner block, so Postgres itself rejects the overlap ([`bookings_refunds.sql`](supabase/migrations/20261123100200_bookings_refunds.sql)). Open play sessions reserve the court the same way, through a linked block.

**Guest checkout without accounts, without opening the database to anonymous writes.** A guest gets a random 32-byte token in an httpOnly cookie, and the database stores only its SHA-256 hash ([`device-token.ts`](src/lib/device-token.ts)). Every guest action goes through a Server Action and a `security definer` function that checks the hash: book, upload a receipt, request a refund, list My bookings. If the guest later creates an account, those bookings move over to it.

**Holds that expire on their own.** An unpaid booking keeps its hours for 15 minutes (from Settings). A pg_cron job runs every minute and releases overdue holds in the database, so nothing depends on a browser staying open.

**Prices that can change without rewriting history.** Each booking stores the hourly rate, paddle fee, cancellation fee and total it was made with. The owner can change prices in Settings at any time, and old bookings, refunds and exports stay correct. Money is stored as integer pesos.

**Refunds with proof.** Paid bookings are cancelled by request. The owner approves, sends the money by GCash, and attaches the transfer screenshot. That screenshot sits in a private bucket and is shown to the customer in My bookings and to the owner in a searchable history, for the day someone says "I never got it".

**Private by default.** Customer phone numbers, emails and payment receipts are never public. Receipts and refund proofs live in private Storage buckets behind short-lived signed URLs. Public lists show "Maria S.", never a full name or number.

## Testing

- **312 end-to-end tests** (Playwright): 104 scenarios, each set up for an iPhone (WebKit), an Android phone (Chromium) and desktop Chrome. They run automatically against the staging deployment after every merge. Test data is tagged and deleted after each run, so runs can share one database.
- **8 SQL check suites** ([`supabase/checks/`](supabase/checks)): about 540 checks on every database function and RLS policy. Each suite runs inside a transaction that is rolled back.
- A **360 px mobile checklist** on every screen: no sideways scroll, 44 px+ tap targets, safe areas.

## Project layout

```
src/app/(site)/      customer pages: book, my-bookings, open-play, community, feedback, login, profile
src/app/(admin)/     the owner dashboard (its own layout: navy sidebar, title bar)
src/app/_landing/    the landing page scene
src/lib/             booking time, settings, feeds, validation, Supabase clients
supabase/migrations/ schema, RLS policies and Postgres functions
supabase/checks/     rolled-back SQL test suites
e2e/                 Playwright tests (and e2e/portfolio/, which takes these screenshots)
docs/                SPEC.md (product spec), DESIGN.md (design guide), SETUP.md (setup)
```

## Run it locally

Setup (Supabase project, environment variables, owner account, Vercel, tests) is in [`docs/SETUP.md`](docs/SETUP.md). The product spec is in [`docs/SPEC.md`](docs/SPEC.md) and the design guide in [`docs/DESIGN.md`](docs/DESIGN.md).

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint
npm run build
npm run test:e2e     # Playwright, see docs/SETUP.md Part 7
npm run screenshots  # re-take the screenshots in this README with demo data
```

## What's next

Kept out of v1 on purpose:
- email (booking confirmations, forgot-password), through Gmail SMTP or Resend
- an online payment gateway
- more than one court

## License

All rights reserved. The code is public to read as a portfolio piece, but it isn't licensed for reuse. The photos and brand belong to the court.
