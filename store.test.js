// Pruebas de la lógica de negocio (store.js). Ejecutar: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

// Carga datos.js + store.js en un contexto aislado (sin navegador) y reinicia la semilla.
function cargar() {
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['datos.js', 'store.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
  ctx.MX.seed();
  return ctx.MX;
}
const cita = (MX, id) => MX.S.citas.find(c => c.id === id);
const citaDe = (MX, fid) => MX.S.citas.find(c => c.fid === fid);

// CP-01 · ACEPTACIÓN · HU "resolver bloqueo con citas afectadas" (RF-05 / RN-06 / AC-03)
test('CP-01: un bloqueo con citas afectadas solo se aplica cuando ya no quedan citas activas', () => {
  const MX = cargar();
  const r = MX.bloquear('P3', '2026-11-24', '10:00', '11:00', 'Capacitación', 'Profesional');
  assert.strictEqual(r.ok, false);                       // no se aplica automáticamente (RN-06)
  const bl = MX.S.bloqueos[0];
  assert.strictEqual(bl.estado, 'En revisión');

  const intento = MX.resolverBloqueo(bl, 'aplicar', 'Recepción');
  assert.strictEqual(intento.ok, false);                 // aún hay una cita activa afectada
  assert.strictEqual(bl.estado, 'En revisión');

  const afectada = citaDe(MX, 'P3|2026-11-24|10:00');
  assert.strictEqual(MX.cambiarEstado(afectada, 'Cancelada', 'Recepción').ok, true);
  const ok = MX.resolverBloqueo(bl, 'aplicar', 'Recepción');
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(bl.estado, 'Aplicado');
  assert.strictEqual(MX.S.franjas['P3|2026-11-24|10:00'], 'bloqueada');
  assert.ok(MX.S.bitacora.some(b => b.accion.startsWith('Aplicar bloqueo')));   // RN-02
});

// CP-02 · NEGATIVO · rechazar el bloqueo conserva las citas; un bloqueo resuelto no se reabre
test('CP-02: rechazar un bloqueo conserva la cita y no permite resolverlo dos veces', () => {
  const MX = cargar();
  MX.bloquear('P3', '2026-11-24', '10:00', '11:00', 'Capacitación', 'Profesional');
  const bl = MX.S.bloqueos[0];
  assert.strictEqual(MX.resolverBloqueo(bl, 'rechazar', 'Recepción').ok, true);
  assert.strictEqual(bl.estado, 'Rechazado');
  assert.strictEqual(citaDe(MX, 'P3|2026-11-24|10:00').estado, 'Programada');
  assert.strictEqual(MX.S.franjas['P3|2026-11-24|10:00'], 'ocupada');
  assert.ok(MX.S.bitacora.some(b => b.accion.startsWith('Rechazar bloqueo')));
  assert.strictEqual(MX.resolverBloqueo(bl, 'aplicar', 'Recepción').ok, false);   // ya resuelto
  assert.strictEqual(MX.resolverBloqueo(bl, 'otra', 'Recepción').ok, false);
});

// CP-03 · REGRESIÓN · reglas ya existentes de la Práctica 3 siguen operativas
test('CP-03: regresión de RN-11, RN-07 y RN-05', () => {
  const MX = cargar();
  // RN-11: franja ocupada -> conflicto
  const r1 = MX.reservar('P3|2026-11-24|10:00', { nombre: 'X', mat: '1', contacto: '' }, 'Autoservicio', 'Paciente');
  assert.strictEqual(r1.ok, false);
  // RN-07: Atendida -> Programada es inválida
  const atendida = citaDe(MX, 'P1|2026-11-23|09:00');
  assert.strictEqual(MX.cambiarEstado(atendida, 'Programada', 'Recepción').ok, false);
  // RN-05: dentro de 24 h no se reprograma
  const hoy = citaDe(MX, 'P2|2026-11-23|10:00');
  assert.strictEqual(MX.reprogramar(hoy, 'P2|2026-11-25|09:00', 'Recepción').ok, false);
});

// CP-04 · FRONTERA / DEFECTO · reprogramar no debe crear traslape del paciente (E4)
test('CP-04: reprogramar rechaza una franja que se traslapa con otra cita activa del paciente (E4)', () => {
  const MX = cargar();
  const sara = citaDe(MX, 'P2|2026-11-24|09:00');                       // mat 202511006
  assert.strictEqual(MX.reservar('P1|2026-11-26|09:30', { nombre: 'Sara Vega', mat: '202511006', contacto: '' }, 'Ventanilla', 'Recepción').ok, true);
  const r = MX.reprogramar(sara, 'P2|2026-11-26|09:30', 'Recepción');   // mismo día y hora que su otra cita
  assert.strictEqual(r.ok, false);
  assert.strictEqual(sara.fid, 'P2|2026-11-24|09:00');                  // la cita no cambió
});

// CP-06 · ACEPTACIÓN · HU-10 · cancelar y reprogramar exigen motivo y lo dejan en la bitácora (RF-07 / RN-02)
test('CP-06: cancelar y reprogramar exigen motivo y quedan registrados', () => {
  const MX = cargar();
  const c = citaDe(MX, 'P3|2026-11-24|10:00');
  assert.strictEqual(MX.cancelar(c, '   ', 'Recepción').ok, false);          // sin motivo no se cancela
  assert.strictEqual(c.estado, 'Programada');
  assert.strictEqual(MX.cancelar(c, 'El paciente avisó que no asistirá', 'Recepción').ok, true);
  assert.strictEqual(c.estado, 'Cancelada');
  assert.strictEqual(MX.S.franjas['P3|2026-11-24|10:00'], 'libre');           // la franja se libera
  assert.ok(MX.S.bitacora.some(b => b.ent === c.id && b.accion.includes('El paciente avisó') && b.autor === 'Recepción'));

  const s = citaDe(MX, 'P2|2026-11-24|09:00');
  assert.strictEqual(MX.reprogramar(s, 'P2|2026-11-25|09:00', 'Recepción', '').ok, false);   // motivo vacío
  assert.strictEqual(s.fid, 'P2|2026-11-24|09:00');
  assert.strictEqual(MX.reprogramar(s, 'P2|2026-11-25|09:00', 'Recepción', 'Cruce con clase').ok, true);
  assert.ok(MX.S.bitacora.some(b => b.ent === s.id && b.accion.includes('Cruce con clase')));
});

// CP-07 · ACEPTACIÓN · HU-11 · filtros combinados y búsqueda en Citas
test('CP-07: filtros por estado, profesional y fecha, y búsqueda por texto', () => {
  const MX = cargar(); const L = MX.S.citas;
  assert.strictEqual(MX.filtrarCitas(L, {}).length, 8);
  assert.strictEqual(MX.filtrarCitas(L, { estado: 'Todas', prof: 'Todos', fecha: 'Todas', q: '' }).length, 8);
  assert.strictEqual(MX.filtrarCitas(L, { estado: 'Programada' }).length, 3);
  assert.strictEqual(MX.filtrarCitas(L, { prof: 'P1' }).length, 3);
  assert.strictEqual(MX.filtrarCitas(L, { fecha: '2026-11-24' }).length, 2);
  assert.strictEqual(MX.filtrarCitas(L, { prof: 'P1', estado: 'No presentada' }).length, 2);   // combinados
  assert.strictEqual(MX.filtrarCitas(L, { q: 'rojas' }).length, 1);                            // sin distinguir mayúsculas
  assert.strictEqual(MX.filtrarCitas(L, { q: '202511004' }).length, 1);                        // por matrícula
  assert.strictEqual(MX.filtrarCitas(L, { q: 'zzz' }).length, 0);                              // sin resultados
});

// CP-08 · ACEPTACIÓN / FRONTERA · HU-05 · ausentismo y utilización (RF-14)
test('CP-08: indicadores de demanda, ausentismo y utilización', () => {
  const MX = cargar();
  let i = MX.indicadores();
  assert.strictEqual(i.total, 8);
  assert.strictEqual(i.atendidas, 1);
  assert.strictEqual(i.noPresentadas, 2);
  assert.strictEqual(i.ausentismo, 66.7);          // 2 / (1 + 2)
  assert.strictEqual(i.ocupadas, 8);
  assert.strictEqual(i.disponibles, 120);
  assert.strictEqual(i.utilizacion, 6.7);          // 8 / 120
  MX.cancelar(citaDe(MX, 'P3|2026-11-24|10:00'), 'prueba', 'Recepción');
  i = MX.indicadores();
  assert.strictEqual(i.canceladas, 1);
  assert.strictEqual(i.ocupadas, 7);
  MX.bloquear('P4', '2026-11-26', '09:00', '10:00', 'Capacitación', 'Profesional');   // bloquea 2 franjas libres
  assert.strictEqual(MX.indicadores().disponibles, 118);                               // las bloqueadas no cuentan
  MX.seed(); MX.S.citas = [];                                                          // sin citas: no divide entre 0
  assert.strictEqual(MX.indicadores().ausentismo, 0);
});
