"""
Blender 5.3 procedural architectural generator:
Contemporary Minimalist Luxury 4-Storey Apartment Residence ("Udyogpur Modern Residence").

Features:
- Curated minimalist palette: Matte Off-White Stucco, Deep Architectural Charcoal,
  Warm Natural Oak Timber, Smoked Bronze Metal, Tinted Glass, Olive Foliage.
- Real window openings / mullions on ALL sides of upper floors (zero blank walls!).
- Asymmetric cantilevered balconies with wood soffits, frameless glass balustrades,
  dark bronze handrails, slatted oak privacy screens, and multi-sphere ornamental plants.
- Double-height glazed entrance lobby, stepped podium with warm LED cove strip,
  slender cantilevered canopy, ornamental trees in fluted planters.
- Rooftop sky terrace with bioclimatic slatted steel pergola & warm lounge lighting.

Run headless:
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/blender_apartment_template.py
"""
import math
import os
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.65, metallic=0.0, alpha=1.0, emission=None, emission_strength=2.5):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if alpha < 1.0:
            if "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


# Rich Dark-Luxury Architectural Palette (NO mostly-white stucco!)
m_stucco = make_mat("Facade_WarmSlate", (0.14, 0.16, 0.20, 1.0), roughness=0.72)
m_charcoal = make_mat("Charcoal_Metal", (0.04, 0.045, 0.055, 1.0), roughness=0.34, metallic=0.55)
m_concrete = make_mat("Concrete_DeepGrey", (0.20, 0.20, 0.22, 1.0), roughness=0.76)
m_oak = make_mat("Timber_WarmWalnut", (0.34, 0.17, 0.07, 1.0), roughness=0.52)
m_bronze = make_mat("Champagne_Brass", (0.58, 0.42, 0.20, 1.0), roughness=0.28, metallic=0.82)
m_glass = make_mat("Glass_Tinted", (0.14, 0.28, 0.36, 1.0), roughness=0.06, metallic=0.2, alpha=0.45)
m_glass_dark = make_mat("Glass_Window", (0.06, 0.12, 0.18, 1.0), roughness=0.06, metallic=0.4)
m_glass_lit = make_mat("Glass_WarmLit", (0.95, 0.70, 0.38, 1.0), roughness=0.14, emission=(0.95, 0.68, 0.34, 1.0), emission_strength=1.1)
m_foliage = make_mat("Foliage_Olive", (0.06, 0.20, 0.07, 1.0), roughness=0.85)
m_foliage_light = make_mat("Foliage_Sage", (0.10, 0.28, 0.09, 1.0), roughness=0.82)
m_led = make_mat("LED_WarmCove", (1.0, 0.86, 0.56, 1.0), roughness=0.2, emission=(1.0, 0.82, 0.48, 1.0), emission_strength=3.6)
m_linen = make_mat("Fabric_Taupe", (0.44, 0.36, 0.29, 1.0), roughness=0.88)
m_stone_light = make_mat("Terracotta_Stone", (0.46, 0.22, 0.13, 1.0), roughness=0.68)


