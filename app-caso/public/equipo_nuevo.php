<?php
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
$usuario = requiere_rol('registrador'); // RF-04: el lector no puede insertar, ni con una solicitud directa

$pdo = db();
$categorias = $pdo->query('SELECT id, nombre FROM categorias ORDER BY nombre')->fetchAll();

$v = ['codigo' => '', 'nombre' => '', 'categoria_id' => '', 'ubicacion' => '', 'estado' => ESTADOS[0]];
$errores = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_verificar();
    $v['codigo']       = strtoupper(trim((string)($_POST['codigo'] ?? '')));
    $v['nombre']       = trim((string)($_POST['nombre'] ?? ''));
    $v['categoria_id'] = (string)($_POST['categoria_id'] ?? '');
    $v['ubicacion']    = trim((string)($_POST['ubicacion'] ?? ''));
    $v['estado']       = (string)($_POST['estado'] ?? '');

    // Validación de entradas (SI-10)
    if (!preg_match('/^[A-Z0-9][A-Z0-9-]{2,19}$/', $v['codigo'])) {
        $errores[] = 'El código debe tener 3 a 20 caracteres: letras, números o guion (ej. PC-0001).';
    }
    $lnom = mb_strlen($v['nombre']);
    if ($lnom < 3 || $lnom > 100) {
        $errores[] = 'El nombre debe tener entre 3 y 100 caracteres.';
    }
    $catId = filter_var($v['categoria_id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($catId === false) {
        $errores[] = 'Selecciona una categoría.';
    }
    if (mb_strlen($v['ubicacion']) > 100) {
        $errores[] = 'La ubicación no puede superar 100 caracteres.';
    }
    if (!in_array($v['estado'], ESTADOS, true)) {
        $errores[] = 'Selecciona un estado válido.';
    }

    if (!$errores) {
        try {
            $st = $pdo->prepare('INSERT INTO equipos (codigo, nombre, categoria_id, ubicacion, estado, creado_por)
                                 VALUES (:codigo, :nombre, :cat, :ubic, :estado, :por) RETURNING id');
            $st->execute([
                ':codigo' => $v['codigo'], ':nombre' => $v['nombre'], ':cat' => $catId,
                ':ubic' => $v['ubicacion'], ':estado' => $v['estado'], ':por' => $usuario['id'],
            ]);
            $id = (int)$st->fetchColumn();
            aviso('Equipo ' . $v['codigo'] . ' registrado correctamente (ID ' . $id . ').');
            redirigir('equipos.php');
        } catch (PDOException $ex) {
            if ($ex->getCode() === '23505') {
                $errores[] = 'Ya existe un equipo con ese código; no se registró de nuevo.';
            } elseif ($ex->getCode() === '23503') {
                $errores[] = 'La categoría seleccionada no existe.';
            } else {
                error_log('Error al registrar equipo: ' . $ex->getMessage());
                $errores[] = 'No se pudo guardar el equipo. Inténtalo nuevamente.';
            }
        }
    }
}

pagina_inicio('Registrar equipo', $usuario);
?>
<section class="tarjeta">
  <h1>Registrar equipo</h1>
  <?php foreach ($errores as $m): ?><div class="aviso error" role="alert"><?= e($m) ?></div><?php endforeach; ?>
  <form method="post" action="equipo_nuevo.php" class="formulario">
    <?= csrf_campo() ?>
    <label>Código
      <input type="text" name="codigo" value="<?= e($v['codigo']) ?>" maxlength="20" required placeholder="PC-0001">
    </label>
    <label>Nombre
      <input type="text" name="nombre" value="<?= e($v['nombre']) ?>" maxlength="100" required>
    </label>
    <label>Categoría
      <select name="categoria_id" required>
        <option value="">Selecciona…</option>
        <?php foreach ($categorias as $c): ?>
          <option value="<?= (int)$c['id'] ?>" <?= (string)$c['id'] === $v['categoria_id'] ? 'selected' : '' ?>><?= e($c['nombre']) ?></option>
        <?php endforeach; ?>
      </select>
    </label>
    <label>Ubicación
      <input type="text" name="ubicacion" value="<?= e($v['ubicacion']) ?>" maxlength="100">
    </label>
    <label>Estado
      <select name="estado" required>
        <?php foreach (ESTADOS as $s): ?>
          <option value="<?= e($s) ?>" <?= $v['estado'] === $s ? 'selected' : '' ?>><?= e($s) ?></option>
        <?php endforeach; ?>
      </select>
    </label>
    <div class="acciones"><button type="submit">Guardar equipo</button><a class="btn-sec" href="equipos.php">Cancelar</a></div>
  </form>
</section>
<?php pagina_fin();
