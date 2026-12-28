#!/usr/bin/env node
/*
 * Aggressive, stateful security probes against a deployed Pterodactyl Panel + Plasma theme
 * (QA_BASE_URL, default http://127.0.0.1:8088). Complements e2e/security.spec.ts:
 *
 *   A. anonymous surface: auth guards, traversal, source disclosure, TRACE, CORS, Host header
 *   B. session & CSRF: cookie flags, missing/cross-session/reused tokens, logout invalidation
 *   C. authorization matrix: a real non-admin user against every admin endpoint (expect 403)
 *   D. input validation & disclosure: stored XSS payloads, hostile URLs, OAuth secret/state,
 *      provider-secret masking, mass assignment, 404s, egg-image uploads
 *   E. rate limiting: registration throttle, login lockout, X-Forwarded-For bypass attempt
 *
 * Every probe leaves the database clean (created user, announcements, links, OAuth provider,
 * uploaded image and setting are removed in finally blocks). Exit code 1 on any failed check.
 * E: run last; it locks the login throttling bucket for ~2 minutes (clear the cache after).
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';

const BASE = (process.env.QA_BASE_URL ?? 'http://127.0.0.1:8088').replace(/\/$/, '');
const SKIP_RATE_LIMIT = process.env.QA_SKIP_RATE_LIMIT === '1';
const report = { base: BASE, time: new Date().toISOString(), passed: [], failed: [], warnings: [], observations: {} };
const pass = (name, detail = '') => report.passed.push({ name, detail });
const fail = (name, detail = '') => report.failed.push({ name, detail });
const warn = (name, detail = '') => report.warnings.push({ name, detail });
const check = (name, ok, detail = '') => (ok ? pass(name, detail) : fail(name, detail));

function adminCredentials() {
    if (process.env.E2E_USER && process.env.E2E_PASSWORD) return { user: process.env.E2E_USER, password: process.env.E2E_PASSWORD };
    // Local Docker stack defaults (infra/docker/compose.yaml); CI sets E2E_USER/E2E_PASSWORD.
    const file = process.env.E2E_CREDENTIALS_FILE ?? 'infra/qa-admin.credentials';
    let source = '';
    try {
        source = readFileSync(file, 'utf8');
    } catch {
        /* no credentials file: use the Compose QA account */
    }
    const pick = (key, fallback) => new RegExp(`^${key}=(.+)$`, 'm').exec(source)?.[1]?.trim() ?? fallback;
    return { user: pick('USERNAME', 'qa-admin'), password: pick('PASSWORD', 'Qa-Panel-Pass-123!') };
}

class Client {
    constructor() {
        this.cookies = new Map();
    }
    cookieHeader() {
        return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    }
    absorb(response) {
        for (const raw of response.headers.getSetCookie?.() ?? []) {
            const [pair] = raw.split(';');
            const at = pair.indexOf('=');
            const name = pair.slice(0, at);
            const value = pair.slice(at + 1);
            if (value === '' || value === 'deleted') this.cookies.delete(name);
            else this.cookies.set(name, value);
        }
    }
    async request(path, { method = 'GET', headers = {}, body, form, accept = 'application/json' } = {}) {
        const finalHeaders = { 'User-Agent': 'plasma-qa-aggressive/1.0', Accept: accept, ...headers };
        if (this.cookies.size > 0 && finalHeaders.Cookie === undefined) finalHeaders.Cookie = this.cookieHeader();
        let payload;
        if (form !== undefined) payload = form;
        else if (body !== undefined) {
            finalHeaders['Content-Type'] = 'application/json';
            payload = JSON.stringify(body);
        }
        const response = await fetch(`${BASE}${path}`, { method, headers: finalHeaders, body: payload, redirect: 'manual' });
        this.absorb(response);
        const text = await response.text();
        let json = null;
        try {
            json = JSON.parse(text);
        } catch {
            /* HTML or empty body */
        }
        return { status: response.status, headers: response.headers, text, json };
    }
    async csrf(path = '/') {
        const response = await this.request(path, { accept: 'text/html' });
        return /name="csrf-token" content="([^"]+)"/.exec(response.text)?.[1] ?? '';
    }
    async login(user, password) {
        const token = await this.csrf('/auth/login');
        return this.request('/auth/login', { method: 'POST', headers: { 'X-CSRF-TOKEN': token, Origin: BASE }, body: { user, password } });
    }
    async mutate(path, method, body, token) {
        return this.request(path, { method, headers: { 'X-CSRF-TOKEN': token, Origin: BASE }, body });
    }
}

