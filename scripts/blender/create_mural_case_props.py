r"""Create the mural dossier on the desk pinboard: papers, tacks and red string.

The reference desk is imported from its existing GLB into an empty scene. The
saved Blender file keeps that reference scene plus the new props; the exported
GLB contains only the props so the web app can load them beside the room model.

Requires Blender 5.2 or newer. Run from the repository root:
    blender --background --factory-startup --python-exit-code 1 --python scripts/blender/create_mural_case_props.py -- \
        --source-glb assets/source/models/desk_room_fixed.glb \
        --blend-output assets/source/blender/mural_case_props.blend \
        --glb-output assets/source/models/mural_case_props.glb

The papers, their tacks and the string come from src/data/mural.json, the same layout the
site uses for the camera and the painted content (one source of truth).

Inputs:  --source-glb    room GLB containing the "PinBoard" mesh
         --layout        mural layout JSON (default: src/data/mural.json)
Outputs: --blend-output  editable .blend (reference room + props, images packed)
         --glb-output    props-only GLB (source for scripts/assets/apply_lightmap_uv1.mjs)
"""

from __future__ import annotations

import argparse
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

if bpy.app.version < (5, 2, 0):
    sys.exit("create_mural_case_props.py requires Blender 5.2 or newer (running %s)" % bpy.app.version_string)

COLLECTION_NAME = "Mural_Case_001"
PROP_PREFIX = "MuralCase_"


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(prog="create_mural_case_props.py", description=__doc__.splitlines()[0])
    parser.add_argument("--source-glb", required=True)
    parser.add_argument("--blend-output", required=True)
    parser.add_argument("--glb-output", required=True)
    parser.add_argument("--layout", default=str(Path(__file__).resolve().parents[2] / "src" / "data" / "mural.json"))
    return parser.parse_args(argv)


def material(name: str, color: tuple[float, float, float, float], roughness: float) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    principled = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    principled.inputs["Base Color"].default_value = color
    principled.inputs["Roughness"].default_value = roughness
    return mat


def paper_relief(u, v):
    """How far the sheet's surface stands off its flat plane: a gentle bow and one curled corner."""
    edge_curl = 0.0025 * (u ** 8) * (v ** 7)
    bow = 0.0015 * math.sin(math.pi * u) * math.sin(math.pi * v)
    return edge_curl + bow


