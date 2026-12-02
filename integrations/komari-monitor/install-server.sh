#!/bin/sh
set -eu
umask 077
test "$(id -u)" = 0
test "$(uname -m)" = x86_64
test ! -e /opt/komari-monitor
test ! -e /etc/systemd/system/komari.service
if ss -lnt | awk '{print $4}' | grep -q ':25774$'; then
  echo 'Port 25774 is already used; stopped without installation.' >&2
  exit 1
fi
printf '%s  %s\n' dab1a00dd273fc741795e18a2fdf4fe1b3b057478110911084abbe6929829bb2 /root/komari-linux-amd64 | sha256sum -c -
printf '%s  %s\n' 8edd948cc99119a925bd3b69d31535357a7f76c15ec277cabe6bd0b1668b01fa /root/komari-agent-linux-amd64 | sha256sum -c -
printf '%s  %s\n' e4dcb59e2fe436a044411344b20813e720486b4a761a85b2269c644377bb40b5 /root/Komari-Theme-SAO-v2.0.2.zip | sha256sum -c -
backup_dir="/root/komari-before-install-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -m 700 "$backup_dir"
if [ -f /etc/x-ui/x-ui.db ]; then
  python3 - "$backup_dir/x-ui.db" <<'PY'
import sqlite3,sys
with sqlite3.connect('file:/etc/x-ui/x-ui.db?mode=ro',uri=True) as source:
    with sqlite3.connect(sys.argv[1]) as destination:
        source.backup(destination)
PY
fi
systemctl is-active x-ui > "$backup_dir/x-ui-status.txt" || true
ss -lnt > "$backup_dir/listeners.txt"
id komari >/dev/null 2>&1 || useradd --system --home-dir /opt/komari-monitor --shell /usr/sbin/nologin komari
install -d -m 750 -o komari -g komari /opt/komari-monitor
install -d -m 700 -o komari -g komari /opt/komari-monitor/data
install -m 755 -o root -g root /root/komari-linux-amd64 /opt/komari-monitor/komari
install -m 755 -o root -g root /root/komari-agent-linux-amd64 /opt/komari-monitor/komari-agent
cat > /etc/systemd/system/komari.service <<'UNIT'
[Unit]
Description=Komari private monitoring server
After=network.target

[Service]
Type=simple
User=komari
Group=komari
WorkingDirectory=/opt/komari-monitor
ExecStart=/opt/komari-monitor/komari server -l 127.0.0.1:25774
Environment=GOMEMLIMIT=128MiB
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/komari-monitor
MemoryMax=256M

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now komari.service
sleep 2
systemctl is-active komari.service
curl --fail --silent http://127.0.0.1:25774/ -o /dev/null
printf 'Backup directory: %s\n' "$backup_dir"
systemctl is-active x-ui
