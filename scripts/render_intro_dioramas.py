"""Render Emberhall's 5 intro slides as 3D miniature dioramas using real KayKit & Quaternius GLBs.

Run:
  "C:/Users/futur/AppData/Local/Programs/Blender-5.2.1/blender.exe" --background --python C:/Users/futur/Desktop/emberhall/scripts/render_intro_dioramas.py
"""

import math
import os
import random
import bpy
from mathutils import Vector

REPO = "C:/Users/futur/Desktop/emberhall"
ART = f"{REPO}/public/art"
KK = f"{ART}/kaykit"
MED = f"{KK}/medieval"
PROPS = f"{KK}/props"
FURN = f"{KK}/furniture"
QUAT = f"{ART}/quaternius"


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 36
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.1
    return scene


def set_world_gradient(bottom_rgb, mid_rgb, top_rgb, strength=1.0):
    world = bpy.data.worlds.new("DioramaWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = strength

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*bottom_rgb, 1.0)
    e_mid = ramp.color_ramp.elements.new(0.35)
    e_mid.color = (*mid_rgb, 1.0)
    ramp.color_ramp.elements[-1].position = 0.80
    ramp.color_ramp.elements[-1].color = (*top_rgb, 1.0)

    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    tex = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (0.0, 0.0, 0.15)
    mapping.inputs["Scale"].default_value = (1.0, 1.0, 1.5)

    nt.links.new(tex.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_mat(name, color, roughness=0.88, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_diorama_base(radius=6.2, grass_rgb=(0.24, 0.34, 0.16), dirt_rgb=(0.24, 0.16, 0.10), stone_rgb=(0.20, 0.19, 0.18)):
    """Beveled hexagonal floating miniature diorama island."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=radius, depth=0.35, location=(0, 0, -0.175))
    top = bpy.context.active_object
    top.name = "DioramaTop"
    bpy.ops.object.modifier_add(type="BEVEL")
    top.modifiers["Bevel"].width = 0.10
    top.modifiers["Bevel"].segments = 2
    top.data.materials.append(make_mat("GrassTop", grass_rgb, roughness=0.94))

    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=radius * 0.95, depth=0.65, location=(0, 0, -0.66))
    mid = bpy.context.active_object
    mid.name = "DioramaEarth"
    mid.data.materials.append(make_mat("EarthMid", dirt_rgb, roughness=0.95))

    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=radius * 0.86, depth=0.45, location=(0, 0, -1.18))
    bot = bpy.context.active_object
    bot.name = "DioramaStone"
    bot.data.materials.append(make_mat("StoneBot", stone_rgb, roughness=0.92))


def add_path_stones(points, radius=0.38, color=(0.56, 0.51, 0.42)):
    mat = make_mat("PathStone", color, roughness=0.9)
    for i, (x, y) in enumerate(points):
        bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=radius, depth=0.05, location=(x, y, 0.02))
        s = bpy.context.active_object
        s.scale = (1.0, 0.82, 1.0)
        s.rotation_euler = (0, 0, i * 0.7)
        s.data.materials.append(mat)


def add_wheat_patch(cx, cy, rows=3, cols=5, spacing=0.32):
    soil_mat = make_mat("TilledSoil", (0.19, 0.12, 0.07), roughness=0.96)
    wheat_mat = make_mat("WheatGold", (0.76, 0.58, 0.24), roughness=0.82)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, 0.03))
    bed = bpy.context.active_object
    bed.scale = (cols * spacing + 0.30, rows * spacing + 0.30, 0.07)
    bed.data.materials.append(soil_mat)

    for r in range(rows):
        for c in range(cols):
            x = cx + (c - (cols - 1) / 2) * spacing
            y = cy + (r - (rows - 1) / 2) * spacing
            bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.07, radius2=0.02, depth=0.44, location=(x, y, 0.24))
            stalk = bpy.context.active_object
            stalk.rotation_euler = (0.08 * math.sin(r + c), 0.08 * math.cos(r * 2 + c), (r + c) * 0.5)
            stalk.data.materials.append(wheat_mat)


def add_foliage_dressing(
    seed=1,
    radius=5.7,
    avoid=(),
    bushes=18,
    tufts=65,
    flowers=42,
    pebbles=22,
    mood="meadow",
):
    """Scatter low-poly bushes, grass tufts, wildflowers & pebbles across the hex island."""
    rng = random.Random(seed)
    if mood == "ruins":
        bush_cols = [(0.13, 0.21, 0.11), (0.16, 0.24, 0.13), (0.11, 0.18, 0.10)]
        tuft_cols = [(0.16, 0.25, 0.12), (0.20, 0.28, 0.14)]
        flower_cols = [(0.55, 0.45, 0.72), (0.72, 0.68, 0.58)]
    elif mood == "dawn":
        bush_cols = [(0.20, 0.35, 0.13), (0.26, 0.40, 0.15), (0.17, 0.30, 0.12)]
        tuft_cols = [(0.26, 0.41, 0.16), (0.34, 0.46, 0.18), (0.44, 0.46, 0.19)]
        flower_cols = [(0.92, 0.78, 0.28), (0.95, 0.90, 0.76), (0.86, 0.48, 0.32), (0.72, 0.58, 0.85)]
    else:
        bush_cols = [(0.17, 0.30, 0.13), (0.22, 0.35, 0.15), (0.14, 0.25, 0.11)]
        tuft_cols = [(0.22, 0.36, 0.15), (0.28, 0.40, 0.17), (0.19, 0.31, 0.13)]
        flower_cols = [(0.92, 0.76, 0.30), (0.94, 0.88, 0.75), (0.84, 0.44, 0.30), (0.68, 0.54, 0.82)]

    bush_mats = [make_mat(f"Bush_{seed}_{i}", c, roughness=0.92) for i, c in enumerate(bush_cols)]
    tuft_mats = [make_mat(f"Tuft_{seed}_{i}", c, roughness=0.90) for i, c in enumerate(tuft_cols)]
    flower_mats = [make_mat(f"Flower_{seed}_{i}", c, roughness=0.78) for i, c in enumerate(flower_cols)]
    pebble_mat = make_mat(f"Pebble_{seed}", (0.42, 0.40, 0.37), roughness=0.92)

    def pick_xy(min_r=0.4, max_r=radius):
        for _ in range(30):
            ang = rng.uniform(0, math.tau)
            dist = math.sqrt(rng.uniform(0, 1)) * (max_r - min_r) + min_r
            x, y = math.cos(ang) * dist, math.sin(ang) * dist
            # Keep inside hexagonal boundary (apothem = radius * cos(30°))
            if abs(y) > max_r * 0.83:
                continue
            if any(math.hypot(x - ax, y - ay) < ar for ax, ay, ar in avoid):
                continue
            return x, y
        return None

    # Leafy low-poly bushes (2-3 clustered icospheres)
    for _ in range(bushes):
        pt = pick_xy(min_r=1.4, max_r=radius * 0.96)
        if not pt:
            continue
        bx, by = pt
        mat = rng.choice(bush_mats)
        base_s = rng.uniform(0.24, 0.42)
        for j in range(rng.randint(2, 3)):
            ox = rng.uniform(-0.18, 0.18)
            oy = rng.uniform(-0.18, 0.18)
            s = base_s * rng.uniform(0.7, 1.05)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=s, location=(bx + ox, by + oy, s * 0.55))
            b = bpy.context.active_object
            b.scale = (1.1, 1.0, 0.78)
            b.rotation_euler = (0, 0, rng.uniform(0, math.tau))
            b.data.materials.append(mat)

    # Grass tufts (3-blade low-poly clusters)
    for _ in range(tufts):
        pt = pick_xy(min_r=0.5, max_r=radius * 0.97)
        if not pt:
            continue
        gx, gy = pt
        mat = rng.choice(tuft_mats)
        for k in range(3):
            a = k * (math.tau / 3) + rng.uniform(-0.3, 0.3)
            h = rng.uniform(0.18, 0.34)
            bpy.ops.mesh.primitive_cone_add(
                vertices=4,
                radius1=0.045,
                radius2=0.008,
                depth=h,
                location=(gx + math.cos(a) * 0.05, gy + math.sin(a) * 0.05, h * 0.45),
            )
            blade = bpy.context.active_object
            blade.rotation_euler = (rng.uniform(-0.28, 0.28), rng.uniform(-0.28, 0.28), a)
            blade.data.materials.append(mat)

    # Wildflower clusters
    for _ in range(flowers):
        pt = pick_xy(min_r=0.8, max_r=radius * 0.95)
        if not pt:
            continue
        fx, fy = pt
        fmat = rng.choice(flower_mats)
        for _ in range(rng.randint(2, 4)):
            ox = rng.uniform(-0.16, 0.16)
            oy = rng.uniform(-0.16, 0.16)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.045, 0.075), location=(fx + ox, fy + oy, rng.uniform(0.10, 0.18)))
            fl = bpy.context.active_object
            fl.data.materials.append(fmat)

    # Mossy pebbles
    for _ in range(pebbles):
        pt = pick_xy(min_r=0.8, max_r=radius * 0.96)
        if not pt:
            continue
        px, py = pt
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.07, 0.14), location=(px, py, 0.03))
        peb = bpy.context.active_object
        peb.scale = (rng.uniform(0.9, 1.3), rng.uniform(0.8, 1.2), 0.45)
        peb.rotation_euler = (0, 0, rng.uniform(0, math.tau))
        peb.data.materials.append(pebble_mat)


def import_asset(filepath, location=(0, 0, 0), rot_z_deg=0.0, scale=1.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=filepath)
    added = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in added if o.parent is None]

    parent = bpy.data.objects.new(os.path.basename(filepath), None)
    bpy.context.scene.collection.objects.link(parent)
    for r in roots:
        r.parent = parent

    parent.location = location
    parent.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
    parent.scale = (scale, scale, scale)
    return parent


def add_point_light(loc, energy=22.0, color=(1.0, 0.72, 0.34), radius=0.45):
    ldata = bpy.data.lights.new("WarmLight", type="POINT")
    ldata.energy = energy
    ldata.color = color
    ldata.shadow_soft_size = radius
    lobj = bpy.data.objects.new("WarmLight", ldata)
    lobj.location = loc
    bpy.context.scene.collection.objects.link(lobj)
    return lobj


def add_sun(rot_deg=(40, 0, -35), energy=2.8, color=(1.0, 0.90, 0.76)):
    sdata = bpy.data.lights.new("Sun", type="SUN")
    sdata.energy = energy
    sdata.color = color
    sdata.angle = math.radians(6.0)
    sobj = bpy.data.objects.new("Sun", sdata)
    sobj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    bpy.context.scene.collection.objects.link(sobj)
    return sobj


def setup_camera(loc, target, lens=40.0, fstop=3.5):
    cdata = bpy.data.cameras.new("Cam")
    cdata.lens = lens
    cdata.dof.use_dof = True
    cdata.dof.focus_distance = (Vector(loc) - Vector(target)).length
    cdata.dof.aperture_fstop = fstop
    cobj = bpy.data.objects.new("Cam", cdata)
    cobj.location = loc
    direction = Vector(target) - Vector(loc)
    cobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(cobj)
    bpy.context.scene.camera = cobj
    return cobj


def render_to(filename):
    path = f"{ART}/{filename}"
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {path}")


# ---------------------------------------------------------------------------
# 1. THE VALE — Tiny Village & Emberhall Diorama (Dusk)
# ---------------------------------------------------------------------------
def build_vale():
    reset_scene()
    set_world_gradient((0.22, 0.14, 0.18), (0.10, 0.09, 0.18), (0.03, 0.03, 0.07), strength=1.05)
    add_diorama_base(radius=6.2, grass_rgb=(0.22, 0.32, 0.17))
    add_sun(rot_deg=(35, 0, -45), energy=2.2, color=(0.95, 0.84, 0.96))

    # Emberhall Castle (center-back) + village ring scaled cohesively
    import_asset(f"{MED}/building_castle_red.gltf", (0.0, 2.0, 0.0), rot_z_deg=0, scale=1.75)
    import_asset(f"{MED}/building_tavern_red.gltf", (-3.1, 0.3, 0.0), rot_z_deg=35, scale=1.45)
    import_asset(f"{MED}/building_market_red.gltf", (3.1, 0.3, 0.0), rot_z_deg=-35, scale=1.45)
    import_asset(f"{MED}/building_home_A_red.gltf", (-2.4, -2.3, 0.0), rot_z_deg=50, scale=1.45)
    import_asset(f"{MED}/building_home_A_red.gltf", (2.4, -2.3, 0.0), rot_z_deg=-50, scale=1.45)
    import_asset(f"{MED}/building_well_red.gltf", (0.0, -1.2, 0.0), rot_z_deg=15, scale=1.25)

    # Trees framing the village
    import_asset(f"{MED}/trees_A_large.gltf", (-4.2, 2.2, 0.0), rot_z_deg=20, scale=1.45)
    import_asset(f"{MED}/trees_A_medium.gltf", (4.2, 2.2, 0.0), rot_z_deg=-30, scale=1.45)
    import_asset(f"{MED}/tree_single_A.gltf", (-4.4, -1.2, 0.0), rot_z_deg=10, scale=1.45)
    import_asset(f"{MED}/tree_single_A.gltf", (4.4, -1.2, 0.0), rot_z_deg=-25, scale=1.45)

    # Cobblestone square & right-sized miniature folk
    add_path_stones([(0, -3.5), (0, -2.5), (0, -0.1), (-1.2, -1.0), (1.2, -1.0)], radius=0.40)
    import_asset(f"{KK}/villager.glb", (-0.85, -2.1, 0.0), rot_z_deg=25, scale=0.40)
    import_asset(f"{KK}/barbarian.glb", (0.95, -2.0, 0.0), rot_z_deg=-35, scale=0.40)

    # Soft warm village glow (no blown-out hotspots)
    add_point_light((0.0, 0.5, 2.2), energy=28, color=(1.0, 0.72, 0.34), radius=0.7)
    add_point_light((-2.6, -0.2, 1.8), energy=20, color=(1.0, 0.68, 0.30), radius=0.6)
    add_point_light((2.6, -0.2, 1.8), energy=20, color=(1.0, 0.68, 0.30), radius=0.6)

    # Lush village foliage & wildflowers
    add_foliage_dressing(
        seed=101,
        avoid=[(0.0, 2.0, 1.9), (-3.1, 0.3, 1.3), (3.1, 0.3, 1.3), (-2.4, -2.3, 1.2), (2.4, -2.3, 1.2), (0.0, -1.2, 1.2), (0.0, -2.8, 1.0)],
        bushes=22,
        tufts=75,
        flowers=50,
        pebbles=24,
        mood="meadow",
    )

    setup_camera(loc=(0.0, -16.8, 9.2), target=(0.0, 0.2, 1.6), lens=40.0, fstop=3.5)
    render_to("intro_vale.png")


# ---------------------------------------------------------------------------
# 2. FARM, FELL & FORGE — Farming, Timber & Blacksmith Diorama (Golden Dawn)
# ---------------------------------------------------------------------------
def build_land():
    reset_scene()
    set_world_gradient((0.72, 0.52, 0.34), (0.56, 0.50, 0.44), (0.24, 0.32, 0.44), strength=1.1)
    add_diorama_base(radius=6.2, grass_rgb=(0.28, 0.38, 0.17))
    add_sun(rot_deg=(32, 0, -50), energy=3.4, color=(1.0, 0.88, 0.66))

    # Windmill + Lumbermill + Blacksmith scaled up to match villagers
    import_asset(f"{MED}/building_windmill_red.gltf", (-2.8, 1.8, 0.0), rot_z_deg=25, scale=1.75)
    import_asset(f"{MED}/building_lumbermill_red.gltf", (0.2, 2.5, 0.0), rot_z_deg=5, scale=1.55)
    import_asset(f"{MED}/building_blacksmith_red.gltf", (3.0, 1.4, 0.0), rot_z_deg=-30, scale=1.65)

    # Golden wheat fields cleanly inside the hex
    add_wheat_patch(-2.2, -1.9, rows=3, cols=5, spacing=0.34)
    add_wheat_patch(0.3, -2.6, rows=3, cols=4, spacing=0.34)

    # Timber & Ore nodes
    import_asset(f"{MED}/trees_A_medium.gltf", (-4.4, 0.1, 0.0), scale=1.55)
    import_asset(f"{MED}/tree_single_A_cut.gltf", (-3.5, 0.5, 0.0), scale=1.4)
    import_asset(f"{MED}/resource_lumber.gltf", (-0.5, 0.4, 0.0), rot_z_deg=20, scale=1.15)
    import_asset(f"{MED}/rock_single_A.gltf", (3.8, -1.2, 0.0), scale=1.35)
    import_asset(f"{MED}/rock_single_B.gltf", (4.4, -0.3, 0.0), scale=1.15)
    import_asset(f"{MED}/resource_stone.gltf", (2.6, -1.8, 0.0), rot_z_deg=-15, scale=0.95)
    import_asset(f"{MED}/sack.gltf", (-1.1, -0.4, 0.0), scale=1.0)

    # Right-sized characters standing cleanly beside crops/forge
    import_asset(f"{KK}/villager.glb", (-0.7, -1.2, 0.0), rot_z_deg=-35, scale=0.42)
    import_asset(f"{KK}/smith.glb", (1.8, -0.5, 0.0), rot_z_deg=35, scale=0.42)
    import_asset(f"{QUAT}/Deer.glb", (-3.6, -2.8, 0.0), rot_z_deg=45, scale=0.22)

    add_point_light((2.4, 0.6, 1.4), energy=35, color=(1.0, 0.55, 0.18), radius=0.5)

    # Lush farmland meadow grass, bushes & wildflowers
    add_foliage_dressing(
        seed=202,
        avoid=[(-2.8, 1.8, 1.5), (0.2, 2.5, 1.4), (3.0, 1.4, 1.4), (-2.2, -1.9, 1.3), (0.3, -2.6, 1.1), (-0.7, -1.2, 0.7), (1.8, -0.5, 0.7)],
        bushes=20,
        tufts=85,
        flowers=60,
        pebbles=24,
        mood="dawn",
    )

    setup_camera(loc=(0.0, -16.8, 9.0), target=(0.0, 0.0, 1.5), lens=40.0, fstop=3.5)
    render_to("intro_land.png")


# ---------------------------------------------------------------------------
# 3. STEEL & SPELL — Adventurers Battling Monsters in Ruins (Dusk)
# ---------------------------------------------------------------------------
def build_folk():
    reset_scene()
    set_world_gradient((0.20, 0.13, 0.22), (0.10, 0.09, 0.18), (0.03, 0.03, 0.08), strength=1.05)
    add_diorama_base(radius=6.2, grass_rgb=(0.18, 0.25, 0.15), dirt_rgb=(0.20, 0.15, 0.12))
    add_sun(rot_deg=(38, 0, -35), energy=2.1, color=(0.82, 0.86, 1.0))

    # Clean mossy ruin backdrop (no rock-through-pillar clipping)
    import_asset(f"{PROPS}/wall_arched.gltf.glb", (0.0, 2.7, 0.0), rot_z_deg=0, scale=0.72)
    import_asset(f"{PROPS}/pillar_decorated.gltf.glb", (-3.3, 2.1, 0.0), rot_z_deg=15, scale=0.62)
    import_asset(f"{PROPS}/pillar_decorated.gltf.glb", (3.3, 2.1, 0.0), rot_z_deg=-15, scale=0.62)
    import_asset(f"{MED}/trees_A_large.gltf", (-4.4, 0.6, 0.0), scale=1.5)
    import_asset(f"{MED}/trees_A_large.gltf", (4.4, 0.6, 0.0), scale=1.5)
    import_asset(f"{MED}/rock_single_A.gltf", (-4.2, -1.6, 0.0), scale=1.2)
    import_asset(f"{MED}/rock_single_B.gltf", (4.2, -1.6, 0.0), scale=1.2)
    add_path_stones([(-1.8, -0.8), (-0.8, -0.5), (0.2, -0.6), (1.3, -0.5), (0.0, 0.8)], radius=0.42, color=(0.42, 0.40, 0.38))

    # Torches flanking the ruin
    import_asset(f"{PROPS}/torch_lit.gltf.glb", (-2.2, 1.4, 0.0), scale=0.55)
    import_asset(f"{PROPS}/torch_lit.gltf.glb", (2.2, 1.4, 0.0), scale=0.55)

    # Adventurer party on the left (well-spaced, facing right)
    import_asset(f"{KK}/smith.glb", (-1.3, -0.6, 0.0), rot_z_deg=78, scale=0.56)
    import_asset(f"{KK}/hero.glb", (-2.6, -1.5, 0.0), rot_z_deg=60, scale=0.56)
    import_asset(f"{KK}/healer.glb", (-2.9, 0.2, 0.0), rot_z_deg=85, scale=0.56)
    import_asset(f"{KK}/barbarian.glb", (-1.5, -2.3, 0.0), rot_z_deg=48, scale=0.56)

    # Monsters on the right (facing left)
    import_asset(f"{KK}/skeleton_warrior.glb", (1.4, -0.5, 0.0), rot_z_deg=-80, scale=0.58)
    import_asset(f"{KK}/skeleton_mage.glb", (2.7, 0.3, 0.0), rot_z_deg=-95, scale=0.58)
    import_asset(f"{QUAT}/Wolf.glb", (1.7, -2.0, 0.0), rot_z_deg=-65, scale=0.34)

    # Warm battle glow & readable rim light for the undead side
    add_point_light((0.0, -0.6, 1.6), energy=45, color=(1.0, 0.76, 0.36), radius=0.7)
    add_point_light((-2.2, 1.4, 1.5), energy=35, color=(1.0, 0.62, 0.24), radius=0.5)
    add_point_light((2.2, 1.4, 1.5), energy=40, color=(0.86, 0.56, 1.0), radius=0.5)

    # Mossy ruin brambles, ferns & stones
    add_foliage_dressing(
        seed=303,
        avoid=[(0.0, -0.8, 2.6), (0.0, 2.7, 1.4)],
        bushes=20,
        tufts=70,
        flowers=24,
        pebbles=36,
        mood="ruins",
    )

    setup_camera(loc=(0.0, -15.6, 7.8), target=(0.0, -0.1, 1.4), lens=42.0, fstop=3.2)
    render_to("intro_folk.png")


# ---------------------------------------------------------------------------
# 4. RAISE YOUR HOLD — Cozy Homestead & Furniture Diorama (Golden Dusk)
# ---------------------------------------------------------------------------
def build_hall():
    reset_scene()
    set_world_gradient((0.38, 0.24, 0.18), (0.18, 0.15, 0.24), (0.05, 0.06, 0.12), strength=1.05)
    add_diorama_base(radius=6.2, grass_rgb=(0.24, 0.34, 0.16))
    add_sun(rot_deg=(28, 0, -40), energy=2.6, color=(1.0, 0.82, 0.58))

    # Player homestead + cozy outdoor craft & living yard (all properly scaled)
    import_asset(f"{MED}/building_home_A_red.gltf", (-1.1, 1.6, 0.0), rot_z_deg=18, scale=2.15)
    import_asset(f"{MED}/tent.gltf", (2.8, 1.6, 0.0), rot_z_deg=-35, scale=1.55)
    import_asset(f"{MED}/weaponrack.gltf", (2.2, -0.4, 0.0), rot_z_deg=-25, scale=1.35)
    import_asset(f"{PROPS}/table_medium.gltf.glb", (-0.6, -1.6, 0.0), rot_z_deg=10, scale=0.40)
    import_asset(f"{FURN}/chair_A_wood.gltf", (-1.4, -1.7, 0.0), rot_z_deg=80, scale=0.40)
    import_asset(f"{PROPS}/barrel_large.gltf.glb", (-3.2, -0.2, 0.0), scale=0.38)
    import_asset(f"{PROPS}/torch_lit.gltf.glb", (-2.6, -1.1, 0.0), scale=0.52)
    import_asset(f"{PROPS}/coin_stack_large.gltf.glb", (-0.55, -1.6, 0.35), scale=0.22)
    import_asset(f"{MED}/resource_lumber.gltf", (2.7, -1.9, 0.0), rot_z_deg=-20, scale=1.05)

    # Trees, hero & fox companion
    import_asset(f"{MED}/trees_A_large.gltf", (-4.1, 2.0, 0.0), scale=1.6)
    import_asset(f"{MED}/tree_single_A.gltf", (4.1, 0.7, 0.0), scale=1.6)
    import_asset(f"{KK}/hero.glb", (0.8, -2.0, 0.0), rot_z_deg=-25, scale=0.46)
    import_asset(f"{QUAT}/Fox.glb", (-2.4, -2.6, 0.0), rot_z_deg=35, scale=0.24)
    add_path_stones([(0.0, -3.5), (0.0, -2.6), (-0.7, -0.3)], radius=0.38)

    add_point_light((-2.6, -1.1, 1.1), energy=35, color=(1.0, 0.70, 0.28), radius=0.5)
    add_point_light((-0.8, 0.4, 1.8), energy=28, color=(1.0, 0.72, 0.32), radius=0.6)

    # Cozy garden hedges, grass tufts & wildflowers around the homestead
    add_foliage_dressing(
        seed=404,
        avoid=[(-1.1, 1.6, 1.6), (2.8, 1.6, 1.2), (-0.6, -1.6, 1.1), (0.8, -2.0, 0.8), (0.0, -3.1, 0.9)],
        bushes=22,
        tufts=80,
        flowers=65,
        pebbles=22,
        mood="meadow",
    )

    setup_camera(loc=(0.0, -16.2, 8.6), target=(0.0, 0.0, 1.5), lens=40.0, fstop=3.5)
    render_to("intro_hall.png")


# ---------------------------------------------------------------------------
# 5. YOUR ARRIVAL — Sunrise Threshold Before Emberhall
# ---------------------------------------------------------------------------
def build_arrival():
    reset_scene()
    set_world_gradient((0.88, 0.66, 0.38), (0.76, 0.64, 0.48), (0.36, 0.44, 0.56), strength=1.15)
    add_diorama_base(radius=6.2, grass_rgb=(0.28, 0.39, 0.18))
    add_sun(rot_deg=(24, 0, -145), energy=3.8, color=(1.0, 0.88, 0.64))

    # Emberhall ahead, framed by cottages, trees & torches (no floating banners!)
    import_asset(f"{MED}/building_castle_red.gltf", (0.0, 2.1, 0.0), rot_z_deg=0, scale=1.85)
    import_asset(f"{MED}/building_home_A_red.gltf", (-3.5, 1.0, 0.0), rot_z_deg=30, scale=1.45)
    import_asset(f"{MED}/building_home_A_red.gltf", (3.5, 1.0, 0.0), rot_z_deg=-30, scale=1.45)
    import_asset(f"{PROPS}/torch_lit.gltf.glb", (-1.4, 0.2, 0.0), scale=0.52)
    import_asset(f"{PROPS}/torch_lit.gltf.glb", (1.4, 0.2, 0.0), scale=0.52)
    import_asset(f"{MED}/trees_A_medium.gltf", (-4.1, -1.3, 0.0), scale=1.5)
    import_asset(f"{MED}/trees_A_medium.gltf", (4.1, -1.3, 0.0), scale=1.5)
    import_asset(f"{QUAT}/Stag.glb", (2.5, -2.3, 0.0), rot_z_deg=-45, scale=0.26)

    # Cobblestone approach + lone traveler facing the open hall
    add_path_stones([(0, -3.5), (0, -2.6), (0, -1.7), (0, -0.8), (0, 0.1), (0, 0.9)], radius=0.42)
    import_asset(f"{KK}/hero.glb", (0.0, -3.1, 0.0), rot_z_deg=180, scale=0.46)

    # Warm golden threshold light spilling from Emberhall's entrance
    add_point_light((0.0, 0.6, 1.4), energy=48, color=(1.0, 0.78, 0.34), radius=0.65)

    # Sunlit meadow bushes, grass & wildflowers bordering the approach
    add_foliage_dressing(
        seed=505,
        avoid=[(0.0, 2.1, 1.9), (-3.5, 1.0, 1.3), (3.5, 1.0, 1.3), (0.0, -1.2, 1.1), (0.0, -3.1, 1.0), (2.5, -2.3, 0.8)],
        bushes=24,
        tufts=85,
        flowers=65,
        pebbles=26,
        mood="dawn",
    )

    setup_camera(loc=(0.0, -16.4, 8.2), target=(0.0, 0.3, 1.6), lens=40.0, fstop=3.5)
    render_to("intro_arrival.png")


if __name__ == "__main__":
    build_vale()
    build_land()
    build_folk()
    build_hall()
    build_arrival()
    print("ALL 5 KAYKIT DIORAMAS RENDERED.")
