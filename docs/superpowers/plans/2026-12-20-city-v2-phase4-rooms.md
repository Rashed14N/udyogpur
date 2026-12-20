# City v2 · Phase 4: Rooms on demand — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A startup designs the rooms of a floor it rents (12 kinds, sizes S/M/L) in a 2D planner at the Admin Building, pays 150 UC per room, and sees the rooms built and furnished in 3D, with bought furniture placed in rooms of a matching kind.

**Architecture:**
- **Pure core.** `src/economy/rooms.ts` (kinds, sizes, rules, fee) and `src/economy/roomPacker.ts` (deterministic placement) have no Three.js. The planner page, `LocalBackend` and the unit tests share them. The SQL checks the cheap rules (count, kinds, sizes, summed area, washroom, fee, funds).
- **Server.** One table `floor_plans`, one function `save_floor_plan`, public read, realtime. Plans are cleared when the type changes or the booking ends. `PublicState.plans` carries them to every visitor.
- **3D.** `TypedBuilding` builds each floor's rooms from the packer's output (walls merged per material per floor, props instanced per kind). Furniture spots come from the rooms, replacing `spotsFor`.

**Tech Stack:** Three.js r0.187, Rapier, Vite 8, TypeScript strict (`noUnusedLocals`), vitest, the puppeteer e2e suite, Supabase JS.

**Spec:** `docs/superpowers/specs/2026-12-18-city-v2-design.md`, section 5D (order of work §6, step 4). Phase 3 plan (`2026-12-19-city-v2-phase3-building-types.md`) shows the conventions this plan follows.

## Global Constraints

- **One rulebook, three backends.** Rules live in `security definer` functions in `supabase/schema.sql`; `LocalBackend` mirrors them; `OfflineBackend` refuses. The e2e suite uses only `?backend=local` or `?backend=offline`.
- **Generated SQL.** Room kinds, sizes and the fee join the `-- BEGIN GENERATED` block (`npm run db:sql`); `tests/unit/schemaSync.test.ts` fails when it is stale.
- **Bilingual.** All new text in English and Bangla (`src/i18n/i18n.ts`; room names in `rooms.ts` as `en`/`bn`).
- **Limits (from 5D):** 12 room kinds; sizes S/M/L in 2 m steps; at most 12 rooms a floor; total room area at most the floor's usable area; every room must be placeable by the packer; more than 6 rooms needs a washroom; 150 UC per room; re-saving charges only rooms new or changed in kind or size; no refunds.
- **Budget:** a fully designed 4-floor building stays at or below about 450 draw calls. Walls merged per material per floor; fit-out props instanced per kind.
- **No z-fighting:** no two surfaces of different materials coplanar and overlapping (the `findCoplanarOverlaps` helper in `tests/unit/helpers/coplanar.ts`). Same-material overlaps in one plane also flicker (differing UVs): boxes of one strip must touch, never overlap.
- **No secrets** in the page or repo; `.env` is never committed. Commits are made only when the owner says so.
- **Scope.** Standard typed plots only (Main Street shells and the two flagships have no planner). Phase 4 does not touch building types, rents or booking prices.

## Design calls (mine, for the owner to check)

1. **Sizes** (depth across the corridor × width along it): S 4×4 m, M 4×6 m, L 6×8 m. The corridor is 2 m wide.
2. **Corridor.** It runs back from the entrance (x = 0 at the front wall) to the back wall; rooms sit on its left and right, alternating, each side filling from the front. The stair tower, lift and atrium are fixed obstacles the packer routes around (a slot overlapping one is skipped, not squeezed).
3. **Fee on re-save** compares old and new rooms as multisets of (kind, size): rooms in the new list with no match in the old list are charged. Reordering is free.
4. **Ledger kind** for the fee is the existing `build`, ref `fitout:<plot>:<floor>`.
5. **Empty plan** (zero rooms) is allowed: it clears the floor's plan, free.
6. **Washroom rule** counts rooms of kind `washroom`: more than 6 rooms needs at least 1.
7. **Plans are per floor index** (0 = ground). A tenant of `floor:N` may plan only floor N; the sole tenant of `whole` may plan every floor.
8. **Furniture routing:** desk → open / private office; chair → meeting room, then offices; sofa → lounge; server (tech item) → server room; anything else, or no matching room → open area, then storeroom. Items beyond the available spots on a floor are dropped, as today (max 14).

