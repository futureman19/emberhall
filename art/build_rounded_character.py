#!/usr/bin/env python3
"""Generate Emberhall's detailed, rounded storybook character as a smooth+crisp GLB.

Writes directly to public/art/character-reimagined/rowan.glb using the exact
node naming and FIGURE/HAIR anchor conventions expected by rowan-character-data.ts.
Pure Python stdlib — zero external dependencies.
"""
from __future__ import annotations

import json
import math
import os
import struct
from collections import defaultdict
from typing import Dict, List, Sequence, Tuple

Vec3 = Tuple[float, float, float]
Tri = Tuple[Vec3, Vec3, Vec3]


def v_add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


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


def xform_pt(p: Vec3, cx: float, cy: float, cz: float, rx: float = 0.0, ry: float = 0.0, rz: float = 0.0) -> Vec3:
    x, y, z = p
    if rx:
        c, s = math.cos(rx), math.sin(rx)
        y, z = y * c - z * s, y * s + z * c
    if ry:
        c, s = math.cos(ry), math.sin(ry)
        x, z = x * c + z * s, -x * s + z * c
    if rz:
        c, s = math.cos(rz), math.sin(rz)
        x, y = x * c - y * s, x * s + y * c
    return (x + cx, y + cy, z + cz)


def make_loft(
    rings: Sequence[Tuple[float, float, float, float, float]],
    sides: int = 16,
    phase: float = 0.0,
    cap_bottom: bool = True,
    cap_top: bool = True,
) -> List[Tri]:
    """Build a smoothly rounded lofted tube from rings of (y, rx, rz, cx, cz)."""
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


def make_ellipsoid(
    cx: float,
    cy: float,
    cz: float,
    rx: float,
    ry: float,
    rz: float,
    lat_rings: int = 8,
    lon_sides: int = 16,
    chin_taper: float = 0.0,
    cheek_puff: float = 0.0,
    rot_x: float = 0.0,
    rot_y: float = 0.0,
    rot_z: float = 0.0,
) -> List[Tri]:
    """Smoothly rounded ellipsoid with optional stylized cheek puff & chin taper."""
    ring_verts: List[List[Vec3]] = []
    for i in range(1, lat_rings + 1):
        t = i / (lat_rings + 1)
        phi = -math.pi * 0.5 + t * math.pi
        sp, cp = math.sin(phi), math.cos(phi)
        y = sp * ry
        taper = 1.0 - chin_taper * max(0.0, -sp)
        puff = 1.0 + cheek_puff * math.exp(-((sp + 0.18) ** 2) / 0.12)
        pts: List[Vec3] = []
        for s in range(lon_sides):
            ang = (2.0 * math.pi * s) / lon_sides
            px = math.cos(ang) * rx * cp * taper * puff
            pz = math.sin(ang) * rz * cp * taper
            pts.append(xform_pt((px, y, pz), cx, cy, cz, rot_x, rot_y, rot_z))
        ring_verts.append(pts)

    tris: List[Tri] = []
    for r in range(len(ring_verts) - 1):
        a = ring_verts[r]
        b = ring_verts[r + 1]
        for i in range(lon_sides):
            j = (i + 1) % lon_sides
            tris.append((a[i], b[i], b[j]))
            tris.append((a[i], b[j], a[j]))

    bot = xform_pt((0.0, -ry, 0.0), cx, cy, cz, rot_x, rot_y, rot_z)
    top = xform_pt((0.0, ry, 0.0), cx, cy, cz, rot_x, rot_y, rot_z)
    for i in range(lon_sides):
        j = (i + 1) % lon_sides
        tris.append((bot, ring_verts[0][i], ring_verts[0][j]))
        tris.append((top, ring_verts[-1][j], ring_verts[-1][i]))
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
    """Crisp beveled box for buckles, clasps, hatchet blade, soles."""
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
    v = [xform_pt(p, cx, cy, cz, rot_x, rot_y, rot_z) for p in raw]
    faces = [
        (0, 1, 2, 3),
        (4, 7, 6, 5),
        (0, 4, 5, 1),
        (2, 6, 7, 3),
        (0, 3, 7, 4),
        (1, 5, 6, 2),
    ]
    tris: List[Tri] = []
    for a, b, c, d in faces:
        tris.append((v[a], v[b], v[c]))
        tris.append((v[a], v[c], v[d]))
    return tris


