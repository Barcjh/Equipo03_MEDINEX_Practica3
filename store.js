window.MX = window.MX || {};
// Estado en memoria + reglas de negocio del SRS (RN-01, RN-02, RN-05, RN-06, RN-07, RN-11).
MX.fp = fid => { const [p, f, h] = fid.split('|'); return { p, f, h }; };
MX.activa = c => c.estado === 'Programada' || c.estado === 'Confirmada';
MX.prof = id => MX.profesionales.find(p => p.id === id);
MX.log = (accion, ent, autor) =>
  MX.S.bitacora.unshift({ t: new Date().toLocaleString('es-MX'), autor, accion, ent }); // RN-02 / RF-11

MX.seed = () => {
  const S = MX.S = { rol: null, prof: 'P3', franjas: {}, citas: [], bloqueos: [], bitacora: [], seq: 1040 };
  MX.profesionales.forEach(p => MX.fechas.forEach(f => MX.horas.forEach(h => S.franjas[[p.id, f, h].join('|')] = 'libre')));
  MX.semilla.forEach(s => MX.addCita(s[0] + '|' + s[1] + '|' + s[2], { nombre: s[3], mat: s[4], contacto: 'demo@correo.mx' }, s[6], s[5], 'Sistema (demo)'));
  S.bitacora = [];
};
MX.addCita = (fid, d, canal, estado, autor) => {
  const S = MX.S, c = { id: '#' + (++S.seq), fid, pac: d.nombre, mat: d.mat, contacto: d.contacto || '', canal, estado };
  S.citas.push(c); S.franjas[fid] = 'ocupada';
  MX.log('Crear cita (' + estado + ')', c.id, autor);
  return c;
};
// Traslape del paciente (E4): otra cita activa de la misma matrícula en la misma fecha y hora
MX.traslapa = (mat, fid, excluir) => { const y = MX.fp(fid);
  return MX.S.citas.some(c => c !== excluir && MX.activa(c) && c.mat === mat && MX.fp(c.fid).f === y.f && MX.fp(c.fid).h === y.h); };
// RF-03/RF-09: reserva "atómica" simulada; RN-11 conflicto; E4 traslape del paciente
MX.reservar = (fid, d, canal, autor) => {
  const S = MX.S, x = MX.fp(fid);
  if (S.franjas[fid] !== 'libre') return { ok: false, msg: 'Conflicto de disponibilidad: la franja ya fue tomada por otra solicitud (RN-11).' };
  if (MX.traslapa(d.mat, fid))
    return { ok: false, msg: 'El paciente ya tiene una cita activa que se traslapa con esta franja (E4).' };
  const c = MX.addCita(fid, d, canal, 'Programada', autor);
  MX.log('Notificación de confirmación (simulada)', c.id, 'Sistema'); // RF-10
  return { ok: true, msg: 'Cita ' + c.id + ' registrada en estado Programada.' };
};
MX.perm = { 'Programada': ['Confirmada', 'Cancelada'], 'Confirmada': ['Atendida', 'No presentada', 'Cancelada'], 'Atendida': [], 'No presentada': [], 'Cancelada': [] };
MX.cambiarEstado = (c, n, autor) => {            // RF-08 / RN-07
  const ok = MX.perm[c.estado];
  if (!ok.includes(n)) return { ok: false, msg: 'Transición no válida de «' + c.estado + '» a «' + n + '». Permitidas: ' + (ok.join(', ') || 'ninguna (estado final)') + ' (RN-07).' };
  if (n === 'Cancelada') MX.S.franjas[c.fid] = 'libre';
  MX.log('Estado ' + c.estado + ' → ' + n, c.id, autor);
  c.estado = n;
  return { ok: true, msg: 'Estado actualizado a ' + n + '.' };
};
MX.reprogramar = (c, nf, autor, motivo) => {      // RF-06 / RN-05 (ventana 24 h = SUP-01); HU-10: motivo
  const S = MX.S, o = MX.fp(c.fid);
  if (motivo !== undefined && !String(motivo).trim()) return { ok: false, msg: 'El motivo de la reprogramación es obligatorio.' };
  if (!MX.activa(c)) return { ok: false, msg: 'Solo se reprograman citas Programadas o Confirmadas.' };
  if (new Date(o.f + 'T' + o.h) - MX.ahora < 864e5) return { ok: false, msg: 'Fuera de la ventana de reprogramación: se requieren 24 h de anticipación (RN-05).' };
  if (!nf || S.franjas[nf] !== 'libre') return { ok: false, msg: 'Seleccione una franja disponible.' };
  if (MX.traslapa(c.mat, nf, c)) return { ok: false, msg: 'El paciente ya tiene otra cita activa que se traslapa con esa franja (E4).' };
  S.franjas[c.fid] = 'libre'; S.franjas[nf] = 'ocupada';
  MX.log('Reprogramar ' + c.fid + ' → ' + nf + (motivo ? ' · Motivo: ' + String(motivo).trim() : ''), c.id, autor);
  c.fid = nf;
  return { ok: true, msg: 'Cita reprogramada.' };
};
MX.afectadas = b => MX.S.citas.filter(c => { const x = MX.fp(c.fid); return MX.activa(c) && x.p === b.p && x.f === b.f && x.h >= b.a && x.h < b.b; });
MX.aplicarBloqueo = (bl, autor) => {
  Object.keys(MX.S.franjas).forEach(k => {
    const x = MX.fp(k);
    if (x.p === bl.p && x.f === bl.f && x.h >= bl.a && x.h < bl.b && MX.S.franjas[k] === 'libre') MX.S.franjas[k] = 'bloqueada';
  });
  bl.estado = 'Aplicado';
  MX.log('Aplicar bloqueo (' + bl.motivo + ')', 'B' + bl.id, autor);
};
MX.bloquear = (p, f, a, b, motivo, autor) => {   // RF-05 / RN-06
  const S = MX.S;
  if (a >= b) return { ok: false, msg: 'La hora final debe ser posterior a la inicial.' };
  if (!motivo.trim()) return { ok: false, msg: 'El motivo del bloqueo es obligatorio.' };
  const bl = { id: S.bloqueos.length + 1, p, f, a, b, motivo: motivo.trim(), estado: 'En revisión' };
  S.bloqueos.push(bl);
  MX.log('Solicitar bloqueo', 'B' + bl.id, autor);
  const n = MX.afectadas(bl).length;
  if (n) {
    MX.log('Notificar a Recepción: ' + n + ' cita(s) afectada(s)', 'B' + bl.id, 'Sistema');
    return { ok: false, msg: 'Este horario tiene ' + n + ' cita(s) programada(s). El bloqueo no se aplica automáticamente; se envió a Recepción/Coordinación para resolverlo (RN-06).' };
  }
  MX.aplicarBloqueo(bl, autor);
  return { ok: true, msg: 'Bloqueo aplicado y reflejado en la disponibilidad.' };
};

