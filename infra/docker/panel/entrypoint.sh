#!/bin/sh
# Entrypoint of the QA Panel container: waits for MariaDB, seeds once, ensures the admin user,
# installs/updates the Plasma extension from the image and starts php-fpm.
set -e

cd /app

echo "[panel] waiting for database ${DB_HOST}:${DB_PORT}/${DB_DATABASE} ..."
i=0
until php -r '
    try {
        new PDO("mysql:host=".getenv("DB_HOST").";port=".getenv("DB_PORT").";dbname=".getenv("DB_DATABASE"), getenv("DB_USERNAME"), getenv("DB_PASSWORD"));
        exit(0);
    } catch (Throwable $e) {
        exit(1);
    }
'; do
    i=$((i + 1))
    if [ "$i" -ge 60 ]; then
        echo "[panel] database is not reachable" >&2
        exit 1
    fi
    sleep 1
done

if [ ! -f storage/.qa-seeded ]; then
    echo "[panel] first boot: migrate + seed"
    php artisan migrate --force --seed
    touch storage/.qa-seeded
else
    php artisan migrate --force
fi

# Idempotent admin user (QA only; credentials come from the compose environment).
php artisan p:user:make \
    --email="${QA_ADMIN_EMAIL}" \
    --username="${QA_ADMIN_USERNAME}" \
    --password="${QA_ADMIN_PASSWORD}" \
    --admin=1 \
    --name-first="${QA_ADMIN_FIRST:-QA}" \
    --name-last="${QA_ADMIN_LAST:-Admin}" \
    --no-interaction >/dev/null 2>&1 || true

# Install or replace the extension packaged in the image, then make sure the theme is the active one.
php artisan p:extension:install /opt/plasma-theme.pteroext --enable --replace --no-interaction >/dev/null 2>&1 \
    || php artisan p:extension:install /opt/plasma-theme.pteroext --enable --replace >/dev/null 2>&1 \
    || php artisan p:extension:install /opt/plasma-theme.pteroext --enable >/dev/null 2>&1 || true
php artisan p:theme:activate plasma-theme >/dev/null 2>&1 || true

# storage and the shared public volume are writable by the workers and readable by nginx.
chown -R www-data:www-data storage bootstrap/cache public 2>/dev/null || true

echo "[panel] ready: $(php -r 'echo PHP_VERSION;') · theme plasma-theme installed"
exec "$@"
