#!/usr/bin/env python3
"""Generate Emberhall's #2 Faceted Low-Poly Storybook character as a flat-shaded GLB.

Writes directly to public/art/character-reimagined/rowan.glb using the exact
node naming and FIGURE/HAIR anchor conventions expected by rowan-character-data.ts.
Pure Python stdlib — zero external dependencies.
"""
from __future__ import annotations

import json
import math
import os
import struct
from typing import Dict, List, Sequence, Tuple

Vec3 = Tuple[float, float, float]
Tri = Tuple[Vec3, Vec3, Vec3]


def v_sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_cross(a: Vec3, b: Vec3) -> Vec3:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_norm(v: Vec3) -> Vec3:
    l = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if l < 1e-9:
        return (0.0, 1.0, 0.0)
    return (v[0] / l, v[1] / l, v[2] / l)


def hex_to_linear_rgba(hex_str: str) -> List[float]:
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0

    def srgb_to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return [srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), 1.0]


def make_loft(
    rings: Sequence[Tuple[float, float, float, float, float]],
    sides: int = 8,
    phase: float = 0.0,
    cap_bottom: bool = True,
    cap_top: bool = True,
) -> List[Tri]:
    """Build a faceted lofted prism from rings of (y, rx, rz, cx, cz)."""
    tris: List[Tri] = []
    ring_verts: List[List[Vec3]] = []
    for y, rx, rz, cx, cz in rings:
        pts: List[Vec3] = []
        for i in range(sides):
            ang = phase + (2.0 * math.pi * i) / sides
            pts.append((cx + math.cos(ang) * rx, y, cz + math.sin(ang) * rz))
        ring_verts.append(pts)

    for r in range(len(ring_verts) - 1):
        a = ring_verts[r]
        b = ring_verts[r + 1]
        for i in range(sides):
            j = (i + 1) % sides
            # Outward winding (CCW when viewed from outside)
            tris.append((a[i], b[i], b[j]))
            tris.append((a[i], b[j], a[j]))

    if cap_bottom and ring_verts:
        y, _, _, cx, cz = rings[0]
        c = (cx, y, cz)
        a = ring_verts[0]
        for i in range(sides):
            j = (i + 1) % sides
            tris.append((c, a[i], a[j]))

    if cap_top and ring_verts:
        y, _, _, cx, cz = rings[-1]
        c = (cx, y, cz)
        b = ring_verts[-1]
        for i in range(sides):
            j = (i + 1) % sides
            tris.append((c, b[j], b[i]))

    return tris


def make_beveled_box(
    cx: float,
    cy: float,
    cz: float,
    sx: float,
    sy: float,
    sz: float,
    rot_x: float = 0.0,
    rot_y: float = 0.0,
    rot_z: float = 0.0,
    taper_top: float = 1.0,
) -> List[Tri]:
    """Faceted box with optional top taper and Euler XYZ rotation."""
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    tx, tz = hx * taper_top, hz * taper_top
    raw = [
        (-hx, -hy, -hz),
        (hx, -hy, -hz),
        (hx, -hy, hz),
        (-hx, -hy, hz),
        (-tx, hy, -tz),
        (tx, hy, -tz),
        (tx, hy, tz),
        (-tx, hy, tz),
    ]

    def xform(p: Vec3) -> Vec3:
        x, y, z = p
        if rot_x:
            c, s = math.cos(rot_x), math.sin(rot_x)
            y, z = y * c - z * s, y * s + z * c
        if rot_y:
            c, s = math.cos(rot_y), math.sin(rot_y)
            x, z = x * c + z * s, -x * s + z * c
        if rot_z:
            c, s = math.cos(rot_z), math.sin(rot_z)
            x, y = x * c - y * s, x * s + y * c
        return (x + cx, y + cy, z + cz)

    v = [xform(p) for p in raw]
    faces = [
        (0, 1, 2, 3),  # bottom
        (4, 7, 6, 5),  # top
        (0, 4, 5, 1),  # front -Z
        (2, 6, 7, 3),  # back +Z
        (0, 3, 7, 4),  # left -X
        (1, 5, 6, 2),  # right +X
    ]
    tris: List[Tri] = []
    for a, b, c, d in faces:
        tris.append((v[a], v[b], v[c]))
        tris.append((v[a], v[c], v[d]))
    return tris


