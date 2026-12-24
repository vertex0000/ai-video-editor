#!/bin/sh
# Makes docs/ai-video-editor-ae.zip, the plugin that people download from the website.
set -e
cd "$(dirname "$0")/.."
rm -f docs/ai-video-editor-ae.zip
top=$(mktemp -d)
mkdir -p "$top/ai-video-editor-ae/docs"
cp -r after-effects "$top/ai-video-editor-ae/"
cp -r docs/ae docs/*.js "$top/ai-video-editor-ae/docs/"
rm "$top/ai-video-editor-ae/after-effects/make-zip.sh"
out="$PWD/docs/ai-video-editor-ae.zip"
(cd "$top" && zip -qrX "$out" ai-video-editor-ae)
rm -r "$top"
