import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
    plugins: [monacoCssImports, defaultFavicon, licenses],
    build: { license: { fileName: 'licenses/javascript.txt' } },
});

export default pollsForChanges
    ? mergeConfig(config, { build: { watch: { chokidar: { usePolling: true, interval: 1000 } } } })
    : config;
