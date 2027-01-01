#!/bin/sh
# QA helper inside the panel QA image (includes Pest, PHPStan, Pint and pcov).
# Usage: qa-php [all|pest|coverage|phpstan|pint|audit|shell|...]
set -e

cd /app
THEME=/theme
TARGET=extensions/plasma-theme

install_theme() {
    php artisan migrate --force --no-interaction
    php artisan p:extension:install /opt/plasma-theme.pteroext --enable --replace --no-interaction
    rm -rf "/app/${TARGET}/tests"
    cp -r "${THEME}/tests" "/app/${TARGET}/tests"
}

run_pest() {
    install_theme
    vendor/bin/pest -c "${TARGET}/tests/php/phpunit.xml" \
        --test-directory="${TARGET}/tests/php" \
        "${TARGET}/tests/php/Unit" "${TARGET}/tests/php/Feature" "$@"
}

run_phpstan() {
    install_theme
    vendor/bin/phpstan analyse \
        --configuration="${TARGET}/tests/php/phpstan.neon" \
        --memory-limit=1G --no-progress "$@"
}

run_pint() {
    install_theme
    vendor/bin/pint --test --config pint.json \
        "${TARGET}/app" "${TARGET}/routes" "${TARGET}/database" "$@"
}

case "${1:-all}" in
    all)
        run_pest
        run_phpstan
        run_pint
        ;;
    pest) shift; run_pest "$@" ;;
    phpstan) shift; run_phpstan "$@" ;;
    pint) shift; run_pint "$@" ;;
    coverage)
        shift
        install_theme
        mkdir -p "${THEME}/reports/php"
        vendor/bin/pest -c "${TARGET}/tests/php/phpunit.xml" \
            --test-directory="${TARGET}/tests/php" \
            --coverage --min=90 \
            --coverage-clover "${THEME}/reports/php/coverage-clover.xml" \
            --coverage-cobertura "${THEME}/reports/php/cobertura-coverage.xml" \
            "${TARGET}/tests/php/Unit" "${TARGET}/tests/php/Feature" "$@"
        ;;
    audit)
        shift
        composer audit --no-interaction --format=json "$@" || true
        ;;
    shell) shift; exec /bin/sh "$@" ;;
    *) exec "$@" ;;
esac
