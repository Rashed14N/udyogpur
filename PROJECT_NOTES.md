# Udyogpur (উদ্যোগপুর) — Project Notes, Features & Updates

> A living reference document capturing everything implemented, updated, planned, and worth knowing for future maintenance and onboarding. For quick-start setup instructions, see [README.md](README.md).

---

## Project Snapshot

| Field | Value |
|---|---|
| **Project Name** | **Udyogpur (উদ্যোগপুর) — The City of Enterprise** (`virtual-city-storefront`) |
| **Package Version** | `1.0.0` |
| **Last Updated** | `2026-12-20` |
| **Core Stack** | Three.js `^0.187.0` · Rapier 3D (`@dimforge/rapier3d-compat` `^0.21.0`) · Supabase JS (`@supabase/supabase-js` `^2.120.1`) · Vite `^8.0.0` · TypeScript `~5.9.3` (strict, `noUnusedLocals`) |
| **Testing Stack** | Vitest `^5.1.2` (unit tests) · Puppeteer Core `^25.19.0` (end-to-end tests in `tests/e2e/run.mjs`) |
| **Current Milestone** | **City v2 Phases 1–3 complete** · Phase 4 (*Rooms on Demand*) planned next |
| **Database Schema** | **v3** (`supabase/schema.sql`) |
| **Verified Health** | `npm run typecheck` passes cleanly · `npm run test:unit` passes **19 test files / 183 tests** (verified `2026-12-20`) |
| **Version Control** | Git, branch `main`, remote `https://github.com/Rashed14N/udyogpur` (initial commit `b558bb8`) |
| **Live Site** | https://udyogpur.vercel.app (Vercel Hobby, auto-deploys on push to `main`); works on mobile and desktop |
| **Other docs** | [CHECKLIST.md](CHECKLIST.md) (what is left) · [AGENTS.md](AGENTS.md) (rules for other AI assistants) |

---

## Implemented Features (Full Inventory)

### 1. 3D City, Street Network & Districts
**Files:** `src/config/cityPlan.ts`, `src/world/cityLayout.ts`, `src/world/street.ts`, `src/world/city.ts`, `src/ui/cityMap.ts`, `src/ui/mapLabels.ts`, `src/ui/skyView.ts`

- **World scale:** `2.4 km × 2.4 km` (`-1200` to `1200` m), centered on Startup Square / Main Street.
- **9 districts** (each `800 m × 800 m` in a 3 × 3 grid):
  1. Startup Square (`center`) — Main Street, Kodomtola Park, and the Civic Row
  2. Innovation Park
  3. Riverside
  4. Bazaar Quarter
  5. Harbour Docks
  6. Green Meadows
  7. Old Town
  8. Scholars' Row
  9. Skyline Heights
- **10 road styles** (`ROAD_STYLES` + `DISTRICT_ROAD`): tree-lined ring boulevards with planted medians around Startup Square, plus unique paving per district (city avenue, grand avenue with double yellow line, smart road with glowing edges, riverside promenade, red-brick road, bazaar lane, cobblestones, country lane, wide dock road).
- **Explicit junctions:** `T`, `X`, `L`, and `end` junction models cut cleanly so road/junction/pavement surfaces never overlap; zebra crossings, stop lines (left-hand traffic), and bilingual (EN/BN) street-name signs.
- **256 plots** (`CODE-NN` ids, e.g., `N-07`, `C-03`) facing all four cardinal directions (`yaw` = `0`, `π/2`, `π`, `3π/2`). Includes Main Street places (`C-01`–`C-10`) and standard `48 × 40 m` plots.
- **Sidewalks & signboards:** Sidewalks run along every plotted street side (except ring boulevards). Free plots display a *"Build here"* signboard with full details on approach.
- **Proximity streaming:** `src/world/city.ts` builds shops/tenant buildings on demand within range and unloads/disposes them (including physics colliders) when leaving.
- **2D Map & Sky View:** Both read directly from `ROADS`, `JUNCTIONS`, and `PLOTS` in `src/config/cityPlan.ts`, ensuring 1:1 parity with 3D geometry. Includes non-overlapping zoom-aware street labels and click-to-teleport (`"Go here"`).

