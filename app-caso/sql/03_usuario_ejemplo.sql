-- Plantilla para crear un usuario de la aplicación. NO contiene contraseñas.
-- 1) En web-15 genera el hash:   php /var/www/ti3062-15/tools/hash_password.php
-- 2) En bd-15 ejecuta (reemplaza los valores):
--      sudo -u postgres psql -d ti3062_15 -v ident='registrador15' -v rol='registrador' -v hash='<HASH>' < 03_usuario_ejemplo.sql
--    (se usa redirección "<" y no "-f" porque el usuario postgres no puede leer la carpeta personal del administrador)
SET ROLE ti3062_owner;
INSERT INTO usuarios (identificador, password_hash, rol) VALUES (:'ident', :'hash', :'rol');
RESET ROLE;
