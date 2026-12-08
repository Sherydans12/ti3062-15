#!/usr/bin/env bash
# Instala Nginx + PHP-FPM y despliega la aplicación en web-15 (subred pública 10.15.1.0/24).
# Uso:  sudo ./deploy/setup-web.sh <IP_PRIVADA_DE_BD_15>      (ej. 10.15.2.40)
set -euo pipefail

BD_IP="${1:-}"
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$BD_IP" =~ ^10\.15\.2\.[0-9]{1,3}$ ]] || { echo "Uso: sudo $0 <IP privada de bd-15 en 10.15.2.0/24>" >&2; exit 1; }

DIR="$(cd "$(dirname "$0")/.." && pwd)"
export DEBIAN_FRONTEND=noninteractive

echo "==> Instalando paquetes"
apt-get update -y
apt-get install -y nginx php-fpm php-pgsql php-mbstring openssl

PHPVER="$(php -r 'echo PHP_MAJOR_VERSION . "." . PHP_MINOR_VERSION;')"
SOCK="/run/php/php${PHPVER}-fpm.sock"
[[ -d "/etc/php/${PHPVER}/fpm/conf.d" ]] || { echo "No se encontró PHP-FPM ${PHPVER}." >&2; exit 1; }

echo "==> Copiando la aplicación a /var/www/ti3062-15 (propietario root, solo lectura para www-data)"
install -d -m 755 /var/www/ti3062-15
rm -rf /var/www/ti3062-15/public /var/www/ti3062-15/src /var/www/ti3062-15/tools
cp -a "${DIR}/public" "${DIR}/src" "${DIR}/tools" /var/www/ti3062-15/
chown -R root:root /var/www/ti3062-15
find /var/www/ti3062-15 -type d -exec chmod 755 {} +
find /var/www/ti3062-15 -type f -exec chmod 644 {} +

echo "==> Credenciales de BD fuera del código: /etc/ti3062-15/app.env (root:www-data, modo 640)"
install -d -m 750 -o root -g www-data /etc/ti3062-15
if [[ ! -s /etc/ti3062-15/app.env ]]; then
  read -r -s -p "Contraseña de app15 (contenido de /root/app15.pass en bd-15): " APP_PW; echo
  [[ -n "$APP_PW" ]] || { echo "Contraseña vacía." >&2; exit 1; }
  ( umask 077
    cat > /etc/ti3062-15/app.env <<EOF
DB_HOST=${BD_IP}
DB_PORT=5432
DB_NAME=ti3062_15
DB_USER=app15
DB_PASS=${APP_PW}
DB_SSLMODE=require
EOF
  )
  chown root:www-data /etc/ti3062-15/app.env
  chmod 640 /etc/ti3062-15/app.env
else
  echo "(app.env ya existe; no se modifica)"
fi
unset APP_PW

echo "==> Ajustes de PHP"
cat > "/etc/php/${PHPVER}/fpm/conf.d/90-ti3062-15.ini" <<'EOF'
expose_php = Off
display_errors = Off
log_errors = On
session.use_strict_mode = 1
session.use_only_cookies = 1
session.cookie_httponly = 1
session.cookie_samesite = Lax
session.cookie_secure = 1
EOF

echo "==> Certificado TLS autofirmado (prototipo)"
if [[ ! -s /etc/ssl/certs/ti3062-15.crt ]]; then
  openssl req -x509 -nodes -newkey rsa:2048 -days 90 \
    -keyout /etc/ssl/private/ti3062-15.key -out /etc/ssl/certs/ti3062-15.crt \
    -subj "/CN=web-15" -addext "subjectAltName=DNS:web-15" 2>/dev/null
  chmod 600 /etc/ssl/private/ti3062-15.key
fi

echo "==> Nginx"
sed "s#__PHP_SOCK__#${SOCK}#g" "${DIR}/deploy/nginx-ti3062-15.conf" > /etc/nginx/sites-available/ti3062-15
ln -sf /etc/nginx/sites-available/ti3062-15 /etc/nginx/sites-enabled/ti3062-15
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now "php${PHPVER}-fpm" nginx >/dev/null
systemctl restart "php${PHPVER}-fpm"
systemctl reload nginx

echo
echo "Listo. Comprobaciones:"
echo "  curl -ks https://localhost/estado.php        (debe responder {\"app\":\"ok\",\"bd\":\"ok\"})"
echo "  curl -sI http://localhost/ | head -3         (debe redirigir a HTTPS)"
echo "Crea los usuarios con tools/hash_password.php + sql/03_usuario_ejemplo.sql (ver README)."
