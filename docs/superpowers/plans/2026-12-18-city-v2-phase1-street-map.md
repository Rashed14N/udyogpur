# Udyogpur v2 Phase 1 (Street Map) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the one-avenue-per-district 5 km grid with a compact 2.4 km city whose districts have real street networks (avenues, side streets, T-junctions, crossroads, blocks), with plots on both sides of the streets, drawn correctly in 3D, on the map, on the minimap and in the sky view.

**Architecture:** `src/config/cityPlan.ts` stays the single pure-data source.
- Each district gets a hand-written list of `StreetSpec`s.
- `buildNetwork()` turns them into road segments (cut at junctions) plus a `Junction` list, which replaces `CROSSINGS`.
- `buildPlots()` fills every street side (`Frontage`, which replaces `PLOT_ROWS`) with 48 × 40 plots that may face any of the four directions.
- Every renderer (`cityLayout.ts`, `cityMap.ts`, `skyView.ts`) reads only those lists.
- The Supabase plot list is regenerated, and the game data is reset once behind a version guard.

**Tech Stack:** TypeScript strict, Three.js r0.187, Rapier, vitest, puppeteer e2e (`tests/e2e/run.mjs`), Supabase SQL (`supabase/schema.sql`), PGlite for local SQL checks.

**Spec:** `docs/superpowers/specs/2026-12-18-city-v2-design.md` (sections 5A, 3, 2). Read it with this plan.

## Global Constraints

**World layout**
- World: `WORLD.SIZE = 2400`, `WORLD.HALF = 1200`.
- Districts: a 3 × 3 grid of 800 m squares, with borders at x, z = ±400.
- The middle district is `center` (Startup Square).

**Must not move**
- Main Street (x −60…60, z 0), the C-01…C-10 places, Kodomtola Park (`PARK`), the City Center (`CENTRE`) and teleports 1–7 keep their exact coordinates.

**Keep-out zones**
- No road and no plot may enter:
  - the Main Street block (`inMainStreetBlock`);
  - the park rectangle grown by 4 m;
  - the **civic zone** `x −64…64, z −84…−27`, reserved for Phase 2's Admin Building and Bank.

**Roads**
- Ring boulevards run on x = ±400 and z = ±400 (style `ring`).
- Main Avenue runs on z = 0 across the whole world, except Main Street itself.
- `DISTRICT_ROAD` styles stay.
- Every street has a unique English and Bangla name.
- Every street end meets another road (a T or L junction) or the world edge. There are no dead ends.

**Plots**
- Standard plot: 48 m wide (along the street) × 40 m deep.
- Setback: `setback(half) = max(BUILDING_LINE_Z, half + 3)` from the street centreline to the building line.
- Count: 24–36 plots per non-centre district. N-01 and N-02 must exist (the e2e suite books them).
- Ids: `CODE-NN`, numbered in template order (street, then side, then along the street).

**Yaw convention** (unchanged; local front = +z, building extends to local −z)

| Plot position | Yaw |
|---|---|
| North of an east–west street | 0 |
| South of an east–west street | π |
| West of a north–south street | π/2 |
| East of a north–south street | −π/2 |

`Plot.w` and `Plot.d` stay frontage width and depth. World extents come from `plotRect(p)`.

**Quality rules**
- No two road, junction, pavement or pad surfaces may be coplanar and overlapping (anti-goal: no flicker).
- Draw calls at the spawn point and at an N-01 arrival may be at most 10% above the baseline measured in Task 0.
- All new user-visible text is in English and Bangla (`src/i18n/i18n.ts`).

**Testing and Supabase**
- e2e runs only with `?backend=local` or `?backend=offline`. It never touches the real Supabase project.
- No service-role key anywhere.
- Not a git repo: skip commit steps and keep a list of the files you change.

## Review Focus

These are the inputs most likely to break for a real visitor. Each line has a test in its owning task.

