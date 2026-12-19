# Udyogpur v2: a real street map, Admin + Bank, 25 building types, rooms on demand

Date: 2026-12-18 · Status: draft for the owner's review · Builds on `2026-12-18-city-center-design.md`

## 1. Why

The owner tried the City Center and booked a plot. Their reactions:

- "All buildings are the same." Every rented plot gets the one 20 × 16 m two-storey shell.
- "Every building is one room." Each floor is one open hall, so a startup's office feels empty.
- "The whole city is one line." Each district has 20 plots along one avenue. The 2D map shows a 5 km grid of empty roads with small dashes of plots.
- They want an **Admin Building**, where a startup chooses its building type, and a **Bank**, where users check their money. Both stand side by side with the City Center.
- They want T-junctions ("tin-mukhi rasta") and a correct road map.

Success means:

1. Walking a district feels like a neighbourhood: blocks, side streets, corners and T-junctions.
2. Two rented plots rarely look alike.
3. Inside, a startup's floor has the rooms that startup chose, furnished so they look lived-in.

## 2. Goals, non-goals, anti-goals

**Goals**

- **A. Street map.**
  - A compact city with a real street network per district: through avenues, side streets, T-junctions, crossroads and blocks.
  - Plots on both sides of every street.
  - The 2D map, the minimap and the sky view all draw it correctly, with street names.
- **B. Civic row.**
  - Admin Building, City Center and Bank stand side by side north of Main Street.
  - The Admin Building is where a startup chooses its building type and designs its rooms.
  - The Bank is where users see their balance and statement, and claim the daily bonus.
- **C. 25 building types** for rented plots: 5 families × 5 models.
- **D. Rooms on demand.**
  - Each tenant chooses the rooms on its floor(s). The owner chose this over pre-made rooms.
  - Rooms are built with walls, doors, lights and fitting furniture and decoration.
  - Everyone sees them.

**Non-goals**

- Coin transfers between users, loans, interest or real money.
- Free-form wall drawing in 3D.
- Lifts in tenant buildings (stairs only).
- Cars and traffic.
- Changing Main Street's own places (C-01…C-10, 24 × 17 m). The two flagship shops in `STORES` (C-01, C-02) are unchanged. C-03…C-10 stay rentable but keep today's two-storey shell: no building types there, because the plots are too small and the civic row sits right behind the north row. Rooms on demand do apply to them: the shell counts as one fixed type, `main-street-shell`, 2 floors, 20 × 16 m.

**Anti-goals**

- **Lower frame rate.** It must not drop on a mid-range laptop at street level. The draw-call budget must stay at about today's level (about 1,000 inside a building, about 300–1,700 outside).
- **Flicker or z-fighting.** No coplanar surfaces: the bug just fixed must not come back.
- **Unenforceable rules.** A rule the server cannot enforce (coins, ownership) must not be trusted to the page alone.

## 3. Constraints

- **Stack:** Three.js r0.187, Rapier, Vite 8, TypeScript strict (`noUnusedLocals`), vitest, the puppeteer e2e suite (`tests/e2e/run.mjs`) and Supabase.
- **One plan, many readers:** `src/config/cityPlan.ts` stays the single source for the roads and plots. 3D, the map, the sky view and the tests all read it. It stays pure data, with no rendering.
- **One rulebook, three backends:**
  - Every new rule lives in Postgres `security definer` functions in `supabase/schema.sql`.
  - `LocalBackend` mirrors them for tests and `?backend=local`.
  - `OfflineBackend` refuses them.
  - The e2e suite never touches the real Supabase project.
- **Generated SQL:** plot and catalog data is generated into the `-- BEGIN GENERATED` block (`npm run db:sql`). The new building types and room kinds join that block.
- **Bilingual:** all new text exists in English and Bangla (`src/i18n/i18n.ts`).
- **Streaming:** a building is built only when the visitor is near (`src/world/city.ts`), and `Building.dispose()` removes its physics.
- **No secrets:** no service-role key anywhere in the page or the repo.

## 4. Approaches considered

### Street map

1. **Hand-authored street template per district, laid out in code.** *Picked.*
   - Each district gets a small, deliberate layout: avenue, side streets, T-junctions, one small square or green.
   - Generated plots fill the street frontages.
   - It looks designed, it is deterministic, and it is testable.
2. **A random street generator** (L-systems or subdivided blocks). Each run is different and hard to keep tidy: odd slivers, overlapping plots. Fixing a seed gives the same result as option 1 with less control.
3. **Keep the 5 km grid and add more rows.** It is cheap, but it stays a grid of long empty roads, which is what the owner disliked.

### Building types

