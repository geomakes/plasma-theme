/*
 * k6 authenticated API smoke for the Plasma theme endpoints.
 *
 * Every VU signs in once (k6 keeps the session cookie per VU; the panel throttles POST /auth/login
 * to 10/min per IP, so keep K6_VUS low) and then reads the theme admin APIs, the dashboard shell
 * and `/plasma/gallery` for the duration. Thresholds mirror perf/k6-smoke.js.
 *
 * Run:  k6 run -e QA_BASE_URL=http://web -e K6_VUS=3 -e K6_DURATION=15s perf/k6-api.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE = (__ENV.QA_BASE_URL || 'http://127.0.0.1:8088').replace(/\/$/, '');
const USER = __ENV.QA_ADMIN_USER || 'qa-admin';
const PASS = __ENV.QA_ADMIN_PASS || 'Qa-Panel-Pass-123!';

const loginLatency = new Trend('login_flow_duration', true);
const apiLatency = new Trend('theme_api_duration', true);
const loginOk = new Rate('login_flow_ok');

// The panel rate-limits the admin API per user (`http.rate_limit.admin` per minute), so the default
// scenario stays well inside that budget: 2 VUs, 10 s, 4 admin + 2 public requests per iteration.
export const options = {
    scenarios: {
        api: {
            executor: 'constant-vus',
            vus: Number(__ENV.K6_VUS || 2),
            duration: __ENV.K6_DURATION || '10s',
        },
    },
    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<1500'],
        checks: ['rate>0.99'],
        login_flow_duration: ['p(95)<3000'],
        theme_api_duration: ['p(95)<1000'],
        login_flow_ok: ['rate>0.99'],
    },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'max'],
};

// Per-VU state: each VU signs in on its first iteration. k6 resets the VU cookie jar between
// iterations, so the login cookies are kept in `sessionCookie` and sent explicitly.
let signedIn = false;
let sessionCookie = '';

function cookieHeaderFromJar() {
    const cookies = http.cookieJar().cookiesForURL(BASE);
    return Object.entries(cookies)
        .map(([name, value]) => `${name}=${Array.isArray(value) ? value[0] : value}`)
        .join('; ');
}

function signIn() {
    const started = Date.now();
    const page = http.get(`${BASE}/auth/login`, { headers: { Accept: 'text/html' } });
    const token = /name="csrf-token" content="([^"]+)"/.exec(page.body || '')?.[1] ?? '';
    const response = http.post(`${BASE}/auth/login`, JSON.stringify({ user: USER, password: PASS }), {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': token },
    });
    loginLatency.add(Date.now() - started);
    let complete = false;
    try {
        complete = response.json('data.complete') === true;
    } catch {
        complete = false;
    }
    const ok = check(response, { 'login succeeds': (r) => r.status === 200 && complete });
    loginOk.add(ok);
    if (ok) sessionCookie = cookieHeaderFromJar();
    signedIn = ok;
}

export default function () {
    if (!signedIn) signIn();

    const paths = [
        '/api/admin/extensions',
        '/api/admin/themes/plasma-theme/settings',
        '/api/admin/extensions/plasma-theme/settings',
        '/api/admin/extensions/plasma-theme/links',
        '/plasma/gallery',
    ];
    for (const path of paths) {
        const started = Date.now();
        const response = http.get(`${BASE}${path}`, { headers: { Accept: 'application/json', Cookie: sessionCookie } });
        apiLatency.add(Date.now() - started);
        check(response, {
            [`${path} is 200`]: (r) => r.status === 200,
        });
    }
    const shell = http.get(`${BASE}/`, { headers: { Accept: 'text/html', Cookie: sessionCookie } });
    check(shell, {
        'dashboard shell is the Plasma theme': (r) => r.status === 200 && (r.body || '').includes('data-theme="plasma-theme"'),
    });
    sleep(0.75);
}
