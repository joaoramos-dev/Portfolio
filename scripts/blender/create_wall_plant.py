"""
create_wall_plant.py - Golden pothos (Epipremnum aureum, "jiboia") on a wall shelf.

Builds assets/source/models/wall_plant.glb from code: no downloaded assets. Run from the
repository root (Blender 5.2 or newer):
    blender --background --factory-startup --python-exit-code 1 --python scripts/blender/create_wall_plant.py -- --glb-output assets/source/models/wall_plant.glb

The plant hangs in the top-right corner of the wall, above and to the right of the CRT.
Coordinates below are the app's three.js world metres (x away from the wall, y up, z to the
LEFT on screen); t2b() converts to Blender on export.

Botanical reference (cultivar descriptions in US plant patents PP20930 and PP35450 and the
UF/IFAS publication EP441): alternate leaves, ovate with a cordate base and an acuminate
tip, 5-12 cm long in the trailing juvenile form, petiole about as long as the blade,
internodes 4-6 cm, stems 2-6 mm thick.

Two meshes, so two draw calls in the app:
    WallPlantLeaves  curved blades, one 2 x 2 atlas (colour + normal) painted here with numpy
    WallPlantParts   stems, petioles, pot, soil and shelf, coloured per vertex
Their baked light is stored per vertex by bake_lightmap.py.
"""

import argparse
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

SEED = 2217
WALL_X = -0.225  # BACKDROP_WALL.position[0] in src/config/scene.js
UP = Vector((0.0, 1.0, 0.0))
OUT = Vector((1.0, 0.0, 0.0))
LEFT = Vector((0.0, 0.0, 1.0))

# Shelf: a board on two brackets. Only the vines reach the desktop view; the narrow mobile view
# is wide enough to show the shelf and the pot.
SHELF = {"top": 2.17, "thickness": 0.02, "depth": 0.15, "z": (-0.50, 0.17)}
POT = {"x": WALL_X + 0.078, "z": -0.17, "height": 0.135, "bottom": 0.048, "top": 0.066, "rim": 0.006}

# Vines: where each one drops over the shelf edge (z) and how low it hangs (y). Right is
# negative z. Left of z = 0.11 they must stay above the monitor (top at y = 1.486).
VINES = [
    # (z at the edge, lowest y)
    (0.15, 1.72), (0.085, 1.585), (0.02, 1.665), (-0.045, 1.49), (-0.10, 1.60),
    (-0.15, 1.385), (-0.20, 1.52), (-0.255, 1.34), (-0.30, 1.45),
    (-0.35, 1.245), (-0.405, 1.40), (-0.465, 1.53),
]
INTERNODE = (0.040, 0.058)
LEAF_LENGTH = (0.058, 0.098)
STEM_RADIUS = (0.0026, 0.0014)

TILE = 512  # px per leaf tile; the atlas is 2 x 2 tiles
# Per tile: amount of cream variegation and how yellow the green is.
LEAF_TILES = [
    {"variegation": 0.10, "yellow": 0.10},
    {"variegation": 0.30, "yellow": 0.25},
    {"variegation": 0.52, "yellow": 0.35},
    {"variegation": 0.04, "yellow": 0.75},  # young leaf: plain lime green
]
TILE_WEIGHTS = (0.42, 0.30, 0.16, 0.12)

# Half outline of a unit blade, from the sinus where the petiole joins (0, 0) around the basal
# lobe to the tip (0, 1).
OUTLINE = [(0.0, 0.0), (0.10, -0.085), (0.24, -0.105), (0.355, -0.03), (0.41, 0.12), (0.40, 0.30),
           (0.34, 0.50), (0.245, 0.69), (0.13, 0.85), (0.042, 0.955), (0.0, 1.0)]
VEINS = 8  # lateral veins per side


def t2b(p):
    return (p[0], -p[2], p[1])


def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(x):
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 0.0), 1 / 2.4) - 0.055)


def rgb(r, g, b):
    """sRGB 0-255 -> linear."""
    return srgb_to_linear(np.array([r, g, b]) / 255.0)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


# --- blade shape ---------------------------------------------------------------------------

