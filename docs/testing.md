# Testing

See [AGENTS.md](../AGENTS.md) for setup and the rules. This guide covers the checks and the local QA stack.

## Without Docker

| Command | Checks |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:e2e` | Types, specs included |
| `npm run lint`, `npm run format:check` | `npm run format` fixes the format |
| `npx vitest run src/<area>` | One area while you work |
| `npm run test:ci` | Every unit test with coverage. Below 90 % it fails |
| `npm run build`, then `npm run test:integration` | The package: manifest, fonts, licences, no artwork |
| `npm run test:mutation` | Whether the tests notice broken code |

## With Docker

The stack in `infra/docker` is a pinned Panel v2.0.0 with the theme packaged and installed.

```sh
bash infra/scripts/qa.sh up      # http://127.0.0.1:8088, user qa-admin / Qa-Panel-Pass-123!
bash infra/scripts/qa.sh php     # Pest, PHPStan, Pint, coverage
bash infra/scripts/qa.sh e2e     # Playwright: flows, accessibility, screenshots
bash infra/scripts/qa.sh down
```

Run `bash infra/scripts/qa.sh` without arguments to list every command: `up`, `down`, `unit`, `mutation`, `php`, `e2e`,
`api`, `perf`, `zap`, `nuclei`, `trivy`, `visual:update` and `all`. The browser suite tests the theme inside the
image, so run `up` again after changing the code. The PHP helper migrates the Panel database and installs the packaged
theme itself, so it also works before `up`; a failed migration or installation stops the job with the real error.
Bruno is a test-only HTTP runner and is fetched on demand at the pinned version by `npm run test:api`; it is not
part of the project's installed dependency graph or the extension package.

The default password and `APP_KEY` are public. Set `QA_ADMIN_PASSWORD` and `QA_APP_KEY` before exposing the stack
outside your machine.

The GitHub workflows run on hosted `ubuntu-latest` runners. They do not need a local Panel, PHP or database: the Docker
jobs build the pinned Panel from `infra/docker/panel/Dockerfile`, and host jobs get the SDK with
`scripts/fetch-panel.sh`. The runner supplies Docker Compose, Node 22, Python 3, `jq` and `gh`. Standard runners have
14 GB of SSD (4 CPU/16 GB for public repositories, 2 CPU/8 GB for private ones).

| When | Workflow | What runs |
| --- | --- | --- |
| Push to any branch or pull request | `ci.yml`, `runtime.yml` | Static checks, unit tests, the PHP backend suite and the browser/API/accessibility/performance-smoke suite against the real Panel |
| Sunday 22:00 Costa Rica (Monday 04:00 UTC) | `weekly.yml` | Mutation testing plus nuclei, Trivy and OWASP ZAP |

Run any QA workflow on demand with `workflow_dispatch`. The weekly mutation job allows three hours because the full
Stryker run takes about two hours; it is deliberately absent from branch-push and PR runs. The
runtime workflow prunes Docker build cache and unused images before Playwright; the weekly security job does the same
before pulling the scanner images.

GitHub Code Quality analyses JavaScript/TypeScript and Python with CodeQL. The CI workflow uploads Cobertura line
coverage from Vitest (`code-coverage/vitest`) and Pest (`code-coverage/pest`) for same-repository pull requests and
pushes to `main`. Coverage remains a report from this workflow, not a replacement for the local coverage thresholds.

The image applies two patches to the Panel, from `infra/patches`. They are not part of the theme:

- `panel-login-throttle.patch` counts failed sign-ins per account instead of per address only.
- `panel-reject-unknown-settings.patch` makes the settings API refuse unknown keys.

## Writing tests

- Test what a user or an API client can observe. A bug fix starts with a test that fails.
- Specs sit next to the code. PHP tests are in `tests/php`, browser tests in `e2e`.
- Browser tests use `fakeServers` for server data, so they pass on a panel without servers.
- Never weaken or skip a test to make it pass.

## Screenshots

`e2e/visual.spec.ts` allows 60 different pixels. After an intended visual change, look at the difference in
`reports/e2e-html`, and only then run `bash infra/scripts/qa.sh visual:update`. Always generate them in the container:
fonts render differently elsewhere.

## Common problems

| Symptom | Cause |
| --- | --- |
| `429` in a suite | The Panel's rate limits. Run `php artisan cache:clear` in the `php` container |
| Uploads work but the pictures answer 404 | The web server handles `.png` before `/extension-files/`. See the README |
| Admin pages log 404 for `files/*.woff2` | `dist` is old. Build again |
| The build cannot find `@pterodactyl/sdk` | `.panel` is missing. See Setup in `AGENTS.md` |