## File Structure

| File | Responsibility |
|---|---|
| `src/economy/rooms.ts` (new) | Room kinds, sizes, names, `validatePlan`, `planFee` |
| `src/economy/roomPacker.ts` (new) | `packFloor`: placed rooms, corridor, open area, furniture spots |
| `src/economy/furnishing.ts` (new) | `routeFurniture`: which item goes to which room spot |
| `src/net/types.ts`, `backend.ts`, `localBackend.ts`, `supabaseBackend.ts`, `schemaGen.ts` | `FloorPlan`, `plans` in `PublicState`, `saveFloorPlan`, error codes |
| `supabase/schema.sql` | `floor_plans`, `save_floor_plan`, clearing, generated constants |
| `src/economy/occupancy.ts` | Carries plans into `TenantView` and its `key` |
| `src/world/rooms3d.ts` (new) | Walls, door frames, glass, name signs, ceiling lights for one floor's rooms |
| `src/world/roomFitout.ts` (new) | Default fit-out props by kind, decorations |
| `src/world/typedBuilding.ts`, `tenantBuilding.ts` | Build rooms per floor; furnish from room spots |
| `src/ui/roomPlanner.ts` (new), `centrePanel.ts`, `style.css`, `i18n.ts` | The planner page in the `design-rooms` view |
| `tests/unit/*`, `tests/e2e/run.mjs` | Tests per task; e2e at the end |

## Review Focus

1. **Someone else's floor.** In a split building, tenant A saves a plan for tenant B's floor (or for a floor of a plot they do not rent) → `no_space`, nothing charged or written. (Task 3, 4)
2. **Re-save the same plan, or reorder it.** Charges 0 and writes no ledger row. (Task 1, 3)
3. **Type change or lease end with plans.** Changing the type clears all of the plot's plans; an expired booking removes them; the next tenant sees an empty floor. (Task 3, 4)
4. **Not enough coins.** Funds short by one coin → `funds`, plan unchanged, balance unchanged. (Task 3)
5. **A plan that fits by area but not by shape.** 12 L rooms in a small footprint, or rooms that need the stair's corner → refused with a clear reason, never a silent drop. (Task 2, 9)

---

### Task 1: Room rules (`rooms.ts`)

**Files:**
- Create: `src/economy/rooms.ts`
- Test: `tests/unit/rooms.test.ts`

