# Udyogpur City Center — design

Date: 2026-12-18 · Status: draft for the owner's approval

## 1. Intent

Udyogpur is a walkable 3D startup city (Three.js + Rapier + Vite + TypeScript, static site, no server today).
Its 192 plots show "BUILD HERE" but only a code change (`STORES` in `src/config/storesConfig.ts`) can occupy one.

The owner wants the city to *work like a startup city*: a founder walks into one civic building, registers
their startup, books a place to work (a floor or a whole building), signs a written agreement, buys or books
what the business needs (furniture, tech, services), and pays for all of it with a coin.
**Everyone sees the result live**: when one visitor books plot N-07, every open city shows it taken within
about a second.

## 2. Goals

1. **City Center building** (উদ্যোগপুর সিটি সেন্টার / Udyogpur City Center): a three-storey civic tower
   visitors can walk into, with a lift panel to move between floors.
   - **Ground — Registration Hall.** Counter (press E): register a startup.
   - **Floor 1 — Business Market.** Stalls in three sections: Furniture, Tech, Services. Buy items, book services.
   - **Floor 2 — Booking & Agreement Office.** Book a space, read and sign the agreement, see your agreements.
2. **Registration.** Startup name (EN, optional BN), sector, founder name, brand colour, a 1–2 letter monogram.
   One startup per visitor account.
3. **Spaces to book.** Every existing plot is a two-storey building (the shared shell already used by
   VOLTA LABS / ATELIER NORD). A startup books **one floor** (ground or first) **or the whole building**.
   Two different startups may hold the two floors of one building. Plots already given to a STORES brand are
   never bookable.
4. **Real-time booking with a real agreement.**
   - Pick a plot (from the office's list/map, or press E at a plot's "BUILD HERE" sign → it points you to the
     office), a floor or whole building, and a term: 1, 6 or 12 months (real calendar months from today).
   - The agreement is generated as a readable document: agreement number (e.g. `UCC-2026-000123`), the two
     parties (Udyogpur City Center Authority and the startup + founder), the space, the term with start/end
     dates, rent per month, deposit, total, and ~8 plain clauses (use, no subletting, renewal, end/expiry,
     deposit return, conduct, disputes, "this is an in-city agreement, not a legal contract").
   - The founder signs by typing their full name exactly and ticking "I agree". Signing and paying is one
     atomic step: coins are taken, the booking is created and the agreement stored — or nothing happens.
   - Afterwards: the agreement can be viewed again, printed and downloaded (HTML/print-to-PDF), in EN and BN.
   - Instantly for everyone: the plot's sign shows the startup's name and colours, the map and sky view mark
     it occupied, and walking up to it shows a branded shell (fascia with the startup name and monogram).
     Floor-only bookings show "1 floor free" on the sign.
   - When an agreement's end date passes, the space becomes free again (no auto-renew). "Renew" on an active
     agreement extends it by a new term, paid upfront.
5. **Business Market.**
   - **Furniture:** desk, office chair, sofa, bookshelf, meeting table, plant, whiteboard, reception counter.
   - **Tech:** laptop, desktop PC, Wi-Fi router, printer, projector, CCTV kit, smart TV, server rack.
   - **Services (booked for a date + time slot):** internet setup, office cleaning, accountant, interior design,
     trade-licence help, logo & branding, security guard, photographer.
   - Vendors are fictional local businesses (no real brand names or logos).
   - Buying needs a registered startup; furniture and tech also need an active booking (they are "delivered"
     there). Bought furniture/tech appears inside the startup's own building as simple procedural models in
     fixed spots (desks, chairs, plants, a laptop on a desk, etc.).
   - Service slots are shared: each service has a limited number of slots per day (e.g. 4 per day, 10:00–18:00,
     next 14 days). A slot taken by one startup shows as taken for everyone, live.
