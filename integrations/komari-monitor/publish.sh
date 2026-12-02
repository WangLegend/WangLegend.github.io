#!/bin/sh
set -eu
umask 077
test -r /root/cert/83047295.xyz/fullchain.pem
test -r /root/cert/83047295.xyz/privkey.pem
if ss -lnt | awk '{print $4}' | grep -q ':2053$'; then
  echo 'Port 2053 is in use; inspect before retrying.' >&2
  exit 1
fi
# nginx was absent at preflight; preserve its package default before disabling it.
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends nginx-light
if [ -L /etc/nginx/sites-enabled/default ]; then
  mv /etc/nginx/sites-enabled/default /root/komari-deployment/nginx-default.disabled
fi
cat > /etc/nginx/sites-available/komari <<'NGINX'
map $http_upgrade $komari_connection_upgrade {
    default upgrade;
    '' close;
}
server {
    listen 2053 ssl http2;
    listen [::]:2053 ssl http2;
    server_name 83047295.xyz;
    ssl_certificate /root/cert/83047295.xyz/fullchain.pem;
    ssl_certificate_key /root/cert/83047295.xyz/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    client_max_body_size 16m;
    location / {
        proxy_pass http://127.0.0.1:25774;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $komari_connection_upgrade;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
    }
}
NGINX
ln -s /etc/nginx/sites-available/komari /etc/nginx/sites-enabled/komari
nginx -t
systemctl enable nginx
systemctl reload nginx
# Re-read renewed certificate files daily without changing existing acme.sh hooks.
cat > /etc/cron.daily/komari-nginx-certificate <<'CRON'
#!/bin/sh
set -eu
if systemctl is-active --quiet nginx; then
    /usr/sbin/nginx -t -q && systemctl reload nginx
fi
CRON
chmod 755 /etc/cron.daily/komari-nginx-certificate
curl --fail --silent --resolve 83047295.xyz:2053:127.0.0.1 https://83047295.xyz:2053/api/public
systemctl is-active x-ui komari komari-agent nginx
