<?php
declare(strict_types=1);

/* Autenticación y autorización. Los permisos se verifican siempre en el servidor:
   ocultar un botón al lector no es una medida de autorización. */

function usuario_actual(): ?array
{
    return $_SESSION['usuario'] ?? null;
}

function requiere_sesion(): array
{
    $u = usuario_actual();
    if ($u === null) {
        redirigir('login.php');
    }
    return $u;
}

/** Exige un rol concreto; si no lo tiene responde 403. */
function requiere_rol(string $rol): array
{
    $u = requiere_sesion();
    if ($u['rol'] !== $rol) {
        http_response_code(403);
        pagina_inicio('Acceso denegado', $u);
        echo '<section class="tarjeta"><h2>Acceso denegado</h2><p>Tu rol (' . e($u['rol']) . ') no permite esta acción.</p><p><a href="equipos.php">Volver al inventario</a></p></section>';
        pagina_fin();
        exit;
    }
    return $u;
}

/** Valida credenciales. Devuelve el usuario o null; no distingue "usuario inexistente" de "clave errónea". */
function iniciar_sesion(string $identificador, string $clave): ?array
{
    $st = db()->prepare('SELECT id, identificador, password_hash, rol FROM usuarios WHERE identificador = :ident');
    $st->execute([':ident' => $identificador]);
    $fila = $st->fetch();

    // Se verifica siempre un hash para igualar los tiempos de respuesta.
    $hash = $fila['password_hash'] ?? password_hash('relleno-tiempo-constante', PASSWORD_DEFAULT);
    $ok = password_verify($clave, $hash);

    if (!$fila || !$ok) {
        usleep(400000); // frena la fuerza bruta; Nginx limita además la tasa de /login.php
        return null;
    }

    session_regenerate_id(true); // evita la fijación de sesión
    $_SESSION['usuario'] = ['id' => (int)$fila['id'], 'identificador' => $fila['identificador'], 'rol' => $fila['rol']];
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['usuario'];
}

function cerrar_sesion(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Lax']);
    }
    session_destroy();
}
