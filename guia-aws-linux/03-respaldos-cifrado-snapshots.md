# 03 · Volumen LUKS, respaldos con cron, restauración y snapshots (tareas T08 y T11)

Responsables sugeridos según el plan: **T08 → I2** (LUKS y cron) y **T11 → I1** (restauración probada y snapshots). Se ejecuta en **ambas** instancias salvo donde se indique. Requiere haber hecho el documento 02 (usuarios y SSH); entra como `admin15`.

Objetivos que cubre: cifrado en reposo (SC-28), respaldo diario (CP-9), restauración probada con tiempo medido (CP-10), snapshots de todos los volúmenes.

| Objetivo de recuperación | Meta (del análisis) | Cómo se cumple |
|---|---|---|
| RPO ≤ 24 h | Se pierden como máximo las últimas 24 h de datos | Cron diario a las 02:30 (bd-15) y 02:45 (web-15) |
| RTO ≤ 2 h | La BD vuelve a operar en menos de 2 h | Se mide el tiempo de restauración en el paso D |

---

## A · Identificar el volumen adicional

Cada instancia tiene un volumen de 16 GiB sin uso (el que agregaste al lanzarla).

```bash
lsblk
```

Debes ver el disco raíz (`nvme0n1`, 8 GiB, con particiones montadas) y otro sin particiones ni punto de montaje (`nvme1n1`, 16 GiB). **Confirma el nombre antes de formatear**: el script se niega a tocar discos con sistema de archivos o montados, pero la responsabilidad de elegir el correcto es tuya.

## B · Crear el volumen cifrado LUKS (ambas)

```bash
cd /opt/ti3062-15/guia-aws-linux/scripts
sudo bash 06-luks.sh /dev/nvme1n1
```

> En web-15 (1 GiB de RAM con Nginx y PHP-FPM activos) `cryptsetup` puede avisar *keyslot operation could fail as it requires more than available memory* y bajar la memoria de argon2id (en la ejecución real quedó en ~117 MiB en vez de 256 MiB). El volumen funciona igual; compensa con una frase de paso larga.

Qué hace el script:

1. Muestra el disco y exige escribir `SI`.
2. `cryptsetup luksFormat` con **LUKS2**, `aes-xts-plain64` de 512 bits y derivación de clave **argon2id** con 256 MiB (ajustado a la memoria de una `t3.micro`: 1 GiB). Te pide la **frase de paso** dos veces.
3. Abre el volumen como `/dev/mapper/respaldos`, crea ext4 y lo monta en `/respaldos` con permisos `700 root:root`.
4. Agrega entradas a `/etc/crypttab` y `/etc/fstab` con `noauto`/`nofail`: **el volumen no se abre solo al arrancar**.
5. Instala los ayudantes `desbloquear-respaldos` y `bloquear-respaldos` en `/usr/local/sbin`.

> **La frase de paso:** usa una larga (4 palabras o más) y guárdala en un gestor de contraseñas. **Sin ella los respaldos son irrecuperables.** No la captures. Usa una distinta en cada instancia o la misma, pero decide y registra *dónde* se guarda (no su valor).
>
> **Copia de la cabecera LUKS:** el script imprime el comando `cryptsetup luksHeaderBackup`. Guarda ese archivo **fuera de la instancia** (si la cabecera se daña, el volumen se pierde aunque tengas la frase).

Verificación y captura:

```bash
lsblk -f
sudo cryptsetup status respaldos
df -h /respaldos
sudo cryptsetup luksDump /dev/nvme1n1 | grep -E 'Version|Cipher|PBKDF'
```

**Captura C24** (web-15) y **C25** (bd-15): esos comandos con el prompt visible. Debe verse tipo `crypto_LUKS`, `LUKS2`, `aes-xts-plain64` y `argon2id`.

**Por qué LUKS y noauto (SC-28):** un snapshot, un volumen desacoplado o un disco copiado solo contienen texto cifrado. Con `noauto`, la clave no queda guardada en el servidor para abrirlo automáticamente: tras un reinicio hay que desbloquearlo a mano (ver paso F).

---

## C · Respaldos automáticos con cron

Los scripts respaldan **solo hacia `/respaldos`** y **fallan sin escribir nada** si el volumen está cerrado (así nunca se respalda en el disco sin cifrar).

| Instancia | Script | Qué respalda | Cron |
|---|---|---|---|
| bd-15 | `respaldo-bd.sh` | `pg_dump` en formato *custom* comprimido de la base `ti3062_15`, verificación del catálogo con `pg_restore --list`, suma `sha256`, retención 14 días | `30 2 * * *` |
| web-15 | `respaldo-web.sh` | `tar.gz` de `/var/www/ti3062-15`, `/etc/nginx` y `/etc/ti3062-15` (configuración de la app), `sha256`, retención 14 días | `45 2 * * *` |

Las horas son del reloj del servidor (UTC en las AMI de Ubuntu en AWS).

Instalación y primera ejecución inmediata:

```bash
sudo bash 07-respaldos.sh bd --ahora      # en bd-15
sudo bash 07-respaldos.sh web --ahora     # en web-15
```

El archivo de cron queda en `/etc/cron.d/ti3062-15-respaldo` y el registro en `/var/log/ti3062-respaldo.log` y en `journal` (`logger -t respaldo-bd`).

