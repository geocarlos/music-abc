#!/bin/sh
# Rebuild the test clip the video view is tested with (the mock bridge and `npm run smoke:web` serve it in place of
# a real module video). Six seconds of a test pattern and a tone, packaged as video/publish.py packages the real
# videos (HLS, fMP4 chunks), with captions and chapters in the published formats. Needs ffmpeg.
# Usage: sh tests/js/fixtures/mock-video/make.sh
set -e
dir=$(dirname "$0")/m1
rm -rf "$dir"
mkdir -p "$dir"
cd "$dir"
ffmpeg -v error -y -f lavfi -i "testsrc2=size=320x180:rate=25:duration=6" -f lavfi -i "sine=frequency=440:duration=6" \
  -c:v libx264 -profile:v baseline -pix_fmt yuv420p -g 50 -keyint_min 50 -sc_threshold 0 -b:v 120k \
  -c:a aac -b:a 48k -ac 1 -shortest \
  -f hls -hls_time 2 -hls_playlist_type vod -hls_segment_type fmp4 -hls_fmp4_init_filename init.mp4 \
  -hls_segment_filename seg-%03d.m4s -hls_flags independent_segments index.m3u8
printf 'WEBVTT\n\n00:00:00.000 --> 00:00:02.500\nThis is the test clip.\n\n00:00:03.000 --> 00:00:05.500\nIt has two chapters.\n' > captions.en.vtt
printf '{\n  "chapters": [\n    {\n      "start": 0.0,\n      "title": "Start"\n    },\n    {\n      "start": 3.0,\n      "title": "Second half"\n    }\n  ],\n  "duration": 6.0\n}\n' > chapters.json
