"""
bake_lightmap.py - Static lightmap + AO baker for the desk-room portfolio scene.

Requires Blender 5.2 or newer. Run headless from the repository root:
    blender --background --factory-startup --python-exit-code 1 --python scripts/blender/bake_lightmap.py -- [repo_root] [options]
or through the npm wrapper (honours BLENDER_PATH):
    npm run bake:lightmap -- [options]

Options (all optional):
    --samples N           lightmap samples (default 128)
    --ao-samples N        AO samples (default 16)
    --atlas N             atlas size in px (default 2048)
    --bounces N           diffuse bounces (default 3)
    --device cpu|gpu      Cycles device (default gpu, falls back to CPU)
    --preview [PATH]      also render a Cycles preview (default bake/preview.png)
    --preview-samples N   preview samples (default 192)
    --bake-realtime-sun   bake the main directional (window) light in as well
    --plant-only          only bake the wall plant's vertex light (seconds instead of minutes)
    --quick               low-quality smoke test: 32 samples, 512 px atlases,
                          outputs to bake/quick/ and leaves src/data/ untouched

What it does
------------
1. Builds a fresh Blender scene and imports the five production GLBs
   (desk_room_web.glb, crt_alinhado.glb, desk_lamp_realistic.glb,
   mural_case_props.glb, wall_plant.glb) in the exact frame the React app uses:
     - the lamp is pushed LAMP_TABLE_INSET (0.09 m) toward the viewer,
     - the cork board and case cards are moved MURAL_WALL_SHIFT onto the wall,
     - the room's hidden duplicate Computer/Monitor/Lamp01 subtree is kept
       (the app sources their materials by node name) but excluded from render,
     - the separate CRT/lamp models borrow those room materials for bounce.
2. Recreates the three.js-only backdrop (wall, floor, baseboards; the window
   occluders only with --bake-realtime-sun) in Blender coordinates.
3. Recreates the Canvas lights of src/scene/SceneLighting.jsx, with values from
   src/config/scene.js (roomPower = 1), except the realtime window light (KEY_LIGHT),
   mapping three.js photometric units to Blender (see SUN_LIGHTS notes; unit-
   tested). The drei <Environment> is left realtime and is not baked.
4. Builds a second lightmap UV set ("UV1", exported as TEXCOORD_1) for every
   meaningful receiver, packed into a shared 2048x2048 atlas per group:
       props    : desk/table, chair, pinboard, keyboard, mouse, cigarettes,
                  ashtray, cactus, mug, photo frame, CRT, lamp, mural props
       backdrop : wall, floor, baseboards
   NOTE: Table_Rough already owns TEXCOORD_1 for its wood material, so its
   lightmap UV is exported as TEXCOORD_2 (three.js lightMap.channel = 2).
5. Bakes DIFFUSE (direct+indirect, Color OFF => irradiance/pi) at 128 samples
   with adaptive sampling + OpenImageDenoise (materials forced non-metallic /
   non-emissive for the bake), then a 0.30 m AO map. Lightmaps are stored as
   8-bit PNG: sRGB curve of E/scale, split into room and lamp-only atlases, scale per atlas in lightmap_info.json
   (three.js: colorSpace = SRGBColorSpace, lightMapIntensity = scale).
6. Exports the four models plus a new backdrop GLB with only TEXCOORD_1 added.
   The wall plant has hundreds of overlapping leaves, so it gets no atlas tile: its
   irradiance is baked per vertex (bake_plant) and written to plant_light.json.
7. Writes src/data/lightmap_info.json (lightmap encoding scales read by the
   app, plus bake provenance) and optionally a Cycles preview render.

Outputs (never touches the source GLBs or office assets):
    bake/models/desk_room_lightmap.glb
    bake/models/crt_lightmap.glb
    bake/models/lamp_lightmap.glb
    bake/models/mural_case_props_lightmap.glb
    bake/models/backdrop_lightmap.glb
    bake/plant_light.json                 (irradiance per vertex, room and lamp)
    bake/textures/lightmap_props.png      (8-bit sRGB-curve, scaled)
    bake/textures/lightmap_backdrop.png   (8-bit sRGB-curve, scaled)
    bake/textures/lightmap_props_lamp.png / lightmap_backdrop_lamp.png (lamp spot only)
    bake/textures/ao_props.png            (8-bit linear)
    bake/textures/ao_backdrop.png         (8-bit linear)
    src/data/lightmap_info.json           (not written in --quick mode)
"""

import argparse
import bpy
import bmesh
import datetime
import json
import math
import os
import sys
import time

import numpy as np
from mathutils import Matrix, Quaternion, Vector

if bpy.app.version < (5, 2, 0):
    sys.exit("bake_lightmap.py requires Blender 5.2 or newer (running %s)" % bpy.app.version_string)

# ---------------------------------------------------------------------------
# Arguments / configuration
# ---------------------------------------------------------------------------
def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(
        prog="bake_lightmap.py",
        description="Bake the static lightmap/AO atlases for the desk-room scene.",
    )
    parser.add_argument("repo_root", nargs="?", default=os.getcwd(),
                        help="repository root (default: current directory)")
    parser.add_argument("--quick", action="store_true",
                        help="low-quality smoke test written to bake/quick/")
    parser.add_argument("--samples", type=int, default=None, help="lightmap samples (default 128)")
    parser.add_argument("--atlas", type=int, default=None, help="atlas size in px (default 2048)")
    parser.add_argument("--ao-samples", type=int, default=None, help="AO samples (default 16)")
    parser.add_argument("--preview-samples", type=int, default=None, help="preview samples (default 192)")
    parser.add_argument("--bounces", type=int, default=3, help="diffuse bounces (default 3)")
    parser.add_argument("--device", choices=("cpu", "gpu"), default="gpu",
                        help="Cycles device; gpu falls back to CPU if no backend is available")
    parser.add_argument("--preview", nargs="?", const="", default=None, metavar="PATH",
                        help="render a Cycles preview (default <bake dir>/preview.png)")
    parser.add_argument("--backdrop-json", required=True, metavar="PATH",
                        help="wall size/position from the app "
                             "(written by scripts/assets/run_blender.mjs)")
    parser.add_argument("--bake-realtime-sun", action="store_true",
                        help="bake the main directional light in instead of keeping it realtime")
    parser.add_argument("--plant-only", action="store_true",
                        help="bake only the wall plant's vertex light and stop")
    return parser.parse_args(argv)


ARGS = parse_args()
REPO_ROOT = os.path.abspath(ARGS.repo_root)
with open(ARGS.backdrop_json, encoding="utf-8") as _backdrop_file:
    BACKDROP_INPUT = json.load(_backdrop_file)
QUICK = ARGS.quick


def _pick(value, default, quick_default):
    """Explicit flag > --quick preset > full-quality default."""
    if value is not None:
        return value
    return quick_default if QUICK else default


SAMPLES = _pick(ARGS.samples, 128, 32)
ATLAS = _pick(ARGS.atlas, 2048, 512)
PREVIEW_SAMPLES = _pick(ARGS.preview_samples, 192, 32)
AO_SAMPLES = _pick(ARGS.ao_samples, 16, 8)
AO_DISTANCE = 0.30
# Vertex bakes are not denoised; a few thousand vertices make extra samples cheap.
PLANT_SAMPLES = _pick(None, 1024, 256)
LAMP_TABLE_INSET = 0.09

MODELS_DIR = os.path.join(REPO_ROOT, "assets", "source", "models")
# Bake intermediates live outside public/ so they are not deployed; only the KTX2 files
# written by scripts/assets/encode_lightmaps.mjs go to public/textures/lightmap/.
BAKE_DIR = os.path.join(REPO_ROOT, "bake", "quick") if QUICK else os.path.join(REPO_ROOT, "bake")
WEB_OUT_DIR = os.path.join(BAKE_DIR, "models")
TEX_OUT_DIR = os.path.join(BAKE_DIR, "textures")
INFO_PATH = os.path.join(REPO_ROOT, "src", "data", "lightmap_info.json")
if ARGS.preview is None:
    PREVIEW_PATH = None
elif ARGS.preview == "":
    PREVIEW_PATH = os.path.join(BAKE_DIR, "preview.png")
else:
    PREVIEW_PATH = os.path.join(REPO_ROOT, ARGS.preview)

