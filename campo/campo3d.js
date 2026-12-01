// Campo 3D de Belugas (ronda 4). Una sola pieza para la captura («¿Hasta dónde llegó?») y para el resumen del partido.
// El fondo es el render de Blender (campo-h.webp acostado, campo-v.webp desde atrás) o el mismo campo dibujado en SVG;
// los dos usan la proyección de la cámara que exporta blender/campo.py (datos.js), así que el balón, las rayas y los
// círculos de jugador caen en su yarda en cualquiera de los dos. Coordenadas: (yarda 0..50, lateral 0..30, alto), en yardas.
// Ronda 3: la jugada tiene UN solo punto (hasta dónde llegó); el arco va de quien lanza a ese punto y se dibuja en la
// pantalla (un arco parejo, como el de la lámina), y círculo, tallo, punto y arco son un mismo trazo, sin borde blanco.
// Ronda 4: el trazo va del azul de Belugas (o del color del rival) y el balón de Blender recorre un arco tendido.
// Las animaciones por tipo de jugada (botitas, bandera, festejos) NO viven aquí: las entrega el módulo de animaciones y se montan
// encima con api.punto(), api.yarda(), api.yardaAlto() y api.capa.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lim = (x, a, b) => Math.max(a, Math.min(b, x));
  const mezcla = (a, b, t) => a + (b - a) * t;
  const suave = (t) => (t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3));
  const tramo = (t, a, b) => lim((t - a) / (b - a), 0, 1);
  const el = (n, attrs = {}, padre) => { const e = document.createElementNS(NS, n); for (const k in attrs) e.setAttribute(k, attrs[k]); if (padre) padre.appendChild(e); return e; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const iniciales = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

  function proyeccion(v) {
    const P = v.P;
    const pr = (yd, lat, alto = 0) => { const w = P[8] * yd + P[9] * lat + P[10] * alto + P[11]; return [(P[0] * yd + P[1] * lat + P[2] * alto + P[3]) / w * v.w, (P[4] * yd + P[5] * lat + P[6] * alto + P[7]) / w * v.h]; };
    // del dedo al pasto: la inversa de la homografía del suelo (alto 0)
    const [a, b, c, d, e, f, g, h, i] = [P[0], P[1], P[3], P[4], P[5], P[7], P[8], P[9], P[11]];
    const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    const I = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det];
    const suelo = (x, y) => { const u = x / v.w, vv = y / v.h, w = I[6] * u + I[7] * vv + I[8]; return [(I[0] * u + I[1] * vv + I[2]) / w, (I[3] * u + I[4] * vv + I[5]) / w]; };
    const pxYd = (yd, lat) => { const p = pr(yd, lat, 0), q = pr(yd, lat, 1); return Math.hypot(q[0] - p[0], q[1] - p[1]); }; // cuánto mide una yarda parada en ese punto
    return { pr, suelo, pxYd };
  }

  // ---------- el campo dibujado (sin imagen): las mismas figuras que el render, proyectadas ----------
  function dibujarCampo(svg, v, K, o) {
    const { pr, pxYd } = K, L = v.largo, A = v.ancho, Z = v.zona, O = v.orilla, RC = v.radio || 3.4;
    const pts = (l) => l.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
    const quad = (y0, y1, l0, l1, extra = {}) => el('polygon', { points: pts([pr(y0, l0), pr(y1, l0), pr(y1, l1), pr(y0, l1)]), ...extra }, svg);
    // rectángulo de esquinas redondas en el suelo: centro del campo, medio largo mx y medio ancho my
    const redondo = (mx, my, r, n = 10) => { const q = []; [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]].forEach(([sx, sy, a0]) => { for (let k = 0; k <= n; k++) { const a = (a0 + 90 * k / n) * Math.PI / 180; q.push([L / 2 + sx * (mx - r) + r * Math.cos(a), A / 2 + sy * (my - r) + r * Math.sin(a)]); } }); return q; };
    const losa = redondo(L / 2 + Z + O, A / 2 + O, RC + O), campo = redondo(L / 2 + Z, A / 2, RC), N4 = campo.length / 4;
    const arriba = losa.map(([x, y]) => pr(x, y, 0)), abajo = losa.map(([x, y]) => pr(x, y, -v.grueso));
    const todos = [...arriba, ...abajo].sort((p, q) => p[0] - q[0] || p[1] - q[1]), cruz = (o2, a, b) => (a[0] - o2[0]) * (b[1] - o2[1]) - (a[1] - o2[1]) * (b[0] - o2[0]);
    const media = (lst) => { const h = []; for (const p of lst) { while (h.length >= 2 && cruz(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    const suelo = (l) => l.map(([x, y]) => pr(x, y));
    const defs = el('defs', {}, svg);
    defs.innerHTML = `<linearGradient id="c3-falda" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7a26"/><stop offset="1" stop-color="#255016"/></linearGradient>
      <filter id="c3-grano" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(0.02 * 2000 / v.w).toFixed(4)} ${(0.05 * 2000 / v.w).toFixed(4)}" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.05"/><feComposite in2="SourceGraphic" operator="in"/></filter>
      <clipPath id="c3-arriba"><polygon points="${pts(arriba)}"/></clipPath><clipPath id="c3-campo"><polygon points="${pts(suelo(campo))}"/></clipPath>`;
    el('polygon', { points: pts([...media(todos), ...media(todos.slice().reverse())]), fill: 'url(#c3-falda)' }, svg);
    el('polygon', { points: pts(arriba), fill: '#4d8a2c' }, svg);
    const raiz = svg, g = el('g', { 'clip-path': 'url(#c3-arriba)' }, svg); svg = g;
    const dentro = el('g', { 'clip-path': 'url(#c3-campo)' }, g); svg = dentro;
    for (let y = 0; y < L; y += 5) quad(y, y + 5, 0, A, { fill: (y / 5) % 2 ? '#4c8a2c' : '#5b9a35' });
    // las zonas siguen la esquina redonda del campo
    el('polygon', { points: pts(suelo([[0, A], ...campo.slice(N4, 3 * N4), [0, 0]])), fill: o.colorNos }, svg);
    el('polygon', { points: pts(suelo([[L, 0], ...campo.slice(3 * N4), ...campo.slice(0, N4), [L, A]])), fill: o.colorRival }, svg);
    svg = g;
    el('polygon', { points: pts(arriba), fill: '#0d2a08', filter: 'url(#c3-grano)', opacity: '.34' }, svg);
    const G = 0.34, bl = { fill: '#f4f6f2' }, B = G * 1.25;
    for (let y = 0; y <= L; y += 5) { const w = G * (y === 0 || y === L ? 1.55 : y === L / 2 ? 1.2 : 0.8); quad(y - w / 2, y + w / 2, 0, A, bl); }
    el('path', { d: 'M' + suelo(redondo(L / 2 + Z + B, A / 2 + B, RC + B)).map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L') + 'ZM' + suelo(campo).map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L') + 'Z', 'fill-rule': 'evenodd', ...bl }, svg);
    // lo pintado lleva una matriz afín local (casi igual a la perspectiva en algo tan chico). ejes: x del dibujo y «arriba» del dibujo, en el suelo
    const EJES = { 0: [[1, 0], [0, 1]], 90: [[0, 1], [-1, 0]], '-90': [[0, -1], [1, 0]] };
    const matriz = (yd, lat, giro, sx = 1, sy = 1) => { const c = pr(yd, lat), ex = pr(yd + 1, lat), ey = pr(yd, lat + 1), ux = [ex[0] - c[0], ex[1] - c[1]], uy = [ey[0] - c[0], ey[1] - c[1]], R = EJES[giro];
      const ax = [R[0][0] * ux[0] + R[0][1] * uy[0], R[0][0] * ux[1] + R[0][1] * uy[1]], ay = [R[1][0] * ux[0] + R[1][1] * uy[0], R[1][0] * ux[1] + R[1][1] * uy[1]];
      return `matrix(${ax[0] * sx} ${ax[1] * sx} ${-ay[0] * sy} ${-ay[1] * sy} ${c[0]} ${c[1]})`; };
    const texto = (t, yd, lat, alto, giro, sx = 1, sy = 1) => { const e = el('text', { transform: matriz(yd, lat, giro, sx, sy), 'font-size': alto, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'c3-pint' }, svg); e.textContent = t; };
    // el logo de cada equipo, al centro de su zona; sin logo, el nombre a lo largo
    const zona = (href, nombre, yd, giro) => { const h = v.vista === 'h';
      if (href) el('image', { href, x: -4.5, y: h ? -8.55 : -4.5, width: 9, height: h ? 17.1 : 9, transform: matriz(yd, A / 2, h ? 0 : '-90'), preserveAspectRatio: 'none' }, svg);
      else texto(nombre, yd, A / 2, Math.min(4.8, 25 / (nombre.length * 0.44)), giro); };
    const nums = [[10, '10', -1], [20, '20', -1], [30, '20', 1], [40, '10', 1]];
    if (v.vista === 'h') { nums.forEach(([y, t]) => texto(t, y, v.numLat || 9.6, 6.4, 0, 0.82, 1.7)); zona(o.logoNos, o.nos, -Z / 2, 90); zona(o.logoRival, o.rival, L + Z / 2, '-90'); }
    else { [...nums, [25, '25', 0]].forEach(([y, t]) => [4.4, A - 4.4].forEach((l) => texto(t, y + 0.25, l, 3.2, '-90'))); zona(o.logoNos, o.nos, -Z / 2, '-90'); zona(o.logoRival, o.rival, L + Z / 2, '-90'); }
    svg = raiz;
    // postes y conos, parados
    const poste = (x, hacia) => {
      const R2 = 2.4, H = 5.2, AL = 15, M = 4.7, c = A / 2, s = pxYd(x, c) * 0.72, cuello = [[x, c, -v.grueso * 0.6], [x, c, H - R2]];
      for (let k = 1; k <= 6; k++) { const a = k * 15 * Math.PI / 180; cuello.push([x + hacia * R2 * (1 - Math.cos(a)), c, H - R2 + R2 * Math.sin(a)]); }
      const xt = x + hacia * R2, u = [[xt, c - M, AL], [xt, c - M, H], [xt, c + M, H], [xt, c + M, AL]];
      [cuello, u].forEach((l) => el('polyline', { points: pts(l.map((p) => pr(...p))), fill: 'none', stroke: '#f6c62e', 'stroke-width': s.toFixed(1), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg));
    };
    const cono = (yd, lat) => {
      const b = pr(yd, lat), s = pxYd(yd, lat), h = (v.conoAlto || 2.4) * s, w = 0.85 * s, g2 = el('g', { transform: `translate(${b[0].toFixed(1)} ${b[1].toFixed(1)})` }, svg);
      g2.innerHTML = `<ellipse cx="${w * 0.5}" cy="${w * 0.15}" rx="${w * 1.5}" ry="${w * 0.42}" fill="rgba(0,0,0,.2)"/><rect x="${-w * 1.25}" y="${-w * 0.3}" width="${w * 2.5}" height="${w * 0.62}" rx="${w * 0.14}" fill="#d9581a"/>
        <path d="M${-w} ${-w * 0.08}L${-w * 0.22} ${-h}Q0 ${-h - w * 0.2} ${w * 0.22} ${-h}L${w} ${-w * 0.08}Q0 ${w * 0.3} ${-w} ${-w * 0.08}Z" fill="#f26b1d"/>
        <path d="M${-w * 0.78} ${-h * 0.3}L${-w * 0.55} ${-h * 0.58}Q0 ${-h * 0.52} ${w * 0.55} ${-h * 0.58}L${w * 0.78} ${-h * 0.3}Q0 ${-h * 0.22} ${-w * 0.78} ${-h * 0.3}Z" fill="#fff"/>
        <path d="M${w * 0.1} ${-h}L${w} ${-w * 0.08}Q${w * 0.6} ${w * 0.1} ${w * 0.3} ${w * 0.14}Z" fill="rgba(120,40,0,.22)"/>`;
    };
    const px = L + Z + O + 0.55;
    if (v.vista === 'h') { v.conos.forEach((y) => cono(y, v.conoLat[1])); poste(-Z - O - 0.55, 1); poste(px, -1); v.conos.forEach((y) => cono(y, v.conoLat[0])); }
    else { poste(px, -1); v.conos.slice().reverse().forEach((y) => { cono(y, v.conoLat[0]); cono(y, v.conoLat[1]); }); }
  }

  // ---------- montar ----------
  // o: { vista: 'h' | 'v', dibujo: 'render' | 'svg', base: carpeta de las imágenes, imagen, nos, rival, colorNos, colorRival, logoNos, logoRival, alCambiar(yd), alSoltar(yd) }
  function montar(cont, o = {}) {
    const clave = o.vista || 'h', v = window.CAMPO_VISTAS[clave], K = proyeccion(v), { pr, suelo, pxYd } = K, base = o.base || 'campo/', lig = v.vista === 'h' ? 1200 : 900;   // clave: h (vertiente 1), l (vertiente 2, la lámina) o v (desde atrás)
    o = Object.assign({ nos: 'BELUGAS', rival: 'RIVAL', colorNos: '#1d4f8f', colorRival: '#c5353e' }, o);
    // segunda mitad: los equipos cambian de lado. El campo es el mismo, con las zonas cambiadas (campo-h-2.webp), y las yardas se cuentan al revés
    const vol = !!o.volteado && v.vista === 'h', sub = vol ? '-2' : '', Y = (yd) => (vol ? v.largo - yd : yd);
    cont.classList.add('c3', 'c3-' + v.vista); cont.classList.toggle('guiones', /^guiones/.test(o.arco || '')); cont.classList.toggle('finas', o.arco === 'guiones2'); cont.style.aspectRatio = `${v.w} / ${v.h}`; if (o.colorRival) cont.style.setProperty('--c3-rival', o.colorRival);
    // la imagen ligera primero; la grande solo en pantallas que la piden
    cont.innerHTML = (o.dibujo === 'svg' ? `<svg class="c3-dib" viewBox="0 0 ${v.w} ${v.h}" aria-hidden="true"></svg>`
      : `<img class="c3-img" src="${o.imagen || `${base}campo-${clave}${sub}-${lig}.webp`}"${o.imagen ? '' : ` srcset="${base}campo-${clave}${sub}-${lig}.webp ${lig}w, ${base}campo-${clave}${sub}.webp ${v.w}w" sizes="(min-width: 600px) 700px, 100vw"`} alt="" draggable="false">`)
      + `<svg class="c3-suelo" viewBox="0 0 ${v.w} ${v.h}" aria-hidden="true"></svg><div class="c3-pines" aria-hidden="true"></div><div class="c3-extra" aria-hidden="true"></div>`;
    if (o.dibujo === 'svg') dibujarCampo(cont.querySelector('.c3-dib'), v, K, vol ? { ...o, nos: o.rival, rival: o.nos, colorNos: o.colorRival, colorRival: o.colorNos, logoNos: o.logoRival, logoRival: o.logoNos } : o);
    const svg = cont.querySelector('.c3-suelo'), pines = cont.querySelector('.c3-pines');
    const pct = (p) => `left:${(p[0] / v.w * 100).toFixed(2)}%;top:${(p[1] / v.h * 100).toFixed(2)}%`;
    const linea = (yd, cls) => { const a = pr(Y(yd), 0), b = pr(Y(yd), v.ancho); return `<line class="${cls}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`; };
    const ruta = (l) => 'M' + l.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');

    // la sombra de contacto, como en la lámina: un circulito oscuro y suave en el pasto, donde el tallo toca el suelo y bajo el balón
    const DEFS = '<defs><radialGradient id="c3-sg"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".55" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>';
    const contacto = (pt, u, k = 1) => `<ellipse class="c3-contacto" cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" rx="${(u * 2.3 * k).toFixed(1)}" ry="${(u * 0.95 * k).toFixed(1)}"/>`;
    // el estado: una jugada puesta sobre el campo
    let J = null, vis = 0, vel = 0, raf = 0, tAnt = 0, anim = null;
    const LAT = v.ancho * 0.46;   // todo sobre una misma raya a lo largo: lo que se ve de lado a lado son yardas, nada más

    // una jugada: de dónde sale (ini) y hasta dónde llegó (fin). Es lo único que guarda la app
    function geometria(j, yd) {
      const td = j.modo === 'td', ini = td ? v.largo - yd : j.spot, fin = td ? v.largo + 3.2 : j.spot + yd, lat = j.lat ?? LAT;
      const pase = !!j.pasador && j.tipo !== 'corrida' && j.tipo !== 'sackr' && fin - ini > 0;
      const A = pr(Y(ini), lat), B = pr(Y(fin), lat), dx = B[0] - A[0], dy = B[1] - A[1], largo = Math.hypot(dx, dy) || 1;
      // el arco, en la pantalla: parejo, con la panza hacia arriba (o hacia un lado si la jugada se ve de frente, como desde atrás)
      // el arco no se sale de la imagen
      const esc2 = (cont.clientWidth || 390) / v.w, pinAlto = (parseFloat(getComputedStyle(cont).getPropertyValue('--c3-pin')) || 34) * 1.2 + 4;
      // Iker, 25-nov: «el apex de antes». El 24 pidió bajarlo y nos pasamos: vuelve el de la ronda 3, la mitad de lo largo del pase en pantalla
      // (el largo sube más que el corto), nunca menos que los círculos. Es el mismo 0.5 de anim.arco, para que el punteado y la animación coincidan
      const alto = Math.min(Math.max(Math.abs(dx) * 0.5, pinAlto / esc2), Math.min(A[1], B[1]) - v.h * 0.03), lado = Math.abs(dy) / largo;
      const C = [(A[0] + B[0]) / 2 + largo * 0.36 * lado, (A[1] + B[1]) / 2 - 2 * Math.max(0, alto) * (1 - lado) - largo * 0.1 * lado];
      return { ini, fin, largo: fin - ini, lat, pase, td, A, B, C };
    }
    const enArco = (g, s) => { const u = 1 - s; return [u * u * g.A[0] + 2 * u * s * g.C[0] + s * s * g.B[0], u * u * g.A[1] + 2 * u * s * g.C[1] + s * s * g.B[1]]; };

    function pintar() {
      if (!J) { svg.innerHTML = ''; pines.innerHTML = ''; return; }
      const j = J, t = anim ? anim.t : 1, cara = (p) => (p && p.cara ? `<img src="${esc(p.cara)}" alt="">` : `<b>${esc(iniciales(p && p.nombre))}</b>`);
      const pin = (p, pt, cls, ap) => `<div class="c3-pin ${cls}${j.rival ? ' rival' : ''}" style="${pct(pt)};--ap:${ap.toFixed(3)}"><span class="c3-cara">${cara(p)}</span></div>`;
      // un jugador solo en su punto (una bandera, un pase que no llegó): sin balón ni avance
      if (j.solo) {
        const ap = anim ? suave(tramo(t, 0, 0.3)) : 1;
        svg.innerHTML = DEFS + (j.los ? linea(j.spot, 'c3-los') : '') + (j.jugador ? contacto(pr(Y(j.spot), j.lat ?? LAT), pxYd(Y(j.spot), j.lat ?? LAT)) + `<circle class="c3-punto${j.mal ? ' mal' : ''}" cx="${pr(Y(j.spot), j.lat ?? LAT)[0]}" cy="${pr(Y(j.spot), j.lat ?? LAT)[1]}" r="1"/>` : '');
        const pt = pr(Y(j.spot), j.lat ?? LAT); let hh = j.jugador ? pin(j.jugador, pt, `llega${j.mal ? ' mal' : ''}`, ap) : '';
        pines.innerHTML = hh;
        return;
      }
      const g = geometria(j, vis), mal = g.largo < 0 || j.tipo === 'sackr';
      let s = DEFS, h = '';
      if (Math.abs(g.largo) > 0.05 && j.banda !== false && !j.punto) s += `<polygon class="c3-banda${mal ? ' mal' : ''}" points="${[pr(Y(g.ini), 0), pr(Y(g.ini), v.ancho), pr(Y(Math.min(g.fin, v.largo)), v.ancho), pr(Y(Math.min(g.fin, v.largo)), 0)].map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}" opacity="${anim ? suave(tramo(t, 0.1, 0.9)) : 1}"/>`;
      if (j.meta != null && j.meta > g.ini && !g.td) s += linea(j.meta, 'c3-meta');
      if (!j.punto) s += linea(g.ini, 'c3-los');   // punto: un lugar suelto del campo (dónde pararon al que interceptó), sin raya de golpeo, franja ni recorrido
      // soloSuelo: aquí solo va lo pintado en el pasto (la franja, la raya de golpeo y la amarilla); los círculos, el arco y el balón los dibuja el módulo de animaciones
      if (j.soloSuelo) { svg.innerHTML = s; pines.innerHTML = ''; return; }
      // el avance de la animación: el pase vuela por el arco (parejo en el tiempo, como un pase de verdad: lento arriba); la corrida va a ras
      const tv = anim ? (g.pase ? tramo(t, 0.12, 0.88) : suave(tramo(t, 0.08, 0.92))) : 1, llego = tv >= 1;
      let balon, giro = -10, fase = 0, tam = 1;
      if (g.pase) {
        const n = 30, arco = []; for (let k = 0; k <= n; k++) arco.push(enArco(g, k / n));
        // el arco punteado queda marcado desde el principio (es el camino); el balón lo recorre
        s += `<path class="c3-arco" d="${ruta(arco)}" opacity="${anim ? suave(tramo(t, 0.02, 0.2)) : 1}"/>`;
        if (!llego) {
          const P = enArco(g, tv), Q = enArco(g, Math.min(1, tv + 0.02)), alto = Math.sin(Math.PI * tv), sm = [mezcla(g.A[0], g.B[0], tv), mezcla(g.A[1], g.B[1], tv)], u = pxYd(Y(mezcla(g.ini, g.fin, tv)), g.lat);
          balon = P; giro = Math.atan2(Q[1] - P[1], Q[0] - P[0]) * 180 / Math.PI; fase = tv * Math.PI * 2 * (2.5 + g.largo / 12); tam = 1 + 0.32 * alto;
          // la sombra corre por el pasto: se achica y se aclara mientras el balón sube, y crece cuando baja
          s += `<g opacity="${(1 - 0.45 * alto).toFixed(2)}">${contacto(sm, u, 0.85 * (1 - 0.4 * alto))}</g>`;
        } else balon = [g.B[0] + pxYd(Y(Math.min(g.fin, v.largo)), g.lat) * 2.6, g.B[1] - pxYd(Y(Math.min(g.fin, v.largo)), g.lat) * 0.3];   // ya en el pasto, junto a quien la atrapó
        const uA = pxYd(Y(g.ini), g.lat), uB = pxYd(Y(Math.min(g.fin, v.largo)), g.lat), apB = anim ? suave(tramo(t, 0.02, 0.2)) : 1;
        s += contacto(g.A, uA) + `<g opacity="${apB}">${contacto(g.B, uB)}</g>` + (llego ? contacto([balon[0], balon[1] + uB * 0.5], uB, 0.8) : '');
        s += `<circle class="c3-punto" cx="${g.A[0]}" cy="${g.A[1]}" r="1"/><circle class="c3-punto" cx="${g.B[0]}" cy="${g.B[1]}" r="1" opacity="${apB}"/>`;
        h += pin(j.pasador, g.A, 'lanza', anim ? suave(tramo(t, 0, 0.12)) : 1);
        if (j.jugador) h += pin(j.jugador, g.B, 'llega', anim ? suave(tramo(t, 0.84, 0.96)) : 1);
      } else {
        const P = [mezcla(g.A[0], g.B[0], tv), mezcla(g.A[1], g.B[1], tv)], u = pxYd(Y(Math.min(g.fin, v.largo)), g.lat);
        if (Math.abs(g.largo) > 0.3 && !j.punto) s += `<path class="c3-corre${mal ? ' mal' : ''}" d="${ruta([g.A, P])}"/>`;
        s += contacto(P, u) + `<circle class="c3-punto${mal ? ' mal' : ''}" cx="${P[0]}" cy="${P[1]}" r="1"/>` + contacto([P[0] + u * 2.6, P[1] + u * 0.2], u, 0.8);
        balon = [P[0] + u * 2.6, P[1] - u * 0.3]; fase = anim && !llego ? tv * Math.PI * 2 * (g.largo / 9) : 0;
        const quien = j.jugador || j.pasador; if (quien) h += pin(quien, P, `llega${mal ? ' mal' : ''}`, 1);
      }
      svg.innerHTML = s;
      // el balón es la hoja de 12 cuadros de Blender (balon-giro.webp): cada cuadro es un doceavo de vuelta sobre su eje largo
      const cuadro12 = ((Math.floor(fase / (2 * Math.PI) * 12) % 12) + 12) % 12;
      if (balon) h += `<div class="c3-balon" style="${pct(balon)};--giro:${giro.toFixed(1)}deg;--tam:${tam.toFixed(3)};background-image:url(${base}balon-giro.webp);background-position:${(cuadro12 * 100 / 11).toFixed(2)}% 0"></div>`;
      pines.innerHTML = h;
    }

    function cuadro(tm) {
      const dt = Math.min(64, tm - tAnt); tAnt = tm; let sigue = false;
      if (J && o.suave) {   // 070: resorte amortiguado (SmoothDamp): sale y llega con velocidad cero, sin rebote; con el dedo encima sigue al dedo, sin escalones de yarda
        const meta = arrastra && J.dedo != null ? J.dedo : J.yd, T = (arrastra ? 55 : 150) / 1000, w = 2 / T, x = w * dt / 1000, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = vis - meta, tmp = (vel + w * d) * dt / 1000;
        vel = (vel - w * tmp) * e; vis = meta + (d + tmp) * e; if (reduce || (Math.abs(meta - vis) < 0.004 && Math.abs(vel) < 0.05)) { vis = meta; vel = 0; } else sigue = true;
        if (arrastra) sigue = true;
      } else if (J) { const k = reduce ? 1 : 1 - Math.exp(-dt / 90); vis += (J.yd - vis) * k; if (Math.abs(J.yd - vis) < 0.03) vis = J.yd; else sigue = true; }
      if (anim) { anim.t = reduce ? 1 : Math.min(1, anim.t + dt / anim.dur); if (anim.t >= 1) { const f = anim.fin; anim = null; pintar(); f && f(); } else sigue = true; }
      pintar(); if (o.alMover && J) o.alMover(vis); raf = sigue ? requestAnimationFrame(cuadro) : 0;
    }
    const andar = () => { if (!raf) { tAnt = performance.now(); raf = requestAnimationFrame(cuadro); } };

    // el dedo: tocar o arrastrar sobre el campo pone el balón en esa yarda
    let arrastra = false;
    const yardaDe = (e) => { const r = cont.getBoundingClientRect(), [yd] = suelo((e.clientX - r.left) / r.width * v.w, (e.clientY - r.top) / r.height * v.h); return yd; };
    const mover = (e) => { if (!J || !o.alCambiar) return; const y = Y(yardaDe(e)), f = lim(J.modo === 'td' ? v.largo - y : y - J.spot, J.lo ?? -50, J.hi ?? 50), n = Math.round(f); J.dedo = f; if (o.suave) andar(); if (n !== J.yd) { J.yd = n; o.alCambiar(n, true); andar(); } };
    if (o.alCambiar) {
      cont.classList.add('toca');
      cont.addEventListener('pointerdown', (e) => { if (anim) return; arrastra = true; try { cont.setPointerCapture(e.pointerId); } catch { /* sin captura */ } mover(e); e.preventDefault(); });
      cont.addEventListener('pointermove', (e) => { if (arrastra) mover(e); });
      const soltar = () => { if (!arrastra) return; arrastra = false; if (J) J.dedo = null; andar(); if (o.alSoltar && J) o.alSoltar(J.yd); };
      cont.addEventListener('pointerup', soltar); cont.addEventListener('pointercancel', () => { arrastra = false; if (J) J.dedo = null; andar(); });
    }

    const api = {
      vista: v, pr, get vis() { return vis; },
      // PARA QUIEN ANIME ENCIMA (módulo de animaciones): de yardas a pantalla y de regreso, ya con la mitad volteada.
      //   punto(yd, lat, alto) → { x, y } en % del contenedor (lat: 0 = banda de cerca … 30 = banda de lejos; alto en yardas sobre el pasto)
      //   yarda(x, y)          → { yd, lat } del punto del pasto bajo ese lugar del contenedor (x, y en %)
      //   yardaAlto(yd, lat)   → cuántos pixeles del contenedor mide una yarda parada en ese punto (para dar tamaño a las piezas)
      //   capa                 → un <div> vacío a todo el contenedor, encima de todo, que este archivo nunca repinta: ahí va lo que se anime
      //   jugada actual        → estado(); animar() devuelve una promesa que se cumple al llegar el balón
      punto(yd, lat = LAT, alto = 0) { const p = pr(Y(yd), lat, alto); return { x: p[0] / v.w * 100, y: p[1] / v.h * 100 }; },
      yarda(x, y) { const q = suelo(x / 100 * v.w, y / 100 * v.h); return { yd: Y(q[0]), lat: q[1] }; },
      yardaAlto(yd, lat = LAT) { return pxYd(Y(yd), lat) * (cont.clientWidth || 390) / v.w; },
      capa: cont.querySelector('.c3-extra'),
      imagen(src) { const i = cont.querySelector('.c3-img'); if (i && i.getAttribute('src') !== src) i.src = src; },
      // j: { spot, yd, lo, hi, meta, tipo: 'pase' | 'corrida' | 'sackr', modo: 'td', pasador: { nombre, cara }, jugador: { nombre, cara } }
      jugada(j, alInstante = true) { J = j ? { ...j } : null; anim = null; vel = 0; if (J && alInstante) vis = J.yd; pintar(); if (J && !alInstante) andar(); return api; },
      poner(yd) { if (!J) return; J.yd = lim(Math.round(yd), J.lo ?? -50, J.hi ?? 50); andar(); return J.yd; },
      yd: () => (J ? J.yd : 0), estado: () => J,
      // la animación de la jugada: sale quien lanza, el balón vuela por el arco hasta donde llegó la jugada y ahí sale quien la atrapó
      // dura según lo lejos que fue: un pase de 10 yardas, 0.9 s; uno de 40, 1.4 s
      animar(dur) { return new Promise((ok) => { if (!J) return ok(); vis = J.yd; const d = dur || (J.solo ? 520 : Math.min(1500, 720 + Math.abs(J.yd) * 18)); anim = { t: 0, dur: reduce ? 1 : d, fin: ok }; andar(); }); },
      saltar() { if (anim) anim.t = 0.999; },
      fotograma(t) { if (!J) return; cancelAnimationFrame(raf); raf = 0; vis = J.yd; anim = t >= 1 ? null : { t, dur: 1e12 }; pintar(); anim = null; }, // un cuadro fijo de la animación (para capturas)
      quitar() { cancelAnimationFrame(raf); raf = 0; cont.innerHTML = ''; },
    };
    return api;
  }

  window.Campo3D = { montar, proyeccion };
})();
