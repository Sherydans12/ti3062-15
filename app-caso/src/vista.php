<?php
declare(strict_types=1);

/* Plantilla HTML común. */

function pagina_inicio(string $titulo, ?array $usuario = null): void
{
    $aviso = tomar_aviso();
    echo '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">';
    echo '<title>' . e($titulo) . ' · ' . e(APP_NOMBRE) . '</title><link rel="stylesheet" href="css/app.css"></head><body>';
    echo '<header class="barra"><div class="contenedor barra-in"><a class="marca" href="equipos.php">' . e(APP_NOMBRE) . '</a>';
    if ($usuario) {
        echo '<nav aria-label="Principal"><a href="equipos.php">Equipos</a><a href="categorias.php">Categorías</a>';
        if ($usuario['rol'] === 'registrador') {
            echo '<a href="equipo_nuevo.php">Registrar equipo</a>';
        }
        echo '</nav><form method="post" action="logout.php" class="sesion"><span>' . e($usuario['identificador']) . ' · ' . e($usuario['rol']) . '</span>' . csrf_campo() . '<button type="submit" class="btn-sec">Salir</button></form>';
    }
    echo '</div></header><main class="contenedor">';
    if ($aviso) {
        echo '<div class="aviso ' . ($aviso['t'] === 'error' ? 'error' : 'ok') . '" role="status">' . e($aviso['m']) . '</div>';
    }
}

function pagina_fin(): void
{
    echo '</main><footer class="contenedor pie">Prototipo académico TI3062 · datos ficticios</footer></body></html>';
}
