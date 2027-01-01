# Plasma

A theme for [Pterodactyl Panel](https://pterodactyl.io) 2.0 with a visual editor. Administrators change colours, layout,
navigation and integrations from the panel, with a live preview.

- Dark and light schemes, 11 colour presets and 14 fonts, all served from your own panel
- Redesigned dashboard, console, file manager, backups, account and sign-in pages
- Your own artwork for the sign-in page and for each egg
- Server folders, announcements, custom navigation and a file trash with restore
- Sign-in with OAuth providers, registration, and Turnstile, reCAPTCHA or hCaptcha
- Billing details from Paymenter or WHMCS
- English and Spanish

## Screenshots

| Dashboard | Theme Editor |
| :---: | :---: |
| ![Plasma dashboard in the dark scheme](docs/screenshots/dashboard-dark.png) | ![Plasma Theme Editor in the dark scheme](docs/screenshots/theme-editor-dark.png) |

## Documentation

- [AGENTS.md](AGENTS.md): setup, working rules, code map and release process
- [docs/architecture.md](docs/architecture.md): where code belongs, routes, settings, uploads and text
- [docs/design.md](docs/design.md): tokens, typography, components and the design rules
- [docs/testing.md](docs/testing.md): test commands, the Docker QA stack and screenshots

## Community

- [Contributing](CONTRIBUTING.md): setup, Conventional Commits, coding conventions and pull requests
- [Code of Conduct](CODE_OF_CONDUCT.md): expected behavior, reporting and enforcement
- [Security Policy](.github/SECURITY.md): supported releases and private vulnerability reporting
- [Accessibility Statement](ACCESSIBILITY.md): standards, known limitations and how to report barriers
- [Discussions](https://github.com/geomakes/plasma-theme/discussions): questions and ideas
- [Releases](https://github.com/geomakes/plasma-theme/releases): installable packages and checksums

## Requirements

- Pterodactyl Panel 2.0
- PHP 8.4 or 8.5

## Install

Download `plasma-theme-<version>.pteroext` from the releases page. In the Panel folder:

```sh
php artisan p:extension:install /path/to/plasma-theme-1.0.0.pteroext --enable
php artisan p:theme:activate plasma-theme
```

Then open **Theme Editor** in the administration area.

To update, install the new file in maintenance mode, so no visitor loads the panel while its files change:

```sh
php artisan down
php artisan p:extension:install /path/to/plasma-theme-<version>.pteroext --replace --enable
php artisan up
```

To remove it:

```sh
php artisan p:theme:reset
php artisan p:extension:remove plasma-theme
```

Removing it keeps its database tables and settings, so installing it again restores your configuration. Back up the
database before updating or removing any extension.

## Artwork

The theme includes no game covers. Upload your pictures in **Theme Editor → Layout & Backgrounds → Shell & Grid → Login
Art Gallery**; until then the sign-in page shows a gradient. You are responsible for having the rights to what you upload.

## Web server

Uploaded pictures are served by PHP. If your nginx has a rule for image extensions, send this path to PHP first:

```nginx
location ^~ /extension-files/ {
    try_files $uri /index.php?$query_string;
}
```

If you send a Content-Security-Policy, it has to allow:

- `'wasm-unsafe-eval'` in `script-src` and `data:` in `connect-src`, for the Panel's console terminal
- `wss:` and the `https://` address of each Wings node in `connect-src`, for the console and file uploads
- `https://api.mcsrvstat.us` in `connect-src`, if you turn on the player count
- the hosts of your CAPTCHA provider, if you use one

`infra/docker/web/nginx.conf` has an example. Add your Wings addresses to it.

The player count is off by default. When it is on, the visitor's browser sends the server address to mcsrvstat.us.

## Development

Start with [AGENTS.md](AGENTS.md). It links to the area guides and explains the setup, rules and release process for
people and coding agents alike.

## License

[Apache License 2.0](LICENSE). Fonts and libraries keep their own licences, included in the package under
`dist/licenses`. Plasma is not affiliated with Pterodactyl.
