/* Utilidades generales y cálculos derivados de los datos (compartidos por la UI y el PDF). */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function getPath(o, p) { return p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o); }
function setPath(o, p, v) {
  const ks = p.split('.'); const last = ks.pop();
  const t = ks.reduce((a, k) => (a[k] = a[k] ?? {}), o);
  t[last] = v;
}

function nextId(arr, prefix, pad = 2) {
  let max = 0;
  (arr || []).forEach((x) => { const m = String(x.id || '').match(/(\d+)$/); if (m) max = Math.max(max, +m[1]); });
  return prefix + String(max + 1).padStart(pad, '0');
}

function fmtDate(iso) {
  if (!iso) return '';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso);
}
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function fmtDateTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fmtUSD(n) { return (Number(n) || 0).toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

/* Catálogos de la interfaz (valores permitidos). */
const CAT = {
  roles: ['Administración', 'Desarrollo', 'Auditoría'],
  estadoTarea: ['Pendiente', 'En curso', 'Completada', 'Bloqueada'],
  capas: ['Identidad', 'Red', 'Aplicación', 'Proveedor'],
  estadoControl: ['Planificado', 'Implementado', 'Verificado'],
  estadoImpl: ['Planificado', 'En curso', 'Implementado', 'Verificado'],
  estadoPrueba: ['Pendiente', 'Aprobada', 'Fallida'],
  tipoHallazgo: ['Falla', 'Desviación', 'Comportamiento esperado', 'Riesgo'],
  nivel: ['Bajo', 'Medio', 'Alto'],
  categoriaRNF: ['Seguridad', 'Disponibilidad', 'Rendimiento'],
  alcance: ['Caso', 'Gestión'],
  tipoRecurso: ['VPC', 'Subred pública', 'Subred privada', 'Internet Gateway', 'Instancia web', 'Instancia BD', 'Otro'],
  instancia: ['Ambas', 'web-15', 'bd-15'],
  govti: ['Identidad', 'Acceso', 'Monitoreo', 'Continuidad', 'Respaldo'],
  estadoMejora: ['Propuesta', 'En curso', 'Aplicada'],
  tipoCosto: ['Tarifa', 'Ajuste', 'Reserva propia'],
  pilar: ['Confidencialidad', 'Integridad', 'Disponibilidad']
};

/* Catálogo de ayuda para códigos NIST SP 800-53 Rev. 5 (autocompletado de nombre). */
const NIST_CATALOGO = {
  'AC-2': 'Gestión de cuentas', 'AC-3': 'Cumplimiento de acceso', 'AC-6': 'Mínimo privilegio', 'AC-17': 'Acceso remoto',
  'AU-2': 'Eventos auditables', 'AU-3': 'Contenido de los registros de auditoría', 'AU-9': 'Protección de la información de auditoría', 'AU-12': 'Generación de registros de auditoría',
  'CM-3': 'Control de cambios de configuración', 'CM-6': 'Parámetros de configuración', 'CM-7': 'Funcionalidad mínima',
  'CP-2': 'Plan de contingencia', 'CP-9': 'Respaldo del sistema de información', 'CP-10': 'Recuperación y reconstitución del sistema',
  'IA-2': 'Identificación y autenticación (usuarios)', 'IA-2(1)': 'Autenticación multifactor para cuentas privilegiadas', 'IA-5': 'Gestión de autenticadores',
  'SC-7': 'Protección de límites', 'SC-8': 'Confidencialidad e integridad en tránsito', 'SC-28': 'Protección de información en reposo',
  'SI-4': 'Monitoreo del sistema', 'SI-10': 'Validación de entradas'
};

/* ---------- Cálculos derivados ---------- */
const Calc = {
  pesoEstado: { 'Pendiente': 0, 'Bloqueada': 0, 'En curso': 0.5, 'Completada': 1 },

  avance(state) {
    const t = state.plan.tareas;
    if (!t.length) return 0;
    return Math.round((t.reduce((a, x) => a + (Calc.pesoEstado[x.estado] ?? 0), 0) / t.length) * 100);
  },
  tareasPorEstado(state) {
    const r = {}; CAT.estadoTarea.forEach((e) => (r[e] = 0));
    state.plan.tareas.forEach((x) => { r[x.estado] = (r[x.estado] || 0) + 1; });
    return r;
  },
  tareasPorRol(state) {
    const r = {}; CAT.roles.forEach((e) => (r[e] = { total: 0, completadas: 0 }));
    state.plan.tareas.forEach((x) => {
      r[x.rol] = r[x.rol] || { total: 0, completadas: 0 };
      r[x.rol].total++; if (x.estado === 'Completada') r[x.rol].completadas++;
    });
    return r;
  },
  avanceHito(state, hitoId) {
    const t = state.plan.tareas.filter((x) => x.hito === hitoId);
    if (!t.length) return 0;
    return Math.round((t.reduce((a, x) => a + (Calc.pesoEstado[x.estado] ?? 0), 0) / t.length) * 100);
  },
  controles(state) {
    const c = state.nist.controles;
    const impl = c.filter((x) => x.estado === 'Implementado' || x.estado === 'Verificado').length;
    return { total: c.length, implementados: impl, verificados: c.filter((x) => x.estado === 'Verificado').length };
  },
  pruebas(state) {
    const p = state.validacion.pruebas;
    return {
      total: p.length,
      aprobadas: p.filter((x) => x.estado === 'Aprobada').length,
      fallidas: p.filter((x) => x.estado === 'Fallida').length,
      pendientes: p.filter((x) => x.estado === 'Pendiente').length
    };
  },
  riesgos(state) {
    const r = state.validacion.riesgos;
    return { total: r.length, alto: r.filter((x) => x.nivel === 'Alto').length, medio: r.filter((x) => x.nivel === 'Medio').length, bajo: r.filter((x) => x.nivel === 'Bajo').length };
  },
  costoProveedor(state, proveedorId) {
    const items = state.cloud.costos.filter((c) => c.proveedor === proveedorId);
    const suma = (t) => items.filter((c) => (c.tipo || 'Tarifa') === t).reduce((a, c) => a + (Number(c.usd) || 0), 0);
    const tarifas = suma('Tarifa'), ajuste = suma('Ajuste'), reserva = suma('Reserva propia');
    return { tarifas, ajuste, reserva, total: tarifas + ajuste + reserva, items };
  },
  nombreIntegrante(state, id) {
    const i = state.meta.integrantes.find((x) => x.id === id);
    return i ? i.nombre : (id || '');
  },
  tareaLabel(state, id) {
    const t = state.plan.tareas.find((x) => x.id === id);
    return t ? `${t.id} · ${t.nombre}` : (id || '');
  },
  /* Opciones de referencia para evidencias: tarea, control, prueba, hallazgo. */
  refOpciones(state) {
    const o = [];
    state.plan.tareas.forEach((t) => o.push({ v: `tarea:${t.id}`, l: `Tarea ${t.id} · ${t.nombre}` }));
    state.nist.controles.forEach((c) => o.push({ v: `control:${c.codigo}`, l: `Control ${c.codigo} · ${c.nombre}` }));
    state.validacion.pruebas.forEach((p) => o.push({ v: `prueba:${p.id}`, l: `Prueba ${p.id} · ${p.objetivo}` }));
    state.validacion.hallazgos.forEach((h) => o.push({ v: `hallazgo:${h.id}`, l: `Hallazgo ${h.id} · ${h.descripcion}` }));
    return o;
  },
  refLabel(state, ref) {
    const o = Calc.refOpciones(state).find((x) => x.v === ref);
    return o ? o.l : (ref || '');
  },
  evidenciasDe(state, ref) { return state.evidencias.filter((e) => e.ref === ref); },

  /* Posibles secretos escritos en el texto del proyecto (se excluyen las imágenes). */
  buscarSecretos(state) {
    const txt = JSON.stringify(state, (k, v) => (k === 'imagen' ? undefined : v));
    const pat = [
      [/BEGIN (OPENSSH |RSA |EC |DSA )?PRIVATE KEY/i, 'llave privada'],
      [/otpauth:\/\//i, 'URI/código QR de TOTP'],
      [/secret=[A-Z2-7]{8,}/i, 'secreto TOTP'],
      [/(passw(or)?d|contraseña|clave)\s*[:=]\s*\S{4,}/i, 'contraseña en texto']
    ];
    return pat.filter(([re]) => re.test(txt)).map(([, n]) => n);
  },

  /* Lista de verificación de los requisitos mínimos de la pauta, calculada desde los datos. */
  checklist(state) {
    const t = state.plan.tareas, p = state.problematica, pr = state.validacion.pruebas;
    const ejecutadas = pr.filter((x) => x.estado !== 'Pendiente' && x.obtenido).length;
    const ids = (a) => a.map((x) => x.id);
    const refsOk = state.evidencias.every((e) => e.titulo && e.descripcion && e.ref);
    return [
      ['Hitos (mín. 3)', state.plan.hitos.length >= 3, `${state.plan.hitos.length}`],
      ['Tareas (mín. 10)', t.length >= 10, `${t.length}`],
      ['Cada tarea con responsable, fechas, dependencia/rol y estado', t.every((x) => x.responsable && x.inicio && x.fin && x.rol && x.estado), ''],
      ['Contexto, actores, procesos y necesidades', !!(p.contexto && p.procesos && p.necesidades && p.actores.length), ''],
      ['Características clave (3 a 5)', p.caracteristicas.length >= 3 && p.caracteristicas.length <= 5, `${p.caracteristicas.length}`],
      ['Requerimientos funcionales (mín. 4)', p.rf.length >= 4, `${p.rf.length}`],
      ['Requerimientos no funcionales (mín. 4)', p.rnf.length >= 4, `${p.rnf.length}`],
      ['RNF de seguridad, disponibilidad y rendimiento', ['Seguridad', 'Disponibilidad', 'Rendimiento'].every((c) => p.rnf.some((x) => x.categoria === c)), ''],
      ['Proveedores cloud comparados (mín. 2, AWS y otro)', state.cloud.alternativas.length >= 2 && state.cloud.alternativas.some((a) => /aws/i.test(a.proveedor)), `${state.cloud.alternativas.length}`],
      ['Estimación de calculadora oficial por proveedor (URL o archivo exportado)', state.cloud.alternativas.every((a) => /^https?:\/\//.test(a.urlCalculadora || '') || !!a.archivoExportado), ''],
      ['Controles NIST con código (mín. 3)', state.nist.controles.filter((c) => /^[A-Z]{2}-\d+/.test(c.codigo)).length >= 3, `${state.nist.controles.length}`],
      ['Dependencias y limitaciones', p.dependencias.length > 0 && p.limitaciones.length > 0, ''],
      ['Bitácora con responsable', state.bitacora.length > 0 && state.bitacora.every((b) => b.responsable), `${state.bitacora.length}`],
      ['Evidencias con título, descripción y referencia', state.evidencias.length > 0 && refsOk, `${state.evidencias.length}`],
      ['Pruebas P1 a P4 registradas', ['P1', 'P2', 'P3', 'P4'].every((i) => ids(pr).includes(i)), ''],
      ['Pruebas ejecutadas con resultado (mín. 4)', ejecutadas >= 4, `${ejecutadas}`],
      ['Hallazgos documentados', state.validacion.hallazgos.length > 0, `${state.validacion.hallazgos.length}`],
      ['Análisis CIA (C, I y D)', ['Confidencialidad', 'Integridad', 'Disponibilidad'].every((x) => state.validacion.cia.some((c) => c.pilar === x && c.analisis)), ''],
      ['Riesgos residuales (mín. 3)', state.validacion.riesgos.length >= 3, `${state.validacion.riesgos.length}`],
      ['Gobierno TI (identidad, acceso, monitoreo, continuidad, respaldo)', CAT.govti.every((d) => state.validacion.govti.some((g) => g.dimension === d)), ''],
      ['Mejoras con control NIST (mín. 3)', state.validacion.mejoras.filter((m) => m.nist).length >= 3, `${state.validacion.mejoras.length}`],
      ['URL del repositorio registrada', /^https?:\/\//.test(state.meta.urlRepo || ''), ''],
      ['Sin secretos en el texto del proyecto', Calc.buscarSecretos(state).length === 0, '']
    ].map(([etiqueta, ok, detalle]) => ({ etiqueta, ok, detalle }));
  }
};
