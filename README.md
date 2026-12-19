# Udyogpur (উদ্যোগপুর) — the city of enterprise

A walkable city block in Three.js, with Rapier physics underneath. It has a street with two branded two-story stores facing each other across it. You can walk the sidewalks, go in through the automatic doors, climb real stairs, and inspect products up close. Everything is generated in code: textures, signage and product models. There are no external assets.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build → dist/
npm run preview    # serve dist/
```

Dependencies: `three@^0.187`, `@dimforge/rapier3d-compat@^0.21`. Dev dependencies: `vite@^8`, `typescript@~5.9`, `@types/three`.

## Controls

| Input | Action |
|---|---|
| Click | Enter (pointer lock) |
| W A S D / arrows | Walk (1.4 m/s) |
| Shift | Sprint (3.2 m/s) |
| Mouse | Look (pitch clamped to ±80°, damped) |
| E / left click | Inspect a product, or hold a door open |
| V | Switch between first- and third-person view |
| 1–9 | Teleport: Street, Store A, A · Floor 2, Store B, B · Floor 2, Park, City Center, Admin Building, Bank |
| Esc | Pause menu: quality, post-FX, head-bob, camera, sensitivity |

On touch devices there is a virtual joystick on the left, you drag on the right to look, and there are buttons for E, Run and the menu.

## Folder structure

```
index.html                 HUD, pause menu, inspector and touch markup
src/
  main.ts                  boot, game state, interaction raycast, location, main loop
  config/
    dimensions.ts          every architectural / avatar / physics number (metres)
    storesConfig.ts        brand schema + the two brands + display slots
  core/
    physics.ts             Rapier world, fixed-step accumulator, collider helpers, ray casts
    graphics.ts            renderer, sky, sun, PMREM IBL, composer (bloom + SMAA), quality
    input.ts               keyboard, pointer-lock mouse, touch
    color.ts               Kelvin → RGB for lighting temperature
  player/controller.ts     kinematic character controller, head-bob, third-person boom
  textures/
    procedural.ts          tileable noise → albedo / normal / roughness canvases
    brandTextures.ts       logos, fascia, blade sign, decals, wall graphics, plaques
  world/
    geometry.ts            metric-UV boxes, Builder (mesh + collider), rectangle subtraction
    materials.ts           shared PBR material library, glass quality switching
    street.ts              road, curbs, sidewalks, crossings, instanced props, backdrop
    building.ts            shared two-story shell, stairs, railings, fixtures, lights, signage
    doors.ts               automatic bi-parting sliding doors (kinematic colliders)
    products.ts            procedural product models + pedestal / beacon / plaque
  ui/
    hud.ts                 HUD, menu, settings persistence, touch controls
    inspector.ts           product inspector: own renderer, studio IBL, drag turntable
    style.css