```bash
sudo cat /etc/cron.d/ti3062-15-respaldo
sudo ls -lh /respaldos/bd /respaldos/web
sudo tail -n 5 /var/log/ti3062-respaldo.log
```

**Captura C26** (bd-15): el contenido del cron, el listado de `/respaldos/bd` (archivo `.dump` y `.sha256`) y la línea `OK respaldo …` del registro. Haz otra igual en web-15 si quieres respaldar también esa evidencia.

**Prueba de la protección:** con el volumen cerrado, el respaldo debe fallar:

```bash
sudo bloquear-respaldos
sudo /usr/local/sbin/respaldo-bd.sh ; echo "código de salida: $?"     # ERROR … no está montado, código 2
sudo desbloquear-respaldos                                            # pide la frase de paso
```

**Por qué (CP-9):** copias automáticas, verificadas (suma de comprobación y catálogo legible), con retención limitada y almacenadas cifradas. El respaldo de la BD se genera con `pg_dump` como usuario `postgres` y el archivo lo escribe `root` con permisos `600`.

---

## D · Restauración probada y tiempo medido (bd-15, tarea T11)

El respaldo solo sirve si se puede restaurar. `restaurar-prueba.sh` restaura el último respaldo en una base **temporal** (`restauracion_prueba`), compara el número de filas de las tablas contra la base real, mide el tiempo y **elimina** la base temporal. No toca la base de producción.

```bash
sudo /usr/local/sbin/restaurar-prueba.sh
```

Salida esperada (los números dependen de tus datos): suma `OK`, tabla de `categorias`, `equipos` y `usuarios` con `original = restaurada` y `OK` en cada fila, `Tiempo de restauración: N s` y `RESULTADO: restauración verificada.`

**Captura C27:** la salida completa. El tiempo observado se registra en *Validación → Mejoras / Disponibilidad* del sistema como evidencia del RTO (compáralo con la meta de 2 h; en un prototipo pequeño serán segundos, recuerda aclarar que con más datos crecería).

Para que la prueba sea más convincente, **antes** de respaldar registra un equipo nuevo desde la aplicación, respalda y comprueba que la restauración incluye esa fila (`equipos` aumenta en 1).

> **Restauración real tras una pérdida** (no es necesaria para la evaluación, queda documentada): en un servidor nuevo, `deploy/setup-bd.sh` crea los roles (`ti3062_owner`, `app15`) y la base `ti3062_15`; después `sudo -u postgres pg_restore --clean --if-exists --dbname=ti3062_15 < /respaldos/bd/<archivo>.dump` repone los datos (el dump conserva propietarios y permisos).

---

## E · Snapshots de todos los volúmenes (consola EC2, tarea T11)

Cada instancia tiene **dos** volúmenes (raíz 8 GiB y `/respaldos` 16 GiB): son **cuatro snapshots** en total. Hazlos **después** de terminar el endurecimiento y de haber ejecutado un respaldo, para que reflejen el estado final.

*EC2 → Volumes →* selecciona cada volumen → *Actions → Create snapshot*:

| Volumen | Descripción sugerida |
|---|---|
| raíz de web-15 | `snap-web-15-raiz-AAAAMMDD` |
| `/respaldos` de web-15 | `snap-web-15-respaldos-AAAAMMDD` |
| raíz de bd-15 | `snap-bd-15-raiz-AAAAMMDD` |
| `/respaldos` de bd-15 | `snap-bd-15-respaldos-AAAAMMDD` |

Agrega la etiqueta `Name` con ese mismo texto. Espera a que el estado sea **Completed**.

**Captura C28:** *EC2 → Snapshots* con los cuatro snapshots en *Completed* (descripción y tamaño visibles).

**Por qué (CP-9, disponibilidad):** el snapshot protege contra la pérdida del volumen o de la instancia (también compensa el riesgo de zona única, porque un snapshot puede restaurarse en otra zona). El snapshot del volumen LUKS contiene solo datos cifrados. El costo es el de los bloques cambiados; coincide con el supuesto del análisis (snapshot mensual).

---

## F · Después de reiniciar o detener las instancias

Los respaldos de `cron` fallan mientras `/respaldos` esté cerrado (queda registrado). Tras **cada** reinicio o inicio de la instancia:

```bash
sudo desbloquear-respaldos        # pide la frase de paso; abre y monta /respaldos
```

Antes de una demostración o de las pruebas, confirma con `mountpoint /respaldos` que está montado.

> **AWS Academy:** al terminar la sesión del laboratorio las instancias se **detienen solas** (en la ejecución real, a las ~4 h). Al volver a iniciar el lab: `/respaldos` queda cerrado en ambas (desbloquéalo), el `cron` de esa madrugada no corrió si estaban apagadas, y las credenciales de la AWS CLI cambian (cópialas de nuevo desde *AWS Details*). Las IP privadas y la elástica no cambian al detener/iniciar, y los scripts no necesitan reconfiguración.

---

## Registro en el sistema de gestión

- **Endurecimiento → Cifrado en reposo / Respaldo / Restauración:** actualiza el estado y, en *Validación*, registra el tiempo medido de restauración (RTO observado).
- **Bitácora:** respaldo inicial, prueba de restauración (fecha y hora reales, responsable), snapshots (con los IDs `snap-…`).
- **Riesgos residuales:** frase de paso en una sola persona, desbloqueo manual tras reinicio, falla de zona (mitigada por snapshots), certificado autofirmado.
