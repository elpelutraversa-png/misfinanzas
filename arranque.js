/* Mis finanzas · arranque de la app web (celular y navegador).
   Maneja el inicio de sesión en la nube y le pasa los pedidos de la interfaz al motor (trabajador.js). */
(function () {
  'use strict';
  const URL_NUBE = 'https://qifxbfdpnxekqnucubql.supabase.co';
  const CLAVE = 'sb_publishable_jap8e4aV_PsGBoQPlUjCOQ_ZJIR8PUX';   // pública por diseño
  const VERSION = '2.9.1';
  const CLAVE_SESION = 'mf-sesion';

  // --------------------------------------------------------------- sesión
  let sesion = null;
  try { sesion = JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null'); } catch (e) { sesion = null; }

  function guardarSesion(r, correo) {
    sesion = { acceso: r.access_token, refresh: r.refresh_token, correo: correo || (sesion && sesion.correo) || '',
               vence: Math.floor(Date.now() / 1000) + (r.expires_in || 3600) - 120 };
    try { localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion)); } catch (e) { /* sin almacenamiento */ }
  }

  // Errores de la nube en palabras simples
  function errorAuth(estado, d) {
    const c = String((d && (d.error_code || d.code || d.error)) || '') + ' ' + String((d && (d.msg || d.message || d.error_description)) || '');
    let texto = 'No se pudo conectar (' + estado + '). Probá de nuevo.';
    if (/email_not_confirmed|not confirmed/i.test(c)) texto = 'Falta confirmar tu correo: tocá el link del mail que te mandamos.';
    else if (/invalid_credentials|invalid_grant|Invalid login/i.test(c)) texto = 'Correo o contraseña incorrectos.';
    else if (/user_already_exists|already registered/i.test(c)) texto = 'Ya hay una cuenta con ese correo. Entrá con tu contraseña.';
    else if (/weak_password|at least/i.test(c)) texto = 'La contraseña es muy corta: usá al menos 8 letras o números.';
    else if (/email_address_invalid|invalid.*email|validate email/i.test(c)) texto = 'Ese correo no es válido.';
    else if (/over_email_send_rate_limit|rate limit|too many/i.test(c) || estado === 429) texto = 'Se mandaron muchos mails seguidos. Esperá unos minutos y probá de nuevo.';
    else if (/signup_disabled|Signups not allowed/i.test(c)) texto = 'Por ahora no se pueden crear cuentas nuevas.';
    else if (estado === 400) texto = 'Correo o contraseña incorrectos.';
    const e = new Error(texto);
    e.estado = estado;
    return e;
  }

  async function pedirAuth(ruta, cuerpo, metodo, acceso) {
    let r;
    try {
      r = await fetch(`${URL_NUBE}/auth/v1/${ruta}`, {
        method: metodo || 'POST', body: JSON.stringify(cuerpo),
        headers: Object.assign({ apikey: CLAVE, 'Content-Type': 'application/json' },
                               acceso ? { Authorization: 'Bearer ' + acceso } : {}) });
    } catch (e) { const x = new Error('Sin conexión. Revisá internet y probá de nuevo.'); x.estado = 0; throw x; }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw errorAuth(r.status, d);
    return d;
  }
  const auth = (tipo, cuerpo) => pedirAuth('token?grant_type=' + tipo, cuerpo);
  const volverA = () => location.origin + location.pathname;       // a dónde lleva el link del mail
  async function crearCuenta(correo, clave) {
    const d = await pedirAuth('signup?redirect_to=' + encodeURIComponent(volverA()), { email: correo, password: clave });
    if (d && d.access_token) return d;                               // sin confirmación por mail: entra directo
    if (d && d.identities && d.identities.length === 0) throw errorAuth(422, { error_code: 'user_already_exists' });
    return null;                                                     // hay que confirmar el correo
  }
  const recuperar = (correo) => pedirAuth('recover?redirect_to=' + encodeURIComponent(volverA()), { email: correo });

  // Link del mail (confirmar cuenta o cambiar contraseña): la nube vuelve con los datos en el "#"
  let desdeMail = null;
  (function leerLinkDelMail() {
    const h = location.hash || '';
    if (!/access_token=|error_description=/.test(h)) return;
    const p = new URLSearchParams(h.replace(/^#\/?/, ''));
    if (p.get('error_description')) {
      desdeMail = { error: /expired|invalid/i.test(p.get('error_description'))
        ? 'El link venció o ya se usó. Pedí uno nuevo.' : p.get('error_description').replace(/\+/g, ' ') };
    } else {
      desdeMail = { tipo: p.get('type') || '', r: { access_token: p.get('access_token'), refresh_token: p.get('refresh_token'),
                    expires_in: Number(p.get('expires_in')) || 3600 } };
    }
    try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) { location.hash = '#/'; }
  })();
  function correoDelToken(t) {
    try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch (e) { return ''; }
  }

  let renovando = null;
  async function token() {
    if (!sesion) throw new Error('Sin sesión');
    if (Date.now() / 1000 < sesion.vence) return sesion.acceso;
    if (!renovando) {
      renovando = auth('refresh_token', { refresh_token: sesion.refresh })
        .then((r) => guardarSesion(r))
        .catch((e) => { if (e.estado === 400 || e.estado === 401) { sesionCerrada(); } throw e; })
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
  const LOGO = '<span style="width:56px;height:56px;border-radius:16px;background:var(--marca-fondo,#1F1F1F);display:flex;align-items:center;justify-content:center"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19V11M11 19V5M17 19v-9"/></svg></span>';
  let capa = null;
  function pantalla(modo, texto) {
    if (!capa) {
      capa = document.createElement('div');
      capa.id = 'mf-arranque';
      capa.setAttribute('role', 'dialog');
      capa.style.cssText = 'position:fixed;inset:0;z-index:100;background:var(--fondo,#F7F6F3);display:flex;align-items:center;justify-content:center;padding:24px;font-family:var(--fuente,system-ui)';
      document.body.appendChild(capa);
    }
    const logo = LOGO;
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
    formularioCuenta(modo, texto);
  }

  const campo = (nombre, etiqueta, tipo, auto, ayuda) =>
    `<label class="campo"><span>${etiqueta}</span><input name="${nombre}" type="${tipo}" autocomplete="${auto}" required>${ayuda ? `<span class="ayuda">${ayuda}</span>` : ''}</label>`;
  const esc = (t) => String(t || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nota = (t) => `<p style="margin:0;text-align:center;color:var(--sec,#55534E);font-size:14px">${t}</p>`;

  // modo: 'login' | 'crear' | 'enviado' | 'recuperar' | 'recuperar-enviado' | 'nueva-clave'
  function formularioCuenta(modo, texto, correo) {
    const cab = `<div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center">${LOGO}
      <h1 style="margin:0;font-size:26px">Mis finanzas</h1></div>`;
    const pestanas = `<div class="segmentado ancho" role="tablist">
      <button type="button" data-ir="login" aria-pressed="${modo === 'login'}">Entrar</button>
      <button type="button" data-ir="crear" aria-pressed="${modo === 'crear'}">Crear cuenta</button></div>`;
    const err = `<p id="mf-error" role="alert" style="margin:0;color:var(--baja,#C0392B);min-height:1.2em;text-align:center">${texto || ''}</p>`;
    let cuerpo = '';
    if (modo === 'login') {
      cuerpo = pestanas + campo('correo', 'Correo', 'email', 'username') + campo('clave', 'Contraseña', 'password', 'current-password')
        + err + '<button type="submit" class="boton">Entrar</button><button type="button" class="boton texto" data-ir="recuperar">¿Olvidaste tu contraseña?</button>';
    } else if (modo === 'crear') {
      cuerpo = pestanas + campo('correo', 'Correo', 'email', 'username')
        + campo('clave', 'Contraseña', 'password', 'new-password', 'Mínimo 8 letras o números')
        + campo('clave2', 'Repetí la contraseña', 'password', 'new-password')
        + err + '<button type="submit" class="boton">Crear cuenta</button>' + nota('Te mandamos un mail para confirmar.');
    } else if (modo === 'enviado' || modo === 'recuperar-enviado') {
      cuerpo = `<h2 style="margin:0;font-size:20px;text-align:center">Revisá tu correo</h2>`
        + nota(modo === 'enviado'
          ? `Te mandamos un mail a <b>${esc(correo)}</b>. Tocá el link para confirmar tu cuenta y después entrá acá.`
          : `Si hay una cuenta con <b>${esc(correo)}</b>, te llegó un mail para elegir una contraseña nueva.`)
        + nota('Si no aparece, mirá en Spam.') + err
        + '<button type="button" class="boton" data-ir="login">Ir a entrar</button>';
    } else if (modo === 'recuperar') {
      cuerpo = `<h2 style="margin:0;font-size:20px;text-align:center">Cambiar contraseña</h2>`
        + nota('Te mandamos un mail con un link para elegir una nueva.')
        + campo('correo', 'Correo', 'email', 'username') + err
        + '<button type="submit" class="boton">Mandar mail</button><button type="button" class="boton texto" data-ir="login">Volver</button>';
    } else if (modo === 'nueva-clave') {
      cuerpo = `<h2 style="margin:0;font-size:20px;text-align:center">Elegí tu contraseña nueva</h2>`
        + campo('clave', 'Contraseña nueva', 'password', 'new-password', 'Mínimo 8 letras o números')
        + campo('clave2', 'Repetí la contraseña', 'password', 'new-password') + err
        + '<button type="submit" class="boton">Guardar y entrar</button>';
    }
    capa.innerHTML = `<form id="mf-login" style="display:flex;flex-direction:column;gap:16px;width:min(380px,100%)" novalidate>${cab}${cuerpo}</form>`;
    const f = capa.querySelector('#mf-login');
    f.querySelectorAll('[data-ir]').forEach((b) => {
      b.onclick = () => formularioCuenta(b.dataset.ir, '', f.correo ? f.correo.value.trim() : correo);
    });
    if (f.correo && correo) f.correo.value = correo;
    const primero = f.querySelector('input');
    if (primero && !primero.value) setTimeout(() => primero.focus(), 50);
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const boton = f.querySelector('button[type="submit"]');
      const mostrar = (t) => { capa.querySelector('#mf-error').textContent = t; };
      const correoF = f.correo ? f.correo.value.trim() : '';
      if (f.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoF)) { mostrar('Escribí un correo válido.'); return; }
      if (f.clave2) {
        if (f.clave.value.length < 8) { mostrar('La contraseña tiene que tener al menos 8 letras o números.'); return; }
        if (f.clave.value !== f.clave2.value) { mostrar('Las dos contraseñas no coinciden.'); return; }
      } else if (f.clave && !f.clave.value) { mostrar('Escribí tu contraseña.'); return; }
      const textoBoton = boton.textContent;
      boton.disabled = true;
      boton.textContent = 'Un momento…';
      try {
        if (modo === 'login') {
          guardarSesion(await auth('password', { email: correoF, password: f.clave.value }), correoF);
          arrancar();
        } else if (modo === 'crear') {
          const r = await crearCuenta(correoF, f.clave.value);
          if (r) { guardarSesion(r, correoF); arrancar(); } else formularioCuenta('enviado', '', correoF);
        } else if (modo === 'recuperar') {
          await recuperar(correoF);
          formularioCuenta('recuperar-enviado', '', correoF);
        } else if (modo === 'nueva-clave') {
          await pedirAuth('user', { password: f.clave.value }, 'PUT', await token());
          arrancar();
        }
      } catch (e) {
        mostrar(e.message);
        boton.disabled = false;
        boton.textContent = textoBoton;
      }
    };
  }

  // -------------------------------------------------------------- arranque
  let avisarListo;
  const listo = new Promise((ok) => { avisarListo = ok; });

  async function arrancar() {
    pantalla('cargando', 'Cargando…');
    try {
      const previa = cuentaPrevia();
      if (previa) {
        // Entró de nuevo después de que se cerró la sesión: misma cuenta = sigue con sus datos; otra = empieza de cero
        if (previa.usuario && sesion && usuarioDe(sesion.acceso) !== previa.usuario) await enviar({ tipo: 'olvidar' });
        try { localStorage.removeItem(CLAVE_PREVIA); } catch (e) { /* nada */ }
      }
      await enviar({ tipo: 'iniciar', version: VERSION });
      if (capa) { capa.remove(); capa = null; }
      avisarListo();
      tareasDeFondo();
      registrarAndroid();
    } catch (e) {
      pantalla('error', 'No se pudo arrancar: ' + e.message);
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

  // La nube cerró la sesión (p. ej. se cambió la contraseña en otro dispositivo): se pide entrar de nuevo
  // SIN borrar los datos de este celular. Si después entra otra cuenta, ahí sí se borran (ver arrancar).
  const CLAVE_PREVIA = 'mf-cuenta-previa';
  const usuarioDe = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || ''; } catch (e) { return ''; } };
  function sesionCerrada() {
    try {
      if (sesion) localStorage.setItem(CLAVE_PREVIA, JSON.stringify({ usuario: usuarioDe(sesion.acceso), correo: sesion.correo }));
      localStorage.removeItem(CLAVE_SESION);
    } catch (e) { /* nada */ }
    sesion = null;
    location.reload();
  }
  function cuentaPrevia() { try { return JSON.parse(localStorage.getItem(CLAVE_PREVIA) || 'null'); } catch (e) { return null; } }

  function salir() {
    try { localStorage.removeItem(CLAVE_PREVIA); } catch (e) { /* nada */ }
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
  document.addEventListener('DOMContentLoaded', () => {
    if (desdeMail && desdeMail.error) { pantalla('login', desdeMail.error); return; }
    if (desdeMail && desdeMail.r.access_token) {
      guardarSesion(desdeMail.r, correoDelToken(desdeMail.r.access_token));
      if (desdeMail.tipo === 'recovery') { pantalla('nueva-clave'); return; }
      arrancar();                                   // cuenta recién confirmada: entra directo
      return;
    }
    if (sesion) { arrancar(); return; }
    const previa = cuentaPrevia();
    if (previa) {
      pantalla('login', 'Se cerró la sesión (por ejemplo, porque cambiaste la contraseña). Entrá de nuevo: tus datos siguen como estaban.');
      const f = document.querySelector('#mf-login');
      if (f && f.correo && previa.correo) f.correo.value = previa.correo;
      return;
    }
    pantalla('login');
  });
})();