```

## Architectural dimensions (1 unit = 1 m)

| Element | Value |
|---|---|
| Carriageway | 10 m (two 3.5 m lanes + parking strips), 120 m long |
| Curb reveal | 0.15 m; sidewalk 4.85 m from the curb to the building line (z = ±10) |
| Zebra crossings | 0.5 m bars, 0.5 m gaps, 3 m deep, at x = ±16 |
| Building footprint | 20 m × 16 m; walls 0.25 m |
| Ground floor | finish → ceiling **3.6 m** |
| Slab | **0.3 m** → upper floor finish at **3.9 m** |
| Upper floor | finish → ceiling **3.2 m**; roof slab 0.3 m; parapet 1.0 m (top at 8.4 m) |
| Entrance | 2.0 m clear (2 × 1.0 m sliding leaves) × **2.3 m**, auto-open radius 2.4 m |
| Stair | 23 risers × **0.1696 m** (3.9 / 23, closest to 0.17 that lands exactly), 22 treads × **0.28 m** = 6.16 m run, 2.3 m wide, ~31° pitch |
| Guards | glass balustrades 1.05 m; handrails at 0.9–0.95 m above the stair nosings |
| Atrium void | 8 m × 5 m over the ground floor |
| Avatar | capsule r = **0.35 m**, h = **1.75 m**; eye height **1.68 m** |

## Physics

- **Engine.** Rapier (`@dimforge/rapier3d-compat`), gravity −9.81 m/s². A fixed 1/60 s step runs through an accumulator, capped at 5 substeps. Camera motion is interpolated between steps.
- **Static world.** About 180 parent-less cuboid and cylinder colliders. The `Builder` creates each mesh and its collider together, so geometry and collision cannot drift apart.
- **Character.** Rapier `KinematicCharacterController` with a 2 cm skin.
  - Auto-step handles steps up to 0.22 m, which covers the curbs.
  - It snaps to the ground within 0.3 m and climbs slopes up to 40°.
  - Velocity eases toward the target speed exponentially (7.5/s when speeding up, 9/s when slowing down), with 15% control in the air.
  - Against walls, only the velocity component along the wall's normal is removed, so you slide along the wall instead of stopping dead.
- **Stairs.** The stairs are drawn as true risers and treads, but collision uses one invisible ramp laid through the step nosings. The feet glide along the nosing line with no snagging. A side guard and a closure wall stop you walking under the flight.
- **Doors.** Each door leaf is a kinematic body moved with `setNextKinematicTranslation`. The leaves open fully in about 1.1 s with eased motion.
- **Head-bob.** One vertical dip per step and one lateral sway per stride, both driven by distance walked (0.72 m stride walking, 1.1 m sprinting). It can be turned off in the menu.

## Rendering

- **Renderer.** ACES filmic tone mapping, sRGB output, DPR capped at 2, and anisotropic filtering on all canvas textures.
- **Shadows.** The sun's shadow camera follows the player, snapped to texels so shadows don't shimmer. three r187 removed `PCFSoftShadowMap` and made `PCFShadowMap` its soft filter, so that is what's used.
- **Image-based lighting.** A Preetham `Sky` with drifting clouds is rendered through `PMREMGenerator` into `scene.environment`. The sun disc is left out of the IBL copy. A sun `DirectionalLight` and a warm hemisphere fill light complete the outdoor lighting.
- **Interior lighting** (colour temperature comes from each brand's config):
  - one `RectAreaLight` wash per floor;
  - a track `SpotLight` per product;
  - instanced emissive downlights on a 2.4 m grid.
- **Materials.** `MeshPhysicalMaterial` glass: with transmission on High, alpha-blended on Medium and Low. Every other surface uses procedural normal, roughness and albedo maps for asphalt, pavers, concrete, polished concrete, oak, terrazzo, plaster and brushed metal. UVs are in metres, so texture scale is correct on any box size.
- **Post-processing** (toggle in the menu): a `HalfFloat` render target with 4× MSAA → `UnrealBloomPass` (threshold 1.8, so only emissives bloom) → `OutputPass` → `SMAAPass`.
- **Quality presets:**
  - **High:** DPR ≤ 2, 4096 shadows, transmission glass, area lights and spotlights.
  - **Medium:** DPR ≤ 1.25, 2048 shadows, alpha glass, spotlights.
  - **Low:** DPR 1, no shadows, emissive lighting only.
- **Performance.**
  - `InstancedMesh` is used for streetlights, trees, benches, bollards, planters, markings, mullions, stair treads, downlights and the backdrop towers.
  - Small interior meshes are left out of the shadow pass.
  - Geometries, materials, textures and render targets are disposed on `pagehide`.

## The city: Udyogpur

Udyogpur is a 2.4 km × 2.4 km city laid out in `src/config/cityPlan.ts`. The 3D world, the 2D map, the sky view and the tests all read that one file.

- **Districts.** There are nine, each 800 m × 800 m. Startup Square is in the middle, with Main Street, Kodomtola Park and the City Center. Around it are Innovation Park, Riverside, Bazaar Quarter, Harbour Docks, Green Meadows, Old Town, Scholars' Row and Skyline Heights.
- **Roads.** Ring boulevards run round Startup Square and Main Avenue runs east to west through the middle. Every other district has two avenues crossing at its centre and its own side streets (`LOCAL_STREETS`), which meet at crossroads and T-junctions. Every street has its own name (Padma Avenue, Shimul Road, Lalbagh Lane…), and each district paves its roads in its own style:

  | District | Road style |
  |---|---|
  | Startup Square | city avenue |
  | Skyline Heights | grand avenue (double yellow line) |
  | Innovation Park | smart road with glowing edges |
  | Riverside | riverside promenade |
  | Scholars' Row | red-brick road |
  | Bazaar Quarter | bazaar lane |
  | Old Town | cobblestones |
  | Green Meadows | country lane |
  | Harbour Docks | wide dock road |
  | The four ring roads round Startup Square | tree-lined boulevards with a planted median |

  Styles are in `ROAD_STYLES`, and the district-to-style map is in `DISTRICT_ROAD`. Every junction has a street-name sign in English and Bangla, zebra crossings and stop lines (traffic keeps left).
- **Plots.** There are 256 plots, with ids like `N-07` and `C-03`, on the side streets (one side of each) and on Main Avenue in Startup Square. Plots face all four ways. Every street but the ring roads has a pavement on both sides. Every free plot has a "Build here" signboard, and the full text appears on the boards near you.
- **Building on a plot.** Add the store to `STORES` and set `plot: 'N-07'`. The shop is built there, and the plot shows as taken on the map.
- **Keys.** `N` opens the city map, where you can click any plot and press "Go here". `T` opens the sky view.

## Kodomtola Park (কদমতলা পার্ক)

A park on the open land just south of Main Street (`src/config/park.ts` for the layout, `src/world/park.ts` for
the 3D). Walk in through the gate in the south plaza's hedge, or press **6**. It has paths, a fountain pond,
flower beds, krishnachura, kadam and mango trees, lamps and 17 benches.

- **Sitting happens only here.** Ten of the 50 people live in the park, and eight of them sit on benches
  (reading, talking, playing the flute, singing).
- Look at a free seat and press **E** to sit down. Your view drops to sitting height. Press **W** (or any move
  key) to stand up. Press **V** to see yourself sitting next to someone.

## Udyogpur City Center (উদ্যোগপুর সিটি সেন্টার)

A three-storey civic tower just north of Main Street (walk through the gate in the north plaza hedge,
or press **7**). A lift in the back corner goes between the floors; press **E** at a counter.

| Floor | What you do there |
|---|---|
| Ground — Registration Hall | Register your startup (one per visitor): name, founder, sector, colour. You get **10,000 UC** (Udyog Coin). The wallet and the daily coins are next door, at the Bank. |
| 1st — Business Market | Buy furniture and tech (delivered into your building, where everyone sees it) and book services for a day and a time slot (a slot taken by anyone is taken for everyone). |
| 2nd — Booking & Agreement Office | Book **one floor or a whole building** on any free plot for 1, 6 or 12 months. Read the agreement (English or Bangla), sign by typing the founder's name, pay. Print or download it later; renew or end early. |

### The civic row: Admin Building · City Center · Bank

Three buildings stand side by side north of Main Street, each with its own gate in the north hedge.

| Building | Where · key | What you do there |
|---|---|---|
| Admin Building (প্রশাসনিক ভবন) | west · **8** | Ground floor: the **Design Gallery** (30 building-type models at 1:30, six rows; press **E** at one for its price card) and the **"Choose your building"** counter. First floor (lift): "Design your rooms" (opens with the next update). |
| City Center | middle · **7** | Registration, the market and the booking office (above). |
| Bank (ব্যাংক) | east · **9** | **Balance**: coins, deposit held, rent paid until, next renewal. **Statement**: every coin in and out, 20 a page, filter all / in / out. **Daily coins**: 500 UC once a day (Dhaka time). The HUD wallet button opens the Bank's balance from anywhere. |

The Bank needs nothing new in the database: it reads the visitor's own `wallets` and `ledger` rows.

### Building types (30, up to a 15-floor Super Mall)

Every plot outside Main Street can be built as one of 30 types: six families (Glass Office, Brick Heritage,
Workshop, Bazaar Shophouse, Green Eco, **Super Mall**), five models each. The model number sets the price in every
family: rent ×0.8 / 1.0 / 1.2 / 1.4 / 1.6 and a one-off building fee of 0 / 500 / 1,200 / 2,000 / 3,000 UC. The
other families have 1–4 floors; the Super Mall has 6, 8, 10, 12 or **15 floors** (like Dhaka's big malls: a glass
front, a glass-domed atrium with escalators, a cinema and a food court on the top floors, a podium and tower from
10 floors). Buildings of more than 4 floors have a lift; every building has an enclosed stair.

- A startup that holds the only booking on a plot picks the type at the Admin Building's counter. The quote shows
  the building fee, the deposit and rent differences for the months left, and the total (a smaller type pays
  coins back). The plot is rebuilt in front of everyone; a guest inside is put on the pavement.
- Rent: a floor is 1,200 UC × the model's multiplier; the whole building is 1,000 UC × floors × the multiplier
  (Main Street ×2). A plot nobody has chosen for is the default (Glass Office 2, today's prices).
- A type cannot change while another startup is on the plot, or to one with fewer floors than the floor you rent.
- When the last booking ends, the plot goes back to the default.
- Floors far from the visitor are hidden, so a 15-floor mall draws like a 5-floor one. Main Street places keep the
  shared two-storey shop building.
- Code: `src/economy/buildingTypes.ts` (types, quotes, `pickerState`), `src/world/typedLayout.ts` (stair, lift, atrium
  geometry), `src/world/typedBuilding.ts` and `src/world/families/*` (the six exteriors).

Rules: rent per month is 1,200 UC a floor / 2,000 UC a whole building for the default type (Main Street ×2), paid upfront with
one month's deposit, which comes back when the agreement ends. **After pulling this version, run `supabase/schema.sql` again in the Supabase SQL editor** (safe: it keeps all data and moves old `ground` / `first` bookings to `floor:0` / `floor:1`). One space per startup. Plots held by the
shops in `STORES` cannot be booked. When an agreement's end day comes, the plot is free again.
Udyog Coin is a play coin: it cannot be bought, sold or turned into money, and the agreement is an
in-city document, not a legal contract.

**Everyone sees the same city, live.** Bookings, coins, orders and service slots are stored in
[Supabase](https://supabase.com). All the rules run inside the database (`supabase/schema.sql`), so a
visitor cannot fake coins or bookings from the browser; the page only reads tables (row-level security)
and calls the database's functions. When someone books a plot, every open city shows it within a second.

### Connecting Supabase (once)

1. In your Supabase project: **SQL Editor** → paste all of `supabase/schema.sql` → **Run**. (Safe to run again after an update.)
   **Updating to v2 (the street map):** run `supabase/schema.sql` again. Every plot id changed, so it resets the game once (startups, coins, bookings, agreements, orders); everyone registers again and gets the welcome coins again. Running it again after that keeps all data.
2. **Authentication → Sign In / Providers**: turn on **Allow anonymous sign-ins**. Each visitor gets an anonymous
   account kept in their browser (clearing the browser's data loses it). Supabase's built-in rate limit on
   anonymous sign-ins stays on.
3. **Project Settings → API**: copy the **Project URL** and the **anon / publishable key** into `.env`
   (see `.env.example`). **Never** use the `service_role` / secret key in the page.
4. Restart `npm run dev` / run `npm run build` again (the keys are built into the page).

Without keys the City Center says "Booking service is offline" and the rest of the city works as usual.
For development without a database add `?backend=local` to the URL (everything in memory, only you see it).
After changing plots, shops in `STORES`, prices or the market in `src/economy/catalog.ts`, run
`npm run db:sql` and re-run the schema in Supabase (a unit test fails until you do).
Free Supabase projects pause after about a week without visitors; open the dashboard to wake one up.

## The people of Udyogpur

Fifty people live in the city (`src/config/people.ts`): 34 viral creators (a fuchka seller, a tea-stall singer,
food and tech vloggers, a cricket superfan, a rickshaw artist), 8 scientists and 8 billionaire founders.
**All of them are fictional**. They are modelled on the kinds of people who go viral in Bangladesh, but no real
person is depicted. Most are on Main Street and the Main Avenue, and a few are in the other districts.

- Walkers stroll their stretch of pavement and pause now and then. Standers do their thing: they sing,
  serve fuchka, vlog, cheer or dance.
- Look at someone and press **E**, or click, to talk to them. They turn to you and wave, and a card shows what
  they say in English or Bangla. Name tags show over the nearest six.
- People are solid: you bump into them, and walkers stop when you stand in their way.
- **Your character:** pick one of six looks in Settings → Your character, then press **V** to see yourself.
- To add someone, add an entry to `PEOPLE` with a look (outfit, colours, hair, headwear, prop), a spot
  (`'main'`, `'avenue'` or a district id), `walk` or `stand`, and a gesture. Placement is worked out for you.
- All bodies share about 23 instanced meshes, so 50 more people cost almost nothing in draw calls.

## Adding a brand

1. Add a `StoreConfig` to `STORES` in `src/config/storesConfig.ts`. It needs:
   - name, tagline, colours, logo monogram and shape, typeface;
   - `interiorTheme`: flooring, wall and ceiling colours, Kelvin temperature, and fixture style (`tech` or `boutique`);
   - `exteriorSignage`: fascia text, blade sign text, window decal, glow;
   - products, each with a `ProductModel` and a display slot `g1–g5` (ground floor) or `u1–u5` (upper floor).
2. Place it in `main.ts` with `new Building(scene, physics, mats, STORES[i], origin, rotationY, onInspect)`.

There is no geometry code to write. The shell, stairs, doors, lighting and signage all come from the config.

## Shopping bag, shared links and analytics

- **Bag:** press `B` (or the Bag button). Checkout is a demo: orders are saved in this browser only. To take real orders, replace `Cart.placeOrder` in `src/commerce/cart.ts` with a call to your order API.
- **Shared links:** `/?product=<product id>` opens the city in front of that product with its details open. The inspector's "Copy product link" button makes these links.
- **Analytics:** open `/analytics.html` for the visitor funnel, per-store and per-product numbers, and a walking heatmap. Events hold no personal data and are stored in localStorage (`virtual-city-analytics-v1`). To also send them to a server, build with `VITE_ANALYTICS_URL=https://your-endpoint`: batches are POSTed as `{ "events": [...] }` every 10 s and on page close.

## Bangla, click-to-walk and sound

- **Language:** English / বাংলা toggle in the menu, or `L` while walking. Starts in Bangla when the browser language is Bangla; the choice is remembered. UI text lives in `src/i18n/i18n.ts`; a brand adds Bangla product text with the optional `bn` field in `storesConfig.ts`. 3D signage on the buildings stays in the brand's own lettering.
- **Click-to-walk:** click the floor (or tap it on a phone) and the visitor walks there in a straight line; a ring marks the spot. Any movement key cancels it, and it stops by itself if something is in the way. Can be turned off in Settings.
- **Sound:** everything is synthesised with Web Audio (no audio files): footsteps that change with the floor (asphalt, pavers, polished concrete, oak, terrazzo, stairs), sliding-door motor and entrance chime (positioned in 3D), street rumble with passing cars and birds (muffled indoors), a different music loop in each store, and interface sounds. Volume and on/off in Settings, `M` to mute.

## Loading speed, offline use and real product models

**Size on the wire** (`npm run build` prints it): the old single 5.3 MB file (≈2 MB gzipped) is now split, and everything is Brotli-compressed:

| File | Brotli | When |
|---|---|---|
| page + app code | ~40 kB | first, so the loading screen appears almost at once |
| `three` | ~230 kB | with the page (cached separately: app updates don't re-download it) |
| `rapier` (physics) | ~1.2 MB | starts downloading immediately, in parallel with the above |
| Draco / KTX2 decoders, `.glb` models | on demand | only when a product has a `modelUrl` and the visitor gets close |

- **Serving:** `npm run build` also writes `.br` / `.gz` copies. `npm run serve` serves `dist/` with Brotli and one-year caching for the hashed files (HTML is always revalidated). Cloudflare, Netlify, Vercel and Bunny compress and cache automatically: upload `dist/` and put the domain behind them. Behind nginx use `brotli_static on;`.
- **Installable app + offline:** the site has a web app manifest and a service worker (production build only). After the first complete load the whole city, including physics, is cached, so repeat visits open instantly and work with no network. Chrome / Edge / Android show "Install as an app" in the menu. Service workers need HTTPS (or `localhost`).
- **Shops on demand:** `src/world/city.ts` places shops along the street (pairs facing each other, then ±24 m, ±48 m outwards) and builds each one only when the visitor is within 46 m. Teleports and shared links build their shop first. Adding a shop to `storesConfig.ts` is enough; with two shops both are always near the spawn point, so the saving shows once there are more.
- **Real product models:** add `modelUrl: '/models/volta-pulse.glb'` (and `modelRotateY` if it faces the wrong way) to a product. The file downloads when the visitor is within 8 m, is scaled to the size of the built-in model, and replaces it; if it fails to load, the built-in model stays. Shrink models before uploading:
  ```
  npx @gltf-transform/cli optimize in.glb public/models/out.glb --compress draco --texture-compress webp
  npx @gltf-transform/cli optimize in.glb public/models/out.glb --compress meshopt --texture-compress ktx2
  ```
  (Draco or Meshopt for geometry; KTX2 keeps textures small in GPU memory.)

## Tests

```
npm test            # unit tests, production build, then the browser tests
npm run test:unit   # cart, translations, shop placement, content checks (1 s)
npm run test:e2e    # needs `npm run build` first; or CITY_URL=http://localhost:5173/ for a dev server
```
The browser tests (`tests/e2e/run.mjs`) drive a real Chrome (set `CHROME_PATH` if it is not found): walk and sprint speed, the curb, the stairs, glass, the sliding door, shop streaming, sound, click-to-walk, Bangla, the inspector, bag and checkout, shared links, analytics, lazy `.glb` loading, an emulated phone with touch controls, and offline mode.

**Trying a real phone:** `npm run dev -- --host`, then open `http://<your-laptop-ip>:5173` on the phone (same Wi-Fi). Service worker / install need HTTPS, so for those deploy `dist/` or use a tunnel.
