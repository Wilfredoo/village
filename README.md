# Village

A small place for the people who matter. Up to 48 contacts, one conversation at a time,
messages that take an hour to arrive and fade 21 days later. No phone numbers, no read
receipts, no "last seen", no media, no ads.

## Phase 1 (this build)

- Invite-only sign-up: invite code + username + private email. No phone number.
- Contacts: up to 48. Nobody can write to you until you accept their invite, which carries a 21-character reason.
- The core: up to 5 of your closest people.
- Tags: a contact can carry several (family, film…). Home shows your tags as blocks.
- One conversation at a time. Contact blocks show who wrote, never what they wrote.
  - Green ring: they wrote. Yellow ring: they wrote something important.
- Messages: 221 characters, words only. Each one takes **1 hour** to arrive: a messenger walks it over.
  Until it arrives you can edit it or call it back. Messages vanish 21 days after arriving.
- Fading: a contact you haven't talked to in 21 days moves to the outskirts. After 21 more days they're gone, unless one of you writes.
- Settings: avatar, username, invite codes for friends, about, sign out, delete account. Report and block are in each contact's menu.

Next phases: campfires (groups of 3–12), the verse (2D village), the emergency button, notifications, the daily bell, nearby.

## Where the rules live

All limits and privacy rules are enforced by the database (`supabase/migrations/0001_phase1.sql`)
through row-level security, triggers and server functions. The app can't be tricked into
breaking them. `npm run test:db` runs 50 checks against a real Postgres
(needs a local PostgreSQL install).

## Setup (about 15 minutes, once)

### 1. Supabase (database and login)
1. Create a free project at supabase.com.
2. **SQL Editor**: paste and run `supabase/migrations/0001_phase1.sql`.
3. **Database → Extensions**: enable `pg_cron`. Then run `supabase/migrations/0002_schedules.sql` in the SQL Editor (this is the real deletion job).
4. Edit `supabase/seed.sql` so the founder code is something only you know, then run it. This is your own sign-up code.
5. **Authentication → Sign In / Providers → Email**: keep email enabled. For the friends beta, turn
   **Confirm email** off: Supabase's built-in mailer only sends a few emails per hour. Add your own SMTP later and turn it back on.
6. **Project Settings → API**: copy the project URL and the anon (publishable) key.

### 2. Netlify (hosting)
1. Add new site → Import from GitHub → `village`. Build settings come from `netlify.toml`.
2. Site configuration → Environment variables: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (optional: `VITE_CONTACT_EMAIL` for "Contact the maker").
3. Deploy. Every branch and pull request gets its own preview link.
4. Back in Supabase, **Authentication → URL Configuration**: set Site URL to your Netlify address.

### 3. iPad
Open the site in Safari → Share → **Add to Home Screen**. It opens full-screen like an app,
and updates itself when a new version is deployed.

## Local development
```
cp .env.example .env   # fill in your Supabase values
npm install
npm run dev
```
