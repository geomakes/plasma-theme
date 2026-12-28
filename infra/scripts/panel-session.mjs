#!/usr/bin/env node
/*
 * Prints shell exports with an authenticated admin session (cookie header + CSRF token) for the
 * ZAP replacer:  eval "$(node infra/scripts/panel-session.mjs)"
 * Credentials: E2E_USER/E2E_PASSWORD or infra/qa-admin.credentials, else the Compose QA account.
 */
import { readFileSync } from 'node:fs';

const BASE = (process.env.QA_BASE_URL ?? 'http://127.0.0.1:8088').replace(/\/$/, '');
let user = process.env.E2E_USER ?? 'qa-admin';
let password = process.env.E2E_PASSWORD ?? 'Qa-Panel-Pass-123!';
try {
    const text = readFileSync(process.env.E2E_CREDENTIALS_FILE ?? 'infra/qa-admin.credentials', 'utf8');
    const pick = (key) => new RegExp(`^${key}=(.+)$`, 'm').exec(text)?.[1]?.trim();
    user = pick('USERNAME') ?? user;
    password = pick('PASSWORD') ?? password;
} catch {
    /* Compose defaults */
}

const cookies = new Map();
const absorb = (response) => {
    for (const raw of response.headers.getSetCookie?.() ?? []) {
        const [pair] = raw.split(';');
        const at = pair.indexOf('=');
        cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
};
const cookieHeader = () => [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
const csrfOf = (html) => /name="csrf-token" content="([^"]+)"/.exec(html)?.[1] ?? '';

const loginPage = await fetch(`${BASE}/auth/login`, { headers: { Accept: 'text/html' } });
absorb(loginPage);
const loginToken = csrfOf(await loginPage.text());
const login = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': loginToken, Cookie: cookieHeader() },
    body: JSON.stringify({ user, password }),
});
absorb(login);
if (login.status !== 200) {
    console.error(`login failed: ${login.status}`);
    process.exit(1);
}
const shell = await fetch(`${BASE}/`, { headers: { Accept: 'text/html', Cookie: cookieHeader() } });
absorb(shell);
const csrf = csrfOf(await shell.text());
console.log(`export ZAP_COOKIE='${cookieHeader().replaceAll("'", "'\\''")}'`);
console.log(`export ZAP_CSRF='${csrf}'`);
