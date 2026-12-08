<?php
declare(strict_types=1);

/* Arranque común: cabeceras de seguridad, sesión y utilidades. */

const APP_NOMBRE = 'Portal de inventario tecnológico';
const ESTADOS = ['Operativo', 'En reparación', 'En bodega', 'Dado de baja'];
const POR_PAGINA = 20;
const INACTIVIDAD_MAX = 1800; // 30 minutos

/* Errores no controlados: se registran en el log y el usuario solo ve un mensaje genérico. */
set_exception_handler(function (Throwable $t): void {
    error_log('Error no controlado: ' . $t->getMessage() . ' en ' . $t->getFile() . ':' . $t->getLine());
    if (!headers_sent()) {
        http_response_code(503);
        header('Content-Type: text/plain; charset=utf-8');
    }
    echo 'Servicio no disponible. Inténtalo más tarde.';
});

header_remove('X-Powered-By');
header("Content-Security-Policy: default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');

$esHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_name('inv15');
session_set_cookie_params([
    'lifetime' => 0,
    'path'     => '/',
    'secure'   => $esHttps,
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

if (isset($_SESSION['ultima_actividad']) && (time() - (int)$_SESSION['ultima_actividad']) > INACTIVIDAD_MAX) {
    $_SESSION = [];
    session_regenerate_id(true);
}
$_SESSION['ultima_actividad'] = time();

require __DIR__ . '/db.php';
require __DIR__ . '/auth.php';
require __DIR__ . '/vista.php';

/** Escapa texto para HTML. */
function e(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function redirigir(string $destino): void
{
    header('Location: ' . $destino);
    exit;
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_campo(): string
{
    return '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">';
}

/** Rechaza la solicitud POST si el token CSRF no coincide. */
function csrf_verificar(): void
{
    $enviado = (string)($_POST['csrf'] ?? '');
    if ($enviado === '' || !hash_equals((string)($_SESSION['csrf'] ?? ''), $enviado)) {
        http_response_code(400);
        exit('Solicitud inválida. Recarga la página e inténtalo de nuevo.');
    }
}

function aviso(string $mensaje, string $tipo = 'ok'): void
{
    $_SESSION['aviso'] = ['m' => $mensaje, 't' => $tipo];
}

function tomar_aviso(): ?array
{
    $a = $_SESSION['aviso'] ?? null;
    unset($_SESSION['aviso']);
    return $a;
}