def make_faceted_sphere(
    cx: float,
    cy: float,
    cz: float,
    rx: float,
    ry: float,
    rz: float,
    lat_rings: int = 4,
    lon_sides: int = 8,
    chin_taper: float = 0.0,
) -> List[Tri]:
    """Low-poly faceted stylized head/orb built from latitude rings."""
    rings: List[Tuple[float, float, float, float, float]] = []
    for i in range(1, lat_rings + 1):
        t = i / (lat_rings + 1)
        phi = -math.pi * 0.5 + t * math.pi
        y = cy + math.sin(phi) * ry
        r_scale = math.cos(phi)
        # Slight stylized chin taper on lower half
        taper = 1.0 - chin_taper * max(0.0, -math.sin(phi))
        rings.append((y, rx * r_scale * taper, rz * r_scale * taper, cx, cz))

    tris = make_loft(rings, sides=lon_sides, phase=math.pi / lon_sides, cap_bottom=False, cap_top=False)
    # Pole caps
    bot = (cx, cy - ry, cz)
    top = (cx, cy + ry, cz)
    # Reconstruct first/last ring points
    def ring_pts(ring: Tuple[float, float, float, float, float]) -> List[Vec3]:
        y, rrx, rrz, rcx, rcz = ring
        phase = math.pi / lon_sides
        return [
            (rcx + math.cos(phase + 2 * math.pi * i / lon_sides) * rrx, y, rcz + math.sin(phase + 2 * math.pi * i / lon_sides) * rrz)
            for i in range(lon_sides)
        ]

    bpts = ring_pts(rings[0])
    tpts = ring_pts(rings[-1])
    for i in range(lon_sides):
        j = (i + 1) % lon_sides
        tris.append((bot, bpts[i], bpts[j]))
        tris.append((top, tpts[j], tpts[i]))
    return tris


def make_faceted_cape() -> List[Tri]:
    """Tailored geometric terracotta wool cape draping naturally down the back (+Z)."""
    rows = [
        # (y, half_width, z_outer, z_inner, arch_drop)
        (0.65, 0.215, 0.135, 0.105, 0.00),
        (0.54, 0.235, 0.165, 0.135, 0.015),
        (0.41, 0.255, 0.190, 0.160, 0.03),
        (0.27, 0.275, 0.210, 0.180, 0.05),
    ]
    cols = 5  # 4 panels across back for crisp draped folds
    outer: List[List[Vec3]] = []
    inner: List[List[Vec3]] = []
    for y, hw, zo, zi, drop in rows:
        o_row: List[Vec3] = []
        i_row: List[Vec3] = []
        for c in range(cols):
            u = -1.0 + 2.0 * (c / (cols - 1))  # -1..1
            x = u * hw
            # Wrap gently around the back torso + subtle center ridge fold
            curve = (1.0 - u * u) * 0.045
            fold = 0.014 if c == 2 else (-0.008 if c in (1, 3) else 0.0)
            yy = y - (1.0 - abs(u)) * drop
            o_row.append((x, yy, zo + curve + fold))
            i_row.append((x * 0.95, yy + 0.005, zi + curve + fold))
        outer.append(o_row)
        inner.append(i_row)

    tris: List[Tri] = []
    for r in range(len(rows) - 1):
        for c in range(cols - 1):
            # Outer back face (+Z)
            a, b, d, e = outer[r][c], outer[r][c + 1], outer[r + 1][c], outer[r + 1][c + 1]
            tris.append((a, d, e))
            tris.append((a, e, b))
            # Inner face (-Z)
            ia, ib, id_, ie = inner[r][c], inner[r][c + 1], inner[r + 1][c], inner[r + 1][c + 1]
            tris.append((ia, ie, id_))
            tris.append((ia, ib, ie))
    # Close bottom hem & side edges
    for c in range(cols - 1):
        a, b = outer[-1][c], outer[-1][c + 1]
        ia, ib = inner[-1][c], inner[-1][c + 1]
        tris.append((a, ia, ib))
        tris.append((a, ib, b))
    for r in range(len(rows) - 1):
        # Left edge
        tris.append((outer[r][0], inner[r][0], inner[r + 1][0]))
        tris.append((outer[r][0], inner[r + 1][0], outer[r + 1][0]))
        # Right edge
        tris.append((outer[r][-1], outer[r + 1][-1], inner[r + 1][-1]))
        tris.append((outer[r][-1], inner[r + 1][-1], inner[r][-1]))
    return tris