ROOM_SRC = os.path.join(MODELS_DIR, "desk_room_web.glb")
CRT_SRC = os.path.join(MODELS_DIR, "crt_alinhado.glb")
LAMP_SRC = os.path.join(MODELS_DIR, "desk_lamp_realistic.glb")
MURAL_SRC = os.path.join(MODELS_DIR, "mural_case_props.glb")
PLANT_SRC = os.path.join(MODELS_DIR, "wall_plant.glb")

# Room nodes the React app hides because separate CRT/lamp models replace them.
ROOM_HIDDEN = {
    "Computer", "Monitor",
    "Lamp01", "Lamp02", "Lamp02.001", "Lamp02.002",
    "Lamp_Holder.001", "Lamp_Shade.001",
    "Portfolio_Lamp_Bulb_Base", "Portfolio_Lamp_Bulb_Glass", "Portfolio_Lamp_Filament",
}

TABLE_NODE = "Table_Rough"

# Bias factors (relative texel density) for the shared props atlas.
PROP_BIAS = {
    "Table_Rough": 1.30,
    "Chair": 1.00,
    "PinBoard": 1.20,
    "Monitor": 1.00,
    "Computer": 0.60,
    "Keyboard": 0.55,
    "Cactus_Pot": 0.55,
    "Lamp_Shade.001": 0.45,
    "PhotoFrame_10x15": 0.40,
}
BACKDROP_BIAS = {
    "BackdropWall": 3.00,
    "BackdropFloor": 0.12,   # 12x12 m plane, only ~3x2 m is ever on screen
    "Baseboard_A": 1.00,
    "Baseboard_B": 0.80,
}

# Mural push pins and string: a few millimetres wide, so smart_project would cut them into
# islands smaller than a texel and the gaps would bake as black marks. Their TEXCOORD_0 is
# already one strip (u around, v along), so the lightmap reuses it in a tile of this size (px).
STRIP_TILES = {"MuralPin_": (48.0, 48.0), "MuralThread_": (16.0, 256.0)}


def strip_tile(obj):
    return next((size for prefix, size in STRIP_TILES.items() if INTENDED.get(obj, obj.name).startswith(prefix)), None)


# three.js (r171, physically-correct lights, roomPower = 1 / bootStep 'ready') -> Blender.
# Units were verified with a unit bake in Blender 5.2 (white plane, DIFFUSE bake, colour off):
#   SUN strength 1 W/m^2 at normal incidence          -> bake value 1/pi
#   POINT 4*pi W at 1 m                                -> bake value 1/pi
#   SPOT  4*pi W at 1 m, on axis                       -> bake value 1/pi  (Blender spot
#         power is defined like a point light; the cone only masks it, it does NOT
#         concentrate power, so Omega*I would be ~5.5x too dark for a 0.88 rad cone)
#   uniform world radiance L                           -> bake value L
# three.js shades a Lambert surface as albedo * E / pi, where E = I*cos for a directional
# light, I*cos/d^2 * window for point/spot and E = intensity for ambientLight, and a
# lightMap texel is added to that same E. Therefore:
#   directional : SUN strength       = intensity                    (stored E = pi * bake)
#   point/spot  : POWER (W)          = 4*pi * intensity (candela)
#   ambient     : world strength     = intensity / pi (colour = ambient colour)
#   distance    : three's cutoff window (1-(d/distance)^4)^2 is rebuilt in the light node
#                 tree from Light Path > Ray Length (decay = 2 is Blender's native 1/d^2).
#   spot cone   : spot_size = 2*angle; spot_blend = (cos(angle*(1-penumbra)) - cos(angle))
#                 / (1 - cos(angle)) so Blender's smoothstep spans the same cos range.
SUN_LIGHTS = [
    # (three position, intensity, color, casts shadows)  -- target is the origin
    ((-2.0, 4.0, 2.0), 0.12, "#dfc9aa", False),
    ((3.5, 3.2, 3.4), 20.0, "#ffa15a", True),
    ((3.0, 3.0, -2.0), 0.015, "#a39d88", False),
]
# Main shadow: 1024 map over an 8 m frustum + PCF radius 3 ~= 2-3 cm blur at desk range.
SUN_SHADOW_ANGLE_DEG = 2.0
POINT_LIGHTS = [
    # (three position, intensity cd, color, distance cutoff m, shadow radius m or None)
    # decay 2. Every light is baked, so shadows cost nothing at runtime: the desk fill casts
    # soft contact shadows; the faint CRT glow stays unshadowed.
    ((0.48, 1.22, 0.58), 0.025, "#74c6a2", 0.8, None),
    ((0.45, 1.30, 1.15), 1.60, "#ffcc91", 1.45, 0.2),
]
SPOT = {
    # Runtime position: DeskLampLight copies the bulb anchor world position every frame
    # (measured in the running app: 0.1780, 1.6746, 1.7442). The literal fallback in the
    # JSX (0.18235, 1.63836, 1.41426) is never used once the lamp model has loaded.
    "position": (0.1780, 1.6746, 1.7442),
    "target": (0.15, 0.95, 1.32),
    "intensity": 24.0,          # DeskLampLight steady value (useFrame sets 24 * flicker)
    "angle": 0.88,
    "penumbra": 0.9,
    "distance": 3.2,
    "color": "#ffb85f",
    # Baked with shadows (the props under the lamp shade their own cast shadows); the
    # radius is the bulb's, which sets the penumbra width.
    "shadow_radius": 0.03,
}

AMBIENT_INTENSITY = 0.08        # <ambientLight intensity={0.08 * roomPower} color="#d9bd99" />
AMBIENT_WORLD_COLOR = "#d9bd99"
# drei <Environment> (two Lightformers, environmentIntensity 0.12) is intentionally NOT
# baked: it is image-based light that also drives the specular reflections, which a
# lightMap cannot reproduce. Keep it realtime; the lightmap holds everything else.
BAKE_ENVIRONMENT = False
# The main directional light (KEY_LIGHT: 20, #ffa15a, the only shadow caster) stays REALTIME in
# the app: it is street light through a window (src/scene/backdrop/window.js) and only
# reaches a narrow band of the back wall, so its bounce light is negligible and it is left
# out of the bake entirely (the window occluders are not built either: their huge invisible
# wall would only block the baked ambient light). Its direction is (3.5, 3.2, 3.4), the
# direction of KEY_LIGHT.position in src/config/scene.js.
# Pass --bake-realtime-sun to bake it in fully instead (all-lightmap variant): then the
# window occluders are built as shadow-only blockers so the light keeps its window shape.
REALTIME_SUN_POSITION = (3.5, 3.2, 3.4)
SUBTRACT_REALTIME_SUN = False
BAKE_REALTIME_SUN = ARGS.bake_realtime_sun
LM_LIGHTS = {"realtime_sun": None, "others": [], "lamp": None}

DIFFUSE_BOUNCES = ARGS.bounces

# Effective linear albedo of the three.js backdrop materials (texture mean x colour
# factor), measured from assets/source/textures/backdrop_wall/wall_albedo.png (* #a0a0a0) and
# wood_table_001_diff_2k.jpg (* #b29c7c). Only used for bounce light.
BACKDROP_COLORS = {
    "BackdropWall": ((0.0551, 0.0415, 0.0368), 0.93),
    "BackdropFloor": ((0.0231, 0.0038, 0.0007), 0.96),
    "Baseboard_A": ("#3c2417", 0.76),
    "Baseboard_B": ("#624128", 0.70),
}

# Lightmap storage: 8-bit PNG, sRGB transfer curve, one linear scale per atlas.
#   E_linear = srgb_to_linear(png) * scale  ->  three: colorSpace = SRGBColorSpace,
#   lightMapIntensity = scale (the GPU decodes sRGB8 to linear for free).
LM_SCALE_PERCENTILE = 99.9
# Dilation margin of every bake (bpy.ops.object.bake margin=...).
BAKE_MARGIN_PX = 12

# ---------------------------------------------------------------------------
# Small utilities
# ---------------------------------------------------------------------------
_T0 = time.time()


def log(msg):
    print("[bake_lightmap +%5.1fs] %s" % (time.time() - _T0, msg), flush=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b))


def t2b(p):
    """three.js world (Y-up) -> Blender world (Z-up)."""
    return Vector((p[0], -p[2], p[1]))


_C_BASIS = Matrix.Rotation(math.radians(90.0), 4, "X")