def add_paper_card(collection, name, center, width, height, back_x, front_x, color, roll=0.0):
    """Create a slightly bowed paper sheet with thickness. The front face (material 1,
    M_<name>_Content) maps the full 0..1 UV square: u to the viewer's right, v up, so the
    site's canvas (flipY = false after the glTF V flip) lands upright."""
    segments = 6
    vertices: list[tuple[float, float, float]] = []
    uvs: list[tuple[float, float]] = []
    front, back = [], []
    cosine, sine = math.cos(roll), math.sin(roll)

    def point(u, v, x):
        local_y = (u - 0.5) * width
        local_z = (v - 0.5) * height
        rolled_y = local_y * cosine - local_z * sine
        rolled_z = local_y * sine + local_z * cosine
        return (x + paper_relief(u, v), center.y + rolled_y, center.z + rolled_z)

    for v in range(segments + 1):
        row_front, row_back = [], []
        for u in range(segments + 1):
            uv = (u / segments, v / segments)
            row_front.append(len(vertices))
            vertices.append(point(*uv, front_x))
            uvs.append((uv[0], 0.5 + uv[1] * 0.5))
        front.append(row_front)
    for v in range(segments + 1):
        row_back = []
        for u in range(segments + 1):
            uv = (u / segments, v / segments)
            row_back.append(len(vertices))
            vertices.append(point(*uv, back_x))
            uvs.append((uv[0], uv[1] * 0.45))
        back.append(row_back)

    faces = []
    face_uvs = []
    face_materials = []
    for v in range(segments):
        for u in range(segments):
            faces.append((front[v][u], front[v][u + 1], front[v + 1][u + 1], front[v + 1][u]))
            face_uvs.append(((u / segments, v / segments), ((u + 1) / segments, v / segments), ((u + 1) / segments, (v + 1) / segments), (u / segments, (v + 1) / segments)))
            face_materials.append(1)
            faces.append((back[v][u], back[v + 1][u], back[v + 1][u + 1], back[v][u + 1]))
            face_uvs.append(((u / segments, v / segments * 0.45), (u / segments, (v + 1) / segments * 0.45), ((u + 1) / segments, (v + 1) / segments * 0.45), ((u + 1) / segments, v / segments * 0.45)))
            face_materials.append(0)

    perimeter = []
    perimeter.extend(front[0][u] for u in range(segments + 1))
    perimeter.extend(front[v][segments] for v in range(1, segments + 1))
    perimeter.extend(front[segments][u] for u in range(segments - 1, -1, -1))
    perimeter.extend(front[v][0] for v in range(segments - 1, 0, -1))
    back_perimeter = [back[index // (segments + 1)][index % (segments + 1)] for index in perimeter]
    for index in range(len(perimeter)):
        nxt = (index + 1) % len(perimeter)
        a, b = perimeter[index], perimeter[nxt]
        c, d = back_perimeter[nxt], back_perimeter[index]
        faces.append((a, d, c, b))
        face_uvs.append(((index / len(perimeter), 0.46), (index / len(perimeter), 0.49), ((index + 1) / len(perimeter), 0.49), ((index + 1) / len(perimeter), 0.46)))
        face_materials.append(0)

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for polygon, material_index, loop_uvs in zip(mesh.polygons, face_materials, face_uvs):
        polygon.material_index = material_index
        for loop_index, uv in zip(polygon.loop_indices, loop_uvs):
            uv_layer.data[loop_index].uv = uv
    # Smooth over the gentle bow, sharp at the paper's edges. Flat shading would make the
    # glTF exporter split every face's vertices, and the lightmap unwrap would then give
    # each face its own island: visible seams when a paper fills the screen.
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(30))
    mesh.materials.append(material(f"{name}_Paper", color, 0.92))
    mesh.materials.append(material(f"M_{name}_Content", (1, 1, 1, 1), 0.95))
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj["content_texture"] = name
    return obj


# --- Push pins ------------------------------------------------------------------------------
# A moulded plastic push pin, lathed around its axis. Each entry is (height above the surface
# it is pushed into, radius), in metres.
PIN_NEEDLE = [(-0.0060, 0.0), (-0.0046, 0.0005), (0.0012, 0.0005), (0.0013, 0.0)]
PIN_BODY = [
    # base flange, resting on the paper
    (0.0, 0.0), (0.0, 0.0031), (0.0002, 0.0035), (0.0008, 0.0036), (0.0013, 0.00345),
    # neck, where the string is tied
    (0.0017, 0.0029), (0.0021, 0.0023), (0.0026, 0.00205), (0.0050, 0.0019), (0.0074, 0.00205),
    # head, with a slightly dished top
    (0.0079, 0.0024), (0.0084, 0.0031), (0.0088, 0.0037), (0.0093, 0.0040), (0.0099, 0.0040),
    (0.0103, 0.0038), (0.0105, 0.0033), (0.01045, 0.0025), (0.0103, 0.0013), (0.01027, 0.0),
]
PIN_SIDES = 24
PIN_BASE_RADIUS = 0.0036
PIN_NECK_RADIUS = 0.0020
PIN_NECK_CENTER = 0.0050

# --- String ---------------------------------------------------------------------------------
# Three-ply cotton twine, 1.2 mm thick. The twist itself is a texture in the site
# (src/scene/textures/twine.js): TEXCOORD_0 runs once around the string (u) and once per
# THREAD_PITCH along it (v).
THREAD_RADIUS = 0.0006
THREAD_PITCH = 0.0045
THREAD_SIDES = 8
THREAD_SAG = 0.018
THREAD_WRAP_RADIUS = PIN_NECK_RADIUS + THREAD_RADIUS
THREAD_LEVEL_STEP = 0.00122
THREAD_TAIL = 0.020


class Pin:
    """Where one push pin stands: its base point, its (slightly tilted) axis and a frame
    across it. Angle 0 is the viewer's right, 90 degrees is up."""

    def __init__(self, paper_id, surface, seed, low):
        rng = random.Random(seed)
        tilt = math.radians(rng.uniform(3.0, 8.0))
        heading = rng.uniform(0.0, math.tau)
        self.paper_id = paper_id
        self.low = low  # near the bottom edge of its paper
        self.axis = Vector((math.cos(tilt), math.sin(tilt) * math.cos(heading), math.sin(tilt) * math.sin(heading)))
        self.up = (Vector((0, 0, 1)) - self.axis * self.axis.z).normalized()
        self.right = self.up.cross(self.axis).normalized()
        # A tilted pin rests on the edge of its flange.
        self.base = surface + Vector((PIN_BASE_RADIUS * math.sin(tilt) + rng.uniform(0.0, 0.0006), 0, 0))

    def at(self, height, radius, angle):
        return self.base + self.axis * height + (self.right * math.cos(angle) + self.up * math.sin(angle)) * radius

    def heading_to(self, point):
        offset = point - self.base
        return math.atan2(offset.dot(self.up), offset.dot(self.right))


def new_prop(collection, name, vertices, faces, face_uvs, materials, face_materials=None):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for item in materials:
        mesh.materials.append(item)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for polygon in mesh.polygons:
        polygon.material_index = face_materials[polygon.index] if face_materials else 0
        for loop_index, uv in zip(polygon.loop_indices, face_uvs[polygon.index]):
            uv_layer.data[loop_index].uv = uv
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(50))
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def add_pin(collection, name, pin, plastic, steel):
    """Push pin: steel needle into the cork, plastic body. UVs are one strip per part (u around,
    v along the profile), which the lightmap bake reuses as a seamless layout."""
    vertices, faces, face_uvs, face_materials = [], [], [], []

    def lathe(profile, v_start, v_end, material_index):
        lengths = [0.0]
        for (h0, r0), (h1, r1) in zip(profile, profile[1:]):
            lengths.append(lengths[-1] + math.hypot(h1 - h0, r1 - r0))
        rings, vs = [], []
        for (height, radius), length in zip(profile, lengths):
            vs.append(v_start + (v_end - v_start) * length / lengths[-1])
            count = PIN_SIDES if radius else 1
            rings.append([len(vertices) + side for side in range(count)])
            vertices.extend(tuple(pin.at(height, radius, math.tau * side / PIN_SIDES)) for side in range(count))
        for index in range(len(profile) - 1):
            low, high = rings[index], rings[index + 1]
            v0, v1 = vs[index], vs[index + 1]
            for side in range(PIN_SIDES):
                nxt = (side + 1) % PIN_SIDES
                u0, u1 = side / PIN_SIDES, (side + 1) / PIN_SIDES
                if len(low) == 1:
                    faces.append((low[0], high[nxt], high[side]))
                    face_uvs.append((((u0 + u1) / 2, v0), (u1, v1), (u0, v1)))
                elif len(high) == 1:
                    faces.append((low[side], low[nxt], high[0]))
                    face_uvs.append(((u0, v0), (u1, v0), ((u0 + u1) / 2, v1)))
                else:
                    faces.append((low[side], low[nxt], high[nxt], high[side]))
                    face_uvs.append(((u0, v0), (u1, v0), (u1, v1), (u0, v1)))
                face_materials.append(material_index)

    lathe(PIN_NEEDLE, 0.0, 0.12, 1)
    lathe(PIN_BODY, 0.2, 1.0, 0)
    return new_prop(collection, name, vertices, faces, face_uvs, [plastic, steel], face_materials)