def outline(t):
    """Point on the half outline at t in [0, 1] (uniform Catmull-Rom through OUTLINE)."""
    pts = np.array(OUTLINE)
    pts = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    f = np.clip(np.asarray(t, dtype=np.float64), 0.0, 1.0) * (len(OUTLINE) - 1)
    i = np.minimum(np.floor(f).astype(int), len(OUTLINE) - 2)
    u = (f - i)[..., None]
    p0, p1, p2, p3 = pts[i], pts[i + 1], pts[i + 2], pts[i + 3]
    return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3)


def blade_point(s, t):
    """Flat blade coordinates: t runs from base to tip, s from the midrib (0) to the edge (1).

    Lines of constant t are the lateral veins, which leave the midrib and sweep forward.
    """
    edge = outline(t)
    s, t = np.asarray(s, dtype=np.float64), np.asarray(t, dtype=np.float64)
    rib = 0.94 * t ** 1.55 + 0.06 * t
    return edge[..., 0] * s, rib + (edge[..., 1] - rib) * s ** 1.25


# --- leaf atlas ----------------------------------------------------------------------------

def value_noise(x, y, seed):
    """Smooth value noise in [0, 1] on arrays x, y."""
    table = np.random.default_rng(seed).random((64, 64))
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = table[xi % 64, yi % 64], table[(xi + 1) % 64, yi % 64]
    c, d = table[xi % 64, (yi + 1) % 64], table[(xi + 1) % 64, (yi + 1) % 64]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


# The blade fits a tile with a margin: tile u = 0.5 + x * SCALE, v = BASE + y * SCALE.
BLADE_SCALE = 0.84
BLADE_BASE = 0.12


def tile_fields():
    """Per-pixel blade coordinates of a tile: (s, t, side), with the edge texels dilated."""
    s, t, side = np.zeros((TILE, TILE)), np.zeros((TILE, TILE)), np.zeros((TILE, TILE))
    covered = np.zeros((TILE, TILE), dtype=bool)
    ss, tt = np.meshgrid(np.linspace(0, 1, 900), np.linspace(0, 1, 2600), indexing="ij")
    x, y = blade_point(ss, tt)
    row = np.clip(((BLADE_BASE + y * BLADE_SCALE) * TILE).astype(int), 0, TILE - 1)
    for sign in (1.0, -1.0):
        col = np.clip(((0.5 + sign * x * BLADE_SCALE) * TILE).astype(int), 0, TILE - 1)
        s[row, col], t[row, col], side[row, col], covered[row, col] = ss, tt, sign, True
    for _ in range(24):  # grow the border so mips and filtering never reach the background
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            grow = np.roll(covered, step, axis) & ~covered
            for field in (s, t, side):
                field[grow] = np.roll(field, step, axis)[grow]
            covered |= grow
    return s, t, side