def build_character_meshes() -> Dict[str, Tuple[List[Tri], str, str | None]]:
    """Return {node_name: (tris, hex_color, parent_name_or_None)}."""
    meshes: Dict[str, Tuple[List[Tri], str, str | None]] = {}

    # Palette (warm Guild Maker storybook craft — high readability against ground shadows)
    SKIN = "#e6be9a"
    TUNIC = "#5f7447"        # ranger green (overridden by player/NPC tunic color)
    TROUSER = "#5c5045"      # warm earth wool (overridden by player/NPC leg color)
    BOOT = "#7a5032"         # warm saddle leather (pops against ground shadow)
    BOOT_CUFF = "#966640"    # lighter tan folded boot cuff
    SOLE = "#38261a"         # dark oak sole
    CAPE = "#b4523c"         # warm terracotta-red wool
    CAPE_TRIM = "#913d2b"    # deeper terracotta hood fold
    BRASS = "#e5b85c"        # bright hammered brass
    LEATHER = "#6e462a"      # warm oak leather belt/satchel/cuffs
    IRON = "#8c97a0"         # bright slate-iron hatchet head
    OAK = "#855b3a"          # warm oak haft
    EYE = "#251d1a"          # warm charcoal eye
    HAIR = "#5c3b24"         # chestnut (overridden by player/NPC hair)

    # ---------------- HEAD (children of rowan_head) ----------------
    # Head centered at (0, 0.88, 0) in world space
    meshes["rowan_face"] = (
        make_faceted_sphere(0.0, 0.88, 0.0, 0.225, 0.215, 0.21, lat_rings=4, lon_sides=8, chin_taper=0.22),
        SKIN,
        "rowan_head",
    )
    meshes["rowan_neck"] = (
        make_loft([(0.63, 0.085, 0.085, 0.0, 0.0), (0.72, 0.078, 0.078, 0.0, 0.0)], sides=6),
        SKIN,
        "rowan_head",
    )
    meshes["rowan_nose"] = (
        make_beveled_box(0.0, 0.865, -0.215, 0.042, 0.052, 0.045, rot_x=0.25, taper_top=0.65),
        SKIN,
        "rowan_head",
    )
    for side in (-1, 1):
        meshes[f"rowan_ear_{side}"] = (
            make_beveled_box(side * 0.22, 0.87, 0.0, 0.045, 0.075, 0.05, rot_z=side * -0.15, taper_top=0.8),
            SKIN,
            "rowan_head",
        )
        meshes[f"rowan_ear_inner_{side}"] = (
            make_beveled_box(side * 0.228, 0.868, -0.01, 0.022, 0.042, 0.024, rot_z=side * -0.15, taper_top=0.8),
            SKIN,
            "rowan_head",
        )
        # Clean minimalist faceted dot eyes (front is -Z)
        meshes[f"rowan_eye_{side}"] = (
            make_beveled_box(side * 0.078, 0.895, -0.195, 0.036, 0.042, 0.025, taper_top=0.85),
            EYE,
            "rowan_head",
        )
        meshes[f"rowan_expressive_brow_{side}"] = (
            make_beveled_box(side * 0.08, 0.945, -0.195, 0.062, 0.02, 0.022, rot_z=side * -0.1),
            HAIR,
            "rowan_head",
        )

    # ---------------- HAIR CAP ----------------
    # Faceted storybook swept hair crown
    hair_rings = [
        (0.95, 0.245, 0.235, 0.0, 0.015),
        (1.04, 0.255, 0.245, 0.0, 0.01),
        (1.12, 0.21, 0.20, 0.0, 0.0),
        (1.17, 0.11, 0.11, 0.0, 0.0),
    ]
    meshes["rowan_hair_crown"] = (make_loft(hair_rings, sides=8, phase=math.pi / 8), HAIR, None)
    meshes["rowan_swept_lock_-1"] = (
        make_beveled_box(-0.10, 0.99, -0.19, 0.14, 0.09, 0.09, rot_z=0.28, rot_y=0.25, taper_top=0.7),
        HAIR,
        None,
    )
    meshes["rowan_swept_lock_1"] = (
        make_beveled_box(0.09, 0.995, -0.195, 0.15, 0.08, 0.085, rot_z=-0.22, rot_y=-0.2, taper_top=0.75),
        HAIR,
        None,
    )

    # ---------------- TORSO (primary tunic + faceted cloak/belt/satchel/hatchet) ----------------
    tunic_rings = [
        (0.28, 0.245, 0.165, 0.0, 0.0),  # flared tunic hem
        (0.41, 0.205, 0.140, 0.0, 0.0),  # cinched waist
        (0.56, 0.245, 0.160, 0.0, 0.0),  # chest
        (0.66, 0.225, 0.145, 0.0, 0.0),  # shoulders
    ]
    meshes["rowan_tunic_body"] = (make_loft(tunic_rings, sides=8, phase=math.pi / 8), TUNIC, None)

    # Terracotta-red wool shoulder mantle + folded hood + geometric back cape
    mantle_rings = [
        (0.56, 0.275, 0.185, 0.0, 0.015),
        (0.64, 0.265, 0.180, 0.0, 0.015),
        (0.685, 0.175, 0.145, 0.0, 0.01),
    ]
    meshes["rowan_cape_mantle"] = (make_loft(mantle_rings, sides=8, phase=math.pi / 8), CAPE, None)
    meshes["rowan_cape_back"] = (make_faceted_cape(), CAPE, None)
    # Folded hood resting behind the neck (+Z)
    meshes["rowan_cape_hood"] = (
        make_beveled_box(0.0, 0.69, 0.165, 0.28, 0.14, 0.16, rot_x=0.35, taper_top=0.75),
        CAPE_TRIM,
        None,
    )
    # Hammered brass shoulder clasp (front right collarbone)
    meshes["rowan_brass_clasp"] = (
        make_beveled_box(0.115, 0.615, -0.175, 0.08, 0.08, 0.036, rot_z=math.pi / 4, taper_top=0.75),
        BRASS,
        None,
    )
    # Oak leather waist belt + brass buckle
    belt_rings = [
        (0.385, 0.224, 0.156, 0.0, 0.0),
        (0.448, 0.222, 0.154, 0.0, 0.0),
    ]
    meshes["rowan_belt_strap"] = (make_loft(belt_rings, sides=8, phase=math.pi / 8), LEATHER, None)
    meshes["rowan_belt_buckle"] = (
        make_beveled_box(0.0, 0.416, -0.162, 0.095, 0.08, 0.036, taper_top=0.9),
        BRASS,
        None,
    )
    # Leather satchel at left hip (-X)
    meshes["rowan_satchel"] = (
        make_beveled_box(-0.255, 0.36, 0.025, 0.105, 0.14, 0.14, rot_z=0.12, taper_top=0.88),
        LEATHER,
        None,
    )
    meshes["rowan_satchel_clasp"] = (
        make_beveled_box(-0.31, 0.355, 0.025, 0.028, 0.04, 0.04),
        BRASS,
        None,
    )
    # Woodcutter hatchet tucked at right hip (+X)
    meshes["rowan_hatchet_handle"] = (
        make_beveled_box(0.255, 0.35, -0.025, 0.036, 0.25, 0.036, rot_x=-0.38, rot_z=-0.14),
        OAK,
        None,
    )
    meshes["rowan_hatchet_head"] = (
        make_beveled_box(0.268, 0.44, -0.075, 0.032, 0.085, 0.11, rot_x=-0.38, rot_z=-0.14, taper_top=0.68),
        IRON,
        None,
    )

    # ---------------- ARMS & HANDS ----------------
    # FIGURE.arm: x=±0.32, y=0.52, armMesh.y=-0.1 -> arm center y=0.42; hand y=0.26
    for side in (-1, 1):
        ax = side * 0.31
        sleeve_rings = [
            (0.30, 0.056, 0.056, ax, 0.0),
            (0.45, 0.068, 0.068, ax, 0.0),
            (0.605, 0.080, 0.080, ax, 0.0),
        ]
        meshes[f"rowan_sleeve_{side}"] = (make_loft(sleeve_rings, sides=6), TUNIC, None)
        cuff_rings = [
            (0.29, 0.064, 0.064, ax, 0.0),
            (0.34, 0.068, 0.068, ax, 0.0),
        ]
        meshes[f"rowan_cuff_{side}"] = (make_loft(cuff_rings, sides=6), LEATHER, None)
        # Faceted mitten hand + asymmetric thumb
        meshes[f"rowan_palm_{side}"] = (
            make_beveled_box(ax, 0.255, 0.0, 0.095, 0.095, 0.095, taper_top=0.85),
            SKIN,
            None,
        )
        meshes[f"rowan_thumb_{side}"] = (
            make_beveled_box(ax - side * 0.045, 0.26, -0.042, 0.036, 0.046, 0.042, rot_z=side * 0.3),
            SKIN,
            None,
        )

    # ---------------- LEGS & BOOTS ----------------
    # FIGURE.leg: x=±0.11, y=0.19; FIGURE.foot: x=±0.11, y=0.04, z=0.02
    for side in (-1, 1):
        lx = side * 0.115
        leg_rings = [
            (0.11, 0.072, 0.078, lx, 0.0),
            (0.29, 0.086, 0.090, lx, 0.0),
        ]
        meshes[f"rowan_trouser_{side}"] = (make_loft(leg_rings, sides=6), TROUSER, None)
        # Chunky faceted boot + dark sole + cuff
        meshes[f"rowan_boot_{side}"] = (
            make_beveled_box(lx, 0.065, -0.025, 0.145, 0.105, 0.21, taper_top=0.82),
            BOOT,
            None,
        )
        meshes[f"rowan_sole_{side}"] = (
            make_beveled_box(lx, 0.016, -0.025, 0.155, 0.032, 0.225, taper_top=0.95),
            SOLE,
            None,
        )
        meshes[f"rowan_boot_cuff_{side}"] = (
            make_loft([(0.105, 0.092, 0.098, lx, 0.0), (0.16, 0.10, 0.106, lx, 0.0)], sides=6),
            BOOT_CUFF,
            None,
        )

    return meshes


