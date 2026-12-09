# 01 · Red en AWS, instancias y salida temporal (tarea T05)

Responsable sugerido según el plan: **I1**. Región `us-east-1`, zona `us-east-1a` (confirma en tu laboratorio la región habilitada; si es otra, cambia el nombre de la zona en todo el documento y en *Implementación → Zona de disponibilidad* del sistema).

> **Regla de oro para las capturas:** cada captura de consola debe mostrar el nombre del recurso (`VPC-15`, `sg-web-15`…) y cada captura de terminal debe mostrar `usuario@web-15` o `usuario@bd-15` en el prompt. Nunca captures llaves privadas, la contraseña de `app15`, el secreto TOTP ni los códigos de emergencia.

Cada paso indica: **qué hacer**, **qué debes ver**, **la captura** (número de la tabla del README) y **por qué** (control NIST).

---

## A. Preparación en tu computador (Windows, PowerShell)

### A1 · Llaves SSH ED25519 (una por rol)

```powershell
# Con frase de paso (te la pedirá dos veces). Los nombres empiezan con id_ para que .gitignore las excluya.
ssh-keygen -t ed25519 -a 100 -f "$env:USERPROFILE\.ssh\id_ti3062_admin15" -C "admin15@ti3062-15"
ssh-keygen -t ed25519 -a 100 -f "$env:USERPROFILE\.ssh\id_ti3062_dev15"   -C "dev15@ti3062-15"
ssh-keygen -t ed25519 -a 100 -f "$env:USERPROFILE\.ssh\id_ti3062_audit15" -C "audit15@ti3062-15"
```

Se crean `id_ti3062_admin15` (**privada**, no sale de tu equipo) y `id_ti3062_admin15.pub` (pública, es la que se instala en los servidores). **Por qué ED25519:** llaves cortas, rápidas y sin los problemas de parámetros débiles de RSA (IA-5, AC-17).

### A2 · Tu IP pública de administración

```powershell
(Invoke-WebRequest -UseBasicParsing https://checkip.amazonaws.com).Content.Trim()
```

Anótala: será el origen `/32` de SSH en `sg-web-15` y en UFW. Si cambias de red (otro WiFi, datos móviles) tu IP cambia y perderás el acceso SSH: durante la evaluación trabaja siempre desde la misma red.

---

## B. Red de VPC-15 (consola AWS → VPC)

| Paso | Qué crear | Valores |
|---|---|---|
| B1 | **VPC** (*Create VPC → VPC only*) | Nombre `VPC-15`, IPv4 `10.15.0.0/16`, sin IPv6, tenancy *Default* |
| B2 | **Subred pública** | Nombre `sn-publica-15`, VPC-15, zona `us-east-1a`, `10.15.1.0/24` |
| B3 | **Subred privada** | Nombre `sn-privada-15`, VPC-15, zona `us-east-1a`, `10.15.2.0/24` |
| B4 | **Internet Gateway** | Nombre `IGW-15`; luego *Actions → Attach to VPC → VPC-15* |
| B5 | **Tabla de rutas pública** | Nombre `rt-publica-15`, VPC-15. *Routes → Edit*: añade `0.0.0.0/0` → `IGW-15`. *Subnet associations → Edit*: asocia **solo** `sn-publica-15` |
| B6 | **Tabla de rutas privada** | Nombre `rt-privada-15`, VPC-15. **Déjala solo con la ruta `local`** (`10.15.0.0/16`). Asocia **solo** `sn-privada-15` |
| B7 | Auto-asignación de IP | En `sn-publica-15`: *Actions → Edit subnet settings → Enable auto-assign public IPv4*. En `sn-privada-15` debe quedar **desactivado** |

**Debes ver:** en `rt-privada-15`, pestaña *Routes*, una única fila `10.15.0.0/16 → local`; en `rt-publica-15`, además `0.0.0.0/0 → igw-…`.

