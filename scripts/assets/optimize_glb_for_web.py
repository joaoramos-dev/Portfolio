"""Resize and recompress embedded glTF images without changing the mesh data.

Runs under the system Python (3.10+), not Blender: requires Pillow
(pip install -r requirements.txt). The GLB chunk reader/writer is deliberately
self-contained; scripts/blender/repair_office_model.py keeps its own because it
runs inside Blender's bundled interpreter, which has no access to this one.

Inputs:  input GLB (assets/source/models/desk_room_fixed.glb, local-only)
         --photo-image  optional replacement for the PhotoFrame_10x15 picture
Outputs: output GLB (assets/source/models/desk_room_web.glb, local-only)

The input file is never modified; an existing output is only replaced with
--force. Example, from the repository root:

    py scripts/assets/optimize_glb_for_web.py assets/source/models/desk_room_fixed.glb assets/source/models/desk_room_web.glb --max-dimension 1024 --jpeg-quality 88 --photo-image assets/family-photo.jpg --force
"""

from __future__ import annotations

import argparse
from io import BytesIO
import json
from pathlib import Path
import struct
import sys

from PIL import Image, ImageOps


GLB_MAGIC = b"glTF"
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942
PHOTO_ATLAS_NAME = "M_Office_PinBoard_Photo_Notepad_1024_Colour"
PHOTO_UV_RECT = (0.836890757, 0.665080428, 0.936882197, 0.815067589)


def parse_glb(payload: bytes) -> tuple[dict, bytes, list[tuple[int, bytes]]]:
    if len(payload) < 12:
        raise ValueError("Input is too small to be a GLB")
    magic, version, declared_length = struct.unpack_from("<4sII", payload)
    if magic != GLB_MAGIC or version != 2 or declared_length != len(payload):
        raise ValueError("Input must be a complete glTF 2.0 binary (GLB)")

    chunks: list[tuple[int, bytes]] = []
    offset = 12
    while offset < len(payload):
        if offset + 8 > len(payload):
            raise ValueError("Incomplete GLB chunk header")
        length, chunk_type = struct.unpack_from("<II", payload, offset)
        start = offset + 8
        end = start + length
        if end > len(payload):
            raise ValueError("GLB chunk extends past the file boundary")
        chunks.append((chunk_type, payload[start:end]))
        offset = end

    json_chunks = [data for kind, data in chunks if kind == JSON_CHUNK]
    bin_chunks = [data for kind, data in chunks if kind == BIN_CHUNK]
    if len(json_chunks) != 1 or len(bin_chunks) != 1:
        raise ValueError("Expected one JSON chunk and one BIN chunk")
    document = json.loads(json_chunks[0].decode("utf-8").rstrip(" \t\r\n\0"))
    return document, bin_chunks[0], chunks


def encode_image(name: str, mime_type: str, image_data: bytes, limit: int, quality: int) -> tuple[bytes, str, tuple[int, int], tuple[int, int]]:
    with Image.open(BytesIO(image_data)) as source:
        source.load()
        original_size = source.size
        if max(original_size) <= limit:
            return image_data, mime_type, original_size, original_size

        scale = limit / max(original_size)
        size = (max(1, round(original_size[0] * scale)), max(1, round(original_size[1] * scale)))
        resampling = getattr(Image, "Resampling", Image).LANCZOS
        resized = source.resize(size, resampling)

        output = BytesIO()
        if mime_type == "image/jpeg":
            if resized.mode not in ("RGB", "L"):
                resized = resized.convert("RGB")
            data_quality = min(95, max(90, quality)) if any(key in name.lower() for key in ("normal", "arm", "rough", "metal")) else quality
            resized.save(output, format="JPEG", quality=data_quality, optimize=True, progressive=False, subsampling=0)
        elif mime_type == "image/png":
            resized.save(output, format="PNG", optimize=True, compress_level=9)
        else:
            raise ValueError(f"Unsupported embedded image type {mime_type!r} ({name})")

        return output.getvalue(), mime_type, original_size, size


def replace_photo_in_atlas(atlas_data: bytes, photo_path: Path) -> bytes:
    """Paste the photo into the atlas; the result is always PNG (the atlas keeps its alpha)."""
    with Image.open(BytesIO(atlas_data)) as source:
        atlas = source.convert("RGBA")
    with Image.open(photo_path) as source_photo:
        photo = source_photo.convert("RGB")

    u0, v0, u1, v1 = PHOTO_UV_RECT
    left, top = round(u0 * atlas.width), round(v0 * atlas.height)
    right, bottom = round(u1 * atlas.width), round(v1 * atlas.height)
    photo = ImageOps.fit(
        photo,
        (right - left, bottom - top),
        method=getattr(Image, "Resampling", Image).LANCZOS,
        centering=(0.5, 0.5),
    )
    atlas.paste(photo, (left, top))
    output = BytesIO()
    atlas.save(output, format="PNG", optimize=True, compress_level=9)
    return output.getvalue()