def wrap_points(pin, level, exit_angle, turns, tail):
    """String around the pin's neck, counter-clockwise, ending where it leaves at exit_angle."""
    points = []
    if tail:
        # The loose end hangs to the right of the neck and falls back towards the board.
        start = exit_angle - (exit_angle % math.tau)
        top = pin.at(level, THREAD_WRAP_RADIUS, 0.0)
        steps = 7
        for index in range(steps):
            t = 1 - index / steps
            points.append(top + Vector((-(level - 0.0012) * t * t, 0.0022 * math.sin(math.pi * 1.2 * t), -THREAD_TAIL * t)))
        rise = 0.0
    else:
        start = exit_angle - math.tau * turns
        rise = THREAD_LEVEL_STEP * (turns - 1)
    count = max(4, round((exit_angle - start) / math.tau * 16))
    for index in range(count + 1):
        t = index / count
        angle = start + (exit_angle - start) * t
        # Without a loose end, the string starts tucked under its own turns.
        tuck = 0.0 if tail else 0.0011 * max(0.0, 1 - (angle - start) / math.radians(70))
        points.append(pin.at(level + rise * (t - 0.5), THREAD_WRAP_RADIUS - tuck, angle))
    return points


def thread_path(start, end, start_level, end_level, start_turns, end_turns, tail):
    """Tied to the neck of both pins and pulled almost straight between them."""
    a, b = end.base, start.base
    for _ in range(8):
        start_exit = start.heading_to(a) - math.pi / 2
        end_exit = end.heading_to(b) - math.pi / 2
        a, b = end.at(end_level, THREAD_WRAP_RADIUS, end_exit), start.at(start_level, THREAD_WRAP_RADIUS, start_exit)
    first = wrap_points(start, start_level, start_exit, start_turns, tail)
    last = wrap_points(end, end_level, end_exit, end_turns, False)
    a, b = last[-1], first[-1]
    length = (a - b).length
    segments = max(6, round(length / 0.008))
    span = []
    for index in range(1, segments):
        t = index / segments
        point = b.lerp(a, t)
        point.z -= THREAD_SAG * length * 4 * t * (1 - t)
        span.append(point)
    return first + span + last[::-1]