### 2. Flagship Stores, Product Inspector & Demo Cart
**Files:** `src/config/storesConfig.ts`, `src/world/building.ts`, `src/world/doors.ts`, `src/world/products.ts`, `src/world/modelLoader.ts`, `src/ui/inspector.ts`, `src/ui/cartPanel.ts`, `src/commerce/cart.ts`

- **Two data-driven two-story stores** facing each other on Main Street (no custom geometry code required to add more brands):
  - **Volta Labs** (`volta`) — Tech hardware: *Volta One*, *Volta Book Air 14*, *Volta Pulse ANC*, *Volta Orbit Watch*, *Volta Halo Speaker*.
  - **Atelier Nord** (`nord`) — Slow fashion: *Nord Runner 01*, *Weekend Tote*, *Aurora Sunglasses*, *Field Jacket*, *Nº 7 Eau de Parfum*.
- **Automatic bi-parting sliding doors:** Kinematic Rapier colliders triggered by proximity (`2.4 m`) or `E`, with eased `1.1 s` motion and 3D-positioned audio.
- **Procedural & real `.glb` product models:** Built-in procedural models on pedestals with spotlights and plaques; optional `modelUrl` downloads compressed Draco/Meshopt + KTX2 `.glb` files lazily when within `8 m`, auto-scaled to fit, falling back to the built-in mesh on failure.
- **Standalone Product Inspector:** Dedicated renderer, studio IBL, drag turntable, bilingual blurbs/specs, and `"Copy product link"` button.
- **Shareable deep links:** `/?product=<product-id>` spawns the visitor directly in front of that product with its inspector open.
- **Demo shopping bag (`B`):** Client-side cart persisted in `localStorage`. Checkout is a local demo (replace `Cart.placeOrder` in `src/commerce/cart.ts` to integrate a real order API).

### 3. Kodomtola Park (কদমতলা পার্ক)
**Files:** `src/config/park.ts`, `src/world/park.ts`

- Located directly south of Main Street (teleport key **`6`**), entered via a gate in the south plaza hedge.
- Features paved paths, fountain pond, flower beds, Bangladeshi trees (krishnachura, kadam, mango), park lamps, and **17 benches**.
- **Interactive sitting (park only):** Press **`E`** on any free seat to sit at eye height; press any movement key to stand up; press **`V`** to view yourself sitting next to NPCs in third-person.

### 4. The People of Udyogpur & Player Avatar
**Files:** `src/config/people.ts`, `src/world/personArt.ts`, `src/world/people.ts`, `src/player/controller.ts`

- **50 fictional Bangladeshi characters:** 34 viral creators (fuchka seller, tea-stall singer, vloggers, cricket superfan, rickshaw artist, etc.), 8 scientists, and 8 billionaire founders. *All characters are fictional.*
- **Behaviors:** Walkers stroll sidewalks and pause for the player; standers perform gestures (sing, vlog, serve, dance, cheer); 10 park residents live in Kodomtola Park (8 seated reading, talking, playing flute, singing).
- **Interaction & collision:** Press **`E`** or click to chat (characters turn, wave, and show bilingual dialogue cards). Solid collision; nearest 6 name tags stay visible.
- **Performance:** All 50 characters share ~23 instanced meshes for minimal draw-call overhead.
- **Player avatar:** 6 selectable looks under **Settings → Your character**, visible in third-person (`V`).

### 5. The Civic Row (Admin Building · City Center · Bank)
**Files:** `src/config/civic.ts`, `src/config/centre.ts`, `src/world/civicHall.ts`, `src/world/cityCentre.ts`, `src/world/adminHall.ts`, `src/world/bankHall.ts`, `src/ui/centrePanel.ts`, `src/economy/statement.ts`

Three civic buildings stand side-by-side north of Main Street, built from the shared `CivicHall` kit, each with its own north-hedge gate:

| Building | Position · Key | Floors | Stations / Features |
|---|---|---|---|
| **Admin Building** (প্রশাসনিক ভবন) | West · **`8`** | 2 + lift | **Ground:** **Design Gallery** (all 30 building types as 1:30 scale models in 6 rows; press `E` for price card) + **"Choose your building"** counter (live repricing quote).<br>**1st Floor:** **"Design your rooms"** counter *(placeholder for Phase 4)*. |
| **City Center** (উদ্যোগপুর সিটি সেন্টার) | Middle · **`7`** | 3 + lift | **Ground — Registration Hall:** Register 1 startup per account (name EN/BN, sector, founder, color, monogram) and receive **10,000 UC** welcome bonus.<br>**1st — Business Market:** Buy 8 furniture + 8 tech items (delivered as 3D models inside your building) and book 8 services across shared `14 days × 4 slots/day` (`10:00`, `12:00`, `14:00`, `16:00`).<br>**2nd — Booking & Agreement Office:** Book `whole` or `floor:0..14` for `1`, `6`, or `12` months; read & sign bilingual agreement (`UCC-YYYY-NNNNNN`) by typing founder's exact name; view/print/download HTML; renew or end early. |
| **Bank** (ব্যাংক) | East · **`9`** | 1 | **Balance:** Coin balance, held deposit, rent paid-until date, next renewal cost (also accessible anywhere via the HUD wallet chip).<br>**Statement:** Full ledger history, paged (20/page), filterable (`all` / `in` / `out`).<br>**Daily Bonus:** Claim **500 UC** once per calendar day (Asia/Dhaka time). |

- **City Center Business Market Catalog (`src/economy/catalog.ts`):**
  - **Furniture (8):** Work desk (300), Office chair (150), Lounge sofa (700), Bookshelf (250), Meeting table (900), Office plant (80), Whiteboard (120), Reception counter (1,100) UC.
  - **Tech (8):** Laptop (1,200), Desktop PC (1,000), Wi-Fi router (90), Printer (350), Projector (800), CCTV kit (600), Smart TV (950), Server rack (1,500) UC.
  - **Services (8):** Internet setup (300), Office cleaning (150), Accountant (500), Interior design visit (900), Trade-licence help (400), Logo & branding (700), Security guard (250), Photographer (450) UC.
  - All vendor names are fictional local businesses.
- **Note:** The Bank requires no new DB tables — it reads the visitor's own `wallets` and `ledger` rows via RLS.

### 6. 30 Building Types & 15-Floor Super Mall
**Files:** `src/economy/buildingTypes.ts`, `src/world/typedBuilding.ts`, `src/world/typedLayout.ts`, `src/world/tenantBuilding.ts`, `src/world/families/*`

All standard `48 × 40 m` plots (outside Main Street) can be built as any of **30 building types** (6 families × 5 models), each fitting inside the plot with a `4 m` yard (`w ≤ 40`, `d ≤ 32`).

| Family (`id`) | Model 1 (×0.8 · 0 UC) | Model 2 (×1.0 · 500 UC) | Model 3 (×1.2 · 1,200 UC) | Model 4 (×1.4 · 2,000 UC) | Model 5 (×1.6 · 3,000 UC) |
|---|---|---|---|---|---|
| **Glass Office** (`glass`) | 1 fl · 16×14 | **2 fl · 20×16 *(default)*** | 2 fl · 24×18 | 3 fl · 28×20 | 4 fl · 32×24 |
| **Brick Heritage** (`brick`) | 1 fl · 18×14 | 2 fl · 20×16 | 2 fl · 24×18 | 3 fl · 28×20 | 3 fl · 32×24 (courtyard) |
| **Workshop** (`workshop`) | 1 fl · 24×16 | 1 fl · 28×18 | 1 fl · 32×20 | 2 fl · 36×22 | 2 fl · 40×24 |
| **Bazaar Shophouse** (`bazaar`) | 2 fl · 12×20 | 2 fl · 14×22 | 3 fl · 16×24 | 3 fl · 18×26 | 4 fl · 20×30 |
| **Green Eco** (`eco`) | 1 fl · 16×14 | 2 fl · 20×16 | 2 fl · 24×18 | 3 fl · 28×20 | 4 fl · 32×24 (stepped) |
| **Super Mall** (`mall`) | 6 fl · 28×22 | 8 fl · 32×24 | 10 fl · 34×26 | 12 fl · 36×28 | **15 fl · 40×32** |

- **Rent formula:**
  - Single floor: `1,200 UC × rentMultiplier` per month.
  - Whole building: `1,000 UC × floors × rentMultiplier` per month.
  - Main Street (`C-03`–`C-10`): `×2` rent multiplier; keeps fixed `main-street-shell` (2 floors, `20 × 16 m`).
  - Deposit: `1 month's rent`, refunded once on expiry or early termination.