def make_draped_cape() -> List[Tri]:
    """Softly rounded, multi-fold draped terracotta wool cape on the back (+Z)."""
    rows = [
        (0.655, 0.215, 0.130, 0.102, 0.00),
        (0.580, 0.232, 0.155, 0.128, 0.01),
        (0.490, 0.248, 0.178, 0.150, 0.022),
        (0.390, 0.262, 0.196, 0.168, 0.036),
        (0.285, 0.275, 0.212, 0.184, 0.052),
    ]
    cols = 9
    outer: List[List[Vec3]] = []
    inner: List[List[Vec3]] = []
    for r_idx, (y, hw, zo, zi, drop) in enumerate(rows):
        o_row: List[Vec3] = []
        i_row: List[Vec3] = []
        fold_amp = 0.004 + 0.003 * r_idx
        for c in range(cols):
            u = -1.0 + 2.0 * (c / (cols - 1))
            x = u * hw
            curve = (1.0 - u * u) * 0.055
            fold = math.cos(u * math.pi * 2.0) * fold_amp
            yy = y - (1.0 - u * u) * drop
            o_row.append((x, yy, zo + curve + fold))
            i_row.append((x * 0.96, yy + 0.004, zi + curve + fold))
        outer.append(o_row)
        inner.append(i_row)

    tris: List[Tri] = []
    for r in range(len(rows) - 1):
        for c in range(cols - 1):
            a, b, d, e = outer[r][c], outer[r][c + 1], outer[r + 1][c], outer[r + 1][c + 1]
            tris.append((a, d, e))
            tris.append((a, e, b))
            ia, ib, id_, ie = inner[r][c], inner[r][c + 1], inner[r + 1][c], inner[r + 1][c + 1]
            tris.append((ia, ie, id_))
            tris.append((ia, ib, ie))
    for c in range(cols - 1):
        a, b = outer[-1][c], outer[-1][c + 1]
        ia, ib = inner[-1][c], inner[-1][c + 1]
        tris.append((a, ia, ib))
        tris.append((a, ib, b))
    for r in range(len(rows) - 1):
        tris.append((outer[r][0], inner[r][0], inner[r + 1][0]))
        tris.append((outer[r][0], inner[r + 1][0], outer[r + 1][0]))
        tris.append((outer[r][-1], outer[r + 1][-1], inner[r + 1][-1]))
        tris.append((outer[r][-1], inner[r + 1][-1], inner[r][-1]))
    return tris


def make_rounded_boot(lx: float) -> List[Tri]:
    """Sculpted rounded adventurer boot with ankle shaft and rounded toe cap."""
    shaft = make_loft(
        [
            (0.032, 0.072, 0.082, lx, 0.005),
            (0.075, 0.075, 0.085, lx, 0.002),
            (0.125, 0.080, 0.088, lx, 0.0),
        ],
        sides=12,
    )
    toe = make_ellipsoid(lx, 0.062, -0.055, 0.074, 0.048, 0.095, lat_rings=5, lon_sides=12)
    return shaft + toe


