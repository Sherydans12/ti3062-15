# 02 · Endurecimiento de Linux en web-15 y bd-15 (tareas T07 y T08)

Responsables sugeridos según el plan: **T07 → I1** (usuarios, sudoers, SSH, TOTP, UFW) y **T08 → I2** (auditd; el cifrado LUKS y los respaldos están en el documento 03). Quien ejecuta cada tarea es quien debe registrarla en la bitácora y firmar sus capturas.

Todo se ejecuta **en cada instancia** (web-15 y bd-15), con los scripts de la copia del repositorio hecha en el documento 01 (`/opt/ti3062-15/guia-aws-linux/scripts`, propiedad de root y legible por admin15). Cada script se probó en Ubuntu 24.04 y es **idempotente** (puedes repetirlo). Como bd-15 ya no tiene Internet, si corriges un script en el repositorio cópialo con `scp` a `/tmp` y luego instálalo con sudo (por ejemplo `scp archivo bd-15:/tmp/` y en bd-15 `sudo install -m 644 /tmp/archivo /opt/ti3062-15/guia-aws-linux/scripts/`), no con `git pull`.

> **Orden pensado para no perder el acceso.** Instala las llaves → comprueba que entras con ellas → endurece SSH → agrega TOTP → activa UFW → retira `ubuntu`. En cada cambio de SSH **mantén abierta la sesión actual** y prueba en otra ventana.
> En Windows no confíes en `ControlMaster`/`ControlPersist` como sesión de respaldo: con el `ssh` de Git for Windows la multiplexación falla (`mux_client_request_session: read from master failed`) y `ssh` abre en silencio una conexión nueva, que después de `--totp` exige código. La red de seguridad es una ventana interactiva abierta.
>
> **Reversión de emergencia de SSH** (desde la sesión que sigue abierta): `sudo rm /etc/ssh/sshd_config.d/00-ti3062-15.conf && sudo systemctl reload ssh`.

---

## A · Verificar el hostname (en ambas)

`00-base.sh` (documento 01) ya fijó el nombre. Comprueba:

```bash
hostnamectl --static          # web-15  /  bd-15
```

**Por qué:** el nombre en el prompt identifica de qué servidor es cada captura (exigido por la pauta) y evita ejecutar un comando en la instancia equivocada.

---

## B · Grupos, usuarios y sudoers (ambas)

```bash
cd /opt/ti3062-15/guia-aws-linux/scripts
sudo bash 01-usuarios.sh web      # en web-15
sudo bash 01-usuarios.sh bd       # en bd-15
```

Qué crea:

| Grupo | Usuario | Directorio de área | Permisos sudo |
|---|---|---|---|
| `administracion` | `admin15` | `/srv/areas/administracion` (2770) | Completo (`ALL`), solo este grupo |
| `desarrollo` | `dev15` | `/srv/areas/desarrollo` (2770) | web-15: estado/recarga/reinicio de Nginx, estado de PHP-FPM, `tail` del log de errores. bd-15: estado de PostgreSQL y `tail` de su log |
| `auditoria` | `audit15` | `/srv/areas/auditoria` (2770) | Solo lectura de registros: `ausearch`, `aureport`, `ufw status verbose`, `journalctl -u ssh`, `tail` de `auth.log`, `lsblk` |

Las cuentas **no tienen contraseña** (se entra solo con llave y, en administración, TOTP), por eso las reglas de `desarrollo` y `auditoria` usan `Defaults … !authenticate`: sin eso `sudo` pediría una contraseña inexistente y no informaría ni registraría claramente la denegación (`command not allowed`), que es justo lo que se necesita auditar en P7. No amplía permisos: solo los comandos listados se ejecutan.

Las reglas quedan en archivos separados dentro de `/etc/sudoers.d/` (`10-administracion`, `20-desarrollo`, `30-auditoria`), validados con `visudo -cf` antes de instalarse. Las reglas de desarrollo y de auditoría **no usan comodines** (`*`): en sudoers un `*` también acepta espacios y `/`, y permitiría, por ejemplo, leer `/etc/shadow` con `tail`.

Verificación y capturas:

```bash
getent group administracion desarrollo auditoria
id admin15; id dev15; id audit15
ls -ld /srv/areas/*
sudo -l -U dev15
sudo -l -U audit15
sudo visudo -c
```

- **C14** (web-15) y **C15** (bd-15): `getent group …`, `id …` y `ls -ld /srv/areas/*`.
- **C16** (web-15): `sudo -l -U dev15` y `sudo -l -U audit15` (lista de comandos permitidos).

