#!/usr/bin/env bash
# Abre el volumen cifrado y lo monta en /respaldos (pide la frase de paso).
# Se instala en /usr/local/sbin/desbloquear-respaldos
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
NOMBRE=respaldos
PUNTO=/respaldos
LINEA="$(grep -E "^$NOMBRE[[:space:]]" /etc/crypttab || true)"
[[ -n "$LINEA" ]] || { echo "No hay entrada '$NOMBRE' en /etc/crypttab (¿ejecutaste 06-luks.sh?)." >&2; exit 1; }
FUENTE="$(awk '{print $2}' <<<"$LINEA")"
if [[ "$FUENTE" == UUID=* ]]; then
  FUENTE="$(blkid -U "${FUENTE#UUID=}" || true)"
  [[ -n "$FUENTE" ]] || { echo "No se encuentra el disco cifrado (¿volumen EBS adjunto? revisa: lsblk)." >&2; exit 1; }
fi

if mountpoint -q "$PUNTO"; then echo "$PUNTO ya está montado."; exit 0; fi
[[ -e "/dev/mapper/$NOMBRE" ]] || cryptsetup open "$FUENTE" "$NOMBRE"
mount "/dev/mapper/$NOMBRE" "$PUNTO"
echo "Desbloqueado y montado:"; df -h "$PUNTO" | tail -1
