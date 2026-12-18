#!/bin/bash
# Offline check with the installed DSH runtime. No native desktop plugin.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root="$PWD"
cli="${DSH_CLI:-/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh}"
work=$(mktemp -d "${TMPDIR:-/tmp}/skydive-stop.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
export DSH_HOME="$work/home"
mkdir "$work/empty"
cat > "$work/check.yml" <<EOF
- id: headless-runner
  disabled: true
- insert:
    - id: cua-flow
      name: $(node -p 'JSON.stringify(process.argv[1])' "$root/src/plugin.js")
    - id: desktop-stop-check
      name: $(node -p 'JSON.stringify(process.argv[1])' "$root/bench/stop.js")
EOF
cd "$work/empty"
"$cli" headless --patch "$work/check.yml" "Offline desktop stop check" | grep -F 'Offline desktop stop check passed'
