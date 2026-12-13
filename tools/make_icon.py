"""Write the app icon (src/music_abc/assets/icon.ico): a brand-orange (#ff5722) eighth note with a near-black
(#1a1a1a) outline on a transparent background; bold shapes so it reads at 16x16.

Standard library only (PNG frames are packed into the .ico by hand). Run:  uv run python tools/make_icon.py
The icon is committed; re-run this only to change the design.
"""

from __future__ import annotations

import math
import struct
import sys
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "music_abc" / "assets" / "icon.ico"
SIZES = (16, 24, 32, 48, 64, 128, 256)
SS = 4  # supersampling per axis

ORANGE = (0xFF, 0x57, 0x22)
INK = (0x1A, 0x1A, 0x1A)
OUTLINE = 0.045  # outline thickness on the 0..1 design grid


def _inside(x: float, y: float) -> "bool":
    """Shape test on a 0..1 design grid: True where the note (head, stem, flag) is."""
    # note head: rotated ellipse
    cx, cy = 0.37, 0.72
    dx, dy = x - cx, y - cy
    a = math.radians(-20)
    u = dx * math.cos(a) - dy * math.sin(a)
    v = dx * math.sin(a) + dy * math.cos(a)
    if (u / 0.21) ** 2 + (v / 0.15) ** 2 <= 1:
        return True
    # stem
    if 0.52 <= x <= 0.62 and 0.12 <= y <= 0.72:
        return True
    # flag: a curved band hanging off the top of the stem
    if 0.52 <= x <= 0.84 and 0.12 <= y <= 0.62:
        t = (x - 0.52) / 0.32
        centre = 0.12 + 0.30 * (t ** 0.8) * 0.9 + 0.04
        half = 0.11 * (1 - 0.5 * t)
        if abs(y - (centre + 0.05 * (1 - t))) <= half and t < 1:
            return True
    return False


def _near(x: float, y: float) -> bool:
    """True within OUTLINE of the shape (used for the dark outline)."""
    if _inside(x, y):
        return True
    for k in range(8):
        a = k * 0.7853981633974483
        if _inside(x + OUTLINE * math.cos(a), y + OUTLINE * math.sin(a)):
            return True
    return False


def render(size: int) -> bytes:
    rows = []
    n = size * SS
    for py in range(size):
        row = bytearray([0])  # PNG filter: none
        for px in range(size):
            cov = ink = org = 0
            for sy in range(SS):
                for sx in range(SS):
                    x = (px * SS + sx + 0.5) / n
                    y = (py * SS + sy + 0.5) / n
                    cov += 1
                    if _inside(x, y):
                        org += 1
                    elif _near(x, y):
                        ink += 1
            if org + ink == 0:
                row += bytes((0, 0, 0, 0))
                continue
            t = org + ink
            r, g, b = (round((ORANGE[i] * org + INK[i] * ink) / t) for i in range(3))
            row += bytes((r, g, b, round(255 * t / cov)))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def main() -> int:
    frames = [(s, render(s)) for s in SIZES]
    header = struct.pack("<HHH", 0, 1, len(frames))
    offset = 6 + 16 * len(frames)
    entries, blobs = b"", b""
    for s, png in frames:
        entries += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(png), offset + len(blobs))
        blobs += png
    OUT.write_bytes(header + entries + blobs)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
