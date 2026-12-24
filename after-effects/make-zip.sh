#!/bin/sh
# Makes docs/ai-video-editor-ae.zip, the plugin that people download from the website.
# The installer allows unsigned panels, but some copies of After Effects 2027 are reported to ignore that setting
# (https://github.com/dha-aa/ae-motion/issues/69), so the panel is also signed with Adobe's ZXPSignCmd:
# https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD (4.1.3). Say how to start it, for example:
#   ZXPSIGN="wine /path/to/ZXPSignCmd.exe" after-effects/make-zip.sh
# The certificate is made for one build and thrown away, so there is no key to keep.
# The signature breaks when any file in the panel changes: always make the ZIP again.
set -e
: "${ZXPSIGN:?Set ZXPSIGN to the command that starts Adobe's ZXPSignCmd}"
cd "$(dirname "$0")/.."
out="$PWD/docs/ai-video-editor-ae.zip"
work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
mkdir -p "$work/raw/web" "$work/ai-video-editor-ae/panel"
cp -r after-effects/CSXS after-effects/index.html after-effects/shell.js after-effects/host.jsx "$work/raw/"
cp -r docs/ae docs/*.js "$work/raw/web/"
cp -r after-effects/install-windows.bat after-effects/README.md after-effects/fonts "$work/ai-video-editor-ae/"
cd "$work"
key=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
$ZXPSIGN -selfSignedCert IN MH Vertex AIVideoEditor "$key" cert.p12 -validityDays 9125
$ZXPSIGN -sign raw panel.zxp cert.p12 "$key"
$ZXPSIGN -verify panel.zxp
unzip -q panel.zxp -d ai-video-editor-ae/panel
rm -f "$out"
zip -qrX "$out" ai-video-editor-ae
