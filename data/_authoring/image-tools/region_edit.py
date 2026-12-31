"""Lossless region edit: prepare an exact crop and composite only a binary guide.

A black mask pixel protects the original RGBA pixel. White authorizes change.
This is reference editing followed by deterministic compositing, NOT masked
diffusion or guaranteed pose conditioning. Use a mask spanning old AND new pose.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

from PIL import Image

MAX_PIXELS = 2_000_000


def load_inputs(source_path, mask_path):
    with Image.open(source_path) as f:
        if f.width * f.height > MAX_PIXELS or max(f.size) > 4096:
            raise ValueError("Source exceeds 2 MP / 4096 px")
        source = f.convert("RGBA")
    with Image.open(mask_path) as f:
        if f.format != "PNG" or f.size != source.size:
            raise ValueError("Mask must be PNG with exact source dimensions")
        rgba = f.convert("RGBA")
    mask = rgba.getchannel("R")
    if (rgba.getchannel("A").getextrema() != (255, 255)
            or rgba.getchannel("G").tobytes() != mask.tobytes()
            or rgba.getchannel("B").tobytes() != mask.tobytes()
            or sum(mask.histogram()[1:255]) or mask.getextrema() != (0, 255)):
        raise ValueError("Mask must be opaque binary black/white with editable and protected pixels")
    return source, mask


def plan(source, mask, budget=MAX_PIXELS):
    if not isinstance(budget, int) or not 512**2 <= budget <= MAX_PIXELS:
        raise ValueError("Render budget must be 512²–2 MP")
    x0, y0, x1, y1 = mask.getbbox()
    side = max(x1-x0, y1-y0) + 2 * max(32, math.ceil(max(x1-x0, y1-y0)*0.15))
    left = (x0+x1-side)//2
    top = (y0+y1-side)//2
    native = min(max(512, math.ceil(side/16)*16), math.isqrt(budget)//16*16)
    return {
        "source_size": list(source.size), "source_sha256": hashlib.sha256(source.tobytes()).hexdigest(),
        "mask_sha256": hashlib.sha256(mask.tobytes()).hexdigest(), "crop": [left, top, left+side, top+side],
        "native_size": native, "budget": budget, "has_alpha": source.getchannel("A").getextrema()[0] < 255,
    }


def prepare(source, mask, p):
    side = p["crop"][2] - p["crop"][0]
    matte = Image.new("RGBA", (side, side), (255,255,255,255))
    crop = Image.alpha_composite(matte, source.crop(tuple(p["crop"]))).convert("RGB")
    guide = mask.crop(tuple(p["crop"]))
    size = (p["native_size"],)*2
    return crop.resize(size, Image.Resampling.LANCZOS), guide.resize(size, Image.Resampling.NEAREST)


def compose(source, mask, p, edited):
    if p != plan(source, mask, p["budget"]):
        raise ValueError("Plan does not match exact source/mask")
    if edited.size != (p["native_size"],)*2:
        raise ValueError("Edited crop has unexpected native dimensions; no guessing alignment")
    if p["has_alpha"] and ("A" not in edited.getbands() or edited.getchannel("A").getextrema()[0] == 255):
        raise ValueError("Transparent source requires aligned RGBA cutout of edited crop (no trim)")
    side = p["crop"][2] - p["crop"][0]
    resized = edited.convert("RGBA").resize((side,side), Image.Resampling.LANCZOS)
    candidate = Image.new("RGBA", source.size)
    candidate.paste(resized, tuple(p["crop"][:2]))
    # PIL binary selection leaves even transparent RGB in protected pixels unchanged.
    return Image.composite(candidate, source, mask)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    for action in ("prepare", "compose"):
        cmd = sub.add_parser(action)
        cmd.add_argument("--source", type=Path, required=True)
        cmd.add_argument("--mask", type=Path, required=True)
        cmd.add_argument("--plan", type=Path, required=True)
        cmd.add_argument("--out", type=Path, required=True)
        if action == "prepare":
            cmd.add_argument("--guide-out", type=Path, required=True)
            cmd.add_argument("--max-pixels", type=int, default=MAX_PIXELS)
        else:
            cmd.add_argument("--edited", type=Path, required=True)
    args = parser.parse_args()
    try:
        source, mask = load_inputs(args.source, args.mask)
        if args.action == "prepare":
            p = plan(source, mask, args.max_pixels)
            crop, guide = prepare(source, mask, p)
            crop.save(args.out, "PNG")
            guide.save(args.guide_out, "PNG")
            args.plan.write_text(json.dumps(p), encoding="utf-8")
        else:
            p = json.loads(args.plan.read_text(encoding="utf-8"))
            with Image.open(args.edited) as edited:
                compose(source, mask, p, edited).save(args.out, "PNG")
    except (ValueError, KeyError, OSError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