// HU-bloqueo · RN-06 / DEC-01: resolución manual de un bloqueo con citas afectadas
MX.resolverBloqueo = (bl, accion, autor) => {
  if (bl.estado !== 'En revisión') return { ok: false, msg: 'El bloqueo ya fue resuelto (estado: ' + bl.estado + ').' };
  if (accion === 'rechazar') {
    bl.estado = 'Rechazado';
    MX.log('Rechazar bloqueo (' + bl.motivo + ')', 'B' + bl.id, autor);
    return { ok: true, msg: 'Bloqueo rechazado; las citas se conservan.' };
  }
  if (accion === 'aplicar') {
    const n = MX.afectadas(bl).length;
    if (n) return { ok: false, msg: 'Aún hay ' + n + ' cita(s) activa(s) en el rango: cancélalas o reprográmalas antes de aplicar el bloqueo (RN-06).' };
    MX.aplicarBloqueo(bl, autor);
    return { ok: true, msg: 'Bloqueo aplicado tras resolver las citas afectadas.' };
  }
  return { ok: false, msg: 'Acción no reconocida.' };
};

// HU-10 · RF-07 / RN-02: cancelar exige motivo y lo registra en la bitácora (quién, cuándo y por qué)
MX.cancelar = (c, motivo, autor) => {
  if (!motivo || !motivo.trim()) return { ok: false, msg: 'El motivo de la cancelación es obligatorio (RF-07).' };
  const r = MX.cambiarEstado(c, 'Cancelada', autor);            // reutiliza RN-07 y libera la franja
  if (!r.ok) return r;
  c.motivo = motivo.trim();
  MX.log('Motivo de cancelación: ' + c.motivo, c.id, autor);
  return { ok: true, msg: 'Cita cancelada. Motivo registrado en la bitácora.' };
};

// HU-11: filtros combinados y búsqueda de citas (función pura; no modifica el estado)
MX.filtrarCitas = (lista, f = {}) => {
  const q = (f.q || '').trim().toLowerCase();
  return lista.filter(c => { const x = MX.fp(c.fid);
    return (!f.estado || f.estado === 'Todas' || c.estado === f.estado)
      && (!f.prof || f.prof === 'Todos' || x.p === f.prof)
      && (!f.fecha || f.fecha === 'Todas' || x.f === f.fecha)
      && (!q || c.pac.toLowerCase().includes(q) || c.mat.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)); });
};

// HU-05 · RF-14: demanda, ausentismo y utilización (agregados, sin datos personales)
MX.indicadores = () => {
  const S = MX.S, n = e => S.citas.filter(c => c.estado === e).length, r1 = x => Math.round(x * 10) / 10;
  const atendidas = n('Atendida'), noPresentadas = n('No presentada');
  const fr = Object.values(S.franjas), ocupadas = fr.filter(v => v === 'ocupada').length, disponibles = fr.filter(v => v !== 'bloqueada').length;
  return {
    total: S.citas.length, atendidas, noPresentadas, canceladas: n('Cancelada'),
    ausentismo: atendidas + noPresentadas ? r1(100 * noPresentadas / (atendidas + noPresentadas)) : 0,
    ocupadas, disponibles, utilizacion: disponibles ? r1(100 * ocupadas / disponibles) : 0,
    porProfesional: MX.profesionales.map(p => ({ nombre: p.nombre, n: S.citas.filter(c => MX.fp(c.fid).p === p.id).length }))
  };
};
