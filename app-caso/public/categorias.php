<?php
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
$usuario = requiere_sesion();
$pdo = db();
$errores = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $usuario = requiere_rol('registrador'); // solo el registrador puede crear categorías
    csrf_verificar();
    $nombre = trim((string)($_POST['nombre'] ?? ''));
    $largo = mb_strlen($nombre);
    if ($largo < 3 || $largo > 60) {
        $errores[] = 'El nombre de la categoría debe tener entre 3 y 60 caracteres.';
    } else {
        try {
            $pdo->prepare('INSERT INTO categorias (nombre) VALUES (:n)')->execute([':n' => $nombre]);
            aviso('Categoría «' . $nombre . '» creada.');
            redirigir('categorias.php');
        } catch (PDOException $ex) {
            if ($ex->getCode() === '23505') {
                $errores[] = 'Esa categoría ya existe.';
            } else {
                error_log('Error al crear categoría: ' . $ex->getMessage());
                $errores[] = 'No se pudo crear la categoría.';
            }
        }
    }
}

// Consulta sobre dos tablas relacionadas: categorías y la cantidad de equipos de cada una.
$filas = $pdo->query('SELECT c.id, c.nombre, count(e.id) AS equipos
                      FROM categorias c LEFT JOIN equipos e ON e.categoria_id = c.id
                      GROUP BY c.id, c.nombre ORDER BY c.nombre')->fetchAll();

pagina_inicio('Categorías', $usuario);
?>
<h1>Categorías</h1>
<?php foreach ($errores as $m): ?><div class="aviso error" role="alert"><?= e($m) ?></div><?php endforeach; ?>
<div class="tabla-ancha">
<table>
  <thead><tr><th>Categoría</th><th>Equipos</th><th></th></tr></thead>
  <tbody>
  <?php foreach ($filas as $f): ?>
    <tr><td><?= e($f['nombre']) ?></td><td><?= (int)$f['equipos'] ?></td><td><a href="equipos.php?categoria=<?= (int)$f['id'] ?>">Ver equipos</a></td></tr>
  <?php endforeach; ?>
  </tbody>
</table>
</div>

<?php if ($usuario['rol'] === 'registrador'): ?>
<section class="tarjeta angosta">
  <h2>Nueva categoría</h2>
  <form method="post" action="categorias.php">
    <?= csrf_campo() ?>
    <label>Nombre
      <input type="text" name="nombre" maxlength="60" required>
    </label>
    <button type="submit">Crear categoría</button>
  </form>
</section>
<?php endif; ?>
<?php pagina_fin();
