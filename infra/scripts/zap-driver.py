#!/usr/bin/env python3
"""Drive the OWASP ZAP daemon (container, host network) for baseline + active scans of the QA panel.

Env: ZAP_URL (http://127.0.0.1:8090), ZAP_API_KEY (qa-zap-key), ZAP_TARGET (http://127.0.0.1:8088),
ZAP_MODE (public|auth), ZAP_REPORT_DIR (reports/zap). See infra/scripts/zap-scan.sh.
"""
import json
import os
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

ZAP = os.environ.get('ZAP_URL', 'http://127.0.0.1:8090')
KEY = os.environ.get('ZAP_API_KEY', 'qa-zap-key')
TARGET = os.environ.get('ZAP_TARGET', 'http://127.0.0.1:8088').rstrip('/')
MODE = os.environ.get('ZAP_MODE', 'public')
OUT = Path(os.environ.get('ZAP_REPORT_DIR', 'reports/zap'))
OUT.mkdir(parents=True, exist_ok=True)


def api(path, **params):
    params['apikey'] = KEY
    url = f'{ZAP}{path}?{urllib.parse.urlencode(params)}'
    with urllib.request.urlopen(url, timeout=120) as response:
        return json.loads(response.read().decode() or '{}')


def access(url):
    try:
        api('/JSON/core/action/accessUrl', url=url, followRedirects='true')
    except Exception as error:  # noqa: BLE001 - best-effort seeding
        print('access failed', url, error)


if MODE == 'public':
    urls = [
        f'{TARGET}/auth/login', f'{TARGET}/auth/password', f'{TARGET}/plasma/gallery',
        f'{TARGET}/plasma/oauth/providers', f'{TARGET}/plasma/oauth/github',
        f'{TARGET}/api/client/account', f'{TARGET}/.env', f'{TARGET}/composer.json',
        f'{TARGET}/.git/config', f'{TARGET}/server-status',
    ]
    seed = f'{TARGET}/auth/login'
    spider = True
else:
    urls = [
        f'{TARGET}/', f'{TARGET}/panel', f'{TARGET}/panel/plasma', f'{TARGET}/account',
        f'{TARGET}/api/admin/extensions/plasma-theme/announcements',
        f'{TARGET}/api/admin/extensions/plasma-theme/links',
        f'{TARGET}/api/admin/extensions/plasma-theme/oauth',
        f'{TARGET}/api/admin/extensions/plasma-theme/egg-images',
        f'{TARGET}/api/admin/themes/plasma-theme/settings',
        f'{TARGET}/api/admin/extensions/plasma-theme/settings',
        f'{TARGET}/api/admin/servers', f'{TARGET}/api/admin/users',
    ]
    seed = f'{TARGET}/'
    spider = False

for url in urls:
    access(url)

if spider:
    scan_id = api('/JSON/spider/action/scan', url=seed, maxChildren='20', recurse='true', subtreeOnly='true')['scan']
    print('spider', scan_id)
    for _ in range(40):
        time.sleep(2)
        if int(api('/JSON/spider/view/status', scanId=scan_id)['status']) >= 100:
            break
    print('spider done; urls:', len(api('/JSON/spider/view/results', scanId=scan_id)['results']))

scan_id = api('/JSON/ascan/action/scan', url=seed, recurse='true', inScopeOnly='false', scanPolicyName='Default Policy')['scan']
print('ascan', scan_id, 'mode', MODE)
limit = int(os.environ.get('ZAP_ASCAN_SECONDS', '240' if MODE == 'public' else '180'))
started = time.time()
while time.time() - started < limit:
    time.sleep(5)
    if int(api('/JSON/ascan/view/status', scanId=scan_id)['status']) >= 100:
        break
status = api('/JSON/ascan/view/status', scanId=scan_id)['status']
print('ascan status', status, 'elapsed', round(time.time() - started))

alerts = api('/JSON/core/view/alerts', baseurl=TARGET, start='0', count='500').get('alerts', [])
(OUT / f'{MODE}-alerts.json').write_text(json.dumps(alerts, indent=2))
(OUT / f'{MODE}-summary.json').write_text(json.dumps({
    'mode': MODE,
    'target': TARGET,
    'count': len(alerts),
    'byRisk': dict(Counter(alert.get('risk') for alert in alerts)),
    'byRiskAndName': [
        {'risk': risk, 'name': name, 'count': count}
        for (risk, name), count in Counter((a.get('risk'), a.get('name')) for a in alerts).most_common()
    ],
}, indent=2))

print('alerts:', len(alerts))
for alert in sorted(alerts, key=lambda a: {'High': 0, 'Medium': 1, 'Low': 2, 'Informational': 3}.get(a.get('risk'), 9)):
    print(f"  [{alert.get('risk')}/{alert.get('confidence')}] {alert.get('pluginId')} {alert.get('name')} — {alert.get('url', '')[:100]}")
