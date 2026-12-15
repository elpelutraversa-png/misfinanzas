/* Mis finanzas — interfaz (JavaScript sin dependencias). */
'use strict';
(function () {
  // ================================================================ sesión
  const parametros = new URLSearchParams(location.search);
  const PUENTE = window.MF_PUENTE || null;      // app web (celular): el motor corre en el navegador
  const ES_WEB = !!PUENTE;
  if (ES_WEB) document.documentElement.classList.add('web');
  let TOKEN = ES_WEB ? 'web' : parametros.get('t');
  if (ES_WEB) {
    if (!location.hash) history.replaceState(null, '', location.pathname + '#/resumen');
  } else if (TOKEN) {
    try { sessionStorage.setItem('mf-token', TOKEN); } catch (e) { /* sin almacenamiento */ }
    history.replaceState(null, '', '/' + (location.hash || '#/resumen'));
  } else {
    try { TOKEN = sessionStorage.getItem('mf-token'); } catch (e) { TOKEN = null; }
  }

  // Tipografías (se cargan sin bloquear; sin internet se usa Segoe UI).
  const fuentes = document.createElement('link');
  fuentes.rel = 'stylesheet';
  fuentes.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap';
  document.head.appendChild(fuentes);

  // ============================================================ utilidades
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(texto) {
    return String(texto === null || texto === undefined ? '' : texto).replace(/[&<>"']/g, (c) => ESC[c]);
  }
  function formato(maximo, minimo) {
    const opciones = { maximumFractionDigits: maximo, minimumFractionDigits: minimo || 0 };
    try { return new Intl.NumberFormat('es-UY', Object.assign({ useGrouping: 'always' }, opciones)); }
    catch (e) { return new Intl.NumberFormat('es-UY', opciones); }
  }
  const NF0 = formato(0);
  const NF1 = formato(1, 1);
  const NF2 = formato(2, 2);
  const NFL = formato(6);
  const pad = (n) => String(n).padStart(2, '0');

  function simbolo(moneda) { return moneda === 'USD' ? 'US$' : moneda === 'UI' ? 'UI' : '$U'; }

  function dinero(valor, moneda, opciones) {
    opciones = opciones || {};
    if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
    const abs = Math.abs(valor);
    let signo = valor < -0.004 ? '−' : '';
    if (opciones.signo && valor > 0.004) signo = '+';
    let texto;
    if (opciones.redondo) texto = NF0.format(Math.round(abs));
    else if (Math.abs(abs * 100 - Math.round(abs) * 100) < 0.5) texto = NF0.format(Math.round(abs));
    else texto = NF2.format(abs);
    return `${signo}${simbolo(moneda || 'UYU')} ${texto}`;
  }
  function numeroTexto(valor, decimales) {
    if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
    return (decimales === 0 ? NF0 : decimales === 1 ? NF1 : decimales === 2 ? NF2 : NFL).format(valor);
  }
  function porcentaje(valor, conSigno, decimales) {
    if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
    const d = decimales === undefined ? 2 : decimales;
    const abs = Math.abs(valor);
    let signo = valor < 0 ? '−' : '';
    if (conSigno && valor > 0) signo = '+';
    return `${signo}${(d === 1 ? NF1 : d === 0 ? NF0 : NF2).format(abs)}%`;
  }
  function editable(numero) {
    if (numero === null || numero === undefined || numero === '') return '';
    return String(Math.round(Number(numero) * 1e6) / 1e6).replace('.', ',');
  }
  // Montos de dinero para editar: 55.000 · 1.240,50 (parseMonto los vuelve a leer igual).
  function editableMonto(numero) {
    if (numero === null || numero === undefined || numero === '' || Number.isNaN(Number(numero))) return '';
    const n = Number(numero);
    return Math.abs(n - Math.round(n)) < 0.005 ? NF0.format(Math.round(n)) : NF2.format(n);
  }
  // Interpreta montos escritos a la uruguaya: 1.240,50 · 1240,5 · 1240.50
  function parseMonto(texto) {
    let s = String(texto || '').trim().replace(/[^\d,.-]/g, '');
    if (!s) return NaN;
    const coma = s.includes(','), punto = s.includes('.');
    if (coma && punto) {
      s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (coma) {
      const partes = s.split(',');
      s = partes.length > 2 ? partes.join('') : s.replace(',', '.');
    } else if (punto) {
      const partes = s.split('.');
      if (partes.length > 2) s = partes.join('');
      else if (partes[1].length === 3 && partes[0] !== '0' && partes[0] !== '') s = partes.join('');
    }
    return Number(s);
  }
  // Para cantidades (cuotas, cripto): el punto siempre es decimal salvo que haya coma.
  function parseCantidad(texto) {
    let s = String(texto || '').trim().replace(/[^\d,.-]/g, '');
    if (!s) return NaN;
    if (s.includes(',') && s.includes('.')) {
      s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (s.includes(',')) s = s.replace(',', '.');
    return Number(s);
  }

  // ---------------------------------------------------------------- fechas
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
  const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function aFecha(iso) { const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(a, m - 1, d); }
  function aIso(f) { return `${f.getFullYear()}-${pad(f.getMonth() + 1)}-${pad(f.getDate())}`; }
  function hoyIso() { return aIso(new Date()); }
  function mesActual() { return hoyIso().slice(0, 7); }
  function sumarMes(mes, n) {
    const [a, m] = mes.split('-').map(Number);
    const total = a * 12 + (m - 1) + n;
    return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
  }
  function nombreMes(mes, conAnio) {
    const [a, m] = mes.split('-').map(Number);
    return mayus(MESES[m - 1]) + (conAnio === false ? '' : ` ${a}`);
  }
  function fechaCorta(iso, forzarAnio) {
    if (!iso) return '—';
    const f = aFecha(iso);
    const anio = f.getFullYear() !== new Date().getFullYear() || forzarAnio ? ` ${f.getFullYear()}` : '';
    return `${f.getDate()} ${MESES_C[f.getMonth()]}${anio}`;
  }
  function fechaLarga(iso) {
    const f = aFecha(iso);
    return `${mayus(DIAS[f.getDay()])} ${f.getDate()} de ${MESES[f.getMonth()]}`;
  }
  function fechaConDia(iso) {
    const f = aFecha(iso);
    return `${DIAS[f.getDay()].slice(0, 3)} ${fechaCorta(iso)}`;
  }
  function fechaNumerica(iso) { const f = aFecha(iso); return `${pad(f.getDate())}/${pad(f.getMonth() + 1)}/${f.getFullYear()}`; }
  function textoDias(dias) {
    if (dias === 0) return 'hoy';
    if (dias === 1) return 'mañana';
    if (dias === -1) return 'ayer';
    if (dias < 0) return `hace ${-dias} días`;
    return `en ${dias} días`;
  }
  function momentoRelativo(texto) {
    if (!texto) return 'nunca';
    const fecha = texto.slice(0, 10);
    const hora = texto.slice(11, 16);
    const hoy = hoyIso();
    const ayer = aIso(new Date(Date.now() - 864e5));
    if (fecha === hoy) return `hoy ${hora}`;
    if (fecha === ayer) return `ayer ${hora}`;
    return `${fechaCorta(fecha)} ${hora}`;
  }
  function diasEntre(desde, hasta) { return Math.round((aFecha(hasta) - aFecha(desde)) / 864e5); }

  // ----------------------------------------------------------------- íconos
  const P = {
    mas: '<path d="M12 5v14M5 12h14"/>',
    izq: '<path d="m15 18-6-6 6-6"/>',
    der: '<path d="m9 18 6-6-6-6"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    tarjeta: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    lapiz: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    descargar: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    refrescar: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
    archivar: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
    basura: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    calendario: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
    carpeta: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    tendencia: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    lista: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    campana: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    reabrir: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    efectivo: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    transferencia: '<path d="M7 10h13l-4-4M17 14H4l4 4"/>',
    torta: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.4 6.4"/>',
    escudo: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    sobre: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    repetir: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.01"/>',
    ajustar: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    agarre: '<circle cx="9" cy="6" r=".9"/><circle cx="15" cy="6" r=".9"/><circle cx="9" cy="12" r=".9"/><circle cx="15" cy="12" r=".9"/><circle cx="9" cy="18" r=".9"/><circle cx="15" cy="18" r=".9"/>',
    ojo: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    'ojo-no': '<path d="m3 3 18 18"/><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6.5 6.9C4 8.6 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.6-1.3"/><path d="M10 10a2.8 2.8 0 0 0 4 4"/>',
    alerta: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.01"/>',
    'flecha-arriba': '<path d="m6 15 6-6 6 6"/>',
    'flecha-abajo': '<path d="m6 9 6 6 6-6"/>',
  };
  function svg(nombre, tam, grosor) {
    return `<svg aria-hidden="true" width="${tam || 19}" height="${tam || 19}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${grosor || 1.8}" stroke-linecap="round" stroke-linejoin="round">${P[nombre]}</svg>`;
  }
  // ---------------------------------------------- ⓘ: qué muestra cada recuadro
  function ayuda(clave) {
    return `<button type="button" class="boton-ayuda" data-ayuda="${clave}" aria-label="Qué muestra este recuadro" aria-expanded="false">${svg('info', 17, 2)}</button>`;
  }
  function textosAyuda() {
    const per = textoPeriodo();
    const vm = E.vista === 'mes';
    const porAnio = E.datos && E.datos.resumen && E.datos.resumen.agrupar === 'anio';
    return {
      'k-gastado': ['Gastado', `La suma de todos tus gastos ${per}. Los pases entre tus cuentas no cuentan como gasto. Lo que gastaste en dólares se pasa a pesos con la cotización del día.${vm ? ' Si tenés un presupuesto, abajo ves cuánto te queda.' : ' El promedio por mes usa solo los meses en los que cargaste algo.'}`],
      'k-ingresos': ['Ingresos', `Todo lo que cobraste ${per}: sueldo, ventas, devoluciones. Incluye los ingresos fijos que la app carga sola el día de cobro.${vm ? ' Si todavía te falta cobrar uno fijo, te dice cuándo llega.' : ''}`],
      'k-total': ['Total de todo', 'Todo lo que tenés según la app, sin importar el mes o año que elegiste: todo lo que entró menos todo lo que gastaste desde tu primer movimiento hasta hoy, más lo que valen hoy tus inversiones. Los dólares se pasan a pesos con el dólar de hoy. No sabe con cuánta plata empezaste antes de usar la app, así que no es exactamente el saldo de tus cuentas.'],
      'k-neto': ['Neto', `Lo que cobraste menos lo que gastaste ${per}. En verde si te sobró plata y en rojo si gastaste de más. No es el saldo de tu cuenta: es solo lo que entró y salió en ese tiempo.`],
      'k-inversiones': ['Inversiones', 'Cuánto valen hoy todas tus inversiones juntas, en dólares, con la última cotización que bajó la app. Abajo ves cuánto subieron o bajaron.'],
      'k-vencimiento': ['Próximo vencimiento', 'La fecha importante más cercana: que vence un plazo fijo u otra inversión, que cierra o hay que pagar una tarjeta de crédito, o que cobrás un ingreso fijo.'],
      'c-grafica': ['Ingresos y gastos', `Cada barra es un ${porAnio ? 'año' : 'mes'}. La parte azul (o del color que elegiste) es lo que gastaste; arriba va la diferencia: verde si te sobró, roja si gastaste de más. El número de arriba es esa diferencia. Pasá el mouse por una barra para ver cuánto cobraste y cuánto gastaste. Muestra los últimos 6 meses (o el período que elegiste), en la moneda elegida arriba.`],
      'c-categorias': ['En qué gastaste', `Tus gastos ${per} agrupados por categoría, de mayor a menor, con la parte del total que se llevó cada una.`],
      'c-vencimientos': ['Próximos vencimientos', 'Las próximas fechas a tener en cuenta: vencimientos de inversiones, cierres y pagos de tarjetas de crédito y cobros de ingresos fijos. El calendario completo está en Vencimientos.'],
      'c-ultimos': ['Últimos movimientos', `Los movimientos más recientes ${per}. El recuadro del monto dice qué es: verde un ingreso, rojo un gasto y gris un pase entre tus cuentas. Tocá uno para verlo completo.`],
      'c-inversiones': ['Mis inversiones', 'Tus inversiones activas con lo que valen hoy. La barra y el número gris (por ejemplo 34%) dicen qué parte del total de tus inversiones es cada una; el número en verde o rojo es cuánto rindió desde que la cargaste.'],
      'mov-tira': ['Totales de la lista', `Cuántos movimientos hay ${per}, cuánto suman los gastos y los ingresos, el balance (ingresos menos gastos) y cuántos llegaron del mail del banco y esperan que los revises. Si usás filtros o la búsqueda, los totales son de lo que queda a la vista.`],
      'mov-lista': ['Movimientos', `Todos tus movimientos ${per}, agrupados por día${vm ? '' : ' y por mes'}, con el balance de cada día al lado de la fecha. Tocá uno para ver el detalle a la derecha.`],
      'avisos-android': ['Avisos de bancos y tarjetas', 'La app lee solo las notificaciones de las apps marcadas (bancos, tarjetas, financieras y billeteras) y anota sola cada compra, pago o transferencia, aunque la app esté cerrada. Con "Agregar o quitar apps" elegís de cuáles leer. Si la misma compra la avisan Google Wallet y el banco, se anota una sola vez. Lo que no entiende queda Por revisar. Las promociones y los códigos se ignoran. Si el mismo movimiento llega también por el mail del banco, no se duplica. Si Android dice "ajuste restringido", entrá a la info de la app, tocá los tres puntos de arriba y "Permitir ajustes restringidos", y después volvé a dar el permiso.'],
      'mov-detalle': ['Detalle del movimiento', 'Todo sobre el movimiento elegido: cómo llegó (a mano, del mail del banco o como ingreso fijo), su categoría, medio de pago y fecha. Desde acá lo podés corregir, confirmar o borrar.'],
      'inv-total': ['Valor total', 'Lo que valen hoy todas tus inversiones activas juntas, con la última cotización de cada una.'],
      'inv-ganancia': ['Ganancia total', 'Cuánto ganaste o perdiste desde que hiciste cada inversión hasta hoy, en dinero y en porcentaje sobre lo que pusiste. Al lado, cuánto le ganás (o te gana) la inflación: se compara lo que valen hoy con lo que pusiste en pesos actualizado por la Unidad Indexada del BCU.'],
      'inv-mes': ['Este mes', 'Cuánto cambió el valor de tus inversiones en lo que va del mes.'],
      'inv-venc': ['Próximo vencimiento', 'La próxima inversión que vence (por ejemplo, un plazo fijo), cuándo y cuánto vas a cobrar.'],
      'inv-evo': ['Evolución de tus inversiones', 'Cuánto valían todas tus inversiones juntas cada día, calculado con las cotizaciones de ese día (dólar, UI, acciones y cripto). La línea punteada es lo que pusiste de tu bolsillo; la distancia entre las dos es lo que ganaste. Con "Real" se saca el efecto de la inflación (todo pasado a pesos de hoy con la UI): la línea punteada recta es lo que pagaste, la verde lo que vale de verdad y la naranja lo que tendrías si no lo invertías (plata guardada que la inflación va comiendo). Con "Nominal" ves los montos de cada día y la naranja es lo que pusiste más la inflación. Pasá el mouse por la gráfica para ver cada día.'],
      'cot-lista': ['Cotizaciones', 'El valor de hoy del dólar, la Unidad Indexada y las acciones, ETF y cripto de tus inversiones. La flechita compara con el día anterior guardado. Tocá una para ver su gráfica.'],
      'cot-grafico': ['Gráfica de la cotización', 'Cómo cambió el valor en el período elegido arriba. Arriba de la gráfica ves cuánto subió o bajó. Pasá el mouse (o usá las flechas del teclado) para ver el valor de cada día. La historia se baja de internet la primera vez y queda guardada en tu computadora.'],
      'inv-dist': ['Distribución', 'Cómo está repartida la plata que tenés invertida, por tipo de inversión: la barra y el porcentaje dicen qué parte del total está en cada tipo.'],
      'inv-tabla': ['Tus inversiones', 'Cada inversión con lo que pusiste, lo que vale hoy, cuánto rindió y cuándo vence.'],
      'inv-avisos': ['Vencimientos y avisos', 'Las inversiones que vencen pronto. Podés elegir de cuáles querés que te avise la app en el Resumen.'],
      vencimientos: ['Vencimientos', 'Todas las fechas por venir, en orden: inversiones que vencen, cierres y pagos de tarjetas de crédito y cobros de ingresos fijos.'],
      medio: ['Este medio de pago', `Lo que entró (ingresos), lo que salió (egresos) y lo que pasaste a otras cuentas tuyas o recibiste de ellas, ${per}. El total suma todo eso. No es el saldo de la cuenta, porque la app no sabe con cuánto empezaste. De las tarjetas solo se guardan los últimos 4 números.`],
      'medio-credito': ['Tarjeta de crédito', `Lo que gastaste con la tarjeta ${per} y, abajo, cuándo cierra, cuándo vence el pago y cuánto llevás gastado en el ciclo actual.`],
      'sin-medio': ['Sin medio de pago', `Los movimientos ${per} que no tienen cuenta ni tarjeta asignada. Editalos y elegí de dónde salió la plata para que cuenten en ese medio.`],
      'pres-total': ['Presupuesto mensual', 'El máximo que querés gastar por mes, en pesos. La barra muestra cuánto llevás gastado este mes y se pone roja si te pasás.'],
      'pres-fijos': ['Ingresos fijos', 'Los ingresos que cobrás todos los meses (como el sueldo). La app los carga sola el día de cobro, teniendo en cuenta los feriados de Uruguay.'],
      'pres-ing': ['Categorías de ingreso', 'Las categorías para clasificar lo que entra. Podés agregar las tuyas.'],
      'pres-cats': ['Por categoría', 'Un límite opcional para cada categoría de gasto, con lo que llevás gastado este mes en cada una. El monto se guarda solo al salir del campo.'],
    };
  }

  const FLECHA_SUBE = '<svg aria-hidden="true" width="9" height="9" viewBox="0 0 12 12" fill="currentColor"><path d="M6 1.5 11 10H1z"/></svg>';
  const FLECHA_BAJA = '<svg aria-hidden="true" width="9" height="9" viewBox="0 0 12 12" fill="currentColor"><path d="M6 10.5 1 2h10z"/></svg>';
  function delta(valor, texto) {
    if (valor === null || valor === undefined || Number.isNaN(valor)) return '<span class="delta neutro">—</span>';
    const clase = valor > 0.0001 ? 'sube' : valor < -0.0001 ? 'baja' : 'neutro';
    const flecha = clase === 'sube' ? FLECHA_SUBE : clase === 'baja' ? FLECHA_BAJA : '';
    return `<span class="delta ${clase}">${flecha}${texto}</span>`;
  }

  const ORIGENES = {
    manual: { texto: 'Carga manual', icono: 'lapiz' },
    correo: { texto: 'Mail del banco', icono: 'sobre' },
    fijo: { texto: 'Ingreso fijo', icono: 'repetir' },
    whatsapp: { texto: 'Mensaje de WhatsApp', icono: 'chat' },
    audio: { texto: 'Audio de WhatsApp', icono: 'mic' },
    tarjeta: { texto: 'Desde la tarjeta', icono: 'tarjeta' },
    aviso: { texto: 'Aviso del banco', icono: 'campana' },
  };
  const TIPOS_MOV = { gasto: 'Gasto', ingreso: 'Ingreso', transferencia: 'Entre mis cuentas' };
  const TIPOS_MEDIO = { credito: 'Crédito', debito: 'Débito', efectivo: 'Efectivo', transferencia: 'Cuenta' };
  const ICONO_MEDIO = { credito: 'tarjeta', debito: 'tarjeta', efectivo: 'efectivo', transferencia: 'transferencia' };

  // ==================================================================== API
  async function api(metodo, ruta, cuerpo) {
    if (ES_WEB) {
      const r = await PUENTE.api(metodo, ruta, cuerpo);
      if (r.estado >= 400) throw new Error((r.datos && r.datos.error) || 'Ocurrió un error.');
      if (r.b64 !== undefined) {
        const bytes = Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0));
        return new Blob([bytes], { type: r.tipo || 'application/octet-stream' });
      }
      return r.datos;
    }
    const opciones = { method: metodo, headers: { 'X-Token': TOKEN || '' } };
    if (cuerpo !== undefined) {
      opciones.headers['Content-Type'] = 'application/json';
      opciones.body = JSON.stringify(cuerpo);
    }
    let respuesta;
    try {
      respuesta = await fetch('/api' + ruta, opciones);
    } catch (e) {
      throw new Error('No se pudo conectar con la app. Cerrala y abrila de nuevo desde el ícono.');
    }
    if (respuesta.status === 401) {
      mostrarSinSesion();
      throw new Error('Sesión no válida.');
    }
    const tipo = respuesta.headers.get('Content-Type') || '';
    const datos = tipo.includes('json') ? await respuesta.json() : await respuesta.blob();
    if (!respuesta.ok) throw new Error((datos && datos.error) || 'Ocurrió un error.');
    return datos;
  }

  // ================================================================= estado
  const E = {
    mes: mesActual(),
    moneda: 'UYU',
    monedaInv: 'USD',
    periodo: '1A',
    rangoInv: '6M',
    rangoCot: '1M',
    rangoDetalle: '6M',
    cotSel: null,
    movSel: null,
    filtros: { origen: 'todos', categoria: '', medio: '', q: '' },
    vista: 'mes',
    anio: new Date().getFullYear(),
    anios: null,
    verCerradas: false,
    avisoCerrado: false,
    filtroVenc: 'todos',
    base: null,
    datos: {},
  };

  function avisarIngresosFijos(est) {
    const lista = (est && est.ultimos_fijos_cargados) || [];
    if (!lista.length) return;
    const clave = JSON.stringify(lista);
    let visto = null;
    try { visto = sessionStorage.getItem('mf-fijos'); } catch (e) { /* sin almacenamiento */ }
    if (clave === visto) return;
    try { sessionStorage.setItem('mf-fijos', clave); } catch (e) { /* sin almacenamiento */ }
    const f = lista[lista.length - 1];
    toast(lista.length === 1 ? `Se cargó solo tu ingreso fijo: ${f.descripcion} ${dinero(f.monto, f.moneda, { redondo: true })}` : `Se cargaron solos ${lista.length} ingresos fijos`);
  }
  // ---------------------------------------------------------------- apariencia
  function clonar(x) { return JSON.parse(JSON.stringify(x)); }
  // null: la disposición original del Resumen, que se arma según el tamaño de la pantalla
  function resumenInicial() { return { cuadros: null }; }
  function configInicial() {
    return {
      tema: 'claro', tema_listo: 'sobrio', acento: null, grafica: { gasto: null, sobro: null, demas: null },
      letra: 100, densidad: 'normal', bordes: 'redondeados', sombra: false, fuente: 'predeterminada', resumen: resumenInicial(),
    };
  }
  function perfilActivo() {
    const doc = E.apariencia;
    if (!doc || !doc.perfiles || !doc.perfiles.length) return null;
    return doc.perfiles.find((x) => x.nombre === doc.activa) || doc.perfiles[0];
  }
  function configActiva() { const perfil = perfilActivo(); return perfil ? perfil.config : configInicial(); }
  function aplicarApariencia() { if (window.MFTema && E.apariencia) window.MFTema.aplicar(configActiva()); }
  let temporizadorApariencia = null;
  function guardarApariencia(inmediato) {
    clearTimeout(temporizadorApariencia);
    const marca = document.querySelector('[data-estado-apariencia]');
    if (marca) marca.textContent = 'Guardando…';
    const enviar = async () => {
      try {
        await api('PUT', '/apariencia', E.apariencia);
        const m = document.querySelector('[data-estado-apariencia]');
        if (m) m.textContent = 'Cambios guardados';
      } catch (e) { toast(e.message, true); }
    };
    if (inmediato) return enviar();
    temporizadorApariencia = setTimeout(enviar, 350);
    return null;
  }
  // Cambia la configuración en uso, la aplica al instante y la guarda
  function cambiarApariencia(cambio, repintar) {
    cambio(configActiva());
    aplicarApariencia();
    guardarApariencia();
    if (repintar !== false) pintarApariencia();
  }

  async function cargarBase() {
    E.base = await api('GET', '/estado');
    sincronizarAppsAvisos(E.base);
    if (!E.apariencia) {
      E.apariencia = E.base.apariencia || { version: 1, activa: 'Mi configuración', perfiles: [{ nombre: 'Mi configuración', config: configInicial() }] };
      aplicarApariencia();
    }
    setTimeout(() => avisarIngresosFijos(E.base), 600);
    E.marcaCot = E.base.cotizaciones ? E.base.cotizaciones.ultima_actualizacion : null;
    E.cambios = E.base.cambios || 0;
    pintarChipCorreo();
    if (E.base.ajustes && E.base.ajustes.moneda_vista && !E._monedaInicial) {
      E.moneda = E.base.ajustes.moneda_vista === 'USD' ? 'USD' : 'UYU';
      E._monedaInicial = true;
    }
    return E.base;
  }
  function tasaUsd() {
    const c = E.base && E.base.cotizaciones && E.base.cotizaciones.tasa_usd;
    return c ? c.valor : null;
  }
  function convertir(valor, de, a, tasa) {
    if (valor === null || valor === undefined) return null;
    if (de === a) return valor;
    if (!tasa) return null;
    if (de === 'UYU' && a === 'USD') return valor / tasa;
    if (de === 'USD' && a === 'UYU') return valor * tasa;
    return null;
  }
  function pintarChipCorreo() {
    const chip = document.getElementById('chip-correo');
    if (!chip || !E.base || !E.base.correo) return;
    const c = E.base.correo;
    const listo = c.configurado && c.activo;
    chip.className = `chip chico ${listo ? 'verde' : c.configurado ? 'gris' : 'azul'}`;
    chip.textContent = listo ? 'Listo' : c.configurado ? 'En pausa' : 'Configurar';
    const chipWa = document.getElementById('chip-whatsapp');
    const w = E.base.whatsapp;
    if (chipWa && w) {
      const ok = w.configurado && w.activo;
      chipWa.className = `chip chico ${ok ? 'verde' : w.configurado ? 'gris' : 'azul'}`;
      chipWa.textContent = ok ? 'Listo' : w.configurado ? 'En pausa' : 'Configurar';
      const chipAu = document.getElementById('chip-audio');
      if (chipAu) {
        const listo = ok && w.audios;
        chipAu.className = `chip chico ${listo ? 'verde' : 'azul'}`;
        chipAu.textContent = listo ? 'Listo' : 'Activar';
      }
    }
    const chipAv = document.getElementById('chip-avisos');
    if (chipAv && E.base.avisos) {
      const ultimo = E.base.avisos.ultimo ? Date.parse(String(E.base.avisos.ultimo).replace(' ', 'T')) : 0;
      const dias = ultimo ? (Date.now() - ultimo) / 86400000 : null;
      const estado = dias === null ? ['azul', 'Celular'] : dias <= 14 ? ['verde', 'Listo'] : ['ambar', 'Sin avisos'];
      chipAv.className = `chip chico ${estado[0]}`;
      chipAv.textContent = estado[1];
      chipAv.parentElement.title = dias === null
        ? 'Se activa en la app de Android: Ajustes → Avisos de bancos y tarjetas'
        : `Último movimiento por aviso: ${fechaCorta(String(E.base.avisos.ultimo).slice(0, 10))}`;
    }
  }
  function categoriaPorId(id) { return (E.base.categorias || []).find((c) => c.id === id); }
  function medioPorId(id) { return (E.base.medios || []).find((m) => m.id === id); }
  function nombreMedio(m) { return m && m.nombre ? `${m.nombre}${m.ultimos4 ? ' ••' + m.ultimos4 : ''}` : ''; }
  function medioDeMov(m) {
    const origen = nombreMedio({ nombre: m.medio_nombre, ultimos4: m.medio_ultimos4 });
    if (m.tipo === 'transferencia' && m.medio_destino_nombre) {
      return `${origen || 'Sin especificar'} → ${nombreMedio({ nombre: m.medio_destino_nombre, ultimos4: m.medio_destino_ultimos4 })}`;
    }
    return origen;
  }

  // ================================================================ render
  const principal = document.getElementById('principal');
  let renderId = 0;
  const PAGINAS = {
    resumen: paginaResumen,
    movimientos: paginaMovimientos,
    inversiones: paginaInversiones,
    vencimientos: paginaVencimientos,
    medios: paginaTarjetas,
    cotizaciones: paginaCotizaciones,
    presupuesto: paginaPresupuesto,
    ajustes: paginaAjustes,
  };
  function rutaActual() {
    const m = location.hash.match(/^#\/([a-z]+)/);
    if (m && m[1] === 'tarjetas') return 'medios';
    return m && PAGINAS[m[1]] ? m[1] : 'resumen';
  }
  async function render() {
    if (!TOKEN) { mostrarSinSesion(); return; }
    const ruta = rutaActual();
    document.querySelectorAll('.menu-item').forEach((a) => {
      const activo = a.dataset.ruta === ruta;
      a.classList.toggle('activo', activo);
      if (activo) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const mas = document.querySelector('.menu-mas');
    if (mas) mas.classList.toggle('activo', ['cotizaciones', 'medios', 'presupuesto', 'ajustes'].includes(ruta));
    const id = ++renderId;
    if (E.tablero && ruta !== 'resumen') { E.tablero.destruir(); E.tablero = null; }
    if (E.tableroPest) { E.tableroPest.destruir(); E.tableroPest = null; }
    if (E.editandoPest && E.editandoPest.ruta !== ruta) E.editandoPest = null;
    try {
      if (!E.base) await cargarBase();
      await PAGINAS[ruta](id);
      if (id === renderId) aplicarPersonalPest(ruta);
    } catch (error) {
      if (id !== renderId) return;
      principal.className = 'principal p-simple';
      principal.innerHTML = `<header class="encabezado"><div class="encabezado-texto"><h1>Algo salió mal</h1></div></header>
        <div class="tarjeta">${vacio('x', 'No se pudo cargar esta pantalla', esc(error.message), '<button type="button" class="boton" data-accion="recargar">Reintentar</button>')}</div>`;
    }
  }
  async function refrescar() {
    await cargarBase();
    await render();
  }
  function vigente(id) { return id === renderId; }

  function mostrarSinSesion() {
    principal.className = 'principal p-simple';
    principal.innerHTML = `<div class="sin-sesion"><div class="vacio-icono">${svg('escudo', 26)}</div>
      <h1 style="margin:0;font-family:var(--fuente-titulos)">Abrí la app desde el ícono</h1>
      <p class="texto-sec" style="margin:0">Por seguridad, Mis finanzas solo funciona cuando la abrís con el ícono del escritorio.</p></div>`;
  }

  function vacio(icono, titulo, texto, extra) {
    return `<div class="vacio"><div class="vacio-icono">${svg(icono, 24)}</div><div class="vacio-titulo">${esc(titulo)}</div>${texto ? `<p>${texto}</p>` : ''}${extra || ''}</div>`;
  }

  function pasoMes() {
    const esActual = E.mes === mesActual();
    return `<div class="paso-mes">
      <button type="button" data-accion="mes" data-valor="-1" aria-label="Mes anterior">${svg('izq', 18, 2)}</button>
      <span>${nombreMes(E.mes)}</span>
      <button type="button" data-accion="mes" data-valor="1" aria-label="Mes siguiente">${svg('der', 18, 2)}</button>
    </div>${esActual ? '' : '<button type="button" class="boton texto chico" data-accion="mes-hoy">Ir a este mes</button>'}`;
  }
  // -------------------------------------------- período: un mes, un año, varios años o siempre
  function anioActual() { return Number(hoyIso().slice(0, 4)); }
  function anioDeDatos(cual) {
    const r = E.base && E.base.rango_movimientos;
    return r && r[cual] ? Number(r[cual].slice(0, 4)) : anioActual();
  }
  function rangoAnios() {
    const r = E.anios || { desde: Math.min(anioDeDatos('desde'), anioActual()), hasta: anioActual() };
    return { desde: Math.min(r.desde, r.hasta), hasta: Math.max(r.desde, r.hasta) };
  }
  function qPeriodo() {
    if (E.vista === 'anio') return `vista=anio&anio=${E.anio}`;
    if (E.vista === 'anios') { const r = rangoAnios(); return `vista=anios&desde=${r.desde}&hasta=${r.hasta}`; }
    if (E.vista === 'todo') return 'vista=todo';
    return `vista=mes&mes=${E.mes}`;
  }
  // "en noviembre", "en 2026", "entre 2024 y 2026", "desde que empezaste a usar la app"
  function textoPeriodo() {
    if (E.vista === 'anio') return `en ${E.anio}`;
    if (E.vista === 'anios') { const r = rangoAnios(); return r.desde === r.hasta ? `en ${r.desde}` : `entre ${r.desde} y ${r.hasta}`; }
    if (E.vista === 'todo') return 'desde que empezaste a usar la app';
    const [a, m] = E.mes.split('-').map(Number);
    return `en ${MESES[m - 1]}${a !== anioActual() ? ' de ' + a : ''}`;
  }
  // "Noviembre 2026", "Año 2026", "De 2024 a 2026", "Desde siempre"
  function tituloPeriodo() {
    if (E.vista === 'anio') return `Año ${E.anio}`;
    if (E.vista === 'anios') { const r = rangoAnios(); return r.desde === r.hasta ? `Año ${r.desde}` : `De ${r.desde} a ${r.hasta}`; }
    if (E.vista === 'todo') return 'Desde siempre';
    return nombreMes(E.mes);
  }
  function periodoIncluyeHoy() {
    if (E.vista === 'anio') return E.anio === anioActual();
    if (E.vista === 'anios') { const r = rangoAnios(); return r.desde <= anioActual() && anioActual() <= r.hasta; }
    if (E.vista === 'todo') return true;
    return E.mes === mesActual();
  }
  function fechaEnPeriodo(fecha) {
    const anio = Number(fecha.slice(0, 4));
    if (E.vista === 'anio') return anio === E.anio;
    if (E.vista === 'anios') { const r = rangoAnios(); return anio >= r.desde && anio <= r.hasta; }
    if (E.vista === 'todo') return true;
    return fecha.slice(0, 7) === E.mes;
  }
  function pasoAnio() {
    return `<div class="paso-mes paso-anio">
      <button type="button" data-accion="anio" data-valor="-1" aria-label="Año anterior">${svg('izq', 18, 2)}</button>
      <span>${E.anio}</span>
      <button type="button" data-accion="anio" data-valor="1" aria-label="Año siguiente">${svg('der', 18, 2)}</button>
    </div>${E.anio === anioActual() ? '' : '<button type="button" class="boton texto chico" data-accion="anio-hoy">Ir a este año</button>'}`;
  }
  function selectorAnios() {
    const r = rangoAnios();
    const min = Math.min(anioDeDatos('desde'), r.desde, anioActual());
    const max = Math.max(anioDeDatos('hasta'), r.hasta, anioActual());
    if (min === max) return `<span class="texto-apagado rango-anios">Por ahora tenés datos solo de ${min}</span>`;
    const opciones = (sel) => {
      let html = '';
      for (let a = min; a <= max; a += 1) html += `<option value="${a}"${a === sel ? ' selected' : ''}>${a}</option>`;
      return html;
    };
    return `<div class="rango-anios">
      <label>Desde <select data-cambio="anio-desde">${opciones(r.desde)}</select></label>
      <label>hasta <select data-cambio="anio-hasta">${opciones(r.hasta)}</select></label></div>`;
  }
  function selectorPeriodo() {
    const b = (v, t) => `<button type="button" data-accion="vista" data-valor="${v}" aria-pressed="${E.vista === v}">${t}</button>`;
    const extra = E.vista === 'mes' ? pasoMes() : E.vista === 'anio' ? pasoAnio() : E.vista === 'anios' ? selectorAnios() : '';
    return `<div class="segmentado" role="group" aria-label="Ver por">${b('mes', 'Mes')}${b('anio', 'Año')}${b('anios', 'Varios años')}${b('todo', 'Siempre')}</div>${extra}`;
  }
  // Montos cortos para gráficas con muchas columnas: "+20,7 mil", "−9.200", "+1,2 M"
  function dineroCorto(valor) {
    const abs = Math.abs(valor);
    const signo = valor < -0.004 ? '−' : valor > 0.004 ? '+' : '';
    if (abs >= 1e6) return `${signo}${NF1.format(abs / 1e6)} M`;
    if (abs >= 1e5) return `${signo}${NF0.format(Math.round(abs / 1e3))} mil`;
    if (abs >= 1e4) return `${signo}${NF1.format(abs / 1e3)} mil`;
    return `${signo}${NF0.format(Math.round(abs))}`;
  }

  function selectorMoneda(actual, accion, tasa) {
    const sinTasa = !tasa;
    const ayuda = sinTasa ? ' title="Todavía no hay cotización del dólar"' : '';
    return `<div class="segmentado" role="group" aria-label="Moneda">
      <button type="button" data-accion="${accion}" data-valor="UYU" aria-pressed="${actual === 'UYU'}"${sinTasa && actual !== 'UYU' ? ' disabled' : ''}${ayuda}>$U</button>
      <button type="button" data-accion="${accion}" data-valor="USD" aria-pressed="${actual === 'USD'}"${sinTasa && actual !== 'USD' ? ' disabled' : ''}${ayuda}>US$</button>
    </div>`;
  }
  function chipDias(dias, umbral, tipo) {
    const cerca = dias <= (umbral === undefined ? 7 : umbral);
    const clase = dias < 0 ? 'rojo' : cerca ? (tipo === 'cobro' ? 'verde' : 'ambar') : 'gris';
    const texto = dias < 0 ? 'Vencido' : textoDias(dias);
    return `<span class="chip ${clase}">${esc(texto)}</span>`;
  }
  function fechaBloque(iso) {
    const f = aFecha(iso);
    const anio = f.getFullYear() !== new Date().getFullYear() ? ` ${String(f.getFullYear()).slice(2)}` : '';
    return `<div class="fecha-bloque" aria-hidden="true"><span class="dia">${f.getDate()}</span><span class="mes">${MESES_C[f.getMonth()]}${anio}</span></div>`;
  }
  function tituloVencimiento(v) {
    if (v.tipo === 'inversion' || v.tipo === 'manual') return v.titulo;
    if (v.tipo === 'cobro') return `Cobro: ${v.titulo}`;
    const t = `${v.titulo}${v.ultimos4 ? ' ••' + v.ultimos4 : ''}`;
    return v.tipo === 'cierre' ? `Cierre ${t}` : `Pago ${t}`;
  }
  function detalleVencimiento(v) {
    if (v.tipo === 'inversion') return v.dias < 0 ? `Venció · ${dinero(v.monto, v.moneda)}` : `Cobrás ${dinero(v.monto, v.moneda)}`;
    if (v.tipo === 'cobro') return `Ingreso fijo · ${dinero(v.monto, v.moneda)}`;
    if (v.tipo === 'manual') {
      const partes = [v.subtipo === 'cobro' ? (v.dias < 0 ? 'Sin cobrar' : 'A cobrar') : (v.dias < 0 ? 'Sin pagar' : 'A pagar')];
      if (v.monto) partes.push(dinero(v.monto, v.moneda));
      if (v.repetir === 'mes') partes.push('todos los meses');
      if (v.repetir === 'anio') partes.push('todos los años');
      return partes.join(' · ');
    }
    if (v.tipo === 'cierre') {
      const partes = [];
      if (v.consumo_uyu) partes.push(dinero(v.consumo_uyu, 'UYU'));
      if (v.consumo_usd) partes.push(dinero(v.consumo_usd, 'USD'));
      return partes.length ? `Consumos del ciclo ${partes.join(' · ')}` : 'Sin consumos en este ciclo';
    }
    return 'Fecha límite de pago';
  }
  function descripcionMov(m) { return m.descripcion || m.categoria_nombre || TIPOS_MOV[m.tipo] || 'Gasto'; }
  function montoMov(m) { return dinero(m.tipo === 'gasto' ? -m.monto : m.monto, m.moneda, { signo: m.tipo === 'ingreso' }); }
  function claseMonto(m) { return m.tipo === 'ingreso' ? ' ingreso' : m.tipo === 'transferencia' ? ' neutro' : ''; }
  // En las listas: ingresos en un recuadro verde, gastos en uno rojo y pases entre tus cuentas en gris.
  function cajaMonto(m) {
    const clase = m.tipo === 'ingreso' ? 'ingreso' : m.tipo === 'transferencia' ? 'neutro' : 'gasto';
    return `<td class="monto"><span class="monto-caja ${clase}">${esc(montoMov(m))}</span></td>`;
  }
  // Dibujitos de las categorías: íconos de Material Design Icons (pictogrammers.com, licencia Apache 2.0), cada uno con su color
  const DIBUJOS_CAT = {
    sueldo: ['#1F9D55', 'M16 2c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5m0 8c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3m3 6h-2c0-1.2-.75-2.28-1.87-2.7L8.97 11H1v11h6v-1.44l7 1.94 8-2.5v-1c0-1.66-1.34-3-3-3M5 20H3v-7h2zm8.97.41L7 18.5V13h1.61l5.82 2.17c.34.13.57.46.57.83 0 0-2-.05-2.3-.15l-2.38-.79-.63 1.9 2.38.79c.51.17 1.04.25 1.58.25H19c.39 0 .74.24.9.57z'],
    ingreso: ['#2E8B57', 'M5 6h18v12H5zm9 3a3 3 0 0 1 3 3 3 3 0 0 1-3 3 3 3 0 0 1-3-3 3 3 0 0 1 3-3M9 8a2 2 0 0 1-2 2v4a2 2 0 0 1 2 2h10a2 2 0 0 1 2-2v-4a2 2 0 0 1-2-2zm-8 2h2v10h16v2H1z'],
    super: ['#2E9D5B', 'M17 18a2 2 0 0 1 2 2 2 2 0 0 1-2 2 2 2 0 0 1-2-2c0-1.11.89-2 2-2M1 2h3.27l.94 2H20a1 1 0 0 1 1 1c0 .17-.05.34-.12.5l-3.58 6.47c-.34.61-1 1.03-1.75 1.03H8.1l-.9 1.63-.03.12a.25.25 0 0 0 .25.25H19v2H7a2 2 0 0 1-2-2c0-.35.09-.68.24-.96l1.36-2.45L3 4H1zm6 16a2 2 0 0 1 2 2 2 2 0 0 1-2 2 2 2 0 0 1-2-2c0-1.11.89-2 2-2m9-7 2.78-5H6.14l2.36 5z'],
    comida: ['#E8743B', 'M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4'],
    servicios: ['#D99A00', 'M20 11h3v2h-3zM1 11h3v2H1zM13 1v3h-2V1zM4.92 3.5l2.13 2.14-1.42 1.41L3.5 4.93zm12.03 2.13 2.12-2.13 1.43 1.43-2.13 2.12zM12 6a6 6 0 0 1 6 6c0 2.22-1.21 4.16-3 5.2V19a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-1.8c-1.79-1.04-3-2.98-3-5.2a6 6 0 0 1 6-6m2 15v1a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-1zm-3-3h2v-2.13c1.73-.44 3-2.01 3-3.87a4 4 0 0 0-4-4 4 4 0 0 0-4 4c0 1.86 1.27 3.43 3 3.87z'],
    transporte: ['#2F7DD1', 'M18 11H6V6h12m-1.5 11a1.5 1.5 0 0 1-1.5-1.5 1.5 1.5 0 0 1 1.5-1.5 1.5 1.5 0 0 1 1.5 1.5 1.5 1.5 0 0 1-1.5 1.5m-9 0A1.5 1.5 0 0 1 6 15.5 1.5 1.5 0 0 1 7.5 14 1.5 1.5 0 0 1 9 15.5 1.5 1.5 0 0 1 7.5 17M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4z'],
    auto: ['#3B82C4', 'M18.9 6c-.2-.6-.8-1-1.4-1h-11c-.7 0-1.2.4-1.4 1L3 12v8c0 .5.5 1 1 1h1c.6 0 1-.5 1-1v-1h12v1c0 .5.5 1 1 1h1c.5 0 1-.5 1-1v-8zM6.8 7h10.3l1.1 3H5.8zM19 17H5v-5h14zM7.5 13c.8 0 1.5.7 1.5 1.5S8.3 16 7.5 16 6 15.3 6 14.5 6.7 13 7.5 13m9 0c.8 0 1.5.7 1.5 1.5s-.7 1.5-1.5 1.5-1.5-.7-1.5-1.5.7-1.5 1.5-1.5'],
    nafta: ['#C2571A', 'm19.77 7.23.01-.01-3.72-3.72L15 4.56l2.11 2.11c-.94.36-1.61 1.26-1.61 2.33a2.5 2.5 0 0 0 2.5 2.5c.36 0 .69-.08 1-.21v7.21a1 1 0 0 1-1 1 1 1 0 0 1-1-1V14a2 2 0 0 0-2-2h-1V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v16h10v-7.5h1.5v5A2.5 2.5 0 0 0 18 21a2.5 2.5 0 0 0 2.5-2.5V9c0-.69-.28-1.32-.73-1.77M12 13.5V19H6v-7h6zm0-3.5H6V5h6zm6 0a1 1 0 0 1-1-1 1 1 0 0 1 1-1 1 1 0 0 1 1 1 1 1 0 0 1-1 1'],
    hogar: ['#8B5CF6', 'm12 5.69 5 4.5V18h-2v-6H9v6H7v-7.81zM12 3 2 12h3v8h6v-6h2v6h6v-8h3'],
    ocio: ['#DB4C8E', 'm20.84 2.18-3.93.78 2.74 3.54 1.97-.4zm-6.87 1.36L12 3.93l2.75 3.53 1.96-.39zm-4.9.96-1.97.41 2.75 3.53 1.96-.39zm-4.91 1-.98.19a1.995 1.995 0 0 0-1.57 2.35L2 10l4.9-.97zM20 12v8H4v-8zm2-2H2v10a2 2 0 0 0 2 2h16c1.11 0 2-.89 2-2z'],
    salud: ['#E0475B', 'm4.22 11.29 7.07-7.07a6.01 6.01 0 0 1 8.49 0c2.34 2.34 2.34 6.14 0 8.49l-7.07 7.07c-2.35 2.34-6.15 2.34-8.49 0a6.01 6.01 0 0 1 0-8.49m1.42 1.42a3.98 3.98 0 0 0-1.04 3.86l5.99-5.98 4.24 4.24 3.53-3.54a3.98 3.98 0 0 0 0-5.65 3.98 3.98 0 0 0-5.65 0z'],
    educacion: ['#4361C9', 'M12 3 1 9l4 2.18v6L12 21l7-3.82v-6l2-1.09V17h2V9zm6.82 6L12 12.72 5.18 9 12 5.28zM17 16l-5 2.72L7 16v-3.73L12 15l5-2.73z'],
    ropa: ['#1497A8', 'M16 21H8a1 1 0 0 1-1-1v-7.93l-1.3 1.05c-.39.38-1.02.38-1.41 0l-2.83-2.83a.996.996 0 0 1 0-1.41L7.34 3H9c0 1.1 1.34 2 3 2s3-.9 3-2h1.66l5.88 5.88c.39.39.39 1.02 0 1.41l-2.83 2.83c-.39.38-1.02.38-1.41 0L17 12.07V20a1 1 0 0 1-1 1m4.42-11.42-4.31-4.3c-.31.35-.68.66-1.11.92-.84.5-1.87.8-3 .8-1.7 0-3.21-.68-4.11-1.72l-4.31 4.3L5 11l3-2h1v10h6V9h1l3 2z'],
    mascotas: ['#A0623C', 'M22.83 8.25c-.27-.75-.78-1.29-1.43-1.57-1.17-.5-2.59-.08-3.7.98q.165-.435.3-.93c.25-1.35.03-2.7-.62-3.61-.43-.62-1.05-1.01-1.74-1.12-1.54-.22-3.07 1.08-3.71 3-.64-1.95-2.19-3.24-3.74-3-.69.12-1.31.53-1.74 1.16-.64.93-.84 2.23-.56 3.58.05.26.11.5.2.73C5 6.56 3.7 6.2 2.6 6.68c-.66.29-1.16.85-1.43 1.59-.376 1.04-.25 2.31.33 3.5.84 1.63 2.32 2.64 3.71 2.64.36 0 .72-.07 1.06-.21.66-.29 1.17-.85 1.44-1.57.32-.84.29-1.86-.07-2.87.55.43 1.17.69 1.81.69.12 0 .25-.01.37-.03.68-.1 1.3-.5 1.73-1.12.15-.22.28-.46.38-.72.1.26.22.5.37.71.43.62 1.05 1.02 1.74 1.13.12.02.25.03.37.03.72 0 1.42-.33 2.02-.88-.43 1.07-.47 2.16-.14 3.06.27.73.78 1.28 1.44 1.57.34.14.7.21 1.07.21 1.38 0 2.86-1.01 3.7-2.64.58-1.19.71-2.47.33-3.52M5.84 11.93c-.12.33-.31.41-.37.43-.55.24-1.59-.36-2.17-1.49-.4-.81-.39-1.52-.25-1.93.08-.21.2-.36.35-.44.1 0 .18-.04.28-.04.58 0 1.42.57 1.92 1.54.33.68.43 1.43.24 1.93m4.07-3.77c-.12.16-.25.26-.41.28-.5.06-1.36-.71-1.65-2.1-.2-.96 0-1.68.25-2.05.12-.17.26-.29.4-.29.5-.09 1.38.69 1.66 2.1.2.97 0 1.7-.25 2.06M16 6.33c-.28 1.4-1.17 2.17-1.66 2.11-.06-.01-.22-.03-.4-.29-.25-.36-.44-1.08-.24-2.05.27-1.34 1.1-2.1 1.59-2.1h.07c.14 0 .27.11.39.27.32.46.43 1.27.25 2.06m4.7 4.54c-.58 1.13-1.62 1.73-2.17 1.49-.06-.02-.25-.1-.37-.43-.16-.5-.09-1.25.23-1.93.51-.96 1.36-1.53 1.94-1.53.1 0 .17.03.27.03h.01c.15.08.26.22.34.44.15.4.16 1.12-.25 1.93m-4.4 3.63c-1.35-1.45-2.41-4.06-4.41-4.06-2.01 0-3.01 2.65-4.42 4.06-1.06 1.09-2.85 1.89-3.03 3.38-.13 1.08.56 2.38 1.56 2.87.35.18.72.25 1.1.25 1.51 0 3.2-1.13 4.79-1.13 1.61 0 3.29 1.1 4.82 1.1.37 0 .73-.06 1.08-.22.86-.39 1.58-1.43 1.54-2.37-.07-1.63-1.92-2.66-3.03-3.88m.66 4.43a.6.6 0 0 1-.25.04c-.42 0-1.08-.22-1.71-.43-.92-.31-1.97-.67-3.11-.67s-2.19.37-3.11.69c-.63.21-1.28.44-1.68.44-.13 0-.18 0-.22-.05-.22-.11-.48-.58-.45-.83.07-.23.8-.81 1.16-1.12.44-.32.91-.67 1.3-1.09.55-.55 1-1.18 1.44-1.79.45-.62 1.2-1.68 1.56-1.68.4 0 1.19 1.12 1.67 1.78.39.56.8 1.13 1.26 1.63.39.42.8.79 1.18 1.15.54.45 1.32 1.14 1.33 1.44-.01.14-.21.42-.37.49'],
    regalos: ['#C0267A', 'M22 12v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a1 1 0 0 1-1-1V8a2 2 0 0 1 2-2h3.17A3 3 0 0 1 6 5a3 3 0 0 1 3-3c1 0 1.88.5 2.43 1.24v-.01L12 4l.57-.77v.01C13.12 2.5 14 2 15 2a3 3 0 0 1 3 3 3 3 0 0 1-.17 1H21a2 2 0 0 1 2 2v3a1 1 0 0 1-1 1M4 20h7v-8H4zm16 0v-8h-7v8zM9 4a1 1 0 0 0-1 1 1 1 0 0 0 1 1 1 1 0 0 0 1-1 1 1 0 0 0-1-1m6 0a1 1 0 0 0-1 1 1 1 0 0 0 1 1 1 1 0 0 0 1-1 1 1 0 0 0-1-1M3 8v2h8V8zm10 0v2h8V8z'],
    viajes: ['#0B98B5', 'M20.56 3.91c.59.59.59 1.54 0 2.12l-3.89 3.89 2.12 9.19-1.41 1.42-3.88-7.43L9.6 17l.36 2.47-1.07 1.06-1.76-3.18-3.19-1.77L5 14.5l2.5.37L11.37 11 3.94 7.09l1.42-1.41 9.19 2.12 3.89-3.89c.56-.58 1.56-.58 2.12 0'],
    impuestos: ['#6B7F95', 'M19.5 3.5 18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2 4.5 3.5 3 2v20l1.5-1.5L6 22l1.5-1.5L9 22l1.5-1.5L12 22l1.5-1.5L15 22l1.5-1.5L18 22l1.5-1.5L21 22V2zM19 19H5V5h14zM6 15h12v2H6m0-6h12v2H6m0-6h12v2H6z'],
    tecnologia: ['#5A6FA8', 'M4 6h16v10H4m16 2a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H4c-1.11 0-2 .89-2 2v10a2 2 0 0 0 2 2H0v2h24v-2z'],
    deporte: ['#3FA34D', 'M20.57 14.86 22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29z'],
    inversiones: ['#13907E', 'm16 11.78 4.24-7.33 1.73 1-5.23 9.05-6.51-3.75L5.46 19H22v2H2V3h2v14.54L9.5 8z'],
    tarjeta: ['#5C6BC0', 'M20 8H4V6h16m0 12H4v-6h16m0-8H4c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2'],
    belleza: ['#E0559A', 'm19 3-6 6 2 2 7-7V3m-10 9.5a.5.5 0 0 1-.5-.5.5.5 0 0 1 .5-.5.5.5 0 0 1 .5.5.5.5 0 0 1-.5.5M6 20a2 2 0 0 1-2-2 2 2 0 0 1 2-2 2 2 0 0 1 2 2 2 2 0 0 1-2 2M6 8a2 2 0 0 1-2-2 2 2 0 0 1 2-2 2 2 0 0 1 2 2 2 2 0 0 1-2 2m3.64-.36c.23-.5.36-1.05.36-1.64a4 4 0 0 0-4-4 4 4 0 0 0-4 4 4 4 0 0 0 4 4c.59 0 1.14-.13 1.64-.36L10 12l-2.36 2.36C7.14 14.13 6.59 14 6 14a4 4 0 0 0-4 4 4 4 0 0 0 4 4 4 4 0 0 0 4-4c0-.59-.13-1.14-.36-1.64L12 14l7 7h3v-1z'],
    celular: ['#4A7DD8', 'M17 19H7V5h10m0-4H7c-1.11 0-2 .89-2 2v18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2'],
    otros: ['#9A7B5B', 'M21 16.5c0 .38-.21.71-.53.88l-7.9 4.44c-.16.12-.36.18-.57.18s-.41-.06-.57-.18l-7.9-4.44A.99.99 0 0 1 3 16.5v-9c0-.38.21-.71.53-.88l7.9-4.44c.16-.12.36-.18.57-.18s.41.06.57.18l7.9 4.44c.32.17.53.5.53.88zM12 4.15l-1.89 1.07L16 8.61l1.96-1.11zM6.04 7.5 12 10.85l1.96-1.1-5.88-3.4zM5 15.91l6 3.38v-6.71L5 9.21zm14 0v-6.7l-6 3.37v6.71z'],
    etiqueta: ['#7E8C9A', 'm21.41 11.58-9-9A2 2 0 0 0 11 2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 .59 1.42l9 9A2 2 0 0 0 13 22a2 2 0 0 0 1.41-.59l7-7A2 2 0 0 0 22 13a2 2 0 0 0-.59-1.42M13 20l-9-9V4h7l9 9M6.5 5A1.5 1.5 0 1 1 5 6.5 1.5 1.5 0 0 1 6.5 5'],
  };
  // Un dibujito para cada categoría, según su nombre
  const CLAVES_CAT = [
    [/sueldo|salario|aguinaldo|trabajo|honorario|freelance/, 'sueldo'], [/ingreso|cobro|venta/, 'ingreso'],
    [/super|almacen|feria|kiosco|mercado|compras/, 'super'], [/comida|restoran|resto|delivery|pedido|cafe|bar\b|almuerzo|cena/, 'comida'],
    [/servicio|luz|ute\b|agua|ose\b|internet|antel|telefon|factura/, 'servicios'], [/celular/, 'celular'],
    [/nafta|combustible|gasoil/, 'nafta'], [/auto\b|coche|estacionamiento|peaje|taller/, 'auto'], [/transporte|omnibus|bus\b|taxi|uber/, 'transporte'],
    [/hogar|casa|alquiler|expensa|gastos comunes|limpieza|garrafa/, 'hogar'], [/ocio|salida|entreten|cine|juego|streaming|suscrip|netflix|spotify/, 'ocio'],
    [/salud|farmacia|medic|mutualista|doctor|dentista|remedio/, 'salud'], [/educa|estudio|facultad|curso|libro|liceo|escuela/, 'educacion'],
    [/ropa|vestimenta|calzado|indumentaria/, 'ropa'], [/mascota|perro|gato|veterin/, 'mascotas'], [/regalo|cumple/, 'regalos'],
    [/viaje|vacacion|hotel|pasaje/, 'viajes'], [/impuesto|tribut|patente|dgi|bps|irpf/, 'impuestos'], [/tecno|electron|computa/, 'tecnologia'],
    [/deporte|gimnasio|gym|club/, 'deporte'], [/inversi|ahorro|interes|dividend|plazo fijo/, 'inversiones'], [/tarjeta|banco|comision/, 'tarjeta'],
    [/belleza|peluquer|cuidado personal/, 'belleza'], [/^otr/, 'otros'],
  ];
  function dibujoCat(nombre) {
    const n = String(nombre || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    for (const [re, clave] of CLAVES_CAT) if (re.test(n)) return DIBUJOS_CAT[clave];
    return DIBUJOS_CAT.etiqueta;
  }
  // El dibujito suelto (al lado de un nombre) o dentro de su círculo de color
  function svgCat(nombre, tam = 18) {
    const [color, d] = dibujoCat(nombre);
    return `<svg class="svg-cat" aria-hidden="true" width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="${color}" style="--c:${color}"><path d="${d}"/></svg>`;
  }
  const iconoCat = (nombre, tam = '') => {
    if (!nombre) return '';
    const color = dibujoCat(nombre)[0];
    return tam === 'grande'
      ? `<span class="circulo-cat" style="--c:${color}" aria-hidden="true">${svgCat(nombre, 21)}</span>`
      : `<span class="dibujo-cat" aria-hidden="true">${svgCat(nombre, 17)}</span>`;
  };
  const circuloCat = (nombre, titulo = '') => `<span class="icono-circulo circulo-cat" style="--c:${dibujoCat(nombre)[0]}"${titulo ? ` title="${esc(titulo)}"` : ''}>${svgCat(nombre, 20)}</span>`;
  // El círculo de cada movimiento: el dibujito de su categoría (o cómo se cargó, si no tiene)
  const circuloMov = (m, origen) => (m.categoria_nombre && m.tipo !== 'transferencia'
    ? circuloCat(m.categoria_nombre, origen.texto)
    : `<span class="icono-circulo">${svg(origen.icono, 18)}</span>`);

  function celdaCategoria(m) {
    if (m.tipo === 'transferencia') return '<span class="cat-chip">Entre mis cuentas</span>';
    return m.categoria_nombre ? `<span class="cat-chip">${esc(m.categoria_nombre)}</span>` : '<span class="cat-chip ambar">Sin categoría</span>';
  }

  // ============================================================== RESUMEN
  async function paginaResumen(id) {
    const reusar = E.reusarResumen && E.datos.resumen;
    E.reusarResumen = false;
    const r = reusar ? E.datos.resumen : await api('GET', `/resumen?${qPeriodo()}`);
    if (!vigente(id)) return;
    E.datos.resumen = r;
    const tasa = r.tasa_usd;
    if (E.moneda === 'USD' && !tasa) E.moneda = 'UYU';
    const mon = E.moneda;
    const cv = (v) => convertir(v, 'UYU', mon, tasa);
    const esActual = E.mes === mesActual();
    const [, numMes] = E.mes.split('-').map(Number);
    const alertas = E.avisoCerrado ? [] : r.alertas || [];
    const vistaMes = E.vista === 'mes';
    const rango = rangoAnios();
    const unAnio = E.vista === 'anio' ? E.anio : E.vista === 'anios' && rango.desde === rango.hasta ? rango.desde : null;
    // nombres de los recuadros según el período
    const sufijo = vistaMes ? '' : E.vista === 'todo' ? 'en total' : unAnio ? `en ${unAnio}` : `${rango.desde}–${rango.hasta}`;
    const etqGasto = vistaMes ? `Gastado en ${MESES[numMes - 1]}` : `Gastado ${sufijo}`;
    const etqIngreso = vistaMes ? 'Ingresos del mes' : `Ingresos ${sufijo}`;
    const etqNeto = vistaMes ? `Neto de ${MESES[numMes - 1]}` : E.vista === 'todo' ? 'Neto total' : unAnio ? `Neto de ${unAnio}` : `Neto ${rango.desde}–${rango.hasta}`;
    const mesesDatos = r.meses_con_datos || 0;
    const promedio = (total) => (mesesDatos ? total / mesesDatos : 0);
    const textoMeses = `${mesesDatos} ${mesesDatos === 1 ? 'mes' : 'meses'} con movimientos`;

    // KPI gastado
    let pieGasto;
    if (!vistaMes) {
      pieGasto = r.gastos > 0
        ? `<span>Promedio por mes: <strong>${esc(dinero(cv(promedio(r.gastos)), mon, { redondo: true }))}</strong> (${textoMeses})</span>`
          + (r.presupuesto ? `<span>Tu presupuesto: ${esc(dinero(cv(r.presupuesto), mon, { redondo: true }))} por mes</span>` : '')
        : '<span>Sin gastos en este período</span>';
    } else if (r.presupuesto) {
      const p = r.gastos / r.presupuesto;
      const excedido = p > 1;
      pieGasto = `<div class="progreso${excedido ? ' excedido' : ''}" aria-hidden="true"><div style="width:${Math.min(100, p * 100).toFixed(1)}%"></div></div>
        <span>${excedido ? `Te pasaste <strong>${dinero(cv(r.gastos - r.presupuesto), mon, { redondo: true })}</strong> del presupuesto` : `${Math.round(p * 100)}% del presupuesto · quedan ${dinero(cv(r.presupuesto - r.gastos), mon, { redondo: true })}`}</span>`;
    } else {
      pieGasto = '<span><a href="#/presupuesto">Poner presupuesto</a></span>';
    }
    // KPI ingresos
    let pieIngreso;
    const cobros = r.cobros || [];
    const cobro = cobros[0];
    const enUyu = (monto, moneda) => (moneda === 'USD' ? (tasa ? monto * tasa : 0) : monto);
    const pendienteUyu = cobros.reduce((suma, c) => suma + enUyu(c.monto, c.moneda), 0);
    const mesAnt = vistaMes && r.meses.length > 1 ? r.meses[r.meses.length - 2] : null;
    const nombreMesAnt = mesAnt ? MESES[Number(mesAnt.mes.slice(5)) - 1] : '';
    if (!vistaMes) {
      pieIngreso = r.ingresos > 0
        ? `<span>Promedio por mes: <strong>${esc(dinero(cv(promedio(r.ingresos)), mon, { redondo: true }))}</strong></span>`
        : '<span>Sin ingresos en este período · <button type="button" class="enlace" data-accion="nuevo-ingreso">Registrar ingreso</button></span>';
    } else if (cobro) {
      pieIngreso = `<span>Falta cobrar: <strong>${esc(cobro.titulo)} ${esc(dinero(cobro.monto, cobro.moneda, { redondo: true }))}</strong> el ${esc(fechaCorta(cobro.fecha))} (${esc(textoDias(cobro.dias))})${cobros.length > 1 ? ` y ${cobros.length - 1} más` : ''}</span>`;
    } else if (r.ingresos > 0) {
      pieIngreso = mesAnt && mesAnt.ingresos > 0
        ? `<span>En ${esc(nombreMesAnt)}: ${esc(dinero(cv(mesAnt.ingresos), mon, { redondo: true }))}</span>`
        : '<span>Todo lo que entró este mes</span>';
    } else {
      pieIngreso = '<span>Todavía no hay ingresos este mes · <button type="button" class="enlace" data-accion="nuevo-ingreso">Registrar ingreso</button> · <button type="button" class="enlace" data-accion="nuevo-fijo">Configurar ingreso fijo</button></span>';
    }
    // KPI neto (ingresos − gastos)
    const neto = r.ingresos - r.gastos;
    const hayMovimientosMes = r.ingresos > 0 || r.gastos > 0;
    const claseNeto = !hayMovimientosMes || Math.abs(neto) < 0.5 ? '' : neto > 0 ? ' positivo' : ' negativo';
    const lineasNeto = [];
    if (!hayMovimientosMes && !cobro) {
      lineasNeto.push(`<span>Ingresos menos gastos ${vistaMes ? 'del mes' : 'del período'}</span>`);
    } else if (cobro) {
      const proyectado = neto + pendienteUyu;
      lineasNeto.push(`<span>Cuando cobres ${esc(cobro.titulo)}${cobros.length > 1 ? ' y lo demás' : ''}: <strong class="${proyectado >= 0 ? 'texto-positivo' : 'texto-negativo'}">${esc(dinero(cv(proyectado), mon, { signo: true, redondo: true }))}</strong></span>`);
    } else if (r.ingresos > 0) {
      lineasNeto.push(neto >= 0
        ? `<span>Te quedó el <strong>${Math.round((neto / r.ingresos) * 100)}%</strong> de lo que cobraste</span>`
        : `<span>Gastaste <strong>${esc(dinero(cv(-neto), mon, { redondo: true }))}</strong> más de lo que cobraste</span>`);
    } else {
      lineasNeto.push(`<span>Todavía no cargaste ingresos ${vistaMes ? 'este mes' : 'en este período'}</span>`);
    }
    if (mesAnt && (mesAnt.ingresos > 0 || mesAnt.gastos > 0) && mesAnt.ingresos > 0) {
      const netoAnt = mesAnt.ingresos - mesAnt.gastos;
      lineasNeto.push(`<span>En ${esc(nombreMesAnt)}: ${esc(dinero(cv(netoAnt), mon, { signo: true, redondo: true }))}</span>`);
    }
    // KPI total de todo (no depende del período)
    const tt = r.total_todo || { total: 0, movimientos: 0, inversiones: 0, cantidad_inversiones: 0 };
    const claseTotal = Math.abs(tt.total) < 0.5 ? '' : tt.total > 0 ? ' positivo' : ' negativo';
    const pieTotal = `<span>Ingresos − gastos: <strong>${esc(dinero(cv(tt.movimientos), mon, { signo: true, redondo: true }))}</strong></span>`
      + (tt.cantidad_inversiones ? `<span>Inversiones hoy: <strong>${esc(dinero(cv(tt.inversiones), mon, { redondo: true }))}</strong></span>` : '')
      + (tt.sin_tasa ? '<span class="texto-apagado">Falta el dólar de hoy: los dólares no se sumaron</span>' : '');
    // KPI inversiones
    const inv = r.inversiones;
    let valorInv, pieInv;
    if (!inv.totales.cantidad) {
      valorInv = '<span class="texto-apagado" style="font-size:inherit">—</span>';
      pieInv = '<span><button type="button" class="enlace" data-accion="nueva-inv">Agregá tu primera inversión</button></span>';
    } else {
      valorInv = esc(dinero(inv.totales.valor_usd, 'USD', { redondo: true }));
      if (inv.variacion) {
        pieInv = `<span>${delta(inv.variacion.pct, `${porcentaje(inv.variacion.pct, true, 1)} ${esc(inv.variacion.etiqueta)}`)} <span class="texto-sec">(${dinero(inv.variacion.usd, 'USD', { signo: true, redondo: true })})</span></span>`;
      } else {
        pieInv = `<span>${delta(inv.totales.rend_pct, `${porcentaje(inv.totales.rend_pct, true)} en total`)} <span class="texto-sec">(${dinero(inv.totales.ganancia_usd, 'USD', { signo: true, redondo: true })})</span></span>`;
      }
    }
    // KPI vencimiento
    const proximo = (r.vencimientos || [])[0];
    const kpiVenc = proximo
      ? `<div class="kpi-cabeza"><span class="kpi-etiqueta">Próximo vencimiento</span>${chipDias(proximo.dias)}</div>
         <span class="kpi-valor">${esc(fechaCorta(proximo.fecha))}</span>
         <div class="kpi-pie"><span>${esc(tituloVencimiento(proximo))}${proximo.tipo === 'inversion' ? ' · ' + esc(dinero(proximo.monto, proximo.moneda)) : ''}</span></div>`
      : `<div class="kpi-cabeza"><span class="kpi-etiqueta">Próximo vencimiento</span></div>
         <span class="kpi-valor"><span class="texto-apagado" style="font-size:inherit">—</span></span>
         <div class="kpi-pie"><span>No tenés vencimientos próximos</span></div>`;

    // ---- recuadros: se mueven, se estiran y se ocultan con "Personalizar"
    const editando = Boolean(E.editandoResumen && E.borradorResumen);
    E.cuerposResumen = {
      'kpi-total': () => `<span class="kpi-etiqueta">Total de todo <span class="texto-apagado" style="font-weight:400">· siempre</span></span>
          <span class="kpi-valor${claseTotal}">${esc(dinero(cv(tt.total), mon, { redondo: true }))}</span>
          <div class="kpi-pie">${pieTotal}</div>`,
      'kpi-gastado': () => `<span class="kpi-etiqueta">${esc(etqGasto)}</span>
          <span class="kpi-valor gastado">${esc(dinero(cv(r.gastos), mon, { redondo: true }))}</span>
          <div class="kpi-pie">${pieGasto}</div>`,
      'kpi-ingresos': () => `<span class="kpi-etiqueta">${esc(etqIngreso)}</span>
          <span class="kpi-valor">${esc(dinero(cv(r.ingresos), mon, { redondo: true }))}</span>
          <div class="kpi-pie">${pieIngreso}</div>`,
      'kpi-neto': () => `<span class="kpi-etiqueta">${esc(etqNeto)}${periodoIncluyeHoy() ? ' <span class="texto-apagado" style="font-weight:400">· hasta hoy</span>' : ''}</span>
          <span class="kpi-valor${claseNeto}">${esc(dinero(cv(neto), mon, { signo: hayMovimientosMes && Math.abs(neto) >= 0.5, redondo: true }))}</span>
          <div class="kpi-pie">${lineasNeto.join('')}</div>`,
      'kpi-inversiones': () => `<span class="kpi-etiqueta">Inversiones</span>
          <span class="kpi-valor">${valorInv}</span>
          <div class="kpi-pie">${pieInv}</div>`,
      'kpi-vencimiento': () => kpiVenc,
      grafica: () => tarjetaGastosMes(r, cv, mon),
      categorias: (cap) => tarjetaCategorias(r, cv, mon, cap),
      vencimientos: (cap) => tarjetaVencimientos(r, cap),
      ultimos: (cap) => tarjetaUltimos(r, cap),
      inversiones: (cap) => tarjetaMisInversiones(inv, cap),
    };
    const guardados = editando ? E.borradorResumen.cuadros : cuadrosGuardados();
    const celular = !editando && esCelular();
    const visibles = celular ? cuadrosCelular().filter((c) => c.visible).map((c) => c.id)
      : guardados ? guardados.filter((c) => c.visible && RECUADROS[c.id]).sort(porLugar).map((c) => c.id) : ORDEN_RESUMEN;
    const ocultos = guardados ? guardados.filter((c) => !c.visible && RECUADROS[c.id]).map((c) => c.id) : [];
    const acciones = editando
      ? `<span class="texto-sec edicion-ayuda">Arrastrá un recuadro para moverlo. Estirá un borde o una esquina para agrandarlo o achicarlo: los demás se acomodan solos.</span>
          <button type="button" class="boton texto" data-accion="resumen-restablecer">Volver al original</button>
          <button type="button" class="boton sec" data-accion="resumen-cancelar">Cancelar</button>
          <button type="button" class="boton" data-accion="resumen-listo">${svg('check', 18, 2.2)}Listo</button>`
      : `${selectorPeriodo()}
          ${selectorMoneda(mon, 'moneda', tasa)}
          <button type="button" class="boton sec" data-accion="resumen-personalizar" aria-label="Personalizar el Resumen" title="Personalizar el Resumen">${svg('ajustar', 19)}<span class="texto-ancho">Personalizar</span></button>
          <button type="button" class="boton" data-accion="nuevo-mov">${svg('mas', 19, 2.2)}Registrar gasto</button>`;
    const barraOcultos = editando && ocultos.length
      ? `<div class="ocultos-barra" role="group" aria-label="Recuadros ocultos"><span class="texto-sec">Ocultos (tocá uno para volver a mostrarlo):</span>
          ${ocultos.map((id) => `<button type="button" class="boton chico sec" data-accion="mostrar-recuadro" data-id="${id}">${svg('ojo', 17)}${esc(nombreRecuadro(id))}</button>`).join('')}</div>`
      : '';
    const arriba = (avisoAndroid() && !editando ? avisoAndroid() : '') + (alertas.length && !editando ? htmlAvisos(alertas) : barraOcultos);
    const vacioRecuadros = `<div class="tarjeta rejilla-vacia">${vacio('ajustar', 'Ocultaste todos los recuadros',
      editando ? 'Tocá uno de los ocultos, arriba, para volver a mostrarlo.' : 'Tocá Personalizar para volver a mostrarlos.',
      editando ? '' : '<button type="button" class="boton" data-accion="resumen-personalizar">Personalizar</button>')}</div>`;

    principal.className = `principal p-resumen${arriba ? ' con-aviso' : ''}${editando ? ' editando' : ''}`;
    principal.innerHTML = `
      <header class="encabezado">
        <div class="encabezado-texto">
          <span class="encabezado-sub">${esc(editando ? 'Personalizando' : !vistaMes ? tituloPeriodo() : esActual ? fechaLarga(hoyIso()) : 'Resumen de ' + MESES[numMes - 1])}</span>
          <h1>Resumen</h1>
        </div>
        <div class="acciones">${acciones}</div>
      </header>
      ${arriba}
      <div class="rejilla-resumen" id="rejilla-resumen">
        ${visibles.length ? `<div class="lienzo" id="lienzo-resumen">${visibles.map((idr) => htmlRecuadro(idr, editando)).join('')}</div>` : vacioRecuadros}
      </div>
      ${editando ? `<p class="oculto-visual" id="rejilla-instrucciones">Con el teclado: las flechas lo mueven; Mayúscula y las flechas le cambian el tamaño.</p>
        <div class="oculto-visual" id="rejilla-aviso" aria-live="polite"></div>` : ''}`;
    if (celular) { if (E.tablero) { E.tablero.destruir(); E.tablero = null; } } else montarTablero(editando, visibles.length > 0);
  }

  // --------------------------------------------------- Resumen: los recuadros
  // min: ancho y alto mínimos en píxeles (con la letra normal) para que todo se lea bien.
  const RECUADROS = {
    'kpi-total': { kpi: true, ayuda: 'k-total', nombre: () => 'Total de todo', min: [240, 196] },
    'kpi-gastado': { kpi: true, ayuda: 'k-gastado', nombre: () => 'Gastado', min: [240, 196] },
    'kpi-ingresos': { kpi: true, ayuda: 'k-ingresos', nombre: () => 'Ingresos', min: [240, 196] },
    'kpi-neto': { kpi: true, ayuda: 'k-neto', nombre: () => (E.vista === 'mes' ? 'Neto del mes' : 'Neto del período'), min: [240, 196] },
    'kpi-inversiones': { kpi: true, ayuda: 'k-inversiones', nombre: () => 'Inversiones', min: [240, 196] },
    'kpi-vencimiento': { kpi: true, ayuda: 'k-vencimiento', nombre: () => 'Próximo vencimiento', min: [240, 196] },
    grafica: { clase: 'tarjeta grid filas-2', titulo: 't-meses', ayuda: 'c-grafica', nombre: () => 'Ingresos y gastos', min: [440, 300] },
    categorias: { clase: 'tarjeta grid filas-1', titulo: 't-cat', ayuda: 'c-categorias', nombre: () => 'En qué gastaste', min: [330, 260], lista: '.lista-categorias' },
    vencimientos: { clase: 'tarjeta grid filas-2', titulo: 't-venc', ayuda: 'c-vencimientos', nombre: () => 'Próximos vencimientos', min: [330, 280], lista: '.lista-vence' },
    ultimos: { clase: 'tarjeta grid filas-1', titulo: 't-mov', ayuda: 'c-ultimos', nombre: () => 'Últimos movimientos', min: [400, 340], lista: '.tabla-caja' },
    inversiones: { clase: 'tarjeta grid filas-1', titulo: 't-inv', ayuda: 'c-inversiones', nombre: () => 'Mis inversiones', min: [330, 290], lista: '.lista-inv' },
  };
  const ORDEN_RESUMEN = Object.keys(RECUADROS);
  // La disposición original: arriba los cinco números, después la gráfica, categorías y vencimientos,
  // y abajo los últimos movimientos y las inversiones. Se arma según el tamaño de la pantalla.
  const GRUPOS_RESUMEN = [
    { items: ORDEN_RESUMEN.slice(0, 6).map((id) => [id, 10]), peso: 0, parejo: true },
    { items: [['grafica', 30], ['categorias', 15], ['vencimientos', 15]], peso: 1 },
    { items: [['ultimos', 45], ['inversiones', 15]], peso: 1.25 },
  ];
  const porLugar = (a, b) => a.y - b.y || a.x - b.x;
  // En el celular los recuadros van uno abajo del otro: solo se elige el orden y cuáles se ven.
  const esCelular = () => window.matchMedia('(max-width: 760px)').matches;
  const RESUMEN_CELULAR = [['kpi-total', true], ['kpi-neto', true], ['kpi-gastado', true], ['kpi-ingresos', true], ['ultimos', true], ['vencimientos', true],
    ['categorias', true], ['grafica', true], ['kpi-inversiones', false], ['kpi-vencimiento', false], ['inversiones', false]];
  function cuadrosCelular() {
    const guardado = configActiva().resumenCelular;
    if (!Array.isArray(guardado)) return RESUMEN_CELULAR.map(([id, visible]) => ({ id, visible }));
    const lista = guardado.filter((c) => RECUADROS[c.id]).map((c) => ({ id: c.id, visible: !!c.visible }));
    RESUMEN_CELULAR.forEach(([id]) => { if (!lista.some((c) => c.id === id)) lista.push({ id, visible: false }); });
    // recuadro nuevo (2.4.4): arriba de todo aunque el orden ya estuviera personalizado
    if (!guardado.some((c) => c.id === 'kpi-total')) {
      lista.splice(lista.findIndex((c) => c.id === 'kpi-total'), 1);
      lista.unshift({ id: 'kpi-total', visible: true });
    }
    return lista;
  }
  function abrirPersonalizarCelular() {
    const fila = (c) => `<li class="pc-fila" data-id="${c.id}">
        <label class="pc-ver"><input type="checkbox" ${c.visible ? 'checked' : ''} aria-label="Mostrar ${esc(nombreRecuadro(c.id))}"><span>${esc(nombreRecuadro(c.id))}</span></label>
        <button type="button" class="boton-icono" data-mover="-1" aria-label="Subir ${esc(nombreRecuadro(c.id))}">${svg('flecha-arriba', 18)}</button>
        <button type="button" class="boton-icono" data-mover="1" aria-label="Bajar ${esc(nombreRecuadro(c.id))}">${svg('flecha-abajo', 18)}</button></li>`;
    const lista = (cuadros) => cuadros.map(fila).join('');
    abrirModal({
      titulo: 'Personalizar el Resumen', clase: 'chico hoja-personalizar',
      cuerpo: `<ul class="pc-lista">${lista(cuadrosCelular())}</ul>`,
      pie: `<button type="button" class="boton texto" data-pc-original>Volver al original</button><span class="espacio"></span>
        <button type="submit" class="boton">${svg('check', 18, 2.2)}Listo</button>`,
      alAbrir: (form) => {
        const ul = form.querySelector('.pc-lista');
        form.addEventListener('click', (ev) => {
          const mover = ev.target.closest('[data-mover]');
          if (mover) {
            const li = mover.closest('.pc-fila');
            if (mover.dataset.mover === '-1' && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling);
            else if (mover.dataset.mover === '1' && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li);
            mover.focus();
            return;
          }
          if (ev.target.closest('[data-pc-original]')) ul.innerHTML = lista(RESUMEN_CELULAR.map(([id, visible]) => ({ id, visible })));
        });
      },
      alGuardar: async (form) => {
        const cuadros = [...form.querySelectorAll('.pc-fila')].map((li) => ({ id: li.dataset.id, visible: li.querySelector('input').checked }));
        const perfil = perfilActivo();
        if (perfil) perfil.config.resumenCelular = cuadros;
        cerrarModal(true);
        render();
        await guardarApariencia(true);
        toast('Listo: el Resumen quedó como lo armaste');
      },
    });
  }
  function nombreRecuadro(id) { return RECUADROS[id] ? RECUADROS[id].nombre() : id; }
  function cuadrosGuardados() {
    const res = configActiva().resumen;
    return res && Array.isArray(res.cuadros) ? res.cuadros : null;
  }
  function disposicionResumen(lim, cuadros) {
    if (!cuadros) return MFRejilla.armarFilas(GRUPOS_RESUMEN, lim);
    return cuadros.filter((c) => c.visible && RECUADROS[c.id]).map(({ id, x, y, w, h }) => ({ id, x, y, w, h }));
  }
  function minimoRecuadro(id) {
    const cfg = configActiva();
    const f = ((cfg.letra || 100) / 100) * ({ compacta: 0.92, espaciosa: 1.1 }[cfg.densidad] || 1);
    const [w, h] = (RECUADROS[id] || { min: [240, 200] }).min;
    return { w: w * f, h: h * f };
  }
  function htmlRecuadro(id, editando) {
    const d = RECUADROS[id];
    const etiqueta = d.kpi ? `aria-label="${esc(nombreRecuadro(id))}"` : `aria-labelledby="${d.titulo}"`;
    const titulo = id === 'kpi-neto' ? ` title="Ingresos menos gastos ${esc(textoPeriodo())}"` : '';
    const edicion = editando ? ' tabindex="0" aria-roledescription="recuadro movible" aria-describedby="rejilla-instrucciones"' : '';
    return `<section class="recuadro ${d.kpi ? 'kpi' : d.clase} con-ayuda" data-recuadro="${id}" ${etiqueta}${titulo}${edicion}>${interiorRecuadro(id, Infinity, editando)}</section>`;
  }
  function interiorRecuadro(id, cap, editando) {
    return `${E.cuerposResumen[id](cap)}${ayuda(RECUADROS[id].ayuda)}${editando ? controlesEdicion(id) : ''}`;
  }
  // En Personalizar: la manija para arrastrar, el botón para ocultar y los bordes para estirar.
  function controlesEdicion(id) {
    const nombre = nombreRecuadro(id);
    return `<div class="editor-rec">
        <span class="agarre" title="Arrastrá para mover" aria-hidden="true">${svg('agarre', 18, 2.6)}</span>
        <button type="button" class="boton-icono" data-accion="ocultar-recuadro" data-id="${id}" aria-label="Ocultar ${esc(nombre)}" title="Ocultar">${svg('ojo-no', 17)}</button>
      </div>${MFRejilla.BORDES.map((b) => `<div class="tirador t-${b}" data-tirador="${b}" title="Estirá para cambiar el tamaño" aria-hidden="true"></div>`).join('')}`;
  }
  function montarTablero(editando, hay) {
    if (E.tablero) { E.tablero.destruir(); E.tablero = null; }
    if (!hay || !window.MFRejilla) return;
    E.tablero = new MFRejilla.Tablero(document.getElementById('rejilla-resumen'), document.getElementById('lienzo-resumen'), {
      editable: editando,
      disposicion: (lim) => disposicionResumen(lim, editando ? E.borradorResumen && E.borradorResumen.cuadros : cuadrosGuardados()),
      minimos: minimoRecuadro,
      alCambiar: (layout) => {
        guardarEnBorrador(layout);
        clearTimeout(E.ajusteRecuadros);
        E.ajusteRecuadros = setTimeout(() => ajustarRecuadros(layout.map((c) => c.id)), 260);
      },
      alAjustar: (ids) => ajustarRecuadros(ids),
      nombre: nombreRecuadro,
      anunciar: (texto) => { const v = document.getElementById('rejilla-aviso'); if (v) v.textContent = texto; },
    });
    E.tablero.poner();
  }
  // Lo que se cambió en Personalizar (los ocultos guardan su último lugar para volver a él).
  function guardarEnBorrador(layout, ocultar) {
    if (!E.borradorResumen) return;
    const antes = E.borradorResumen.cuadros || [];
    const ocultos = antes.filter((c) => !c.visible && !layout.some((x) => x.id === c.id));
    E.borradorResumen.cuadros = layout.map(({ id, x, y, w, h }) => ({ id, x, y, w, h, visible: true }))
      .concat(ocultos, ocultar ? [{ ...ocultar, visible: false }] : []);
  }
  // Cuántas filas de una lista entran en su recuadro (null si entran todas).
  function capacidadLista(caja, filas, reservado) {
    if (!filas.length) return null;
    const alto = Math.max(...filas.map((f) => f.getBoundingClientRect().height));
    if (!alto) return null;
    const hueco = caja.matches('.tabla-caja') ? 0 : parseFloat(getComputedStyle(caja).rowGap) || 0;
    const entran = Math.max(1, Math.floor((caja.clientHeight - reservado + hueco + 0.5) / (alto + hueco)));
    return entran >= filas.length ? null : entran;
  }
  function filasDeLista(caja) {
    if (caja.matches('.tabla-caja')) return [...caja.querySelectorAll('tbody tr')];
    if (caja.matches('.lista-categorias')) return [...caja.querySelectorAll('.cat-fila')];
    return [...caja.children];
  }
  // Cada lista muestra las filas que entran en su recuadro; si sobra un poco de lugar, las reparte.
  function ajustarRecuadros(ids) {
    if (!E.cuerposResumen) return;
    const editando = Boolean(E.editandoResumen && E.borradorResumen);
    for (const id of ids || []) {
      const d = RECUADROS[id];
      const el = document.querySelector(`#lienzo-resumen [data-recuadro="${id}"]`);
      if (!d || !d.lista || !el) continue;
      const medida = `${Math.round(el.clientWidth)}x${Math.round(el.clientHeight)}`;
      if (el.dataset.ajustado === medida) continue;
      el.dataset.ajustado = medida;
      el.innerHTML = interiorRecuadro(id, Infinity, editando);
      let caja = el.querySelector(d.lista);
      if (!caja) continue;
      const cabeza = caja.querySelector('thead');
      const cap = capacidadLista(caja, filasDeLista(caja), cabeza ? cabeza.offsetHeight : 0);
      if (cap !== null) {
        el.innerHTML = interiorRecuadro(id, cap, editando);
        caja = el.querySelector(d.lista);
      }
      if (!caja || !caja.matches('.lista-categorias, .lista-vence')) continue;
      const filas = filasDeLista(caja);
      if (!filas.length) continue;
      const arriba = caja.getBoundingClientRect().top;
      const contenido = filas[filas.length - 1].getBoundingClientRect().bottom - arriba;
      const altoFila = filas[0].getBoundingClientRect().height;
      const sobra = caja.clientHeight - contenido;
      caja.classList.toggle('repartir', sobra > 0 && sobra / (filas.length + 1) <= altoFila * 1.5);
    }
  }
  // Nada se desplaza de costado solo (un recuadro enfocado o arrastrado no corre la pantalla).
  document.addEventListener('scroll', (ev) => {
    const t = ev.target === document ? document.scrollingElement : ev.target;
    if (!t || (!t.scrollLeft && !t.scrollTop)) return;
    const cs = getComputedStyle(t);
    if (t.scrollLeft && (t === document.scrollingElement || cs.overflowX === 'hidden' || cs.overflowX === 'clip')) t.scrollLeft = 0;
    if (t.scrollTop && t !== document.scrollingElement && t.closest && t.closest('.lienzo') && (cs.overflowY === 'hidden' || cs.overflowY === 'clip')) t.scrollTop = 0;
  }, true);
  function repintarEdicion() { E.reusarResumen = true; return render(); }

  // ============================================ PERSONALIZAR LAS DEMÁS PESTAÑAS (2.9)
  // Cada pestaña se dibuja como siempre; si la persona la personalizó (o la está personalizando),
  // sus recuadros pasan a la misma cuadrícula del Resumen: se mueven, se estiran y se ocultan.
  // En el celular van uno abajo del otro: solo se elige el orden y cuáles se ven.
  const NOMBRES_PEST = { movimientos: 'Movimientos', inversiones: 'Inversiones', vencimientos: 'Vencimientos', medios: 'Medios de pago',
    cotizaciones: 'Cotizaciones', presupuesto: 'Presupuesto', ajustes: 'Ajustes' };
  const SEL_RECUADRO = 'section.tarjeta, nav.tarjeta, aside.tarjeta, article.tarjeta, section.kpi, .tira';
  function idRecuadroPest(el, i) {
    if (el.dataset.recuadro) return el.dataset.recuadro;
    const base = el.id || el.getAttribute('aria-labelledby') || el.getAttribute('aria-label') || `r${i}`;
    return String(base).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  }
  function nombreRecuadroPest(el) {
    const ref = el.getAttribute('aria-labelledby');
    const t = (ref && document.getElementById(ref)) || el.querySelector('h2, h3, .kpi-etiqueta');
    const texto = (t && t.textContent) || el.getAttribute('aria-label') || 'Recuadro';
    return texto.replace(/\s+/g, ' ').trim().slice(0, 50);
  }
  // Los recuadros de la pantalla (sin los que están adentro de otro) y lo que queda fijo arriba.
  function recuadrosPest() {
    const todos = [...principal.querySelectorAll(SEL_RECUADRO)].filter((el) => !el.closest('.encabezado, .modal'));
    const sueltos = todos.filter((el) => !todos.some((o) => o !== el && o.contains(el)));
    const usados = new Set();
    sueltos.forEach((el, i) => {
      let id = idRecuadroPest(el, i);
      while (usados.has(id)) id += '-b';
      usados.add(id);
      el.dataset.recuadro = id;
    });
    return sueltos;
  }
  function configPest(ruta, celular) {
    const cfg = configActiva();
    const todo = celular ? cfg.pestCelular : cfg.pestanias;
    return todo && todo[ruta] ? todo[ruta] : null;
  }
  function minimoPest(id) {
    const el = document.querySelector(`#lienzo-pest [data-recuadro="${CSS.escape(id)}"]`);
    if (el && (el.matches('.kpi') || el.closest('.kpis'))) return { w: 200, h: 150 };
    if (el && el.matches('.tira')) return { w: 400, h: 130 };
    return { w: 260, h: 170 };
  }
  // La disposición de entrada: donde están ahora en la pantalla, pasado a la cuadrícula.
  function disposicionActual(recuadros, zona) {
    const z = zona.getBoundingClientRect();
    const W = z.width || 1;
    const H = Math.max(320, window.innerHeight - z.top - 24);
    const G = 22;
    const C = (W + G) / 60;
    const R = (H + G) / 60;
    return recuadros.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.recuadro, x: Math.round((r.left - z.left) / C), y: Math.max(0, Math.round((r.top - z.top) / R)),
        w: Math.max(1, Math.round((r.width + G) / C)), h: Math.max(1, Math.round((r.height + G) / R)) };
    });
  }
  function aplicarPersonalPest(ruta) {
    if (ruta === 'resumen' || !NOMBRES_PEST[ruta]) return;
    const header = principal.querySelector(':scope > .encabezado');
    if (!header) return;
    // botón Personalizar en el encabezado
    let acciones = header.querySelector(':scope > .acciones');
    if (!acciones) { acciones = document.createElement('div'); acciones.className = 'acciones'; header.appendChild(acciones); }
    if (!acciones.querySelector('[data-accion="pest-personalizar"]')) {
      acciones.insertAdjacentHTML('afterbegin', `<button type="button" class="boton sec" data-accion="pest-personalizar" aria-label="Personalizar ${esc(NOMBRES_PEST[ruta])}" title="Personalizar esta pestaña">${svg('ajustar', 19)}<span class="texto-ancho">Personalizar</span></button>`);
    }
    const celular = esCelular();
    const editando = !celular && E.editandoPest && E.editandoPest.ruta === ruta;
    const guardado = configPest(ruta, celular);
    if (!editando && !guardado) return;
    const recuadros = recuadrosPest();
    if (!recuadros.length) return;
    // lo que no es recuadro (filtros, avisos) queda arriba, en su orden
    const zona = document.createElement('div');
    const hijos = [...principal.children].filter((h) => h !== header);
    const fijos = hijos.filter((h) => !recuadros.some((r) => h === r || h.contains(r)));
    const antes = editando && !E.editandoPest.cuadros ? disposicionActual(recuadros, hijos.find((h) => !fijos.includes(h)) || principal) : null;
    if (celular) {
      const orden = guardado.map((c) => c.id);
      const pila = document.createElement('div');
      pila.className = 'pila-pest desplazable';
      const lista = recuadros.slice().sort((a, b) => {
        const ia = orden.indexOf(a.dataset.recuadro); const ib = orden.indexOf(b.dataset.recuadro);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
      lista.forEach((el) => {
        const c = guardado.find((x) => x.id === el.dataset.recuadro);
        if (!c || c.visible) pila.appendChild(el);
      });
      hijos.forEach((h) => { if (!fijos.includes(h) && !recuadros.includes(h) && h.isConnected && h.parentNode === principal) h.remove(); });
      recuadros.forEach((el) => { if (el.parentNode === principal) el.remove(); });
      principal.appendChild(pila);
      principal.classList.add('pest-personal');
      return;
    }
    if (editando && !E.editandoPest.cuadros) E.editandoPest.cuadros = antes.map((c) => ({ ...c, visible: true }));
    const cuadros = editando ? E.editandoPest.cuadros : guardado.cuadros || [];
    const visibles = recuadros.filter((el) => {
      const c = cuadros.find((x) => x.id === el.dataset.recuadro);
      return !c || c.visible;
    });
    zona.className = 'rejilla-resumen';
    zona.id = 'rejilla-pest';
    const lienzo = document.createElement('div');
    lienzo.className = 'lienzo';
    lienzo.id = 'lienzo-pest';
    visibles.forEach((el) => {
      el.classList.add('recuadro');
      if (editando) {
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-roledescription', 'recuadro movible');
        el.insertAdjacentHTML('beforeend', `<div class="editor-rec"><span class="agarre" title="Arrastrá para mover" aria-hidden="true">${svg('agarre', 18, 2.6)}</span>
          <button type="button" class="boton-icono" data-accion="pest-ocultar" data-id="${esc(el.dataset.recuadro)}" aria-label="Ocultar ${esc(nombreRecuadroPest(el))}" title="Ocultar">${svg('ojo-no', 17)}</button></div>${MFRejilla.BORDES.map((b) => `<div class="tirador t-${b}" data-tirador="${b}" aria-hidden="true"></div>`).join('')}`);
      }
      lienzo.appendChild(el);
    });
    zona.appendChild(lienzo);
    const nombres = {};
    recuadros.forEach((el) => { nombres[el.dataset.recuadro] = nombreRecuadroPest(el); });
    E.nombresPest = nombres;
    hijos.forEach((h) => { if (!fijos.includes(h) && !recuadros.includes(h) && h.isConnected && h.parentNode === principal) h.remove(); });
    if (editando) {
      const ocultos = cuadros.filter((c) => !c.visible && nombres[c.id]);
      const barra = document.createElement('div');
      barra.className = 'barra-edicion-pest';
      barra.innerHTML = `<span class="texto-sec edicion-ayuda">Arrastrá un recuadro para moverlo. Estirá un borde o una esquina para cambiarle el tamaño.</span>
        ${ocultos.length ? `<div class="ocultos-barra" role="group" aria-label="Recuadros ocultos"><span class="texto-sec">Ocultos:</span>${ocultos.map((c) => `<button type="button" class="boton chico sec" data-accion="pest-mostrar" data-id="${esc(c.id)}">${svg('ojo', 17)}${esc(nombres[c.id])}</button>`).join('')}</div>` : ''}
        <div class="acciones"><button type="button" class="boton texto" data-accion="pest-restablecer">Volver al original</button>
        <button type="button" class="boton sec" data-accion="pest-cancelar">Cancelar</button>
        <button type="button" class="boton" data-accion="pest-listo">${svg('check', 18, 2.2)}Listo</button></div>`;
      header.appendChild(barra);
      principal.classList.add('editando');
    }
    recuadros.forEach((el) => { if (el.parentNode === principal) el.remove(); });
    principal.appendChild(zona);
    principal.classList.add('pest-personal');
    if (E.tableroPest) E.tableroPest.destruir();
    E.tableroPest = new MFRejilla.Tablero(zona, lienzo, {
      editable: editando,
      disposicion: () => cuadros.filter((c) => c.visible && nombres[c.id]).map(({ id, x, y, w, h }) => ({ id, x, y, w, h }))
        .concat(visibles.filter((el) => !cuadros.some((c) => c.id === el.dataset.recuadro)).map((el, i) => ({ id: el.dataset.recuadro, x: 0, y: 1000 + i * 20, w: 30, h: 20 }))),
      minimos: minimoPest,
      alCambiar: (layout) => {
        if (!E.editandoPest) return;
        const ocultos = E.editandoPest.cuadros.filter((c) => !c.visible && !layout.some((x) => x.id === c.id));
        E.editandoPest.cuadros = layout.map(({ id, x, y, w, h }) => ({ id, x, y, w, h, visible: true })).concat(ocultos);
      },
      nombre: (id) => nombres[id] || id,
      anunciar: () => {},
    });
    E.tableroPest.poner();
  }
  function abrirPersonalizarPestCelular(ruta) {
    const recuadros = recuadrosPest();
    const guardado = configPest(ruta, true);
    const nombres = {};
    recuadros.forEach((el) => { nombres[el.dataset.recuadro] = nombreRecuadroPest(el); });
    const original = recuadros.map((el) => ({ id: el.dataset.recuadro, visible: true }));
    const actual = guardado ? guardado.filter((c) => nombres[c.id]).concat(original.filter((c) => !guardado.some((g) => g.id === c.id))) : original;
    const fila = (c) => `<li class="pc-fila" data-id="${esc(c.id)}">
        <label class="pc-ver"><input type="checkbox" ${c.visible ? 'checked' : ''} aria-label="Mostrar ${esc(nombres[c.id])}"><span>${esc(nombres[c.id])}</span></label>
        <button type="button" class="boton-icono" data-mover="-1" aria-label="Subir">${svg('flecha-arriba', 18)}</button>
        <button type="button" class="boton-icono" data-mover="1" aria-label="Bajar">${svg('flecha-abajo', 18)}</button></li>`;
    abrirModal({
      titulo: `Personalizar ${NOMBRES_PEST[ruta]}`, clase: 'chico hoja-personalizar',
      cuerpo: `<ul class="pc-lista">${actual.map(fila).join('')}</ul>`,
      pie: `<button type="button" class="boton texto" data-pc-original>Volver al original</button><span class="espacio"></span>
        <button type="submit" class="boton">${svg('check', 18, 2.2)}Listo</button>`,
      alAbrir: (form) => {
        const ul = form.querySelector('.pc-lista');
        form.addEventListener('click', (ev) => {
          const mover = ev.target.closest('[data-mover]');
          if (mover) {
            const li = mover.closest('.pc-fila');
            if (mover.dataset.mover === '-1' && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling);
            else if (mover.dataset.mover === '1' && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li);
            mover.focus();
            return;
          }
          if (ev.target.closest('[data-pc-original]')) ul.innerHTML = original.map(fila).join('');
        });
      },
      alGuardar: async (form) => {
        const cuadros = [...form.querySelectorAll('.pc-fila')].map((li) => ({ id: li.dataset.id, visible: li.querySelector('input').checked }));
        const perfil = perfilActivo();
        if (perfil) {
          perfil.config.pestCelular = { ...(perfil.config.pestCelular || {}) };
          if (cuadros.every((c, i) => c.visible && original[i] && original[i].id === c.id)) delete perfil.config.pestCelular[ruta];
          else perfil.config.pestCelular[ruta] = cuadros;
        }
        cerrarModal(true);
        await render();
        await guardarApariencia(true);
        toast('Listo: la pestaña quedó como la armaste');
      },
    });
  }

  // App de Android: pedir el permiso para leer las notificaciones de bancos y tarjetas
  function estadoAndroid() {
    const A = window.MFAndroid;
    if (!A || !A.estadoAvisos) return null;
    try { return JSON.parse(A.estadoAvisos()); } catch (e) { return null; }
  }
  function avisoAndroid() {
    const e = estadoAndroid();
    let cerrado = false;
    try { cerrado = localStorage.getItem('mf-aviso-android') === '1'; } catch (x) { /* nada */ }
    if (!e || e.permiso || cerrado) return '';
    return `<div class="aviso" role="status">${svg('campana', 22)}<div class="aviso-cuerpo"><div class="aviso-linea">
        <span><strong>Avisos del banco:</strong> dale permiso a la app para que anote sola tus compras.</span>
        <button type="button" class="enlace" data-accion="avisos-permiso">Dar permiso</button></div></div>
      <button type="button" class="boton-icono" data-accion="cerrar-aviso-android" aria-label="Ocultar aviso">${svg('x', 18, 2)}</button></div>`;
  }
  // Apps de las que se leen avisos (mismas claves que LectorAvisos.java y avisos.py)
  const APPS_AVISOS = [['prex', 'Prex'], ['brou', 'BROU'], ['itau', 'Itaú'], ['santander', 'Santander'], ['bbva', 'BBVA'], ['scotiabank', 'Scotiabank'], ['hsbc', 'HSBC'], ['heritage', 'Heritage'], ['citi', 'Citi'], ['bna', 'Banco Nación'], ['bhu', 'BHU'], ['bandes', 'Bandes'], ['oca', 'OCA'], ['cabal', 'Cabal'], ['creditel', 'Creditel'], ['anda', 'ANDA'], ['passcard', 'Passcard'], ['creditosdirectos', 'Créditos Directos'], ['pronto', 'Pronto!'], ['clubdeleste', 'Club del Este'], ['lider', 'Lider'], ['diners', 'Diners Club'], ['amex', 'American Express'], ['fucac', 'Fucac'], ['mercadopago', 'Mercado Pago'], ['midinero', 'Midinero'], ['wallet', 'Google Wallet'], ['samsung', 'Samsung Wallet']];
  // Apps elegidas: en el celular manda lo que tiene Android; en la PC, el ajuste compartido por la nube
  function appsAvisosElegidas() {
    const e = estadoAndroid();
    if (e && e.apps && window.MFAndroid && window.MFAndroid.ponerAppAvisos) {
      return new Set(Object.keys(e.apps).filter((k) => e.apps[k] === true));
    }
    const v = (E.base && E.base.ajustes && E.base.ajustes.avisos_apps) || '';
    return new Set(v && v !== '-' ? v.split(',') : []);
  }
  function guardarAppsAvisos(activas) {
    const v = [...activas].sort().join(',') || '-';
    if (E.base && E.base.ajustes) E.base.ajustes.avisos_apps = v;
    return api('PUT', '/ajustes', { avisos_apps: v }).catch(() => {});
  }
  // En el celular: aplica lo elegido desde la PC; la primera vez sube lo que ya tenía el celular
  function sincronizarAppsAvisos(est) {
    const A = window.MFAndroid;
    const e = estadoAndroid();
    if (!A || !A.ponerAppAvisos || !e || !e.apps || !est || !est.ajustes) return;
    const actuales = new Set(Object.keys(e.apps).filter((k) => e.apps[k] === true));
    const v = est.ajustes.avisos_apps || '';
    if (!v) { if (actuales.size) guardarAppsAvisos(actuales); return; }
    const quiero = new Set(v === '-' ? [] : v.split(','));
    APPS_AVISOS.forEach(([k]) => {
      if (quiero.has(k) !== actuales.has(k)) { try { A.ponerAppAvisos(k, quiero.has(k)); } catch (x) { /* nada */ } }
    });
  }
  function seccionAvisosPC() {
    const elegidas = appsAvisosElegidas();
    const agregadas = APPS_AVISOS.filter(([k]) => elegidas.has(k)).sort((a, b) => a[1].localeCompare(b[1], 'es'));
    return `<section class="tarjeta pila con-ayuda" aria-labelledby="a-avisos-banco" style="grid-column:1/-1">
      <div class="tarjeta-cabeza"><div class="tarjeta-titulos"><h2 id="a-avisos-banco">Avisos de bancos y tarjetas</h2><span class="sub">El celular lee los avisos de estas apps</span></div></div>
      <div class="chips-cat" aria-label="Apps de las que se leen avisos">${agregadas.length
        ? agregadas.map(([, n]) => `<button type="button" data-accion="avisos-elegir" aria-pressed="true">${esc(n)}</button>`).join('')
        : '<span class="texto-apagado">Todavía no agregaste ninguna app.</span>'}</div>
      <div class="acciones" style="justify-content:flex-start"><button type="button" class="boton sec" data-accion="avisos-elegir">${svg('mas', 18, 2.2)}Agregar o quitar apps</button></div>
      ${ayuda('avisos-android')}
    </section>`;
  }
  function seccionAvisosAndroid() {
    const e = estadoAndroid();
    if (!e) return seccionAvisosPC();
    const chip = e.permiso ? (e.registrado ? '<span class="chip verde">Activo</span>' : '<span class="chip ambar">Conectando…</span>')
      : '<span class="chip ambar">Falta permiso</span>';
    const linea = e.ultimo_detectado
      ? `Último aviso: ${esc(e.ultimo_app || '')} · ${esc(hace(e.ultimo_detectado / 1000))}${e.pendientes ? ` · ${e.pendientes} por enviar` : ''}`
      : 'Todavía no llegó ningún aviso.';
    // Las apps agregadas; el resto se agrega desde la lista completa (botón)
    const puede = e.apps && window.MFAndroid && window.MFAndroid.ponerAppAvisos;
    const agregadas = puede ? APPS_AVISOS.filter(([k]) => e.apps[k] === true).sort((a, b) => a[1].localeCompare(b[1], 'es')) : [];
    const apps = puede ? `<div class="chips-cat" aria-label="Apps de las que se leen avisos">${agregadas.length
        ? agregadas.map(([, n]) => `<button type="button" data-accion="avisos-elegir" aria-pressed="true">${esc(n)}</button>`).join('')
        : '<span class="texto-apagado">Todavía no agregaste ninguna app.</span>'}</div>
      <div class="acciones" style="justify-content:flex-start"><button type="button" class="boton sec" data-accion="avisos-elegir">${svg('mas', 18, 2.2)}Agregar o quitar apps</button></div>`
      : '';
    return `<section class="tarjeta pila con-ayuda" aria-labelledby="a-avisos-banco" style="grid-column:1/-1">
      <div class="tarjeta-cabeza"><div class="tarjeta-titulos"><h2 id="a-avisos-banco">Avisos de bancos y tarjetas</h2></div>${chip}</div>
      ${e.permiso ? `<span>${linea}</span>${apps}` : `<div class="acciones" style="justify-content:flex-start;flex-wrap:wrap">
        <button type="button" class="boton" data-accion="avisos-permiso">${svg('campana', 18)}Dar permiso</button>
        <button type="button" class="boton texto" data-accion="avisos-restringido">Dice "ajuste restringido"</button></div>`}
      ${ayuda('avisos-android')}
    </section>`;
  }

  function htmlAvisos(alertas) {
    const lineas = alertas.slice(0, 3).map((a) => {
      if (a.tipo === 'inversion') {
        if (a.dias < 0) {
          return `<div class="aviso-linea"><span><strong>${esc(a.titulo)}</strong> venció el ${esc(fechaCorta(a.fecha))}.</span>
            <button type="button" class="enlace" data-accion="cerrar-inv" data-id="${a.inversion_id}">Marcar como cobrada</button></div>`;
        }
        return `<div class="aviso-linea"><span><strong>${esc(a.titulo)}</strong> vence ${esc(textoDias(a.dias))} (${esc(fechaCorta(a.fecha))}) · cobrás ${esc(dinero(a.monto, a.moneda))}</span></div>`;
      }
      if (a.tipo === 'manual') {
        return `<div class="aviso-linea"><span><strong>${esc(a.titulo)}</strong> ${a.dias < 0 ? 'venció' : esc(textoDias(a.dias))} (${esc(fechaCorta(a.fecha))})${a.monto ? ` · ${a.subtipo === 'cobro' ? 'cobrás' : 'pagás'} ${esc(dinero(a.monto, a.moneda))}` : ''}</span>
          <a class="enlace" href="#/vencimientos">Ver</a></div>`;
      }
      return `<div class="aviso-linea"><span><strong>Pago de ${esc(a.titulo)}${a.ultimos4 ? ' ••' + esc(a.ultimos4) : ''}</strong> ${esc(textoDias(a.dias))} (${esc(fechaCorta(a.fecha))})</span></div>`;
    }).join('');
    const mas = alertas.length > 3 ? `<div class="aviso-linea"><a class="enlace" href="#/vencimientos">y ${alertas.length - 3} más</a></div>` : '';
    return `<div class="aviso" role="status">${svg('campana', 22)}<div class="aviso-cuerpo">${lineas}${mas}</div>
      <button type="button" class="boton-icono" data-accion="cerrar-aviso" aria-label="Ocultar aviso">${svg('x', 18, 2)}</button></div>`;
  }

  function tarjetaGastosMes(r, cv, mon) {
    const porAnio = r.agrupar === 'anio';
    const vistaMes = (r.vista || 'mes') === 'mes';
    const serie = r.serie || r.meses.map((m) => ({ clave: m.mes, gastos: m.gastos, ingresos: m.ingresos }));
    const datos = serie.map((m) => ({ clave: m.clave, ing: cv(m.ingresos || 0) || 0, gas: cv(m.gastos) || 0 }));
    const pres = r.presupuesto && !porAnio ? cv(r.presupuesto) : null;
    const claveHoy = porAnio ? hoyIso().slice(0, 4) : mesActual();
    const nombreCol = (clave) => (porAnio ? clave : nombreMes(clave));
    const denso = datos.length > 6;
    const subtitulo = vistaMes ? 'Últimos 6 meses' : E.vista === 'todo' ? 'Desde que empezaste' : tituloPeriodo();
    const maximo = Math.max(...datos.map((d) => Math.max(d.ing, d.gas)), pres || 0);
    const leyendaPres = pres ? `<span><span class="trazo-pres" aria-hidden="true"></span>Presupuesto ${esc(dinero(pres, mon, { redondo: true }))}</span>` : '';
    const leyenda = `<div class="leyenda-ig">
        <span><i class="gas" aria-hidden="true"></i>Gastos</span>
        <span><i class="aho" aria-hidden="true"></i>Te sobró</span><span><i class="def" aria-hidden="true"></i>Gastaste de más</span>${leyendaPres}</div>`;
    const cabeza = `<div class="tarjeta-cabeza" style="margin-bottom:6px"><div class="tarjeta-titulos"><h2 id="t-meses">Ingresos y gastos por ${porAnio ? 'año' : 'mes'}</h2>
      ${maximo > 0 ? leyenda : ''}</div></div>`;
    if (maximo <= 0) {
      return cabeza + vacio('tendencia', 'Todavía no hay movimientos', 'Cuando registres tus ingresos y gastos, acá vas a ver mes a mes si te sobra o te falta.',
        '<button type="button" class="boton" data-accion="nuevo-mov">' + svg('mas', 19, 2.2) + 'Registrar gasto</button>') + '<span></span>';
    }
    const escala = maximo * 1.16;
    const ultimo = datos.length - 1;
    const pct = (v) => ((v / escala) * 100).toFixed(2);
    // la columna destacada: el mes elegido en la vista por mes; si no, el mes o el año en curso
    const esActual = (d, i) => (vistaMes ? i === ultimo : d.clave === claveHoy);
    const columnas = datos.map((d, i) => {
      const conIngresos = d.ing > 0;
      const dif = d.ing - d.gas;
      const nombre = nombreCol(d.clave) + (d.clave === claveHoy ? ' (en curso)' : '');
      let titulo = `${nombre}: ingresos ${dinero(d.ing, mon, { redondo: true })} · gastos ${dinero(d.gas, mon, { redondo: true })}`;
      titulo += conIngresos ? (dif >= 0 ? ` · te sobró ${dinero(dif, mon, { redondo: true })}` : ` · gastaste ${dinero(-dif, mon, { redondo: true })} de más`) : ' · sin ingresos registrados';
      // Una sola barra: en azul lo gastado (hasta lo que cobraste) y arriba la diferencia,
      // en verde si te sobró o en rojo si gastaste de más. Llega hasta lo mayor entre ingresos y gastos.
      const alto = conIngresos ? Math.max(d.ing, d.gas) : d.gas;
      const azul = conIngresos ? Math.min(d.ing, d.gas) : d.gas;
      let barra = '<div class="barra-ig vacia"></div>';
      if (alto > 0) {
        const extra = alto - azul;
        const claseExtra = dif >= 0 ? 'seg-ahorro' : 'seg-deficit';
        const arriba = extra > 0 ? `<div class="${claseExtra}${azul > 0 ? ' con-separador' : ''}" style="height:${((extra / alto) * 100).toFixed(2)}%"></div>` : '';
        barra = `<div class="barra-ig" style="height:${pct(alto)}%">${arriba}${azul > 0 ? '<div class="seg-gasto"></div>' : ''}</div>`;
      }
      const etiqueta = conIngresos && Math.abs(dif) >= 0.5
        ? `<span class="dif-etq ${dif >= 0 ? 'sube' : 'baja'}${esActual(d, i) ? ' actual' : ''}" style="bottom:calc(${pct(Math.max(d.ing, d.gas))}% + 6px)">${esc(denso ? dineroCorto(dif) : dinero(dif, mon, { signo: true, redondo: true }))}</span>` : '';
      return `<div class="columna" title="${esc(titulo)}"><div class="par">${etiqueta}${barra}</div></div>`;
    }).join('');
    let lineaPres = '';
    if (pres) lineaPres = `<div class="linea-presupuesto" style="bottom:${pct(pres)}%" aria-hidden="true"></div>`;
    const resumenTexto = datos.map((d) => {
      const dif = d.ing - d.gas;
      return `${nombreCol(d.clave)}: ingresos ${dinero(d.ing, mon, { redondo: true })}, gastos ${dinero(d.gas, mon, { redondo: true })}${d.ing > 0 ? (dif >= 0 ? `, sobró ${dinero(dif, mon, { redondo: true })}` : `, faltó ${dinero(-dif, mon, { redondo: true })}`) : ''}`;
    }).join('; ');
    const etiquetas = datos.map((d, i) => {
      const nombreCorto = porAnio ? d.clave : mayus(MESES_C[Number(d.clave.slice(5)) - 1]);
      const texto = nombreCorto + (d.clave === claveHoy ? '<span class="en-curso-txt"> · en curso</span>' : '');
      // En el celular, con muchas columnas, alcanza con la inicial del mes (o los dos últimos números del año)
      const letra = porAnio ? `'${d.clave.slice(2)}` : nombreCorto.slice(0, 1);
      return `<span class="${esActual(d, i) ? 'actual' : ''}"><span class="et-largo">${texto}</span><span class="et-corto">${esc(letra)}</span></span>`;
    }).join('');
    return `${cabeza}<div class="grafico-barras ig${denso ? ' denso' : ''}" role="img" aria-label="${esc(`Ingresos y gastos por ${porAnio ? 'año' : 'mes'}. ` + resumenTexto)}">${lineaPres}${columnas}</div>
      <div class="etiquetas-meses${denso ? ' denso' : ''}" aria-hidden="true">${etiquetas}</div>`;
  }

  function tarjetaCategorias(r, cv, mon, cap = Infinity) {
    const [, nm] = E.mes.split('-').map(Number);
    const cabeza = `<div class="tarjeta-cabeza"><div class="tarjeta-titulos"><h2 id="t-cat">En qué gastaste</h2>
</div>
      <a class="enlace" href="#/presupuesto">Presupuesto</a></div>`;
    let cats = (r.categorias || []).map((c) => ({ nombre: c.nombre, total: cv(c.total) || 0 }));
    if (!cats.length) return cabeza + vacio('torta', E.vista === 'mes' ? 'Sin gastos este mes' : 'Sin gastos en este período', 'Acá vas a ver en qué categorías se te va la plata.');
    // las que entran en el recuadro; el resto, juntas en "Otras categorías"
    const tope = Number.isFinite(cap) ? Math.max(2, cap) : cats.length;
    if (cats.length > tope) {
      const resto = cats.slice(tope - 1).reduce((s, c) => s + c.total, 0);
      cats = cats.slice(0, tope - 1).concat([{ nombre: 'Otras categorías', total: resto }]);
    }
    const max = Math.max(...cats.map((c) => c.total), 1);
    // nombre y monto en una línea, la barra finita abajo: así el nombre nunca se corta
    const filas = cats.map((c) => `<div class="cat-fila" style="--c:${dibujoCat(c.nombre === 'Otras categorías' ? 'Otros' : c.nombre)[0]}"><div class="cat-linea"><span class="nombre" title="${esc(c.nombre)}">${iconoCat(c.nombre === 'Otras categorías' ? 'Otros' : c.nombre)}${esc(c.nombre)}</span>
      <span class="valor">${esc(dinero(c.total, mon, { redondo: true }))}</span></div>
      <div class="cat-pista" aria-hidden="true"><div style="width:${Math.max(1, (c.total / max) * 100).toFixed(1)}%"></div></div></div>`).join('');
    return `${cabeza}<div class="lista-categorias">${filas}</div>`;
  }

  function tarjetaVencimientos(r, cap = Infinity) {
    const lista = (r.vencimientos || []).slice(0, Number.isFinite(cap) ? cap : undefined);
    const cabeza = '<h2 id="t-venc" style="margin:0;font-size:calc(17px * var(--letra));font-weight:600">Próximos vencimientos</h2>';
    if (!lista.length) {
      return cabeza + vacio('calendario', 'Nada por vencer', 'Cuando cargues plazos fijos o tarjetas de crédito, sus fechas aparecen acá.') +
        '<a class="enlace" href="#/vencimientos">Ver calendario completo</a>';
    }
    const items = lista.map((v) => `<div class="vence-item">${fechaBloque(v.fecha)}
      <div class="vence-texto"><span class="titulo">${esc(tituloVencimiento(v))}</span><span class="detalle">${esc(detalleVencimiento(v))}</span></div>
      ${chipDias(v.dias, undefined, v.tipo)}</div>`).join('');
    return `${cabeza}<div class="lista-vence">${items}</div><a class="enlace" href="#/vencimientos">Ver calendario completo</a>`;
  }

  function tarjetaUltimos(r, cap = Infinity) {
    const cabeza = `<div class="tarjeta-cabeza"><h2 id="t-mov">Últimos movimientos</h2><a class="enlace" href="#/movimientos">Ver todos</a></div>`;
    if (!r.ultimos.length) {
      const texto = r.hay_movimientos ? `No hay movimientos ${textoPeriodo()}.` : 'Registrá tu primer gasto: tocá el botón o apretá la tecla N.';
      return cabeza + vacio('lista', r.hay_movimientos ? (E.vista === 'mes' ? 'Mes sin movimientos' : 'Sin movimientos en este período') : 'Todavía no registraste nada', esc(texto),
        `<button type="button" class="boton" data-accion="nuevo-mov">${svg('mas', 19, 2.2)}Registrar gasto</button>`);
    }
    const filas = r.ultimos.slice(0, Number.isFinite(cap) ? cap : undefined).map((m) => {
      const origen = ORIGENES[m.origen] || ORIGENES.manual;
      const revisar = m.estado === 'revisar' ? '<span class="chip ambar chico">Por revisar</span>' : '';
      return `<tr class="clic" data-accion="ver-mov" data-id="${m.id}" data-fecha="${esc(m.fecha)}">
        <td><div class="detalle-celda">${circuloMov(m, origen)}<span class="titulo"><span class="corta" title="${esc(descripcionMov(m))}">${esc(descripcionMov(m))}</span>${revisar}</span></div></td>
        <td class="sec col-origen">${esc(origen.texto)}</td>
        <td class="col-cat">${celdaCategoria(m)}</td>
        <td class="sec nw col-medio">${esc(medioDeMov(m) || '—')}</td>
        <td class="sec nw col-fecha">${esc(fechaCorta(m.fecha))}<span class="col-hora">${m.hora ? ' · ' + esc(m.hora) : ''}</span></td>
        ${cajaMonto(m)}</tr>`;
    }).join('');
    // en recuadros angostos se dejan de mostrar algunas columnas (ver estilos: .col-…)
    return `${cabeza}<div class="tabla-caja"><table class="tabla borde-0 tabla-ultimos">
      <thead><tr><th scope="col">Detalle</th><th scope="col" class="col-origen">Cómo se cargó</th><th scope="col" class="col-cat">Categoría</th><th scope="col" class="col-medio">Medio de pago</th><th scope="col" class="col-fecha">Fecha</th><th scope="col" class="der">Monto</th></tr></thead>
      <tbody>${filas}</tbody></table></div>`;
  }

  function tarjetaMisInversiones(inv, cap = Infinity) {
    const cabeza = `<div class="tarjeta-cabeza"><h2 id="t-inv">Mis inversiones</h2><a class="enlace" href="#/inversiones">Ver detalle</a></div>`;
    if (!inv.totales.cantidad) {
      return cabeza + vacio('tendencia', 'Sin inversiones todavía', 'Cargá tus plazos fijos, letras, bonos, ETFs o cripto y seguí cuánto rinden.',
        `<button type="button" class="boton" data-accion="nueva-inv">${svg('mas', 19, 2.2)}Agregar inversión</button>`);
    }
    // igual que "En qué gastaste": nombre y monto arriba, una barra finita abajo con el color de su tipo
    // (lo que pesa en el total) y, a la derecha de la barra, cuánto rindió
    const filas = inv.items.slice(0, Number.isFinite(cap) ? cap : undefined).map((i) => `<div class="cat-fila inv-barra" style="--c:${i.color}">
      <div class="cat-linea"><span class="nombre" title="${esc(i.nombre)}">${esc(i.nombre)}</span><span class="valor">${esc(dinero(i.valor_actual, i.moneda_valor, { redondo: Math.abs(i.valor_actual) >= 1000 }))}</span></div>
      <div class="inv-barra-pie"><div class="cat-pista" aria-hidden="true" title="${esc(porcentaje(i.peso_pct || 0, false, 1))} de tus inversiones"><div style="width:${Math.max(1, i.peso_pct || 0).toFixed(1)}%"></div></div>
        <span class="inv-peso" title="Parte del total de tus inversiones">${esc(porcentaje(i.peso_pct || 0, false, 0))}</span><span title="Cuánto rindió">${delta(i.rend_pct, porcentaje(i.rend_pct, true))}</span></div></div>`).join('');
    return `${cabeza}<div class="lista-inv con-barras">${filas}</div>`;
  }

  // ========================================================== MOVIMIENTOS
  async function paginaMovimientos(id) {
    const datos = await api('GET', `/movimientos?${qPeriodo()}`);
    if (!vigente(id)) return;
    E.datos.movs = datos;
    const tasa = datos.tasa_usd;
    if (E.moneda === 'USD' && !tasa) E.moneda = 'UYU';
    const cats = E.base.categorias.filter((c) => c.activa || datos.items.some((m) => m.categoria_id === c.id));
    const medios = E.base.medios.filter((m) => m.activo || datos.items.some((x) => x.medio_id === m.id || x.medio_destino_id === m.id) || String(E.filtros.medio) === String(m.id));
    const chip = (valor, texto, icono) => `<button type="button" data-accion="filtro-origen" data-valor="${valor}" aria-pressed="${E.filtros.origen === valor}">${icono ? svg(icono, 16) : ''}${texto}</button>`;
    principal.className = 'principal p-movimientos';
    principal.innerHTML = `
      <header class="encabezado">
        <div class="encabezado-texto"><span class="encabezado-sub">${esc(tituloPeriodo())}</span><h1>Movimientos</h1></div>
        <div class="acciones">
          ${selectorPeriodo()}
          <label class="buscador">${svg('buscar', 19)}<span class="oculto-visual">Buscar movimientos</span>
            <input type="search" id="mov-buscar" data-cambio="buscar" placeholder="Buscar por detalle, nota o monto" value="${esc(E.filtros.q)}"></label>
          ${selectorMoneda(E.moneda, 'moneda', tasa)}
          <button type="button" class="boton" data-accion="nuevo-mov">${svg('mas', 19, 2.2)}Registrar gasto</button>
        </div>
      </header>
      <div class="tira con-ayuda" id="mov-tira"></div>
      <div class="filtros">
        <div class="chips-filtro" role="group" aria-label="Cómo se cargó">
          ${chip('todos', 'Todos')}${chip('revisar', 'Por revisar')}${chip('manual', 'Manual', 'lapiz')}${chip('correo', 'Mail del banco', 'sobre')}${chip('whatsapp', 'Mensaje', 'chat')}${chip('audio', 'Audio', 'mic')}${chip('aviso', 'Aviso del banco', 'campana')}
        </div>
        <div class="filtros-der">
          <label class="filtro-select">Cómo se cargó
            <select data-cambio="filtro-origen"><option value="todos"${E.filtros.origen === 'todos' ? ' selected' : ''}>Todos</option><option value="revisar"${E.filtros.origen === 'revisar' ? ' selected' : ''}>Por revisar</option><option value="manual"${E.filtros.origen === 'manual' ? ' selected' : ''}>Manual</option><option value="correo"${E.filtros.origen === 'correo' ? ' selected' : ''}>Mail del banco</option><option value="whatsapp"${E.filtros.origen === 'whatsapp' ? ' selected' : ''}>Mensaje</option><option value="audio"${E.filtros.origen === 'audio' ? ' selected' : ''}>Audio</option><option value="aviso"${E.filtros.origen === 'aviso' ? ' selected' : ''}>Aviso del banco</option></select></label>
          <label class="filtro-select">Tipo
            <select data-cambio="filtro-tipo"><option value="">Todos</option><option value="gasto"${E.filtros.tipo === 'gasto' ? ' selected' : ''}>Gastos</option><option value="ingreso"${E.filtros.tipo === 'ingreso' ? ' selected' : ''}>Ingresos</option><option value="transferencia"${E.filtros.tipo === 'transferencia' ? ' selected' : ''}>Entre mis cuentas</option></select></label>
          <label class="filtro-select">Categoría
            <select data-cambio="filtro-categoria"><option value="">Todas</option>${cats.map((c) => `<option value="${c.id}"${String(E.filtros.categoria) === String(c.id) ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('')}<option value="sin"${E.filtros.categoria === 'sin' ? ' selected' : ''}>Sin categoría</option></select></label>
          <label class="filtro-select">Medio de pago
            <select data-cambio="filtro-medio"><option value="">Todos</option>${medios.map((m) => `<option value="${m.id}"${String(E.filtros.medio) === String(m.id) ? ' selected' : ''}>${esc(nombreMedio(m))}</option>`).join('')}<option value="sin"${E.filtros.medio === 'sin' ? ' selected' : ''}>Sin medio de pago</option></select></label>
        </div>
      </div>
      <div class="dos-columnas">
        <section class="tarjeta sin-relleno con-ayuda" aria-label="Lista de movimientos" style="display:grid;grid-template-rows:minmax(0,1fr)">
          <div class="tabla-caja" id="mov-tabla"></div>${ayuda('mov-lista')}
        </section>
        <aside class="tarjeta detalle-panel con-ayuda" id="mov-detalle" aria-label="Detalle del movimiento"></aside>
      </div>`;
    pintarMovimientos();
  }

  function filtrarMovimientos(items) {
    const f = E.filtros;
    const q = f.q.trim().toLowerCase();
    const qNum = parseMonto(q);
    return items.filter((m) => {
      if (f.origen === 'revisar') { if (m.estado !== 'revisar') return false; }
      else if (f.origen !== 'todos' && m.origen !== f.origen) return false;
      if (f.tipo && m.tipo !== f.tipo) return false;
      if (f.categoria === 'sin' && m.categoria_id) return false;
      if (f.categoria && f.categoria !== 'sin' && String(m.categoria_id) !== String(f.categoria)) return false;
      if (f.medio === 'sin' && m.medio_id) return false;
      if (f.medio && f.medio !== 'sin' && String(m.medio_id) !== String(f.medio) && String(m.medio_destino_id) !== String(f.medio)) return false;
      if (q) {
        const texto = `${m.descripcion} ${m.nota || ''} ${m.categoria_nombre || ''} ${m.medio_nombre || ''}`.toLowerCase();
        const coincideNumero = !Number.isNaN(qNum) && Math.abs(m.monto - qNum) < 0.01;
        if (!texto.includes(q) && !coincideNumero) return false;
      }
      return true;
    });
  }

  function pintarMovimientos() {
    const datos = E.datos.movs;
    if (!datos) return;
    const tasa = datos.tasa_usd;
    const mon = E.moneda;
    const enUyu = (m) => (m.moneda === 'UYU' ? m.monto : tasa ? m.monto * tasa : 0);
    const cv = (v) => convertir(v, 'UYU', mon, tasa);
    const items = filtrarMovimientos(datos.items);
    let gastos = 0, ingresos = 0, revisar = 0;
    items.forEach((m) => { if (m.tipo === 'gasto') gastos += enUyu(m); else if (m.tipo === 'ingreso') ingresos += enUyu(m); if (m.estado === 'revisar') revisar += 1; });
    const tira = document.getElementById('mov-tira');
    const tabla = document.getElementById('mov-tabla');
    const detalle = document.getElementById('mov-detalle');
    if (!tira || !tabla || !detalle) return;
    tira.innerHTML = `
      <div><span class="etq">Movimientos</span><span class="val">${items.length}</span>${ayuda('mov-tira')}</div>
      <div><span class="etq">Gastos</span><span class="val">${esc(dinero(-cv(gastos), mon, { redondo: true }))}</span></div>
      <div><span class="etq">Ingresos</span><span class="val ingreso">${esc(dinero(cv(ingresos), mon, { signo: true, redondo: true }))}</span></div>
      <div><span class="etq">${E.vista === 'mes' ? 'Balance del mes' : E.vista === 'anio' ? 'Balance del año' : 'Balance del período'}</span><span class="val">${esc(dinero(cv(ingresos - gastos), mon, { signo: true, redondo: true }))}</span></div>
      <div><span class="etq">Por revisar</span><span class="val">${revisar}${revisar ? '<button type="button" class="chip ambar" style="font-family:var(--fuente);border:0;cursor:pointer" data-accion="filtro-origen" data-valor="revisar">Ver cuáles</button>' : ''}</span></div>`;

    document.querySelectorAll('[data-accion="filtro-origen"]').forEach((b) => b.setAttribute('aria-pressed', String(E.filtros.origen === b.dataset.valor)));
    const selOrigen = document.querySelector('select[data-cambio="filtro-origen"]');
    if (selOrigen) selOrigen.value = E.filtros.origen;

    if (!items.length) {
      const hayFiltros = E.filtros.origen !== 'todos' || E.filtros.categoria || E.filtros.medio || E.filtros.q || E.filtros.tipo;
      tabla.innerHTML = hayFiltros
        ? vacio('buscar', 'Ningún movimiento coincide', 'Probá con otra búsqueda o sacá los filtros.', '<button type="button" class="boton sec" data-accion="limpiar-filtros">Limpiar filtros</button>')
        : vacio('lista', `No hay movimientos ${textoPeriodo()}`, 'Registrá un gasto o un ingreso para empezar.',
          `<button type="button" class="boton" data-accion="nuevo-mov">${svg('mas', 19, 2.2)}Registrar gasto</button>`);
      detalle.innerHTML = vacio('lista', 'Sin selección', 'Cuando haya movimientos, elegí uno para ver el detalle.') + ayuda('mov-detalle');
      return;
    }
    if (!items.some((m) => m.id === E.movSel)) E.movSel = items[0].id;
    // agrupar por día
    const grupos = [];
    items.forEach((m) => {
      let g = grupos[grupos.length - 1];
      if (!g || g.fecha !== m.fecha) { g = { fecha: m.fecha, items: [], neto: 0 }; grupos.push(g); }
      g.items.push(m);
      g.neto += m.tipo === 'gasto' ? -enUyu(m) : m.tipo === 'ingreso' ? enUyu(m) : 0;
    });
    // en las vistas de más de un mes, cada mes arranca con su nombre y su balance
    const porMes = {};
    if (E.vista !== 'mes') grupos.forEach((g) => { const k = g.fecha.slice(0, 7); porMes[k] = (porMes[k] || 0) + g.neto; });
    const anioHoy = hoyIso().slice(0, 4);
    const filas = grupos.map((g, i) => {
      const k = g.fecha.slice(0, 7);
      const separador = E.vista !== 'mes' && (i === 0 || grupos[i - 1].fecha.slice(0, 7) !== k)
        ? `<tr class="mes-sep"><th scope="rowgroup" colspan="5" style="text-align:left">${esc(nombreMes(k))}</th><td class="der">${esc(dinero(cv(porMes[k]), mon, { signo: true }))}</td></tr>` : '';
      const dia = fechaLarga(g.fecha) + (g.fecha.slice(0, 4) !== anioHoy ? ` de ${g.fecha.slice(0, 4)}` : '');
      const cabeza = `${separador}<tr class="dia"><th scope="rowgroup" colspan="5" style="text-align:left">${esc(dia)}</th><td class="der">${esc(dinero(cv(g.neto), mon, { signo: true }))}</td></tr>`;
      const cuerpo = g.items.map((m) => {
        const origen = ORIGENES[m.origen] || ORIGENES.manual;
        const sel = m.id === E.movSel;
        const revisarChip = m.estado === 'revisar' ? '<span class="chip ambar chico">Por revisar</span>' : '';
        return `<tr class="clic${sel ? ' seleccionada' : ''}" data-accion="sel-mov" data-id="${m.id}">
          <td><div class="detalle-celda">${circuloMov(m, origen)}<span class="titulo">${esc(descripcionMov(m))}${revisarChip}</span></div></td>
          <td class="sec">${esc(origen.texto)}</td>
          <td>${celdaCategoria(m)}</td>
          <td class="sec nw">${esc(medioDeMov(m) || '—')}</td>
          <td class="sec nw">${esc(m.hora || '')}</td>
          ${cajaMonto(m)}</tr>`;
      }).join('');
      return cabeza + cuerpo;
    }).join('');
    tabla.innerHTML = `<table class="tabla borde-24" style="min-width:820px">
      <thead><tr><th scope="col">Detalle</th><th scope="col">Cómo se cargó</th><th scope="col">Categoría</th><th scope="col">Medio de pago</th><th scope="col">Hora</th><th scope="col" class="der">Monto</th></tr></thead>
      <tbody>${filas}</tbody></table>`;
    pintarDetalle(items.find((m) => m.id === E.movSel));
  }

  function pintarDetalle(m) {
    const panel = document.getElementById('mov-detalle');
    if (!panel || !m) return;
    const origen = ORIGENES[m.origen] || ORIGENES.manual;
    const creado = m.creado_en ? `${fechaNumerica(m.creado_en)} a las ${m.creado_en.slice(11, 16)}` : '';
    const chips = [
      `<span class="chip ${m.tipo === 'ingreso' ? 'verde' : m.tipo === 'transferencia' ? 'azul' : 'gris'}">${esc(TIPOS_MOV[m.tipo] || 'Gasto')}</span>`,
      m.estado === 'revisar' ? '<span class="chip ambar">Por revisar</span>' : '',
    ].join('');
    const ayudaRevisar = m.estado === 'revisar' && m.origen === 'correo'
      ? `<div class="bloque-gris" style="display:block;font-size:calc(14px * var(--letra));line-height:1.5">Llegó solo desde el mail del banco. Revisá que esté bien y confirmalo.
          ${m.tipo !== 'transferencia' ? 'Si fue un pase a otra cuenta tuya (por ejemplo a tu Prex), tocá <strong>Es entre mis cuentas</strong>: no se va a sumar a tus gastos.' : ''}
          ${m.clave_regla ? 'Lo que elijas se recuerda para los próximos iguales.' : ''}</div>`
      : m.estado === 'revisar' && m.origen === 'whatsapp'
        ? `<div class="bloque-gris" style="display:block;font-size:calc(14px * var(--letra));line-height:1.5">Llegó por WhatsApp y no estaba seguro de la categoría o del monto. Revisalo y confirmalo.
          ${m.clave_regla ? 'La próxima vez que escribas algo parecido, lo carga igual que como lo dejes.' : ''}</div>` : '';
    panel.innerHTML = `
      <div class="tarjeta-cabeza"><h2>Detalle del movimiento</h2><button type="button" class="boton-icono cerrar-hoja" data-accion="cerrar-detalle" aria-label="Cerrar">${svg('x', 20)}</button></div>
      <div class="pila-chica">
        <div style="display:flex;gap:8px;flex-wrap:wrap">${chips}</div>
        <span class="detalle-monto${claseMonto(m)}">${esc(montoMov(m))}</span>
        <span style="font-size:calc(18px * var(--letra));font-weight:500;overflow-wrap:anywhere">${esc(descripcionMov(m))}</span>
      </div>
      <div class="pila-chica">
        <span class="seccion-titulo">Cómo llegó</span>
        <div class="bloque-gris"><span class="icono-circulo" style="background:#fff">${svg(origen.icono, 18)}</span>
          <div class="pila-chica" style="gap:2px"><strong>${esc(origen.texto)}</strong><span class="texto-apagado">${m.origen === 'manual' ? `Lo cargaste el ${esc(creado)}` : `Cargado solo el ${esc(creado)}`}</span></div></div>
        ${ayudaRevisar}
      </div>
      <div class="pila-chica">
        <span class="seccion-titulo">Datos</span>
        <dl class="datos">
          <dt>Monto</dt><dd>${esc(dinero(m.monto, m.moneda))}</dd>
          <dt>Categoría</dt><dd>${esc(m.tipo === 'transferencia' ? 'No cuenta como gasto' : (m.categoria_nombre || 'Sin categoría'))}</dd>
          ${m.tipo === 'transferencia'
            ? `<dt>Desde</dt><dd>${esc(nombreMedio({ nombre: m.medio_nombre, ultimos4: m.medio_ultimos4 }) || 'Sin especificar')}</dd>
               <dt>Hacia</dt><dd>${m.medio_destino_nombre ? esc(nombreMedio({ nombre: m.medio_destino_nombre, ultimos4: m.medio_destino_ultimos4 })) : `<button type="button" class="enlace" data-accion="mov-propia" data-id="${m.id}">Elegir cuenta</button>`}</dd>`
            : `<dt>Medio de pago</dt><dd>${esc(nombreMedio({ nombre: m.medio_nombre, ultimos4: m.medio_ultimos4 }) || 'Sin especificar')}</dd>`}
          <dt>Fecha</dt><dd>${esc(fechaNumerica(m.fecha))}${m.hora ? ' · ' + esc(m.hora) : ''}</dd>
          ${m.nota ? `<dt>Nota</dt><dd style="font-weight:400">${esc(m.nota)}</dd>` : ''}
        </dl>
      </div>
      <span></span>
      <div class="botonera">
        ${m.estado === 'revisar' ? `<button type="button" class="boton" data-accion="confirmar-mov" data-id="${m.id}">${svg('check', 19, 2.2)}Confirmar</button>` : ''}
        ${m.estado === 'revisar' && m.tipo !== 'transferencia' ? `<button type="button" class="boton sec" data-accion="mov-propia" data-id="${m.id}">${svg('transferencia', 18)}Es entre mis cuentas</button>` : ''}
        <button type="button" class="boton ${m.estado === 'revisar' ? 'sec' : ''}" data-accion="editar-mov" data-id="${m.id}">${svg('lapiz', 18)}${m.estado === 'revisar' ? 'Corregir' : 'Editar'}</button>
        <button type="button" class="boton peligro" style="flex-basis:100%" data-accion="borrar-mov" data-id="${m.id}">Eliminar movimiento</button>
      </div>${ayuda('mov-detalle')}`;
  }

  // =========================================================== INVERSIONES
  async function paginaInversiones(id) {
    const d = await api('GET', '/inversiones');
    if (!vigente(id)) return;
    E.datos.inv = d;
    const tasa = d.tasa_usd ? d.tasa_usd.valor : null;
    if (E.monedaInv === 'UYU' && !tasa) E.monedaInv = 'USD';
    const mon = E.monedaInv;
    const cv = (v) => convertir(v, 'USD', mon, tasa);
    const t = d.totales;
    let actualizado = 'Buscando cotizaciones…';
    if (d.tasa_usd && d.tasa_usd.manual) actualizado = `Dólar a mano: ${dinero(d.tasa_usd.valor, 'UYU')}`;
    else if (d.tasa_usd && d.tasa_usd.actualizado_en) actualizado = `Dólar ${dinero(d.tasa_usd.valor, 'UYU')} · cotizaciones actualizadas ${momentoRelativo(d.tasa_usd.actualizado_en)}`;
    else if (d.ultima_actualizacion) actualizado = 'No se pudieron bajar las cotizaciones (¿sin internet?). Probá con Actualizar.';
    const encabezado = `<header class="encabezado">
        <div class="encabezado-texto"><span class="encabezado-sub" id="inv-actualizado">${esc(actualizado)}</span><h1>Inversiones</h1></div>
        <div class="acciones">
          <button type="button" class="boton sec" data-accion="actualizar-cot" id="btn-actualizar">${svg('refrescar', 19)}Actualizar cotizaciones</button>
          ${selectorMoneda(mon, 'moneda-inv', tasa)}
          <button type="button" class="boton" data-accion="nueva-inv">${svg('mas', 19, 2.2)}Agregar inversión</button>
        </div>
      </header>`;
    if (!t.cantidad && !d.cerradas.length) {
      principal.className = 'principal p-simple';
      principal.innerHTML = `${encabezado}<div class="tarjeta">${vacio('tendencia', 'Agregá tu primera inversión',
        'Podés cargar plazos fijos y letras (se calculan con la tasa), bonos en Unidades Indexadas (se actualizan con la UI del BCU), ETFs, acciones y cripto (con el precio del día) u otras inversiones con valor a mano.',
        `<button type="button" class="boton" data-accion="nueva-inv">${svg('mas', 19, 2.2)}Agregar inversión</button>`)}</div>`;
      return;
    }
    const proximo = d.vencimientos.find((v) => v.dias >= 0);
    const v = d.variacion;
    const mesAnterior = MESES[(new Date().getMonth() + 11) % 12];
    principal.className = 'principal p-inversiones';
    principal.innerHTML = `${encabezado}
      <div class="kpis">
        <section class="kpi oscuro con-ayuda" aria-label="Valor total">${ayuda('inv-total')}
          <span class="kpi-etiqueta">Valor total</span>
          <span class="kpi-valor">${esc(dinero(cv(t.valor_usd), mon, { redondo: true }))}</span>
          <div class="kpi-pie"><span>Invertido: ${esc(dinero(cv(t.invertido_usd), mon, { redondo: true }))}${t.falta_tasa ? ' · falta la cotización del dólar' : ''}</span></div>
        </section>
        <section class="kpi con-ayuda" aria-label="Ganancia total">${ayuda('inv-ganancia')}
          <span class="kpi-etiqueta">Ganancia total</span>
          <span class="kpi-valor">${esc(dinero(cv(t.ganancia_usd), mon, { signo: true, redondo: true }))}</span>
          <div class="kpi-pie"><span>${delta(t.rend_pct, porcentaje(t.rend_pct, true) + ' desde que invertiste')}<span id="kpi-real"></span></span></div>
        </section>
        <section class="kpi con-ayuda" aria-label="Este mes">${ayuda('inv-mes')}
          <span class="kpi-etiqueta">Este mes</span>
          <span class="kpi-valor">${v ? esc(dinero(cv(v.usd), mon, { signo: true, redondo: true })) : '<span class="texto-apagado" style="font-size:inherit">—</span>'}</span>
          <div class="kpi-pie"><span>${v ? delta(v.pct, porcentaje(v.pct, true, 1) + (v.etiqueta === 'este mes' ? ` vs. fin de ${mesAnterior}` : ' ' + esc(v.etiqueta))) : 'Se calcula a medida que usás la app'}</span></div>
        </section>
        <section class="kpi con-ayuda" aria-label="Próximo vencimiento">${ayuda('inv-venc')}
          <div class="kpi-cabeza"><span class="kpi-etiqueta">Próximo vencimiento</span>${proximo ? chipDias(proximo.dias, d.dias_aviso) : ''}</div>
          <span class="kpi-valor">${proximo ? esc(fechaCorta(proximo.fecha)) : '<span class="texto-apagado" style="font-size:inherit">—</span>'}</span>
          <div class="kpi-pie"><span>${proximo ? esc(proximo.titulo) : 'Ninguna inversión con vencimiento'}</span></div>
        </section>
      </div>
      <div class="fila4">
        <section class="tarjeta grid filas-3 span3 con-ayuda" aria-labelledby="t-evo" style="gap:12px">${tarjetaEvolucion(d, cv, mon)}${ayuda('inv-evo')}</section>
        <section class="tarjeta grid filas-2 con-ayuda" aria-labelledby="t-dist" style="gap:18px">${tarjetaDistribucion(d, cv, mon)}${ayuda('inv-dist')}</section>
      </div>
      <div class="fila4">
        <section class="tarjeta sin-relleno span3 con-ayuda" aria-labelledby="t-tabla" style="display:grid;grid-template-rows:auto minmax(0,1fr)">${tablaInversiones(d)}${ayuda('inv-tabla')}</section>
        <section class="tarjeta grid filas-2 con-ayuda" aria-labelledby="t-av" style="gap:14px">${tarjetaAvisos(d)}${ayuda('inv-avisos')}</section>
      </div>`;
    pintarEvolucion(id);
  }

  function pasoLindo(rango) {
    const exponente = Math.floor(Math.log10(rango));
    const base = Math.pow(10, exponente);
    const f = rango / base;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * base;
  }
  function numeroCorto(v) {
    const abs = Math.abs(v);
    if (abs >= 1e6) return `${numeroTexto(v / 1e6, abs >= 1e7 ? 0 : 1)} M`;
    if (abs >= 1e4) return `${numeroTexto(Math.round(v / 1000), 0)} mil`;
    return numeroTexto(Math.round(v), 0);
  }

  // ================================================================ GRÁFICA DE ÁREA
  // Una línea con el área sombreada debajo, como las de la bolsa. Pasando el mouse (o con las
  // flechas del teclado) se ve el valor de cada punto.
  const RANGOS_TXT = {
    '1D': ['1D', 'hoy', 'Hoy'], '5D': ['5D', 'en los últimos 5 días', 'Últimos 5 días'],
    '1M': ['1M', 'en el último mes', 'Último mes'], '6M': ['6M', 'en los últimos 6 meses', 'Últimos 6 meses'],
    AA: ['Este año', 'en lo que va del año', 'En lo que va del año'], '1A': ['1A', 'en el último año', 'Último año'],
    '5A': ['5A', 'en los últimos 5 años', 'Últimos 5 años'], MAX: ['Máx', 'desde el principio', 'Desde el principio'],
  };
  const DIAS_C = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const GRAFICOS = new Map();
  let numGrafico = 0;

  function selectorRango(atributo, actual, disponibles, etiqueta) {
    return `<div class="segmentado rangos" role="group" aria-label="${esc(etiqueta || 'Período de la gráfica')}">${Object.keys(RANGOS_TXT)
      .filter((r) => !disponibles || disponibles.includes(r))
      .map((r) => `<button type="button" ${atributo}="${r}" data-valor="${r}" aria-pressed="${r === actual}" title="${RANGOS_TXT[r][2]}">${RANGOS_TXT[r][0]}</button>`).join('')}</div>`;
  }
  function tiempoDe(texto) {
    const [f, h] = String(texto).split('T');
    const [a, m, d] = f.split('-').map(Number);
    const [hh, mm] = (h || '0:0').split(':').map(Number);
    return new Date(a, m - 1, d, hh, mm).getTime();
  }
  function textoPunto(texto, intradia) {
    const t = new Date(tiempoDe(texto));
    const dia = `${DIAS_C[t.getDay()]} ${t.getDate()} ${MESES_C[t.getMonth()]}`;
    if (intradia) return `${dia} · ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    return `${dia} ${t.getFullYear()}`;
  }
  function etiquetaEje(t, rangoMs, intradia) {
    const f = new Date(t);
    if (intradia && rangoMs <= 1.5 * 864e5) return `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;
    if (intradia) return `${DIAS_C[f.getDay()]} ${f.getDate()}`;
    if (rangoMs <= 75 * 864e5) return `${f.getDate()} ${MESES_C[f.getMonth()]}`;
    if (rangoMs <= 800 * 864e5) return `${MESES_C[f.getMonth()]} ${String(f.getFullYear()).slice(2)}`;
    return String(f.getFullYear());
  }
  function indiceCercano(xs, x) {
    let a = 0;
    let b = xs.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (xs[m] < x) a = m; else b = m;
    }
    return x - xs[a] <= xs[b] - x ? a : b;
  }

  // puntos: [{t (ms), v, v2?, f (texto de la fecha)}] · op: {formato, formatoEje, nombre, nombre2, previo, intradia}
  // La línea por tramos: verde donde sube, roja donde baja
  function tramosColor(puntos, xs, Y, id) {
    const tramos = [];
    for (let i = 1; i < puntos.length; i++) {
      const sube = puntos[i].v >= puntos[i - 1].v;
      const ult = tramos[tramos.length - 1];
      const punto = `L${xs[i].toFixed(2)},${Y(puntos[i].v).toFixed(2)}`;
      if (ult && ult.sube === sube) ult.d += punto;
      else tramos.push({ sube, d: `M${xs[i - 1].toFixed(2)},${Y(puntos[i - 1].v).toFixed(2)}${punto}` });
    }
    // la estela de cada tramo, del mismo color que la línea
    const estelas = tramos.map((t) => {
      const xIni = t.d.slice(1, t.d.indexOf(','));
      const xFin = t.d.slice(t.d.lastIndexOf('L') + 1, t.d.lastIndexOf(','));
      return `<path d="${t.d}L${xFin},1000L${xIni},1000Z" fill="url(#${id}-${t.sube ? 's' : 'b'})"/>`;
    }).join('');
    return estelas + tramos.map((t) => `<path class="ga-linea ${t.sube ? 'tramo-sube' : 'tramo-baja'}" d="${t.d}" vector-effect="non-scaling-stroke"/>`).join('');
  }
  function graficoArea(puntos, op) {
    if (puntos.length < 2) return '';
    const id = `ga${++numGrafico}`;
    const formato = op.formato || ((v) => numeroTexto(v, 2));
    const valores = puntos.map((p) => p.v);
    const todos = valores.concat(op.nombre2 ? puntos.map((p) => p.v2).filter((v) => v !== null && v !== undefined) : [],
      op.nombre3 ? puntos.map((p) => p.v3).filter((v) => v !== null && v !== undefined) : [],
      op.previo !== null && op.previo !== undefined ? [op.previo] : []);
    let min = Math.min(...todos);
    let max = Math.max(...todos);
    const holgura = (max - min) * 0.12 || Math.abs(max) * 0.01 || 1;
    min -= holgura;
    max += holgura;
    const paso = pasoLindo((max - min) / 4);
    // ajustado a los datos (sin bandas vacías arriba y abajo); las líneas guía caen en números redondos
    const bajo = min;
    const alto = max;
    const decimales = paso >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(paso) - 1e-9));
    const formatoEje = op.formatoEje || ((v) => (Math.abs(alto) >= 10000 && paso >= 1000 ? numeroCorto(v) : numeroTexto(v, decimales)));
    const n = puntos.length;
    const t0 = puntos[0].t;
    const t1 = puntos[n - 1].t;
    // del día: puntos parejos (así no quedan huecos cuando la bolsa está cerrada); si no, según la fecha
    const xs = op.intradia ? puntos.map((p, i) => (i / (n - 1)) * 1000) : puntos.map((p) => ((p.t - t0) / ((t1 - t0) || 1)) * 1000);
    const Y = (v) => ((alto - v) / ((alto - bajo) || 1)) * 1000;
    const ruta = (cual) => puntos.map((p, i) => `${i ? 'L' : 'M'}${xs[i].toFixed(2)},${Y(cual(p)).toFixed(2)}`).join('');
    const linea = ruta((p) => p.v);
    const linea2 = op.nombre2 ? ruta((p) => (p.v2 === null || p.v2 === undefined ? p.v : p.v2)) : '';
    const con3 = puntos.filter((p) => p.v3 !== null && p.v3 !== undefined);
    const linea3 = op.nombre3 && con3.length > 1
      ? puntos.map((p, i) => [p, i]).filter(([p]) => p.v3 !== null && p.v3 !== undefined).map(([p, i], k) => `${k ? 'L' : 'M'}${xs[i].toFixed(2)},${Y(p.v3).toFixed(2)}`).join('') : '';
    const referencia = op.previo !== null && op.previo !== undefined ? op.previo : valores[0];
    const sube = op.sube !== undefined ? op.sube : valores[n - 1] >= referencia;
    const marcas = [];
    for (let v = Math.ceil(bajo / paso) * paso; v <= alto + 1e-9; v += paso) if (Y(v) > 40 && Y(v) < 960) marcas.push(v);
    const cantEtq = Math.min(6, n);
    const etiquetas = [];
    for (let k = 0; k < cantEtq; k++) {
      const i = Math.round((k * (n - 1)) / (cantEtq - 1));
      const pos = xs[i] / 10;
      const mover = k === 0 ? '0' : k === cantEtq - 1 ? '-100%' : '-50%';
      // en el celular quedan la primera, la del medio y la última (si no, se pisan)
      const menor = k !== 0 && k !== cantEtq - 1 && k !== Math.round((cantEtq - 1) / 2);
      etiquetas.push(`<span${menor ? ' class="etq-menor"' : ''} style="left:${pos.toFixed(2)}%;transform:translateX(${mover})">${esc(etiquetaEje(puntos[i].t, t1 - t0, op.intradia))}</span>`);
    }
    const ultimo = puntos[n - 1];
    const masAlto = valores.indexOf(Math.max(...valores));
    const masBajo = valores.indexOf(Math.min(...valores));
    const resumen = `${op.nombre || 'Gráfica'}: ${formato(valores[0])} el ${puntos[0].f}; ${formato(ultimo.v)} el ${ultimo.f}. `
      + `Lo más alto, ${formato(valores[masAlto])} el ${puntos[masAlto].f}; lo más bajo, ${formato(valores[masBajo])} el ${puntos[masBajo].f}. `
      + 'Usá las flechas para recorrer los valores.';
    GRAFICOS.set(id, { puntos, xs, Y, formato, op, i: null });
    while (GRAFICOS.size > 24) GRAFICOS.delete(GRAFICOS.keys().next().value);
    const previo = op.previo !== null && op.previo !== undefined
      ? `<span class="ga-previo-etq" style="top:${(Y(op.previo) / 10).toFixed(2)}%">Cierre anterior · ${esc(formato(op.previo))}</span>` : '';
    const ultimaSube = n > 1 ? puntos[n - 1].v >= puntos[n - 2].v : sube;
    return `<div class="grafico-area ${op.bicolor ? `bicolor ${ultimaSube ? 'fin-sube' : 'fin-baja'}` : sube ? 'sube' : 'baja'}" id="${id}" tabindex="0" role="img" aria-label="${esc(resumen)}">
        <div class="ga-plot">
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <defs><linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style="stop-color:var(--ga-color);stop-opacity:var(--ga-relleno)"/><stop offset="1" style="stop-color:var(--ga-color);stop-opacity:0"/></linearGradient></defs>
            ${marcas.map((v) => `<line class="ga-rejilla" x1="0" x2="1000" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" vector-effect="non-scaling-stroke"/>`).join('')}
            <line class="ga-base" x1="0" x2="1000" y1="1000" y2="1000" vector-effect="non-scaling-stroke"/>
            ${op.previo !== null && op.previo !== undefined ? `<line class="ga-previo" x1="0" x2="1000" y1="${Y(op.previo).toFixed(2)}" y2="${Y(op.previo).toFixed(2)}" vector-effect="non-scaling-stroke"/>` : ''}
            ${op.bicolor ? `<defs>${['s', 'b'].map((k) => `<linearGradient id="${id}-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--graf-${k === 's' ? 'sobro' : 'demas'});stop-opacity:var(--ga-estela)"/><stop offset="1" style="stop-color:var(--graf-${k === 's' ? 'sobro' : 'demas'});stop-opacity:0"/></linearGradient>`).join('')}</defs>` : `<path d="${linea}L1000,1000L0,1000Z" fill="url(#${id}-g)"/>`}
            ${linea2 ? `<path class="ga-linea2" d="${linea2}" vector-effect="non-scaling-stroke"/>` : ''}
            ${linea3 ? `<path class="ga-linea3" d="${linea3}" vector-effect="non-scaling-stroke"/>` : ''}
            ${op.bicolor ? tramosColor(puntos, xs, Y, id) : `<path class="ga-linea" d="${linea}" vector-effect="non-scaling-stroke"/>`}
          </svg>
          <div class="ga-eje-y${op.eje2 ? ' doble' : ''}" aria-hidden="true">${marcas.map((v) => `<span style="top:${(Y(v) / 10).toFixed(2)}%">${op.eje2 ? `<b>${esc(formatoEje(v))}</b><small>${esc(formatoEje(v * op.eje2.factor))}</small>` : esc(formatoEje(v))}</span>`).join('')}${op.eje2 ? `<span class="ga-eje-tit" title="${esc(op.eje2.ayuda)}"><b>Hoy</b><small>${esc(op.eje2.desde)}</small></span>` : ''}</div>
          ${previo}
          <div class="ga-cruz" hidden></div>
          <span class="ga-punto ga-fin" style="left:100%;top:${(Y(ultimo.v) / 10).toFixed(2)}%"></span>
          <span class="ga-punto ga-cursor" hidden></span>
          <div class="ga-tip" hidden></div>
        </div>
        <div class="ga-eje-x" aria-hidden="true">${etiquetas.join('')}</div>
      </div>`;
  }
  function mostrarPunto(el, indice) {
    const g = GRAFICOS.get(el.id);
    if (!g) return;
    const i = Math.max(0, Math.min(g.puntos.length - 1, indice));
    g.i = i;
    const p = g.puntos[i];
    const plot = el.querySelector('.ga-plot');
    const x = g.xs[i] / 10;
    const cruz = plot.querySelector('.ga-cruz');
    const cursor = plot.querySelector('.ga-cursor');
    const tip = plot.querySelector('.ga-tip');
    cruz.hidden = false;
    cruz.style.left = `${x}%`;
    cursor.hidden = false;
    cursor.style.left = `${x}%`;
    cursor.style.top = `${g.Y(p.v) / 10}%`;
    plot.querySelector('.ga-fin').classList.toggle('apagado', i !== g.puntos.length - 1);
    const valor = document.createElement('strong');
    valor.textContent = g.formato(p.v);
    const fecha = document.createElement('span');
    fecha.textContent = p.f;
    tip.replaceChildren(valor, fecha);
    if (g.op.eje2) {   // el mismo valor con el dólar del día inicial (la segunda escala del eje)
      const otro = document.createElement('span');
      otro.className = 'ga-tip-eje2';
      otro.textContent = `Con el dólar del ${g.op.eje2.desde}: ${g.formato(p.v * g.op.eje2.factor)}`;
      tip.append(otro);
    }
    if (g.op.nombre2 && p.v2 !== null && p.v2 !== undefined) {
      const otro = document.createElement('span');
      otro.className = 'ga-tip-2';
      otro.textContent = `${g.op.nombre2}: ${g.formato(p.v2)}`;
      tip.append(otro);
    }
    if (g.op.nombre3 && p.v3 !== null && p.v3 !== undefined) {
      const otro = document.createElement('span');
      otro.className = 'ga-tip-3';
      otro.textContent = `${g.op.nombre3}: ${g.formato(p.v3)}`;
      tip.append(otro);
    }
    tip.hidden = false;
    const ancho = plot.clientWidth;
    const izquierda = Math.max(0, Math.min(ancho - tip.offsetWidth, (x / 100) * ancho - tip.offsetWidth / 2));
    tip.style.left = `${izquierda}px`;
  }
  function ocultarPunto(el) {
    const g = GRAFICOS.get(el.id);
    if (g) g.i = null;
    el.querySelectorAll('.ga-cruz, .ga-cursor, .ga-tip').forEach((x) => { x.hidden = true; });
    const fin = el.querySelector('.ga-fin');
    if (fin) fin.classList.remove('apagado');
  }
  document.addEventListener('pointermove', (ev) => {
    const plot = ev.target.closest && ev.target.closest('.ga-plot');
    if (!plot) return;
    const el = plot.closest('.grafico-area');
    const g = GRAFICOS.get(el.id);
    if (!g) return;
    const r = plot.getBoundingClientRect();
    mostrarPunto(el, indiceCercano(g.xs, ((ev.clientX - r.left) / r.width) * 1000));
  });
  document.addEventListener('pointerout', (ev) => {
    const plot = ev.target.closest && ev.target.closest('.ga-plot');
    if (!plot || (ev.relatedTarget && plot.contains(ev.relatedTarget))) return;
    const el = plot.closest('.grafico-area');
    if (el && document.activeElement !== el) ocultarPunto(el);
  });
  document.addEventListener('keydown', (ev) => {
    const el = ev.target;
    if (!el.classList || !el.classList.contains('grafico-area')) return;
    const g = GRAFICOS.get(el.id);
    if (!g) return;
    const n = g.puntos.length;
    const i = g.i === null ? n - 1 : g.i;
    const salto = Math.max(1, Math.round(n / 12));
    const destino = { ArrowLeft: i - 1, ArrowRight: i + 1, PageUp: i - salto, PageDown: i + salto, Home: 0, End: n - 1 }[ev.key];
    if (destino !== undefined) { ev.preventDefault(); mostrarPunto(el, destino); }
  });
  document.addEventListener('focusin', (ev) => {
    const el = ev.target;
    if (el.classList && el.classList.contains('grafico-area') && GRAFICOS.get(el.id)) mostrarPunto(el, GRAFICOS.get(el.id).puntos.length - 1);
  });
  document.addEventListener('focusout', (ev) => {
    if (ev.target.classList && ev.target.classList.contains('grafico-area')) ocultarPunto(ev.target);
  });

  // Valor de hoy y cuánto cambió en el período, arriba de la gráfica
  function cabezaSerie(final, inicial, formato, texto) {
    const cambio = final - inicial;
    const pct = inicial ? (cambio / Math.abs(inicial)) * 100 : null;
    const sube = cambio >= 0;
    return `<div class="serie-cabeza"><span class="serie-valor">${esc(formato(final))}</span>
        <span class="serie-cambio ${sube ? 'sube' : 'baja'}">${sube ? FLECHA_SUBE : FLECHA_BAJA}${esc(formato(Math.abs(cambio)))}${pct !== null ? ` (${esc(porcentaje(pct, true, 2))})` : ''}
          <span class="texto-apagado">${esc(texto)}</span></span></div>`;
  }
  // Para todas las inversiones juntas: cuánto ganaste en el período, sin contar la plata nueva que pusiste
  function cabezaGanancia(p0, p1, formato, texto) {
    const ganancia = (p1.v - p1.v2) - (p0.v - p0.v2);
    const aportes = p1.v2 - p0.v2;
    const base = p0.v + aportes / 2;
    const pct = base > 0 ? (ganancia / base) * 100 : null;
    const sube = ganancia >= 0;
    return `<div class="serie-cabeza"><span class="serie-valor">${esc(formato(p1.v))}</span>
        <span class="serie-cambio ${sube ? 'sube' : 'baja'}">${sube ? FLECHA_SUBE : FLECHA_BAJA}${esc(formato(Math.abs(ganancia)))}${pct !== null ? ` (${esc(porcentaje(pct, true, 2))})` : ''}
          <span class="texto-apagado">de ${sube ? 'ganancia' : 'pérdida'} ${esc(texto)}${aportes > 0.5 ? `, sin contar los ${esc(formato(aportes))} que agregaste` : ''}</span></span></div>`;
  }
  // Lo que valen hoy contra lo que pusiste actualizado por la inflación (UI del BCU)
  function lineaInflacion(p1, formato) {
    if (!p1 || p1.v3 === null || p1.v3 === undefined || !(p1.v3 > 0)) return '';
    const real = p1.v - p1.v3;
    const pct = (p1.v / p1.v3 - 1) * 100;
    const gana = real >= 0;
    return `<span class="serie-cambio ${gana ? 'sube' : 'baja'}">${gana ? FLECHA_SUBE : FLECHA_BAJA}${esc(formato(Math.abs(real)))} (${esc(porcentaje(pct, true, 2))})
      <span class="texto-apagado">${gana ? 'por encima' : 'por debajo'} de la inflación desde que invertiste</span></span>`;
  }
  const LEYENDA_INFLACION = '<span><span class="trazo punteado-infl" aria-hidden="true"></span>Lo que pusiste + inflación</span>';
  // Vista "Real": todo pasado a pesos de un mismo día con la UI (o sea, sin el efecto de la inflación)
  function leerVistaInv() { try { return localStorage.getItem('mf-vista-inv') || 'real'; } catch (e) { return 'real'; } }
  function guardarVistaInv(v) { E.vistaInv = v; try { localStorage.setItem('mf-vista-inv', v); } catch (e) { /* sin almacenamiento */ } }
  function selectorVista(attr) {
    const v = E.vistaInv || (E.vistaInv = leerVistaInv());
    return `<div class="segmentado chico vista-inv" role="group" aria-label="Cómo ver la gráfica">
      <button type="button" ${attr}="real" aria-pressed="${v === 'real'}" title="Sin el efecto de la inflación">Real</button><button type="button" ${attr}="nominal" aria-pressed="${v !== 'real'}" title="Con los precios de cada día">Nominal</button></div>`;
  }
  // crudos: [fecha, vale, pusiste, tasa, pusiste+inflación, UI del día, sin invertir]
  function puntosReales(crudos, aPesos, refUi, divisor) {
    return crudos.filter((p) => p[4] !== null && p[4] !== undefined && p[5]).map(([f, v, , tasa, infl, ui, guard]) => {
      const k = refUi / ui / divisor;
      const pv = aPesos(v, tasa);
      const pi = aPesos(infl, tasa);
      const pg = aPesos(guard, tasa);
      if (pv === null || pi === null || pg === null) return null;
      return { t: tiempoDe(f), v: pv * k, v2: pi * k, v3: pg * k, f: textoPunto(f) };
    }).filter(Boolean);
  }
  // crudos[7]: índice de precios de EE. UU. (CPI) de ese día. Todo en dólares de hoy.
  function puntosRealesUsd(crudos, monS) {
    const ok = crudos.filter((p) => p[7] > 0 && (monS === 'USD' || p[3] > 0));
    if (ok.length < 2) return [];
    const cpiHoy = ok[ok.length - 1][7];
    const usd = (x, tasa) => (monS === 'USD' ? x : x / tasa);
    let pagado = 0;          // lo que pusiste, en dólares de hoy (cada aporte con la inflación desde ese día)
    let guardados = 0;       // los mismos dólares, sin ajustar
    let antes = 0;
    return ok.map(([f, v, a, tasa, , , , cpi]) => {
      const aUsd = usd(a, tasa);
      const nuevo = aUsd - antes;
      if (Math.abs(nuevo) > 0.005) { pagado += nuevo * (cpiHoy / cpi); guardados += nuevo; antes = aUsd; }
      return { t: tiempoDe(f), v: usd(v, tasa) * (cpiHoy / cpi), v2: pagado, v3: guardados * (cpiHoy / cpi), f: textoPunto(f) };
    });
  }
  const LEYENDA_REAL = (vale, sin) => `<div class="leyenda-linea"><span><span class="trazo trazo-serie" aria-hidden="true"></span>${vale}</span><span><span class="trazo punteado" aria-hidden="true"></span>Lo que pagaste</span><span><span class="trazo punteado-infl" aria-hidden="true"></span>${sin || 'Si no lo invertías'}</span></div>`;
  function cabezaReal(p1, formato, deDonde) {
    const gana = p1.v - p1.v2;
    const pct = p1.v2 ? (gana / p1.v2) * 100 : null;
    const pierde = p1.v3 - p1.v2;
    const pctSin = p1.v2 ? (pierde / p1.v2) * 100 : null;
    return `<div class="serie-cabeza"><span class="serie-valor">${esc(formato(p1.v))}</span>
        <span class="serie-cambio ${gana >= 0 ? 'sube' : 'baja'}">${gana >= 0 ? FLECHA_SUBE : FLECHA_BAJA}${esc(formato(Math.abs(gana)))}${pct !== null ? ` (${esc(porcentaje(pct, true, 2))})` : ''}
          <span class="texto-apagado">de ${gana >= 0 ? 'ganancia' : 'pérdida'} real, ya descontada la inflación${deDonde ? ` ${deDonde}` : ''}</span></span>
        <span class="serie-cambio ${pierde >= 0 ? 'sube' : 'baja'}">${pierde >= 0 ? FLECHA_SUBE : FLECHA_BAJA}${esc(formato(Math.abs(pierde)))}${pctSin !== null ? ` (${esc(porcentaje(pctSin, true, 2))})` : ''}
          <span class="texto-apagado">${deDonde ? 'si guardabas los dólares' : 'si no lo hubieras invertido'}</span></span></div>`;
  }
  function cargandoGrafico(texto) {
    return `<div class="ga-cargando" role="status"><span class="girando" aria-hidden="true"></span>${esc(texto || 'Armando la gráfica…')}</div>`;
  }

  // ---------------------------------------------- evolución de las inversiones
  function tarjetaEvolucion(d, cv, mon) {
    const lista = (d.items || []).concat(d.cerradas || []);
    if (E.evoModo === 'individual' && !lista.some((x) => x.id === E.evoInv)) E.evoInv = lista.length ? lista[0].id : null;
    const individual = E.evoModo === 'individual' && E.evoInv;
    const vista = E.vistaInv || (E.vistaInv = leerVistaInv());
    const tasa = d.tasa_usd ? d.tasa_usd.valor : null;
    return `<div class="evo-cabeza">
        <div class="evo-fila"><h2 id="t-evo">Evolución</h2>
          <div class="segmentado chico" role="group" aria-label="Qué inversiones ver">
            <button type="button" data-evo-modo="global" aria-pressed="${!individual}">Global</button><button type="button" data-evo-modo="individual" aria-pressed="${!!individual}"${lista.length ? '' : ' disabled'}>Individuales</button></div>
          ${individual ? `<label class="evo-elegir"><span class="oculto-visual">Inversión</span><select data-evo-inv>${lista.map((x) => `<option value="${x.id}"${x.id === E.evoInv ? ' selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></label>` : ''}
          <div class="segmentado chico vista-inv" role="group" aria-label="Cómo ver la gráfica">
            <button type="button" data-vista-inv="real" aria-pressed="${vista === 'real'}" title="Sin el efecto de la inflación">Real</button><button type="button" data-vista-inv="nominal" aria-pressed="${vista !== 'real'}" title="Lo que vale cada día">Nominal</button></div>
          <div class="evo-moneda">${selectorMoneda(mon, 'moneda-inv', tasa)}</div>
          ${selectorRango('data-rango-inv', E.rangoInv, ['1M', '6M', 'AA', '1A', '5A', 'MAX'], 'Período de la evolución')}
        </div>
      </div>
      <div id="evo-resumen"></div>
      <div class="evo-plot" id="evo-grafico">${cargandoGrafico('Armando la evolución con las cotizaciones de cada día…')}</div>`;
  }
  // Segunda escala del eje (solo en dólares): los mismos pesos pasados a dólares con el dólar
  // del primer día de la gráfica (en "Máx", el día que empezaste a invertir)
  // Segunda escala (azul): los mismos pesos con el dólar del día que invertiste (sin ajustar nada)
  function ejeDolarInicial(s, mon) {
    const conTasa = s.puntos.filter((p) => p[3] > 0);
    if (mon !== 'USD' || !conTasa.length) return null;
    const tasaHoy = conTasa[conTasa.length - 1][3];
    const tasaIni = s.tasa_inicio || conTasa[0][3];
    const fecha = s.inicio || conTasa[0][0];
    return { factor: tasaHoy / tasaIni, desde: fechaCorta(fecha),
      ayuda: `US$ hoy: con el dólar de hoy (${dinero(tasaHoy, 'UYU')}). US$ ${fechaCorta(fecha, true)}: con el dólar del día que invertiste (${dinero(tasaIni, 'UYU')}).` };
  }

  // la rayita de "Lo que valen" en la leyenda, del mismo color que la línea (verde si gana, rojo si pierde)
  function pintarLeyenda(resumen, caja) {
    const g = caja.querySelector('.grafico-area');
    if (resumen && g) resumen.querySelectorAll('.trazo-serie').forEach((t) => t.classList.toggle('baja', g.classList.contains('baja')));
  }
  async function pintarEvolucion(id) {
    const caja = document.getElementById('evo-grafico');
    if (!caja) return;
    caja.innerHTML = cargandoGrafico('Armando la evolución con las cotizaciones de cada día…');
    const rango = E.rangoInv;
    const individual = E.evoModo === 'individual' && E.evoInv ? E.evoInv : null;
    let s;
    try {
      s = await api('GET', individual ? `/series/inversion/${individual}?rango=${rango}` : `/series/cartera?rango=${rango}`);
    } catch (e) {
      if (vigente(id)) caja.innerHTML = vacio('x', 'No se pudo armar la gráfica', esc(e.message));
      return;
    }
    if (!vigente(id) || rango !== E.rangoInv || (individual || null) !== (E.evoModo === 'individual' ? E.evoInv : null) || !document.getElementById('evo-grafico')) return;
    const mon = E.monedaInv;
    const monS = individual ? s.moneda : 'USD';
    // de la moneda de la serie a la elegida (US$ o $U), con el dólar de cada día
    const aMon = (x, tasa) => {
      if (x === null || x === undefined) return null;
      if (mon === monS) return x;
      if (!tasa) return null;
      return mon === 'UYU' ? x * tasa : x / tasa;
    };
    const formato = (v) => dinero(v, mon, { redondo: Math.abs(v) >= 1000 });
    const resumen = document.getElementById('evo-resumen');
    const nombre = individual ? s.nombre : 'tus inversiones';
    if (!individual) {
      const crudoFin = s.puntos[s.puntos.length - 1];
      const kpiReal = document.getElementById('kpi-real');
      if (kpiReal && crudoFin && crudoFin[4] > 0) {
        const pct = (crudoFin[1] / crudoFin[4] - 1) * 100;
        kpiReal.innerHTML = delta(pct, porcentaje(pct, true, 1) + ' vs. inflación');
      }
    }
    const avisosSerie = `${s.aviso ? `<span class="aviso-color">${svg('alerta', 16)}${esc(s.aviso)}</span>` : ''}
      ${s.aproximado && s.aproximado.length ? `<span class="aviso-color">${svg('alerta', 16)}Sin historia de precios de ${esc(s.aproximado.join(', '))}: se usó el precio de hoy.</span>` : ''}`;
    if ((E.vistaInv || leerVistaInv()) === 'real') {
      const conUi = s.puntos.filter((p) => p[5]);
      const fin = conUi[conUi.length - 1];
      const aPesos = (x, tasa) => (monS === 'USD' ? (tasa ? x * tasa : null) : x);
      const divisor = fin ? (mon === 'USD' ? fin[3] : 1) : null;
      const reales = fin && divisor ? puntosReales(s.puntos, aPesos, fin[5], divisor) : [];
      if (reales.length >= 2) {
        resumen.innerHTML = cabezaReal(reales[reales.length - 1], formato) + LEYENDA_REAL('Lo que valen') + avisosSerie;
        const eje2r = monS === 'UYU' || !individual ? ejeDolarInicial(s, mon) : null;
        caja.innerHTML = graficoArea(reales, { formato, nombre: `Valor real de ${nombre}`, nombre2: 'Lo que pagaste', nombre3: 'Si no lo invertías', eje2: eje2r, bicolor: true });
        return;
      }
    }
    // con el dólar de HOY para todos los días (sin ajustar nada): la parte en pesos no cambia con el dólar
    const tasaHoy = (s.puntos.filter((p) => p[3] > 0).pop() || [])[3];
    const fijo = ([, v, , tasa, , , , , pesos]) => {
      if (v === null || v === undefined) return null;
      if (individual) {
        if (mon === monS) return v;
        if (!tasaHoy) return null;
        return mon === 'UYU' ? v * tasaHoy : v / tasaHoy;
      }
      const p = pesos || 0;                    // cartera: v está en US$ con el dólar de cada día
      const usd = tasa ? v - p / tasa : v;     // la parte que ya está en dólares
      if (!tasaHoy) return null;
      return mon === 'UYU' ? usd * tasaHoy + p : usd + p / tasaHoy;
    };
    const puntos = s.puntos.map((c) => ({ t: tiempoDe(c[0]), v: fijo(c), f: textoPunto(c[0]) })).filter((p) => p.v !== null);
    if (puntos.length < 2) {
      resumen.innerHTML = '';
      caja.innerHTML = vacio('tendencia', 'Todavía no hay historia', 'Cuando tus inversiones tengan más de un día, acá vas a ver cómo evolucionan.');
      return;
    }
    const texto = rango === 'MAX' ? `desde el ${fechaCorta(s.puntos[0][0], true)}` : RANGOS_TXT[rango][1];
    resumen.innerHTML = cabezaSerie(puntos[puntos.length - 1].v, puntos[0].v, formato, texto)
      + `<div class="leyenda-linea"><span><span class="trazo trazo-serie" aria-hidden="true"></span>Lo que ${individual ? 'vale' : 'valen'}</span></div>${avisosSerie}`;
    const eje2n = !individual || monS === 'UYU' ? ejeDolarInicial(s, mon) : null;
    caja.innerHTML = graficoArea(puntos, { formato, nombre: `Lo que ${individual ? 'vale' : 'valen'} ${nombre}`, bicolor: true, eje2: eje2n });
  }

  // ---------------------------------------------- detalle de una inversión
  function abrirDetalleInversion(inv) {
    const mon = inv.moneda_valor;
    const formato = (v) => dinero(v, mon);
    const datos = [
      ['Pusiste', inv.moneda_original === 'UI' ? `${numeroTexto(inv.cantidad_ui, 2)} UI (${dinero(inv.invertido_moneda, mon)})` : dinero(inv.invertido_moneda !== undefined ? inv.invertido_moneda : inv.monto_invertido, mon)],
      ['Vale hoy', dinero(inv.valor_actual, mon)],
      ['Ganancia', `${dinero(inv.ganancia, mon, { signo: true })} (${porcentaje(inv.rend_pct, true)})`],
      ['Desde', fechaCorta(inv.fecha_inicio, true)],
      ['Vence', inv.fecha_vencimiento ? fechaCorta(inv.fecha_vencimiento, true) : 'Sin vencimiento'],
    ];
    if (inv.cantidad && (inv.tipo === 'mercado' || inv.tipo === 'cripto')) datos.push(['Cantidad', numeroTexto(inv.cantidad, 6).replace(/,?0+$/, '')]);
    if (inv.precio) datos.push(['Precio de hoy', dinero(inv.precio, inv.precio_moneda || 'USD')]);
    const clave = inv.simbolo && (inv.tipo === 'mercado' || inv.tipo === 'cripto') ? `${inv.tipo === 'cripto' ? 'CRIPTO' : 'PRECIO'}:${inv.simbolo.toUpperCase()}` : null;
    let rango = E.rangoDetalle || '6M';
    abrirModal({
      titulo: inv.nombre, clase: 'grafico',
      cuerpo: `<div class="inv-detalle">
          <div class="inv-detalle-cabeza"><div id="det-resumen"></div><div class="det-controles">${selectorVista('data-vista-det')}${selectorRango('data-rango-det', rango, ['1M', '6M', 'AA', '1A', '5A', 'MAX'], 'Período')}</div></div>
          <div class="det-plot" id="det-grafico">${cargandoGrafico()}</div>
          <dl class="datos-inv">${datos.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
        </div>`,
      pie: `${clave ? `<button type="button" class="boton texto" data-ver-cotizacion="${esc(clave)}">${svg('tendencia', 18)}Ver la cotización de ${esc(inv.simbolo.toUpperCase())}</button>` : ''}
        <span class="espacio"></span>${E.datos.inv && (E.datos.inv.cerradas || []).some((x) => x.id === inv.id) ? '' : `<button type="button" class="boton texto solo-celu" data-accion="cerrar-inv" data-id="${inv.id}">${svg('archivar', 17)}Cobrada</button><button type="button" class="boton sec solo-celu" data-accion="editar-inv" data-id="${inv.id}">${svg('lapiz', 17)}Editar</button>`}<button type="button" class="boton sec" data-cerrar-modal>Cerrar</button>`,
      alAbrir: (form) => {
        const cargar = async () => {
          const caja = form.querySelector('#det-grafico');
          caja.innerHTML = cargandoGrafico();
          const pedido = rango;
          let s;
          try {
            s = await api('GET', `/series/inversion/${inv.id}?rango=${pedido}`);
          } catch (e) {
            caja.innerHTML = vacio('x', 'No se pudo armar la gráfica', esc(e.message));
            return;
          }
          if (!modal || modal.form !== form || pedido !== rango) return;
          const puntos = s.puntos.map(([f, v, a, , infl]) => ({ t: tiempoDe(f), v, v2: a, v3: infl === undefined ? null : infl, f: textoPunto(f) }));
          const resumen = form.querySelector('#det-resumen');
          if (puntos.length < 2) {
            resumen.innerHTML = '';
            caja.innerHTML = vacio('tendencia', 'Todavía no hay historia', 'La inversión es de hoy: mañana ya vas a ver cómo evoluciona.');
            return;
          }
          const base = s.bases && s.bases[String(inv.id)];
          if ((E.vistaInv || leerVistaInv()) === 'real' && base) {
            const monS = s.moneda;
            const reales = puntosReales(s.puntos, (x, tasa) => (monS === 'USD' ? (tasa ? x * tasa : null) : x), base[1], 1);
            if (reales.length >= 2) {
              const fPesos = (v) => dinero(v, 'UYU');
              resumen.innerHTML = cabezaReal(reales[reales.length - 1], fPesos)
                + LEYENDA_REAL('Lo que vale') + (s.aviso ? `<span class="aviso-color">${svg('alerta', 16)}${esc(s.aviso)}</span>` : '');
              caja.innerHTML = graficoArea(reales, { formato: fPesos, nombre: `Valor real de ${inv.nombre}`, nombre2: 'Lo que pagaste', nombre3: 'Si no lo invertías', bicolor: true });
              return;
            }
          }
          const texto = pedido === 'MAX' ? `desde el ${fechaCorta(s.puntos[0][0], true)}` : RANGOS_TXT[pedido][1];
          const ultimoP = puntos[puntos.length - 1];
          resumen.innerHTML = cabezaSerie(ultimoP.v, puntos[0].v, formato, texto)
            + '<div class="leyenda-linea"><span><span class="trazo trazo-serie" aria-hidden="true"></span>Lo que vale</span></div>'
            + (s.aviso ? `<span class="aviso-color">${svg('alerta', 16)}${esc(s.aviso)}</span>` : '');
          caja.innerHTML = graficoArea(puntos, { formato, nombre: inv.nombre, bicolor: true });
        };
        form.addEventListener('click', (ev) => {
          const vista = ev.target.closest('[data-vista-det]');
          if (vista) {
            guardarVistaInv(vista.dataset.vistaDet);
            form.querySelectorAll('[data-vista-det]').forEach((x) => x.setAttribute('aria-pressed', String(x === vista)));
            cargar();
            return;
          }
          const b = ev.target.closest('[data-rango-det]');
          if (b) {
            rango = b.dataset.rangoDet;
            E.rangoDetalle = rango;
            form.querySelectorAll('[data-rango-det]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            cargar();
            return;
          }
          const ver = ev.target.closest('[data-ver-cotizacion]');
          if (ver) {
            E.cotSel = ver.dataset.verCotizacion;
            cerrarModal(true);
            location.hash = '#/cotizaciones';
          }
        });
        cargar();
      },
    });
  }

  function tarjetaDistribucion(d, cv, mon) {
    const cabeza = `<div class="tarjeta-titulos"><h2 id="t-dist" style="margin:0;font-size:calc(17px * var(--letra));font-weight:600">Dónde está tu dinero</h2></div>`;
    if (!d.distribucion.length) return cabeza + vacio('torta', 'Sin datos', 'Agregá inversiones para ver cómo se reparte tu dinero.');
    // mismo formato que "En qué gastaste": tipo y monto arriba, barra finita de su color abajo con el porcentaje
    const filas = d.distribucion.map((g) => `<div class="cat-fila inv-barra" style="--c:${g.color}">
      <div class="cat-linea"><span class="nombre">${esc(g.grupo)}</span><span class="valor">${esc(dinero(cv(g.valor_usd), mon, { redondo: true }))}</span></div>
      <div class="inv-barra-pie"><div class="cat-pista" aria-hidden="true"><div style="width:${Math.max(1, g.pct).toFixed(1)}%"></div></div>
        <span class="inv-peso">${esc(porcentaje(g.pct, false, 1))}</span></div></div>`).join('');
    return `${cabeza}<div class="lista-inv con-barras">${filas}</div>`;
  }

  function detalleInversion(i) {
    if (i.tipo === 'plazo') {
      const tasa = i.tasa_anual !== null && i.tasa_anual !== undefined ? i.tasa_anual : i.tasa_efectiva;
      const enUi = i.moneda_original === 'UI'
        ? ` · ${numeroTexto(i.cantidad_ui, 2)} UI` + (i.estado_valor === 'sin_cotizacion' ? ' · falta el valor de la UI' : ` · UI hoy ${numeroTexto(i.ui_hoy, 4)}`) : '';
      return `${i.dias_total} días${tasa !== undefined && tasa !== null ? ' · tasa anual ' + porcentaje(tasa, false) : ''}${enUi}`;
    }
    if (i.tipo === 'ui') {
      const base = `${numeroTexto(i.cantidad_ui, 2)} UI`;
      return i.estado_valor === 'sin_cotizacion' ? `${base} · falta el valor de la UI` : `${base} · UI hoy ${numeroTexto(i.ui_hoy, 4)}`;
    }
    if (i.tipo === 'mercado' || i.tipo === 'cripto') {
      if (i.estado_valor === 'sin_cotizacion') return `${i.simbolo} · sin cotización todavía`;
      if (i.estado_valor === 'moneda_distinta') return `${i.simbolo} · cotiza en ${i.precio_moneda}`;
      return `${numeroTexto(i.cantidad)} × ${dinero(i.precio, 'USD')} · ${i.simbolo}`;
    }
    return i.valor_manual !== null && i.valor_manual !== undefined ? `Valor cargado a mano${i.valor_manual_fecha ? ' el ' + fechaCorta(i.valor_manual_fecha) : ''}` : 'Sin valor actual cargado';
  }

  function filaInversion(i, cerrada) {
    let venc = '<span class="texto-apagado" style="font-size:calc(15px * var(--letra))">Sin vencimiento</span>';
    if (i.fecha_vencimiento) {
      const dias = i.dias_vencimiento;
      venc = `<span style="display:inline-flex;align-items:center;gap:10px;white-space:nowrap">${esc(fechaCorta(i.fecha_vencimiento, true))}${cerrada ? '' : dias < 0 ? '<span class="chip rojo">Venció</span>' : chipDias(dias, E.datos.inv.dias_aviso)}</span>`;
    }
    const acciones = cerrada
      ? `<button type="button" class="boton-icono" data-accion="reabrir-inv" data-id="${i.id}" title="Volver a activar" aria-label="Volver a activar ${esc(i.nombre)}">${svg('reabrir', 18)}</button>
         <button type="button" class="boton-icono" data-accion="borrar-inv" data-id="${i.id}" title="Eliminar" aria-label="Eliminar ${esc(i.nombre)}">${svg('basura', 18)}</button>`
      : `<button type="button" class="boton-icono" data-accion="editar-inv" data-id="${i.id}" title="Editar" aria-label="Editar ${esc(i.nombre)}">${svg('lapiz', 18)}</button>
         <button type="button" class="boton-icono" data-accion="cerrar-inv" data-id="${i.id}" title="Marcar como cobrada / cerrada" aria-label="Marcar ${esc(i.nombre)} como cobrada">${svg('archivar', 18)}</button>`;
    const sinCot = i.estado_valor === 'sin_cotizacion' ? ' <span class="chip ambar chico">sin cotización</span>' : '';
    return `<tr${cerrada ? ' style="opacity:.6"' : ''}>
      <td><div class="detalle-celda"><span class="swatch" style="background:${i.color}"></span><div class="texto"><span class="titulo"><button type="button" class="enlace-nombre" data-accion="ver-inv" data-id="${i.id}" title="Ver su gráfica">${esc(i.nombre)}</button>${cerrada ? ' <span class="chip gris chico">Cerrada</span>' : ''}</span><span class="sub">${esc(detalleInversion(i))}</span></div></div></td>
      <td class="sec nw">${esc(i.subtipo || i.grupo)}</td>
      <td class="der nw sec">${esc(dinero(i.invertido_moneda !== undefined ? i.invertido_moneda : i.monto_invertido, i.moneda_valor))}</td>
      <td class="der nw" style="font-weight:600">${esc(dinero(i.valor_actual, i.moneda_valor))}${sinCot}</td>
      <td class="der nw">${esc(dinero(i.ganancia, i.moneda_valor, { signo: true }))}</td>
      <td class="der nw">${delta(i.rend_pct, porcentaje(i.rend_pct, true))}</td>
      <td class="nw">${venc}</td>
      <td class="der nw">${acciones}</td></tr>`;
  }

  function tablaInversiones(d) {
    const filas = d.items.map((i) => filaInversion(i, false)).join('') + (E.verCerradas ? d.cerradas.map((i) => filaInversion(i, true)).join('') : '');
    const verCerradas = d.cerradas.length ? `<button type="button" class="enlace" data-accion="ver-cerradas">${E.verCerradas ? 'Ocultar cerradas' : `Ver cerradas (${d.cerradas.length})`}</button>` : '';
    return `<div class="tarjeta-cabeza" style="padding:20px 26px 8px"><h2 id="t-tabla">Tus inversiones</h2><span style="display:flex;gap:16px;align-items:center"><span class="texto-apagado">${d.items.length} activa${d.items.length === 1 ? '' : 's'}</span>${verCerradas}</span></div>
      <div class="tabla-caja">${filas ? `<table class="tabla borde-24 tabla-inv">
        <thead><tr><th scope="col">Instrumento</th><th scope="col">Tipo</th><th scope="col" class="der">Invertido</th><th scope="col" class="der">Valor actual</th><th scope="col" class="der">Ganancia</th><th scope="col" class="der">Rendimiento</th><th scope="col">Vencimiento</th><th scope="col" class="der"><span class="oculto-visual">Acciones</span></th></tr></thead>
        <tbody>${filas}</tbody></table>` : vacio('tendencia', 'No hay inversiones activas', 'Las que marcaste como cobradas están en "Ver cerradas".')}</div>`;
  }

  function tarjetaAvisos(d) {
    const cabeza = `<div class="tarjeta-titulos"><h2 id="t-av" style="margin:0;font-size:calc(17px * var(--letra));font-weight:600">Vencimientos y avisos</h2></div>`;
    const pie = '';
    if (!d.vencimientos.length) return cabeza + vacio('calendario', 'Sin vencimientos', 'Los plazos fijos, letras y bonos con fecha de vencimiento aparecen acá.') + pie;
    const items = d.vencimientos.map((v) => `<div class="vence-item" style="padding:10px 0;border-bottom:1px solid var(--linea)">${fechaBloque(v.fecha)}
      <div class="vence-texto"><span class="titulo">${esc(v.titulo)}</span><span class="detalle">${esc(detalleVencimiento(v))} · ${esc(v.dias < 0 ? 'venció ' + textoDias(v.dias) : textoDias(v.dias))}</span></div>
      <label class="casilla" style="min-height:44px;font-size:calc(14px * var(--letra))"><input type="checkbox" data-cambio="aviso-inv" data-id="${v.inversion_id}"${v.aviso ? ' checked' : ''}>Aviso</label></div>`).join('');
    return `${cabeza}<div class="lista-vence arriba" style="gap:0">${items}</div>${pie}`;
  }

  // ========================================================= COTIZACIONES
  function formatoCotizacion(clave, moneda) {
    if (clave === 'UI') return (v) => `$U ${numeroTexto(v, 4)}`;
    return (v) => dinero(v, moneda || 'USD');
  }
  async function paginaCotizaciones(id) {
    const [d, est] = await Promise.all([api('GET', '/cotizaciones/lista'), cargarBase()]);
    if (!vigente(id)) return;
    const aj = est.ajustes || {};
    E.datos.cot = d;
    if (!E.cotSel || !d.items.some((c) => c.clave === E.cotSel)) E.cotSel = d.items[0].clave;
    const sel = d.items.find((c) => c.clave === E.cotSel);
    if (!sel.rangos.includes(E.rangoCot)) E.rangoCot = '1M';
    const item = (c) => {
      const formato = formatoCotizacion(c.clave, c.moneda);
      const cambio = c.cambio_pct === null || c.cambio_pct === undefined ? ''
        : `<span class="cot-cambio ${c.cambio_pct >= 0 ? 'sube' : 'baja'}" title="Contra el día anterior">${c.cambio_pct >= 0 ? FLECHA_SUBE : FLECHA_BAJA}${esc(porcentaje(Math.abs(c.cambio_pct), false, 2))}</span>`;
      return `<button type="button" class="cot-item" data-accion="ver-cot" data-valor="${esc(c.clave)}" aria-pressed="${c.clave === E.cotSel}">
          <span class="cot-nombre"><strong>${esc(c.nombre)}</strong><span>${esc(c.detalle)}</span></span>
          <span class="cot-valor"><strong>${c.valor ? esc(formato(c.valor)) : '—'}</strong>${cambio}</span></button>`;
    };
    principal.className = 'principal p-cotizaciones';
    principal.innerHTML = `<header class="encabezado">
        <div class="encabezado-texto"><span class="encabezado-sub">${d.ultima_actualizacion ? `Actualizadas ${esc(momentoRelativo(d.ultima_actualizacion))}` : 'Todavía no se bajaron cotizaciones'}</span><h1>Cotizaciones</h1></div>
        <div class="acciones">
          ${selectorRango('data-rango-cot', E.rangoCot, sel.rangos, 'Período de la gráfica')}
          <button type="button" class="boton sec" data-accion="actualizar-cot" id="btn-actualizar">${svg('refrescar', 19)}Actualizar</button>
        </div>
      </header>
      <div class="cot-cuerpo">
        <nav class="tarjeta cot-lista con-ayuda" aria-label="Cotizaciones que sigue la app">${d.items.map(item).join('')}
          ${ayuda('cot-lista')}</nav>
        <section class="tarjeta cot-grafico con-ayuda" id="cot-grafico" aria-label="Gráfica de la cotización">${cargandoGrafico()}${ayuda('cot-grafico')}</section>
      </div>`;
    pintarGraficoCot(id);
  }
  async function pintarGraficoCot(id) {
    const caja = document.getElementById('cot-grafico');
    if (!caja || !E.datos.cot) return;
    const sel = E.datos.cot.items.find((c) => c.clave === E.cotSel);
    const rango = E.rangoCot;
    const titulo = `<div class="tarjeta-cabeza"><div class="tarjeta-titulos"><h2 id="t-cot">${esc(sel.nombre)}</h2><span class="sub">${esc(sel.detalle)}</span></div></div>`;
    caja.innerHTML = `${titulo}${cargandoGrafico(rango === 'MAX' || rango === '5A' ? 'Bajando la historia… la primera vez puede tardar un poco' : 'Armando la gráfica…')}${ayuda('cot-grafico')}`;
    let s;
    try {
      s = await api('GET', `/series/cotizacion?clave=${encodeURIComponent(sel.clave)}&rango=${rango}`);
    } catch (e) {
      if (vigente(id) && E.cotSel === sel.clave) caja.innerHTML = `${titulo}${vacio('x', 'No se pudo armar la gráfica', esc(e.message))}${ayuda('cot-grafico')}`;
      return;
    }
    if (!vigente(id) || E.cotSel !== sel.clave || E.rangoCot !== rango || !document.getElementById('cot-grafico')) return;
    const formato = formatoCotizacion(sel.clave, s.moneda);
    const puntos = s.puntos.map(([f, v]) => ({ t: tiempoDe(f), v, f: textoPunto(f, s.intradia) }));
    const fuente = s.fuente ? `<span class="texto-apagado cot-fuente">Fuente: ${esc(s.fuente)}</span>` : '';
    const aviso = s.aviso ? `<span class="aviso-color">${svg('alerta', 16)}${esc(s.aviso)}</span>` : '';
    if (puntos.length < 2) {
      caja.innerHTML = `${titulo}${aviso}${vacio('tendencia', 'Todavía no hay datos para este período', 'Probá con un período más largo o tocá Actualizar.')}${fuente}${ayuda('cot-grafico')}`;
      return;
    }
    const texto = s.rango === 'MAX' ? `desde el ${fechaCorta(s.puntos[0][0].slice(0, 10), true)}` : RANGOS_TXT[s.rango][1];
    const inicial = s.previo !== null && s.previo !== undefined ? s.previo : puntos[0].v;
    caja.innerHTML = `${titulo}${cabezaSerie(puntos[puntos.length - 1].v, inicial, formato, texto)}${aviso}
      <div class="cot-plot">${graficoArea(puntos, { formato, nombre: sel.nombre, previo: s.previo, intradia: s.intradia })}</div>${fuente}${ayuda('cot-grafico')}`;
  }

  // ========================================================= VENCIMIENTOS
  async function paginaVencimientos(id) {
    const d = await api('GET', '/vencimientos?dias=400');
    if (!vigente(id)) return;
    const filtro = E.filtroVenc;
    E.datos.venc = d;
    const items = d.items.filter((v) => filtro === 'todos' || (filtro === 'inversion' ? v.tipo === 'inversion'
      : filtro === 'cobro' ? (v.tipo === 'cobro' || (v.tipo === 'manual' && v.subtipo === 'cobro'))
      : filtro === 'deuda' ? (v.tipo === 'manual' && v.subtipo === 'deuda')
      : (v.tipo === 'cierre' || v.tipo === 'pago')));
    const chip = (valor, texto) => `<button type="button" data-accion="filtro-venc" data-valor="${valor}" aria-pressed="${filtro === valor}">${texto}</button>`;
    let cuerpo;
    if (!items.length) {
      cuerpo = vacio('calendario', 'No hay vencimientos', 'Cuando cargues plazos fijos, tarjetas de crédito, ingresos fijos o una fecha a mano, aparecen acá.',
        '<div class="acciones" style="justify-content:center"><button type="button" class="boton" data-accion="vman-nuevo">' + svg('mas', 18, 2.2) + 'Agregar fecha</button><button type="button" class="boton sec" data-accion="nueva-inv">Agregar inversión</button><a class="boton sec" href="#/medios">Agregar tarjeta</a></div>');
    } else {
      const grupos = [];
      items.forEach((v) => {
        const clave = v.dias < 0 ? 'vencidos' : v.fecha.slice(0, 7);
        let g = grupos.find((x) => x.clave === clave);
        if (!g) { g = { clave, items: [] }; grupos.push(g); }
        g.items.push(v);
      });
      cuerpo = grupos.map((g) => `<div class="grupo-mes">${g.clave === 'vencidos' ? 'Vencidos sin cerrar' : esc(nombreMes(g.clave))}</div>` +
        g.items.map((v) => `<div class="vence-item grande">${fechaBloque(v.fecha)}
          <div class="vence-texto"><span class="titulo">${esc(tituloVencimiento(v))}</span><span class="detalle">${esc(detalleVencimiento(v))}</span>
            ${v.tipo === 'manual' ? `<span class="vence-acciones"><button type="button" class="enlace" data-accion="vman-hecho" data-id="${v.manual_id}">${v.subtipo === 'cobro' ? 'Marcar cobrado' : 'Marcar pagado'}</button>
              <button type="button" class="enlace" data-accion="vman-editar" data-id="${v.manual_id}">Editar</button></span>` : ''}</div>
          ${v.tipo === 'inversion' && v.dias < 0 ? `<button type="button" class="boton sec chico" data-accion="cerrar-inv" data-id="${v.inversion_id}">Marcar como cobrada</button>` : ''}
          ${chipDias(v.dias, d.dias_aviso, v.tipo === 'manual' ? v.subtipo : v.tipo)}</div>`).join('')).join('');
    }
    principal.className = 'principal p-simple';
    principal.innerHTML = `<header class="encabezado">
        <div class="encabezado-texto"><h1>Vencimientos</h1></div>
        <div class="acciones"><div class="chips-filtro" role="group" aria-label="Mostrar">${chip('todos', 'Todos')}${chip('inversion', 'Inversiones')}${chip('tarjeta', 'Tarjetas')}${chip('cobro', 'Cobros')}${chip('deuda', 'Deudas')}</div>
          <button type="button" class="boton" data-accion="vman-nuevo">${svg('mas', 18, 2.2)}Agregar fecha</button>
          <form class="aviso-dias" id="venc-aviso" data-form="dias-aviso" title="Cuántos días antes de cada vencimiento te avisa la app">
            <label for="dias-aviso">Avisarme</label><input id="dias-aviso" name="dias" type="number" min="0" max="60" inputmode="numeric" value="${esc(String(d.dias_aviso ?? 3))}">
            <span>días antes</span></form></div>
      </header>
      <section class="tarjeta desplazable con-ayuda" aria-label="Lista de vencimientos">${cuerpo}${ayuda('vencimientos')}</section>`;
  }

  // ============================================================= TARJETAS
  // Ingresos, egresos, pases entre tus cuentas y total de un medio; una columna por moneda usada.
  function bloqueFlujo(flujo, sinDatos) {
    const monedas = ['UYU', 'USD'].filter((mon) => flujo && flujo[mon]);
    if (!monedas.length) return `<p class="texto-apagado sin-flujo">${esc(sinDatos)}</p>`;
    const cero = (v) => Math.abs(v) < 0.005;
    const celda = (valor, mon) => (cero(valor) ? '<td class="cero">—</td>' : `<td>${esc(dinero(valor, mon))}</td>`);
    const fila = (etiqueta, celdas, clase) => `<tr${clase ? ` class="${clase}"` : ''}><th scope="row">${etiqueta}</th>${celdas}</tr>`;
    const hayPases = monedas.some((mon) => flujo[mon].entradas || flujo[mon].salidas);
    const cabeza = monedas.length > 1
      ? `<thead><tr><td></td>${monedas.map((mon) => `<th scope="col">${mon === 'UYU' ? 'Pesos' : 'Dólares'}</th>`).join('')}</tr></thead>` : '';
    const pases = hayPases ? fila('Entre mis cuentas', monedas.map((mon) => {
      const f = flujo[mon];
      if (!f.entradas && !f.salidas) return '<td class="cero">—</td>';
      const detalle = [f.entradas ? `Entraron ${dinero(f.entradas, mon)}` : '', f.salidas ? `salieron ${dinero(f.salidas, mon)}` : '']
        .filter(Boolean).join(', ');
      return `<td title="${esc(mayus(detalle))}">${esc(dinero(f.entradas - f.salidas, mon, { signo: true }))}</td>`;
    }).join(''), 'pases') : '';
    const total = fila('Total', monedas.map((mon) => {
      const n = flujo[mon].neto;
      return `<td class="${cero(n) ? '' : n > 0 ? 'texto-positivo' : 'texto-negativo'}">${esc(dinero(n, mon, { signo: true }))}</td>`;
    }).join(''), 'total');
    // con pesos y dólares, una tablita por moneda (una abajo de la otra): en dos columnas los montos no entraban
    if (monedas.length > 1) {
      return `<div class="flujo-monedas">${monedas.map((mon) => `<div class="flujo-moneda"><span class="seccion-titulo">${mon === 'UYU' ? 'Pesos' : 'Dólares'}</span>${bloqueFlujo({ [mon]: flujo[mon] }, sinDatos)}</div>`).join('')}</div>`;
    }
    return `<table class="flujo-medio">${cabeza}<tbody>
        ${fila('Ingresos', monedas.map((mon) => celda(flujo[mon].ingresos, mon)).join(''))}
        ${fila('Egresos', monedas.map((mon) => celda(-flujo[mon].egresos, mon)).join(''))}
        ${pases}${total}</tbody></table>`;
  }

  async function paginaTarjetas(id) {
    const d = await api('GET', `/tarjetas?${qPeriodo()}`);
    if (!vigente(id)) return;
    const periodoTexto = textoPeriodo();
    const activos = d.items.filter((m) => m.activo);
    const ocultos = d.items.filter((m) => !m.activo);
    const consumo = (c) => {
      if (!c) return '—';
      const partes = [];
      if (c.UYU) partes.push(dinero(c.UYU, 'UYU'));
      if (c.USD) partes.push(dinero(c.USD, 'USD'));
      return partes.length ? partes.join(' · ') : dinero(0, 'UYU');
    };
    const tarjeta = (m) => {
      let extra = '';
      if (m.tipo === 'credito') {
        const c = m.ciclo;
        extra = c ? `<dt>Próximo cierre</dt><dd>${esc(fechaCorta(c.cierre))} <span class="texto-apagado">(${esc(textoDias(diasEntre(hoyIso(), c.cierre)))})</span></dd>
          <dt>Vence el pago</dt><dd>${c.pago ? esc(fechaCorta(c.pago)) + ` <span class="texto-apagado">(${esc(textoDias(diasEntre(hoyIso(), c.pago)))})</span>` : 'Sin día de pago'}</dd>
          <dt>Consumo del ciclo</dt><dd>${esc(consumo(m.consumo_ciclo))}</dd>`
          : '<dt>Cierre</dt><dd>Sin día de cierre</dd>';
        extra = `<div class="pila-chica"><span class="seccion-titulo">Tarjeta de crédito</span><dl class="datos-medio">${extra}</dl></div>`;
      }
      const cantidad = m.cantidad ? `<button type="button" class="enlace" data-accion="ver-movs-medio" data-id="${m.id}">${m.cantidad} movimiento${m.cantidad === 1 ? '' : 's'} ${esc(periodoTexto)}</button>` : '';
      return `<section class="tarjeta tarjeta-medio${m.activo ? '' : ' inactivo'}" aria-label="${esc(nombreMedio(m))}">
        <div class="cabeza"><span class="icono-circulo">${svg(ICONO_MEDIO[m.tipo] || 'tarjeta', 19)}</span>
          <div class="pila-chica" style="gap:2px;flex:1;min-width:0"><span class="nombre">${esc(m.nombre)}${m.ultimos4 ? ` <span class="texto-apagado" style="font-size:calc(15px * var(--letra))">••${esc(m.ultimos4)}</span>` : ''}</span></div>
          <span class="chip gris">${esc(TIPOS_MEDIO[m.tipo] || m.tipo)}</span></div>
        ${bloqueFlujo(m.flujo, `Sin movimientos ${periodoTexto}`)}
        ${cantidad}
        ${extra}
        <div class="pie">${ayuda(m.tipo === 'credito' ? 'medio-credito' : 'medio')}${m.activo
          ? `<button type="button" class="boton sec chico" data-accion="editar-medio" data-id="${m.id}">${svg('lapiz', 17)}Editar</button>
             <button type="button" class="boton peligro chico" data-accion="borrar-medio" data-id="${m.id}">Quitar</button>`
          : `<button type="button" class="boton sec chico" data-accion="mostrar-medio" data-id="${m.id}">Volver a mostrar</button>`}</div>
      </section>`;
    };
    const sinMedio = d.sin_medio && d.sin_medio.cantidad ? `<section class="tarjeta tarjeta-medio sin-medio con-ayuda" aria-label="Sin medio de pago">${ayuda('sin-medio')}
        <div class="cabeza"><span class="icono-circulo">${svg('lista', 19)}</span>
          <div class="pila-chica" style="gap:2px;flex:1;min-width:0"><span class="nombre">Sin medio de pago</span></div></div>
        ${bloqueFlujo(d.sin_medio.monedas, '')}
        <button type="button" class="enlace" data-accion="ver-movs-medio" data-id="sin">${d.sin_medio.cantidad} movimiento${d.sin_medio.cantidad === 1 ? '' : 's'} sin medio de pago</button>
        <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">Editalos y elegí de qué cuenta salieron para que cuenten en ella.</span>
      </section>` : '';
    principal.className = 'principal p-simple';
    principal.innerHTML = `<header class="encabezado">
        <div class="encabezado-texto"><h1>Medios de pago</h1></div>
        <div class="acciones">
          ${selectorPeriodo()}
          <button type="button" class="boton" data-accion="nuevo-medio">${svg('mas', 19, 2.2)}Agregar medio de pago</button>
        </div>
      </header>
      <div class="desplazable pila" style="gap:24px">
        <div class="rejilla-tarjetas">${activos.map(tarjeta).join('')}${sinMedio}</div>
        ${ocultos.length ? `<div class="grupo-mes">Ocultos (usados en movimientos viejos)</div><div class="rejilla-tarjetas">${ocultos.map(tarjeta).join('')}</div>` : ''}
      </div>`;
  }

  // =========================================================== PRESUPUESTO
  function seccionIngresosFijos(lista) {
    const filas = lista.map((f) => {
      let estado;
      if (!f.activo) estado = '<span class="chip gris chico">En pausa</span>';
      else if (f.este_mes && f.este_mes.estado === 'cargado') estado = `<span class="chip verde chico">Este mes: cargado el ${esc(fechaCorta(f.este_mes.fecha))}</span>`;
      else if (f.proximo) estado = `<span class="chip ${f.proximo.dias <= 7 ? 'verde' : 'gris'} chico">Próximo: ${esc(fechaConDia(f.proximo.fecha))} · ${esc(textoDias(f.proximo.dias))}</span>`;
      else estado = '';
      const medio = f.medio_nombre ? ` · ${esc(nombreMedio({ nombre: f.medio_nombre, ultimos4: f.medio_ultimos4 }))}` : '';
      return `<div class="fijo-fila${f.activo ? '' : ' pausado'}">
        ${circuloCat(f.categoria_nombre || 'Sueldo')}
        <div class="texto"><span class="titulo">${esc(f.descripcion)}</span>
          <span class="regla">${esc(f.texto_regla)}${medio}${f.monto_variable ? ' · monto variable' : ''}</span>
          <span>${estado}</span></div>
        <span class="monto-fijo">${esc(dinero(f.monto, f.moneda))}</span>
        <div class="acciones-fila">
          <button type="button" class="boton-icono" data-accion="editar-fijo" data-id="${f.id}" aria-label="Editar ${esc(f.descripcion)}" title="Editar">${svg('lapiz', 17)}</button>
          <button type="button" class="boton-icono" data-accion="pausar-fijo" data-id="${f.id}" aria-label="${f.activo ? 'Pausar' : 'Reactivar'} ${esc(f.descripcion)}" title="${f.activo ? 'Pausar' : 'Reactivar'}">${svg(f.activo ? 'archivar' : 'reabrir', 17)}</button>
          <button type="button" class="boton-icono" data-accion="borrar-fijo" data-id="${f.id}" aria-label="Eliminar ${esc(f.descripcion)}" title="Eliminar">${svg('basura', 17)}</button>
        </div></div>`;
    }).join('');
    const cuerpo = lista.length ? `<div>${filas}</div>`
      : vacio('repetir', 'Sin ingresos fijos', '¿Cobrás un sueldo u otro ingreso todos los meses? Configuralo una vez y se carga solo el día que cobrás.',
        `<button type="button" class="boton" data-accion="nuevo-fijo">${svg('mas', 19, 2.2)}Agregar ingreso fijo</button>`);
    return `<section class="tarjeta pila con-ayuda" aria-labelledby="t-fijos">${ayuda('pres-fijos')}
        <div class="tarjeta-cabeza"><div class="tarjeta-titulos"><h2 id="t-fijos">Ingresos fijos</h2></div>
          ${lista.length ? `<button type="button" class="boton sec chico" data-accion="nuevo-fijo">${svg('mas', 17, 2.2)}Agregar</button>` : ''}</div>
        ${cuerpo}
      </section>`;
  }

  async function paginaPresupuesto(id) {
    const [d, listaFijos] = await Promise.all([api('GET', `/presupuesto?mes=${E.mes}`), api('GET', '/ingresos-fijos')]);
    if (!vigente(id)) return;
    E.datos.fijos = listaFijos.items;
    const total = d.presupuesto_total;
    const p = total ? d.gastado_total / total : null;
    const gastos = d.categorias.filter((c) => c.tipo === 'gasto');
    const ingresos = d.categorias.filter((c) => c.tipo === 'ingreso');
    const sumaCat = gastos.reduce((s, c) => s + (c.activa && c.presupuesto ? c.presupuesto : 0), 0);
    const filaCat = (c) => {
      const prog = c.presupuesto ? Math.min(100, (c.gastado / c.presupuesto) * 100) : null;
      const excedido = c.presupuesto && c.gastado > c.presupuesto;
      return `<tr${c.activa ? '' : ' style="opacity:.55"'}>
        <td class="pres-nombre">${iconoCat(c.nombre)}<span style="font-weight:500">${esc(c.nombre)}</span>${c.activa ? '' : ' <span class="chip gris chico">Oculta</span>'}</td>
        <td class="der"><label class="oculto-visual" for="pres-${c.id}">Presupuesto de ${esc(c.nombre)}</label>
          <input id="pres-${c.id}" class="input-presupuesto" inputmode="decimal" placeholder="Sin límite" data-cambio="presupuesto-cat" data-id="${c.id}" value="${esc(editableMonto(c.presupuesto))}"></td>
        <td class="der nw">${esc(dinero(c.gastado, 'UYU'))}</td>
        <td>${prog !== null ? `<div class="progreso-cat"><div class="progreso${excedido ? ' excedido' : ''}" aria-hidden="true"><div style="width:${prog.toFixed(1)}%"></div></div><span class="texto-apagado" style="min-width:44px;text-align:right">${Math.round((c.gastado / c.presupuesto) * 100)}%</span></div>` : '<span class="texto-apagado">—</span>'}</td>
        <td class="der nw">
          <button type="button" class="boton-icono" data-accion="renombrar-cat" data-id="${c.id}" title="Cambiar nombre" aria-label="Cambiar nombre de ${esc(c.nombre)}">${svg('lapiz', 17)}</button>
          <button type="button" class="boton-icono" data-accion="ocultar-cat" data-id="${c.id}" title="${c.activa ? 'Ocultar' : 'Mostrar'}" aria-label="${c.activa ? 'Ocultar' : 'Mostrar'} ${esc(c.nombre)}">${svg(c.activa ? 'archivar' : 'reabrir', 17)}</button>
          <button type="button" class="boton-icono" data-accion="borrar-cat" data-id="${c.id}" title="Eliminar" aria-label="Eliminar ${esc(c.nombre)}">${svg('basura', 17)}</button>
        </td></tr>`;
    };
    const filaIngreso = (c) => `<div class="inv-fila" style="min-height:52px${c.activa ? '' : ';opacity:.55'}">${iconoCat(c.nombre, 'grande')}<div class="texto"><span>${esc(c.nombre)}</span>${c.activa ? '' : '<span>Oculta</span>'}</div>
      <button type="button" class="boton-icono" data-accion="renombrar-cat" data-id="${c.id}" aria-label="Cambiar nombre de ${esc(c.nombre)}">${svg('lapiz', 17)}</button>
      <button type="button" class="boton-icono" data-accion="ocultar-cat" data-id="${c.id}" aria-label="${c.activa ? 'Ocultar' : 'Mostrar'} ${esc(c.nombre)}">${svg(c.activa ? 'archivar' : 'reabrir', 17)}</button>
      <button type="button" class="boton-icono" data-accion="borrar-cat" data-id="${c.id}" aria-label="Eliminar ${esc(c.nombre)}">${svg('basura', 17)}</button></div>`;
    principal.className = 'principal p-simple';
    principal.innerHTML = `<header class="encabezado">
        <div class="encabezado-texto"><span class="encabezado-sub">${esc(nombreMes(E.mes))}</span><h1>Presupuesto</h1></div>
        <div class="acciones">${pasoMes()}</div>
      </header>
      <div class="desplazable">
        <div class="dos-mitades">
          <section class="tarjeta pila con-ayuda" aria-labelledby="t-total">${ayuda('pres-total')}
            <div class="tarjeta-titulos"><h2 id="t-total" style="margin:0;font-size:calc(17px * var(--letra))">Presupuesto mensual</h2></div>
            <form class="campo-linea" data-form="presupuesto-total">
              <label class="campo" style="flex:1;min-width:200px"><span>Monto por mes</span><input name="monto" inputmode="decimal" placeholder="Ej: 55.000" value="${esc(editableMonto(total))}"></label>
              <button type="submit" class="boton">Guardar</button>
              ${total ? '<button type="button" class="boton texto" data-accion="quitar-presupuesto">Quitar</button>' : ''}
            </form>
            ${total ? `<div class="pila-chica"><div class="progreso${p > 1 ? ' excedido' : ''}" aria-hidden="true"><div style="width:${Math.min(100, p * 100).toFixed(1)}%"></div></div>
              <span class="texto-sec">Gastaste ${esc(dinero(d.gastado_total, 'UYU', { redondo: true }))} de ${esc(dinero(total, 'UYU', { redondo: true }))} (${Math.round(p * 100)}%) en ${MESES[Number(E.mes.slice(5)) - 1]}.</span></div>`
              : `<span class="texto-sec">Este mes llevás gastado ${esc(dinero(d.gastado_total, 'UYU', { redondo: true }))}.</span>`}
            ${sumaCat ? `<span class="texto-apagado">La suma de los presupuestos por categoría es ${esc(dinero(sumaCat, 'UYU', { redondo: true }))}.</span>` : ''}
          </section>
          ${seccionIngresosFijos(listaFijos.items)}
          <section class="tarjeta pila con-ayuda" aria-labelledby="t-ing">${ayuda('pres-ing')}
            <div class="tarjeta-titulos"><h2 id="t-ing" style="margin:0;font-size:calc(17px * var(--letra))">Categorías de ingreso</h2></div>
            <div>${ingresos.map(filaIngreso).join('')}</div>
            <form class="campo-linea" data-form="nueva-cat" data-tipo="ingreso">
              <label class="campo" style="flex:1;min-width:200px"><span>Nueva categoría de ingreso</span><input name="nombre" maxlength="40" placeholder="Ej: Aguinaldo"></label>
              <button type="submit" class="boton sec">Agregar</button>
            </form>
          </section>
        </div>
        <section class="tarjeta pila con-ayuda" style="margin-top:24px" aria-labelledby="t-cats">${ayuda('pres-cats')}
          <div class="tarjeta-titulos"><h2 id="t-cats" style="margin:0;font-size:calc(17px * var(--letra))">Por categoría</h2></div>
          <div class="tabla-caja"><table class="tabla borde-0 tabla-pres">
            <thead><tr><th scope="col">Categoría</th><th scope="col" class="der">Presupuesto ($U)</th><th scope="col" class="der">Gastado</th><th scope="col">Uso</th><th scope="col" class="der"><span class="oculto-visual">Acciones</span></th></tr></thead>
            <tbody>${gastos.map(filaCat).join('')}</tbody></table></div>
          ${d.sin_categoria ? `<span class="texto-apagado">Además, ${esc(dinero(d.sin_categoria, 'UYU'))} de gastos sin categoría.</span>` : ''}
          <form class="campo-linea" data-form="nueva-cat" data-tipo="gasto">
            <label class="campo" style="flex:1;min-width:220px;max-width:420px"><span>Nueva categoría de gasto</span><input name="nombre" maxlength="40" placeholder="Ej: Mascotas"></label>
            <button type="submit" class="boton sec">Agregar categoría</button>
          </form>
        </section>
      </div>`;
  }

  // ================================================================ AJUSTES
  function seccionCorreo(cor) {
    const configurado = cor.usuario && cor.tiene_clave;
    const chipEstado = !configurado ? '<span class="chip azul">Sin configurar</span>'
      : cor.activo ? '<span class="chip verde">Activo</span>' : '<span class="chip gris">En pausa</span>';
    const ultimo = cor.ultimo_resultado;
    const lineaUltima = cor.ultima_revision
      ? `<span>${esc(momentoRelativo(cor.ultima_revision))}${ultimo && ultimo.mensaje ? ' · ' + esc(ultimo.mensaje) : ''}</span>
         ${ultimo && !ultimo.ok && ultimo.mensaje ? '<span class="chip ambar" style="white-space:normal;align-self:flex-start">No se pudo leer el correo esa vez</span>' : ''}`
      : '<span class="texto-apagado">Todavía no se revisó el correo.</span>';
    const etiquetas = {
      cargado: '<span class="chip verde chico">Cargado</span>',
      repetido: '<span class="chip gris chico">Ya estaba</span>',
      ignorado: '<span class="chip gris chico">Sin movimiento</span>',
      error: '<span class="chip rojo chico">Error</span>',
    };
    const filas = (cor.recientes || []).map((c) => `<tr>
        <td class="sec nw">${c.recibido_en ? esc(fechaCorta(c.recibido_en.slice(0, 10))) + ' · ' + esc(c.recibido_en.slice(11, 16)) : '—'}</td>
        <td style="overflow-wrap:anywhere">${esc(c.asunto || '(sin asunto)')}${c.detalle && c.resultado !== 'cargado' ? `<div class="texto-apagado" style="font-size:calc(13px * var(--letra))">${esc(c.detalle)}</div>` : ''}</td>
        <td class="nw">${etiquetas[c.resultado] || esc(c.resultado)}</td></tr>`).join('');
    const tabla = filas
      ? `<div class="tabla-caja" style="max-height:340px"><table class="tabla borde-0"><thead><tr><th scope="col">Recibido</th><th scope="col">Asunto</th><th scope="col">Resultado</th></tr></thead><tbody>${filas}</tbody></table></div>`
      : '<span class="texto-apagado">Acá vas a ver los últimos mails del banco que leyó la app.</span>';
    return `<section class="tarjeta pila" aria-labelledby="a-correo" style="grid-column:1/-1">
        <div class="tarjeta-cabeza"><div class="tarjeta-titulos"><h2 id="a-correo">Correo · avisos del banco</h2>
          <span class="sub">Lee en tu Gmail los mails de ${esc((cor.bancos || ['BROU']).join(' y '))} y carga los movimientos solos, como "Por revisar"</span></div>${chipEstado}</div>
        <div class="dos-mitades" style="gap:32px">
          <form class="pila" data-form="correo" autocomplete="off" novalidate>
            <label class="campo"><span>Tu Gmail</span><input name="usuario" type="email" autocomplete="off" spellcheck="false" placeholder="nombre@gmail.com" value="${esc(cor.usuario || '')}"></label>
            <label class="campo"><span>Contraseña de aplicación</span>
              <input name="clave" type="password" autocomplete="new-password" spellcheck="false" placeholder="${cor.tiene_clave ? 'Ya está guardada · pegá otra solo si la cambiaste' : 'Las 16 letras que te dio Google'}">
              <span class="ayuda">No es tu contraseña de Gmail: la creás en myaccount.google.com/apppasswords. Se guarda cifrada y solo en esta computadora.</span></label>
            <label class="campo" style="max-width:260px"><span>Leer mails desde</span><input name="desde" type="date" max="${esc(hoyIso())}" value="${esc(cor.desde || '')}"></label>
            <label class="casilla" style="min-height:44px"><input type="checkbox" name="activo"${!configurado || cor.activo ? ' checked' : ''}>Revisar solo al abrir la app y cada 30 minutos</label>
            <div class="acciones" style="justify-content:flex-start">
              <button type="submit" class="boton" data-correo-guardar>${svg('check', 18, 2.2)}${configurado ? 'Guardar y revisar' : 'Conectar y revisar'}</button>
              ${configurado ? `<button type="button" class="boton sec" data-accion="correo-revisar">${svg('refrescar', 18)}Revisar ahora</button>
              <button type="button" class="boton texto peligro" data-accion="correo-olvidar">Desconectar</button>` : ''}
            </div>
            <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">La app solo lee: no marca mails como leídos, no los mueve ni los borra. Cada mail se procesa una sola vez, aunque lo hayas abierto.</span>
          </form>
          <div class="pila">
            <div class="ajuste-fila"><span class="seccion-titulo">Última revisión</span>${lineaUltima}</div>
            <div class="ajuste-fila"><span class="seccion-titulo">Últimos mails leídos</span>${tabla}</div>
          </div>
        </div>
      </section>`;
  }

  function hace(segundos) {
    if (!segundos) return 'todavía no';
    const d = Math.max(0, Date.now() / 1000 - segundos);
    if (d < 60) return 'recién';
    if (d < 3600) return `hace ${Math.round(d / 60)} min`;
    if (d < 86400) return `hace ${Math.round(d / 3600)} h`;
    return `hace ${Math.round(d / 86400)} días`;
  }

  function seccionNube(n) {
    n = n || {};
    const titulo = `<div class="tarjeta-cabeza"><div class="tarjeta-titulos"><h2 id="a-nube">Nube · PC y celular</h2></div>
        ${n.conectado ? '<span class="chip verde">Sincronizada</span>' : '<span class="chip azul">Sin conectar</span>'}</div>`;
    const estado = n.conectado ? `<div class="ajuste-fila"><span class="seccion-titulo">Estado</span>
        <span>${esc(n.correo || '')}${n.correo ? ' · ' : ''}Última sincronización: ${esc(hace(n.ultimo_contacto))} · ${esc(String(n.seq || 0))} cambios guardados</span>
        ${n.ultimo_error ? `<span class="chip ambar" style="white-space:normal;align-self:flex-start">${esc(n.ultimo_error)}</span>` : ''}</div>` : '';
    if (ES_WEB) {
      return `<section class="tarjeta pila" aria-labelledby="a-nube" style="grid-column:1/-1">${titulo}${estado}
        <div class="acciones" style="justify-content:flex-start;flex-wrap:wrap">
          <button type="button" class="boton" data-accion="nube-sincronizar">${svg('refrescar', 18)}Sincronizar ahora</button>
          <button type="button" class="boton sec" data-accion="nube-clave">Cambiar contraseña</button>
          <button type="button" class="boton texto peligro" data-accion="nube-salir-web">Cerrar sesión en este celular</button></div>
        <span class="texto-apagado">El mail del BROU lo lee la PC: si está apagada, espera hasta que la prendas. Los avisos del banco y WhatsApp se cargan sin la PC.</span>
      </section>`;
    }
    if (!n.conectado) {
      // 2.6: Entrar / Crear cuenta (mismo estilo que el celular)
      const pest = `<div class="segmentado" role="group" aria-label="Cuenta" style="align-self:flex-start">
          <button type="button" data-accion="nube-modo" data-modo="entrar" aria-pressed="${E.nubeModo !== 'crear'}">Entrar</button>
          <button type="button" data-accion="nube-modo" data-modo="crear" aria-pressed="${E.nubeModo === 'crear'}">Crear cuenta</button></div>`;
      let cuerpo;
      if (E.nubeModo === 'enviado') {
        cuerpo = `<div class="pila" style="max-width:560px">
          <strong>Revisá tu correo</strong>
          <span>Te mandamos un mail a <b>${esc(E.nubeCorreo || '')}</b>. Tocá el link para confirmar tu cuenta y después entrá acá.</span>
          <span class="texto-apagado">Si no aparece, mirá en Spam.</span>
          <div class="acciones" style="justify-content:flex-start"><button type="button" class="boton" data-accion="nube-modo" data-modo="entrar">Ir a entrar</button></div></div>`;
      } else if (E.nubeModo === 'crear') {
        cuerpo = `${pest}<form class="pila" data-form="nube-crear" autocomplete="off" novalidate style="max-width:560px">
          <label class="campo"><span>Correo</span><input name="correo" type="email" autocomplete="username" value="${esc(E.nubeCorreo || '')}"></label>
          <label class="campo"><span>Contraseña</span><input name="clave" type="password" autocomplete="new-password"><span class="ayuda">Mínimo 8 letras o números</span></label>
          <label class="campo"><span>Repetí la contraseña</span><input name="clave2" type="password" autocomplete="new-password"></label>
          <div class="acciones" style="justify-content:flex-start"><button type="submit" class="boton">Crear cuenta</button></div>
          <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">Te mandamos un mail para confirmar. Tus datos quedan en tu cuenta, separados de los de cualquier otra persona.</span>
        </form>`;
      } else {
        cuerpo = `${pest}<form class="pila" data-form="nube" autocomplete="off" novalidate style="max-width:560px">
          <label class="campo"><span>Correo</span><input name="correo" type="email" autocomplete="username" value="${esc(E.nubeCorreo || '')}"></label>
          <label class="campo"><span>Contraseña</span><input name="clave" type="password" autocomplete="current-password"></label>
          <div class="acciones" style="justify-content:flex-start;flex-wrap:wrap"><button type="submit" class="boton">${svg('check', 18, 2.2)}Conectar esta PC</button>
            <button type="button" class="boton texto" data-accion="nube-recuperar">¿Olvidaste tu contraseña?</button></div>
          <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">La primera vez se suben tus datos de esta PC (antes se guarda una copia). Después, cada cambio se guarda en la nube y aparece en el celular.</span>
        </form>`;
      }
      const cerrada = n.sesion_cerrada && E.nubeModo !== 'crear' && E.nubeModo !== 'enviado'
        ? '<span class="chip ambar" style="white-space:normal;align-self:flex-start">Se cerró la sesión (por ejemplo, porque cambiaste la contraseña). Entrá de nuevo: tus datos siguen como estaban.</span>' : '';
      return `<section class="tarjeta pila" aria-labelledby="a-nube" style="grid-column:1/-1">${titulo}${cerrada}${cuerpo}</section>`;
    }
    return `<section class="tarjeta pila" aria-labelledby="a-nube" style="grid-column:1/-1">${titulo}${estado}
      <div class="acciones" style="justify-content:flex-start;flex-wrap:wrap">
        <button type="button" class="boton" data-accion="nube-sincronizar">${svg('refrescar', 18)}Sincronizar ahora</button>
        <button type="button" class="boton sec" data-accion="nube-clave">Cambiar contraseña</button>
        <button type="button" class="boton texto peligro" data-accion="nube-salir">Desconectar esta PC</button></div>
    </section>`;
  }

  const NUMERO_BOT = '+1 555 155 5788';
  function seccionWhatsapp(wa) {
    const configurado = wa.configurado;
    const chipEstado = !configurado ? '<span class="chip azul">Sin configurar</span>'
      : wa.activo ? '<span class="chip verde">Activo</span>' : '<span class="chip gris">En pausa</span>';
    const ultimo = wa.ultimo_resultado;
    const lineaUltima = wa.ultima_revision
      ? `<span>${esc(momentoRelativo(wa.ultima_revision))}${ultimo && ultimo.mensaje ? ' · ' + esc(ultimo.mensaje) : ''}</span>
         ${ultimo && !ultimo.ok && ultimo.mensaje ? '<span class="chip ambar" style="white-space:normal;align-self:flex-start">No se pudo revisar el buzón esa vez. Los mensajes siguen guardados allá.</span>' : ''}`
      : '<span class="texto-apagado">Todavía no se revisó el buzón.</span>';
    const etiquetas = {
      cargado: '<span class="chip verde chico">Cargado</span>',
      revisar: '<span class="chip ambar chico">Para revisar</span>',
      no_entendido: '<span class="chip gris chico">Sin monto</span>',
      error: '<span class="chip rojo chico">Error</span>',
    };
    const filas = (wa.recientes || []).map((m) => `<tr>
        <td class="sec nw">${m.recibido_en ? esc(fechaCorta(m.recibido_en.slice(0, 10))) + ' · ' + esc(m.recibido_en.slice(11, 16)) : '—'}</td>
        <td style="overflow-wrap:anywhere;white-space:pre-line">${esc(m.texto || '')}${m.detalle ? `<div class="texto-apagado" style="font-size:calc(13px * var(--letra))">${esc(m.detalle)}</div>` : ''}</td>
        <td class="nw">${etiquetas[m.resultado] || esc(m.resultado)}</td></tr>`).join('');
    const tabla = filas
      ? `<div class="tabla-caja" style="max-height:340px"><table class="tabla borde-0"><thead><tr><th scope="col">Recibido</th><th scope="col">Mensaje</th><th scope="col">Resultado</th></tr></thead><tbody>${filas}</tbody></table></div>`
      : '<span class="texto-apagado">Acá vas a ver los últimos mensajes que llegaron.</span>';
    const pasos = configurado ? '' : `<ol class="pila" style="margin:0;padding-left:22px;gap:6px">
        <li>Tocá <b>Crear token</b>. La app te muestra un código.</li>
        <li>Copialo y pegalo en Supabase → Edge Functions → <b>Secrets</b>, con el nombre <code>BANDEJA_TOKEN</code>.</li>
        <li>Volvé acá y tocá <b>Revisar ahora</b>.</li></ol>`;
    return `<section class="tarjeta pila" aria-labelledby="a-wa" style="grid-column:1/-1">
        <div class="tarjeta-cabeza"><div class="tarjeta-titulos"><h2 id="a-wa">WhatsApp · gastos por mensaje</h2>
          <span class="sub">Mandale tus gastos al ${esc(NUMERO_BOT)} y se cargan solos. Los dos tildes azules quieren decir que el mensaje quedó guardado.</span></div>${chipEstado}</div>
        <div class="dos-mitades" style="gap:32px">
          <form class="pila" data-form="whatsapp" autocomplete="off" novalidate>
            ${pasos}
            <label class="campo"><span>Dirección del buzón</span><input name="url" spellcheck="false" value="${esc(wa.url || '')}">
              <span class="ayuda">Es la función "bandeja" de tu proyecto de Supabase. No hace falta cambiarla.</span></label>
            <label class="casilla" style="min-height:44px"><input type="checkbox" name="activo"${!configurado || wa.activo ? ' checked' : ''}>Revisar al abrir la app y cada ${esc(String(wa.minutos || 2))} minutos</label>
            <div class="acciones" style="justify-content:flex-start;flex-wrap:wrap">
              ${configurado ? `<button type="button" class="boton" data-accion="wa-revisar">${svg('refrescar', 18)}Revisar ahora</button>
              <button type="submit" class="boton sec">${svg('check', 18, 2.2)}Guardar</button>
              <button type="button" class="boton texto" data-accion="wa-token">Crear otro token</button>
              <button type="button" class="boton texto peligro" data-accion="wa-olvidar">Desconectar</button>`
              : `<button type="button" class="boton" data-accion="wa-token">${svg('mas', 18, 2.2)}Crear token</button>`}
            </div>
            <div class="pila" style="gap:4px"><span class="seccion-titulo">Cómo escribirle</span>
              <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">"gasté 1.200 en farmacia con la visa" · "ayer 350 de taxi" · "cobré el sueldo 68.500" · "netflix 15 dólares" · "el viernes 800 cena". Varios gastos van en renglones separados.
              Si no entiende la categoría, el movimiento queda "Por revisar". Cuando lo corregís y lo confirmás, aprende para la próxima.</span></div>
            <div class="pila" style="gap:6px"><span class="seccion-titulo">Audios</span><div id="wa-voz" class="pila" style="gap:6px">${htmlVoz(wa.voz || {})}</div></div>
          </form>
          <div class="pila">
            <div class="ajuste-fila"><span class="seccion-titulo">Última revisión</span>${lineaUltima}</div>
            <div class="ajuste-fila"><span class="seccion-titulo">Últimos mensajes</span>${tabla}</div>
          </div>
        </div>
      </section>`;
  }

  function htmlVoz(v) {
    if (!v.soportado) return '<span class="texto-apagado">Los audios se pasan a texto en la computadora con Windows.</span>';
    if (v.instalado) {
      return `<span class="chip verde chico" style="align-self:flex-start">Audios activos</span>
        <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">Mandá un audio diciendo el gasto, por ejemplo "gasté mil doscientos en la farmacia con la visa". Se pasa a texto en esta computadora (no se manda a ningún servicio) y queda "Por revisar" hasta que aprende.</span>`;
    }
    if (v.instalando) {
      const pct = v.total ? Math.min(100, Math.round((v.bajado / v.total) * 100)) : 0;
      const mb = (n) => Math.round((n || 0) / 1048576);
      return `<span>${esc(v.paso || 'Preparando…')}${v.total ? ` · ${mb(v.bajado)} de ${mb(v.total)} MB` : ''}</span>
        <div class="progreso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div style="width:${pct}%"></div></div>
        <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">Podés seguir usando la app mientras baja.</span>`;
    }
    return `${v.error ? `<span class="chip rojo chico" style="white-space:normal;align-self:flex-start">${esc(v.error)}</span>` : ''}
      <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">Para entender audios, la app baja una sola vez un programa de reconocimiento de voz gratuito (unos ${esc(String(v.megas || 350))} MB). Los audios que mandes antes de activarlo esperan en el buzón.</span>
      <button type="button" class="boton sec" data-accion="voz-instalar" style="align-self:flex-start">${svg('descargar', 18)}Activar audios</button>`;
  }

  let siguiendoVoz = false;
  async function seguirVoz() {
    if (siguiendoVoz) return;
    siguiendoVoz = true;
    try {
      for (;;) {
        await new Promise((r) => setTimeout(r, 1200));
        const caja = document.getElementById('wa-voz');
        if (!caja) break;
        const v = await api('GET', '/voz');
        caja.innerHTML = htmlVoz(v);
        if (!v.instalando) {
          if (v.instalado) { toast('Audios activados. Reviso si había alguno esperando…'); await api('POST', '/whatsapp/revisar', {}); await refrescar(); }
          else if (v.error) toast(v.error, true);
          break;
        }
      }
    } catch (e) { toast(e.message, true); }
    finally { siguiendoVoz = false; }
  }

  function mostrarTokenWhatsapp(token) {
    abrirModal({
      titulo: 'Tu token del buzón',
      cuerpo: `<div class="pila">
          <span>Pegalo en Supabase → Edge Functions → <b>Secrets</b>, con el nombre <code>BANDEJA_TOKEN</code>. Si ya había uno, reemplazalo.</span>
          <label class="campo"><span>Token</span><input id="wa-token-valor" readonly spellcheck="false" value="${esc(token)}" style="font-family:monospace"></label>
          <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">Se muestra una sola vez y queda guardado cifrado en esta computadora. No lo compartas.</span>
        </div>`,
      pie: `<button type="button" class="boton sec" data-wa-copiar>${svg('check', 18, 2.2)}Copiar</button>
        <a class="boton sec" href="https://supabase.com/dashboard/project/qifxbfdpnxekqnucubql/functions/secrets" target="_blank" rel="noopener">Abrir Secrets de Supabase</a>
        <button type="submit" class="boton">Listo</button>`,
      alGuardar: async () => { cerrarModal(true); await refrescar(); },
    });
    const campo = document.getElementById('wa-token-valor');
    const copiar = capaModal.querySelector('[data-wa-copiar]');
    campo.addEventListener('focus', () => campo.select());
    copiar.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(token); toast('Token copiado'); }
      catch (e) { campo.focus(); campo.select(); document.execCommand('copy'); toast('Token copiado'); }
    });
  }

  async function guardarCorreo(form) {
    const boton = form.querySelector('[data-correo-guardar]');
    const textoOriginal = boton ? boton.innerHTML : '';
    if (boton) { boton.disabled = true; boton.textContent = 'Conectando con Gmail…'; }
    try {
      const datos = { usuario: form.usuario.value.trim(), desde: form.desde.value, activo: form.activo.checked };
      if (form.clave.value.trim()) datos.clave = form.clave.value.trim();
      if (!datos.usuario) throw new Error('Escribí tu dirección de Gmail.');
      const est = await api('PUT', '/correo', datos);
      form.clave.value = '';
      if (!est.tiene_clave) throw new Error('Pegá la contraseña de aplicación de 16 letras.');
      const prueba = await api('POST', '/correo/probar', {});
      if (boton) boton.textContent = 'Leyendo los mails…';
      const r = await api('POST', '/correo/revisar', {});
      const inf = r.informe || {};
      toast(inf.ok ? `${prueba.prueba.mensaje} ${inf.cargados ? `Cargué ${inf.cargados} movimiento${inf.cargados === 1 ? '' : 's'} para revisar.` : ''}` : (inf.mensaje || 'No se pudo leer el correo.'), !inf.ok);
    } finally {
      if (boton) { boton.disabled = false; boton.innerHTML = textoOriginal; }
    }
  }

  // ---------------------------------------------------------- Ajustes → Apariencia
  const MUESTRAS_ACENTO = ['#1C5CAB', '#0E6E83', '#0F766E', '#2F7D32', '#6D28D9', '#A21CAF', '#BE185D', '#C2410C', '#92400E', '#374151'];
  const MUESTRAS_GRAFICA = ['#2A78D6', '#1D8EB5', '#6366F1', '#7C3AED', '#0CA30C', '#0E9F6E', '#2E9E4F', '#65A30D', '#D03B3B', '#E11D48', '#E0573D', '#D97706'];
  const NOMBRES_GRAFICA = { gasto: 'Gastos', sobro: 'Te sobró', demas: 'Gastaste de más' };

  function seccionApariencia() {
    const doc = E.apariencia;
    const cfg = configActiva();
    const T = window.MFTema;
    const oscuro = T.resolverTema(cfg) === 'oscuro';
    const col = T.colores(cfg, oscuro);
    const avisos = T.avisos(cfg);
    const seg = (accion, valor, actual, texto) => `<button type="button" data-accion="${accion}" data-valor="${valor}" aria-pressed="${String(valor) === String(actual)}">${texto}</button>`;
    const SOLO_PANTALLA_GRANDE = ['Tamaño de letra', 'Densidad', 'Recuadros del Resumen'];   // en el celular no se usan
    const grupo = (titulo, contenido, id) => `<div class="ajuste-grupo${SOLO_PANTALLA_GRANDE.includes(titulo) ? ' solo-grande' : ''}"${id ? ` id="${id}"` : ''}><span class="seccion-titulo">${titulo}</span>${contenido}</div>`;
    const avisoDe = (campos) => avisos.filter((a) => campos.includes(a.campo))
      .map((a) => `<span class="aviso-color" role="status">${svg('alerta', 17)}${esc(a.texto)}</span>`).join('');
    const muestras = (accion, lista, elegido, actual, etiqueta) => `<div class="muestras" role="group" aria-label="${esc(etiqueta)}">
        ${lista.map((c) => `<button type="button" class="muestra" data-accion="${accion}" data-valor="${c}" style="--m:${c}" aria-pressed="${elegido === c}" aria-label="${c}" title="${c}"></button>`).join('')}
        <label class="muestra-libre${elegido && !lista.includes(elegido) ? ' activa' : ''}" title="Elegir cualquier color">
          <input type="color" data-cambio="${accion}" value="${(actual || '#000000').toLowerCase()}" aria-label="${esc(etiqueta)}: elegir cualquier color"><span>Otro…</span></label>
      </div>`;
    const temasListos = Object.entries(T.TEMAS_LISTOS).map(([clave, t]) => {
      const c = oscuro ? t.oscuro : t.claro;
      return `<button type="button" class="tema-listo" data-accion="ap-listo" data-valor="${clave}" aria-pressed="${cfg.tema_listo === clave && !cfg.acento && !cfg.grafica.gasto && !cfg.grafica.sobro && !cfg.grafica.demas}">
          <span class="colores" aria-hidden="true"><i style="height:60%;background:${c.gasto}"></i><i style="height:100%;background:${c.sobro}"></i><i style="height:80%;background:${c.demas}"></i><b style="background:${c.acento}"></b></span>
          <span class="nombre">${esc(t.nombre)}</span></button>`;
    }).join('');
    const filaColor = (k) => `<div class="fila-color"><span><i style="--m:${col[k]}" aria-hidden="true"></i>${NOMBRES_GRAFICA[k]}</span>
        ${muestras('ap-graf-' + k, MUESTRAS_GRAFICA, cfg.grafica[k], col[k], `Color de ${NOMBRES_GRAFICA[k]}`)}</div>`;
    const tocoGrafica = cfg.grafica.gasto || cfg.grafica.sobro || cfg.grafica.demas;
    const fuentes = Object.entries(T.FUENTES).map(([clave, f]) => `<button type="button" class="fuente-op" data-accion="ap-fuente" data-valor="${clave}" aria-pressed="${cfg.fuente === clave}"
        ${f.pila ? `style="font-family:${esc(f.pila)}"` : ''}><span class="muestra-texto">Gastado $U 15.737</span><span class="nombre-fuente">${esc(f.nombre)}</span></button>`).join('');
    const opcionesPerfil = doc.perfiles.map((x) => `<option value="${esc(x.nombre)}"${x.nombre === doc.activa ? ' selected' : ''}>${esc(x.nombre)}</option>`).join('');
    return `<section class="tarjeta pila apariencia" id="seccion-apariencia" aria-labelledby="a-apar">
        <div class="tarjeta-cabeza">
          <div class="tarjeta-titulos"><h2 id="a-apar">Apariencia</h2>
            <span class="sub"><span data-estado-apariencia>Todo guardado</span></span></div>
          <div class="perfiles-fila">
            <label class="campo"><span>Configuración en uso</span><select data-cambio="ap-perfil">${opcionesPerfil}</select></label>
            <button type="button" class="boton sec" data-accion="ap-perfil-nuevo">${svg('mas', 18, 2.2)}Guardar como nueva…</button>
            <button type="button" class="boton texto" data-accion="ap-perfil-renombrar">Renombrar</button>
            ${doc.perfiles.length > 1 ? '<button type="button" class="boton texto" data-accion="ap-perfil-borrar">Borrar</button>' : ''}
            <button type="button" class="boton texto" data-accion="ap-restablecer">Volver a la original</button>
          </div>
        </div>
        <div class="apariencia-cols">
          <div>
            ${grupo('Tema', `<div class="segmentado" role="group" aria-label="Tema">${seg('ap-tema', 'claro', cfg.tema, 'Claro')}${seg('ap-tema', 'oscuro', cfg.tema, 'Oscuro')}${seg('ap-tema', 'sistema', cfg.tema, 'Como Windows')}</div>`)}
            ${grupo('Temas listos', `<div class="temas-listos">${temasListos}</div>`)}
            ${grupo('Color principal <span class="texto-apagado" style="font-weight:400">(botones, menú y enlaces)</span>',
              muestras('ap-acento', MUESTRAS_ACENTO, cfg.acento, col.acento, 'Color principal')
              + (cfg.acento ? '<button type="button" class="enlace enlace-chico" style="align-self:flex-start" data-accion="ap-acento-tema">Usar el del tema</button>' : '')
              + avisoDe(['acento']), 'ap-grupo-acento')}
            ${grupo('Colores de la gráfica', `${filaColor('gasto')}${filaColor('sobro')}${filaColor('demas')}
              <div class="vista-grafica" aria-hidden="true">
                <div style="height:70%"><div class="s" style="height:35%"></div><div class="g" style="flex:1"></div></div>
                <div style="height:92%"><div class="d" style="height:30%"></div><div class="g" style="flex:1"></div></div>
                <div style="height:55%"><div class="s" style="height:60%"></div><div class="g" style="flex:1"></div></div>
                <div style="height:80%"><div class="g" style="flex:1"></div></div>
              </div>
              ${tocoGrafica ? '<button type="button" class="enlace enlace-chico" style="align-self:flex-start" data-accion="ap-graf-tema">Volver a los colores del tema</button>' : ''}
              ${avisoDe(['gasto', 'sobro', 'demas'])}`, 'ap-grupo-grafica')}
          </div>
          <div>
            ${grupo('Tamaño de letra', `<div class="segmentado" role="group" aria-label="Tamaño de letra">${seg('ap-letra', 90, cfg.letra, 'Chica')}${seg('ap-letra', 100, cfg.letra, 'Normal')}${seg('ap-letra', 110, cfg.letra, 'Grande')}${seg('ap-letra', 120, cfg.letra, 'Muy grande')}</div>`)}
            ${grupo('Tipografía', `<div class="fuentes-lista" role="group" aria-label="Tipografía">${fuentes}</div>`)}
            ${grupo('Densidad', `<div class="segmentado" role="group" aria-label="Densidad">${seg('ap-densidad', 'compacta', cfg.densidad, 'Compacta')}${seg('ap-densidad', 'normal', cfg.densidad, 'Normal')}${seg('ap-densidad', 'espaciosa', cfg.densidad, 'Espaciosa')}</div>`)}
            ${grupo('Bordes', `<div class="segmentado" role="group" aria-label="Esquinas">${seg('ap-bordes', 'redondeados', cfg.bordes, 'Redondeados')}${seg('ap-bordes', 'suaves', cfg.bordes, 'Suaves')}${seg('ap-bordes', 'rectos', cfg.bordes, 'Rectos')}</div>
              <div class="segmentado" role="group" aria-label="Sombra">${seg('ap-sombra', 'no', cfg.sombra ? 'si' : 'no', 'Sin sombra')}${seg('ap-sombra', 'si', cfg.sombra ? 'si' : 'no', 'Con sombra')}</div>`)}
            ${grupo('Recuadros del Resumen', `<span class="texto-sec">Mové, agrandá, achicá u ocultá los recuadros del Resumen directamente sobre la pantalla.</span>
              <button type="button" class="boton sec" style="align-self:flex-start" data-accion="resumen-personalizar">${svg('ajustar', 18)}Personalizar el Resumen</button>`)}
          </div>
        </div>
      </section>`;
  }
  // Vuelve a dibujar solo la sección de apariencia (sin tocar el resto de Ajustes)
  function pintarApariencia() {
    const vieja = document.getElementById('seccion-apariencia');
    if (!vieja) return;
    const activo = document.activeElement;
    const clave = activo && activo.dataset ? [activo.dataset.accion || activo.dataset.cambio, activo.dataset.valor] : null;
    const marca = vieja.querySelector('[data-estado-apariencia]');
    const estado = marca ? marca.textContent : '';
    const tmp = document.createElement('div');
    tmp.innerHTML = seccionApariencia();
    vieja.replaceWith(tmp.firstElementChild);
    const nueva = document.querySelector('#seccion-apariencia [data-estado-apariencia]');
    if (nueva && estado) nueva.textContent = estado;
    if (clave && clave[0]) {
      const sel = `#seccion-apariencia [data-accion="${clave[0]}"]${clave[1] !== undefined ? `[data-valor="${clave[1]}"]` : ''}, #seccion-apariencia [data-cambio="${clave[0]}"]`;
      const destino = document.querySelector(sel);
      if (destino) destino.focus();
    }
  }
  function pedirNombrePerfil(titulo, inicial, alGuardar) {
    abrirModal({
      titulo, clase: 'chico',
      cuerpo: `<label class="campo"><span>Nombre</span><input name="nombre" maxlength="30" value="${esc(inicial || '')}" placeholder="Ej: Noche" data-foco></label>
        <p class="form-error" role="alert"></p>`,
      pie: '<span class="espacio"></span><button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">Guardar</button>',
      alGuardar: (form) => {
        const nombre = form.nombre.value.trim().replace(/\s+/g, ' ');
        if (!nombre) { errorForm(form, 'Poné un nombre.'); return; }
        const repetido = E.apariencia.perfiles.some((x) => x.nombre.toLowerCase() === nombre.toLowerCase() && x.nombre !== inicial);
        if (repetido) { errorForm(form, 'Ya tenés una configuración con ese nombre.'); return; }
        alGuardar(nombre);
        cerrarModal(true);
      },
    });
  }

  async function paginaAjustes(id) {
    const [est, cor, wa, nube] = await Promise.all([cargarBase(), ES_WEB ? null : api('GET', '/correo'),
      ES_WEB ? null : api('GET', '/whatsapp'), api('GET', '/nube')]);
    if (!vigente(id)) return;
    const a = est.ajustes;
    principal.className = 'principal p-simple';
    principal.innerHTML = `<header class="encabezado"><div class="encabezado-texto"><span class="encabezado-sub">Versión ${esc(est.version)}</span><h1>Ajustes</h1></div></header>
      <div class="desplazable"><div class="dos-mitades">
        ${seccionApariencia()}
        ${seccionAvisosAndroid()}
        ${seccionNube(nube)}
        ${ES_WEB ? '' : seccionWhatsapp(wa)}${!ES_WEB && wa.voz && wa.voz.instalando ? (setTimeout(seguirVoz, 0), '') : ''}
        ${ES_WEB ? '' : seccionCorreo(cor)}
        <section class="tarjeta pila solo-pc" aria-labelledby="a-resp">
          <div class="tarjeta-titulos"><h2 id="a-resp" style="margin:0;font-size:calc(17px * var(--letra))">Respaldo automático</h2>
            <span class="texto-apagado">Una vez por día, la primera vez que abrís la app, se guarda una copia de todos tus datos. Cada copia reemplaza a la anterior.</span></div>
          <div class="ajuste-fila"><span class="seccion-titulo">Carpeta del respaldo</span>
            <div class="campo-linea"><label class="campo" style="flex:1;min-width:260px"><span class="oculto-visual">Carpeta del respaldo</span>
              <input id="carpeta-resp" value="${esc(a.carpeta_respaldo || '')}" placeholder="${esc(est.rutas.respaldo_defecto)}"></label>
              <button type="button" class="boton sec" data-accion="elegir-carpeta">${svg('carpeta', 18)}Elegir carpeta…</button>
              <button type="button" class="boton" data-accion="guardar-carpeta">Guardar</button></div>
            <span class="ayuda">Consejo: elegí una carpeta de Google Drive o OneDrive para tener la copia también en la nube. Vacío = carpeta por defecto.</span></div>
          <div class="ajuste-fila"><span class="seccion-titulo">Último respaldo</span>
            <span>${a.ultimo_respaldo ? esc(momentoRelativo(a.ultimo_respaldo)) : 'Todavía no se hizo ninguno'}</span>
            ${a.ultimo_respaldo_archivo ? `<span class="ruta">${esc(a.ultimo_respaldo_archivo)}</span>` : ''}
            ${a.ultimo_respaldo_error ? `<span class="chip ambar" style="white-space:normal">${esc(a.ultimo_respaldo_error)}</span>` : ''}</div>
          <div class="acciones"><button type="button" class="boton" data-accion="respaldar">${svg('escudo', 18)}Respaldar ahora</button>
            <button type="button" class="boton sec" data-accion="abrir-carpeta" data-valor="respaldo">${svg('carpeta', 18)}Abrir carpeta</button></div>
          <span class="texto-apagado">Para recuperar los datos: cerrá la app, copiá <strong>finanzas-respaldo.db</strong> a la carpeta <strong>datos</strong> y renombralo a <strong>finanzas.db</strong>.</span>
        </section>
      </div></div>`;
  }

  // ============================================================== MODALES
  const capaModal = document.getElementById('capa-modal');
  let modal = null;

  function abrirModal(opciones) {
    cerrarModal(true);
    capaModal.innerHTML = `<div class="capa-modal"><div class="modal ${opciones.clase || ''}" role="dialog" aria-modal="true" aria-labelledby="modal-titulo">
      <div class="modal-cabeza"><h2 id="modal-titulo">${esc(opciones.titulo)}</h2>
        <button type="button" class="boton-icono" data-cerrar-modal aria-label="Cerrar">${svg('x', 20, 2)}</button></div>
      <form class="modal-form" novalidate style="display:contents"><div class="modal-cuerpo">${opciones.cuerpo}</div><div class="modal-pie">${opciones.pie}</div></form>
    </div></div>`;
    const form = capaModal.querySelector('form');
    modal = { form, opciones, foco: document.activeElement };
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (modal && modal.ocupado) return;
      if (opciones.alGuardar) {
        const boton = form.querySelector('[type="submit"]');
        modal.ocupado = true;
        if (boton) boton.disabled = true;
        try { await opciones.alGuardar(form); }
        finally { if (modal && modal.form === form) { modal.ocupado = false; if (boton) boton.disabled = false; } }
      }
    });
    // Enter guarda aunque el foco esté en un chip (categoría, moneda, tipo); Espacio los sigue marcando.
    form.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' || ev.shiftKey || ev.ctrlKey || ev.altKey) return;
      const boton = ev.target.closest('button[type="button"]');
      if (boton && boton.matches('[data-cat], [data-tipo], [data-moneda], [data-tipo-inv], [data-tipo-medio]')) {
        ev.preventDefault();
        form.requestSubmit();
      }
    });
    capaModal.querySelector('.capa-modal').addEventListener('mousedown', (ev) => { if (ev.target === ev.currentTarget) cerrarModal(); });
    capaModal.querySelectorAll('[data-cerrar-modal]').forEach((b) => b.addEventListener('click', () => cerrarModal()));
    if (opciones.alAbrir) opciones.alAbrir(form);
    const primero = form.querySelector('[data-foco]') || form.querySelector('input:not([type="hidden"]):not([type="checkbox"]), select, textarea');
    if (primero) primero.focus();
  }
  function cerrarModal(silencioso) {
    if (!modal) return;
    const actual = modal;
    modal = null;
    capaModal.innerHTML = '';
    if (actual.opciones.alCerrar && !silencioso) actual.opciones.alCerrar();
    if (actual.foco && document.contains(actual.foco)) actual.foco.focus();
  }
  function errorForm(form, texto) {
    const p = form.querySelector('.form-error');
    if (p) p.textContent = texto || '';
  }
  function confirmar(titulo, texto, boton) {
    return new Promise((resolver) => {
      let resuelto = false;
      abrirModal({
        titulo, clase: 'chico',
        cuerpo: `<p style="margin:0;font-size:calc(16px * var(--letra));color:var(--tinta-2)">${esc(texto)}</p>`,
        pie: `<span class="espacio"></span><button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton peligro-lleno" data-foco>${esc(boton || 'Eliminar')}</button>`,
        alGuardar: async () => { resuelto = true; cerrarModal(true); resolver(true); },
        alCerrar: () => { if (!resuelto) resolver(false); },
      });
    });
  }
  function pedirTexto(titulo, etiqueta, valor) {
    return new Promise((resolver) => {
      let resuelto = false;
      abrirModal({
        titulo, clase: 'chico',
        cuerpo: `<label class="campo"><span>${esc(etiqueta)}</span><input name="texto" maxlength="40" value="${esc(valor || '')}"></label><p class="form-error" role="alert"></p>`,
        pie: '<span class="espacio"></span><button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">Guardar</button>',
        alGuardar: async (form) => {
          const texto = form.texto.value.trim();
          if (!texto) { errorForm(form, 'Escribí un nombre.'); return; }
          resuelto = true; cerrarModal(true); resolver(texto);
        },
        alCerrar: () => { if (!resuelto) resolver(null); },
      });
    });
  }

  // ---------------------------------------------- pase entre tus cuentas
  function guardarPase(mov, destino) {
    return api('PUT', `/movimientos/${mov.id}`, {
      tipo: 'transferencia', categoria_id: null, estado: 'confirmado', medio_destino_id: destino || null,
    });
  }
  async function avisarPase() {
    toast('Listo: es un pase entre tus cuentas, no cuenta como gasto');
    await refrescar();
  }

  // Busca la cuenta de destino por su nombre en el mail ("Destino: PREX" pesa más que la descripción).
  const PALABRAS_GENERICAS = ['cuenta', 'cuentas', 'tarjeta', 'banco', 'transferencia', 'transferencias', 'caja', 'ahorro', 'pesos', 'dolares', 'dólares', 'pago', 'pagos'];
  function adivinarDestino(mov, medios) {
    const minus = (t) => (t || '').toLowerCase();
    const destino = minus((/destino:\s*([^·]+)/i.exec(mov.nota || '') || [])[1]);
    const descripcion = minus(mov.descripcion);
    let mejor = null;
    let puntos = 0;
    medios.forEach((m) => {
      const palabras = minus(m.nombre).split(/[^a-z0-9áéíóúñü]+/).filter((x) => x.length >= 3 && !PALABRAS_GENERICAS.includes(x));
      const p = palabras.some((x) => destino.includes(x)) ? 2 : palabras.some((x) => descripcion.includes(x)) ? 1 : 0;
      if (p > puntos) { mejor = m.id; puntos = p; }
    });
    return mejor;
  }

  function elegirDestino(mov) {
    const medios = E.base.medios.filter((m) => m.activo && m.id !== mov.medio_id);
    if (!medios.length) { guardarPase(mov, null).then(avisarPase, (e) => toast(e.message, true)); return; }
    const adivinado = mov.medio_destino_id || adivinarDestino(mov, medios);
    abrirModal({
      titulo: 'Pase entre tus cuentas', clase: 'chico',
      cuerpo: `<p style="margin:0;font-size:calc(16px * var(--letra));color:var(--tinta-2)">No se va a sumar a tus gastos. ¿A qué cuenta tuya fue la plata?</p>
        <label class="campo"><span>Hacia</span><select name="destino" data-foco>
          <option value="">No sé / no especificar</option>
          ${medios.map((m) => `<option value="${m.id}"${m.id === adivinado ? ' selected' : ''}>${esc(nombreMedio(m))}</option>`).join('')}</select>
          <span class="ayuda">Si la cuenta no está en la lista, agregala en Medios de pago. Para los próximos iguales, la app lo recuerda.</span></label>
        <p class="form-error" role="alert"></p>`,
      pie: '<span class="espacio"></span><button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">Guardar</button>',
      alGuardar: async (form) => {
        try {
          await guardarPase(mov, form.destino.value ? Number(form.destino.value) : null);
        } catch (e) { errorForm(form, e.message); return; }
        cerrarModal(true);
        await avisarPase();
      },
    });
  }

  // ---------------------------------------------------------- ingreso fijo
  function abrirIngresoFijo(fijo, previo) {
    const base = fijo || previo || {};
    const catSueldo = (E.base.categorias || []).find((c) => c.tipo === 'ingreso' && c.activa && c.nombre.toLowerCase() === 'sueldo');
    const st = {
      moneda: base.moneda || 'UYU',
      categoria: base.categoria_id !== undefined ? base.categoria_id : (catSueldo ? catSueldo.id : null),
      modo: fijo ? (fijo.regla === 'dia' ? 'dia' : 'habil') : 'habil',
    };
    const medios = E.base.medios.filter((m) => m.activo || (fijo && m.id === fijo.medio_id));
    const chipsCat = () => E.base.categorias.filter((c) => c.tipo === 'ingreso' && (c.activa || c.id === st.categoria))
      .map((c) => `<button type="button" data-cat="${c.id}" aria-pressed="${c.id === st.categoria}">${iconoCat(c.nombre)}${esc(c.nombre)}</button>`).join('');
    const valorHabil = fijo && fijo.regla !== 'dia' ? `${fijo.regla === 'habil_inicio' ? 'inicio' : 'fin'}:${fijo.numero}` : 'fin:2';
    const ORD = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo'];
    const FIN = ['Último', 'Penúltimo', 'Antepenúltimo', '4° antes del final', '5° antes del final'];
    const opcionesHabil = `<optgroup label="Contando desde el principio del mes">${ORD.map((t, i) => `<option value="inicio:${i + 1}"${valorHabil === `inicio:${i + 1}` ? ' selected' : ''}>${t} día hábil</option>`).join('')}</optgroup>
      <optgroup label="Contando desde el final del mes">${FIN.map((t, i) => `<option value="fin:${i + 1}"${valorHabil === `fin:${i + 1}` ? ' selected' : ''}>${t}${i < 3 ? ' día hábil' : ''}</option>`).join('')}</optgroup>`;
    const mesHoy = mesActual();
    const mesesDesde = [-2, -1, 0, 1, 2].map((k) => sumarMes(mesHoy, k));
    if (fijo && !mesesDesde.includes(fijo.desde)) mesesDesde.unshift(fijo.desde);
    const desdeActual = fijo ? fijo.desde : mesHoy;
    const opcionesDesde = mesesDesde.map((m) => `<option value="${m}"${m === desdeActual ? ' selected' : ''}>${esc(nombreMes(m))}${m === mesHoy ? ' (este mes)' : ''}</option>`).join('');
    abrirModal({
      titulo: fijo ? 'Editar ingreso fijo' : 'Nuevo ingreso fijo',
      cuerpo: `
        <p class="texto-sec" style="margin:0">Se carga solo como ingreso el día que cobrás, todos los meses.</p>
        <label class="campo"><span>Descripción</span><input name="descripcion" maxlength="80" autocomplete="off" placeholder="Ej: Sueldo" data-foco value="${esc(base.descripcion || (catSueldo ? 'Sueldo' : ''))}"></label>
        <div class="fila-monto">
          <label class="campo"><span>Monto</span><input name="monto" class="monto-grande" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(base.monto ? editableMonto(base.monto) : '')}"></label>
          <div class="segmentado" role="group" aria-label="Moneda" style="margin-bottom:10px">
            <button type="button" data-moneda="UYU" aria-pressed="${st.moneda === 'UYU'}">$U</button>
            <button type="button" data-moneda="USD" aria-pressed="${st.moneda === 'USD'}">US$</button>
          </div>
        </div>
        <div class="campo"><span>Categoría</span><div class="chips-cat" data-chips>${chipsCat() || '<span class="texto-apagado">No hay categorías de ingreso.</span>'}</div></div>
        <label class="campo"><span>Dónde lo cobrás (opcional)</span><select name="medio_id"><option value="">Sin especificar</option>${medios.map((m) => `<option value="${m.id}"${base.medio_id === m.id ? ' selected' : ''}>${esc(nombreMedio(m))}</option>`).join('')}</select></label>
        <div class="campo"><span>¿Qué día cobrás?</span>
          <div class="segmentado ancho" role="group" aria-label="Cómo se define el día">
            <button type="button" data-modo="habil" aria-pressed="${st.modo === 'habil'}">Un día hábil</button>
            <button type="button" data-modo="dia" aria-pressed="${st.modo === 'dia'}">Un día fijo del mes</button>
          </div></div>
        <div data-panel="habil"${st.modo === 'habil' ? '' : ' hidden'}>
          <label class="campo"><span>Día hábil</span><select name="habil">${opcionesHabil}</select>
            <span class="ayuda">Hábil = de lunes a viernes, sin feriados ni días sin actividad bancaria (24 y 31 de diciembre).</span></label>
        </div>
        <div class="fila-campos" data-panel="dia"${st.modo === 'dia' ? '' : ' hidden'}>
          <label class="campo"><span>Día del mes</span><input name="dia" type="number" min="1" max="31" value="${esc(fijo && fijo.regla === 'dia' ? fijo.numero : 1)}"></label>
          <label class="campo"><span>Si ese día no es hábil</span><select name="ajuste">
            <option value="anterior"${!fijo || fijo.ajuste === 'anterior' ? ' selected' : ''}>Se cobra el día hábil anterior</option>
            <option value="siguiente"${fijo && fijo.ajuste === 'siguiente' ? ' selected' : ''}>Se cobra el día hábil siguiente</option>
            <option value="igual"${fijo && fijo.ajuste === 'igual' ? ' selected' : ''}>Se cobra igual ese día</option></select></label>
        </div>
        <div class="bloque-gris vista-fijo" data-vista aria-live="polite"><span class="texto-apagado">Calculando las fechas…</span></div>
        <label class="campo"><span>Empezar a cargarlo desde</span><select name="desde">${opcionesDesde}</select>
          <span class="ayuda">Si en ese mes ya lo cargaste a mano, no se duplica.</span></label>
        <label class="casilla"><input type="checkbox" name="monto_variable"${base.monto_variable ? ' checked' : ''}>El monto cambia algunos meses (se carga "Por revisar" para que lo ajustes)</label>
        <p class="form-error" role="alert"></p>`,
      pie: `${fijo ? `<button type="button" class="boton peligro" data-borrar>${svg('basura', 18)}Eliminar</button>` : ''}<span class="espacio"></span>
        <button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">${fijo ? 'Guardar cambios' : 'Guardar ingreso fijo'}</button>`,
      alAbrir: (form) => {
        let pedido = 0;
        const regla = () => {
          if (st.modo === 'dia') return { regla: 'dia', numero: Math.min(31, Math.max(1, Number(form.dia.value) || 1)), ajuste: form.ajuste.value };
          const [lado, n] = form.habil.value.split(':');
          return { regla: lado === 'inicio' ? 'habil_inicio' : 'habil_fin', numero: Number(n), ajuste: 'anterior' };
        };
        const actualizarVista = async () => {
          const id = ++pedido;
          const r = regla();
          try {
            const v = await api('GET', `/ingresos-fijos/fechas?regla=${r.regla}&numero=${r.numero}&ajuste=${r.ajuste}&desde=${form.desde.value}`);
            if (id !== pedido) return;
            const hoy = v.hoy;
            const fechas = v.fechas.map((f) => `<span class="fecha-fijo${f.fecha < hoy ? ' pasada' : ''}">${esc(fechaConDia(f.fecha))}${f.fecha < hoy ? ' · se carga al guardar' : ''}</span>`).join('');
            form.querySelector('[data-vista]').innerHTML = `<div class="pila-chica" style="gap:6px;width:100%"><strong>${esc(v.texto)}</strong>
              <span class="texto-apagado" style="font-size:calc(14px * var(--letra))">Próximos cobros:</span><div class="fechas-fijo">${fechas}</div></div>`;
          } catch (e) { /* la vista previa es opcional */ }
        };
        form.addEventListener('click', async (ev) => {
          const moneda = ev.target.closest('[data-moneda]');
          const cat = ev.target.closest('[data-cat]');
          const modo = ev.target.closest('[data-modo]');
          if (moneda) {
            st.moneda = moneda.dataset.moneda;
            form.querySelectorAll('[data-moneda]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.moneda === st.moneda)));
          } else if (cat) {
            const idCat = Number(cat.dataset.cat);
            st.categoria = st.categoria === idCat ? null : idCat;
            form.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.cat) === st.categoria)));
          } else if (modo && modo.dataset.modo !== st.modo) {
            st.modo = modo.dataset.modo;
            form.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === st.modo)));
            form.querySelectorAll('[data-panel]').forEach((el) => { el.hidden = el.dataset.panel !== st.modo; });
            actualizarVista();
          } else if (ev.target.closest('[data-borrar]')) {
            const ok = await confirmar('¿Eliminar este ingreso fijo?', `Deja de cargarse "${fijo.descripcion}" todos los meses. Los ingresos que ya se cargaron quedan en tus movimientos.`);
            if (!ok) return;
            try { await api('DELETE', `/ingresos-fijos/${fijo.id}`); toast('Ingreso fijo eliminado'); await refrescar(); }
            catch (e) { toast(e.message, true); }
          }
        });
        ['habil', 'dia', 'ajuste', 'desde'].forEach((n) => form[n].addEventListener(n === 'dia' ? 'input' : 'change', actualizarVista));
        actualizarVista();
      },
      alGuardar: async (form) => {
        const monto = parseMonto(form.monto.value);
        if (!form.descripcion.value.trim()) { errorForm(form, 'Poné una descripción, por ejemplo "Sueldo".'); form.descripcion.focus(); return; }
        if (!(monto > 0)) { errorForm(form, 'Poné un monto mayor que cero.'); form.monto.focus(); return; }
        let datos;
        if (st.modo === 'dia') {
          const dia = Number(form.dia.value);
          if (!(dia >= 1 && dia <= 31)) { errorForm(form, 'El día del mes tiene que ser del 1 al 31.'); form.dia.focus(); return; }
          datos = { regla: 'dia', numero: dia, ajuste: form.ajuste.value };
        } else {
          const [lado, n] = form.habil.value.split(':');
          datos = { regla: lado === 'inicio' ? 'habil_inicio' : 'habil_fin', numero: Number(n), ajuste: 'anterior' };
        }
        Object.assign(datos, {
          descripcion: form.descripcion.value.trim(), monto, moneda: st.moneda, categoria_id: st.categoria,
          medio_id: form.medio_id.value ? Number(form.medio_id.value) : null, desde: form.desde.value,
          monto_variable: form.monto_variable.checked,
        });
        try {
          const r = fijo ? await api('PUT', `/ingresos-fijos/${fijo.id}`, datos) : await api('POST', '/ingresos-fijos', datos);
          cerrarModal(true);
          const cargados = r.cargados || [];
          if (cargados.length) {
            try { sessionStorage.setItem('mf-fijos', JSON.stringify(cargados)); } catch (e) { /* sin almacenamiento */ }
            toast(cargados.length === 1 ? `Listo. Ya se cargó el de ${nombreMes(cargados[0].fecha.slice(0, 7))}.` : `Listo. Se cargaron ${cargados.length} meses.`);
          } else if (r.item && r.item.proximo) {
            toast(`Listo. Se va a cargar solo el ${fechaConDia(r.item.proximo.fecha)}.`);
          } else {
            toast('Ingreso fijo guardado');
          }
          await refrescar();
        } catch (e) { errorForm(form, e.message); }
      },
    });
  }

  // ------------------------------------------------------------ movimiento
  function abrirMovimiento(mov, tipoInicial) {
    const st = {
      tipo: mov ? mov.tipo : (tipoInicial || 'gasto'),
      moneda: mov ? mov.moneda : 'UYU',
      categoria: mov ? mov.categoria_id : null,
    };
    const medios = E.base.medios.filter((m) => m.activo || (mov && (m.id === mov.medio_id || m.id === mov.medio_destino_id)));
    const chipsCat = () => (st.tipo === 'transferencia'
      ? '<span class="texto-apagado">Los pases entre tus propias cuentas (por ejemplo de BROU a tu Prex) no cuentan como gasto ni como ingreso.</span>'
      : E.base.categorias
        .filter((c) => c.tipo === st.tipo && (c.activa || c.id === st.categoria))
        .map((c) => `<button type="button" data-cat="${c.id}" aria-pressed="${c.id === st.categoria}">${iconoCat(c.nombre)}${esc(c.nombre)}</button>`).join('') ||
        '<span class="texto-apagado">No hay categorías. Creá alguna en Presupuesto.</span>');
    const textoGuardar = () => (mov ? (mov.estado === 'revisar' ? 'Guardar y confirmar' : 'Guardar cambios')
      : st.tipo === 'gasto' ? 'Guardar gasto' : st.tipo === 'ingreso' ? 'Guardar ingreso' : 'Guardar');
    const ejemploDesc = () => (st.tipo === 'gasto' ? 'Ej: Pan, leche y fruta' : st.tipo === 'ingreso' ? 'Ej: Sueldo de noviembre' : 'Ej: Paso de BROU a Prex');
    abrirModal({
      titulo: mov ? 'Editar movimiento' : 'Nuevo movimiento',
      cuerpo: `
        <div class="segmentado ancho" role="group" aria-label="Tipo de movimiento">
          <button type="button" data-tipo="gasto" aria-pressed="${st.tipo === 'gasto'}">Gasto</button>
          <button type="button" data-tipo="ingreso" aria-pressed="${st.tipo === 'ingreso'}">Ingreso</button>
          <button type="button" data-tipo="transferencia" aria-pressed="${st.tipo === 'transferencia'}">Entre mis cuentas</button>
        </div>
        <div class="fila-monto">
          <label class="campo"><span>Monto</span><input name="monto" class="monto-grande" inputmode="decimal" autocomplete="off" placeholder="0" data-foco value="${esc(mov ? editableMonto(mov.monto) : '')}"></label>
          <div class="segmentado" role="group" aria-label="Moneda" style="margin-bottom:10px">
            <button type="button" data-moneda="UYU" aria-pressed="${st.moneda === 'UYU'}">$U</button>
            <button type="button" data-moneda="USD" aria-pressed="${st.moneda === 'USD'}">US$</button>
          </div>
        </div>
        <label class="campo"><span>Descripción</span><input name="descripcion" maxlength="120" autocomplete="off" placeholder="${ejemploDesc()}" value="${esc(mov ? mov.descripcion : '')}"></label>
        <div class="campo"><span>Categoría</span><div class="chips-cat" data-chips>${chipsCat()}</div></div>
        <div data-pista-fijo${st.tipo === 'ingreso' && !mov ? '' : ' hidden'}><button type="button" class="enlace" data-hacer-fijo>${svg('repetir', 16)} ¿Lo cobrás todos los meses? Configuralo como ingreso fijo</button></div>
        <div class="fila-campos">
          <label class="campo"><span data-etiqueta-medio>${st.tipo === 'transferencia' ? 'Desde' : 'Medio de pago'}</span><select name="medio_id"><option value="">Sin especificar</option>${medios.map((m) => `<option value="${m.id}"${mov && mov.medio_id === m.id ? ' selected' : ''}>${esc(nombreMedio(m))}</option>`).join('')}</select></label>
          <label class="campo" data-campo-destino${st.tipo === 'transferencia' ? '' : ' hidden'}><span>Hacia</span><select name="medio_destino_id"><option value="">Sin especificar</option>${medios.map((m) => `<option value="${m.id}"${mov && mov.medio_destino_id === m.id ? ' selected' : ''}>${esc(nombreMedio(m))}</option>`).join('')}</select></label>
          <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${esc(mov ? mov.fecha : hoyIso())}"></label>
          <label class="campo"><span>Hora (opcional)</span><input type="time" name="hora" value="${esc(mov && mov.hora ? mov.hora : '')}"></label>
        </div>
        <label class="campo"><span>Nota (opcional)</span><textarea name="nota" rows="2" maxlength="500">${esc(mov && mov.nota ? mov.nota : '')}</textarea></label>
        <p class="form-error" role="alert"></p>`,
      pie: `${mov ? `<button type="button" class="boton peligro" data-borrar>${svg('basura', 18)}Eliminar</button>` : ''}<span class="espacio"></span>
        <button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton" data-guardar>${textoGuardar()}</button>`,
      alAbrir: (form) => {
        form.addEventListener('click', async (ev) => {
          const tipo = ev.target.closest('[data-tipo]');
          const moneda = ev.target.closest('[data-moneda]');
          const cat = ev.target.closest('[data-cat]');
          if (tipo && tipo.dataset.tipo !== st.tipo) {
            st.tipo = tipo.dataset.tipo;
            const c = categoriaPorId(st.categoria);
            if (!c || c.tipo !== st.tipo) st.categoria = null;
            form.querySelectorAll('[data-tipo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tipo === st.tipo)));
            form.querySelector('[data-chips]').innerHTML = chipsCat();
            form.descripcion.placeholder = ejemploDesc();
            form.querySelector('[data-pista-fijo]').hidden = !(st.tipo === 'ingreso' && !mov);
            form.querySelector('[data-campo-destino]').hidden = st.tipo !== 'transferencia';
            form.querySelector('[data-etiqueta-medio]').textContent = st.tipo === 'transferencia' ? 'Desde' : 'Medio de pago';
            form.querySelector('[data-guardar]').textContent = textoGuardar();
          } else if (moneda) {
            st.moneda = moneda.dataset.moneda;
            form.querySelectorAll('[data-moneda]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.moneda === st.moneda)));
          } else if (cat) {
            const idCat = Number(cat.dataset.cat);
            st.categoria = st.categoria === idCat ? null : idCat;
            form.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.cat) === st.categoria)));
          } else if (ev.target.closest('[data-hacer-fijo]')) {
            const previo = {
              descripcion: form.descripcion.value.trim(), monto: parseMonto(form.monto.value) || null, moneda: st.moneda,
              categoria_id: st.categoria, medio_id: form.medio_id.value ? Number(form.medio_id.value) : null,
            };
            cerrarModal(true);
            abrirIngresoFijo(null, previo);
          } else if (ev.target.closest('[data-borrar]')) {
            const ok = await confirmar('¿Eliminar este movimiento?', `Se va a borrar "${descripcionMov(mov)}" (${montoMov(mov)}). Esto no se puede deshacer.`);
            if (!ok) return;
            try { await api('DELETE', `/movimientos/${mov.id}`); toast('Movimiento eliminado'); await refrescar(); }
            catch (e) { toast(e.message, true); }
          }
        });
      },
      alGuardar: async (form) => {
        const monto = parseMonto(form.monto.value);
        if (!(monto > 0)) { errorForm(form, 'Poné un monto mayor que cero.'); form.monto.focus(); return; }
        const datos = {
          tipo: st.tipo, monto, moneda: st.moneda,
          descripcion: form.descripcion.value.trim(),
          categoria_id: st.categoria,
          medio_id: form.medio_id.value ? Number(form.medio_id.value) : null,
          medio_destino_id: st.tipo === 'transferencia' && form.medio_destino_id.value ? Number(form.medio_destino_id.value) : null,
          fecha: form.fecha.value, hora: form.hora.value || null,
          nota: form.nota.value.trim() || null,
        };
        if (!datos.fecha) { errorForm(form, 'Elegí la fecha.'); return; }
        if (!datos.descripcion && !datos.categoria_id && st.tipo !== 'transferencia') { errorForm(form, 'Poné una descripción o elegí una categoría.'); return; }
        if (mov && mov.estado === 'revisar') datos.estado = 'confirmado';
        if (datos.medio_destino_id && datos.medio_destino_id === datos.medio_id) { errorForm(form, 'La cuenta de destino tiene que ser distinta a la de origen.'); return; }
        try {
          const guardado = mov ? await api('PUT', `/movimientos/${mov.id}`, datos) : await api('POST', '/movimientos', datos);
          cerrarModal(true);
          E.movSel = guardado.id;
          const otroMes = !fechaEnPeriodo(guardado.fecha);
          toast((mov ? (mov.estado === 'revisar' ? 'Movimiento confirmado' : 'Cambios guardados') : st.tipo === 'gasto' ? 'Gasto guardado' : st.tipo === 'ingreso' ? 'Ingreso guardado' : 'Movimiento guardado') + (otroMes ? ` en ${nombreMes(guardado.fecha.slice(0, 7))}` : ''));
          await refrescar();
        } catch (e) { errorForm(form, e.message); }
      },
    });
  }

  // ------------------------------------------------------------- inversión
  const TIPOS_INV = [
    { tipo: 'plazo', nombre: 'Plazo fijo / Letras', ayuda: 'Con tasa o monto final' },
    { tipo: 'ui', nombre: 'Bono en UI', ayuda: 'Sigue la UI del BCU' },
    { tipo: 'mercado', nombre: 'ETF / Acción', ayuda: 'Precio del día' },
    { tipo: 'cripto', nombre: 'Cripto', ayuda: 'Precio del día' },
    { tipo: 'otro', nombre: 'Otra', ayuda: 'Valor a mano' },
  ];

  function abrirInversion(inv) {
    const st = {
      tipo: inv ? inv.tipo : 'plazo',
      modo: inv && inv.monto_vencimiento && (inv.tasa_anual === null || inv.tasa_anual === undefined) ? 'monto' : 'tasa',
      moneda: inv ? (inv.tipo === 'ui' ? 'UYU' : inv.moneda) : 'USD',
      subtipo: inv && inv.subtipo ? inv.subtipo : 'Plazo fijo',
      precio: null,
      v: inv ? {
        nombre: inv.nombre, monto: editableMonto(inv.monto_invertido), inicio: inv.fecha_inicio, venc: inv.fecha_vencimiento || '',
        tasa: editable(inv.tasa_anual), montoVenc: editableMonto(inv.monto_vencimiento), simbolo: inv.simbolo || '',
        cantidad: inv.tipo === 'ui' ? editableMonto(inv.cantidad) : editable(inv.cantidad), ui: editable(inv.ui_inicial), valor: editableMonto(inv.valor_manual),
        notas: inv.notas || '', aviso: inv.aviso !== 0,
      } : { nombre: '', monto: '', inicio: hoyIso(), venc: '', tasa: '', montoVenc: '', simbolo: '', cantidad: '', ui: '', valor: '', notas: '', aviso: true },
    };
    const campo = (nombre, etiqueta, valor, extra) => `<label class="campo"><span>${etiqueta}</span><input name="${nombre}" value="${esc(valor || '')}" ${extra || ''}></label>`;
    const segMoneda = (conUi) => `<div class="campo"><span>Moneda</span><div class="segmentado" role="group" aria-label="Moneda">
      <button type="button" data-moneda="UYU" aria-pressed="${st.moneda === 'UYU'}">$U</button><button type="button" data-moneda="USD" aria-pressed="${st.moneda === 'USD'}">US$</button>${conUi ? `<button type="button" data-moneda="UI" aria-pressed="${st.moneda === 'UI'}" title="Unidades indexadas">UI</button>` : ''}</div></div>`;
    const campoUi = (etiqueta) => `<label class="campo"><span>${etiqueta}</span><span style="display:flex;gap:8px"><input name="ui" value="${esc(st.v.ui)}" inputmode="decimal" placeholder="Ej: 6,2105"><button type="button" class="boton sec chico" style="height:46px" data-buscar-ui>Buscar</button></span></label>`;

    function camposTipo() {
      const v = st.v;
      const comunesFin = `<label class="casilla"><input type="checkbox" name="aviso"${v.aviso ? ' checked' : ''}>Avisarme antes del vencimiento</label>
        <label class="campo"><span>Notas (opcional)</span><textarea name="notas" rows="2" maxlength="500">${esc(v.notas)}</textarea></label>`;
      if (st.tipo === 'plazo') {
        return `<div class="fila-campos">${campo('nombre', 'Nombre', v.nombre, 'maxlength="80" placeholder="Ej: Plazo fijo en dólares"')}
            <label class="campo"><span>Tipo</span><select name="subtipo">${['Plazo fijo', 'Letras', 'Otro a tasa fija'].map((s) => `<option${st.subtipo === s ? ' selected' : ''}>${s}</option>`).join('')}</select></label></div>
          <div class="fila-campos">${segMoneda(true)}${campo('monto', st.moneda === 'UI' ? 'Monto invertido (en UI)' : 'Monto invertido', v.monto, `inputmode="decimal" placeholder="${st.moneda === 'UI' ? 'Ej: 10.000' : 'Ej: 5.000'}"`)}</div>
          <div class="fila-campos">${campo('inicio', 'Fecha de inicio', v.inicio, 'type="date"')}${campo('venc', 'Fecha de vencimiento', v.venc, 'type="date"')}</div>
          ${st.moneda === 'UI' ? `<div class="fila-campos">${campoUi('Valor de la UI al invertir')}</div>` : ''}
          <div class="campo"><span>¿Qué dato tenés?</span><div class="radio-linea">
            <label class="casilla"><input type="radio" name="modo" value="tasa"${st.modo === 'tasa' ? ' checked' : ''}>La tasa anual</label>
            <label class="casilla"><input type="radio" name="modo" value="monto"${st.modo === 'monto' ? ' checked' : ''}>Cuánto cobro al vencer</label></div></div>
          ${st.modo === 'tasa' ? campo('tasa', st.moneda === 'UI' ? 'Tasa anual en UI (%)' : 'Tasa anual (%)', v.tasa, 'inputmode="decimal" placeholder="Ej: 4,1"') : campo('montoVenc', st.moneda === 'UI' ? 'UI que cobrás al vencer' : 'Monto que cobrás al vencer', v.montoVenc, 'inputmode="decimal" placeholder="Ej: 5.051"')}
          ${comunesFin}`;
      }
      if (st.tipo === 'ui') {
        return `${campo('nombre', 'Nombre', v.nombre, 'maxlength="80" placeholder="Ej: Bono en UI 2028"')}
          <div class="fila-campos">${campo('monto', 'Monto invertido ($U)', v.monto, 'inputmode="decimal" placeholder="Ej: 80.000"')}${campo('inicio', 'Fecha de compra', v.inicio, 'type="date"')}</div>
          <div class="fila-campos">${campoUi('Valor de la UI al comprar')}
            ${campo('cantidad', 'o cantidad de UI (opcional)', v.cantidad, 'inputmode="decimal" placeholder="Ej: 12.903,22"')}</div>
          <div class="fila-campos">${campo('tasa', 'Tasa real anual (%) (opcional)', v.tasa, 'inputmode="decimal" placeholder="Ej: 2,5"')}${campo('venc', 'Vencimiento (opcional)', v.venc, 'type="date"')}</div>
          ${comunesFin}`;
      }
      if (st.tipo === 'mercado' || st.tipo === 'cripto') {
        const ej = st.tipo === 'cripto' ? 'BTC, ETH, SOL' : 'VOO, SPY, AAPL';
        return `${campo('nombre', 'Nombre', v.nombre, `maxlength="80" placeholder="${st.tipo === 'cripto' ? 'Ej: Bitcoin' : 'Ej: ETF S&amp;P 500'}"`)}
          <div class="fila-campos"><label class="campo"><span>Símbolo</span><span style="display:flex;gap:8px"><input name="simbolo" value="${esc(v.simbolo)}" placeholder="${ej}" autocomplete="off" style="text-transform:uppercase"><button type="button" class="boton sec chico" style="height:46px" data-buscar-precio>Buscar precio</button></span></label>
            ${campo('cantidad', st.tipo === 'cripto' ? 'Cantidad de monedas' : 'Cantidad de cuotas / acciones', v.cantidad, 'inputmode="decimal" placeholder="Ej: 6,2"')}</div>
          <div class="fila-campos">${campo('monto', 'Monto invertido (US$)', v.monto, 'inputmode="decimal" placeholder="Ej: 3.200"')}${campo('inicio', 'Fecha de compra', v.inicio, 'type="date"')}</div>
          <span class="texto-apagado">Para decimales en la cantidad podés usar coma o punto (0,0108 o 0.0108).</span>
          ${comunesFin}`;
      }
      return `${campo('nombre', 'Nombre', v.nombre, 'maxlength="80" placeholder="Ej: Fondo de inversión"')}
        <div class="fila-campos">${segMoneda()}${campo('monto', 'Monto invertido', v.monto, 'inputmode="decimal"')}${campo('valor', 'Valor actual', v.valor, 'inputmode="decimal" placeholder="Igual a lo invertido"')}</div>
        <div class="fila-campos">${campo('inicio', 'Fecha de inicio', v.inicio, 'type="date"')}${campo('venc', 'Vencimiento (opcional)', v.venc, 'type="date"')}</div>
        <span class="texto-apagado">El valor actual de este tipo lo actualizás vos cuando quieras, editando la inversión.</span>
        ${comunesFin}`;
    }

    function leer(form) {
      const v = st.v;
      ['nombre', 'monto', 'inicio', 'venc', 'tasa', 'montoVenc', 'simbolo', 'cantidad', 'ui', 'valor', 'notas'].forEach((k) => { if (form[k]) v[k] = form[k].value; });
      if (form.aviso) v.aviso = form.aviso.checked;
      if (form.subtipo) st.subtipo = form.subtipo.value;
    }
    function previa(form) {
      leer(form);
      const v = st.v;
      const caja = form.querySelector('[data-previa]');
      let texto = '';
      const monto = parseMonto(v.monto);
      if (st.tipo === 'plazo' && monto > 0 && v.inicio && v.venc && v.venc > v.inicio) {
        const dias = diasEntre(v.inicio, v.venc);
        let final = null, tasa = null;
        if (st.modo === 'tasa') { tasa = parseMonto(v.tasa); if (tasa >= 0) final = monto * (1 + (tasa / 100) * dias / 365); }
        else { final = parseMonto(v.montoVenc); if (final > 0) tasa = ((final / monto) - 1) * 365 / dias * 100; }
        if (final > 0) texto = `Al vencer (${fechaCorta(v.venc, true)}) cobrás ${dinero(final, st.moneda)} · ganancia ${dinero(final - monto, st.moneda, { signo: true })} en ${dias} días · tasa anual ${porcentaje(tasa, false)}`;
        const uiHoy = E.base.cotizaciones.ui ? E.base.cotizaciones.ui.valor : null;
        if (final > 0 && st.moneda === 'UI' && uiHoy) texto += ` · con la UI de hoy (${numeroTexto(uiHoy, 4)}) son ${dinero(final * uiHoy, 'UYU')}`;
      } else if (st.tipo === 'ui' && monto > 0) {
        const ui = parseMonto(v.ui);
        const cantidad = parseMonto(v.cantidad) > 0 ? parseMonto(v.cantidad) : ui > 0 ? monto / ui : null;
        const uiHoy = E.base.cotizaciones.ui ? E.base.cotizaciones.ui.valor : null;
        if (cantidad) texto = `Equivale a ${numeroTexto(cantidad, 2)} UI` + (uiHoy ? ` · con la UI de hoy (${numeroTexto(uiHoy, 4)}) valen ${dinero(cantidad * uiHoy, 'UYU')}` : '');
      } else if ((st.tipo === 'mercado' || st.tipo === 'cripto') && st.precio) {
        const cantidad = parseCantidad(v.cantidad);
        texto = `${st.precio.simbolo}: ${dinero(st.precio.valor, st.precio.moneda === 'USD' ? 'USD' : st.precio.moneda)} (${st.precio.fuente})` + (cantidad > 0 ? ` · tus ${numeroTexto(cantidad)} valen hoy ${dinero(cantidad * st.precio.valor, 'USD')}` : '');
      }
      if (st.aviso) texto = st.aviso;
      caja.textContent = texto;
    }
    function pintar(form) {
      form.querySelector('[data-tipos]').innerHTML = TIPOS_INV.map((t) => `<button type="button" data-tipo-inv="${t.tipo}" aria-pressed="${st.tipo === t.tipo}">${t.nombre}<span>${t.ayuda}</span></button>`).join('');
      form.querySelector('[data-campos]').innerHTML = camposTipo();
      previa(form);
    }
    async function buscarUi(form, forzar) {
      leer(form);
      if (!st.v.inicio) return;
      if (!forzar && st.v.ui) return;
      st.aviso = 'Buscando el valor de la UI en el BCU…';
      previa(form);
      try {
        const dato = await api('GET', `/ui?fecha=${st.v.inicio}`);
        st.v.ui = editable(Math.round(dato.valor * 10000) / 10000);
        if (form.ui) form.ui.value = st.v.ui;
        st.aviso = null;
        previa(form);
        const caja = form.querySelector('[data-previa]');
        caja.textContent = `UI al ${fechaNumerica(dato.fecha || st.v.inicio)}: ${numeroTexto(dato.valor, 4)} (${dato.fuente}). ` + caja.textContent;
      } catch (e) {
        st.aviso = 'No se pudo obtener la UI de esa fecha (¿sin internet?). Escribila a mano.';
        previa(form);
        st.aviso = null;
      }
    }
    async function buscarPrecio(form) {
      leer(form);
      const simbolo = st.v.simbolo.trim().toUpperCase();
      if (!simbolo) { errorForm(form, 'Escribí el símbolo primero.'); return; }
      errorForm(form, '');
      st.aviso = `Buscando el precio de ${simbolo}…`;
      previa(form);
      try {
        const dato = await api('GET', `/precio?simbolo=${encodeURIComponent(simbolo)}&tipo=${st.tipo}`);
        st.precio = Object.assign({ simbolo }, dato);
        st.aviso = null;
        previa(form);
      } catch (e) {
        st.precio = null;
        st.aviso = `No encontré ${simbolo}: revisá el símbolo o tu conexión. Igual podés guardarla.`;
        previa(form);
        st.aviso = null;
      }
    }

    abrirModal({
      titulo: inv ? 'Editar inversión' : 'Nueva inversión',
      clase: 'ancho',
      cuerpo: `<div class="tipos-inv" data-tipos role="group" aria-label="Tipo de inversión"></div><div class="pila" data-campos style="gap:16px"></div>
        <div class="vista-previa" data-previa aria-live="polite"></div><p class="form-error" role="alert"></p>`,
      pie: `${inv ? `<button type="button" class="boton peligro" data-borrar>${svg('basura', 18)}Eliminar</button>` : ''}<span class="espacio"></span>
        <button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">${inv ? 'Guardar cambios' : 'Agregar inversión'}</button>`,
      alAbrir: (form) => {
        pintar(form);
        form.addEventListener('click', async (ev) => {
          const tipo = ev.target.closest('[data-tipo-inv]');
          const moneda = ev.target.closest('[data-moneda]');
          if (tipo) {
            leer(form);
            st.tipo = tipo.dataset.tipoInv;
            st.precio = null;
            if (st.tipo === 'mercado' || st.tipo === 'cripto') st.moneda = 'USD';
            if (st.tipo === 'ui' || (st.tipo === 'otro' && st.moneda === 'UI')) st.moneda = 'UYU';
            errorForm(form, '');
            pintar(form);
            if (st.tipo === 'ui') buscarUi(form, false);
          } else if (moneda) {
            const antes = st.moneda;
            st.moneda = moneda.dataset.moneda;
            if (st.tipo === 'plazo' && (antes === 'UI') !== (st.moneda === 'UI')) {
              leer(form); pintar(form);
              if (st.moneda === 'UI') buscarUi(form, false);
            } else {
              form.querySelectorAll('[data-moneda]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.moneda === st.moneda)));
              previa(form);
            }
          } else if (ev.target.closest('[data-buscar-ui]')) {
            await buscarUi(form, true);
          } else if (ev.target.closest('[data-buscar-precio]')) {
            await buscarPrecio(form);
          } else if (ev.target.closest('[data-borrar]')) {
            const ok = await confirmar('¿Eliminar esta inversión?', `Se va a borrar "${inv.nombre}". Si ya la cobraste, mejor marcala como cobrada así queda en el historial.`);
            if (!ok) return;
            try { await api('DELETE', `/inversiones/${inv.id}`); toast('Inversión eliminada'); await refrescar(); }
            catch (e) { toast(e.message, true); }
          }
        });
        form.addEventListener('change', (ev) => {
          if (ev.target.name === 'modo') { leer(form); st.modo = ev.target.value; form.querySelector('[data-campos]').innerHTML = camposTipo(); previa(form); return; }
          if (ev.target.name === 'inicio' && (st.tipo === 'ui' || (st.tipo === 'plazo' && st.moneda === 'UI'))) { st.v.ui = ''; buscarUi(form, false); }
          if (ev.target.name === 'simbolo') { st.precio = null; }
          previa(form);
        });
        form.addEventListener('input', () => previa(form));
      },
      alGuardar: async (form) => {
        leer(form);
        const v = st.v;
        errorForm(form, '');
        const monto = parseMonto(v.monto);
        const datos = {
          tipo: st.tipo, nombre: v.nombre.trim(), moneda: st.moneda,
          monto_invertido: monto, fecha_inicio: v.inicio, fecha_vencimiento: v.venc || null,
          aviso: v.aviso, notas: v.notas.trim() || null,
        };
        if (!datos.nombre) {
          if (st.tipo === 'mercado' || st.tipo === 'cripto') datos.nombre = v.simbolo.trim().toUpperCase();
          else if (st.tipo === 'plazo') datos.nombre = `${st.subtipo} en ${st.moneda === 'USD' ? 'dólares' : st.moneda === 'UI' ? 'UI' : 'pesos'}`;
          else if (st.tipo === 'ui') datos.nombre = 'Bono en UI';
        }
        if (!datos.nombre) { errorForm(form, 'Poné un nombre.'); return; }
        if (!(monto > 0)) { errorForm(form, 'Poné el monto invertido.'); return; }
        if (!v.inicio) { errorForm(form, 'Poné la fecha de inicio.'); return; }
        if (st.tipo === 'plazo') {
          datos.subtipo = st.subtipo;
          if (!v.venc) { errorForm(form, 'Poné la fecha de vencimiento.'); return; }
          if (st.moneda === 'UI') { const ui = parseMonto(v.ui); datos.ui_inicial = ui > 0 ? ui : null; }
          if (st.modo === 'tasa') {
            const tasa = parseMonto(v.tasa);
            if (!(tasa >= 0)) { errorForm(form, 'Poné la tasa anual (por ejemplo 4,1).'); return; }
            datos.tasa_anual = tasa; datos.monto_vencimiento = null;
          } else {
            const final = parseMonto(v.montoVenc);
            if (!(final > 0)) { errorForm(form, 'Poné cuánto cobrás al vencer.'); return; }
            datos.monto_vencimiento = final; datos.tasa_anual = null;
          }
        } else if (st.tipo === 'ui') {
          const ui = parseMonto(v.ui);
          const cantidad = parseMonto(v.cantidad);
          datos.ui_inicial = ui > 0 ? ui : null;
          datos.cantidad = cantidad > 0 ? cantidad : null;
          if (!datos.ui_inicial && !datos.cantidad) { errorForm(form, 'Poné el valor de la UI al comprar (o tocá Buscar).'); return; }
          const tasa = parseMonto(v.tasa);
          datos.tasa_anual = tasa >= 0 ? tasa : null;
        } else if (st.tipo === 'mercado' || st.tipo === 'cripto') {
          datos.simbolo = v.simbolo.trim().toUpperCase();
          const cantidad = parseCantidad(v.cantidad);
          if (!datos.simbolo) { errorForm(form, 'Poné el símbolo.'); return; }
          if (!(cantidad > 0)) { errorForm(form, 'Poné la cantidad que tenés.'); return; }
          datos.cantidad = cantidad;
        } else {
          const valor = parseMonto(v.valor);
          datos.valor_manual = valor >= 0 ? valor : null;
        }
        try {
          if (inv) await api('PUT', `/inversiones/${inv.id}`, datos);
          else await api('POST', '/inversiones', datos);
          cerrarModal(true);
          toast(inv ? 'Inversión actualizada' : 'Inversión agregada');
          await refrescar();
        } catch (e) { errorForm(form, e.message); }
      },
    });
  }

  // ----------------------------------------------------------------- medio
  function abrirMedio(medio) {
    const st = { tipo: medio ? medio.tipo : 'credito' };
    const campos = () => `
      <div class="campo"><span>Tipo</span><div class="segmentado ancho" role="group" aria-label="Tipo de medio de pago">
        ${Object.entries(TIPOS_MEDIO).map(([k, t]) => `<button type="button" data-tipo-medio="${k}" aria-pressed="${st.tipo === k}">${t}</button>`).join('')}</div></div>
      <label class="campo"><span>Nombre</span><input name="nombre" maxlength="40" placeholder="${st.tipo === 'credito' || st.tipo === 'debito' ? 'Ej: Visa del banco' : st.tipo === 'transferencia' ? 'Ej: Cuenta BROU, Prex' : 'Ej: Efectivo'}" value="${esc(medio ? medio.nombre : '')}"></label>
      ${st.tipo === 'credito' || st.tipo === 'debito' ? `<label class="campo"><span>Últimos 4 números (opcional)</span><input name="ultimos4" inputmode="numeric" maxlength="4" placeholder="Ej: 4417" value="${esc(medio && medio.ultimos4 ? medio.ultimos4 : '')}"><span class="ayuda">Solo los últimos 4. Nunca pongas el número completo de la tarjeta.</span></label>` : ''}
      ${st.tipo === 'credito' ? `<div class="fila-campos">
        <label class="campo"><span>Día de cierre</span><input name="dia_cierre" type="number" min="1" max="31" placeholder="Ej: 25" value="${esc(medio && medio.dia_cierre ? medio.dia_cierre : '')}"></label>
        <label class="campo"><span>Día de vencimiento del pago</span><input name="dia_vencimiento" type="number" min="1" max="31" placeholder="Ej: 10" value="${esc(medio && medio.dia_vencimiento ? medio.dia_vencimiento : '')}"></label></div>
        <span class="texto-apagado">Con estos días calculo el consumo de cada ciclo y te aviso antes de que venza el pago.</span>` : ''}
      <p class="form-error" role="alert"></p>`;
    abrirModal({
      titulo: medio ? 'Editar medio de pago' : 'Agregar medio de pago',
      cuerpo: '<div class="pila" data-campos style="gap:16px"></div>',
      pie: '<span class="espacio"></span><button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">Guardar</button>',
      alAbrir: (form) => {
        const pintarCampos = () => {
          const nombre = form.nombre ? form.nombre.value : null;
          form.querySelector('[data-campos]').innerHTML = campos();
          if (nombre !== null) form.nombre.value = nombre;
        };
        pintarCampos();
        form.addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-tipo-medio]');
          if (b) { st.tipo = b.dataset.tipoMedio; pintarCampos(); }
        });
      },
      alGuardar: async (form) => {
        const datos = {
          nombre: form.nombre.value.trim(), tipo: st.tipo,
          ultimos4: form.ultimos4 ? form.ultimos4.value.trim() || null : null,
          dia_cierre: form.dia_cierre ? form.dia_cierre.value || null : null,
          dia_vencimiento: form.dia_vencimiento ? form.dia_vencimiento.value || null : null,
        };
        if (!datos.nombre) { errorForm(form, 'Poné un nombre.'); return; }
        if (datos.ultimos4 && !/^\d{4}$/.test(datos.ultimos4)) { errorForm(form, 'Poné solo los últimos 4 números.'); return; }
        try {
          if (medio) await api('PUT', `/medios/${medio.id}`, datos);
          else await api('POST', '/medios', datos);
          cerrarModal(true);
          toast('Medio de pago guardado');
          await refrescar();
        } catch (e) { errorForm(form, e.message); }
      },
    });
  }

  // ================================================================ toasts
  const capaToasts = document.getElementById('toasts');
  function toast(texto, error) {
    const el = document.createElement('div');
    el.className = 'toast' + (error ? ' error' : '');
    el.textContent = texto;
    capaToasts.appendChild(el);
    while (capaToasts.children.length > 3) capaToasts.firstElementChild.remove();
    setTimeout(() => el.remove(), error ? 6000 : 3200);
  }

  async function descargar(ruta, nombre) {
    try {
      const blob = await api('GET', ruta);
      const api = window.pywebview && window.pywebview.api;
      if (api && api.guardar_archivo) {                              // programa de Windows: "Guardar como"
        const b64 = await new Promise((ok, mal) => {
          const lector = new FileReader();
          lector.onload = () => ok(String(lector.result).split(',')[1] || '');
          lector.onerror = () => mal(lector.error);
          lector.readAsDataURL(blob);
        });
        const r = await api.guardar_archivo(nombre, b64);
        if (r && r.error) throw new Error(r.error);
        if (r && r.ruta) toast('Archivo guardado');
        return;
      }
      if (window.MFAndroid && window.MFAndroid.guardarArchivo) {     // app de Android: va a Descargas
        const b64 = await new Promise((ok, mal) => {
          const lector = new FileReader();
          lector.onload = () => ok(String(lector.result).split(',')[1] || '');
          lector.onerror = () => mal(lector.error);
          lector.readAsDataURL(blob);
        });
        const error = window.MFAndroid.guardarArchivo(nombre, b64, blob.type || 'application/octet-stream');
        if (error) throw new Error(error);
        toast('Archivo guardado en Descargas');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('Archivo descargado en tu carpeta de Descargas');
    } catch (e) { toast(e.message, true); }
  }


  // ============================================================== BUSCADOR (2.7.4)
  // Dónde está cada cosa: [título, página, selector del recuadro, palabras para encontrarlo]
  const LUGARES = [
    ['Resumen', 'resumen', null, 'inicio principal panel'],
    ['Total de todo', 'resumen', '[data-recuadro="kpi-total"]', 'patrimonio plata total ahorro'],
    ['Gastado', 'resumen', '[data-recuadro="kpi-gastado"]', 'gastos del mes gaste'],
    ['Ingresos', 'resumen', '[data-recuadro="kpi-ingresos"]', 'sueldo cobre entradas'],
    ['Neto del mes', 'resumen', '[data-recuadro="kpi-neto"]', 'sobro diferencia balance'],
    ['Inversiones (número del Resumen)', 'resumen', '[data-recuadro="kpi-inversiones"]', 'invertido'],
    ['Próximo vencimiento', 'resumen', '[data-recuadro="kpi-vencimiento"]', 'plazo fijo vence'],
    ['Ingresos y gastos por mes', 'resumen', '[data-recuadro="grafica"]', 'grafica barras meses'],
    ['En qué gastaste', 'resumen', '[data-recuadro="categorias"]', 'categorias gastos rubros'],
    ['Próximos vencimientos', 'resumen', '[data-recuadro="vencimientos"]', 'tarjetas pagos plazos'],
    ['Últimos movimientos', 'resumen', '[data-recuadro="ultimos"]', 'recientes compras'],
    ['Mis inversiones (Resumen)', 'resumen', '[data-recuadro="inversiones"]', 'cartera'],
    ['Movimientos', 'movimientos', null, 'gastos ingresos compras lista buscar exportar csv filtros'],
    ['Inversiones', 'inversiones', null, 'cartera acciones plazos fijos bonos'],
    ['Evolución de tus inversiones', 'inversiones', '[aria-labelledby="t-evo"]', 'grafica inflacion real nominal dolar'],
    ['Tus inversiones', 'inversiones', '[aria-labelledby="t-tabla"]', 'tabla rendimiento agregar inversion'],
    ['Dónde está tu dinero', 'inversiones', '[aria-labelledby="t-dist"]', 'distribucion porcentaje'],
    ['Vencimientos y avisos de inversiones', 'inversiones', '[aria-labelledby="t-av"]', 'plazo fijo vence aviso'],
    ['Cotizaciones', 'cotizaciones', null, 'dolar ui precio acciones cripto bitcoin'],
    ['Vencimientos', 'vencimientos', null, 'calendario pagos tarjeta cierre'],
    ['Medios de pago (tarjetas y cuentas)', 'medios', null, 'tarjeta credito debito cuentas bancos agregar tarjeta configurar tarjetas prex brou ultimos 4'],
    ['Presupuesto', 'presupuesto', null, 'limite gastos categorias'],
    ['Presupuesto mensual', 'presupuesto', '[aria-labelledby="t-total"]', 'limite total mes'],
    ['Categorías de ingreso', 'presupuesto', '[aria-labelledby="t-ing"]', 'sueldo rubros'],
    ['Ingresos fijos', 'presupuesto', '[aria-labelledby="t-fijos"]', 'sueldo cobro mensual penultimo dia habil'],
    ['Ajustes', 'ajustes', null, 'configuracion opciones'],
    ['Apariencia', 'ajustes', '[aria-labelledby="a-apar"]', 'tema oscuro claro colores letra fuente densidad bordes sombra personalizar resumen recuadros'],
    ['Nube · PC y celular', 'ajustes', '[aria-labelledby="a-nube"]', 'cuenta sesion entrar contrasena clave sincronizar crear cuenta'],
    ['WhatsApp', 'ajustes', '[aria-labelledby="a-wa"]', 'mensajes audio bot token buzon'],
    ['Correo · mail del banco', 'ajustes', '[aria-labelledby="a-correo"]', 'mail brou gmail imap'],
    ['Avisos de bancos y tarjetas', 'ajustes', '[aria-labelledby="a-avisos-banco"]', 'notificaciones prex brou itau santander oca android celular apps'],
    ['Avisos de vencimientos (días antes)', 'vencimientos', '#venc-aviso', 'dias anticipacion recordatorio avisar'],
    ['Agregar una fecha a mano (deuda o cobro)', 'vencimientos', '[data-accion="vman-nuevo"]', 'vencimiento manual deuda cobro prestamo alquiler'],
    ['Respaldo automático', 'ajustes', '[aria-labelledby="a-resp"]', 'copia seguridad backup'],
  ];
  const sinTildes = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const NOMBRE_PAGINA = { resumen: 'Resumen', movimientos: 'Movimientos', inversiones: 'Inversiones', cotizaciones: 'Cotizaciones',
    vencimientos: 'Vencimientos', medios: 'Medios de pago', presupuesto: 'Presupuesto', ajustes: 'Ajustes' };

  function irA(pagina, selector) {
    const destino = `#/${pagina}`;
    const resaltar = (intentos) => {
      const el = selector && document.querySelector(selector);
      if (!el) { if (intentos > 0) setTimeout(() => resaltar(intentos - 1), 150); return; }
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('destacado'); void el.offsetWidth; el.classList.add('destacado');
      setTimeout(() => el.classList.remove('destacado'), 2400);
    };
    if (location.hash !== destino) location.hash = destino;
    setTimeout(() => resaltar(20), 120);
  }

  function abrirBuscador() {
    const pintar = (q) => {
      const n = sinTildes(q).trim();
      const lista = !n ? LUGARES : LUGARES.map((l) => {
        const titulo = sinTildes(l[0]);
        const puntos = titulo.startsWith(n) ? 3 : titulo.includes(n) ? 2 : n.split(/\s+/).every((p) => sinTildes(`${l[0]} ${l[3]}`).includes(p)) ? 1 : 0;
        return [l, puntos];
      }).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]).map(([l]) => l);
      return lista.length ? lista.map((l, i) => `<button type="button" class="fila-app" data-lugar="${LUGARES.indexOf(l)}" ${i === 0 ? 'data-primero' : ''}>
          <span>${esc(l[0])}</span><span class="texto-apagado">${esc(NOMBRE_PAGINA[l[1]])}</span></button>`).join('')
        : '<p class="texto-apagado" style="margin:16px">No encontré nada con esa palabra.</p>';
    };
    abrirModal({
      titulo: 'Buscar en la app', clase: 'chico',
      cuerpo: `<label class="buscador" style="width:100%">${svg('buscar', 19)}<span class="oculto-visual">Buscar</span>
          <input type="search" data-foco placeholder="Ej: tarjetas, contraseña, tema oscuro" autocomplete="off"></label>
        <div class="lista-apps" role="listbox" aria-label="Resultados">${pintar('')}</div>`,
      pie: '',
      alAbrir: (form) => {
        const caja = form.querySelector('.lista-apps');
        const input = form.querySelector('input[type="search"]');
        input.addEventListener('input', () => { caja.innerHTML = pintar(input.value); caja.scrollTop = 0; });
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); const b = caja.querySelector('[data-lugar]'); if (b) b.click(); }
        });
        caja.addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-lugar]');
          if (!b) return;
          const l = LUGARES[Number(b.dataset.lugar)];
          cerrarModal(true);
          irA(l[1], l[2]);
        });
      },
    });
  }
  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === 'k') { ev.preventDefault(); abrirBuscador(); }
  });

  // ------------------------------------------ vencimientos a mano (2.8.1)
  function abrirVencManual(v) {
    const st = { tipo: v ? v.subtipo : 'deuda', moneda: v ? (v.moneda || 'UYU') : 'UYU', repetir: v ? (v.repetir || 'no') : 'no' };
    const seg = (grupo, opciones) => `<div class="segmentado ancho" role="group" data-grupo="${grupo}">${opciones.map(([k, t]) =>
      `<button type="button" data-op="${k}" aria-pressed="${st[grupo] === k}">${t}</button>`).join('')}</div>`;
    abrirModal({
      titulo: v ? 'Editar fecha' : 'Agregar fecha', clase: 'chico',
      cuerpo: `<label class="campo"><span>Nombre</span><input name="titulo" maxlength="80" placeholder="Ej: Alquiler, préstamo a Juan, patente" value="${esc(v ? v.titulo : '')}" data-foco></label>
        <div class="campo"><span>Tipo</span>${seg('tipo', [['deuda', 'Deuda (pago yo)'], ['cobro', 'Cobro (me pagan)']])}</div>
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${esc(v ? v.fecha : hoyIso())}"></label>
        <div class="campo-linea" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
          <label class="campo" style="flex:1;min-width:140px"><span>Monto (opcional)</span><input name="monto" inputmode="decimal" placeholder="Ej: 15.000" value="${esc(v && v.monto ? editable(v.monto) : '')}"></label>
          ${seg('moneda', [['UYU', '$U'], ['USD', 'US$']])}</div>
        <div class="campo"><span>Se repite</span>${seg('repetir', [['no', 'No'], ['mes', 'Cada mes'], ['anio', 'Cada año']])}</div>
        <label class="campo"><span>Nota (opcional)</span><input name="nota" maxlength="300" value="${esc(v && v.nota ? v.nota : '')}"></label>
        <label class="casilla"><input type="checkbox" name="aviso" ${!v || v.aviso ? 'checked' : ''}>Avisarme en el Resumen cuando se acerque</label>
        <p class="form-error" role="alert"></p>`,
      pie: `${v ? '<button type="button" class="boton texto peligro" data-borrar-vman>Eliminar</button>' : ''}<span class="espacio"></span>
        <button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">Guardar</button>`,
      alAbrir: (form) => {
        form.querySelectorAll('[data-grupo]').forEach((g) => g.addEventListener('click', (ev) => {
          const b = ev.target.closest('[data-op]');
          if (!b) return;
          st[g.dataset.grupo] = b.dataset.op;
          g.querySelectorAll('[data-op]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        }));
        const borrar = form.querySelector('[data-borrar-vman]');
        if (borrar) borrar.addEventListener('click', async () => {
          const ok = await confirmar('¿Eliminar esta fecha?', `Se borra "${v.titulo}" de Vencimientos. Los movimientos que ya anotaste no se tocan.`, 'Eliminar');
          if (!ok) return;
          try { await api('DELETE', `/vencimientos/manual/${v.manual_id}`); toast('Fecha eliminada'); await refrescar(); }
          catch (e) { toast(e.message, true); }
        });
      },
      alGuardar: async (form) => {
        const texto = form.monto.value.trim();
        const monto = texto ? parseMonto(texto) : '';
        if (texto && !(monto > 0)) { errorForm(form, 'Escribí un monto válido o dejalo vacío.'); return; }
        const datos = { titulo: form.titulo.value.trim(), tipo: st.tipo, fecha: form.fecha.value, monto: monto === '' ? null : monto,
          moneda: st.moneda, repetir: st.repetir, nota: form.nota.value.trim(), aviso: form.aviso.checked };
        if (!datos.titulo) { errorForm(form, 'Escribí un nombre.'); return; }
        if (!datos.fecha) { errorForm(form, 'Elegí la fecha.'); return; }
        try {
          if (v) await api('PUT', `/vencimientos/manual/${v.manual_id}`, datos);
          else await api('POST', '/vencimientos/manual', datos);
          cerrarModal(true);
          toast(v ? 'Fecha guardada' : 'Fecha agregada');
          await refrescar();
        } catch (e) { errorForm(form, e.message); }
      },
    });
  }
  function vencManual(id) {
    return E.datos.venc && E.datos.venc.items.find((x) => x.tipo === 'manual' && x.manual_id === Number(id));
  }
  function marcarVencManual(v) {
    const cobro = v.subtipo === 'cobro';
    const siguiente = v.repetir === 'mes' ? ' Pasa a la misma fecha del mes que viene.' : v.repetir === 'anio' ? ' Pasa a la misma fecha del año que viene.' : '';
    abrirModal({
      titulo: cobro ? '¿Ya lo cobraste?' : '¿Ya lo pagaste?', clase: 'chico',
      cuerpo: `<p style="margin:0;color:var(--tinta-2)">${esc(v.titulo)}${v.monto ? ` · ${esc(dinero(v.monto, v.moneda))}` : ''}.${siguiente}</p>`,
      pie: `<span class="espacio"></span>${v.monto ? `<button type="button" class="boton sec" data-solo>Solo marcar</button>
        <button type="submit" class="boton">${cobro ? 'Marcar y anotar el ingreso' : 'Marcar y anotar el gasto'}</button>`
        : '<button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">Marcar</button>'}`,
      alAbrir: (form) => {
        const solo = form.querySelector('[data-solo]');
        if (solo) solo.addEventListener('click', () => hecho(false));
      },
      alGuardar: async () => hecho(!!v.monto),
    });
    async function hecho(registrar) {
      try {
        await api('POST', `/vencimientos/manual/${v.manual_id}/hecho`, { registrar });
        cerrarModal(true);
        toast(registrar ? (cobro ? 'Listo: ingreso anotado' : 'Listo: gasto anotado') : 'Listo');
        await refrescar();
      } catch (e) { toast(e.message, true); }
    }
  }

  // ============================================================== ACCIONES
  const ACCIONES = {
    'vman-nuevo': () => abrirVencManual(null),
    'vman-editar': (el) => { const v = vencManual(el.dataset.id); if (v) abrirVencManual(v); },
    'vman-hecho': (el) => { const v = vencManual(el.dataset.id); if (v) marcarVencManual(v); },
    'buscar-app': () => abrirBuscador(),
    'menu-mas': () => {
      const extra = ['cotizaciones', 'medios', 'presupuesto', 'ajustes'];
      const links = extra.map((r) => {
        const orig = document.querySelector(`.menu-item[data-ruta="${r}"]`);
        return orig ? `<a href="#/${r}" class="hoja-mas-item" data-cerrar-modal>${orig.innerHTML}</a>` : '';
      }).join('');
      abrirModal({ titulo: 'Más', clase: 'chico hoja-mas', cuerpo: `<button type="button" class="buscar-app">${svg('buscar', 18)}<span>Buscar en la app…</span></button><nav class="hoja-mas-lista">${links}</nav>`, pie: '',
        alAbrir: (form) => { form.querySelector('.buscar-app').addEventListener('click', () => abrirBuscador()); } });
    },
    recargar: () => refrescar(),
    'nuevo-mov': () => abrirMovimiento(null, 'gasto'),
    'nuevo-ingreso': () => abrirMovimiento(null, 'ingreso'),
    'nueva-inv': () => abrirInversion(null),
    'nuevo-medio': () => abrirMedio(null),
    'ver-cot': (el) => {
      E.cotSel = el.dataset.valor;
      const sel = E.datos.cot && E.datos.cot.items.find((c) => c.clave === E.cotSel);
      if (!sel || !sel.rangos.includes(E.rangoCot)) { render(); return; }
      document.querySelectorAll('[data-accion="ver-cot"]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
      // el selector de período cambia si esta cotización tiene (o no) la evolución del día
      const selector = document.querySelector('.p-cotizaciones .rangos');
      if (selector) selector.outerHTML = selectorRango('data-rango-cot', E.rangoCot, sel.rangos, 'Período de la gráfica');
      pintarGraficoCot(renderId);
    },
    'ver-inv': (el) => {
      const d = E.datos.inv;
      const inv = d && d.items.concat(d.cerradas).find((x) => x.id === Number(el.dataset.id));
      if (inv) abrirDetalleInversion(inv);
    },
    // apariencia
    'ap-tema': (el) => cambiarApariencia((c) => { c.tema = el.dataset.valor; }),
    'ap-listo': (el) => cambiarApariencia((c) => { c.tema_listo = el.dataset.valor; c.acento = null; c.grafica = { gasto: null, sobro: null, demas: null }; }),
    'ap-acento': (el) => cambiarApariencia((c) => { c.acento = el.dataset.valor; }),
    'ap-acento-tema': () => cambiarApariencia((c) => { c.acento = null; }),
    'ap-graf-gasto': (el) => cambiarApariencia((c) => { c.grafica.gasto = el.dataset.valor; }),
    'ap-graf-sobro': (el) => cambiarApariencia((c) => { c.grafica.sobro = el.dataset.valor; }),
    'ap-graf-demas': (el) => cambiarApariencia((c) => { c.grafica.demas = el.dataset.valor; }),
    'ap-graf-tema': () => cambiarApariencia((c) => { c.grafica = { gasto: null, sobro: null, demas: null }; }),
    'ap-letra': (el) => cambiarApariencia((c) => { c.letra = Number(el.dataset.valor); }),
    'ap-densidad': (el) => cambiarApariencia((c) => { c.densidad = el.dataset.valor; }),
    'ap-bordes': (el) => cambiarApariencia((c) => { c.bordes = el.dataset.valor; }),
    'ap-sombra': (el) => cambiarApariencia((c) => { c.sombra = el.dataset.valor === 'si'; }),
    'ap-fuente': (el) => cambiarApariencia((c) => { c.fuente = el.dataset.valor; }),
    'ap-perfil-nuevo': () => pedirNombrePerfil('Guardar como nueva configuración', '', (nombre) => {
      if (E.apariencia.perfiles.length >= 10) { toast('Podés guardar hasta 10 configuraciones', true); return; }
      E.apariencia.perfiles.push({ nombre, config: clonar(configActiva()) });
      E.apariencia.activa = nombre;
      aplicarApariencia();
      guardarApariencia(true);
      pintarApariencia();
      toast(`Guardada como "${nombre}"`);
    }),
    'ap-perfil-renombrar': () => {
      const perfil = perfilActivo();
      pedirNombrePerfil('Renombrar configuración', perfil.nombre, (nombre) => {
        perfil.nombre = nombre;
        E.apariencia.activa = nombre;
        guardarApariencia(true);
        pintarApariencia();
      });
    },
    'ap-perfil-borrar': async () => {
      const perfil = perfilActivo();
      if (E.apariencia.perfiles.length < 2) return;
      if (!(await confirmar(`¿Borrar la configuración "${perfil.nombre}"?`, 'Se pasa a usar la que quede primera. Tus datos no se tocan.', 'Borrar'))) return;
      E.apariencia.perfiles = E.apariencia.perfiles.filter((x) => x !== perfil);
      E.apariencia.activa = E.apariencia.perfiles[0].nombre;
      aplicarApariencia();
      guardarApariencia(true);
      pintarApariencia();
    },
    'ap-restablecer': async () => {
      if (!(await confirmar('¿Volver a la apariencia original?', 'Esta configuración vuelve a los colores, letra, estilo y recuadros del principio.', 'Volver a la original'))) return;
      perfilActivo().config = configInicial();
      aplicarApariencia();
      guardarApariencia(true);
      pintarApariencia();
    },
    // modo Personalizar del Resumen
    'resumen-personalizar': () => {
      if (esCelular()) { abrirPersonalizarCelular(); return; }
      E.editandoResumen = true;
      E.borradorResumen = clonar(configActiva().resumen || resumenInicial());
      if (rutaActual() !== 'resumen') { location.hash = '#/resumen'; return; }
      repintarEdicion();
    },
    'pest-personalizar': () => {
      const ruta = rutaActual();
      if (esCelular()) { abrirPersonalizarPestCelular(ruta); return; }
      const g = configPest(ruta, false);
      E.editandoPest = { ruta, cuadros: g && g.cuadros ? clonar(g.cuadros) : null };
      render();
    },
    'pest-cancelar': () => { E.editandoPest = null; render(); },
    'pest-restablecer': async () => {
      const ruta = rutaActual();
      const perfil = perfilActivo();
      if (perfil && perfil.config.pestanias) { perfil.config.pestanias = { ...perfil.config.pestanias }; delete perfil.config.pestanias[ruta]; }
      E.editandoPest = { ruta, cuadros: null };
      await render();
    },
    'pest-listo': async () => {
      const ed = E.editandoPest;
      if (!ed) return;
      const perfil = perfilActivo();
      if (perfil) perfil.config.pestanias = { ...(perfil.config.pestanias || {}), [ed.ruta]: { cuadros: ed.cuadros } };
      E.editandoPest = null;
      await render();
      await guardarApariencia(true);
      toast('Listo: la pestaña quedó como la armaste');
    },
    'pest-ocultar': (el) => {
      const ed = E.editandoPest;
      if (!ed || !E.tableroPest) return;
      const id = el.dataset.id;
      const actual = E.tableroPest.layout.find((c) => c.id === id);
      const resto = MFRejilla.quitar(E.tableroPest.layout, id);
      ed.cuadros = resto.map(({ id: i, x, y, w, h }) => ({ id: i, x, y, w, h, visible: true }))
        .concat(ed.cuadros.filter((c) => !c.visible && c.id !== id), actual ? [{ ...actual, visible: false }] : []);
      render();
    },
    'pest-mostrar': (el) => {
      const ed = E.editandoPest;
      if (!ed) return;
      const oculto = ed.cuadros.find((c) => c.id === el.dataset.id);
      if (!oculto) return;
      const visibles = E.tableroPest ? E.tableroPest.layout : [];
      const nuevo = MFRejilla.insertar(visibles, oculto, E.tableroPest ? E.tableroPest.lim : null);
      ed.cuadros = nuevo.map(({ id, x, y, w, h }) => ({ id, x, y, w, h, visible: true })).concat(ed.cuadros.filter((c) => !c.visible && c.id !== oculto.id));
      render();
    },
    'resumen-cancelar': () => { E.editandoResumen = false; E.borradorResumen = null; repintarEdicion(); },
    'resumen-restablecer': () => { E.borradorResumen = resumenInicial(); repintarEdicion(); },
    'resumen-listo': async () => {
      const perfil = perfilActivo();
      if (perfil) perfil.config.resumen = E.borradorResumen;
      E.editandoResumen = false;
      E.borradorResumen = null;
      repintarEdicion();
      await guardarApariencia(true);
      toast('Listo: el Resumen quedó como lo armaste');
    },
    // ocultar: los de su fila se reparten el lugar; mostrar: vuelve a su fila o al primer hueco
    'ocultar-recuadro': async (el) => {
      const id = el.dataset.id;
      if (!E.borradorResumen || !E.tablero) return;
      const actual = E.tablero.layout.find((c) => c.id === id);
      guardarEnBorrador(MFRejilla.quitar(E.tablero.layout, id), actual);
      await repintarEdicion();
      const boton = document.querySelector(`[data-accion="mostrar-recuadro"][data-id="${id}"]`);
      if (boton) boton.focus();
    },
    'mostrar-recuadro': async (el) => {
      const id = el.dataset.id;
      if (!E.borradorResumen || !E.borradorResumen.cuadros) return;
      const oculto = E.borradorResumen.cuadros.find((c) => c.id === id);
      if (!oculto) return;
      const visibles = E.tablero ? E.tablero.layout : [];
      const lim = E.tablero ? E.tablero.lim : null;
      guardarEnBorrador(MFRejilla.insertar(visibles, oculto, lim));
      await repintarEdicion();
      const nuevo = document.querySelector(`#lienzo-resumen [data-recuadro="${id}"]`);
      if (nuevo) { nuevo.focus({ preventScroll: true }); nuevo.scrollIntoView({ block: 'nearest' }); }
    },
    'ver-movs-medio': (el) => {
      E.filtros = { origen: 'todos', categoria: '', medio: el.dataset.id, q: '' };
      location.hash = '#/movimientos';
    },
    mes: (el) => { E.mes = sumarMes(E.mes, Number(el.dataset.valor)); E.movSel = null; render(); },
    vista: (el) => {
      const v = el.dataset.valor;
      if (v === E.vista) return;
      if (v === 'anio' && E.vista === 'mes') E.anio = Number(E.mes.slice(0, 4));
      if (v === 'mes' && E.vista === 'anio' && Number(E.mes.slice(0, 4)) !== E.anio) {
        E.mes = E.anio === anioActual() ? mesActual() : `${E.anio}-12`;
      }
      E.vista = v;
      E.movSel = null;
      render();
    },
    anio: (el) => { E.anio += Number(el.dataset.valor); E.movSel = null; render(); },
    'anio-hoy': () => { E.anio = anioActual(); E.movSel = null; render(); },
    'mes-hoy': () => { E.mes = mesActual(); E.movSel = null; render(); },
    moneda: (el) => {
      E.moneda = el.dataset.valor;
      api('PUT', '/ajustes', { moneda_vista: E.moneda }).catch(() => {});
      render();
    },
    'moneda-inv': (el) => { E.monedaInv = el.dataset.valor; render(); },
    periodo: (el) => { E.periodo = el.dataset.valor; render(); },
    'cerrar-aviso': () => { E.avisoCerrado = true; render(); },
    'cerrar-aviso-android': () => { try { localStorage.setItem('mf-aviso-android', '1'); } catch (e) { /* nada */ } render(); },
    'avisos-permiso': () => { if (window.MFAndroid) window.MFAndroid.pedirPermisoAvisos(); },
    'avisos-elegir': () => {
      const A = window.MFAndroid && window.MFAndroid.ponerAppAvisos ? window.MFAndroid : null;
      const activas = appsAvisosElegidas();
      const lista = APPS_AVISOS.slice().sort((a, b) => a[1].localeCompare(b[1], 'es'));
      const filas = () => lista.map(([k, n]) => `<button type="button" class="fila-app" data-app="${k}" data-nombre="${esc(n.toLowerCase())}" aria-pressed="${activas.has(k)}">
          <span>${esc(n)}</span><span class="fila-app-marca">${activas.has(k) ? svg('check', 18, 2.4) : svg('mas', 18, 2)}</span></button>`).join('');
      abrirModal({
        titulo: 'Apps de avisos', clase: 'chico',
        cuerpo: `<label class="buscador" style="width:100%">${svg('buscar', 19)}<span class="oculto-visual">Buscar app</span>
            <input type="search" data-foco placeholder="Buscar banco, tarjeta o billetera" autocomplete="off"></label>
          <div class="lista-apps" role="group" aria-label="Apps">${filas()}</div>`,
        pie: '<span class="espacio"></span><button type="submit" class="boton">Listo</button>',
        alAbrir: (form) => {
          const caja = form.querySelector('.lista-apps');
          form.querySelector('input[type="search"]').addEventListener('input', (ev) => {
            const q = ev.target.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            caja.querySelectorAll('.fila-app').forEach((b) => {
              const n = b.dataset.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              b.hidden = !!q && !n.includes(q);
            });
          });
          caja.addEventListener('click', (ev) => {
            const b = ev.target.closest('.fila-app');
            if (!b) return;
            const k = b.dataset.app;
            const nueva = !activas.has(k);
            if (A) { try { A.ponerAppAvisos(k, nueva); } catch (x) { /* nada */ } }
            if (nueva) activas.add(k); else activas.delete(k);
            guardarAppsAvisos(activas);
            b.setAttribute('aria-pressed', String(nueva));
            b.querySelector('.fila-app-marca').innerHTML = nueva ? svg('check', 18, 2.4) : svg('mas', 18, 2);
          });
        },
        alGuardar: async () => { cerrarModal(true); render(); },
        alCerrar: () => render(),
      });
    },
    'avisos-restringido': () => { if (window.MFAndroid) window.MFAndroid.abrirInfoApp(); },
    'ver-mov': (el) => {
      E.movSel = Number(el.dataset.id);
      if (!fechaEnPeriodo(el.dataset.fecha)) { E.vista = 'mes'; E.mes = el.dataset.fecha.slice(0, 7); }
      location.hash = '#/movimientos';
    },
    'sel-mov': (el) => {
      E.movSel = Number(el.dataset.id); pintarMovimientos();
      const panel = document.getElementById('mov-detalle');
      if (panel && matchMedia('(max-width: 760px)').matches) { panel.classList.add('abierto'); panel.scrollTop = 0; }
    },
    'cerrar-detalle': () => { const panel = document.getElementById('mov-detalle'); if (panel) panel.classList.remove('abierto'); },
    'filtro-origen': (el) => { E.filtros.origen = el.dataset.valor; pintarMovimientos(); },
    'limpiar-filtros': () => { E.filtros = { origen: 'todos', categoria: '', medio: '', q: '', tipo: '' }; render(); },
    'filtro-venc': (el) => { E.filtroVenc = el.dataset.valor; render(); },
    'editar-mov': (el) => {
      const mov = E.datos.movs && E.datos.movs.items.find((m) => m.id === Number(el.dataset.id));
      if (mov) abrirMovimiento(mov);
    },
    'borrar-mov': async (el) => {
      const mov = E.datos.movs && E.datos.movs.items.find((m) => m.id === Number(el.dataset.id));
      if (!mov) return;
      const ok = await confirmar('¿Eliminar este movimiento?', `Se va a borrar "${descripcionMov(mov)}" (${montoMov(mov)}). Esto no se puede deshacer.`);
      if (!ok) return;
      try { await api('DELETE', `/movimientos/${mov.id}`); E.movSel = null; toast('Movimiento eliminado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'confirmar-mov': async (el) => {
      try { await api('PUT', `/movimientos/${el.dataset.id}`, { estado: 'confirmado' }); toast('Movimiento confirmado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'correo-revisar': async (el) => {
      el.disabled = true;
      const original = el.innerHTML;
      el.textContent = 'Leyendo los mails…';
      try {
        const r = await api('POST', '/correo/revisar', {});
        const inf = r.informe || {};
        toast(inf.mensaje || 'Listo', !inf.ok);
        await refrescar();
      } catch (e) { toast(e.message, true); el.disabled = false; el.innerHTML = original; }
    },
    'nube-sincronizar': async (el) => {
      el.disabled = true;
      try {
        if (ES_WEB) await PUENTE.sincronizar();
        const r = await api('POST', '/nube/sincronizar', {});
        toast(r.traidos ? `Llegaron ${r.traidos} cambios` : 'Todo al día');
        await refrescar();
      } catch (e) { toast(e.message, true); el.disabled = false; }
    },
    'nube-salir': async () => {
      const ok = await confirmar('¿Desconectar esta PC de la nube?', 'Tus datos quedan en esta PC y en la nube, pero dejan de sincronizarse hasta que vuelvas a conectar.', 'Desconectar');
      if (!ok) return;
      try { await api('POST', '/nube/salir', {}); if (window.mfCambioDeCuenta) window.mfCambioDeCuenta(); toast('PC desconectada de la nube'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'nube-modo': async (el) => {
      const f = document.querySelector('form[data-form^="nube"]');
      if (f && f.correo && f.correo.value.trim()) E.nubeCorreo = f.correo.value.trim();
      E.nubeModo = el.dataset.modo;
      render();
    },
    'nube-clave': async () => {
      abrirModal({
        titulo: 'Cambiar contraseña', clase: 'chico',
        cuerpo: `<label class="campo"><span>Contraseña nueva</span><input name="clave" type="password" autocomplete="new-password" data-foco><span class="ayuda">Mínimo 8 letras o números</span></label>
          <label class="campo"><span>Repetí la contraseña</span><input name="clave2" type="password" autocomplete="new-password"></label>
          <p class="form-error" role="alert"></p>`,
        pie: '<span class="espacio"></span><button type="button" class="boton sec" data-cerrar-modal>Cancelar</button><button type="submit" class="boton">Guardar</button>',
        alGuardar: async (form) => {
          if (form.clave.value.length < 8) { errorForm(form, 'Tiene que tener al menos 8 letras o números.'); return; }
          if (form.clave.value !== form.clave2.value) { errorForm(form, 'Las dos contraseñas no coinciden.'); return; }
          try {
            await api('POST', '/nube/clave', { clave: form.clave.value });
            cerrarModal(true);
            toast('Contraseña cambiada. Usala la próxima vez que entres en otro dispositivo.');
          } catch (e) { errorForm(form, e.message); }
        },
      });
    },
    'nube-recuperar': async () => {
      const f = document.querySelector('form[data-form="nube"]');
      const correo = f && f.correo ? f.correo.value.trim() : '';
      if (!correo) { toast('Escribí tu correo y tocá de nuevo "¿Olvidaste tu contraseña?"', true); return; }
      try { await api('POST', '/nube/recuperar', { correo }); toast('Si hay una cuenta con ese correo, te llegó un mail para elegir una contraseña nueva'); }
      catch (e) { toast(e.message, true); }
    },
    'nube-salir-web': async () => {
      const ok = await confirmar('¿Cerrar sesión en este celular?', 'Se borran los datos guardados en este celular (en la nube quedan). Para volver a entrar necesitás tu correo y contraseña.', 'Cerrar sesión');
      if (ok) PUENTE.salir();
    },
    'wa-token': async () => {
      if (E.base && E.base.whatsapp && E.base.whatsapp.configurado) {
        const ok = await confirmar('¿Crear un token nuevo?', 'El token actual deja de servir. Vas a tener que pegar el nuevo en Supabase → Secrets (BANDEJA_TOKEN). Los mensajes no se pierden: esperan en el buzón.', 'Crear token');
        if (!ok) return;
      }
      try { const r = await api('POST', '/whatsapp/token', {}); E.base.whatsapp = Object.assign({}, E.base.whatsapp, { configurado: true }); mostrarTokenWhatsapp(r.token); }
      catch (e) { toast(e.message, true); }
    },
    'voz-instalar': async () => {
      try {
        const v = await api('POST', '/voz/instalar', {});
        const caja = document.getElementById('wa-voz');
        if (caja) caja.innerHTML = htmlVoz(Object.assign({}, v, { instalando: true }));
        seguirVoz();
      } catch (e) { toast(e.message, true); }
    },
    'wa-revisar': async (el) => {
      el.disabled = true;
      const original = el.innerHTML;
      el.textContent = 'Revisando el buzón…';
      try {
        const r = await api('POST', '/whatsapp/revisar', {});
        const inf = r.informe || {};
        toast(inf.mensaje || 'Listo', !inf.ok);
        await refrescar();
      } catch (e) { toast(e.message, true); el.disabled = false; el.innerHTML = original; }
    },
    'wa-olvidar': async () => {
      const ok = await confirmar('¿Desconectar WhatsApp?', 'Se borra el token de esta computadora y la app deja de revisar el buzón. Los movimientos ya cargados quedan, y los mensajes nuevos esperan en el buzón.', 'Desconectar');
      if (!ok) return;
      try { await api('DELETE', '/whatsapp'); toast('WhatsApp desconectado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'correo-olvidar': async () => {
      const ok = await confirmar('¿Desconectar tu Gmail?', 'Se borran de esta computadora tu dirección y la contraseña de aplicación. Los movimientos que ya se cargaron quedan. Para cortar el acceso del todo, borrá también la contraseña de aplicación en tu cuenta de Google.', 'Desconectar');
      if (!ok) return;
      try { await api('DELETE', '/correo'); toast('Gmail desconectado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'nuevo-fijo': () => abrirIngresoFijo(null),
    'editar-fijo': (el) => {
      const f = (E.datos.fijos || []).find((x) => x.id === Number(el.dataset.id));
      if (f) abrirIngresoFijo(f);
    },
    'pausar-fijo': async (el) => {
      const f = (E.datos.fijos || []).find((x) => x.id === Number(el.dataset.id));
      if (!f) return;
      try {
        await api('PUT', `/ingresos-fijos/${f.id}`, { activo: !f.activo });
        toast(f.activo ? 'Ingreso fijo en pausa: no se va a cargar hasta que lo reactives' : 'Ingreso fijo reactivado');
        await refrescar();
      } catch (e) { toast(e.message, true); }
    },
    'borrar-fijo': async (el) => {
      const f = (E.datos.fijos || []).find((x) => x.id === Number(el.dataset.id));
      if (!f) return;
      const ok = await confirmar('¿Eliminar este ingreso fijo?', `Deja de cargarse "${f.descripcion}" todos los meses. Los ingresos que ya se cargaron quedan en tus movimientos.`);
      if (!ok) return;
      try { await api('DELETE', `/ingresos-fijos/${f.id}`); toast('Ingreso fijo eliminado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'mov-propia': (el) => {
      const mov = E.datos.movs && E.datos.movs.items.find((x) => x.id === Number(el.dataset.id));
      if (mov) elegirDestino(mov);
    },
    exportar: () => {
      const r = rangoAnios();
      const nombre = E.vista === 'anio' ? E.anio : E.vista === 'anios' ? `${r.desde}-${r.hasta}` : E.vista === 'todo' ? 'todos' : E.mes;
      descargar(`/exportar?${qPeriodo()}`, `movimientos-${nombre}.csv`);
    },
    'exportar-todo': () => descargar('/exportar', 'movimientos-todos.csv'),
    'editar-inv': (el) => {
      const inv = E.datos.inv && E.datos.inv.items.find((i) => i.id === Number(el.dataset.id));
      if (inv) abrirInversion(inv);
    },
    'cerrar-inv': async (el) => {
      const ok = await confirmar('¿Marcar como cobrada?', 'La inversión deja de contar en tus totales y pasa a "cerradas". Si te equivocás, la podés volver a activar.', 'Marcar como cobrada');
      if (!ok) return;
      try { await api('POST', `/inversiones/${el.dataset.id}/cerrar`, {}); toast('Inversión marcada como cobrada'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'reabrir-inv': async (el) => {
      try { await api('POST', `/inversiones/${el.dataset.id}/reabrir`, {}); toast('Inversión activada de nuevo'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'borrar-inv': async (el) => {
      const ok = await confirmar('¿Eliminar esta inversión?', 'Se borra para siempre. Esto no se puede deshacer.');
      if (!ok) return;
      try { await api('DELETE', `/inversiones/${el.dataset.id}`); toast('Inversión eliminada'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'ver-cerradas': () => { E.verCerradas = !E.verCerradas; render(); },
    'actualizar-cot': async (el) => {
      const botones = document.querySelectorAll('[data-accion="actualizar-cot"]');
      botones.forEach((b) => { b.disabled = true; const s = b.querySelector('svg'); if (s) s.classList.add('girando'); });
      try {
        const r = await api('POST', '/cotizaciones/actualizar', {});
        const errores = (r.informe && r.informe.errores) || [];
        toast(errores.length ? `Actualizado, pero ${errores.length} dato(s) no se pudieron bajar. Se usan los últimos guardados.` : 'Cotizaciones actualizadas', errores.length > 0 && !(r.informe.ok || []).length);
        await refrescar();
      } catch (e) {
        toast(e.message, true);
        botones.forEach((b) => { b.disabled = false; const s = b.querySelector('svg'); if (s) s.classList.remove('girando'); });
      }
    },
    'editar-medio': (el) => { const m = medioPorId(Number(el.dataset.id)); if (m) abrirMedio(m); },
    'borrar-medio': async (el) => {
      const m = medioPorId(Number(el.dataset.id));
      if (!m) return;
      const ok = await confirmar(`¿Quitar ${m.nombre}?`, 'Si ya lo usaste en algún movimiento, queda oculto para no perder ese dato.', 'Quitar');
      if (!ok) return;
      try { const r = await api('DELETE', `/medios/${m.id}`); toast(r.resultado === 'oculto' ? 'Quedó oculto (tenía movimientos)' : 'Medio de pago quitado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'mostrar-medio': async (el) => {
      try { await api('PUT', `/medios/${el.dataset.id}`, { activo: true }); toast('Medio de pago visible otra vez'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'renombrar-cat': async (el) => {
      const c = categoriaPorId(Number(el.dataset.id));
      if (!c) return;
      const nombre = await pedirTexto('Cambiar nombre', 'Nombre de la categoría', c.nombre);
      if (!nombre || nombre === c.nombre) return;
      try { await api('PUT', `/categorias/${c.id}`, { nombre }); toast('Nombre cambiado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'ocultar-cat': async (el) => {
      const c = categoriaPorId(Number(el.dataset.id));
      if (!c) return;
      try { await api('PUT', `/categorias/${c.id}`, { activa: !c.activa }); toast(c.activa ? 'Categoría oculta' : 'Categoría visible'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'borrar-cat': async (el) => {
      const c = categoriaPorId(Number(el.dataset.id));
      if (!c) return;
      const ok = await confirmar(`¿Eliminar "${c.nombre}"?`, 'Solo se puede eliminar si ningún movimiento la usa. Si la usaste, podés ocultarla.');
      if (!ok) return;
      try { await api('DELETE', `/categorias/${c.id}`); toast('Categoría eliminada'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'quitar-presupuesto': async () => {
      try { await api('PUT', '/ajustes', { presupuesto_mensual: '' }); toast('Presupuesto quitado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'elegir-carpeta': async () => {
      const input = document.getElementById('carpeta-resp');
      toast('Elegí la carpeta en la ventana que se abrió');
      try {
        const r = await api('POST', '/elegir-carpeta', { inicial: input && input.value ? input.value : '' });
        if (r.carpeta && input) { input.value = r.carpeta; toast('Carpeta elegida: tocá Guardar para usarla'); }
      } catch (e) { toast(e.message, true); }
    },
    'guardar-carpeta': async () => {
      const input = document.getElementById('carpeta-resp');
      try {
        await api('PUT', '/ajustes', { carpeta_respaldo: input ? input.value.trim() : '' });
        toast('Carpeta guardada. Hago un respaldo ahora para probarla…');
        await api('POST', '/respaldo', {});
        toast('Respaldo guardado');
        await refrescar();
      } catch (e) { toast(e.message, true); await refrescar(); }
    },
    respaldar: async () => {
      try { const r = await api('POST', '/respaldo', {}); toast(r.aviso || 'Respaldo guardado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    },
    'abrir-carpeta': async (el) => {
      try { await api('POST', '/abrir-carpeta', { cual: el.dataset.valor }); }
      catch (e) { toast(e.message, true); }
    },
  };

  // Celular: el botón flotante se esconde mientras bajás por la lista (para no tapar montos ni horas) y vuelve al subir o al llegar al final
  (() => {
    const celu = window.matchMedia('(max-width: 760px)');
    const raiz = document.documentElement;
    let ultimo = 0;
    document.addEventListener('scroll', (ev) => {
      if (!celu.matches) return;
      const el = ev.target === document ? document.scrollingElement : ev.target;
      if (!el || el.scrollHeight <= el.clientHeight + 4 || el.closest?.('.chips-filtro, .menu, dialog, .hoja')) return;
      const y = el.scrollTop;
      const alFinal = y + el.clientHeight >= el.scrollHeight - 8;
      if (y <= 60 || alFinal || y < ultimo - 6) raiz.classList.remove('fab-oculto');
      else if (y > ultimo + 6) raiz.classList.add('fab-oculto');
      if (Math.abs(y - ultimo) > 6) ultimo = y;
    }, { capture: true, passive: true });
    window.addEventListener('hashchange', () => { raiz.classList.remove('fab-oculto'); ultimo = 0; });
  })();

  // Avisos al instante de la nube (Supabase Realtime, canal "mf:<usuario>"): si llega un mensaje de WhatsApp se carga
  // en el momento, y si otro dispositivo guardó algo se trae en el momento. El aviso no trae datos.
  // Si la conexión se corta se reconecta sola; las revisiones periódicas siguen como respaldo.
  (() => {
    if (typeof WebSocket === 'undefined') return;
    const DIRECCION = 'wss://qifxbfdpnxekqnucubql.supabase.co/realtime/v1/websocket'
      + '?apikey=sb_publishable_jap8e4aV_PsGBoQPlUjCOQ_ZJIR8PUX&vsn=1.0.0';
    let ws = null, latido = null, espera = 2000, ref = 0, reintento = null;
    const pendiente = {};
    const enviarWs = (m) => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); } catch (e) { /* nada */ } };
    function correr(tipo) {
      clearTimeout(pendiente[tipo]);
      pendiente[tipo] = setTimeout(async () => {
        try {
          if (ES_WEB && PUENTE.tarea) {
            await PUENTE.tarea(tipo === 'mensaje' ? 'whatsapp' : 'traer');   // avisa sola a la pantalla
            return;
          }
          if (tipo === 'mensaje') await api('POST', '/whatsapp/revisar?auto=1');
          else await api('POST', '/nube/sincronizar');
        } catch (e) { /* se reintenta en la revisión periódica */ }
        window.dispatchEvent(new Event('mf-novedades'));
      }, tipo === 'mensaje' ? 100 : 500);
    }
    // Canal propio de cada usuario ("mf:<id>"); sin sesión de la nube, el canal viejo "mf" (dueño original)
    let canal = null;
    async function averiguarCanal() {
      try { const n = await api('GET', '/nube'); canal = n && n.usuario ? 'mf:' + n.usuario : 'mf'; }
      catch (e) { canal = null; }
      return canal;
    }
    async function conectar() {
      clearTimeout(reintento);
      if (ws && ws.readyState <= 1) return;
      if (!canal && !(await averiguarCanal())) { reintentar(); return; }
      if (ws && ws.readyState <= 1) return;
      try { ws = new WebSocket(DIRECCION); } catch (e) { reintentar(); return; }
      ws.onopen = () => {
        espera = 2000;
        ref += 1;
        enviarWs({ topic: 'realtime:' + canal, event: 'phx_join', ref: String(ref), join_ref: String(ref),
          payload: { config: { broadcast: { self: false }, presence: { key: '' }, postgres_changes: [], private: false } } });
        clearInterval(latido);
        latido = setInterval(() => { ref += 1; enviarWs({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(ref) }); }, 25000);
      };
      ws.onmessage = (ev) => {
        let m = null;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        const tipo = m && m.event === 'broadcast' && m.payload && m.payload.event;
        if (tipo === 'mensaje' || tipo === 'ops') correr(tipo);
      };
      ws.onclose = () => { clearInterval(latido); reintentar(); };
      ws.onerror = () => { try { ws.close(); } catch (e) { /* nada */ } };
    }
    function reintentar() {
      clearTimeout(reintento);
      reintento = setTimeout(conectar, espera);
      espera = Math.min(espera * 2, 60000);
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) conectar(); });
    window.addEventListener('online', () => { espera = 2000; conectar(); });
    window.mfCambioDeCuenta = () => { canal = null; try { if (ws) ws.close(); } catch (e) { /* nada */ } };
    setTimeout(conectar, 1500);
  })();

  if (window.MFAndroid) {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && (rutaActual() === 'ajustes' || rutaActual() === 'resumen')) render();
    });
  }

  const popAyuda = document.createElement('div');
  popAyuda.id = 'ayuda-pop';
  popAyuda.setAttribute('role', 'tooltip');
  popAyuda.hidden = true;
  document.body.appendChild(popAyuda);
  let ayudaFija = null;
  function mostrarAyuda(boton, fijar) {
    const [titulo, texto] = textosAyuda()[boton.dataset.ayuda] || [];
    if (!texto) return;
    ocultarAyuda();
    popAyuda.innerHTML = `<strong>${esc(titulo)}</strong><span>${esc(texto)}</span>`;
    popAyuda.hidden = false;
    const r = boton.getBoundingClientRect();
    let y = r.top - popAyuda.offsetHeight - 10;
    if (y < 8) y = r.bottom + 10;
    const x = Math.min(Math.max(8, r.left - 6), window.innerWidth - popAyuda.offsetWidth - 8);
    popAyuda.style.left = `${x}px`;
    popAyuda.style.top = `${y}px`;
    boton.setAttribute('aria-expanded', 'true');
    boton.setAttribute('aria-describedby', 'ayuda-pop');
    if (fijar) ayudaFija = boton;
  }
  function ocultarAyuda() {
    popAyuda.hidden = true;
    ayudaFija = null;
    document.querySelectorAll('.boton-ayuda[aria-expanded="true"]').forEach((b) => {
      b.setAttribute('aria-expanded', 'false');
      b.removeAttribute('aria-describedby');
    });
  }
  document.addEventListener('mouseover', (ev) => {
    const b = ev.target.closest && ev.target.closest('.boton-ayuda');
    if (b && !ayudaFija) mostrarAyuda(b, false);
  });
  document.addEventListener('mouseout', (ev) => {
    const b = ev.target.closest && ev.target.closest('.boton-ayuda');
    if (b && !ayudaFija && !(ev.relatedTarget && b.contains(ev.relatedTarget))) ocultarAyuda();
  });
  document.addEventListener('focusin', (ev) => {
    if (ev.target.classList && ev.target.classList.contains('boton-ayuda') && ayudaFija !== ev.target) mostrarAyuda(ev.target, false);
  });
  document.addEventListener('focusout', (ev) => {
    if (ev.target.classList && ev.target.classList.contains('boton-ayuda') && !ayudaFija) ocultarAyuda();
  });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('.boton-ayuda');
    if (b) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (ayudaFija === b) ocultarAyuda(); else mostrarAyuda(b, true);
      return;
    }
    if (ayudaFija) ocultarAyuda();
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !popAyuda.hidden) ocultarAyuda(); });
  window.addEventListener('resize', () => { if (!popAyuda.hidden) ocultarAyuda(); });
  document.addEventListener('scroll', () => { if (!popAyuda.hidden) ocultarAyuda(); }, true);

  document.addEventListener('click', (ev) => {
    const vista = ev.target.closest && ev.target.closest('[data-vista-inv]');
    if (vista && !vista.closest('#capa-modal')) {
      guardarVistaInv(vista.dataset.vistaInv);
      document.querySelectorAll('[data-vista-inv]').forEach((x) => x.setAttribute('aria-pressed', String(x === vista)));
      pintarEvolucion(renderId);
      return;
    }
    const modo = ev.target.closest && ev.target.closest('[data-evo-modo]');
    if (modo && !modo.closest('#capa-modal')) {
      E.evoModo = modo.dataset.evoModo;
      if (E.evoModo === 'individual' && !E.evoInv && E.datos.inv) {
        const l = (E.datos.inv.items || []).concat(E.datos.inv.cerradas || []);
        E.evoInv = l.length ? l[0].id : null;
      }
      render();
      return;
    }
    const b = ev.target.closest && ev.target.closest('[data-rango-inv], [data-rango-cot]');
    if (!b || b.closest('#capa-modal')) return;
    ev.preventDefault();
    b.closest('.rangos').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (b.dataset.rangoInv) { E.rangoInv = b.dataset.rangoInv; pintarEvolucion(renderId); }
    else { E.rangoCot = b.dataset.rangoCot; pintarGraficoCot(renderId); }
  });

  document.addEventListener('click', (ev) => {
    if (ev.target.closest('#capa-modal')) return;
    const el = ev.target.closest('[data-accion]');
    if (!el || el.disabled) return;
    const accion = ACCIONES[el.dataset.accion];
    if (!accion) return;
    ev.preventDefault();
    accion(el, ev);
  });

  let temporizadorBusqueda = null;
  const CAMPO_COLOR = { 'ap-acento': (c, v) => { c.acento = v; }, 'ap-graf-gasto': (c, v) => { c.grafica.gasto = v; },
    'ap-graf-sobro': (c, v) => { c.grafica.sobro = v; }, 'ap-graf-demas': (c, v) => { c.grafica.demas = v; } };
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.type === 'color' && CAMPO_COLOR[el.dataset.cambio]) {
      CAMPO_COLOR[el.dataset.cambio](configActiva(), el.value.toUpperCase());
      aplicarApariencia();
      return;
    }
    if (el.dataset && el.dataset.cambio === 'buscar') {
      clearTimeout(temporizadorBusqueda);
      temporizadorBusqueda = setTimeout(() => { E.filtros.q = el.value; pintarMovimientos(); }, 180);
    }
  });
  document.addEventListener('change', async (ev) => {
    const el = ev.target;
    const cambio = el.dataset && el.dataset.cambio;
    if (!cambio || el.closest('#capa-modal')) return;
    if (CAMPO_COLOR[cambio]) { cambiarApariencia((c) => CAMPO_COLOR[cambio](c, el.value.toUpperCase())); return; }
    if (cambio === 'ap-perfil') {
      E.apariencia.activa = el.value;
      aplicarApariencia();
      guardarApariencia(true);
      pintarApariencia();
      return;
    }
    if (cambio === 'filtro-categoria') { E.filtros.categoria = el.value; pintarMovimientos(); }
    else if (cambio === 'filtro-medio') { E.filtros.medio = el.value; pintarMovimientos(); }
    else if (cambio === 'anio-desde' || cambio === 'anio-hasta') {
      const r = rangoAnios();
      r[cambio === 'anio-desde' ? 'desde' : 'hasta'] = Number(el.value);
      E.anios = { desde: Math.min(r.desde, r.hasta), hasta: Math.max(r.desde, r.hasta) };
      E.movSel = null;
      render();
    }
    else if (cambio === 'filtro-origen') { E.filtros.origen = el.value; pintarMovimientos(); }
    else if (cambio === 'filtro-tipo') { E.filtros.tipo = el.value; pintarMovimientos(); }
    else if (cambio === 'aviso-inv') {
      try { await api('PUT', `/inversiones/${el.dataset.id}/aviso`, { aviso: el.checked }); toast(el.checked ? 'Aviso activado' : 'Aviso desactivado'); }
      catch (e) { toast(e.message, true); el.checked = !el.checked; }
    } else if (cambio === 'presupuesto-cat') {
      const texto = el.value.trim();
      const valor = texto ? parseMonto(texto) : null;
      if (texto && !(valor >= 0)) { toast('Escribí un número válido', true); return; }
      try { await api('PUT', `/categorias/${el.dataset.id}`, { presupuesto: valor }); toast('Presupuesto guardado'); await refrescar(); }
      catch (e) { toast(e.message, true); }
    }
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.matches && ev.target.matches('[data-evo-inv]')) { E.evoInv = Number(ev.target.value); pintarEvolucion(renderId); return; }
    if (ev.target.id === 'dias-aviso' && ev.target.form) ev.target.form.requestSubmit();
  });
  document.addEventListener('submit', async (ev) => {
    const form = ev.target;
    const tipo = form.dataset && form.dataset.form;
    if (!tipo || form.closest('#capa-modal')) return;
    ev.preventDefault();
    try {
      if (tipo === 'presupuesto-total') {
        const texto = form.monto.value.trim();
        const valor = texto ? parseMonto(texto) : '';
        if (texto && !(valor > 0)) { toast('Escribí un monto mayor que cero', true); return; }
        await api('PUT', '/ajustes', { presupuesto_mensual: valor === '' ? '' : String(valor) });
        toast('Presupuesto guardado');
      } else if (tipo === 'nueva-cat') {
        const nombre = form.nombre.value.trim();
        if (!nombre) { toast('Escribí el nombre de la categoría', true); return; }
        await api('POST', '/categorias', { nombre, tipo: form.dataset.tipo });
        toast('Categoría agregada');
      } else if (tipo === 'manuales') {
        const a = form.manual_usd_uyu.value.trim();
        const b = form.manual_ui.value.trim();
        const va = a ? parseMonto(a) : '';
        const vb = b ? parseMonto(b) : '';
        if ((a && !(va > 0)) || (b && !(vb > 0))) { toast('Escribí números válidos', true); return; }
        await api('PUT', '/ajustes', { manual_usd_uyu: va === '' ? '' : String(va), manual_ui: vb === '' ? '' : String(vb) });
        toast('Valores guardados');
      } else if (tipo === 'dias-aviso') {
        await api('PUT', '/ajustes', { dias_aviso: form.dias.value });
        toast('Guardado');
      } else if (tipo === 'correo') {
        await guardarCorreo(form);
      } else if (tipo === 'nube') {
        const r = await api('POST', '/nube/entrar', { correo: form.correo.value.trim(), clave: form.clave.value });
        if (window.mfCambioDeCuenta) window.mfCambioDeCuenta();
        form.clave.value = '';
        if (r.resultado === 'reanudado') {
          toast('Listo: la PC sigue sincronizada');
        } else if (r.resultado === 'nube_con_datos') {
          const ok = await confirmar('La nube ya tiene datos', '¿Reemplazar los datos de esta PC por los de la nube? Antes se guarda una copia de los de esta PC en la carpeta de datos.', 'Usar los de la nube');
          if (ok) { await api('POST', '/nube/usar', {}); toast('Listo: esta PC ya usa los datos de la nube'); }
        } else {
          toast('Listo: tus datos se subieron a la nube');
        }
        await refrescar();
      } else if (tipo === 'nube-crear') {
        const correo = form.correo.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { toast('Escribí un correo válido', true); return; }
        if (form.clave.value.length < 8) { toast('La contraseña tiene que tener al menos 8 letras o números', true); return; }
        if (form.clave.value !== form.clave2.value) { toast('Las dos contraseñas no coinciden', true); return; }
        await api('POST', '/nube/crear', { correo, clave: form.clave.value });
        E.nubeCorreo = correo;
        E.nubeModo = 'enviado';
        render();
        return;
      } else if (tipo === 'whatsapp') {
        await api('PUT', '/whatsapp', { url: form.url.value.trim(), activo: form.activo.checked });
        toast('Guardado');
      }
      await refrescar();
    } catch (e) { toast(e.message, true); }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && modal) { ev.preventDefault(); cerrarModal(); return; }
    if (modal && ev.key === 'Tab') {
      const enfocables = Array.from(capaModal.querySelectorAll('button:not([disabled]), input, select, textarea, a[href]')).filter((e) => e.offsetParent !== null);
      if (!enfocables.length) return;
      const primero = enfocables[0], ultimo = enfocables[enfocables.length - 1];
      if (ev.shiftKey && document.activeElement === primero) { ev.preventDefault(); ultimo.focus(); }
      else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primero.focus(); }
      return;
    }
    const enCampo = ev.target.closest && ev.target.closest('input, textarea, select, [contenteditable]');
    if (!modal && !enCampo && !ev.ctrlKey && !ev.metaKey && !ev.altKey && (ev.key === 'n' || ev.key === 'N') && E.base) {
      ev.preventDefault();
      abrirMovimiento(null, 'gasto');
    }
  });

  // ===================================================== latidos y refresco
  function latido() {
    if (!TOKEN || ES_WEB) return;
    fetch('/api/latido', { method: 'POST', headers: { 'X-Token': TOKEN } }).catch(() => {});
  }
  latido();
  setInterval(latido, 20000);
  window.addEventListener('pagehide', () => {
    if (TOKEN && !ES_WEB && navigator.sendBeacon) navigator.sendBeacon('/api/adios?t=' + encodeURIComponent(TOKEN));
  });

  let ultimoDia = hoyIso();
  async function chequearNovedades() {
    if (!TOKEN || modal || !E.base) return;
    const enfocado = document.activeElement && document.activeElement.closest && document.activeElement.closest('input, textarea, select');
    if (enfocado) return;
    try {
      const est = await api('GET', '/estado');
      const marca = est.cotizaciones ? est.cotizaciones.ultima_actualizacion : null;
      const cambioDia = hoyIso() !== ultimoDia;
      const nuevosDelMail = (est.cambios || 0) !== (E.cambios || 0);
      if (nuevosDelMail) {
        E.cambios = est.cambios || 0;
        const r = est.correo && est.correo.ultimo_resultado;
        const momento = r && r.momento;
        if (r && r.cargados && momento !== E.correoAvisado) {
          E.correoAvisado = momento;
          toast(`Llegaron ${r.cargados} movimiento${r.cargados === 1 ? '' : 's'} del mail del banco para revisar`);
        }
        const w = est.whatsapp && est.whatsapp.ultimo_resultado;
        if (w && w.movimientos && w.momento !== E.waAvisado) {
          E.waAvisado = w.momento;
          toast(`Por WhatsApp: ${w.mensaje}`);
        }
        avisarIngresosFijos(est);
      }
      if (est.actualizacion && est.actualizacion.version && E.actAvisada !== est.actualizacion.version) {
        E.actAvisada = est.actualizacion.version;
        toast(`Hay una versión nueva (${est.actualizacion.version}): se instala sola cuando cierres la app`);
      }
      sincronizarAppsAvisos(est);
      if (marca !== E.marcaCot || cambioDia || nuevosDelMail) {
        if (cambioDia && E.mes === sumarMes(hoyIso().slice(0, 7), -1)) E.mes = mesActual();
        if (cambioDia && hoyIso().slice(5) === '01-01' && E.anio === anioActual() - 1) E.anio = anioActual();
        ultimoDia = hoyIso();
        E.base = est;
        E.marcaCot = marca;
        await render();
      }
    } catch (e) { /* se reintenta luego */ }
  }
  setTimeout(chequearNovedades, 2500);
  window.addEventListener('mf-novedades', () => { clearTimeout(E.novedadesPend); E.novedadesPend = setTimeout(chequearNovedades, 300); });
  setTimeout(chequearNovedades, 15000);
  setTimeout(chequearNovedades, 35000);
  setInterval(chequearNovedades, 60000);

  window.addEventListener('hashchange', () => {
    cerrarModal(true);
    ocultarAyuda();
    if (rutaActual() !== 'resumen') { E.editandoResumen = false; E.borradorResumen = null; }
    render();
  });

  render();
})();
