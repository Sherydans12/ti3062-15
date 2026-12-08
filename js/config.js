/* Definición declarativa de colecciones (tablas con formulario) y formularios simples.
   Tipos de campo: text, area, date, number, select, multi, ref, nist, imagen, check. */
'use strict';

const S = () => Store.get();
const col = (k, l, t = 'text', o = {}) => Object.assign({ k, l, t }, o);
const sel = (arr) => () => arr.map((v) => ({ v, l: v }));
const blank = (fn) => () => [{ v: '', l: '— ninguno —' }, ...fn()];

const OPT = {
  integrantes: () => S().meta.integrantes.map((i) => ({ v: i.id, l: i.nombre })),
  hitos: () => S().plan.hitos.map((h) => ({ v: h.id, l: `${h.id} · ${h.nombre}` })),
  tareas: () => S().plan.tareas.map((t) => ({ v: t.id, l: `${t.id} · ${t.nombre}` })),
  proveedores: () => S().cloud.alternativas.map((a) => ({ v: a.id, l: a.proveedor })),
  pruebas: () => S().validacion.pruebas.map((p) => ({ v: p.id, l: `${p.id} · ${p.objetivo}` })),
  evidencias: () => S().evidencias.map((e) => ({ v: e.id, l: `${e.id} · ${e.titulo}` })),
  refs: () => Calc.refOpciones(S())
};