**Interfaces:**
- Produces:
  - `type RoomKind = 'open-office' | 'private-office' | 'meeting' | 'reception' | 'pantry' | 'lounge' | 'lab' | 'storeroom' | 'server' | 'washroom' | 'prayer' | 'showroom'`
  - `type RoomSize = 'S' | 'M' | 'L'`
  - `interface RoomSpec { kind: RoomKind; size: RoomSize }`
  - `interface FloorPlan { plotId: string; floor: number; rooms: RoomSpec[] }`
  - `ROOM_KINDS: readonly { id: RoomKind; en: string; bn: string }[]` (the 12, in the spec's order)
  - `ROOM_DIMS: Record<RoomSize, { depth: number; width: number }>` = S 4×4, M 4×6, L 6×8
  - `CORRIDOR_W = 2`, `MAX_ROOMS = 12`, `ROOM_FEE = 150`, `WASHROOM_FROM = 6`
  - `roomArea(r: RoomSpec): number`
  - `type PlanIssue = 'count' | 'kind' | 'size' | 'area' | 'washroom'`
  - `validatePlan(rooms: RoomSpec[], usableArea: number): PlanIssue | null` (first issue in the order listed)
  - `planFee(before: RoomSpec[], after: RoomSpec[]): number` (multiset rule, Design call 3)

- [ ] **Step 1: Write the failing tests** in `tests/unit/rooms.test.ts`:
  - `has the 12 kinds, each with English and Bangla names`.
  - `sizes are S 4×4, M 4×6, L 6×8`.
  - `validatePlan`: 13 rooms → `'count'`; an unknown kind or size → `'kind'` / `'size'`; rooms whose areas sum above `usableArea` → `'area'`; 7 rooms without a washroom → `'washroom'`, with one → `null`; 6 rooms without one → `null`; `[]` → `null`.
  - `planFee`: `[]` → 3 new = 450; identical lists = 0; same rooms reordered = 0; one room changed size = 150; one removed = 0; duplicate kinds count by multiplicity (before `[S office]`, after `[S office, S office]` = 150).
- [ ] **Step 2: Run** `npx vitest run tests/unit/rooms.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the interface above in `src/economy/rooms.ts`. `planFee` counts keys `kind/size` with a `Map`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `add room rules (phase 4)` (only when the owner says to commit).

---

### Task 2: The packer (`roomPacker.ts`)

**Files:**
- Create: `src/economy/roomPacker.ts`
- Test: `tests/unit/roomPacker.test.ts`

**Interfaces:**
- Consumes: `layoutFor`, `TypedLayout`, `Rect` from `src/world/typedLayout.ts`; `RoomSpec`, `ROOM_DIMS`, `CORRIDOR_W`, `roomArea` from Task 1; `BuildingType` from `buildingTypes.ts`.
- Produces:
  - `interface PlacedRoom { index: number; spec: RoomSpec; rect: Rect; side: 'left' | 'right'; door: { x: number; z: number; facing: 'left' | 'right' } }` (rect in building-local x, z, as `TypedLayout`; `door` is the gap in the wall facing the corridor)
  - `interface Packing { rooms: PlacedRoom[]; corridor: Rect; open: Rect[]; spots(kind: RoomKind | 'open'): [number, number][] }` — furniture spots (x, z) inside rooms of that kind, or in the open area for `'open'`
  - `type PackResult = { ok: true; packing: Packing } | { ok: false; fail: number }` (`fail` = index of the first room that does not fit)
  - `usableArea(type: BuildingType): number` — the floor's area minus the tower, lift, atrium and corridor
  - `packFloor(type: BuildingType, floor: number, rooms: RoomSpec[]): PackResult`

- [ ] **Step 1: Write the failing tests:**
  - `is deterministic`: two calls with the same input give deeply equal results.
  - `alternates sides`: room 0 left, 1 right, 2 left …, each side filling from the front wall towards the back.
  - `keeps rooms clear of the stair, lift and atrium`: for every type in `BUILDING_TYPES` and floors 0 and 1 (and the top floor), pack `[M office ×4]` or the largest list that fits and assert no placed rect hits `layoutFor(type).tower.rect`, `.lift.rect` or `.atrium` (use `hits` semantics: overlap with positive area).
  - `keeps the corridor and the entrance clear`: on floor 0, no room rect intersects `corridor`; the corridor spans x ∈ [−1, 1] from the front wall to the back wall.
  - `rooms never overlap each other and stay inside the footprint`.
  - `refuses what does not fit`: twelve `L` rooms on the smallest type → `{ ok: false, fail }` with `fail` the first room past capacity.
  - `leftover becomes open area`: `open` rectangles plus rooms plus corridor plus obstacles account for the whole floor (sum of areas within 1e-6 of `w·d`).
  - `spots` returns only points inside rooms of the asked kind, each at least 0.5 m from the walls.
  - `usableArea(type)` is positive for all 30 types and smaller than `w·d`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/roomPacker.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the interface. Approach: two cursors (left, right) advancing in z from `zFront` (minus the entrance clearance on floor 0) towards `zBack`; a room goes to the side whose turn it is; if its slot overlaps an obstacle, advance that side's cursor past the obstacle and retry; if it runs out of depth, fail that index. `open` = what remains, split into rectangles with `subtractRects` from `src/world/geometry.ts`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `add the room packer (phase 4)`.

---

### Task 3: Plans in the backend (types, `LocalBackend`, Offline)

**Files:**
- Modify: `src/net/types.ts`, `src/net/backend.ts`, `src/net/localBackend.ts`
- Test: `tests/unit/localBackend.test.ts` (extend)

**Interfaces:**
- Consumes: Task 1 (`FloorPlan`, `RoomSpec`, `validatePlan`, `planFee`, `ROOM_FEE`), Task 2 (`packFloor`, `usableArea`).
- Produces:
  - `PublicState.plans: FloorPlan[]`
  - `Backend.saveFloorPlan(plotId: string, floor: number, rooms: RoomSpec[]): Promise<void>`
  - Error codes added to `ErrorCode` and `ERROR_CODES`: `'too_many'`, `'too_big'`, `'no_fit'`, `'no_washroom'` (mapping from `PlanIssue`: count → `too_many`, area → `too_big`, washroom → `no_washroom`, kind/size → `bad_input`; packer failure → `no_fit`).
  - `LocalBackend` rule order (the SQL in Task 4 mirrors it): needs a startup (`no_startup`); an active booking on `plotId` (`no_space`); the floor exists in the plot's type and the booking covers it (`no_space`); validate (`validatePlan`); packer (`no_fit`); fee from `planFee(old, new)`; funds (`funds`); then charge ledger kind `build` ref `fitout:<plot>:<floor>` only when the fee is above 0, and store (an empty list deletes the entry); `changed()`.
  - Clearing: `chooseBuildingType` deletes all plans of the plot; the existing settle step deletes plans of plots with no active booking.

- [ ] **Step 1: Write the failing tests** in `tests/unit/localBackend.test.ts` (use that file's existing helpers for a registered, funded, booked visitor):
  - `saves a plan, charges 150 per room and publishes it` (3 rooms → balance −450, one `build` ledger row, `publicState().plans` has the plan).
  - `re-saving the same plan, or the same rooms reordered, charges nothing and adds no ledger row`.
  - `changing one room's size charges 150`.
  - `an empty plan clears the floor and costs nothing`.
  - `refuses with the right code`: 13 rooms → `too_many`; areas over `usableArea` → `too_big`; 7 rooms, no washroom → `no_washroom`; unknown kind → `bad_input`; a list the packer rejects → `no_fit`; balance 1 short → `funds` and the plan and balance unchanged.
  - `refuses a floor the visitor does not rent`: tenant of `floor:0` saving floor 1 → `no_space`; a second visitor with no booking on the plot → `no_space`; floor index ≥ type floors → `no_space`.
  - `a whole-building tenant can plan any floor`.
  - `changing the building type clears the plot's plans`.
  - `ending a booking, or letting it expire, removes the plans`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/localBackend.test.ts`. Expected: new tests FAIL.
- [ ] **Step 3: Implement** the interface: add `plans` to the in-memory world and to `publicState()`; `OfflineBackend` gets `saveFloorPlan = async () => this.no()`; add the new codes to the i18n error table (Task 9 gives the texts; add placeholders now so `i18n.test.ts` stays green).
- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit** `rooms: backend rules in LocalBackend`.

---

### Task 4: The server (`schema.sql`, `supabaseBackend.ts`)

**Files:**
- Modify: `supabase/schema.sql`, `src/net/schemaGen.ts`, `src/net/supabaseBackend.ts`
- Test: `tests/unit/schemaSync.test.ts` (existing; extend if it lists generated names)

**Interfaces:**
- Consumes: Task 3 error codes and rule order; `ROOM_KINDS`, `ROOM_DIMS`, `ROOM_FEE`, `MAX_ROOMS`, `WASHROOM_FROM`.
- Produces: SQL objects `floor_plans(plot_id text references plots, floor int, startup_id uuid references startups, rooms jsonb not null, updated_at timestamptz default now(), primary key (plot_id, floor))`, function `public.save_floor_plan(p_plot text, p_floor int, p_rooms jsonb) returns void` (security definer, granted to `authenticated`, revoked from `public`), generated tables/functions `room_kinds`, `room_size_area(text, text)`; `floor_usable_area(p_plot text, p_floor int)` is generated from `usableArea`'s numbers per type (a table `type_floor_area(type_id, area)`).

- [ ] **Step 1: Extend `schemaGen.ts`** to emit the generated block part for rooms (kinds, `ROOM_FEE`, per-size area, per-type usable area). Run `npm run db:sql`; `schemaSync.test.ts` must fail before and pass after.
- [ ] **Step 2: Write `save_floor_plan`** following Task 3's rule order exactly: `me_startup()`, `settle_expired()`, advisory locks as in `choose_building_type`, booking and floor checks (`no_space`), the count / kind / size / area / washroom checks (the packer does not run in SQL: the cheap summed-area rule stands in, as the spec says), fee by multiset comparison of `(kind,size)` pairs over `jsonb_array_elements`, funds check, `pay(uid, -fee, 'build', 'fitout:' || p_plot || ':' || p_floor)` only when the fee is above 0, upsert or delete the row.
- [ ] **Step 3: Clearing.** In `choose_building_type` add `delete from floor_plans where plot_id = p_plot;`. In the settle step that already deletes `plot_designs` for plots with no active booking (near line 564) delete `floor_plans` the same way.
- [ ] **Step 4: Security and realtime.** Enable RLS on `floor_plans`; policy `read floor plans` select for `anon, authenticated` using `true`; add `floor_plans` to the realtime array at the end of the file; add the revoke and grant lines.
- [ ] **Step 5: Wire `supabaseBackend.ts`:** `saveFloorPlan` calls the RPC and maps raised exception text to `ErrorCode` via the existing `fail` helper; `publicState()` reads `floor_plans` into `plans`.
- [ ] **Step 6: Run** `npx vitest run tests/unit/schemaSync.test.ts` and `npx tsc --noEmit`. Expected: PASS. Note for the owner: the SQL must be run once in the Supabase SQL editor (it is idempotent: `create ... if not exists`, `create or replace`); the e2e suite does not touch it.
- [ ] **Step 7: Commit** `rooms: floor_plans table and save_floor_plan`.

---

### Task 5: Plans flow into the building view (`occupancy.ts`)

**Files:**
- Modify: `src/economy/occupancy.ts`
- Test: `tests/unit/occupancy.test.ts` (extend)

**Interfaces:**
- Consumes: `PublicState.plans` (Task 3).
- Produces: `TenantView.plans: RoomSpec[][]` (index = floor; empty list = no plan), and `TenantView.key` includes it, so a saved plan marks the plot as changed and the streamer rebuilds the building.

- [ ] **Step 1: Write the failing tests:** `a saved plan appears in the view's plans for that floor`; `saving or changing a plan changes the key and reports the plot as changed`; `a plan on a floor with no tenant is ignored`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/occupancy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `Occupancy.apply` (`plans` is built beside `furniture`).
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `rooms: plans in the tenant view`.

---

### Task 6: Furniture goes to rooms (`furnishing.ts`, `tenantBuilding.ts`)

**Files:**
- Create: `src/economy/furnishing.ts`
- Modify: `src/world/tenantBuilding.ts` (`furnish`), keep `spotsFor` as the fallback for floors with no plan
- Test: `tests/unit/furnishing.test.ts`

**Interfaces:**
- Consumes: `packFloor`, `Packing.spots` (Task 2); `ItemModel` from `catalog.ts`; `TenantView.plans` (Task 5).
- Produces: `routeFurniture(items: ItemModel[], packing: Packing): { kind: ItemModel; x: number; z: number; yaw: number }[]` following Design call 8, at most 14 items, each spot used once, order of purchase kept.

- [ ] **Step 1: Write the failing tests:** `a desk goes to an open or private office`; `a sofa goes to the lounge`; `with no matching room an item goes to the open area, then to a storeroom`; `no two items share a spot`; `with no rooms at all the result equals today's spotsFor order` (so floors without a plan look as before); `at most 14 items`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/furnishing.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `routeFurniture`; change `furnish` to use it when `v.plans[floor]?.length`, else the old path unchanged.
- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit** `rooms: furniture routed to matching rooms`.

---

### Task 7: Rooms in 3D (`rooms3d.ts`, `typedBuilding.ts`)

**Files:**
- Create: `src/world/rooms3d.ts`
- Modify: `src/world/typedBuilding.ts` (`buildFloor`; accept the floor's `RoomSpec[]`; follow how `view` reaches the building from `main.ts:462`)
- Test: `tests/unit/rooms3d.test.ts`

**Interfaces:**
- Consumes: `Packing`/`PlacedRoom` (Task 2); `ROOM_KINDS` names (Task 1).
- Produces: `roomWalls(packing: Packing): WallBox[]` where `interface WallBox { m: 'glass' | 'solid'; size: [number, number, number]; pos: [number, number, number] }` (floor-local, y from the slab), pure and testable; plus `buildRooms(floorGroup, packing, mats, ...)` that merges walls per material, adds door frames, a name sign (English line, Bangla line) beside each door, and ceiling light panels inside each room.
  - Glass walls for `meeting`, `private-office`, `open-office`, `reception`, `showroom`; solid for `washroom`, `storeroom`, `server`, `pantry`, `lab`, `prayer`, `lounge`.
  - Door gap 1.0 m wide, 2.2 m high, on the wall facing the corridor.
  - The existing ceiling panels of `buildFloor` skip positions inside a room (use `blocked`) and each room carries its own.

- [ ] **Step 1: Write the failing tests** on `roomWalls`: `every room has four walls with a door gap on the corridor side`; `walls of different materials are never coplanar and overlapping` (reuse `findCoplanarOverlaps`); `walls touch end to end, never overlap` (same-material boxes in one plane do not overlap); `glass rooms and solid rooms follow the kind table`; `walls stay inside the footprint and clear of the stair`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/rooms3d.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `roomWalls` then `buildRooms`; call it from `buildFloor` when the floor has a plan; add the new geometry to `this.owned` so `dispose()` frees it, and colliders for solid walls and door frames (not the door gap).
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `rooms: partition walls, doors, signs and lights`.

---

### Task 8: Default fit-out and decoration (`roomFitout.ts`)

**Files:**
- Create: `src/world/roomFitout.ts`
- Modify: `src/world/typedBuilding.ts` (call it from `buildRooms`)
- Test: `tests/unit/roomFitout.test.ts`

**Interfaces:**
- Consumes: `PlacedRoom` (Task 2).
- Produces: `fitoutFor(room: PlacedRoom, seed: string): Prop[]` with `interface Prop { kind: PropKind; x: number; z: number; yaw: number; scale?: number }`, deterministic for the same `seed` (use `plotId:floor:index`); `PropKind` covers the spec's table: meeting (table, chairs, screen), pantry (counter, sink, fridge, kettle), lounge (sofa, rug, plant, lamp), reception (desk, logo wall), server (racks with blinking lights), prayer (mats, shoe rack), washroom (basin, mirror, closed cubicle doors), plus defaults for the other kinds (desks for offices, shelves for storeroom and lab, display plinths for showroom). Plus decoration: wall art, corner plants, rugs.
- Props render instanced per `PropKind` (one `InstancedMesh` per kind and floor). Server racks' blinking lights use one shared emissive material animated by the existing frame loop, not per-rack materials.

- [ ] **Step 1: Write the failing tests:** `every room kind gets at least one prop`; `the same seed gives the same props, a different seed may differ`; `props stay inside their room and at least 0.3 m from its walls and 1 m from the door gap`; `a meeting room has a table, at least 4 chairs and a screen`; `a server room has at least 2 racks`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/roomFitout.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `fitoutFor` (pure) and the instancing in `buildRooms` (boxes only, as `itemModel` does; share `mat`/`box` helpers from `tenantBuilding.ts` by exporting them rather than copying).
- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit** `rooms: default fit-out and decorations`.

---

### Task 9: The planner page (`roomPlanner.ts`, `centrePanel.ts`)

**Files:**
- Create: `src/ui/roomPlanner.ts`
- Modify: `src/ui/centrePanel.ts` (the `design-rooms` view, near line 490; a link on the agreements view), `src/ui/style.css`, `src/i18n/i18n.ts`
- Test: `tests/unit/roomPlanner.test.ts`, `tests/unit/i18n.test.ts` (existing: must stay green)

**Interfaces:**
- Consumes: `packFloor`, `usableArea` (Task 2); `validatePlan`, `planFee`, `ROOM_KINDS`, `ROOM_FEE` (Task 1); `Backend.saveFloorPlan` (Task 3).
- Produces: pure `plannerState(a: { type: BuildingType; floor: number; saved: RoomSpec[]; draft: RoomSpec[]; balance: number }): { svg: string; issue: PlanIssue | 'no_fit' | null; failIndex: number | null; fee: number; canSave: boolean; shortBy: number }`, and the page class that renders it with: a floor selector (only the floors the booking covers), the 2D plan (stair core and entrance fixed, corridor, rooms coloured by kind with their names, open area hatched), the room list with kind and size pickers, add / move up / move down / remove buttons, the fee line ("N new rooms × 150 UC = total"), the reason when refused (naming the room that does not fit), and Save (disabled with the shortfall shown when funds are short). The `design-rooms` view shows this page for a visitor with a booking, and the existing "book first" message otherwise. The agreements view gets a "Design rooms" button into the same view. The "coming in the next update" text (`admin.soon`) is removed from this view.

- [ ] **Step 1: Write the failing tests** on `plannerState`: `no rooms: canSave false with an empty draft equal to the saved plan, fee 0`; `three new rooms: fee 450`; `draft equal to saved: fee 0 and canSave false (nothing to save)`; `13 rooms: issue 'count'`; `a list that does not fit: issue 'no_fit' and the failing index`; `balance 1 short: canSave false and shortBy 1`; `svg contains one element per placed room`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/roomPlanner.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `plannerState` then the page; add every string in English and Bangla (room names come from `ROOM_KINDS`; add the four new error texts; Bangla digits use the existing `bnDigits`).
- [ ] **Step 4: Run** `npx vitest run` (includes `i18n.test.ts`) and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `rooms: the planner page`.

---

### Task 10: End to end, budget, docs

**Files:**
- Modify: `tests/e2e/run.mjs`, `README.md`, `docs/superpowers/specs/2026-12-18-city-v2-design.md` (mark step 4 done only if the owner agrees)
- Test: `npm test`

**Interfaces:**
- Consumes: everything above, through `?backend=local`.

- [ ] **Step 1: Add e2e checks** (names as the check labels): `a startup books a floor, opens Design rooms, adds a meeting room and a server room and saves`; `the balance drops by 300`; `the rooms are built on that floor (walls and signs exist in the floor group)`; `a bought desk stands in the office, not in the corridor`; `changing the building type removes the rooms`; `the draw calls of a fully designed 4-floor building are at most 450`; `no console errors during the flow`.
- [ ] **Step 2: Run** `npm run test:unit`, then `npm run build`, then `npm run test:e2e`. Expected: all PASS; draw-call figures printed by the suite are within the budget (outside view stays at 1,773 or less, inside the Admin Building at 300 or less).
- [ ] **Step 3: Update `README.md`:** the Phase 4 section (what a startup can do, the numbers in Design calls, the one-time SQL step) and remove "coming" wording.
- [ ] **Step 4: Run `/code-review`-style self check:** `npx tsc --noEmit`, `npx vitest run`; look at the planner and one designed floor in the browser with `npm run dev` and compare with the plan.
- [ ] **Step 5: Commit** `rooms: e2e, budget check, docs`.

---

## Self-review

- **Spec coverage (5D):** room kinds and sizes → Task 1; packer, refusals, leftover → Task 2; planner UI → Task 9; cost and re-save rule → Tasks 1, 3, 4; server table and function, public read, realtime → Task 4; 3D walls, glass/solid, doors, signs, lights → Task 7; default fit-out table and decoration → Task 8; furniture routing replacing `SPOTS` → Task 6; budget → Task 10; type-change clearing (Phase 3 note) → Tasks 3, 4.
- **Type consistency:** `RoomSpec`, `FloorPlan`, `PlanIssue`, `Packing`, `PlacedRoom`, `packFloor`, `usableArea` are defined in Tasks 1 and 2 and used by the same names later.
- **Left to the builder:** exact colours of rooms in the planner, prop dimensions, sign fonts, the order of the room kinds in the picker.
- **Open risk:** floor plans for the Super Mall (15 floors) pack per floor on demand; only floors the visitor sees are built (`visibleFloors`), so the budget holds.