6. **Coins — Udyog Coin (UC).**
   - Play coins only, not real money; cannot be bought, sold or withdrawn.
   - 10,000 UC welcome bonus on first registration; 500 UC daily bonus (claim once per calendar day, Asia/Dhaka).
   - A wallet chip in the HUD shows the balance; clicking opens a history (date, what, ±amount, balance after).
   - The balance can never go below zero; every change is written to a ledger by the server.
   - Prices (starting values, kept in one config file and in the database):
     - Rent per month: one floor 1,200 UC, whole building 2,000 UC; Main Street places (C-01…C-10) ×2;
       deposit = one month's rent, returned to the wallet when the agreement ends or is ended early (no rent refund).
     - Market items 80–1,500 UC; services 150–900 UC.
7. **Bilingual.** All new UI text in EN and BN via the existing `src/i18n/i18n.ts`.
8. **Analytics.** New events (`register`, `book`, `buy`, `service_book`, `coins_daily`) in the existing
   analytics module and dashboard.

## 3. Non-goals

- Real money, real payments, buying coins, bKash, cards.
- A legally binding contract or e-signature service.
- Passwords / email / Google login (later; Supabase supports adding it to anonymous accounts).
- Trading or sending coins between visitors, auctions, rent price changes by players.
- Players editing their building's architecture; seeing other visitors walk around (multiplayer avatars).
- Admin panel (the owner uses the Supabase dashboard).

## 4. Anti-goals (would count as failure even if it "works")

- Coins or bookings that a visitor can fake by editing the browser (all money and booking logic runs in the
  database, not in the page).
- Two startups holding the same floor at the same time — even if they click in the same second.
- The city breaking or freezing when Supabase is unreachable or not configured: the rest of the city keeps
  working; the City Center shows "Booking service is offline" and its counters are disabled.
- The `service_role` key, or any secret, in the repo or the page.
- A noticeably slower city: Supabase loads lazily, the City Center streams like other buildings, frame time on
  Main Street unchanged.

## 5. Constraints

- Existing stack: Three.js r0.187, Rapier, Vite 8, TypeScript strict (`noUnusedLocals`), vitest, puppeteer e2e
  (`tests/e2e/run.mjs`, currently 102/102), unit 49/49. All must stay green.
- One new dependency: `@supabase/supabase-js`.
- The owner creates the Supabase project and provides the Project URL + anon key; these go in `.env`
  (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), with `.env.example` committed and `.env` git-ignored.
- The database schema ships as one SQL file in the repo (`supabase/schema.sql`) that the owner pastes into the
  Supabase SQL editor (and re-runs safely: idempotent). The owner must enable **Anonymous sign-ins** in
  Authentication settings; the README says so step by step.
- Supabase free projects pause after ~1 week without traffic; the README notes it.

## 6. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Own Node server (extend `scripts/serve.mjs`) + `node:sqlite` + push updates | No accounts, free locally; going online needs a Node host the owner maintains. |
| **B** | **Supabase (chosen)** — Postgres, anonymous auth, row-level security, Realtime, SQL functions | Online with no server to run; free tier; coins safe via SQL functions. Needs the owner's project + keys; free tier pauses when idle. |
| B′ | Firebase | Safe coin logic needs Cloud Functions → paid Blaze plan; NoSQL makes "one booking per floor" and "no negative balance" harder. |
| C | Peer-to-peer | No authority: double bookings, untrustworthy coins. Rejected. |

The owner picked **Supabase**.

## 7. How it works (decided parts)

**Identity.** On first visit the page signs in anonymously with Supabase (session kept in the browser). That
user id owns the wallet, the startup, bookings and orders. Clearing the browser loses the account (noted in UI).

**Database (sketch — builder finalises).**
- `wallets(user_id pk, balance int check >= 0, last_daily date)`
- `ledger(id, user_id, amount, balance_after, kind, ref, created_at)`
- `startups(id, owner unique, name_en, name_bn, sector, founder, colour, monogram, created_at)`
- `bookings(id, startup_id, plot_id, floor ∈ {ground, first, whole}, starts_on, ends_on, rent, deposit, status, agreement_no)`
  with an exclusion rule: no two active bookings overlap on the same plot and floor, and `whole` conflicts with both floors.
