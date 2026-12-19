# City v2 · Phase 2: the civic row (Admin Building · City Center · Bank) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an Admin Building and a Bank on either side of the City Center, give the Bank the balance, the statement and the daily bonus, and add teleports 8 and 9.

**Architecture:**
- **Data.** A new pure module, `src/config/civic.ts`, describes the three buildings and all their counters. It replaces the City-Center-only `STATIONS` and `centreFloorAt`.
- **3D.** The City Center's construction code is pulled out into one shared builder, `CivicHall`. The City Center, the Admin Building and the Bank are three uses of it.
- **Panel.** The existing counter overlay (`CentrePanel`) learns which building it is in, and gains the Bank's and the Admin's views.
- **Statement.** The full statement is a new read-only `Backend.statement()` call. It reads the `ledger` table that the visitor is already allowed to read, so there is no new SQL.

**Tech Stack:** Three.js r0.187, Rapier, Vite 8, TypeScript strict (`noUnusedLocals`), vitest, the puppeteer e2e suite, Supabase JS.

**Spec:** `docs/superpowers/specs/2026-12-18-city-v2-design.md`, section 5B; the order of work is in §6, step 2.

## Global Constraints

- The three buildings stand side by side north of Main Street on the City Center's forecourt line:
  - Admin Building at about x −60…−28;
  - City Center unchanged at x −22…22;
  - Bank at about x 28…60.
- Each building has its own gate in the north hedge, in a lane between Main Street places, by the same rule as the City Center's gate.
- **Teleports:** **8** goes to the Admin Building and **9** to the Bank. The HUD hint changes from 1–7 to 1–9.
- **The Admin Building** has two floors, built with the same kit as the City Center:
  - ground floor: the Design Gallery and the "Choose your building" counter;
  - first floor: the "Design your rooms" counter.
- **The Bank** has one floor, in banking-hall style, with three counters:
  - **Balance:** the coin balance, the deposit held, the rent end date and the next renewal cost.
  - **Statement:** the full ledger, paged and filtered (all / in / out), showing the date, what each entry was for and its amount.
  - **Daily bonus:** moved here from the City Center.
- The City Center's wallet counter becomes a sign pointing to the Bank.
- The HUD wallet button stays and opens the Bank's balance view, without teleporting.
- **Server:** nothing new. The balance and the ledger already exist (`wallets`, `ledger`; RLS lets a visitor read only their own rows). `supabase/schema.sql` is not changed in this phase.
- **Text:** all new text exists in English and Bangla (`src/i18n/i18n.ts`).
- **Draw calls:** about today's level, 300–1,700 outside. The e2e budget is spawn ≤ 1,773 and N-01 ≤ 83 (the Phase 1 baseline +10%).
- **No flicker:** no two coplanar surfaces may overlap. That includes the forecourts, the paving and the hedge.
- **Tests:** the e2e suite uses only `?backend=local` or `?backend=offline`. Never the real Supabase project.

## Review Focus

1. **A visitor with no startup goes into the Bank** (or presses the wallet button before registering). Every Bank counter must say "register first", and the City Center's register counter must still be reachable. Pinned in Task 5's e2e.
2. **A statement with more than one page**, and switching the filter while on page 2. The page must go back to 1, the totals must match the filter, and "next" must stop at the last page. Pinned in Task 2's unit tests.
3. **Riding the Admin Building's lift.** It must take you to the Admin Building's own floors, never to the City Center's lift. The floor name in the HUD must be the Admin's. Pinned in Task 5's e2e.
4. **Walking from Main Street through each new gate up to each door** with no invisible wall in the way, and coming back out. Pinned in Task 1 (gate lanes, unit) and Task 5 (walk, e2e).
5. **Switching language while a Bank view is open.** It must redraw in Bangla, with Bangla digits in the amounts and dates. Pinned in Task 5's e2e.

---

### Task 0: Baseline

- [ ] Back up `src/`, `tests/`, `index.html` and `README.md` to `scratchpad/v2p1-backup/`. The folder is not a git repo, and the backup is the rollback.
- [ ] Run `npx tsc --noEmit`, `npx vitest run` and `node tests/e2e/run.mjs` (after `npm run build`).
  - Expected: tsc clean, 95/95, 132/132.
  - Record the spawn and N-01 draw calls in the ledger.

### Task 1: The civic row as data

