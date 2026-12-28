/**
 * Mutation testing with StrykerJS + the Vitest runner.
 *
 * Only modules with strict unit tests are mutated: a mutant that survives means the tests around
 * that module are too weak (they pass with the bug in place). The `break` threshold fails the
 * pipeline below the score agreed for the QA suite.
 *
 * @type {import('@stryker-mutator/api/core').PartialStrykerOptions}
 */
export default {
    packageManager: 'npm',
    plugins: ['@stryker-mutator/vitest-runner'],
    testRunner: 'vitest',
    vitest: {
        configFile: 'vitest.config.mjs',
        // Only the test files related to the mutated module run per mutant (much faster and
        // avoids coupling: a mutant must be killed by the tests of its own module).
        related: true,
    },
    mutate: [
        'src/core/locale.ts',
        'src/core/sftpHosts.ts',
        'src/core/paths.ts',
        'src/overview/links.ts',
        'src/editor/v2/sections/announcements/announcementModel.ts',
        'src/billing/billingProgress.ts',
        'src/auth/registerRules.ts',
        'src/api/formDataSerializer.ts',
        'src/ui/clipboard.ts',
        'src/ui/cn.ts',
        'src/core/brandLogo.ts',
        'src/core/configStore.ts',
        'src/core/liveSettings.ts',
        'src/core/themeOverlay.ts',
        'src/overview/liveGraphs.ts',
        'src/shell/managedNavigation.ts',
        'src/backups/useLiveBackups.ts',
    ],
    reporters: ['progress', 'clear-text', 'html', 'json'],
    htmlReporter: { fileName: 'reports/mutation/index.html' },
    jsonReporter: { fileName: 'reports/mutation/mutation.json' },
    thresholds: { high: 95, low: 85, break: 80 },
    timeoutMS: 30000,
    // The first run goes through the whole suite in one process, which takes longer than the default 5.
    dryRunTimeoutMinutes: 20,
    concurrency: 4,
    tempDirName: '.stryker-tmp',
    cleanTempDir: true,
};
