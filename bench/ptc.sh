#!/bin/bash
# Isolated DSH program registry and worker. No desktop access or model credentials.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root="$PWD"
cli="${DSH_CLI:-/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh}"
work=$(mktemp -d "${TMPDIR:-/tmp}/skydive-ptc.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
export DSH_HOME="$work/home"
mkdir "$work/empty"
cat > "$work/check.yml" <<EOF
- id: headless-runner
  disabled: true
- id: tool-registry-native
  disabled: true
- id: tool-registry-ptc
  disabled: false
- insert:
    - id: cua-flow
      name: $(node -p 'JSON.stringify(process.argv[1])' "$root/src/plugin.js")
    - id: ptc-check
      name: $(node -p 'JSON.stringify(process.argv[1])' "$root/bench/ptc.js")
EOF
cd "$work/empty"
"$cli" headless --patch "$work/check.yml" "Offline program check" | grep -F 'Offline program check passed'
