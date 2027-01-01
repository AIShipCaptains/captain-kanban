#!/usr/bin/env bash
# Renders the images in images/ from the real UI against a demo host (demo/). macOS, needs Google Chrome and Node 22 or newer; npx fetches esbuild. The icon is the AI Ship Captains logo and is not made here.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
art="$root/.github/art"
shots="$art/demo/captures"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

npx -y esbuild@0.25.10 "$art/demo/panel.ts" "$art/demo/board.ts" --bundle --format=iife --outdir="$work/demo" --log-level=warning
npx -y esbuild@0.25.10 "$art/demo/phone.ts" --bundle --platform=node --format=cjs --outfile="$work/phone.cjs" --log-level=warning
node "$work/phone.cjs" > "$work/phone.html"
node "$art/demo/shoot.mjs" captures "$work/demo" "$shots" ck-board ck-hero ck-hero-give &
node "$art/demo/shoot.mjs" captures "$work/demo" "$shots" ck-setup-issues ck-comments ck-new-issue ck-size &
node "$art/demo/shoot.mjs" captures "$work/demo" "$shots" ck-candy ck-blueprint ck-terminal ck-notes-wide ck-share-on ck-list ck-details ck-notes-open &
node "$art/demo/shoot.mjs" render "$work/phone.html" 390 800 2 "$shots/phone.png" &
for job in $(jobs -p); do wait "$job"; done

node "$art/demo/shoot.mjs" render "$art/hero.html" 1600 1000 1 "$root/images/hero.png"
cp "$root/images/hero.png" "$root/images/cover.png"
for name in agents issues people looks everywhere details; do
  node "$art/demo/shoot.mjs" render "$art/features.html#$name" 1200 750 1.5 "$root/images/feature-$name.png"
done
