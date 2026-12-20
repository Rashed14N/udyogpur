"""
Blender 5.3 architectural exploded cutaway generator:
Shows EVERY FLOOR & ROOM of the Udyogpur Modern Residence stacked with generous
vertical air gaps and open front/top cutaways so every room & furniture item is
clearly visible when orbiting in glTF Viewer or Blender!

Floors:
- GF (z=0.0):  Grand Lobby, Reception, Lounge, Elevator Core, Stairs
- F1 (z=6.2):  Two mirrored 1BR Suites (Living, Bed, Closet, Kitchen, Bath, Balcony)
- F2 (z=12.4): Grand 2BR Family Residence (Master + 2nd Bed, Living/Dining, Kitchen Island, 2 Baths)
- F3 (z=18.6): Penthouse Sky Suite + Bioclimatic Pergola Terrace

Exports Draco-compressed GLB to:
    public/models/apartment-floors.glb
"""
import os
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.65, metallic=0.0, alpha=1.0, emission=None, strength=2.5):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if alpha < 1.0 and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = strength
    return mat


# Rich Warm Dark-Luxury Interior Palette (no mostly-white walls!)
m_wall = make_mat("Wall_TaupeSlate", (0.28, 0.26, 0.25, 1.0), roughness=0.78)
m_part = make_mat("Wall_WarmGreige", (0.36, 0.32, 0.28, 1.0), roughness=0.82)
m_floor = make_mat("Floor_EspressoOak", (0.26, 0.16, 0.09, 1.0), roughness=0.56)
m_tile = make_mat("Floor_WarmStone", (0.34, 0.32, 0.30, 1.0), roughness=0.38)
m_bath = make_mat("Floor_BathTeal", (0.16, 0.28, 0.30, 1.0), roughness=0.25)
m_charcoal = make_mat("Charcoal", (0.04, 0.045, 0.055, 1.0), roughness=0.36, metallic=0.45)
m_walnut = make_mat("Walnut", (0.32, 0.16, 0.07, 1.0), roughness=0.52)
m_teal = make_mat("Accent_Teal", (0.06, 0.42, 0.40, 1.0), roughness=0.48)
m_slate = make_mat("Sofa_Slate", (0.14, 0.20, 0.28, 1.0), roughness=0.82)
m_linen = make_mat("Fabric_WarmSand", (0.58, 0.50, 0.42, 1.0), roughness=0.9)
m_rug = make_mat("Rug_Terracotta", (0.48, 0.25, 0.16, 1.0), roughness=0.94)
m_gold = make_mat("Champagne_Brass", (0.76, 0.52, 0.16, 1.0), roughness=0.26, metallic=0.8)
m_glass = make_mat("Glass", (0.22, 0.44, 0.54, 1.0), roughness=0.06, alpha=0.36)
m_steel = make_mat("Steel", (0.55, 0.58, 0.62, 1.0), roughness=0.24, metallic=0.85)
m_leaf = make_mat("Foliage", (0.08, 0.26, 0.09, 1.0), roughness=0.82)
m_led = make_mat("LED_Warm", (1.0, 0.86, 0.56, 1.0), emission=(1.0, 0.82, 0.48, 1.0), strength=3.2)


def box(name, loc, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.data.materials.append(mat)
    return o


def plant(name, x, y, z, s=0.8):
    box(f"{name}_pot", (x, y, z + 0.22 * s), (0.45 * s, 0.45 * s, 0.44 * s), m_tile)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.34 * s, location=(x, y, z + 0.72 * s))
    o = bpy.context.active_object
    o.name = f"{name}_leaf"
    o.data.materials.append(m_leaf)


