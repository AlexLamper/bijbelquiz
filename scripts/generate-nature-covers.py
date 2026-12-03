#!/usr/bin/env python3
"""
Builds the quiz cover pool: calm, minimalist nature photographs (Unsplash
licence) that replace the old illustrated covers.

INPUT   scripts/nature-photo-ids.json  - ordered list of {id, group}. The file
        number of a photo is its 1-based position, so only ever append.
OUTPUT  public/images/quizzes/nature/<nn>.webp         1408x792, 16:9, q72
        public/images/quizzes/nature/thumbs/<nn>.webp  640x360,  q70
        public/images/quizzes/nature/CREDITS.md
        src/lib/nature-covers.generated.ts  (group -> file numbers, read by
                                             src/lib/quiz-image.ts)

Every photo is centre cropped to 16:9, mildly desaturated and given a faint
warm beige overlay so the set sits with the beige brand colours.

USAGE
  python scripts/generate-nature-covers.py            # download what is missing, rebuild everything
  python scripts/generate-nature-covers.py --cache DIR  # where the downloaded originals live
                                                        # (default .local/nature-src, gitignored)
Needs Pillow with WebP support. Downloads from images.unsplash.com.
"""
import argparse
import hashlib
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
IDS_FILE = ROOT / "scripts" / "nature-photo-ids.json"
OUT = ROOT / "public" / "images" / "quizzes" / "nature"
TS_OUT = ROOT / "src" / "lib" / "nature-covers.generated.ts"

FULL = (1408, 792)
THUMB = (640, 360)
SATURATION = 0.85
WARM_COLOR = (222, 196, 156)
WARM_ALPHA = 0.06
GROUPS = ["law", "history", "poetry", "prophets", "gospels", "letters", "revelation"]


def key_of(p: dict) -> str:
    """Stable identity of a photo: Unsplash id or the source url."""
    return p.get("id") or p["url"]


def cache_name(p: dict) -> str:
    if p.get("id"):
        return f"{p['id']}.jpg"
    return "ov-" + hashlib.sha1(p["url"].encode()).hexdigest()[:20] + ".jpg"


def download(p: dict, dest: Path) -> None:
    if not p.get("id"):
        # Wikimedia and friends rate limit: go slowly and honour Retry-After.
        req = urllib.request.Request(p["url"], headers={"User-Agent": "BijbelQuiz-cover-pipeline/1.0"})
        for attempt in range(8):
            try:
                with urllib.request.urlopen(req, timeout=90) as res:
                    data = res.read()
                break
            except urllib.error.HTTPError as err:
                if err.code not in (429, 503) or attempt == 7:
                    raise
                wait = min(int(err.headers.get("Retry-After", "30") or 30), 180)
                print(f"  rate limited, waiting {wait}s", flush=True)
                time.sleep(wait)
        dest.write_bytes(data)
        Image.open(dest).verify()
        time.sleep(1.0)
        return
    photo_id = p["id"]
    url = f"https://images.unsplash.com/{photo_id}?w=1408&q=80&auto=format&fit=crop"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as res:
        kind = res.headers.get("content-type", "")
        if res.status != 200 or not kind.startswith("image/jpeg"):
            raise RuntimeError(f"{photo_id}: HTTP {res.status} {kind}")
        dest.write_bytes(res.read())


def cover_crop(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    w, h = img.size
    target = size[0] / size[1]
    if w / h > target:
        nw = round(h * target)
        left = (w - nw) // 2
        img = img.crop((left, 0, left + nw, h))
    else:
        nh = round(w / target)
        top = (h - nh) // 2
        img = img.crop((0, top, w, top + nh))
    if img.size[0] < size[0]:  # never upscale a smaller source
        size = (img.size[0], round(img.size[0] * 9 / 16))
    return img.resize(size, Image.LANCZOS)


def grade(img: Image.Image) -> Image.Image:
    img = ImageEnhance.Color(img.convert("RGB")).enhance(SATURATION)
    warm = Image.new("RGB", img.size, WARM_COLOR)
    return Image.blend(img, warm, WARM_ALPHA)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", default=str(ROOT / ".local" / "nature-src"))
    args = parser.parse_args()
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)
    (OUT / "thumbs").mkdir(parents=True, exist_ok=True)

    photos = json.loads(IDS_FILE.read_text(encoding="utf-8"))["photos"]
    ids = [key_of(p) for p in photos]
    if len(set(ids)) != len(ids):
        print("duplicate photo ids in", IDS_FILE, file=sys.stderr)
        return 1
    for p in photos:
        if p["group"] not in GROUPS:
            print("unknown group", p, file=sys.stderr)
            return 1

    groups: dict[str, list[int]] = {g: [] for g in GROUPS}
    for n, p in enumerate(photos, start=1):
        src = cache / cache_name(p)
        if not src.exists():
            print(f"downloading {key_of(p)}")
            download(p, src)
        img = grade(cover_crop(Image.open(src), FULL))
        name = f"{n:02d}.webp"
        img.save(OUT / name, "WEBP", quality=64, method=6)
        img.resize((min(THUMB[0], img.size[0]), round(min(THUMB[0], img.size[0]) * 9 / 16)), Image.LANCZOS).save(OUT / "thumbs" / name, "WEBP", quality=66, method=6)
        groups[p["group"]].append(n)

    credits = ["# Quiz cover photos", "",
               "Photographs under free licences: Unsplash (https://unsplash.com/license) and CC0 / public domain",
               "files found through Openverse (https://openverse.org). Processed by `scripts/generate-nature-covers.py`:",
               "16:9 centre crop, desaturated to 85 percent and a faint warm overlay.", "",
               "| File | Group | Source | Creator | Licence | Link |", "| --- | --- | --- | --- | --- | --- |"]
    for n, p in enumerate(photos, start=1):
        if p.get("id"):
            credits.append(f"| {n:02d}.webp | {p['group']} | Unsplash | unknown | Unsplash | https://images.unsplash.com/{p['id']} |")
        else:
            credits.append(f"| {n:02d}.webp | {p['group']} | {p.get('source','openverse')} | {p.get('creator') or 'unknown'} | {p.get('license','cc0')} | {p.get('landing') or p['url']} |")
    (OUT / "CREDITS.md").write_text("\n".join(credits) + "\n", encoding="utf-8")

    body = ",\n".join(f"  {g}: [{', '.join(str(n) for n in groups[g])}]" for g in GROUPS)
    TS_OUT.write_text(
        "/**\n * GENERATED by scripts/generate-nature-covers.py - do not edit.\n"
        " * Which nature cover files (public/images/quizzes/nature/<nn>.webp) belong to which mood group.\n */\n\n"
        f"export const NATURE_COVER_COUNT = {len(photos)};\n\n"
        "export type NatureGroup = " + " | ".join(f"'{g}'" for g in GROUPS) + ";\n\n"
        "export const NATURE_GROUPS: Record<NatureGroup, readonly number[]> = {\n" + body + ",\n};\n",
        encoding="utf-8",
    )
    print(f"{len(photos)} covers written to {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
