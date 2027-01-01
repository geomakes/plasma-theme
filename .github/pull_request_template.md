## Summary

<!-- What problem does this change solve, what changed, and why was this approach chosen? -->

## Related issues

<!-- Use "Closes #123" when the pull request resolves an issue. Write "None" when there is no related issue. -->

## Type of change

<!-- Mark the applicable option. Keep the pull request title in Conventional Commits format. -->

- [ ] Bug fix (`fix`)
- [ ] New feature (`feat`)
- [ ] Documentation or community files (`docs`)
- [ ] Refactor, performance, or maintenance (`refactor`, `perf`, `chore`)
- [ ] Build, CI, or dependency update (`build`, `ci`)
- [ ] Breaking change

## What changed

<!-- Describe the important implementation details and any behavior visible to users or integrators. -->

## Validation

<!-- List the commands actually run and their results. Mark applicable checks; use N/A for unrelated checks. -->

- [ ] `npm run typecheck && npm run typecheck:e2e`
- [ ] `npm run lint && npm run format:check`
- [ ] `npm run test:ci`
- [ ] `npm run build && npm run test:integration`
- [ ] Docker PHP checks when backend code changed: `bash infra/scripts/qa.sh php`
- [ ] Browser/runtime checks when UI behavior changed: `bash infra/scripts/qa.sh e2e`
- [ ] Not applicable; documentation or metadata only

### Test evidence

<!-- New or updated tests, manual checks, or why a test is not applicable. Do not invent results. -->

## Visual changes

<!-- For UI changes include before/after screenshots or recordings. Note dark, light, custom palette, 390 px, keyboard, and reduced-motion checks. -->

## Breaking changes, migration, or rollback

<!-- Describe API, theme contract, settings, data, or installation changes and how to recover. Write "None" if not applicable. -->

## Checklist

- [ ] I read [CONTRIBUTING.md](https://github.com/geomakes/plasma-theme/blob/main/CONTRIBUTING.md) and follow the [Code of Conduct](https://github.com/geomakes/plasma-theme/blob/main/CODE_OF_CONDUCT.md).
- [ ] The pull request title and commits use Conventional Commits in English.
- [ ] Tests cover the change, or the reason no test applies is documented above.
- [ ] Visual snapshots were changed only for intended visual differences and were inspected first.
- [ ] Documentation, changelog-worthy notes, or issue templates are updated when behavior or workflow changed.
- [ ] No credentials, personal data, private URLs, build output, or generated artifacts are committed.
- [ ] Any breaking change or security consideration is described above.

## Additional context

<!-- Links, trade-offs, follow-up work, or open questions for reviewers. -->
