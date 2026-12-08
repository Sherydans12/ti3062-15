#!/usr/bin/env bash
# Prepara PostgreSQL en bd-15 (subred privada 10.15.2.0/24).
# Uso:  sudo ./deploy/setup-bd.sh <IP_PRIVADA_DE_WEB_15>      (ej. 10.15.1.25)
#
# Requiere salida temporal a Internet SOLO para "apt-get install" (NAT o ruta transitoria).
# Después de instalar, retire esa salida y compruebe el aislamiento (prueba P4).
set -euo pipefail

WEB_IP="${1:-}"
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$WEB_IP" =~ ^10\.15\.1\.[0-9]{1,3}$ ]] || { echo "Uso: sudo $0 <IP privada de web-15 en 10.15.1.0/24>" >&2; exit 1; }

BD_IP="$(hostname -I | tr ' ' '\n' | grep -E '^10\.15\.2\.' | head -1 || true)"
[[ -n "$BD_IP" ]] || { echo "No se encontró una IP 10.15.2.x en este equipo (¿es bd-15?)." >&2; exit 1; }

DIR="$(cd "$(dirname "$0")/.." && pwd)"
export DEBIAN_FRONTEND=noninteractive

echo "==> Instalando PostgreSQL (requiere salida temporal a Internet)"
apt-get update -y
apt-get install -y postgresql openssl

PGVER="$(ls /etc/postgresql | sort -V | tail -1)"
CONF="/etc/postgresql/${PGVER}/main"
PSQL=(runuser -u postgres -- psql -v ON_ERROR_STOP=1 -X -q)

echo "==> Configurando escucha solo en localhost y ${BD_IP}"
cat > "${CONF}/conf.d/90-ti3062-15.conf" <<EOF
# ti3062-15: generado por deploy/setup-bd.sh
listen_addresses = 'localhost,${BD_IP}'
password_encryption = scram-sha-256
ssl = on
log_connections = on
log_disconnections = on
EOF

echo "==> Autorizando únicamente a app15 desde ${WEB_IP}/32, por TLS"
if ! grep -q 'ti3062-15' "${CONF}/pg_hba.conf"; then
  cat >> "${CONF}/pg_hba.conf" <<EOF

# ti3062-15: unico origen permitido para la aplicacion web
hostssl ti3062_15 app15 ${WEB_IP}/32 scram-sha-256
EOF
fi
systemctl restart postgresql
systemctl enable postgresql >/dev/null

echo "==> Contraseña del usuario de aplicación (se guarda solo en /root/app15.pass, modo 600)"
if [[ ! -s /root/app15.pass ]]; then
  ( umask 077; openssl rand -hex 24 > /root/app15.pass )
fi
APP_PW="$(cat /root/app15.pass)"

echo "==> Roles y base de datos"
"${PSQL[@]}" <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ti3062_owner') THEN CREATE ROLE ti3062_owner NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app15') THEN
    CREATE ROLE app15 LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END \$\$;
ALTER ROLE app15 PASSWORD '${APP_PW}';
SQL
"${PSQL[@]}" <<'SQL'
SELECT 'CREATE DATABASE ti3062_15 OWNER ti3062_owner ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ti3062_15')\gexec
SQL

echo "==> Esquema y permisos mínimos"
"${PSQL[@]}" -d ti3062_15 < "${DIR}/sql/01_esquema.sql"
"${PSQL[@]}" -d ti3062_15 < "${DIR}/sql/02_permisos.sql"

echo
echo "Listo. Verificación rápida:"
"${PSQL[@]}" -d ti3062_15 -c "\du app15" -c "\dt"
echo
echo "Siguiente paso: copiar la contraseña de app15 a web-15 (cat /root/app15.pass) y ejecutar deploy/setup-web.sh."
echo "No pegues la contraseña en el repositorio, en capturas ni en chats."