def bed(name, x, y, z, accent=m_teal, w=2.2, d=2.4):
    box(f"{name}_frame", (x, y, z + 0.22), (w, d, 0.34), m_walnut)
    box(f"{name}_matt", (x, y, z + 0.48), (w - 0.18, d - 0.18, 0.22), m_linen)
    box(f"{name}_throw", (x, y - d * 0.18, z + 0.60), (w - 0.16, d * 0.38, 0.06), accent)
    box(f"{name}_head", (x, y + d / 2 - 0.08, z + 0.68), (w, 0.16, 1.1), m_walnut)
    for px in (-w * 0.24, w * 0.24):
        box(f"{name}_pil_{px}", (x + px, y + d * 0.32, z + 0.64), (w * 0.36, 0.48, 0.14), m_wall)


def sofa_set(name, x, y, z):
    box(f"{name}_rug", (x, y, z + 0.03), (4.2, 3.2, 0.04), m_rug)
    box(f"{name}_base", (x, y + 0.8, z + 0.32), (3.0, 1.0, 0.52), m_slate)
    box(f"{name}_arm", (x - 1.2, y - 0.1, z + 0.32), (0.95, 1.6, 0.52), m_slate)
    box(f"{name}_table", (x + 0.2, y - 0.15, z + 0.22), (1.35, 0.75, 0.34), m_walnut)
    box(f"{name}_tv_con", (x + 0.2, y - 1.35, z + 0.26), (2.2, 0.45, 0.42), m_walnut)
    box(f"{name}_tv", (x + 0.2, y - 1.35, z + 0.92), (1.7, 0.08, 0.88), m_charcoal)


def kitchen(name, x, y, z, w=3.2):
    box(f"{name}_cnt", (x, y, z + 0.46), (w, 0.78, 0.88), m_tile)
    box(f"{name}_top", (x, y, z + 0.92), (w + 0.04, 0.84, 0.06), m_charcoal)
    box(f"{name}_cab", (x, y + 0.12, z + 2.05), (w * 0.72, 0.42, 0.65), m_walnut)
    box(f"{name}_fridge", (x + w / 2 + 0.48, y, z + 0.98), (0.85, 0.82, 1.92), m_steel)


def bathroom(name, x, y, z):
    box(f"{name}_tile", (x, y, z + 0.03), (2.8, 3.0, 0.04), m_bath)
    box(f"{name}_shwr", (x + 0.2, y + 0.4, z + 1.05), (0.06, 1.8, 2.0), m_glass)
    box(f"{name}_van", (x - 0.85, y + 1.1, z + 0.44), (1.0, 0.6, 0.84), m_tile)
    box(f"{name}_mir", (x - 0.85, y + 1.42, z + 1.38), (0.9, 0.06, 0.85), m_glass)
    box(f"{name}_wc", (x + 0.85, y + 1.0, z + 0.28), (0.55, 0.75, 0.52), m_linen)


def smooth_stair_flight(name, x, y0, z0, z1, width=1.8, run=5.4, steps=18):
    """Smooth architectural floating staircase with beveled walnut treads, sloped steel stringer, glass balustrade, and brass handrail."""
    import math
    rise = z1 - z0
    dy = run / steps
    dz = rise / steps
    slope_len = math.hypot(run, rise)
    pitch = math.atan2(rise, run)

    # Smooth continuous angled steel spine stringer
    s = box(f"{name}_stringer", (x, y0 + run / 2, z0 + rise / 2 - 0.12), (0.32, slope_len, 0.24), m_charcoal)
    s.rotation_euler = (pitch, 0, 0)

    # Evenly spaced floating walnut treads + subtle warm LED strip underneath
    for i in range(steps):
        ty = y0 + (i + 0.5) * dy
        tz = z0 + (i + 1) * dz
        t = box(f"{name}_tread_{i}", (x, ty, tz), (width, dy * 1.12, 0.08), m_walnut)
        bpy.ops.object.modifier_add(type="BEVEL")
        t.modifiers["Bevel"].width = 0.015
        t.modifiers["Bevel"].segments = 2
        if i % 3 == 0:
            box(f"{name}_led_{i}", (x, ty + dy * 0.45, tz - 0.05), (width - 0.2, 0.04, 0.03), m_led)

    # Smooth sloped glass balustrades & champagne brass handrails on both sides
    for sx in (-1, 1):
        gx = x + sx * (width / 2 - 0.04)
        g = box(f"{name}_glass_{sx}", (gx, y0 + run / 2, z0 + rise / 2 + 0.52), (0.04, slope_len, 0.92), m_glass)
        g.rotation_euler = (pitch, 0, 0)
        r = box(f"{name}_rail_{sx}", (gx, y0 + run / 2, z0 + rise / 2 + 1.00), (0.08, slope_len + 0.1, 0.07), m_gold)
        r.rotation_euler = (pitch, 0, 0)


