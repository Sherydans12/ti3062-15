<?php
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';

if (usuario_actual()) {
    redirigir('equipos.php');
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_verificar();
    $ident = trim((string)($_POST['identificador'] ?? ''));
    $clave = (string)($_POST['clave'] ?? '');
    if ($ident === '' || $clave === '' || strlen($ident) > 40 || strlen($clave) > 200) {
        $error = 'Ingresa usuario y contraseña.';
    } elseif (iniciar_sesion($ident, $clave) === null) {
        $error = 'Usuario o contraseña incorrectos.';
    } else {
        redirigir('equipos.php');
    }
}

pagina_inicio('Ingresar');
?>
<section class="tarjeta angosta">
  <h1>Ingresar</h1>
  <?php if ($error !== ''): ?><div class="aviso error" role="alert"><?= e($error) ?></div><?php endif; ?>
  <form method="post" action="login.php" autocomplete="off">
    <?= csrf_campo() ?>
    <label>Usuario
      <input type="text" name="identificador" maxlength="40" required autofocus>
    </label>
    <label>Contraseña
      <input type="password" name="clave" maxlength="200" required autocomplete="current-password">
    </label>
    <button type="submit">Ingresar</button>
  </form>
</section>
<?php pagina_fin();
