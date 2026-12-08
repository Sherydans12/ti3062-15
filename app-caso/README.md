# Portal de inventario tecnológico (aplicación del caso · NN 15)

Aplicación web del caso del Proyecto Integrador TI3062. Se despliega en la instancia **web-15** (subred pública) y consulta PostgreSQL en **bd-15** (subred privada, sin Internet). Es distinta del sistema de gestión (`ti3062-15`, Cloudflare Pages).

Pila: Ubuntu Server · Nginx · PHP-FPM (PDO) · PostgreSQL. Datos ficticios.

## Funciones y requerimientos

| Requerimiento | Dónde se cumple |
|---|---|
| RF-01 Registrar equipo (código, nombre, categoría, ubicación, estado); código repetido rechazado | `public/equipo_nuevo.php`, restricción `UNIQUE` en `equipos.codigo` |
| RF-02 Listar y filtrar desde PostgreSQL, 20 filas por página | `public/equipos.php` |
| RF-03 Relación categorías → equipos (FK); consulta sobre dos tablas | `sql/01_esquema.sql`, `public/categorias.php` |
| RF-04 Autenticar y diferenciar *registrador* y *lector*, verificado en el servidor | `src/auth.php`, `requiere_rol()` en cada acción que escribe |
| RNF-03 HTTPS, consultas parametrizadas, validación de entradas, credenciales fuera del repo | `deploy/nginx-ti3062-15.conf`, PDO sin emulación, `src/db.php` |

Modelo de datos: `categorias(id, nombre UNIQUE)` 1:N `equipos(id, codigo UNIQUE, nombre, categoria_id FK, ubicacion, estado CHECK, creado_por FK, creado_en)`; `usuarios(id, identificador UNIQUE, password_hash, rol CHECK)`.

## Controles de seguridad (trazabilidad NIST)

| Control | Medida |
|---|---|
| AC-6 | Usuario `app15` solo con `CONNECT`, `USAGE` y `SELECT/INSERT` sobre las tablas del caso (sin `ALL`, sin `UPDATE/DELETE`, sin superusuario). `pg_hba.conf` solo admite `app15` desde la IP privada de web-15. El lector no puede insertar ni con una solicitud directa (403). |
| SI-10 | Validación de cada campo en el servidor, consultas parametrizadas reales (`ATTR_EMULATE_PREPARES=false`), `CHECK` y `FK` en la BD, escape de toda salida HTML. |
| SC-8 | HTTPS en Nginx (certificado autofirmado de prototipo), HTTP redirige a HTTPS; conexión web→BD con `hostssl`/`sslmode=require`. |
| SC-7 | BD sin IP pública, sin ruta de Internet y puerto 5432 abierto solo al Security Group web. |
| IA-5 | Contraseñas con `password_hash`; mínimo de 12 caracteres al crearlas; sin contraseñas en el código. |
| Otros | CSRF en todos los POST, sesión con `HttpOnly`/`Secure`/`SameSite`, regeneración de ID al ingresar, cierre por inactividad (30 min), cabeceras CSP/`X-Frame-Options`, límite de tasa en `/login.php`, errores solo en el log. |

## Despliegue paso a paso

Orden recomendado (IP privadas de ejemplo: web `10.15.1.X`, bd `10.15.2.Y`).

1. **Copiar la carpeta `app-caso/` a ambas instancias** (por ejemplo con `scp`; para bd-15 usa salto SSH vía web-15 sin copiar llaves privadas al servidor web: `scp -J usuario@IP_WEB ...`).
2. **bd-15** (necesita salida temporal a Internet solo para instalar paquetes):
   ```bash
   sudo bash deploy/setup-bd.sh 10.15.1.X
   ```
   Retira la salida temporal (NAT o ruta) y comprueba el aislamiento con la prueba P4.
3. **web-15**:
   ```bash
   sudo bash deploy/setup-web.sh 10.15.2.Y
   ```
   Pide la contraseña de `app15` (`sudo cat /root/app15.pass` en bd-15). Se guarda en `/etc/ti3062-15/app.env` (root:www-data, 640), nunca en el repositorio.
4. **Crear usuarios** (uno *registrador* y uno *lector*):
   ```bash
   # en web-15: genera el hash (pide la contraseña sin mostrarla)
   php /var/www/ti3062-15/tools/hash_password.php
   # en bd-15: inserta el usuario con el hash obtenido
   sudo -u postgres psql -d ti3062_15 -v ident='registrador15' -v rol='registrador' -v hash='<HASH>' < sql/03_usuario_ejemplo.sql
   ```
   Repite con `lector15` y rol `lector`. No anotes las contraseñas en el repositorio ni en capturas.
5. **Verificar**:
   ```bash
   curl -ks https://localhost/estado.php          # {"app":"ok","bd":"ok"}
   curl -sI http://localhost/ | head -3           # 301 a HTTPS
   ```
   Abre `https://<IP pública de web-15>/` (el navegador avisará del certificado autofirmado), ingresa, registra un equipo y comprueba que aparece en el listado.

## Pruebas relacionadas (P1 a P4 del sistema de gestión)

- **P1** · desde tu equipo: `curl -kI https://<IP pública>/` y uso del formulario en el navegador (inserta y lista).
- **P2** · desde tu equipo: `nmap -Pn -p 22,5432 <IP privada de bd-15>` (sin acceso) y comprobar en la consola de AWS que bd-15 no tiene IP pública.
- **P3** · en web-15: `curl -ks https://localhost/estado.php`, y `psql "host=<IP bd> dbname=ti3062_15 user=app15 sslmode=require" -c '\dt'` (exitoso solo desde web-15).
- **P4** · en bd-15: `ping -c 3 8.8.8.8` y `curl -m 5 https://example.com` (deben fallar).

## Limitaciones y riesgos residuales conocidos

- Certificado TLS autofirmado: protege el tráfico pero el navegador lo advierte. En producción se usaría un dominio con certificado emitido por una autoridad reconocida.
- Sin bloqueo de cuenta por intentos fallidos (solo retardo y límite de tasa por IP en Nginx). Mejora: tabla de intentos y bloqueo temporal.
- Si la aplicación web fuera vulnerada, el atacante tendría los permisos de `app15` (lectura de equipos y usuarios, inserción de equipos y categorías).
- Sin alta disponibilidad: una instancia web y una de base de datos.
