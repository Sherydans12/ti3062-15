#!/usr/bin/env bash
# Firewall de host (UFW) coherente con los Security Groups.
# Uso:
#   sudo bash 04-ufw.sh web <IP_ADMIN>        # web-15: 22 solo desde tu IP; 80/443 abiertos
#   sudo bash 04-ufw.sh bd  <IP_PRIVADA_WEB>  # bd-15: 22 y 5432 solo desde web-15
set -euo pipefail

ROL="${1:-}"; ORIGEN="${2:-}"
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$ROL" == "web" || "$ROL" == "bd" ]] || { echo "Uso: sudo bash $0 <web|bd> <IP>" >&2; exit 1; }
[[ "$ORIGEN" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || { echo "Indica una IP v4 válida como segundo argumento." >&2; exit 1; }
[[ "$ROL" == "web" || "$ORIGEN" =~ ^10\.15\.1\.[0-9]{1,3}$ ]] || { echo "En bd-15 el origen debe ser la IP privada de web-15 (10.15.1.x)." >&2; exit 1; }

# Origen de la sesión SSH actual (sudo no conserva SSH_CLIENT: se usa "who -m" como respaldo)
CLIENTE="${SSH_CLIENT:-}"; CLIENTE="${CLIENTE%% *}"
[[ -n "$CLIENTE" ]] || CLIENTE="$(who -m 2>/dev/null | sed -n 's/.*(\(.*\)).*/\1/p' || true)"
if [[ -n "$CLIENTE" && "$CLIENTE" != "$ORIGEN" ]]; then
  echo "AVISO: tu sesión SSH actual llega desde $CLIENTE, no desde $ORIGEN." >&2
  read -r -p "Si activas UFW podrías perder el acceso. ¿Continuar? (escribe SI) " r
  [[ "$r" == "SI" ]] || exit 1
fi

ufw --force reset >/dev/null
ufw default deny incoming
ufw default allow outgoing
if [[ "$ROL" == "web" ]]; then
  ufw allow from "$ORIGEN" to any port 22 proto tcp comment 'SSH admin'
  ufw allow 80/tcp comment 'HTTP'
  ufw allow 443/tcp comment 'HTTPS'
else
  ufw allow from "$ORIGEN" to any port 22 proto tcp comment 'SSH desde web-15'
  ufw allow from "$ORIGEN" to any port 5432 proto tcp comment 'PostgreSQL desde web-15'
fi
ufw --force enable
ufw status verbose