def paint_tile(spec, seed):
    """(linear colour, tangent-space normal) of one leaf tile, bottom-up rows."""
    s, t, side = tile_fields()
    lane = np.where(side > 0, 0.0, 31.0)  # the two halves of a leaf are not mirror images
    phase = t * VEINS + 0.18 * (side > 0)
    vein_distance = np.abs(phase - np.round(phase)) / VEINS
    midrib = np.exp(-(s / 0.035) ** 2)
    lateral = np.exp(-(vein_distance / 0.0075) ** 2) * smoothstep(1.0, 0.55, s) * smoothstep(0.0, 0.08, t)

    deep, light = rgb(42, 74, 30), rgb(84, 118, 46)
    lime, cream, rib = rgb(132, 152, 58), rgb(206, 198, 118), rgb(142, 160, 84)
    mottling = 0.6 * value_noise(s * 5 + lane, t * 13, seed) + 0.4 * value_noise(s * 17 + lane, t * 41, seed + 1)
    color = deep + (light - deep) * (0.15 + 0.7 * mottling)[..., None]
    color += (lime - color) * (spec["yellow"] * (0.45 + 0.35 * mottling))[..., None]
    # Variegation: streaks that follow the lateral veins, in patches, ragged at their edges.
    patches = value_noise(s * 1.6 + lane, t * 4.2, seed + 2)
    streaks = value_noise(s * 2.6 + lane, t * 46, seed + 3)
    fine = value_noise(s * 9 + lane, t * 120, seed + 4)
    level = 0.50 * patches + 0.36 * streaks + 0.14 * fine
    threshold = 0.80 - 0.46 * spec["variegation"]
    mask = smoothstep(threshold, threshold + 0.07, level)
    color += (cream - color) * (mask * 0.85)[..., None]
    color += (rib - color) * (0.75 * midrib + 0.22 * lateral)[..., None]
    color *= (1.0 - 0.18 * smoothstep(0.93, 1.0, s))[..., None]

    # Relief in blade units: grooves over the veins, the blade slightly pillowed between them.
    pillow = np.abs(np.sin(np.pi * phase)) ** 0.7 * smoothstep(0.02, 0.2, s) * smoothstep(1.0, 0.6, s)
    height = 0.0058 * pillow - 0.010 * midrib - 0.0022 * lateral + 0.0011 * value_noise(s * 22 + lane, t * 70, seed + 5)
    gy, gx = np.gradient(height, 1.0 / (TILE * BLADE_SCALE))
    normal = np.stack([-gx, -gy, np.ones_like(gx)], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    return np.clip(color, 0.0, 1.0), normal


def make_image(name, pixels, is_data):
    h, w = pixels.shape[:2]
    image = bpy.data.images.new(name, w, h, alpha=False, is_data=is_data)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = pixels
    image.pixels.foreach_set(rgba.reshape(-1))
    image.update()
    image.pack()
    return image


def build_atlas():
    size = TILE * 2
    color, normal = np.zeros((size, size, 3)), np.zeros((size, size, 3))
    for index, spec in enumerate(LEAF_TILES):
        c, n = paint_tile(spec, SEED + 100 * index)
        row, col = (index // 2) * TILE, (index % 2) * TILE
        color[row:row + TILE, col:col + TILE] = c
        normal[row:row + TILE, col:col + TILE] = n
    return (make_image("WallPlant_Leaf_Colour", linear_to_srgb(color), False),
            make_image("WallPlant_Leaf_Normal", normal * 0.5 + 0.5, True))


# --- mesh buffers --------------------------------------------------------------------------

class Buffer:
    """Vertices (three.js metres), faces and one value per vertex (UV or colour)."""

    def __init__(self):
        self.verts, self.faces, self.data = [], [], []

    def add(self, verts, faces, data):
        base = len(self.verts)
        self.verts.extend(verts)
        self.faces.extend(tuple(base + i for i in face) for face in faces)
        self.data.extend(data)


def catmull_rom(points, spacing):
    """Resample a polyline as a smooth curve with about `spacing` metres between points."""
    pts = [points[0] * 2 - points[1], *points, points[-1] * 2 - points[-2]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1:i + 3]
        steps = max(1, round((p2 - p1).length / spacing))
        for k in range(steps):
            u = k / steps
            out.append(0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3))
    out.append(points[-1].copy())
    return out


def add_tube(buffer, points, radii, sides, color):
    """Tube along points; parallel-transported rings, pointed end cap."""
    tangent = (points[1] - points[0]).normalized()
    side = tangent.orthogonal().normalized()
    verts, faces = [], []
    for i, p in enumerate(points):
        tangent = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        side = (side - tangent * side.dot(tangent)).normalized()
        up = tangent.cross(side)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            verts.append(p + (side * math.cos(a) + up * math.sin(a)) * radii[i])
    for i in range(len(points) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    end, last = len(verts), (len(points) - 1) * sides
    verts.append(points[-1] + tangent * radii[-1])
    faces.extend((last + k, last + (k + 1) % sides, end) for k in range(sides))
    colors = color if isinstance(color, list) else [color] * len(points)
    buffer.add(verts, faces, [colors[i] for i in range(len(points)) for _ in range(sides)] + [colors[-1]])


def add_lathe(buffer, center, profile, sides, color):
    """Surface of revolution around the vertical axis; profile = [(radius, y)]."""
    verts = [center + Vector((r * math.cos(2 * math.pi * k / sides), y, r * math.sin(2 * math.pi * k / sides)))
             for r, y in profile for k in range(sides)]
    faces = [(i * sides + k, (i + 1) * sides + k, (i + 1) * sides + (k + 1) % sides, i * sides + (k + 1) % sides)
             for i in range(len(profile) - 1) for k in range(sides)]
    buffer.add(verts, faces, [color] * len(verts))


def add_box(buffer, low, high, cells, color):
    """Box with its own vertices per face (hard edges), split in cells for the vertex light."""
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        nu, nv = cells[u], cells[v]
        for top in (False, True):
            verts, quads = [], []
            for i in range(nu + 1):
                for j in range(nv + 1):
                    p = Vector((0.0, 0.0, 0.0))
                    p[axis] = high[axis] if top else low[axis]
                    p[u] = low[u] + (high[u] - low[u]) * i / nu
                    p[v] = low[v] + (high[v] - low[v]) * j / nv
                    verts.append(p)
            for i in range(nu):
                for j in range(nv):
                    a = i * (nv + 1) + j
                    quad = (a, a + nv + 1, a + nv + 2, a + 1)
                    quads.append(quad if top else quad[::-1])
            buffer.add(verts, quads, [color] * len(verts))


# --- plant ---------------------------------------------------------------------------------

ROWS = [0.0, 0.10, 0.20, 0.30, 0.41, 0.54, 0.68, 0.82, 0.91, 1.0]
COLUMNS = [0.0, 0.5, 1.0]


def leaf_mesh(rng, length, tile):
    """One blade in its own frame (x across, y along, z towards the viewer): verts, faces, UVs."""
    fold = rng.uniform(0.16, 0.42)       # sides raised along the midrib
    droop = rng.uniform(0.10, 0.34)      # the tip bends back
    cup = rng.uniform(-0.10, 0.22)       # margins roll back
    twist = rng.uniform(-0.28, 0.28)
    wave, phase = rng.uniform(0.006, 0.020), rng.uniform(0, 2 * math.pi)
    width = rng.uniform(0.92, 1.06)
    lopsided = rng.uniform(-0.07, 0.07)  # pothos blades are slightly oblique
    verts, uvs, index = [], [], {}
    tile_u, tile_v = (tile % 2) * 0.5, (tile // 2) * 0.5
    last = len(ROWS) - 1
    # Both ends are a single vertex: the petiole joint and the tip.
    node = lambda r, c: (r, c if 0 < r < last else 0)
    for r, t in enumerate(ROWS):
        for c in range(-2, 3):
            key = node(r, c)
            if key in index:
                continue
            sign, s = (1 if key[1] >= 0 else -1), COLUMNS[abs(key[1])]
            fx, y = (float(v) for v in blade_point(s, t))
            x = fx * sign
            uvs.append((tile_u + (0.5 + x * BLADE_SCALE) * 0.5, tile_v + (BLADE_BASE + y * BLADE_SCALE) * 0.5))
            across = abs(x)
            z = across * fold - across * across * (fold * 0.55 + cup) * 1.4 - y * abs(y) * droop
            z += wave * math.sin(phase + sign * 1.7 + t * 9.0) * s * s
            x = x * width * (1.0 + sign * lopsided) + y * y * twist * 0.12
            z += x * y * twist
            index[key] = len(verts)
            verts.append(Vector((x, y, z)) * length)
    faces = []
    for r in range(last):
        for c in range(-2, 2):
            corners = []
            for key in (node(r, c), node(r, c + 1), node(r + 1, c + 1), node(r + 1, c)):
                if index[key] not in corners:
                    corners.append(index[key])
            if len(corners) >= 3:
                faces.append(tuple(corners))
    return verts, faces, uvs


def vine_path(rng, drop_z, low_y):
    """From the soil over the pot's rim, along the shelf, over its front edge and down."""
    pot = Vector((POT["x"], 0.0, POT["z"]))
    rim_y = SHELF["top"] + POT["height"]
    direction = 1.0 if drop_z > POT["z"] else -1.0
    reach = abs(drop_z - POT["z"])
    edge_x = WALL_X + SHELF["depth"]
    heading = Vector((edge_x + 0.01 - pot.x, 0.0, drop_z - pot.z)).normalized()
    points = [pot + heading * rng.uniform(0.005, 0.025) + UP * (rim_y - 0.02),
              pot + heading * 0.048 + UP * (rim_y + rng.uniform(0.022, 0.045)),
              pot + heading * (POT["top"] + 0.022) + UP * (rim_y - rng.uniform(0.005, 0.03))]
    if reach > 0.13:  # rests on the board before reaching its edge
        for k in (0.4, 1.0):
            points.append(Vector((pot.x + (edge_x - 0.02 - pot.x) * k + rng.uniform(-0.012, 0.006),
                                  SHELF["top"] + rng.uniform(0.008, 0.018),
                                  POT["z"] + direction * (0.085 + (reach - 0.10) * k * 0.85))))
    hang_x = edge_x + rng.uniform(0.006, 0.050)
    points.append(Vector((edge_x + 0.006, SHELF["top"] + 0.010, drop_z - direction * 0.012)))
    points.append(Vector((hang_x, SHELF["top"] - 0.045, drop_z)))
    sway, phase = rng.uniform(0.006, 0.020), rng.uniform(0, 2 * math.pi)
    lean = rng.uniform(-0.035, 0.035)
    y = SHELF["top"] - 0.13
    while y > low_y + 0.03:
        k = (SHELF["top"] - y) / (SHELF["top"] - low_y)
        points.append(Vector((hang_x - 0.03 * k + 0.5 * sway * math.sin(phase + y * 17),
                              y, drop_z + lean * k + sway * math.sin(phase + y * 11))))
        y -= 0.085
    last = points[-1]
    points.append(Vector((last.x + 0.010, low_y, last.z + rng.uniform(-0.01, 0.01))))
    return catmull_rom(points, 0.022)


def build_plant(rng, leaves, parts):
    stem_green, stem_brown, petiole_green = rgb(88, 106, 48), rgb(92, 80, 48), rgb(104, 124, 56)
    placed = []
    for drop_z, low_y in VINES:
        path = vine_path(rng, drop_z, low_y)
        count = len(path) - 1
        radii = [STEM_RADIUS[0] + (STEM_RADIUS[1] - STEM_RADIUS[0]) * i / count for i in range(count + 1)]
        distance = [0.0]
        for a, b in zip(path, path[1:]):
            distance.append(distance[-1] + (b - a).length)
        total = distance[-1]
        at, nodes = 0.05, []
        while at < total - 0.012:
            nodes.append(min(range(count + 1), key=lambda i: abs(distance[i] - at)))
            at += rng.uniform(*INTERNODE) * (1.0 if at < total * 0.8 else 0.72)
        nodes.append(count)
        for i in nodes:
            radii[i] *= 1.35  # swollen nodes
        add_tube(parts, path, radii, 5, [stem_brown + (stem_green - stem_brown) * min(1.0, 0.25 + 1.2 * i / count) for i in range(count + 1)])
        side = rng.choice((-1, 1))
        for i in nodes:
            side = -side  # alternate leaves
            add_leaf(rng, leaves, parts, placed, path, i, side, distance[i] / total, petiole_green)
    return len(placed)


def add_leaf(rng, leaves, parts, placed, path, i, side, age, color):
    """Leaf at path[i]; age runs from 0 (pot) to 1 (growing tip). Tries a few poses and keeps the
    one farthest from the leaves already placed, so blades overlap instead of crossing."""
    node, is_tip = path[i], i == len(path) - 1
    tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
    across = LEFT * side
    young = max(0.0, (age - 0.82) / 0.18)
    best = None
    for _ in range(14):
        length = rng.uniform(*LEAF_LENGTH) * (1.0 - 0.18 * age) * (1.0 - 0.45 * young)
        stalk = length * rng.uniform(0.45, 0.80) * (0.5 if is_tip else 1.0)
        if tangent.y < -0.6:
            # The petiole leaves the stem sideways and out, then the blade hangs from its end.
            reach = (across * rng.uniform(0.45, 1.0) + OUT * rng.uniform(0.10, 0.95) + UP * rng.uniform(0.0, 0.55)).normalized()
            angle = rng.uniform(0.15, 1.15) * (0.4 if is_tip else 1.0)
            along = -UP * math.cos(angle) + across * math.sin(angle) + OUT * rng.uniform(0.0, 0.45)
            face = OUT + UP * rng.uniform(0.15, 0.75) + across * rng.uniform(-0.35, 0.55)
        else:
            spread = rng.uniform(-1.0, 1.0)
            reach = (UP * rng.uniform(0.6, 1.1) + OUT * rng.uniform(0.0, 0.7) + LEFT * spread * 0.9).normalized()
            along = OUT * rng.uniform(0.3, 1.0) + LEFT * spread - UP * rng.uniform(-0.1, 0.6)
            face = UP * rng.uniform(0.6, 1.0) + OUT * rng.uniform(0.35, 0.9)
        along.normalize()
        face = (face - along * face.dot(along)).normalized()
        base = node + reach * stalk - UP * stalk * 0.18
        center = base + along * length * 0.42
        gap = min(((center - c).length - 0.40 * (length + l) * (0.55 + 0.45 * abs(face.dot(f))) for c, l, f in placed), default=1.0)
        if best is None or gap > best[0]:
            best = (gap, length, stalk, reach, along, face, base, center)
        if gap > 0:
            break
    _, length, stalk, reach, along, face, base, center = best
    tile = 3 if young > 0.35 else rng.choices(range(4), TILE_WEIGHTS)[0]
    verts, faces, uvs = leaf_mesh(rng, length, tile)
    right = along.cross(face)
    world = [base + right * v.x + along * v.y + face * v.z for v in verts]
    push = OUT * max(0.0, WALL_X + 0.006 - min(p.x for p in world))  # never through the wall
    leaves.add([p + push for p in world], faces, uvs)
    placed.append((center + push, length, face))
    # Petiole: leaves the node along `reach` and arrives under the blade's sinus from behind.
    base = base + push
    curve = catmull_rom([node, node + reach * stalk * 0.45 + UP * stalk * 0.10, base - along * stalk * 0.06 - face * stalk * 0.10, base + along * length * 0.02], stalk / 3)
    thick = 0.0008 + 0.006 * length
    add_tube(parts, curve, [thick * (1.0 - 0.35 * k / (len(curve) - 1)) for k in range(len(curve))], 3, color)


def build_shelf_and_pot(parts):
    wood, iron, clay, soil = rgb(74, 47, 30), rgb(38, 34, 31), rgb(150, 84, 56), rgb(38, 27, 20)
    z0, z1 = SHELF["z"]
    top, bottom = SHELF["top"], SHELF["top"] - SHELF["thickness"]
    add_box(parts, (WALL_X + 0.001, bottom, z0), (WALL_X + SHELF["depth"], top, z1), (6, 1, 24), wood)
    for z in (z0 + 0.09, z1 - 0.09):
        add_box(parts, (WALL_X + 0.001, bottom - 0.105, z - 0.009), (WALL_X + 0.005, bottom, z + 0.009), (1, 4, 1), iron)
        add_box(parts, (WALL_X + 0.001, bottom - 0.004, z - 0.009), (WALL_X + SHELF["depth"] - 0.02, bottom, z + 0.009), (5, 1, 1), iron)
        brace = catmull_rom([Vector((WALL_X + 0.005, bottom - 0.095, z)), Vector((WALL_X + 0.055, bottom - 0.055, z)),
                             Vector((WALL_X + SHELF["depth"] - 0.035, bottom - 0.004, z))], 0.02)
        add_tube(parts, brace, [0.004] * len(brace), 6, iron)
    h, rb, rt = POT["height"], POT["bottom"], POT["top"]
    rim = rt + POT["rim"]
    body = [(rb + (rt - rb) * k, h * k) for k in (0.35, 0.7, 0.795)]
    center = Vector((POT["x"], top, POT["z"]))
    add_lathe(parts, center, [(0.0, 0.0), (rb - 0.002, 0.0), (rb, 0.002), *body, (rim, h * 0.80), (rim + 0.001, h * 0.9), (rim, h - 0.002),
                              (rim - 0.003, h), (rt - 0.002, h), (rt - 0.004, h - 0.004), (rt - 0.008, h - 0.022)], 28, clay)
    add_lathe(parts, center, [(rt - 0.006, h - 0.019), (0.03, h - 0.014), (0.0, h - 0.012)], 28, soil)


# --- objects -------------------------------------------------------------------------------

def make_object(name, buffer, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([t2b(v) for v in buffer.verts], [], buffer.faces)
    mesh.materials.append(material)
    mesh.shade_smooth()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def principled(name, roughness):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    return material, bsdf


def build_leaf_object(buffer):
    color, normal = build_atlas()
    material, bsdf = principled("M_WallPlant_Leaf", 0.36)
    material.use_backface_culling = False  # doubleSided in glTF
    nodes, links = material.node_tree.nodes, material.node_tree.links
    color_node, normal_node, map_node = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeNormalMap")
    color_node.image, normal_node.image = color, normal
    links.new(color_node.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(normal_node.outputs["Color"], map_node.inputs["Color"])
    links.new(map_node.outputs["Normal"], bsdf.inputs["Normal"])
    obj = make_object("WallPlantLeaves", buffer, material)
    layer = obj.data.uv_layers.new(name="UVMap")
    index = np.empty(len(obj.data.loops), dtype=np.int32)
    obj.data.loops.foreach_get("vertex_index", index)
    layer.data.foreach_set("uv", np.array(buffer.data, dtype=np.float32)[index].reshape(-1))
    return obj


def build_parts_object(buffer):
    material, bsdf = principled("M_WallPlant_Parts", 0.78)
    material.use_backface_culling = True
    attribute = material.node_tree.nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "Color"
    material.node_tree.links.new(attribute.outputs["Color"], bsdf.inputs["Base Color"])
    obj = make_object("WallPlantParts", buffer, material)
    layer = obj.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    rgba = np.ones((len(buffer.verts), 4), dtype=np.float32)
    rgba[:, :3] = np.array(buffer.data)
    layer.data.foreach_set("color", rgba.reshape(-1))
    return obj


def check(leaves, parts, leaf_count):
    """Placement rules the scene relies on; a failure stops the export."""
    xs, ys, zs = (np.array([v[i] for v in leaves.verts]) for i in range(3))
    if not 180 <= leaf_count <= 420:
        raise RuntimeError("leaf count %d" % leaf_count)
    if min(xs.min(), min(v.x for v in parts.verts)) < WALL_X:
        raise RuntimeError("the plant goes through the wall")
    lowest = ys[zs > 0.11].min()  # the monitor spans z > 0.14 with its top at y = 1.486
    if lowest < 1.49:
        raise RuntimeError("a leaf reaches the monitor: y = %.3f" % lowest)


def main():
    parser = argparse.ArgumentParser(prog="create_wall_plant.py")
    parser.add_argument("--glb-output", required=True)
    parser.add_argument("--blend-output", help="also save the scene as a .blend for inspection")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])

    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng = random.Random(SEED)
    leaves, parts = Buffer(), Buffer()
    count = build_plant(rng, leaves, parts)
    build_shelf_and_pot(parts)
    check(leaves, parts, count)
    objects = [build_leaf_object(leaves), build_parts_object(parts)]
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if args.blend_output:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend_output))
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(args.glb_output), export_format="GLB", use_selection=True, export_yup=True,
        export_normals=True, export_texcoords=True, export_tangents=False, export_animations=False,
        export_vertex_color="ACTIVE", export_image_format="AUTO",
    )
    triangles = [sum(len(face) - 2 for face in buffer.faces) for buffer in (leaves, parts)]
    print("wall plant: %d leaves, %d + %d triangles, %.0f KB" % (count, *triangles, os.path.getsize(args.glb_output) / 1024))


if __name__ == "__main__":
    main()