- **Type selection & repricing rules:**
  - Only the **sole active tenant** on a plot may choose/change the building type.
  - Cannot shrink below the tenant's rented floor index.
  - Atomic repricing charges/refunds: `construction fee + deposit difference + (newRent - oldRent) × remainingWholeMonths` (partial month counts as a whole month).
  - Choosing the default type or downgrading is allowed and refunds the difference.
  - When the last active booking on a plot ends, its design resets to `glass-2`. Rebuilding moves any visitor inside onto the pavement.
- **Tall buildings (>4 floors / Super Mall):**
  - Dog-leg enclosed stair (`3.9 m` floor-to-floor) **plus a working lift** (`E` at lift door opens floor selector).
  - Super Mall features inspired by Dhaka malls: podium + tower (from 10 floors), glass-domed atrium, decorative escalators (scenery only), vertical facade sign, top floor labeled **Food Court**, floor below labeled **Cinema**.
  - **Interior culling:** Floors more than 2 levels away from the visitor have `visible = false`; all interiors hide when viewed from outside.

### 7. Navigation, UI, Bilingual Support, Audio, Analytics & PWA

**Controls:**

| Input | Action |
|---|---|
| Click canvas | Enter (pointer lock) |
| `W A S D` / Arrows | Walk (`1.4 m/s`) |
| `Shift` | Sprint (`3.2 m/s`) |
| Mouse | Look (pitch clamped `±80°`, damped) |
| `E` / Left Click | Inspect product, hold door open, sit on park bench, talk to NPC, use civic counters/lifts |
| `V` | Toggle first-person / third-person view |
| `1`–`9` | Teleport: `1` Street · `2` Store A · `3` A Floor 2 · `4` Store B · `5` B Floor 2 · `6` Park · `7` City Center · `8` Admin Building · `9` Bank |
| `N` | City map (click plot → `"Go here"`) |
| `T` | Sky view |
| `B` | Shopping bag (demo cart) |
| `L` | Toggle English / বাংলা |
| `M` | Mute / unmute audio |
| `Esc` | Pause menu (quality, post-FX, head-bob, camera, character look, sensitivity, language, audio) |
| Touch devices | Left virtual joystick, right look-drag, buttons for `E`, Run, and Menu |
| Click-to-walk | Click/tap floor to walk in a straight line (toggleable in Settings) |

- **Bilingual (EN / বাংলা):** `src/i18n/i18n.ts` covers all UI with Bangla digits; auto-detects browser locale and persists user preference. Brands can add optional `bn` product/store metadata in `storesConfig.ts`.
- **Procedural Web Audio (`src/audio/sound.ts`):** Zero external audio files — floor-aware footsteps (asphalt, pavers, concrete, oak, terrazzo, stairs), 3D sliding-door motor & chime, outdoor ambience (muffled indoors), unique per-store music loops, and UI cues.
- **Rendering & Quality (`src/core/graphics.ts`, `src/world/materials.ts`):** ACES filmic tone mapping, Preetham Sky + drifting clouds rendered to `PMREMGenerator` IBL, `HalfFloat` 4× MSAA render target → `UnrealBloomPass` (threshold `1.8`) → `OutputPass` → `SMAAPass`.
  - **High:** DPR ≤ 2, `4096` shadows, transmissive glass, `RectAreaLight` + `SpotLight`s.
  - **Medium:** DPR ≤ 1.25, `2048` shadows, alpha glass, `SpotLight`s.
  - **Low:** DPR 1, no shadows, emissive lighting only.
- **Analytics (`/analytics.html`, `src/analytics/*`):** Visitor funnel, per-store/per-product metrics, walking heatmap, and City Center economy events. Stored in `localStorage` (`virtual-city-analytics-v1`). Optional server sync via `VITE_ANALYTICS_URL` (batches POSTed every `10 s` and on page close).
- **Build Optimization & Offline PWA:** Split bundles (`three` cached separately), Brotli (`.br`) and Gzip (`.gz`) precompression (`scripts/precompress.mjs`), custom production server (`scripts/serve.mjs`), service worker (`public/sw.js`) and web manifest (`public/manifest.webmanifest`) for offline repeat visits and installability (HTTPS or `localhost`).

---

