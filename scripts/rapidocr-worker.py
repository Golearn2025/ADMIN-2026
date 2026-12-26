#!/usr/bin/env python3
"""Local RapidOCR worker. Use --serve for a persistent stdin/stdout loop."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageOps
from pillow_heif import register_heif_opener
from rapidocr import RapidOCR

register_heif_opener()

ENGINE = None


def get_engine() -> RapidOCR:
    global ENGINE
    if ENGINE is None:
        ENGINE = RapidOCR()
    return ENGINE


def crop_margins(image: Image.Image) -> Image.Image:
    gray = ImageOps.grayscale(image)
    mask = gray.point(lambda value: 255 if 18 < value < 245 else 0)
    box = mask.getbbox()
    if not box:
        return image
    left, top, right, bottom = box
    pad = 8
    left = max(0, left - pad)
    top = max(0, top - pad)
    right = min(image.width, right + pad)
    bottom = min(image.height, bottom + pad)
    if right - left < image.width * 0.45 or bottom - top < image.height * 0.45:
        return image
    return image.crop((left, top, right, bottom))


def reduce_glare(image: Image.Image) -> Image.Image:
    contrasted = ImageOps.autocontrast(image, cutoff=1)
    return contrasted.point(lambda value: 235 if value > 245 else value)


def deskew(image: Image.Image) -> Image.Image:
    gray = ImageOps.grayscale(image)
    best_angle = 0
    best_score = -1.0
    for angle in range(-6, 7):
        rotated = gray.rotate(angle, expand=True, fillcolor=255)
        pixels = list(rotated.resize((min(240, rotated.width), min(240, rotated.height))).getdata())
        width = min(240, rotated.width)
        rows = [sum(pixels[index:index + width]) for index in range(0, len(pixels), width)]
        if len(rows) < 3:
            continue
        mean = sum(rows) / len(rows)
        score = sum((value - mean) ** 2 for value in rows) / len(rows)
        if score > best_score:
            best_score = score
            best_angle = angle
    if best_angle == 0:
        return image
    return image.rotate(best_angle, expand=True, fillcolor=(255, 255, 255))


def preprocess(image: Image.Image) -> Image.Image:
    image = ImageOps.exif_transpose(image).convert("RGB")
    image = crop_margins(image)
    image = reduce_glare(image)
    return deskew(image)


def recognize(path: str) -> dict:
    image = preprocess(Image.open(path))
    result = get_engine()(image)
    txts = [str(item) for item in (result.txts or [])]
    scores = [float(item) for item in (result.scores or [])]
    confidence = round(sum(scores) / len(scores), 4) if scores else None
    return {
        "text": "\n".join(txts),
        "confidence": confidence,
        "lineCount": len(txts),
    }


def serve() -> None:
    get_engine()
    print(json.dumps({"ready": True}), flush=True)
    for raw in sys.stdin:
        path = raw.strip()
        if not path:
            continue
        if path == "QUIT":
            break
        try:
            print(json.dumps(recognize(path)), flush=True)
        except Exception as error:  # noqa: BLE001
            print(json.dumps({"error": str(error)}), flush=True)


def main() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "--serve":
        serve()
        return
    if len(sys.argv) < 2:
        raise SystemExit("image path required")
    path = Path(sys.argv[1])
    if not path.is_file():
        raise SystemExit("image path missing")
    print(json.dumps(recognize(str(path))), flush=True)


if __name__ == "__main__":
    main()
