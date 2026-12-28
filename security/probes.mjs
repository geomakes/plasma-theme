#!/usr/bin/env node
/*
 * HTTP security probes against a deployed panel (QA_BASE_URL, default http://127.0.0.1:8088).
 *
 * Dependency-free companion to the Playwright security spec, meant for the CI security job and for
 * scanning a public URL without a browser. Exits 1 when a check fails; warnings are reported but
 * do not fail the run.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = (process.env.QA_BASE_URL ?? 'http://127.0.0.1:8088').replace(/\/$/, '');
const report = { base: BASE, time: new Date().toISOString(), passed: [], failed: [], warnings: [] };
const pass = (name, detail = '') => report.passed.push({ name, detail });
const fail = (name, detail = '') => report.failed.push({ name, detail });
const warn = (name, detail = '') => report.warnings.push({ name, detail });

const setCookies = (response) => {
    // Node 22 fetch: Headers.getSetCookie()
    return typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
};

// 1) Login page + hardening headers ---------------------------------------------------------------
const login = await fetch(`${BASE}/auth/login`, { redirect: 'manual' });
const loginHtml = await login.text();
login.status === 200 ? pass('login 200') : fail('login status', String(login.status));
loginHtml.includes('data-theme="plasma-theme"')
    ? pass('login rendered by PLASMA theme')
    : fail('login theme marker', 'data-theme="plasma-theme" missing');

const h = login.headers;
h.get('x-frame-options') === 'DENY' ? pass('X-Frame-Options: DENY') : fail('X-Frame-Options', String(h.get('x-frame-options')));
h.get('x-content-type-options') === 'nosniff'
    ? pass('X-Content-Type-Options: nosniff')
    : fail('X-Content-Type-Options', String(h.get('x-content-type-options')));
h.get('referrer-policy') ? pass('Referrer-Policy set') : fail('Referrer-Policy missing');
(/no-cache|no-store/i.test(h.get('cache-control') ?? '') ? pass('login cache-control is not cacheable') : fail('login cache-control', String(h.get('cache-control'))));
if (!h.get('content-security-policy')) warn('Content-Security-Policy not set', 'the panel relies on X-Frame-Options + nosniff');
if (h.get('x-powered-by')) warn('X-Powered-By exposes the PHP version', h.get('x-powered-by') ?? '');

// 2) Cookie flags -----------------------------------------------------------------------------------
const cookies = setCookies(login);
const sessionCookie = cookies.find((cookie) => cookie.startsWith('pterodactyl_session=')) ?? '';
if (sessionCookie !== '') {
    /httponly/i.test(sessionCookie) ? pass('session cookie HttpOnly') : fail('session cookie HttpOnly missing');
    /samesite=lax/i.test(sessionCookie) ? pass('session cookie SameSite=Lax') : fail('session cookie SameSite', sessionCookie.slice(-80));
} else {
    fail('session cookie not set on GET /auth/login');
}

// 3) Authentication guards --------------------------------------------------------------------------
for (const path of ['/api/client/account', '/api/admin/servers', '/api/admin/extensions']) {
    const response = await fetch(`${BASE}${path}`, { headers: { Accept: 'application/json' } });
    if (response.status === 401) pass(`anonymous ${path} → 401`);
    else fail(`anonymous ${path}`, `expected 401, got ${response.status}`);
    const type = response.headers.get('content-type') ?? '';
    type.includes('application/json') ? pass(`${path} answers JSON`) : fail(`${path} content-type`, type);
}

// 4) CSRF ----------------------------------------------------------------------------------------
const csrfProbe = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ user: 'csrf-probe', password: 'csrf-probe' }),
});
csrfProbe.status === 419 ? pass('POST /auth/login without CSRF → 419') : fail('CSRF guard', `expected 419, got ${csrfProbe.status}`);

// 5) No source / secret disclosure through the SPA fallback ------------------------------------------
for (const path of ['/.env', '/vendor/autoload.php', '/storage/logs/laravel.log', '/composer.json']) {
    const response = await fetch(`${BASE}${path}`, { headers: { Accept: 'text/html' } });
    const body = await response.text();
    const leaked = /APP_KEY=|DB_PASSWORD=|<\?php/.test(body);
    leaked ? fail(`source disclosure ${path}`) : pass(`no source disclosure ${path}`);
}

// 6) TLS check for public HTTPS targets -------------------------------------------------------------
if (BASE.startsWith('https://')) {
    const res = await fetch(`${BASE}/auth/login`);
    pass('HTTPS target reachable', res.status === 200 ? '200' : String(res.status));
    const strictTransport = res.headers.get('strict-transport-security');
    if (strictTransport) pass('Strict-Transport-Security present', strictTransport);
    else warn('Strict-Transport-Security missing', 'Cloudflare quick tunnels do not set HSTS');
}

mkdirSync('reports/security', { recursive: true });
writeFileSync('reports/security/probes.json', `${JSON.stringify(report, null, 2)}\n`);
for (const item of report.warnings) console.log(`WARN ${item.name} — ${item.detail}`);
for (const item of report.failed) console.log(`FAIL ${item.name} — ${item.detail}`);
console.log(
    `\n${report.failed.length === 0 ? 'SECURITY PROBES PASSED' : `SECURITY PROBES FAILED (${report.failed.length})`} — ` +
        `${report.passed.length} passed, ${report.warnings.length} warnings — report: reports/security/probes.json`
);
process.exit(report.failed.length === 0 ? 0 : 1);
