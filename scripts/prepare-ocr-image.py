#!/usr/bin/env python3
"""Convert an upload to an oriented JPEG for local OCR. Does not modify the source file."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps, ImageStat
from pillow_heif import register_heif_opener

register_heif_opener()


def quality_flags(image: Image.Image) -> dict:
    gray = ImageOps.grayscale(image)
    stats = ImageStat.Stat(gray)
    variance = float(stats.var[0]) if stats.var else 0.0
    edges = gray.filter(ImageFilter.FIND_EDGES)
    edge_stats = ImageStat.Stat(edges)
    edge_variance = float(edge_stats.var[0]) if edge_stats.var else 0.0
    width, height = image.size
    flags = []
    if width < 400 or height < 400:
        flags.append("cropped_or_too_small")
    if variance < 80:
        flags.append("unreadable_low_contrast")
    if edge_variance < 40:
        flags.append("blurry")
    if min(width, height) / max(width, height) < 0.25:
        flags.append("incomplete_or_extreme_crop")
    return {
        "width": width,
        "height": height,
        "variance": round(variance, 2),
        "edgeVariance": round(edge_variance, 2),
        "flags": flags,
    }


def main() -> None:
    if len(sys.argv) < 3:
        raise SystemExit("usage: prepare-ocr-image.py INPUT OUTPUT")
    source = Path(sys.argv[1])
    dest = Path(sys.argv[2])
    image = Image.open(source)
    image = ImageOps.exif_transpose(image).convert("RGB")
    gray = ImageOps.grayscale(image)
    stats = ImageStat.Stat(gray)
    variance = float(stats.var[0]) if stats.var else 0.0
    if variance < 1200:
        image = ImageOps.autocontrast(image, cutoff=1)
        image = image.filter(ImageFilter.UnsharpMask(radius=1.2, percent=80, threshold=3))
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest, "JPEG", quality=90)
    print(json.dumps(quality_flags(image)))


if __name__ == "__main__":
    main()
