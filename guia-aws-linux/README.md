# Guía de AWS y Linux · TI3062 · Equipo 15

Guía paso a paso para construir y validar la infraestructura del caso: red segmentada en AWS (VPC-15), dos instancias Ubuntu (`web-15`, `bd-15`), endurecimiento de Linux, cifrado de respaldos con LUKS, respaldos automáticos con restauración probada, snapshots y las pruebas P1 a P8. Los comandos repetitivos están en scripts (`scripts/`) probados antes de entregarlos; las decisiones y su justificación (controles NIST) están en los documentos.

```
Internet ──► IGW-15 ──► sn-publica-15 (10.15.1.0/24)             sn-privada-15 (10.15.2.0/24)
                         ┌───────────────────────┐   5432/22    ┌────────────────────────┐
  tu PC ── 22 (/32) ───► │ web-15  Nginx + PHP   │ ───────────► │ bd-15  PostgreSQL 16   │
  usuarios ── 80/443 ──► │ sg-web-15 · UFW       │  sg-web-15   │ sg-bd-15 · UFW         │
                         │ /respaldos (LUKS)     │              │ /respaldos (LUKS)      │
                         └───────────────────────┘              │ sin IP pública, sin    │
                         VPC-15  10.15.0.0/16 · us-east-1a      │ ruta a Internet        │
                                                                └────────────────────────┘
```

## Documentos

| Doc | Contenido | Tareas del plan | Responsable sugerido |
|---|---|---|---|
| [01-red-aws-e-instancias.md](01-red-aws-e-instancias.md) | VPC, subredes, IGW, rutas, Security Groups, instancias, NAT temporal y su retiro, instalación | T05, T06 | I1 |
| [02-endurecimiento-linux.md](02-endurecimiento-linux.md) | Usuarios, sudoers, SSH, TOTP, UFW, auditd, retiro de `ubuntu` | T07 (I1), T08 auditd (I2) | I1 / I2 |
| [03-respaldos-cifrado-snapshots.md](03-respaldos-cifrado-snapshots.md) | LUKS, cron, respaldo, restauración medida, snapshots | T08 (I2), T11 (I1) | I2 / I1 |
| [04-pruebas-p1-p8.md](04-pruebas-p1-p8.md) | Las ocho pruebas con comandos, resultado esperado y capturas | T10 | I2 |

> **Quién ejecuta, registra.** El responsable de cada tarea es quien la ejecuta con sus propias manos, toma las capturas y la anota en la bitácora con fecha y hora reales. El plan reparte las tareas entre I1 e I2 precisamente para que haya ejecución y revisión independientes: ambos integrantes tienen tareas reales que hacer (la mitad de la infraestructura endurecida, el cifrado y los respaldos, y las pruebas). No se registra trabajo que no se hizo.

## Orden de ejecución y tiempos orientativos

| # | Paso | Documento | Tiempo |
|---|---|---|---|
| 1 | Llaves SSH y tu IP | 01·A | 10 min |
| 2 | VPC, subredes, IGW, rutas, Security Groups | 01·B–C | 40 min |
| 3 | Lanzar instancias, IP elástica | 01·D | 20 min |
| 4 | NAT temporal, instalar paquetes y la aplicación | 01·E1–E3 | 40 min |
| 5 | **Retirar la NAT** y comprobar aislamiento | 01·E4 | 15 min |
| 6 | Usuarios, sudoers, llaves, SSH | 02·A–D | 40 min |
| 7 | TOTP, UFW, auditd | 02·E–G | 40 min |
| 8 | LUKS, cron, restauración medida | 03·A–D | 40 min |
| 9 | Retirar `ubuntu` | 02·H | 10 min |
| 10 | Snapshots de los 4 volúmenes | 03·E | 15 min |
| 11 | Pruebas P1–P8 | 04 | 60 min |

Calcula unas 5 a 6 horas en total, con las capturas. Es mejor hacerlo en dos tandas (pasos 1–5 y 6–11) que de corrido.

