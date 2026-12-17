# Asset pipeline

Offline tooling that turns the Blender sources into the files the site loads from
`public/`. Nothing here runs during `npm run build`: the site ships the committed outputs.

The full flow diagram, the per-script table (tools, inputs, outputs, what is versioned)
and the stale-output guards are in [scripts/README.md](../scripts/README.md). This page
covers encode settings, the lighting bake and how to re-run each step.

## Required tools

| Tool | Used by |
| --- | --- |
| Node 26 LTS (min. 22.12) | every `npm run` script (glTF Transform, meshoptimizer, sharp) |
| Blender 5.2 or newer | `bake:lightmap`, `scripts/blender/*.py` (`BLENDER_PATH` or `blender` on `PATH`) |
| KTX-Software 4.4.2 | `toktx` for every encode, `ktx` for `check:ktx2` (`TOKTX_PATH` / `KTX_PATH`, then `PATH`, then `C:\Program Files\KTX-Software\bin`) |
| Python 3.10+ with Pillow | `scripts/assets/optimize_glb_for_web.py` (`py -m pip install -r requirements.txt`) |
| Playwright Chromium | `bake:wall` (`npx playwright install chromium`) |

## Local-only sources

The office room comes from a third-party pack (`OfficeAssets_free`) whose redistribution
licence is unknown. `desk_room_fixed.glb`, `desk_room_web.glb` and
`mural_case_props.blend` stay on the author's machine and are git-ignored, as are the
intermediate folders `bake/` and `artifacts/`. A fresh clone can run `sync:projects`,
`bake:wall`, `compose:poster`, `encode:textures` and `assets:revisions`, but not the room repair, the bake,
`lightmap:uv1`, `optimize:models` or `check:ktx2`.

## Running the pipeline

Full order, from the repository root:

1. Room repair (Blender, needs the pack's `.blend`):
   ```powershell
   $env:OFFICE_ASSETS_BLEND = "C:\path\to\OfficeAssets_free.blend"
   blender --background $env:OFFICE_ASSETS_BLEND --python-exit-code 1 --python scripts\blender\repair_office_model.py -- --blend-output "$env:TEMP\OfficeAssets_portfolio.blend" --glb-output assets\source\models\desk_room_fixed.glb
   ```
   Composes monitor and chair for the front view, applies the Wood Table 001 top, adds the
   mug and lamp bulb, fixes materials and transparency, and rewrites
   `assets/source/textures/wood_table_001/wood_table_001_diff_portfolio.jpg`. It refuses to
   write `--blend-output` over the open `.blend`.
2. Web copy of the room (resizes embedded images, swaps in the photo):
   ```powershell
   py scripts\assets\optimize_glb_for_web.py assets\source\models\desk_room_fixed.glb assets\source\models\desk_room_web.glb --max-dimension 1024 --jpeg-quality 88 --photo-image assets\family-photo.jpg --force
   ```
3. Mural props (procedural, from the `PinBoard` of the room; layout in `src/data/mural.json`,
   so editing a paper's size, place or tacks means re-running this step and the bake):
   ```powershell
   blender --background --factory-startup --python-exit-code 1 --python scripts\blender\create_mural_case_props.py -- --source-glb assets\source\models\desk_room_fixed.glb --blend-output assets\source\blender\mural_case_props.blend --glb-output assets\source\models\mural_case_props.glb
   ```
4. Wall plant (procedural pothos on a shelf, no inputs):
   ```powershell
   blender --background --factory-startup --python-exit-code 1 --python scripts\blender\create_wall_plant.py -- --glb-output assets\source\models\wall_plant.glb
   ```
   Its light is baked per vertex, so a new plant needs at least
   `npm run bake:lightmap -- --plant-only` (seconds), and the full bake for its shade on the wall.
5. Lightmap bake: `npm run bake:lightmap` (options after `--`, see below).
6. `npm run assets:lightmap`, which chains `lightmap:uv1`, `encode:lightmaps` and `optimize:models`.
7. `npm run bake:wall`, `npm run compose:poster`, then `npm run encode:textures` for the wall,
   the poster print (Resident Evil 2 cover, © CAPCOM, fan tribute) and the floor.
8. `npm run check:ktx2` (optional quality report).

`optimize:models`, `encode:lightmaps` and `encode:textures` finish with
`assets:revisions`, so cache-busting needs no manual step.

## Lighting bake

`scripts/blender/bake_lightmap.py` builds a fresh scene from the five source GLBs (it never
opens or edits a `.blend`), rebuilds the three.js-only backdrop (wall, floor, baseboards,
blind slats), recreates the scene lights and bakes in Cycles:

- DIFFUSE pass (direct + indirect, colour off, i.e. irradiance / π), 128 samples, adaptive
  sampling, OpenImageDenoise, 3 diffuse bounces, 12 px margin. Materials are forced
  non-metallic and non-emissive for the bake.
- Second UV set (`UV1` → `TEXCOORD_1`) packed per atlas: **props** (desk, chair, board,
  keyboard, mouse, small props, CRT, lamp, mural props) and **backdrop** (wall, floor,
  baseboards). `Table_Rough` already uses `TEXCOORD_1` for its wood, so its lightmap UV is
  `TEXCOORD_2` (`lightMap.channel = 2`).
- The mural papers are pinned flat to the cork (1 to 3 mm in front of it), so they block no
  light rays: they shade neither the cork nor each other, and only receive light.
- The mural push pins and string are a few millimetres wide. An automatic unwrap cuts them into
  islands smaller than a texel, which bake as black marks, so their `TEXCOORD_0` strip (around,
  along) is reused as the lightmap UV in a tile of fixed size (`STRIP_TILES`).
- The wall plant has about 270 overlapping leaves, far too many islands for an atlas tile. Its
  irradiance is baked per vertex instead (1024 samples, room and lamp apart) into
  `bake/plant_light.json`; `lightmap:uv1` stores it in the model as `_LIGHT_ROOM` and
  `_LIGHT_LAMP` (8 bits, `sqrt(E / scale)`, scales in the mesh extras).
- Material textures are tied to `TEXCOORD_0` before baking (`pin_textures_to_uv0`). Left
  unconnected they follow the active UV layer, which is the lightmap one during the bake.
- AO atlases (0.30 m) are also baked but not used: the lightmap already contains
  occlusion, and three.js `aoMap` would darken it twice.

Options: `--plant-only` (just the plant's vertex light), `--quick` (32 samples, 512 px, writes to `bake/quick/` and leaves `src/data/`
alone), `--samples N`, `--atlas N`, `--bounces N`, `--device cpu|gpu`, `--preview [PATH]`,
`--bake-realtime-sun`. Example: `npm run bake:lightmap -- --quick`.

### Light conversion (three.js → Blender)

Verified with a unit bake in Blender 5.2 (white plane, DIFFUSE bake, colour off):

| three.js light | Blender equivalent |
| --- | --- |
| `directionalLight` intensity I | Sun, strength = I (W/m²) |
| `pointLight` / `spotLight` intensity I (cd) | power = 4π × I (W); Blender's cone only masks, it does not concentrate power |
| `ambientLight` intensity I | world strength = I / π, same colour |
| `distance` cutoff | three's window `(1 − (d/distance)⁴)²` rebuilt in the light node tree from Light Path → Ray Length |
| spot `angle` / `penumbra` | `spot_size = 2 × angle`; `spot_blend` matched to the same cosine range |

The drei `<Environment>` is not baked: it drives specular reflections, which a lightmap
cannot reproduce.

### What stays realtime

The main directional light (0.72, `#ffbd78`) stays realtime because it is the only source
of specular highlights on metal parts and it casts the blind-slat and desk shadows. Its
direct diffuse is subtracted from the bake; its bounce stays in the lightmap:

```
lamp atlas = bake(desk-lamp spot only, direct + indirect)
room atlas = bake(all lights, direct + indirect) − lamp − bake(key light, direct only)
```

Every other light (fills, rim, CRT/desk point lights, ambient, lamp spot) exists only in
the lightmaps. Realtime lights went from 6 to 1.

### Lightmap encoding

- Stored as 8-bit PNG with the sRGB transfer curve applied to `E / scale`, one linear scale
  per atlas: the 99.9th percentile of irradiance, rounded up to 2 significant digits.
  Decoding is `E = srgb_to_linear(texel) × scale`, so the app loads them with
  `colorSpace = SRGBColorSpace` (the GPU linearises for free) and
  `lightMapIntensity = scale`.
- Current scales (`src/data/lightmap_info.json` → `encoding.scale`): props 6.6, backdrop
  3.6, props_lamp 57, backdrop_lamp 18.
- `encode:lightmaps` writes UASTC (quality 3, RDO λ 1, zstd 20), tagged sRGB, RGB target,
  full mips, no vertical flip (the PNGs are already in glTF UV order, matching
  `flipY = false`). UASTC instead of ETC1S because ETC1S bands visibly in long, dark
  gradients.
- Props atlases stay 2048 px (at 1024 px contact shadows dropped to 29.6 dB). Backdrop
  atlases hold only large, smooth surfaces and are downscaled to 1024 px with Lanczos
  (~35 dB, about a quarter of the bytes). The four `.ktx2` files total ~3.8 MB.
- In the app, `lib/lightmap/registry.js` multiplies the room atlas by the boot step's room
  power and the lamp atlas by the lamp state (see [architecture.md](architecture.md)).

## Texture compression (KTX2 / Basis Universal)

All textures ship as KTX2 (`KHR_texture_basisu` inside the room GLB), transcoded on the
client to the GPU's native format (BC7/ASTC for UASTC, BC1/ETC for ETC1S).

### Room textures (`optimize:models`)

Default mode per material role:

| Role | Mode | Colour space |
| --- | --- | --- |
| base colour, emissive | ETC1S (`--clevel 5 --qlevel 255`) | sRGB |
| metallic-roughness, occlusion | ETC1S | linear |
| normal | always UASTC (quality 3, RDO λ 1.25, zstd 20) | linear |

A texture used both as colour and as data is encoded linear. ETC1S keeps alpha, so
`alphaMode: MASK` materials still cut out correctly.

`ROOM_TEXTURES` in `scripts/assets/optimize_models.mjs` overrides individual textures:

| Override | Textures | Reason |
| --- | --- | --- |
| UASTC + RDO 2–3 | ARM/ARMO of keyboard, lamps, chair, board, cactus, cigarettes; colour of cigarettes, board and tabletop | ETC1S fell to 28–34.5 dB on these |
| 1024 → 512 px (Lanczos3) | cigarettes, cactus, keyboard/lamp/chair normals and ARM, board ARM, tabletop normal | small on screen, or very smooth |
| kept at 1024 px | board/photo colour and normal, tabletop colour | hero surfaces seen in close-up |

Geometry: `reorder()` for vertex cache locality, then `EXT_meshopt_compression` with no
quantization, no decimation and no node merging. Vertex data stays float32, so node and
material names (`Monitor`, `Lamp01`, `PinBoard`…) and every UV set, including
`TEXCOORD_1`/`TEXCOORD_2`, are unchanged. The CRT, lamp and mural-prop models have no
textures and only get the meshopt step. The wall plant is the one quantized model (14-bit
positions, 8-bit normals): nothing in the app depends on its exact vertices.

### Floor and wall (`encode:textures`)

| Texture | Size | Mode |
| --- | --- | --- |
| floor diffuse (`wood_table_001`) | 2048 → 1024 px | ETC1S, sRGB |
| floor roughness | 2048 → 1024 px | ETC1S, linear |
| floor normal | 2048 → 1024 px | UASTC RDO 1.25, linear |
| wall albedo / roughness | source size | ETC1S, sRGB / linear |
| wall normal | 1536×744 | UASTC RDO 1.25, linear |

Images are flipped vertically before encoding to match the `flipY = true` the planes were
authored with (KTX2 uploads without flipping). Source JPG/PNG files are kept.

### Quality check

`npm run check:ktx2` decodes every texture in the shipped room GLB with `ktx` and compares
it against the source at the encoded size. It fails if any texture is below 35 dB PSNR
(normals: 33 dB and mean angular error ≤ 3°) or is missing from the GLB.

## Cache revisions

`assets:revisions` hashes every `public/models/web/*.glb` and `public/textures/**/*.ktx2`
(SHA-256, first 10 hex characters) into `src/data/assetRevisions.json`. The app and the
`<link rel="preload">` tags injected by `vite.config.js` append it as `?v=`. Assets missing
from that file fall back to manual revisions in `src/config/assetManifest.js`.

## Results

| Metric | Before | Today |
| --- | --- | --- |
| GPU texture memory | ~180 MB | ~60 MB |
| Room GLB | 12.6 MB | ~6.3 MB |
| `dist/` size | 49 MB | ~16 MB |
| Realtime lights | 6 | 1 |

Texture memory: bytes of compressed assets uploaded on a desktop GPU (BC7), without the canvas
textures drawn at runtime.

`optimize:models` and `encode:textures` print a per-texture VRAM estimate (RGBA8 with mips
before, transcoded size after) when they run.