**Capturas:** C01 (VPC-15 con su CIDR), C02 (lista de subredes con CIDR y zona), C03 (IGW-15 *Attached*), C04 (`rt-publica-15`: *Routes* y *Subnet associations*), C05 (`rt-privada-15`: *Routes* con solo `local`).

**Por qué (SC-7):** la subred privada no tiene ruta hacia el IGW ni IP pública: aunque una regla de firewall se configurara mal, el tráfico no tiene camino hacia Internet. Es una barrera de red independiente de los Security Groups.

---

## C. Security Groups (consola → VPC → Security groups)

> **Nombre del grupo:** AWS no acepta un *Security group name* que empiece con `sg-` (error *Group names may not be in the format sg-\**), ni en la consola ni en la CLI. Usa como nombre `ti3062-15-web` / `ti3062-15-bd` y pon `sg-web-15` / `sg-bd-15` en la etiqueta **Name**: es el nombre que se ve en las listas y en los orígenes de las reglas.

### C1 · `sg-web-15` (VPC-15)

Reglas de **entrada**:

| Tipo | Puerto | Origen | Motivo |
|---|---|---|---|
| HTTP | 80 | `0.0.0.0/0` | Redirección a HTTPS |
| HTTPS | 443 | `0.0.0.0/0` | Aplicación pública |
| SSH | 22 | `<TU_IP>/32` | Administración desde un único origen |

Salida: déjala por defecto (todo); web-15 necesita Internet para actualizaciones.

### C2 · `sg-bd-15` (VPC-15)

Reglas de **entrada** (el origen se elige como *Security group*, no como IP):

| Tipo | Puerto | Origen | Motivo |
|---|---|---|---|
| PostgreSQL | 5432 | `sg-web-15` | Solo la instancia web consulta la BD |
| SSH | 22 | `sg-web-15` | Administración de la BD por salto desde web-15 |

**Capturas:** C06 (`sg-web-15`, pestaña *Inbound rules*), C07 (`sg-bd-15`, *Inbound rules* mostrando que el origen es `sg-web-15`).

**Por qué (SC-7, AC-6):** el origen por Security Group sigue a la instancia aunque cambie su IP, y evita abrir `5432` a rangos de red. Sin regla `0.0.0.0/0` hacia la base de datos.

> **Opcional (defensa en profundidad):** cuando retires la salida temporal (sección E), puedes cambiar la regla de **salida** de `sg-bd-15` de `0.0.0.0/0` a solo `10.15.0.0/16`. Las respuestas a conexiones entrantes no se ven afectadas (los SG son con estado). Si lo haces, documéntalo en la bitácora.

---

## D. Instancias EC2

### D1 · Par de llaves para el primer acceso

*EC2 → Key pairs → Create key pair*: nombre `kp-ti3062-15`, tipo **ED25519**, formato `.pem`. Se descarga una vez; guárdalo en `%USERPROFILE%\.ssh\kp-ti3062-15.pem` (`.gitignore` ya excluye `*.pem`) y restringe sus permisos:

```powershell
icacls "$env:USERPROFILE\.ssh\kp-ti3062-15.pem" /inheritance:r /grant:r "${env:USERNAME}:(R)"
```

Este par solo sirve para el usuario inicial `ubuntu`; al terminar el endurecimiento esa cuenta se elimina (paso 02-H).

### D2 · Lanzar web-15

*EC2 → Launch instance*:

| Campo | Valor |
|---|---|
| Nombre | `web-15` |
| AMI | **Ubuntu Server 24.04 LTS** (x86_64) — es la versión sobre la que se probaron los scripts |
| Tipo | `t3.micro` |
| Par de llaves | `kp-ti3062-15` |
| Red | `VPC-15`, subred `sn-publica-15`, *Auto-assign public IP: Enable* |
| Security group | `sg-web-15` (existente) |
| Almacenamiento | Volumen raíz **8 GiB gp3** + *Add new volume*: **16 GiB gp3** (será el volumen LUKS). Total 24 GiB por instancia, igual que la estimación de costos |