**Por qué (AC-6, AC-2):** cada función recibe solo lo necesario; las reglas por archivo son revisables y auditables; los directorios con `setgid` mantienen el grupo del área en los archivos nuevos.

---

## C · Llaves públicas ED25519 y primera prueba de acceso (ambas)

En tu PC (PowerShell) muestra cada llave **pública** (no es secreta):

```powershell
Get-Content "$env:USERPROFILE\.ssh\id_ti3062_admin15.pub"
```

En el servidor, pega esa línea completa entre comillas (repite con `dev15` y `audit15` y sus llaves):

```bash
sudo bash 01b-llave.sh admin15 "ssh-ed25519 AAAA... admin15@ti3062-15"
sudo bash 01b-llave.sh dev15   "ssh-ed25519 AAAA... dev15@ti3062-15"
sudo bash 01b-llave.sh audit15 "ssh-ed25519 AAAA... audit15@ti3062-15"
```

El script rechaza todo lo que no sea una llave **pública** `ssh-ed25519` y deja `~/.ssh` en 700 y `authorized_keys` en 600.

Archivo `%USERPROFILE%\.ssh\config` (agrega a lo que ya tienes):

```
Host web-15
  HostName <IP_ELASTICA_WEB>
  User admin15
  IdentityFile ~/.ssh/id_ti3062_admin15
  IdentitiesOnly yes

Host bd-15
  HostName <IP_BD_PRIV>
  User admin15
  IdentityFile ~/.ssh/id_ti3062_admin15
  IdentitiesOnly yes
  ProxyJump web-15

Host web-15-dev
  HostName <IP_ELASTICA_WEB>
  User dev15
  IdentityFile ~/.ssh/id_ti3062_dev15
  IdentitiesOnly yes

Host web-15-audit
  HostName <IP_ELASTICA_WEB>
  User audit15
  IdentityFile ~/.ssh/id_ti3062_audit15
  IdentitiesOnly yes
```

**Prueba (aún sin endurecer, desde una ventana nueva):** `ssh web-15` y `ssh bd-15` deben entrar como `admin15`. Si no entras, corrige ahora: todavía conservas `ubuntu`.

---

## D · SSH endurecido (ambas)

```bash
# web-15 (la IP es la privada de bd-15: solo ese destino podrá alcanzarse por salto)
sudo bash 02-ssh.sh web <IP_BD_PRIV>
# bd-15
sudo bash 02-ssh.sh bd
```

El script escribe `/etc/ssh/sshd_config.d/00-ti3062-15.conf`. El prefijo `00-` es deliberado: en `sshd` **gana la primera ocurrencia** de cada directiva, y Ubuntu incluye al inicio los archivos de ese directorio en orden alfabético; así el endurecimiento no puede ser anulado por un archivo posterior (por ejemplo `50-cloud-init.conf`). Antes de recargar ejecuta `sshd -t` y, si hay error, restaura la configuración anterior.

| Directiva | Valor | Por qué |
|---|---|---|
| `PermitRootLogin` | `no` | Nadie entra como root; la acción queda atribuida a una persona (AC-6, AU-2) |
| `PasswordAuthentication` / `KbdInteractiveAuthentication` | `no` | Sin contraseñas por SSH: elimina la fuerza bruta de contraseñas (IA-2, AC-17) |
| `PubkeyAcceptedAlgorithms` | `ssh-ed25519` | Solo llaves ED25519 |
| `MaxAuthTries` | `3` | Corta intentos repetidos |
| `MaxSessions` | `2` | Limita sesiones multiplexadas por conexión |
| `LoginGraceTime` | `30` | Reduce el tiempo para conexiones no autenticadas |
| `ClientAliveInterval` / `ClientAliveCountMax` | `300` / `2` | Cierra conexiones muertas tras ~10 min sin respuesta |
| `AllowGroups` | `administracion desarrollo auditoria` | Solo estos grupos pueden iniciar sesión (el usuario `ubuntu` queda excluido) |
| `AllowTcpForwarding`, `X11Forwarding`, `AllowAgentForwarding` | `no` | Sin túneles ni reenvío de agente |
| `Match Group administracion` (solo web-15) | `AllowTcpForwarding yes` + `PermitOpen <IP_BD>:22` | Solo administración puede saltar a bd-15, y solo a su puerto 22 |

Verificación: el propio script imprime los valores efectivos. Repítelo con:

