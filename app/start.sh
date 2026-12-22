#!/usr/bin/env bash
# Start the Alarm Mosaic replica and open it in the default browser.
cd "$(dirname "$0")"
PORT="${1:-8080}"
python3 tools/server.py "$PORT" --open
