# City v2 · Phase 3: 30 building types, up to a 15-floor super mall — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every rented plot (not Main Street) can look like one of 30 building types: five families of one to four floors, and a sixth, the Super Mall, of 6 to 15 floors in the style of Bangladesh's shopping malls. A startup books a floor, then chooses the type at the Admin Building. The price, the booking and the 3D building follow the type.

**Architecture:**
- **Data.** A pure module, `src/economy/buildingTypes.ts`, holds the 30 types, the default type, and the repricing rule. The page, `LocalBackend` and the SQL all use the same numbers (generated into `supabase/schema.sql`).
- **Spaces.** A booking's space becomes `whole | floor:N`. The number of floors comes from the plot's type.
- **3D.** `TypedBuilding` builds slabs, a stair core, colliders, and `dispose` once. Five family modules add the facade, roof and entrance. The same family modules draw the Admin Building's 1:30 gallery models.
- **Tall buildings.** A building of more than 4 floors gets a working lift as well as the stair. The Super Mall also gets a glass-domed atrium and hides the interiors of floors far from the visitor, so 15 floors cost no more frame time than 4.
- **Server.** One new function, `choose_building_type`, plus one public table, `plot_designs`. `book_space` learns floors.

**Tech Stack:** Three.js r0.187, Rapier, Vite 8, TypeScript strict (`noUnusedLocals`), vitest, the puppeteer e2e suite, Supabase JS.

