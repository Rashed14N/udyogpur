# Udyogpur 3D Models (`.glb` / Draco)

Drop your exported Blender `.glb` apartment or furniture models into this folder.
`src/world/modelLoader.ts` already includes Draco, KTX2, and Meshopt decoders served from `/vendor/draco/gltf/` and `/vendor/basis/`.

## Recommended Blender Export Settings
1. Scale: **1 unit = 1 metre** (ground at `Y = 0` in Three.js / `Z = 0` in Blender, `+Y Up` enabled on export).
2. `File -> Export -> glTF 2.0 (.glb)`:
   - Format: **glTF Binary (`.glb`)**
   - Transform: **+Y Up** (checked)
   - Geometry: **Apply Modifiers**, **UVs**, **Normals**, **Compression (Draco)** (checked, level 6)
   - Materials: **Export** (use `Principled BSDF` PBR materials; keep textures `512px`-`1024px`)
3. Target file size: **< 3 MB** for fast mobile loading.

## Quick Generate with Blender Script
Run this from the repo root once Blender is installed:
```powershell
blender --background --python scripts/blender_apartment_template.py
```
This exports `public/models/apartment-demo.glb`.
