"""Generate 27 sculpted claymation seasonal timber GLBs (9 species x 3 seasons).

Outputs: public/art/lanternwood/seasonal/{species}-{spring|fall|winter}.glb
Each GLB contains:
  - trunk (translated by -1.05 on Y to match terrain.tsx trunk anchor)
  - crown (translated by -2.95 on Y to match terrain.tsx crown anchor)

Run:
  "C:/Users/futur/AppData/Local/Programs/Blender-5.2.1/blender.exe" --background --python C:/Users/futur/Desktop/emberhall/art/blender/build_seasonal_timber.py
"""

import math
import os
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/art/lanternwood/seasonal"
OUT.mkdir(parents=True, exist_ok=True)

SPECIES = ["oak", "pine", "willow", "birch", "ash", "redwood", "yew", "ghostwood", "ironwood"]
SEASONS = ["spring", "fall", "winter"]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def xyz(x, y, z):
    # Game (x, y-up, z) -> Blender (x, -z, y)
    return Vector((x, -z, y))


def make_vcol_mesh(name, objects, offset_y=0.0):
    """Join objects, bake their material Base Color into vertex Color attribute, and apply Y offset."""
    if not objects:
        # Empty placeholder triangle buried at origin if needed
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(0, 0, 0), (0.001, 0, 0), (0, 0.001, 0)], [], [(0, 1, 2)])
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(ob)
        return ob

    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name

    # Bake per-material color into vertex color attribute "Color"
    mesh = joined.data
    if "Color" not in mesh.color_attributes:
        mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    col_attr = mesh.color_attributes["Color"]

    mat_colors = []
    for m in mesh.materials:
        if m and m.use_nodes:
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            c = bsdf.inputs["Base Color"].default_value if bsdf else (0.5, 0.5, 0.5, 1.0)
            mat_colors.append((c[0], c[1], c[2], 1.0))
        else:
            mat_colors.append((0.5, 0.5, 0.5, 1.0))

    for poly in mesh.polygons:
        c = mat_colors[poly.material_index] if poly.material_index < len(mat_colors) else (0.5, 0.5, 0.5, 1.0)
        poly.use_smooth = False
        for li in poly.loop_indices:
            col_attr.data[li].color = c

    # Apply Y-up anchor offset in Blender Z
    for v in mesh.vertices:
        v.co.z += offset_y
    mesh.update()
    return joined