## Chronological Update History

- **`2026-12-14` — v1.0 Foundation:**
  Built the walkable street, Rapier physics character controller, Volta Labs & Atelier Nord two-story stores, procedural PBR textures & product models, Draco/KTX2 lazy `.glb` loader, standalone Product Inspector, demo cart, Web Audio synthesizer, analytics dashboard, PWA + Brotli build pipeline, and unit/E2E test suites.
- **`2026-12-18` (Morning) — People & Kodomtola Park:**
  Added 50 fictional Bangladeshi NPCs (`src/config/people.ts`, `src/world/people.ts`, `src/world/personArt.ts`), 6 selectable player character looks, and Kodomtola Park (`src/config/park.ts`, `src/world/park.ts`) south of Main Street with 17 interactive benches and sitting mechanic.
- **`2026-12-18` (Midday) — City Center, Udyog Coin & Live Supabase Economy (Schema v1):**
  Added the 3-story City Center (`7`), Udyog Coin (UC) economy, anonymous Supabase auth, RLS + `security definer` RPCs, `LocalBackend` / `SupabaseBackend` / `OfflineBackend`, live plot occupancy, Business Market, and bilingual signed agreements.
  - Docs: [2026-12-18-city-center-design.md](docs/superpowers/specs/2026-12-18-city-center-design.md) · [2026-12-18-city-center.md](docs/superpowers/plans/2026-12-18-city-center.md)
- **`2026-12-18` (Afternoon) — City v2 Phase 1: Real Street Map (Schema v2):**
  Replaced the sparse 5 km single-avenue grid with a compact `2.4 km × 2.4 km` 9-district street network featuring side streets, `T`/`X`/`L` junctions, 256 four-way plots, unified 3D/Map/SkyView rendering from `cityPlan.ts`, non-overlapping street labels, and a version-guarded one-time DB reset (`schema_version = 2`).
  - Docs: [2026-12-18-city-v2-design.md](docs/superpowers/specs/2026-12-18-city-v2-design.md) · [2026-12-18-city-v2-phase1-street-map.md](docs/superpowers/plans/2026-12-18-city-v2-phase1-street-map.md)
- **`2026-12-18` (Late Afternoon) — City v2 Phase 2: The Civic Row:**
  Extracted shared `CivicHall` builder and `src/config/civic.ts`; built the Admin Building (`8`) and Bank (`9`) flanking the City Center (`7`) with dedicated north-hedge gates; moved Balance, Statement (paged + filtered), and Daily Bonus to the Bank.
  - Docs: [2026-12-18-city-v2-phase2-civic-row.md](docs/superpowers/plans/2026-12-18-city-v2-phase2-civic-row.md)
- **`2026-12-19` — City v2 Phase 3: 30 Building Types & 15-Floor Super Mall (Schema v3):**
  Added `buildingTypes.ts`, `TypedBuilding`, `typedLayout.ts`, 6 exterior family modules (including the 6–15 floor Super Mall with atrium, decorative escalators, and working lift), the Admin Building's 1:30 Design Gallery, `choose_building_type` repricing RPC, and an in-place DB migration (`ground`/`first` → `floor:0`/`floor:1`, no data reset).
  - Docs: [2026-12-19-city-v2-phase3-building-types.md](docs/superpowers/plans/2026-12-19-city-v2-phase3-building-types.md)

- **`2026-12-20` — Git, GitHub and Vercel deploy:**
  Initialised git, pushed to GitHub, deployed on Vercel (Ready). Added `CHECKLIST.md`, `AGENTS.md`, `vercel.json` (1-year immutable cache for `/assets/*`). `npm run build` passes (9.1 MB raw, 2.4 MB brotli; `rapier` 1.17 MB and `three` 277 kB brotli are the big files). Supabase env vars and live tests are still to do.
- **`2026-12-20` — 10 Drivable Cars & Garage:**
  Added 10 free cars (`src/config/cars.ts`: City Hatch, Family Sedan, Sport Coupe, Super Car, Family SUV, Pickup Truck, Microbus, City Cab, CNG Auto-rickshaw, Electric Pod) with 8 paint colours, an arcade bicycle driving model (`src/vehicle/vehicleModel.ts`), extruded 3D car meshes (`src/vehicle/carProfiles.ts`, `src/vehicle/carMesh.ts`), Rapier collision + smooth chase/driver cameras (`src/vehicle/driving.ts`), Web Audio engine/screech/horn/crash sounds (`src/audio/sound.ts`), Garage picker (`G` / `src/ui/garage.ts`), speedometer HUD, mobile touch driving controls, and full EN/BN text. `npm run typecheck` and `npm run test:unit` (25 files, 254 tests including `tests/unit/cars.test.ts`) pass.
