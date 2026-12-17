#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
npm test
npm run pack:win
if command -v makensis >/dev/null 2>&1; then
  makensis -INPUTCHARSET UTF8 -DROOT="$(pwd)" scripts/installer.nsi
  echo "Installer: release/Jingan-Setup-1.0.0.exe"
else
  echo "makensis is not installed. The portable zip is still in release/."
fi
ls -lh release || true
