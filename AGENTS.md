# Working on Plasma

Plasma is a theme extension for **Pterodactyl Panel v2.0.x**: React + TypeScript in `src/`, PHP 8.4 in `app/`. It is a
theme (`extension.json` type `theme`), not a standalone application.

This file is the starting point for every change. Read the matching guide before editing:

| Task | Guide |
| --- | --- |
| Add or move code, a setting, a route, an upload or a string | [docs/architecture.md](docs/architecture.md) |
| Change anything a user sees | [docs/design.md](docs/design.md) |
| Write or run tests, use the Docker stack or check CI limits | [docs/testing.md](docs/testing.md) |

`node_modules/@pterodactyl/sdk/THEMES.md` is the Panel's theme contract: it defines what a theme may override. When a
pattern is unclear, follow an existing screen and `src/theme.css` before inventing a new one.

## Setup

Node 22.12 or newer is required for the host tooling. `@pterodactyl/sdk` is not published on npm: the script builds it
from the Panel commit the Docker image uses.

```sh
bash scripts/fetch-panel.sh
npm ci
```

Run the real Panel in Docker when Docker is available; it is the closest thing to production:

```sh
bash infra/scripts/qa.sh up
```

See [docs/testing.md](docs/testing.md) for every command, the credentials and the CI setup.

## Repository map

| Path | Holds |
| --- | --- |
| `extension.json` | Manifest: identity, Panel/SDK/PHP constraints, routes, screens, settings, tokens and attributes |
| `src/` | React/TypeScript front end, grouped by panel area |
| `app/` | PHP back end, grouped by domain (`Billing`, `OAuth`, `Trash`, `LoginGallery`, …) |
| `routes/` | `admin.php`, `client.php`, `server.php`, `root.php`; mounted by `PlasmaProvider` |
| `database/migrations/` | `plasma_*` tables and the seed/reset migrations |
| `resources/lang/{en,es}/` | UI copy. Area files are merged into `messages.php` |
| `openapi.yaml`, `src/api/generated/` | API description and generated TypeScript client |
| `tests/php/` | Pest unit and feature tests for the PHP back end |
| `integration/` | Contract tests for the manifest and built package |
| `e2e/` | Playwright E2E, accessibility, visual regression and browser-security tests |
| `api/bruno/` | Bruno API collection used by the QA stack |
| `security/`, `perf/` | HTTP/aggressive probes, load smoke and reports |
| `infra/` | Docker QA stack, Panel image, patches, scanners and helper scripts |
| `scripts/` | SDK fetch, API codegen, language merge, QA report and seed helpers |
| `docs/` | Architecture, design and testing guides; README screenshots in `docs/screenshots/` |
| `dist/` | Generated front-end build; ignored and never committed |
| `.github/workflows/` | `ci.yml` (branch and PR gates), `runtime.yml` (branch and PR runtime), `weekly.yml` (scheduled heavy checks) and `release.yml` (tagged releases) |

## Find it fast

| To change | Start at |
| --- | --- |
| A page or view | `src/<area>/<Page>.tsx`, usually exported from `src/<area>/index.ts` and registered in `src/theme.tsx` |
| Shared UI | `src/ui/`; layouts in `src/shell/`; Theme Editor controls in `src/editor/v2/kit.tsx` |
| A style or token | `src/styles/tokens.css`, `src/theme.css`, `<area>/<area>.css` |
| A Theme Editor field | `extension.json` -> `src/core/themeSettings.ts`, `src/core/themeOverlay.ts` -> `src/editor/editorModel.ts` -> `src/editor/v2/sections/` -> `src/editor/v2/preview/previewTargets.ts` |
| A provider setting | `app/Settings/Setting.php`, `app/Settings/SettingDefinitions.php`, `src/core/config.ts` |
| An API route | `routes/{admin,client,server,root}.php`, a controller in `app/Http/Controllers/`, logic in `app/<Domain>/` |
| An upload | `app/Images/UploadedImages.php`, then follow `app/EggImages/EggImages.php` or `app/LoginGallery/LoginGallery.php` |
| Text | `resources/lang/en/<area>.php` and `resources/lang/es/<area>.php`, then `php scripts/merge-lang-group.php <area>` |
| A test | `*.spec.ts(x)` beside the code, `tests/php/{Unit,Feature}` for PHP, `e2e/` for browser flows |
| The real Panel | `infra/scripts/qa.sh`; see [docs/testing.md](docs/testing.md) |
| The CI contract | `.github/workflows/{ci,runtime,weekly,release}.yml` and [docs/testing.md](docs/testing.md) |

## Architecture rules

### Front end

- `src/theme.tsx` is the entry. It passes the skins, views and a `setup` function to `defineTheme`. Pages are lazy;
  only layouts load with the first frame. Keep heavy imports (zod, Monaco, the Theme Editor) out of the entry.