def three_euler_to_blender_matrix(x, y, z):
    """three.js Euler 'XYZ' -> Blender rotation matrix (axis converted)."""
    cx, sx = math.cos(x), math.sin(x)
    cy, sy = math.cos(y), math.sin(y)
    cz, sz = math.cos(z), math.sin(z)
    # three.js Matrix4.makeRotationFromEuler, order 'XYZ'
    m = Matrix((
        (cy * cz, -cy * sz, sy),
        (cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy),
        (sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy),
    )).to_4x4()
    return _C_BASIS @ m @ _C_BASIS.inverted()


def is_mesh(o):
    return o.type == "MESH" and o.data is not None


def select_only(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.hide_set(False)
        o.select_set(True)
    meshes = [o for o in objs if is_mesh(o)]
    if meshes:
        bpy.context.view_layer.objects.active = meshes[0]
    elif objs:
        bpy.context.view_layer.objects.active = objs[0]


def delete_objects(objs):
    for o in list(objs):
        try:
            bpy.data.objects.remove(o, do_unlink=True)
        except Exception:
            pass


def mesh_loop_triangle_area_world(obj):
    me = obj.data
    me.calc_loop_triangles()
    mw = obj.matrix_world
    total = 0.0
    verts = me.vertices
    for tri in me.loop_triangles:
        a = mw @ verts[tri.vertices[0]].co
        b = mw @ verts[tri.vertices[1]].co
        c = mw @ verts[tri.vertices[2]].co
        total += 0.5 * ((b - a).cross(c - a)).length
    return total


def uv_array(me, layer_name):
    idx = me.uv_layers.find(layer_name)
    if idx < 0:
        return None
    arr = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers[idx].data.foreach_get("uv", arr)
    return arr.reshape(-1, 2)


def uv_bbox(me, layer_name):
    arr = uv_array(me, layer_name)
    if arr is None or len(arr) == 0:
        return (0.0, 0.0, 1.0, 1.0)
    mn = arr.min(axis=0)
    mx = arr.max(axis=0)
    return (float(mn[0]), float(mn[1]), float(mx[0]), float(mx[1]))


# ---------------------------------------------------------------------------
# Scene reset + imports
# ---------------------------------------------------------------------------
INTENDED = {}          # object -> original node name
MODEL_GROUPS = {}      # key -> [objects]

PREFIXES = {
    "room": "ROOM__",
    "crt": "CRT__",
    "lamp": "LAMP__",
    "mural": "MURAL__",
    "plant": "PLANT__",
}


def import_model(path, key):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    prefix = PREFIXES[key]
    for o in new:
        intended = o.name
        o.name = prefix + intended
        INTENDED[o] = intended
    MODEL_GROUPS[key] = new
    log("imported %-5s %2d objects" % (key, len(new)))
    return new


def build_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"

    import_model(ROOM_SRC, "room")
    import_model(CRT_SRC, "crt")
    import_model(LAMP_SRC, "lamp")
    import_model(MURAL_SRC, "mural")
    import_model(PLANT_SRC, "plant")

    room_by_intended = {INTENDED[o]: o for o in MODEL_GROUPS["room"]}

    # Room duplicates stay in the file (the app reads their materials by name)
    # but are removed from render so they do not double the separate models.
    for o in MODEL_GROUPS["room"]:
        if INTENDED[o] in ROOM_HIDDEN:
            o.hide_render = True
            # Not enough on its own: the hidden room lamp still blocked the (shadowed) lamp
            # spot in the bake, since its shade surrounds the bulb.
            o.visible_shadow = False
            o.visible_diffuse = False
            o.visible_glossy = False
            o.visible_transmission = False


    # Separate CRT/lamp meshes borrow the room's materials for bounce light.
    for key in ("crt", "lamp"):
        for o in MODEL_GROUPS[key]:
            if not is_mesh(o):
                continue
            src = room_by_intended.get(INTENDED[o])
            o.data.materials.clear()
            if src is not None and is_mesh(src):
                for m in src.data.materials:
                    o.data.materials.append(m)

    # Mirror src/scene/models/useRoomModel.js: the app drops the borrowed normal map on the CRT Monitor
    # (it does not fit the CRT's UVs). Baking with it printed its streaks into the
    # Monitor lightmap, so bake that mesh with a per-object copy without normal input.
    for o in MODEL_GROUPS["crt"]:
        if is_mesh(o) and INTENDED[o] == "Monitor":
            for i, m in enumerate(o.data.materials):
                if m is None or not m.use_nodes:
                    continue
                m2 = m.copy()
                m2.name = m.name + "_LM_NoNormal"
                for link in list(m2.node_tree.links):
                    if link.to_socket.name == "Normal" and link.to_node.type == "BSDF_PRINCIPLED":
                        m2.node_tree.links.remove(link)
                o.data.materials[i] = m2

    # Push the lamp toward the viewer exactly like clone.position.z -= LAMP_TABLE_INSET.
    lamp_root = None
    for o in MODEL_GROUPS["lamp"]:
        if o.parent is None:
            lamp_root = o
            break
    if lamp_root is None:
        lamp_root = MODEL_GROUPS["lamp"][0]
    # The spot sits inside the bulb and its cone already stands in for the shade, so no lamp
    # part may shadow it (the arm meshes reach the head too). Blocking it there also put
    # near-field hot spots in the lamp atlas and wrecked its 8-bit quantization.
    for o in MODEL_GROUPS["lamp"]:
        o.visible_shadow = False
    # The papers are pinned flat against the cork: they shade neither it nor each other. They
    # still receive light and the shadows of the tacks, the string and the frame.
    for o in MODEL_GROUPS["mural"]:
        if INTENDED[o].startswith("MuralPaper_"):
            o.visible_shadow = False
            o.visible_diffuse = False
    LAMP_ROOT_ORIGINAL = lamp_root.location.copy()
    lamp_root.location.y += LAMP_TABLE_INSET  # three -Z == Blender +Y

    # Hang the cork board and its case cards on the wall, like MURAL_WALL_SHIFT in the app
    # (three X == Blender X). Undone before export, as the lamp inset is.
    mural_shifted = [room_by_intended["PinBoard"]] + [o for o in MODEL_GROUPS["mural"] if o.parent is None]
    for o in mural_shifted:
        o.location.x += BACKDROP_INPUT["muralShift"]

    return scene, lamp_root, LAMP_ROOT_ORIGINAL, mural_shifted


# ---------------------------------------------------------------------------
# Backdrop
# ---------------------------------------------------------------------------
BACKDROP_OBJECTS = []


def new_material(name, hex_color, roughness, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    col = hex_to_linear(hex_color) if isinstance(hex_color, str) else tuple(hex_color)
    bsdf.inputs["Base Color"].default_value = (col[0], col[1], col[2], 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return m


def add_box(name, loc, dims, mat=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = (dims[0], dims[1], dims[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        o.data.materials.append(mat)
    return o


def add_plane(name, loc, scale, rot_y_deg, mat=None):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = (scale[0], scale[1], 1.0)
    o.rotation_euler = (0.0, math.radians(rot_y_deg), 0.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        o.data.materials.append(mat)
    return o


def build_backdrop(scene):
    global BACKDROP_OBJECTS
    BACKDROP_OBJECTS = []

    wall_mat = new_material("LM_BackdropWall", *BACKDROP_COLORS["BackdropWall"])
    floor_mat = new_material("LM_BackdropFloor", *BACKDROP_COLORS["BackdropFloor"])
    base_a_mat = new_material("LM_Baseboard_A", *BACKDROP_COLORS["Baseboard_A"])
    base_b_mat = new_material("LM_Baseboard_B", *BACKDROP_COLORS["Baseboard_B"])

    # Wall: three planeGeometry(width, height) rotated +90 deg about Y at BACKDROP_WALL.position
    # (src/config/scene.js): width along three Z (Blender -Y), normal +X. Blender's plane is
    # rotated about its Y axis, so its local X becomes the height: local size = (height, width).
    # (v1 had these swapped, which mis-registered the whole wall lightmap.)
    wall_x, wall_y, wall_z = BACKDROP_INPUT["wall"]["position"]
    wall_width, wall_height = BACKDROP_INPUT["wall"]["size"]
    wall = add_plane("BackdropWall", t2b((wall_x, wall_y, wall_z)), (wall_height, wall_width), 90.0, wall_mat)
    # Floor: 12 x 12 at three [0,0.004,0.75].
    floor = add_plane("BackdropFloor", t2b((0.0, 0.004, 0.75)), (12.0, 12.0), 0.0, floor_mat)
    # Baseboards.
    # Baseboards (BACKDROP_BASEBOARD): Blender box dims = (depth, length, height).
    baseboard = BACKDROP_INPUT["baseboard"]
    skirt, rail = baseboard["skirt"], baseboard["rail"]
    base_a = add_box("Baseboard_A", t2b((*skirt["center"], wall_z)),
                     (skirt["size"][0], baseboard["length"], skirt["size"][1]), base_a_mat)
    base_b = add_box("Baseboard_B", t2b((*rail["center"], wall_z)),
                     (rail["size"][0], baseboard["length"], rail["size"][1]), base_b_mat)
    BACKDROP_OBJECTS = [wall, floor, base_a, base_b]

    # Window wall + blind slats (src/scene/backdrop/window.js): only needed when the window
    # light is baked in (--bake-realtime-sun). Shadow rays only, invisible to everything else.
    occluders = BACKDROP_INPUT["windowOccluders"] if BAKE_REALTIME_SUN else []
    slat_mat = new_material("LM_Slats", "#111111", 1.0)
    for i, box in enumerate(occluders):
        sx, sy, sz = box["size"]
        o = add_box("WindowOccluder_%02d" % i, t2b(box["position"]), (sx, sz, sy), slat_mat)
        o.visible_camera = False
        o.visible_diffuse = False
        o.visible_glossy = False
        o.visible_transmission = False
        o.visible_shadow = True

    log("built backdrop (%d bake receivers + %d window occluders)" % (len(BACKDROP_OBJECTS), len(occluders)))
    return BACKDROP_OBJECTS


# ---------------------------------------------------------------------------
# Lights
# ---------------------------------------------------------------------------
def _set_shadow(data, enabled):
    data.use_shadow = enabled
    if hasattr(data, "use_soft_falloff"):
        data.use_soft_falloff = False  # pure inverse-square like three.js decay=2


def add_sun(scene, pos_three, intensity, hex_color, cast_shadow):
    data = bpy.data.lights.new("LM_Sun", type="SUN")
    data.energy = intensity  # three directional intensity == irradiance at normal incidence
    data.color = hex_to_linear(hex_color)
    data.angle = math.radians(SUN_SHADOW_ANGLE_DEG) if cast_shadow else 0.0
    _set_shadow(data, cast_shadow)
    obj = bpy.data.objects.new("LM_Sun", data)
    scene.collection.objects.link(obj)
    direction = (Vector((0.0, 0.0, 0.0)) - t2b(pos_three)).normalized()
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("-Z", "Y")
    return obj


def add_distance_window(data, cutoff):
    """Multiply the light by three.js' range window pow2(saturate(1 - (d/cutoff)^4))."""
    data.use_nodes = True
    nt = data.node_tree
    em = next(n for n in nt.nodes if n.type == "EMISSION")
    lp = nt.nodes.new("ShaderNodeLightPath")
    div = nt.nodes.new("ShaderNodeMath")
    div.operation = "DIVIDE"
    div.inputs[1].default_value = cutoff
    p4 = nt.nodes.new("ShaderNodeMath")
    p4.operation = "POWER"
    p4.inputs[1].default_value = 4.0
    sub = nt.nodes.new("ShaderNodeMath")
    sub.operation = "SUBTRACT"
    sub.use_clamp = True
    sub.inputs[0].default_value = 1.0
    sq = nt.nodes.new("ShaderNodeMath")
    sq.operation = "POWER"
    sq.inputs[1].default_value = 2.0
    nt.links.new(lp.outputs["Ray Length"], div.inputs[0])
    nt.links.new(div.outputs[0], p4.inputs[0])
    nt.links.new(p4.outputs[0], sub.inputs[1])
    nt.links.new(sub.outputs[0], sq.inputs[0])
    nt.links.new(sq.outputs[0], em.inputs["Strength"])


def add_point(scene, pos_three, intensity, hex_color, cutoff, shadow_radius):
    data = bpy.data.lights.new("LM_Point", type="POINT")
    data.energy = 4.0 * math.pi * intensity  # candela -> Blender W (verified by unit bake)
    data.color = hex_to_linear(hex_color)
    data.shadow_soft_size = shadow_radius or 0.0
    _set_shadow(data, shadow_radius is not None)
    add_distance_window(data, cutoff)
    obj = bpy.data.objects.new("LM_Point", data)
    scene.collection.objects.link(obj)
    obj.location = t2b(pos_three)
    return obj


def spot_blend_from_penumbra(angle, penumbra):
    cos_outer = math.cos(angle)
    cos_inner = math.cos(angle * (1.0 - penumbra))
    return max(0.0, min(1.0, (cos_inner - cos_outer) / (1.0 - cos_outer)))


def add_spot(scene, cfg):
    data = bpy.data.lights.new("LM_LampSpot", type="SPOT")
    half = cfg["angle"]
    # Blender spot power is point-equivalent (the cone masks, it does not focus).
    data.energy = 4.0 * math.pi * cfg["intensity"]
    data.color = hex_to_linear(cfg["color"])
    data.spot_size = min(math.radians(179.0), 2.0 * half)
    data.spot_blend = spot_blend_from_penumbra(half, cfg["penumbra"])
    data.shadow_soft_size = cfg["shadow_radius"]
    _set_shadow(data, True)
    add_distance_window(data, cfg["distance"])
    obj = bpy.data.objects.new("LM_LampSpot", data)
    scene.collection.objects.link(obj)
    obj.location = t2b(cfg["position"])
    direction = (t2b(cfg["target"]) - obj.location).normalized()
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("-Z", "Y")
    return obj


def build_lights(scene):
    # Only the lights created here exist: the imported GLBs carry no punctual lights and
    # the source .blend (with its own lamps) is never opened by this script.
    for o in [o for o in bpy.data.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(o, do_unlink=True)
    for pos, intensity, color, shadow in SUN_LIGHTS:
        if tuple(pos) == REALTIME_SUN_POSITION and not BAKE_REALTIME_SUN:
            continue
        obj = add_sun(scene, pos, intensity, color, shadow)
        if tuple(pos) == REALTIME_SUN_POSITION:
            LM_LIGHTS["realtime_sun"] = obj
        else:
            LM_LIGHTS["others"].append(obj)
    for pos, intensity, color, cutoff, shadow_radius in POINT_LIGHTS:
        add_point(scene, pos, intensity, color, cutoff, shadow_radius)
    LM_LIGHTS["lamp"] = add_spot(scene, SPOT)

    world = bpy.data.worlds.new("LM_World")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    col = hex_to_linear(AMBIENT_WORLD_COLOR)
    bg.inputs["Color"].default_value = (col[0], col[1], col[2], 1.0)
    # three ambientLight adds E = intensity everywhere; a uniform world of radiance L gives
    # E = pi*L on an unoccluded surface, so L = intensity/pi (occlusion is the bonus).
    bg.inputs["Strength"].default_value = AMBIENT_INTENSITY / math.pi
    scene.world = world
    log("built lights")


# ---------------------------------------------------------------------------
# Bake-only material overrides
# ---------------------------------------------------------------------------
def bake_material_overrides(materials):
    """Make every receiver a pure diffuse reflector for the irradiance bake.

    A DIFFUSE bake only measures the diffuse lobe: metallic (the chair/table frames read
    metalness from their ORM texture), transmissive (bulb glass) and emissive inputs either
    zero it or inject light that three.js does not have. Values are restored afterwards.
    """
    records = []
    for m in materials:
        if not m.use_nodes:
            continue
        for n in m.node_tree.nodes:
            if n.type != "BSDF_PRINCIPLED":
                continue
            for key, value in (("Metallic", 0.0), ("Transmission Weight", 0.0),
                               ("Emission Strength", 0.0), ("Coat Weight", 0.0)):
                s = n.inputs.get(key)
                if s is None:
                    continue
                links = [(l.from_socket) for l in s.links]
                for l in list(s.links):
                    m.node_tree.links.remove(l)
                records.append((m, s, s.default_value, links))
                s.default_value = value
    return records


def restore_material_overrides(records):
    for m, s, value, links in reversed(records):
        s.default_value = value
        for from_socket in links:
            m.node_tree.links.new(from_socket, s)


# ---------------------------------------------------------------------------
# Cycles / GPU
# ---------------------------------------------------------------------------
GPU_BACKENDS = ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI")


def enable_gpu_backend():
    """Enable the first Cycles GPU backend that exposes a device; return its name or None."""
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in GPU_BACKENDS:
        try:
            prefs.compute_device_type = backend
        except TypeError:
            continue  # backend not compiled into this Blender build
        prefs.get_devices()
        devices = [d for d in prefs.devices if d.type == backend]
        if not devices:
            continue
        for d in prefs.devices:
            d.use = d.type == backend
        log("Cycles using GPU (%s): %s" % (backend, ", ".join(d.name for d in devices)))
        return backend
    return None


def setup_cycles(scene, device="gpu"):
    """Configure Cycles for baking; return the backend actually used ("CPU" or a GPU API)."""
    scene.render.engine = "CYCLES"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.01
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = DIFFUSE_BOUNCES
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    backend = None
    if device == "gpu":
        try:
            backend = enable_gpu_backend()
        except Exception as exc:
            log("GPU setup failed (%s)" % exc)
        if backend is None:
            log("no usable GPU backend among %s; falling back to CPU" % ", ".join(GPU_BACKENDS))
    if backend is None:
        scene.cycles.device = "CPU"
        log("Cycles using CPU")
        return "CPU"
    scene.cycles.device = "GPU"
    return backend


# ---------------------------------------------------------------------------
# Lightmap UVs
# ---------------------------------------------------------------------------
def original_uv_layer_name(me):
    if len(me.uv_layers) == 0:
        return None
    return me.uv_layers[0].name


def smart_project(obj, layer_name, island_margin):
    me = obj.data
    idx = me.uv_layers.find(layer_name)
    if idx < 0:
        return
    me.uv_layers.active = me.uv_layers[idx]
    me.uv_layers[idx].active_render = True
    for i, uv in enumerate(me.uv_layers):
        if i != idx:
            uv.active_render = False
    select_only([obj])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=island_margin)
    bpy.ops.object.mode_set(mode="OBJECT")


def strip_project(me, size):
    """UV1 = TEXCOORD_0 stretched over a tile of `size` pixels."""
    uvs = uv_array(me, me.uv_layers[0].name).copy()
    low, high = uvs.min(axis=0), uvs.max(axis=0)
    uvs = (uvs - low) / (high - low) * np.array(size, dtype=np.float32)
    me.uv_layers["UV1"].data.foreach_set("uv", uvs.astype(np.float32).reshape(-1))


def ensure_uv_sets(objects):
    """Make sure every receiver has UV0 (created if absent) and a 'UV1' lightmap layer."""
    for o in objects:
        if not is_mesh(o):
            continue
        # Instanced glTF meshes are linked duplicates in Blender; each object needs its own
        # lightmap tile, otherwise the last tile assignment wins and the others overlap it.
        if o.data.users > 1:
            o.data = o.data.copy()
        me = o.data
        # 1) guarantee a TEXCOORD_0 so the lightmap layer lands on TEXCOORD_1
        if len(me.uv_layers) == 0:
            dummy = me.uv_layers.new(name="UVMap")
            dummy.name = "UVMap"
            smart_project(o, dummy.name, 0.002)
        # 2) append the lightmap layer (table already has 2 -> lightmap lands on TEXCOORD_2)
        if me.uv_layers.find("UV1") < 0:
            me.uv_layers.new(name="UV1")
        # 3) unwrap the lightmap layer (does not touch earlier layers)
        tile = strip_tile(o)
        if tile:
            strip_project(me, tile)
        else:
            smart_project(o, "UV1", 0.015)
    log("created UV1 on %d receivers" % len(objects))


def pin_textures_to_uv0(objects):
    """Make every material texture read TEXCOORD_0 explicitly.

    The glTF importer leaves that input unconnected, which means "the active UV layer", and
    the bake makes the lightmap layer active: normal and opacity maps were then read at the
    object's place in the atlas, so its baked light changed whenever the packing did.
    """
    for m in collect_materials(objects):
        names = {original_uv_layer_name(o.data) for o in objects if m.name in o.data.materials}
        for node in [n for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and not n.inputs["Vector"].is_linked]:
            if len(names) != 1:
                raise RuntimeError("%s is used with different UV layers: %s" % (m.name, sorted(names)))
            uv = m.node_tree.nodes.new("ShaderNodeUVMap")
            uv.uv_map = next(iter(names))
            m.node_tree.links.new(uv.outputs["UV"], node.inputs["Vector"])


def shelf_pack(sizes, atlas, gap, margin):
    order = sorted(range(len(sizes)), key=lambda i: -sizes[i][1])
    pos = {}
    x = margin
    y = margin
    row_h = 0.0
    for i in order:
        w, h = sizes[i]
        if x + w + margin > atlas:
            y += row_h + gap
            x = margin
            row_h = 0.0
        if y + h + margin > atlas:
            return None
        pos[i] = (x, y, w, h)
        x += w + gap
        row_h = max(row_h, h)
    return pos


def pack_group(objects, atlas, biases, gap=8.0, margin=8.0, eff=0.62, min_side=24.0, pad=4.0):
    data = []
    for o in objects:
        intended = INTENDED.get(o, o.name)
        area = max(mesh_loop_triangle_area_world(o), 1e-8)
        bias = biases.get(intended, 1.0)
        bb = uv_bbox(o.data, "UV1")
        bw = max(bb[2] - bb[0], 1e-8)
        bh = max(bb[3] - bb[1], 1e-8)
        data.append({
            "obj": o,
            "intended": intended,
            "area": area,
            "ab": area * bias,
            "aspect": bw / bh,
            "tile": strip_tile(o),
        })
    total = sum(d["ab"] for d in data)
    density = math.sqrt(eff * atlas * atlas / max(total, 1e-8))
    rects = None
    for _ in range(240):
        sizes = []
        for d in data:
            if d["tile"]:
                sizes.append((d["tile"][0] + 2.0 * pad, d["tile"][1] + 2.0 * pad))
                continue
            area_px = density * density * d["ab"]
            w = math.sqrt(max(area_px * d["aspect"], 1e-12))
            h = area_px / max(w, 1e-12)
            w = max(w, min_side)
            h = max(h, min_side)
            w = min(w, atlas - 2.0 * margin)
            h = min(h, atlas - 2.0 * margin)
            sizes.append((w, h))
        rects = shelf_pack(sizes, atlas, gap, margin)
        if rects is not None:
            break
        density *= 0.985
    if rects is None:
        raise RuntimeError("Atlas packing failed")

    results = []
    for i, d in enumerate(data):
        x, y, w, h = rects[i]
        d["rect"] = (x, y, w, h)
        d["pad"] = pad
        results.append(d)
    return results


def apply_tiles(items, atlas):
    for d in items:
        o = d["obj"]
        me = o.data
        layer = me.uv_layers[me.uv_layers.find("UV1")]
        arr = np.empty(len(me.loops) * 2, dtype=np.float32)
        layer.data.foreach_get("uv", arr)
        arr = arr.reshape(-1, 2)
        mn = arr.min(axis=0)
        mx = arr.max(axis=0)
        bw = float(mx[0] - mn[0])
        bh = float(mx[1] - mn[1])
        x, y, w, h = d["rect"]
        pad = d["pad"]
        tx0 = (x + pad) / atlas
        ty0 = (y + pad) / atlas
        tw = (w - 2.0 * pad) / atlas
        th = (h - 2.0 * pad) / atlas
        if bw < 1e-8 and bh < 1e-8:
            arr[:, 0] = tx0 + tw * 0.5
            arr[:, 1] = ty0 + th * 0.5
        else:
            su = tw / bw if bw > 1e-8 else 1e9
            sv = th / bh if bh > 1e-8 else 1e9
            s = min(su, sv)
            ox = tx0 + (tw - bw * s) * 0.5
            oy = ty0 + (th - bh * s) * 0.5
            arr[:, 0] = (arr[:, 0] - mn[0]) * s + ox
            arr[:, 1] = (arr[:, 1] - mn[1]) * s + oy
        layer.data.foreach_set("uv", arr.reshape(-1))
        layer.active_render = True
        d["used_px"] = max((w - 2 * pad), 1.0) * max((h - 2 * pad), 1.0)
        d["texel_density"] = math.sqrt(d["used_px"] / max(d["area"], 1e-8))
    log("packed %d objects into %dpx atlas" % (len(items), atlas))


# ---------------------------------------------------------------------------
# Image helpers
# ---------------------------------------------------------------------------
def new_atlas_image(name, size):
    img = bpy.data.images.new(name, width=size, height=size, alpha=False, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    img.generated_color = (0.0, 0.0, 0.0, 1.0)
    return img


def image_pixels(img):
    w, h = img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    return arr.reshape(h, w, 4)


def write_pixels(img, rgb):
    h, w = rgb.shape[0], rgb.shape[1]
    arr = np.ones((h, w, 4), dtype=np.float32)
    arr[:, :, :3] = rgb
    img.pixels.foreach_set(arr.reshape(-1))


def write_png_rgb8(path, rgb01):
    """Write an 8-bit RGB PNG from Blender-ordered (bottom-up) float data in [0,1].

    Written directly (zlib + PNG 'Sub' filter) so no Blender view transform, colour
    management or dithering can touch the values: the file holds exactly the encoded
    numbers documented in lightmap_info.json.
    """
    import struct
    import zlib
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = np.clip(np.rint(rgb01[::-1] * 255.0), 0, 255).astype(np.uint8)  # top-down
    h, w = data.shape[0], data.shape[1]
    sub = data.astype(np.int16)
    sub[:, 1:, :] = (sub[:, 1:, :] - data[:, :-1, :].astype(np.int16)) % 256
    rows = np.concatenate([np.ones((h, 1), np.uint8), sub.astype(np.uint8).reshape(h, w * 3)], axis=1)

    def chunk(tag, payload):
        c = struct.pack(">I", len(payload)) + tag + payload
        return c + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(rows.tobytes(), 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as fh:
        fh.write(png)
    log("saved %s (%.1f KB)" % (path, os.path.getsize(path) / 1024.0))


# ---------------------------------------------------------------------------
# Bake
# ---------------------------------------------------------------------------
def collect_materials(objects):
    mats = []
    seen = set()
    for o in objects:
        for m in o.data.materials:
            if m is not None and m.name not in seen:
                seen.add(m.name)
                mats.append(m)
    return mats


def add_target_nodes(materials, image):
    records = []
    for m in materials:
        if not m.use_nodes:
            m.use_nodes = True
        nt = m.node_tree
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = image
        node.extension = "EXTEND"
        for n in nt.nodes:
            n.select = False
        node.select = True
        nt.nodes.active = node
        records.append((m, node))
    return records


def set_target_image(records, image):
    for _m, node in records:
        node.image = image


def remove_target_nodes(records):
    for m, node in records:
        try:
            m.node_tree.nodes.remove(node)
        except Exception:
            pass


def ao_override(materials, distance):
    records = []
    done = set()
    for m in materials:
        if not m.use_nodes or m.name in done:
            continue
        done.add(m.name)
        nt = m.node_tree
        outs = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"]
        if not outs:
            continue
        out = next((n for n in outs if getattr(n, "is_active_output", False)), outs[0])
        surf = out.inputs.get("Surface")
        prev_socket = None
        if surf is not None and surf.is_linked:
            prev_socket = surf.links[0].from_socket
            nt.links.remove(surf.links[0])
        ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
        ao.inputs["Distance"].default_value = distance
        ao.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        ao.only_local = False
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        em.inputs["Strength"].default_value = 1.0
        nt.links.new(ao.outputs["Color"], em.inputs["Color"])
        if surf is not None:
            nt.links.new(em.outputs["Emission"], surf)
        records.append((nt, surf, ao, em, prev_socket))
    return records


def ao_restore(records):
    for nt, surf, ao, em, prev_socket in records:
        for link in list(surf.links):
            nt.links.remove(link)
        if prev_socket is not None:
            nt.links.new(prev_socket, surf)
        for node in (ao, em):
            try:
                nt.nodes.remove(node)
            except Exception:
                pass


def set_lightmap_active(objects):
    for o in objects:
        me = o.data
        idx = me.uv_layers.find("UV1")
        if idx < 0:
            continue
        me.uv_layers.active = me.uv_layers[idx]
        for i, uv in enumerate(me.uv_layers):
            uv.active_render = (i == idx)


def restore_uv0_active(objects):
    for o in objects:
        me = o.data
        if len(me.uv_layers) == 0:
            continue
        me.uv_layers.active = me.uv_layers[0]
        for i, uv in enumerate(me.uv_layers):
            uv.active_render = (i == 0)


def bake_isolated(targets, img, keep_lights, world_on, passes):
    """Bake into img with only keep_lights (and optionally the world) contributing."""
    scene = bpy.context.scene
    others = [o for o in bpy.data.objects if o.type == "LIGHT" and o not in keep_lights]
    saved_flags = [(o, o.hide_render) for o in others]
    bg = scene.world.node_tree.nodes.get("Background")
    world_strength = bg.inputs["Strength"].default_value
    t = time.time()
    try:
        for o in others:
            o.hide_render = True
        if not world_on:
            bg.inputs["Strength"].default_value = 0.0
        set_target_image(targets, img)
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, use_clear=True,
                            margin=12, margin_type="ADJACENT_FACES")
    finally:
        for o, flag in saved_flags:
            o.hide_render = flag
        bg.inputs["Strength"].default_value = world_strength
    return time.time() - t


def bake_group(name, objects, lightmap_img, ao_img, do_ao=True, sun_img=None, lamp_img=None):
    materials = collect_materials(objects)
    log("baking %s: %d objects, %d materials, %d samples" %
        (name, len(objects), len(materials), SAMPLES))
    set_lightmap_active(objects)
    targets = add_target_nodes(materials, lightmap_img)
    select_only(objects)

    t = time.time()
    bpy.ops.object.bake(
        type="DIFFUSE",
        pass_filter={"DIRECT", "INDIRECT"},
        use_clear=True,
        margin=12,
        margin_type="ADJACENT_FACES",
    )
    lightmap_seconds = time.time() - t
    log("  diffuse bake %.1fs" % lightmap_seconds)

    if sun_img is not None:
        # Direct-only bake of the realtime sun alone (same shadows, same materials).
        dt = bake_isolated(targets, sun_img, [LM_LIGHTS["realtime_sun"]], False, {"DIRECT"})
        lightmap_seconds += dt
        log("  realtime-sun direct bake %.1fs" % dt)

    if lamp_img is not None:
        # Lamp spot alone, direct + bounces: the app drives it with the lamp state/flicker,
        # independently of roomPower (as the old realtime spotLight was).
        dt = bake_isolated(targets, lamp_img, [LM_LIGHTS["lamp"]], False, {"DIRECT", "INDIRECT"})
        lightmap_seconds += dt
        log("  lamp-only bake %.1fs" % dt)

    set_target_image(targets, lightmap_img)
    ao_seconds = 0.0
    if do_ao:
        set_target_image(targets, ao_img)
        rec = ao_override(materials, AO_DISTANCE)
        scene = bpy.context.scene
        scene.cycles.samples = AO_SAMPLES
        t = time.time()
        bpy.ops.object.bake(
            type="EMIT",
            use_clear=True,
            margin=12,
            margin_type="ADJACENT_FACES",
        )
        ao_seconds = time.time() - t
        ao_restore(rec)
        scene.cycles.samples = SAMPLES
        log("  AO bake %.1fs" % ao_seconds)

    remove_target_nodes(targets)
    restore_uv0_active(objects)
    return lightmap_seconds, ao_seconds


def bake_plant(objects, path):
    """Irradiance of the wall plant per vertex, room and lamp apart like the atlases.

    The importer keeps the glTF vertex order, so the lists in `path` line up with the source
    accessors (apply_lightmap_uv1.mjs checks the positions). The leaf normal map is left out:
    one sample per vertex would pick up random veins; the app applies it per pixel.
    """
    scene = bpy.context.scene
    for m in collect_materials(objects):
        for link in [l for l in m.node_tree.links if l.to_node.type == "BSDF_PRINCIPLED" and l.to_socket.name == "Normal"]:
            m.node_tree.links.remove(link)
    for o in objects:
        layer = o.data.color_attributes.new("LM_Vertex", "FLOAT_COLOR", "POINT")
        o.data.color_attributes.active_color = layer
    select_only(objects)

    def bake(lamp_only):
        bg = scene.world.node_tree.nodes.get("Background")
        world_strength = bg.inputs["Strength"].default_value
        others = [o for o in bpy.data.objects if o.type == "LIGHT" and o is not LM_LIGHTS["lamp"]]
        if lamp_only:
            bg.inputs["Strength"].default_value = 0.0
            for o in others:
                o.hide_render = True
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="VERTEX_COLORS")
        bg.inputs["Strength"].default_value = world_strength
        for o in others:
            o.hide_render = False
        result = {}
        for o in objects:
            rgba = np.empty(len(o.data.vertices) * 4, dtype=np.float32)
            o.data.color_attributes["LM_Vertex"].data.foreach_get("color", rgba)
            result[o] = rgba.reshape(-1, 4)[:, :3].astype(np.float64) * math.pi  # bake = E/pi
        return result

    samples, t = scene.cycles.samples, time.time()
    scene.cycles.samples = PLANT_SAMPLES
    full, lamp = bake(False), bake(True)
    scene.cycles.samples = samples
    data = {}
    for o in objects:
        room = np.maximum(full[o] - lamp[o], 0.0)
        position = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
        o.data.vertices.foreach_get("co", position)
        position = position.reshape(-1, 3)
        data[INTENDED[o]] = {
            "position": np.stack([position[:, 0], position[:, 2], -position[:, 1]], axis=1).round(5).tolist(),
            "room": room.round(5).tolist(),
            "lamp": lamp[o].round(5).tolist(),
        }
        log("plant %s: %d vertices, median E room %.4f lamp %.4f" % (INTENDED[o], len(room), np.median(room), np.median(lamp[o])))
        o.data.color_attributes.remove(o.data.color_attributes["LM_Vertex"])
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(data, fh, separators=(",", ":"))
    log("plant vertex light %.1fs -> %s" % (time.time() - t, path))


def linear_to_srgb_np(x):
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1.0 / 2.4) - 0.055)


def encode_lightmap(img, scale_exclude=()):
    """Baked DIFFUSE (colour off) -> three.js irradiance E -> 8-bit sRGB-curve + scale.

    scale_exclude: atlas tiles (x, y, w, h in px) left out of the scale percentile, grown by
    BAKE_MARGIN_PX since the bake margin bleeds their texels into the gaps around them. The lamp's
    own parts sit centimetres from the spot; once the spot casts shadows, the lit texels
    elsewhere thin out and those near-field hot spots would set the scale (thousands instead
    of ~50), crushing everything else into a few 8-bit codes. They clip instead.
    """
    px = image_pixels(img)
    irradiance = px[:, :, :3].astype(np.float64) * math.pi  # bake = E/pi (unit-tested)
    lum = irradiance.max(axis=2)
    covered = lum > 1e-6
    reference = covered.copy()
    for x, y, w, h in scale_exclude:
        m = BAKE_MARGIN_PX
        reference[max(0, int(y) - m):int(math.ceil(y + h)) + m, max(0, int(x) - m):int(math.ceil(x + w)) + m] = False
    vals = lum[covered] if covered.any() else np.array([1.0])
    ref_vals = lum[reference] if reference.any() else vals
    p = float(np.percentile(ref_vals, LM_SCALE_PERCENTILE))
    # round the scale up to 2 significant digits so it is easy to type as lightMapIntensity
    mag = 10.0 ** math.floor(math.log10(max(p, 1e-6)))
    scale = math.ceil(p / mag * 10.0) / 10.0 * mag
    clipped = float((lum > scale).sum()) / max(1, int(covered.sum()))
    encoded = linear_to_srgb_np(irradiance / scale)
    # round-trip error of the 8-bit sRGB quantisation on covered texels (relative, in E)
    q = np.rint(encoded * 255.0) / 255.0
    dec = np.where(q <= 0.04045, q / 12.92, ((q + 0.055) / 1.055) ** 2.4) * scale
    rel = np.abs(dec - np.minimum(irradiance, scale)) / np.maximum(irradiance, 1e-3)
    stats = {
        "scale": round(scale, 4),
        "irradiance_max": round(float(vals.max()), 4),
        "irradiance_p50": round(float(np.percentile(vals, 50)), 4),
        "irradiance_p99_9": round(p, 4),
        "fraction_texels_clipped": round(clipped, 6),
        "quantization_rel_error_p50": round(float(np.percentile(rel[covered], 50)), 4),
        "quantization_rel_error_p99": round(float(np.percentile(rel[covered], 99)), 4),
    }
    return encoded.astype(np.float32), stats


def prepare_ao(img):
    px = image_pixels(img)
    ao = np.clip(px[:, :, 0], 0.0, 1.0)
    rgb = np.repeat(ao[:, :, None], 3, axis=2)
    return rgb.astype(np.float32), {
        "ao_min": round(float(ao.min()), 4), "ao_mean": round(float(ao.mean()), 4),
        "ao_max": round(float(ao.max()), 4)}


# ---------------------------------------------------------------------------
# Preview render
# ---------------------------------------------------------------------------
def render_preview(scene, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    cam_data = bpy.data.cameras.new("LM_PreviewCam")
    cam_data.sensor_fit = "VERTICAL"
    cam_data.angle = math.radians(34.0)
    cam_data.clip_start = 0.1
    cam_data.clip_end = 40.0
    cam = bpy.data.objects.new("LM_PreviewCam", cam_data)
    scene.collection.objects.link(cam)
    loc = t2b((3.15, 1.75, 1.15))
    target = t2b((0.18, 0.88, 1.16))
    cam.location = loc
    cam.rotation_mode = "QUATERNION"
    cam.rotation_quaternion = (target - loc).normalized().to_track_quat("-Z", "Y")
    scene.camera = cam

    scene.cycles.samples = PREVIEW_SAMPLES
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 2.0  # brighten the moody reference for inspection
    scene.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    log("preview render %.1fs -> %s" % (time.time() - t, path))


# ---------------------------------------------------------------------------
# Export
# ---------------------------------------------------------------------------
def set_object_names(objs, mapping):
    for o in objs:
        o.name = mapping[o]


def export_glb(objects, path, clear_materials=False, unhide=False):
    if unhide:
        for o in objects:
            o.hide_render = False
    if clear_materials:
        for o in objects:
            if is_mesh(o):
                o.data.materials.clear()
    select_only(objects)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        use_visible=False,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_extras=False,
        export_image_format="AUTO",
    )
    log("exported %s (%.1f KB)" % (path, os.path.getsize(path) / 1024.0))


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    os.makedirs(WEB_OUT_DIR, exist_ok=True)
    os.makedirs(TEX_OUT_DIR, exist_ok=True)

    scene, lamp_root, lamp_root_original, mural_shifted = build_scene()
    build_backdrop(scene)
    build_lights(scene)
    device_backend = setup_cycles(scene, ARGS.device)

    plant_objs = [o for o in MODEL_GROUPS["plant"] if is_mesh(o)]
    plant_overrides = bake_material_overrides(list(bpy.data.materials))
    bake_plant(plant_objs, os.path.join(BAKE_DIR, "plant_light.json"))
    restore_material_overrides(plant_overrides)
    if ARGS.plant_only:
        log("DONE (plant only)")
        return

    room_objs = MODEL_GROUPS["room"]
    crt_objs = MODEL_GROUPS["crt"]
    lamp_objs = MODEL_GROUPS["lamp"]
    mural_objs = MODEL_GROUPS["mural"]

    room_visible = [o for o in room_objs if INTENDED[o] not in ROOM_HIDDEN]
    props = [o for o in (room_visible + crt_objs + lamp_objs + mural_objs) if is_mesh(o)]

    ensure_uv_sets(props)
    ensure_uv_sets(BACKDROP_OBJECTS)
    pin_textures_to_uv0(props)
    pin_textures_to_uv0(BACKDROP_OBJECTS)

    prop_items = pack_group(props, ATLAS, PROP_BIAS)
    apply_tiles(prop_items, ATLAS)
    back_items = pack_group(BACKDROP_OBJECTS, ATLAS, BACKDROP_BIAS)
    apply_tiles(back_items, ATLAS)

    lm_props = new_atlas_image("LM_lightmap_props", ATLAS)
    ao_props = new_atlas_image("LM_ao_props", ATLAS)
    lm_back = new_atlas_image("LM_lightmap_backdrop", ATLAS)
    ao_back = new_atlas_image("LM_ao_backdrop", ATLAS)

    overrides = bake_material_overrides(list(bpy.data.materials))
    sun_props = new_atlas_image("LM_sun_props", ATLAS) if SUBTRACT_REALTIME_SUN else None
    sun_back = new_atlas_image("LM_sun_backdrop", ATLAS) if SUBTRACT_REALTIME_SUN else None
    lamp_props = new_atlas_image("LM_lamp_props", ATLAS)
    lamp_back = new_atlas_image("LM_lamp_backdrop", ATLAS)
    t_props_lm, t_props_ao = bake_group("props", props, lm_props, ao_props, sun_img=sun_props, lamp_img=lamp_props)
    t_back_lm, t_back_ao = bake_group("backdrop", BACKDROP_OBJECTS, lm_back, ao_back, sun_img=sun_back, lamp_img=lamp_back)
    # room = all - lamp (- realtime sun direct); lights add linearly, so room + lamp = all.
    for full, sun, lamp in ((lm_props, sun_props, lamp_props), (lm_back, sun_back, lamp_back)):
        a = image_pixels(full)[:, :, :3] - image_pixels(lamp)[:, :, :3]
        if sun is not None:
            a = a - image_pixels(sun)[:, :, :3]
        write_pixels(full, np.maximum(a, 0.0).astype(np.float32))
    log("split atlases into room (minus lamp%s) and lamp-only" % (" and realtime-sun direct" if SUBTRACT_REALTIME_SUN else ""))
    if PREVIEW_PATH:
        render_preview(scene, PREVIEW_PATH)
    restore_material_overrides(overrides)

    lamp_tiles = [d["rect"] for d in prop_items if d["obj"] in lamp_objs]
    props_rgb, props_lm_stats = encode_lightmap(lm_props, lamp_tiles)
    back_rgb, back_lm_stats = encode_lightmap(lm_back)
    lamp_props_rgb, lamp_props_stats = encode_lightmap(lamp_props, lamp_tiles)
    lamp_back_rgb, lamp_back_stats = encode_lightmap(lamp_back)
    log("props lamp lightmap %s" % lamp_props_stats)
    log("backdrop lamp lightmap %s" % lamp_back_stats)
    props_ao_rgb, props_ao_stats = prepare_ao(ao_props)
    back_ao_rgb, back_ao_stats = prepare_ao(ao_back)
    log("props lightmap %s" % props_lm_stats)
    log("backdrop lightmap %s" % back_lm_stats)

    write_png_rgb8(os.path.join(TEX_OUT_DIR, "lightmap_props.png"), props_rgb)
    write_png_rgb8(os.path.join(TEX_OUT_DIR, "lightmap_backdrop.png"), back_rgb)
    write_png_rgb8(os.path.join(TEX_OUT_DIR, "lightmap_props_lamp.png"), lamp_props_rgb)
    write_png_rgb8(os.path.join(TEX_OUT_DIR, "lightmap_backdrop_lamp.png"), lamp_back_rgb)
    write_png_rgb8(os.path.join(TEX_OUT_DIR, "ao_props.png"), props_ao_rgb)
    write_png_rgb8(os.path.join(TEX_OUT_DIR, "ao_backdrop.png"), back_ao_rgb)

    # Restore the lamp's original local frame before export.
    lamp_root.location = lamp_root_original
    for o in mural_shifted:
        o.location.x -= BACKDROP_INPUT["muralShift"]

    # --- exports -----------------------------------------------------------
    # Room first (its hidden duplicates carry the materials the app reuses).
    set_object_names(room_objs, INTENDED)
    export_glb(room_objs, os.path.join(WEB_OUT_DIR, "desk_room_lightmap.glb"),
               clear_materials=False, unhide=True)
    delete_objects(room_objs)

    set_object_names(crt_objs, INTENDED)
    export_glb(crt_objs, os.path.join(WEB_OUT_DIR, "crt_lightmap.glb"),
               clear_materials=True)
    delete_objects(crt_objs)

    set_object_names(lamp_objs, INTENDED)
    export_glb(lamp_objs, os.path.join(WEB_OUT_DIR, "lamp_lightmap.glb"),
               clear_materials=True)
    delete_objects(lamp_objs)

    set_object_names(mural_objs, INTENDED)
    export_glb(mural_objs, os.path.join(WEB_OUT_DIR, "mural_case_props_lightmap.glb"),
               clear_materials=False)
    delete_objects(mural_objs)

    # Backdrop is a new model; give its nodes friendly names.
    back_names = {
        "BackdropWall": "BackdropWall",
        "BackdropFloor": "BackdropFloor",
        "Baseboard_A": "BackdropBaseboard_Skirt",
        "Baseboard_B": "BackdropBaseboard_Rail",
    }
    for o in BACKDROP_OBJECTS:
        o.name = back_names.get(INTENDED.get(o, o.name), o.name)
    export_glb(BACKDROP_OBJECTS, os.path.join(WEB_OUT_DIR, "backdrop_lightmap.glb"),
               clear_materials=False)

    if QUICK:
        log("quick mode: outputs in %s; %s left untouched" % (BAKE_DIR, INFO_PATH))
        log("DONE")
        return

    # --- summary -----------------------------------------------------------
    # Imported by the app (encoding.scale), so this file is versioned: keep it small and
    # free of machine-specific absolute paths. Everything under bake/ is regenerable.
    info = {
        "generated_by": "scripts/blender/bake_lightmap.py",
        "generated_at": datetime.date.today().isoformat(),
        "blender": bpy.app.version_string,
        "device": device_backend,
        "atlas_size": {"props": ATLAS, "backdrop": ATLAS},
        "bake_samples": SAMPLES,
        "ao_samples": AO_SAMPLES,
        "diffuse_bounces": DIFFUSE_BOUNCES,
        "realtime_sun_excluded": not BAKE_REALTIME_SUN,
        "encoding": {
            "type": "srgb8_scaled",
            "file_format": "PNG, 8-bit RGB, no alpha, no gAMA/iCCP chunk",
            "texture_colorSpace": "srgb",
            "scale": {"props": props_lm_stats["scale"], "backdrop": back_lm_stats["scale"], "props_lamp": lamp_props_stats["scale"], "backdrop_lamp": lamp_back_stats["scale"]},
            "decode": "E = srgb_to_linear(texel) * scale, E in three.js irradiance units (a directional light of intensity 1 at normal incidence gives E = 1).",
            "three_js": "texture.colorSpace = THREE.SRGBColorSpace (the GPU decodes sRGB8 to linear, so the shader sees srgb_to_linear(texel)); material.lightMapIntensity = scale * roomPower.",
            "why": "8-bit PNGs reach WebGL as 8-bit anyway (16-bit PNG gains nothing in the browser). Storing E/scale with the sRGB transfer curve spends the 256 codes perceptually: the scene is mostly dark (median E << scale), where a linear 8-bit ramp would band badly. RGBM would need a custom shader chunk; this needs none.",
            "clipping": "scale = %.1fth percentile of E over covered texels (rounded up); brighter texels (hot spot right under the lamp) clip to scale." % LM_SCALE_PERCENTILE,
            "stats": {"props": props_lm_stats, "backdrop": back_lm_stats, "props_lamp": lamp_props_stats, "backdrop_lamp": lamp_back_stats},
        },
        "uv": {
            "lightmap_layer": "UV1",
            "texcoord": "TEXCOORD_1 (Table_Rough: TEXCOORD_2)",
        },
    }

    def _portable(value):
        if isinstance(value, dict):
            return {k: _portable(v) for k, v in value.items()}
        if isinstance(value, list):
            return [_portable(v) for v in value]
        if isinstance(value, str) and os.path.isabs(value) and value.startswith(REPO_ROOT):
            return os.path.relpath(value, REPO_ROOT).replace(os.sep, "/")
        return value

    info = _portable(info)
    os.makedirs(os.path.dirname(INFO_PATH), exist_ok=True)
    with open(INFO_PATH, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(info, fh, indent=2)
        fh.write("\n")
    log("wrote %s" % INFO_PATH)
    log("DONE")


if __name__ == "__main__":
    main()
