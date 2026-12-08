#!/usr/bin/env bash
# Prepara PAM para TOTP en SSH (solo se usará para el grupo administración; ver 02-ssh.sh --totp).
# Uso:  sudo bash 03-totp.sh
# Después, EN CADA INSTANCIA, el usuario admin15 genera su secreto (ver la guía) ANTES de ejecutar 02-ssh.sh --totp.
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
dpkg -s libpam-google-authenticator >/dev/null 2>&1 || { echo "Falta libpam-google-authenticator (ejecuta 00-base.sh)." >&2; exit 1; }

PAM=/etc/pam.d/sshd
[[ -f "$PAM.ti3062.bak" ]] || cp -a "$PAM" "$PAM.ti3062.bak"

if ! grep -q pam_google_authenticator "$PAM"; then
  # Sin contraseña por PAM: el primer factor es la llave y el segundo, el TOTP.
  sed -i 's/^@include common-auth/#@include common-auth/' "$PAM"
  sed -i '/^#@include common-auth/a auth required pam_google_authenticator.so' "$PAM"
fi
echo "PAM de sshd:"; grep -nE 'common-auth|google' "$PAM"
echo
echo "Ahora, como admin15 (sesión SSH), ejecuta:"
echo "  google-authenticator -t -d -f -l \"admin15@\$(hostname)\" -i ti3062-15 -r 3 -R 30 -w 3 -e 1 -Q NONE"
echo "Cada instancia tiene su PROPIO secreto: aparecerá como una entrada distinta (admin15@web-15 / admin15@bd-15)."
echo "Copia la 'secret key' a tu app autenticadora, escribe el código que muestre para confirmar, y"
echo "NO captures ni pegues en ningún lado la clave ni los códigos de emergencia."
