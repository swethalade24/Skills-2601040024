# SkillSwap — Peer Skill Exchange

SkillSwap is a peer skill-exchange web application built with plain HTML, CSS, JavaScript, `supabase-js` (CDN), and a Supabase Postgres backend.

**Roll No:** `2601040024`

## Completed Features

- **Marketplace:** Displays 12+ peer skill offers with title, mentor, category, level (`Beginner` / `Intermediate` / `Advanced`), duration (`30` / `60` min), cost (`1`–`5` credits), average rating, and open/taken/past slots over the next 7 days. Supports combined search (title or mentor), category filter, level filter, and sorting by cost or rating. Offers without open future slots display **Fully Booked**.
- **Wallet:** Every member starts with `10` credits (`balance = 10 + sum of ledger`). Displays starting credits, net ledger delta, current balance, and full transaction ledger (`date`, `type`, `amount`, `booking ID`, `skill`).
- **Booking Rules:** Atomic `book_slot` RPC with row-level locking (`FOR UPDATE`) and server `now()` checks. Enforces single-learner slots, deducts credits immediately, generates unique booking IDs (`BK-xxxx`), and blocks with distinct messages for: own offer, slot in past, slot taken, 3 active bookings limit, overlapping session, and insufficient credits.
- **My Sessions:** Lists learner bookings (`Booked`, `Completed`, `Cancelled`). Allows cancellation only on `Booked` sessions (2+ hours before start = full refund; under 2 hours = `floor(cost / 2)`) and reopens the slot. Allows learners to rate `Completed` sessions once (`1`–`5`), updating offer averages.
- **Mentor Desk:** Form to publish new skill offers with validation and future slots. Lists bookings on the mentor's own offers sorted by start time, and allows completing only `Booked` sessions after start time (`complete_booking`) to credit mentor earnings.
- **Demo Switcher & Reset:** Header member selector switches across 4 fictional demo members and updates every view; **Reset Demo Data** calls `reset_demo()` to restore relative seed data.
- **Additional Features:** Landing hero section (`Explore Skills`, `Become a Mentor`, editable roll number placeholder), **Recommended For You** personalized picks, **Skill Champions** leaderboard, **Interactive 7-Day Session Calendar**, **Export CSV** on Credit Wallet, and **Dark Mode** toggle.

## Database Setup

1. Create a Supabase project (free tier).
2. Open the Supabase SQL Editor (or run via Supabase MCP) and execute [`schema.sql`](schema.sql).
   - Creates `members`, `offers`, `slots`, `bookings`, and `ledger` tables with constraints and indexes.
   - Enables Row-Level Security (`anon` can only `SELECT`).
   - Creates `SECURITY DEFINER` RPC functions: `book_slot`, `cancel_booking`, `complete_booking`, `rate_booking`, `create_offer`, and `reset_demo` (plus read-only `get_server_now`).
   - Runs `SELECT reset_demo();` at the end to seed initial members, offers, slots, bookings, and ledger entries.
3. Set `SUPABASE_URL` and the public `SUPABASE_ANON_KEY` in [`config.js`](config.js) (never place `service_role` keys or passwords in client files).
4. Serve the root folder with any static server or deploy directly to Vercel (no build step).

## AI Tools Used

- **Antigravity (Gemini 4 Hydrogen)** with the **Supabase MCP plugin** for schema authoring, database deployment, security/performance advisor checks, and verification.

## Known Issues

- Demo mode uses a member-switcher dropdown without user authentication (`anon` key + `SECURITY DEFINER` RPCs); production use would require Supabase Auth and per-user `auth.uid()` RLS/RPC checks.
- No automated push notifications or email reminders are configured for upcoming booked sessions.
# Skillswap