```bash
sudo sshd -T -C user=admin15,host=x,addr=127.0.0.1 | grep -Ei '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyacceptedalgorithms|maxauthtries|maxsessions|logingracetime|clientaliveinterval|clientalivecountmax|allowgroups|allowtcpforwarding|permitopen|authenticationmethods) '
```

**Captura C17** (web-15) y **C18** (bd-15): ese resultado con el prompt visible.

**Prueba desde otra ventana:** `ssh web-15` y `ssh bd-15` siguen entrando; `ssh ubuntu@…` ya no. Las pruebas de rechazo formales (P5) están en el documento 04.

> **Decisión de diseño:** el salto a bd-15 lo hace solo el grupo `administracion`. `dev15` y `audit15` operan en web-15; en bd-15 se consulta lo necesario a través de `admin15`. Es mínimo privilegio, no una limitación técnica.

---

## E · MFA con TOTP para el grupo de administración (ambas)

### E1 · Preparar PAM

```bash
sudo bash 03-totp.sh
```

Comenta `@include common-auth` (así no se pide contraseña de sistema, que no existe) y agrega `auth required pam_google_authenticator.so`. Guarda copia en `/etc/pam.d/sshd.ti3062.bak`.

### E2 · Generar el secreto de `admin15` en **cada** instancia

Entra como `admin15` (`ssh web-15`) y ejecuta:

```bash
google-authenticator -t -d -f -l "admin15@$(hostname)" -i ti3062-15 -r 3 -R 30 -w 3 -e 1 -Q NONE
```

Muestra una *secret key* y un código de emergencia: **cópialos a tu app autenticadora y a tu gestor de contraseñas, y no los captures ni los pegues en ningún lado**. Agrega la clave manualmente en la app (Google Authenticator, Microsoft Authenticator, Aegis…) y escribe el código de 6 dígitos que muestre para confirmar. Cada servidor tiene su propio secreto y aparece como entrada distinta (`admin15@web-15`, `admin15@bd-15`).

Opciones: `-t` basado en tiempo, `-d` no reutilizar un código, `-r 3 -R 30` máximo 3 intentos cada 30 s, `-w 3` ventana de tolerancia de reloj, `-e 1` un código de emergencia, `-Q NONE` sin QR (el QR también es un secreto).

> El TOTP depende del reloj. `00-base.sh` instaló `chrony`, que usa el servidor de tiempo de AWS (`169.254.169.123`) y funciona aunque bd-15 no tenga Internet. Comprueba con `chronyc tracking`.

### E3 · Exigir TOTP

```bash
sudo bash 02-ssh.sh web <IP_BD_PRIV> --totp      # web-15
sudo bash 02-ssh.sh bd --totp                    # bd-15
```

El script **se niega a continuar** si `admin15` no tiene su secreto o si falta la configuración PAM, para no dejarte fuera. Agrega al bloque `Match Group administracion`: `AuthenticationMethods publickey,keyboard-interactive` (llave **y** código) y `KbdInteractiveAuthentication yes`.

**Prueba desde otra ventana:** `ssh web-15` pide `Verification code:`; escribe el código vigente y entra. `ssh bd-15` pide el código de web-15 y luego el de bd-15. `dev15` y `audit15` no usan TOTP: la pauta lo exige para el grupo administración.

**Captura C19** (web-15 y bd-15): solo las líneas de PAM, **sin secretos**:

```bash
grep -nE 'common-auth|google' /etc/pam.d/sshd
```

**Por qué (IA-2(1)):** una llave robada no basta para obtener privilegios: el segundo factor está en otro dispositivo.

---

## F · UFW coherente con los Security Groups

```bash
# web-15: <IP_ADMIN> es tu IP pública de la sección A2 del documento 01
sudo bash 04-ufw.sh web <IP_ADMIN>
# bd-15: <IP_WEB_PRIV> es la IP privada de web-15
sudo bash 04-ufw.sh bd <IP_WEB_PRIV>
```

| Instancia | Entrada permitida | Security Group equivalente |
|---|---|---|
| web-15 | 22 solo desde `<IP_ADMIN>`; 80 y 443 desde cualquier origen | `sg-web-15` |
| bd-15 | 22 y 5432 solo desde la IP privada de web-15 | `sg-bd-15` |

Política: denegar entrada, permitir salida. El script avisa si tu sesión SSH actual llega desde un origen distinto al que vas a permitir.

```bash
sudo ufw status verbose
```

**Captura C20** (web-15) y **C21** (bd-15).

