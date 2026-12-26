#!/bin/sh
# Run from any directory, using only the two public browser settings.
set -eu
cd "$(dirname "$0")/.."
if [ -n "${HARVEXI_PUBLIC_ENV:-}" ]; then
  read_setting() {
    awk -v key="$1" '
    index($0,key "=")==1 {
      val=substr($0,length(key)+2)
      sub(/\r$/, "", val)
      if (val ~ /^".*"$/ || val ~ /^\047.*\047$/) val=substr(val,2,length(val)-2)
      count++
    }
    END { if (count!=1 || !length(val)) exit 1; print val }
    ' "$HARVEXI_PUBLIC_ENV"
  }
  NEXT_PUBLIC_SUPABASE_URL=$(read_setting NEXT_PUBLIC_SUPABASE_URL)
  NEXT_PUBLIC_SUPABASE_ANON_KEY=$(read_setting NEXT_PUBLIC_SUPABASE_ANON_KEY)
  export NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY
fi
: "${NEXT_PUBLIC_SUPABASE_URL:?Supply the public URL or set HARVEXI_PUBLIC_ENV}"
: "${NEXT_PUBLIC_SUPABASE_ANON_KEY:?Supply a browser key only}"
case "$NEXT_PUBLIC_SUPABASE_ANON_KEY" in
  sb_publishable_*|eyJ*.*.*) ;;
  *) echo "Expected a public Supabase browser key" >&2; exit 1;;
esac
fingerprint() {
  if command -v sha256sum >/dev/null; then sha256sum; else shasum -a 256; fi
}
PUBLIC_CONFIG_HASH=$(printf '%s\n%s' "$NEXT_PUBLIC_SUPABASE_URL" "$NEXT_PUBLIC_SUPABASE_ANON_KEY" | fingerprint | cut -d' ' -f1)
export PUBLIC_CONFIG_HASH
case "${1:-up}" in
  build) exec docker compose --env-file /dev/null build web ;;
  up) exec docker compose --env-file /dev/null up --build --wait --wait-timeout 120 web ;;
  *) echo "Usage: containers/web.sh [build|up]" >&2; exit 2 ;;
esac
