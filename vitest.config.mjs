import { defaultExclude, defineConfig } from 'vitest/config';
import { pterodactylTestAliases, pterodactylTestSetup, pterodactylTestDirectory } from '@pterodactyl/sdk/vitest';

export default defineConfig({
    server: { fs: { allow: [process.cwd(), pterodactylTestDirectory] } },
    resolve: { alias: pterodactylTestAliases() },
    // .panel links the Panel checkout (for the SDK); its own specs are not this package's tests.
    // The timeouts leave room for the shared dev host: a cold lazy-chunk import can take several
    // seconds when the suite runs in parallel (the defaults of 5s/10s flaked without a real failure).
    test: {
        environment: 'jsdom',
        setupFiles: [pterodactylTestSetup],
        exclude: [...defaultExclude, '.panel/**', '.stryker-tmp/**', 'e2e/**', 'integration/**'],
        testTimeout: 20000,
        hookTimeout: 40000,
        coverage: {
            provider: 'v8',
            reporter: ['text-summary', 'text', 'lcov', 'cobertura', 'json-summary', 'html'],
            reportsDirectory: 'coverage',
            include: ['src/**/*.{ts,tsx}'],
            // Test helpers, generated API types and the SDK are not product code: counting them
            // would hide the real coverage of the theme's own modules.
            exclude: [
                'src/**/*.spec.{ts,tsx}',
                'src/**/testI18n.ts',
                'src/**/testSupport.ts',
                'src/**/testSupport.tsx',
                'src/api/generated/**',
                'src/theme-types.ts',
                'src/**/*.d.ts',
            ],
            // Quality gates: 90 % of everything, agreed with the product owner. The modules with strict unit
            // and mutation tests have their own, higher floor so their coverage cannot quietly erode.
            thresholds: {
                statements: 90,
                branches: 90,
                functions: 90,
                lines: 90,
                'src/overview/links.ts': { statements: 95, branches: 100, functions: 100, lines: 93 },
                'src/core/locale.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
                'src/core/sftpHosts.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
                'src/editor/v2/sections/announcements/announcementModel.ts': {
                    statements: 100,
                    branches: 100,
                    functions: 100,
                    lines: 100,
                },
                'src/editor/transfer.ts': { statements: 95, branches: 85, functions: 100, lines: 95 },
                'src/editor/editorState.ts': { statements: 95, branches: 85, functions: 90, lines: 95 },
                'src/billing/billingProgress.ts': { statements: 95, branches: 90, functions: 100, lines: 95 },
                'src/auth/registerRules.ts': { statements: 95, branches: 90, functions: 100, lines: 95 },
                'src/core/paths.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
                'src/api/formDataSerializer.ts': { statements: 95, branches: 95, functions: 100, lines: 95 },
                'src/ui/clipboard.ts': { statements: 95, branches: 100, functions: 100, lines: 95 },
                'src/auth/captchaInterceptor.ts': { statements: 95, branches: 90, functions: 100, lines: 95 },
                'src/overview/Announcements.tsx': { statements: 85, branches: 70, functions: 90, lines: 90 },
            },
        },
    },
});
