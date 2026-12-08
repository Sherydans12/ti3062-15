#!/usr/bin/env bash
# Endurecimiento de SSH en un archivo que sshd lee primero (en sshd gana la primera ocurrencia).
# Uso:
#   sudo bash 02-ssh.sh web <IP_PRIVADA_BD>          # web-15: base (solo llave) + salto hacia bd-15
#   sudo bash 02-ssh.sh bd                           # bd-15: base (solo llave)
#   sudo bash 02-ssh.sh <web|bd> [IP_BD] --totp      # agrega TOTP obligatorio para el grupo administración
# ORDEN: instala antes las llaves (01b-llave.sh) y PRUEBA el acceso con admin15 en otra ventana.
# Después de aplicar, el usuario ubuntu deja de poder entrar por SSH (AllowGroups).
set -euo pipefail

ROL="${1:-}"; shift || true
BDIP=""; TOTP=0
for a in "$@"; do
  if [[ "$a" == "--totp" ]]; then TOTP=1; elif [[ "$a" =~ ^10\.15\.2\.[0-9]{1,3}$ ]]; then BDIP="$a"; else echo "Argumento no reconocido: $a" >&2; exit 1; fi
done
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$ROL" == "web" || "$ROL" == "bd" ]] || { echo "Uso: sudo bash $0 <web|bd> [IP_BD] [--totp]" >&2; exit 1; }
[[ "$ROL" == "bd" || -n "$BDIP" ]] || { echo "En web-15 indica la IP privada de bd-15 (10.15.2.x)." >&2; exit 1; }
[[ -s /home/admin15/.ssh/authorized_keys ]] || { echo "Falta la llave de admin15 (01b-llave.sh). Abortado para no perder el acceso." >&2; exit 1; }
if [[ $TOTP -eq 1 ]]; then
  [[ -s /home/admin15/.google_authenticator ]] || { echo "admin15 no ha configurado TOTP (google-authenticator). Abortado para no perder el acceso." >&2; exit 1; }
  grep -q pam_google_authenticator /etc/pam.d/sshd || { echo "Falta 03-totp.sh (PAM). Abortado." >&2; exit 1; }
fi

CONF=/etc/ssh/sshd_config.d/00-ti3062-15.conf
[[ -f "$CONF" ]] && cp -a "$CONF" "$CONF.bak"

{
cat <<'EOF'
# ti3062-15: endurecimiento SSH (archivo "00-" para que sshd lo lea primero)
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
PubkeyAcceptedAlgorithms ssh-ed25519
PermitEmptyPasswords no
MaxAuthTries 3
MaxSessions 2
LoginGraceTime 30
ClientAliveInterval 300
ClientAliveCountMax 2
AllowGroups administracion desarrollo auditoria
X11Forwarding no
AllowAgentForwarding no
AllowTcpForwarding no
EOF
if [[ "$ROL" == "web" || $TOTP -eq 1 ]]; then
  echo
  echo "Match Group administracion"
  [[ "$ROL" == "web" ]] && printf '    AllowTcpForwarding yes\n    PermitOpen %s:22\n' "$BDIP"
  [[ $TOTP -eq 1 ]] && printf '    KbdInteractiveAuthentication yes\n    AuthenticationMethods publickey,keyboard-interactive\n'
fi
} > "$CONF"
chmod 644 "$CONF"

sshd -t || { echo "Configuración inválida; restaurando." >&2; if [[ -f "$CONF.bak" ]]; then mv "$CONF.bak" "$CONF"; else rm -f "$CONF"; fi; exit 1; }
systemctl reload ssh 2>/dev/null || systemctl reload sshd

echo "Aplicado ($ROL$([[ $TOTP -eq 1 ]] && echo ', con TOTP')). Valores efectivos:"
sshd -T -C user=admin15,host=x,addr=127.0.0.1 2>/dev/null | grep -Ei '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyacceptedalgorithms|maxauthtries|maxsessions|logingracetime|clientaliveinterval|clientalivecountmax|allowgroups|allowtcpforwarding|permitopen|authenticationmethods) '
echo
echo "MANTÉN esta sesión abierta y prueba en OTRA ventana: ssh -i <llave> admin15@<IP>"
