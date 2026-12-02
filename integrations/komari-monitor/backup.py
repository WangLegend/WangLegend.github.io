"""Create SQLite online backups without stopping monitoring or the proxy."""
from datetime import datetime, timezone
from pathlib import Path
import shutil
import sqlite3
import tarfile

root = Path('/root/komari-deployment')
target = root / ('backup-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ'))
target.mkdir(mode=0o700)
data = target / 'data'
data.mkdir(mode=0o700)
for name in ('komari.db', 'metrics.db'):
    with sqlite3.connect(f'file:/opt/komari-monitor/data/{name}?mode=ro', uri=True) as source:
        with sqlite3.connect(data / name) as destination:
            source.backup(destination)
            if destination.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise RuntimeError(f'Integrity check failed: {name}')
shutil.copytree('/opt/komari-monitor/data/theme', data / 'theme')
for source in ('/opt/komari-monitor/agent.json', '/etc/systemd/system/komari.service',
               '/etc/systemd/system/komari-agent.service', '/etc/nginx/sites-available/komari',
               '/etc/cron.daily/komari-nginx-certificate', '/root/komari-deployment/credentials.json'):
    original = Path(source)
    destination = target / original.relative_to('/')
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(original, destination)
archive = target.with_suffix('.tar.gz')
with tarfile.open(archive, 'w:gz') as bundle:
    bundle.add(target, arcname=target.name)
archive.chmod(0o600)
print(archive)
