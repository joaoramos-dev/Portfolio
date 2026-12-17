# Build and asset scripts

Offline tooling that produces the runtime assets in `public/` and the generated data in
`src/data/`. None of it runs during `npm run build`: the site ships the committed
outputs. Run every command from the repository root.

```
scripts/
├── assets/                     Node and system-Python asset pipeline
│   ├── apply_lightmap_uv1.mjs      transplant baked lightmap UVs into the source models
│   ├── bake_backdrop_wall.mjs      render the procedural wall maps in headless Chromium
│   ├── compose_poster.mjs         print the wall poster from its cover image
│   ├── check_ktx2_quality.mjs      PSNR report for the room's KTX2 textures
│   ├── encode_lightmaps.mjs        bake PNGs -> KTX2 lightmaps
│   ├── encode_scene_textures.mjs   floor/wall sources -> KTX2
│   ├── optimize_glb_for_web.py     resize/recompress the room's embedded images
│   ├── optimize_models.mjs         KTX2 textures + meshopt -> public/models/web
│   ├── run_blender.mjs             headless Blender wrapper for the lightmap bake
│   └── write_asset_revisions.mjs   content hashes for cache busting
├── blender/                    scripts that run inside Blender 5.2 (bpy)
│   ├── bake_lightmap.py            Cycles lightmap/AO bake
│   ├── create_mural_case_props.py  procedural pinboard evidence props
│   ├── create_wall_plant.py        procedural pothos, pot and wall shelf
│   └── repair_office_model.py      room fixes on top of the third-party pack
├── lib/                        shared Node helpers (paths, CLI entry, hashing, KTX tools)
└── sync_github_projects.mjs    refresh public/data/projects.json from the GitHub API
```

## Pipeline

```mermaid
flowchart TD
  pack["Third-party office pack<br/>(OfficeAssets_free.blend, local-only)"]
  repair["blender/repair_office_model.py"]
  fixed["assets/source/models/desk_room_fixed.glb<br/>(local-only)"]
  webopt["assets/optimize_glb_for_web.py"]
  room["assets/source/models/desk_room_web.glb<br/>(local-only)"]
  mural["blender/create_mural_case_props.py"]
  plant["blender/create_wall_plant.py"]
  props["assets/source/models/<br/>crt_alinhado / desk_lamp_realistic /<br/>mural_case_props / wall_plant.glb"]
  bake["blender/bake_lightmap.py<br/>npm run bake:lightmap"]
  bakeout["bake/models/*_lightmap.glb<br/>bake/textures/*.png<br/>bake/plant_light.json<br/>src/data/lightmap_info.json"]
  uv1["assets/apply_lightmap_uv1.mjs<br/>npm run lightmap:uv1"]
  uv1out["artifacts/models_uv1/*.glb + manifest.json<br/>src/data/backdropLightmapUv1.json"]
  enclm["assets/encode_lightmaps.mjs<br/>npm run encode:lightmaps"]
  opt["assets/optimize_models.mjs<br/>npm run optimize:models"]
  wall["assets/bake_backdrop_wall.mjs<br/>npm run bake:wall"]
  wallpng["assets/source/textures/backdrop_wall/*.png"]
  enctex["assets/encode_scene_textures.mjs<br/>npm run encode:textures"]
  wood["assets/source/textures/wood_table_001/*_2k.jpg"]
  pub["public/models/web/*.glb<br/>public/textures/**/*.ktx2"]
  rev["assets/write_asset_revisions.mjs<br/>npm run assets:revisions"]
  revout["src/data/assetRevisions.json"]
  check["assets/check_ktx2_quality.mjs<br/>npm run check:ktx2"]

  pack --> repair --> fixed --> webopt --> room
  fixed --> mural --> props
  plant --> props
  room --> bake
  props --> bake
  bake --> bakeout
  room --> uv1
  props --> uv1
  bakeout --> uv1 --> uv1out --> opt
  bakeout --> enclm
  opt --> pub
  enclm --> pub
  wall --> wallpng --> enctex
  wood --> enctex --> pub
  pub --> rev --> revout
  pub --> check
```

`npm run assets:lightmap` chains `lightmap:uv1`, `encode:lightmaps` and `optimize:models`
after a bake. `optimize:models`, `encode:lightmaps` and `encode:textures` finish by
running `assets:revisions`, so `src/data/assetRevisions.json` always matches the files in
`public/`.

### Stale-output guards

- `lightmap:uv1` fails when the bake and the source models no longer describe the same
  triangles, and records the SHA-256 of every input in `artifacts/models_uv1/manifest.json`.
