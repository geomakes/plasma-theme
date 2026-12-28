#!/usr/bin/env bash
# OWASP ZAP baseline + active scans in Docker (host networking) against the compose stack.
#   infra/scripts/zap-scan.sh            -> public and authenticated passes
#   ZAP_PUBLIC_ONLY=1 infra/scripts/zap-scan.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

ZAP_IMAGE=zaproxy/zap-stable
ZAP_NAME=plasma-qa-zap
ZAP_KEY=qa-zap-key
ZAP_PORT=8090
TARGET=${QA_BASE_URL:-http://127.0.0.1:8088}
export ZAP_URL="http://127.0.0.1:${ZAP_PORT}"
export ZAP_API_KEY="${ZAP_KEY}"
export ZAP_TARGET="${TARGET}"
export ZAP_REPORT_DIR="reports/zap"
mkdir -p reports/zap

stop_zap() {
    docker rm -f "${ZAP_NAME}" >/dev/null 2>&1 || true
    sleep 2
}

wait_zap() {
    for _ in $(seq 1 60); do
        if curl -fsS -m 2 "${ZAP_URL}/JSON/core/view/version/?apikey=${ZAP_KEY}" >/dev/null 2>&1; then
            return 0
        fi
        sleep 2
    done
    echo "ZAP API did not start" >&2
    docker logs --tail 20 "${ZAP_NAME}" >&2 || true
    return 1
}

start_zap() {
    stop_zap
    docker run -d --name "${ZAP_NAME}" --network host "${ZAP_IMAGE}" \
        /zap/zap.sh -daemon -host 127.0.0.1 -port "${ZAP_PORT}" \
        -config "api.key=${ZAP_KEY}" -config 'api.addrs.addr.name=.*' -config 'api.addrs.addr.regex=true' \
        "$@" >/dev/null
    wait_zap
}

echo "== ZAP public scan (baseline + active) against ${TARGET}"
start_zap
ZAP_MODE=public python3 infra/scripts/zap-driver.py
stop_zap

if [ "${ZAP_PUBLIC_ONLY:-0}" = "1" ]; then
    exit 0
fi

echo "== ZAP authenticated scan (replacer injects the admin cookie + CSRF header)"
eval "$(node infra/scripts/panel-session.mjs)"
start_zap \
    -config 'replacer.full_list(0).description=qa-auth-cookie' \
    -config 'replacer.full_list(0).enabled=true' \
    -config 'replacer.full_list(0).matchtype=REQ_HEADER' \
    -config 'replacer.full_list(0).matchstr=Cookie' \
    -config "replacer.full_list(0).replacement=${ZAP_COOKIE}" \
    -config 'replacer.full_list(0).regex=false' \
    -config 'replacer.full_list(1).description=qa-auth-csrf' \
    -config 'replacer.full_list(1).enabled=true' \
    -config 'replacer.full_list(1).matchtype=REQ_HEADER' \
    -config 'replacer.full_list(1).matchstr=X-CSRF-TOKEN' \
    -config "replacer.full_list(1).replacement=${ZAP_CSRF}" \
    -config 'replacer.full_list(1).regex=false'
ZAP_MODE=auth python3 infra/scripts/zap-driver.py
stop_zap

echo "ZAP scans done — reports in reports/zap/"