def add_thread(collection, name, points, thread_material, frayed_start):
    """Sweep a round tube along the path, with a frame that does not twist."""
    vertices, faces, face_uvs = [], [], []
    tangents = [(points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized() for i in range(len(points))]
    normal = tangents[0].orthogonal().normalized()
    travelled, vs = 0.0, []
    for index, (point, tangent) in enumerate(zip(points, tangents)):
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        binormal = tangent.cross(normal)
        if index:
            travelled += (point - points[index - 1]).length
        vs.append(travelled / THREAD_PITCH)
        radius = THREAD_RADIUS * (1.35 if frayed_start and index == 0 else 1.0)
        for side in range(THREAD_SIDES):
            angle = math.tau * side / THREAD_SIDES
            vertices.append(tuple(point + radius * (normal * math.cos(angle) + binormal * math.sin(angle))))
    for index in range(len(points) - 1):
        for side in range(THREAD_SIDES):
            nxt = (side + 1) % THREAD_SIDES
            u0, u1 = side / THREAD_SIDES, (side + 1) / THREAD_SIDES
            low, high = index * THREAD_SIDES, (index + 1) * THREAD_SIDES
            faces.append((low + side, low + nxt, high + nxt, high + side))
            face_uvs.append(((u0, vs[index]), (u1, vs[index]), (u1, vs[index + 1]), (u0, vs[index + 1])))
    for ring, tip, v, outward in ((0, points[0], vs[0], -1), (len(points) - 1, points[-1], vs[-1], 1)):
        center = len(vertices)
        vertices.append(tuple(tip))
        cap_v = v + outward * 0.12
        for side in range(THREAD_SIDES):
            nxt = (side + 1) % THREAD_SIDES
            u0, u1 = side / THREAD_SIDES, (side + 1) / THREAD_SIDES
            a, b = ring * THREAD_SIDES + side, ring * THREAD_SIDES + nxt
            middle = ((u0 + u1) / 2, cap_v)
            faces.append((center, a, b) if outward > 0 else (center, b, a))
            face_uvs.append((middle, (u0, v), (u1, v)) if outward > 0 else (middle, (u1, v), (u0, v)))
    return new_prop(collection, name, vertices, faces, face_uvs, [thread_material])


def add_string(collection, pins, pairs, thread_material):
    """Join each pair of papers between their closest pins. Threads that share a pin stack
    along its neck; a pin near the bottom of its paper also gets a loose end."""
    runs = []
    for from_id, to_id in pairs:
        candidates = ((a, b) for a in pins if a.paper_id == from_id for b in pins if b.paper_id == to_id)
        runs.append(min(candidates, key=lambda pair: (pair[0].base - pair[1].base).length))

    def tail_wrap(run):
        return (run[0].heading_to(run[1].base) - math.pi / 2) % math.tau

    at_pin = {}
    for index, run in enumerate(runs):
        for pin in run:
            at_pin.setdefault(id(pin), []).append(index)
    tails = set()
    for pin in pins:
        own = [index for index in at_pin.get(id(pin), []) if runs[index][0] is pin]
        if pin.low and own:
            chosen = max(own, key=lambda index: tail_wrap(runs[index]))
            tails.add(chosen)
            # The loose end hangs behind the other threads, so its turn sits lowest.
            at_pin[id(pin)].sort(key=lambda index: index != chosen)

    def level(pin, index):
        stack = at_pin[id(pin)]
        return PIN_NECK_CENTER + (stack.index(index) - (len(stack) - 1) / 2) * THREAD_LEVEL_STEP

    props = []
    for index, ((start, end), (from_id, to_id)) in enumerate(zip(runs, pairs)):
        turns = [2 if len(at_pin[id(pin)]) == 1 else 1 for pin in (start, end)]
        points = thread_path(start, end, level(start, index), level(end, index), *turns, index in tails)
        props.append(add_thread(collection, f"MuralThread_{from_id}_{to_id}", points, thread_material, index in tails))
    return props


def hex_to_linear(value: str) -> tuple[float, float, float, float]:
    """sRGB hex colour (#rrggbb) to linear RGBA, the space Blender material inputs use."""
    def channel(text):
        c = int(text, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (channel(value[1:3]), channel(value[3:5]), channel(value[5:7]), 1.0)


def cork_face_x(board, y, z):
    """x of the cork at (y, z). The cork sits about 8 mm behind the frame, so the bounding
    box's front (the frame) would leave the papers floating in front of it."""
    bpy.context.view_layer.update()
    inverse = board.matrix_world.inverted()
    direction = (inverse.to_3x3() @ Vector((-1.0, 0.0, 0.0))).normalized()
    hit, location, _normal, _face = board.ray_cast(inverse @ Vector((5.0, y, z)), direction)
    if not hit:
        raise RuntimeError(f"No cork found at y {y:.4f}, z {z:.4f}")
    return (board.matrix_world @ location).x


def create_props(board, layout):
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0
    collection = bpy.data.collections.new(COLLECTION_NAME)
    bpy.context.scene.collection.children.link(collection)

    corners = [board.matrix_world @ Vector(corner) for corner in board.bound_box]
    min_y, max_y = min(p.y for p in corners), max(p.y for p in corners)
    min_z, max_z = min(p.z for p in corners), max(p.z for p in corners)
    front_x = cork_face_x(board, (min_y + max_y) / 2, (min_z + max_z) / 2)
    board_width, board_height = max_y - min_y, max_z - min_z
    center_y, center_z = (min_y + max_y) / 2, (min_z + max_z) / 2

    # Blender is Z-up: glTF (x, y, z) imports as (x, -z, y). The layout's board centre is in
    # glTF (z, y); check it against the measured board so the site and the bake agree.
    layout_z, layout_y = layout["board"]["center"]
    if abs(-layout_z - center_y) > 0.003 or abs(layout_y - center_z) > 0.003 or abs(layout["board"]["frontX"] - front_x) > 0.002:
        raise RuntimeError(f"mural.json board centre/front {layout['board']} does not match the PinBoard ({-center_y:.4f}, {center_z:.4f}, x {front_x:.4f})")

    def board_point(u, v, x):
        """Layout coordinates (u to the viewer's right = +y in Blender, v up) to Blender."""
        return Vector((x, center_y + u, center_z + v))

    plastic = material("M_CasePin_Red", (0.20, 0.010, 0.008, 1), 0.28)
    steel = material("M_CasePin_Steel", (0.18, 0.15, 0.12, 1), 0.36)
    twine = material("M_CaseThread_Red", (0.19, 0.016, 0.012, 1), 0.95)

    props = []
    pins = []
    for index, paper in enumerate(layout["papers"]):
        paper_id = paper["id"]
        width, height = paper["size"]
        u, v = paper["center"]
        roll = math.radians(paper["roll"])
        # A hair of depth per paper keeps neighbouring sheets from z-fighting.
        back_x = front_x + 0.0012 + index * 0.0002
        paper_front = back_x + 0.0016
        name = f"MuralPaper_{paper_id}"
        props.append(add_paper_card(collection, name, board_point(u, v, back_x), width, height, back_x, paper_front, hex_to_linear(paper["paper"]), roll))
        for pin_index, (px, py) in enumerate(paper["pins"]):
            du, dv = px * width / 2, py * height / 2
            pu = u + du * math.cos(roll) - dv * math.sin(roll)
            pv = v + du * math.sin(roll) + dv * math.cos(roll)
            name = f"MuralPin_{paper_id}_{pin_index + 1}"
            surface = board_point(pu, pv, paper_front + paper_relief((px + 1) / 2, (py + 1) / 2))
            pin = Pin(paper_id, surface, name, low=py < 0)
            pins.append(pin)
            props.append(add_pin(collection, name, pin, plastic, steel))

    props.extend(add_string(collection, pins, layout["thread"], twine))

    bpy.context.view_layer.update()
    return props, {
        "board_dimensions_m": [round(value, 5) for value in (board_width, board_height, max(p.x for p in corners) - min(p.x for p in corners))],
        "front_surface_x": round(front_x, 6),
        "papers": len(layout["papers"]),
    }


def export_props(props, output: Path):
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in props:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = props[0]
    bpy.ops.export_scene.gltf(
        filepath=str(output),
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )


def main():
    args = parse_args()
    source = Path(args.source_glb).resolve()
    blend_output = Path(args.blend_output).resolve()
    glb_output = Path(args.glb_output).resolve()
    if not source.is_file():
        raise FileNotFoundError(source)

    # Start from an empty scene so the factory cube/camera/light never end up in the .blend.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    board = bpy.data.objects.get("PinBoard")
    if board is None or board.type != "MESH":
        raise RuntimeError("The source GLB must contain the PinBoard mesh")
    bpy.ops.object.select_all(action="DESELECT")
    board.select_set(True)
    bpy.context.view_layer.objects.active = board
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    board.select_set(False)
    layout = json.loads(Path(args.layout).read_text(encoding="utf-8"))
    props, measurements = create_props(board, layout)
    blend_output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_output))
    export_props(props, glb_output)
    measurements.update({
        "props": len(props),
        "triangles": sum(len(poly.vertices) - 2 for obj in props for poly in obj.data.polygons),
        "materials": len({mat.name for obj in props for mat in obj.data.materials if mat}),
        "blend_output": str(blend_output),
        "glb_output": str(glb_output),
    })
    print("Mural case props created:")
    for key, value in measurements.items():
        print(f"  {key}: {value}")


if __name__ == "__main__":
    main()
