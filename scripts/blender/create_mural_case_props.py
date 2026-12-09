r"""Create editable, physical evidence cards for the desk pinboard.

The reference desk is imported from its existing GLB into an empty scene. The
saved Blender file keeps that reference scene plus the new props; the exported
GLB contains only the props so the web app can load them beside the room model.

Requires Blender 5.2 or newer. Run from the repository root:
    blender --background --factory-startup --python-exit-code 1 --python scripts/blender/create_mural_case_props.py -- \
        --source-glb assets/source/models/desk_room_fixed.glb \
        --blend-output assets/source/blender/mural_case_props.blend \
        --glb-output assets/source/models/mural_case_props.glb

Inputs:  --source-glb    room GLB containing the "PinBoard" mesh
Outputs: --blend-output  editable .blend (reference room + props, images packed)
         --glb-output    props-only GLB (source for scripts/assets/apply_lightmap_uv1.mjs)
"""

from __future__ import annotations

import argparse
import math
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
    return parser.parse_args(argv)


def material(name: str, color: tuple[float, float, float, float], roughness: float) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    principled = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    principled.inputs["Base Color"].default_value = color
    principled.inputs["Roughness"].default_value = roughness
    return mat


def add_paper_card(collection, name, center, width, height, back_x, front_x, color, roll=0.0):
    """Create a slightly bowed paper sheet with thickness and UV-mapped front."""
    segments = 4
    vertices: list[tuple[float, float, float]] = []
    uvs: list[tuple[float, float]] = []
    front, back = [], []
    cosine, sine = math.cos(roll), math.sin(roll)

    def point(u, v, x):
        local_y = (u - 0.5) * width
        local_z = (v - 0.5) * height
        rolled_y = local_y * cosine - local_z * sine
        rolled_z = local_y * sine + local_z * cosine
        edge_curl = 0.0025 * (u ** 8) * (v ** 7)
        bow = 0.0015 * math.sin(math.pi * u) * math.sin(math.pi * v)
        return (x + edge_curl + bow, center.y + rolled_y, center.z + rolled_z)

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
            face_uvs.append(((u / segments, 0.5 + v / segments * 0.45), ((u + 1) / segments, 0.5 + v / segments * 0.45), ((u + 1) / segments, 0.5 + (v + 1) / segments * 0.45), (u / segments, 0.5 + (v + 1) / segments * 0.45)))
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
    mesh.materials.append(material(f"{name}_Paper", color, 0.92))
    mesh.materials.append(material(f"M_{name}_Content", (1, 1, 1, 1), 0.95))
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj["content_texture"] = name
    return obj


