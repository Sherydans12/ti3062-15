#!/usr/bin/env bash
# Desmonta y cierra el volumen cifrado (los datos quedan ilegibles sin la frase de paso).
# Se instala en /usr/local/sbin/bloquear-respaldos
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
NOMBRE=respaldos
PUNTO=/respaldos
mountpoint -q "$PUNTO" && umount "$PUNTO"
[[ -e "/dev/mapper/$NOMBRE" ]] && cryptsetup close "$NOMBRE"
echo "Volumen cerrado. Estado:"
lsblk -f | grep -iE 'NAME|crypto|respaldos' || true