- `optimize:models` refuses to run when that manifest is missing or a file in
  `assets/source/models` (or a bake GLB still on disk) changed since the transplant.
- `encode:lightmaps` refuses bake PNGs whose size differs from the `atlas_size` recorded
  in `src/data/lightmap_info.json` (for example a leftover `--quick` bake).

## Scripts

| Script | Tool needed | Inputs | Outputs | Outputs versioned? |
| --- | --- | --- | --- | --- |
| `blender/repair_office_model.py` | Blender 5.2 | third-party office pack `.blend` | `desk_room_fixed.glb`, edited `.blend`, `wood_table_001_diff_portfolio.jpg` | GLB/.blend no (local-only); JPG yes |
| `assets/optimize_glb_for_web.py` | Python 3.10+ with Pillow (`requirements.txt`) | `desk_room_fixed.glb`, `assets/family-photo.jpg` | `assets/source/models/desk_room_web.glb` | No (local-only) |
| `blender/create_mural_case_props.py` | Blender 5.2 | `desk_room_fixed.glb` | `mural_case_props.glb`, `assets/source/blender/mural_case_props.blend` | GLB yes; .blend no (local-only) |
| `blender/create_wall_plant.py` | Blender 5.2 | none (seeded procedural) | `assets/source/models/wall_plant.glb` | Yes |
| `blender/bake_lightmap.py` (`bake:lightmap`) | Blender 5.2 (Cycles; GPU optional) | `assets/source/models/*.glb` | `bake/**` (intermediates), `src/data/lightmap_info.json` | `lightmap_info.json` yes; `bake/` no |
| `assets/apply_lightmap_uv1.mjs` (`lightmap:uv1`) | Node | source models, `bake/models/*.glb`, `bake/plant_light.json` | `artifacts/models_uv1/*.glb`, `manifest.json`, `src/data/backdropLightmapUv1.json` | JSON in `src/data` yes; `artifacts/` no |
| `assets/encode_lightmaps.mjs` (`encode:lightmaps`) | KTX-Software 4.4.2 (`toktx`) | `bake/textures/lightmap_*.png`, `lightmap_info.json` | `public/textures/lightmap/*.ktx2` | Yes |
| `assets/optimize_models.mjs` (`optimize:models`) | KTX-Software 4.4.2 (`toktx`) | `artifacts/models_uv1/*.glb` + manifest | `public/models/web/*.glb` | Yes |
| `assets/bake_backdrop_wall.mjs` (`bake:wall`) | Playwright Chromium (`npx playwright install chromium`) | none (seeded procedural) | `assets/source/textures/backdrop_wall/*.png` | Yes |
| `assets/compose_poster.mjs` (`compose:poster`) | Node | `assets/source/textures/backdrop_wall/re2_cover.webp` | `assets/source/textures/backdrop_wall/poster_re2.png` | Yes |
| `assets/encode_scene_textures.mjs` (`encode:textures`) | KTX-Software 4.4.2 (`toktx`) | `assets/source/textures/{wood_table_001,backdrop_wall}` | `public/textures/{wood_table_001,backdrop_wall}/*.ktx2` | Yes |
| `assets/write_asset_revisions.mjs` (`assets:revisions`) | Node | `public/models/web/*.glb`, `public/textures/**/*.ktx2` | `src/data/assetRevisions.json` | Yes |
| `assets/check_ktx2_quality.mjs` (`check:ktx2`) | KTX-Software 4.4.2 (`ktx`) | `public/models/web/desk_room_web.glb`, `assets/source/models/desk_room_web.glb` | report on stdout (optional Markdown file) | No |
| `sync_github_projects.mjs` (`sync:projects`) | Node, network | GitHub REST API | `public/data/projects.json` | Yes |

Tool lookup: Blender is `BLENDER_PATH` or `blender` on `PATH`; KTX-Software tools are
`TOKTX_PATH` / `KTX_PATH`, then `PATH`, then the default Windows install folder.

## Local-only sources

The room is derived from a third-party asset pack whose redistribution licence is
unknown, so these files stay on the author's machine and are git-ignored:

- `assets/source/models/desk_room_fixed.glb`
- `assets/source/models/desk_room_web.glb`
- `assets/source/blender/mural_case_props.blend` (embeds the room as reference)

Without them a fresh clone can still run `sync:projects`, `bake:wall`,
`encode:textures` and `assets:revisions`, but not the room repair, the lightmap bake,
`lightmap:uv1`, `optimize:models` or `check:ktx2`. The shipped
`public/models/web/desk_room_web.glb` is the compressed, web-delivery build of the room.
