#!/usr/bin/env bash
# Prueba de restauración en bd-15: restaura el último respaldo en una base TEMPORAL, compara filas con la base
# real, mide el tiempo (RTO observado) y elimina la base temporal. No toca la base de producción.
# Uso:  sudo bash restaurar-prueba.sh [archivo.dump]
# RESPALDOS_BASE y DB_NOMBRE existen solo para pruebas.
set -euo pipefail

BASE="${RESPALDOS_BASE:-/respaldos}"
DB="${DB_NOMBRE:-ti3062_15}"
TEMP="restauracion_prueba"
TABLAS="${TABLAS_COMPARAR:-categorias equipos usuarios}"

[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
mountpoint -q "$BASE" || { echo "ERROR: $BASE no está montado. Ejecuta antes: sudo desbloquear-respaldos" >&2; exit 2; }

ARCHIVO="${1:-}"
[[ -n "$ARCHIVO" ]] || ARCHIVO="$(ls -1t "$BASE"/bd/${DB}_*.dump 2>/dev/null | head -1 || true)"
[[ -n "$ARCHIVO" && -f "$ARCHIVO" ]] || { echo "No hay respaldos en $BASE/bd/. Ejecuta antes respaldo-bd.sh." >&2; exit 1; }
echo "Respaldo a restaurar: $ARCHIVO"

echo "==> Integridad (sha256)"
if [[ -f "$ARCHIVO.sha256" ]]; then ( cd "$(dirname "$ARCHIVO")" && sha256sum -c "$(basename "$ARCHIVO").sha256" ); else echo "(sin archivo .sha256)"; fi

psql_pg() { sudo -u postgres psql -v ON_ERROR_STOP=1 -X -q -At "$@"; }
# Si algo falla a mitad (dump dañado, etc.) no debe quedar una base temporal olvidada
trap 'psql_pg -c "DROP DATABASE IF EXISTS $TEMP;" >/dev/null 2>&1 || true' EXIT

INICIO=$(date +%s.%N)
psql_pg -c "DROP DATABASE IF EXISTS $TEMP;"
psql_pg -c "CREATE DATABASE $TEMP TEMPLATE template0 ENCODING 'UTF8';"
echo "==> pg_restore en la base temporal '$TEMP'"
sudo -u postgres pg_restore --no-password --dbname="$TEMP" --exit-on-error < "$ARCHIVO"
FIN=$(date +%s.%N)

echo "==> Comparación de filas (original vs restaurada)"
ESTADO=0
printf '%-14s %10s %10s  %s\n' tabla original restaurada resultado
for t in $TABLAS; do
  a="$(psql_pg -d "$DB"   -c "SELECT count(*) FROM $t;")"
  b="$(psql_pg -d "$TEMP" -c "SELECT count(*) FROM $t;")"
  if [[ "$a" == "$b" ]]; then r=OK; else r=DIFERENTE; ESTADO=1; fi
  printf '%-14s %10s %10s  %s\n' "$t" "$a" "$b" "$r"
done

TIEMPO="$(awk -v a="$INICIO" -v b="$FIN" 'BEGIN{printf "%.1f", b-a}')"
echo "==> Tiempo de restauración: ${TIEMPO} s (referencia para el RTO)"

psql_pg -c "DROP DATABASE $TEMP;"
echo "==> Base temporal eliminada."
[[ $ESTADO -eq 0 ]] && echo "RESULTADO: restauración verificada." || { echo "RESULTADO: HAY DIFERENCIAS."; exit 1; }