def add_pin(collection, name, center, cap_material, metal_material):
    """Make one metal tack with a shaft entering the board and a round head."""
    vertices = []
    faces = []
    face_materials = []
    face_uvs = []
    sides = 12
    profile = [
        (-0.010, 0.0), (-0.009, 0.0017), (0.001, 0.0017),
        (0.0025, 0.0037), (0.0045, 0.0065), (0.007, 0.0054),
        (0.0088, 0.0028), (0.0095, 0.0),
    ]
    pole_indices = {}
    ring_indices = {}
    for profile_index, (offset_x, radius) in enumerate(profile):
        if radius == 0:
            pole_indices[profile_index] = len(vertices)
            vertices.append((center.x + offset_x, center.y, center.z))
        else:
            ring = []
            for side in range(sides):
                angle = math.tau * side / sides
                ring.append(len(vertices))
                vertices.append((center.x + offset_x, center.y + math.cos(angle) * radius, center.z + math.sin(angle) * radius))
            ring_indices[profile_index] = ring

    for profile_index in range(len(profile) - 1):
        left_radius, right_radius = profile[profile_index][1], profile[profile_index + 1][1]
        material_index = 1 if profile_index < 2 else 0
        for side in range(sides):
            nxt = (side + 1) % sides
            u0, u1 = side / sides, (side + 1) / sides
            v0, v1 = profile_index / (len(profile) - 1), (profile_index + 1) / (len(profile) - 1)
            if left_radius == 0:
                faces.append((pole_indices[profile_index], ring_indices[profile_index + 1][nxt], ring_indices[profile_index + 1][side]))
                face_uvs.append((((u0 + u1) / 2, v0), (u1, v1), (u0, v1)))
            elif right_radius == 0:
                faces.append((ring_indices[profile_index][side], ring_indices[profile_index][nxt], pole_indices[profile_index + 1]))
                face_uvs.append(((u0, v0), (u1, v0), ((u0 + u1) / 2, v1)))
            else:
                faces.append((ring_indices[profile_index][side], ring_indices[profile_index][nxt], ring_indices[profile_index + 1][nxt], ring_indices[profile_index + 1][side]))
                face_uvs.append(((u0, v0), (u1, v0), (u1, v1), (u0, v1)))
            face_materials.append(material_index)

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.materials.append(cap_material)
    mesh.materials.append(metal_material)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for polygon, index, loop_uvs in zip(mesh.polygons, face_materials, face_uvs):
        polygon.material_index = index
        for loop_index, uv in zip(polygon.loop_indices, loop_uvs):
            uv_layer.data[loop_index].uv = uv
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def add_thread(collection, name, start: Vector, end: Vector, material, sag: float):
    """Create a small round thread tube between two tack heads."""
    segments, sides, radius = 18, 6, 0.0008
    points = []
    for index in range(segments + 1):
        t = index / segments
        eased = t * t * (3 - 2 * t)
        point = start.lerp(end, t)
        point.z -= sag * math.sin(math.pi * t)
        point.x += 0.001 * math.sin(math.pi * t)
        points.append(point)
    vertices, faces, face_uvs = [], [], []
    for index, point in enumerate(points):
        tangent = (points[min(index + 1, segments)] - points[max(index - 1, 0)]).normalized()
        axis_a = Vector((1, 0, 0))
        axis_b = tangent.cross(axis_a).normalized()
        for side in range(sides):
            angle = math.tau * side / sides
            vertex = point + radius * (axis_a * math.cos(angle) + axis_b * math.sin(angle))
            vertices.append(tuple(vertex))
    for index in range(segments):
        for side in range(sides):
            nxt = (side + 1) % sides
            a = index * sides + side
            b = index * sides + nxt
            c = (index + 1) * sides + nxt
            d = (index + 1) * sides + side
            faces.append((a, b, c, d))
            face_uvs.append(((side / sides, index / segments), ((side + 1) / sides, index / segments), ((side + 1) / sides, (index + 1) / segments), (side / sides, (index + 1) / segments)))
    start_cap = len(vertices)
    vertices.append(tuple(points[0]))
    end_cap = len(vertices)
    vertices.append(tuple(points[-1]))
    for side in range(sides):
        nxt = (side + 1) % sides
        faces.append((start_cap, nxt, side))
        face_uvs.append(((0.5, 0.0), ((nxt / sides), 0.015), (side / sides, 0.015)))
        a = segments * sides + side
        b = segments * sides + nxt
        faces.append((end_cap, a, b))
        face_uvs.append(((0.5, 1.0), (side / sides, 0.985), (nxt / sides, 0.985)))
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.materials.append(material)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for polygon, loop_uvs in zip(mesh.polygons, face_uvs):
        for loop_index, uv in zip(polygon.loop_indices, loop_uvs):
            uv_layer.data[loop_index].uv = uv
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def create_props(board):
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0
    collection = bpy.data.collections.new(COLLECTION_NAME)
    bpy.context.scene.collection.children.link(collection)

    corners = [board.matrix_world @ Vector(corner) for corner in board.bound_box]
    min_y, max_y = min(p.y for p in corners), max(p.y for p in corners)
    min_z, max_z = min(p.z for p in corners), max(p.z for p in corners)
    front_x = max(p.x for p in corners)
    board_width, board_height = max_y - min_y, max_z - min_z
    center_y, center_z = (min_y + max_y) / 2, (min_z + max_z) / 2

    # Keep every prop in front of the cork surface with a clear paper edge.
    paper_back_x = front_x + 0.0012
    paper_front_x = front_x + 0.0028
    header_width, header_height = board_width * 0.80, board_height * 0.17
    card_width, card_height = board_width * 0.245, board_height * 0.50
    gap = board_width * 0.065
    header_center = Vector((0, center_y, max_z - header_height * 0.5 - board_height * 0.04))
    card_center_z = min_z + board_height * 0.49

    cards = [
        ("MuralCard_Header", header_center, header_width, header_height, (0.72, 0.64, 0.49, 1), -0.008),
        ("MuralCard_Evidence_01", Vector((0, center_y - (card_width + gap), card_center_z)), card_width, card_height, (0.79, 0.69, 0.43, 1), -0.018),
        ("MuralCard_Evidence_02", Vector((0, center_y, card_center_z)), card_width, card_height, (0.76, 0.72, 0.62, 1), 0.009),
        ("MuralCard_Evidence_03", Vector((0, center_y + (card_width + gap), card_center_z)), card_width, card_height, (0.78, 0.68, 0.48, 1), -0.012),
    ]
    props = []
    for name, center, width, height, color, roll in cards:
        center.x = paper_back_x
        props.append(add_paper_card(collection, name, center, width, height, paper_back_x, paper_front_x, color, roll))

    red = material("M_CasePin_Red", (0.37, 0.065, 0.038, 1), 0.31)
    brass = material("M_CasePin_Brass", (0.42, 0.28, 0.12, 1), 0.27)
    steel = material("M_CasePin_Steel", (0.18, 0.15, 0.12, 1), 0.36)
    thread_mat = material("M_CaseThread_Red", (0.22, 0.025, 0.021, 1), 0.84)
    pins = []
    # Two brass tacks hold the case header; evidence tacks anchor the red string.
    pins.append(("MuralPin_Header_L", Vector((paper_front_x, center_y - header_width * 0.40, header_center.z + header_height * 0.40)), brass))
    pins.append(("MuralPin_Header_R", Vector((paper_front_x, center_y + header_width * 0.40, header_center.z + header_height * 0.40)), brass))
    top_z = card_center_z + card_height * 0.38
    left_y = center_y - (card_width + gap)
    pins.extend([
        ("MuralPin_01_R", Vector((paper_front_x, left_y + card_width * 0.46, top_z)), red),
        ("MuralPin_02_L", Vector((paper_front_x, center_y - card_width * 0.46, top_z)), brass),
        ("MuralPin_02_R", Vector((paper_front_x, center_y + card_width * 0.46, top_z)), red),
        ("MuralPin_03_L", Vector((paper_front_x, center_y + (card_width + gap) - card_width * 0.46, top_z)), brass),
    ])
    for name, location, cap in pins:
        props.append(add_pin(collection, name, location, cap, steel))
    pin_map = {name: location for name, location, _ in pins}
    for name, start_name, end_name in [
        ("MuralThread_01", "MuralPin_01_R", "MuralPin_02_L"),
        ("MuralThread_02", "MuralPin_02_R", "MuralPin_03_L"),
    ]:
        start = pin_map[start_name].copy(); start.x += 0.010
        end = pin_map[end_name].copy(); end.x += 0.010
        props.append(add_thread(collection, name, start, end, thread_mat, sag=board_height * 0.018))

    bpy.context.view_layer.update()
    return props, {
        "board_dimensions_m": [round(value, 5) for value in (board_width, board_height, max(p.x for p in corners) - min(p.x for p in corners))],
        "front_surface_x": round(front_x, 6),
        "card_dimensions_m": [round(card_width, 5), round(card_height, 5)],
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
    props, measurements = create_props(board)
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
