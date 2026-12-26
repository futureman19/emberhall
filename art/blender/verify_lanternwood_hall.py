"""Independently reopen and verify the editable Neon Hall source in Blender.

Run with Blender --background --factory-startup --python-exit-code 1 --python
art/blender/verify_lanternwood_hall.py. This never saves or exports assets.
"""
import bpy
import json
import math
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art/blender/lanternwood-kit.blend'
with SOURCE.open('rb') as handle:
    assert handle.read(7) == b'BLENDER', 'Source must retain the classic BLENDER header'
bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()
hall = [ob for ob in bpy.context.scene.objects if ob.get('kit') == 'hall']
assert hall, 'Missing editable Hall parts'

TREE_WOOD_PREFIXES = ('living trunk', 'tapered reaching bough', 'root flare')
tree_wood_parts = [
    ob for ob in bpy.context.scene.objects
    if ob.get('kit') in {'tree-0', 'tree-1'} and ob.name.startswith(TREE_WOOD_PREFIXES)
]
assert len(tree_wood_parts) == 26, f'Expected 26 editable tree wood parts, found {len(tree_wood_parts)}'
tree_materials = {slot.material for ob in tree_wood_parts for slot in ob.material_slots if slot.material}
assert len(tree_materials) == 1, f'Tree wood must share one material, found {len(tree_materials)}'
tree_wood = next(iter(tree_materials))
assert tree_wood.name == 'carved walnut', f'Tree material was renamed: {tree_wood.name}'

HALL_WOOD_PREFIXES = (
    'great hall curved verge',
    'great hall rolled eave',
    'front gable dark timber',
    'front gable diagonal brace',
    'central gable lancet walnut surround',
    'entry hanging crossbar',
    'door lintel',
    'carved door jamb',
    'timber wall plate',
    'half timber post',
    'side timber wall plate',
    'side half timber post',
    'side window walnut surround',
)
hall_wood_parts = [ob for ob in hall if ob.name.startswith(HALL_WOOD_PREFIXES)]
assert hall_wood_parts, 'Missing editable Hall wood parts'
hall_wood_materials = {slot.material for ob in hall_wood_parts for slot in ob.material_slots if slot.material}
assert len(hall_wood_materials) == 1, f'Hall wood must share one material, found {len(hall_wood_materials)}'
hall_wood = next(iter(hall_wood_materials))
assert 'walnut' in hall_wood.name, f'Hall wood material family changed: {hall_wood.name}'
hall_walnut_users = {
    ob for ob in hall
    if any(slot.material and 'walnut' in slot.material.name for slot in ob.material_slots)
}
assert hall_walnut_users == set(hall_wood_parts), 'Hall walnut assignments must cover all and only declared wood parts'

def linear_base_color(material):
    principled = material.node_tree.nodes.get('Principled BSDF')
    assert principled is not None, f'{material.name}: missing Principled BSDF'
    return tuple(material.diffuse_color[:3]), tuple(principled.inputs['Base Color'].default_value[:3])

def color_error(actual, expected):
    return max(abs(a - b) for a, b in zip(actual, expected))

material_failures = []
tree_colors = linear_base_color(tree_wood)
for actual in tree_colors:
    if color_error(actual, (.15, .075, .038)) > 1e-6:
        material_failures.append(f'tree carved walnut linear base color {actual} != (.15, .075, .038)')
if hall_wood == tree_wood:
    material_failures.append(f'Hall and trees still share material {tree_wood.name}')
hall_colors = linear_base_color(hall_wood)
for actual in hall_colors:
    if color_error(actual, (.13, .060, .030)) > 1e-6:
        material_failures.append(f'Hall walnut linear base color {actual} != (.13, .060, .030)')
assert not material_failures, '; '.join(material_failures)

gables = [ob for ob in hall if ob.name.startswith('front gable lime plaster segment')]
assert len(gables) == 16, f'Expected 16 closed gable segments, found {len(gables)}'
assert all(ob.type == 'MESH' and len(ob.data.polygons) == 6 and all(len(p.vertices) == 4 for p in ob.data.polygons) for ob in gables), 'Gable segments must be closed six-quad prisms, not double-facing n-gons'
lancets = [ob for ob in hall if ob.name == 'central gable lancet honey glass']
assert len(lancets) == 1, 'Exactly one central gable lancet is required'
assert lancets[0].data.materials[0].name == 'honey window light'
assert not [ob for ob in hall if 'tower' in ob.name.lower() or 'battlement' in ob.name.lower()], 'Tower or battlement source parts remain'

roof = [ob for ob in hall if ob.type == 'MESH' and ('continuous bowed shell' in ob.name or 'scalloped shingle' in ob.name)]
assert roof, 'Missing editable roof surfaces'
roof_normal_min = min(p.normal.z for ob in roof for p in ob.data.polygons)
assert roof_normal_min > 0, f'Roof/shingle normals must point upward: {roof_normal_min}'

