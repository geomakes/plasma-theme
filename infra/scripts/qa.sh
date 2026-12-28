#!/usr/bin/env bash
# One entry point for the QA stack. Everything that needs a server or a scanner runs in Docker;
# the repo's own JS tooling (Vitest, Stryker, TypeScript, Bruno CLI) runs from the workspace.
#
#   infra/scripts/qa.sh up            build + start db/php/web (http://127.0.0.1:8088)
#   infra/scripts/qa.sh down          stop the stack (keeps volumes; `down -v` resets all data)
#   infra/scripts/qa.sh unit          tsc + oxlint + contract + vitest coverage
#   infra/scripts/qa.sh mutation      StrykerJS
#   infra/scripts/qa.sh php           Pest + PHPStan + Pint + Pest coverage + composer audit (Docker)
#   infra/scripts/qa.sh e2e           Playwright: E2E + API integration + security + axe + visual (Docker)
#   infra/scripts/qa.sh visual:update regenerate the visual snapshots (Docker)
#   infra/scripts/qa.sh api           Bruno collection (host CLI or Docker node image)
#   infra/scripts/qa.sh perf          k6 smoke + authenticated API smoke (Docker)
#   infra/scripts/qa.sh zap           OWASP ZAP public + authenticated active scans (Docker, host net)
#   infra/scripts/qa.sh nuclei        nuclei full template scan + CVE-2026-109618 regression (Docker)
#   infra/scripts/qa.sh trivy         dependency/secret/misconfig scan (Docker)
#   infra/scripts/qa.sh all           up + unit + mutation + php + e2e + api + perf + nuclei + trivy + zap
set -euo pipefail
cd "$(dirname "$0")/../.."

COMPOSE="docker compose -f infra/docker/compose.yaml"

up() {
    $COMPOSE up -d --build db php web
    for _ in $(seq 1 60); do
        if curl -fsS -o /dev/null http://127.0.0.1:8088/auth/login; then break; fi
        sleep 2
    done
    echo "panel: http://127.0.0.1:8088"
}

unit() {
    npm run typecheck
    npm run typecheck:e2e
    npm run lint
    npm run test:integration
    npm run test:ci
}

mutation() {
    npm run test:mutation
}

php() {
    mkdir -p reports/php
    $COMPOSE --profile tools run --rm php-qa all
    $COMPOSE --profile tools run --rm php-qa coverage
    $COMPOSE --profile tools run --rm php-qa audit > reports/php/composer-audit.json || true
}

e2e() {
    $COMPOSE --profile tools run --rm e2e npx playwright test
}

visual_update() {
    $COMPOSE --profile tools run --rm e2e npx playwright test e2e/visual.spec.ts --update-snapshots
}

api() {
    mkdir -p reports/api
    (cd api/bruno && npx --yes --package=@usebruno/cli@4.4.0 bru run -r --env qa --env-var "baseUrl=${QA_BASE_URL:-http://127.0.0.1:8088}" --reporter-junit ../../reports/api/bruno-junit.xml)
}

perf() {
    $COMPOSE --profile tools run --rm k6 run /work/perf/k6-smoke.js
    $COMPOSE --profile tools run --rm k6 run /work/perf/k6-api.js
}

zap() {
    bash infra/scripts/zap-scan.sh
}

nuclei() {
    mkdir -p reports/security
    $COMPOSE --profile tools run --rm nuclei
}

trivy() {
    mkdir -p reports/security
    $COMPOSE --profile tools run --rm trivy
}

case "${1:-}" in
    up) up ;;
    down) $COMPOSE --profile tools down ;;
    unit) unit ;;
    mutation) mutation ;;
    php) php ;;
    e2e) e2e ;;
    visual:update) visual_update ;;
    api) api ;;
    perf) perf ;;
    zap) zap ;;
    nuclei) nuclei ;;
    trivy) trivy ;;
    all)
        up
        unit
        mutation
        php
        e2e
        api
        perf
        nuclei
        trivy
        zap
        ;;
    *)
        sed -n '2,17p' "$0"
        exit 1
        ;;
esac
