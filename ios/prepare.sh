#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf web
mkdir -p web
cp ../index.html ../manifest.json web/
cp -R ../css ../js ../assets web/
