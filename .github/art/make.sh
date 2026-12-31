#!/usr/bin/env bash
# Renders the images in images/ from the real UI against a demo host (demo/). macOS, needs Google Chrome and Node 22 or newer; npx fetches esbuild. The icon is the AI Ship Captains logo and is not made here.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
art="$root/.github/art"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

npx -y esbuild@0.25.10 "$art/demo/panel.ts" "$art/demo/board.ts" --bundle --format=iife --outdir="$work/demo" --log-level=warning
node "$art/demo/shoot.mjs" captures "$work/demo" "$art/demo/captures" ck-setup-issues ck-list ck-details ck-board
for theme in dark light; do
  cp "$art/demo/captures/ck-board-$theme.png" "$root/images/board-$theme.png"
  node "$art/demo/shoot.mjs" render "$art/hero.html#$theme" 1600 1000 1.6 "$root/images/hero-$theme.png"
done
node "$art/demo/shoot.mjs" render "$art/cover.html" 1600 1000 1 "$root/images/cover.png"
