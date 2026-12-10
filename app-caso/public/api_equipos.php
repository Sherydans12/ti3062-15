<?php
declare(strict_types=1);
/* Consulta de solo lectura del inventario para el sistema de gestión publicado en Cloudflare.
   La base de datos sigue en la subred privada: solo este servidor la consulta (usuario app15),
   y solo entrega datos a un usuario válido de la aplicación. Nunca expone la tabla usuarios. */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Access-Control-Allow-Origin: https://ti3062-15.pages.dev');
header('Vary: Origin');

function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    responder(405, ['error' => 'Método no permitido']);
}

try {
    require __DIR__ . '/../src/db.php';

    $identificador = is_string($_POST['identificador'] ?? null) ? trim($_POST['identificador']) : '';
    $clave = is_string($_POST['clave'] ?? null) ? $_POST['clave'] : '';

    $st = db()->prepare('SELECT password_hash, rol FROM usuarios WHERE identificador = :ident');
    $st->execute([':ident' => $identificador]);
    $fila = $st->fetch();

    // Se verifica siempre un hash para igualar los tiempos de respuesta.
    $hash = $fila['password_hash'] ?? password_hash('relleno-tiempo-constante', PASSWORD_DEFAULT);
    if (!password_verify($clave, $hash) || !$fila) {
        usleep(400000);
        responder(401, ['error' => 'Usuario o contraseña incorrectos']);
    }

    $equipos = db()->query(
        "SELECT e.codigo, e.nombre, c.nombre AS categoria, e.ubicacion, e.estado,
                to_char(e.creado_en, 'YYYY-MM-DD HH24:MI') AS registrado
         FROM equipos e JOIN categorias c ON c.id = e.categoria_id
         ORDER BY e.creado_en DESC, e.id DESC LIMIT 200"
    )->fetchAll();

    responder(200, ['rol' => $fila['rol'], 'equipos' => $equipos]);
} catch (Throwable $t) {
    error_log('api_equipos.php: ' . $t->getMessage());
    responder(503, ['error' => 'Servicio no disponible']);
}
