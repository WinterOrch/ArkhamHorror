#!/usr/bin/env bash
#
# Fetches the Arkham Serif SC subset sources (F-07, Phase 7).
#
# The two NotoSerifSC SubsetOTFs used to be committed blobs: 23.7MB raw /
# 20.3MB packed, permanent repo weight for files that only feed the subset
# pipeline. They are now gitignored (fonts-src/.gitignore) and fetched on
# demand; the shipped woff2 subsets stay committed, so a fresh clone builds
# and serves without this script. History weight is sunk — no rewrite.
#
# Provenance, pinned (the old @main ref was mutable):
#   repo:   googlefonts/noto-cjk
#   commit: f8d157532fbfaeda587e826d4cd5b21a49186f7c  (main, 2024-09-19,
#           "Be more MS-friendly"; resolved via the GitHub API on 2026-12-12)
#   paths:  Serif/SubsetOTF/SC/NotoSerifSC-{Regular,Bold}.otf
#   host:   cdn.jsdelivr.net/gh (the full Serif/OTF/SimplifiedChinese files
#           exceed jsdelivr's 20MB gh cap; the SubsetOTF ones serve fine)
# The sha256 pins below were verified byte-identical to the files downloaded
# from @main during Phase 5 (D8 asset landing), so the subset reproduces
# exactly. License: SIL OFL 1.1 (googlefonts/noto-cjk); the repo ships no
# per-font license text, same convention as the other fonts-src faces.
#
# Usage: scripts/fetch-serif-sources.sh   (then scripts/build-fonts.sh)
#
set -euo pipefail

cd "$(dirname "$0")/.."
SRC="fonts-src"
SHA="f8d157532fbfaeda587e826d4cd5b21a49186f7c"
BASE="https://cdn.jsdelivr.net/gh/googlefonts/noto-cjk@${SHA}/Serif/SubsetOTF/SC"

mkdir -p "$SRC"

fetch() {
  local name="$1" sha256="$2"
  local dest="$SRC/$name"
  if [ -f "$dest" ] && echo "$sha256  $dest" | sha256sum -c - >/dev/null 2>&1; then
    echo "  $name: present, sha256 OK"
    return
  fi
  echo "  $name: downloading (pinned @${SHA:0:12})"
  curl -fL --retry 3 -o "$dest.part" "$BASE/$name"
  echo "$sha256  $dest.part" | sha256sum -c -
  mv "$dest.part" "$dest"
}

echo ">> Arkham Serif SC sources (googlefonts/noto-cjk@${SHA:0:12})"
fetch NotoSerifSC-Regular.otf e8f396decc1f0963a016a989c3d8852e863d1350996f573860a80767c83a1cd3
fetch NotoSerifSC-Bold.otf 24693d48bdb9152f0a06b02af625638a1097abd6de4010ebba027f6e82710527
echo ">> done — run scripts/build-fonts.sh to regenerate the subsets"
