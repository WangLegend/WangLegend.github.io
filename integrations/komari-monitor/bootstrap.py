"""Initialize only the fresh loopback Komari instance; never print credentials."""
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import time
import urllib.request
import zipfile

BASE = 'http://127.0.0.1:25774'
PRIVATE = Path('/root/komari-deployment')
PRIVATE.mkdir(mode=0o700, exist_ok=True)
credentials_path = PRIVATE / 'credentials.json'

jar = http.cookiejar.CookieJar()
client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def request(path, data=None):
    body = None if data is None else json.dumps(data).encode()
    req = urllib.request.Request(BASE + path, body, {'Content-Type': 'application/json'})
    with client.open(req, timeout=25) as response:
        return json.load(response)


if credentials_path.exists():
    credentials = json.loads(credentials_path.read_text())
    if credentials.get('client_uuid'):
        raise SystemExit('Already bootstrapped; use the dashboard to manage the existing node.')
else:
    credentials = {'username': 'luxun', 'password': 'Lx9-' + secrets.token_urlsafe(28)}
    credentials_path.write_text(json.dumps(credentials, indent=2))
    credentials_path.chmod(0o600)
    request('/api/install/complete', {
        **credentials, 'sitename': 'Lu Xun VPS',
        'description': 'VPS monitoring', 'metric_dsn': './data/metrics.db',
    })
    time.sleep(3)
request('/api/login', {key: credentials[key] for key in ('username', 'password')})


def rpc(method, params=None):
    result = request('/api/rpc2', {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or {}})
    if 'error' in result:
        raise RuntimeError(f'RPC {method} failed: {result["error"]}')
    return result.get('result')


rpc('admin:editSettings', {
    'private_site': False, 'send_ip_addr_to_guest': False, 'geo_ip_enabled': False,
})

theme_directory = Path('/opt/komari-monitor/data/theme/SAO')
with zipfile.ZipFile('/root/Komari-Theme-SAO-v2.0.2.zip') as archive:
    for entry in archive.infolist():
        target = (theme_directory / entry.filename).resolve()
        if not target.is_relative_to(theme_directory.resolve()):
            raise RuntimeError('Theme archive contains a path outside its directory')
    archive.extractall(theme_directory)
for directory, _, files in os.walk(theme_directory):
    shutil.chown(directory, user='komari', group='komari')
    os.chmod(directory, 0o750)
    for name in files:
        path = Path(directory) / name
        shutil.chown(path, user='komari', group='komari')
        path.chmod(0o640)
request('/api/admin/theme/set?theme=SAO')

node = rpc('admin:addClient', {'name': 'RackNerd · Los Angeles'})
credentials['client_uuid'] = node['uuid']
credentials_path.write_text(json.dumps(credentials, indent=2))
agent_config = Path('/opt/komari-monitor/agent.json')
agent_config.write_text(json.dumps({
    'endpoint': BASE, 'token': node['token'], 'interval': 5,
    'disable_auto_update': True, 'disable_web_ssh': True,
    'exclude_nics': 'lo', 'info_report_interval': 10,
}))
shutil.chown(agent_config, user='komari', group='komari')
agent_config.chmod(0o600)

unit_path = Path('/etc/systemd/system/komari-agent.service')
if unit_path.exists():
    raise SystemExit('Agent service already exists. Refusing to replace it.')
unit_path.write_text('''[Unit]
Description=Komari monitoring agent
After=network-online.target komari.service
Wants=network-online.target

[Service]
User=komari
Group=komari
WorkingDirectory=/opt/komari-monitor
ExecStart=/opt/komari-monitor/komari-agent --config /opt/komari-monitor/agent.json
Environment=GOMEMLIMIT=48MiB
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/komari-monitor
MemoryMax=96M

[Install]
WantedBy=multi-user.target
''')
subprocess.run(['systemctl', 'daemon-reload'], check=True)
subprocess.run(['systemctl', 'enable', '--now', 'komari-agent'], check=True)
print(json.dumps({'initialized': True, 'private_site': False, 'theme': 'SAO',
                  'client_uuid': node['uuid'], 'credentials_file': str(credentials_path)}))
