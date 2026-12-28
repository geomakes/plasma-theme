# syntax=docker/dockerfile:1
#
# Plasma theme QA stack — Pterodactyl Panel v2 at a pinned commit + the Plasma extension.
#
#   assets  node:24  clones the Panel, builds its frontend, builds the theme (dist) and drops node_modules
#   base    php:8.4-fpm (Debian trixie, PHP 8.4.29 ≥ fixed 8.4.27 for CVE-2026-109618) + extensions
#   prod    panel + theme .pteroext + security patches (login throttle key, unknown settings)
#   qa      prod + dev tools (Pest, PHPStan, Pint, pcov) for the PHP quality suite
#
# Build context: the repository root. See infra/docker/compose.yaml.

ARG PANEL_REPO=https://github.com/pterodactyl/panel.git
ARG PANEL_COMMIT=21303c33a5202a54a65ca01fdd13bbae56174805
ARG NODE_IMAGE=node:24-bookworm
ARG PHP_IMAGE=php:8.4-fpm

# -------------------------------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS assets
ARG PANEL_REPO
ARG PANEL_COMMIT
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN git clone --filter=blob:none --no-checkout "${PANEL_REPO}" /panel \
    && git -C /panel fetch --depth 1 origin "${PANEL_COMMIT}" \
    && git -C /panel checkout --detach FETCH_HEAD \
    && git -C /panel rev-parse HEAD
WORKDIR /panel
RUN npm ci --no-audit --no-fund && npm run build:force && rm -rf node_modules

# Theme: the build context (repository root) without node_modules/.panel/dist (see .dockerignore).
WORKDIR /theme
COPY . /theme
RUN mkdir -p .panel/packages && cp -a /panel/packages/sdk .panel/packages/sdk \
    && npm ci --no-audit --no-fund && npm run build \
    && rm -rf node_modules .panel

# -------------------------------------------------------------------------------------------------
FROM ${PHP_IMAGE} AS base
ARG PANEL_COMMIT
LABEL org.opencontainers.image.revision="${PANEL_COMMIT}" \
      org.opencontainers.image.title="plasma-theme QA panel"
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates curl patch default-mysql-client \
        libicu-dev libzip-dev libpng-dev libjpeg62-turbo-dev libwebp-dev libfreetype6-dev libavif-dev \
    && rm -rf /var/lib/apt/lists/*
RUN docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp --with-avif \
    && docker-php-ext-install -j"$(nproc)" bcmath exif gd intl opcache pcntl pdo_mysql zip
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
COPY --chmod=644 infra/docker/panel/php.ini /usr/local/etc/php/conf.d/zz-plasma-qa.ini

# -------------------------------------------------------------------------------------------------
FROM base AS prod
ENV COMPOSER_ALLOW_SUPERUSER=1 COMPOSER_CACHE_DIR=/tmp/composer-cache
WORKDIR /app

# Panel dependencies first (cached layer): lockfile only.
COPY --from=assets /panel/composer.json /panel/composer.lock /app/
RUN --mount=type=cache,target=/tmp/composer-cache \
    COMPOSER_ROOT_VERSION=2.0.0 composer install --no-dev --prefer-dist --no-interaction --no-progress --no-scripts --no-plugins --no-autoloader

# Panel source + built assets.
COPY --from=assets /panel /app
# Theme source (dist built in the assets stage) for packing.
COPY --from=assets /theme /opt/theme

# Panel security patches (infra/patches, described in docs/testing.md).
COPY infra/patches /tmp/patches
RUN patch -p1 --batch --forward < /tmp/patches/panel-login-throttle.patch \
    && patch -p1 --batch --forward < /tmp/patches/panel-reject-unknown-settings.patch \
    && rm -rf /tmp/patches
# The panel reads .env in a few helpers (environment commands); real config comes from the env.
RUN cp .env.example .env

# A throw-away build-time key only for artisan during the image build; runtime gets APP_KEY from env.
RUN export APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')" \
        APP_ENV=production APP_DEBUG=false APP_ENVIRONMENT_ONLY=true \
        CACHE_STORE=array SESSION_DRIVER=array QUEUE_CONNECTION=sync; \
    composer dump-autoload --no-dev --optimize --no-interaction --no-scripts --no-plugins \
    && composer check-platform-reqs --no-dev \
    && mkdir -p bootstrap/cache storage/app/private storage/framework/cache/data \
        storage/framework/sessions storage/framework/views storage/logs \
    && php artisan package:discover --ansi \
    && rm -f bootstrap/cache/*.php \
    && php artisan p:extension:doctor /opt/theme \
    && php artisan p:extension:pack /opt/theme --output=/opt/plasma-theme.pteroext --force \
    && rm -rf /opt/theme \
    && mkdir -p extensions public/assets \
    && chown -R www-data:www-data storage bootstrap/cache public extensions

COPY --chmod=755 infra/docker/panel/entrypoint.sh /usr/local/bin/panel-entrypoint
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=12 \
    CMD php -r 'exit(@fsockopen("127.0.0.1", 9000) ? 0 : 1);'
EXPOSE 9000
ENTRYPOINT ["/usr/local/bin/panel-entrypoint"]
# Artisan and the FPM workers only write to the folders handed over above. To change files in a
# running container use `docker exec -u 0`.
USER www-data
CMD ["php-fpm"]

# -------------------------------------------------------------------------------------------------
FROM prod AS qa
# A one-off test tool: it installs packages and writes its reports to the mounted workspace.
# It never serves requests.
#trivy:ignore:DS-0002
USER root
ENV COMPOSER_ALLOW_SUPERUSER=1 COMPOSER_CACHE_DIR=/tmp/composer-cache
RUN apt-get update && apt-get install -y --no-install-recommends $PHPIZE_DEPS \
    && pecl install pcov \
    && docker-php-ext-enable pcov \
    && printf 'pcov.enabled=1\npcov.directory=/app\n' > /usr/local/etc/php/conf.d/zz-pcov.ini \
    && rm -rf /tmp/pear /var/lib/apt/lists/*
# Dev dependencies + plugins (phpstan/extension-installer wires larastan into PHPStan).
RUN --mount=type=cache,target=/tmp/composer-cache \
    COMPOSER_ROOT_VERSION=2.0.0 composer install --prefer-dist --no-interaction --no-progress
RUN php artisan package:discover --ansi >/dev/null 2>&1 || true
COPY --chmod=755 infra/docker/panel/qa-php.sh /usr/local/bin/qa-php
ENTRYPOINT ["/usr/local/bin/qa-php"]
CMD ["all"]
