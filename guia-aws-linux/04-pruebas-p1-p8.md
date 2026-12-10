# 04 · Pruebas P1 a P8 y evidencias (tarea T10)

Responsable sugerido según el plan: **I2** ejecuta las pruebas con el sistema ya construido por I1 (es la revisión independiente). Las pruebas **P1 a P4 son obligatorias**; P5 a P8 completan la validación de identidad, auditoría y cifrado.

Reglas para que cada prueba cuente como evidencia:

- Ejecútala **tú**, con el sistema real, y registra lo que **realmente** obtuviste, aunque falle. Una prueba fallida bien documentada con su corrección (hallazgo) vale más que una aprobada sin respaldo.
- La captura de terminal muestra el prompt `usuario@web-15` / `usuario@bd-15`, el comando y la salida. La de consola muestra el nombre del recurso.
- No captures contraseñas (`app15`, usuarios de la aplicación), la frase de paso LUKS, el secreto o los códigos TOTP.
- En el sistema: *Validación → Pruebas*: completa **Resultado obtenido** con una frase (qué comando, qué respuesta) y cambia el **Estado** a `Aprobada` o `Fallida`. Adjunta las capturas como evidencias (*Evidencias*, con la referencia `prueba:Px`).

| Prueba | Dónde se ejecuta | Resultado esperado |
|---|---|---|
| P1 | Tu PC e Internet | Aplicación operativa por HTTPS: inserta y lista |
| P2 | Tu PC (red externa) | Sin acceso a bd-15; sin IP pública |
| P3 | web-15 y un origen distinto | Conexión a la BD solo desde web-15 |
| P4 | bd-15 | Sin salida a Internet |
| P5 | Tu PC | SSH como root o con contraseña, rechazado |
| P6 | Tu PC | `admin15` sin código TOTP, rechazado |
| P7 | web-15 (`dev15`, `audit15`) | Comando no autorizado denegado y registrado |
| P8 | bd-15 (y web-15) | Volumen LUKS cerrado ilegible |

---

## P1 · Acceso a la aplicación desde Internet (SC-7, SI-10)

Desde tu PC:

```powershell
curl.exe -kI https://<IP_ELASTICA_WEB>/login.php        # HTTP/1.1 200 OK (o HTTP/2 200)
curl.exe -I http://<IP_ELASTICA_WEB>/                   # 301 Moved Permanently → https
```

En el navegador: abre `https://<IP_ELASTICA_WEB>/` (acepta la advertencia del certificado autofirmado), ingresa como `registrador15`, **registra un equipo** y comprueba que aparece en el listado. Luego ingresa como `lector15` y comprueba que **no** puede registrar (la opción no aparece y una solicitud directa devuelve 403).

**Capturas:** P1-1 (salida de `curl`), P1-2 (formulario enviado y equipo en el listado, mostrando la barra de direcciones con HTTPS), P1-3 (vista del `lector15` sin opción de registro).

## P2 · Escaneo de puertos a bd-15 desde fuera (SC-7)

La IP de bd-15 es privada (`10.15.2.x`): desde Internet **no existe ruta** hacia ella. La prueba documenta eso y, además, que web-15 expone solo lo previsto.

Desde tu PC, preferiblemente en **otra red** (por ejemplo el celular como punto de acceso, para que tu IP no sea la autorizada en SSH):

```powershell
Test-NetConnection <IP_BD_PRIV> -Port 5432        # TcpTestSucceeded : False
Test-NetConnection <IP_BD_PRIV> -Port 22          # TcpTestSucceeded : False
# Si tienes nmap instalado:
nmap -Pn -p 22,80,443,5432 <IP_ELASTICA_WEB>      # 22 filtered (desde red no autorizada), 80/443 open, 5432 closed/filtered
```

En la consola: *EC2 → bd-15 → Details*: **Public IPv4 address** vacío (captura C09 ya hecha; vuelve a mostrarla).

