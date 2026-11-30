#!/usr/bin/env bash
# Build-only, digest-pinned Open WebUI 0.12.3 slim runtime.
# No pip installs, migrations, schema writes or model downloads at process start.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

python -c 'import sys; assert (3,11) <= sys.version_info[:2] < (3,14), "Python 3.11-3.13 required"'
python -m pip install --disable-pip-version-check -r api/requirements.txt -r api/requirements-openwebui-slim.txt

wheel_dir="$(mktemp -d)"
trap 'rm -rf "$wheel_dir"' EXIT
python -m pip download --disable-pip-version-check --no-deps --only-binary=:all: --dest "$wheel_dir" open-webui==0.12.3
wheel="$wheel_dir/open_webui-0.12.3-py3-none-any.whl"
printf '%s  %s\n' '6d716039a5c15ecdb1db12f99dd9c79ea5c86d3d7bbd9a67054dd26f1f534747' "$wheel" | sha256sum --check --status
python -m pip install --disable-pip-version-check --no-deps "$wheel"

python - <<'PY'
from importlib.metadata import version
assert version("open-webui") == "0.12.3", version("open-webui")
import certifi, psycopg, sqlalchemy, uvicorn
print("KHORA_OPEN_WEB_UI_0_12_3_SLIM_BUILD_OK")
PY
