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


def recognize(path: str) -> dict:
    image = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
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