def floor_shell(name, z, w=20.0, d=13.0, h=2.55):
    """Open-top, open-front cutaway slab so every interior room is fully visible."""
    box(f"{name}_slab", (0, 0, z), (w, d, 0.22), m_floor)
    box(f"{name}_edge", (0, -d / 2, z), (w + 0.16, 0.16, 0.26), m_charcoal)
    # Back + Left + Right exterior walls (cut down to 2.55 m for clear cutaway sightline)
    box(f"{name}_back", (0, d / 2 - 0.14, z + h / 2), (w, 0.28, h), m_wall)
    box(f"{name}_left", (-w / 2 + 0.14, 0, z + h / 2), (0.28, d, h), m_wall)
    box(f"{name}_right", (w / 2 - 0.14, 0, z + h / 2), (0.28, d, h), m_wall)
    # Elevator & Stair Core (back-center)
    box(f"{name}_core", (0, d / 2 - 1.6, z + h / 2), (3.2, 2.8, h), m_charcoal)
    box(f"{name}_liftdoor", (0, d / 2 - 3.02, z + 1.15), (1.3, 0.08, 2.15), m_steel)


# ============================================================
# GROUND FLOOR (z = 0.0): GRAND LOBBY & RECEPTION
# ============================================================
z0 = 0.0
floor_shell("GF", z0)
box("GF_floor_tile", (0, 0, z0 + 0.12), (19.4, 12.4, 0.04), m_tile)
box("GF_desk", (0, 0.5, z0 + 0.58), (4.6, 1.0, 1.02), m_walnut)
box("GF_desk_top", (0, 0.5, z0 + 1.12), (4.8, 1.1, 0.08), m_gold)
sofa_set("GF_lounge_L", -5.8, -1.6, z0 + 0.12)
sofa_set("GF_lounge_R", 5.8, -1.6, z0 + 0.12)
plant("GF_p1", -8.6, 4.8, z0 + 0.12, 1.2)
plant("GF_p2", 8.6, 4.8, z0 + 0.12, 1.2)
plant("GF_p3", -8.6, -5.0, z0 + 0.12, 1.0)
plant("GF_p4", 8.6, -5.0, z0 + 0.12, 1.0)


# ============================================================
# FLOOR 1 (z = 6.2): TWO MIRRORED 1BR LUXURY SUITES (APT 1A & 1B)
# ============================================================
z1 = 6.2
floor_shell("F1", z1)
# Center dividing wall separating Apt 1A (left) & Apt 1B (right)
box("F1_div_center", (0, -1.2, z1 + 1.2), (0.22, 9.6, 2.2), m_part)

