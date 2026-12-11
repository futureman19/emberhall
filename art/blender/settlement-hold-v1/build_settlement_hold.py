"""Build the Emberhall Settlement & Hold v1 visual-only pilot.

Run with Blender 4.2+:
  blender --background --factory-startup --python-exit-code 1 \
    --python build_settlement_hold.py -- /content/settlement_hold/out

All authoring coordinates are game coordinates (X east, Y up, Z south).
Blender uses (x, -z, y); exported glTF uses standard Y-up.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

PALETTE = {
    "timber": "#6a4a32",
    "dark_wood": "#3a322c",
    "deep_wood": "#2e241c",
    "rust": "#a85a42",
    "banner_rust": "#c67755",
    "ranger": "#6a7a48",
    "gold": "#c9a36a",
    "steel": "#8a8680",
    "iron": "#5c554f",
    "pale": "#c9c3b6",
    "ember": "#e8b96a",
    "lantern_glass": "#e8a24d",
    "ghost": "#ece6d8",
    "shadow": "#211e1c",
}
ANCHORS = {
    "wall_lantern": "Wall contact at (0,0,0); front faces game -Z; light hangs +Y and -Z.",
    "hanging_sign": "Wall contact at (0,0,0); bracket extends -Z; sign hangs +Y.",
    "rust_banner": "Top-wall rail centered at origin; cloth hangs down -Y from the rail.",
    "shutter_pair": "Window centre at origin; front faces game -Z; static open dressing.",
    "eave_brace": "Inside corner at origin; bracket extends +X and +Y.",
    "loom_workstation": "Ground pivot at (0,0,0); front and bench face game -Z.",
}
ASSET_ORDER = list(ANCHORS)


def rgba(hex_color: str):
    h = hex_color.lstrip("#")
    values = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    # Blender material inputs are linear; convert the authored sRGB palette.
    linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values]
    return (*linear, 1.0)


def to_blender(point):
    x, y, z = point
    return Vector((x, -z, y))


def to_game(point):
    x, y, z = point
    return [x, z, -y]


def collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def put_in(obj, col):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def material(key):
    mat = bpy.data.materials.new(f"EH_{key}")
    mat.diffuse_color = rgba(PALETTE[key])
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba(PALETTE[key])
    bsdf.inputs["Roughness"].default_value = 0.82
    bsdf.inputs["Metallic"].default_value = 0.0
    if key in {"ember", "lantern_glass"}:
        bsdf.inputs["Emission Color"].default_value = rgba(PALETTE[key])
        bsdf.inputs["Emission Strength"].default_value = 2.2 if key == "ember" else 0.75
    if key == "lantern_glass":
        bsdf.inputs["Roughness"].default_value = 0.38
    if key in {"gold", "steel", "iron"}:
        bsdf.inputs["Roughness"].default_value = 0.58
        bsdf.inputs["Metallic"].default_value = 0.18 if key == "gold" else 0.32
    return mat


MATS = {}


def finish(obj, name, mat_key, col, bevel=True):
    obj.name = name
    put_in(obj, col)
    obj.data.materials.append(MATS[mat_key])
    if bevel:
        smallest = min(obj.dimensions)
        if smallest > 0.035:
            mod = obj.modifiers.new("Craft edge — clamped", "BEVEL")
            mod.width = min(0.012, smallest * 0.18)
            mod.segments = 1
    obj["palette"] = mat_key
    return obj


def box(col, name, center, size, mat_key, bevel=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=to_blender(center))
    obj = bpy.context.object
    sx, sy, sz = size
    obj.dimensions = (sx, sz, sy)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat_key, col, bevel)


def cylinder(col, name, center, radius, depth, mat_key, axis="Y", vertices=8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, end_fill_type="NGON", location=to_blender(center))
    obj = bpy.context.object
    if axis == "X":
        obj.rotation_euler[1] = math.pi / 2
    elif axis == "Z":
        obj.rotation_euler[0] = math.pi / 2
    return finish(obj, name, mat_key, col)


def flame(col, centre, pixel=0.055):
    # A tiny pixel-ember emblem; no fonts, textures, captions, or decals.
    rows = [
        "...G...",
        "..GG...",
        "..GGG..",
        ".GGEG..",
        ".GEEEG.",
        "GEEEEG.",
        ".GEEG..",
        "..GG...",
    ]
    cx, cy, cz = centre
    for row, line in enumerate(rows):
        for column, token in enumerate(line):
            if token == ".":
                continue
            key = "gold" if token == "G" else "ember"
            box(
                col,
                f"ember_pixel_{row}_{column}",
                (cx + (column - 3) * pixel, cy + (3.5 - row) * pixel, cz),
                (pixel * 0.94, pixel * 0.94, 0.025),
                key,
                bevel=False,
            )


def build_lantern(col):
    box(col, "wall_plate", (0, 0.92, 0), (0.28, 0.62, 0.08), "iron")
    box(col, "plate_inset", (0, 0.92, -0.05), (0.16, 0.44, 0.035), "gold")
    box(col, "bracket_arm", (0, 1.25, -0.30), (0.14, 0.14, 0.58), "steel")
    for i in range(3):
        box(col, f"stepped_brace_{i}", (0, 1.04 + i * 0.075, -0.13 - i * 0.10), (0.11, 0.11, 0.18), "steel")
    cylinder(col, "hanging_pin", (0, 1.18, -0.56), 0.055, 0.28, "gold", axis="Y")
    box(col, "lantern_top", (0, 0.91, -0.56), (0.48, 0.10, 0.46), "iron")
    box(col, "roof_cap", (0, 1.01, -0.56), (0.34, 0.12, 0.32), "deep_wood")
    box(col, "lantern_base", (0, 0.36, -0.56), (0.46, 0.10, 0.44), "iron")
    box(col, "warm_glass", (0, 0.63, -0.56), (0.33, 0.43, 0.32), "lantern_glass", bevel=False)
    for x in (-0.19, 0.19):
        for z in (-0.74, -0.38):
            box(col, "corner_frame", (x, 0.63, z), (0.055, 0.52, 0.055), "steel")
    box(col, "front_crossbar", (0, 0.63, -0.765), (0.43, 0.045, 0.035), "iron")
    for x in (-0.10, 0.10):
        box(col, "handle_cheek", (x, 1.15, -0.56), (0.045, 0.22, 0.045), "iron")
    box(col, "handle_bridge", (0, 1.26, -0.56), (0.23, 0.045, 0.045), "iron")


def build_sign(col):
    box(col, "wall_plate", (0, 1.62, 0), (0.24, 0.48, 0.09), "iron")
    box(col, "bracket", (0, 1.77, -0.47), (0.12, 0.12, 0.94), "deep_wood")
    box(col, "hanger_crossbar", (0, 1.73, -0.75), (1.02, 0.10, 0.10), "deep_wood")
    for x in (-0.39, 0.39):
        box(col, "crossbar_eyelet", (x, 1.68, -0.75), (0.09, 0.09, 0.09), "gold")
    box(col, "gold_end", (0, 1.77, -0.96), (0.18, 0.18, 0.10), "gold")
    for x in (-0.39, 0.39):
        box(col, "chain", (x, 1.46, -0.75), (0.045, 0.48, 0.045), "iron")
        for y in (1.28, 1.42, 1.56):
            box(col, "chain_link", (x, y, -0.75), (0.075, 0.055, 0.065), "steel")
    box(col, "sign_shadow", (0, 1.05, -0.72), (1.24, 0.72, 0.15), "deep_wood")
    box(col, "sign_board", (0, 1.06, -0.81), (1.12, 0.61, 0.07), "timber")
    for x in (-0.52, 0.52):
        box(col, "gold_side", (x, 1.06, -0.855), (0.045, 0.56, 0.025), "gold", bevel=False)
    for y in (0.79, 1.33):
        box(col, "gold_rail", (0, y, -0.855), (1.08, 0.045, 0.025), "gold", bevel=False)
    flame(col, (0, 1.06, -0.86), pixel=0.061)


def build_banner(col):
    for x in (-0.42, 0.42):
        box(col, "wall_standoff", (x, 0.06, 0.29), (0.05, 0.05, 0.58), "steel")
    cylinder(col, "top_rail", (0, 0.06, 0), 0.045, 1.18, "deep_wood", axis="X")
    for x in (-0.64, 0.64):
        cylinder(col, "rail_finial", (x, 0.06, 0), 0.075, 0.12, "gold", axis="X")
    cell = 0.13
    widths = [7] * 9 + [7, 5, 5, 3, 1]
    for row, width in enumerate(widths):
        y = -0.08 - row * cell
        for column in range(width):
            x = (column - (width - 1) / 2) * cell
            z = -0.02 + (0.032 if row % 3 == 1 else 0)
            box(col, f"wool_{row}_{column}", (x, y, z), (cell * 0.99, cell * 0.99, 0.045), "banner_rust", bevel=False)
    for x in (-0.42, 0.42):
        box(col, "gold_side_trim", (x, -0.63, -0.055), (0.07, 1.16, 0.025), "gold", bevel=False)
    box(col, "gold_top_trim", (0, -0.11, -0.055), (0.88, 0.065, 0.025), "gold", bevel=False)
    flame(col, (0, -0.69, -0.065), pixel=0.082)


def build_shutters(col):
    box(col, "window_recess", (0, 0, 0.035), (1.54, 1.30, 0.10), "shadow")
    box(col, "warm_window", (0, 0, -0.025), (1.30, 1.08, 0.035), "ember", bevel=False)
    for x in (-0.72, 0.72):
        box(col, "window_side", (x, 0, -0.06), (0.11, 1.34, 0.11), "pale")
    for y in (-0.62, 0.62):
        box(col, "window_rail", (0, y, -0.06), (1.48, 0.11, 0.11), "pale")
    box(col, "window_mullion", (0, 0, -0.09), (0.07, 1.14, 0.07), "deep_wood")
    box(col, "window_cross", (0, 0, -0.09), (1.34, 0.07, 0.07), "deep_wood")
    for side in (-1, 1):
        base_x = side * 1.04
        for plank in range(3):
            x = base_x + side * (plank - 1) * 0.16
            box(col, "shutter_plank", (x, 0, -0.015), (0.15, 1.24, 0.095), "timber")
        for y in (-0.42, 0.42):
            box(col, "shutter_crossbar", (base_x, y, -0.08), (0.50, 0.11, 0.055), "deep_wood")
            box(col, "iron_hinge", (base_x - side * 0.16, y, -0.12), (0.20, 0.055, 0.025), "iron", bevel=False)
        for step in range(4):
            box(col, "stepped_diagonal", (base_x + side * (step - 1.5) * 0.10, -0.27 + step * 0.18, -0.115), (0.13, 0.22, 0.045), "gold")
        box(col, "shutter_handle", (base_x - side * 0.19, 0, -0.14), (0.045, 0.16, 0.045), "steel")


def build_brace(col):
    box(col, "vertical_back", (0, 0.42, 0), (0.18, 0.84, 0.14), "deep_wood")
    box(col, "horizontal_back", (0.43, 0.84, 0), (0.86, 0.18, 0.14), "deep_wood")
    steps = [
        (0.10, 0.18, 0.22),
        (0.20, 0.30, 0.25),
        (0.32, 0.43, 0.27),
        (0.45, 0.56, 0.28),
        (0.59, 0.70, 0.30),
    ]
    for i, (x, y, size) in enumerate(steps):
        box(col, f"carved_step_{i}", (x, y, -0.015), (size, size, 0.17), "timber")
    for x, y in ((0, 0.14), (0, 0.70), (0.16, 0.84), (0.72, 0.84)):
        cylinder(col, "wooden_peg", (x, y, -0.09), 0.035, 0.035, "gold", axis="Z")
    box(col, "foot_cap", (0, 0.04, -0.01), (0.23, 0.10, 0.18), "gold")
    box(col, "beam_cap", (0.82, 0.84, -0.01), (0.10, 0.23, 0.18), "gold")


def build_loom(col):
    for x in (-0.65, 0.65):
        for z in (-0.27, 0.27):
            box(col, "loom_post", (x, 0.69, z), (0.13, 1.38, 0.13), "deep_wood")
            box(col, "post_foot", (x, 0.07, z), (0.23, 0.14, 0.23), "timber")
    for z in (-0.27, 0.27):
        box(col, "top_beam", (0, 1.35, z), (1.46, 0.16, 0.16), "timber")
        box(col, "lower_beam", (0, 0.27, z), (1.40, 0.13, 0.13), "timber")
    for x in (-0.65, 0.65):
        box(col, "side_tie", (x, 0.89, 0), (0.12, 0.12, 0.66), "timber")
    box(col, "woven_cloth", (0, 0.78, 0.015), (1.04, 0.82, 0.045), "pale", bevel=False)
    for x in [i * 0.13 for i in range(-4, 5)]:
        box(col, "warp_thread", (x, 0.83, -0.025), (0.020, 0.96, 0.020), "gold", bevel=False)
    for y, key in ((0.48, "rust"), (0.62, "ranger"), (0.94, "rust"), (1.08, "gold")):
        box(col, "woven_stripe", (0, y, -0.055), (1.06, 0.075, 0.025), key, bevel=False)
    cylinder(col, "cloth_roller", (0, 0.34, 0), 0.085, 1.28, "deep_wood", axis="X")
    cylinder(col, "top_roller", (0, 1.20, 0), 0.065, 1.28, "deep_wood", axis="X")
    box(col, "shuttle", (0.19, 0.54, -0.18), (0.42, 0.075, 0.11), "gold")
    box(col, "bench_top", (0, 0.34, -0.74), (1.04, 0.12, 0.36), "timber")
    for x in (-0.39, 0.39):
        for z in (-0.85, -0.63):
            box(col, "bench_leg", (x, 0.16, z), (0.11, 0.32, 0.11), "deep_wood")
    for x in (-0.28, 0.28):
        box(col, "treadle", (x, 0.09, -0.20), (0.19, 0.07, 0.46), "timber")
    flame(col, (0, 0.78, -0.08), pixel=0.043)


def setup_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for old in list(bpy.data.collections):
        if old.name != "Collection":
            bpy.data.collections.remove(old)
    base = bpy.data.collections.get("Collection")
    if base:
        bpy.data.collections.remove(base)
    for key in PALETTE:
        MATS[key] = material(key)
    cols = {asset: collection(f"EH_{asset}") for asset in ASSET_ORDER}
    build_lantern(cols["wall_lantern"])
    build_sign(cols["hanging_sign"])
    build_banner(cols["rust_banner"])
    build_shutters(cols["shutter_pair"])
    build_brace(cols["eave_brace"])
    build_loom(cols["loom_workstation"])
    return cols


def evaluated_geometry(col):
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    triangles = 0
    points = []
    parts = 0
    for obj in col.objects:
        if obj.type != "MESH":
            continue
        parts += 1
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        triangles += len(mesh.loop_triangles)
        for corner in evaluated.bound_box:
            points.append(evaluated.matrix_world @ Vector(corner))
        evaluated.to_mesh_clear()
    minimum = [min(p[i] for p in points) for i in range(3)]
    maximum = [max(p[i] for p in points) for i in range(3)]
    return triangles, parts, to_game(minimum), to_game(maximum)


def make_studio():
    studio = collection("STUDIO_not_exported")
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.025))
    plane = bpy.context.object
    plane.name = "studio_ground"
    put_in(plane, studio)
    mat = bpy.data.materials.new("Studio charcoal")
    mat.diffuse_color = (0.035, 0.042, 0.047, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.035, 0.042, 0.047, 1)
    bsdf.inputs["Roughness"].default_value = 0.9
    plane.data.materials.append(mat)
    world = bpy.data.worlds.new("Vale studio")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.055, 0.065, 0.08, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.45
    bpy.context.scene.world = world
    for name, location, energy, color, size in (
        ("Key warm", (4, -4, 7), 900, (1.0, 0.83, 0.64), 5),
        ("Fill cool", (-4, -1, 4), 650, (0.68, 0.79, 1.0), 5),
        ("Rim", (1, 5, 6), 1000, (1.0, 0.91, 0.72), 4),
    ):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.color = color
        data.shape = "DISK"
        data.size = size
        obj = bpy.data.objects.new(name, data)
        studio.objects.link(obj)
        obj.location = location
        obj.rotation_euler = (Vector((0, 0, 0.8)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    data = bpy.data.cameras.new("Preview camera")
    camera = bpy.data.objects.new("Preview camera", data)
    studio.objects.link(camera)
    data.type = "ORTHO"
    bpy.context.scene.camera = camera
    return studio, camera


def bounds_for(col):
    points = []
    for obj in col.objects:
        if obj.type == "MESH":
            points.extend(obj.matrix_world @ Vector(corner) for corner in obj.bound_box)
    centre = sum(points, Vector()) / len(points)
    size = max(max(p[i] for p in points) - min(p[i] for p in points) for i in range(3))
    return centre, size


def configure_cycles(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    device = "CPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "CUDA"
        prefs.get_devices()
        for item in prefs.devices:
            item.use = item.type == "CUDA"
        if any(item.use for item in prefs.devices):
            scene.cycles.device = "GPU"
            device = "CUDA_GPU"
    except Exception as exc:
        print("CUDA unavailable; using CPU:", exc)
    return device


def render_asset(col, camera, path):
    ground = bpy.data.objects.get("studio_ground")
    if ground:
        # Wall-mounted props extend below their attachment origin; a floor at
        # world Y=0 hides their cloth and lower panels in review renders.
        ground.hide_render = col.name != "EH_loom_workstation"
    centre, size = bounds_for(col)
    direction = to_blender((4.0, 3.0, -6.0)).normalized()
    camera.location = centre + direction * max(3.0, size * 3.0)
    camera.rotation_euler = (centre - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = max(1.3, size * 1.35)
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def export_asset(asset, col, destination):
    export_col = collection(f"EXPORT_{asset}")
    depsgraph = bpy.context.evaluated_depsgraph_get()
    copies = []
    for source in col.objects:
        if source.type != "MESH":
            continue
        evaluated = source.evaluated_get(depsgraph)
        mesh = bpy.data.meshes.new_from_object(evaluated, depsgraph=depsgraph)
        obj = bpy.data.objects.new(f"{asset}_part", mesh)
        export_col.objects.link(obj)
        obj.matrix_world = source.matrix_world.copy()
        copies.append(obj)
    groups = {}
    for obj in copies:
        key = obj.data.materials[0].name if obj.data.materials else "EH_unassigned"
        groups.setdefault(key, []).append(obj)
    joined = []
    for mat_name, objects in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        if len(objects) > 1:
            bpy.ops.object.join()
        obj = bpy.context.view_layer.objects.active
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.name = f"{asset}__{mat_name.replace('EH_', '')}"
        obj["asset_id"] = asset
        obj["palette_material"] = mat_name
        joined.append(obj)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in joined:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = joined[0]
    bpy.ops.export_scene.gltf(
        filepath=str(destination),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_animations=False,
        export_extras=True,
        export_draco_mesh_compression_enable=False,
    )
    for obj in joined:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.collections.remove(export_col)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    out = Path(args.output)
    bpy.context.preferences.filepaths.save_version = 0
    (out / "glb").mkdir(parents=True, exist_ok=True)
    (out / "previews").mkdir(parents=True, exist_ok=True)
    (out / "source").mkdir(parents=True, exist_ok=True)
    cols = setup_scene()
    _, camera = make_studio()
    device = configure_cycles(bpy.context.scene)
    manifest = {
        "schemaVersion": 1,
        "pack": "Emberhall Settlement & Hold v1 — visual-only pilot",
        "generator": "src/build_settlement_hold.py",
        "coordinateContract": "Author game X/Y-up/Z as Blender (x,-z,y); glTF standard Y-up; pivots baked at origin.",
        "style": "Cozy voxel Guild Maker timber; flat muted palette; no bitmap wraps, text, HUD, or watermark.",
        "palette": PALETTE,
        "triangleBudgetPerAsset": 5000,
        "renderDevice": device,
        "blenderVersion": bpy.app.version_string,
        "integrationStatus": "Visual-only authored pack; runtime integration and acceptance are tracked separately.",
        "assets": [],
    }
    for asset in ASSET_ORDER:
        col = cols[asset]
        for other in cols.values():
            other.hide_render = other != col
            other.hide_viewport = other != col
        triangles, parts, minimum, maximum = evaluated_geometry(col)
        if triangles > 5000:
            raise RuntimeError(f"{asset}: {triangles} triangles exceeds pilot budget")
        render_asset(col, camera, out / "previews" / f"{asset}.png")
        export_asset(asset, col, out / "glb" / f"{asset}.glb")
        path = out / "glb" / f"{asset}.glb"
        manifest["assets"].append({
            "id": asset,
            "anchor": ANCHORS[asset],
            "sourceCollection": col.name,
            "editableParts": parts,
            "triangles": triangles,
            "boundsGameYUp": {"min": minimum, "max": maximum},
            "glb": f"glb/{asset}.glb",
            "preview": f"previews/{asset}.png",
            "bytes": path.stat().st_size,
            "materials": sorted({obj.data.materials[0].name for obj in col.objects if obj.type == "MESH" and obj.data.materials}),
        })
        print(f"ASSET_OK {asset} triangles={triangles} bytes={path.stat().st_size}", flush=True)
    for index, col in enumerate(cols.values()):
        col.hide_render = index != 0
        col.hide_viewport = index != 0
    bpy.context.scene["asset_pack"] = manifest["pack"]
    bpy.context.scene["source_readme"] = "Six named collections share one origin. Toggle one collection visible at a time; STUDIO is never exported."
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "source" / "settlement_hold.blend"), compress=False)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("GAMEFORGE_RESULT " + json.dumps({"ok": True, "assets": len(manifest["assets"]), "device": device, "output": str(out)}), flush=True)


if __name__ == "__main__":
    main()