def box(name, loc, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.data.materials.append(mat)
    return o


def cyl(name, loc, radius, depth, mat, verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    return o


def tree(name, x, y, z, scale=1.0):
    cyl(f"{name}_trunk", (x, y, z + 0.55 * scale), 0.08 * scale, 1.1 * scale, m_oak, 10)
    offsets = [
        (0.0, 0.0, 1.28, 0.52, m_foliage),
        (0.28, 0.12, 1.15, 0.36, m_foliage_light),
        (-0.24, -0.15, 1.18, 0.38, m_foliage),
        (0.06, -0.24, 1.42, 0.32, m_foliage_light),
    ]
    for i, (ox, oy, oz, r, fm) in enumerate(offsets):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r * scale, location=(x + ox * scale, y + oy * scale, z + oz * scale))
        s = bpy.context.active_object
        s.name = f"{name}_leaf_{i}"
        s.data.materials.append(fm)


def add_window_unit(name, x, y, z, w, h, rot_z=0.0, lit=False):
    """Framed recessed architectural window with thin center mullion."""
    glass_mat = m_glass_lit if lit else m_glass_dark
    parent = bpy.data.objects.new(name, None)
    parent.location = (x, y, z)
    parent.rotation_euler = (0, 0, rot_z)
    bpy.context.collection.objects.link(parent)

    parts = [
        (f"{name}_pane", (0, 0.04, 0), (w - 0.16, 0.06, h - 0.16), glass_mat),
        (f"{name}_top", (0, 0.10, h / 2 - 0.06), (w, 0.22, 0.12), m_bronze),
        (f"{name}_bot", (0, 0.12, -h / 2 + 0.06), (w + 0.16, 0.26, 0.12), m_charcoal),
        (f"{name}_left", (-w / 2 + 0.06, 0.10, 0), (0.12, 0.22, h), m_bronze),
        (f"{name}_right", (w / 2 - 0.06, 0.10, 0), (0.12, 0.22, h), m_bronze),
        (f"{name}_mul", (0, 0.09, 0), (0.06, 0.16, h - 0.12), m_bronze),
    ]
    for pname, ploc, psize, pmat in parts:
        o = box(pname, ploc, psize, pmat)
        o.parent = parent


# --- DIMENSIONS (Blender Z-up; exporter converts to Three.js Y-up) ---
W, D = 20.0, 13.0
FH = 3.55
FLOORS = 4
TOTAL_H = FH * FLOORS

# 1. Stepped floating stone podium + warm LED cove
box("Podium_Base", (0, -0.4, 0.14), (W + 3.2, D + 4.4, 0.28), m_concrete)
box("Podium_Step", (0, -0.3, 0.36), (W + 1.8, D + 2.8, 0.18), m_stone_light)
box("Podium_LED", (0, -D / 2 - 1.72, 0.27), (W + 1.6, 0.08, 0.05), m_led)
BASE_Z = 0.45

# 2. Ground Floor Double-Height Glazed Lobby & Charcoal Podium Base
box("GF_Core", (0, 0.4, BASE_Z + FH / 2), (W - 0.4, D - 0.8, FH), m_charcoal)
# Travertine architectural feature wall flanking lobby
box("GF_LeftPier", (-W / 2 + 2.2, -D / 2 + 0.2, BASE_Z + FH / 2), (4.4, 0.65, FH), m_stone_light)
box("GF_RightPier", (W / 2 - 2.2, -D / 2 + 0.2, BASE_Z + FH / 2), (4.4, 0.65, FH), m_stone_light)
# Glazed lobby storefront with slender bronze mullions
box("Lobby_Glass", (0, -D / 2 + 0.15, BASE_Z + FH / 2 - 0.1), (11.2, 0.08, FH - 0.25), m_glass)
for mx in (-5.5, -3.3, -1.1, 1.1, 3.3, 5.5):
    box(f"Lobby_Mul_{mx}", (mx, -D / 2 + 0.18, BASE_Z + FH / 2), (0.10, 0.22, FH - 0.1), m_bronze)
# Double glass entrance doors with brass vertical handles
for dx in (-0.32, 0.32):
    cyl(f"Door_Handle_{dx}", (dx, -D / 2 + 0.05, BASE_Z + 1.15), 0.03, 0.95, m_led, 12)
# Sleek cantilevered canopy with warm timber soffit
box("Canopy_Top", (0, -D / 2 - 1.6, BASE_Z + FH - 0.15), (9.8, 3.4, 0.16), m_charcoal)
box("Canopy_Soffit", (0, -D / 2 - 1.55, BASE_Z + FH - 0.25), (9.6, 3.2, 0.06), m_oak)
box("Canopy_LED", (0, -D / 2 - 0.3, BASE_Z + FH - 0.29), (8.6, 0.1, 0.04), m_led)

# Ground-floor planter boxes + sculptural ornamental trees
for sx in (-1, 1):
    px = sx * 7.6
    box(f"GF_Planter_{sx}", (px, -D / 2 - 1.35, BASE_Z + 0.34), (2.4, 1.4, 0.68), m_concrete)
    box(f"GF_Soil_{sx}", (px, -D / 2 - 1.35, BASE_Z + 0.69), (2.2, 1.2, 0.06), m_oak)
    tree(f"GF_Tree_{sx}", px, -D / 2 - 1.35, BASE_Z + 0.70, scale=1.05)

# 3. Upper Floors Massing (Crisp off-white stucco with warm wood horizontal reveals)
UPPER_H = (FLOORS - 1) * FH
box("Upper_Body", (0, 0, BASE_Z + FH + UPPER_H / 2), (W, D, UPPER_H), m_stucco)

for f in range(1, FLOORS):
    fz = BASE_Z + f * FH
    # Sleek charcoal floor slab edge line
    box(f"Slab_Edge_{f}", (0, 0, fz), (W + 0.35, D + 0.35, 0.24), m_charcoal)

    # FRONT FACADE WINDOWS (alternating warm-lit & dark reflective glass!)
    for i, wx in enumerate((-7.2, -3.6, 0.0, 3.6, 7.2)):
        add_window_unit(f"Win_F{f}_{i}", wx, -D / 2, fz + FH * 0.52, 2.55, 2.35, rot_z=math.pi, lit=((f + i) % 3 == 0))

    # BACK FACADE WINDOWS
    for i, wx in enumerate((-7.2, -3.6, 0.0, 3.6, 7.2)):
        add_window_unit(f"Win_B{f}_{i}", wx, D / 2, fz + FH * 0.52, 2.4, 2.1, rot_z=0.0, lit=((f + i) % 4 == 1))

    # SIDE FACADE WINDOWS (East & West)
    for i, wy in enumerate((-3.4, 0.0, 3.4)):
        add_window_unit(f"Win_L{f}_{i}", -W / 2, wy, fz + FH * 0.52, 2.2, 2.1, rot_z=math.pi / 2, lit=((f + i) % 3 == 1))
        add_window_unit(f"Win_R{f}_{i}", W / 2, wy, fz + FH * 0.52, 2.2, 2.1, rot_z=-math.pi / 2, lit=((f + i) % 2 == 0))

    # ASYMMETRIC CANTILEVERED LUXURY BALCONIES
    bx = -3.8 if f % 2 == 1 else 3.8
    bw = 9.2
    bd = 2.35
    box(f"Balc_Slab_{f}", (bx, -D / 2 - bd / 2, fz + 0.14), (bw, bd, 0.22), m_stucco)
    box(f"Balc_Soffit_{f}", (bx, -D / 2 - bd / 2, fz + 0.01), (bw - 0.15, bd - 0.1, 0.06), m_oak)
    box(f"Balc_Edge_{f}", (bx, -D / 2 - bd, fz + 0.14), (bw + 0.06, 0.10, 0.26), m_charcoal)
    box(f"Balc_Glass_{f}", (bx, -D / 2 - bd + 0.04, fz + 0.72), (bw - 0.1, 0.06, 1.0), m_glass)
    box(f"Balc_Rail_{f}", (bx, -D / 2 - bd + 0.04, fz + 1.24), (bw, 0.10, 0.06), m_bronze)
    # Side glass returns
    for rsx in (-1, 1):
        box(f"Balc_SideGlass_{f}_{rsx}", (bx + rsx * (bw / 2 - 0.04), -D / 2 - bd / 2, fz + 0.72), (0.06, bd, 1.0), m_glass)
    # Vertical slatted oak privacy screen on outer corner
    scr_x = bx - bw / 2 + 0.18 if bx < 0 else bx + bw / 2 - 0.18
    for si in range(6):
        box(f"Balc_Slat_{f}_{si}", (scr_x, -D / 2 - 0.35 - si * 0.32, fz + FH / 2), (0.12, 0.08, FH - 0.2), m_oak)
    # Balcony planter + small ornamental shrub
    pl_x = bx + bw / 2 - 1.2 if bx < 0 else bx - bw / 2 + 1.2
    box(f"Balc_Planter_{f}", (pl_x, -D / 2 - bd + 0.45, fz + 0.42), (1.7, 0.55, 0.42), m_concrete)
    tree(f"Balc_Plant_{f}", pl_x, -D / 2 - bd + 0.45, fz + 0.62, scale=0.45)

# 4. Vertical Architectural Oak Louver Feature Tower (right side accent!)
for i in range(9):
    lx = W / 2 - 0.8 - i * 0.36
    box(f"Tower_Louver_{i}", (lx, -D / 2 - 0.22, BASE_Z + FH + UPPER_H / 2), (0.09, 0.42, UPPER_H + 0.6), m_oak)

# 5. Rooftop Sky Terrace + Bioclimatic Slatted Pergola + Lounge Seating
ROOF_Z = BASE_Z + TOTAL_H
box("Roof_Slab", (0, 0, ROOF_Z + 0.18), (W + 0.8, D + 0.8, 0.36), m_charcoal)
box("Roof_CrownLED", (0, -D / 2 - 0.41, ROOF_Z + 0.30), (W + 0.7, 0.06, 0.06), m_led)
# Glass parapet around rooftop terrace
box("Roof_GlassF", (0, -D / 2 - 0.22, ROOF_Z + 0.88), (W + 0.2, 0.06, 1.0), m_glass)
box("Roof_CapF", (0, -D / 2 - 0.22, ROOF_Z + 1.40), (W + 0.3, 0.12, 0.06), m_bronze)

# Slender dark-steel bioclimatic pergola
for px in (-6.0, 0.0, 6.0):
    for py in (-3.2, 2.2):
        box(f"Perg_Post_{px}_{py}", (px, py, ROOF_Z + 1.75), (0.20, 0.20, 2.8), m_charcoal)
for py in (-3.2, 2.2):
    box(f"Perg_Beam_{py}", (0, py, ROOF_Z + 3.22), (12.6, 0.24, 0.26), m_charcoal)
for i in range(15):
    lx = -5.6 + i * 0.8
    box(f"Perg_Slat_{i}", (lx, -0.5, ROOF_Z + 3.22), (0.08, 5.4, 0.14), m_oak)

# Rooftop outdoor lounge sofa & table + planters
box("Roof_Sofa", (-2.4, -0.5, ROOF_Z + 0.65), (4.2, 1.15, 0.58), m_linen)
box("Roof_Table", (-2.4, -2.0, ROOF_Z + 0.52), (1.8, 0.9, 0.38), m_oak)
for rx in (-8.2, 8.2):
    box(f"Roof_Planter_{rx}", (rx, -D / 2 + 1.1, ROOF_Z + 0.68), (2.2, 1.4, 0.64), m_concrete)
    tree(f"Roof_Tree_{rx}", rx, -D / 2 + 1.1, ROOF_Z + 0.98, scale=0.88)

# 6. Attached Covered Resident Garage Wing (East Side — 2 Parking Bays!)
GX = W / 2 + 4.8
box("Gar_Slab", (GX, 0.0, 0.14), (9.4, D - 0.6, 0.28), m_concrete)
box("Gar_BackWall", (GX, D / 2 - 0.5, BASE_Z + 1.6), (9.4, 0.32, 3.2), m_stucco)
box("Gar_RightWall", (GX + 4.55, 0.0, BASE_Z + 1.6), (0.32, D - 0.6, 3.2), m_stucco)
box("Gar_Roof", (GX, 0.0, BASE_Z + 3.25), (9.8, D - 0.2, 0.26), m_charcoal)
box("Gar_Fascia", (GX, -D / 2 + 0.12, BASE_Z + 3.25), (9.8, 0.18, 0.34), m_oak)
box("Gar_LED", (GX, -D / 2 + 0.22, BASE_Z + 3.06), (8.6, 0.12, 0.06), m_led)
for lx in (GX - 3.8, GX, GX + 3.8):
    box(f"Gar_Stripe_{lx}", (lx, -0.8, 0.30), (0.14, 6.2, 0.03), m_bronze)
for sx_c in (GX - 1.9, GX + 1.9):
    box(f"Gar_CarBody_{sx_c}", (sx_c, 0.0, 0.78), (1.85, 4.3, 0.72), m_glass_dark)
    box(f"Gar_CarCab_{sx_c}", (sx_c, -0.2, 1.38), (1.6, 2.2, 0.56), m_glass)

# Export Draco-compressed GLB
out_dir = os.path.join(os.getcwd(), "public", "models")
os.makedirs(out_dir, exist_ok=True)
out_path = os.path.join(out_dir, "apartment-demo.glb")

bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)
print(f"EXPORTED: {out_path}")
