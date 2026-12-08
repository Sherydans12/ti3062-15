/* Persistencia en el navegador (IndexedDB), carga inicial desde data/proyecto-15.json,
   exportación e importación JSON. */
'use strict';

const Store = (() => {
  const DB_NAME = 'ti3062-15', STORE = 'kv', KEY = 'proyecto';
  const SEED_URL = 'data/proyecto-15.json';
  let state = null, timer = null;
  const subs = new Set();

  function openDB() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbGet() {
    const db = await openDB();
    return new Promise((res, rej) => {
      const q = db.transaction(STORE).objectStore(STORE).get(KEY);
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
  }
  async function idbPut(v) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(v, KEY);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }
  async function idbDel() {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(KEY);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }

  /* Estructura mínima: rellena lo que falte para que la interfaz nunca falle. */
  function normalize(s) {
    s = s && typeof s === 'object' ? s : {};
    s.version = s.version || 1;
    s.meta = Object.assign({ nn: '15', tituloProyecto: '', subtitulo: '', asignatura: '', docente: '', sede: '', urlSistema: '', urlRepo: '', integrantes: [] }, s.meta);
    s.meta.integrantes = s.meta.integrantes || [];
    s.documento = s.documento || {};
    s.documento.secciones = s.documento.secciones || [];
    s.plan = Object.assign({ hitos: [], tareas: [] }, s.plan);
    s.problematica = Object.assign({ contexto: '', procesos: '', necesidades: '', actores: [], caracteristicas: [], rf: [], rnf: [], dependencias: [], limitaciones: [] }, s.problematica);
    s.cloud = Object.assign({ alternativas: [], costos: [], supuestosCosto: '', seleccion: {} }, s.cloud);
    s.cloud.seleccion = s.cloud.seleccion || {};
    s.nist = Object.assign({ componentes: [], controles: [], capas: [] }, s.nist);
    s.implementacion = Object.assign({ descripcion: '', az: '', azJustificacion: '', recursos: [], sg: [], endurecimiento: [], disponibilidad: [] }, s.implementacion);
    s.bitacora = s.bitacora || [];
    s.evidencias = s.evidencias || [];
    s.validacion = Object.assign({ pruebas: [], hallazgos: [], cia: [], riesgos: [], govti: [], mejoras: [] }, s.validacion);
    return s;
  }

  async function fetchSeed() {
    const r = await fetch(SEED_URL, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  function notify(status) { subs.forEach((f) => f(status)); }

  async function persist() {
    state.actualizado = new Date().toISOString();
    try { await idbPut(JSON.parse(JSON.stringify(state))); notify('guardado'); }
    catch (e) { console.error(e); notify('error'); }
  }

  return {
    /* Devuelve { fuente } para informar si se cargó desde el navegador, el repositorio o está vacío. */
    async init() {
      let s = null, fuente = 'navegador';
      try { s = await idbGet(); } catch (e) { console.warn('IndexedDB no disponible', e); }
      if (!s) {
        try { s = await fetchSeed(); fuente = 'repositorio'; await idbPut(s); }
        catch (e) { console.warn('No se pudo cargar la semilla', e); s = {}; fuente = 'vacio'; }
      }
      state = normalize(s);
      return { fuente };
    },
    get() { return state; },
    subscribe(f) { subs.add(f); },
    save() { notify('guardando'); clearTimeout(timer); timer = setTimeout(persist, 250); },
    async saveNow() { clearTimeout(timer); await persist(); },

    exportJSON() {
      const copia = JSON.parse(JSON.stringify(state));
      copia.exportadoEn = new Date().toISOString();
      return JSON.stringify(copia, null, 2);
    },
    async importJSON(texto) {
      let obj;
      try { obj = JSON.parse(texto); } catch (e) { throw new Error('El archivo no es un JSON válido.'); }
      if (!obj || typeof obj !== 'object' || !obj.meta || !obj.plan) throw new Error('El JSON no corresponde a un proyecto de este sistema (faltan "meta" o "plan").');
      state = normalize(obj);
      await persist();
    },
    /* Restaura el proyecto desde data/proyecto-15.json (el archivo del repositorio). */
    async restoreFromRepo() {
      const s = await fetchSeed();
      state = normalize(s);
      await persist();
    },
    async wipe() { await idbDel(); state = normalize({}); }
  };
})();
