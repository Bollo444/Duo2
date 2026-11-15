#!/bin/bash
# Build and run the DuoConnect / Duo2 production server.
#
# Usage: ./start.sh  (or: PORT=3000 ./start.sh)
# This replaces the old script that ran `tsx` from a hard-coded directory and
# killed processes on a fixed port; run it from the repository root only.
set -euo pipefail

cd "$(dirname "$0")"

export NODE_ENV="${NODE_ENV:-production}"
export DATA_DIR="${DATA_DIR:-$PWD/data}"
PORT="${PORT:-3000}"

npm run build

exec node build/server.cjs
