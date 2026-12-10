#!/bin/bash
# Run on VPS: bash /var/www/ops/China_Mdvr-Code/patch-nginx-video.sh
set -euo pipefail

CONF=/etc/nginx/sites-enabled/ops.dynacleanindustries.com
if [ ! -f "$CONF" ]; then
  echo "Config not found: $CONF"
  ls /etc/nginx/sites-enabled/
  exit 1
fi

cp -a "$CONF" "$CONF.bak.$(date +%Y%m%d%H%M%S)"

python3 - <<'PY'
from pathlib import Path
p = Path("/etc/nginx/sites-enabled/ops.dynacleanindustries.com")
text = p.read_text()
snippet = """
    # React SPA — must win over TLPlayBackServer /video
    location = /video {
        rewrite ^ /index.html last;
    }
    location = /video/ {
        rewrite ^ /index.html last;
    }
"""
if "location = /video" in text:
    print("exact /video locations already present")
else:
    # insert after first "server {"
    key = "server {"
    i = text.find(key)
    if i < 0:
        raise SystemExit("no server { found")
    j = text.find("\n", i) + 1
    text = text[:j] + snippet + text[j:]
    p.write_text(text)
    print("inserted location = /video blocks")
PY

echo "==> existing /video locations:"
grep -n "video" "$CONF" || true
nginx -t
systemctl reload nginx
echo "nginx reloaded"
echo "test: curl -sI https://ops.dynacleanindustries.com/video/ | head"