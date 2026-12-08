<?php
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
$usuario = requiere_sesion();

/* Filtros (RF-02): texto, categoría y estado. Todo viaja como parámetro de la consulta. */
$q = trim((string)($_GET['q'] ?? ''));
$q = mb_substr($q, 0, 60);
$cat = filter_var($_GET['categoria'] ?? '', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$cat = $cat === false ? null : $cat;
$estado = in_array($_GET['estado'] ?? '', ESTADOS, true) ? (string)$_GET['estado'] : '';
$pagina = max(1, (int)($_GET['p'] ?? 1));

$donde = [];
$par = [];
if ($q !== '') {
    $patron = '%' . addcslashes($q, '%_\\') . '%';
    $donde[] = '(e.codigo ILIKE :q1 OR e.nombre ILIKE :q2 OR e.ubicacion ILIKE :q3)';
    $par[':q1'] = $par[':q2'] = $par[':q3'] = $patron;
}
if ($cat !== null) {
    $donde[] = 'e.categoria_id = :cat';
    $par[':cat'] = $cat;
}
if ($estado !== '') {
    $donde[] = 'e.estado = :estado';
    $par[':estado'] = $estado;
}
$filtro = $donde ? ' WHERE ' . implode(' AND ', $donde) : '';

$pdo = db();
$st = $pdo->prepare('SELECT count(*) FROM equipos e' . $filtro);
$st->execute($par);
$total = (int)$st->fetchColumn();
$paginas = max(1, (int)ceil($total / POR_PAGINA));
$pagina = min($pagina, $paginas);

$sql = 'SELECT e.id, e.codigo, e.nombre, c.nombre AS categoria, e.ubicacion, e.estado, e.creado_en
        FROM equipos e JOIN categorias c ON c.id = e.categoria_id' . $filtro . '
        ORDER BY e.creado_en DESC, e.id DESC LIMIT :lim OFFSET :off';
$st = $pdo->prepare($sql);
foreach ($par as $k => $v) {
    $st->bindValue($k, $v, is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR);
}
$st->bindValue(':lim', POR_PAGINA, PDO::PARAM_INT);
$st->bindValue(':off', ($pagina - 1) * POR_PAGINA, PDO::PARAM_INT);
$st->execute();
$equipos = $st->fetchAll();

$categorias = $pdo->query('SELECT id, nombre FROM categorias ORDER BY nombre')->fetchAll();

function enlace_pagina(int $p, string $q, ?int $cat, string $estado): string
{
    return 'equipos.php?' . http_build_query(array_filter(['q' => $q, 'categoria' => $cat, 'estado' => $estado, 'p' => $p > 1 ? $p : null], fn($v) => $v !== null && $v !== ''));
}

pagina_inicio('Inventario', $usuario);
?>
<h1>Inventario de equipos</h1>
<form method="get" action="equipos.php" class="filtros">
  <label>Buscar
    <input type="search" name="q" value="<?= e($q) ?>" maxlength="60" placeholder="Código, nombre o ubicación">
  </label>
  <label>Categoría
    <select name="categoria">
      <option value="">Todas</option>
      <?php foreach ($categorias as $c): ?>
        <option value="<?= (int)$c['id'] ?>" <?= $cat === (int)$c['id'] ? 'selected' : '' ?>><?= e($c['nombre']) ?></option>
      <?php endforeach; ?>
    </select>
  </label>
  <label>Estado
    <select name="estado">
      <option value="">Todos</option>
      <?php foreach (ESTADOS as $s): ?>
        <option value="<?= e($s) ?>" <?= $estado === $s ? 'selected' : '' ?>><?= e($s) ?></option>
      <?php endforeach; ?>
    </select>
  </label>
  <button type="submit">Filtrar</button>
  <a class="btn-sec" href="equipos.php">Limpiar</a>
</form>

<p class="resumen"><?= $total ?> equipo(s) · página <?= $pagina ?> de <?= $paginas ?></p>
<div class="tabla-ancha">
<table>
  <thead><tr><th>Código</th><th>Nombre</th><th>Categoría</th><th>Ubicación</th><th>Estado</th><th>Registrado</th></tr></thead>
  <tbody>
  <?php foreach ($equipos as $f): ?>
    <tr>
      <td><strong><?= e($f['codigo']) ?></strong></td>
      <td><?= e($f['nombre']) ?></td>
      <td><?= e($f['categoria']) ?></td>
      <td><?= e($f['ubicacion']) ?></td>
      <td><?= e($f['estado']) ?></td>
      <td><?= e(substr((string)$f['creado_en'], 0, 16)) ?></td>
    </tr>
  <?php endforeach; ?>
  <?php if (!$equipos): ?><tr><td colspan="6" class="vacio">No hay equipos que coincidan.</td></tr><?php endif; ?>
  </tbody>
</table>
</div>

<?php if ($paginas > 1): ?>
<nav class="paginas" aria-label="Paginación">
  <?php if ($pagina > 1): ?><a href="<?= e(enlace_pagina($pagina - 1, $q, $cat, $estado)) ?>">« Anterior</a><?php endif; ?>
  <span>Página <?= $pagina ?> / <?= $paginas ?></span>
  <?php if ($pagina < $paginas): ?><a href="<?= e(enlace_pagina($pagina + 1, $q, $cat, $estado)) ?>">Siguiente »</a><?php endif; ?>
</nav>
<?php endif; ?>
<?php pagina_fin();
