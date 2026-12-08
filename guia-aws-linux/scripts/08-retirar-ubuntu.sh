#!/usr/bin/env bash
# Retira la cuenta por defecto "ubuntu" (y su sudo sin contraseña de cloud-init) al terminar el endurecimiento.
# Motivo: cada instancia debe tener como máximo 3 usuarios (admin15, dev15, audit15) y "ubuntu" tenía
# sudo completo sin contraseña, lo que contradice el mínimo privilegio.
# Uso (como admin15, con una sesión SSH distinta de ubuntu):  sudo bash 08-retirar-ubuntu.sh
# Hazlo SOLO cuando hayas comprobado el acceso de admin15 con llave + TOTP en esta instancia.
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
if ! id ubuntu >/dev/null 2>&1; then echo "La cuenta ubuntu ya no existe."; exit 0; fi
[[ "${SUDO_USER:-}" != "ubuntu" ]] || { echo "Estás conectado como ubuntu. Entra como admin15 y repite." >&2; exit 1; }
[[ -s /etc/ssh/sshd_config.d/00-ti3062-15.conf ]] || { echo "Falta el endurecimiento de SSH (02-ssh.sh). Abortado." >&2; exit 1; }
[[ -s /home/admin15/.ssh/authorized_keys ]] || { echo "admin15 no tiene llave instalada. Abortado." >&2; exit 1; }
id -nG admin15 | grep -qw administracion || { echo "admin15 no pertenece a administracion. Abortado." >&2; exit 1; }
[[ -n "${SUDO_USER:-}" ]] || { echo "Ejecuta con sudo desde tu sesión de admin15 (no como root directo)." >&2; exit 1; }

read -r -p "Se eliminará la cuenta ubuntu y su home. Escribe SI para continuar: " R
[[ "$R" == "SI" ]] || { echo "Cancelado: no se modificó nada."; exit 1; }

pkill -KILL -u ubuntu 2>/dev/null || true
sleep 1
userdel -r ubuntu 2>&1 || true
id ubuntu >/dev/null 2>&1 && { echo "No se pudo eliminar la cuenta ubuntu." >&2; exit 1; }
rm -f /etc/sudoers.d/90-cloud-init-users
visudo -c >/dev/null && echo "sudoers válido."

echo "Usuarios regulares restantes (UID >= 1000):"
getent passwd | awk -F: '$3>=1000 && $3<60000 {print "  " $1 " (uid " $3 ")"}'