def evaluated_coordinates(ob):
    evaluated = ob.evaluated_get(depsgraph)
    data = evaluated.to_mesh()
    assert data is not None, f'{ob.name}: no evaluated mesh'
    coordinates = [evaluated.matrix_world @ vertex.co for vertex in data.vertices]
    data.calc_loop_triangles()
    triangles = len(data.loop_triangles)
    evaluated.to_mesh_clear()
    return coordinates, triangles

bounds_min = [math.inf, math.inf, math.inf]
bounds_max = [-math.inf, -math.inf, -math.inf]
finite_vertices = 0
evaluated_triangles = 0
for ob in hall:
    coordinates, triangles = evaluated_coordinates(ob)
    assert coordinates, f'{ob.name}: empty evaluated geometry'
    finite_vertices += len(coordinates)
    evaluated_triangles += triangles
    for co in coordinates:
        assert all(math.isfinite(value) for value in co), f'{ob.name}: non-finite evaluated vertex'
        for axis in range(3):
            bounds_min[axis] = min(bounds_min[axis], co[axis])
            bounds_max[axis] = max(bounds_max[axis], co[axis])

treads = sorted([ob for ob in hall if ob.name.startswith('hall entry stone tread ')], key=lambda ob: ob['tread_index'])
assert len(treads) == 5 and [ob['tread_index'] for ob in treads] == [1, 2, 3, 4, 5]
tread_records = []
previous_top = -math.inf
for ob in treads:
    coordinates, _ = evaluated_coordinates(ob)
    top = max(co.z for co in coordinates)
    center_z = -(min(co.y for co in coordinates) + max(co.y for co in coordinates)) / 2
    assert abs(top - ob['declared_top_y']) < 1e-5, f'{ob.name}: top {top} != {ob["declared_top_y"]}'
    assert abs(center_z - ob['declared_center_z']) < 1e-5, f'{ob.name}: center Z {center_z}'
    assert top > previous_top, 'Tread heights must rise from front to doorway'
    previous_top = top
    tread_records.append({'name': ob.name, 'centerZ': center_z, 'topY': top})

def game_ray(origin, direction, distance):
    ox, oy, oz = origin
    dx, dy, dz = direction
    return bpy.context.scene.ray_cast(
        depsgraph,
        Vector((ox, -oz, oy)),
        Vector((dx, -dz, dy)).normalized(),
        distance=distance,
    )

clear_doorways = 0
for x in [-.35, .25, .85]:
    for y in [.65, 1.2, 1.75]:
        hit = game_ray((x, y, 3.15), (0, 0, -1), 1.55)
        assert not hit[0], f'Doorway ray x={x} y={y} hit {hit[4].name if hit[0] else "nothing"}'
        clear_doorways += 1

lancet_hit = game_ray((.25, 3.35, 4), (0, 0, -1), 4)
assert lancet_hit[0] and lancet_hit[4].name == 'central gable lancet honey glass', 'Saved-source lancet ray must reach honey glass first'
side_window_rays = 0
for z in [-1.2, .15, 1.5]:
    for origin, direction in [((4.2, 1.48, z), (-1, 0, 0)), ((-4.2, 1.48, z), (1, 0, 0))]:
        hit = game_ray(origin, direction, 3)
        assert hit[0] and hit[4].name.startswith('side window honey glass'), f'Side window ray z={z} hit {hit[4].name if hit[0] else "nothing"}'
        side_window_rays += 1

result = {
    'source': str(SOURCE.relative_to(ROOT)).replace('\\', '/'),
    'hallParts': len(hall),
    'treeWoodParts': len(tree_wood_parts),
    'treeWoodMaterial': tree_wood.name,
    'treeWoodBaseColor': tree_colors[1],
    'hallWoodParts': len(hall_wood_parts),
    'hallWoodMaterial': hall_wood.name,
    'hallWoodBaseColor': hall_colors[1],
    'gableSegments': len(gables),
    'lancet': lancet_hit[4].name,
    'treads': tread_records,
    'towerBattlementParts': 0,
    'roofPolygons': sum(len(ob.data.polygons) for ob in roof),
    'roofNormalMinZ': roof_normal_min,
    'finiteEvaluatedVertices': finite_vertices,
    'evaluatedTriangles': evaluated_triangles,
    'clearDoorwayRays': clear_doorways,
    'sideWindowRays': side_window_rays,
    'boundsGame': {
        'min': [bounds_min[0], bounds_min[2], -bounds_max[1]],
        'max': [bounds_max[0], bounds_max[2], -bounds_min[1]],
    },
}
print('HALL_SOURCE_VERIFY ' + json.dumps(result, sort_keys=True))
