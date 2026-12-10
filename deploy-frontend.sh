#!/bin/bash
# Run ON the VPS as root:
#   bash /var/www/ops/China_Mdvr-Code/deploy-frontend.sh
set -euo pipefail

APP=/var/www/ops/China_Mdvr-Code/Frontend
cd "$APP"

echo "==> building frontend"
npm run build

# nginx ops root IS this dist folder — build already writes here
echo "==> nginx root is $APP/dist (no extra copy needed)"

echo "==> index.html script tags:"
grep -o 'assets/index-[^"]*\.js' "$APP/dist/index.html" || true

echo "==> searching live nginx roots for OLD bundle (should be empty):"
grep -l 'TzmFjjFd' /var/www/ops/html/index.html /var/www/html/index.html "$APP/dist/index.html" 2>/dev/null || echo "  old hash not in those index.html files (good)"

echo ""
echo "Hard-refresh browser: Ctrl+Shift+R"
echo "Network tab JS file MUST NOT be index-TzmFjjFd.js"