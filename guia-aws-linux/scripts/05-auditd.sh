#!/usr/bin/env bash
# auditd: reglas sobre uso de sudo, cambios en passwd/sudoers/sshd_config y accesos SSH.
# Uso:  sudo bash 05-auditd.sh <web|bd>
set -euo pipefail

ROL="${1:-}"
[[ $EUID -eq 0 ]] || { echo "Ejecuta con sudo." >&2; exit 1; }
[[ "$ROL" == "web" || "$ROL" == "bd" ]] || { echo "Uso: sudo bash $0 <web|bd>" >&2; exit 1; }
command -v auditctl >/dev/null || { echo "auditd no está instalado (ejecuta 00-base.sh)." >&2; exit 1; }

R=/etc/audit/rules.d/ti3062-15.rules
{
cat <<'EOF'
## ti3062-15: reglas de auditoría
# Uso de sudo (ejecuciones y denegaciones)
-w /usr/bin/sudo -p x -k sudo_exec
# Cambios en identidades y permisos
-w /etc/passwd -p wa -k identidad_cambios
-w /etc/shadow -p wa -k identidad_cambios
-w /etc/group -p wa -k identidad_cambios
-w /etc/sudoers -p wa -k sudoers_cambios
-w /etc/sudoers.d/ -p wa -k sudoers_cambios
# Configuración de SSH
-w /etc/ssh/sshd_config -p wa -k sshd_cambios
-w /etc/ssh/sshd_config.d/ -p wa -k sshd_cambios
-w /etc/pam.d/sshd -p wa -k sshd_cambios
# Registro de accesos
-w /var/log/lastlog -p wa -k accesos_ssh
EOF
if [[ "$ROL" == "web" ]]; then echo '-w /etc/nginx/ -p wa -k nginx_config'; else echo '-w /etc/postgresql/ -p wa -k postgres_config'; fi
} > "$R"
chmod 640 "$R"

systemctl enable --now auditd >/dev/null 2>&1 || true
# augenrules devuelve 1 cuando "No change" (reglas ya cargadas): no es un error al volver a ejecutar el script
SALIDA="$(augenrules --load 2>&1)" && RC=0 || RC=$?
echo "$SALIDA"
if [[ $RC -ne 0 && "$SALIDA" != *"No change"* ]]; then echo "Error al cargar las reglas de auditoría." >&2; exit 1; fi
echo "Reglas cargadas:"; auditctl -l
echo
echo "Consultas útiles:"
echo "  sudo ausearch -k sudo_exec -ts recent -i"
echo "  sudo ausearch -m USER_CMD -ts recent -i"
echo "  sudo ausearch -k sshd_cambios -ts today -i"
echo "  sudo ausearch -m USER_LOGIN,USER_AUTH,USER_START -ts today -i | tail -30"