**Files:**
- Create: `src/config/civic.ts`
- Modify: `src/config/centre.ts`, which keeps `CENTRE`, `LIFT`, `LIFT_FRONT`, `FORECOURT`, `COUNTER_D` and `FLOOR_NAMES`; its `STATIONS`, `Station`, `StationId`, `centreFloorAt` and `inCentre` move to `civic.ts`.
- Create: `tests/unit/civic.test.ts`. It replaces the station and floor parts of `tests/unit/centre.test.ts`; the City Center position and gate tests stay there.

**Interfaces (produces):**

```ts
export type CivicId = 'admin' | 'centre' | 'bank';
export type StationId =
  | 'register' | 'furniture' | 'tech' | 'services' | 'booking' | 'agreements'   // City Center
  | 'choose-type' | 'design-rooms'                                              // Admin
  | 'balance' | 'statement' | 'daily'                                           // Bank
  | 'lift';
export interface CivicBuilding {
  id: CivicId; en: string; bn: string;
  x0: number; x1: number; z0: number; z1: number;
  y0: number; floorH: number; floors: number;
  gate: { x: number; w: number }; door: { x: number; w: number; h: number };
  colour: string; wall: number;
  floorNames: readonly { en: string; bn: string }[];
  lift: { x: number; z: number; w: number; d: number } | null;   // null: one floor, no lift
  forecourt: { x0: number; x1: number; z0: number; z1: number };
}
export interface Station { id: StationId; building: CivicId; floor: number; x: number; z: number; yaw: number }
export const ADMIN: CivicBuilding;  export const BANK: CivicBuilding;
export const CIVIC: readonly CivicBuilding[];          // [ADMIN, centre (from CENTRE), BANK], west to east
export const civicById: (id: CivicId) => CivicBuilding;
export const STATIONS: readonly Station[];
export const civicFloorY: (b: CivicBuilding, floor: number) => number;
export const liftFront: (b: CivicBuilding) => { x: number; z: number };
export function civicAt(x: number, y: number, z: number): { building: CivicBuilding; floor: number } | null;
export const inCivic: (x: number, z: number) => boolean;
/** The north hedge's gaps (every building's gate), sorted west to east. */
export const NORTH_HEDGE_GAPS: readonly { x0: number; x1: number }[];
```

**Values the spec leaves to the builder (my calls, record them as rulings if changed):**

