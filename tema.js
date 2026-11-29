/* Mis finanzas — apariencia.
   Calcula los colores del tema elegido y los aplica antes de que se pinte la página,
   así al abrir la app no aparece un instante con los colores originales. */
(function () {
  'use strict';

  const FUENTES = {
    predeterminada: { nombre: 'Predeterminada (la de Windows)', pila: null },
    inter: { nombre: 'Inter', pila: '"MF Inter", "Segoe UI", system-ui, sans-serif' },
    dmsans: { nombre: 'DM Sans', pila: '"MF DM Sans", "Segoe UI", system-ui, sans-serif' },
    opensans: { nombre: 'Open Sans', pila: '"MF Open Sans", "Segoe UI", system-ui, sans-serif' },
    bahnschrift: { nombre: 'Bahnschrift', pila: 'Bahnschrift, "Segoe UI", system-ui, sans-serif' },
    gelasio: { nombre: 'Gelasio (con serifa)', pila: '"MF Gelasio", Georgia, "Times New Roman", serif' },
  };

  // Temas listos: cada uno trae su versión para fondo claro y para fondo oscuro.
  // Los colores de la gráfica están revisados para que se distingan entre sí (también con daltonismo)
  // y se vean sobre el fondo.
  const TEMAS_LISTOS = {
    sobrio: {
      nombre: 'Sobrio', contraste: false,
      claro: { acento: '#1C5CAB', gasto: '#2A78D6', sobro: '#0CA30C', demas: '#D03B3B' },
      oscuro: { acento: '#2F6FC4', gasto: '#3D8AE6', sobro: '#21AE21', demas: '#E04848' },
    },
    vivo: {
      nombre: 'Vivo', contraste: false,
      claro: { acento: '#6D28D9', gasto: '#6366F1', sobro: '#0E9F6E', demas: '#E11D48' },
      oscuro: { acento: '#7C4DEB', gasto: '#7B7EF5', sobro: '#1DA875', demas: '#F0506E' },
    },
    oceano: {
      nombre: 'Océano', contraste: false,
      claro: { acento: '#0E6E83', gasto: '#1D8EB5', sobro: '#2E9E4F', demas: '#E0573D' },
      oscuro: { acento: '#117F96', gasto: '#2AA2C9', sobro: '#38AE5B', demas: '#DF654C' },
    },
    contraste: {
      nombre: 'Alto contraste', contraste: true,
      claro: { acento: '#0A3D91', gasto: '#1D4ED8', sobro: '#047A1E', demas: '#B3141F' },
      oscuro: { acento: '#3771D9', gasto: '#5B8CFF', sobro: '#2AAC47', demas: '#ED5449' },
    },
  };

  const TARJETA = { claro: '#FFFFFF', oscuro: '#1E1E1C', oscuroAlto: '#171716' };

  // ------------------------------------------------------------ cuentas de color
  function aRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function aHex(c) { return '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('').toUpperCase(); }
  function mezclar(a, b, t) { const x = aRgb(a); const y = aRgb(b); return aHex(x.map((v, i) => v + (y[i] - v) * t)); }
  function lineal(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
  function luminancia(h) { const [r, g, b] = aRgb(h).map(lineal); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  function contraste(a, b) {
    const x = luminancia(a); const y = luminancia(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  // Aclara u oscurece un color lo justo para que se lea sobre el fondo
  function legible(color, fondo, minimo) {
    const hacia = luminancia(fondo) > 0.3 ? '#000000' : '#FFFFFF';
    let c = color;
    for (let t = 0.04; contraste(c, fondo) < minimo && t <= 1; t += 0.04) c = mezclar(color, hacia, t);
    return c;
  }
  // Distancia entre dos colores tal como la ve el ojo (OKLab × 100)
  function oklab(h) {
    const [r, g, b] = aRgb(h).map(lineal);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function distancia(a, b) { const x = oklab(a); const y = oklab(b); return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }

  // ------------------------------------------------------------ tema
  function resolverTema(cfg) {
    if (cfg.tema === 'sistema') return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
    return cfg.tema === 'oscuro' ? 'oscuro' : 'claro';
  }
  // Colores que se usan de verdad: los del tema listo, salvo los que elegiste a mano
  function colores(cfg, oscuro) {
    const listo = TEMAS_LISTOS[cfg.tema_listo] || TEMAS_LISTOS.sobrio;
    const base = oscuro ? listo.oscuro : listo.claro;
    const g = cfg.grafica || {};
    return { acento: cfg.acento || base.acento, gasto: g.gasto || base.gasto, sobro: g.sobro || base.sobro, demas: g.demas || base.demas };
  }
  function altoContraste(cfg) { return Boolean((TEMAS_LISTOS[cfg.tema_listo] || {}).contraste); }

  function calcular(cfg, oscuro) {
    const c = colores(cfg, oscuro);
    const alto = altoContraste(cfg);
    const tarjeta = oscuro ? (alto ? TARJETA.oscuroAlto : TARJETA.oscuro) : TARJETA.claro;
    const v = {};
    v['--acento'] = c.acento;
    v['--sobre-acento'] = contraste('#FFFFFF', c.acento) >= contraste('#16171A', c.acento) ? '#FFFFFF' : '#16171A';
    v['--acento-hover'] = mezclar(c.acento, v['--sobre-acento'] === '#FFFFFF' ? '#000000' : '#FFFFFF', 0.16);
    v['--acento-texto'] = legible(oscuro ? mezclar(c.acento, '#FFFFFF', 0.35) : c.acento, tarjeta, 4.5);
    v['--acento-tinte'] = mezclar(tarjeta, c.acento, oscuro ? 0.22 : 0.1);
    v['--seleccion'] = mezclar(tarjeta, c.acento, oscuro ? 0.14 : 0.07);
    v['--seleccion-borde'] = mezclar(tarjeta, c.acento, oscuro ? 0.24 : 0.14);
    v['--graf-gasto'] = c.gasto;
    v['--graf-sobro'] = c.sobro;
    v['--graf-demas'] = c.demas;
    v['--barra'] = c.gasto;
    v['--barra-clara'] = mezclar(c.gasto, tarjeta, 0.45);
    v['--graf-sobro-texto'] = legible(mezclar(c.sobro, oscuro ? '#FFFFFF' : '#000000', 0.25), tarjeta, 4.5);
    v['--graf-demas-texto'] = legible(mezclar(c.demas, oscuro ? '#FFFFFF' : '#000000', 0.2), tarjeta, 4.5);
    v['--letra'] = String((Number(cfg.letra) || 100) / 100);
    v['--dens'] = { compacta: '0.72', normal: '1', espaciosa: '1.25' }[cfg.densidad] || '1';
    v['--redondeo'] = { redondeados: '1', suaves: '0.45', rectos: '0' }[cfg.bordes] || '1';
    v['--sombra-tarjeta'] = cfg.sombra
      ? (oscuro ? '0 1px 2px rgba(0, 0, 0, 0.5), 0 10px 28px rgba(0, 0, 0, 0.45)' : '0 1px 2px rgba(22, 23, 26, 0.06), 0 10px 28px rgba(22, 23, 26, 0.09)')
      : 'none';
    const fuente = (FUENTES[cfg.fuente] || FUENTES.predeterminada).pila;
    if (fuente) { v['--fuente'] = fuente; v['--fuente-titulos'] = fuente; }
    return v;
  }

  // Avisos para colores elegidos a mano que se leen o distinguen mal
  function avisos(cfg) {
    const lista = [];
    ['claro', 'oscuro'].forEach((modo) => {
      if (cfg.tema !== 'sistema' && resolverTema(cfg) !== modo) return;
      const oscuro = modo === 'oscuro';
      const c = colores(cfg, oscuro);
      const tarjeta = oscuro ? TARJETA.oscuro : TARJETA.claro;
      const fondo = cfg.tema === 'sistema' ? ` con el tema ${modo}` : '';
      if (cfg.acento) {
        const texto = Math.max(contraste('#FFFFFF', c.acento), contraste('#16171A', c.acento));
        if (texto < 4.5) lista.push({ campo: 'acento', texto: `Con este color principal, las letras de los botones se leen con dificultad${fondo}. Probá uno más claro o más oscuro.` });
        else if (contraste(c.acento, tarjeta) < 1.5) lista.push({ campo: 'acento', texto: `El color principal casi no se distingue del fondo${fondo}.` });
      }
      const nombres = { gasto: 'Gastos', sobro: 'Te sobró', demas: 'Gastaste de más' };
      ['gasto', 'sobro', 'demas'].forEach((k) => {
        if (cfg.grafica && cfg.grafica[k] && contraste(c[k], tarjeta) < 2) {
          lista.push({ campo: k, texto: `El color de "${nombres[k]}" se ve poco sobre el fondo${fondo}.` });
        }
      });
      const tocados = cfg.grafica && (cfg.grafica.gasto || cfg.grafica.sobro || cfg.grafica.demas);
      if (tocados) {
        [['gasto', 'sobro'], ['gasto', 'demas'], ['sobro', 'demas']].forEach(([a, b]) => {
          if (distancia(c[a], c[b]) < 15) lista.push({ campo: b, texto: `"${nombres[a]}" y "${nombres[b]}" tienen colores muy parecidos y se pueden confundir en la gráfica.` });
        });
      }
    });
    const vistos = new Set();
    return lista.filter((a) => (vistos.has(a.texto) ? false : vistos.add(a.texto)));
  }

  let actual = null;
  let puestas = [];
  function aplicar(cfg) {
    if (!cfg) return;
    actual = cfg;
    const raiz = document.documentElement;
    const tema = resolverTema(cfg);
    raiz.dataset.tema = tema;
    if (altoContraste(cfg)) raiz.dataset.contraste = 'alto'; else delete raiz.dataset.contraste;
    puestas.forEach((k) => raiz.style.removeProperty(k));
    const vars = calcular(cfg, tema === 'oscuro');
    Object.keys(vars).forEach((k) => raiz.style.setProperty(k, vars[k]));
    puestas = Object.keys(vars);
    try { localStorage.setItem('mf-apariencia', JSON.stringify(cfg)); } catch (e) { /* sin almacenamiento: se aplica igual */ }
  }

  if (window.matchMedia) {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (actual && actual.tema === 'sistema') aplicar(actual);
    });
  }

  window.MFTema = { aplicar, calcular, colores, avisos, contraste, distancia, mezclar, resolverTema, FUENTES, TEMAS_LISTOS };

  // Lo último que se usó en esta computadora, hasta que la app traiga lo guardado
  try {
    const guardada = JSON.parse(localStorage.getItem('mf-apariencia') || 'null');
    if (guardada && typeof guardada === 'object') aplicar(guardada);
  } catch (e) { /* nada guardado todavía */ }
}());
