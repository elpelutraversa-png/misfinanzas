/* Mis finanzas · motor en segundo plano (Web Worker con Pyodide).
   Corre el mismo programa en Python que la PC. La página le manda pedidos ("api") y tareas. */
import { loadPyodide } from 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs';
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';

const BD = 'misfinanzas';
let py = null;
let movil = null;
let ultimoGuardado = -1;
let cola = Promise.resolve();

// ------------------------------------------------------------------ IndexedDB
function abrirBD() {
  return new Promise((ok, mal) => {
    const pedido = indexedDB.open(BD, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('archivos');
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => mal(pedido.error);
  });
}
async function leerArchivo(nombre) {
  const bd = await abrirBD();
  return new Promise((ok, mal) => {
    const p = bd.transaction('archivos').objectStore('archivos').get(nombre);
    p.onsuccess = () => ok(p.result || null);
    p.onerror = () => mal(p.error);
  });
}
async function escribirArchivo(nombre, datos) {
  const bd = await abrirBD();
  return new Promise((ok, mal) => {
    const t = bd.transaction('archivos', 'readwrite');
    t.objectStore('archivos').put(datos, nombre);
    t.oncomplete = () => ok();
    t.onerror = () => mal(t.error);
  });
}
async function borrarTodo() {
  const bd = await abrirBD();
  return new Promise((ok) => {
    const t = bd.transaction('archivos', 'readwrite');
    t.objectStore('archivos').clear();
    t.oncomplete = () => ok();
  });
}

async function guardarSiCambio() {
  if (!movil) return;
  const n = movil.cambios_locales();
  if (n === ultimoGuardado) return;
  const datos = py.FS.readFile('/datos/finanzas.db');
  await escribirArchivo('finanzas.db', datos);
  ultimoGuardado = n;
}

// ------------------------------------------------------------------ arranque
async function iniciar(token, correo, version) {
  progreso('Cargando el motor…');
  py = await loadPyodide({ indexURL: PYODIDE });
  progreso('Preparando…');
  // sqlite3 y ssl ya vienen incluidos en esta versión de Pyodide
  const fuentes = await (await fetch('python.json?v=' + encodeURIComponent(version))).json();
  py.FS.mkdirTree('/app');
  py.FS.mkdirTree('/datos');
  py.FS.mkdirTree('/mf');
  for (const [nombre, texto] of Object.entries(fuentes)) py.FS.writeFile('/app/' + nombre, texto);
  py.runPython("import sys; sys.path.insert(0, '/app')");
  const guardada = await leerArchivo('finanzas.db');
  if (guardada) py.FS.writeFile('/datos/finanzas.db', guardada);
  else progreso('Bajando tus datos de la nube…');
  movil = py.pyimport('movil');
  const r = JSON.parse(movil.iniciar(token, correo));
  await guardarSiCambio();
  return r;
}

function progreso(texto) { postMessage({ tipo: 'progreso', texto }); }

// ------------------------------------------------------------------ mensajes
self.onmessage = (ev) => {
  const m = ev.data;
  cola = cola.then(() => atender(m)).catch(() => {});
};

async function atender(m) {
  try {
    if (m.token && movil) movil.poner_token(m.token, m.correo || '');
    let resultado = null;
    if (m.tipo === 'iniciar') {
      resultado = await iniciar(m.token, m.correo, m.version);
    } else if (m.tipo === 'api') {
      resultado = JSON.parse(movil.api(m.metodo, m.ruta, m.consulta || '', m.cuerpo || ''));
      await guardarSiCambio();
    } else if (m.tipo === 'tarea') {
      resultado = movil.tarea(m.nombre);
      await guardarSiCambio();
    } else if (m.tipo === 'olvidar') {
      await borrarTodo();
      resultado = true;
    }
    postMessage({ id: m.id, ok: true, resultado });
  } catch (error) {
    postMessage({ id: m.id, ok: false, error: String(error && error.message || error) });
  }
}