def build_character_meshes() -> Dict[str, Tuple[List[Tri], str, str | None, bool]]:
    """Return {node_name: (tris, hex_color, parent_name_or_None, smooth)}."""
    meshes: Dict[str, Tuple[List[Tri], str, str | None, bool]] = {}

    SKIN = "#ecc4a0"
    CHEEK = "#df9482"
    TUNIC = "#5f7447"
    LINEN = "#efe4ce"
    HEM_TRIM = "#c9a36a"
    TROUSER = "#5c5045"
    BOOT = "#7a5032"
    BOOT_CUFF = "#9d6c45"
    SOLE = "#38261a"
    CAPE = "#b4523c"
    CAPE_TRIM = "#913d2b"
    BRASS = "#e5b85c"
    LEATHER = "#6e462a"
    LEATHER_DARK = "#4f311d"
    IRON = "#939fa8"
    OAK = "#855b3a"
    EYE = "#221a17"
    EYE_SHINE = "#fffaf0"
    HAIR = "#5c3b24"

    # ---------------- HEAD ----------------
    meshes["rowan_face"] = (
        make_ellipsoid(0.0, 0.88, 0.0, 0.228, 0.218, 0.212, lat_rings=8, lon_sides=16, chin_taper=0.16, cheek_puff=0.06),
        SKIN,
        "rowan_head",
        True,
    )
    meshes["rowan_neck"] = (
        make_loft([(0.63, 0.084, 0.084, 0.0, 0.0), (0.72, 0.076, 0.076, 0.0, 0.0)], sides=12),
        SKIN,
        "rowan_head",
        True,
    )
    meshes["rowan_nose"] = (
        make_ellipsoid(0.0, 0.862, -0.215, 0.028, 0.025, 0.028, lat_rings=4, lon_sides=10),
        SKIN,
        "rowan_head",
        True,
    )
    meshes["rowan_smile_1"] = (
        make_ellipsoid(0.0, 0.805, -0.198, 0.042, 0.011, 0.016, lat_rings=3, lon_sides=8),
        CHEEK,
        "rowan_head",
        True,
    )
    for side in (-1, 1):
        meshes[f"rowan_ear_{side}"] = (
            make_ellipsoid(side * 0.224, 0.868, 0.0, 0.036, 0.052, 0.032, lat_rings=5, lon_sides=10, rot_z=side * -0.12),
            SKIN,
            "rowan_head",
            True,
        )
        meshes[f"rowan_ear_inner_{side}"] = (
            make_ellipsoid(side * 0.232, 0.866, -0.008, 0.018, 0.030, 0.018, lat_rings=4, lon_sides=8),
            SKIN,
            "rowan_head",
            True,
        )
        meshes[f"rowan_cheek_{side}"] = (
            make_ellipsoid(side * 0.122, 0.835, -0.175, 0.034, 0.020, 0.018, lat_rings=3, lon_sides=8),
            CHEEK,
            "rowan_head",
            True,
        )
        meshes[f"rowan_eye_{side}"] = (
            make_ellipsoid(side * 0.078, 0.892, -0.196, 0.026, 0.034, 0.018, lat_rings=5, lon_sides=10),
            EYE,
            "rowan_head",
            True,
        )
        meshes[f"rowan_eye_shine_{side}"] = (
            make_ellipsoid(side * 0.070, 0.904, -0.210, 0.009, 0.011, 0.008, lat_rings=3, lon_sides=8),
            EYE_SHINE,
            "rowan_head",
            True,
        )
        meshes[f"rowan_expressive_brow_{side}"] = (
            make_ellipsoid(side * 0.080, 0.946, -0.196, 0.036, 0.011, 0.014, lat_rings=3, lon_sides=8, rot_z=side * -0.12),
            HAIR,
            "rowan_head",
            True,
        )

    # ---------------- HAIR CAP ----------------
    hair_rings = [
        (0.89, 0.244, 0.234, 0.0, 0.018),
        (0.96, 0.256, 0.246, 0.0, 0.014),
        (1.04, 0.252, 0.242, 0.0, 0.008),
        (1.11, 0.214, 0.206, 0.0, 0.002),
        (1.16, 0.140, 0.136, 0.0, 0.0),
        (1.185, 0.060, 0.060, 0.0, 0.0),
    ]
    meshes["rowan_hair_crown"] = (make_loft(hair_rings, sides=16), HAIR, None, True)
    meshes["rowan_swept_lock_-1"] = (
        make_ellipsoid(-0.105, 0.995, -0.185, 0.095, 0.058, 0.065, lat_rings=5, lon_sides=10, rot_z=0.28, rot_y=0.25),
        HAIR,
        None,
        True,
    )
    meshes["rowan_swept_lock_1"] = (
        make_ellipsoid(0.095, 1.000, -0.190, 0.100, 0.054, 0.062, lat_rings=5, lon_sides=10, rot_z=-0.22, rot_y=-0.2),
        HAIR,
        None,
        True,
    )
    meshes["rowan_swept_lock_mid"] = (
        make_ellipsoid(-0.005, 1.025, -0.205, 0.085, 0.048, 0.055, lat_rings=4, lon_sides=10, rot_x=0.18),
        HAIR,
        None,
        True,
    )

    # ---------------- TORSO ----------------
    tunic_rings = [
        (0.275, 0.248, 0.170, 0.0, 0.0),
        (0.340, 0.226, 0.156, 0.0, 0.0),
        (0.415, 0.205, 0.142, 0.0, 0.0),
        (0.505, 0.236, 0.158, 0.0, 0.0),
        (0.595, 0.246, 0.162, 0.0, 0.0),
        (0.660, 0.218, 0.146, 0.0, 0.0),
    ]
    meshes["rowan_tunic_body"] = (make_loft(tunic_rings, sides=16), TUNIC, None, True)

    collar_rings = [
        (0.635, 0.135, 0.125, 0.0, -0.015),
        (0.675, 0.118, 0.112, 0.0, -0.010),
    ]
    meshes["rowan_collar_linen"] = (make_loft(collar_rings, sides=14), LINEN, None, True)
    meshes["rowan_tunic_hem"] = (
        make_loft([(0.272, 0.252, 0.174, 0.0, 0.0), (0.294, 0.246, 0.170, 0.0, 0.0)], sides=16),
        HEM_TRIM,
        None,
        True,
    )
    for k, ly in enumerate((0.565, 0.530, 0.495)):
        meshes[f"rowan_lace_{k}"] = (
            make_beveled_box(0.0, ly, -0.160, 0.056, 0.014, 0.018),
            LINEN,
            None,
            False,
        )

    mantle_rings = [
        (0.565, 0.270, 0.184, 0.0, 0.012),
        (0.625, 0.264, 0.180, 0.0, 0.012),
        (0.672, 0.215, 0.160, 0.0, 0.010),
        (0.692, 0.155, 0.135, 0.0, 0.008),
    ]
    meshes["rowan_cape_mantle"] = (make_loft(mantle_rings, sides=16), CAPE, None, True)
    meshes["rowan_cape_back"] = (make_draped_cape(), CAPE, None, True)
    meshes["rowan_cape_hood"] = (
        make_ellipsoid(0.0, 0.695, 0.160, 0.165, 0.085, 0.105, lat_rings=6, lon_sides=14, rot_x=0.25),
        CAPE_TRIM,
        None,
        True,
    )
    meshes["rowan_brass_clasp"] = (
        make_ellipsoid(0.118, 0.618, -0.174, 0.042, 0.042, 0.018, lat_rings=4, lon_sides=10),
        BRASS,
        None,
        False,
    )

    belt_rings = [
        (0.384, 0.222, 0.156, 0.0, 0.0),
        (0.415, 0.226, 0.160, 0.0, 0.0),
        (0.448, 0.222, 0.156, 0.0, 0.0),
    ]
    meshes["rowan_belt_strap"] = (make_loft(belt_rings, sides=16), LEATHER, None, True)
    meshes["rowan_belt_buckle"] = (
        make_beveled_box(0.0, 0.416, -0.164, 0.092, 0.078, 0.032, taper_top=0.92),
        BRASS,
        None,
        False,
    )
    meshes["rowan_cross_strap"] = (
        make_beveled_box(0.0, 0.52, -0.158, 0.042, 0.30, 0.022, rot_z=-0.62),
        LEATHER_DARK,
        None,
        False,
    )

    meshes["rowan_satchel"] = (
        make_ellipsoid(-0.255, 0.355, 0.025, 0.062, 0.082, 0.078, lat_rings=6, lon_sides=12, rot_z=0.12),
        LEATHER,
        None,
        True,
    )
    meshes["rowan_satchel_flap"] = (
        make_ellipsoid(-0.268, 0.388, 0.025, 0.056, 0.042, 0.074, lat_rings=4, lon_sides=10, rot_z=0.12),
        LEATHER_DARK,
        None,
        True,
    )
    meshes["rowan_satchel_clasp"] = (
        make_beveled_box(-0.316, 0.362, 0.025, 0.024, 0.036, 0.036),
        BRASS,
        None,
        False,
    )

    meshes["rowan_hatchet_handle"] = (
        make_beveled_box(0.255, 0.35, -0.025, 0.034, 0.25, 0.034, rot_x=-0.38, rot_z=-0.14),
        OAK,
        None,
        False,
    )
    meshes["rowan_hatchet_head"] = (
        make_beveled_box(0.268, 0.44, -0.075, 0.030, 0.085, 0.112, rot_x=-0.38, rot_z=-0.14, taper_top=0.68),
        IRON,
        None,
        False,
    )

    # ---------------- ARMS & HANDS ----------------
    for side in (-1, 1):
        ax = side * 0.312
        sleeve_rings = [
            (0.300, 0.056, 0.056, ax, 0.0),
            (0.390, 0.064, 0.064, ax, 0.0),
            (0.510, 0.074, 0.074, ax, 0.0),
            (0.585, 0.082, 0.082, ax, 0.0),
            (0.608, 0.068, 0.068, ax, 0.0),
        ]
        meshes[f"rowan_sleeve_{side}"] = (make_loft(sleeve_rings, sides=12), TUNIC, None, True)
        cuff_rings = [
            (0.292, 0.064, 0.064, ax, 0.0),
            (0.320, 0.070, 0.070, ax, 0.0),
            (0.348, 0.066, 0.066, ax, 0.0),
        ]
        meshes[f"rowan_cuff_{side}"] = (make_loft(cuff_rings, sides=12), LEATHER, None, True)
        meshes[f"rowan_palm_{side}"] = (
            make_ellipsoid(ax, 0.258, 0.0, 0.054, 0.056, 0.054, lat_rings=6, lon_sides=12),
            SKIN,
            None,
            True,
        )
        meshes[f"rowan_thumb_{side}"] = (
            make_ellipsoid(ax - side * 0.044, 0.262, -0.036, 0.022, 0.028, 0.024, lat_rings=4, lon_sides=8, rot_z=side * 0.3),
            SKIN,
            None,
            True,
        )

    # ---------------- LEGS & BOOTS ----------------
    for side in (-1, 1):
        lx = side * 0.115
        leg_rings = [
            (0.115, 0.072, 0.078, lx, 0.0),
            (0.205, 0.080, 0.085, lx, 0.0),
            (0.295, 0.086, 0.090, lx, 0.0),
        ]
        meshes[f"rowan_trouser_{side}"] = (make_loft(leg_rings, sides=12), TROUSER, None, True)
        meshes[f"rowan_boot_{side}"] = (make_rounded_boot(lx), BOOT, None, True)
        meshes[f"rowan_sole_{side}"] = (
            make_beveled_box(lx, 0.016, -0.028, 0.152, 0.032, 0.228, taper_top=0.94),
            SOLE,
            None,
            False,
        )
        meshes[f"rowan_boot_cuff_{side}"] = (
            make_loft(
                [
                    (0.105, 0.090, 0.096, lx, 0.0),
                    (0.135, 0.098, 0.104, lx, 0.0),
                    (0.162, 0.094, 0.100, lx, 0.0),
                ],
                sides=12,
            ),
            BOOT_CUFF,
            None,
            True,
        )

    return meshes