# --- Apt 1A (West Suite) ---
bed("F1A_bed", -7.2, 3.8, z1 + 0.12, m_teal)
box("F1A_closet", (-3.8, 5.2, z1 + 1.1), (2.4, 0.85, 2.0), m_charcoal)
box("F1A_slat", (-5.2, 3.2, z1 + 1.15), (0.14, 2.6, 2.1), m_walnut)
sofa_set("F1A_liv", -6.2, -1.8, z1 + 0.12)
kitchen("F1A_kit", -2.2, 1.4, z1 + 0.12, 2.6)
bathroom("F1A_bath", -8.2, -0.5, z1 + 0.12)
# Front glass balcony
box("F1A_balc", (-5.4, -7.4, z1), (7.8, 2.0, 0.2), m_tile)
box("F1A_balc_g", (-5.4, -8.35, z1 + 0.58), (7.8, 0.06, 0.96), m_glass)
plant("F1A_bp", -8.5, -7.4, z1 + 0.12, 0.7)

# --- Apt 1B (East Suite) ---
bed("F1B_bed", 7.2, 3.8, z1 + 0.12, m_gold)
box("F1B_closet", (3.8, 5.2, z1 + 1.1), (2.4, 0.85, 2.0), m_charcoal)
box("F1B_slat", (5.2, 3.2, z1 + 1.15), (0.14, 2.6, 2.1), m_walnut)
sofa_set("F1B_liv", 6.2, -1.8, z1 + 0.12)
kitchen("F1B_kit", 2.2, 1.4, z1 + 0.12, 2.6)
bathroom("F1B_bath", 8.2, -0.5, z1 + 0.12)
box("F1B_balc", (5.4, -7.4, z1), (7.8, 2.0, 0.2), m_tile)
box("F1B_balc_g", (5.4, -8.35, z1 + 0.58), (7.8, 0.06, 0.96), m_glass)
plant("F1B_bp", 8.5, -7.4, z1 + 0.12, 0.7)


# ============================================================
# FLOOR 2 (z = 12.4): GRAND 2BR FAMILY RESIDENCE
# ============================================================
z2 = 12.4
floor_shell("F2", z2)
# Master Bedroom (east)
bed("F2_master", 7.0, 3.8, z2 + 0.12, m_teal, 2.6, 2.5)
box("F2_m_closet", (3.6, 5.1, z2 + 1.1), (2.4, 0.9, 2.0), m_charcoal)
bathroom("F2_mbath", 8.0, -0.6, z2 + 0.12)
# Second Bedroom (west)
bed("F2_bed2", -7.2, 3.8, z2 + 0.12, m_slate, 2.1, 2.3)
box("F2_b2_closet", (-3.8, 5.1, z2 + 1.1), (2.2, 0.85, 2.0), m_charcoal)
bathroom("F2_bath2", -8.0, -0.6, z2 + 0.12)
# Open-plan Living + 6-seat Dining + Kitchen Island (center)
sofa_set("F2_living", 0.0, -2.4, z2 + 0.12)
box("F2_dining", (0.0, 1.4, z2 + 0.48), (3.0, 1.4, 0.76), m_walnut)
kitchen("F2_kit", -4.2, -3.4, z2 + 0.12, 3.4)
# Full-width front terrace
box("F2_balc", (0, -7.5, z2), (18.4, 2.2, 0.2), m_tile)
box("F2_balc_g", (0, -8.55, z2 + 0.58), (18.4, 0.06, 0.96), m_glass)
plant("F2_bp1", -8.0, -7.5, z2 + 0.12, 0.8)
plant("F2_bp2", 8.0, -7.5, z2 + 0.12, 0.8)


# ============================================================
# FLOOR 3 (z = 18.6): PENTHOUSE SKY SUITE & BIOCLIMATIC PERGOLA
# ============================================================
z3 = 18.6
floor_shell("F3", z3, h=1.8)
bed("F3_pent_bed", 6.2, 3.4, z3 + 0.12, m_gold, 2.8, 2.6)
sofa_set("F3_pent_liv", -3.8, 1.2, z3 + 0.12)
kitchen("F3_pent_bar", 2.0, -1.8, z3 + 0.12, 3.2)
bathroom("F3_pent_bath", -7.8, 3.8, z3 + 0.12)
# Sky Terrace Pergola
for px in (-6.0, 0.0, 6.0):
    for py in (-5.2, -1.2):
        box(f"F3_post_{px}_{py}", (px, py, z3 + 1.45), (0.18, 0.18, 2.7), m_charcoal)
