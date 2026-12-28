import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mergeConfig } from 'vite';
import { defineThemeConfig } from '@pterodactyl/sdk/vite';

const theme = defineThemeConfig({ entry: 'src/theme.tsx', stylesheet: 'src/theme.css' });

// Monaco's ESM modules import their own CSS files; the theme build rule says every style must be
// in the theme stylesheet (src/theme.css imports the prebuilt monaco-editor.css), so these JS
// CSS imports are dropped. Only node_modules/monaco-editor modules are touched.
const monacoCssImports = {
    name: 'plasma-monaco-css-imports',
    enforce: 'pre',
    transform(code, id) {
        if (!id.includes('/node_modules/monaco-editor/') || !code.includes('.css')) return null;

        return { code: code.replace(/^\s*import\s+['"][^'"]+\.css['"];?\s*$/gm, ''), map: null };
    },
};

// On the WSL drvfs bind mount the watcher gets no file events, so `vite build --watch`
// (run by p:extension:dev --watch) polls when PLASMA_WATCH_POLL=1. Only in watch mode:
// a build.watch entry would turn a plain build into a watch.
const pollsForChanges = process.env.PLASMA_WATCH_POLL === '1' && process.argv.includes('--watch');

// Tailwind inlines the @fontsource CSS without rebasing its relative urls, so dist/theme.css asks
// for `./files/<font>.woff2` while Vite emits `<font>.<hash>.woff2`. Copy the emitted fonts to the
// path the stylesheet names; the integration contract test asserts every reference exists.
const fontFiles = {
    name: 'plasma-font-files',
    writeBundle(options) {
        const outDir = options.dir ?? 'dist';
        const css = readFileSync(resolve(outDir, 'theme.css'), 'utf8');
        const referenced = new Set(
            [...css.matchAll(/url\(\s*['"]?\.\/files\/([^'")]+)['"]?\s*\)/g)].map((match) => match[1])
        );
        if (referenced.size === 0) return;
        const emitted = new Map();
        for (const file of readdirSync(outDir)) {
            const match = /^(.+)\.([A-Za-z0-9_-]{8})\.(woff2?|ttf|otf|eot)$/.exec(file);
            if (match !== null) emitted.set(`${match[1]}.${match[3]}`, file);
        }
        mkdirSync(resolve(outDir, 'files'), { recursive: true });
        for (const name of referenced) {
            const source = emitted.get(name);
            if (source === undefined) {
                this.warn(`theme.css references files/${name} but the build emitted no such font`);
                continue;
            }
            copyFileSync(resolve(outDir, source), resolve(outDir, 'files', name));
        }
    },
};

// The default favicon: PHP links it by name (app/Theme/FaviconHeadTags.php), so it keeps its name
// instead of the content hash an imported asset gets.
const defaultFavicon = {
    name: 'plasma-default-favicon',
    writeBundle(options) {
        for (const name of ['plasma-logo.svg', 'plasma-logo-32.png', 'plasma-logo-180.png']) {
            copyFileSync(resolve('src/assets', name), resolve(options.dir ?? 'dist', name));
        }
    },
};

// The package only carries `dist` and the PHP folders, so the licence texts travel in `dist/licenses`:
// Vite lists the bundled JavaScript, and this adds what it cannot see (fonts, Monaco's own notices).
const licenses = {
    name: 'plasma-licenses',
    writeBundle(options) {
        const folder = resolve(options.dir ?? 'dist', 'licenses');
        mkdirSync(folder, { recursive: true });
        copyFileSync('LICENSE', resolve(folder, 'plasma-theme.txt'));
        copyFileSync('node_modules/monaco-editor/ThirdPartyNotices.txt', resolve(folder, 'monaco-editor-notices.txt'));

        const fonts = ['@fontsource', '@fontsource-variable'].flatMap((scope) =>
            readdirSync(resolve('node_modules', scope)).map((name) => `${scope}/${name}`)
        );
        const texts = fonts.map(
            (name) => `${name}\n\n${readFileSync(resolve('node_modules', name, 'LICENSE'), 'utf8').trim()}\n`
        );
        writeFileSync(resolve(folder, 'fonts.txt'), texts.join(`\n${'-'.repeat(80)}\n\n`));
    },
};

const config = mergeConfig(theme, {
    plugins: [monacoCssImports, fontFiles, defaultFavicon, licenses],
    build: { license: { fileName: 'licenses/javascript.txt' } },
});

export default pollsForChanges
    ? mergeConfig(config, { build: { watch: { chokidar: { usePolling: true, interval: 1000 } } } })
    : config;