- `agreements(agreement_no pk, booking_id, text_en, text_bn, signed_name, signed_at)`
- `orders(id, startup_id, item_id, qty, price, booking_id, created_at)`
- `service_slots(service_id, day, slot, startup_id, unique(service_id, day, slot))`
- `catalog(item_id pk, kind, price, ...)` and `plot_prices` (or a rule) so prices are enforced server-side.
- `reserved_plots(plot_id)` — the plots held by STORES brands.
- RLS: everyone may read `startups`, active `bookings` (public fields) and `service_slots` (taken/free);
  a user reads only their own wallet, ledger, orders, agreements. **No direct inserts/updates from the client** —
  only through `security definer` functions: `register_startup`, `claim_daily`, `book_space`, `renew_booking`,
  `end_booking`, `buy_item`, `book_service`. Each checks ownership, prices from the DB, balance, and writes the ledger.
- Expiry: bookings past `ends_on` count as free in every read and conflict check (no cron required);
  deposit return happens when the owner's next call sees it (or on `end_booking`).
- Realtime: the client subscribes to changes in `bookings`, `startups`, `service_slots`.

**Client.**
- A small `Backend` interface (`src/net/backend.ts`) with two implementations: `SupabaseBackend` and
  `LocalBackend` (in-memory, same rules) used when no keys are set and by the unit/e2e tests.
- Live occupancy feeds the existing plot status, so the map, sky view, signs and streamer all update from one place.
- UI as HTML panels in the existing HUD style (like the cart / NPC card), opened by pressing E at counters/stalls.

**Placement.** North of Main Street, mirroring the park: behind the north plaza hedge, with a gate in that hedge,
clear of roads, plots and the park. Teleport key **7** goes to its door. Builder confirms the exact spot against
`cityPlan.ts` and adds a unit test like the park's.

## 7a. Settled after review (designer's calls, owner may override)

- **No keys = offline.** Production without `VITE_SUPABASE_*` shows "Booking service is offline" and disables
  the counters. `LocalBackend` (in memory) is only for tests and dev, switched on with `?backend=local`;
  it is tree-shaken out of production unless that flag path is used (it may ship; it is small).
- **Reserved plots.** `schema.sql` contains the reserved-plot list generated from `STORES` by
  `npm run db:sql` (a script that rewrites only that section); a unit test fails if the SQL and `STORES`
  disagree. If a brand is later given a plot a startup holds, the build-time check reports the conflict and
  the brand must pick another plot — a live booking is never taken away.
- **Inside a booked building.** The existing enterable two-storey shell is used. Whole-building tenant: their
  name on the fascia and blade sign. Split building: ground tenant on the fascia, first-floor tenant on the
  blade sign and a decal on the upper windows; each startup's furniture stays on its floor.
- **Time zone.** Asia/Dhaka for every "today": daily bonus, agreement start/end dates, expiry, service days.
- **Frozen details.** Startup details can't be edited after registration (for now). Each agreement stores a
  frozen snapshot of its fields (written by the server function, so they can't be faked) plus a template
  version; the EN/BN text is rendered from that snapshot by the page.
- **Limits (owner's decision).** A startup holds **one active space at a time** (a floor or a whole building),
  enforced in the database. Supabase's built-in rate limit on anonymous sign-ins stays on. No CAPTCHA.
  Because of this, furniture/tech is always delivered to that one space.
- **Items after a booking ends.** Bought items stay owned by the startup ("in storage") and appear again in
  its next booked space.

## 8. Left to the builder

- Exact architecture, materials and interior layout of the City Center; lift panel look.
- Exact catalogue entries, vendor names, prices within the ranges above, service slot counts.
- Agreement clause wording (EN + BN) within the content listed in 2.4.
- Furniture model details and where they sit inside a startup building.
- Table/function names and SQL details, as long as the rules in 4 and 7 hold.
- Test split, as long as: unit tests cover pricing, agreement text, conflict rules (LocalBackend), and e2e covers
  register → book → sign → sign appears on plot → buy → service slot, using LocalBackend; plus one optional
  smoke test against real Supabase when keys are present.
