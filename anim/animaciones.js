// Animaciones de Belugas: lo que se mueve encima del campo 3D. Una función por jugada; todas reciben de dónde sale y a dónde
// llega EN YARDAS (0 a 50 a lo largo, 0 a 30 a lo ancho) y devuelven una promesa que se cumple cuando la jugada ya se vio.
//
//   const anim = BelugasAnim.montar(cajaDelCampo, { vista: CAMPO_VISTAS.c, piezas: 'piezas/', colorRival: '#c5353e' });
//   await anim.pase({ de: 12, a: 27, pasador: { nombre, cara }, receptor: { nombre, cara } });
//
// Se dibuja en un lienzo transparente puesto sobre la caja del campo, con la proyección de la cámara que exporta
// blender/campo.py (datos.js), así que todo cae en su yarda aunque el render cambie de grosor o de ángulo.
// Las piezas (balón, botita, bandera, confeti, guante y el giro del campo) son renders de Blender: blender/piezas.py.
// Cada jugada es una función pura del tiempo: no guarda estado entre cuadros, por eso se puede saltar, ver en cámara lenta
// o pedir un cuadro fijo (anim.cuadro) sin que nada brinque.
(function () {
  'use strict';
  const lim = (x, a, b) => Math.max(a, Math.min(b, x)), mez = (a, b, t) => a + (b - a) * t;
  const tramo = (t, a, b) => lim((t - a) / (b - a), 0, 1);
  const suave = (t) => t * t * t * (t * (6 * t - 15) + 10);        // arranca y llega muy despacio, sin tirones (ronda 2: todo más suave)
  const frena = (t) => 1 - Math.pow(1 - t, 3);                    // llega despacio
  const brota = suave;                                            // lo que aparece crece parejo, sin rebote (antes se pasaba y regresaba)
  const loma = (t) => Math.sin(Math.PI * lim(t, 0, 1));           // sube y baja
  const asoma = (t, k = 0.25) => Math.min(1, t / k) * (1 - t);     // aparece rápido pero no de golpe, y se apaga despacio (las ondas)
  const azar = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const mezC = (a, b, t) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((x, i) => Math.round(mez(x, q[i], t))).join(',')})`; };
  const hexa = (a, b, t) => '#' + rgb(a).map((x, i) => Math.round(mez(x, rgb(b)[i], t)).toString(16).padStart(2, '0')).join('');
  const iniciales = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  const LOS = '#3ba0ff', MAL = '#c92a2a', GRIS = '#8d97a3';
  const SUBE = 640;     // lo que tarda un círculo en brotar del pasto, y casi lo mismo en volver a meterse (ronda 2: el doble que antes)
  const RITMO = 0.83;   // el paso de todas las animaciones: 0.83 las hace 20% más largas que en la ronda 1 (Iker: «un poquitito más lentas»). Se cambia en anim.ritmo

  // las piezas de Blender. n: cuadros de la tira · color: 'capa' (renglón de abajo = la parte que se pinta) o 'todo' (la pieza entera)
  const PZ = { balon: { n: 12 }, botita: { n: 1, color: 'capa' }, bandera: { n: 8, color: 'capa' }, confeti: { n: 8, color: 'todo' }, guante: { n: 1, color: 'capa' } };

  function montar(cont, o = {}) {
    const v = o.vista || (window.CAMPO_VISTAS && window.CAMPO_VISTAS.h), P = v.P, L = v.largo, AN = v.ancho, base = o.piezas || 'piezas/', sello = o.sello ? `?v=${o.sello}` : '';
    const C = { nos: o.colorNos || '#1d4f8f', rival: o.colorRival || '#c5353e' }, LAT = AN * 0.46;
    const PALETA = { nos: o.paletaNos || ['#1d4f8f', '#5aaeff', '#2f6fc0', '#0b1b33'] };
    let volteado = !!o.volteado, W = 0, H = 0, mx = 0, mt = 0, mb = 0, dpr = 1, D = 30, B = 18, GA = 1;
    const lienzo = document.createElement('canvas'); lienzo.className = 'ba-capa'; lienzo.setAttribute('aria-hidden', 'true'); cont.appendChild(lienzo);
    const c = lienzo.getContext('2d');
    const piezas = {}; for (const k in PZ) { const im = new Image(); im.onload = () => dibuja(); im.src = `${base}${k}.webp${sello}`; piezas[k] = { ...PZ[k], img: im, cache: {} }; }
    if (document.fonts && document.fonts.load) document.fonts.load('800 16px "Barlow Condensed"').then(() => dibuja(), () => {});

    function medir() {
      W = cont.clientWidth; H = cont.clientHeight; if (!W || !H) return;
      mx = Math.round(W * 0.06); mt = Math.round(H * 0.5); mb = Math.round(H * 0.16); dpr = Math.min(3, window.devicePixelRatio || 1);   // el lienzo sobra hacia arriba: ahí vuela el confeti
      Object.assign(lienzo.style, { left: -mx + 'px', top: -mt + 'px', width: W + 2 * mx + 'px', height: H + mt + mb + 'px' });
      lienzo.width = Math.round((W + 2 * mx) * dpr); lienzo.height = Math.round((H + mt + mb) * dpr);
      D = o.ficha || lim(W * 0.078, 24, 46); B = o.balon || lim(W * 0.05, 16, 30);
    }
    const mira = window.ResizeObserver ? new ResizeObserver(() => { medir(); dibuja(); }) : null; if (mira) mira.observe(cont);

    // ---------- de yardas a la pantalla ----------
    const pr = (yd, lat, alto = 0) => { if (volteado) yd = L - yd; const w = P[8] * yd + P[9] * lat + P[10] * alto + P[11]; return [(P[0] * yd + P[1] * lat + P[2] * alto + P[3]) / w * W, (P[4] * yd + P[5] * lat + P[6] * alto + P[7]) / w * H]; };
    const altoDe = (yd, lat, y) => { if (volteado) yd = L - yd; const n = P[4] * yd + P[5] * lat + P[7], w = P[8] * yd + P[9] * lat + P[11]; return (y / H * w - n) / (P[6] - y / H * P[10]); };   // al revés: a cuántas yardas de alto queda un punto que se ve a esa altura de la pantalla
    const ex = (yd, lat) => Math.abs(pr(yd + 1, lat)[0] - pr(yd, lat)[0]);        // cuánto mide una yarda a lo largo, en ese punto
    const ez = (yd, lat) => Math.abs(pr(yd, lat + 1)[1] - pr(yd, lat)[1]);
    const eh = (yd, lat) => Math.abs(pr(yd, lat, 1)[1] - pr(yd, lat)[1]);          // y una yarda de alto        // y una a lo ancho (se ve más corta: el campo está acostado)
    const col = (q) => (q === 'rival' ? C.rival : C.nos), otro = (q) => (q === 'rival' ? 'nos' : 'rival');
    const colP = (p, def) => (p && p.rival != null ? (p.rival ? C.rival : C.nos) : def);
    const haciaZona = (q) => (q === 'rival' ? -1 : 1);   // Belugas anota en la zona de la yarda 50; el rival, en la de la yarda 0
    const alfa = (a) => { c.globalAlpha = lim(a, 0, 1) * GA; };
    const anota = (que, v) => { if (api.rastro) api.rastro.push([que, +lim(v, 0, 1).toFixed(3)]); };   // solo para pruebas: qué tan presente está cada cosa dibujada

    // ---------- lo que se dibuja ----------
    // la sombra de contacto: redonda y suave, como la de la lámina
    function sombra(p, r, a = 1) {
      if (r < 0.3 || a <= 0.01) return;
      c.save(); c.translate(p[0], p[1]); c.scale(1, 0.42); alfa(a);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.55, 'rgba(0,0,0,.26)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore();
    }
    // un trazo con una sombra oscura suave debajo, para que no se pierda en el pasto (ronda 2: nada de halo blanco). guiones: tiritas redondeadas
    // limpio: sin la sombra corrida, que en una raya recta se asoma por debajo como otra raya
    function trazo(pts, color, a, guiones, ancho = 2.6, limpio = false) {
      if (pts.length < 2) return; anota(guiones ? 'tiritas' : 'raya', a * Math.min(1, Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]) / 10)); if (a <= 0.01) return;
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.setLineDash(guiones ? [ancho * 2.1, ancho * 2.9] : []);
      c.lineWidth = ancho;
      for (const [dy, tinta, op] of limpio ? [[0, color, 1]] : [[1.2, '#04140a', 0.3], [0, color, 1]]) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1] + dy) : c.moveTo(p[0], p[1] + dy))); alfa(a * op); c.strokeStyle = tinta; c.stroke(); }
      c.restore();
    }
    const raya = (yd, color, a) => { if (o.lineas === false || a <= 0.01) return; c.save(); alfa(a); c.strokeStyle = color; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(...pr(yd, 0.4)); c.lineTo(...pr(yd, AN - 0.4)); c.stroke(); c.restore(); };
    // una onda en el pasto (un círculo acostado) alrededor de un punto
    function onda(yd, lat, r, color, a, ancho = 2) {
      anota('onda', a); if (a <= 0.01 || r <= 0) return; const p = pr(yd, lat);
      c.save(); alfa(a); c.strokeStyle = color; c.lineWidth = ancho; c.beginPath(); c.ellipse(p[0], p[1], r * ex(yd, lat), r * ez(yd, lat), 0, 0, 7); c.stroke(); c.restore();
    }
    // flechas pintadas en el pasto que corren hacia donde ahora se ataca
    function flechas(yd, lat, hz, color, fase, a) {
      for (let k = 0; k < 3; k++) {
        const y0 = yd + hz * (3 + 2.7 * k), b = loma(fase * 1.7 - k * 0.3); if (b <= 0.01) continue;
        trazo([pr(y0 - hz * 1.5, lat + 2.2), pr(y0, lat), pr(y0 - hz * 1.5, lat - 2.2)], color, a * b, false, 2.4);
      }
    }
    // una pieza de Blender, pintada del color que toque (se pinta una vez por color y se guarda)
    function pintada(nombre, color) {
      const p = piezas[nombre], im = p.img; if (!im.naturalWidth) return null;
      if (!p.color) return im;
      if (p.cache[color]) return p.cache[color];
      const cw = im.naturalWidth, ch = im.naturalHeight / (p.color === 'capa' ? 2 : 1), sy = p.color === 'capa' ? ch : 0;
      const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const x = cv.getContext('2d');
      x.drawImage(im, 0, sy, cw, ch, 0, 0, cw, ch); x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, cw, ch);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, sy, cw, ch, 0, 0, cw, ch);
      if (p.color === 'capa') { x.globalCompositeOperation = 'lighter'; x.drawImage(im, 0, 0, cw, ch, 0, 0, cw, ch); }
      return (p.cache[color] = cv);
    }
    // t: { giro, sx (−1 voltea), esc, a, ax, ay (el ancla, en fracción de la celda) }
    function pieza(nombre, color, k, p, w, t = {}) {
      const im = pintada(nombre, color), n = piezas[nombre].n; anota(nombre, (t.a ?? 1) * Math.min(1, t.esc ?? 1)); if (!im || (t.a ?? 1) <= 0.01) return;
      const cw = im.width / n, ch = cw; k = ((Math.floor(k) % n) + n) % n;
      c.save(); alfa(t.a ?? 1); c.translate(p[0], p[1]); c.scale((t.sx || 1) * (t.esc ?? 1), (t.esc ?? 1) * (t.sy ?? 1)); if (t.giro) c.rotate(t.giro);
      c.drawImage(im, k * cw, 0, cw, ch, -w * (t.ax ?? 0.5), -w * (t.ay ?? 0.5), w, w); c.restore();
    }
    // el balón: mira hacia donde va (dx, dy) y gira en espiral (fase, en vueltas)
    function balon(p, dx, dy, fase, esc = 1, a = 1) {
      const izq = dx < 0; api.balonEn = [p[0], p[1], esc]; pieza('balon', null, fase * 12, p, B, { esc, sx: izq ? -1 : 1, giro: Math.atan2(dy, izq ? -dx : dx), a });
    }
    const fotos = {};
    const foto = (q) => { if (!q || !q.cara) return null; let im = fotos[q.cara]; if (!im) { im = fotos[q.cara] = new Image(); im.onload = () => dibuja(); im.src = q.cara; } return im.naturalWidth ? im : null; };
    // el círculo de un jugador. s: 0 dentro del pasto → 1 afuera. Brota de su punto y se vuelve a meter, recortado por el suelo
    function ficha(p, quien, color, s, dx = 0) {
      if (s <= 0.001) return;
      const e = s >= 1 ? 1 : suave(s), r = D / 2, tallo = D * 0.45, hundido = (tallo + D + 2) * (1 - e), cy = p[1] - tallo - r + hundido, x = p[0] + dx;
      sombra(p, D * 0.34 * Math.min(1, s * 1.6), 0.95); anota('ficha', e);
      c.save(); c.beginPath(); c.rect(p[0] - D * 2, p[1] - D * 4, D * 4, D * 4 + 0.5); c.clip();   // nada se ve por debajo del suelo
      alfa(Math.min(1, s * 5)); c.lineCap = 'round';
      c.strokeStyle = 'rgba(4,20,10,.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 1, p[1] - 0.5); c.lineTo(x + 1, cy + r); c.stroke(); c.lineWidth = 2.6; c.beginPath(); c.arc(x, cy + 1.6, r - 0.9, 0, 7); c.stroke();   // la sombra de la barrita y del aro (ronda 2: sin borde blanco)
      c.strokeStyle = color; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, p[1] - 0.5); c.lineTo(x, cy + r); c.stroke();
      c.fillStyle = color; c.beginPath(); c.arc(p[0], p[1] - 1.2, 2, 0, 7); c.fill();
      c.save(); c.beginPath(); c.arc(x, cy, r - 0.9, 0, 7); c.clip(); c.fillStyle = quien && quien.fondo ? quien.fondo : color; c.fill();   // el fondo, del color de su equipo
      const im = foto(quien);
      if (im && (quien.logo ?? quien.rival)) { const m = Math.max(im.naturalWidth, im.naturalHeight), e2 = D * 0.8 / m; c.drawImage(im, x - im.naturalWidth * e2 / 2, cy - im.naturalHeight * e2 / 2, im.naturalWidth * e2, im.naturalHeight * e2); }   // un logo: entero, sobre el color
      else if (im) { const m = Math.min(im.naturalWidth, im.naturalHeight); c.drawImage(im, (im.naturalWidth - m) / 2, 0, m, m, x - r, cy - r, D, D); }
      else { c.fillStyle = '#fff'; c.font = `800 ${Math.round(D * 0.36)}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(iniciales(quien && quien.nombre), x, cy + 0.5); }
      c.restore();
      c.strokeStyle = color; c.lineWidth = 1.75; c.beginPath(); c.arc(x, cy, r - 0.9, 0, 7); c.stroke(); c.restore();
    }
    // la pastilla de los puntos («+6»): plana, del color de quien anotó
    function pastilla(p, txt, color, s) {
      if (s <= 0.01) return; const f = lim(W * 0.05, 15, 26), e = brota(Math.min(1, s));
      c.save(); c.translate(p[0], p[1] - 6 * (1 - e)); c.scale(0.7 + 0.3 * e, 0.7 + 0.3 * e); alfa(e); anota('pastilla', e);
      c.font = `800 ${f}px "Barlow Condensed", "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const w = c.measureText(txt).width + f * 0.9, h = f * 1.34;
      c.shadowColor = 'rgba(4,20,10,.32)'; c.shadowBlur = 7; c.shadowOffsetY = 2; c.fillStyle = color;
      c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = '#fff'; c.fillText(txt, 0, f * 0.06); c.restore();
    }
    // la zona de anotación de quien ataca (q) o la suya propia (propia = true), como polígono en la pantalla
    const zonaDe = (q, propia) => ((haciaZona(q) > 0) !== !!propia ? L : -v.zona);
    function luzZona(z0, color, a, barrido) {
      if (a <= 0.01 && barrido == null) return; const q = [pr(z0 + 0.9, 0.9), pr(z0 + v.zona - 0.9, 0.9), pr(z0 + v.zona - 0.9, AN - 0.9), pr(z0 + 0.9, AN - 0.9)];
      c.save(); c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.clip();
      alfa(a); c.fillStyle = color; c.fillRect(-mx, -mt, W + 2 * mx, H + mt + mb);
      if (barrido != null && barrido > 0 && barrido < 1) {   // una franja del mismo color que cruza la zona
        const xs = q.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), an = (x1 - x0) * 0.5, cx = mez(x0 - an, x1 + an, barrido), g = c.createLinearGradient(cx - an, 0, cx + an, 0);
        const [cr, cg, cb] = rgb(color); g.addColorStop(0, `rgba(${cr},${cg},${cb},0)`); g.addColorStop(0.5, `rgba(${cr},${cg},${cb},.8)`); g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`); alfa(1); c.fillStyle = g; c.fillRect(-mx, -mt, W + 2 * mx, H + mt + mb);
      }
      c.restore();
    }

    // ---------- pedazos de jugada que se repiten ----------
    const salida = (K, ms) => suave(tramo(ms, K.tS, K.tS + K.X - 40));
    // el vuelo del balón, en 3D: sale de la mano (h0), sube poco y cae tendido, como un pase de verdad
    function vuelo(de, a, lat, apex, h0, h1) {
      const en = (s) => pr(mez(de, a, s), lat, mez(h0, h1, s) + 4 * apex * s * (1 - s));
      return { en, piso: (s) => pr(mez(de, a, s), lat), alto: (s) => mez(h0, h1, s) + 4 * apex * s * (1 - s), tramo: (s0, s1) => { const l = []; for (let i = 0; i <= 28; i++) l.push(en(mez(s0, s1, i / 28))); return l; } };
    }
    // los botes de un balón que cae al pasto: avanza cada vez menos y se queda quieto. t: ms desde que tocó el suelo
    function botes(t, k = 1) {
      let av = 0; for (const [dur, alto, largo] of [[300, 1.5, 2.1], [220, 0.62, 1.1], [150, 0.2, 0.45]]) { if (t < dur) return { av: av + largo * k * (t / dur), alto: alto * k * loma(t / dur), giro: (av + largo * k * (t / dur)) * 1.9 }; t -= dur; av += largo * k; }
      return { av, alto: 0, giro: av * 1.9, quieto: true };
    }
    // el balón quieto en el pasto, junto al punto
    function balonQuieto(yd, lat, hz, esc, a) { const p = pr(yd, lat); sombra([p[0], p[1] + 1], B * 0.42 * esc, 0.9 * a); balon([p[0], p[1] - B * 0.2 * esc], hz, -0.16, 0, esc, a); }
    // correr: el círculo avanza con dos botitas que dan pasos y dejan huellas; atrás queda la raya de lo que avanzó.
    // api.camino (Iker, 29-nov: «salen como unos puntitos»; eligió 'barra', que es la de omisión): 'hoy' = huellas oscuras a los dos lados de la raya, y las de abajo se asoman;
    // 'barra' = solo la raya, sin huellas ni sombra; 'marcas' = solo las huellas, del color de quien corre, sin raya
    function carrera(ms, t0, Tr, de, a, lat, color, colorBotas, viv) {
      const s = suave(tramo(ms, t0, t0 + Tr)), yd = mez(de, a, s), p = pr(yd, lat), pasos = Math.max(3, Math.round(Math.abs(a - de) / 1.7)), hx = Math.sign(pr(a, lat)[0] - pr(de, lat)[0]) || 1, cam = api.camino;
      c.fillStyle = cam === 'marcas' ? color : '#082808';
      if (cam !== 'barra') for (let k = 1; k <= Math.ceil(s * pasos); k++) { const yk = mez(de, a, k / pasos), q = pr(yk, lat + (k % 2 ? 0.6 : -0.6)); alfa(viv * (cam === 'marcas' ? 0.9 : mez(0.22, 0.5, k / pasos)) * tramo(s * pasos - (k - 1), 0.5, 1)); c.beginPath(); c.ellipse(q[0], q[1], ex(yk, lat) * 0.62, ez(yk, lat) * 0.5, 0, 0, 7); c.fill(); }
      if (s > 0 && cam !== 'marcas') trazo([pr(de, lat), p], color, viv, false, 2.6, cam === 'barra');
      const b = Math.min(suave(tramo(ms, t0 - 120, t0 + 140)), 1 - suave(tramo(ms, t0 + Tr - 60, t0 + Tr + 200))) * viv;
      if (b > 0.01) for (const pie of [-1, 1]) { const f = s * pasos * Math.PI, av = Math.sin(f) * pie, alza = Math.max(0, Math.cos(f) * pie), w = B * 0.86; pieza('botita', colorBotas, 0, [p[0] + hx * av * w * 0.3, p[1] + pie * w * 0.09 - alza * w * 0.26], w, { sx: hx, giro: -alza * 0.4, ay: 0.76, a: b }); }
      return { p, s, yd, hx };
    }
    // le arrancan la bandera: una onda en el punto, la cinta sale volando dando vueltas y cae tendida en el pasto
    function banderazo(ms, tP, yd, lat, hz, color, viv) {
      const t = ms - tP; if (t < 0) return;
      const e = tramo(t, 0, 520), cayo = e >= 1, w = D * 1.05, yf = yd - hz * 4.8 * mez(frena(e), suave(e), 0.5), lf = lat - 1.7 * e, alto = 0.9 * (1 - e) + 4 * 3.4 * e * (1 - e);
      onda(yd, lat, 0.8 + 2.6 * frena(tramo(t, 0, 480)), color, asoma(tramo(t, 0, 480)) * viv, 2.2);
      const piso = pr(yf, lf); sombra([piso[0], piso[1] + 1], w * 0.4 * (0.5 + 0.5 * e), (0.4 + 0.5 * e) * viv);
      const hx = pr(yd - hz, lat)[0] < pr(yd, lat)[0] ? -1 : 1;   // hacia dónde vuela, en la pantalla
      if (!cayo) pieza('bandera', color, e * 9, pr(yf, lf, alto), w, { sx: hx, esc: 0.6 + 0.4 * Math.min(1, e * 4), a: Math.min(1, e * 6) * viv });
      else { const k2 = suave(tramo(t, 520, 660)); pieza('bandera', color, 9, piso, w, { sx: hx, a: (1 - k2) * viv }); pieza('bandera', color, 7, [piso[0], piso[1] - w * 0.04], w, { sx: hx, a: k2 * viv }); }
    }
    const TB = 520 + 160;   // lo que tarda el banderazo en quedar quieto

    // ---------- las jugadas ----------
    // Cada una devuelve K = { fin: ms en que ya se vio lo importante, tS: cuándo empieza a irse, X: cuánto tarda en irse, pinta(ms) }
    // el pase y sus finales: completo, incompleto (bota), interceptado (cambia de dueño y de color), pick 6 (y lo regresa) y tapado
    function tiro(d, tipo) {
      const K = { X: 760 }, lat = d.lat ?? LAT, ataca = d.ataca || 'nos', cA = col(ataca), cD = col(otro(ataca)), dir = Math.sign(d.a - d.de) || haciaZona(ataca), dist = Math.abs(d.a - d.de);
      const tapa = tipo === 'tapado', roba = tipo === 'intercepcion' || tipo === 'pick6', cae = tipo === 'incompleto';
      const sFin = tapa ? 0.58 : 1, aB = tapa ? d.a - dir * D * 1.02 / ex(d.a, lat) : d.a, meta = d.de + (aB - d.de) / sFin;   // tapado: iba más lejos; lo tapan todavía subiendo, junto al círculo de quien lo tapa (que está en d.a)
      // qué tanto sube el balón (Iker, 25-nov: «el apex de antes»): una parte de lo largo del pase en pantalla, así el largo sube más que el corto.
      // 0.5 es el arco de la ronda 3 del campo, el que eligió Iker («Como antes · tiritas de hoy»). El balón nunca se sale por arriba de la caja del campo
      const medio = (d.de + meta) / 2, base = cae ? 0.5 : 0.95, arco = d.arco ?? api.arco;
      const sube = altoDe(medio, lat, Math.max(B * 0.6, pr(medio, lat, base)[1] - Math.max(1.3 * eh(medio, lat), arco * Math.abs(pr(meta, lat)[0] - pr(d.de, lat)[0])))) - base;
      const V = vuelo(d.de, meta, lat, d.alto ?? (tapa ? (D * 0.92 / eh(d.a, lat) - 0.94) / 0.974 : sube), 1, cae ? 0 : 0.9);
      const quien = tapa ? d.defensor : roba ? d.interceptor : d.receptor, cQ = colP(quien, tipo === 'pase' || cae ? cA : cD), cPas = colP(d.pasador, cA);
      const tL = 430, Tv = lim(440 + 15 * dist, 540, 920), tA = tL + Tv, tQ = Math.max(120, tA - SUBE - 100);   // quien recibe ya está afuera cuando llega el balón
      const hasta = tipo === 'pick6' ? (d.hasta ?? (dir < 0 ? L + 3.5 : -3.5)) : null, tR = tA + 280, Tr = hasta == null ? 0 : lim(360 + 13 * Math.abs(hasta - d.a), 520, 900);
      K.fin = tipo === 'pase' ? tA + 240 : cae ? tA + 420 : tapa ? tA + 400 : hasta != null ? tR + Tr + 80 : tA + 400;   // el balón termina de botar durante la pausa
      K.tS = K.fin + (d.pausa ?? (cae || tapa ? 560 : 430));
      K.pinta = (ms) => {
        const x = salida(K, ms), viv = 1 - x, llego = ms >= tA, sv = llego ? sFin : mez(tramo(ms, tL, tA), suave(tramo(ms, tL, tA)), 0.45) * sFin, t = ms - tA;
        raya(d.de, LOS, suave(tramo(ms, 0, 360)) * viv);
        // dónde va el balón y su sombra
        let bp, bd = [dir, 0], bfase = 0, besc = 1, ba = viv, sp = null, sr = 1;
        const bo = llego && (cae || tapa) ? botes(tapa ? t - 200 : t, tapa ? 0.45 : quien ? 0.7 : 1) : null, hz2 = tapa ? -dir * 0.5 : dir;
        if (ms < tL) { const e = suave(tramo(ms, 160, 420)); bp = V.en(0); besc = e; ba = e * viv; sp = V.piso(0); sr = 0.6; }
        else if (!llego) { const q = V.en(Math.min(sFin, sv + 0.02)); bp = V.en(sv); bd = [q[0] - bp[0], q[1] - bp[1]]; bfase = (ms - tL) / 1000 * 4.2; const h = V.alto(sv) / 4; besc = 1 + 0.1 * h; sp = V.piso(sv); sr = 1 - 0.3 * Math.min(1, h); }
        else if (tapa && t < 200) { const k = t / 200, h = V.alto(sFin) * (1 - k * k); bp = pr(aB - dir * 0.4 * k, lat, h); bd = [dir, 0.9 * k]; sp = pr(aB - dir * 0.4 * k, lat); sr = 0.8; besc = 1 + 0.1 * h / 4; }
        else if (bo) { const yb = aB + (tapa ? -dir * 0.4 : 0) + hz2 * bo.av; bp = pr(yb, lat, bo.alto + 0.28); bd = [Math.cos(bo.giro * hz2), Math.sin(bo.giro * hz2)]; if (bo.quieto) bd = [dir, -0.16]; sp = pr(yb, lat); sr = 1 - 0.25 * Math.min(1, bo.alto); besc = 1 - x; }
        else { const k = suave(tramo(t, 0, 240)), a0 = V.en(1), a1 = pr(d.a + dir * 1.5, lat - 0.9, 0.3); bp = [mez(a0[0], a1[0], k), mez(a0[1], a1[1], k)]; bd = [dir, -0.16 * k]; sp = pr(mez(d.a, d.a + dir * 1.5, k), lat - 0.9 * k); besc = 1 - x; if (hasta != null) ba *= 1 - suave(tramo(ms, tR - 200, tR + 60)); }   // en el pick 6 se lo lleva quien lo robó
        if (sp && ba > 0) sombra([sp[0], sp[1] + 1], B * 0.42 * sr * besc, (0.55 + 0.4 * sr) * Math.min(1, ba * 2));
        // la estela: tiritas redondeadas del color de quien lanzó. Si no llegó, se apaga a gris; si la robaron, cambia de color desde donde la agarraron
        if (ms > tL) {
          const gris = cae || tapa ? tramo(t, 0, 320) : 0, cambio = roba ? suave(tramo(t, 0, 420)) : 0, corte = sv * (1 - cambio);
          if (corte > 0.01) trazo(V.tramo(0, corte), gris ? mezC(cPas, GRIS, gris) : cPas, viv * (1 - 0.35 * gris), true);
          if (cambio > 0) trazo(V.tramo(corte, sv), cD, viv, true);
        }
        // la onda de la atrapada (o del robo) y, si la robaron, hacia dónde va ahora
        if (llego && !cae && !tapa) onda(d.a, lat, 0.8 + 2.8 * frena(tramo(t, 0, 520)), cQ, asoma(tramo(t, 0, 520)) * viv);
        if (roba && hasta == null) flechas(d.a, lat, -dir, cD, tramo(t, 160, 900), viv);
        // los círculos: brotan del pasto y al final se vuelven a meter
        const sPas = Math.min(tramo(ms, 0, SUBE), 1 - (roba ? Math.max(x, suave(tramo(t, 120, 760))) : x));
        let pq = pr(d.a, lat), R = null;
        if (hasta != null) { R = carrera(ms, tR, Tr, d.a, hasta, lat, cD, cQ, viv); pq = R.p; }
        ficha(pr(d.de, lat), d.pasador, cPas, sPas);
        if (quien) ficha(pq, quien, cQ, Math.min(tramo(ms, tQ, tQ + SUBE), 1 - x), llego && cae ? Math.sin(t / 34) * 2.4 * (1 - tramo(t, 0, 380)) : 0);
        if (R && R.s >= 1) balonQuieto(hasta + dir * -1.5, lat - 0.9, -dir, brota(tramo(ms, tR + Tr, tR + Tr + 320)) * viv, viv);
        if (ba > 0.01 && bp) balon(bp, bd[0], bd[1], bfase, besc, ba);
        if (tapa) {   // la mano que lo tapa y el golpe
          const g = V.en(sFin), e = suave(tramo(ms, tA - 320, tA - 40)), fuera = suave(tramo(t, 200, 620));
          pieza('guante', cQ, 0, [g[0] + dir * B * 0.5, g[1] - B * 0.1], D * 1.05, { sx: dir, esc: 0.5 + 0.5 * e, giro: llego ? 0.3 * frena(tramo(t, 0, 220)) : 0, a: e * (1 - fuera) * viv });
          if (llego && t < 300) { const k = t / 300; c.save(); alfa(asoma(k) * viv); c.strokeStyle = cQ; c.lineWidth = 2; c.lineCap = 'round'; for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; c.beginPath(); c.moveTo(g[0] + Math.cos(a) * B * (0.35 + 0.5 * k), g[1] + Math.sin(a) * B * (0.35 + 0.5 * k)); c.lineTo(g[0] + Math.cos(a) * B * (0.6 + 0.8 * k), g[1] + Math.sin(a) * B * (0.6 + 0.8 * k)); c.stroke(); } c.restore(); }
        }
      };
      return K;
    }
    function corrida(d) {
      const K = { X: 760 }, lat = d.lat ?? LAT, ataca = d.ataca || 'nos', hz = haciaZona(ataca), cJ = colP(d.jugador, col(ataca)), mal = d.mal ?? (d.a - d.de) * hz < 0, t0 = 410, Tr = lim(380 + 20 * Math.abs(d.a - d.de), 520, 1000), dir = Math.sign(d.a - d.de) || hz;
      K.fin = t0 + Tr + 80; K.tS = K.fin + (d.pausa ?? 430);
      K.pinta = (ms) => {
        const x = salida(K, ms), viv = 1 - x;
        raya(d.de, LOS, suave(tramo(ms, 0, 360)) * viv);
        const R = carrera(ms, t0, Tr, d.de, d.a, lat, mal ? MAL : cJ, cJ, viv);
        ficha(R.p, d.jugador, cJ, Math.min(tramo(ms, 0, SUBE), 1 - x));
        if (R.s >= 1) balonQuieto(d.a + dir * 1.5, lat - 0.9, dir, brota(tramo(ms, t0 + Tr, t0 + Tr + 320)) * viv, viv);
      };
      return K;
    }
    function bandera(d) {
      const K = { X: 760 }, lat = d.lat ?? LAT, ataca = d.ataca || 'rival', hz = haciaZona(ataca), en = d.a ?? d.en, cF = col(ataca), cJ = colP(d.jugador, col(otro(ataca))), tP = d.de != null ? 640 : 470;
      K.fin = tP + TB; K.tS = K.fin + (d.pausa ?? 430);
      K.pinta = (ms) => {
        const x = salida(K, ms), viv = 1 - x;
        if (d.de != null) { raya(d.de, LOS, suave(tramo(ms, 0, 360)) * viv); trazo([pr(d.de, lat), pr(mez(d.de, en, suave(tramo(ms, 60, tP))), lat)], cF, suave(tramo(ms, 40, 300)) * viv, false); }
        banderazo(ms, tP, en, lat, hz, cF, viv);
        ficha(pr(en, lat), d.jugador, cJ, Math.min(tramo(ms, 0, SUBE), 1 - x));
      };
      return K;
    }
    function sack(d) {
      const K = { X: 760 }, lat = d.lat ?? LAT, ataca = d.ataca || 'rival', hz = haciaZona(ataca), cA = col(ataca), cJ = colP(d.jugador, C.nos), cR = ataca === 'nos' ? MAL : cA, tP = 640;
      K.fin = tP + TB; K.tS = K.fin + (d.pausa ?? 430);
      K.pinta = (ms) => {
        const x = salida(K, ms), viv = 1 - x, e = suave(tramo(ms, 80, 600)), ya = mez(d.de, d.a, e);
        raya(d.de, LOS, suave(tramo(ms, 0, 360)) * viv);
        c.save(); alfa(0.26 * e * viv); c.fillStyle = cR; c.beginPath(); [pr(d.de, 0.6), pr(d.de, AN - 0.6), pr(ya, AN - 0.6), pr(ya, 0.6)].forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.fill(); c.restore();   // la franja de lo que se perdió
        trazo([pr(d.de, lat), pr(ya, lat)], cR, Math.min(1, e * 8) * viv, false);
        banderazo(ms, tP, d.a, lat, hz, cA, viv);
        ficha(pr(d.a, lat), d.jugador, cJ, Math.min(tramo(ms, 100, 100 + SUBE), 1 - x));
      };
      return K;
    }
    function safety(d) {
      const K = { X: 760 }, lat = d.lat ?? LAT, ataca = d.ataca || 'rival', hz = haciaZona(ataca), z0 = zonaDe(ataca, true), en = d.a ?? d.en ?? z0 + v.zona * 0.45, cG = col(otro(ataca)), cJ = colP(d.jugador, cG), tP = 480;
      K.fin = tP + TB + 60; K.tS = K.fin + (d.pausa ?? 430);
      K.pinta = (ms) => {
        const x = salida(K, ms), viv = 1 - x;
        luzZona(z0, cG, (0.18 + 0.34 * loma(tramo(ms, tP, tP + 620))) * tramo(ms, 0, 250) * viv);
        banderazo(ms, tP, en, lat, hz, col(ataca), viv);
        ficha(pr(en, lat), d.jugador, cJ, Math.min(tramo(ms, 0, SUBE), 1 - x));
        const p = pr(en, lat); pastilla([p[0], p[1] - D * 1.45 - 16], d.texto ?? '+2', cG, tramo(ms, tP + 180, tP + 600) * viv);
      };
      return K;
    }
    // cambio de posesión: el balón se da la vuelta, su aro y la línea cambian de color y unas flechas corren hacia el otro lado
    function cambio(d) {
      const K = { X: 760 }, lat = d.lat ?? LAT, nuevo = d.a === 'nos' ? 'nos' : 'rival', cN = col(nuevo), cV = col(otro(nuevo)), hz = haciaZona(nuevo), en = d.en ?? d.de;
      K.fin = 1050; K.tS = K.fin + (d.pausa ?? 300);
      K.pinta = (ms) => {
        const x = salida(K, ms), viv = 1 - x, e = suave(tramo(ms, 0, 380)), w = suave(tramo(ms, 340, 800)), color = mezC(cV, cN, w), p = pr(en, lat), hx = (pr(en + hz, lat)[0] > p[0] ? 1 : -1);
        raya(en, color, e * viv); onda(en, lat, 2.7, color, e * viv, 2.4); flechas(en, lat, hz, cN, tramo(ms, 480, 1100), viv);
        sombra([p[0], p[1] + 1], B * 0.42 * e * viv, 0.9);
        pieza('balon', null, w * 6, [p[0], p[1] - B * 0.2], B, { esc: e * viv, sx: -hx * Math.cos(Math.PI * w) || 1, giro: -0.16 });
      };
      return K;
    }
    // el festejo de una anotación, en la zona de quien anotó: confeti con los colores de quien anota (Iker, 25-nov). «chico» es lo sobrio:
    // la zona se enciende y sale el punto; lo usan la conversión y «reducir movimiento». La pirotecnia quedó en archivadas/
    function festejo(d) {
      const K = { X: 760 }, q = d.ataca || 'nos', z0 = zonaDe(q), cz = col(q), est = api.reducir || d.chico ? 'sobria' : 'confeti', txt = d.texto ?? `+${d.puntos ?? 6}`, k = W / 390, r = azar(d.semilla || 11);
      const paleta = q === 'nos' ? PALETA.nos : [cz, hexa(cz, '#ffffff', 0.4), hexa(cz, '#000000', 0.35), hexa(cz, '#000000', 0.6)];
      const papeles = Array.from({ length: 84 }, (_, j) => { const lado = j % 2; return { o: [z0 + (lado ? 1 : 9), lado ? AN - 4 : 4], vx: (lado ? 1 : -1) * (-30 + r() * 150) * k, vy: -(150 + r() * 190) * k, cae: (48 + r() * 34) * k, t0: r() * 220, vida: 1350 + r() * 600, f: r() * 8, g: r() * 6.28, w: (6.5 + r() * 4.5) * k, c: paleta[j % paleta.length], on: r() * 6.28 }; });
      const dur = est === 'confeti' ? 2000 : 780, tC = est === 'sobria' ? 140 : 420;
      K.fin = est === 'confeti' ? 1300 : dur - 250; K.tS = dur + (d.pausa ?? 320);   // fin: lo importante ya se vio; los papeles terminan de caer solos
      K.pinta = (ms) => {
        const x = salida(K, ms), viv = 1 - x;
        luzZona(z0, cz, (0.16 + 0.36 * loma(tramo(ms, 0, 700))) * tramo(ms, 0, 200) * viv, est === 'sobria' ? tramo(ms, 80, 640) : null);
        if (est === 'sobria' && d.en != null) onda(d.en, d.lat ?? LAT, 1 + 4.5 * frena(tramo(ms, 60, 700)), cz, asoma(tramo(ms, 60, 700)) * viv, 2.4);
        if (est === 'confeti') for (const p of papeles) {
          const t = (ms - p.t0) / 1000; if (t < 0 || t * 1000 > p.vida) continue;
          const o0 = pr(p.o[0], p.o[1]), fr = (1 - Math.exp(-2.6 * t)) / 2.6, px = o0[0] + p.vx * fr + Math.sin(t * 4.2 + p.on) * 6 * k * Math.min(1, t * 1.5), py = o0[1] + p.vy * fr + p.cae * (t - fr);
          pieza('confeti', p.c, p.f + t * 11, [px, py], p.w * 1.6, { giro: p.g + t * 1.8, a: Math.min(1, t * 7) * (1 - suave(tramo(t * 1000, p.vida - 380, p.vida))) * viv });
        }
        const zc = pr(z0 + v.zona / 2, AN / 2, 0); pastilla([zc[0], zc[1] - D * 1.45 - 18], txt, cz, tramo(ms, tC, tC + 440) * viv);
      };
      return K;
    }
    // una jugada y enseguida otra cosa encima (el festejo), como una sola: las dos se van juntas
    function serie(A, Bc, traslape = 140) {
      const off = A.fin - traslape, K = { X: Math.max(A.X, Bc.X), fin: off + Bc.fin, tS: off + Bc.tS };
      A.tS = K.tS; K.pinta = (ms) => { A.pinta(ms); if (ms >= off) Bc.pinta(ms - off); }; return K;
    }
    function touchdown(d) {
      const q = d.ataca || 'nos', hz = haciaZona(q), gol = hz > 0 ? L : 0, a = d.a ?? gol + hz * 4, F = festejo({ ...d, en: a });
      if (d.de == null) return F;
      return serie(d.pasador ? tiro({ ...d, a, receptor: d.jugador }, 'pase') : corrida({ ...d, a }), F);
    }
    function conversion(d) {
      const q = d.ataca || 'nos', hz = haciaZona(q), gol = hz > 0 ? L : 0, pts = d.puntos === 2 ? 2 : 1, de = d.de ?? gol - hz * (pts === 2 ? 10 : 5), buena = d.buena !== false, lat = d.lat ?? LAT;
      if (buena) { const a = d.a ?? gol + hz * 4; return serie(d.pasador ? tiro({ ...d, de, a, receptor: d.jugador }, 'pase') : corrida({ ...d, de, a }), festejo({ ataca: q, chico: true, puntos: pts, en: a, lat })); }
      if (d.pasador) return tiro({ ...d, de, a: d.a ?? gol + hz * 4, receptor: null }, 'incompleto');
      const a = d.a ?? gol - hz * 1.5, Bc = { X: 760, fin: TB, tS: TB + 430 }; Bc.pinta = (ms) => banderazo(ms, 0, a, lat, hz, col(q), 1 - salida(Bc, ms));   // se quedó corto: le quitan la bandera antes de la zona
      return serie(corrida({ ...d, de, a, mal: false }), Bc, 60);
    }
    // medio tiempo: el campo da media vuelta (25 cuadros rendidos en Blender). A media vuelta avisa (alMedio) para que quien integra
    // cambie su imagen fija por la de la segunda mitad; mientras gira, la imagen fija se esconde
    let giro = null;
    const cargaGiro = (pre) => { if (!giro || giro.pre !== pre) { const g = (giro = { pre }); g.lista = Promise.all(Array.from({ length: 25 }, (_, i) => new Promise((ok, mal) => { const im = new Image(); im.onload = () => ok(im); im.onerror = mal; im.src = `${pre}${String(i).padStart(2, '0')}.webp${sello}`; }))).then((l) => (g.ok = l)); } return giro.lista; };
    function medio(d, cuadros) {
      const K = { X: 200, fin: 1150, tS: 1150 }, fija = d.imagen || cont.querySelector('img'); let aviso = false;
      K.pinta = (ms) => {
        if (ms >= 575 && !aviso) { aviso = true; d.alMedio && d.alMedio(); }
        const f = tramo(ms, 0, 1150) * 24, i = Math.min(23, Math.floor(f)),   // los cuadros ya traen el ritmo: se pasan a paso parejo
        x = tramo(ms, K.tS, K.tS + K.X);
        if (fija) fija.style.visibility = ms < K.tS ? 'hidden' : '';
        alfa(1 - x); c.drawImage(cuadros[i], 0, 0, W, H); alfa((f - i) * (1 - x)); c.drawImage(cuadros[i + 1], 0, 0, W, H);
      };
      K.sale = () => { if (!aviso) { aviso = true; d.alMedio && d.alMedio(); } if (fija) fija.style.visibility = ''; };
      return K;
    }
    const CREA = {
      pase: (d) => tiro(d, 'pase'), incompleto: (d) => tiro(d, 'incompleto'), intercepcion: (d) => tiro(d, 'intercepcion'), tapado: (d) => tiro({ ataca: 'rival', ...d }, 'tapado'),
      pick6: (d) => serie(tiro(d, 'pick6'), festejo({ ataca: otro(d.ataca || 'nos'), puntos: 6 }), 60),
      corrida, bandera, sack, safety, cambio, touchdown, conversion,
    };

    // ---------- el reloj ----------
    let activos = [], fijo = null, raf = 0, tAnt = 0;
    const QUIETO = 900;   // con «reducir movimiento»: aparece ya hecha, se queda un momento y se va
    const acabo = (a) => a.ms >= (a.red ? QUIETO + 220 : a.K.tS + a.K.X);
    function dibuja() {
      if (!W) return; c.setTransform(dpr, 0, 0, dpr, mx * dpr, mt * dpr); c.clearRect(-mx, -mt, W + 2 * mx, H + mt + mb);
      for (const a of activos.length || !fijo ? activos : [fijo]) { GA = a.red ? Math.min(tramo(a.ms, 0, 160), 1 - tramo(a.ms, QUIETO, QUIETO + 200)) : 1; a.K.pinta(a.red ? a.K.tS : a.ms); }
      GA = 1; c.globalAlpha = 1;
    }
    function cuadro(tm) {
      raf = 0; const dt = Math.min(50, tm - tAnt) * (api.velocidad || 1) * api.ritmo; tAnt = tm; let sigue = false;
      for (const a of activos) {
        const tope = a.red ? QUIETO : a.K.tS, espera = a.K.queda && !a.suelta;
        a.ms = espera ? Math.min(a.ms + dt, tope) : a.ms + dt;
        if (!a.ok && a.ms >= (a.red ? 200 : a.K.hecho)) { a.ok = true; a.res(); }
        if (!(espera && a.ms >= tope)) sigue = true;
      }
      dibuja();
      activos = activos.filter((a) => { if (!acabo(a)) return true; a.K.sale && a.K.sale(); return false; });
      if (!activos.length) dibuja(); else if (sigue) pedir();
    }
    const pedir = () => { if (!raf) raf = requestAnimationFrame(cuadro); };
    function lanzar(K, d = {}) {
      if (!W) medir();
      K.queda = !!d.queda; K.hecho = K.fin + 120; fijo = null;
      for (const a of activos) { a.suelta = true; a.ms = Math.max(a.ms, a.red ? QUIETO : a.K.tS); }   // lo anterior empieza a irse mientras entra lo nuevo
      return new Promise((res) => { activos.push({ K, ms: 0, res, ok: false, red: !!api.reducir }); tAnt = performance.now(); pedir(); });
    }
    // un toque sobre el campo se salta la animación (y no hace nada más)
    const toque = (e) => { if (activos.some((a) => !a.ok)) { api.saltar(); e.stopImmediatePropagation(); e.preventDefault(); } };
    cont.addEventListener('pointerdown', toque, true);

    const api = {
      velocidad: 1, ritmo: o.ritmo || RITMO, arco: o.arco ?? 0.5, camino: o.camino || 'barra', reducir: o.reducir ?? matchMedia('(prefers-reduced-motion: reduce)').matches, pr,
      colores(nos, rival) { if (nos) C.nos = nos; if (rival) C.rival = rival; return api; },
      voltear(si) { volteado = !!si; dibuja(); return api; },
      // deja el campo limpio ya: lo que estaba corriendo se da por visto
      saltar() { for (const a of activos) { a.K.sale && a.K.sale(); if (!a.ok) { a.ok = true; a.res(); } } activos = []; fijo = null; dibuja(); },
      // con { queda: true } la jugada se queda puesta al terminar; salir() la mete de vuelta al campo
      salir() { for (const a of activos) a.suelta = true; tAnt = performance.now(); pedir(); },
      // un cuadro fijo de una jugada, para capturas: ms desde que empieza. Devuelve cuánto dura (el del medio tiempo pide precargarGiro antes)
      cuadro(nombre, d, ms) { if (!W) medir(); const K = nombre === 'medioTiempo' ? medio(d || {}, giro.ok) : CREA[nombre](d || {}); activos = []; fijo = { K, ms: ms * api.ritmo, red: false }; dibuja(); return { fin: K.fin / api.ritmo, dura: (K.tS + K.X) / api.ritmo }; },
      async medioTiempo(d = {}) {
        let cuadros; try { cuadros = await cargaGiro(d.cuadros || `${base}giro/g-`); } catch { cuadros = null; }
        if (!cuadros || api.reducir) { d.alMedio && d.alMedio(); return; }   // sin los cuadros, o con «reducir movimiento»: el cambio simple
        return lanzar(medio(d, cuadros), d);
      },
      precargarGiro: (pre) => cargaGiro(pre || `${base}giro/g-`).catch(() => null),
      quitar() { api.saltar(); cancelAnimationFrame(raf); if (mira) mira.disconnect(); cont.removeEventListener('pointerdown', toque, true); lienzo.remove(); },
    };
    for (const k in CREA) api[k] = (d = {}) => { if (!W) medir(); return lanzar(CREA[k](d), d); };
    medir();
    return api;
  }

  window.BelugasAnim = { montar, jugadas: ['pase', 'corrida', 'bandera', 'incompleto', 'intercepcion', 'pick6', 'sack', 'tapado', 'safety', 'conversion', 'cambio', 'medioTiempo', 'touchdown'] };
})();
