#!/usr/bin/env bash
# Respaldo diario de la aplicación y su configuración en web-15 hacia el volumen cifrado.
# Incluye /etc/ti3062-15 (credenciales de la app): por eso solo se guarda dentro del volumen cifrado.
# Se instala en /usr/local/sbin/respaldo-web.sh. RESPALDOS_BASE existe solo para pruebas.
set -euo pipefail
umask 077

BASE="${RESPALDOS_BASE:-/respaldos}"
RETENCION_DIAS="${RETENCION_DIAS:-14}"
DESTINO="$BASE/web"
FUENTES="${WEB_FUENTES:-/var/www/ti3062-15 /etc/nginx /etc/ti3062-15}"

log() { logger -t respaldo-web "$*" 2>/dev/null || true; echo "$(date '+%F %T') $*"; }

[[ $EUID -eq 0 ]] || { echo "Ejecuta como root (cron o sudo)." >&2; exit 1; }
if ! mountpoint -q "$BASE"; then
  log "ERROR: $BASE no está montado (volumen cifrado cerrado). No se realizó el respaldo."
  exit 2
fi

install -d -m 700 -o root -g root "$DESTINO"
ARCHIVO="$DESTINO/web-15_$(date +%Y%m%d-%H%M%S).tar.gz"
TMP="$ARCHIVO.parcial"
trap 'rm -f "$TMP"' EXIT

# Rutas relativas a "/" (así se puede restaurar en un directorio de prueba sin pisar el sistema)
REL=(); for f in $FUENTES; do REL+=("${f#/}"); done
# código 1 de tar = "un archivo cambió mientras se leía": aceptable en un respaldo en caliente
tar --create --gzip --file "$TMP" -C / --ignore-failed-read "${REL[@]}" || [[ $? -eq 1 ]]
tar --list --gzip --file "$TMP" > /dev/null
mv "$TMP" "$ARCHIVO"
( cd "$DESTINO" && sha256sum "$(basename "$ARCHIVO")" > "$(basename "$ARCHIVO").sha256" )
find "$DESTINO" -maxdepth 1 -type f -name 'web-15_*' -mtime +"$RETENCION_DIAS" -delete
log "OK respaldo $(basename "$ARCHIVO") ($(du -h "$ARCHIVO" | cut -f1)); retención ${RETENCION_DIAS} días"
