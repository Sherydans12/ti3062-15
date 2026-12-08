#!/usr/bin/env bash
# Respaldo diario de la base ti3062_15 hacia el volumen cifrado (bd-15).
# Se instala en /usr/local/sbin/respaldo-bd.sh y lo ejecuta cron (07-respaldos.sh).
# Falla (sin escribir nada) si /respaldos no está montado: así nunca se respalda sobre el disco sin cifrar.
# RESPALDOS_BASE y DB_NOMBRE existen solo para pruebas.
set -euo pipefail
umask 077

BASE="${RESPALDOS_BASE:-/respaldos}"
DB="${DB_NOMBRE:-ti3062_15}"
RETENCION_DIAS="${RETENCION_DIAS:-14}"
DESTINO="$BASE/bd"

log() { logger -t respaldo-bd "$*" 2>/dev/null || true; echo "$(date '+%F %T') $*"; }

[[ $EUID -eq 0 ]] || { echo "Ejecuta como root (cron o sudo)." >&2; exit 1; }
if ! mountpoint -q "$BASE"; then
  log "ERROR: $BASE no está montado (volumen cifrado cerrado). No se realizó el respaldo."
  exit 2
fi

install -d -m 700 -o root -g root "$DESTINO"
SELLO="$(date +%Y%m%d-%H%M%S)"
ARCHIVO="$DESTINO/${DB}_${SELLO}.dump"
TMP="$ARCHIVO.parcial"
trap 'rm -f "$TMP"' EXIT

# pg_dump formato custom (comprimido, restaurable de forma selectiva); corre como postgres, la salida la escribe root
INICIO=$(date +%s)
sudo -u postgres pg_dump --format=custom --compress=6 --no-password "$DB" > "$TMP"
# Verificación: el catálogo del dump debe poder leerse
sudo -u postgres pg_restore --list < "$TMP" > /dev/null
mv "$TMP" "$ARCHIVO"
( cd "$DESTINO" && sha256sum "$(basename "$ARCHIVO")" > "$(basename "$ARCHIVO").sha256" )
FIN=$(date +%s)

# Retención
find "$DESTINO" -maxdepth 1 -type f \( -name "${DB}_*.dump" -o -name "${DB}_*.dump.sha256" \) -mtime +"$RETENCION_DIAS" -delete

TAM="$(du -h "$ARCHIVO" | cut -f1)"
log "OK respaldo $(basename "$ARCHIVO") ($TAM) en $((FIN-INICIO)) s; retención ${RETENCION_DIAS} días"
