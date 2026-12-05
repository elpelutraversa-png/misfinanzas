/* Mis finanzas — cuadrícula de recuadros que se pueden mover y estirar.

   Cada recuadro ocupa un rectángulo de una cuadrícula de 60 columnas por 60 filas (una pantalla de alto).
   Al arrastrar o estirar uno, los demás se corren o se achican para no pisarse, y ninguno queda más
   chico que su tamaño mínimo ni más grande que la pantalla. Las cuentas son puras (sirven sin
   navegador); `Tablero` es la parte que maneja el mouse, el teclado y la pantalla. */
(function (raiz) {
  'use strict';

  const COLS = 60;
  const FILAS = 60;
  const UMBRAL = 5; // píxeles que hay que mover el mouse para que empiece el arrastre

  // ------------------------------------------------------------------ cuentas
  const copia = (l) => l.map((c) => ({ ...c }));
  const choca = (a, b) => a.id !== b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const enX = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
  const enY = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h;
  const fondo = (l) => l.reduce((m, c) => Math.max(m, c.y + c.h), 0);
  const porPosicion = (a, b) => a.y - b.y || a.x - b.x;
  const entre = (v, a, b) => Math.max(a, Math.min(b, v));
  const iguales = (a, b) => a.length === b.length && a.every((c) => {
    const o = b.find((x) => x.id === c.id);
    return o && o.x === c.x && o.y === c.y && o.w === c.w && o.h === c.h;
  });

  function limites(lim, id) {
    const m = (lim && lim(id)) || {};
    const minW = entre(Math.round(m.minW) || 1, 1, COLS);
    const minH = Math.max(1, Math.round(m.minH) || 1);
    return { minW, minH, maxH: Math.max(minH, Math.round(m.maxH) || FILAS) };
  }

  // Deja el recuadro dentro de la cuadrícula y entre su tamaño mínimo y el máximo.
  function encajar(c, lim) {
    const m = limites(lim, c.id);
    const w = entre(Math.round(c.w) || m.minW, m.minW, COLS);
    const h = entre(Math.round(c.h) || m.minH, m.minH, m.maxH);
    return { ...c, w, h, x: entre(Math.round(c.x) || 0, 0, COLS - w), y: Math.max(0, Math.round(c.y) || 0) };
  }

  // Ubica los recuadros sin que se pisen. Los de `primero` tienen prioridad (en ese orden); el resto
  // va de arriba a abajo y, si pisa a alguno ya ubicado, baja lo justo para quedar libre.
  function resolver(l, primero = []) {
    const delante = primero.map((id) => l.find((c) => c.id === id)).filter(Boolean);
    const resto = l.filter((c) => !delante.includes(c)).sort(porPosicion);
    const ubicados = [];
    for (const c of delante.concat(resto)) {
      for (let vuelta = 0; vuelta < 1000; vuelta++) {
        const choques = ubicados.filter((u) => choca(u, c));
        if (!choques.length) break;
        c.y = Math.max(...choques.map((u) => u.y + u.h));
      }
      ubicados.push(c);
    }
    return l;
  }

  // Antes subía cada recuadro hasta tocar al de arriba. Desde la 2.9.1 los recuadros quedan donde
  // los suelta la persona (se pueden dejar espacios); solo se corren los que quedarían pisados.
  function compactar(l) { return l; }
  function compactarViejo(l) {
    const ubicados = [];
    for (const c of l.slice().sort(porPosicion)) {
      if (ubicados.some((u) => choca(u, c))) {
        for (let vuelta = 0; vuelta < 1000; vuelta++) {
          const choques = ubicados.filter((u) => choca(u, c));
          if (!choques.length) break;
          c.y = Math.max(...choques.map((u) => u.y + u.h));
        }
      } else {
        let tope = 0;
        for (const u of ubicados) if (enX(u, c) && u.y + u.h <= c.y) tope = Math.max(tope, u.y + u.h);
        c.y = tope;
      }
      ubicados.push(c);
    }
    return l;
  }

  // Lo que se ve en la pantalla: cada recuadro dentro de sus límites, sin pisarse y sin huecos arriba.
  function normalizar(l, lim) {
    const salida = l.map((c) => encajar(c, lim));
    resolver(salida);
    compactar(salida);
    return salida;
  }

  // Reparte `total` columnas entre los recuadros de una fila (en proporción a `pesos`) desde la columna `desde`.
  function repartir(fila, desde, total, pesos) {
    const p = pesos || fila.map((c) => c.w);
    const suma = p.reduce((s, v) => s + v, 0) || 1;
    const anchos = p.map((v) => Math.floor((v * total) / suma));
    let resto = total - anchos.reduce((s, v) => s + v, 0);
    for (let i = 0; resto > 0; i = (i + 1) % anchos.length, resto--) anchos[i] += 1;
    let x = desde;
    fila.forEach((c, i) => { c.x = x; c.w = anchos[i]; x += anchos[i]; });
  }

  // La fila de `ref`: los recuadros pegados a él, con la misma fila de arriba y el mismo alto.
  function bandaDe(l, ref) {
    const misma = l.filter((c) => c.y === ref.y && c.h === ref.h).sort((a, b) => a.x - b.x);
    const i = misma.findIndex((c) => c.id === ref.id);
    if (i < 0) return [];
    let a = i;
    let b = i;
    while (a > 0 && misma[a - 1].x + misma[a - 1].w === misma[a].x) a--;
    while (b < misma.length - 1 && misma[b].x + misma[b].w === misma[b + 1].x) b++;
    return misma.slice(a, b + 1);
  }

  // Cuando un recuadro deja su lugar (`d0`), los que estaban pegados en su misma fila se reparten ese lugar.
  function cerrarHueco(l, d0) {
    const misma = l.filter((c) => c.y === d0.y && c.h === d0.h);
    const izq = [];
    const der = [];
    for (let x = d0.x, c; (c = misma.find((m) => m.x + m.w === x)); x = c.x) izq.unshift(c);
    for (let x = d0.x + d0.w, c; (c = misma.find((m) => m.x === x)); x = c.x + c.w) der.push(c);
    const fila = izq.concat(der);
    if (!fila.length) return l;
    repartir(fila, izq.length ? izq[0].x : d0.x, fila.reduce((s, c) => s + c.w, 0) + d0.w);
    return l;
  }

  // Mete `d` en una fila, en el lugar `pos`: conserva su ancho (si entra) y los de la fila se achican en
  // proporción para que la fila mantenga su ancho. Es lo contrario de cerrarHueco. No lo hace si alguno
  // quedaría más chico que su mínimo.
  function meterEnFila(banda, d, pos, lim) {
    if (!banda.length) return false;
    const desde = banda[0].x;
    const ultimo = banda[banda.length - 1];
    const total = ultimo.x + ultimo.w - desde;
    const minD = limites(lim, d.id).minW;
    const wd = Math.min(Math.max(d.w, minD), total - banda.reduce((s, c) => s + limites(lim, c.id).minW, 0));
    if (wd < minD) return false;
    const ensayo = copia(banda);
    repartir(ensayo, desde, total - wd);
    if (ensayo.some((c) => c.w < limites(lim, c.id).minW)) return false;
    repartir(banda, desde, total - wd);
    d.w = wd;
    const fila = banda.slice();
    fila.splice(pos, 0, d);
    let x = desde;
    for (const c of fila) { c.x = x; x += c.w; c.y = banda[0].y; c.h = banda[0].h; }
    return true;
  }

  // Ocultar: sale de la cuadrícula y los de su fila se reparten el lugar.
  function quitar(l, id) {
    const d0 = l.find((c) => c.id === id);
    const resto = copia(l.filter((c) => c.id !== id));
    if (d0) cerrarHueco(resto, d0);
    resolver(resto);
    return compactar(resto);
  }

  // Volver a mostrar: si su fila sigue estando, entra en ella; si no, va al primer lugar libre.
  function insertar(l, c, lim) {
    const salida = copia(l.filter((o) => o.id !== c.id));
    const nuevo = encajar({ id: c.id, x: c.x, y: c.y, w: c.w, h: c.h }, lim);
    const misma = salida.filter((o) => o.y === c.y && o.h === c.h);
    if (misma.length) {
      const ref = misma.slice().sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0];
      const banda = bandaDe(salida, ref);
      let pos = banda.findIndex((o) => o.x >= c.x);
      if (pos < 0) pos = banda.length;
      if (meterEnFila(banda, nuevo, pos, lim)) {
        salida.push(nuevo);
        resolver(salida, banda.map((o) => o.id).concat(nuevo.id));
        return compactar(salida);
      }
    }
    Object.assign(nuevo, primerLugar(salida, nuevo.w, nuevo.h));
    salida.push(nuevo);
    resolver(salida, [nuevo.id]);
    return compactar(salida);
  }

  // Arrastrar. `orig` es cómo estaba todo al empezar; (x, y) es dónde quedaría la esquina del recuadro
  // y (px, py) dónde está el puntero, todo en unidades de la cuadrícula.
  //  - Con el puntero sobre su propio lugar no cambia nada.
  //  - Sobre otro de su misma fila (misma fila de arriba y mismo alto): se reordena la fila.
  //  - Sobre otro de otra fila con su mismo alto: entra en esa fila y los de ahí se achican.
  //  - Sobre otro de tamaño parecido: se intercambian.
  //  - Si no, va adonde está el puntero y los que pisa bajan.
  // Cuando deja su fila, los que quedan en ella se reparten su lugar.
  function mover(orig, id, x, y, px, py, lim) {
    const d0 = orig.find((c) => c.id === id);
    if (!d0) return copia(orig);
    const dentro = (c) => px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h;
    if (Math.round(x) === d0.x && Math.round(y) === d0.y) return copia(orig);
    const l = copia(orig);
    const d = l.find((c) => c.id === id);
    const bajo = orig.find((c) => c.id !== id && dentro(c));
    if (bajo && bajo.y === d0.y && bajo.h === d0.h) {
      const desde = Math.min(d0.x, bajo.x);
      const hasta = Math.max(d0.x + d0.w, bajo.x + bajo.w);
      const fila = l.filter((c) => c.y === d0.y && c.h === d0.h && c.x >= desde && c.x + c.w <= hasta && c.id !== id)
        .sort((a, b) => a.x - b.x);
      let pos = fila.findIndex((c) => c.id === bajo.id);
      if (px >= bajo.x + bajo.w / 2) pos += 1;
      fila.splice(pos, 0, d);
      let cx = desde;
      for (const c of fila) { c.x = cx; cx += c.w; }
      resolver(l, fila.map((c) => c.id));
      return compactar(l);
    }
    if (bajo && bajo.h === d0.h) {
      const otros = copia(orig.filter((c) => c.id !== id));
      cerrarHueco(otros, d0);
      const banda = bandaDe(otros, otros.find((c) => c.id === bajo.id));
      const pos = banda.findIndex((c) => c.id === bajo.id) + (px >= bajo.x + bajo.w / 2 ? 1 : 0);
      const nuevo = { ...d0 };
      if (meterEnFila(banda, nuevo, pos, lim)) {
        otros.push(nuevo);
        resolver(otros, banda.map((c) => c.id).concat(id));
        return compactar(otros);
      }
    }
    const parecidos = (a, b) => Math.min(a.w, b.w) / Math.max(a.w, b.w) >= 0.6 && Math.min(a.h, b.h) / Math.max(a.h, b.h) >= 0.6;
    if (bajo && parecidos(bajo, d0)) {
      const n = l.find((c) => c.id === bajo.id);
      d.x = Math.min(bajo.x, COLS - d.w);
      d.y = bajo.y;
      n.x = Math.min(d0.x, COLS - n.w);
      n.y = d0.y;
      // el que queda arriba manda: así el otro queda justo debajo y no vuelve a subir
      resolver(l, d0.y < bajo.y ? [n.id, id] : [id, n.id]);
      return compactar(l);
    }
    // lugar libre: queda donde se soltó; los que pisa se corren para abajo, el resto no se mueve
    const otros = copia(orig.filter((c) => c.id !== id));
    d.x = entre(Math.round(x), 0, COLS - d.w);
    d.y = Math.max(0, Math.round(y));
    otros.push(d);
    resolver(otros, [id]);
    return compactar(otros);
  }

  // Estirar. `rect` es el tamaño nuevo (y la columna, si se estira desde la izquierda); la fila de arriba
  // no cambia. Los vecinos del lado que crece se achican para hacer lugar mientras no lleguen a su
  // mínimo; si no alcanza, bajan. C y R (píxeles por columna y por fila) eligen de qué lado achicar.
  function estirar(orig, id, rect, lim, C = 1, R = 1) {
    const d0 = orig.find((c) => c.id === id);
    if (!d0) return copia(orig);
    const l = copia(orig);
    const d = l.find((c) => c.id === id);
    const m = limites(lim, id);
    const derecha0 = d0.x + d0.w;
    const abajoFijo = d0.y + d0.h;
    const desdeArriba = rect.y !== undefined && Math.round(rect.y) !== d0.y;
    const desdeIzquierda = rect.x !== undefined && Math.round(rect.x) !== d0.x;
    // desde la izquierda el borde derecho queda fijo; si no, el izquierdo
    const w = Math.max(m.minW, Math.min(Math.round(rect.w), desdeIzquierda ? derecha0 : COLS - d0.x));
    const h = entre(Math.round(rect.h), m.minH, desdeArriba ? Math.min(m.maxH, abajoFijo) : m.maxH);
    const x = entre(desdeIzquierda ? derecha0 - w : d0.x, 0, COLS - Math.min(w, COLS));
    Object.assign(d, { x, w: Math.min(w, COLS), h, y: desdeArriba ? Math.max(0, abajoFijo - h) : d0.y });
    if (desdeArriba && d.y < d0.y) {
      // hacia arriba: el de arriba se achica si puede; si no, el recuadro llega hasta él
      const achicados = [];
      for (const n of l) {
        if (n === d || !choca(n, d) || n.y >= d0.y) continue;
        const mn = limites(lim, n.id);
        if (d.y - n.y < mn.minH) { d.y = Math.min(d0.y, n.y + mn.minH); d.h = abajoFijo - d.y; }
        achicados.push(n);
      }
      for (const n of achicados) if (n.y < d.y && n.y + n.h > d.y) n.h = d.y - n.y;
    }
    const abajo0 = d0.y + d0.h;
    for (const n of l) {
      if (n === d || !choca(n, d)) continue;
      const mn = limites(lim, n.id);
      const opciones = [];
      if (d.x + d.w > derecha0 && n.x >= derecha0) opciones.push(['der', (d.x + d.w - n.x) * C]);
      if (d.x < d0.x && n.x + n.w <= d0.x) opciones.push(['izq', (n.x + n.w - d.x) * C]);
      if (d.y + d.h > abajo0 && n.y >= abajo0) opciones.push(['abajo', (d.y + d.h - n.y) * R]);
      opciones.sort((a, b) => a[1] - b[1]);
      for (const [lado] of opciones) {
        if (lado === 'der' && n.x + n.w - (d.x + d.w) >= mn.minW) { n.w = n.x + n.w - (d.x + d.w); n.x = d.x + d.w; break; }
        if (lado === 'izq' && d.x - n.x >= mn.minW) { n.w = d.x - n.x; break; }
        if (lado === 'abajo' && n.y + n.h - (d.y + d.h) >= mn.minH) { n.h = n.y + n.h - (d.y + d.h); n.y = d.y + d.h; break; }
      }
    }
    resolver(l, [id]);
    return compactar(l);
  }

  // El recuadro más cercano en una dirección ('der', 'izq', 'abajo', 'arriba') que esté enfrentado.
  function vecino(l, id, dir) {
    const d = l.find((c) => c.id === id);
    if (!d) return null;
    let mejor = null;
    let distancia = Infinity;
    for (const c of l) {
      if (c.id === id) continue;
      let ok = false;
      let dist = 0;
      if (dir === 'der') { ok = c.x >= d.x + d.w && enY(c, d); dist = c.x - (d.x + d.w); }
      if (dir === 'izq') { ok = c.x + c.w <= d.x && enY(c, d); dist = d.x - (c.x + c.w); }
      if (dir === 'abajo') { ok = c.y >= d.y + d.h && enX(c, d); dist = c.y - (d.y + d.h); }
      if (dir === 'arriba') { ok = c.y + c.h <= d.y && enX(c, d); dist = d.y - (c.y + c.h); }
      if (!ok) continue;
      const lateral = dir === 'der' || dir === 'izq' ? Math.abs(c.y - d.y) : Math.abs(c.x - d.x);
      const total = dist * 1000 + lateral;
      if (total < distancia) { distancia = total; mejor = c; }
    }
    return mejor;
  }

  // Con las flechas: pasa al otro lado del vecino (en la misma fila se reordena); sin vecino, se corre.
  function moverConTeclado(l, id, dir, lim, paso = 3) {
    const d = l.find((c) => c.id === id);
    if (!d) return copia(l);
    const n = vecino(l, id, dir);
    if (dir === 'der' || dir === 'izq') {
      if (n) {
        const px = dir === 'der' ? n.x + n.w * 0.75 : n.x + n.w * 0.25;
        const tx = dir === 'der' ? n.x + n.w - d.w : n.x;
        return mover(l, id, tx, n.y, px, n.y + Math.min(n.h, d.h) / 2, lim);
      }
      const nuevo = copia(l);
      const c = nuevo.find((x) => x.id === id);
      c.x = entre(c.x + (dir === 'der' ? paso : -paso), 0, COLS - c.w);
      resolver(nuevo, [id]);
      return compactar(nuevo);
    }
    if (!n) return copia(l);
    const nuevo = copia(l);
    const c = nuevo.find((x) => x.id === id);
    c.y = dir === 'abajo' ? n.y + n.h : n.y;
    resolver(nuevo, [id]);
    return compactar(nuevo);
  }

  // Mayúscula + flechas: más ancho/angosto o más alto/bajo.
  function estirarConTeclado(l, id, dir, lim, C, R, paso = 3) {
    const d = l.find((c) => c.id === id);
    if (!d) return copia(l);
    const w = d.w + (dir === 'der' ? paso : dir === 'izq' ? -paso : 0);
    const h = d.h + (dir === 'abajo' ? paso : dir === 'arriba' ? -paso : 0);
    return estirar(l, id, { w: Math.min(w, COLS - d.x), h }, lim, C, R);
  }

  // Primer lugar libre (de arriba a abajo, de izquierda a derecha) donde entra un recuadro de w × h.
  function primerLugar(l, w, h) {
    const tope = fondo(l);
    for (let y = 0; y <= tope; y++) {
      for (let x = 0; x + w <= COLS; x++) {
        const c = { id: '\u0000', x, y, w, h };
        if (!l.some((o) => choca(o, c))) return { x, y };
      }
    }
    return { x: 0, y: tope };
  }

  // Arma una disposición por filas. Cada grupo tiene sus recuadros ([id, ancho preferido]) y un peso
  // para repartir el alto (0 = el alto justo que necesita). Si no entran a lo ancho, pasan a otra fila
  // (con `parejo`, las filas quedan con la misma cantidad). Cada fila se estira a todo el ancho.
  function armarFilas(grupos, lim) {
    const filas = [];
    for (const g of grupos) {
      const items = g.items.map(([id, pref]) => ({ id, pref, min: limites(lim, id).minW }));
      if (!items.length) continue;
      const necesita = (it) => Math.min(COLS, Math.max(it.pref, it.min));
      let grupo = [];
      let actual = [];
      let usado = 0;
      for (const it of items) {
        if (actual.length && usado + necesita(it) > COLS) { grupo.push(actual); actual = []; usado = 0; }
        actual.push(it);
        usado += necesita(it);
      }
      grupo.push(actual);
      // si hacen falta dos filas, se corta donde queden más parejas (la gráfica sola y los otros dos juntos)
      if (!g.parejo && grupo.length === 2) {
        let mejor = null;
        for (let k = 1; k < items.length; k++) {
          const a = items.slice(0, k);
          const b = items.slice(k);
          const ancho = (f) => f.reduce((s, it) => s + necesita(it), 0);
          if (ancho(a) > COLS || ancho(b) > COLS) continue;
          const pref = (f) => f.reduce((s, it) => s + it.pref, 0);
          const diferencia = Math.abs(pref(a) - pref(b));
          if (!mejor || diferencia < mejor.diferencia) mejor = { diferencia, filas: [a, b] };
        }
        if (mejor) grupo = mejor.filas;
      }
      if (g.parejo && grupo.length > 1) {
        const porFila = Math.ceil(items.length / grupo.length);
        grupo = [];
        for (let i = 0; i < items.length; i += porFila) grupo.push(items.slice(i, i + porFila));
      }
      for (const fila of grupo) filas.push({ items: fila, peso: g.peso || 0 });
    }
    // anchos
    for (const f of filas) {
      const base = f.items.map((it) => Math.min(COLS, Math.max(it.pref, it.min)));
      let sobra = COLS - base.reduce((s, v) => s + v, 0);
      const totalPref = f.items.reduce((s, it) => s + it.pref, 0) || 1;
      const anchos = base.map((v, i) => v + Math.max(0, Math.floor((sobra * f.items[i].pref) / totalPref)));
      sobra = COLS - anchos.reduce((s, v) => s + v, 0);
      for (let i = anchos.length - 1; sobra > 0 && i >= 0; i--, sobra--) anchos[i] += 1;
      let x = 0;
      f.items.forEach((it, i) => { it.x = Math.min(x, COLS - anchos[i]); it.w = Math.min(anchos[i], COLS); x += anchos[i]; });
      f.minH = Math.max(...f.items.map((it) => limites(lim, it.id).minH));
    }
    // altos
    const justas = filas.filter((f) => !f.peso);
    justas.forEach((f) => { f.h = f.minH; });
    const conPeso = filas.filter((f) => f.peso);
    const libre = Math.max(0, FILAS - justas.reduce((s, f) => s + f.h, 0));
    const pesos = conPeso.reduce((s, f) => s + f.peso, 0) || 1;
    let repartido = 0;
    conPeso.forEach((f, i) => {
      const h = i === conPeso.length - 1 ? libre - repartido : Math.round((libre * f.peso) / pesos);
      f.h = Math.max(f.minH, h);
      repartido += f.h;
    });
    const salida = [];
    let y = 0;
    for (const f of filas) {
      for (const it of f.items) salida.push({ id: it.id, x: it.x, y, w: it.w, h: f.h });
      y += f.h;
    }
    return salida;
  }

  // ------------------------------------------------------------ en la pantalla
  const BORDES = ['n', 'e', 'w', 's', 'ne', 'nw', 'se', 'sw'];
  const DIRECCIONES = { ArrowRight: 'der', ArrowLeft: 'izq', ArrowDown: 'abajo', ArrowUp: 'arriba' };

  class Tablero {
    // contenedor: lo que se desplaza (o el bloque que llena el resto de la pantalla); lienzo: donde van los recuadros.
    // op: { editable, disposicion(lim) → [{id,x,y,w,h}], minimos(id) → {w, h} en píxeles,
    //       alCambiar(layout, id), alAjustar(ids), nombre(id), anunciar(texto) }
    constructor(contenedor, lienzo, op) {
      this.contenedor = contenedor;
      this.lienzo = lienzo;
      this.op = op || {};
      this.editable = Boolean(this.op.editable);
      this.layout = [];
      this.m = null;
      this.gesto = null;
      this.cuadro = 0;
      this.lim = (id) => this.limitesDe(id);
      this.alMedir = () => { cancelAnimationFrame(this.cuadro); this.cuadro = requestAnimationFrame(() => this.remedir()); };
      this.ro = new ResizeObserver(this.alMedir);
      this.ro.observe(contenedor);
      this.ro.observe(lienzo);
      window.addEventListener('resize', this.alMedir);
      if (this.editable) this.prepararEdicion();
    }

    destruir() {
      this.ro.disconnect();
      window.removeEventListener('resize', this.alMedir);
      cancelAnimationFrame(this.cuadro);
      if (this.gesto) this.terminar(false);
      if (this.editable) {
        this.lienzo.removeEventListener('pointerdown', this.alBajar);
        this.lienzo.removeEventListener('keydown', this.alTecla);
        document.removeEventListener('keydown', this.alEscape, true);
      }
    }

    medidas() {
      const estilo = getComputedStyle(this.lienzo);
      const G = parseFloat(estilo.columnGap) || 0;
      const W = this.lienzo.clientWidth || 1;
      const ec = getComputedStyle(this.contenedor);
      let H;
      if (/(auto|scroll|hidden)/.test(ec.overflowY)) {
        H = this.contenedor.clientHeight - (parseFloat(ec.paddingTop) || 0) - (parseFloat(ec.paddingBottom) || 0);
      } else {
        const r = this.contenedor.getBoundingClientRect();
        const padre = this.contenedor.parentElement;
        const pie = padre ? parseFloat(getComputedStyle(padre).paddingBottom) || 0 : 0;
        H = window.innerHeight - (r.top + window.scrollY) - pie;
      }
      H = Math.max(H, 320);
      return { G, W, H, C: (W + G) / COLS, R: (H + G) / FILAS };
    }

    limitesDe(id) {
      const { C, R, G } = this.m;
      const px = (this.op.minimos && this.op.minimos(id)) || { w: 0, h: 0 };
      const minW = Math.min(COLS, Math.max(1, Math.ceil((px.w + G) / C - 1e-6)));
      const minH = Math.max(1, Math.ceil((px.h + G) / R - 1e-6));
      return { minW, minH, maxH: Math.max(FILAS, minH) };
    }

    elemento(id) { return this.lienzo.querySelector(`[data-recuadro="${CSS.escape(id)}"]`); }

    // Pone la disposición que da la app (la guardada o la original) en la pantalla.
    poner() {
      this.m = this.medidas();
      this.layout = normalizar(this.op.disposicion(this.lim) || [], this.lim);
      this.pintar(this.layout, { animar: false });
      if (this.op.alAjustar) this.op.alAjustar(this.layout.map((c) => c.id));
    }

    remedir() {
      if (!this.lienzo.isConnected) return;
      const m = this.medidas();
      const v = this.m;
      if (v && Math.abs(m.C - v.C) < 0.05 && Math.abs(m.R - v.R) < 0.05 && m.G === v.G) return;
      if (this.gesto) { this.remedirAlTerminar = true; return; }
      this.poner();
    }

    rect(c) {
      const { C, R, G } = this.m;
      return { x: c.x * C, y: c.y * R, w: Math.max(0, c.w * C - G), h: Math.max(0, c.h * R - G) };
    }

    pintar(layout, { animar = true, salvo = null } = {}) {
      if (!this.m) return;
      if (!animar) this.lienzo.classList.add('sin-animar');
      for (const c of layout) {
        const el = this.elemento(c.id);
        if (!el || el === salvo) continue;
        const r = this.rect(c);
        el.style.width = `${r.w}px`;
        el.style.height = `${r.h}px`;
        el.style.transform = `translate(${r.x}px, ${r.y}px)`;
      }
      const { R, G } = this.m;
      const alto = Math.max(0, fondo(layout) * R - G);
      this.lienzo.style.height = `${this.editable ? Math.max(alto, FILAS * R - G) : alto}px`;
      if (this.editable) this.lienzo.style.setProperty('--fin-pantalla', `${FILAS * R - G / 2}px`);
      this.lienzo.classList.toggle('pasa-pantalla', this.editable && fondo(layout) > FILAS);
      this.lienzo.style.setProperty('--col', `${this.m.C}px`);
      this.lienzo.style.setProperty('--fila', `${R}px`);
      if (!animar) {
        void this.lienzo.offsetWidth;
        this.lienzo.classList.remove('sin-animar');
      }
    }

    // ------------------------------------------------------------ edición
    prepararEdicion() {
      this.marcador = document.createElement('div');
      this.marcador.className = 'recuadro-marcador';
      this.marcador.hidden = true;
      this.medida = document.createElement('div');
      this.medida.className = 'recuadro-medida';
      this.medida.hidden = true;
      this.lienzo.append(this.marcador, this.medida);
      this.alBajar = (ev) => this.bajar(ev);
      this.alMover = (ev) => this.moverPuntero(ev);
      this.alSoltar = (ev) => this.soltar(ev);
      this.alPerder = () => { if (this.gesto) this.terminar(this.gesto.activo); };
      this.alTecla = (ev) => this.tecla(ev);
      this.alEscape = (ev) => { if (ev.key === 'Escape' && this.gesto) { ev.preventDefault(); ev.stopPropagation(); this.terminar(false); } };
      this.lienzo.addEventListener('pointerdown', this.alBajar);
      this.lienzo.addEventListener('keydown', this.alTecla);
      document.addEventListener('keydown', this.alEscape, true);
    }

    puntero(ev) {
      const lr = this.lienzo.getBoundingClientRect();
      return { x: ev.clientX - lr.left, y: ev.clientY - lr.top };
    }

    bajar(ev) {
      if (ev.button !== 0 || this.gesto) return;
      const el = ev.target.closest('[data-recuadro]');
      if (!el || !this.lienzo.contains(el)) return;
      const tirador = ev.target.closest('[data-tirador]');
      if (!tirador && ev.target.closest('button, a, input, select, textarea, label')) return;
      const id = el.dataset.recuadro;
      const c = this.layout.find((x) => x.id === id);
      if (!c) return;
      ev.preventDefault();
      const p = this.puntero(ev);
      const r = this.rect(c);
      this.gesto = {
        tipo: tirador ? 'estirar' : 'mover', borde: tirador ? tirador.dataset.tirador : '', id, el,
        inicio: { x: ev.clientX, y: ev.clientY }, cliente: { x: ev.clientX, y: ev.clientY },
        orig: copia(this.layout), c0: { ...c }, r0: r, agarre: { x: p.x - r.x, y: p.y - r.y },
        activo: false, resultado: null, firma: '', idPuntero: ev.pointerId,
      };
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura igual anda */ }
      el.addEventListener('pointermove', this.alMover);
      el.addEventListener('pointerup', this.alSoltar);
      el.addEventListener('pointercancel', this.alPerder);
      el.addEventListener('lostpointercapture', this.alPerder);
      el.focus({ preventScroll: true });
      if (tirador) this.empezar();
    }

    empezar() {
      const g = this.gesto;
      g.activo = true;
      g.el.classList.add(g.tipo === 'mover' ? 'levantado' : 'estirando');
      this.lienzo.classList.add('con-gesto');
      document.documentElement.dataset.gestoRecuadro = g.tipo === 'mover' ? 'mover' : g.borde;
      this.ubicarMarcador(g.c0);
      this.marcador.hidden = false;
      if (g.tipo === 'estirar') { this.medida.hidden = false; this.escribirMedida(g.c0); }
      this.autoDesplazar();
    }

    moverPuntero(ev) {
      const g = this.gesto;
      if (!g || ev.pointerId !== g.idPuntero) return;
      g.cliente = { x: ev.clientX, y: ev.clientY };
      if (!g.activo) {
        if (Math.hypot(ev.clientX - g.inicio.x, ev.clientY - g.inicio.y) < UMBRAL) return;
        this.empezar();
      }
      this.actualizar();
    }

    actualizar() {
      const g = this.gesto;
      if (!g || !g.activo) return;
      const { C, R, G } = this.m;
      const lr = this.lienzo.getBoundingClientRect();
      const px = g.cliente.x - lr.left;
      const py = g.cliente.y - lr.top;
      let nuevo;
      if (g.tipo === 'mover') {
        const anchoTotal = COLS * C - G;
        const vx = entre(px - g.agarre.x, 0, Math.max(0, anchoTotal - g.r0.w));
        const vy = Math.max(0, py - g.agarre.y);
        g.el.style.transform = `translate(${vx}px, ${vy}px)`;
        const ux = Math.round(vx / C);
        const uy = Math.round(vy / R);
        const pu = entre(px / C, 0, COLS - 0.001);
        const pv = Math.max(0, py / R);
        const bajo = g.orig.find((c) => pu >= c.x && pu < c.x + c.w && pv >= c.y && pv < c.y + c.h);
        const mitad = bajo ? (pu >= bajo.x + bajo.w / 2 ? 'd' : 'i') : '';
        const firma = `${ux},${uy},${bajo ? bajo.id : ''},${mitad}`;
        if (firma === g.firma) return;
        g.firma = firma;
        nuevo = mover(g.orig, g.id, ux, uy, pu, pv, this.lim);
      } else {
        const b = g.borde;
        const lim = this.lim(g.id);
        const r0 = g.r0;
        const minW = lim.minW * C - G;
        const minHpx = lim.minH * R - G;
        const maxHpx = lim.maxH * R - G;
        let izq = r0.x;
        let ancho = r0.w;
        let alto = r0.h;
        if (b.includes('e')) ancho = entre(px - r0.x, minW, COLS * C - G - r0.x);
        if (b.includes('w')) {
          const derecha = r0.x + r0.w;
          izq = entre(px, 0, derecha - minW);
          ancho = derecha - izq;
        }
        let arriba = r0.y;
        if (b.includes('s')) alto = entre(py - r0.y, minHpx, maxHpx);
        if (b.includes('n')) {
          const abajo = r0.y + r0.h;
          arriba = entre(py, Math.max(0, abajo - maxHpx), abajo - minHpx);
          alto = abajo - arriba;
        }
        g.el.style.width = `${ancho}px`;
        g.el.style.height = `${alto}px`;
        g.el.style.transform = `translate(${izq}px, ${arriba}px)`;
        const w = Math.round((ancho + G) / C);
        const h = Math.round((alto + G) / R);
        const x = b.includes('w') ? g.c0.x + g.c0.w - w : g.c0.x;
        const y = b.includes('n') ? g.c0.y + g.c0.h - h : g.c0.y;
        const firma = `${x},${y},${w},${h}`;
        if (firma === g.firma) return;
        g.firma = firma;
        nuevo = estirar(g.orig, g.id, { x, y, w, h }, this.lim, C, R);
      }
      g.resultado = nuevo;
      this.pintar(nuevo, { salvo: g.el });
      const d = nuevo.find((c) => c.id === g.id);
      this.ubicarMarcador(d);
      if (g.tipo === 'estirar') this.escribirMedida(d);
    }

    ubicarMarcador(c) {
      const r = this.rect(c);
      Object.assign(this.marcador.style, { width: `${r.w}px`, height: `${r.h}px`, transform: `translate(${r.x}px, ${r.y}px)` });
    }

    escribirMedida(c) {
      const lim = this.lim(c.id);
      const ancho = Math.round((c.w / COLS) * 100);
      const alto = Math.round((c.h / FILAS) * 100);
      let extra = '';
      if (c.w <= lim.minW && c.h <= lim.minH) extra = ' · tamaño mínimo';
      else if (c.w >= COLS && c.h >= lim.maxH) extra = ' · toda la pantalla';
      this.medida.textContent = `Ancho ${ancho}% · Alto ${alto}%${extra}`;
      const r = this.rect(c);
      this.medida.style.transform = `translate(${r.x + r.w}px, ${r.y + r.h}px)`;
    }

    autoDesplazar() {
      const paso = () => {
        const g = this.gesto;
        if (!g || !g.activo) return;
        const desplaza = this.contenedor.scrollHeight > this.contenedor.clientHeight + 1
          && /(auto|scroll)/.test(getComputedStyle(this.contenedor).overflowY);
        const caja = desplaza ? this.contenedor.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
        const y = g.cliente.y;
        const borde = 56;
        let v = 0;
        if (y < caja.top + borde) v = -Math.ceil(((caja.top + borde - y) / borde) * 18);
        else if (y > caja.bottom - borde) v = Math.ceil(((y - (caja.bottom - borde)) / borde) * 18);
        if (v) {
          if (desplaza) this.contenedor.scrollTop += v; else window.scrollBy(0, v);
          this.actualizar();
        }
        g.desplazando = requestAnimationFrame(paso);
      };
      this.gesto.desplazando = requestAnimationFrame(paso);
    }

    soltar(ev) {
      const g = this.gesto;
      if (!g || ev.pointerId !== g.idPuntero) return;
      g.cliente = { x: ev.clientX, y: ev.clientY };
      this.terminar(g.activo);
    }

    // Termina el gesto: con `aceptar` queda lo nuevo; si no, todo vuelve a como estaba.
    terminar(aceptar) {
      const g = this.gesto;
      if (!g) return;
      this.gesto = null;
      cancelAnimationFrame(g.desplazando);
      const el = g.el;
      el.removeEventListener('pointermove', this.alMover);
      el.removeEventListener('pointerup', this.alSoltar);
      el.removeEventListener('pointercancel', this.alPerder);
      el.removeEventListener('lostpointercapture', this.alPerder);
      try { if (el.hasPointerCapture(g.idPuntero)) el.releasePointerCapture(g.idPuntero); } catch (e) { /* ya estaba suelto */ }
      el.classList.remove('levantado', 'estirando');
      this.lienzo.classList.remove('con-gesto');
      delete document.documentElement.dataset.gestoRecuadro;
      this.marcador.hidden = true;
      this.medida.hidden = true;
      const final = aceptar && g.resultado ? g.resultado : g.orig;
      this.layout = final;
      this.pintar(final);
      if (aceptar && g.resultado && !iguales(final, g.orig)) {
        if (this.op.alCambiar) this.op.alCambiar(copia(final), g.id);
        this.anunciar(g.id, g.tipo === 'mover' ? 'movido' : 'con tamaño nuevo');
      }
      if (this.remedirAlTerminar) { this.remedirAlTerminar = false; this.alMedir(); }
    }

    tecla(ev) {
      const el = ev.target.closest('[data-recuadro]');
      if (!el || ev.target !== el || this.gesto) return;
      const dir = DIRECCIONES[ev.key];
      if (!dir) return;
      ev.preventDefault();
      const id = el.dataset.recuadro;
      const { C, R } = this.m;
      const nuevo = ev.shiftKey
        ? estirarConTeclado(this.layout, id, dir, this.lim, C, R)
        : moverConTeclado(this.layout, id, dir, this.lim);
      if (iguales(nuevo, this.layout)) {
        this.anunciar(id, ev.shiftKey ? 'ya está en su tamaño límite' : 'no se puede mover más para ese lado');
        return;
      }
      this.layout = nuevo;
      this.pintar(nuevo);
      if (this.op.alCambiar) this.op.alCambiar(copia(nuevo), id);
      this.anunciar(id, ev.shiftKey ? 'con tamaño nuevo' : 'movido');
    }

    anunciar(id, que) {
      if (!this.op.anunciar) return;
      const c = this.layout.find((x) => x.id === id);
      if (!c) return;
      const nombre = this.op.nombre ? this.op.nombre(id) : id;
      this.op.anunciar(`${nombre} ${que}. Ancho ${Math.round((c.w / COLS) * 100)}%, alto ${Math.round((c.h / FILAS) * 100)}%.`);
    }
  }

  const MFRejilla = {
    COLS, FILAS, BORDES, choca, fondo, encajar, resolver, compactar, normalizar, mover, estirar,
    vecino, moverConTeclado, estirarConTeclado, primerLugar, armarFilas, iguales, quitar, insertar, bandaDe, Tablero,
  };
  raiz.MFRejilla = MFRejilla;
  if (typeof module !== 'undefined' && module.exports) module.exports = MFRejilla;
})(typeof window !== 'undefined' ? window : globalThis);
