import { defineConfig, devices } from '@playwright/test';

/*
 * E2E + browser security suite. It runs against a real, deployed Pterodactyl Panel with the
 * plasma-theme extension installed: the Docker stack in infra/, or any URL via E2E_BASE_URL.
 *
 * Credentials: set E2E_USER/E2E_PASSWORD, or point E2E_CREDENTIALS_FILE at a dotenv-like file with
 * USERNAME=... / PASSWORD=....
 */
export default defineConfig({
    testDir: './e2e',
    fullyParallel: false,
    workers: 1,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    timeout: 90_000,
    expect: {
        timeout: 20_000,
        // Visual regression defaults: animations off, and a budget of a few dozen pixels:
        // 1 % of a page (13,000 pixels) hid a new logo and three new cards for several rounds.
        toHaveScreenshot: {
            animations: 'disabled',
            caret: 'hide',
            maxDiffPixels: 60,
            // The default (0.2) did not notice a whole glow disappearing from the login page.
            threshold: 0.02,
        },
    },
    reporter: [
        ['list'],
        ['html', { outputFolder: 'reports/e2e-html', open: 'never' }],
        ['junit', { outputFile: 'reports/e2e-junit.xml' }],
    ],
    use: {
        baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8088',
        ignoreHTTPSErrors: true,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'off',
        actionTimeout: 15_000,
        navigationTimeout: 30_000,
        // Inside a container Chromium cannot use its sandbox (no user namespaces/seccomp): the
        // compose e2e service sets E2E_NO_SANDBOX=1. Local and GitHub-hosted runs keep the sandbox.
        launchOptions: { args: process.env.E2E_NO_SANDBOX === '1' ? ['--no-sandbox'] : [] },
    },
    projects: [
        {
            name: 'setup',
            testMatch: /auth\.setup\.ts/,
        },
        {
            name: 'chromium',
            dependencies: ['setup'],
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 1440, height: 900 },
                // One shared admin session (see e2e/auth.setup.ts): the panel throttles logins to
                // 10/min per IP, so authenticated specs reuse the state written by the setup project.
                storageState: 'e2e/.auth/admin.json',
            },
        },
        // The other two engines run what depends on the browser. Screenshots stay on one engine, and the
        // API and security suites do not touch the page.
        ...(['firefox', 'webkit'] as const).map((browserName) => ({
            name: browserName,
            dependencies: ['setup'],
            testMatch: /(?:theme|admin|auth|a11y|editor-preview)\.spec\.ts/,
            use: {
                ...devices[browserName === 'firefox' ? 'Desktop Firefox' : 'Desktop Safari'],
                launchOptions: {},
                viewport: { width: 1440, height: 900 },
                storageState: 'e2e/.auth/admin.json',
            },
        })),
    ],
    outputDir: 'reports/e2e-artifacts',
});