def write_glb(out_path: str, meshes: Dict[str, Tuple[List[Tri], str, str | None]]) -> Tuple[int, int]:
    """Pack flat-shaded meshes into a valid binary glTF 2.0 (.glb) file."""
    bin_chunks = bytearray()
    buffer_views: List[dict] = []
    accessors: List[dict] = []
    gltf_meshes: List[dict] = []
    materials: List[dict] = []
    mat_index: Dict[str, int] = {}
    nodes: List[dict] = []
    root_children: List[int] = []
    head_children: List[int] = []

    def get_mat(hex_color: str) -> int:
        if hex_color not in mat_index:
            mat_index[hex_color] = len(materials)
            materials.append(
                {
                    "name": f"mat_{hex_color.lstrip('#')}",
                    "pbrMetallicRoughness": {
                        "baseColorFactor": hex_to_linear_rgba(hex_color),
                        "metallicFactor": 0.25 if hex_color in ("#d4a84f", "#7c858d") else 0.0,
                        "roughnessFactor": 0.45 if hex_color in ("#d4a84f", "#7c858d") else 0.88,
                    },
                }
            )
        return mat_index[hex_color]

    total_tris = 0
    # Reserve node 0 for rowan_head group (at origin so world coords stay clean)
    nodes.append({"name": "rowan_head", "children": head_children})
    root_children.append(0)

    for name, (tris, color, parent) in meshes.items():
        if not tris:
            continue
        total_tris += len(tris)
        pos_data = bytearray()
        nrm_data = bytearray()
        min_p = [1e9, 1e9, 1e9]
        max_p = [-1e9, -1e9, -1e9]
        for a, b, c in tris:
            n = v_norm(v_cross(v_sub(b, a), v_sub(c, a)))
            for p in (a, b, c):
                pos_data.extend(struct.pack("<fff", p[0], p[1], p[2]))
                nrm_data.extend(struct.pack("<fff", n[0], n[1], n[2]))
                for k in range(3):
                    if p[k] < min_p[k]:
                        min_p[k] = p[k]
                    if p[k] > max_p[k]:
                        max_p[k] = p[k]

        vcount = len(tris) * 3
        pos_offset = len(bin_chunks)
        bin_chunks.extend(pos_data)
        pos_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": pos_offset, "byteLength": len(pos_data), "target": 34962})
        pos_acc = len(accessors)
        accessors.append(
            {
                "bufferView": pos_bv,
                "componentType": 5126,
                "count": vcount,
                "type": "VEC3",
                "min": min_p,
                "max": max_p,
            }
        )

        nrm_offset = len(bin_chunks)
        bin_chunks.extend(nrm_data)
        nrm_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": nrm_offset, "byteLength": len(nrm_data), "target": 34962})
        nrm_acc = len(accessors)
        accessors.append({"bufferView": nrm_bv, "componentType": 5126, "count": vcount, "type": "VEC3"})

        mesh_idx = len(gltf_meshes)
        gltf_meshes.append(
            {
                "name": name,
                "primitives": [{"attributes": {"POSITION": pos_acc, "NORMAL": nrm_acc}, "material": get_mat(color)}],
            }
        )

        node_idx = len(nodes)
        nodes.append({"name": name, "mesh": mesh_idx})
        if parent == "rowan_head":
            head_children.append(node_idx)
        else:
            root_children.append(node_idx)

    # Pad binary chunk to 4 bytes
    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf = {
        "asset": {"version": "2.0", "generator": "emberhall-faceted-storybook-builder"},
        "scene": 0,
        "scenes": [{"name": "Scene", "nodes": root_children}],
        "nodes": nodes,
        "meshes": gltf_meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_chunks)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total_len))
        f.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        f.write(json_bytes)
        f.write(struct.pack("<I4s", len(bin_chunks), b"BIN\x00"))
        f.write(bin_chunks)

    return total_tris, len(nodes)


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(root, "public", "art", "character-reimagined", "rowan.glb")
    meshes = build_character_meshes()
    tris, ncount = write_glb(out, meshes)
    size_kb = os.path.getsize(out) / 1024.0
    print(f"Wrote {out}: {ncount} nodes, {tris} triangles, {size_kb:.1f} KB")
