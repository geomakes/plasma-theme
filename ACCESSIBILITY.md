# Accessibility Statement

Plasma Theme aims to make Pterodactyl Panel easier to use for everyone, including people who rely on keyboards,
screen readers, zoom, high-contrast settings, or reduced motion.

_Last reviewed: December 2026._

## Commitment and standard

The project targets **WCAG 2.2 Level AA** for the interface it owns. Accessibility is treated as part of correctness:
keyboard operation, accessible names, focus visibility, semantic structure, contrast, responsive layout, and motion
preferences are reviewed together with visual and functional changes.

This statement describes our current practices and known gaps. It is not a claim of complete WCAG conformance or a
third-party accessibility certification.

## What Plasma provides

- Semantic headings, landmarks, buttons, forms, labels, status messages, and accessible names for controls.
- Keyboard-operable menus, dialogs, tabs, disclosure controls, Theme Editor controls, and file-management actions.
- Visible focus indicators and predictable focus handling in dialogs and menus.
- Dark and light color schemes built from shared contrast-checked tokens, including AA text contrast.
- Layouts designed for desktop and narrow screens down to 390 CSS pixels.
- Motion that respects `prefers-reduced-motion: reduce`.
- Text and interface copy in English and Spanish, with consistent validation and error messages.
- No reliance on color alone to communicate status in theme-owned controls.

These practices apply to theme-owned screens and components. Where Plasma restyles Panel primitives, it works within
the Panel theme API and preserves their labels, roles, and behavior.

## Supported environments

- Pterodactyl Panel v2.0.x with PHP 8.4 or 8.5.
- Current stable desktop versions of Chromium, Firefox, and WebKit/Safari for theme-owned pages.
- Chromium is the primary automated browser for full flows, visual regression, and accessibility scans. Firefox and
  WebKit cover a targeted subset of theme, admin, authentication, editor-preview, and accessibility tests.
- Responsive layouts at desktop widths and down to 390 CSS pixels.

Other modern browsers may work, but the versions above are the supported target.

## How accessibility is checked

- The `Runtime QA` workflow runs Playwright with `@axe-core/playwright` on primary screens using WCAG 2.0/2.1 A and
  AA, WCAG 2.2 AA, and best-practice rules. Screens include login, dashboard, admin pages, server pages, account
  settings, and the Theme Editor in both color schemes where applicable.
- End-to-end tests exercise keyboard interactions, focus management, dialogs, folders, forms, and responsive behavior.
- Unit tests cover focus utilities, accessible labels, live regions, keyboard paths, and reduced-motion handling.
- Accessibility checks run on every branch push and pull request. A failure blocks the pull request through the
  repository quality gate.

Automated checks cannot detect every barrier. Manual testing with real assistive technology remains important, and a
formal screen-reader audit is not yet part of the release gate.

## Known limitations

- **Pterodactyl Panel and third-party components.** Screens and elements outside Plasma's layouts or components are
  controlled by the Panel or a third party. This includes Panel-core error pages such as the default `RootNotFound`
  screen, embedded captcha providers, external OAuth pages, and the servers behind those services.
- **Complex editor and terminal interactions.** Monaco Editor and the web console terminal are large third-party
  components. Automated axe scans do not cover every keyboard interaction or screen-reader workflow within them.
- **Custom administrator content.** Administrators can choose custom palettes, fonts, backgrounds, and uploaded
  artwork. Those choices can reduce contrast or introduce motion. The default tokens target AA contrast, but the
  project cannot guarantee the accessibility of arbitrary administrator-supplied content.
- **Theme Editor language.** The Theme Editor is currently English-only; the product interface is available in English
  and Spanish.
- **Assistive technology testing.** Reports from screen-reader and switch-control users are especially valuable while
  manual coverage in these configurations is being expanded.

## Reporting an accessibility barrier

If something is difficult or impossible to use with your assistive technology, please report it. Use the
[accessibility issue form](https://github.com/geomakes/plasma-theme/issues/new?template=accessibility_report.yml).
Search existing issues first and include:

- The page, Theme Editor section, or workflow affected.
- What you were trying to do and the barrier you encountered.
- Browser, operating system, and assistive technology or input method, including versions when known.
- Relevant settings such as dark or light scheme, zoom level, reduced motion, or a custom palette.
- Steps to reproduce, expected behavior, and any workaround you found.

Do not include passwords, API keys, private server addresses, or personal data in screenshots or logs. If a report
also reveals a security vulnerability, use [private vulnerability reporting](.github/SECURITY.md) instead.

We review accessibility reports on a best-effort basis and track remediation through the issue tracker. Mention the
impact on your ability to complete a task so reports can be prioritized appropriately.

## Contributing accessibility improvements

Accessibility fixes and tests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and
[docs/testing.md](docs/testing.md) before opening a pull request. Check dark and light schemes, keyboard operation,
focus visibility, reduced motion, and narrow layouts. For visual snapshot changes, inspect the rendered difference
inside the Playwright container before updating the baseline.