- **`2026-12-20` — Car Studio HTML Designer (`car-studio/`):**
  Created standalone offline HTML designer ([car-studio/index.html](car-studio/index.html), [car-studio/README.md](car-studio/README.md)) to visually sculpt all 10 car side profiles (tub + cabin vertices), tune dimensions and driving feel, preview Side/Top/Front + Garage Card, save/import JSON, and export ready-to-paste `carProfiles.ts` & `cars.ts` snippets before updating the 3D game.
- **`2026-12-20` — Real-Car 3D Visual Upgrade:**
  Upgraded `src/vehicle/carMesh.ts` and `car-studio/index.html` previews for a realistic automotive look while keeping ~12 draw calls per car: beveled extrusions, clearcoat metallic paint (`MeshPhysicalMaterial`), tinted clearcoat glass, flared wheel arches & dark wheel wells, 5-twin-spoke alloy rims with brake discs & calipers, headlights with DRLs + amber corners, LED taillights with reverse lamps, door handles, side mirrors on stalks, wipers, shark-fin antenna, chrome exhaust tips, license plates, interior screen/headrests/mirror, style extras (GT wing, diffuser fins, ducktail, pickup sports bar, CNG yellow bars/round lamp, EV lightbar), and a soft radial contact shadow underneath.

---

## Planned / Upcoming Roadmap

### City v2 Phase 4 — Rooms on Demand
Defined in [2026-12-18-city-v2-design.md §5D](docs/superpowers/specs/2026-12-18-city-v2-design.md). Not yet implemented.

- **12 room kinds** (sizes `S` / `M` / `L`, `2 m` grid steps): open office, private office, meeting room, reception, pantry, lounge, lab / workshop, storeroom, server room, washroom, prayer room, showroom.
- **Deterministic corridor packer:** `src/economy/roomPacker.ts` (shared by UI, `LocalBackend`, and unit tests) laying rooms on both sides of a corridor from entrance to stair core.
- **Admin Building 1st-floor Room Planner UI:** 2D live preview to add, reorder, and remove rooms.
- **Validation & pricing rules:**
  - Fit-out fee: **150 UC** per new or modified room (no refunds).
  - Max **12 rooms per floor**; total area must fit within the floor.
  - **Washroom rule:** A floor with more than 6 rooms must include a washroom.
  - Applies to Main Street rentable plots `C-03`–`C-10` (`main-street-shell`) as well as typed buildings.
- **Database additions:** `save_floor_plan(plot, floor, rooms jsonb)` RPC + publicly readable, Realtime-enabled `floor_plans` table.
- **3D rendering:** Partition walls (glass for offices/meeting rooms, solid for washroom/storeroom/server room), door frames, bilingual name signs, ceiling lights, per-kind default fit-outs & deterministic decor, and smart placement of Business Market purchases into matching rooms.

---

## Architecture & Developer Notes (For Future Understanding)

### Single-Source-of-Truth Modules
Keep game data in these pure modules — 3D builders, UI panels, SQL generation, and tests all read from them:
- `src/config/cityPlan.ts` — World size, districts, roads, junctions, frontages, plots
- `src/config/storesConfig.ts` — Flagship brands, products, display slots, reserved plot IDs
- `src/config/civic.ts` — Civic row buildings, gates, lift shafts, counter stations, Design Gallery plinths
- `src/economy/catalog.ts` — Coin prices, rent bases, terms, 24 market items, service slots, sectors
- `src/economy/buildingTypes.ts` — 30 building types, default type, `MAIN_STREET_SHELL`, repricing quote logic

