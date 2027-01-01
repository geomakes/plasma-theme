# Contributing to Plasma

Thank you for helping improve Plasma Theme for Pterodactyl Panel. Contributions of code, documentation, translations,
accessibility fixes, and well-scoped bug reports are welcome.

By participating in this project, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Security
vulnerabilities must be reported privately as described in the [Security Policy](.github/SECURITY.md), not through
public issues or pull requests.

## Ways to contribute

- **Report a reproducible bug** with the bug report issue form. Include the Plasma, Panel, PHP, and browser versions
  that are relevant to the problem.
- **Request a feature** with the feature request form. Explain the problem first, then the behavior you would like to
  see. For substantial features or architectural changes, open an issue before writing code.
- **Report an accessibility barrier** with the accessibility issue form. Read the [Accessibility Statement](ACCESSIBILITY.md)
  first and include the assistive technology and browser you used.
- **Improve documentation or translations.** The repository is written in English; product translations live in
  `resources/lang/en/` and `resources/lang/es/`.
- **Submit a focused pull request** that fixes an existing issue or implements an agreed improvement.

Use [GitHub Discussions](https://github.com/geomakes/plasma-theme/discussions) for questions, setup help, and open-ended
ideas that are not yet a concrete bug or feature request. Search existing issues and discussions before opening a new
one.

## Before you start

Read the project guides before making non-trivial changes:

- [AGENTS.md](AGENTS.md): setup, architecture, coding rules, commands, and release process.
- [docs/architecture.md](docs/architecture.md): where backend, frontend, settings, routes, uploads, and text belong.
- [docs/design.md](docs/design.md): tokens, typography, components, and visual conventions.
- [docs/testing.md](docs/testing.md): local checks, Docker QA, screenshots, and CI behavior.

### Requirements

- Node.js **22.12 or newer** and npm.
- Git.
- Docker with Docker Compose for the PHP backend suite and browser runtime tests. The QA helper runs PHP, the pinned
  Panel, MariaDB, nginx, and Playwright inside containers, so a global PHP installation is not required.

### Set up a development checkout

```sh
git clone https://github.com/geomakes/plasma-theme.git
cd plasma-theme
bash scripts/fetch-panel.sh
npm ci
```

`scripts/fetch-panel.sh` generates the private `@pterodactyl/sdk` from the same pinned Panel commit used by the Docker
image. To run the real Panel locally, use `bash infra/scripts/qa.sh up`; see [docs/testing.md](docs/testing.md) for
individual commands, credentials, and cleanup.

## Branches and commits

Create a topic branch from the current `main` branch. External contributors should work from a fork. Use a short
lowercase kebab-case name with a Conventional Commit type prefix, for example:

```text
feat/theme-editor-search
fix/oauth-callback-state
docs/community-guides
```

Do not commit directly to `main`. The `Quality gate for main` ruleset requires a pull request, an up-to-date branch,
and successful status checks.

### Conventional Commits

Plasma uses [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). Commit messages and pull
request titles are written in English. Use:

```text
<type>(<optional scope>): <description>
```

The description is concise, imperative, lowercase where natural, and has no trailing period. Prefer a 72-character
limit for the first line. Keep one logical change per commit.

| Type | Use for |
| --- | --- |
| `feat` | A new capability visible to users or integrators |
| `fix` | A bug fix |
| `docs` | Documentation, community files, and issue or pull request templates |
| `style` | Formatting or visual-only changes that do not alter behavior |
| `refactor` | Code changes that neither fix a bug nor add a feature |
| `perf` | Performance improvements |
| `test` | Adding or correcting tests only |
| `build` | Build system, packaging, or dependency changes |
| `ci` | GitHub Actions workflows and CI/CD configuration |
| `chore` | Repository maintenance that does not fit another type |
| `revert` | Reverting a previous commit |

Optional scopes describe the affected area, such as `theme`, `editor`, `dashboard`, `auth`, `security`, `api`, `e2e`,
`ci`, or `deps`. Use the smallest useful scope; omit it when the change spans several areas.

Examples:

```text
feat(editor): add live preview focus target
fix(auth): reject expired password-reset tokens
docs: add community contribution guidelines
test(e2e): update themed 404 visual snapshot
ci: upload TypeScript and PHP coverage to Code Quality
```

Mark a breaking change with `!` after the type or scope and explain it in a `BREAKING CHANGE:` footer:

```text
feat(api)!: change folder response shape

BREAKING CHANGE: folder responses now return objects keyed by id.
```

Reference issues in a footer when useful, for example `Closes #123` or `Refs #456`. Do not use vague messages such as
`update`, `fixes`, or `wip` for commits that are ready for review.

## Making changes

### Code and design

- Follow [AGENTS.md](AGENTS.md) and [docs/design.md](docs/design.md). Use existing components, tokens, and patterns
  before introducing new ones.
- TypeScript is strict; do not add `any`, `@ts-ignore`, or unchecked casts. Validate external data with zod.
- PHP code targets PHP 8.4 with `declare(strict_types=1)`, final classes, thin controllers, and domain logic in
  `app/<Domain>/`.
- Every screen needs clear loading, empty, error, and recovery states, keyboard access, visible focus, labelled
  controls, and layouts that work at 390 px.
- Preserve both dark and light schemes and consider custom palettes and fonts.
- Do not edit generated files by hand. In particular, `src/theme-types.ts`, `src/api/generated/`, merged
  `resources/lang/*/messages.php`, `dist/`, coverage reports, and `*.pteroext` packages are generated.
- Edit translation source files in `resources/lang/en/<area>.php` and `resources/lang/es/<area>.php`, then run
  `php scripts/merge-lang-group.php <area>`.
- Do not add a dependency or change a pinned version without agreement with the maintainers.
- Write comments and documentation in English. Keep comments focused on why a decision exists.

### Tests and visual changes

Add or update tests for every behavior change. Bug fixes should include a regression test whenever practical.
Never weaken, skip, or delete a failing test merely to make a pull request pass.

Run the narrowest useful check while developing, then the relevant gates:

```sh
npx vitest run src/<area>                 # focused unit tests
npm run typecheck && npm run typecheck:e2e
npm run lint && npm run format:check
npm run test:ci                          # unit tests and coverage thresholds
npm run build && npm run test:integration
bash infra/scripts/qa.sh php             # Pest, PHPStan, Pint, and coverage
bash infra/scripts/qa.sh e2e             # Playwright against the Docker stack
```

`npm run format` applies `oxfmt` to `src`, `e2e`, and `integration`. If PHP or user-visible behavior changed, run the
Docker checks described in [docs/testing.md](docs/testing.md).

Visual snapshots are intentional expectations. Update them only for an intended visual change, inspect the diff
first, and generate snapshots inside the Playwright container with `bash infra/scripts/qa.sh visual:update`. Explain
the visual change in the pull request.

### Documentation and translations

- Update code comments, guides, issue templates, and examples together with the behavior they describe.
- Keep English and Spanish product copy consistent. The Theme Editor is English-only at this time.
- Do not include real credentials, customer data, production URLs, or unredacted screenshots in documentation or
  test fixtures.

## Pull requests

Open a draft pull request early when you want feedback on an approach. Mark it ready for review when it is complete
and locally validated. Use the pull request template and keep the scope focused.

A good pull request:

- Has a Conventional Commits title and states the problem and why this approach was chosen.
- Links related issues and calls out breaking changes, migrations, or follow-up work.
- Includes tests or a clear explanation of why no test applies.
- Lists the checks actually run and their results; do not claim a check passed unless it did.
- Includes before/after screenshots or recordings for user-visible changes and confirms both color schemes were
  reviewed.
- Updates documentation when behavior, commands, paths, settings, or requirements change.
- Contains no secrets, personal data, generated build artifacts, or unrelated formatting changes.

The `Quality gate for main` ruleset requires these checks on every pull request:

- Static analysis and contract checks.
- Unit tests, coverage thresholds, and the PHP backend suite.
- Runtime QA: Playwright end-to-end, accessibility, visual, API, HTTP security, and performance-smoke checks.
- GitHub Code Quality findings at warning severity or higher must be resolved or dismissed with justification.
- Line coverage and coverage changes must meet the repository's quality thresholds.

Additionally, Code Quality uploads Cobertura coverage from Vitest and Pest. Maintainers review the complete diff and
may request changes before merging. Keep your branch current with `main`; required checks run again after updates.
Address review feedback with additional commits or an agreed rebase. Do not force-push a branch someone else is
actively reviewing without coordinating with them.

Maintainers may squash or rebase commits when merging to keep the history linear and Conventional Commit compliant.

## Releases and security

Only maintainers prepare releases. Contributors should not bump the version in `extension.json` or `package.json`,
create release tags, or publish packages unless asked. Release tags and GitHub Releases are handled by the release
workflow described in [AGENTS.md](AGENTS.md).

Do not open a public issue for a suspected security vulnerability. Use GitHub's private vulnerability reporting as
described in [SECURITY.md](.github/SECURITY.md).

## License

Plasma is licensed under the [Apache License 2.0](LICENSE). By submitting a contribution, you agree that it may be
distributed under the same license. No separate contributor license agreement is required.
