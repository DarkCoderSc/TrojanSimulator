#!/usr/bin/env bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$SCRIPT_DIR"

PYTHON="$(command -v python3 || true)"
if [[ -z "$PYTHON" ]]; then
  printf '%s\n' 'Python 3.9 or newer is required. No packages or downloads are needed.' >&2
  exit 1
fi

PORT=8788
CHECK=false
NO_BROWSER=false
while (($#)); do
  case "$1" in
    --help|-h)
      exec "$PYTHON" "$SCRIPT_DIR/serve.py" --help
      ;;
    --port)
      if (($# < 2)); then printf '%s\n' '--port requires a number.' >&2; exit 2; fi
      PORT="$2"
      shift 2
      ;;
    --port=*) PORT="${1#*=}"; shift ;;
    --no-browser) NO_BROWSER=true; shift ;;
    --check) CHECK=true; shift ;;
    *) printf 'Unknown option: %s\n' "$1" >&2; exit 2 ;;
  esac
done
if [[ ! "$PORT" =~ ^[0-9]{1,5}$ ]] || ((10#$PORT < 1 || 10#$PORT > 65535)); then
  printf '%s\n' '--port must be between 1 and 65535.' >&2
  exit 2
fi

ARGS=(--port "$PORT")
if "$NO_BROWSER"; then ARGS+=(--no-browser); fi
if "$CHECK"; then
  "$PYTHON" "$SCRIPT_DIR/tools/build_static.py" --check
  exec "$PYTHON" "$SCRIPT_DIR/serve.py" "${ARGS[@]}" --check
fi
"$PYTHON" "$SCRIPT_DIR/tools/build_static.py"
exec "$PYTHON" "$SCRIPT_DIR/serve.py" "${ARGS[@]}"
