import { FieldValue } from 'firebase-admin/firestore';
import { onCall } from 'firebase-functions/v2/https';
import { agendaPorDefecto, type Agenda } from './logic/agenda.js';
import { db, exigirRol, llamante } from './comun.js';

/**
 * Profesionales con los que arranca el sistema. Por ahora la Dra. Sosa es la única cardióloga.
 * El id 'sosa' es el que usa la web (DRA_SOSA.medicoId) para "Sacar turno con la Dra. Sosa".
 * Consultorio y valor de consulta: a confirmar por la clínica (se editan desde Equipo).
 */
const MEDICOS_INICIALES: {
  id: string; nombre: string; especialidad: string; matricula: string; consultorio: string; valorConsulta: number; agenda?: Partial<Agenda>;
}[] = [
  {
    id: 'sosa',
    nombre: 'Dra. Gladys Haydee Sosa',
    especialidad: 'Cardiología',
    matricula: 'M.N. 67843 · M.P. 527',
    consultorio: 'Consultorio 1',
    valorConsulta: 18000,
    // Lunes a jueves 08–12 y 17–21 hs; viernes 08–12 y 17–18 hs.
    agenda: {
      diasSemana: [1, 2, 3, 4, 5],
      manana: true, mananaInicio: '08:00', mananaFin: '12:00',
      tarde: true, tardeInicio: '17:00', tardeFin: '21:00',
      franjasPorDia: {
        '5': { manana: true, mananaInicio: '08:00', mananaFin: '12:00', tarde: true, tardeInicio: '17:00', tardeFin: '18:00' },
      },
    },
  },
];

const FERIADOS_INICIALES = [
  { fecha: '2026-12-25', motivo: 'Navidad (Feriado Nacional)' },
  { fecha: '2027-01-01', motivo: 'Año Nuevo (Feriado Nacional)' },
];

/**
 * Carga los profesionales, sus horarios por defecto y los feriados iniciales,
 * solo si todavía no hay ninguno. Lo usa el administrador una vez al empezar.
 */
export const sembrarDatosIniciales = onCall(async (req) => {
  const u = llamante(req);
  exigirRol(u, ['ADMIN']);
  const [medicos, feriados] = await Promise.all([
    db.collection('medicos').limit(1).get(),
    db.collection('feriados').limit(1).get(),
  ]);
  const batch = db.batch();
  let medicosCreados = 0;
  let feriadosCreados = 0;
  if (medicos.empty) {
    for (const { id, agenda, ...m } of MEDICOS_INICIALES) {
      batch.set(db.doc(`medicos/${id}`), { ...m, uid: null, activo: true });
      batch.set(db.doc(`agendas/${id}`), { ...agendaPorDefecto(id), ...agenda, medicoId: id });
      medicosCreados++;
    }
  }
  if (feriados.empty) {
    for (const f of FERIADOS_INICIALES) {
      batch.set(db.doc(`feriados/${f.fecha}`), f);
      feriadosCreados++;
    }
  }
  await batch.commit();
  return { medicosCreados, feriadosCreados };
});

/**
 * Recalcula qué profesionales atienden a cada paciente (pacientes.medicosIds) a partir de sus turnos
 * no cancelados, y copia esa lista a sus estudios. Solo agrega: nunca le quita a un médico un paciente
 * que recepción le asignó a mano. Sirve para datos cargados antes de existir las asignaciones.
 */
export const recalcularAsignaciones = onCall({ timeoutSeconds: 300 }, async (req) => {
  const u = llamante(req);
  exigirRol(u, ['ADMIN']);
  const turnos = await db.collection('turnos').select('pacienteId', 'medicoId', 'estado').get();
  const porPaciente = new Map<string, Set<string>>();
  for (const t of turnos.docs) {
    const { pacienteId, medicoId, estado } = t.data() as { pacienteId?: string; medicoId?: string; estado?: string };
    if (!pacienteId || !medicoId || estado === 'CANCELADO') continue;
    if (!porPaciente.has(pacienteId)) porPaciente.set(pacienteId, new Set());
    porPaciente.get(pacienteId)!.add(medicoId);
  }

  const writer = db.bulkWriter();
  let pacientes = 0;
  for (const [dni, ids] of porPaciente) {
    const ref = db.doc(`pacientes/${dni}`);
    if (!(await ref.get()).exists) continue;
    writer.update(ref, { medicosIds: FieldValue.arrayUnion(...ids) });
    pacientes++;
  }
  await writer.flush();

  // Estudios: misma lista que su paciente (para que cada médico vea los estudios de sus pacientes)
  const fichas = await db.collection('pacientes').select('medicosIds').get();
  const asignados = new Map(fichas.docs.map((p) => [p.id, (p.data().medicosIds as string[] | undefined) ?? []]));
  const estudios = await db.collection('estudios').select('pacienteId').get();
  let estudiosActualizados = 0;
  for (const e of estudios.docs) {
    const ids = asignados.get(String(e.data().pacienteId));
    if (!ids) continue;
    writer.update(e.ref, { medicosIds: ids });
    estudiosActualizados++;
  }
  await writer.close();
  return { pacientes, estudios: estudiosActualizados };
});
