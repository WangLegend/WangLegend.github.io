#!/bin/sh
# Read-only checks. Run on the target VPS before installing anything.
set -eu
printf '\n[identity]\n'
id
uname -m
cat /etc/os-release
printf '\n[resources]\n'
free -m
df -h /
printf '\n[listeners]\n'
ss -lnt
printf '\n[existing services]\n'
for unit in x-ui xray nginx caddy komari komari-agent; do
  printf '%s: ' "$unit"
  systemctl is-active "$unit" || true
done
printf '\n[tools]\n'
for tool in curl python3 sqlite3 openssl tar unzip; do
  command -v "$tool" || true
done
printf '\n[existing monitoring files]\n'
for location in /opt/komari /opt/komari-monitor /etc/systemd/system/komari.service /etc/systemd/system/komari-agent.service; do
  if [ -e "$location" ]; then ls -ld "$location"; fi
done