const codesOf = (response) => ({ status: response.status, code: response.json?.errors?.[0]?.code });
const admin = new Client();
const created = { announcements: [], links: [], oauth: [], user: null, image: null };
let adminToken = '';

async function loginAdmin(client) {
    const response = await client.login(adminCredentials().user, adminCredentials().password);
    check('admin login succeeds', response.status === 200 && response.json?.data?.complete === true, `status ${response.status}`);
    return client.csrf('/');
}

async function cleanup() {
    try {
        if (adminToken !== '') {
            for (const id of [...created.announcements].reverse()) await admin.request(`/api/admin/extensions/plasma-theme/announcements/${id}`, { method: 'DELETE', headers: { 'X-CSRF-TOKEN': adminToken } });
            for (const id of [...created.links].reverse()) await admin.request(`/api/admin/extensions/plasma-theme/links/${id}`, { method: 'DELETE', headers: { 'X-CSRF-TOKEN': adminToken } });
            for (const id of [...created.oauth].reverse()) await admin.request(`/api/admin/extensions/plasma-theme/oauth/${id}`, { method: 'DELETE', headers: { 'X-CSRF-TOKEN': adminToken } });
            if (created.image !== null) await admin.request(`/api/admin/extensions/plasma-theme/egg-images/${created.image}`, { method: 'DELETE', headers: { 'X-CSRF-TOKEN': adminToken } });
            await admin.request('/api/admin/extensions/plasma-theme/settings', { method: 'PATCH', headers: { 'X-CSRF-TOKEN': adminToken }, body: { settings: { billing_api_key: '' } } });
            if (created.user !== null) await admin.request(`/api/admin/users/${created.user}`, { method: 'DELETE', headers: { 'X-CSRF-TOKEN': adminToken } });
        }
    } catch (error) {
        warn('cleanup', String(error));
    }
}

