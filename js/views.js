/* Generación de la interfaz: tablas, formularios, modal y vistas de cada módulo. */
'use strict';

/* ---------- Visualización de celdas ---------- */
function optLabel(c, val) {
  const o = (c.opts ? c.opts() : []).find((x) => x.v === val);
  return o ? o.l : (val ?? '');
}
function clip(s, n = 110) { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
function badge(v) {
  const cls = { 'Completada': 'ok', 'Implementado': 'ok', 'Verificado': 'ok', 'Aprobada': 'ok', 'Aplicada': 'ok', 'En curso': 'wip', 'Pendiente': 'idle', 'Planificado': 'idle', 'Propuesta': 'idle', 'Bloqueada': 'bad', 'Fallida': 'bad', 'Alto': 'bad', 'Medio': 'warn', 'Bajo': 'ok' }[v] || 'idle';
  return `<span class="badge ${cls}">${esc(v)}</span>`;
}
function cellHTML(c, it) {
  const v = it[c.k];
  if (c.t === 'imagen') return it.imagen ? `<img class="thumb" src="${it.imagen}" alt="captura" data-act="zoom" data-id="${esc(it.id)}">` : '<span class="muted">Sin imagen</span>';
  if (c.badge) return badge(v);
  if (c.short) return esc(v || '—');
  if (c.t === 'select' || c.t === 'ref') return esc(clip(optLabel(c, v), 70));
  if (c.t === 'multi') return esc((v || []).join(', '));
  if (c.t === 'date') return `<span class="nw">${esc(fmtDate(v))}</span>`;
  if (c.t === 'number') return esc(fmtUSD(v));
  return esc(clip(v, c.t === 'area' ? 140 : 90));
}

/* ---------- Colecciones (tabla + botón agregar) ---------- */
function collectionHTML(key, nota = '') {
  const cfg = COLLECTIONS[key];
  const a = getPath(S(), cfg.path) || [];
  const hasId = !!cfg.prefix;
  const cols = cfg.cols.filter((c) => c.tb !== false && c.t !== 'check');
  const head = (hasId ? '<th>ID</th>' : '') + cols.map((c) => `<th>${esc(c.l.length > 38 ? c.l.slice(0, 36) + '…' : c.l)}</th>`).join('') + '<th class="act"></th>';
  const rows = a.map((it, i) => `<tr>${hasId ? `<td class="id">${esc(it.id)}</td>` : ''}${cols.map((c) => `<td>${cellHTML(c, it)}</td>`).join('')}
    <td class="act"><button class="lnk" data-act="edit" data-key="${key}" data-i="${i}">Editar</button><button class="lnk danger" data-act="del" data-key="${key}" data-i="${i}">Eliminar</button></td></tr>`).join('');
  return `<section class="card"><div class="card-h"><h3>${esc(cfg.plural)} <span class="count">${a.length}</span></h3>
    <button class="btn" data-act="add" data-key="${key}">+ Agregar</button></div>${nota ? `<p class="note">${nota}</p>` : ''}
    <div class="tw"><table><thead><tr>${head}</tr></thead><tbody>${rows || `<tr><td colspan="${cols.length + 2}" class="muted">Sin registros.</td></tr>`}</tbody></table></div></section>`;
}

/* ---------- Formularios simples ---------- */
function formHTML(key) {
  const f = FORMS[key];
  const obj = getPath(S(), f.path) || {};
  return `<section class="card"><div class="card-h"><h3>${esc(f.titulo)}</h3></div><div class="grid">${f.fields.map((c) => {
    const v = obj[c.k] ?? '';
    const ro = c.readonly ? 'readonly' : '';
    const inp = c.t === 'area'
      ? `<textarea data-bind="${f.path}.${c.k}" rows="${c.rows || 3}" ${ro}>${esc(v)}</textarea>`
      : `<input type="text" data-bind="${f.path}.${c.k}" value="${esc(v)}" ${ro}>`;
    return `<label class="fld ${c.t === 'area' ? 'full' : ''}"><span>${esc(c.l)}</span>${inp}</label>`;
  }).join('')}</div></section>`;
}

/* ---------- Modal de edición ---------- */
let modalCtx = null;

function fieldHTML(c, val, ctx) {
  const name = `name="${c.k}"`;
  const full = (c.t === 'area' || c.t === 'multi' || c.t === 'imagen' || c.t === 'check') ? 'full' : '';
  let inp = '';
  switch (c.t) {
    case 'area': inp = `<textarea ${name} rows="3">${esc(val)}</textarea>`; break;
    case 'select': case 'ref':
      inp = `<select ${name}>${c.opts().map((o) => `<option value="${esc(o.v)}" ${o.v === val ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`; break;
    case 'multi':
      inp = `<div class="chks">${c.opts().map((o) => `<label class="chk"><input type="checkbox" name="${c.k}" value="${esc(o.v)}" ${(val || []).includes(o.v) ? 'checked' : ''}> ${esc(o.l)}</label>`).join('') || '<span class="muted">No hay opciones disponibles.</span>'}</div>`; break;
    case 'date': inp = `<input type="date" ${name} value="${esc(val)}">`; break;
    case 'number': inp = `<input type="number" step="0.01" ${name} value="${esc(val)}">`; break;
    case 'nist': inp = `<input type="text" ${name} list="nistlist" value="${esc(val)}" placeholder="${esc(c.ph || '')}">`; break;
    case 'check': return `<label class="fld full chk"><input type="checkbox" ${name} ${val ? 'checked' : ''}> <span>${esc(c.l)}${c.req ? ' *' : ''}</span></label>`;
    case 'imagen':
      inp = `<div class="imgbox"><input type="file" accept="image/*" data-img="file"><p class="muted">Selecciona un archivo o pega una captura con Ctrl+V. Se reduce y comprime automáticamente.</p>
        <img data-img="prev" class="prev" ${ctx.item.imagen ? `src="${ctx.item.imagen}"` : 'hidden'} alt="vista previa">
        <button type="button" class="lnk danger" data-act="img-clear" ${ctx.item.imagen ? '' : 'hidden'}>Quitar imagen</button></div>`; break;
    default: inp = `<input type="text" ${name} value="${esc(val)}" placeholder="${esc(c.ph || '')}">`;
  }
  return `<label class="fld ${full}"><span>${esc(c.l)}${c.req ? ' *' : ''}</span>${inp}</label>`;
}

function openForm(key, idx) {
  const cfg = COLLECTIONS[key];
  const a = getPath(S(), cfg.path);
  const isNew = idx == null;
  let item;
  if (isNew) {
    item = {};
    if (cfg.prefix) item.id = nextId(a, cfg.prefix, cfg.pad);
    cfg.cols.forEach((c) => {
      if (c.t === 'date') item[c.k] = todayISO();
      else if (c.t === 'multi') item[c.k] = [];
      else if (c.t === 'check') item[c.k] = false;
      else if (c.t === 'select' || c.t === 'ref') { const o = c.opts(); item[c.k] = o.length ? o[0].v : ''; }
      else item[c.k] = '';
    });
  } else item = JSON.parse(JSON.stringify(a[idx]));
  modalCtx = { key, idx, isNew, item, img: undefined };
  const idField = cfg.prefix
    ? `<label class="fld"><span>ID</span><input type="text" name="id" value="${esc(item.id)}" ${(cfg.idEditable && isNew) ? '' : 'readonly'}></label>` : '';
  $('#modal').innerHTML = `<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">
    <h3>${isNew ? 'Agregar' : 'Editar'} · ${esc(cfg.titulo)}</h3>
    <form id="mform" novalidate><div class="grid">${idField}${cfg.cols.map((c) => fieldHTML(c, item[c.k], modalCtx)).join('')}</div>
      <p class="err" id="merr" hidden></p>
      <div class="modal-actions"><button type="button" class="btn ghost" data-act="modal-cancel">Cancelar</button><button type="submit" class="btn">Guardar</button></div></form></div></div>`;
  const first = $('#mform input:not([readonly]):not([type=checkbox]), #mform textarea, #mform select');
  if (first) first.focus();
}

function closeModal() { $('#modal').innerHTML = ''; modalCtx = null; }

function submitForm() {
  const { key, idx, isNew } = modalCtx;
  const cfg = COLLECTIONS[key];
  const a = getPath(S(), cfg.path);
  const form = $('#mform');
  const fd = new FormData(form);
  const old = isNew ? {} : a[idx];
  const it = Object.assign({}, old);
  if (cfg.prefix) it.id = (fd.get('id') || '').trim();
  const errs = [];
  cfg.cols.forEach((c) => {
    let v;
    if (c.t === 'multi') v = fd.getAll(c.k);
    else if (c.t === 'check') v = form.elements[c.k].checked;
    else if (c.t === 'imagen') {
      if (modalCtx.img === null) { v = ''; it.imagenW = 0; it.imagenH = 0; }
      else if (modalCtx.img) { v = modalCtx.img.dataUrl; it.imagenW = modalCtx.img.w; it.imagenH = modalCtx.img.h; }
      else v = old.imagen || '';
    } else if (c.t === 'number') { const s = String(fd.get(c.k) ?? '').trim(); v = s === '' ? '' : Number(s); }
    else v = String(fd.get(c.k) ?? '').trim();
    it[c.k] = v;
    if (c.req && (v === '' || v === false || v == null)) errs.push(`Falta completar: ${c.t === 'check' ? 'la confirmación' : c.l}.`);
  });
  if (cfg.prefix) {
    if (!it.id) errs.push('El ID no puede estar vacío.');
    else if (a.some((x, i) => i !== idx && x.id === it.id)) errs.push(`El ID ${it.id} ya existe.`);
  }
  if (!errs.length && cfg.validate) { const m = cfg.validate(it, a, isNew ? -1 : idx); if (m) errs.push(m); }
  const box = $('#merr');
  if (errs.length) { box.textContent = errs[0]; box.hidden = false; return; }
  if (isNew) a.push(it); else a[idx] = it;
  Store.save(); closeModal(); App.rerender();
}

/* ---------- Imágenes: compresión ---------- */
function procesarImagen(file) {
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error('El archivo no es una imagen.'));
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => {
      const max = 1400; const k = Math.min(1, max / Math.max(im.width, im.height));
      const w = Math.round(im.width * k), h = Math.round(im.height * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
      URL.revokeObjectURL(url);
      res({ dataUrl: cv.toDataURL('image/jpeg', 0.8), w, h });
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la imagen.')); };
    im.src = url;
  });
}
async function setModalImage(file) {
  try {
    const r = await procesarImagen(file);
    modalCtx.img = r;
    const p = $('[data-img=prev]'); p.src = r.dataUrl; p.hidden = false;
    const b = $('[data-act=img-clear]'); if (b) b.hidden = false;
  } catch (e) { const box = $('#merr'); box.textContent = e.message; box.hidden = false; }
}

/* ---------- Vistas ---------- */
function barsHTML(obj, total) {
  return Object.entries(obj).map(([k, v]) => `<div class="bar-row"><span class="bar-l">${esc(k)}</span><div class="bar"><i style="width:${total ? Math.round((v / total) * 100) : 0}%"></i></div><b>${v}</b></div>`).join('');
}

function ganttHTML() {
  const t = S().plan.tareas.filter((x) => x.inicio && x.fin);
  if (!t.length) return '';
  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
  const min = Math.min(...t.map((x) => day(x.inicio))), max = Math.max(...t.map((x) => day(x.fin)));
  const span = max - min + 1;
  const colores = { 'Administración': 'c1', 'Desarrollo': 'c2', 'Auditoría': 'c3' };
  const ticks = Array.from({ length: span }, (_, i) => { const d = new Date((min + i) * 864e5); return `<span style="width:${100 / span}%">${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}</span>`; }).join('');
  const rows = t.map((x) => {
    const l = ((day(x.inicio) - min) / span) * 100, w = ((day(x.fin) - day(x.inicio) + 1) / span) * 100;
    return `<div class="g-row"><div class="g-l" title="${esc(x.nombre)}">${esc(x.id)} · ${esc(clip(x.nombre, 42))}</div><div class="g-t"><i class="${colores[x.rol] || 'c1'} ${x.estado === 'Completada' ? 'done' : ''}" style="left:${l}%;width:${w}%" title="${esc(x.rol)} · ${esc(x.estado)}"></i></div></div>`;
  }).join('');
  return `<section class="card"><div class="card-h"><h3>Cronograma</h3><div class="legend"><i class="c1"></i>Administración <i class="c2"></i>Desarrollo <i class="c3"></i>Auditoría</div></div>
    <div class="gantt"><div class="g-row g-axis"><div class="g-l"></div><div class="g-t ticks">${ticks}</div></div>${rows}</div></section>`;
}

const VIEWS = {
  resumen() {
    const s = S(); const av = Calc.avance(s), te = Calc.tareasPorEstado(s), tr = Calc.tareasPorRol(s), co = Calc.controles(s), pr = Calc.pruebas(s), ri = Calc.riesgos(s);
    const chk = Calc.checklist(s); const ok = chk.filter((x) => x.ok).length;
    const sec = Calc.buscarSecretos(s);
    return `<h2>Panel de resumen</h2>
    ${sec.length ? `<div class="alert bad"><b>Posibles secretos en el texto del proyecto:</b> ${esc(sec.join(', '))}. Elimínalos antes de exportar o publicar.</div>` : ''}
    <div class="kpis">
      <div class="kpi"><small>Avance del proyecto</small><b>${av}%</b><div class="bar big"><i style="width:${av}%"></i></div></div>
      <div class="kpi"><small>Tareas</small><b>${s.plan.tareas.length}</b><span>${te['Completada']} completadas</span></div>
      <div class="kpi"><small>Controles implementados</small><b>${co.implementados}/${co.total}</b><span>${co.verificados} verificados</span></div>
      <div class="kpi"><small>Pruebas aprobadas / fallidas</small><b>${pr.aprobadas} / ${pr.fallidas}</b><span>${pr.pendientes} pendientes de ${pr.total}</span></div>
      <div class="kpi"><small>Riesgos residuales</small><b>${ri.total}</b><span>${ri.alto} alto · ${ri.medio} medio · ${ri.bajo} bajo</span></div>
      <div class="kpi"><small>Evidencias</small><b>${s.evidencias.length}</b><span>${s.bitacora.length} registros de bitácora</span></div>
    </div>
    <div class="cols2">
      <section class="card"><div class="card-h"><h3>Tareas por estado</h3></div>${barsHTML(te, s.plan.tareas.length)}</section>
      <section class="card"><div class="card-h"><h3>Tareas por rol</h3></div>${Object.entries(tr).map(([k, v]) => `<div class="bar-row"><span class="bar-l">${esc(k)}</span><div class="bar"><i style="width:${v.total ? Math.round(v.completadas / v.total * 100) : 0}%"></i></div><b>${v.completadas}/${v.total}</b></div>`).join('')}</section>
    </div>
    <section class="card"><div class="card-h"><h3>Avance por hito</h3></div>${s.plan.hitos.map((h) => { const p = Calc.avanceHito(s, h.id); return `<div class="bar-row"><span class="bar-l wide">${esc(h.nombre)}</span><div class="bar"><i style="width:${p}%"></i></div><b>${p}%</b></div>`; }).join('')}</section>
    <section class="card"><div class="card-h"><h3>Lista de verificación de la pauta <span class="count">${ok}/${chk.length}</span></h3></div>
      <ul class="check">${chk.map((x) => `<li class="${x.ok ? 'ok' : 'no'}"><span>${x.ok ? '✔' : '○'}</span> ${esc(x.etiqueta)} ${x.detalle ? `<em>${esc(x.detalle)}</em>` : ''}</li>`).join('')}</ul>
      <p class="note">Se calcula automáticamente desde los datos. Lo que no esté evidenciado se considera no realizado.</p></section>`;
  },
  planificacion() {
    return `<h2>Gestión y planificación</h2>
    <p class="lead">Mínimo 3 hitos y 10 tareas. Cada tarea indica rol (administración, desarrollo o auditoría), responsable, fechas, dependencia y estado. El avance se calcula desde los estados (completada = 100%, en curso = 50%).</p>
    ${collectionHTML('hitos')}${collectionHTML('tareas')}${ganttHTML()}`;
  },
  problematica() {
    const n = S().problematica.caracteristicas.length;
    return `<h2>Problemática y requerimientos</h2>
    ${formHTML('problematica')}${collectionHTML('actores')}
    ${collectionHTML('caracteristicas', n < 3 || n > 5 ? '<b class="warnt">La pauta pide entre 3 y 5 características.</b>' : '')}
    ${collectionHTML('rf')}${collectionHTML('rnf', 'Deben cubrir seguridad, disponibilidad y rendimiento.')}${collectionHTML('dependencias')}${collectionHTML('limitaciones')}`;
  },
  cloud() {
    const s = S(); const A = s.cloud.alternativas;
    const filas = [['Servicio equivalente', 'servicio'], ['Región', 'region'], ['Compatibilidad', 'compatibilidad'], ['Seguridad', 'seguridad'], ['Aislamiento', 'aislamiento'], ['Disponibilidad', 'disponibilidad'], ['Ampliación posible', 'ampliacion'], ['Beneficios', 'beneficios'], ['Limitaciones', 'limitaciones'], ['Riesgos', 'riesgos'], ['Fuente de precios', 'fuente']];
    const comp = `<section class="card"><div class="card-h"><h3>Tabla comparativa (vista generada)</h3></div><div class="tw"><table class="cmp"><thead><tr><th>Criterio</th>${A.map((a) => `<th>${esc(a.proveedor)}</th>`).join('')}</tr></thead><tbody>
      ${filas.map(([l, k]) => `<tr><th>${l}</th>${A.map((a) => `<td>${esc(a[k])}</td>`).join('')}</tr>`).join('')}
      <tr><th>Costo mensual (con reserva)</th>${A.map((a) => `<td><b>USD ${fmtUSD(Calc.costoProveedor(s, a.id).total)}</b></td>`).join('')}</tr>
      <tr><th>Estimación en calculadora oficial</th>${A.map((a) => `<td>${a.urlCalculadora ? `<a href="${esc(a.urlCalculadora)}" target="_blank" rel="noopener">enlace</a>` : ''}${a.urlCalculadora && a.archivoExportado ? ' · ' : ''}${a.archivoExportado ? esc(a.archivoExportado) : ''}${!a.urlCalculadora && !a.archivoExportado ? '<span class="warnt">Pendiente de adjuntar</span>' : ''}</td>`).join('')}</tr></tbody></table></div></section>`;
    return `<h2>Análisis cloud y multicloud</h2>
    <p class="lead">Mínimo 2 proveedores (AWS y otro). El costo debe tener como fuente la calculadora oficial: registra la URL de la estimación compartida en cada alternativa.</p>
    ${collectionHTML('alternativas')}${collectionHTML('costos')}
    <section class="card"><div class="card-h"><h3>Totales mensuales (calculados)</h3></div><div class="tw"><table><thead><tr><th>Proveedor</th><th>Calculadora oficial</th><th>Ajuste</th><th>Reserva propia</th><th>Total mensual</th></tr></thead><tbody>
      ${A.map((a) => { const c = Calc.costoProveedor(s, a.id); return `<tr><td>${esc(a.proveedor)}</td><td>USD ${fmtUSD(c.tarifas)}</td><td>USD ${fmtUSD(c.ajuste)}</td><td>USD ${fmtUSD(c.reserva)}</td><td><b>USD ${fmtUSD(c.total)}</b></td></tr>`; }).join('')}</tbody></table></div></section>
    ${formHTML('supuestos')}${comp}${formHTML('seleccion')}`;
  },
  nist() {
    return `<h2>Controles NIST SP 800-53 Rev. 5</h2>
    <p class="lead">Mínimo 3 controles por código, cada uno con riesgo mitigado, punto de aplicación, capa y requerimiento asociado.</p>
    ${collectionHTML('componentes')}${collectionHTML('controles')}${collectionHTML('capas')}`;
  },
  implementacion() {
    return `<h2>Implementación</h2>${formHTML('impl')}${collectionHTML('recursos')}${collectionHTML('sg')}${collectionHTML('endurecimiento', 'Cada configuración se documenta con el comando o archivo aplicado, la captura (módulo Evidencias) y una justificación breve.')}${collectionHTML('disponibilidad')}`;
  },
  bitacora() { return `<h2>Bitácora de implementación</h2><p class="lead">Registro por fecha de cada configuración realizada, con su responsable y evidencia adjunta. Registra solo lo que realmente se hizo.</p>${collectionHTML('bitacora')}`; },
  evidencias() {
    return `<h2>Evidencias</h2><p class="lead">Cada evidencia lleva título, descripción y la tarea, control o prueba a la que corresponde. No subas llaves privadas, secretos MFA, códigos QR ni códigos de emergencia; las IP públicas pueden ocultarse parcialmente. Los hostnames web-15 y bd-15 deben verse en las capturas de terminal.</p>${collectionHTML('evidencias')}`;
  },
  validacion() {
    return `<h2>Validación</h2><p class="lead">Pruebas P1 a P4 obligatorias (P5 a P8 de ampliación). Registra el resultado obtenido real y cambia el estado. Una prueba fallida se documenta como hallazgo con su corrección.</p>${collectionHTML('pruebas')}${collectionHTML('hallazgos')}`;
  },
  cierre() {
    return `<h2>Evaluación final y cierre</h2>${collectionHTML('cia')}${collectionHTML('riesgos', 'Mínimo 3 riesgos residuales con impacto.')}${collectionHTML('govti')}${collectionHTML('mejoras', 'Mínimo 3 acciones de mejora con su control NIST.')}`;
  },
  documento() {
    const s = S(); const sec = Calc.buscarSecretos(s);
    return `<h2>Documento técnico y datos del proyecto</h2>
    <section class="card"><div class="card-h"><h3>Documento PDF</h3></div>
      <p>El PDF se construye al momento a partir de los datos registrados en el sistema. Si modificas un dato y regeneras, el cambio se refleja.</p>
      <div class="btns"><button class="btn" data-act="pdf-download">Generar y descargar PDF</button><button class="btn ghost" data-act="pdf-preview">Generar vista previa</button></div>
      <p class="note" id="pdfmsg"></p><iframe id="pdfframe" class="pdfframe" title="Vista previa del PDF" hidden></iframe></section>
    <section class="card"><div class="card-h"><h3>Respaldo y restauración (JSON)</h3></div>
      <p>El proyecto se guarda automáticamente en este navegador. Exporta el JSON y guárdalo como <code>data/proyecto-15.json</code> en el repositorio; al importarlo se restaura el proyecto completo.</p>
      <div class="btns"><button class="btn" data-act="export">Exportar proyecto-15.json</button><label class="btn ghost filebtn">Importar JSON<input type="file" accept="application/json,.json" data-act="import" hidden></label>
      <button class="btn ghost" data-act="restore">Restaurar desde data/proyecto-15.json</button><button class="btn danger" data-act="wipe">Borrar datos del navegador</button></div>
      ${sec.length ? `<div class="alert bad">Posibles secretos detectados: ${esc(sec.join(', '))}.</div>` : '<p class="note">No se detectaron secretos en el texto del proyecto (las imágenes no se analizan: revísalas tú).</p>'}</section>
    ${formHTML('meta')}${collectionHTML('integrantes')}${collectionHTML('secciones')}`;
  }
};