for i in range(13):
    lx = -5.4 + i * 0.9
    box(f"F3_slat_{i}", (lx, -3.2, z3 + 2.82), (0.08, 4.2, 0.14), m_walnut)
box("F3_led", (0, -5.2, z3 + 2.74), (12.0, 0.08, 0.06), m_led)
plant("F3_p1", -8.6, -4.8, z3 + 0.12, 1.1)
plant("F3_p2", 8.6, -4.8, z3 + 0.12, 1.1)

# Smooth floating architectural staircases INSIDE the building (central atrium stairwell, right in front of lift core!)
smooth_stair_flight("Stair_GF_F1", 0.0, -3.6, z0 + 0.12, z1 + 0.12, width=1.8, run=5.4, steps=18)
smooth_stair_flight("Stair_F1_F2", 0.0, -3.6, z1 + 0.12, z2 + 0.12, width=1.8, run=5.4, steps=18)
smooth_stair_flight("Stair_F2_F3", 0.0, -3.6, z2 + 0.12, z3 + 0.12, width=1.8, run=5.4, steps=18)

# ============================================================
# RESIDENT GARAGE WING (East side of Ground Floor, 2 Parking Bays!)
# ============================================================
gx = 15.2
box("Gar_Slab", (gx, 0.0, z0), (9.6, 12.2, 0.24), m_charcoal)
box("Gar_Back", (gx, 6.0, z0 + 1.5), (9.6, 0.28, 3.0), m_wall)
box("Gar_SideR", (gx + 4.7, 0.0, z0 + 1.5), (0.28, 12.2, 3.0), m_wall)
# Open canopy roof with glowing warm LED strip & steel columns
box("Gar_Roof", (gx, 0.0, z0 + 3.05), (9.8, 12.4, 0.22), m_charcoal)
for py in (-5.6, 0.0, 5.6):
    box(f"Gar_Col_{py}", (gx + 4.5, py, z0 + 1.52), (0.24, 0.24, 3.0), m_gold)
box("Gar_LED_1", (gx - 2.0, 0.0, z0 + 2.90), (0.26, 8.6, 0.06), m_led)
box("Gar_LED_2", (gx + 2.0, 0.0, z0 + 2.90), (0.26, 8.6, 0.06), m_led)
# Yellow painted parking bay lines (2 bays)
for lx in (gx - 4.0, gx, gx + 4.0):
    box(f"Gar_Line_{lx}", (lx, -0.4, z0 + 0.14), (0.14, 6.4, 0.03), m_gold)
# Two parked sleek car silhouettes inside the bays!
for ci, cx_car in enumerate((gx - 2.0, gx + 2.0)):
    c_mat = m_teal if ci == 0 else m_rug
    box(f"Gar_CarBody_{ci}", (cx_car, 0.2, z0 + 0.62), (1.85, 4.4, 0.72), c_mat)
    box(f"Gar_CarCab_{ci}", (cx_car, 0.0, z0 + 1.22), (1.62, 2.3, 0.56), m_glass)
    box(f"Gar_CarRoof_{ci}", (cx_car, 0.0, z0 + 1.52), (1.58, 2.0, 0.06), c_mat)
    for wx in (-0.92, 0.92):
        for wy in (-1.35, 1.35):
            box(f"Gar_Wheel_{ci}_{wx}_{wy}", (cx_car + wx, wy, z0 + 0.34), (0.22, 0.64, 0.64), m_charcoal)

# Export Draco-compressed GLB
out_dir = os.path.join(os.getcwd(), "public", "models")
os.makedirs(out_dir, exist_ok=True)
out_path = os.path.join(out_dir, "apartment-floors.glb")

bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)
print(f"EXPORTED: {out_path}")
