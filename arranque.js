/* Mis finanzas · arranque de la app web (celular y navegador).
   Maneja el inicio de sesión en la nube y le pasa los pedidos de la interfaz al motor (trabajador.js). */
(function () {
  'use strict';
  const URL_NUBE = 'https://qifxbfdpnxekqnucubql.supabase.co';
  const CLAVE = 'sb_publishable_jap8e4aV_PsGBoQPlUjCOQ_ZJIR8PUX';   // pública por diseño
  const VERSION = '2.4.0';
  const CLAVE_SESION = 'mf-sesion';

  // --------------------------------------------------------------- sesión
  let sesion = null;
  try { sesion = JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null'); } catch (e) { sesion = null; }

  function guardarSesion(r, correo) {
    sesion = { acceso: r.access_token, refresh: r.refresh_token, correo: correo || (sesion && sesion.correo) || '',
               vence: Math.floor(Date.now() / 1000) + (r.expires_in || 3600) - 120 };
    try { localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion)); } catch (e) { /* sin almacenamiento */ }
  }

  async function auth(tipo, cuerpo) {
    const r = await fetch(`${URL_NUBE}/auth/v1/token?grant_type=${tipo}`, {
      method: 'POST', headers: { apikey: CLAVE, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(r.status === 400 ? 'Correo o contraseña incorrectos.' : 'No se pudo entrar (' + r.status + ').');
      e.estado = r.status;
      throw e;
    }
    return datos;
  }

  let renovando = null;
  async function token() {
    if (!sesion) throw new Error('Sin sesión');
    if (Date.now() / 1000 < sesion.vence) return sesion.acceso;
    if (!renovando) {
      renovando = auth('refresh_token', { refresh_token: sesion.refresh })
        .then((r) => guardarSesion(r))
        .catch((e) => { if (e.estado === 400 || e.estado === 401) { salir(); } throw e; })
        .finally(() => { renovando = null; });
    }
    try { await renovando; } catch (e) {
      if (!navigator.onLine) return sesion.acceso;   // sin internet: se puede leer igual
      throw e;
    }
    return sesion.acceso;
  }

  // ---------------------------------------------------------------- motor
  const motor = new Worker('trabajador.js?v=' + encodeURIComponent(VERSION), { type: 'module' });
  let siguiente = 1;
  const esperando = new Map();
  motor.onmessage = (ev) => {
    const m = ev.data;
    if (m.tipo === 'progreso') { pantalla('cargando', m.texto); return; }
    const p = esperando.get(m.id);
    if (!p) return;
    esperando.delete(m.id);
    if (m.ok) p.ok(m.resultado); else p.mal(new Error(m.error));
  };
  async function enviar(m) {
    let t = null;
    try { t = await token(); } catch (e) { if (m.tipo !== 'olvidar') throw e; }
    return new Promise((ok, mal) => {
      const id = siguiente++;
      esperando.set(id, { ok, mal });
      motor.postMessage(Object.assign({ id, token: t, correo: sesion ? sesion.correo : '' }, m));
    });
  }

  // -------------------------------------------------------------- pantalla
  let capa = null;
  function pantalla(modo, texto) {
    if (!capa) {
      capa = document.createElement('div');
      capa.id = 'mf-arranque';
      capa.setAttribute('role', 'dialog');
      capa.style.cssText = 'position:fixed;inset:0;z-index:100;background:var(--fondo,#F7F6F3);display:flex;align-items:center;justify-content:center;padding:24px;font-family:var(--fuente,system-ui)';
      document.body.appendChild(capa);
    }
    const logo = '<span style="width:56px;height:56px;border-radius:16px;background:var(--marca-fondo,#1F1F1F);display:flex;align-items:center;justify-content:center"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19V11M11 19V5M17 19v-9"/></svg></span>';
    if (modo === 'cargando' || modo === 'error') {
      capa.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:16px;text-align:center;max-width:360px">${logo}
        <h1 style="margin:0;font-size:24px">Mis finanzas</h1>
        <p style="margin:0;color:var(--sec,#55534E)">${texto || ''}</p>
        ${modo === 'error' ? '<button id="mf-reintentar" class="boton">Reintentar</button><button id="mf-salir" class="boton texto">Cerrar sesión</button>' : '<div class="progreso" style="width:200px"><div style="width:40%;animation:mfcarga 1.2s ease-in-out infinite alternate"></div></div>'}
      </div><style>@keyframes mfcarga{from{margin-left:0}to{margin-left:60%}}</style>`;
      const r = capa.querySelector('#mf-reintentar');
      if (r) r.onclick = () => location.reload();
      const s = capa.querySelector('#mf-salir');
      if (s) s.onclick = () => salir();
      return;
    }
    capa.innerHTML = `<form id="mf-login" style="display:flex;flex-direction:column;gap:16px;width:min(380px,100%)" novalidate>
        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center">${logo}
          <h1 style="margin:0;font-size:26px">Mis finanzas</h1>
          <p style="margin:0;color:var(--sec,#55534E)">Entrá con tu usuario de la nube</p></div>
        <label class="campo"><span>Correo</span><input name="correo" type="email" autocomplete="username" required></label>
        <label class="campo"><span>Contraseña</span><input name="clave" type="password" autocomplete="current-password" required></label>
        <p id="mf-error" role="alert" style="margin:0;color:var(--baja,#C0392B);min-height:1.2em">${texto || ''}</p>
        <button type="submit" class="boton">Entrar</button>
      </form>`;
    const f = capa.querySelector('#mf-login');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const boton = f.querySelector('button');
      boton.disabled = true;
      boton.textContent = 'Entrando…';
      try {
        const correo = f.correo.value.trim();
        guardarSesion(await auth('password', { email: correo, password: f.clave.value }), correo);
        arrancar();
      } catch (e) {
        capa.querySelector('#mf-error').textContent = e.message;
        boton.disabled = false;
        boton.textContent = 'Entrar';
      }
    };
  }

  // -------------------------------------------------------------- arranque
  let avisarListo;
  const listo = new Promise((ok) => { avisarListo = ok; });

  async function arrancar() {
    pantalla('cargando', 'Cargando…');
    try {
      await enviar({ tipo: 'iniciar', version: VERSION });
      if (capa) { capa.remove(); capa = null; }
      avisarListo();
      tareasDeFondo();
      registrarAndroid();
    } catch (e) {
      const sinNube = /todavía no tiene datos/.test(e.message);
      pantalla('error', sinNube ? 'La nube todavía no tiene tus datos. Conectá primero la PC (Ajustes → Nube).'
        : 'No se pudo arrancar: ' + e.message);
    }
  }

  // App de Android: el celular pide su propio permiso para mandar los avisos de Prex y del BROU a la nube
  async function registrarAndroid() {
    const A = window.MFAndroid;
    if (!A || !A.tieneCelularRegistrado || A.tieneCelularRegistrado()) return;
    try {
      const r = await fetch(`${URL_NUBE}/functions/v1/avisos?registrar=1`, {
        method: 'POST', body: JSON.stringify({ nombre: 'Android' }),
        headers: { Authorization: 'Bearer ' + await token(), apikey: CLAVE, 'Content-Type': 'application/json' } });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.token) A.registrarCelular(d.token);
    } catch (e) { /* se reintenta la próxima vez que se abra */ }
  }

  function salir() {
    try { localStorage.removeItem(CLAVE_SESION); } catch (e) { /* nada */ }
    sesion = null;
    enviar({ tipo: 'olvidar' }).finally(() => location.reload());
  }

  // Cada tarea, al terminar, avisa a la pantalla para que se actualice sola si llegó algo nuevo
  const tarea = (nombre) => enviar({ tipo: 'tarea', nombre }).catch(() => '')
    .then((r) => { window.dispatchEvent(new Event('mf-novedades')); return r; });
  function tareasDeFondo() {
    tarea('historial').then(() => tarea('fijos')).then(() => tarea('whatsapp')).then(() => tarea('cotizaciones'));
    setInterval(() => { if (!document.hidden) tarea('traer'); }, 20000);
    setInterval(() => { if (!document.hidden) tarea('whatsapp'); }, 15000);
    setInterval(() => { if (!document.hidden) tarea('cotizaciones'); }, 30 * 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { tarea('traer'); tarea('whatsapp'); }
    });
  }

  window.MF_PUENTE = {
    async api(metodo, ruta, cuerpo) {
      await listo;
      const [camino, consulta] = ruta.split('?');
      return enviar({ tipo: 'api', metodo, ruta: '/api' + camino, consulta: consulta || '',
                      cuerpo: cuerpo === undefined ? '' : JSON.stringify(cuerpo) });
    },
    sincronizar: () => tarea('traer'),
    tarea: async (nombre) => { await listo; return tarea(nombre); },   // la usan los avisos al instante
    salir,
  };

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('DOMContentLoaded', () => { if (sesion) arrancar(); else pantalla('login'); });
})();
