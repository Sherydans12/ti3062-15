#!/usr/bin/env bash
# Paso base en cada instancia: hostname visible en el prompt y paquetes necesarios.
# Uso:  sudo bash 00-base.sh <web|bd>
# En bd-15 ejecútalo MIENTRAS la salida temporal a Internet (NAT) está activa.
set -euo pipefail

ROL="${1:-}"
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$ROL" == "web" || "$ROL" == "bd" ]] || { echo "Uso: sudo bash $0 <web|bd>" >&2; exit 1; }
HOST="${ROL}-15"

echo "==> Hostname ${HOST} (visible en todas las capturas de terminal)"
hostnamectl set-hostname "${HOST}" || echo "(hostnamectl no disponible)"
mkdir -p /etc/cloud/cloud.cfg.d
echo 'preserve_hostname: true' > /etc/cloud/cloud.cfg.d/99-ti3062-hostname.cfg
grep -q "127.0.1.1 ${HOST}" /etc/hosts || echo "127.0.1.1 ${HOST}" >> /etc/hosts

echo "==> Paquetes (requiere Internet o salida temporal)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y git ufw auditd libpam-google-authenticator cryptsetup chrony acl
# El cliente psql en web-15 se usa en la prueba P3 (conexión web -> BD)
[[ "$ROL" == "web" ]] && apt-get install -y postgresql-client || true

echo "==> Sincronización horaria (el TOTP depende del reloj; Amazon Time Sync funciona sin Internet)"
if [[ -f /etc/chrony/chrony.conf ]] && ! grep -rqs '169\.254\.169\.123' /etc/chrony; then
  echo 'server 169.254.169.123 prefer iburst minpoll 4 maxpoll 4' >> /etc/chrony/chrony.conf
fi
systemctl enable chrony >/dev/null 2>&1 || true
systemctl restart chrony >/dev/null 2>&1 || true
sleep 2
chronyc sources 2>/dev/null | head -8 || true

echo
echo "Listo. Cierra la sesión y vuelve a entrar: el prompt debe mostrar @${HOST}."
