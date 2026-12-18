#!/usr/bin/env bash
# Prints OpenShell's deny log for a sandbox: the newest one, or the one named.
# Usage: bash scripts/demo/denials.sh [sandbox-name]
set -uo pipefail
name="${1:-$(openshell sandbox list 2>/dev/null | awk 'NR>1 {print $2" "$3" "$1}' | sort | tail -1 | awk '{print $3}')}"
[ -n "$name" ] || { echo "no sandbox found" >&2; exit 1; }
echo "OpenShell deny log for sandbox $name"
openshell logs "$name" -n 5000 --since "${SINCE:-15m}" --source sandbox 2>/dev/null \
  | grep DENIED \
  | sed -E 's/^\[[0-9.]+\] \[sandbox\] \[OCSF *\] \[ocsf\] //; s/ \[policy:[^]]*\]//'