const COLLECTIONS = {
  integrantes: {
    path: 'meta.integrantes', titulo: 'Integrante', plural: 'Integrantes', prefix: 'I', pad: 1,
    cols: [col('nombre', 'Nombre completo', 'text', { req: true }), col('rolPrincipal', 'Rol principal', 'text')]
  },
  secciones: {
    path: 'documento.secciones', titulo: 'Sección del documento', plural: 'Secciones del documento (títulos del PDF)', idEditable: true,
    cols: [col('n', 'N°', 'number', { req: true }), col('titulo', 'Título', 'text', { req: true })], noId: true
  },
  hitos: {
    path: 'plan.hitos', titulo: 'Hito', plural: 'Hitos', prefix: 'H', pad: 2,
    cols: [
      col('nombre', 'Nombre', 'text', { req: true }), col('descripcion', 'Descripción y criterio de cierre', 'area', { tb: false }),
      col('inicio', 'Inicio', 'date', { req: true }), col('fin', 'Término', 'date', { req: true })
    ],
    validate: (it) => (it.fin < it.inicio ? 'La fecha de término es anterior al inicio.' : '')
  },
  tareas: {
    path: 'plan.tareas', titulo: 'Tarea', plural: 'Tareas', prefix: 'T', pad: 2,
    cols: [
      col('nombre', 'Tarea', 'text', { req: true }), col('hito', 'Hito', 'select', { opts: OPT.hitos, req: true, short: true }),
      col('rol', 'Rol responsable', 'select', { opts: sel(CAT.roles), req: true }),
      col('responsable', 'Responsable', 'select', { opts: OPT.integrantes, req: true }),
      col('inicio', 'Inicio', 'date', { req: true }), col('fin', 'Término', 'date', { req: true }),
      col('dependencia', 'Dependencia', 'select', { opts: blank(OPT.tareas), short: true }),
      col('estado', 'Estado', 'select', { opts: sel(CAT.estadoTarea), req: true, badge: true })
    ],
    validate: (it) => (it.fin < it.inicio ? 'La fecha de término es anterior al inicio.' : (it.dependencia && it.dependencia === it.id ? 'Una tarea no puede depender de sí misma.' : ''))
  },
  actores: {
    path: 'problematica.actores', titulo: 'Actor', plural: 'Actores', noId: true,
    cols: [col('nombre', 'Actor', 'text', { req: true }), col('participacion', 'Participación y necesidad', 'area'), col('impacto', 'Impacto', 'area')]
  },
  caracteristicas: {
    path: 'problematica.caracteristicas', titulo: 'Característica clave', plural: 'Características clave (3 a 5)', prefix: 'C', pad: 1,
    cols: [col('nombre', 'Característica', 'text', { req: true }), col('restriccion', 'Restricción o necesidad', 'area'), col('consecuencia', 'Consecuencia para el diseño', 'area')]
  },
  rf: {
    path: 'problematica.rf', titulo: 'Requerimiento funcional', plural: 'Requerimientos funcionales', prefix: 'RF-', pad: 2, idEditable: true,
    cols: [col('alcance', 'Alcance', 'select', { opts: sel(CAT.alcance) }), col('texto', 'Requerimiento', 'area', { req: true }), col('aceptacion', 'Aceptación prevista', 'area'), col('controles', 'Controles NIST asociados', 'text', { ph: 'AC-6, SI-10' })]
  },
  rnf: {
    path: 'problematica.rnf', titulo: 'Requerimiento no funcional', plural: 'Requerimientos no funcionales', prefix: 'RNF-', pad: 2, idEditable: true,
    cols: [col('categoria', 'Categoría', 'select', { opts: sel(CAT.categoriaRNF), req: true }), col('dimension', 'Dimensión', 'text'), col('texto', 'Requisito verificable', 'area', { req: true }), col('verificacion', 'Verificación', 'area'), col('controles', 'Controles NIST asociados', 'text', { ph: 'SC-7' })]
  },
  dependencias: {
    path: 'problematica.dependencias', titulo: 'Dependencia', plural: 'Dependencias', noId: true,
    cols: [col('componente', 'Componente crítico', 'text', { req: true }), col('dependencia', 'Dependencia', 'area'), col('impacto', 'Impacto en la arquitectura', 'area'), col('tratamiento', 'Tratamiento previsto', 'area')]
  },
  limitaciones: {
    path: 'problematica.limitaciones', titulo: 'Limitación', plural: 'Limitaciones', noId: true,
    cols: [col('limitacion', 'Limitación', 'area', { req: true }), col('impacto', 'Impacto en la arquitectura', 'area'), col('tratamiento', 'Tratamiento previsto', 'area')]
  },
  alternativas: {
    path: 'cloud.alternativas', titulo: 'Alternativa cloud', plural: 'Alternativas cloud', idEditable: true,
    cols: [
      col('id', 'Clave corta', 'text', { req: true, ph: 'AWS, Azure, GCP' }), col('proveedor', 'Proveedor', 'text', { req: true }), col('servicio', 'Servicio equivalente', 'area', { req: true }),
      col('region', 'Región', 'text'), col('compatibilidad', 'Servicios y compatibilidad', 'area', { tb: false }), col('seguridad', 'Seguridad', 'area', { tb: false }),
      col('aislamiento', 'Aislamiento', 'area', { tb: false }), col('disponibilidad', 'Disponibilidad', 'area', { tb: false }), col('ampliacion', 'Ampliación posible', 'area', { tb: false }),
      col('beneficios', 'Beneficios', 'area', { tb: false }), col('limitaciones', 'Limitaciones', 'area', { tb: false }), col('riesgos', 'Riesgos', 'area', { tb: false }),
      col('fuente', 'Fuente de precios', 'text', { tb: false }), col('urlCalculadora', 'URL de la calculadora oficial (estimación compartida; vacío si no existe)', 'text', { ph: 'https://calculator.aws/#/estimate?id=…' }),
      col('archivoExportado', 'Archivo exportado de la calculadora (ruta en el repositorio)', 'text', { tb: false, ph: 'fuentes/…' }),
      col('fechaConsulta', 'Fecha de consulta', 'date')
    ], noAutoId: true
  },
  costos: {
    path: 'cloud.costos', titulo: 'Línea de costo', plural: 'Costos mensuales estimados (USD)', prefix: 'K', pad: 2,
    cols: [col('proveedor', 'Proveedor', 'select', { opts: OPT.proveedores, req: true }), col('concepto', 'Concepto', 'text', { req: true }), col('calculo', 'Cálculo', 'text'), col('usd', 'USD / mes', 'number', { req: true }), col('tipo', 'Tipo', 'select', { opts: sel(CAT.tipoCosto) })]
  },
  componentes: {
    path: 'nist.componentes', titulo: 'Componente', plural: 'Componentes con control de acceso', noId: true,
    cols: [col('nombre', 'Componente', 'text', { req: true }), col('tipo', 'Tipo (usuarios, roles, API, BD, endpoints…)', 'text'), col('controlAcceso', 'Control de acceso', 'area'), col('rolProtector', 'Rol protector', 'select', { opts: sel(CAT.roles) }), col('controles', 'Controles NIST', 'text')]
  },
  controles: {
    path: 'nist.controles', titulo: 'Control NIST', plural: 'Controles NIST SP 800-53 Rev. 5', noId: true,
    cols: [
      col('codigo', 'Código', 'nist', { req: true, ph: 'AC-6, IA-2(1), SC-7…' }), col('nombre', 'Nombre del control', 'text', { req: true }),
      col('riesgo', 'Riesgo mitigado', 'area', { req: true }), col('punto', 'Punto de aplicación', 'area', { req: true }),
      col('capa', 'Capa', 'select', { opts: sel(CAT.capas), req: true }), col('requisitos', 'Requerimientos asociados', 'text', { ph: 'RF-04, RNF-02', req: true }),
      col('justificacion', 'Justificación', 'area', { tb: false }), col('impacto', 'Impacto', 'area', { tb: false }),
      col('estado', 'Estado', 'select', { opts: sel(CAT.estadoControl), badge: true })
    ],
    validate: (it, arr, idx) => (!/^[A-Z]{2}-\d+(\(\d+\))?$/.test(it.codigo) ? 'El código debe tener el formato NIST, por ejemplo AC-6, IA-2(1) o SC-7.' : (arr.some((x, i) => i !== idx && x.codigo === it.codigo) ? 'Ese control ya está registrado.' : ''))
  },
  capas: {
    path: 'nist.capas', titulo: 'Capa', plural: 'Integración por capas', noId: true,
    cols: [col('capa', 'Capa', 'select', { opts: sel(CAT.capas), req: true }), col('rolTecnico', 'Rol técnico', 'text'), col('descripcion', 'Controles y descripción', 'area')]
  },
  recursos: {
    path: 'implementacion.recursos', titulo: 'Recurso de la topología', plural: 'Topología y direccionamiento', noId: true,
    cols: [col('nombre', 'Recurso', 'text', { req: true }), col('tipo', 'Tipo', 'select', { opts: sel(CAT.tipoRecurso), req: true }), col('valor', 'Valor / configuración', 'text'), col('proposito', 'Propósito', 'area'), col('estado', 'Estado', 'select', { opts: sel(CAT.estadoImpl), badge: true })]
  },
  sg: {
    path: 'implementacion.sg', titulo: 'Regla de Security Group', plural: 'Security Groups (reglas de entrada)', noId: true,
    cols: [col('sg', 'Security Group', 'text', { req: true }), col('puerto', 'Entrada permitida', 'text', { req: true }), col('origen', 'Origen', 'text', { req: true }), col('proposito', 'Propósito', 'area'), col('estado', 'Estado', 'select', { opts: sel(CAT.estadoImpl), badge: true })]
  },
  endurecimiento: {
    path: 'implementacion.endurecimiento', titulo: 'Configuración de endurecimiento', plural: 'Endurecimiento de sistemas operativos', noId: true,
    cols: [col('instancia', 'Instancia', 'select', { opts: sel(CAT.instancia), req: true }), col('area', 'Área', 'text', { req: true }), col('config', 'Comando o archivo aplicado', 'area', { req: true }), col('justificacion', 'Justificación', 'area'), col('estado', 'Estado', 'select', { opts: sel(CAT.estadoImpl), badge: true })]
  },
  disponibilidad: {
    path: 'implementacion.disponibilidad', titulo: 'Medida de disponibilidad y respaldo', plural: 'Disponibilidad y respaldo', noId: true,
    cols: [col('item', 'Medida', 'text', { req: true }), col('detalle', 'Detalle', 'area'), col('justificacion', 'Justificación', 'area'), col('estado', 'Estado', 'select', { opts: sel(CAT.estadoImpl), badge: true })]
  },
  bitacora: {
    path: 'bitacora', titulo: 'Registro de bitácora', plural: 'Bitácora de implementación', prefix: 'B', pad: 2,
    cols: [
      col('fecha', 'Fecha', 'date', { req: true }), col('titulo', 'Configuración realizada', 'text', { req: true }), col('descripcion', 'Descripción', 'area', { tb: false }),
      col('comando', 'Comando o archivo aplicado', 'area', { tb: false }), col('responsable', 'Responsable', 'select', { opts: OPT.integrantes, req: true }),
      col('tarea', 'Tarea relacionada', 'select', { opts: blank(OPT.tareas), short: true }), col('evidencias', 'Evidencias adjuntas', 'multi', { opts: OPT.evidencias })
    ]
  },
  evidencias: {
    path: 'evidencias', titulo: 'Evidencia', plural: 'Evidencias', prefix: 'E', pad: 2,
    cols: [
      col('titulo', 'Título', 'text', { req: true }), col('descripcion', 'Descripción', 'area', { req: true }),
      col('ref', 'Tarea, control o prueba a la que corresponde', 'ref', { opts: OPT.refs, req: true }), col('fecha', 'Fecha', 'date'),
      col('imagen', 'Captura', 'imagen'),
      col('sinSecretos', 'Confirmo que la captura no contiene llaves privadas, secretos MFA, códigos QR ni códigos de emergencia (las IP públicas pueden ocultarse parcialmente)', 'check', { req: true, tb: false })
    ]
  },
  pruebas: {
    path: 'validacion.pruebas', titulo: 'Prueba', plural: 'Pruebas de validación', prefix: 'P', pad: 1, idEditable: true,
    cols: [
      col('objetivo', 'Objetivo', 'area', { req: true }), col('comando', 'Comando ejecutado', 'area', { req: true }), col('esperado', 'Resultado esperado', 'area', { req: true }),
      col('obtenido', 'Resultado obtenido', 'area'), col('estado', 'Estado', 'select', { opts: sel(CAT.estadoPrueba), badge: true }), col('nist', 'Control NIST asociado', 'text', { req: true, ph: 'SC-7' })
    ]
  },
  hallazgos: {
    path: 'validacion.hallazgos', titulo: 'Hallazgo', plural: 'Hallazgos', prefix: 'F', pad: 2,
    cols: [
      col('tipo', 'Clasificación', 'select', { opts: sel(CAT.tipoHallazgo), req: true }), col('descripcion', 'Descripción', 'area', { req: true }),
      col('prueba', 'Prueba relacionada', 'select', { opts: blank(OPT.pruebas), short: true }), col('requisito', 'RF / RNF vinculado', 'text', { req: true, ph: 'RNF-01' }), col('nist', 'Control NIST', 'text', { req: true }),
      col('riesgo', 'Riesgo', 'area'), col('impacto', 'Impacto', 'area'), col('correccion', 'Corrección o mejora', 'area')
    ]
  },
  cia: {
    path: 'validacion.cia', titulo: 'Análisis CIA', plural: 'Análisis CIA', noId: true,
    cols: [col('pilar', 'Dimensión', 'select', { opts: sel(CAT.pilar), req: true }), col('control', 'Controles que la protegen', 'text', { req: true }), col('analisis', 'Análisis e impacto operativo', 'area', { req: true })]
  },
  riesgos: {
    path: 'validacion.riesgos', titulo: 'Riesgo residual', plural: 'Riesgos residuales', prefix: 'R', pad: 2,
    cols: [col('riesgo', 'Riesgo', 'area', { req: true }), col('impacto', 'Impacto', 'area', { req: true }), col('continuidad', 'Impacto en la continuidad', 'area'), col('nivel', 'Nivel', 'select', { opts: sel(CAT.nivel), badge: true }), col('control', 'Control NIST relacionado', 'text')]
  },
  govti: {
    path: 'validacion.govti', titulo: 'Coherencia con Gobierno TI', plural: 'Coherencia con Gobierno TI', noId: true,
    cols: [col('dimension', 'Dimensión', 'select', { opts: sel(CAT.govti), req: true }), col('coherencia', 'Coherencia', 'area', { req: true }), col('controles', 'Controles', 'text'), col('estado', 'Estado', 'select', { opts: sel(CAT.estadoImpl), badge: true })]
  },
  mejoras: {
    path: 'validacion.mejoras', titulo: 'Acción de mejora', plural: 'Acciones de mejora', prefix: 'M', pad: 2,
    cols: [col('accion', 'Acción de mejora', 'area', { req: true }), col('nist', 'Control NIST', 'nist', { req: true }), col('govTI', 'Dimensión de Gobierno TI', 'select', { opts: sel(CAT.govti) }), col('impacto', 'Impacto esperado', 'area'), col('estado', 'Estado', 'select', { opts: sel(CAT.estadoMejora), badge: true })]
  }
};