### Backend Modes & Supabase Architecture
`src/net/backend.ts` selects one of three implementations at runtime:
1. **`LocalBackend`** (`?backend=local`) — In-memory simulation with identical rules for dev & E2E tests (only visible locally).
2. **`SupabaseBackend`** (when `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` are set in `.env`) — Live shared city using anonymous auth, Row-Level Security, and Realtime subscriptions.
3. **`OfflineBackend`** (fallback when unconfigured or `?backend=offline`) — Civic counters display *"Booking service is offline"*; the rest of the 3D city works normally.

**Supabase tables (`supabase/schema.sql`):**
- `plots`, `catalog`, `building_types` (generated reference data)
- `wallets`, `ledger` (own-row RLS)
- `startups`, `bookings`, `agreements`, `orders`, `service_slots`, `plot_designs` (public read where appropriate; no direct client writes)
- `schema_version` (internal migration guard, currently `3`; access revoked from `anon`/`authenticated`)

**Client-callable `security definer` RPC functions:**
- `register_startup` · `claim_daily` · `book_space` · `renew_booking` · `end_booking` · `choose_building_type` · `buy_item` · `book_service`

*(Internal SQL helpers include `plot_type_id`, `plot_floors`, `plot_mult`, `price_rent`, `price_welcome`, `price_daily`, `dhaka_today`, `same_name`, `pay`, `clear_empty_designs`, `settle_expired`, `me_startup`, `new_agreement_no`, `utc_stamp`, `refresh`.)*

### Critical Maintenance Rules & Gotchas
1. **Regenerate SQL after data edits:** Whenever you change `cityPlan.ts`, `storesConfig.ts`, `catalog.ts`, or `buildingTypes.ts`, run `npm run db:sql` and re-run `supabase/schema.sql` in the Supabase SQL Editor. `tests/unit/schemaSync.test.ts` fails if the `-- BEGIN GENERATED` block is out of sync.
2. **Keep `schema.sql` and `localBackend.ts` in parity:** Every economy/booking/type rule must match between Postgres RPCs and `src/net/localBackend.ts`.
3. **Security & Supabase ops:** Never put the `service_role` key in `.env` or client code. Keep **Allow anonymous sign-ins** enabled in Supabase Auth. Note that free-tier Supabase projects pause after ~1 week of inactivity.
4. **Time zone:** All "today" calculations (daily bonus, agreement start/end dates, expiry, service days) use **`Asia/Dhaka`** (`src/economy/time.ts` and `public.dhaka_today()`).
5. **No z-fighting & draw-call discipline:** Never place overlapping coplanar surfaces of different materials (guarded by `tests/unit/helpers/coplanar.ts`). Target budgets: outside spawn `≤ ~1,773` draw calls; inside Admin Building `≤ 300`.
6. **Clean disposal:** Streamed buildings must call `dispose()` to remove meshes, materials, lights, textures, and Rapier colliders — leaving no invisible walls behind.
7. **Three.js r187 shadow map:** `PCFSoftShadowMap` was removed in r187; use `PCFShadowMap` (already configured).
8. **Git and deploys:** Pushing to `main` deploys to production on Vercel. Use a branch for risky work (Vercel makes a preview URL per branch). Never commit `.env`.
9. **Play-coin disclaimer:** Udyog Coin (UC) is strictly an in-city play coin (cannot be bought, sold, or withdrawn). Agreements are in-city documents, not legally binding contracts.