**Por qué (SC-7):** defensa en profundidad. Si alguien abre por error un puerto en un Security Group, el firewall del propio servidor sigue bloqueando. Ambas capas deben decir lo mismo: si difieren, hay un error de configuración.

> **Riesgo conocido:** si tu IP pública cambia, el Security Group **y** UFW te bloquean. Actualiza el SG en la consola; para UFW tendrías que entrar por otra vía (la recuperación extrema es detener la instancia, montar su volumen raíz en otra y poner `ENABLED=no` en `/etc/ufw/ufw.conf`). Trabaja siempre desde la misma red durante la evaluación.

---

## G · auditd (tarea T08, ambas)

```bash
sudo bash 05-auditd.sh web      # en web-15
sudo bash 05-auditd.sh bd       # en bd-15
```

Reglas (archivo `/etc/audit/rules.d/ti3062-15.rules`):

| Qué se vigila | Clave | Por qué |
|---|---|---|
| Ejecución de `/usr/bin/sudo` | `sudo_exec` | Toda escalada de privilegios, permitida o denegada (AC-6, AU-2) |
| `/etc/passwd`, `/etc/shadow`, `/etc/group` (escritura/atributos) | `identidad_cambios` | Altas, bajas y cambios de cuentas |
| `/etc/sudoers` y `/etc/sudoers.d/` | `sudoers_cambios` | Cambios de permisos de privilegio |
| `/etc/ssh/sshd_config`, `sshd_config.d/`, `/etc/pam.d/sshd` | `sshd_cambios` | Cambios al acceso remoto y al MFA |
| `/var/log/lastlog` | `accesos_ssh` | Registro de accesos |
| `/etc/nginx/` (web) o `/etc/postgresql/` (bd) | `nginx_config` / `postgres_config` | Cambios en el servicio expuesto |

Además, `auditd` registra por sí mismo los inicios de sesión, autenticaciones y comandos `sudo` (`USER_LOGIN`, `USER_AUTH`, `USER_CMD`).

Verifica y genera un evento de prueba:

```bash
sudo auditctl -l                                  # reglas cargadas
sudo touch /etc/sudoers.d/zz-prueba && sudo rm /etc/sudoers.d/zz-prueba
sudo ausearch -k sudoers_cambios -ts recent -i | tail -15
```

**Captura C22** (web-15) y **C23** (bd-15): `sudo auditctl -l` y el resultado del `ausearch`.

**Registro del evento de la prueba P7** (documento 04): `sudo ausearch -k sudo_exec -ts recent -i` y `sudo ausearch -m USER_CMD -ts recent -i`.

> Las reglas de `audit15` permiten solo las consultas exactas (con `-i`), así que ejecútalas en una sesión **interactiva** (`ssh web-15-audit`). Como orden remota sin terminal, `ausearch` lee de la entrada estándar y responde `<no matches>` aunque el evento exista.

---

## H · Retirar la cuenta `ubuntu` (ambas, al final)

Cada instancia debe tener como máximo 3 usuarios y `ubuntu` trae `sudo` completo sin contraseña (archivo `90-cloud-init-users`), lo que contradice el mínimo privilegio. **Hazlo solo cuando hayas entrado a ambas instancias como `admin15` con llave + TOTP.**

```bash
# entra como admin15 (ssh web-15) y ejecuta:
sudo bash /opt/ti3062-15/guia-aws-linux/scripts/08-retirar-ubuntu.sh
# repite en bd-15 (ssh bd-15)
```

El script verifica antes que el endurecimiento SSH y la llave de `admin15` existan, y se niega si estás conectado como `ubuntu`. Al final lista los usuarios con UID ≥ 1000: deben ser exactamente `admin15`, `dev15` y `audit15`.

> Tras este paso ya no existe un acceso de emergencia con el par `kp-ti3062-15`. Guarda bien tu llave de `admin15` y los secretos TOTP.

**Captura C29** (web-15 y bd-15): salida de `getent passwd | awk -F: '$3>=1000 && $3<60000 {print $1}'` mostrando solo los tres usuarios.

---

## Registro en el sistema de gestión

- **Endurecimiento → Estado:** marca *Implementado* solo en lo que realmente ejecutaste y verificaste.
- **Bitácora:** un registro por script ejecutado (fecha y hora reales, responsable, instancia, `Comando o archivo aplicado` = nombre del script) con la captura correspondiente adjunta.
- **Hallazgos:** si algo falla o debes corregirlo (un script, una regla), regístralo como hallazgo con su corrección: es evidencia de gestión de cambios (CM-3).
