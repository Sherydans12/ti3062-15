#!/usr/bin/env bash
# Instala la llave PÚBLICA ED25519 de un usuario funcional. Nunca se copia una llave privada al servidor.
# Uso:  sudo bash 01b-llave.sh <admin15|dev15|audit15> "ssh-ed25519 AAAA... comentario"
set -euo pipefail

U="${1:-}"; CLAVE="${2:-}"
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$U" =~ ^(admin15|dev15|audit15)$ ]] || { echo "Usuario inválido (admin15, dev15 o audit15)." >&2; exit 1; }
[[ "$CLAVE" =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ .*)?$ ]] || { echo "La clave debe ser pública y de tipo ssh-ed25519." >&2; exit 1; }
id "$U" >/dev/null 2>&1 || { echo "El usuario $U no existe: ejecuta antes 01-usuarios.sh." >&2; exit 1; }

DIR="/home/$U/.ssh"
GRP="$(id -gn "$U")"
install -d -m 700 -o "$U" -g "$GRP" "$DIR"
if ! grep -qF "${CLAVE%% *} $(cut -d' ' -f2 <<<"$CLAVE")" "$DIR/authorized_keys" 2>/dev/null; then
  echo "$CLAVE" >> "$DIR/authorized_keys"
fi
chown "$U:$GRP" "$DIR/authorized_keys"; chmod 600 "$DIR/authorized_keys"
echo "Llave instalada para $U:"; ssh-keygen -lf "$DIR/authorized_keys"