1. **One parametric builder with a "family" module per style.** *Picked.*
   - The family adds its facade, roof and entrance.
   - The model sets the floor count and footprint.
   - It shares the shell code that already works (stairs, slabs, colliders, `dispose`).
2. **25 hand-made glTF models.** They look nicest but are heavy to download. They cannot have rooms generated inside them, and they need art we don't have.

### Rooms

1. **Pick a list of rooms; a packer lays them out along a corridor.** *Picked.*
   - The startup picks room kinds and sizes.
   - A deterministic packer places them on both sides of a corridor from the entrance to the stair.
   - A 2D plan previews it live.
   - It is easy to use and easy for the server to check.
2. **Paint rooms on a 2 m grid.** It is flexible, but slow to use and hard to validate (unreachable rooms, rooms with no door).
3. **Fixed layouts only** (for example "Studio", "Agency", "Lab"). This was rejected by the owner: they want the startup to choose.

## 5. Design

### 5A. The street map

**World**

- The world shrinks from 5 km × 5 km to **2.4 km × 2.4 km** (−1200…1200).
  - My call: a 5 km world is mostly empty walking.
- Nine districts in a 3 × 3 grid of **800 m** squares. The middle one is Startup Square.
- Main Street's block, Kodomtola Park and the civic row keep their current coordinates. The world's origin does not move.

**Roads** (`RoadSegment` stays; junctions become explicit)

- **Ring boulevards** run on the district borders (x = ±400, z = ±400), as today's ring roads do.
- **Inside each district:** one or two through **avenues**, plus 4–7 **side streets**.
  - Some side streets end at a **T-junction** against an avenue or the ring.
  - Some cross (4-way).
  - One may be a dead end with a turning circle.
  - Blocks are 90–180 m across.
- **Each district has its own template:** a small list of segments in district-local coordinates, hand-written in `cityPlan.ts` and mirrored or rotated for variety.
  - Example: Old Town gets short crooked-looking lanes, built from offset T-junctions.
  - Example: Harbour Docks gets long wide roads.
- **Junction model:** `Junction { x, z, kind: 'T' | 'X' | 'L' | 'end', arms: Direction[], style }`.
  - Pavement and road surfaces are cut at junctions, so no two surfaces overlap. This is the existing crossing rule, extended to T and L junctions.
  - Junctions get stop lines and zebra crossings on avenues.
- **Every street has a name**, in English and Bangla, continuing today's naming (rivers and flowers of Bangladesh).
- **District road styles** (`DISTRICT_ROAD`) stay.

**Plots**

- Standard plot: 48 × 40 m, as today.
- Plots fill both sides of every street, but leave corners clear at junctions (a junction keeps its paving) and leave out a green or a square per district.
- Target: **24–36 plots per district**, about 270 in all (today: 194).
- Plot ids keep the `CODE-NN` form, renumbered along each street.
- Every plot still has `frontX`, `frontZ` and `yaw`. Plots may now face any of the four directions (yaw 0, π/2, π, 3π/2), not only north and south.
  - Every consumer that assumes north/south facing must be updated: `plotArrival`, `signSpot`, pavement strips and pads.

**Sidewalks**

- Today: `PLOT_ROWS` strips along one avenue.
- v2: a pavement strip along every street side that has plots, between the road edge and the building line, level with the pads.

**Map, minimap, sky view** (`src/ui/cityMap.ts`, the minimap, `src/ui/skyView.ts`)

- They draw roads to scale with their real widths, with junction paving, street names along the streets and plots on the blocks.
- Labels must not overlap: street names are placed only when the label fits along the segment at that zoom.
- **"Fix the road map"** means: what the map shows and what is built in 3D come from the same `ROADS` and `JUNCTIONS` lists, so they always match. A test checks that every road on the map exists in 3D and the other way round.

**Unchanged:** teleports 1–7, district gateways (now at the main entry of each district) and the people (they keep to Main Street and the park).

**Supabase**

- The plot list changes, so the generated `plots` rows change.
- Pre-launch rule (my call): `schema.sql` v2 resets the game data once: bookings, agreements, orders, service slots, startups, wallets and ledger.
- **Run-once guard:** a `schema_version` table records `2`. The wipe runs only when the stored version is below 2, so re-running the file later stays safe and keeps data.
- **After the reset:** every visitor starts fresh. They register their startup again and get the 10,000 UC welcome bonus again. Anonymous accounts stay; their wallet rows are recreated on registration. The README says so. The owner's test data is lost.

### 5B. The civic row: Admin Building · City Center · Bank

**Layout**