**Spec:** `docs/superpowers/specs/2026-12-18-city-v2-design.md`, section 5C (the Admin Building's gallery is in 5B). The order of work is in §6, step 3. Rooms (5D) are Phase 4 and are not touched here.

## Global Constraints

- **One rulebook, three backends.** Every rule lives in Postgres `security definer` functions in `supabase/schema.sql`. `LocalBackend` mirrors them. `OfflineBackend` refuses them. The e2e suite never touches the real Supabase project: only `?backend=local` or `?backend=offline`.
- **Generated SQL.** The 30 types and the rent functions join the `-- BEGIN GENERATED` block (`npm run db:sql`). `tests/unit/schemaSync.test.ts` fails when it is stale.
- **Bilingual.** All new text exists in English and Bangla. Type names live in `buildingTypes.ts` (`en`, `bn`); everything else in `src/i18n/i18n.ts`.
- **No secrets.** No service-role key anywhere in the page or the repo. `.env` and `data/` are never committed (this folder is not a git repo: there are no commits, the backup in Task 0 is the rollback).
- **Streaming.** A building is built only when the visitor is near; `dispose()` removes its meshes, lights and physics.
- **Anti-goals (from the spec):**
  - No lower frame rate. Outside, the draw-call budget stays at 1,773 with the largest typed building in view. Inside the Admin Building it stays at 300 or fewer.
  - No flicker or z-fighting: no two surfaces of different materials may be coplanar and overlapping.
  - A rule the server cannot enforce (coins, ownership) is never trusted to the page alone.
- **Scope.**
  - The 30 types are for the standard 48 × 40 plots only. Main Street places C-03…C-10 keep today's shell (`main-street-shell`, 2 floors, 20 × 16 m, no choice of type).
  - The two flagship shops (C-01, C-02) are unchanged.
  - No lifts in buildings of 4 floors or fewer (stairs only). **The spec's "no lifts in tenant buildings" is lifted for buildings of more than 4 floors**, at the owner's request (Design call 9).
  - Escalators in the Super Mall's atrium are scenery: they do not move you. The lift and the stair do.
  - Money and its ledger have no real-money path. Coins stay play coins.

## Design calls (mine, for the owner to check)

1. **The numbers.** The spec leaves the models' sizes and fees to the builder. They are fixed here so tests can pin them:

   | Family (`id`) | Model 1 | Model 2 | Model 3 | Model 4 | Model 5 |
   |---|---|---|---|---|---|
   | Glass Office (`glass`) | 1 fl, 16×14 | **2 fl, 20×16 (default)** | 2 fl, 24×18 | 3 fl, 28×20 | 4 fl, 32×24 |
   | Brick Heritage (`brick`) | 1 fl, 18×14 | 2 fl, 20×16 | 2 fl, 24×18 | 3 fl, 28×20 | 3 fl, 32×24 (courtyard) |
   | Workshop (`workshop`) | 1 fl, 24×16 | 1 fl, 28×18 | 1 fl, 32×20 | 2 fl, 36×22 | 2 fl, 40×24 |
   | Bazaar Shophouse (`bazaar`) | 2 fl, 12×20 | 2 fl, 14×22 | 3 fl, 16×24 | 3 fl, 18×26 | 4 fl, 20×30 |
   | Green Eco (`eco`) | 1 fl, 16×14 | 2 fl, 20×16 | 2 fl, 24×18 | 3 fl, 28×20 | 4 fl, 32×24 (stepped) |
   | **Super Mall** (`mall`) | 6 fl, 28×22 | 8 fl, 32×24 | 10 fl, 34×26 | 12 fl, 36×28 | **15 fl, 40×32** |

   - Footprint is `w` along the street × `d` into the plot, in metres. The type's id is `<family>-<model>` (for example `glass-2`).
   - **Model number sets the price, in every family:** rent multiplier 0.8, 1.0, 1.2, 1.4, 1.6; construction fee 0, 500, 1,200, 2,000, 3,000 UC.
   - The default type, `glass-2`, has multiplier 1.0, so today's prices stay the same: a floor is 1,200 UC and the whole building 2,000 UC a month.
2. **Fit rule.** A footprint fits when `w ≤ 40` and `d ≤ 32`: a 4 m yard on all four sides of the 48 × 40 plot. The building's front sits 4 m behind the plot's building line, in a planted yard with a path.
3. **Rent.** A floor costs `1,200 × multiplier`. The whole building costs `1,000 × floors × multiplier`. Both are ×2 on Main Street. The deposit is one month's rent. Every result is a whole number of coins.
4. **Space strings.** `whole` or `floor:0` … `floor:14`. The old `ground` and `first` become `floor:0` and `floor:1` by an in-place migration in `schema.sql`. **No data reset this time** (schema version 3).
5. **Floors are 3.9 m apart, in every building.** The ground floor's 3.6 m clear height plus the 0.3 m slab is the pitch the existing stair is solved for. The stair core is a dog-leg: flight *n* climbs one way, the landing is on the slab above, flight *n+1* climbs back beside it.
6. **Choosing the type the plot already shows is refused** (`bad_input`): no fee for nothing. Choosing the smallest type from the default is allowed and refunds the difference.
7. **A type change makes no new agreement.** It writes ledger entries (a new kind, `build`, for the fee) and updates the booking's rent and deposit. Renewals and the Bank's "next renewal" read those.
8. **Months left** (for repricing) means: the smallest whole number of months `m` with `today + m months ≥ ends`. A part month counts as a whole month.
9. **The Super Mall (the owner's request: "a building of 10 or 15 floors, like Bangladesh's super malls").** The spec had four floors at most and 25 types; the owner asked for a building that goes to 10 or 15 floors, so there is a sixth family and the count is 30. What research on real Dhaka malls (Bashundhara City, Jamuna Future Park and others) says it looks like, and what the family copies:
   - **Podium plus tower.** The lower floors are wide shop floors; the building can have a narrower upper block. The facade is a glass curtain wall broken by bands of coloured aluminium-composite panels in the startup's accent colour.
   - **A central atrium** with a glass dome or skylight on top, open railings on every floor around it, and escalators drawn between the floors (scenery only, Design call "scope").
   - **A big entrance** with a deep canopy, a tall vertical sign on the facade, and a rooftop sign and plant.
   - **The top floor is a food court** and the floor below it a cinema, as in the real malls. This is a name for the floor, in the lift panel and on the directory ("Food court", "Cinema"), not extra rooms: rooms are Phase 4.
   - **Vertical movement.** A lift and the dog-leg stair, both from the ground floor to the top. A real mall has more than one stair; one is enough here. (Real malls in Dhaka that had one narrow stair have been a safety problem; the mall's stair is wide, and the lift is not the only way up.)
   - **Rent.** A floor costs the same as any other: `1,200 × multiplier`. A 15-floor whole building is `1,000 × 15 × 1.6 = 24,000` a month, more than a startup starts with: it is meant to be rented floor by floor, as real malls are.
10. **The lift** (buildings of more than 4 floors). One lift core by the stair, with a door on every floor. Pressing E at a door opens the floor panel (the existing `lift` view of the counter panel, with the building's floors and their names); choosing a floor places you at that floor's lift lobby. A guest can ride too: it is a public lobby. Floors 0 to 14 are named "Ground", "Level 1" … (Bangla: "নিচতলা", "লেভেল ১" …), the top floor of a mall "Food court", the one below "Cinema", and the tenant's name where it is rented.
11. **Frame rate on tall buildings.** The outside is always built and merged per material. The inside is merged per material per floor; only the floors within 2 of the visitor's floor are visible (the others have `visible = false`), and a visitor outside sees none of the interior. This is checked in Task 6 (meshes) and Task 9 (draw calls).

## Review Focus

1. **A type change that must not happen.** The new type has fewer floors than the startup's own floor (refused, no coins move); another startup books a floor on the plot first, or at the same moment (the plot is locked, no coins move, exactly one of two simultaneous callers wins). Pinned in Tasks 3 and 9.
2. **The money.** Going to a smaller type refunds; going to a larger one with too few coins changes nothing (all or nothing); the total the picker shows is exactly what the ledger records; a booking with 3 days left is repriced for one month; the next renewal uses the new rent. Pinned in Tasks 1 and 3.
3. **Climbing 4 floors, and riding a 15-floor lift.** No falling through a slab edge, no stuck spot in the stair, the HUD names the right floor on each, the lift opens on every floor and goes to every floor, and the frame rate holds with a 15-floor mall in view and while standing on its top floor. Pinned in Tasks 5, 6 and 9.
4. **A plot goes back to default.** When the last booking ends, the type and the building's look reset, and the old building leaves no invisible walls behind. A guest standing inside during a rebuild ends up on the pavement, not under a floor. Pinned in Tasks 3, 5 and 9.
5. **Old data and Main Street.** Bookings made as `ground` and `first` keep working after the migration, with the same rent. Main Street places keep their shell and their prices. New views redraw in Bangla with Bangla digits when the language is switched while open. Pinned in Tasks 2, 8 and 9.

---

### Task 0: Baseline

- [ ] Back up `src/`, `tests/`, `supabase/`, `index.html` and `README.md` to `scratchpad/v2p2-backup/`. The reviewer diffs against it.
- [ ] Run `npx tsc --noEmit`, `npx vitest run`, `npm run build` and `node tests/e2e/run.mjs`. Expected: tsc clean, 107 unit tests, e2e 146/146. Record these in the ledger as the baseline.

### Task 1: Building types and the money rules (pure data)

**Files:**
- Create: `src/economy/buildingTypes.ts`, `tests/unit/buildingTypes.test.ts`
- Modify: `src/economy/catalog.ts`, `src/economy/time.ts`, `src/config/cityPlan.ts` (add `typeId?: string` to `Plot`), `tests/unit/economy.test.ts`

**Interfaces:**
- Produces, in `buildingTypes.ts`:
  - `type FamilyId = 'glass' | 'brick' | 'workshop' | 'bazaar' | 'eco' | 'mall'`
  - `interface BuildingType { id: string; family: FamilyId; model: 1 | 2 | 3 | 4 | 5; en: string; bn: string; floors: number (1–15); footprint: { w: number; d: number }; fee: number; rentMultiplier: number }`
  - `FAMILIES: readonly { id: FamilyId; en: string; bn: string }[]`, `BUILDING_TYPES: readonly BuildingType[]` (30, in the table's order), `DEFAULT_TYPE_ID = 'glass-2'`, `MAIN_STREET_SHELL: BuildingType` (id `main-street-shell`, 2 floors, 20 × 16, fee 0, multiplier 1; not in the 25), `YARD = 4`, `MAX_FOOTPRINT = { w: 40, d: 32 }`.
  - `typeById(id: string): BuildingType | undefined`, `typeForPlot(plot: Pick<Plot, 'street' | 'typeId'>): BuildingType` (Main Street → the shell; else the plot's type, else the default).
  - `type TypeChange = { ok: true; fee: number; newRent: number; newDeposit: number; depositDiff: number; rentDiff: number; monthsLeft: number; total: number } | { ok: false; code: 'floors' | 'bad_input' }`
  - `quoteTypeChange(a: { street: boolean; space: Space; from: BuildingType; to: BuildingType; rent: number; deposit: number; ends: string; today: string }): TypeChange`
- Produces, in `catalog.ts`: `type Space = 'whole' | \`floor:${number}\`` (the number is 0 to 14; the page and the database both reject anything else); `floorSpace(n: number): Space`; `spaceFloor(s: Space): number | null`; `spacesOf(t: BuildingType): Space[]` (floors in order, then `whole`); `rentFor(plot: { street: boolean }, type: BuildingType, space: Space): number`; `bookingCost(plot, type, space, months)`. These replace the old `'ground' | 'first' | 'whole'` versions. `PRICES.FLOOR` and `PRICES.WHOLE` become the per-floor base (1,200) and per-floor whole base (1,000).
- Produces, in `time.ts`: `monthsLeft(today: string, ends: string): number` (Design call 8).
- Consumed by Tasks 2 to 9.

- [ ] **Step 1: Write the failing tests.** In `buildingTypes.test.ts`:
  - `has 30 types, five per family and six families, with unique ids`.
  - `every footprint fits the plot with a 4 m yard` (`w ≤ 40`, `d ≤ 32`).
  - `models run small to large in every family` (footprint area and floors never go down with the model number).
  - `the default type is glass-2 with multiplier 1 and two floors`.
  - `multipliers are 0.8, 1.0, 1.2, 1.4, 1.6 and fees 0, 500, 1200, 2000, 3000 by model number, in every family including the mall`; `the mall has 6 to 15 floors and every other family has 1 to 4`.
  - `typeForPlot gives the shell on Main Street, the default for a plot with no type, the plot's own otherwise`.
  - In `economy.test.ts`: `the default type keeps today's prices` (floor 1,200, whole 2,000, Main Street ×2 → 2,400 and 4,000); `every rent is a whole number`; `whole = 1,000 × floors × multiplier`.
  - `quoteTypeChange`: from `glass-2` to `glass-5` on `floor:0` with 5 months left: fee 3,000, `newRent` 1,920, `rentDiff` = (1,920 − 1,200) × 5, `depositDiff` 720, `total` = their sum; to `glass-1`: negative diff and `total` = fee 0 + the (negative) diffs; from `glass-2` to `glass-1` on `floor:1` → `{ ok: false, code: 'floors' }`; the same type → `{ ok: false, code: 'bad_input' }`; `whole` on a smaller type is allowed.
  - `monthsLeft`: 3 days left → 1; exactly 6 months → 6; 6 months and 1 day → 7; end of month cases (31 Jan + 1 month).
- [ ] **Step 2:** Run `npx vitest run tests/unit/buildingTypes.test.ts tests/unit/economy.test.ts`. Expected: FAIL (module missing). Then `tsc` will also fail at every old `Space` use; that is expected until Task 2.
- [ ] **Step 3:** Implement the module, the `catalog.ts` changes and `monthsLeft`. The type names: family names are real-world styles; model names are plain ("Glass Office 1" … "5" with Bangla); the owner can rename later.
- [ ] **Step 4:** The unit tests above pass. Do not run `tsc` yet.

### Task 2: Spaces become `whole | floor:N` (no change in behaviour)

**Files:**
- Modify: `src/config/cityPlan.ts` (`PlotTenants`, `occupantOf`), `src/economy/occupancy.ts`, `src/economy/agreement.ts`, `src/net/types.ts`, `src/net/localBackend.ts`, `src/ui/centrePanel.ts`, `src/main.ts` (`findPlotSign`), `src/world/tenantBuilding.ts` (`tenantStore`, `furnish`), `supabase/schema.sql`, `src/net/schemaGen.ts`, `README.md`, and every test that names `ground` or `first`
- Test: `tests/unit/occupancy.test.ts`, `tests/unit/localBackend.test.ts`, `tests/unit/schemaSync.test.ts`

**Interfaces:**
- Consumes: Task 1's `Space`, `spacesOf`, `typeForPlot`, `rentFor`.
- Produces:
  - `PlotTenants = { whole?: PlotTenant; floors: (PlotTenant | undefined)[] }`.
  - `TenantView.type: BuildingType` and `TenantView.furniture: ItemModel[][]` (one list per floor, length = the type's floors). The `key` includes the type id.
  - `Occupancy.freeSpaces(plot): { whole: boolean; floors: boolean[] }` (`floors.length` = the plot's type floors).
  - `Occupancy.apply` sets `plot.typeId` from the public state (Task 3 adds the data; for now it is always unset, so the default applies).
  - Until Task 3 every plot reads as the default type (2 floors), so behaviour is unchanged.

- [ ] **Step 1: Write the failing tests.**
  - `occupancy.test.ts`: `a floor:0 and a floor:1 booking give two tenants and a full plot`; `whole blocks every floor`; `freeSpaces has one entry per floor of the type`; `furniture is split across the floors of a whole booking` (existing behaviour, now N floors).
  - `localBackend.test.ts`: change the existing space names; add `booking floor:2 on a two-floor type is refused (bad_input)`; `the agreement text names the floor` (EN and BN).
  - `schemaSync.test.ts` keeps working: the generated block is rewritten by `npm run db:sql` in Step 4.
- [ ] **Step 2:** Run the three files. Expected: FAIL.
- [ ] **Step 3:** Refactor each file to the new `Space`. `agreement.ts`: `spaceText` gives "Ground floor / First floor / Second floor / Third floor / The whole building (N floors)" (and Bangla), so it needs the floor count: `spaceText(s: Space, floors: number, l: L)`. The snapshot stores `floors` so an old agreement still prints right.
- [ ] **Step 4:** SQL, in `schema.sql`. All of it must be safe to run more than once:
  - Convert old rows in place, before the new check: `update bookings set space = 'floor:0' where space = 'ground'` and `'first'` → `'floor:1'`. Then drop and re-add the check as `space ~ '^(whole|floor:[0-3])$'`.
  - Raise the version guard to 3 **without** deleting data: a new `if version < 3 then update schema_version set version = 3` block after the existing reset block.
  - `book_space`: accept the new strings; `taken` when the same floor, or either side is `whole`.
  - `price_rent` is now generated in `schemaGen.ts` from Task 1's rules: `price_rent(p_space text, p_floors int, p_mult numeric, p_main boolean)`.
  - Until Task 4, `book_space` uses 2 floors and multiplier 1.
- [ ] **Step 5:** Run `npm run db:sql`, then `npx tsc --noEmit` and `npx vitest run`. Expected: tsc clean; all unit tests pass.
- [ ] **Step 6:** Run `npm run build` and `node tests/e2e/run.mjs`. Expected: the same 146 checks pass (rename `ground`/`first` in the e2e where needed). This proves nothing changed for a player.

### Task 3: Plot designs and `chooseBuildingType` (LocalBackend)

**Files:**
- Modify: `src/net/types.ts`, `src/net/backend.ts` (OfflineBackend), `src/net/localBackend.ts`, `src/economy/occupancy.ts`, `src/economy/statement.ts`, `src/i18n/i18n.ts`
- Test: `tests/unit/localBackend.test.ts`, `tests/unit/occupancy.test.ts`

**Interfaces:**
- Consumes: Task 1's `quoteTypeChange`, `typeById`, `typeForPlot`; Task 2's spaces.
- Produces:
  - `interface PlotDesign { plotId: string; typeId: string }`; `PublicState.designs: PlotDesign[]`.
  - `Backend.chooseBuildingType(plotId: string, typeId: string): Promise<void>`. `OfflineBackend` throws `BackendError('offline')`.
  - New `ErrorCode`s `'locked'` (another startup holds a space on the plot) and `'floors'`; `LedgerEntry.kind` gains `'build'`. The statement's kind labels and the `cc.err.locked`, `cc.err.floors` texts exist in both languages.
  - `LocalBackend.chooseBuildingType` runs, as one all-or-nothing step: needs a startup (`no_startup`); needs an active booking on `plotId` (`no_space`); only tenant (`locked`); the type exists and differs from the plot's current one (`bad_input`); fits the floors (`floors`); funds for the total when it is positive (`funds`). Then it charges the fee (`build`), settles the deposit and rent differences (`deposit`/`rent` entries when charged, `refund` when returned), updates the booking's `rent` and `deposit`, writes the design, and clears the plot's floor plans (none exist yet; Phase 4 adds the clearing).
  - When the last booking on a plot ends, expires, or is settled, its design is deleted.

- [ ] **Step 1: Write the failing tests** (Review Focus 1, 2, 4), all in `localBackend.test.ts`:
  - `choosing a larger type charges fee + deposit difference + rent difference, and the booking shows the new rent` (read the amounts from `quoteTypeChange`, do not hard-code them).
  - `choosing a smaller type refunds and the ledger says so`.
  - `with too few coins nothing changes` (balance, booking and design the same; no ledger rows).
  - `a type with fewer floors than your own floor is refused with floors`.
  - `a second startup on the plot locks the type` (`locked`).
  - `booking a floor on a plot with a chosen type uses that type's floors` (the third floor of `glass-5` can be booked; `floor:2` on `glass-2` cannot).
  - `choosing the plot's current type is bad_input`.
  - `ending the only booking clears the design`; `an expired booking clears it on the next call`.
  - `next renewal uses the new rent`.
  - `a booking with 3 days left is repriced for one month`.
  - `two calls at once: one wins` (start both without awaiting; the second gets `locked` or `bad_input`, and the coins moved once).
  - `publicState().designs lists the chosen type`.
  - In `occupancy.test.ts`: `a plot with a design reads as that type (floors, key changes)`; `the key changes when the type changes`.
- [ ] **Step 2:** Run both files. Expected: FAIL.
- [ ] **Step 3:** Implement. Call `quoteTypeChange` and apply its result. Keep the SQL in mind: Task 4 mirrors these steps one for one.
- [ ] **Step 4:** Run `npx tsc --noEmit` and `npx vitest run`. Expected: clean; all pass.

### Task 4: The same rules in SQL, and the Supabase backend

**Files:**
- Modify: `supabase/schema.sql`, `src/net/schemaGen.ts`, `src/net/supabaseBackend.ts`
- Test: `tests/unit/schemaSync.test.ts`

**Interfaces:**
- Consumes: Task 3's behaviour (the SQL must give the same result for the same input).
- Produces: tables `building_types (id text primary key, family text, floors int, fee int, rent_mult numeric)` (generated rows) and `plot_designs (plot_id text primary key references plots, type_id text references building_types, chosen_by uuid, chosen_at timestamptz)`, both readable by `anon` and `authenticated` (RLS `select using (true)`, no write policy). Functions `choose_building_type(p_plot text, p_type text) returns void`, and `book_space`/`settle_expired`/`end_booking` updated.

- [ ] **Step 1: Write the failing test.** In `schemaSync.test.ts`: `the generated block lists all 30 building types and the new price functions`; `schema.sql defines choose_building_type and plot_designs`. Expected: FAIL.
- [ ] **Step 2:** Implement in `schemaGen.ts` (the 30 rows; `price_rent`; a `type_floors(p_plot)` helper that reads `plot_designs`, defaults to `glass-2`, and gives 2 on Main Street) and in `schema.sql`:
  - `book_space`: `p_space` must be `whole` or `floor:N` with `N < type_floors(plot)`; rent from the plot's type multiplier; the snapshot carries `floors`.
  - `choose_building_type`: the same checks and the same order as `LocalBackend` (Task 3); `perform pg_advisory_xact_lock(hashtext('owner:' …))` then the plot lock, as `book_space` does; one transaction; the ledger writes use `pay(...)` with kinds `build`, `deposit`, `rent`, `refund`.
  - `settle_expired` and `end_booking` delete the plot's `plot_designs` row when no active booking is left on the plot.
  - Grants: `revoke all … from public; grant execute … to authenticated`, as the other functions.
- [ ] **Step 3:** `SupabaseBackend`: `publicState()` also reads `plot_designs`; `chooseBuildingType` calls the RPC and maps the new error codes (`locked`, `floors`) the way the existing ones are mapped.
- [ ] **Step 4:** Run `npm run db:sql`, `npx tsc --noEmit`, `npx vitest run`. Expected: clean; all pass.
- [ ] **Step 5:** Read the new SQL once, top to bottom, against Task 3's tests (the SQL itself is not run in this project's tests). Write the result in the ledger. **Note for the final report:** the owner must run the new `supabase/schema.sql` again in Supabase (safe to repeat, no data reset), and the new bookings only work after that.

### Task 5: `TypedBuilding` core and the streamer

**Files:**
- Create: `src/world/typedBuilding.ts`, `tests/unit/typedBuilding.test.ts`
- Modify: `src/world/building.ts` (add `PlaceBuilding`), `src/world/city.ts`, `src/world/tenantBuilding.ts`, `src/main.ts`, `tests/unit/streaming.test.ts`

**Interfaces:**
- Consumes: Task 2's `TenantView` and `PlotTenants`; Task 1's types.
- Produces:
  - `interface PlaceBuilding` in `building.ts`: exactly the members the rest of the code uses (`root`, `doors`, `displays`, `pickables`, `store`, `floorAt`, `toLocal`, `spawn`, `dispose`, `applyQuality`). `Building implements PlaceBuilding`. `ShopSlot`, `CityStreamer.loaded`, `onLoad`, `onUnload` and `main.ts` use `PlaceBuilding`.
  - `FLOOR_PITCH = UPPER_FLOOR_Y` (3.9).
  - `class TypedBuilding implements PlaceBuilding`. Constructor: `(scene, physics, mats, store: StoreConfig, type: BuildingType, origin: THREE.Vector3, rotationY: number, onInspect)`. Its local frame is the shop frame (origin on the building line, +z towards the street), and the building's front sits `YARD` metres behind the origin. Methods: `floorAt(world): number | null` (0…floors−1), `stairFoot(floor: number): { x: number; y: number; z: number; yaw: number }` (local), `liftLobby(floor: number): { x: number; y: number; z: number; yaw: number } | null` (null when the building has no lift), `liftDoor(floor)` (the local position of that floor's lift door, for the E prompt), `setVisitorFloor(floor: number | null)` (Design call 11: floors more than 2 away, and every floor when `null`, are hidden), and the rest of `PlaceBuilding`.
  - A building of more than 4 floors has a lift core beside the stair: a shaft, and a door on each floor opening to a lobby that is clear of the stair and the walls. The lift itself is the panel (Design call 10); the door is a prop with a prompt. The core is solid except at the doors.
  - `CityStreamer.setTenant(plot, store, decorate?, make?)`: `make` builds the building for the slot (default `new Building`). A new callback `onRebuilt: ((plot: Plot) => void) | null` fires after a standing building is put back.
  - `tenantStore(view)` gains one `floorNames` entry per floor of the type and the "Design pending · Admin Building" window decal when the plot has no chosen type (EN and BN).
  - Signs, as in `Building`: the ground-floor tenant (or the whole-building tenant) on the fascia; upper-floor tenants on a directory board by the door, one line per floor ("2 · Name"), drawn once per rebuild.
  - `furnish(b, view)` places items on any floor, using `spotsFor(type, floor)`: a pure function giving up to 14 free spots in building-local metres, clear of the entrance, the stair core and the walls.

- [ ] **Step 1: Write the failing tests.**
  - `typedBuilding.test.ts` (pure geometry parts, no Rapier): `spotsFor stays inside the footprint and clear of the stair core and the lift lobby, for all 30 types and every floor`; `no two spots closer than 1.2 m`; `a building has a lift exactly when it has more than 4 floors`; `the lift lobby of every floor is inside the footprint and clear of the stair`; `floors more than 2 from the visitor's floor are hidden, and all interior floors are hidden when the visitor is outside` (this one on a plain `THREE.Group` of floor groups, the same function `TypedBuilding` uses).
  - `streaming.test.ts`: `setTenant with a make function builds the typed building`; `a changed type rebuilds a standing building and calls onUnload then onRebuilt`; `a plot that loses its tenant is disposed, and its colliders are gone`.
  - e2e (written now, run in Task 9): placeholder only.
- [ ] **Step 2:** Run the two files. Expected: FAIL.
- [ ] **Step 3:** Implement `TypedBuilding` with plain, unadorned walls (the families come in Task 6):
  - Slabs at `n × FLOOR_PITCH`, with a stair-core hole in each slab above ground; exterior walls with a door gap on the ground floor; a roof slab; the ground floor's door is a `SlidingDoor` as in `Building`.
  - Floors are a loop over `type.floors`, from 1 to 15: slabs, stair flights and the lift core are generated, not written out per floor. Interior floors are merged per material **per floor** into one group each, so they can be hidden.
  - The dog-leg stair (Design call 5): every riser identical, a landing on each slab, a rail on the open side, colliders for every tread or a ramp collider as `Building` does (copy the approach that already walks well; the auto-step is 0.22 m).
  - Ceiling light panels are emissive meshes; no real lights, so `applyQuality` has nothing to switch.
  - Everything is merged per material per floor.
  - `dispose()` removes meshes, geometry and physics.
- [ ] **Step 4:** `main.ts`: choose `TypedBuilding` for plots where `!plot.street`, `Building` otherwise; when `onRebuilt` fires and the player was inside that plot's footprint, `teleport` them to the pavement in front of it (`plotArrival`).
- [ ] **Step 5:** Run `npx tsc --noEmit`, `npx vitest run`, `npm run build`, `node tests/e2e/run.mjs`. Expected: all pass. The existing e2e "startup's building stands on its plot with its name" and "the desk is inside it" now run against `TypedBuilding` for N-01.

### Task 6: Six family modules (five styles and the Super Mall)

**Files:**
- Create: `src/world/families/glass.ts`, `brick.ts`, `workshop.ts`, `bazaar.ts`, `eco.ts`, `mall.ts`, `src/world/families/index.ts`, `tests/unit/families.test.ts`, `tests/unit/helpers/coplanar.ts`
- Modify: `src/world/typedBuilding.ts`

**Interfaces:**
- Consumes: Task 1's `BuildingType`; Task 5's `TypedBuilding`.
- Produces:
  - `interface Part { material: PartMaterial; geometry: THREE.BufferGeometry; solid: boolean }`, where `PartMaterial` is a string key (`'glass'`, `'brick'`, `'plaster'`, `'steel'`, `'timber'`, `'roofTile'`, `'accent'`, …) that `materialFor(key, mats, colour)` maps to a shared material.
  - `familyExterior(type: BuildingType, accent: string): { parts: Part[]; boxes: Box[] }`, in the footprint's own frame (front face at z = 0, x centred, y from 0). `boxes` is every part's axis-aligned boxes, for tests. The module draws the facade, windows, entrance canopy, roof and the family's signature (curtain wall and mullions; arches and cornices and a courtyard on brick 5; sawtooth or barrel roof and roller shutters; awnings and balconies; planted terraces, stepped floors and a solar roof). It does not draw floors, stairs or interiors.
  - `Part`s are built from box geometries only, so the coplanar test is exact.
  - **`mall.ts`** (Design call 9): the curtain wall with accent-colour panel bands every 3 floors; a podium (the lower two floors, full footprint) and a tower (the floors above, inset by 2 m each side) when the model has 10 floors or more; a canopy over the entrance; a vertical sign blade up the facade whose text is the tenant's name; a roof plant and a rooftop sign. It also gives the atrium: `atrium(type): { x0: number; x1: number; z0: number; z1: number }`, a rectangle through every slab above the ground floor, with a glass dome or skylight on the roof (a part), and a railing part on each floor. `TypedBuilding` cuts the atrium out of the slabs, as it cuts the stair core. Escalators are boxes between floors inside the atrium (scenery: a thin sloped slab with side panels, **not solid**, so the visitor walks around them).
- `TypedBuilding` takes the exterior from `familyExterior`, with the wall and door positions it already has.

- [ ] **Step 1: Write the failing tests** (`families.test.ts`):
  - `every type's exterior fits its footprint` (all boxes inside `[−w/2, w/2] × [0, d]` plus the yard).
  - `the ground floor has an entrance gap at the front, wide enough for the sliding door (2.0 m)`.
  - `no two parts of different materials are coplanar and overlapping` (helper `findCoplanarOverlaps(boxes)`: any two boxes whose faces lie on the same plane within 1 mm and whose face rectangles overlap by area > 0; Review the anti-goal in the spec). Run for all 25 types.
  - `at most 12 materials per building, and at most 40 merged meshes in the exterior` (counts after merging per material).
  - `a 15-floor mall's interior is at most 6 meshes per floor, and 5 floors are visible at most at any time`.
  - `the mall's atrium is inside the footprint and does not overlap the stair or the lift core`.
  - `all six families look different`: the family's set of material keys is not equal to any other's.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the six modules and wire them into `TypedBuilding`. Keep every module under about 250 lines; share door, window and canopy helpers in `families/index.ts`, not by copying.
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc --noEmit`. Expected: pass. Screenshot (a script in the scratchpad, not a committed test) the largest model of each family from the street and look at them: sky, shadow acne, z-fighting on window frames, roofs seen from the stair.

### Task 7: The Design Gallery (30 models in the Admin Building)

**Files:**
- Modify: `src/world/adminHall.ts`, `src/config/civic.ts` (the Admin's gallery rows), `src/main.ts`, `src/ui/centrePanel.ts` (a read-only `type-card` view), `src/i18n/i18n.ts`, `tests/unit/civic.test.ts`
- Test: `tests/unit/civic.test.ts`

**Interfaces:**
- Consumes: Task 6's `familyExterior`; Task 1's `BUILDING_TYPES`.
- Produces:
  - `ADMIN.gallery: { typeId: string; x: number; z: number }[]` (30 entries), in `civic.ts`. The six families form six rows, models 1 to 5 left to right, on the ground floor. Plinths replace the five empty ones. Name plates are on the plinths.
  - A gallery station per model: pressing E near a plinth opens `centrePanel.open('type-card', { typeId })`, which shows the name, floors, footprint, fee, rent multiplier, and the monthly rent for a floor and the whole building (default and Main Street not shown).
  - Models are `familyExterior(type)` scaled 1:30 (the 15-floor mall is then about 2 m tall: the sixth row stands at the back, on taller plinths), merged per material per model: at most 3 draw calls a model.
  - The gallery board text changes from "25 building types arrive here next" to "30 building types" (EN, BN).

- [ ] **Step 1: Write the failing tests.** In `civic.test.ts`: `the gallery has 30 plinths, one per type, inside the Admin ground floor`; `no plinth overlaps a counter, the lift or the board, with 1.2 m clearance, with six rows`; `every plinth can be reached from the door and has a station`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Keep the CivicHall base's merging pattern (parts per material, `flush`).
- [ ] **Step 4:** Run `npx tsc --noEmit`, `npx vitest run`. Screenshot the gallery (EN and BN) and check the draw calls inside the Admin Building: 300 or fewer.

### Task 8: The picker, the booking view and the plot card

**Files:**
- Modify: `src/ui/centrePanel.ts`, `src/ui/style.css`, `src/i18n/i18n.ts`, `src/main.ts`, `src/ui/placeCard.ts` (or the file that draws the plot card; grep `placeCard`)
- Test: `tests/unit/i18n.test.ts` (parity is automatic), `tests/e2e/run.mjs` (Task 9)

**Interfaces:**
- Consumes: Tasks 1, 3 and 7.
- Produces:
  - The `choose-type` view (Admin ground floor counter) replaces the "opens in the next update" note:
    - no startup → "register first" (existing wording, at the City Center);
    - startup without a booking, or a booking on Main Street → says it needs a rented plot first, with a button to the booking view;
    - another startup on the plot → says the type is locked, and shows the current type;
    - otherwise: the 30 types as six family tabs; a card per type (name, floors, footprint, fee, rent multiplier); selecting one shows the quote lines (construction fee, deposit difference, rent difference for N months, **total**), a warning that floor plans are cleared and fit-out fees are not refunded (Phase 4 uses it; the text is already there), and a Confirm button. A type with too few floors is shown disabled, with the reason. If the total is more than the balance, Confirm is disabled and says by how much.
  - The booking view offers one button per floor of the plot's type, plus the whole building, with the type's rent shown. From 6 floors up the buttons form a numbered grid (by level, with the floor name where there is one), free floors enabled and taken ones greyed, so 15 floors fit on one screen.
  - The lift panel: the `lift` view takes a `{ plotId }` for a tenant building, lists that building's floors with their names (Design call 10), and `main.ts` places the visitor at `liftLobby(floor)`; the visitor can also be taken to the stair foot. The panel's floor grid is the same one as the booking view's.
  - The plot card (and the sign in front of a free plot) shows the type's name and floors.
  - `design-rooms` keeps its "coming" note (Phase 4).
  - `window.city.centrePanel.currentView` and `quote` are readable for e2e (no new global API otherwise).

- [ ] **Step 1: Write the failing tests.** The panel is DOM code and the unit tests run in Node, so keep the logic out of the DOM: put the picker's state (`pickerState(me, plot, designs, balance, typeId)` returning `{ kind: 'no_startup' | 'no_space' | 'locked' | 'ok'; quote?; disabled: Record<string,string>; short?: number }`) in `src/economy/buildingTypes.ts` and test that: all four kinds, the disabled reasons, and `short` when the balance is too low.
- [ ] **Step 2:** Run. Expected: FAIL. Implement `pickerState`. Then build the views on top of it.
- [ ] **Step 3:** Add the i18n keys in both languages (`ty.*` for the picker, family tabs, quote lines, warnings and errors). Dates and amounts use the existing `n()` and `coinText()` so Bangla digits work.
- [ ] **Step 4:** Run `npx tsc --noEmit`, `npx vitest run`. Screenshot the picker in EN and BN, with a type selected and with too few coins.

### Task 9: End to end, README, performance, the final checks

**Files:**
- Modify: `tests/e2e/run.mjs`, `README.md`

- [ ] **Step 1:** Add a **"Building types"** section to the e2e, on `?backend=local`:
  - `the picker is closed to a visitor with no rented plot` (Review Focus 4's first half).
  - Book a floor on a standard plot; open the Admin Building's choose-type counter; select `glass-5`; `the total shown equals what the ledger records` (read the quote from the panel, confirm, then compare to the balance change); `the building on the plot now has four floors` (read from the streamer).
  - `the lift goes to floor 15 and back`: choose `mall-5` for a booked plot, press E at the lift door, pick the top floor, check `floorAt === 14`, the panel shows "Food court" on it, and ride back to 0.
  - `the mall holds its frame rate`: with `mall-5` in view from the street and from its top floor, `renderer.info.render.calls` stays at 1,773 or fewer, and no console errors.
  - `the stair reaches the 4th floor and the way back down`: walk it with the keyboard from `stairFoot(0)` up to `floorAt === 3`, then back down to 0 (Review Focus 3). HUD floor name on each.
  - `a second startup's booking locks the type` (use the existing `asUser` helper): the picker shows `locked` and the balance does not move.
  - `a smaller type refunds`.
  - `ending the booking returns the plot to the default look and clears its design`; `no collider is left`: raycast from the old footprint's centre finds only the ground.
  - `every one of the 30 types draws without console errors and inside the budget`: stub `backend.publicState` in the page to return 30 startups and bookings with `designs` for 30 plots (plot ids from `window.city.plan.PLOTS`), call `refreshAll()`, stand near each, check `renderer.info.render.calls` stays at 1,773 or fewer, and that nothing is logged to the console.
  - `the Admin gallery shows 30 models, and a plinth opens its card with the right fee`; draw calls inside the Admin Building at 300 or fewer.
  - `the picker redraws in Bangla with Bangla digits when the language is switched while it is open` (Review Focus 5).
  - `bookings made as ground and first still load after the migration`: a unit test in Task 2 covers the SQL conversion's input and output rows (the old strings map to `floor:0` and `floor:1`); here, check the local state's equivalent by booking `floor:0` and reading the agreement text.
- [ ] **Step 2:** `README.md`: a short "Building types" section: the 5 families, the price rule, how to choose, the Admin Building's gallery.
- [ ] **Step 3:** Run, and read each output: `npx tsc --noEmit`, `npx vitest run`, `npm run build`, `node tests/e2e/run.mjs`. Expected: all pass.
- [ ] **Step 4:** Take final screenshots into the scratchpad: the six families from the street (largest model), the 15-floor mall from the street and from its top floor, the gallery, the picker (EN and BN), the stair inside a 4-floor building, the lift panel. Look at each one; fix anything wrong and re-run Step 3.
- [ ] **Step 5:** Then the final whole-branch review, as in the earlier phases.
