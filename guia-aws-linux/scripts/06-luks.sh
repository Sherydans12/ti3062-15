#!/usr/bin/env bash
# Volumen cifrado LUKS2 montado en /respaldos (uno por instancia).
# Uso:  sudo bash 06-luks.sh <dispositivo>        ej.: sudo bash 06-luks.sh /dev/nvme1n1
# - Pide la frase de paso por teclado (no se pasa por argumentos ni queda en el historial).
# - Se niega a formatear un disco con sistema de archivos, montado, o que tenga la raíz.
# - Con noauto: el volumen NO se abre solo al arrancar; tras un reinicio se desbloquea con desbloquear-respaldos.
set -euo pipefail

DEV="${1:-}"
NOMBRE=respaldos
PUNTO=/respaldos
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ -n "$DEV" && -b "$DEV" ]] || { echo "Uso: sudo bash $0 <dispositivo de bloque>. Revisa con: lsblk" >&2; exit 1; }
command -v cryptsetup >/dev/null || { echo "Falta cryptsetup (ejecuta 00-base.sh)." >&2; exit 1; }

# --- Comprobaciones de seguridad: no formatear algo que ya se usa ---
if [[ -n "$(lsblk -nro MOUNTPOINT "$DEV" | tr -d '[:space:]')" ]]; then
  echo "ABORTADO: $DEV (o una partición) está montado. Es el disco del sistema o ya está en uso." >&2; exit 1
fi
if blkid "$DEV" >/dev/null 2>&1 && ! cryptsetup isLuks "$DEV" 2>/dev/null; then
  echo "ABORTADO: $DEV ya tiene una firma de sistema de archivos ($(blkid -o value -s TYPE "$DEV"))." >&2
  echo "Si estás SEGURO de que está vacío: sudo wipefs -a $DEV   y vuelve a ejecutar." >&2; exit 1
fi
if cryptsetup isLuks "$DEV" 2>/dev/null; then
  echo "ABORTADO: $DEV ya es un volumen LUKS. No se vuelve a formatear (perderías los datos)." >&2; exit 1
fi

echo "==> Dispositivo a cifrar:"
lsblk "$DEV"
read -r -p "Se destruirá todo el contenido de $DEV. Escribe SI para continuar: " R
[[ "$R" == "SI" ]] || { echo "Cancelado: no se modificó nada."; exit 1; }

echo "==> LUKS2 (aes-xts-plain64, 512 bits; argon2id con 256 MiB para caber en una t3.micro de 1 GiB)"
echo "    Escribe una frase de paso larga y guárdala en un gestor de contraseñas. SIN ELLA LOS RESPALDOS SON IRRECUPERABLES."
cryptsetup luksFormat --type luks2 --cipher aes-xts-plain64 --key-size 512 --hash sha256 \
  --pbkdf argon2id --pbkdf-memory 262144 --iter-time 2000 --batch-mode --verify-passphrase "$DEV"

UUID="$(cryptsetup luksUUID "$DEV")"
echo "==> Abriendo el volumen y creando ext4"
cryptsetup open "$DEV" "$NOMBRE"
mkfs.ext4 -q -L respaldos "/dev/mapper/$NOMBRE"
install -d -m 700 -o root -g root "$PUNTO"
mount "/dev/mapper/$NOMBRE" "$PUNTO"
chown root:root "$PUNTO"; chmod 700 "$PUNTO"

echo "==> /etc/crypttab y /etc/fstab (noauto/nofail: no bloquea el arranque; el desbloqueo es manual)"
grep -q "^$NOMBRE " /etc/crypttab 2>/dev/null || echo "$NOMBRE UUID=$UUID none luks,noauto" >> /etc/crypttab
grep -q " $PUNTO " /etc/fstab || echo "/dev/mapper/$NOMBRE $PUNTO ext4 noauto,nofail,defaults 0 2" >> /etc/fstab

echo "==> Ayudantes: desbloquear-respaldos / bloquear-respaldos"
install -m 750 -o root -g root "$AQUI/desbloquear-respaldos.sh" /usr/local/sbin/desbloquear-respaldos
install -m 750 -o root -g root "$AQUI/bloquear-respaldos.sh"    /usr/local/sbin/bloquear-respaldos

echo
echo "Resultado:"
lsblk -f "$DEV"
cryptsetup status "$NOMBRE" | head -8
df -h "$PUNTO"
echo
echo "Hecho. Tras cada reinicio: sudo desbloquear-respaldos (pide la frase de paso)."
echo "Copia de la cabecera LUKS (guárdala FUERA del servidor; permite recuperar si la cabecera se daña):"
echo "  sudo cryptsetup luksHeaderBackup $DEV --header-backup-file /root/luks-header-$(hostname).img"
