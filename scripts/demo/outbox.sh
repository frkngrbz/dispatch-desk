#!/usr/bin/env bash
# Prints the host path of the newest mirrored sandbox outbox.
# Usage: bash scripts/demo/outbox.sh [state-dir]   (default: ~/.openclaw)
set -uo pipefail
state="${1:-$HOME/.openclaw}"
ls -1dt "$state"/sandboxes/workspace-*/outbox 2>/dev/null | head -1
