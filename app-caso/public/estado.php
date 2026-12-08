<?php
declare(strict_types=1);
/* Comprobación de salud: solo informa "ok"/"error" (sin detalles internos). Útil para la prueba P3. */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$bd = 'ok';
try {
    require __DIR__ . '/../src/db.php';
    db()->query('SELECT 1')->fetchColumn();
} catch (Throwable $e) {
    $bd = 'error';
    error_log('estado.php: ' . $e->getMessage());
}
if ($bd !== 'ok') {
    http_response_code(503);
}
echo json_encode(['app' => 'ok', 'bd' => $bd]);
