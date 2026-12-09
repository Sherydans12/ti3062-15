/* Arranque, navegación y manejo de eventos. */
'use strict';

const NAV = [
  ['resumen', 'Panel de resumen'], ['planificacion', 'Gestión y planificación'], ['problematica', 'Problemática y requerimientos'],
  ['cloud', 'Análisis cloud y multicloud'], ['nist', 'Controles NIST'], ['implementacion', 'Implementación'],
  ['bitacora', 'Bitácora'], ['evidencias', 'Evidencias'], ['validacion', 'Validación'], ['cierre', 'Evaluación final'], ['documento', 'Documento y datos']
];

const App = {
  view: 'resumen',
  pdfUrl: null,

  rerender() {
    const y = window.scrollY;
    $('#nav').innerHTML = NAV.map(([k, l]) => `<a href="#${k}" class="${k === App.view ? 'on' : ''}">${l}</a>`).join('');
    $('#main').innerHTML = VIEWS[App.view]();
    const s = Store.get();
    $('#brand-sub').textContent = `${s.meta.tituloProyecto || 'Proyecto'} · NN ${s.meta.nn}`;
    window.scrollTo(0, y);
  },
  go(v) { App.view = VIEWS[v] ? v : 'resumen'; App.rerender(); window.scrollTo(0, 0); },
  toast(msg, tipo = '') {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + tipo;
    clearTimeout(App._tt); App._tt = setTimeout(() => (t.className = 'toast'), 4000);
  },
  download(nombre, contenido, mime) {
    const b = contenido instanceof Blob ? contenido : new Blob([contenido], { type: mime });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  async pdf(modo) {
    const msg = $('#pdfmsg'); msg.textContent = 'Generando…';
    try {
      const doc = await PDF.build(Store.get());
      const nn = Store.get().meta.nn;
      if (modo === 'download') { doc.save(`documento-tecnico-ti3062-${nn}.pdf`); msg.textContent = `PDF generado (${doc.getNumberOfPages()} páginas) el ${fmtDateTime()}.`; }
      else {
        if (App.pdfUrl) URL.revokeObjectURL(App.pdfUrl);
        App.pdfUrl = URL.createObjectURL(doc.output('blob'));
        const f = $('#pdfframe'); f.src = App.pdfUrl; f.hidden = false;
        msg.textContent = `Vista previa generada (${doc.getNumberOfPages()} páginas) el ${fmtDateTime()}.`;
      }
    } catch (e) { console.error(e); msg.textContent = 'Error al generar el PDF: ' + e.message; App.toast('Error al generar el PDF', 'bad'); }
  }
};

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, key = el.dataset.key, i = el.dataset.i != null ? +el.dataset.i : null;
  switch (act) {
    case 'add': openForm(key, null); break;
    case 'edit': openForm(key, i); break;
    case 'del': {
      const cfg = COLLECTIONS[key]; const a = getPath(Store.get(), cfg.path);
      if (confirm(`¿Eliminar este registro de "${cfg.titulo}"? Esta acción no se puede deshacer.`)) { a.splice(i, 1); Store.save(); App.rerender(); }
      break;
    }
    case 'modal-cancel': closeModal(); break;
    case 'img-clear': modalCtx.img = null; $('[data-img=prev]').hidden = true; el.hidden = true; break;
    case 'zoom': {
      const e = Store.get().evidencias.find((x) => x.id === el.dataset.id);
      if (e) $('#modal').innerHTML = `<div class="modal-back" data-act="modal-cancel"><div class="modal wide"><h3>${esc(e.titulo)}</h3><img class="zoom" src="${e.imagen}" alt="${esc(e.titulo)}"><p class="muted">${esc(e.descripcion)}</p></div></div>`;
      break;
    }
    case 'pdf-download': App.pdf('download'); break;
    case 'pdf-preview': App.pdf('preview'); break;
    case 'export': {
      App.download('proyecto-15.json', Store.exportJSON(), 'application/json');
      App.toast('Exportado proyecto-15.json'); break;
    }
    case 'restore':
      if (confirm('Se reemplazarán los datos del navegador por los de data/proyecto-15.json del sitio. ¿Continuar?')) {
        try { await Store.restoreFromRepo(); App.rerender(); App.toast('Proyecto restaurado desde data/proyecto-15.json'); }
        catch (e) { App.toast('No se pudo leer data/proyecto-15.json (¿abierto sin servidor?). Usa Importar JSON.', 'bad'); }
      }
      break;
    case 'wipe':
      if (confirm('Se borrarán todos los datos guardados en este navegador. Exporta antes el JSON si los necesitas. ¿Continuar?')) {
        await Store.wipe(); try { await Store.restoreFromRepo(); } catch (e) { /* sin semilla */ } App.rerender(); App.toast('Datos del navegador reiniciados');
      }
      break;
  }
});

// matches() y no ev.target.id: el campo name="id" del formulario tapa la propiedad form.id
document.addEventListener('submit', (ev) => { if (ev.target.matches('#mform')) { ev.preventDefault(); submitForm(); } });

document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.matches('input[data-act=import]')) {
    const f = t.files[0]; if (!f) return;
    try {
      const txt = await f.text();
      if (confirm(`Se reemplazará el proyecto actual por el contenido de "${f.name}". ¿Continuar?`)) { await Store.importJSON(txt); App.rerender(); App.toast('Proyecto importado y restaurado'); }
    } catch (e) { App.toast(e.message, 'bad'); }
    t.value = '';
  } else if (t.matches('[data-img=file]')) {
    if (t.files[0]) setModalImage(t.files[0]);
  } else if (t.name === 'codigo' && t.closest('#mform')) {
    const code = t.value.trim().toUpperCase(); t.value = code;
    const nom = $('#mform [name=nombre]');
    if (nom && !nom.value && NIST_CATALOGO[code]) nom.value = NIST_CATALOGO[code];
  }
});

document.addEventListener('input', (ev) => {
  const t = ev.target; const p = t.dataset && t.dataset.bind;
  if (p) { setPath(Store.get(), p, t.value); Store.save(); if (p.startsWith('meta.tituloProyecto') || p.startsWith('meta.nn')) $('#brand-sub').textContent = `${Store.get().meta.tituloProyecto || 'Proyecto'} · NN ${Store.get().meta.nn}`; }
});

document.addEventListener('paste', (ev) => {
  if (!modalCtx || !$('[data-img=prev]')) return;
  const item = Array.from(ev.clipboardData?.items || []).find((x) => x.type.startsWith('image/'));
  if (item) { ev.preventDefault(); setModalImage(item.getAsFile()); }
});

document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && modalCtx) closeModal(); else if (ev.key === 'Escape' && $('#modal .modal-back')) closeModal(); });

window.addEventListener('hashchange', () => App.go(location.hash.slice(1)));

Store.subscribe((st) => {
  const el = $('#status'); if (!el) return;
  el.textContent = { guardando: 'Guardando…', guardado: 'Guardado en el navegador', error: 'Error al guardar (¿almacenamiento lleno?)' }[st];
  el.className = 'status ' + st;
});

(async function init() {
  $('#nistlist').innerHTML = Object.entries(NIST_CATALOGO).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  const r = await Store.init();
  App.view = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'resumen';
  App.rerender();
  const st = $('#status'); st.textContent = 'Datos cargados'; st.className = 'status guardado';
  if (r.fuente === 'repositorio') App.toast('Proyecto cargado desde data/proyecto-15.json');
  if (r.fuente === 'vacio') App.toast('No se encontró data/proyecto-15.json. Usa "Importar JSON" en Documento y datos.', 'bad');
})();
