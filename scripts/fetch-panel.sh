#!/usr/bin/env bash
# Puts the Panel's SDK in .panel, at the commit the Docker image is built from. The SDK is not on npm,
# and its test runtime is not in the Panel's repository either: it has to be built from a checkout.
set -euo pipefail
cd "$(dirname "$0")/.."

commit="$(sed -n 's/^ARG PANEL_COMMIT=//p' infra/docker/panel/Dockerfile)"

rm -rf .panel
git clone --quiet --filter=blob:none --no-checkout https://github.com/pterodactyl/panel.git .panel
git -C .panel checkout --quiet "$commit"
npm --prefix .panel ci --no-audit --no-fund
npm --prefix .panel run sdk:testing
# The SDK is linked, not copied: with these in place it would load a second React.
rm -rf .panel/node_modules
