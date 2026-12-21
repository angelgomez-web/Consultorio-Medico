import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { agendaPorDefecto, type Agenda } from './logic/agenda.js';
import { ROLES_PERSONAL } from './logic/dominio.js';
import { calcularEstadisticas, periodoAnterior, type TurnoParaEstadistica } from './logic/estadisticas.js';
import { ahoraLocal, diasEntre, esFechaValida } from './logic/fechas.js';
import { calcularGeografia, type UbicacionPaciente } from './logic/ubicacion.js';
import { db, exigirRol, llamante } from './comun.js';

/**
 * Estadísticas de un período. Se calculan en el servidor para no enviar al navegador
 * los datos de cada paciente: solo viajan los números ya agrupados.
 * Un médico ve solo sus propias estadísticas.
 */
export const estadisticas = onCall({ memory: '512MiB', timeoutSeconds: 60 }, async (req) => {
  const u = llamante(req);
  exigirRol(u, ROLES_PERSONAL);
  const d = (req.data ?? {}) as Record<string, unknown>;
  if (!esFechaValida(d.desde) || !esFechaValida(d.hasta) || d.desde > d.hasta) {
    throw new HttpsError('invalid-argument', 'El período no es válido.');
  }
  const desde = d.desde;
  const hasta = d.hasta;
  if (diasEntre(desde, hasta) > 366) throw new HttpsError('invalid-argument', 'El período puede ser de hasta un año.');

  let medicoId = typeof d.medicoId === 'string' && d.medicoId ? d.medicoId : null;
  if (u.rol === 'MEDICO') medicoId = u.medicoId;
  if (u.rol === 'MEDICO' && !medicoId) throw new HttpsError('failed-precondition', 'Tu usuario no está vinculado a un profesional.');

  const ant = periodoAnterior(desde, hasta);
  let q = db.collection('turnos').where('fecha', '>=', ant.desde).where('fecha', '<=', hasta);
  if (medicoId) q = q.where('medicoId', '==', medicoId);

  const campos = ['fecha', 'hora', 'estado', 'medicoId', 'motivo', 'modalidadPago', 'obraSocialNombre', 'arancel', 'creadoPorRol', 'pacienteId'];
  const [turnosSnap, medicosSnap, agendasSnap, feriadosSnap, pendientesSnap] = await Promise.all([
    q.select(...campos).get(),
    db.collection('medicos').get(),
    db.collection('agendas').get(),
    db.collection('feriados').get(),
    db.collection('estudios').where('estado', 'in', ['INDICADO', 'REALIZADO']).count().get(),
  ]);

  const todos = turnosSnap.docs.map((x) => x.data() as TurnoParaEstadistica);
  const medicos = medicosSnap.docs
    .filter((m) => m.data().activo !== false && (!medicoId || m.id === medicoId))
    .map((m) => ({ id: m.id, nombre: String(m.data().nombre) }));
  const agendas = new Map<string, Agenda>();
  for (const m of medicos) agendas.set(m.id, agendaPorDefecto(m.id));
  agendasSnap.docs.forEach((a) => {
    if (agendas.has(a.id)) agendas.set(a.id, { ...agendaPorDefecto(a.id), ...(a.data() as Partial<Agenda>) });
  });

  // ¿De dónde son? Pacientes distintos con turnos (no cancelados) en el período.
  const idsPacientes = [...new Set(todos.filter((t) => t.fecha >= desde && t.estado !== 'CANCELADO' && t.pacienteId).map((t) => t.pacienteId))];
  const ubicaciones: UbicacionPaciente[] = [];
  for (let i = 0; i < idsPacientes.length; i += 300) {
    const refs = idsPacientes.slice(i, i + 300).map((id) => db.doc(`pacientes/${id}`));
    const docs = await db.getAll(...refs, { fieldMask: ['ciudad', 'barrio', 'provincia'] });
    for (const doc of docs) ubicaciones.push((doc.data() ?? {}) as UbicacionPaciente);
  }

  const resultado = calcularEstadisticas({
    turnos: todos.filter((t) => t.fecha >= desde),
    turnosAnteriores: todos.filter((t) => t.fecha < desde),
    medicos,
    agendas,
    feriados: new Set(feriadosSnap.docs.map((f) => f.id)),
    desde,
    hasta,
    hoy: ahoraLocal().fecha,
  });
  return { ...resultado, geografia: calcularGeografia(ubicaciones), estudiosPendientes: pendientesSnap.data().count, alcance: medicoId ? 'medico' : 'clinica' };
});