### D3 · Lanzar bd-15

Igual que web-15 con estos cambios: nombre `bd-15`, subred `sn-privada-15`, **Auto-assign public IP: Disable**, security group `sg-bd-15`. Mismo almacenamiento (8 + 16 GiB gp3).

### D4 · IP elástica para web-15

*EC2 → Elastic IPs → Allocate* y *Associate* a `web-15`. Así la IP no cambia si detienes e inicias la instancia (la URL, el `/32` y los `known_hosts` siguen válidos). Corresponde al «1 IPv4 pública» de la estimación de costos.

### D5 · Anota las IP privadas

En el detalle de cada instancia: `IP_WEB_PRIV` (10.15.1.x) e `IP_BD_PRIV` (10.15.2.x). Las usarás en los scripts. **No cambian** si detienes/inicias la instancia.

**Debes ver:** `web-15` con IPv4 pública (la elástica) y `bd-15` con **IPv4 pública vacía (`–`)**, ambas en `us-east-1a`, estado *Running*.

**Capturas:** C08 (lista de instancias con nombre, tipo, zona y estado), C09 (detalle de `bd-15` con *Public IPv4 address* vacía y la subred privada), C10 (*EC2 → Volumes*: 4 volúmenes, 8 GiB y 16 GiB por instancia).

**Por qué la zona única (justificación para el informe):** ambas instancias comparten latencia mínima, no se paga transferencia entre zonas y se simplifica el prototipo. No protege de una falla de toda la zona: ese riesgo se compensa con respaldos diarios cifrados y snapshots (CP-9). Es una limitación declarada.

---

## E. Primer acceso, salida temporal (NAT) e instalación de paquetes

`bd-15` no tiene Internet, pero necesita instalar paquetes **una sola vez**. Se abre una salida temporal controlada, se instala **todo** lo necesario (incluida la aplicación) y se retira con evidencia.

### E1 · Configuración SSH local del primer acceso

Archivo `%USERPROFILE%\.ssh\config` (créalo si no existe; reemplaza los valores entre `<>`):

```
Host web-15-inicial
  HostName <IP_ELASTICA_WEB>
  User ubuntu
  IdentityFile ~/.ssh/kp-ti3062-15.pem
  IdentitiesOnly yes

Host bd-15-inicial
  HostName <IP_BD_PRIV>
  User ubuntu
  IdentityFile ~/.ssh/kp-ti3062-15.pem
  IdentitiesOnly yes
  ProxyJump web-15-inicial
```

`ProxyJump` entra a bd-15 **a través** de web-15 sin copiar ninguna llave privada al servidor web.

```powershell
ssh web-15-inicial      # el prompt debe terminar en ubuntu@ip-10-15-1-x  (aún no se llama web-15)
```

### E2 · Crear la NAT temporal (consola → VPC → NAT gateways)

1. *Create NAT gateway*: nombre `nat-temporal-15`, subred **`sn-publica-15`**, *Availability mode: Zonal*, *Connectivity: Public*, *Allocate Elastic IP*.
2. Espera a que el estado sea **Available** (1–2 min). **Anota la hora de creación**: la NAT se cobra por hora y la dejarás poco tiempo.
3. *Route tables → `rt-privada-15` → Routes → Edit*: añade `0.0.0.0/0` → `nat-temporal-15`.
4. Espera 1–2 minutos más y comprueba la salida desde bd-15 antes de instalar: `curl -sI -m 10 https://archive.ubuntu.com | head -1`. En la ejecución real la NAT ya estaba *Available* y la ruta *active*, pero bd-15 tardó cerca de un minuto en tener salida (el primer `apt-get` y `git clone` fallaron por timeout).

**Captura C11:** `rt-privada-15` con la ruta `0.0.0.0/0 → nat-…` y la NAT *Available* (muestra que la salida es temporal y deliberada).

