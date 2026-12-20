"""Publish the finished tutorial videos for the app: chunked streaming (HLS), captions, chapters, upload.

    python video/publish.py m01 m03          package these modules into video/out/publish/<id>/ and check them
    python video/publish.py all              every module with a final render
    python video/publish.py all --upload [--profile P] [--region R]
                                             also upload to the video bucket and invalidate the CDN copies

For each module (docs/plan/07-video-tutorials-plan.md, sections 2.5 and 2.7):
  1. the final render (video/out/mNN/out/<title>/<title>.mp4, not the draft) is cut into chunks without re-encoding:
     index.m3u8, init.mp4 and seg-NNN.m4s (fragmented MP4, about 8 s each: the renders have a keyframe every 250
     frames). The subtitle track and the chapter track inside the MP4 are left out: browsers do not show them.
  2. the .srt becomes captions.en.vtt and the _chapters.txt becomes chapters.json.
  3. --upload: the files go to s3://<VideoBucket>/videos/<course id>/ (course ids: m1, not m01), the playlist last,
     files from an older upload that are no longer listed are deleted, and /videos/<course id>/* is invalidated.
     The bucket and the distribution come from infra/cdk-outputs.json (written by infra/deploy.ps1).

Needs ffmpeg and ffprobe on PATH; --upload also needs the AWS CLI. Does not use media-tools.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "out"
PUBLISH = OUT / "publish"
CDK_OUTPUTS = ROOT / "infra" / "cdk-outputs.json"
SEGMENT_SECONDS = 8
CACHE_CONTROL = "public, max-age=86400"
CONTENT_TYPES = {
    ".m3u8": "application/vnd.apple.mpegurl",
    ".m4s": "video/iso.segment",
    ".mp4": "video/mp4",
    ".vtt": "text/vtt; charset=utf-8",
    ".json": "application/json; charset=utf-8",
}


class PublishError(Exception):
    pass


def course_id(video_id: str) -> str:
    """`m01` -> `m1`, `m10` -> `m10` (the ids of content/course.yml and of the S3 keys)."""
    m = re.fullmatch(r"m0*(\d+)", video_id)
    if not m or m.group(1) == "0":
        raise PublishError(f"not a module id: {video_id}")
    return f"m{int(m.group(1))}"


def find_render(video_id: str, out: Path = OUT) -> Path:
    """The final render of a module: the one MP4 in video/out/<id>/out/<title>/ that is not a draft or a part."""
    folder = out / video_id / "out"
    found = [p for p in folder.glob("*/*.mp4")
             if not p.stem.endswith("_draft") and p.stem != "video_all"] if folder.is_dir() else []
    if len(found) != 1:
        raise PublishError(f"{video_id}: expected one final render in {folder}, found {len(found)}")
    return found[0]


def srt_to_vtt(srt: str) -> str:
    """SubRip to WebVTT: a header, cue numbers dropped, commas in the times become dots."""
    out = ["WEBVTT", ""]
    for block in re.split(r"\n\s*\n", srt.replace("\r\n", "\n").strip()):
        lines = block.split("\n")
        if lines and lines[0].strip().isdigit():
            lines = lines[1:]
        if not lines or "-->" not in lines[0]:
            continue
        lines[0] = re.sub(r"(\d\d:\d\d:\d\d),(\d\d\d)", r"\1.\2", lines[0])
        out += lines + [""]
    return "\n".join(out)


def parse_time(text: str) -> float:
    """`1:39` or `1:02:03` (or `0:00`) -> seconds."""
    parts = [int(p) for p in text.split(":")]
    if len(parts) not in (2, 3):
        raise PublishError(f"not a chapter time: {text}")
    secs = 0
    for p in parts:
        secs = secs * 60 + p
    return float(secs)


def chapters_json(text: str, duration: float) -> list[dict]:
    """`_chapters.txt` (one `m:ss Title` per line, as for a YouTube description) -> [{start, title}], in order and
    inside the video."""
    chapters = []
    for line in text.replace("\r\n", "\n").split("\n"):
        line = line.strip()
        if not line:
            continue
        m = re.fullmatch(r"(\d+(?::\d\d){1,2})\s+(.+)", line)
        if not m:
            raise PublishError(f"not a chapter line: {line!r}")
        chapters.append({"start": parse_time(m.group(1)), "title": m.group(2).strip()})
    starts = [c["start"] for c in chapters]
    if starts != sorted(starts) or (starts and (starts[0] != 0 or starts[-1] >= duration)):
        raise PublishError("chapters must start at 0:00, be in order and end before the video does")
    return chapters


def probe_duration(path: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def package(src: Path, dest: Path) -> None:
    """Cut `src` into HLS chunks in `dest` (emptied first). No re-encoding: chunks start at the render's keyframes."""
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(src),
           "-map", "0:v:0", "-map", "0:a:0", "-c", "copy", "-map_metadata", "-1", "-map_chapters", "-1",
           "-f", "hls", "-hls_time", str(SEGMENT_SECONDS), "-hls_playlist_type", "vod",
           "-hls_segment_type", "fmp4", "-hls_fmp4_init_filename", "init.mp4",
           "-hls_segment_filename", "seg-%03d.m4s", "-hls_flags", "independent_segments", "index.m3u8"]
    subprocess.run(cmd, cwd=dest, check=True)