def compute_smooth_normals(tris: Sequence[Tri]) -> List[Tuple[Vec3, Vec3, Vec3]]:
    """Average face normals across shared vertex positions for smooth rounded shading."""
    accum: Dict[Tuple[int, int, int], Vec3] = defaultdict(lambda: (0.0, 0.0, 0.0))

    def key(p: Vec3) -> Tuple[int, int, int]:
        return (round(p[0] * 10000), round(p[1] * 10000), round(p[2] * 10000))

    for a, b, c in tris:
        n = v_cross(v_sub(b, a), v_sub(c, a))
        for p in (a, b, c):
            k = key(p)
            accum[k] = v_add(accum[k], n)

    normed = {k: v_norm(v) for k, v in accum.items()}
    return [(normed[key(a)], normed[key(b)], normed[key(c)]) for a, b, c in tris]


def write_glb(out_path: str, meshes: Dict[str, Tuple[List[Tri], str, str | None, bool]]) -> Tuple[int, int]:
    """Pack smooth + crisp meshes into a valid binary glTF 2.0 (.glb) file."""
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
            is_metal = hex_color in ("#e5b85c", "#939fa8")
            is_gloss = hex_color in ("#221a17", "#fffaf0")
            materials.append(
                {
                    "name": f"mat_{hex_color.lstrip('#')}",
                    "pbrMetallicRoughness": {
                        "baseColorFactor": hex_to_linear_rgba(hex_color),
                        "metallicFactor": 0.35 if is_metal else 0.0,
                        "roughnessFactor": 0.25 if is_gloss else (0.42 if is_metal else 0.82),
                    },
                }
            )
        return mat_index[hex_color]

    total_tris = 0
    nodes.append({"name": "rowan_head", "children": head_children})
    root_children.append(0)

    for name, (tris, color, parent, smooth) in meshes.items():
        if not tris:
            continue
        total_tris += len(tris)
        pos_data = bytearray()
        nrm_data = bytearray()
        min_p = [1e9, 1e9, 1e9]
        max_p = [-1e9, -1e9, -1e9]

        smooth_nrms = compute_smooth_normals(tris) if smooth else None
        for idx, (a, b, c) in enumerate(tris):
            if smooth_nrms is not None:
                na, nb, nc = smooth_nrms[idx]
            else:
                fn = v_norm(v_cross(v_sub(b, a), v_sub(c, a)))
                na = nb = nc = fn
            for p, n in ((a, na), (b, nb), (c, nc)):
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

    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf = {
        "asset": {"version": "2.0", "generator": "emberhall-rounded-storybook-builder"},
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