### E3 · Instalar en web-15 y bd-15

Entra a cada instancia (`ssh web-15-inicial`, `ssh bd-15-inicial`) y ejecuta:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/Sherydans12/ti3062-15.git
cd ti3062-15
sudo cp -a ~/ti3062-15 /opt/ti3062-15 && sudo chown -R root:root /opt/ti3062-15 && sudo chmod -R go-w /opt/ti3062-15
```

La copia en `/opt/ti3062-15` es la que usan los documentos 02 y 03: el clon queda en el *home* de `ubuntu`, al que `admin15` no tiene acceso y que `08-retirar-ubuntu.sh` borra (`userdel -r`).

**En bd-15** (necesita la IP privada de web-15):

```bash
sudo bash guia-aws-linux/scripts/00-base.sh bd
sudo bash app-caso/deploy/setup-bd.sh <IP_WEB_PRIV>
```

**En web-15** (necesita la IP privada de bd-15):

```bash
sudo bash guia-aws-linux/scripts/00-base.sh web
sudo bash app-caso/deploy/setup-web.sh <IP_BD_PRIV>
```

`setup-web.sh` pide la contraseña del usuario `app15`. Léela en bd-15 con `sudo cat /root/app15.pass` y pégala en el prompt (no se ve al escribir). **No captures esa pantalla.** Después crea los dos usuarios de la aplicación (`registrador15`, `lector15`) siguiendo el paso 4 de `app-caso/README.md`, sin mostrar contraseñas.

Verifica en web-15:

```bash
curl -ks https://localhost/estado.php          # {"app":"ok","bd":"ok"}
```

**Captura C12:** esa salida con el prompt `@web-15` visible (el hostname se aplica con `00-base.sh`; si aún no lo ves, cierra la sesión y vuelve a entrar).

> Todo lo que necesite Internet debe instalarse **ahora**. Si después falta un paquete, repite E2 temporalmente y vuelve a retirarla.

### E4 · Retirar la salida temporal (obligatorio, con evidencia)

Orden: **ruta → NAT → IP elástica de la NAT**.

1. *Route tables → `rt-privada-15` → Routes → Edit → Delete* la ruta `0.0.0.0/0`. Debe quedar solo `local`.
2. *NAT gateways → `nat-temporal-15` → Actions → Delete NAT gateway* y espera a *Deleted*.
3. *Elastic IPs*: **libera (Release)** la IP elástica que usó la NAT. **No liberes** la de `web-15` (la reconoces porque está *Associated* a la instancia).
4. Comprueba que no quedan cargos activos: *NAT gateways* sin entradas *Available*, *Elastic IPs* solo la de `web-15`.

**Captura C13:** `rt-privada-15` otra vez solo con `local` y la lista de NAT gateways mostrando `nat-temporal-15` en estado *Deleted*.

En bd-15 comprueba el aislamiento (es la prueba P4, ver documento 04):

```bash
ping -c 3 -W 2 8.8.8.8          # debe fallar (100 % packet loss)
curl -m 5 -sS https://example.com   # debe fallar (timeout)
```

**Por qué (SC-7, CM-3):** la salida a Internet queda abierta solo el tiempo necesario, con fecha y hora registradas, y se verifica su cierre. Una BD con salida permanente facilitaría la exfiltración de datos y la descarga de herramientas por un atacante.

---

## Registro en el sistema de gestión

- **Tareas:** T05 pasa a *En curso* al empezar y a *Completada* solo cuando todas las capturas C01–C13 estén registradas.
- **Bitácora:** un registro por acción relevante con **fecha y hora reales** (creación de VPC, creación y retiro de la NAT, lanzamiento de instancias), responsable y evidencias adjuntas.
- **Implementación → Recursos / Security Groups:** actualiza el *Estado* de cada recurso a *Implementado* y registra la IP elástica (puede ocultarse parcialmente) y las IP privadas.
