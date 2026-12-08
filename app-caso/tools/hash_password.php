<?php
declare(strict_types=1);
/* Genera el hash de una contraseña para crear usuarios de la aplicación (se ejecuta por CLI en web-15).
   La contraseña se lee sin eco y nunca se escribe en disco.
   Uso: php tools/hash_password.php */

if (PHP_SAPI !== 'cli') {
    exit("Solo por línea de comandos.\n");
}

fwrite(STDERR, 'Contraseña (no se muestra): ');
shell_exec('stty -echo 2>/dev/null');
$clave = rtrim((string)fgets(STDIN), "\r\n");
shell_exec('stty echo 2>/dev/null');
fwrite(STDERR, "\n");

if (strlen($clave) < 12) {
    fwrite(STDERR, "Usa al menos 12 caracteres.\n");
    exit(1);
}
echo password_hash($clave, PASSWORD_DEFAULT), "\n";