**Capturas:** P2-1 (`Test-NetConnection` a bd-15 fallido), P2-2 (nmap de web-15: solo 80/443 abiertos), P2-3 (detalle de bd-15 sin IPv4 pública).

## P3 · Conexión web → BD con el usuario de aplicación (SC-7, AC-6)

**Desde web-15** (debe funcionar). Te pide la contraseña de `app15`: escríbela sin mostrarla y no captures ese momento:

```bash
psql "host=<IP_BD_PRIV> dbname=ti3062_15 user=app15 sslmode=require" -c '\dt'
psql "host=<IP_BD_PRIV> dbname=ti3062_15 user=app15 sslmode=require" -c "select current_user, ssl from pg_stat_ssl where pid = pg_backend_pid();"
```

Debe listar las tablas `categorias`, `equipos`, `usuarios` y mostrar `ssl = t`.

**Desde otro origen** (debe fallar):

1. En **bd-15** (origen distinto a web-15, la propia máquina): el mismo `psql` con `host=<IP_BD_PRIV>` falla con `FATAL: no pg_hba.conf entry for host …` (el `pg_hba.conf` solo admite la IP de web-15).
2. Desde **tu PC**: `Test-NetConnection <IP_BD_PRIV> -Port 5432` falla (no hay ruta).

Opcional, muestra el control de privilegios (como `app15` desde web-15): `-c "update equipos set nombre='x'"` → `permission denied` (solo `SELECT/INSERT`).

**Capturas:** P3-1 (desde web-15: tablas y `ssl = t`), P3-2 (desde bd-15: `no pg_hba.conf entry`), P3-3 (desde tu PC: puerto 5432 sin conexión).

## P4 · Salida a Internet desde bd-15 (SC-7)

Ejecútala **después** de retirar la NAT (documento 01, paso E4):

```bash
ping -c 3 -W 2 8.8.8.8
curl -m 5 -sS https://example.com ; echo "código de salida: $?"
ip route
```

Resultado esperado: `100% packet loss` y `curl` con timeout (código 28; el nombre sí se resuelve porque el DNS de la VPC está dentro de la red, pero no hay camino hacia Internet). `ip route` mostrará la ruta por defecto hacia el router de la subred (`10.15.2.1`): la falta de salida no está en el servidor sino en la tabla de rutas de la VPC, que no tiene `0.0.0.0/0`. Por eso P4-2 es la evidencia que lo explica.

**Capturas:** P4-1 (los tres comandos en bd-15), P4-2 (consola: `rt-privada-15` solo con `local`; es la misma que C13, vuelve a tomarla el día de la prueba).

## P5 · SSH como root o con contraseña (AC-17)

Desde tu PC:

```powershell
ssh root@<IP_ELASTICA_WEB>                                            # Permission denied (publickey)
ssh -o PubkeyAuthentication=no admin15@<IP_ELASTICA_WEB>              # Permission denied (publickey)
ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password dev15@<IP_ELASTICA_WEB>   # Permission denied (publickey)
ssh ubuntu@<IP_ELASTICA_WEB>                                          # Permission denied (si ya retiraste ubuntu o por AllowGroups)
```

En el servidor, el motivo queda registrado (usuario con rol de auditoría o `admin15`):

```bash
sudo tail -n 200 /var/log/auth.log | grep -Ei 'not allowed|invalid user|failed|refused' | tail -10
```

**Capturas:** P5-1 (los intentos desde tu PC), P5-2 (el log en el servidor, `@web-15` visible). Repite el intento a `root` para bd-15 con `ssh -J web-15 root@<IP_BD_PRIV>` (usa el alias `web-15` de tu configuración SSH, que lleva la llave de `admin15`) y captura el rechazo.

## P6 · SSH administrativo sin código TOTP (IA-2(1))

Desde tu PC:

```powershell
ssh web-15
```