1. **Booking and visiting a plot that faces east or west** (a new orientation). The tenant building's door must face the street, and the arrival spot must be on the pavement, looking at the door. Pinned in Task 6's e2e: book an E/W-facing plot.
2. **Walking across a T-junction.** There must be no gap, no overlapping surfaces and no step except the 0.15 m curb, and `roadAt` must report the road. Pinned in Task 1 (no overlaps, junction coverage) and Task 3 (pavement strips stop at the junction paving).
3. **Re-running `schema.sql` after v2 is live.** It must not wipe anyone's data again. Pinned in Task 5: run the file twice in PGlite and check that a startup made between the runs survives.
4. **The map at full zoom-out and zoom-in.** It must show every street with its name once and match the 3D roads. Pinned in Task 4 (unit test on the label selection) and Task 6 (screenshots).
5. **People and the visitor near district edges.** Nobody may stand on a road, and the visitor must not leave the 2.4 km world. Pinned in Task 2's people test and the existing perimeter wall test in Task 3.

---

### Task 0: Baseline

**Files:** none changed.

- [ ] **Step 1:** Build and start the production preview:
  - `npm run build`
  - `npx vite preview --port 5180`, as a background task you started.
- [ ] **Step 2:** Run a puppeteer script in the scratchpad. It opens `http://localhost:5180/?backend=local`, enters the city and reads `renderer.info.render.calls` (or the HUD's "draws" figure) in two places:
  - at the spawn point (teleport 1);
  - after `city.goTo({kind:'plot', plot: city.plotById('N-01')})`.

  Record both numbers in the plan's notes. They are the 10% budget.
- [ ] **Step 3:** Run `npx vitest run` and `node tests/e2e/run.mjs`. Both must be all green before you start (77 unit, 129 e2e).

### Task 1: Street network in the plan

**Files:**
- Modify: `src/config/cityPlan.ts`
- Test: `tests/unit/cityPlan.test.ts` (rewrite the `districts` and `roads` blocks)

**Interfaces**
- **Consumes:** `ROAD_STYLES`, `DISTRICT_ROAD`, `STREET`, `PARK`, `inMainStreetBlock`.
- **Produces:**
  - `WORLD = { SIZE: 2400, HALF: 1200 }`
  - `DISTRICT_EDGE = 400`
  - `District` (drop `rowZ`)
  - `StreetSpec { axis: 'ew' | 'ns'; at: number; from: number; to: number; en: string; bn: string; avenue?: boolean; plots?: Side[] }`, with absolute world coordinates. `Side = 'n' | 's' | 'e' | 'w'`; the default is both sides of the axis.
  - `DISTRICT_STREETS: Record<DistrictId, StreetSpec[]>`
  - `Street` (a resolved spec plus `key`, `style`, `half`, `district`)
  - `STREETS: readonly Street[]`
  - `Junction { x, z, hx, hz, kind: 'X' | 'T' | 'L'; arms: ('n' | 's' | 'e' | 'w')[]; style: RoadStyleId; ew: RoadName; ns: RoadName }`
  - `JUNCTIONS: readonly Junction[]`
  - `RoadSegment`, unchanged in shape plus `street: string` (the street key)
  - `ROADS`
  - `roadRect`, `roadAt`, `onAvenue`, unchanged signatures, now also covering junctions.
  - `CROSSINGS` and `PLOT_ROWS` are removed.

- [ ] **Step 1: Write the failing tests** in `tests/unit/cityPlan.test.ts`:
  - `districts tile the 2.4 km square exactly once, 800 m each, Startup Square in the middle`
  - `roads stay inside the world and no two road or junction rectangles overlap`
  - `every road segment ends at a junction, the world edge or Main Street's ends (x = ±60, z = 0)`
  - `junction kinds match their arms`: X has 4 arms, T has 3, L has 2.
  - `every district has at least one T-junction inside it, and the city has at least 9 T and 9 X`
  - `parallel streets inside a district are at least 110 m apart` (so plots on facing sides never meet)
  - `every street has a unique name in both languages; ring roads are style ring; other streets use their district's style`
  - `no road enters the Main Street block, the park (+4 m) or the civic zone`
  - `walking each road centreline in 5 m steps, roadAt always answers, and at every junction centre too`
- [ ] **Step 2:** Run `npx vitest run tests/unit/cityPlan.test.ts`. Expected: FAIL (`DISTRICT_EDGE`, `JUNCTIONS` and `STREETS` are not exported).
- [ ] **Step 3: Implement `buildNetwork(specs: StreetSpec[]): { roads: RoadSegment[]; junctions: Junction[] }`.**

  Write `DISTRICT_STREETS` for all nine districts:
  - Each non-centre district has 1–2 avenues and 4–7 side streets, laid out within the rules. Old Town has offset T-junctions; Harbour Docks has long straight roads.
  - `center` holds the Main Avenue extensions plus 2–4 side streets east and west of x ±90, clear of the keep-out zones.
  - The ring and Main Avenue lines are shared specs listed once.

  Junction algorithm:
  - For every east–west/north–south pair whose lines cross within both spans (tolerance 0.01), there is a junction at the crossing point.
  - `through(s, v) = s.from < v - 0.01 && v < s.to - 0.01`.
  - **Kind:** X if both streets pass through; T if exactly one does; L if neither.
  - **Arms:** the directions in which a street continues from the junction.
  - **Size:** `hz` = the widest east–west half, `hx` = the widest north–south half.
  - **Style:** the wider street's style.

  Segments are each street cut at its junctions (each end moved back by the junction's `hx` or `hz`). Main Avenue skips x −60…60.
- [ ] **Step 4:** Run `npx vitest run tests/unit/cityPlan.test.ts`. Expected: the Task 1 tests PASS. The plot tests still fail; Task 2 fixes them.

### Task 2: Plots on every street side, pavements, gateways, people

**Files:**
- Modify: `src/config/cityPlan.ts`, `src/config/people.ts`
- Test: `tests/unit/cityPlan.test.ts` (the `plots` block), `tests/unit/people.test.ts`

**Interfaces**
- **Consumes:** `STREETS`, `JUNCTIONS`, `ROADS` (Task 1).
- **Produces:**
  - `Frontage { district; axis: 'ew' | 'ns'; line: number; side: -1 | 1; a: number; b: number; half: number; setback: number }`, one per street side between two junction edges.
  - `FRONTAGES: readonly Frontage[]`
  - `setback(half: number): number`
  - `plotRect(p: Plot): { x0, x1, z0, z1 }`
  - `plotAt`, now using `plotRect`
  - `onPavement(x, z)`: true between the road edge and the building line on any frontage.
  - `Gateway { district; x; z; half; axis: 'ew' | 'ns' }`
  - `GATEWAYS`: Main Street's two ends, plus one over the first avenue of each other district, 12 m inside where it leaves the ring or Main Avenue.
  - `labelSpot(center) = { x: 0, z: 200 }`
  - `placePeople`: district walkers use that district's longest east–west frontage, and avenue walkers use Main Avenue's frontage east of x 60.

- [ ] **Step 1: Write the failing tests.**
  - Plot tests:
    - `has unique CODE-NN ids, 24–36 per non-centre district, and N-01, N-02 exist`
    - `plots lie inside their district and never overlap each other, a road, a junction or a keep-out zone`
    - `each plot faces its street`: the building line is `setback` from the centreline, the yaw follows the table in Global Constraints, and `frontX/frontZ` lie on the frontage.
    - `some plots face east and some face west`
    - `C-01…C-10 are exactly where they were`: a literal table of the old x/z/yaw copied from today's `PLOTS`.
    - `plotAt finds every plot from its centre; plotArrival is on the pavement and looks at the plot`
    - `every gateway is over a road and clear of every plot`
  - People test (keep the existing one): `places everyone on a pavement, never on a road`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/cityPlan.test.ts tests/unit/people.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `buildPlots(): { plots: Plot[]; frontages: Frontage[] }`.**
  - Main Street's C-01…C-10 come first, from `mainStreetSlot`, as today.
  - For each frontage:
    1. Shrink both ends by `setback + PLOT_D` of the crossing street (corners stay clear).
    2. Fit `n = floor(len / PLOT_W)` plots, centred.
    3. Drop any plot that overlaps a road, a junction or a keep-out zone.
  - Number the remaining plots by district in template order.
  - Generalise `makePlot` to take axis, side and yaw.
  - Update `placePeople` to use `FRONTAGES` as described in Interfaces.
- [ ] **Step 4:** Run `npx vitest run`. Expected: every unit test PASSES (cityPlan, people, park, centre, occupancy, localBackend). `schemaSync` may fail; Task 5 fixes it.

### Task 3: 3D roads, junctions, pavements, pads and gateways

**Files:**
- Modify: `src/world/cityLayout.ts`, `src/main.ts` (only for the renamed imports and `locate()`)

**Interfaces**
- **Consumes:** `ROADS`, `JUNCTIONS`, `FRONTAGES`, `plotRect`, `GATEWAYS` (with `axis`), `DISTRICT_EDGE`, `WORLD`.
- **Produces:** the same public `CityLayout` API (`update`, `refreshPlots`, `setSkyView`, `highlight`, `visibleSigns`, `signboardCount`).

- [ ] **Step 1: Roads.**
  - `buildRoads` reads `JUNCTIONS` in place of `CROSSINGS`.
  - Painted lines run only along segments.
  - Zebra crossings (`STREET.CROSSWALK_*`) go on every arm of a junction where an avenue meets.
  - Each arm of a T or X junction gets a stop line.
- [ ] **Step 2: Pavements.**
  - `buildPads` draws one pavement strip per frontage (road edge → building line, length `a…b`) with a static box collider.
  - Pads use `plotRect` and rotate their instance matrix by yaw.
  - `groundY` uses `onPavement`.
- [ ] **Step 3: Gateways, borders and the perimeter.**
  - `buildGateways` rotates the arch group by π/2 for north–south gateways, and moves the post colliders to match.
  - The sky overlay's district borders and the overlay plot quads use `DISTRICT_EDGE` and `plotRect`.
  - `buildPerimeter` uses `WORLD.HALF`, as it does already.
- [ ] **Step 4: Street-name blades.**
  - One canvas atlas holds every name.
  - One merged mesh or InstancedMesh draws all the blades, with UVs into the atlas.
  - Blades stand at every junction for both of its roads.
  - This keeps the draw calls flat with about 60 street names.
- [ ] **Step 5: Verify.**
  - Run `npx tsc --noEmit`, then `npm run build`.
  - Using the Task 0 script, take screenshots at an X junction, a T junction, an E/W-facing plot and a gateway.
  - Look at them: no flicker, no gaps, and each street-name blade is readable.
  - Draw calls must be within 10% of the baseline.

### Task 4: Map, minimap and sky view

**Files:**
- Modify: `src/ui/cityMap.ts`, `src/ui/skyView.ts`, `src/ui/placeCard.ts` (it keeps `w × d`)
- Test: `tests/unit/mapLabels.test.ts` (new)

**Interfaces**
- **Produces:** `streetLabels(scale: number): { key: string; x: number; z: number; vertical: boolean }[]`, exported from `src/ui/cityMap.ts` as a pure function with no canvas. It returns at most one label per street: on its longest segment, and only if `segmentLength × scale ≥ estimatedTextWidth + 40`. Estimate the text width as `0.6 × fontPx × chars`.

- [ ] **Step 1: Write the failing test.** `tests/unit/mapLabels.test.ts`: `labels each street at most once and only where it fits`:
  - At `scale = 2`, every street has exactly one label.
  - At `scale = 0.05`, no label is shown.
  - No two labels at the same scale are within 30 px of each other.
- [ ] **Step 2:** Run `npx vitest run tests/unit/mapLabels.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `paintCity` draws `ROADS` plus `JUNCTIONS` (in place of `CROSSINGS`) and labels from `streetLabels`.
  - District borders are drawn at `±DISTRICT_EDGE`, not ±1000.
  - Plots are drawn with `plotRect`.
  - `skyView.ts` plot labels use `plotRect`.
  - The scale-bar steps keep `[50, 100, 250, 500, 1000]`.
- [ ] **Step 4:** Run `npx vitest run`. Expected: PASS. Screenshot the map zoomed out and zoomed in, and look at both.

### Task 5: Supabase plot list and the one-time reset

**Files:**
- Modify: `src/net/schemaGen.ts`, `supabase/schema.sql`, `README.md`
- Test: `tests/unit/schemaSync.test.ts` (existing), plus a PGlite script in the scratchpad

**Interfaces**
- **Consumes:** `PLOTS`.
- **Produces:**
  - `generatedSql()` adds `delete from public.plots p where p.id not in (<all ids>) and not exists (select 1 from public.bookings b where b.plot_id = p.id);` after the plot upsert.
  - A new `schema_version` table.

- [ ] **Step 1: The reset block.** Add it to `schema.sql` just before `-- BEGIN GENERATED`:

  ```sql
  create table if not exists public.schema_version (id int primary key default 1 check (id = 1), version int not null);
  insert into public.schema_version (id, version) values (1, 1) on conflict (id) do nothing;
  do $$ begin
    if (select version from public.schema_version) < 2 then
      delete from public.service_slots; delete from public.orders; delete from public.agreements;
      delete from public.bookings; delete from public.ledger; delete from public.wallets; delete from public.startups;
      update public.schema_version set version = 2;
    end if;
  end $$;
  ```

  - Revoke all on `schema_version` from anon and authenticated.
  - Update the header comment: the file is safe to run again, and v2 resets the game data once.
- [ ] **Step 2:** Run `npm run db:sql`, then `npx vitest run tests/unit/schemaSync.test.ts`. Expected: PASS.
- [ ] **Step 3: PGlite check.** Reuse `pgtest/t.mjs` from the scratchpad:
  1. Load the old schema and create a startup and a booking on an old plot id.
  2. Run the new file: the startup and booking are gone, and the plots equal `PLOTS`.
  3. Register a new startup and book N-01.
  4. Run the new file again: the startup and booking survive.
  5. Run the old rule checks from `t2.mjs`: they must all pass.
- [ ] **Step 4: README.** Add: "After updating to v2, run `supabase/schema.sql` again. It resets the game once; everyone registers again."

### Task 6: End-to-end and final check

**Files:**
- Modify: `tests/e2e/run.mjs`

- [ ] **Step 1: Update existing checks.** Anything that assumed `PLOT_ROWS`, the 5 km world or plot positions should now read `window.city` / `plotById`. Keep the N-01 and N-02 flows.
- [ ] **Step 2: Add the section "Street map".**
  - `the map has T-junctions and crossroads`: count `kind` in `JUNCTIONS`.
  - `an east/west-facing plot can be booked; its building's door faces the street and the arrival looks at it`:
    1. Use `backend.asUser()` to book the first plot with `yaw === ±π/2`.
    2. Call `goTo` that plot.
    3. Check that the building's front origin is nearer the street centreline than its back, and that the player's view direction points into the plot.
  - `walking from a junction centre onto the pavement and onto a pad never falls through`: teleport to a T junction, then move to the pavement and the pad. `feet.y` stays within 0.2 m of the expected ground height.
- [ ] **Step 3: Run everything.**
  - `npx tsc --noEmit`, `npx vitest run`, `npm run build`, `node tests/e2e/run.mjs`
  - Expected: all green, no console errors.
  - Draw calls are within 10% of the Task 0 baseline.
- [ ] **Step 4: Clean up and report.**
  - Stop the preview server you started.
  - Report the changed files and the screenshots taken.
  - Tell the owner to run the new `schema.sql` in Supabase, which resets the game once.