- Most page areas export their views from `src/<area>/index.ts` using `lazyView` and a default export. Extension screens
  are declared in `extension.json` (`ui.screens`) and registered with `screens.register` in `src/theme.tsx`.
- `src/core/themeSettings.ts` validates theme settings with zod; `src/core/themeOverlay.ts` writes preview values to
  CSS variables and `<html>` attributes; `src/core/configStore.ts` holds provider config; `src/core/liveSettings.ts`
  keeps an open page in sync after a save.
- `src/editor/v2/ThemeEditorV2.tsx` declares the editor sections (`EDITOR_SECTIONS`). Shared fields live in
  `src/editor/v2/kit.tsx`; section components in `src/editor/v2/sections/`; labels, defaults and search in
  `src/editor/editorModel.ts`. A control needs a `fieldKey` so settings search can focus it and a page target in
  `src/editor/v2/preview/previewTargets.ts` when it changes a preview. `src/editor/registerEditor.ts` mounts the
  `theme-editor` screen in its own chunk.
- Skins (`src/skins.ts`) restyle the Panel's own controls. Prefer a skin to replacing an engine primitive.

### Back end

- `app/PlasmaProvider.php` registers routes, settings, translations, head tags, commands, schedules and the captcha
  gate. Controllers live in `app/Http/Controllers/<area>`; validation and orchestration stay thin, the work lives in
  the domain folders of `app/`.
- Routes are divided by caller: root admins (`routes/admin.php`), signed-in users (`routes/client.php`), server users
  (`routes/server.php`) and public endpoints (`routes/root.php`). Tables use the `plasma_` prefix.
- Every outbound request to an address an administrator typed goes through `app/Egress`; do not bypass it.
- Uploads are validated and stored by `app/Images/UploadedImages` in the private extension store. Do not write
  uploads under `public/`. Use `UploadedImages::url()` for `/extension-files/...`.
- `openapi.yaml` is the API source. After changing it, regenerate `src/api/generated/` and run
  `node scripts/externalize-api.mjs` so the client uses the Panel's shared runtime.

### Settings

**Theme setting** (appearance, public, readable by guests): keep all of these in sync:

1. `extension.json` under `theme.settings`
2. `src/theme-types.ts` (generated)
3. `src/core/themeSettings.ts` and `DOCUMENT_TARGETS` in `src/core/themeOverlay.ts`
4. `src/editor/editorModel.ts` (label, help, default, search entry)
5. The editor control, with `fieldKey`
6. `src/editor/v2/preview/previewTargets.ts`

**Provider setting** (behaviour, may be secret):

1. `app/Settings/Setting.php` and `app/Settings/SettingDefinitions.php`
2. `src/core/config.ts` when the front end reads it
3. The editor/search/preview steps above

Unit tests compare these lists and fail when one is missing. Secret settings are write-only: the API reports whether
one is stored, never its value.

### Text and locale

- All client strings live in `resources/lang/{en,es}/<area>.php`, use `useT('<area>')` and `:name` placeholders.
- Edit the area file, then run `php scripts/merge-lang-group.php <area>` to update `messages.php`.
- The Theme Editor is English only, like its labels in `src/editor/editorModel.ts`.
- Write this repository in English: code, comments, docs, commit messages and tests. The only Spanish is the product's
  Spanish UI copy (`resources/lang/es/**` and the `Español` language label) and tests that assert it. Do not add Spanish
  comments or docs.

## Design rules

Read [docs/design.md](docs/design.md) before changing a screen. The short version:

- Use the tokens in `src/styles/tokens.css`; never raw hex colours or pixel type sizes in components.
- Every colour has a light and a dark class. Check both schemes, a custom palette, radius and font.
- CSS is imported only from `src/theme.css`; never import CSS from TypeScript. Custom classes, properties and data
  attributes use the `plasma` prefix; Tailwind utilities stay unprefixed.
- Join classes with `cn` from `src/ui/cn.ts`. The SDK's `cn` does not know the Stitch type scale and drops sizes.
- Reuse `src/ui` (dialogs, states, skeleton, copy) and `src/editor/v2/kit.tsx` (Theme Editor). Copy the closest existing
  screen before creating a new visual pattern.
- Every screen needs loading, empty and error states with recovery, keyboard access, a visible focus ring, labelled
  controls, 4.5:1 text contrast and a layout that works at 390 px. Wording should say what happened and what to do next.
- Use real content. Empty screens use `EmptyState`/`PanelEmpty`; do not invent catalogue items, prices or metrics.
- Icons use `Icon` from `src/icons.tsx` for Material Symbols names; add the name to `SYMBOL_ICONS` if missing. Static
  icon imports from `lucide-react` are also used.

## Coding rules

**TypeScript**

- Strict TypeScript: no `any`, `@ts-ignore` or unchecked casts. Parse network data with a zod schema.
- `react`, `react-dom`, `@tanstack/react-query` and `@pterodactyl/sdk` come from the Panel at runtime and are never
  bundled. Import `toast` from `@pterodactyl/sdk`, not from `sonner`.
