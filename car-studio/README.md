# Udyogpur Car Studio

A standalone HTML editor for sculpting the 10 drivable cars **before** applying the final numbers to the 3D city. No build step or server required.

## Open it
Double-click [`index.html`](index.html) (or open `car-studio/index.html` in Chrome/Edge/Firefox). Works completely offline.

## What you can do
1. **Pick any of the 10 cars** on the left sidebar (preloaded with the exact current specs from `src/config/cars.ts` and `src/vehicle/carProfiles.ts`).
2. **Sculpt the side profile** in the main metre-grid canvas:
   - Switch between **Edit Body (Tub)**, **Edit Glass (Cabin)**, or **Both Layers**.
   - **Drag** any point to reshape the car.
   - **Double-click** an edge to add a point.
   - **Right-click** a point (or click `×` in the points list) to delete it.
   - Snap to `0.02 m`, `0.05 m`, `0.10 m`, or free movement.
3. **Check 3 views live:** Side profile, Top plan view, Front elevation, and the exact in-game **Garage Card** preview.
4. **Tune specs & paint:** Length, width, height, wheelbase, wheel radius, ground clearance, top speed, acceleration, braking, grip, max steering angle, and factory paint colour.
5. **Auto-save:** Every edit is saved in `localStorage` (`udyogpur-car-studio-v1`).

## How to apply your designs to the game
1. Click **Copy `carProfiles.ts`** → paste the `case '...':` block into `src/vehicle/carProfiles.ts`.
2. Click **Copy `cars.ts`** → update the matching entry in `src/config/cars.ts`.
3. Click **Download JSON** to save a backup (`udyogpur-car-designs.json`) — or hand that file to an AI assistant and ask it to apply all 10 designs at once.
4. Verify with:
   ```powershell
   npm run typecheck
   npm run test:unit
   npm run build
   ```
