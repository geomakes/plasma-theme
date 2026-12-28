/*
 * OpenAPI TS client config (consumed by the Panel's `npm run extension:api:generate -- plasma-theme`
 * from the Panel root, or `openapi-ts -f <this file>` there). Plain object export: the generator's
 * `@hey-api/openapi-ts` package lives in the Panel's node_modules, not the extension's, so this file
 * must not import it.
 */
export default {
    input: './openapi.yaml',
    output: { path: './src/api/generated', clean: true },
    plugins: [
        '@hey-api/typescript',
        { name: '@hey-api/client-axios', baseUrl: false, throwOnError: true },
        { name: '@hey-api/sdk', client: '@hey-api/client-axios', paramsStructure: 'grouped' },
        { name: '@tanstack/react-query', queryKeys: true, queryOptions: true, mutationKeys: true, mutationOptions: true },
    ],
};
