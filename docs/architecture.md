# Architecture

See [AGENTS.md](../AGENTS.md) for commands, setup and the shared rules. This guide maps the code and where a change
belongs.

## Front end (`src/`)

`src/theme.tsx` is the entry. It passes the skins, the views and a `setup` function to `defineTheme`. Pages are lazy;
only the layouts load with the first frame, so keep heavy imports (zod, Monaco, the editor) out of the entry.

| Folder | Holds |
| --- | --- |
| `core/` | Settings, provider configuration, API helpers, fonts, privacy, the live preview overlay |
| `ui/` | Shared pieces: dialogs, empty and error states, skeletons, copy button, `cn` |
| `shell/` | Application, area and server layouts, navigation, footer |
| `editor/` | The Theme Editor (`/panel/plasma`). Shared controls are in `editor/v2/kit.tsx` |
| `styles/` | Tokens, base rules, fonts, motion and panel chrome |
| `auth/`, `account/`, `activity/`, `admin/`, `backups/`, `billing/`, `console/`, `dashboard/`, `databases/`, `files/`, `network/`, `overview/`, `power/`, `schedules/`, `search/`, `settings/`, `startup/`, `users/` | Panel areas. Most page areas export their views from `index.ts`; specs sit beside the code |
| `api/generated/` | Generated API client, built from `openapi.yaml`; do not edit by hand |

- **Styles** are imported only from `src/theme.css`. Importing CSS from TypeScript breaks the build.
- **Requests** go through the generated client in `src/api/generated` or the helpers in `src/core/api`. Show failures
  with `describeApiError`.
- **Skins** (`src/skins.ts`) restyle the Panel's own controls. Prefer a skin to replacing a Panel component.

### Theme Editor

The sections are declared in `src/editor/v2/ThemeEditorV2.tsx` (`EDITOR_SECTIONS`). Their components live in
`src/editor/v2/sections/`; shared fields live in `src/editor/v2/kit.tsx`; labels, defaults and the search index live in
`src/editor/editorModel.ts`. A setting control needs a `fieldKey` so settings search can focus it, and a page target in
`src/editor/v2/preview/previewTargets.ts` when the change is visible in a preview. `src/editor/registerEditor.ts`
mounts the `theme-editor` screen in its own chunk. Editor copy is English only.

## Back end (`app/`)

`PlasmaProvider` registers routes, settings, translations, head tags and the hourly trash purge. The code is grouped by
subject (`Billing`, `OAuth`, `Trash`, `LoginGallery`, …). Controllers live in `Http/Controllers/<area>`.

| Routes file | Mounted at | Who |
| --- | --- | --- |
| `routes/admin.php` | `/api/admin/extensions/plasma-theme` | Root administrators |
| `routes/client.php` | the extension's client API | Signed-in users |
| `routes/server.php` | the extension's API of one server | Users with access to that server |
| `routes/root.php` | `/plasma` | Public: gallery, OAuth, registration |

Tables start with `plasma_`. Uploaded pictures are private files that the Panel serves from `/extension-files/`.

`openapi.yaml` describes the API and `src/api/generated` is generated from it. After regenerating the client, run
`node scripts/externalize-api.mjs` so it uses the Panel's shared runtime.

### Adding a route

1. Choose the routes file by caller: admin, client, server or root. The route prefix and authentication come from the
   Panel.
2. Add a controller under `app/Http/Controllers/<Area>/`. Keep it thin: validate input, call the domain class in
   `app/<Domain>/`, return a `JsonResponse`.
3. Keep policies, URLs and external calls in the domain folders. Outbound calls go through `app/Egress`.
4. Add a feature test under `tests/php/Feature/`. Add an API or browser test when the route changes a client flow.

### Uploads

Do not write uploaded files under `public/`. `app/Images/UploadedImages` validates and stores an image in the Panel's
private extension file store and returns the stored name. `app/EggImages/EggImages.php` and
`app/LoginGallery/LoginGallery.php` show the ownership and deletion rules. Use `UploadedImages::url()` for the public
`/extension-files/...` URL. Only the Panel's IMAGES set is accepted (PNG, JPEG, GIF, WebP, AVIF; never SVG), with
dimension checks where the format needs them.

## Adding a setting

There are two kinds.

**Theme setting** (appearance; public, readable by guests). All of these have to agree:

1. `extension.json`, under `theme.settings`
2. `src/theme-types.ts`, generated with `php artisan p:extension:types <path>` in the Panel
3. `src/core/themeSettings.ts` (schema and default) and `DOCUMENT_TARGETS` in `src/core/themeOverlay.ts`
4. `src/editor/editorModel.ts`: label, help, default and search entry
5. The control in its editor section, wrapped with `fieldKey` so the settings search can find it
6. `src/editor/v2/preview/previewTargets.ts`: the page that shows the change

**Provider setting** (behaviour; may be secret):

1. A case in `app/Settings/Setting.php` and its definition in `app/Settings/SettingDefinitions.php`
2. `src/core/config.ts` when the front end reads it
3. Steps 4 to 6 above

Unit tests compare these lists and fail when one is missing.

## Adding text

All strings are in `resources/lang/{en,es}/messages.php`, grouped by area, with `:name` placeholders. Read them with
`useT('<area>')`. Some areas also have their own file (`files.php`, `backups.php`, …): edit that one and run
`php scripts/merge-lang-group.php <area>`. The Theme Editor is in English only.
