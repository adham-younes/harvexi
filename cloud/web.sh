#!/usr/bin/env bash
# Run in a Codex Cloud checkout or locally. Never invokes AWS or deploys.
set -eo pipefail
cd "$(dirname "$0")/.."
version=$(cat .nvmrc)
mode=${1:-setup}
if [[ "$(node -v 2>/dev/null || true)" != "v$version" ]]; then
  nvm_script="${NVM_DIR:-$HOME/.nvm}/nvm.sh"
  if [[ -s "$nvm_script" ]]; then
    source "$nvm_script" --no-use
    if [[ "$mode" == setup ]]; then nvm install "$version"; fi
    nvm use "$version"
  fi
  if [[ "$(node -v 2>/dev/null || true)" != "v$version" ]]; then
    echo "Select Node $version from .nvmrc, then rerun bash cloud/web.sh setup." >&2
    exit 1
  fi
fi
export NEXT_TELEMETRY_DISABLED=1
case "$mode" in
  setup|test)
    node cloud/settings.mjs
    if [[ "$mode" == setup ]]; then
      python3 cloud/skills.py --restore
    fi
    cd web
    if [[ "$mode" == setup ]]; then npm ci --ignore-scripts --no-audit --no-fund; fi
    exec npm test
    ;;
  build|start)
    node cloud/settings.mjs --require-env
    cd web
    if [[ "$mode" == build ]]; then
      export CIRCLE_NODE_TOTAL=2
      exec npm run build
    fi
    exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3973
    ;;
  *) echo 'Use bash cloud/web.sh setup|test|build|start' >&2; exit 2 ;;
esac