def optimize(input_path: Path, output_path: Path, limit: int, quality: int, force: bool, photo_path: Path | None = None) -> None:
    if output_path.exists() and not force:
        raise FileExistsError(f"Output already exists: {output_path} (pass --force to replace it)")

    document, binary, chunks = parse_glb(input_path.read_bytes())
    views = document.get("bufferViews", [])
    image_views: dict[int, dict] = {}
    for image in document.get("images", []):
        if "bufferView" not in image:
            continue
        view_index = image["bufferView"]
        if view_index in image_views:
            raise ValueError("Shared image bufferViews need separate copies before optimization")
        image_views[view_index] = image

    photo_view_index = None
    if photo_path:
        photo_view_index = next(
            (
                image["bufferView"]
                for image in document.get("images", [])
                if image.get("name", "").startswith(PHOTO_ATLAS_NAME) and "bufferView" in image
            ),
            None,
        )
        if photo_view_index is None:
            raise ValueError(f"Could not find the photo atlas image {PHOTO_ATLAS_NAME!r}")

    spans = []
    for index, view in enumerate(views):
        start = view.get("byteOffset", 0)
        end = start + view["byteLength"]
        if start < 0 or end > len(binary):
            raise ValueError(f"bufferView {index} is outside the BIN chunk")
        spans.append((start, end, index))
    ordered = sorted(spans)
    for previous, current in zip(ordered, ordered[1:]):
        if current[0] < previous[1]:
            raise ValueError("Overlapping bufferViews are not supported")

    rebuilt = bytearray()
    changed = []
    for start, end, index in ordered:
        while len(rebuilt) % 4:
            rebuilt.append(0)
        view = views[index]
        view["byteOffset"] = len(rebuilt)
        content = binary[start:end]
        if index in image_views:
            image = image_views[index]
            name = image.get("name", "embedded-image")
            replaced = index == photo_view_index
            if replaced:
                content = replace_photo_in_atlas(content, photo_path)
                image["mimeType"] = "image/png"
            content, _, old_size, new_size = encode_image(name, image["mimeType"], content, limit, quality)
            if old_size != new_size or replaced:
                note = " (photo replaced, PNG)" if replaced else ""
                changed.append((name + note, old_size, new_size, end - start, len(content)))
            view["byteLength"] = len(content)
        rebuilt.extend(content)

    document.setdefault("buffers", [{}])[0]["byteLength"] = len(rebuilt)
    json_data = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    while len(json_data) % 4:
        json_data += b" "
    binary_data = bytes(rebuilt)
    bin_chunk = binary_data + b"\0" * ((-len(binary_data)) % 4)

    output_chunks = []
    for kind, content in chunks:
        if kind == JSON_CHUNK:
            content = json_data
        elif kind == BIN_CHUNK:
            content = bin_chunk
        output_chunks.append(struct.pack("<II", len(content), kind) + content)
    total_length = 12 + sum(map(len, output_chunks))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(struct.pack("<4sII", GLB_MAGIC, 2, total_length) + b"".join(output_chunks))

    print(f"Input:  {input_path.stat().st_size:,} bytes")
    print(f"Output: {output_path.stat().st_size:,} bytes")
    for name, old_size, new_size, old_bytes, new_bytes in changed:
        print(f"{name}: {old_size[0]}x{old_size[1]} -> {new_size[0]}x{new_size[1]}, {old_bytes:,} -> {new_bytes:,} bytes")


def main() -> int:
    parser = argparse.ArgumentParser(prog="optimize_glb_for_web.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--max-dimension", type=int, default=1024)
    parser.add_argument("--jpeg-quality", type=int, default=88)
    parser.add_argument("--photo-image", type=Path, help="replace the image in the PhotoFrame_10x15 atlas before optimizing")
    parser.add_argument("--force", action="store_true", help="replace the output file if it already exists")
    args = parser.parse_args()
    if args.max_dimension < 1:
        parser.error("--max-dimension must be positive")
    if not 1 <= args.jpeg_quality <= 95:
        parser.error("--jpeg-quality must be between 1 and 95")
    try:
        optimize(args.input, args.output, args.max_dimension, args.jpeg_quality, args.force, args.photo_image)
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as error:
        print(f"GLB optimization failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