**Cuidado con el costo:** la NAT cobra por hora y su IP elástica también. Créala justo antes de instalar y elimínala (ruta → NAT → liberar su IP elástica) apenas termines. Al finalizar, detén las instancias si no vas a usarlas (recuerda desbloquear `/respaldos` al iniciarlas).

## Datos que debes anotar (no van al repositorio)

| Dato | Dónde se obtiene | Se usa en |
|---|---|---|
| `IP_ELASTICA_WEB` | Consola → Elastic IPs | SSH, pruebas, URL de la aplicación |
| `IP_WEB_PRIV` (10.15.1.x) | Detalle de web-15 | `setup-bd.sh`, `04-ufw.sh bd` |
| `IP_BD_PRIV` (10.15.2.x) | Detalle de bd-15 | `setup-web.sh`, `02-ssh.sh web`, P2, P3 |
| `IP_ADMIN` | `checkip.amazonaws.com` | `sg-web-15`, `04-ufw.sh web` |
| Frases y secretos | Gestor de contraseñas | LUKS, TOTP, `app15` |

## Scripts (`scripts/`)

| Script | Uso | Qué hace |
|---|---|---|
| `00-base.sh <web\|bd>` | `sudo bash` | Hostname `web-15`/`bd-15`, paquetes, hora de Amazon |
| `01-usuarios.sh <web\|bd>` | `sudo bash` | 3 grupos, 3 usuarios, directorios por área, sudoers |
| `01b-llave.sh <usuario> "<llave pública>"` | `sudo bash` | Instala una llave pública ED25519 |
| `02-ssh.sh <web\|bd> [IP_BD] [--totp]` | `sudo bash` | SSH endurecido (con respaldo y reversión automática si falla) |
| `03-totp.sh` | `sudo bash` | Prepara PAM para TOTP |
| `04-ufw.sh <web IP_ADMIN \| bd IP_WEB>` | `sudo bash` | UFW coherente con los Security Groups |
| `05-auditd.sh <web\|bd>` | `sudo bash` | Reglas de auditoría |
| `06-luks.sh <dispositivo>` | `sudo bash` | Volumen LUKS2 en `/respaldos` (con comprobaciones de seguridad) |
| `07-respaldos.sh <web\|bd> [--ahora]` | `sudo bash` | Instala el respaldo diario en cron |
| `respaldo-bd.sh`, `respaldo-web.sh` | cron | Respaldos hacia el volumen cifrado (fallan si está cerrado) |
| `restaurar-prueba.sh` | `sudo` | Restaura en una BD temporal, compara y mide el tiempo |
| `desbloquear-respaldos.sh`, `bloquear-respaldos.sh` | `sudo` | Abrir y cerrar el volumen cifrado |
| `08-retirar-ubuntu.sh` | `sudo bash` | Elimina la cuenta `ubuntu` y su sudo sin contraseña |

Se invocan con `sudo bash <script>` (no `./script`): Git en Windows no conserva el bit de ejecución.

## Qué se probó antes de entregar la guía y qué no

**Probado** en contenedores Ubuntu 24.04 (contenedor privilegiado para LUKS y UFW):

- Usuarios, grupos, directorios y sudoers: permitidos y denegados verificados (incluido que un argumento extra o un comando distinto sea rechazado).
- SSH endurecido con un `sshd` real: entrada con llave; rechazo de `root`, de contraseña y de usuarios fuera de `AllowGroups`; **llave + TOTP** (código correcto entra, incorrecto y ausente se rechazan); salto con `PermitOpen` (permite el destino declarado y bloquea otro).
- LUKS2 real: formato, apertura, montaje, cierre (`file -s` = LUKS, `mount` falla, 0 coincidencias de texto en claro), reapertura, negativa a reformatear un volumen existente.
- Respaldo de PostgreSQL real, `sha256`, protección «volumen no montado → falla», restauración en base temporal con comparación de filas y limpieza ante un dump dañado; respaldo web; tarea de cron instalada.
- UFW: reglas y política para ambos roles.
- Retiro de la cuenta `ubuntu`.

**No se pudo probar fuera de AWS** (compruébalo tú y registra lo real):

