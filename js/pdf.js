/* Generador del documento técnico en PDF.
   Todo el contenido se toma del estado del proyecto (datos registrados); el código solo define la estructura. */
'use strict';

const PDF = (() => {
  const COL = { navy: [20, 33, 61], acc: [31, 111, 235], grey: [100, 112, 138], light: [246, 248, 252], line: [223, 228, 238], ok: [26, 127, 75] };
  const ROLCOL = { 'Administración': [31, 111, 235], 'Desarrollo': [16, 163, 127], 'Auditoría': [224, 136, 26] };

  /* Las fuentes estándar del PDF solo admiten Latin-1: se sustituyen símbolos fuera de ese rango. */
  const T = (s) => String(s ?? '').replace(/\r/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-').replace(/…/g, '...').replace(/→/g, '->').replace(/≥/g, '>=').replace(/≤/g, '<=')
    .replace(/[•●✔]/g, '-').replace(/[^\n\x20-\xFF]/g, '?');
  const D = (v) => (v === '' || v == null ? '-' : T(v));

  async function build(s) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const PW = 210, PH = 297, M = 16, CW = PW - 2 * M, BOT = PH - 18;
    let y = M;

    const nombreI = (id) => Calc.nombreIntegrante(s, id);
    const secTitulo = (n) => (s.documento.secciones.find((x) => Number(x.n) === n) || {}).titulo || `Sección ${n}`;

    /* ---------- primitivas ---------- */
    const space = (h) => { if (y + h > BOT) { doc.addPage(); y = M; } };
    /* Los títulos no se dibujan al pedirlos: esperan al primer bloque de contenido y se colocan junto a él,
       así nunca quedan solos al pie de una página. */
    let pendientes = [];
    let comp = 0; /* nivel de compactación de la sección en curso (0 = normal) */
    const flush = (necesario) => {
      space(pendientes.reduce((a, p) => a + p.alto, 0) + necesario);
      pendientes.forEach((p) => { p.dibujar(); y += p.alto; });
      pendientes = [];
    };
    const h1 = (n, titulo) => {
      doc.addPage(); y = M; pendientes = [];
      doc.setFillColor(...COL.navy); doc.rect(0, 0, PW, 22, 'F');
      doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
      doc.text(T(`${n}. ${titulo}`), M, 14);
      doc.setTextColor(0); y = 32;
    };
    const h2 = (t) => pendientes.push({ alto: 7, dibujar: () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...COL.navy);
      doc.text(T(t), M, y); doc.setDrawColor(...COL.acc); doc.setLineWidth(0.5); doc.line(M, y + 1.6, M + 22, y + 1.6);
      doc.setTextColor(0);
    } });
    const h3 = (t) => pendientes.push({ alto: 4.5, dibujar: () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...COL.grey); doc.text(T(t), M, y); doc.setTextColor(0);
    } });
    const para = (txt, o = {}) => {
      const fs = (o.size || 9.5) - comp * 0.4, lh = 4.6 - comp * 0.3;
      doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(fs);
      const t = T(txt); if (!t.trim()) { return; }
      const lineas = doc.splitTextToSize(t, CW);
      lineas.forEach((ln) => { flush(lh); doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(fs); doc.text(ln, M, y); y += lh; });
      y += 2 - comp * 0.5;
    };
    const labeled = (label, txt) => {
      if (!String(txt ?? '').trim()) return;
      flush(10); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...COL.grey); doc.text(T(label), M, y); doc.setTextColor(0); y += 4.2; para(txt);
    };
    /* Alto que ocuparían estas filas, dibujadas en un documento auxiliar. */
    const medir = (opciones) => {
      const aux = new jsPDF({ unit: 'mm', format: 'a4' });
      aux.autoTable({ ...opciones, startY: M });
      return aux.getNumberOfPages() > 1 ? 60 : aux.lastAutoTable.finalY - M;
    };
    const tabla = (opciones) => {
      flush(medir({ ...opciones, body: opciones.body.slice(0, 1) }) + 2); /* título, encabezado y primera fila juntos */
      doc.autoTable({ ...opciones, startY: y });
      y = doc.lastAutoTable.finalY + 6 - comp * 1.5;
    };
    const table = (head, rows, widths = [], o = {}) => {
      if (!rows.length) { para('Sin registros.', { size: 9 }); return; }
      const cs = {}; widths.forEach((w, i) => { if (w) cs[i] = { cellWidth: w }; });
      tabla({
        head: head ? [head.map(T)] : undefined, body: rows.map((r) => r.map(D)),
        margin: { left: M, right: M, top: M, bottom: 20 }, theme: 'grid', rowPageBreak: 'avoid',
        styles: { font: 'helvetica', fontSize: (o.fs || 8) - comp * 0.5, cellPadding: 1.8 - comp * 0.4, lineColor: COL.line, lineWidth: 0.2, overflow: 'linebreak', valign: 'top' },
        headStyles: { fillColor: COL.navy, textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: COL.light }, columnStyles: cs
      });
    };
    const kv = (rows, w1 = 48) => tabla({
      body: rows.map(([k, v]) => [T(k), D(v)]), margin: { left: M, right: M, top: M, bottom: 20 }, theme: 'grid', rowPageBreak: 'avoid',
      styles: { font: 'helvetica', fontSize: 9 - comp * 0.6, cellPadding: 2 - comp * 0.5, lineColor: COL.line, lineWidth: 0.2, overflow: 'linebreak', valign: 'top' },
      columnStyles: { 0: { cellWidth: w1, fontStyle: 'bold', fillColor: COL.light, textColor: COL.navy } }
    });
    /* Si una sección deja solo un resto en su última hoja, se vuelve a componer algo más compacta. */
    const seccion = (componer) => {
      for (comp = 0; ; comp++) {
        const inicio = doc.getNumberOfPages();
        componer();
        const hojas = doc.getNumberOfPages() - inicio;
        if (comp === 2 || hojas < 2 || y > 120) break;
        for (let p = doc.getNumberOfPages(); p > inicio; p--) doc.deletePage(p);
      }
      comp = 0;
    };

    /* ---------- Portada ---------- */
    doc.setFillColor(...COL.navy); doc.rect(0, 0, PW, 108, 'F');
    doc.setFillColor(...COL.acc); doc.rect(0, 108, PW, 2.5, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text(T(s.meta.asignatura).toUpperCase(), M, 30);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(27);
    const tl = doc.splitTextToSize(T(s.meta.tituloProyecto), CW); doc.text(tl, M, 52);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(13);
    doc.text(doc.splitTextToSize(T(s.meta.subtitulo), CW), M, 52 + tl.length * 11 + 4);
    doc.setFontSize(11); doc.text(T(`Número de lista (NN): ${s.meta.nn}`), M, 98);
    doc.setTextColor(0); y = 124;
    kv([
      [s.meta.integrantes.length > 1 ? 'Estudiantes' : 'Estudiante', s.meta.integrantes.map((i) => i.nombre + (i.rolPrincipal ? ` (${i.rolPrincipal})` : '')).join('\n')],
      ['Número de lista (NN)', s.meta.nn], ['Asignatura', s.meta.asignatura], ['Docente', s.meta.docente], ['Sede', s.meta.sede],
      ['Fecha de generación', fmtDateTime()], ['URL del sistema', s.meta.urlSistema || 'No registrada'], ['URL del repositorio', s.meta.urlRepo || 'No registrada']
    ]);

    /* Índice (se numera con las secciones registradas) */
    y += 4; h2('Contenido');
    kv([['0', 'Portada'], ...s.documento.secciones.map((x) => [String(x.n), x.titulo])], 14);

    const P = s.problematica, A = s.cloud.alternativas, N = s.nist, I = s.implementacion, V = s.validacion;

    /* ---------- 1. Planificación y gestión ---------- */
    seccion(() => {
    h1(1, secTitulo(1));
    const av = Calc.avance(s), te = Calc.tareasPorEstado(s);
    h2('Avance');
    kv([['Avance global', `${av}%`], ['Hitos / tareas', `${s.plan.hitos.length} hitos / ${s.plan.tareas.length} tareas`], ['Tareas por estado', Object.entries(te).map(([k, v]) => `${k}: ${v}`).join(' · ')]]);
    h2('Hitos');
    table(['ID', 'Hito', 'Inicio', 'Término', 'Avance', 'Descripción y criterio de cierre'],
      s.plan.hitos.map((h) => [h.id, h.nombre, fmtDate(h.inicio), fmtDate(h.fin), `${Calc.avanceHito(s, h.id)}%`, h.descripcion]), [11, 36, 19, 19, 14, 0]);
    h2('Tareas por rol');
    const roles = [...new Set([...CAT.roles, ...s.plan.tareas.map((t) => t.rol)])];
    roles.forEach((r) => {
      const ts = s.plan.tareas.filter((t) => t.rol === r); if (!ts.length) return;
      h3(`Rol: ${r} (${ts.length} ${ts.length === 1 ? 'tarea' : 'tareas'})`);
      table(['ID', 'Tarea', 'Hito', 'Responsable', 'Inicio', 'Término', 'Depende de', 'Estado'],
        ts.map((t) => [t.id, t.nombre, t.hito, nombreI(t.responsable), fmtDate(t.inicio), fmtDate(t.fin), t.dependencia, t.estado]), [11, 46, 11, 32, 18, 18, 18, 0]);
    });
    h2('Cronograma');
    gantt();

    function gantt() {
      const t = s.plan.tareas.filter((x) => x.inicio && x.fin);
      if (!t.length) { para('Sin tareas planificadas.'); return; }
      const day = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
      const min = Math.min(...t.map((x) => day(x.inicio))), max = Math.max(...t.map((x) => day(x.fin))), span = max - min + 1;
      const LW = 74, x0 = M + LW, w = CW - LW, rh = 6.4, step = Math.max(1, Math.ceil(span / 24));
      flush(rh * 3);
      doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...COL.grey);
      for (let i = 0; i < span; i += step) { const d = new Date((min + i) * 864e5); doc.text(`${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`, x0 + (i + 0.5) * (w / span), y, { align: 'center' }); }
      y += 2;
      t.forEach((x) => {
        space(rh + 2);
        doc.setDrawColor(...COL.line); doc.setLineWidth(0.15); doc.line(M, y + rh - 1, M + CW, y + rh - 1);
        doc.setTextColor(0); doc.setFontSize(7.5);
        const lbl = T(`${x.id} ${x.nombre}`); doc.text(lbl.length > 48 ? lbl.slice(0, 47) + '...' : lbl, M, y + 3.6);
        doc.setFillColor(...(ROLCOL[x.rol] || COL.acc));
        doc.rect(x0 + (day(x.inicio) - min) * (w / span), y + 0.8, Math.max(1.2, (day(x.fin) - day(x.inicio) + 1) * (w / span)), 3.4, 'F');
        y += rh;
      });
      y += 2; doc.setFontSize(7.5); let lx = x0;
      Object.entries(ROLCOL).forEach(([r, c]) => { doc.setFillColor(...c); doc.rect(lx, y, 3, 3, 'F'); doc.setTextColor(0); doc.text(T(r), lx + 4.5, y + 2.6); lx += 34; });
      y += 8;
    }

    });

    /* ---------- 2. Problemática y requerimientos ---------- */
    seccion(() => {
    h1(2, secTitulo(2));
    h2('Contexto'); para(P.contexto);
    labeled('Procesos afectados', P.procesos); labeled('Necesidades críticas', P.necesidades);
    h2('Actores y su impacto');
    table(['Actor', 'Participación y necesidad', 'Impacto'], P.actores.map((a) => [a.nombre, a.participacion, a.impacto]), [40, 70, 0]);
    h2('Características clave del problema');
    table(['#', 'Característica', 'Restricción o necesidad', 'Consecuencia para el diseño'], P.caracteristicas.map((c, i) => [i + 1, c.nombre, c.restriccion, c.consecuencia]), [8, 34, 66, 0]);
    h2('Requerimientos funcionales');
    table(['ID', 'Alcance', 'Requerimiento', 'Aceptación prevista', 'Controles NIST'], P.rf.map((r) => [r.id, r.alcance, r.texto, r.aceptacion, r.controles]), [16, 16, 56, 58, 0]);
    h2('Requerimientos no funcionales');
    table(['ID', 'Categoría', 'Requisito verificable', 'Verificación', 'Controles NIST'], P.rnf.map((r) => [r.id, `${r.categoria}${r.dimension ? ' / ' + r.dimension : ''}`, r.texto, r.verificacion, r.controles]), [18, 24, 62, 46, 0]);
    h2('Dependencias');
    table(['Componente', 'Dependencia', 'Impacto en la arquitectura', 'Tratamiento previsto'], P.dependencias.map((d) => [d.componente, d.dependencia, d.impacto, d.tratamiento]), [30, 46, 48, 0]);
    h2('Limitaciones');
    table(['Limitación', 'Impacto en la arquitectura', 'Tratamiento previsto'], P.limitaciones.map((l) => [l.limitacion, l.impacto, l.tratamiento]), [60, 60, 0]);

    });

    /* ---------- 3. Alternativas cloud ---------- */
    seccion(() => {
    h1(3, secTitulo(3));
    h2('Tabla comparativa');
    const filas = [['Servicio equivalente', 'servicio'], ['Región', 'region'], ['Servicios y compatibilidad', 'compatibilidad'], ['Seguridad', 'seguridad'], ['Aislamiento', 'aislamiento'], ['Disponibilidad', 'disponibilidad'],
      ['Ampliación posible', 'ampliacion'], ['Beneficios', 'beneficios'], ['Limitaciones', 'limitaciones'], ['Riesgos', 'riesgos']];
    table(['Criterio', ...A.map((a) => a.proveedor)], [...filas.map(([l, k]) => [l, ...A.map((a) => a[k])]),
      ['Costo mensual estimado (USD, con ajuste y reserva propia)', ...A.map((a) => fmtUSD(Calc.costoProveedor(s, a.id).total))]], [34]);
    h2('Costo mensual estimado y fuente');
    A.forEach((a) => {
      const c = Calc.costoProveedor(s, a.id);
      h3(`${a.proveedor} · ${a.region || ''}`);
      table(['Concepto', 'Origen del valor', 'Tipo', 'USD / mes'], [...c.items.map((i) => [i.concepto, i.calculo, i.tipo, fmtUSD(i.usd)]),
        ['Subtotal calculadora oficial', '', '', fmtUSD(c.tarifas)], ['Total mensual (con ajuste y reserva propia)', '', '', fmtUSD(c.total)]], [84, 40, 26, 0]);
      kv([['Fuente de precios', a.fuente], ['Fecha de consulta', fmtDate(a.fechaConsulta)], ['URL de la calculadora', a.urlCalculadora || 'No disponible (ver fuente)'], ['Archivo exportado', a.archivoExportado || 'Pendiente de adjuntar']], 40);
    });
    labeled('Supuestos de la estimación', s.cloud.supuestosCosto);
    h2('Selección justificada');
    const sl = s.cloud.seleccion;
    kv([['Proveedor seleccionado', sl.proveedor], ['Región', sl.region], ['Justificación', sl.justificacion], ['Vínculo con RF / RNF', sl.requisitos], ['Gobierno TI', sl.govTI]]);

    });

    /* ---------- 4. Controles NIST ---------- */
    seccion(() => {
    h1(4, secTitulo(4));
    h2('Componentes y control de acceso');
    table(['Componente', 'Tipo', 'Control de acceso', 'Rol protector', 'Controles'], N.componentes.map((c) => [c.nombre, c.tipo, c.controlAcceso, c.rolProtector, c.controles]), [40, 24, 64, 22, 0]);
    h2('Controles seleccionados');
    table(['Código', 'Control', 'Capa', 'Requerimientos', 'Estado'], N.controles.map((c) => [c.codigo, c.nombre, c.capa, c.requisitos, c.estado]), [20, 60, 24, 44, 0]);
    h2('Justificación de los controles');
    table(['Código', 'Riesgo mitigado', 'Punto de aplicación', 'Justificación', 'Impacto'], N.controles.map((c) => [c.codigo, c.riesgo, c.punto, c.justificacion, c.impacto]), [16, 40, 46, 40, 0]);
    h2('Integración por capas');
    table(['Capa', 'Rol técnico', 'Descripción', 'Controles de la capa'], N.capas.map((c) => [c.capa, c.rolTecnico, c.descripcion, N.controles.filter((x) => x.capa === c.capa).map((x) => x.codigo).join(', ')]), [22, 34, 70, 0]);

    });

    /* ---------- 5. Implementación ---------- */
    seccion(() => {
    h1(5, secTitulo(5));
    h2('Topología'); para(I.descripcion); diagrama();
    table(['Recurso', 'Tipo', 'Valor / configuración', 'Propósito', 'Estado'], I.recursos.map((r) => [r.nombre, r.tipo, r.valor, r.proposito, r.estado]), [26, 26, 44, 56, 0]);
    h2('Security Groups');
    table(['Security Group', 'Entrada permitida', 'Origen', 'Propósito', 'Estado'], I.sg.map((r) => [r.sg, r.puerto, r.origen, r.proposito, r.estado]), [26, 32, 44, 48, 0]);
    h2('Endurecimiento de sistemas operativos');
    table(['Instancia', 'Área', 'Comando o archivo aplicado', 'Justificación', 'Estado'], I.endurecimiento.map((r) => [r.instancia, r.area, r.config, r.justificacion, r.estado]), [16, 24, 76, 40, 0]);
    h2('Disponibilidad y respaldo');
    kv([['Zona de disponibilidad', I.az], ['Justificación de la zona', I.azJustificacion]]);
    table(['Medida', 'Detalle', 'Justificación', 'Estado'], I.disponibilidad.map((r) => [r.item, r.detalle, r.justificacion, r.estado]), [38, 70, 46, 0]);
    h2('Bitácora de implementación');
    const bt = [...s.bitacora].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    table(['Fecha', 'Configuración', 'Responsable', 'Tarea', 'Comando / archivo', 'Evidencias'],
      bt.map((b) => [fmtDate(b.fecha), `${b.titulo}${b.descripcion ? '\n' + b.descripcion : ''}`, nombreI(b.responsable), b.tarea, b.comando, (b.evidencias || []).join(', ')]), [19, 52, 28, 12, 44, 0]);
    h2('Evidencias');
    if (!s.evidencias.length) para('Sin evidencias registradas.', { size: 9 });
    s.evidencias.forEach((e) => {
      let iw = 0, ih = 0;
      if (e.imagen) { iw = Math.min(CW, 170); ih = iw * ((e.imagenH || 1) / (e.imagenW || 1)); const tope = 100 - comp * 8; if (ih > tope) { ih = tope; iw = ih * ((e.imagenW || 1) / (e.imagenH || 1)); } }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
      const texto = 17 + doc.splitTextToSize(T(e.descripcion), CW).length * 4.6; /* título, referencia, descripción y márgenes */
      const libre = BOT - y - pendientes.reduce((a, p) => a + p.alto, 0) - texto;
      if (ih > libre && libre >= Math.max(55, ih * 0.65)) { iw *= libre / ih; ih = libre; } /* se reduce un poco antes que dejar media hoja vacía */
      const alto = Math.min(ih + texto, BOT - M - 12);
      flush(alto); /* título, descripción e imagen siempre juntos */
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...COL.navy); doc.text(T(`${e.id} · ${e.titulo}`), M, y); doc.setTextColor(0); y += 5;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...COL.grey);
      doc.text(T(`Corresponde a: ${Calc.refLabel(s, e.ref)}${e.fecha ? '  ·  ' + fmtDate(e.fecha) : ''}`).slice(0, 150), M, y); doc.setTextColor(0); y += 4.5;
      para(e.descripcion, { size: 9 });
      if (e.imagen) {
        const w = iw, h = ih;
        space(h + 4);
        try { doc.addImage(e.imagen, 'JPEG', M, y, w, h, undefined, 'FAST'); doc.setDrawColor(...COL.line); doc.rect(M, y, w, h); } catch (err) { para('(No se pudo incrustar la imagen)', { size: 8 }); }
        y += h + 6;
      } else para('Sin imagen adjunta.', { size: 8 });
      y += 2;
    });

    function diagrama() {
      const R = I.recursos, f = (t) => R.find((r) => r.tipo === t);
      const vpc = f('VPC'), pub = f('Subred pública'), priv = f('Subred privada'), igw = f('Internet Gateway'), web = f('Instancia web'), bd = f('Instancia BD');
      if (!vpc || !pub || !priv) return;
      const H = 60; flush(H + 8); const top = y;
      const caja = (x, yy, w, h, titulo, sub, color) => {
        doc.setDrawColor(...color); doc.setLineWidth(0.5); doc.setFillColor(255, 255, 255); doc.roundedRect(x, yy, w, h, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...COL.navy); doc.text(T(titulo), x + w / 2, yy + 5, { align: 'center' });
        if (sub) { doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...COL.grey); doc.text(doc.splitTextToSize(T(sub), w - 3), x + w / 2, yy + 9, { align: 'center' }); }
        doc.setTextColor(0);
      };
      caja(M, top + 22, 22, 14, 'Internet', '', COL.grey);
      if (igw) caja(M + 28, top + 22, 26, 14, igw.nombre, '', COL.acc);
      doc.setDrawColor(...COL.grey); doc.setLineWidth(0.4); doc.line(M + 22, top + 29, M + 28, top + 29); doc.line(M + 54, top + 29, M + 62, top + 29);
      const vx = M + 62, vw = CW - 62;
      doc.setDrawColor(...COL.acc); doc.setLineWidth(0.6); doc.roundedRect(vx, top, vw, H, 2, 2);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...COL.acc); doc.text(T(`${vpc.nombre}  ${vpc.valor}`), vx + 3, top + 5); doc.setTextColor(0);
      const sw = (vw - 12) / 2;
      caja(vx + 4, top + 9, sw, H - 13, pub.nombre, pub.valor, COL.ok);
      caja(vx + 8 + sw, top + 9, sw, H - 13, priv.nombre, priv.valor, [192, 57, 43]);
      if (web) caja(vx + 8, top + 28, sw - 8, 20, web.nombre, web.valor, COL.navy);
      if (bd) caja(vx + 12 + sw, top + 28, sw - 8, 20, bd.nombre, bd.valor, COL.navy);
      if (web && bd) {
        const regla = I.sg.find((r) => /bd/i.test(r.sg) && /sg-web/i.test(r.origen) && !/22/.test(r.puerto));
        doc.setDrawColor(...COL.grey); doc.setLineWidth(0.4); doc.line(vx + sw, top + 38, vx + 12 + sw, top + 38);
        if (regla) { doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(...COL.grey); doc.text(T(regla.puerto.split(' ')[0]), vx + sw + 6, top + 35, { align: 'center' }); doc.setTextColor(0); }
      }
      y = top + H + 6;
    }

    });

    /* ---------- 6. Validación ---------- */
    seccion(() => {
    h1(6, secTitulo(6));
    h2('Pruebas ejecutadas');
    table(['ID', 'Objetivo', 'Comando ejecutado', 'Esperado', 'Obtenido', 'Estado', 'NIST', 'Captura'],
      V.pruebas.map((p) => [p.id, p.objetivo, p.comando, p.esperado, p.obtenido || 'Sin ejecutar', p.estado, p.nist, s.evidencias.filter((e) => e.ref === 'prueba:' + p.id).map((e) => e.id).join(', ')]), [9, 28, 36, 22, 28, 17, 16, 0], { fs: 7 });
    h2('Verificación de controles');
    const cods = [...new Set(V.pruebas.flatMap((p) => String(p.nist || '').split(',').map((x) => x.trim()).filter(Boolean)))];
    table(['Control NIST', 'Nombre', 'Pruebas', 'Resultado'], cods.map((c) => {
      const ps = V.pruebas.filter((p) => String(p.nist).split(',').map((x) => x.trim()).includes(c));
      const ap = ps.filter((p) => p.estado === 'Aprobada').length, fa = ps.filter((p) => p.estado === 'Fallida').length;
      const nom = (N.controles.find((x) => x.codigo === c) || {}).nombre || NIST_CATALOGO[c] || '';
      return [c, nom, ps.map((p) => p.id).join(', '), `${ap} aprobada(s), ${fa} fallida(s), ${ps.length - ap - fa} pendiente(s)`];
    }), [24, 66, 30, 0]);
    const reqs = [...P.rf, ...P.rnf].filter((r) => r.resultado);
    if (reqs.length) {
      h2('Resultados frente a los requerimientos');
      table(['ID', 'Requisito', 'Resultado obtenido', 'Estado'], reqs.map((r) => [r.id, r.texto, r.resultado, r.estadoResultado]), [18, 66, 74, 0]);
    }
    h2('Hallazgos');
    table(['ID', 'Clasificación', 'Descripción', 'Prueba', 'Riesgo', 'Impacto', 'Corrección o mejora'], V.hallazgos.map((h) => [h.id, h.tipo, h.descripcion, h.prueba, h.riesgo, h.impacto, h.correccion]), [10, 24, 44, 12, 30, 26, 0], { fs: 7.5 });
    h2('Contraste con requerimientos y NIST');
    table(['Hallazgo', 'RF / RNF', 'Control NIST', 'Nombre del control', 'Impacto'], V.hallazgos.map((h) => [h.id, h.requisito, h.nist, String(h.nist || '').split(',').map((c) => (N.controles.find((x) => x.codigo === c.trim()) || {}).nombre || NIST_CATALOGO[c.trim()] || '').filter(Boolean).join('; '), h.impacto]), [18, 26, 26, 58, 0]);

    });

    /* ---------- 7. Evaluación final ---------- */
    seccion(() => {
    h1(7, secTitulo(7));
    h2('Análisis CIA');
    table(['Dimensión', 'Controles que la protegen', 'Análisis e impacto operativo'], V.cia.map((c) => [c.pilar, c.control, c.analisis]), [28, 44, 0]);
    h2('Riesgos residuales');
    table(['ID', 'Riesgo', 'Impacto', 'Impacto en la continuidad', 'Nivel', 'Control'], V.riesgos.map((r) => [r.id, r.riesgo, r.impacto, r.continuidad, r.nivel, r.control]), [10, 52, 40, 40, 14, 0]);
    h2('Coherencia con Gobierno TI');
    table(['Dimensión', 'Coherencia', 'Controles', 'Estado'], V.govti.map((g) => [g.dimension, g.coherencia, g.controles, g.estado]), [26, 80, 34, 0]);
    h2('Acciones de mejora');
    table(['ID', 'Acción de mejora', 'Control NIST', 'Dimensión', 'Impacto esperado', 'Estado'], V.mejoras.map((m) => [m.id, m.accion, m.nist, m.govTI, m.impacto, m.estado]), [10, 54, 18, 22, 52, 0]);

    });

    /* ---------- Pie de página y propiedades ---------- */
    const n = doc.getNumberOfPages();
    for (let i = 2; i <= n; i++) {
      doc.setPage(i); doc.setDrawColor(...COL.line); doc.setLineWidth(0.2); doc.line(M, PH - 12, PW - M, PH - 12);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...COL.grey);
      doc.text(T(`${s.meta.asignatura.split('·')[0].trim()} · ${s.meta.tituloProyecto} · NN ${s.meta.nn}`), M, PH - 8);
      doc.text(`${i} / ${n}`, PW - M, PH - 8, { align: 'right' });
    }
    doc.setProperties({ title: T(`${s.meta.tituloProyecto} - Documento técnico NN ${s.meta.nn}`), subject: T(s.meta.asignatura), author: T(s.meta.integrantes.map((i) => i.nombre).join(', ')), creator: 'Sistema de gestión ti3062-' + s.meta.nn });
    return doc;
  }

  return { build };
})();
