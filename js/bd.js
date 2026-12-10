'use strict';
/* Consulta de solo lectura: web-15 valida el usuario y responde con los equipos de bd-15.
   La contraseña viaja por HTTPS y no se guarda en el navegador. */
(() => {
  const API = 'https://3.208.33.215/api_equipos.php';
  const COLUMNAS = ['codigo', 'nombre', 'categoria', 'ubicacion', 'estado', 'registrado'];
  const form = document.getElementById('consulta');
  const mensaje = document.getElementById('mensaje');
  const tabla = document.getElementById('tabla');

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    mensaje.textContent = 'Consultando…';
    tabla.hidden = true;
    try {
      const r = await fetch(API, { method: 'POST', body: new URLSearchParams(new FormData(form)) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      const filas = d.equipos.map(equipo => {
        const tr = document.createElement('tr');
        for (const c of COLUMNAS) {
          const td = document.createElement('td');
          td.textContent = equipo[c];
          tr.appendChild(td);
        }
        return tr;
      });
      tabla.tBodies[0].replaceChildren(...filas);
      tabla.hidden = false;
      mensaje.textContent = `${d.equipos.length} equipo(s) · consultado a las ${new Date().toLocaleTimeString('es-CL')} · rol ${d.rol}`;
    } catch (err) {
      mensaje.textContent = err instanceof TypeError || err instanceof SyntaxError
        ? 'No se pudo contactar el servidor. Revise que el laboratorio esté encendido y que el certificado esté aceptado.'
        : err.message;
    }
  });
})();