Con la llave aceptada aparece `Verification code:`. **Primero sin código válido:** pulsa Enter (vacío) o escribe `000000` hasta que cierre: debe terminar en `Permission denied (keyboard-interactive)`. **Después con el código vigente**: entra. Haz lo mismo hacia `bd-15` (`ssh bd-15`: pide un código por cada salto).

En el servidor (ya dentro, o con `audit15`) el log muestra el rechazo:

```bash
sudo tail -n 200 /var/log/auth.log | grep -Ei 'google|pam_google|keyboard-interactive|Failed' | tail -10
```

**Capturas:** P6-1 (el prompt `Verification code:` rechazado; **no** muestres códigos válidos), P6-2 (login exitoso con código, `@web-15`/`@bd-15`), P6-3 (log del rechazo).

> `dev15` y `audit15` no usan TOTP por diseño (la pauta exige MFA para el grupo de administración). Dilo en el resultado obtenido para que se entienda.

## P7 · Comando no autorizado en sudoers (AC-6, AU-12)

En web-15 como `dev15` (`ssh web-15-dev`):

```bash
sudo -l
sudo systemctl stop ssh        # debe decir que no está permitido para dev15
sudo cat /etc/shadow           # idem
sudo systemctl status nginx    # este sí está permitido
```

Mensaje esperado: `Sorry, user dev15 is not allowed to execute '/usr/bin/systemctl stop ssh' as root on web-15.`

Luego, como `audit15` (`ssh web-15-audit`), busca el rastro:

```bash
sudo ausearch -k sudo_exec -ts recent -i | tail -30
sudo ausearch -m USER_CMD -ts recent -i | tail -30
sudo tail -n 200 /var/log/auth.log | grep -i 'dev15' | tail -10
```

Debes ver el intento de `dev15` (`res=failed` / `command not allowed`) en auditd y en `auth.log`. Consúltalo en una sesión interactiva: sin terminal, `ausearch` no lee el registro. Si una consulta no muestra el evento, usa la otra: `sudo_exec` registra la ejecución de `sudo` y `USER_CMD` el comando y su resultado.

**Capturas:** P7-1 (denegación en `dev15`), P7-2 (`ausearch` con el evento), P7-3 (`auth.log`).

## P8 · Lectura del volumen LUKS cerrado (SC-28)

En bd-15 (repite en web-15 si quieres), como `admin15`:

```bash
sudo bloquear-respaldos
lsblk -f
sudo file -s /dev/nvme1n1                          # LUKS encrypted file, ver 2 …
sudo mkdir -p /mnt/prueba && sudo mount /dev/nvme1n1 /mnt/prueba    # unknown filesystem type 'crypto_LUKS'
sudo hexdump -C -n 256 /dev/nvme1n1 | head -8      # cabecera "LUKS" y bytes sin sentido
sudo head -c 64M /dev/nvme1n1 | grep -a -c -E 'ti3062|categorias|CREATE'   # 0 coincidencias en texto claro
```

Después `sudo desbloquear-respaldos` y muestra, con el volumen abierto, que `ls /respaldos/bd` sí funciona (contraste).

**Capturas:** P8-1 (volumen cerrado: `lsblk -f`, `file -s`, fallo de `mount`, 0 coincidencias), P8-2 (contraste con el volumen abierto).

---

## Hallazgos y correcciones

Si una prueba falla, no la retoques: en *Validación → Hallazgos* regístrala (qué falló, severidad, causa), aplica la corrección, **repite la prueba** y registra el resultado final. Eso demuestra que el proceso de validación funciona.

## Cierre de la validación

Cuando las ocho pruebas estén ejecutadas: actualiza el análisis CIA con los resultados reales (cada pilar apunta a las pruebas que lo respaldan), los riesgos residuales y las mejoras propuestas, y genera el PDF final desde el sistema (el sistema calcula la lista de verificación de la pauta a partir de tus datos).