### Deployment & Hosting Notes (learned 2026-12-20)
- **Vercel env vars:** set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Project → Settings → Environment Variables, then redeploy (values are baked in at build time).
- **Request counts:** Vercel counts every file, so one first visit is about 30–40 CDN requests and about 2 MB. Hobby limits (about 1M requests and 100 GB a month; verify on Vercel's pricing page) allow roughly 850 first visits a day; returning visitors cost much less because of caching.
- **Supabase free tier:** about 200 concurrent Realtime connections is the real ceiling for "people online at once".
- **Pro plan:** Vercel Pro is \$20/month per seat and is needed for commercial use.
- **Network issues:** some Bangladeshi networks timed out or blocked `*.vercel.app` (403 "request was blocked" / `ERR_CONNECTION_TIMED_OUT`) even though the Vercel Firewall showed 0 denied requests. Try another network, a VPN or DNS `1.1.1.1`; a custom domain may avoid it.
- **Thumbnail message:** Vercel's preview screenshot showed "WebAssembly is not defined"; it is the screenshot bot, the real site works.
- **Device guide (estimate, not benchmarked):** needs WebGL2 + WebAssembly. Low quality for old phones, Medium for mid-range, High for laptops with a GPU. Never measured on real devices yet.
- **Cache:** `vercel.json` gives `/assets/*` a 1-year immutable cache; `public/sw.js` is cache-first for `/assets/*` and network-first for pages.

---

## Directory & Key-File Map

```text
index.html                  Main app shell, HUD, pause menu, inspector, touch UI
analytics.html              Standalone analytics dashboard page
vite.config.ts              Multi-page Vite build, three.js chunk split, Rapier exclude
.env.example                Template for VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY

src/
  main.ts                   Boot, game loop, interaction raycasts, wiring
  pwa.ts                    Service worker registration & install prompt
  config/                   Pure data: dimensions, cityPlan, storesConfig, park, people, civic, centre
  core/                     physics (Rapier), graphics (Three/IBL/composer), input, color, gpu
  player/                   Kinematic character controller, head-bob, 3rd-person boom
  economy/                  catalog, buildingTypes, agreement, occupancy, statement, time
  net/                      backend selector, types, localBackend, supabaseBackend, schemaGen
  world/                    city, cityLayout, street, building, doors, products, modelLoader,
                            park, people, personArt, civicHall, cityCentre, adminHall, bankHall,
                            typedBuilding, typedLayout, tenantBuilding, geometry, materials
  world/families/           6 exterior builders: glass, brick, workshop, bazaar, eco, mall (+ kit/index)
  textures/                 Procedural PBR noise generators & brand canvas textures
  audio/                    Web Audio procedural synthesizer
  commerce/                 Local demo shopping cart
  analytics/                Event tracking & dashboard UI
  i18n/                     English + Bangla translations
  ui/                       hud, inspector, cartPanel, centrePanel, cityMap, mapLabels,
                            skyView, placeCard, style.css

vercel.json                 Cache headers for Vercel
AGENTS.md · CHECKLIST.md    Rules for AI assistants · launch/improvement checklist
car-studio/                 Standalone HTML car designer (sculpt profiles → export TS/JSON)

scripts/                    copy-decoders.mjs, precompress.mjs, serve.mjs, db-sql.mjs
supabase/                   schema.sql (tables, RLS, RPCs, generated seed block, migrations)
public/                     manifest.webmanifest, sw.js, icons/, vendor/ (Draco + Basis decoders)
docs/superpowers/           specs/ and plans/ for City Center & City v2 phases
tests/
  unit/                     19 Vitest suites (183 tests) + coplanar helper + snapshots
  e2e/run.mjs               Puppeteer Chrome E2E verification suite
```

---

## Commands & URL Flags Cheat Sheet

| Command | Purpose |
|---|---|
| `npm run dev` | Start dev server (`http://localhost:5173`; copies Draco/Basis decoders first) |
| `npm run build` | Type-check (`tsc --noEmit`), build `dist/`, and precompress `.br` / `.gz` |
| `npm run serve` | Serve `dist/` with Brotli compression and proper cache headers |
| `npm run preview` | Standard Vite preview of `dist/` |
| `npm run typecheck` | Run TypeScript strict check only |
| `npm run test:unit` | Run all Vitest unit tests |
| `npm run test:e2e` | Run Puppeteer E2E tests (requires `npm run build` or `CITY_URL=...`) |
| `npm test` | Full pipeline: `test:unit` → `build` → `test:e2e` |
| `npm run db:sql` | Regenerate `-- BEGIN GENERATED` block inside `supabase/schema.sql` |

**Useful URLs & query flags:**
- `/?backend=local` — Run City Center/Bank/Admin in memory without Supabase
- `/?backend=offline` — Force offline civic mode
- `/?product=<id>` — Open city directly in front of a product with inspector open (e.g., `/?product=volta-pulse`)
- `/analytics.html` — Open the local visitor & economy analytics dashboard

---

## Future Update Entry Template

Copy and paste this snippet at the bottom of **Chronological Update History** when recording new changes:

```markdown
- **`YYYY-MM-DD` — Short Title (Schema vX if changed):**
  1–3 sentences summarizing what was added, changed, or fixed, key files touched, any migration/SQL impact, and test status (`tsc`, unit, e2e).
  - Docs: [optional link to spec/plan]
```
