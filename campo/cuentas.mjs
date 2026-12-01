// Las cuentas del partido, en un solo lugar para la app («Lo que pasó» y la crónica), el Resumen (resumen.html) y la línea de tiempo (series.html).
// Son las de la app: pasos() repite rehacer0() de index.html y las yardas salen como en ydDe().
// el partido que la app tiene a la vista: la app lo deja en el teléfono antes de abrir el Resumen o las series, con los nombres y caras de quien sale en él
export const deLaApp = () => { try { return JSON.parse(localStorage.getItem('belugas.hoy')); } catch { return null; } };
// los rivales, como en la app (EQUIPOS de index.html)
export const EQ = { 'only-fins': ['ONF', 'Only Fins', '#10a6b3'], 'triple-t': ['TTT', 'Triple T', '#c5353e'], bucaneros: ['BUC', 'Bucaneros', '#bd3e44'], destroyers: ['DES', 'Destroyers', '#3c6f34'], kickass: ['KCK', 'Kickass', '#141723'], bulldogs: ['BUL', 'Bulldogs', '#714246'],
  'lobos-its': ['LOB', 'Lobos', '#767577'], kaffies: ['KAF', 'Kaffies', '#d1a050'], 'ultimos-aztecas': ['AZT', 'Aztecas', '#d3a45a'], 'los-fantasmas': ['FAN', 'Fantasmas', '#3a3a3b'], panini: ['PAN', 'Panini', '#dba466'] };
export const donde = (x) => (x === 25 ? 'media cancha' : x < 25 ? `nuestra ${x}` : `su ${50 - x}`);   // una yarda del campo, dicha como en la app
// el partido contado de nuevo desde la primera jugada, con LAS MISMAS CUENTAS que rehacer0() de la app:
// 50 yardas; cada serie arranca en la 5 de quien trae el balón; el balón se mueve con las yardas de pase, corrida y sack recibido,
// sin salirse de 1 a 49; si a una jugada le faltan las yardas, de ahí en adelante no se sabe dónde va (sabe = false) hasta la otra serie;
// tras una intercepción, la serie de quien interceptó empieza donde lo pararon (j.en), no en la 5; con la ✕ (en: null), no se sabe (regla de la liga de Iker, 25-nov); las de antes, sin el dato, arrancan en la 5 como siempre;
// la oportunidad va de 1ª a 4ª y vuelve a 1ª al cruzar media cancha (la regla de la liga de Iker, 25-nov);
// TD, safety e intercepción cambian de lado; el pick 6 deja el mismo lado en serie nueva
export function pasos(g) {
  let nos = 0, ellos = 0, lado = null, spot = 5, down = 1, ns = 0, sabe = true, primera = false, usada = false, e = 0; const out = [];
  // los cambios de posesión a mano (tocar Ataque o Defensa sin marcar jugada), en orden: abren serie aunque el lado de la jugada siguiente sea el mismo
  const ev = (g.cambios || []).slice().sort((a, b) => a.t - b.t);
  const serie = (l, en) => { lado = l; spot = en == null ? 5 : Math.max(1, Math.min(49, l === 'O' ? en : 50 - en)); down = 1; sabe = en !== null; primera = spot >= 25; if (usada || !ns) ns++; usada = false; };   // en: dónde pararon al que interceptó (yarda del campo desde nuestra zona); null = no se marcó
  g.jugadas.forEach((j, i) => {
    while (e < ev.length && j.t != null && ev[e].t <= j.t) serie(ev[e++].lado);
    if (j.lado !== lado) serie(j.lado);
    usada = true;
    const p = { j, i, ns, lado, spot, down, sabe, primera, antes: [nos, ellos] }, c = j.conv && j.conv[1] ? j.conv[0] : 0;
    let cambia = false, otra = false;
    if (j.k === 'td') { nos += 6 + c; cambia = true; } else if (j.k === 'pick6') { nos += 6 + c; otra = true; } else if (j.k === 'tdr') { ellos += 6 + c; cambia = true; }
    else if (j.k === 'pick6c') { ellos += 6 + c; otra = true; } else if (j.k === 'safety') { nos += 2; cambia = true; } else if (j.k === 'safetyc') { ellos += 2; cambia = true; } else if (j.k === 'int' || j.k === 'intn') cambia = true;
    p.marc = [nos, ellos];
    // las yardas de la jugada, como ydDe() de la app: el TD avanzó lo que faltaba, si se sabía dónde iba el balón
    p.yd = j.k === 'td' ? (j.yd != null ? j.yd : sabe ? 50 - spot : null) : j.yd;
    if (!cambia && lado === 'O' && ['pase', 'corrida', 'sackr'].includes(j.k)) { if (j.yd == null) sabe = false; else spot = Math.max(1, Math.min(49, spot + j.yd)); }
    if (!cambia && lado === 'D' && (j.k === 'sack' || (j.k === 'bandera' && j.yd == null))) sabe = false;
    p.cruza = !cambia && lado === 'O' && p.sabe && sabe && !primera && p.spot < 25 && spot >= 25; if (p.cruza) primera = true;
    out.push(p);
    if (cambia) serie(lado === 'O' ? 'D' : 'O', j.k === 'int' || j.k === 'intn' ? j.en : undefined); else if (otra) serie(lado); else if (p.cruza) down = 1; else down = (down % 4) + 1;
  });
  return out;
}

// las series: cada una con sus jugadas, cómo acabó, sus yardas y el marcador al terminar. nom(id): el nombre de cada jugador
export function series(P, rival, nom) {
  const S = []; P.forEach((p) => { const s = S[p.ns] = S[p.ns] || { ns: p.ns, lado: p.lado, js: [], antes: p.antes }; s.js.push(p); s.marc = p.marc; });
  return S.filter(Boolean).map((s) => {
    const u = s.js[s.js.length - 1].j, O = s.lado === 'O', anoto = s.marc[0] !== s.antes[0] || s.marc[1] !== s.antes[1];
    const yd = O ? s.js.reduce((a, p) => a + (['pase', 'corrida', 'sackr', 'td'].includes(p.j.k) ? p.yd || 0 : 0), 0) : null;
    const fin = { td: [`TD de ${nom(u.id)}`, 1, u.id], int: ['INT lanzada', -1, u.qb], pick6c: [`Pick 6 de ${rival}`, -1, null], safetyc: ['Safety', -1, u.id],
      tdr: [`TD de ${rival}`, -1, null], intn: [`INT de ${nom(u.id)}`, 1, u.id], pick6: [`Pick 6 de ${nom(u.id)}`, 1, u.id], safety: [`Safety de ${nom(u.id)}`, 1, u.id] }[u.k] || ['Sin anotar', 0, O ? (s.js.slice().reverse().find((p) => p.j.id) || { j: {} }).j.id : null];
    return { ...s, yd, anoto, txt: fin[0], tono: fin[1], quien: fin[2], ult: u };
  });
}
