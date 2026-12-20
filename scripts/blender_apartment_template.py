"""
Blender procedural generator for an Udyogpur luxury 3-storey apartment building.
Run headless:
    blender --background --python scripts/blender_apartment_template.py

Exports a Draco-compressed, game-ready GLB to:
    public/models/apartment-demo.glb
"""
import os
import bpy

# Reset scene
bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.75, metallic=0.0, alpha=1.0, emission=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if alpha < 1.0 and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = 2.0
    return mat


def add_box(name, loc, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj.data.materials.append(mat)
    return obj


# Materials (warm sandstone + teal glass + walnut wood + charcoal steel)
m_wall = make_mat("Wall_Cream", (0.94, 0.91, 0.86), roughness=0.82)
m_teal = make_mat("Accent_Teal", (0.06, 0.46, 0.43), roughness=0.45, metallic=0.1)
m_walnut = make_mat("Wood_Walnut", (0.29, 0.18, 0.11), roughness=0.6)
m_stone = make_mat("Stone_Light", (0.82, 0.80, 0.78), roughness=0.5)
m_roof = make_mat("Roof_Slate", (0.12, 0.16, 0.23), roughness=0.85)
m_glass = make_mat("Glass_Aqua", (0.55, 0.82, 0.92), roughness=0.08, metallic=0.2, alpha=0.42)
m_shrub = make_mat("Foliage_Green", (0.08, 0.5, 0.24), roughness=0.9)
m_gold = make_mat("Brass_Gold", (0.85, 0.55, 0.12), roughness=0.28, metallic=0.75)
m_warm = make_mat("LED_Warm", (1.0, 0.92, 0.72), roughness=0.2, emission=(1.0, 0.88, 0.62))

W, D, FH, FLOORS = 20.0, 14.0, 3.8, 3
TOTAL_H = FH * FLOORS

# Note: Blender uses Z-up; glTF exporter converts to Three.js Y-up automatically.
# 1. Foundation slab
add_box("Floor_Slab", (0, 0, 0.1), (W + 0.6, D + 0.6, 0.2), m_stone)

# 2. Ground-floor walls (open doorway on -Y front side in Blender -> +Z in Three.js)
T = 0.35
DOOR_W = 4.2
add_box("Wall_Back", (0, D / 2 - T / 2, FH / 2), (W, T, FH), m_wall)
add_box("Wall_Left", (-W / 2 + T / 2, 0, FH / 2), (T, D, FH), m_wall)
add_box("Wall_Right", (W / 2 - T / 2, 0, FH / 2), (T, D, FH), m_wall)
side_w = (W - DOOR_W) / 2
for sx in (-1, 1):
    wx = sx * (DOOR_W / 2 + side_w / 2)
    add_box(f"Wall_Front_{sx}", (wx, -D / 2 + T / 2, 0.55), (side_w, T, 1.1), m_wall)
    add_box(f"Wall_FrontTop_{sx}", (wx, -D / 2 + T / 2, FH - 0.5), (side_w, T, 1.0), m_wall)
    add_box(f"Glass_Front_{sx}", (wx, -D / 2 + T / 2, 2.05), (side_w - 0.4, 0.1, FH - 2.1), m_glass)
add_box("Door_Header", (0, -D / 2 + T / 2, FH - 0.4), (DOOR_W, T, 0.8), m_wall)
add_box("Lobby_Canopy", (0, -D / 2 - 1.2, 3.35), (DOOR_W + 3.0, 2.4, 0.24), m_teal)

# 3. Upper floors massing + floor divider bands + recessed glass balconies
add_box("Upper_Floors", (0, 0, FH + ((FLOORS - 1) * FH) / 2), (W, D, (FLOORS - 1) * FH), m_wall)
for f in range(1, FLOORS):
    fz = f * FH
    add_box(f"Band_F{f}", (0, 0, fz), (W + 0.4, D + 0.4, 0.28), m_teal)
    for bx in (-5.6, 5.6):
        add_box(f"Balcony_Slab_{f}_{bx}", (bx, -D / 2 - 1.0, fz + 0.12), (5.8, 2.0, 0.22), m_stone)
        add_box(f"Balcony_Rail_{f}_{bx}", (bx, -D / 2 - 1.95, fz + 0.68), (5.8, 0.08, 1.0), m_glass)
        add_box(f"Balcony_Cap_{f}_{bx}", (bx, -D / 2 - 1.95, fz + 1.18), (5.9, 0.14, 0.08), m_roof)
        add_box(f"Balcony_Planter_{f}_{bx}", (bx - 1.9, -D / 2 - 1.6, fz + 0.36), (1.3, 0.45, 0.32), m_walnut)
        add_box(f"Balcony_Shrub_{f}_{bx}", (bx - 1.9, -D / 2 - 1.6, fz + 0.66), (1.1, 0.36, 0.34), m_shrub)

# 4. Vertical walnut architectural fins & entrance planters
for sx in (-1, 1):
    add_box(f"Fin_{sx}", (sx * (W / 2 - 0.35), -D / 2 - 0.2, TOTAL_H / 2), (0.48, 0.36, TOTAL_H), m_walnut)
    add_box(f"Planter_{sx}", (sx * (DOOR_W / 2 + 2.4), -D / 2 - 1.1, 0.35), (2.6, 1.0, 0.65), m_stone)
    add_box(f"Shrub_{sx}", (sx * (DOOR_W / 2 + 2.4), -D / 2 - 1.1, 0.88), (2.2, 0.72, 0.5), m_shrub)
    add_box(f"Sconce_{sx}", (sx * (DOOR_W / 2 + 0.85), -D / 2 - 0.25, 2.35), (0.2, 0.14, 0.42), m_warm)

# 5. Roof slab + glowing crown band + wooden pergola
add_box("Roof_Slab", (0, 0, TOTAL_H + 0.2), (W + 0.5, D + 0.5, 0.38), m_roof)
add_box("Crown_LED", (0, -D / 2 - 0.16, TOTAL_H + 0.52), (W + 0.5, 0.14, 0.14), m_warm)
for px in (-5.0, -1.6, 1.6, 5.0):
    add_box(f"Pergola_Post_{px}", (px, 0.5, TOTAL_H + 1.3), (0.26, 0.26, 2.0), m_walnut)
for by in (-1.2, 0.5, 2.2):
    add_box(f"Pergola_Beam_{by}", (0, by, TOTAL_H + 2.3), (11.2, 0.24, 0.22), m_walnut)

# 6. Ground-floor furnished suite (king bed, sofa, rug, TV console, dining table)
add_box("Area_Rug", (0, 0.5, 0.22), (6.4, 4.6, 0.04), m_wall)
add_box("King_Bed_Frame", (5.5, 3.8, 0.42), (3.2, 2.4, 0.44), m_walnut)
add_box("King_Bed_Mattress", (5.5, 3.8, 0.74), (2.95, 2.2, 0.26), m_wall)
add_box("King_Bed_Throw", (5.5, 3.1, 0.88), (2.95, 0.8, 0.08), m_teal)
add_box("Sofa_Base", (0, 2.5, 0.5), (3.8, 1.15, 0.6), m_roof)
add_box("Coffee_Table", (0, 0.6, 0.4), (1.9, 0.95, 0.4), m_walnut)
add_box("TV_Console", (0, -1.6, 0.46), (2.8, 0.55, 0.52), m_walnut)
add_box("TV_Screen", (0, -1.6, 1.3), (2.2, 0.08, 1.15), m_roof)
add_box("Gold_Art", (5.5, 6.5, 2.2), (2.4, 0.08, 1.0), m_gold)
add_box("Closet_Body", (-6.2, 4.2, 1.38), (3.2, 1.4, 2.4), m_roof)
add_box("Closet_Trim", (-6.2, 3.45, 1.38), (1.4, 0.08, 2.1), m_teal)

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