- **auditd cargando reglas**: el kernel del entorno de pruebas no admite auditoría; se validó la escritura de las reglas pero no el registro de eventos. En AWS verifica con `sudo auditctl -l` y con la prueba P7.
- Que `cron` dispare a las 02:30/02:45 (el archivo se instala y se ejecuta a mano con `--ahora`; comprueba al día siguiente `/var/log/ti3062-respaldo.log` si te interesa).
- Los pasos de consola de AWS (los nombres de menús pueden variar un poco) y el comportamiento exacto de tu laboratorio (cuotas, NAT permitida, región).

Si un script falla en AWS, **no lo escondas**: anótalo como hallazgo, corrígelo y repite (eso es gestión de cambios).

## Lista de capturas

Cada captura se sube al sistema (*Evidencias*) con título, descripción, fecha y la referencia indicada. Las capturas de terminal deben mostrar `usuario@web-15` o `usuario@bd-15`.

| N.º | Qué muestra | Ref. |
|---|---|---|
| C01 | VPC-15 con CIDR 10.15.0.0/16 | T05 |
| C02 | Subredes: pública y privada, CIDR y zona | T05 |
| C03 | IGW-15 adjunto a VPC-15 | T05 |
| C04 | `rt-publica-15`: ruta a IGW-15 y asociación | T05 |
| C05 | `rt-privada-15`: solo ruta local y asociación | T05 |
| C06 | `sg-web-15`: reglas de entrada | T05 |
| C07 | `sg-bd-15`: reglas de entrada (origen `sg-web-15`) | T05 |
| C08 | Lista de instancias (tipo, zona, estado) | T05 |
| C09 | bd-15 sin IPv4 pública | P2 |
| C10 | Volúmenes EBS (8 + 16 GiB por instancia) | T05 |
| C11 | NAT temporal disponible y ruta en `rt-privada-15` | T05 |
| C12 | Aplicación instalada: `estado.php` en web-15 | T06 |
| C13 | NAT eliminada y `rt-privada-15` solo con `local` | T05 |
| C14 | Grupos, usuarios y áreas en web-15 | T07 |
| C15 | Grupos, usuarios y áreas en bd-15 | T07 |
| C16 | `sudo -l -U dev15` y `audit15` en web-15 | T07 |
| C17 | `sshd -T` efectivo en web-15 | T07 |
| C18 | `sshd -T` efectivo en bd-15 | T07 |
| C19 | Líneas de PAM del TOTP (sin secretos) | T07 |
| C20 | `ufw status verbose` en web-15 | T07 |
| C21 | `ufw status verbose` en bd-15 | T07 |
| C22 | Reglas de auditd en web-15 y evento de prueba | T08 |
| C23 | Reglas de auditd en bd-15 y evento de prueba | T08 |
| C24 | LUKS en web-15 (`lsblk -f`, `cryptsetup status`) | T08 |
| C25 | LUKS en bd-15 | T08 |
| C26 | Cron y respaldo ejecutado en bd-15 | T08 |
| C27 | Restauración probada con tiempo medido | T11 |
| C28 | Cuatro snapshots en *Completed* | T11 |
| C29 | Solo tres usuarios en cada instancia | T07 |
| P1-1…P8-2 | Las capturas de cada prueba (ver documento 04) | P1…P8 |

## Reglas de seguridad para las evidencias

- Nunca captures: llaves privadas, la frase de paso LUKS, el secreto TOTP, los códigos de emergencia, códigos QR, la contraseña de `app15` ni las contraseñas de la aplicación. El formulario de evidencias del sistema exige confirmar que no contienen secretos.
- Las IP públicas pueden ocultarse parcialmente; las privadas (`10.15.x.x`) no son sensibles.
- El repositorio es público: no subas `.pem`, llaves ni el archivo `/etc/ti3062-15/app.env` (`.gitignore` ya excluye `*.pem`, `*.key`, `id_*` y `.env`).
- Si por error se captura un secreto, **cámbialo** (genera de nuevo el TOTP, cambia la contraseña) y vuelve a capturar; ocultar la imagen no basta si ya se compartió.
