/*
 * k6 load smoke for the public surface of a deployed panel (QA_BASE_URL).
 * Run:  k6 run -e QA_BASE_URL=https://xxxx.trycloudflare.com perf/k6-smoke.js
 *
 * Thresholds: no failed requests, p95 below 1.5 s for the login page and 800 ms for theme assets,
 * and >= 99 % of checks passing. It only reads public pages, so it is safe against any environment.
 */
import http from 'k6/http';
import { check, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE = (__ENV.QA_BASE_URL || 'http://127.0.0.1:8088').replace(/\/$/, '');
const loginLatency = new Trend('login_page_duration', true);
const assetLatency = new Trend('theme_asset_duration', true);
const loginOk = new Rate('login_page_ok');

export const options = {
    vus: Number(__ENV.K6_VUS || 5),
    duration: __ENV.K6_DURATION || '20s',
    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<1500'],
        checks: ['rate>0.99'],
        login_page_duration: ['p(95)<1500'],
        theme_asset_duration: ['p(95)<800'],
        login_page_ok: ['rate>0.99'],
    },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'max'],
};

export default function () {
    let html = '';
    group('login page', () => {
        const response = http.get(`${BASE}/auth/login`);
        loginLatency.add(response.timings.duration);
        html = response.body || '';
        const ok = check(response, {
            'login status is 200': (r) => r.status === 200,
            'login is the Plasma shell': (r) => (r.body || '').includes('data-theme="plasma-theme"'),
            'login references the theme stylesheet': (r) => /extensions\/plasma-theme\/[a-f0-9]+\/theme\.css/.test(r.body || ''),
        });
        loginOk.add(ok);
    });

    const cssPath = /\/assets\/extensions\/plasma-theme\/[a-f0-9]+\/theme\.css/.exec(html)?.[0];
    const clientPath = /\/assets\/extensions\/plasma-theme\/[a-f0-9]+\/client\.js/.exec(html)?.[0];

    group('theme assets', () => {
        for (const path of [cssPath, clientPath].filter(Boolean)) {
            const response = http.get(`${BASE}${path}`);
            assetLatency.add(response.timings.duration);
            check(response, {
                [`asset ${path.split('/').pop()} is 200`]: (r) => r.status === 200,
                [`asset ${path.split('/').pop()} is not empty`]: (r) => (r.body || '').length > 1000,
            });
        }
    });
}
