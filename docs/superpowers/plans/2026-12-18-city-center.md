# City Center, Coins & Live Booking — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A walkable three-storey City Center where a visitor registers a startup, books one floor or a whole plot building with a signed agreement, buys furniture/tech, books service slots, all paid in Udyog Coin, with every booking visible to all visitors live via Supabase.

**Architecture:** All money/booking rules live in Postgres `security definer` functions (`supabase/schema.sql`); the page talks to them through a `Backend` interface with a Supabase implementation and an in-memory `LocalBackend` that applies the same rules (tests, dev, `?backend=local`). An `Occupancy` model turns public state (startups, bookings, orders) into plot status + tenant buildings that the streamer, signs, map and sky view read.

**Tech Stack:** Three.js r0.187, Rapier, Vite 8, TypeScript strict, vitest, puppeteer e2e, `@supabase/supabase-js` v2.

**Spec:** `docs/superpowers/specs/2026-12-18-city-center-design.md`

## Global Constraints

- No real money; UC only. Welcome 10,000 UC, daily 500 UC (Asia/Dhaka day).
- Rent/month: floor 1,200 UC, whole 2,000 UC, Main Street (C-01…C-10) ×2; deposit = 1 month's rent; terms 1/6/12 months.
- One active space per startup; one startup per account; no CAPTCHA.
- Client never writes tables directly; only RPC functions. No `service_role` key anywhere.
- Asia/Dhaka for every "today". Agreement no. `UCC-YYYY-NNNNNN`.
- Without keys: City Center counters show "Booking service is offline"; rest of city unaffected.
- EN + BN for all new text. tsc strict + `noUnusedLocals`. Unit + e2e stay green.

## Review Focus

1. Two bookings racing for the same floor → exactly one wins (advisory lock + partial unique indexes; LocalBackend test).
2. Whole building vs a booked floor (and floor vs whole) → refused.
3. Balance exactly equal to price → allowed, ends at 0; one coin short → refused, nothing written.
4. Expired booking → plot free for everyone, deposit back once (not twice) — test with injected clock.
5. Typed signature not matching founder name (case/spacing) → refused; trimmed, case-insensitive match accepted.

---

### Task 1: Economy config + agreement text
**Files:** Create `src/economy/catalog.ts`, `src/economy/agreement.ts`, `src/economy/time.ts`; Test `tests/unit/economy.test.ts`
**Produces:** `PRICES`, `rentFor(plot, floor): number`, `CATALOG: CatalogItem[]` (`{id, kind:'furniture'|'tech'|'service', en, bn, vendorEn, vendorBn, price, model?}`), `SERVICE_SLOTS = ['10:00','12:00','14:00','16:00']`, `SERVICE_DAYS = 14`; `dhakaToday(now?)`, `addMonths(day, n)`; `AgreementSnapshot`, `renderAgreement(snap, lang): {title, rows, clauses}`, `agreementHtml(snap, lang): string`.
- [ ] Tests: Main Street whole = 4,000; N-01 floor = 1,200; addMonths('2026-01-31', 1) = '2026-02-28'; agreement EN and BN contain number, both parties, dates, totals, ≥8 clauses.
- [ ] Implement, run `npx vitest run tests/unit/economy.test.ts` → PASS.

### Task 2: Backend interface + LocalBackend
**Files:** Create `src/net/types.ts`, `src/net/localBackend.ts`; Test `tests/unit/localBackend.test.ts`
**Produces:** `interface Backend { ready: Promise<void>; online: boolean; me(): Promise<MyState>; publicState(): Promise<PublicState>; registerStartup(r); claimDaily(); bookSpace({plotId, floor, months, signedName}); renewBooking(months); endBooking(); buyItem(itemId, qty); bookService(serviceId, day, slot); subscribe(cb): () => void }` — errors as `BackendError(code)` with codes `no_startup|has_startup|taken|has_space|no_space|funds|signature|bad_input|reserved|already_claimed|offline`.
- [ ] Tests for each Review Focus line + welcome/daily/one-startup/one-space/service-slot uniqueness/orders need space.
- [ ] Implement with injectable clock and multi-user (`asUser(id)`), run → PASS.

### Task 3: Supabase schema + backend
**Files:** Create `supabase/schema.sql`, `src/net/supabaseBackend.ts`, `src/net/backend.ts` (`createBackend()`), `.env.example`, `.gitignore`; Test `tests/unit/schemaSync.test.ts`
- [ ] Schema: tables, RLS (public read startups/bookings/orders/service_slots; own wallet/ledger/agreements), RPC functions mirroring LocalBackend, realtime publication; generated `plots`/`catalog` section between `-- BEGIN GENERATED` / `-- END GENERATED`.
- [ ] schemaSync test: generated section equals `generatedSql()`; `UPDATE_SQL=1` rewrites it (`npm run db:sql`).
- [ ] `npm i @supabase/supabase-js`; lazy import in `createBackend()`.

### Task 4: Occupancy → plots, signs, map, tenant buildings
**Files:** Create `src/economy/occupancy.ts`; Modify `src/config/cityPlan.ts` (tenant fields + `occupantOf`), `src/world/city.ts` (dynamic tenant slots, unload), `src/world/building.ts` (`dispose`, furniture), `src/world/cityLayout.ts` (`refreshPlots`), `cityMap.ts`, `placeCard.ts`, `skyView.ts`.
- [ ] Unit test: applying a public state marks plots occupied/partial and frees expired.

### Task 5: City Center building
**Files:** Create `src/config/centre.ts`, `src/world/cityCentre.ts`; Modify `src/world/street.ts` (north gate); Test `tests/unit/centre.test.ts` (clear of roads/plots/park, gate in a gap between Main Street slots).

### Task 6: Panels, wallet, wiring
**Files:** Create `src/ui/centrePanel.ts`, `src/ui/wallet.ts`; Modify `index.html`, `style.css`, `i18n.ts`, `main.ts`, analytics, README.

### Task 7: E2E
**Files:** Modify `tests/e2e/run.mjs` — `?backend=local`: teleport 7, register, wallet 10,000, book N-01 whole 1 month, sign, plot occupied + tenant building built, buy desk, book service slot, a second user's booking appears live, offline message without backend.
