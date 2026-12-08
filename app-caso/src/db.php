<?php
declare(strict_types=1);

/* Conexión a PostgreSQL con el usuario exclusivo de la aplicación.
   Las credenciales se leen de un archivo fuera del repositorio y de la carpeta pública
   (por defecto /etc/ti3062-15/app.env, propietario root, grupo www-data, modo 640). */

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $archivo = getenv('APP_ENV_FILE') ?: '/etc/ti3062-15/app.env';
    $cfg = is_readable($archivo) ? parse_ini_file($archivo, false, INI_SCANNER_RAW) : false;
    foreach (['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS'] as $clave) {
        if (!is_array($cfg) || !isset($cfg[$clave]) || $cfg[$clave] === '') {
            throw new RuntimeException('Configuración de BD incompleta: falta ' . $clave);
        }
    }

    $dsn = sprintf(
        'pgsql:host=%s;port=%d;dbname=%s;sslmode=%s;connect_timeout=5',
        $cfg['DB_HOST'],
        (int)($cfg['DB_PORT'] ?? 5432),
        $cfg['DB_NAME'],
        $cfg['DB_SSLMODE'] ?? 'require'
    );

    try {
        $pdo = new PDO($dsn, $cfg['DB_USER'], $cfg['DB_PASS'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false, // consultas parametrizadas reales en el servidor
        ]);
    } catch (PDOException $ex) {
        throw new RuntimeException('No se pudo conectar a la BD: ' . $ex->getMessage());
    }
    return $pdo;
}