- `src/theme-types.ts` and `src/api/generated/` are generated. Change the source and regenerate; never edit them by
  hand.
- Prefer small, focused modules; reuse existing components and helpers; do not add a second implementation of the same
  job.

**PHP**

- PHP 8.4, `declare(strict_types=1)`, `final` classes, PHPStan at the Panel's level.
- Controllers validate and delegate; business rules live in `app/<Domain>/`.
- A published migration is never edited. Add a new migration.
- Do not swallow errors: keep the cause and context, and model expected outcomes as values.

**General**

- Match the local style: 4 spaces, single quotes, 120 columns. `oxfmt` owns formatting; `oxlint` is a gate.
- Do not add a dependency, or change a pinned version, without agreement. Versions follow the Panel's lockfile.
- `dist/` and `*.pteroext` are generated and ignored. Never commit them.
- Comments explain why a decision exists. Do not write what the code already says, past rounds, ticket numbers or
  internal history. Delete commented-out code.
- Update the matching document when behaviour, commands, paths, settings or requirements change. Keep `README.md`, this
  file and `docs/` coherent.

## Testing and CI

Run the narrowest meaningful check first, then the broader gates:

```sh
npx vitest run src/<area>          # one unit area while working
npm run typecheck && npm run typecheck:e2e
npm run lint && npm run format:check
npm run test:ci                    # unit + 90 % coverage gates
npm run build && npm run test:integration
```

If PHP changed, run Pest, PHPStan and Pint in Docker: `bash infra/scripts/qa.sh php`. If a user-visible path changed,
run the browser suite: `bash infra/scripts/qa.sh e2e`. Never weaken, skip or delete a failing test. Update visual
snapshots only for intentional visual changes, from inside the Playwright container (`qa.sh visual:update`).

The GitHub workflows run on hosted `ubuntu-latest` runners. They have no Panel, PHP 8.4 or local credentials: Docker
jobs build the pinned Panel from `infra/docker/panel/Dockerfile`, and host jobs get the SDK with
`scripts/fetch-panel.sh`. The standard runner has 14 GB of SSD and, depending on repository visibility, 4 CPU/16 GB or
2 CPU/8 GB. Both Docker suites prune the build cache and unused images before their heavy steps so the browser and
scanner images fit. Keep new images and artefacts within those limits.

Checks are split by when they run:

| Trigger | Workflow | Jobs |
| --- | --- | --- |
| Push to any branch or pull request | `ci.yml` and `runtime.yml` | Static checks, unit tests, PHP backend (Pest, PHPStan, Pint, coverage), and the full browser/API/accessibility/performance-smoke runtime suite |
| Weekly schedule (Monday 04:00 UTC, Sunday 22:00 Costa Rica) | `weekly.yml` | Mutation testing and the scheduled nuclei, Trivy and ZAP scans |

The three QA workflows can also be started manually with `workflow_dispatch`; `release.yml` runs only on tags.
Mutation testing takes roughly two hours, so it never runs on a push or pull request and its job has a three-hour
guard. The PHP QA helper migrates the Panel database and installs the extension before it copies the test sources; do
not suppress installer errors with `|| true`.

GitHub Code Quality analyses JavaScript/TypeScript and Python with CodeQL, and receives Cobertura line coverage
from the `vitest` and `pest` jobs. CodeQL has no rule-based quality analysis for PHP, so Pest, PHPStan and Pint remain
the backend gate. Do not enable AI findings without agreement because they consume AI credits.

`release.yml` is triggered only by tags matching `v*.*.*`; it checks the version in `extension.json` and `package.json`,
builds the `.pteroext`, archives the source with `git archive`, and publishes both with checksums. The release workflow
does not run QA: tag a commit whose CI and Runtime QA runs are green. The first real GitHub run is not a substitute for
the local Docker checks; inspect its logs if a job fails.

## Current boundaries

- **Plasma Addons** has no catalogue or licence backend in this repository. Keep the screen an empty state until the
  addon API exists. Do not hardcode addons, prices, purchase buttons that lead nowhere, or a client-side licence check;
  those belong to the addon API and licence service.
- The theme ships no artwork. Sign-in and egg pictures are uploaded by each panel.
- Stay within the Panel theme API (`THEMES.md`): do not replace engine primitives, drop slots or bypass engine forms.
- The theme requires PHP 8.4–8.5 and Panel v2.0.x; do not silently raise or lower those requirements.

## Release

1. Set the same version in `extension.json` and `package.json`, then run `npm install --package-lock-only`.
2. Make sure `CI` and `Runtime QA` are green on the commit you will tag; run `Weekly QA` manually if the mutation suite
   or security scanners changed.
3. Push the tag `v<version>`. `.github/workflows/release.yml` builds the `.pteroext` and the source ZIP and publishes
   them with their checksums.