- Three buildings stand side by side north of Main Street, on the City Center's forecourt line:
  - **Admin Building**, west, about x −60…−28;
  - **City Center**, middle, unchanged at x −22…22;
  - **Bank**, east, about x 28…60.
- Each has its own gate in the north hedge, in a lane between Main Street slots (the same rule as the City Center's gate).
- **Teleports:** **8** goes to the Admin Building, **9** to the Bank. The HUD hint changes from 1–7 to 1–9.

**Admin Building** (two floors, same construction kit as the City Center)

- **Ground floor, Design Gallery:**
  - 25 small scale models of the building types on plinths, grouped by family, with name plates.
  - Walking up to one and pressing E shows its card: floors, footprint, fee, rent multiplier.
- **Ground floor, "Choose your building" counter:** opens the building-type picker for the visitor's plot (see 5C).
- **First floor, "Design your rooms" counter:** opens the room planner (see 5D).

**Bank** (one floor, banking-hall style)

- **Balance counter:** the coin balance, the deposit held, the rent end date and the next renewal cost.
- **Statement counter:** the full ledger. It is paged and filtered (all / in / out), and shows date, what it was for and the amount.
- **Daily bonus counter:** the daily bonus moves here from the City Center.
  - The City Center's wallet counter becomes a sign pointing to the Bank (my call: one place for money).
- **HUD:** the wallet button stays and opens the Bank's balance view. It does not need a teleport.
- **Nothing new on the server:** the balance and the ledger already exist (`wallets`, `ledger`, RLS: own rows only).

### 5C. 25 building types

**Families** (5) and models (5 each, ordered small to large)

| Family | Look | Models vary by |
|---|---|---|
| **Glass Office** | curtain-wall glass, slim mullions, flat roof | 1–4 floors, footprint 16×14 → 32×24 |
| **Brick Heritage** | Old-Dhaka red brick, arched windows, cornices | 1–3 floors, courtyard on the largest |
| **Workshop** | sawtooth or barrel roof, roller shutters, steel | 1–2 floors (tall ground floor), wide footprints |
| **Bazaar Shophouse** | ground-floor shopfront with awnings, balconies above | 2–4 floors, narrow and deep |
| **Green Eco** | timber and plaster, planted terraces, solar roof | 1–4 floors, stepped terraces |

**Data**

- `BuildingType { id, family, en, bn, floors (1–4), footprint {w, d}, fee (UC), rentMultiplier }`.
- It lives in `src/economy/buildingTypes.ts` and is generated into SQL.
- Every footprint fits a 48 × 40 plot with at least a 4 m yard. The 25 types are for the standard 48 × 40 plots only.

**Booking spaces**

- Spaces generalise from `whole | ground | first` to `whole | floor:N` (N = 0…floors−1).
- One active space per startup still holds.

**Rent** (monthly)

- A floor costs `1,200 × rentMultiplier`.
- The whole building costs `1,000 × floors × rentMultiplier`.
- Both are ×2 on Main Street.
- The deposit is still one month's rent.
- Multipliers run from 0.8 (smallest) to 1.6 (largest).

**Who chooses the type**

- An empty plot has no type. Its first tenant books at the City Center as today, getting either the whole building or floor N of the **default type**: Glass Office, model 2, two floors.
- That tenant may then go to the Admin Building and choose a type, paying its **construction fee** (0–3,000 UC). This is allowed only while no other startup holds a space on that plot.
- When the plot has a type chosen and other startups on it, the type is locked.
- **Changing the type:**
  - The startup must still be the plot's only tenant, and pays the fee again.
  - It is refused if the new type has fewer floors than the one the startup's own space is on.
- **Repricing on a type change** (my call; closes the "book cheap, upgrade free" gap). In the same transaction, `choose_building_type`:
  - recomputes the booking's monthly rent for the new type;
  - charges, or refunds, the deposit difference;
  - charges, or refunds, the rent difference for the whole months left in the term (a part month counts as a whole month);
  - updates `bookings.rent` and `bookings.deposit`, so renewals and the Bank's "next renewal cost" use the new rent.

  The picker shows the total before the user confirms: fee + deposit difference + rent difference.
- **Floor plans on a type change:** the plot's floor plans are cleared, and fit-out fees are not refunded. The picker warns about this before the user confirms. Room planning is allowed on the default type too, so a startup can plan rooms without ever choosing a type.
- **Until a type is chosen,** the plot shows the default type with a window decal: "Design pending · Admin Building".
- When the last booking on a plot ends, its type and room plans are cleared.

**Server:** `choose_building_type(plot, type)` checks that the caller has an active booking on the plot, that it is the only tenant, the fee, the funds and the floor fit. A new table `plot_designs(plot_id pk, type_id, chosen_by, chosen_at)` is publicly readable.

**3D**

- `TypedBuilding` (`src/world/typedBuilding.ts`) builds a type from:
  - a shared core: slabs, stairs, colliders, `dispose`;
  - a family module: facade, roof, entrance, signage spots.
- The fascia and blade sign rules for split buildings carry over: the ground-floor tenant on the fascia, upper tenants on a directory board by the door.
- Meshes are merged per material per floor, as in `cityCentre.ts`.

### 5D. Rooms on demand

**Room kinds** (12)

open office, private office, meeting room, reception, pantry, lounge, lab / workshop, storeroom, server room, washroom, prayer room, showroom.

Each kind has sizes **S / M / L**: depth across the corridor side × width along the corridor, in 2 m steps.

**Room planner** (Admin Building, first floor, or from the agreements page)

- It shows the startup's own floor(s) as a 2D plan: the stair core and entrance are fixed, and a corridor runs from the entrance to the stair.
- The startup adds rooms from a list (kind + size), reorders them, and removes them.
- The **packer** places them in order, alternating sides of the corridor. It is deterministic and lives in `src/economy/roomPacker.ts`, shared by the page, `LocalBackend` and the unit tests.
- **The plan refuses:**
  - more than 12 rooms a floor;
  - a total area larger than the floor;
  - any room the packer cannot fit;
  - a floor with no washroom once it has more than 6 rooms (my call: a small realism rule).
- **The leftover** becomes an open area.
- **Cost:** a fit-out fee of 150 UC per room, charged when the plan is saved. Re-saving charges only for rooms that are new or changed in kind or size. There are no refunds.
- **Server:**
  - `save_floor_plan(plot, floor, rooms jsonb)` checks ownership of that floor (or the whole building), the kinds, sizes and count, and the total area (a simple sum; the full packing runs on the page and in `LocalBackend`), the fee and the funds.
  - New table `floor_plans(plot_id, floor, startup_id, rooms jsonb, updated_at)`, publicly readable and in the realtime publication.

**In 3D**

- Each room is built with:
  - partition walls, glass for meeting rooms and offices, solid for washroom, storeroom and server room;
  - a door gap with a frame and a name sign beside the door (English and Bangla);
  - ceiling lights;
  - a **default fit-out** by kind (the owner's "add other things to make the room good"), for example:

| Room | Default fit-out |
|---|---|
| Meeting room | table, chairs, screen |
| Pantry | counter, sink, fridge, kettle |
| Lounge | sofa, rug, plant, lamp |
| Reception | desk, logo wall |
| Server room | racks with blinking lights |
| Prayer room | mats, shoe rack |
| Washroom | basin and mirror; cubicles drawn as closed doors |

- Plus decoration rules: wall art, plants in corners and rugs, picked deterministically from the plot and the room index.
- Market purchases go to a room of a matching kind (desk → open or private office, sofa → lounge, server → server room), otherwise to the open area, otherwise to storage. The furniture spots come from the packer, replacing today's fixed `SPOTS`.
- **Budget:** a fully designed 4-floor building stays at or below about 450 draw calls. Walls are merged per material per floor, and fit-out props are instanced per kind.

## 6. Order of work (each phase ships on its own)

1. **Street map:** plan, 3D roads and plots, map, minimap, sky view, SQL reset.
2. **Civic row:** Admin Building shell, Bank and its views, teleports 8 and 9, the wallet move.
3. **Building types:** data, `TypedBuilding` with 5 families, the picker, `choose_building_type`, `whole | floor:N` booking.
4. **Rooms:** packer, planner UI, `save_floor_plan`, room building and fit-out, furniture placement.

## 7. Left to the builder

- Exact street templates per district, within the rules in 5A.
- Exact model dimensions and fees inside the ranges given.
- Prop geometry and colours, the decoration choices and the planner's visual style. It matches the City Center panel style.
- How the 2D map places labels.
- Test design. Each phase extends the unit tests and the e2e suite; the e2e suite stays on `?backend=local` or `?backend=offline`.

## 8. Settled calls (mine, for the owner to check)

1. The world shrinks to 2.4 km.
2. The game data in Supabase is reset once.
3. The daily bonus moves to the Bank.
4. The default building type is Glass Office model 2.
5. The type is chosen after booking, by the plot's sole tenant.
6. Rooms cost 150 UC each.
   - Changing the type reprices the booking and clears room plans.
   - Main Street places C-03…C-10 keep the old shell, with rooms but no types.
   - The reset runs once, guarded by a version number, and everyone registers again.
7. The washroom rule (more than 6 rooms needs a washroom).
8. Teleports 8 (Admin Building) and 9 (Bank).
