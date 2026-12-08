#!/usr/bin/env bash
# Instala el script de respaldo de la instancia y su tarea diaria de cron.
# Uso:  sudo bash 07-respaldos.sh <web|bd> [--ahora]
# Requiere que /respaldos esté montado (06-luks.sh / desbloquear-respaldos) solo para --ahora.
set -euo pipefail

ROL="${1:-}"; AHORA="${2:-}"
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$ROL" == "web" || "$ROL" == "bd" ]] || { echo "Uso: sudo bash $0 <web|bd> [--ahora]" >&2; exit 1; }

install -m 750 -o root -g root "$AQUI/respaldo-$ROL.sh" "/usr/local/sbin/respaldo-$ROL.sh"
if [[ "$ROL" == "bd" ]]; then
  install -m 750 -o root -g root "$AQUI/restaurar-prueba.sh" /usr/local/sbin/restaurar-prueba.sh
  HORA="30 2"   # 02:30
else
  HORA="45 2"   # 02:45
fi

cat > /etc/cron.d/ti3062-15-respaldo <<EOF
# Respaldo diario ($ROL-15) hacia el volumen LUKS en /respaldos. Si el volumen está cerrado, el script falla y lo registra.
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
$HORA * * * root /usr/local/sbin/respaldo-$ROL.sh >> /var/log/ti3062-respaldo.log 2>&1
EOF
chmod 644 /etc/cron.d/ti3062-15-respaldo
touch /var/log/ti3062-respaldo.log; chmod 640 /var/log/ti3062-respaldo.log

echo "Tarea instalada:"; cat /etc/cron.d/ti3062-15-respaldo
if [[ "$AHORA" == "--ahora" ]]; then
  echo "==> Ejecutando un respaldo ahora"
  "/usr/local/sbin/respaldo-$ROL.sh"
  ls -lh "/respaldos/$ROL"* 2>/dev/null || ls -lh /respaldos/*
fi
