#!/usr/bin/env node
/*
 * Performance smoke test against a deployed panel (QA_BASE_URL, default http://127.0.0.1:8088).
 *
 * Measures the cold login-page budget, the theme bundle budget, and a small sequential load on
 * the login page + theme assets. Any budget miss exits 1 so the CI performance job fails.
 * No dependency: Node 22+ global fetch.
 */
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = (process.env.QA_BASE_URL ?? 'http://127.0.0.1:8088').replace(/\/$/, '');
const WARMUP = Number(process.env.QA_WARMUP ?? 5);
const RUNS = Number(process.env.QA_RUNS ?? 30);

/** Budgets (ms / bytes). */
const BUDGET = {
    loginP95: 1500,
    loginMax: 4000,
    assetP95: 800,
    cssBytes: 900 * 1024,
    clientBytes: 160 * 1024,
    errors: 0,
};

const stats = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const at = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
    return { min: sorted[0], p50: at(50), p95: at(95), max: sorted[sorted.length - 1], mean: values.reduce((a, b) => a + b, 0) / values.length };
};

async function timed(url) {
    const start = performance.now();
    const response = await fetch(url, { redirect: 'manual' });
    const body = await response.arrayBuffer();
    return { ms: performance.now() - start, status: response.status, bytes: body.byteLength };
}

const results = { base: BASE, time: new Date().toISOString(), budgets: BUDGET, checks: [], failures: [] };
const check = (name, ok, detail) => {
    results.checks.push({ name, ok, detail });
    if (!ok) results.failures.push(`${name}: ${detail}`);
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`);
};

const login = await timed(`${BASE}/auth/login`);
const html = await (await fetch(`${BASE}/auth/login`)).text();
const cssPath = /\/assets\/extensions\/plasma-theme\/[a-f0-9]+\/theme\.css/.exec(html)?.[0];
const clientPath = /\/assets\/extensions\/plasma-theme\/[a-f0-9]+\/client\.js/.exec(html)?.[0];

check('login returns 200', login.status === 200, `status ${login.status}`);
check('login page is the themed shell', html.includes('data-theme="plasma-theme"'), `html ${login.bytes} B`);
check('theme stylesheet is referenced', Boolean(cssPath), cssPath ?? 'missing');
check('theme client bundle is referenced', Boolean(clientPath), clientPath ?? 'missing');

if (cssPath && clientPath) {
    const css = await timed(`${BASE}${cssPath}`);
    const client = await timed(`${BASE}${clientPath}`);
    check('theme.css 200', css.status === 200, `${css.status} ${css.bytes} B`);
    check('client.js 200', client.status === 200, `${client.status} ${client.bytes} B`);
    check('theme.css within byte budget', css.bytes <= BUDGET.cssBytes, `${css.bytes} <= ${BUDGET.cssBytes}`);
    check('client.js within byte budget', client.bytes <= BUDGET.clientBytes, `${client.bytes} <= ${BUDGET.clientBytes}`);

    for (let i = 0; i < WARMUP; i++) await timed(`${BASE}/auth/login`);

    const loginTimes = [];
    const assetTimes = [];
    let errors = 0;
    for (let i = 0; i < RUNS; i++) {
        const a = await timed(`${BASE}/auth/login`);
        const b = await timed(`${BASE}${cssPath}`);
        const c = await timed(`${BASE}${clientPath}`);
        loginTimes.push(a.ms);
        assetTimes.push(b.ms + c.ms);
        if (a.status !== 200 || b.status !== 200 || c.status !== 200) errors++;
    }
    const loginStats = stats(loginTimes);
    const assetStats = stats(assetTimes);
    results.stats = { login: loginStats, themeAssets: assetStats, runs: RUNS, errors };
    check('login p95 within budget', loginStats.p95 <= BUDGET.loginP95, `p95 ${loginStats.p95.toFixed(1)} ms <= ${BUDGET.loginP95}`);
    check('login max within budget', loginStats.max <= BUDGET.loginMax, `max ${loginStats.max.toFixed(1)} ms <= ${BUDGET.loginMax}`);
    check('theme assets p95 within budget', assetStats.p95 <= BUDGET.assetP95, `p95 ${assetStats.p95.toFixed(1)} ms <= ${BUDGET.assetP95}`);
    check('no request errors during the run', errors <= BUDGET.errors, `${errors} errors in ${RUNS} iterations`);
}

mkdirSync('reports/perf', { recursive: true });
writeFileSync('reports/perf/smoke.json', `${JSON.stringify(results, null, 2)}\n`);
console.log(`\n${results.failures.length === 0 ? 'PERF SMOKE PASSED' : `PERF SMOKE FAILED (${results.failures.length})`} — report: reports/perf/smoke.json`);
process.exit(results.failures.length === 0 ? 0 : 1);