| | Admin | Bank |
|---|---|---|
| x0…x1 | −60…−28 | 28…60 |
| z0…z1 | −72…−44 (the City Center's line) | −72…−44 |
| y0 · floorH · floors | 0.15 · 4.6 · 2 | 0.15 · 5.6 · 1 (a tall banking hall) |
| gate | x −36, w 3.4 (the lane between the north places at x −48 and x −24) | x 36, w 3.4 |
| door | x −44, w 4.4, h 3.2 | x 44, w 4.4, h 3.6 |
| colour | `#8c6cf0` | `#e3b341` |
| lift | 4 × 4 m in the back-left corner (x −55.5, z −68.5) | none |
| forecourt | x −58…−30, z −44…−27 | x 30…58, z −44…−27 |
| floor names | G "Design Gallery · ডিজাইন গ্যালারি"; 1 "Room Planning · রুম পরিকল্পনা" | G "Banking Hall · ব্যাংকিং হল" |
| stations | `choose-type` (f0, x −38, z −62); `design-rooms` (f1, x −44, z −62); `lift` on f0 and f1 | `balance` (x 34), `statement` (x 44), `daily` (x 54), all at f0, z −62 |

- The City Center keeps every station it has except `wallet`.
- In `civic.ts` the City Center's entry is built from `CENTRE`, so nothing about the City Center moves.

- [ ] **Step 1: Write the failing tests** in `tests/unit/civic.test.ts`:
  - `the three buildings stand side by side, west to east, on the City Center's line`:
    - `CIVIC.map(b => b.id)` is `['admin','centre','bank']`;
    - all share `z0 −72` and `z1 −44`;
    - each `x1` is at least 6 m before the next one's `x0`;
    - the centre's numbers equal `CENTRE`'s.
  - `each stands in the civic keep-out zone, clear of every road, plot, Main Street place and the park`:
    - use `KEEP_OUT`, `ROADS`, `roadRect`, `PLOTS`, `plotRect` and `PARK`;
    - each forecourt's `z1` equals `PLAZA_EDGE_Z` (negated).
  - `every gate is in a lane between two north Main Street places and inside its own forecourt`:
    - the slot check from `centre.test.ts` is applied to every building;
    - the gate stays within the forecourt's x span;
    - `NORTH_HEDGE_GAPS` has 3 entries, sorted, with no overlaps.
  - `every counter is inside its own building, on a real floor, clear of its lift`:
    - Admin has `choose-type` on floor 0, `design-rooms` on floor 1, and `lift` on floors 0 and 1;
    - Bank has `balance`, `statement` and `daily` on floor 0, and no `lift`;
    - no station anywhere has id `wallet`;
    - no two counters on the same floor are closer than 4 m.
  - `civicAt knows the building and the floor`:
    - `civicAt(-44, ADMIN.y0, -60)` → admin, 0;
    - `civicAt(-44, civicFloorY(ADMIN,1)+0.1, -60)` → admin, 1;
    - `civicAt(44, BANK.y0, -60)` → bank, 0;
    - `civicAt(0, 0.15, -60)` → centre, 0;
    - `civicAt(0, 0, -30)` → null.
- [ ] **Step 2: Run** `npx vitest run tests/unit/civic.test.ts`. Expected: FAIL, because `civic.ts` cannot be resolved.
- [ ] **Step 3: Implement** `src/config/civic.ts` with the values above.
  - Then move every `STATIONS`, `Station`, `StationId`, `centreFloorAt` and `inCentre` import over to `civic.ts` (`main.ts`, `cityCentre.ts`, `centrePanel.ts`, `tests/unit/centre.test.ts`) and delete them from `centre.ts`.
  - `tsc` will list every user.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: all green.
  - Exception: if `main.ts` still opens `'wallet'`, it fails to compile. Task 4 replaces that; until then, map it to `'balance'`.

### Task 2: The full statement, paged and filtered

**Files:**
- Create: `src/economy/statement.ts`
- Modify: `src/net/types.ts`, `src/net/localBackend.ts`, `src/net/supabaseBackend.ts` and `src/net/backend.ts` (the offline backend)
- Test: `tests/unit/localBackend.test.ts`, and a new `tests/unit/statement.test.ts`

**Interfaces (produces):**

```ts
// src/economy/statement.ts
export type StatementFilter = 'all' | 'in' | 'out';
export const STATEMENT_PAGE = 20;
/** Newest first. page is 0-based and clamped to the last page. */
export function statementPage(entries: readonly LedgerEntry[], filter: StatementFilter, page: number): { rows: LedgerEntry[]; page: number; pages: number; total: number; sumIn: number; sumOut: number };
// Backend
statement(filter: StatementFilter, page: number): Promise<ReturnType<typeof statementPage>>;
```

- `in` means `amount > 0` and `out` means `amount < 0`.
- `pages` is at least 1, even when there are no rows.
- `sumIn` and `sumOut` are taken over the filtered set; `sumOut` is a positive number.

- [ ] **Step 1: Write the failing tests.**
  - In `statement.test.ts`:
    - 45 alternating entries give 3 pages; page 2 has 5 rows.
    - Page 7 is clamped to page 2.
    - `in` and `out` split the totals, and they add back up to `all`.
    - An empty list gives `pages 1`, `rows []`.
  - In `localBackend.test.ts`, `statement returns the visitor's own entries only, newest first`:
    - two users each claim daily;
    - a's statement has 2 rows (welcome and daily), with daily first;
    - b's rows are not in it.
  - In `localBackend.test.ts`, `statement needs a startup`: a fresh `asUser('c')` rejects with `no_startup`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/statement.test.ts tests/unit/localBackend.test.ts`. Expected: FAIL, because `statement` is missing.
- [ ] **Step 3: Implement.**
  - **LocalBackend:** call `statementPage` over the full `w.ledger`; it is no longer cut at 50.
  - **SupabaseBackend:** run `from('ledger').select('*', { count: 'exact' }).eq('user_id', uid)`, plus `.gt('amount', 0)` or `.lt('amount', 0)` when filtered, ordered by `id` desc, with `.range(page*20, page*20+19)`.
    - Get the sums from a second query, `select('amount')` with the same filter. Sum it on the page; one visitor's ledger is small.
    - Clamp the page: if `page >= pages`, re-query the last page.
  - **Offline:** throws `offline`.
- [ ] **Step 4: Run** `npx vitest run`. Expected: all green.

### Task 3: The Admin Building and the Bank in 3D

**Files:**
- Create: `src/world/civicHall.ts`
- Modify: `src/world/cityCentre.ts`, `src/world/street.ts` (the north hedge gaps), `src/main.ts`, `src/i18n/i18n.ts` and `index.html`
- Test: `tests/unit/civic.test.ts` (the hedge runs)

**Interfaces (produces):**

```ts
export class CivicHall {
  readonly root: THREE.Group;              // name: 'admin-building' | 'city-centre' | 'bank'
  constructor(scene: THREE.Scene, physics: Physics, mats: Materials, b: CivicBuilding, signs: Partial<Record<StationId, { en: string; bn: string; colour: string }>>);
  protected box(...): void; protected canvasPlane(...): ...; protected flush(): void;   // moved from CityCentre
  dispose(): void;
}
export class AdminHall extends CivicHall {}   // gallery board "Design Gallery — the 25 building types arrive here next"
export class BankHall extends CivicHall {}    // teller glass on the counters, a vault door on the back wall, a gold name band
// CityCentre extends CivicHall: keeps setBoard(), the market samples and the bench.
```

- `CivicHall` builds, from `b`: the forecourt, the shell (slabs, walls, glass front, door, canopy), the lift if `b.lift` is set, the counters of `STATIONS.filter(s => s.building === b.id)`, and the counter, name and floor signs.
  - Every part is merged per material, so each building costs a handful of draw calls, as today.
- The City Center's old wallet counter spot (x 12, z −60, floor 0) gets a wall-standing sign instead: "Wallet & daily coins → Bank (east) · ওয়ালেট ও দৈনিক কয়েন → ব্যাংক (পূর্বে)". It is not a station.
- In `street.ts`, the north hedge is cut at every `NORTH_HEDGE_GAPS` entry. The hedge builds from a pure `hedgeRuns(gaps, len)`; export it from `civic.ts` so it can be tested.
- **Teleports:**
  - `'8'`: `tp.admin`, to `(ADMIN.door.x, 0.05, ADMIN.z1 + 8)` facing north;
  - `'9'`: `tp.bank`, the same for the Bank.
  - Change `index.html`'s `<kbd>1–7</kbd>` to `1–9`.
- **`main.ts`:** each of these now goes through `civicAt` instead of the City Center's own helpers:
  - `surfaceAt` gives terrazzo in any civic building;
  - `locate()` gives `loc.centre` with the building's own name and floor name;
  - `findStation` only looks at the building and floor you are in;
  - `onLift` teleports to `liftFront(building)` at `civicFloorY(building, floor)`.
  - `window.city` gets `civic: { CIVIC, STATIONS }` for the e2e suite.

- [ ] **Step 1: Write the failing test**, `the north hedge has a gap at every gate and is solid everywhere else`.
  - `hedgeRuns(NORTH_HEDGE_GAPS, STREET.LENGTH)` covers −60…60 except the 3 gaps exactly, with no overlapping runs.
- [ ] **Step 2: Run it.** Expected: FAIL, because `hedgeRuns` is missing.
- [ ] **Step 3: Implement** `hedgeRuns`, `CivicHall` (moving code out of `CityCentre` without changing what the City Center looks like), `AdminHall`, `BankHall`, the hedge, the teleports and the `main.ts` changes above.
- [ ] **Step 4: Run** `npx tsc --noEmit` and `npx vitest run`. Expected: green.
- [ ] **Step 5: Screenshots** against the dev server, with a scratchpad script like `v2shots.mjs`. View each one, and record the draw calls in the ledger:
  1. the civic row from Main Street;
  2. inside the Admin Building on floors 0 and 1;
  3. inside the Bank;
  4. the City Center's new sign.
  - Expected: no flicker at the forecourt edges or the hedge gaps.
  - Expected: spawn ≤ 1,773 draw calls.

### Task 4: The Bank's counters, the wallet move and the Admin's counters

**Files:**
- Modify: `src/ui/centrePanel.ts`, `src/main.ts`, `src/i18n/i18n.ts` and `src/ui/style.css` (only if the statement table needs it)
- Test: `tests/unit/i18n.test.ts`. Its existing every-key-has-both-languages check covers the new keys, and the new keys are listed below.

**Behaviour:**
- `CentrePanel` gets `building: CivicId`. `main.ts` sets it from `civicAt` before `open()`, and the wallet button sets it to `'bank'`.
  - The title is `pick(b.en, b.bn)` and the floor line is `b.floorNames[floor]`.
  - The `lift` view lists `b.floorNames`.
- **`balance`:**
  - The big balance.
  - If there is a booking: deposit held (`booking.deposit`), rent paid until (`booking.ends`, as `dayText`), and next renewal cost (`booking.rent`, for one month). Otherwise: "No space booked yet."
  - Buttons to `statement` and `daily`.
- **`statement`:**
  - Three filter buttons (all / in / out) and a table of date, what, ± and after.
  - "Page N of M", with prev and next; prev is disabled on page 1 and next on the last page.
  - The totals line: in +X · out −Y.
  - Changing the filter goes back to page 1.
  - It loads through `backend.statement` and shows "Loading…" while it waits.
- **`daily`:** the claim button and its states, moved as they are from the old `wallet` view. The `coins_daily` analytics event stays.
- **`choose-type` and `design-rooms`:** a card that says what the counter will do, with a note that it opens in the next update.
  - It shows what applies today: the plot's building is Glass Office 2 floors, and the rooms are open plan.
  - It has a button to the City Center booking office.
  - This is a ruling for the owner to check: Phase 2 builds the counters; the type picker and the planner are Phases 3 and 4.
- The `wallet` view is deleted. The wallet button opens `balance` inside a panel titled with the Bank. It does not teleport.
- **New i18n keys** (en and bn each):
  - `tp.admin`, `tp.bank`
  - `bank.balance`, `bank.balanceSub`, `bank.deposit`, `bank.paidUntil`, `bank.nextRenewal`, `bank.noSpace`
  - `bank.statement`, `bank.statementSub`, `bank.all`, `bank.in`, `bank.out`, `bank.page`, `bank.prev`, `bank.next`, `bank.totals`, `bank.loading`
  - `bank.daily`, `bank.dailySub`
  - `admin.choose`, `admin.chooseSub`, `admin.rooms`, `admin.roomsSub`, `admin.soon`, `admin.today`, `admin.toBooking`
  - `centre.toBank`
  - Reuse the `cc.daily*` and `cc.kind.*` keys; delete `cc.wallet` and `cc.walletSub` if nothing uses them.

- [ ] **Step 1: Add the keys to `i18n.ts`**, then run `npx vitest run tests/unit/i18n.test.ts`. Expected: PASS. Check what that test enforces first, and if it does not check that both languages exist, add that check and watch it fail on a key with an empty `bn`.
- [ ] **Step 2: Implement the views.** Then run `npx tsc --noEmit` and `npx vitest run`. Expected: green.
- [ ] **Step 3: Screenshot each view** in English and in Bangla, with a ledger of more than 20 entries (use `?backend=local` and claim and buy a few times). View the screenshots. Expected: no clipped text and no overflow.

### Task 5: End-to-end and final check

**Files:**
- Modify: `tests/e2e/run.mjs`

- [ ] **Step 1: Update the existing checks.**
  - The wallet flow now uses `openCentre('daily')`, and `#centre-body button[data-act=daily]` is still the claim button.
  - The `the City Center stands north of Main Street` check stays.
- [ ] **Step 2: Add the section "Civic row".**
  - `the Admin Building and the Bank stand either side of the City Center`: the scene has `admin-building`, `city-centre` and `bank`.
  - `teleport 8 and 9 land at the Admin Building and the Bank`: press Digit8, then Digit9, and check where the player's feet are.
  - `you can walk in through each new gate and out again`:
    - from Main Street (z −20) at each gate x, walk north to the door and inside;
    - then the reverse;
    - the feet reach inside and back (Review Focus 4).
  - `with no startup, every Bank counter says register first` (Review Focus 1). Use a fresh `asUser`.
  - `the wallet button opens the Bank's balance, without moving you`.
  - `the balance counter shows the deposit, paid-until and next renewal after booking`. Run it after the existing N-01 booking. The deposit and the renewal each equal half of the booking's 4,000 UC price (2,000 UC each); read them from `centrePanel.me.booking` rather than hard-coding them.
  - `the statement pages and filters`:
    - after the existing buys, the statement has more than 20 rows over 2 pages;
    - the "out" filter shows only negative amounts and goes back to page 1 (Review Focus 2).
  - `the Admin Building's lift goes to its own first floor`:
    - you arrive inside `ADMIN`'s x span at `civicFloorY(ADMIN,1)`;
    - the HUD says "Room Planning" (Review Focus 3).
  - `the Admin counters say they open next update`, and the booking button opens the City Center booking view.
  - `a Bank view redraws in Bangla with Bangla digits` (Review Focus 5).
  - `offline: the Bank's counters say offline`, in the existing offline section.
- [ ] **Step 3: Run everything:** `npx tsc --noEmit`, `npx vitest run`, `npm run build` and `node tests/e2e/run.mjs`.
  - Expected: all green and no console errors.
  - Expected: draw calls within budget (spawn ≤ 1,773, N-01 ≤ 83).
- [ ] **Step 4: Update the README.**
  - Add the civic row and teleports 8 and 9.
  - Say that the wallet and the daily coins are now at the Bank.
- [ ] **Step 5: Clean up and report.**
  - Stop only the servers you started.
  - List the changed files and the screenshots.
  - Tell the owner that no SQL re-run is needed for this phase.
