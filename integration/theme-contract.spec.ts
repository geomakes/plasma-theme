import { describe, expect, test } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

/*
 * Integration contract of the extension package: the manifest the Panel reads, the files it
 * points at, the screens it declares and the settings it exposes must agree with each other and
 * with the built artefacts. A drift here breaks installation although every unit test is green.
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(resolve(root, path), 'utf8');
const manifest = JSON.parse(read('extension.json')) as {
    id: string;
    type: string;
    version: string;
    name: string;
    provider: string;
    autoload: Record<string, string>;
    requires: Record<string, string>;
    routes: Record<string, string[]>;
    ui: { entry: string; screens: { id: string; area: string; path: string }[] };
    theme: {
        extends: string;
        stylesheet: string;
        schemes: string[];
        settings: Record<string, Record<string, unknown>>;
    };
};
const pkg = JSON.parse(read('package.json')) as { version: string; name: string };

describe('extension manifest contract', () => {
    test('declares the plasma-theme identity with the package version', () => {
        expect(manifest.id).toBe('plasma-theme');
        expect(manifest.type).toBe('theme');
        expect(manifest.name).toBe('Plasma');
        expect(manifest.version).toBe(pkg.version);
        expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    });

    test('targets the supported panel, SDK and PHP ranges', () => {
        expect(manifest.requires.panel).toBeTruthy();
        expect(manifest.requires.sdk).toBeTruthy();
        // The theme and its panel dependency use PHP 8.4-only functions (mb_trim).
        expect(manifest.requires.php).toBe('>=8.4 <8.6');
    });

    test('registers a provider class that exists under the autoload prefix', () => {
        expect(manifest.provider).toBe('Plasma\\PlasmaProvider');
        expect(manifest.autoload['Plasma\\']).toBe('app');

        const providerFile = resolve(root, 'app/PlasmaProvider.php');
        expect(existsSync(providerFile), 'app/PlasmaProvider.php').toBe(true);
        expect(readFileSync(providerFile, 'utf8')).toMatch(/class\s+PlasmaProvider/);
    });

    test('the UI entry and theme stylesheet it references are built and non-empty', () => {
        const entry = resolve(root, manifest.ui.entry);
        const stylesheet = resolve(root, manifest.theme.stylesheet);
        expect(existsSync(entry), manifest.ui.entry).toBe(true);
        expect(existsSync(stylesheet), manifest.theme.stylesheet).toBe(true);
        expect(statSync(entry).size).toBeGreaterThan(10_000);
        expect(statSync(stylesheet).size).toBeGreaterThan(100_000);
        expect(readFileSync(stylesheet, 'utf8')).toContain('data-plasma-area=admin');
        expect(readFileSync(entry, 'utf8')).toContain('admin.servers');
    });

    test('ships every font file the built stylesheet references under dist/files', () => {
        // Tailwind inlines @fontsource CSS without rebasing its relative urls; the build must copy
        // the emitted fonts to `dist/files/<name>` (the vite config `plasma-font-files` plugin).
        const css = read('dist/theme.css');
        const referenced = [
            ...new Set([...css.matchAll(/url\(\s*['"]?\.\/files\/([^'")]+)['"]?\s*\)/g)].map((match) => match[1])),
        ];
        expect(referenced.length).toBeGreaterThan(50);
        const missing = referenced.filter((name) => !existsSync(resolve(root, 'dist/files', name)));
        expect(missing, 'fonts referenced by theme.css but missing from dist/files').toEqual([]);

        const cssFonts = readFileSync(resolve(root, 'dist/theme.css'), 'utf8');
        expect(cssFonts).toContain('@font-face');
        expect(statSync(resolve(root, 'dist/files')).isDirectory()).toBe(true);
    });

    test('ships the licence of the theme and of everything bundled with it, and no artwork', () => {
        for (const file of ['plasma-theme.txt', 'javascript.txt', 'fonts.txt', 'monaco-editor-notices.txt']) {
            expect(existsSync(resolve(root, 'dist/licenses', file)), file).toBe(true);
        }
        const bundled = read('dist/licenses/javascript.txt');
        for (const name of ['monaco-editor', 'zod', 'lucide-react']) expect(bundled).toContain(name);
        expect(read('dist/licenses/fonts.txt')).toContain('UBUNTU FONT LICENCE');

        const files = readdirSync(resolve(root, 'dist'), { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile())
            .map((entry) => entry.name);
        // The Panel refuses to install a package whose dist holds any other file type.
        expect(files.filter((file) => !/\.(js|css|json|txt|png|svg|woff2?|ttf)$/.test(file))).toEqual([]);

        // Sign-in and egg pictures are uploaded by each panel; the theme distributes none.
        const pictures = files.filter((file) => /\.(webp|avif|jpe?g|png|gif)$/.test(file));
        expect(pictures.filter((file) => !file.includes('plasma-logo'))).toEqual([]);
    });

    test('extends the classic theme with dark and light schemes', () => {
        expect(manifest.theme.extends).toBe('classic');
        expect(manifest.theme.schemes).toEqual(['dark', 'light']);
    });

    test('every theme setting is well formed, with unique tokens and attributes', () => {
        const entries = Object.entries(manifest.theme.settings);
        expect(entries.length).toBeGreaterThanOrEqual(50);

        const tokens: string[] = [];
        const attributes: string[] = [];
        for (const [key, setting] of entries) {
            expect(typeof key).toBe('string');
            expect(['color', 'number', 'select', 'image', 'text', 'toggle']).toContain(setting.type);
            expect(typeof setting.label, `${key} label`).toBe('string');
            // Images are optional: they have no default value.
            if (setting.type !== 'image') expect(setting, `${key} default`).toHaveProperty('default');
            if (typeof setting.token === 'string') tokens.push(setting.token);
            if (typeof setting.attribute === 'string') attributes.push(setting.attribute);
            if (setting.type === 'select')
                expect(Object.keys(setting.options as object).length, `${key} options`).toBeGreaterThan(0);
        }

        expect(new Set(tokens).size).toBe(tokens.length);
        // Tokens are the manifest's own CSS custom properties (--plasma-*, --radius, --brand-logo).
        expect(tokens.every((token) => token.startsWith('--'))).toBe(true);
        expect(new Set(attributes).size).toBe(attributes.length);
        expect(attributes.every((attribute) => attribute.startsWith('data-plasma-'))).toBe(true);
    });

    test('declares unique screens in valid areas', () => {
        const screens = manifest.ui.screens;
        expect(screens.length).toBeGreaterThan(0);
        expect(new Set(screens.map((screen) => screen.id)).size).toBe(screens.length);
        expect(new Set(screens.map((screen) => screen.path)).size).toBe(screens.length);
        for (const screen of screens) {
            expect(['admin', 'account', 'server']).toContain(screen.area);
            expect(screen.id).toMatch(/^[a-z0-9-]+$/);
            expect(screen.path).toMatch(/^[a-z0-9/_-]+$/);
        }
        expect(screens).toContainEqual(expect.objectContaining({ id: 'theme-editor', area: 'admin', path: 'plasma' }));
    });

    test('ships a route file for each area it declares', () => {
        for (const area of ['admin', 'client', 'root', 'server']) {
            const routeFile = resolve(root, `routes/${area}.php`);
            expect(existsSync(routeFile), `routes/${area}.php`).toBe(true);
            expect(readFileSync(routeFile, 'utf8')).toContain('Route::');
        }
    });

    test('does not carry any committed secret', () => {
        const manifestText = read('extension.json');
        expect(manifestText).not.toMatch(/oc_sk_|AQ\.Ab8|sk-[A-Za-z0-9]{20,}|-----BEGIN/);
    });
});
