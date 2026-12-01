#!/usr/bin/env bash
set -euo pipefail
app_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$app_dir/.runtime/node/bin:$app_dir/.venv/bin:$PATH"
if [[ -z "${PULT_CHROME:-}" && -x /opt/google/chrome/chrome ]]; then
  export PULT_CHROME=/opt/google/chrome/chrome
fi
exec node "$app_dir/launcher/clipseed.mjs" "$@"