def check_playlist(dest: Path, duration: float) -> dict:
    """A finished VOD playlist whose chunks all exist and add up to the video's length. Returns a summary."""
    text = (dest / "index.m3u8").read_text(encoding="utf-8")
    if not text.startswith("#EXTM3U") or "#EXT-X-ENDLIST" not in text:
        raise PublishError(f"{dest}: not a finished playlist")
    m = re.search(r'#EXT-X-MAP:URI="([^"]+)"', text)
    if not m or not (dest / m.group(1)).is_file():
        raise PublishError(f"{dest}: the init segment is missing")
    lengths = [float(x) for x in re.findall(r"#EXTINF:([\d.]+),", text)]
    names = [ln for ln in text.splitlines() if ln and not ln.startswith("#")]
    if not names or len(names) != len(lengths):
        raise PublishError(f"{dest}: the playlist lists {len(names)} chunks and {len(lengths)} durations")
    missing = [n for n in names if not (dest / n).is_file()]
    if missing:
        raise PublishError(f"{dest}: missing chunks {missing[:3]}")
    if "/" in "".join(names) or any(n.startswith("http") for n in names):
        raise PublishError(f"{dest}: chunks must be relative names in the same folder")
    total = sum(lengths)
    if abs(total - duration) > 1.0:
        raise PublishError(f"{dest}: chunks add up to {total:.1f} s, the video is {duration:.1f} s")
    return {"chunks": len(names), "longest": max(lengths), "seconds": round(total, 1)}