def mat(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.95
    return m


def add_cylinder(loc, r_bot, r_top, height, segs, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=height,
        location=xyz(loc[0], loc[1] + height * 0.5, loc[2]),
    )
    ob = bpy.context.active_object
    ob.rotation_euler = rot
    ob.data.materials.append(material)
    return ob


def add_pad(loc, rx, ry, rz, material, segs=7, rot_z=0.0):
    """Sculpted flat-faceted clay foliage pad (zero puffy cloud look)."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=xyz(loc[0], loc[1], loc[2]))
    ob = bpy.context.active_object
    ob.scale = (rx, rz, ry)
    ob.rotation_euler = (0.0, 0.0, rot_z)
    ob.data.materials.append(material)
    return ob


def add_tier_cone(loc, r_bot, r_top, height, segs, material, rot_z=0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=height,
        location=xyz(loc[0], loc[1] + height * 0.5, loc[2]),
    )
    ob = bpy.context.active_object
    ob.rotation_euler = (0.0, 0.0, rot_z)
    ob.data.materials.append(material)
    return ob


def add_branch(p0, p1, r0, r1, material):
    v0 = xyz(*p0)
    v1 = xyz(*p1)
    diff = v1 - v0
    length = diff.length
    if length < 0.01:
        return None
    mid = (v0 + v1) * 0.5
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=r0, radius2=r1, depth=length, location=mid)
    ob = bpy.context.active_object
    ob.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    ob.data.materials.append(material)
    return ob


def build_species_season(species, season):
    reset()
    trunks = []
    crowns = []

    snow = mat("Snow", (0.88, 0.92, 0.96))
    frost = mat("Frost", (0.76, 0.84, 0.90))

    if species == "oak":
        bark = mat("OakBark", (0.28, 0.19, 0.12))
        leaf_col = {"spring": (0.28, 0.44, 0.18), "fall": (0.72, 0.36, 0.14), "winter": (0.30, 0.22, 0.15)}[season]
        leaf2_col = {"spring": (0.36, 0.52, 0.21), "fall": (0.82, 0.50, 0.18), "winter": (0.88, 0.92, 0.96)}[season]
        leaf = mat("OakLeaf", leaf_col)
        leaf2 = mat("OakLeaf2", leaf2_col)
        # Sturdy gnarled trunk + buttress roots
        trunks.append(add_cylinder((0, 0, 0), 0.32, 0.20, 2.2, 7, bark))
        for a in range(4):
            ang = a * math.pi * 0.5 + 0.3
            trunks.append(add_branch((0, 0.45, 0), (math.cos(ang) * 0.52, 0.0, math.sin(ang) * 0.52), 0.16, 0.08, bark))
        # Spreading boughs
        boughs = [(0.95, 2.75, 0.4), (-0.9, 2.85, 0.5), (0.3, 2.95, -0.95), (-0.4, 3.35, -0.2), (0.2, 3.55, 0.2)]
        for bx, by, bz in boughs:
            trunks.append(add_branch((0, 1.9, 0), (bx, by, bz), 0.14, 0.07, bark))
        if season == "winter":
            # Bare gnarled oak branches with crisp snow caps
            for bx, by, bz in boughs:
                crowns.append(add_branch((bx, by, bz), (bx * 1.35, by + 0.45, bz * 1.35), 0.06, 0.025, bark))
                crowns.append(add_pad((bx * 1.05, by + 0.22, bz * 1.05), 0.45, 0.16, 0.45, snow))
        else:
            # Wide flat-layered sculptural leaf pads
            crowns.append(add_pad((0.0, 3.65, 0.0), 1.35, 0.48, 1.35, leaf2, rot_z=0.3))
            crowns.append(add_pad((0.95, 2.95, 0.4), 0.95, 0.38, 0.95, leaf, rot_z=0.8))
            crowns.append(add_pad((-0.9, 3.05, 0.5), 0.98, 0.40, 0.95, leaf, rot_z=1.5))
            crowns.append(add_pad((0.3, 3.15, -0.95), 0.92, 0.38, 0.92, leaf2, rot_z=2.1))
            crowns.append(add_pad((0.0, 4.15, 0.0), 0.85, 0.34, 0.85, leaf2, rot_z=0.6))

    elif species == "pine":
        bark = mat("PineBark", (0.30, 0.19, 0.13))
        needle_col = {"spring": (0.16, 0.36, 0.20), "fall": (0.14, 0.30, 0.18), "winter": (0.15, 0.28, 0.22)}[season]
        needle = mat("PineNeedle", needle_col)
        trunks.append(add_cylinder((0, 0, 0), 0.22, 0.10, 2.4, 6, bark))
        # 4 crisp pagoda-like faceted spruce tiers
        tiers = [(1.5, 1.35, 0.28, 1.15), (2.3, 1.12, 0.22, 1.05), (3.05, 0.86, 0.16, 0.95), (3.7, 0.58, 0.03, 0.85)]
        for i, (y0, rb, rt, h) in enumerate(tiers):
            crowns.append(add_tier_cone((0, y0, 0), rb, rt, h, 7, needle, rot_z=i * 0.45))
            if season == "winter":
                crowns.append(add_tier_cone((0, y0 + 0.16, 0), rb * 0.94, rt * 0.9, h * 0.82, 7, snow, rot_z=i * 0.45))

    elif species == "willow":
        bark = mat("WillowBark", (0.26, 0.22, 0.17))
        frond_col = {"spring": (0.42, 0.56, 0.30), "fall": (0.76, 0.60, 0.24), "winter": (0.78, 0.85, 0.90)}[season]
        frond = mat("WillowFrond", frond_col)
        trunks.append(add_branch((0, 0, 0), (0.28, 2.1, 0.1), 0.26, 0.16, bark))
        for a in range(6):
            ang = a * math.tau / 6
            px, pz = 0.28 + math.cos(ang) * 1.15, 0.1 + math.sin(ang) * 1.15
            trunks.append(add_branch((0.28, 2.0, 0.1), (px, 2.9, pz), 0.10, 0.05, bark))
            if season == "winter":
                crowns.append(add_branch((px, 2.9, pz), (px * 1.15, 1.6, pz * 1.15), 0.04, 0.015, frost))
            else:
                # Hanging ribbon-like sculpted clay fronds
                crowns.append(add_cylinder((px, 1.35, pz), 0.12, 0.28, 1.65, 5, frond))
        if season != "winter":
            crowns.append(add_pad((0.28, 3.25, 0.1), 1.35, 0.42, 1.35, frond))
        else:
            crowns.append(add_pad((0.28, 3.05, 0.1), 0.85, 0.22, 0.85, snow))

    elif species == "birch":
        bark = mat("BirchWhite", (0.86, 0.84, 0.79))
        dash = mat("BirchDash", (0.18, 0.16, 0.15))
        leaf_col = {"spring": (0.58, 0.72, 0.24), "fall": (0.90, 0.70, 0.16), "winter": (0.88, 0.92, 0.96)}[season]
        leaf = mat("BirchLeaf", leaf_col)
        trunks.append(add_cylinder((0, 0, 0), 0.16, 0.09, 2.8, 6, bark))
        # Charcoal bark bands
        for y in (0.6, 1.3, 2.0):
            trunks.append(add_cylinder((0, y, 0), 0.155, 0.15, 0.08, 6, dash))
        boughs = [(0.65, 3.3, 0.35), (-0.6, 3.5, -0.3), (0.2, 3.85, -0.55), (-0.25, 4.1, 0.4)]
        for bx, by, bz in boughs:
            trunks.append(add_branch((0, 2.4, 0), (bx, by, bz), 0.07, 0.03, bark))
            if season == "winter":
                crowns.append(add_pad((bx, by + 0.12, bz), 0.34, 0.14, 0.34, snow))
            else:
                crowns.append(add_pad((bx, by + 0.18, bz), 0.68, 0.36, 0.68, leaf, rot_z=bx * 2))

    elif species == "ash":
        bark = mat("AshBark", (0.34, 0.31, 0.27))
        leaf_col = {"spring": (0.34, 0.48, 0.30), "fall": (0.82, 0.34, 0.16), "winter": (0.88, 0.92, 0.96)}[season]
        leaf = mat("AshLeaf", leaf_col)
        trunks.append(add_cylinder((0, 0, 0), 0.24, 0.14, 2.7, 7, bark))
        boughs = [(0.75, 3.5, 0.3), (-0.75, 3.6, 0.25), (0.2, 3.8, -0.75), (-0.2, 4.2, -0.15)]
        for bx, by, bz in boughs:
            trunks.append(add_branch((0, 2.3, 0), (bx, by, bz), 0.10, 0.045, bark))
            if season == "winter":
                crowns.append(add_branch((bx, by, bz), (bx * 1.25, by + 0.5, bz * 1.25), 0.04, 0.018, bark))
                crowns.append(add_pad((bx, by + 0.18, bz), 0.42, 0.14, 0.42, snow))
            else:
                crowns.append(add_pad((bx, by + 0.22, bz), 0.82, 0.34, 0.82, leaf, rot_z=by))

    elif species == "redwood":
        bark = mat("RedwoodBark", (0.46, 0.20, 0.13))
        needle_col = {"spring": (0.16, 0.34, 0.18), "fall": (0.15, 0.28, 0.16), "winter": (0.15, 0.26, 0.20)}[season]
        needle = mat("RedwoodNeedle", needle_col)
        # Massive buttressed cinnamon trunk
        trunks.append(add_cylinder((0, 0, 0), 0.42, 0.22, 3.4, 8, bark))
        for a in range(5):
            ang = a * math.tau / 5
            trunks.append(add_branch((0, 0.7, 0), (math.cos(ang) * 0.62, 0.0, math.sin(ang) * 0.62), 0.20, 0.10, bark))
        # High terraced flat-topped cedar boughs
        for i, (y0, rx) in enumerate([(2.7, 1.35), (3.45, 1.15), (4.15, 0.88), (4.75, 0.55)]):
            crowns.append(add_pad((0, y0, 0), rx, 0.36, rx, needle, rot_z=i * 0.6))
            if season == "winter":
                crowns.append(add_pad((0, y0 + 0.22, 0), rx * 0.88, 0.16, rx * 0.88, snow, rot_z=i * 0.6))

    elif species == "yew":
        bark = mat("YewBark", (0.32, 0.16, 0.13))
        leaf_col = {"spring": (0.13, 0.30, 0.17), "fall": (0.12, 0.26, 0.16), "winter": (0.12, 0.24, 0.18)}[season]
        leaf = mat("YewLeaf", leaf_col)
        berry = mat("YewBerry", (0.82, 0.16, 0.16))
        # Braided twin trunk
        trunks.append(add_branch((-0.12, 0, 0), (0.12, 2.0, 0.08), 0.18, 0.11, bark))
        trunks.append(add_branch((0.12, 0, 0.05), (-0.12, 2.0, -0.08), 0.18, 0.11, bark))
        pads = [(0, 2.7, 0, 1.25), (0.7, 2.35, 0.5, 0.82), (-0.75, 2.45, -0.4, 0.85), (0, 3.25, 0, 0.82)]
        for px, py, pz, r in pads:
            crowns.append(add_pad((px, py, pz), r, 0.34, r, leaf, rot_z=px + py))
            if season == "winter":
                crowns.append(add_pad((px, py + 0.20, pz), r * 0.82, 0.14, r * 0.82, snow))
            # Crimson yew berries
            crowns.append(add_pad((px + r * 0.6, py + 0.08, pz + r * 0.3), 0.09, 0.09, 0.09, berry))

    elif species == "ghostwood":
        bark = mat("GhostBark", (0.84, 0.85, 0.88))
        leaf_col = {"spring": (0.70, 0.72, 0.86), "fall": (0.66, 0.64, 0.82), "winter": (0.64, 0.84, 0.88)}[season]
        leaf = mat("GhostLeaf", leaf_col)
        trunks.append(add_branch((0, 0, 0), (0.18, 1.4, -0.1), 0.22, 0.14, bark))
        trunks.append(add_branch((0.18, 1.4, -0.1), (-0.1, 2.6, 0.12), 0.14, 0.08, bark))
        for a in range(4):
            ang = a * math.pi * 0.5 + 0.4
            px, pz = math.cos(ang) * 0.95, math.sin(ang) * 0.95
            trunks.append(add_branch((-0.1, 2.3, 0.12), (px, 3.15, pz), 0.08, 0.035, bark))
            crowns.append(add_pad((px, 3.25, pz), 0.65, 0.30, 0.65, leaf, rot_z=ang))
        crowns.append(add_pad((0, 3.75, 0), 0.80, 0.34, 0.80, leaf))

    elif species == "ironwood":
        bark = mat("IronBark", (0.18, 0.19, 0.21))
        vein = mat("IronVein", (0.64, 0.44, 0.18))
        leaf_col = {"spring": (0.24, 0.32, 0.22), "fall": (0.36, 0.30, 0.18), "winter": (0.26, 0.32, 0.34)}[season]
        leaf = mat("IronLeaf", leaf_col)
        trunks.append(add_cylinder((0, 0, 0), 0.36, 0.24, 2.2, 6, bark))
        trunks.append(add_cylinder((0, 0.9, 0), 0.30, 0.27, 0.14, 6, vein))
        plates = [(0, 2.9, 0, 1.3), (0.85, 2.45, 0.35, 0.88), (-0.85, 2.55, -0.35, 0.88), (0, 3.55, 0, 0.88)]
        for px, py, pz, r in plates:
            crowns.append(add_pad((px, py, pz), r, 0.32, r, leaf, rot_z=px))
            if season == "winter":
                crowns.append(add_pad((px, py + 0.20, pz), r * 0.82, 0.13, r * 0.82, frost))

    make_vcol_mesh("trunk", trunks, offset_y=-1.05)
    make_vcol_mesh("crown", crowns, offset_y=-2.95)

    out_path = str(OUT / f"{species}-{season}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_attributes=True,
        export_materials="NONE",
    )
    print(f"Exported {out_path}")


if __name__ == "__main__":
    for sp in SPECIES:
        for se in SEASONS:
            build_species_season(sp, se)
    print("ALL 27 SEASONAL TIMBER GLBS EXPORTED.")
