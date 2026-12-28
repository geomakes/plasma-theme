/*
 * Externalises the generated OpenAPI client onto the Panel's shared runtime (`@pterodactyl/sdk/api`)
 * so no transport, axios or client code is bundled with the theme.
 *
 * The Panel v2.0.0 SDK helper `@pterodactyl/sdk/openapi` (packages/sdk/openapi.mjs) matches an exact
 * import line that the locked @hey-api/openapi-ts 0.99.0 no longer emits for a spec with a
 * multipart endpoint: it expects `import type { Client, ... } from './client'`, while the generator
 * writes `import { type Client, type ClientMeta, formDataBodySerializer, ... } from './client'`.
 * The helper throws "Expected generated import not found in sdk.gen.ts".
 * This script performs the same rewrite against the real generator output and inlines the one
 * helper the SDK doesn't export (see src/api/formDataSerializer.ts).
 */
import { readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const generatedRoot = resolve('src/api/generated');

const rewrite = async (path, replacements) => {
    const fullPath = resolve(generatedRoot, path);
    let source = await readFile(fullPath, 'utf8');

    for (const [from, to] of replacements) {
        if (!source.includes(from)) {
            throw new Error(`Expected generated import not found in ${path}: ${from}`);
        }
        source = source.replace(from, to);
    }

    await writeFile(fullPath, source);
};

await rewrite('sdk.gen.ts', [
    [
        "import { type Client, type ClientMeta, formDataBodySerializer, type Options as Options2, type RequestResult, type TDataShape } from './client';\nimport { client } from './client.gen';",
        "import { client } from '@pterodactyl/sdk/api';\nimport type { Client, ClientMeta, Options as Options2, RequestResult, RequestData as TDataShape } from '@pterodactyl/sdk/api';\nimport { formDataBodySerializer } from '../formDataSerializer';",
    ],
]);

await rewrite('@tanstack/react-query.gen.ts', [
    ["import { client } from '../client.gen';", "import { client } from '@pterodactyl/sdk/api';"],
]);

await Promise.all([
    rm(resolve(generatedRoot, 'client.gen.ts'), { force: true }),
    rm(resolve(generatedRoot, 'client'), { force: true, recursive: true }),
    rm(resolve(generatedRoot, 'core'), { force: true, recursive: true }),
]);

// eslint-disable-next-line no-console
console.log(`Externalised ${generatedRoot} onto @pterodactyl/sdk/api`);