/* Formularios simples (un solo objeto). */
const FORMS = {
  meta: {
    path: 'meta', titulo: 'Datos de portada y publicación',
    fields: [
      col('tituloProyecto', 'Título del proyecto', 'text'), col('subtitulo', 'Subtítulo', 'text'), col('asignatura', 'Asignatura', 'text'), col('docente', 'Docente', 'text'),
      col('sede', 'Sede', 'text'), col('nn', 'Número de lista (NN)', 'text', { readonly: true }), col('urlSistema', 'URL del sistema (Cloudflare Pages)', 'text'), col('urlRepo', 'URL del repositorio (GitHub)', 'text')
    ]
  },
  problematica: {
    path: 'problematica', titulo: 'Contexto del problema',
    fields: [col('contexto', 'Contexto', 'area', { rows: 6 }), col('procesos', 'Procesos afectados', 'area', { rows: 3 }), col('necesidades', 'Necesidades críticas', 'area', { rows: 3 })]
  },
  supuestos: {
    path: 'cloud', titulo: 'Supuestos de costo y fuentes',
    fields: [col('supuestosCosto', 'Supuestos de costo, fuentes y limitaciones de la estimación', 'area', { rows: 5 })]
  },
  seleccion: {
    path: 'cloud.seleccion', titulo: 'Selección justificada contra los RF/RNF',
    fields: [col('proveedor', 'Proveedor seleccionado', 'text'), col('region', 'Región', 'text'), col('justificacion', 'Justificación de la selección', 'area', { rows: 5 }), col('requisitos', 'Vínculo con RF / RNF', 'area', { rows: 4 }), col('govTI', 'Gobierno TI', 'area', { rows: 3 })]
  },
  impl: {
    path: 'implementacion', titulo: 'Topología y zona de disponibilidad',
    fields: [col('descripcion', 'Descripción de la topología', 'area', { rows: 4 }), col('az', 'Zona de disponibilidad', 'text'), col('azJustificacion', 'Justificación de la zona', 'area', { rows: 4 })]
  }
};