// ---------------------------------------------------------------------------------------------
// A. Anonymous surface
// ---------------------------------------------------------------------------------------------
async function anonymousSurface() {
    const anonymous = new Client();

    for (const path of ['/api/admin/servers', '/api/admin/users', '/api/admin/extensions', '/api/admin/extensions/plasma-theme/announcements', '/api/admin/themes/plasma-theme/settings', '/api/client/account']) {
        const response = await anonymous.request(path);
        check(`anonymous ${path} → 401 JSON`, response.status === 401 && response.json?.errors?.[0]?.code === 'AuthenticationException', `status ${response.status} ${codesOf(response).code ?? ''}`);
    }

    const gallery = await anonymous.request('/plasma/gallery');
    check('public /plasma/gallery responds 200 JSON', gallery.status === 200 && Array.isArray(gallery.json?.data), `status ${gallery.status}`);
    const providers = await anonymous.request('/plasma/oauth/providers');
    check('public /plasma/oauth/providers responds 200 JSON', providers.status === 200, `status ${providers.status}`);

    for (const path of [
        '/api/admin/extensions/plasma-theme/announcements/..%2f..%2f..%2fusers',
        '/api/admin/extensions/plasma-theme/announcements/abc',
    ]) {
        const response = await anonymous.request(path);
        check(`traversal / bad id ${path} → 404`, response.status === 404, `status ${response.status}`);
    }
    const collectionGet = await anonymous.request('/api/admin/extensions/plasma-theme/links/999999');
    check('GET on a link item route is refused (405, PUT/DELETE only)', collectionGet.status === 405, `status ${collectionGet.status}`);
    for (const path of ['/plasma/oauth/..%2f..%2fenv', '/plasma/oauth/%2e%2e%2fadmin', '/plasma/oauth/unknown-provider']) {
        const response = await anonymous.request(path, { accept: 'text/html' });
        check(`oauth traversal ${path} does not leak env`, response.status < 500 && !/APP_KEY|DB_PASSWORD/.test(response.text) && (response.status === 200 ? response.text.startsWith('<!DOCTYPE html>') : true), `status ${response.status} len ${response.text.length}`);
    }

    for (const path of ['/.env', '/.git/config', '/composer.json', '/vendor/autoload.php', '/storage/logs/laravel.log', '/_ignition/health-check', '/telescope', '/phpinfo.php', '/server-status']) {
        const response = await anonymous.request(path, { accept: 'text/html' });
        const leaked = /APP_KEY=|DB_PASSWORD|<\?php|\[core\]|root:x:0:0|phpinfo\(\)/.test(response.text);
        check(`no source disclosure ${path}`, response.status < 500 && !leaked && (response.status === 200 ? response.text.startsWith('<!DOCTYPE html>') : true), `status ${response.status} len ${response.text.length}`);
    }

    const traceStatus = await new Promise((resolve) => {
        const url = new URL(`${BASE}/auth/login`);
        const request = httpRequest({ hostname: url.hostname, port: url.port, path: url.pathname, method: 'TRACE', headers: { 'User-Agent': 'plasma-qa-aggressive/1.0' } }, (response) => {
            response.resume();
            resolve(response.statusCode ?? 0);
        });
        request.on('error', () => resolve(0));
        request.end();
    });
    check('TRACE is rejected', traceStatus !== 200 && traceStatus > 0 && traceStatus < 500, `status ${traceStatus}`);

    const corsGet = await anonymous.request('/api/admin/servers', { headers: { Origin: 'https://evil.example' } });
    check('CORS: no Access-Control-Allow-Origin for a foreign Origin', corsGet.headers.get('access-control-allow-origin') === null, `ACAO ${corsGet.headers.get('access-control-allow-origin')}`);
    const preflight = await anonymous.request('/api/admin/servers', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-csrf-token' } });
    check('CORS preflight: no Access-Control-Allow-Origin for a foreign Origin', preflight.headers.get('access-control-allow-origin') === null && preflight.headers.get('access-control-allow-credentials') === null, `status ${preflight.status} ACAO ${preflight.headers.get('access-control-allow-origin')}`);

    for (const headers of [{ Host: 'evil.example' }, { 'X-Forwarded-Host': 'evil.example' }]) {
        const response = await anonymous.request('/auth/login', { accept: 'text/html', headers });
        check(`Host header ${Object.keys(headers)[0]} is not reflected`, response.status < 500 && !response.text.includes('evil.example') && !(response.headers.get('location') ?? '').includes('evil.example'), `status ${response.status}`);
    }

    const apiHeaders = await anonymous.request('/api/client/account');
    check('API responses carry nosniff and no X-Powered-By', apiHeaders.headers.get('x-content-type-options') === 'nosniff' && apiHeaders.headers.get('x-powered-by') === null, `nosniff=${apiHeaders.headers.get('x-content-type-options')} x-powered-by=${apiHeaders.headers.get('x-powered-by')}`);
    const help = await anonymous.request('/auth/login', { accept: 'text/html' });
    if (help.headers.get('content-security-policy') === null) warn('No Content-Security-Policy header (panel core; ZAP Medium 10038)');

    const oauth = await anonymous.request('/plasma/oauth/discord', { accept: 'text/html' });
    check('unconfigured OAuth redirect does not 500', oauth.status < 500, `status ${oauth.status} → ${oauth.headers.get('location') ?? ''}`);
}

// ---------------------------------------------------------------------------------------------
// B. Session and CSRF
// ---------------------------------------------------------------------------------------------
async function sessionAndCsrf() {
    const login = await admin.login(adminCredentials().user, adminCredentials().password);
    check('admin login', login.status === 200 && login.json?.data?.complete === true, `status ${login.status}`);
    const sessionCookie = (login.headers.getSetCookie?.() ?? []).find((cookie) => cookie.startsWith('pterodactyl_session=')) ?? '';
    check('session cookie HttpOnly + SameSite=Lax', /httponly/i.test(sessionCookie) && /samesite=lax/i.test(sessionCookie), sessionCookie.replace(/=.*?;/, '=…;'));
    adminToken = await admin.csrf('/');

    const createdPayload = { enabled: true, variation: 'split', placement: 'above-content', type: 'info', icon: 'info', title: 'QA CSRF probe', text: 'csrf', button_label: null, button_link: null, egg_ids: null, node_ids: null, is_permanent: true, expires_at: null };

    const noToken = await admin.request('/api/admin/extensions/plasma-theme/announcements', { method: 'POST', body: createdPayload });
    check('authenticated JSON mutation without CSRF → 419', noToken.status === 419 && /CSRF token mismatch/.test(noToken.text), `status ${noToken.status}`);
    const noTokenPatch = await admin.request('/api/admin/extensions/plasma-theme/settings', { method: 'PATCH', body: { settings: { site_name: 'Plasma' } } });
    check('settings PATCH without CSRF → 419', noTokenPatch.status === 419, `status ${noTokenPatch.status}`);

    const attacker = new Client();
    const attackerToken = await attacker.csrf('/auth/login');
    const crossToken = await admin.request('/api/admin/extensions/plasma-theme/announcements', { method: 'POST', headers: { 'X-CSRF-TOKEN': attackerToken }, body: createdPayload });
    check('CSRF token from another session → 419', crossToken.status === 419, `status ${crossToken.status}`);

    const control = await admin.mutate('/api/admin/extensions/plasma-theme/announcements', 'POST', createdPayload, adminToken);
    check('same-session CSRF token is accepted (control)', control.status === 201, `status ${control.status}`);
    if (control.status === 201) created.announcements.push(control.json.data.id);

    // logout in a throwaway session, then try to reuse the cookie/token
    const leaver = new Client();
    const leaverToken = await leaver.login(adminCredentials().user, adminCredentials().password).then(() => leaver.csrf('/'));
    const logout = await leaver.mutate('/auth/logout', 'POST', undefined, leaverToken);
    check('logout with CSRF succeeds', [200, 204].includes(logout.status), `status ${logout.status}`);
    const replay = await leaver.request('/api/admin/extensions/plasma-theme/announcements', { method: 'POST', headers: { 'X-CSRF-TOKEN': leaverToken }, body: createdPayload });
    check('cookie/token replay after logout is rejected', [401, 419].includes(replay.status), `status ${replay.status} ${codesOf(replay).code ?? ''}`);
}

// ---------------------------------------------------------------------------------------------
// C. Authorization matrix with a real non-administrator user
// ---------------------------------------------------------------------------------------------
async function authorizationMatrix() {
    const stamp = Date.now().toString(36);
    const email = `qa-probe-${stamp}@example.invalid`;
    const username = `qaprobe${stamp}`;
    const password = 'Qa-Probe-Pass-123!';

    const list = await admin.request('/api/admin/users');
    for (const entry of list.json?.data ?? []) {
        const attributes = entry.attributes ?? entry;
        if (attributes.email === email) await admin.request(`/api/admin/users/${attributes.id}`, { method: 'DELETE', headers: { 'X-CSRF-TOKEN': adminToken } });
    }
    const create = await admin.mutate('/api/admin/users', 'POST', { email, username, name_first: 'QA', name_last: 'Probe', password, root_admin: false, preferences: { language: 'en' } }, adminToken);
    check('create non-admin probe user', create.status === 201, `status ${create.status}`);
    created.user = create.json?.attributes?.id ?? create.json?.data?.attributes?.id ?? null;
    if (created.user === null) return;

    const intruder = new Client();
    const login = await intruder.login(username, password);
    check('non-admin can log in', login.status === 200, `status ${login.status}`);
    const token = await intruder.csrf('/');

    const adminEndpoints = [
        ['GET', '/api/admin/extensions/plasma-theme/announcements'],
        ['POST', '/api/admin/extensions/plasma-theme/announcements'],
        ['GET', '/api/admin/extensions/plasma-theme/links'],
        ['POST', '/api/admin/extensions/plasma-theme/links'],
        ['GET', '/api/admin/extensions/plasma-theme/oauth'],
        ['POST', '/api/admin/extensions/plasma-theme/oauth'],
        ['GET', '/api/admin/extensions/plasma-theme/egg-images'],
        ['POST', '/api/admin/extensions/plasma-theme/egg-images/9'],
        ['GET', '/api/admin/extensions/plasma-theme/login-gallery'],
        ['POST', '/api/admin/extensions/plasma-theme/login-gallery'],
        ['PATCH', '/api/admin/extensions/plasma-theme/login-gallery/1766793600000-a1b2c3'],
        ['DELETE', '/api/admin/extensions/plasma-theme/login-gallery/1766793600000-a1b2c3'],
        ['GET', '/api/admin/extensions/plasma-theme/settings'],
        ['PATCH', '/api/admin/extensions/plasma-theme/settings'],
        ['GET', '/api/admin/themes/plasma-theme/settings'],
        ['PATCH', '/api/admin/themes/plasma-theme/settings'],
        ['GET', '/api/admin/themes'],
        ['GET', '/api/admin/extensions'],
        ['GET', '/api/admin/users'],
        ['GET', '/api/admin/servers'],
    ];
    const payload = { enabled: true, variation: 'split', placement: 'above-content', type: 'info', icon: 'info', title: 'intruder', text: 'intruder', is_permanent: true };
    for (const [method, path] of adminEndpoints) {
        const response = method === 'GET' ? await intruder.request(path) : await intruder.mutate(path, method, payload, token);
        const blocked = response.status === 403 || response.status === 401;
        check(`non-admin ${method} ${path} → 403`, blocked, `status ${response.status} ${codesOf(response).code ?? ''}`);
    }

    const own = await intruder.request('/api/client/account');
    check('non-admin still reaches /api/client/account', own.status === 200, `status ${own.status}`);
    const gallery = await intruder.request('/plasma/gallery');
    check('non-admin reaches the public gallery', gallery.status === 200, `status ${gallery.status}`);
}

// ---------------------------------------------------------------------------------------------
// D. Input validation, stored payloads, secret disclosure
// ---------------------------------------------------------------------------------------------
async function inputValidationAndDisclosure() {
    const base = { enabled: true, variation: 'split', placement: 'above-content', type: 'info', icon: 'info', button_label: null, button_link: null, egg_ids: null, node_ids: null, is_permanent: true, expires_at: null };

    // D1. Stored XSS payloads are kept as plain text (React escapes them; the browser spec proves it)
    const xss = { ...base, title: '<script>alert("xss-title")</script>', text: '<img src=x onerror=alert("xss-text")>', button_label: '"><svg onload=alert("xss-label")>' };
    const stored = await admin.mutate('/api/admin/extensions/plasma-theme/announcements', 'POST', xss, adminToken);
    check('announcement with HTML payloads is stored as plain text', stored.status === 201 && stored.json?.data?.title === xss.title && stored.json?.data?.text === xss.text && stored.json?.data?.button_label === xss.button_label, `status ${stored.status}`);
    if (stored.status === 201) created.announcements.push(stored.json.data.id);

    // D2. Hostile link targets are refused by the server-side URL policy
    const hostileLinks = ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', '//evil.example', '/\\evil.example', 'https://ok.example/\t/evil', 'https://ok.example/\u0000evil'];
    // Leading/trailing spaces are trimmed by the panel's TrimStrings middleware: the stored value is
    // the safe, trimmed URL — verify it is stored trimmed, never with the raw whitespace.
    const trimmed = await admin.mutate('/api/admin/extensions/plasma-theme/announcements', 'POST', { ...base, title: 'trimmed', text: 'x', button_link: '  https://ok.example  ' }, adminToken);
    check('padded URL is stored trimmed (safe canonical URL)', trimmed.status === 201 && trimmed.json?.data?.button_link === 'https://ok.example', `status ${trimmed.status} stored ${JSON.stringify(trimmed.json?.data?.button_link)}`);
    if (trimmed.status === 201) created.announcements.push(trimmed.json.data.id);
    for (const link of hostileLinks) {
        const response = await admin.mutate('/api/admin/extensions/plasma-theme/announcements', 'POST', { ...base, title: 'hostile', text: 'x', button_link: link }, adminToken);
        if (response.status === 201) created.announcements.push(response.json.data.id);
        check(`announcement button_link refused: ${JSON.stringify(link).slice(0, 40)}`, response.status === 422, `status ${response.status}`);
    }
    for (const link of ['/ok', 'https://ok.example/path?x=1']) {
        const response = await admin.mutate('/api/admin/extensions/plasma-theme/announcements', 'POST', { ...base, title: 'valid', text: 'x', button_link: link }, adminToken);
        check(`announcement button_link accepted: ${link}`, response.status === 201, `status ${response.status}`);
        if (response.status === 201) created.announcements.push(response.json.data.id);
    }

    // D3. Navigation links: same URL policy
    for (const link of hostileLinks) {
        const response = await admin.mutate('/api/admin/extensions/plasma-theme/links', 'POST', { type: 'link', scope: 'dashboard', label: 'QA probe', url: link }, adminToken);
        if (response.status === 201) created.links.push(response.json.link.id);
        check(`link url refused: ${JSON.stringify(link).slice(0, 40)}`, response.status === 422, `status ${response.status}`);
    }
    const trimmedLink = await admin.mutate('/api/admin/extensions/plasma-theme/links', 'POST', { type: 'link', scope: 'dashboard', label: 'QA probe trimmed', url: '  /store  ' }, adminToken);
    check('padded link url is stored trimmed', trimmedLink.status === 201 && trimmedLink.json?.link?.url === '/store', `status ${trimmedLink.status} stored ${JSON.stringify(trimmedLink.json?.link?.url)}`);
    if (trimmedLink.status === 201) created.links.push(trimmedLink.json.link.id);
    const validLink = await admin.mutate('/api/admin/extensions/plasma-theme/links', 'POST', { type: 'link', scope: 'dashboard', label: 'QA probe link', url: '/store' }, adminToken);
    check('valid link is created', validLink.status === 201, `status ${validLink.status}`);
    if (validLink.status === 201) created.links.push(validLink.json.link.id);

    // D4. Mass assignment: an explicit id / timestamps must not be honored
    const mass = await admin.mutate('/api/admin/extensions/plasma-theme/announcements', 'POST', { ...base, id: 1, created_at: '2000-01-01T00:00:00Z', order: 5, title: 'mass', text: 'x' }, adminToken);
    const massId = mass.json?.data?.id;
    check('mass assignment ignored (id/timestamps not taken from the body)', mass.status === 201 && massId !== 1 && mass.json?.data?.created_at !== '2000-01-01T00:00:00Z', `status ${mass.status} id ${massId}`);
    if (mass.status === 201) created.announcements.push(massId);

    // D5. Missing ids → 404, not 500
    for (const [method, path] of [['DELETE', '/api/admin/extensions/plasma-theme/announcements/999999'], ['PUT', '/api/admin/extensions/plasma-theme/announcements/999999'], ['DELETE', '/api/admin/extensions/plasma-theme/links/999999'], ['DELETE', '/api/admin/extensions/plasma-theme/oauth/999999']]) {
        const response = await admin.mutate(path, method, { ...base, title: 'x' }, adminToken);
        check(`${method} ${path} → 404`, response.status === 404, `status ${response.status}`);
    }

    // D6. OAuth provider: secret never returned; redirect carries state + public client id only
    const secret = `QA-SECRET-${Date.now()}`;
    const provider = await admin.mutate('/api/admin/extensions/plasma-theme/oauth', 'POST', { provider_type: 'discord', client_id: 'qa-client-id', client_secret: secret, enabled: true }, adminToken);
    check('OAuth provider created without echoing the secret', provider.status === 201 && !provider.text.includes(secret), `status ${provider.status}`);
    if (provider.status === 201) created.oauth.push(provider.json.data.id);
    const providedList = await admin.request('/api/admin/extensions/plasma-theme/oauth');
    check('OAuth provider list masks the secret', !providedList.text.includes(secret) && (providedList.json?.data ?? []).some((entry) => entry.has_client_secret === true), 'has_client_secret flag expected');
    const redirect = await admin.request('/plasma/oauth/discord', { accept: 'text/html' });
    const location = redirect.headers.get('location') ?? '';
    let redirectOk = false;
    let state = '';
    try {
        const url = new URL(location);
        state = url.searchParams.get('state') ?? '';
        redirectOk = url.origin === 'https://discord.com' && url.searchParams.get('client_id') === 'qa-client-id' && state.length >= 16 && !location.includes(secret);
    } catch {
        /* not an absolute URL */
    }
    check('OAuth redirect: 302 to the provider with client_id, redirect_uri and a random state (no secret)', redirect.status === 302 && redirectOk, `status ${redirect.status} → ${location.slice(0, 90)}`);
    const callback = await admin.request(`/plasma/oauth/discord/callback?code=attacker-code&state=wrong-${state.slice(0, 4)}`, { accept: 'text/html' });
    check('OAuth callback with a wrong state is rejected (no login)', callback.status === 302 && /oauth_error=/.test(callback.headers.get('location') ?? '') && /\/(auth|account)\//.test(callback.headers.get('location') ?? ''), `status ${callback.status} → ${callback.headers.get('location') ?? ''}`);

    // D7. Provider secret setting: written, never returned; unknown keys are ignored
    const settingSecret = `QA-SETTING-SECRET-${Date.now()}`;
    const patch = await admin.mutate('/api/admin/extensions/plasma-theme/settings', 'PATCH', { settings: { billing_api_key: settingSecret } }, adminToken);
    check('secret setting accepted without being echoed', patch.status === 200 && !patch.text.includes(settingSecret), `status ${patch.status}`);
    const readBack = await admin.request('/api/admin/extensions/plasma-theme/settings');
    check('secret setting never returned by GET', readBack.status === 200 && !readBack.text.includes(settingSecret), `status ${readBack.status}`);
    // Panel patch: unknown setting keys are rejected instead of silently ignored.
    const unknown = await admin.mutate('/api/admin/extensions/plasma-theme/settings', 'PATCH', { settings: { qa_not_a_setting: 'x' } }, adminToken);
    check(
        'unknown extension setting key rejected with 422',
        unknown.status === 422 && /Unknown settings/i.test(unknown.text),
        `status ${unknown.status} ${unknown.json?.errors?.[0]?.detail ?? ''}`
    );
    const unknownTheme = await admin.mutate('/api/admin/themes/plasma-theme/settings', 'PATCH', { settings: { qa_not_a_theme_setting: 'x' } }, adminToken);
    check(
        'unknown theme setting key rejected with 422',
        unknownTheme.status === 422 && /Unknown settings/i.test(unknownTheme.text),
        `status ${unknownTheme.status} ${unknownTheme.json?.errors?.[0]?.detail ?? ''}`
    );

    // D8. Egg image upload: SVG (script) and HTML disguised as PNG are refused
    const eggList = await admin.request('/api/admin/extensions/plasma-theme/egg-images');
    const eggId = eggList.json?.data?.[0]?.id;
    if (eggId === undefined) {
        warn('No egg available for the upload probe');
    } else {
        const form = (name, content, type) => {
            const boundary = '----plasmaQaBoundary';
            const body = Buffer.concat([
                Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: ${type}\r\n\r\n`),
                Buffer.from(content),
                Buffer.from(`\r\n--${boundary}--\r\n`),
            ]);
            return { body, type: `multipart/form-data; boundary=${boundary}` };
        };
        for (const [name, content, type] of [
            ['x.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'image/svg+xml'],
            ['x.png', '<html><script>alert(1)</script></html>', 'image/png'],
            ['big.png', `\x89PNG\r\n\x1a\n${'\0'.repeat(2049 * 1024)}`, 'image/png'],
        ]) {
            const { body, type: contentType } = form(name, content, type);
            const response = await fetch(`${BASE}/api/admin/extensions/plasma-theme/egg-images/${eggId}`, {
                method: 'POST',
                headers: { 'User-Agent': 'plasma-qa-aggressive/1.0', Accept: 'application/json', 'X-CSRF-TOKEN': adminToken, Origin: BASE, Cookie: admin.cookieHeader(), 'Content-Type': contentType },
                body,
            });
            check(`egg image upload refused: ${name}`, response.status === 422, `status ${response.status}`);
        }
        created.image = eggId;
    }

    // D9. Traversal / method tampering on collections
    const putCollection = await admin.mutate('/api/admin/extensions/plasma-theme/announcements', 'PUT', { ...base, title: 'x' }, adminToken);
    check('PUT on the announcements collection is not allowed', [404, 405].includes(putCollection.status), `status ${putCollection.status}`);
    const deleteCollection = await admin.mutate('/api/admin/extensions/plasma-theme/announcements', 'DELETE', undefined, adminToken);
    check('DELETE on the announcements collection is not allowed', [404, 405].includes(deleteCollection.status), `status ${deleteCollection.status}`);
}

// ---------------------------------------------------------------------------------------------
// E. Rate limiting (last: locks the login throttle bucket for ~2 minutes)
// ---------------------------------------------------------------------------------------------
async function rateLimiting() {
    // E1. Registration throttle: 5/min → the 6th is 429 (registration itself is disabled here → 404)
    const guest = new Client();
    const token = await guest.csrf('/auth/login');
    const registerStatuses = [];
    for (let index = 0; index < 7; index++) {
        const response = await guest.request('/plasma/register', { method: 'POST', headers: { 'X-CSRF-TOKEN': token, Origin: BASE }, body: { email: '', username: '', password: '', password_confirmation: '' } });
        registerStatuses.push(response.status);
    }
    report.observations.registerStatuses = registerStatuses;
    check('registration rate limit: 6th request in a minute → 429', registerStatuses[5] === 429 && registerStatuses[6] === 429, `statuses ${registerStatuses.join(',')}`);

    // E2. Login lockout: 3 failed attempts, the 4th is blocked (422) — observed on the panel
    const attacker = new Client();
    const csrf = await attacker.csrf('/auth/login');
    const wrongStatuses = [];
    for (let index = 0; index < 4; index++) {
        const response = await attacker.request('/auth/login', { method: 'POST', headers: { 'X-CSRF-TOKEN': csrf, Origin: BASE }, body: { user: adminCredentials().user, password: `wrong-${index}` } });
        wrongStatuses.push(response.status);
    }
    report.observations.loginAttempts = wrongStatuses;
    check('login lockout: 4th failed attempt is blocked (429/422)', [422, 429].includes(wrongStatuses[3]), `statuses ${wrongStatuses.join(',')}`);

    // E2b. Panel patch: the lockout key is `user|ip`, so a different account on the same IP
    // is NOT blocked by the first account's failed attempts.
    const other = new Client();
    const otherCsrf = await other.csrf('/auth/login');
    const otherAttempt = await other.request('/auth/login', {
        method: 'POST',
        headers: { 'X-CSRF-TOKEN': otherCsrf, Origin: BASE },
        body: { user: 'someone-else-qa', password: 'wrong' },
    });
    check('lockout is per account: another account on the same IP is not blocked', otherAttempt.status === 400, `status ${otherAttempt.status}`);

    // E3. X-Forwarded-For must not reset the lockout (it is keyed on the real client IP)
    const spoofed = new Client();
    const spoofedToken = await spoofed.csrf('/auth/login');
    const bypass = await spoofed.request('/auth/login', { method: 'POST', headers: { 'X-CSRF-TOKEN': spoofedToken, Origin: BASE, 'X-Forwarded-For': '203.0.113.77' }, body: { user: adminCredentials().user, password: 'wrong' } });
    check('X-Forwarded-For does not bypass the login lockout', [422, 429].includes(bypass.status), `status ${bypass.status} (400 would mean the throttle follows a spoofed header)`);
    if (bypass.status === 400) warn('Login throttle follows X-Forwarded-For: client IP spoofing bypasses the lockout');
}

// ---------------------------------------------------------------------------------------------
try {
    await anonymousSurface();
    await sessionAndCsrf();
    await authorizationMatrix();
    await inputValidationAndDisclosure();
    if (!SKIP_RATE_LIMIT) await rateLimiting();
} catch (error) {
    fail('probe run', String(error?.stack ?? error));
} finally {
    await cleanup();
}

for (const item of report.warnings) console.log(`WARN ${item.name} — ${item.detail}`);
for (const item of report.failed) console.log(`FAIL ${item.name} — ${item.detail}`);
for (const item of report.observations && Object.keys(report.observations).length > 0 ? [] : []) console.log(item);
console.log(JSON.stringify(report.observations));
mkdirSync('reports/security', { recursive: true });
writeFileSync('reports/security/aggressive.json', `${JSON.stringify(report, null, 2)}\n`);
console.log(
    `\n${report.failed.length === 0 ? 'AGGRESSIVE PROBES PASSED' : `AGGRESSIVE PROBES FAILED (${report.failed.length})`} — ` +
        `${report.passed.length} passed, ${report.failed.length} failed, ${report.warnings.length} warnings — report: reports/security/aggressive.json`
);
process.exit(report.failed.length === 0 ? 0 : 1);
