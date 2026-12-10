#!/usr/bin/env bash
# Identidades y permisos: 3 grupos funcionales, 3 usuarios (uno por grupo, sufijo 15),
# directorios por área y reglas sudo con comandos específicos.
# Uso:  sudo bash 01-usuarios.sh <web|bd>
set -euo pipefail

ROL="${1:-}"
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$ROL" == "web" || "$ROL" == "bd" ]] || { echo "Uso: sudo bash $0 <web|bd>" >&2; exit 1; }

declare -A USUARIO=( [administracion]=admin15 [desarrollo]=dev15 [auditoria]=audit15 )

echo "==> Grupos, usuarios y directorios por área"
install -d -m 755 -o root -g root /srv/areas
for g in administracion desarrollo auditoria; do
  u="${USUARIO[$g]}"
  groupadd -f "$g"
  id "$u" >/dev/null 2>&1 || useradd -m -s /bin/bash -g "$g" -c "Cuenta funcional ${g} (NN 15)" "$u"
  install -d -m 700 -o "$u" -g "$g" "/home/$u/.ssh"
  install -d -m 2770 -o root -g "$g" "/srv/areas/$g"
done
chmod 750 /home/admin15 /home/dev15 /home/audit15

escribir_sudoers() {  # $1 = nombre del archivo; contenido por stdin; se valida antes de instalar
  local tmp; tmp="$(mktemp)"
  cat > "$tmp"
  chmod 0440 "$tmp"
  if ! visudo -cf "$tmp" >/dev/null; then echo "sudoers inválido: $1" >&2; rm -f "$tmp"; exit 1; fi
  install -m 0440 -o root -g root "$tmp" "/etc/sudoers.d/$1"
  rm -f "$tmp"
}

echo "==> Reglas en /etc/sudoers.d/ (comandos específicos; ALL solo para administración)"
escribir_sudoers 10-administracion <<'EOF'
# Administración: acceso completo; la entrada ya exige llave ED25519 + TOTP.
%administracion ALL=(ALL:ALL) NOPASSWD: ALL
EOF

# Sin comodines en las reglas de desarrollo: un '*' en sudoers también acepta espacios y '/', y permitiría
# leer otros archivos con "tail". Por eso la versión de PHP/PostgreSQL se detecta aquí y se escribe completa.
if [[ "$ROL" == "web" ]]; then
  PHPV="$(ls /etc/php 2>/dev/null | sort -V | tail -1 || true)"
  EXTRA=""
  if [[ -n "$PHPV" ]]; then EXTRA=", /usr/bin/systemctl status php${PHPV}-fpm"
  else echo "AVISO: PHP no está instalado; no se añade 'status php-fpm' (instala la app antes: setup-web.sh)." >&2; fi
  escribir_sudoers 20-desarrollo <<EOF
# Desarrollo (web-15): solo operar el servicio web y leer su log de errores.
Cmnd_Alias DEV_CMDS = /usr/bin/systemctl status nginx, /usr/bin/systemctl reload nginx, \\
    /usr/bin/systemctl restart nginx${EXTRA}, \\
    /usr/bin/tail -n 100 /var/log/nginx/error.log
# Las cuentas no tienen contraseña: sin esto sudo pediría una que no existe y no informaría la denegación.
Defaults:%desarrollo !authenticate
%desarrollo ALL=(root) NOPASSWD: DEV_CMDS
EOF
else
  PGV="$(ls /etc/postgresql 2>/dev/null | sort -V | tail -1 || true)"
  if [[ -z "$PGV" ]]; then
    echo "AVISO: PostgreSQL no está instalado; solo se permite 'status postgresql' (instala antes: setup-bd.sh)." >&2
    LOGCMD=""
  else
    LOGCMD=", \\
    /usr/bin/tail -n 100 /var/log/postgresql/postgresql-${PGV}-main.log"
  fi
  escribir_sudoers 20-desarrollo <<EOF
# Desarrollo (bd-15): solo consultar el estado de PostgreSQL y su log.
Cmnd_Alias DEV_CMDS = /usr/bin/systemctl status postgresql${LOGCMD}
# Las cuentas no tienen contraseña: sin esto sudo pediría una que no existe y no informaría la denegación.
Defaults:%desarrollo !authenticate
%desarrollo ALL=(root) NOPASSWD: DEV_CMDS
EOF
fi

escribir_sudoers 30-auditoria <<'EOF'
# Auditoría: solo lectura. Comandos con argumentos exactos, sin comodines (hallazgo F06).
Cmnd_Alias AUD_CMDS = \
    /usr/sbin/ausearch -k sudo_exec -ts recent -i, \
    /usr/sbin/ausearch -k sudo_exec -ts today -i, \
    /usr/sbin/ausearch -m USER_CMD -ts recent -i, \
    /usr/sbin/ausearch -m USER_CMD -ts today -i, \
    /usr/sbin/ausearch -k sudoers_cambios -ts recent -i, \
    /usr/sbin/ausearch -k sshd_cambios -ts today -i, \
    /usr/sbin/ausearch -m USER_LOGIN\,USER_AUTH\,USER_START -ts today -i, \
    /usr/sbin/aureport --summary, \
    /usr/sbin/aureport -au, \
    /usr/sbin/ufw status verbose, \
    /usr/bin/journalctl -u ssh --no-pager -n 200, \
    /usr/bin/tail -n 200 /var/log/auth.log, \
    /usr/bin/lsblk
Defaults:%auditoria !authenticate
%auditoria ALL=(root) NOPASSWD: AUD_CMDS
EOF

echo
echo "Hecho. Verificación:"
for u in admin15 dev15 audit15; do printf '%-9s ' "$u"; id -nG "$u"; done
ls -ld /srv/areas/*
echo "--- sudo -l -U dev15"; sudo -l -U dev15 | sed -n '/may run/,$p'
echo
echo "Siguiente: instalar las llaves ED25519 con 01b-llave.sh (una por usuario)."
