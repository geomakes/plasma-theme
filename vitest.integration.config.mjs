import { defineConfig } from 'vitest/config';

// Contract/integration specs (manifest <-> built artefacts). Kept out of the jsdom unit run so
// the unit suite stays fast; the `static` job runs `npm run test:integration`.
export default defineConfig({
    test: {
        environment: 'node',
        include: ['integration/**/*.spec.ts'],
        testTimeout: 20000,
    },
});