def publish_local(video_id: str, out: Path = OUT, publish: Path = PUBLISH) -> dict:
    """Package one module into publish/<course id>/ and check it. Returns a summary."""
    cid = course_id(video_id)
    src = find_render(video_id, out)
    srt = src.with_suffix(".srt")
    chapters = src.with_name(src.stem + "_chapters.txt")
    for need in (srt, chapters):
        if not need.is_file():
            raise PublishError(f"{video_id}: {need.name} is missing next to the render")
    duration = probe_duration(src)
    dest = publish / cid
    package(src, dest)
    (dest / "captions.en.vtt").write_text(srt_to_vtt(srt.read_text(encoding="utf-8")), encoding="utf-8", newline="\n")
    (dest / "chapters.json").write_text(
        json.dumps({"duration": round(duration, 1), "chapters": chapters_json(chapters.read_text(encoding="utf-8"), duration)},
                   ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    summary = check_playlist(dest, duration)
    source = src.relative_to(ROOT) if src.is_relative_to(ROOT) else src
    return {"video": video_id, "id": cid, "source": str(source), "minutes": max(1, round(duration / 60)), **summary}


# ---- upload -----------------------------------------------------------------------------------------------------

def stack_outputs(path: Path = CDK_OUTPUTS) -> tuple[str, str]:
    if not path.is_file():
        raise PublishError(f"{path.relative_to(ROOT)} is missing: deploy first (infra/deploy.ps1)")
    stack = json.loads(path.read_text(encoding="utf-8")).get("MusicAbcWeb", {})
    if not stack.get("VideoBucket") or not stack.get("DistributionId"):
        raise PublishError("the deployed stack has no VideoBucket output: deploy with the video signing key first")
    return stack["VideoBucket"], stack["DistributionId"]


def upload_order(names: list[str]) -> list[str]:
    """Chunks first, then captions and chapters, the playlist last: a learner never gets a playlist that names a
    chunk that is not there yet."""
    rank = {".mp4": 0, ".m4s": 0, ".vtt": 1, ".json": 1, ".m3u8": 2}
    return sorted(names, key=lambda n: (rank.get(Path(n).suffix, 1), n))


def aws(args: list[str], extra: list[str], capture: bool = False) -> str:
    r = subprocess.run(["aws", *args, *extra], capture_output=capture, text=True)
    if r.returncode != 0:
        raise PublishError(f"aws {' '.join(args[:3])} failed{': ' + r.stderr.strip() if capture else ''}")
    return r.stdout if capture else ""


def upload(cid: str, dest: Path, bucket: str, distribution: str, extra: list[str]) -> None:
    prefix = f"videos/{cid}/"
    local = [p.name for p in dest.iterdir() if p.is_file()]
    unknown = [n for n in local if Path(n).suffix not in CONTENT_TYPES]
    if unknown:
        raise PublishError(f"{dest}: unexpected files {unknown}")
    for name in upload_order(local):
        aws(["s3", "cp", str(dest / name), f"s3://{bucket}/{prefix}{name}", "--only-show-errors",
             "--content-type", CONTENT_TYPES[Path(name).suffix], "--cache-control", CACHE_CONTROL], extra)
    listed = json.loads(aws(["s3api", "list-objects-v2", "--bucket", bucket, "--prefix", prefix,
                             "--query", "Contents[].Key", "--output", "json"], extra, capture=True) or "null") or []
    for key in sorted(set(listed) - {prefix + n for n in local}):
        aws(["s3", "rm", f"s3://{bucket}/{key}", "--only-show-errors"], extra)
    aws(["cloudfront", "create-invalidation", "--distribution-id", distribution, "--paths", f"/{prefix}*"], extra, capture=True)


def all_modules(out: Path = OUT) -> list[str]:
    return sorted((p.name for p in out.glob("m[0-9][0-9]") if (p / "out").is_dir()), key=lambda v: int(v[1:]))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("modules", nargs="+", help="video ids (m01 ...) or all")
    ap.add_argument("--upload", action="store_true", help="upload to the video bucket and invalidate the CDN")
    ap.add_argument("--profile")
    ap.add_argument("--region")
    a = ap.parse_args(argv)
    for tool in ("ffmpeg", "ffprobe", *(["aws"] if a.upload else [])):
        if not shutil.which(tool):
            print(f"publish: {tool} is not on PATH", file=sys.stderr)
            return 1
    extra = [*(["--profile", a.profile] if a.profile else []), *(["--region", a.region] if a.region else [])]
    ids = all_modules() if a.modules == ["all"] else a.modules
    try:
        target = stack_outputs() if a.upload else None
        done = []
        for vid in ids:
            s = publish_local(vid)
            print(f"{s['video']} -> {s['id']}: {s['chunks']} chunks (longest {s['longest']:.1f} s), "
                  f"{s['seconds']} s, from {s['source']}")
            if target:
                upload(s["id"], PUBLISH / s["id"], *target, extra)
                print(f"  uploaded to s3://{target[0]}/videos/{s['id']}/ and invalidated")
            done.append(s)
    except (PublishError, subprocess.CalledProcessError) as e:
        print(f"publish: {e}", file=sys.stderr)
        return 1
    print("\nFor content/course.yml (the app shows a video button only for modules with this field):")
    for s in done:
        print(f"  {s['id']}: video: {{minutes: {s['minutes']}}}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
