import { FieldValue } from 'firebase-admin/firestore';
import { defineBoolean, defineString } from 'firebase-functions/params';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { agendaPorDefecto, evaluarDisponibilidad, idOcupacion, type Agenda } from './logic/agenda.js';
import {
  ESTADOS_ABIERTOS, MODALIDADES, ROLES, TIPOS_ESTUDIO, normalizar, tokensBusqueda,
  type EstadoTurno, type Modalidad, type TurnoDoc,
} from './logic/dominio.js';
import { ahoraLocal, esFechaValida, esHoraValida, sumarDias, ZONA_HORARIA } from './logic/fechas.js';
import { REGION, db, dniValido, emailValido, exigirRol, llamante, telefonoValido, texto } from './comun.js';

/** Máximo de turnos futuros abiertos que un paciente puede tener reservados desde el portal. */
const MAX_TURNOS_ABIERTOS_PACIENTE = 5;

/**
 * Activa el envío de recordatorios por correo. Requiere instalar la extensión
 * "Trigger Email from Firestore" (lee la colección "mail").
 */
const RECORDATORIOS_EMAIL = defineBoolean('RECORDATORIOS_EMAIL', {
  default: false,
  description: 'Enviar recordatorios de turnos por correo (requiere la extensión Trigger Email)',
});

async function leerAgenda(medicoId: string): Promise<Agenda> {
  const snap = await db.doc(`agendas/${medicoId}`).get();
  return snap.exists ? { ...agendaPorDefecto(medicoId), ...(snap.data() as Partial<Agenda>) } : agendaPorDefecto(medicoId);
}

function validarFecha(valor: unknown): string {
  if (!esFechaValida(valor)) throw new HttpsError('invalid-argument', 'La fecha no es válida.');
  return valor;
}

/** Horarios libres de un profesional para un día. Lo usan el portal del paciente y la recepción. */
export const horariosDisponibles = onCall(async (req) => {
  const u = llamante(req);
  exigirRol(u, ROLES);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const medicoId = texto(d.medicoId, 'profesional', { max: 60 });
  const fecha = validarFecha(d.fecha);

  const [agenda, feriado, ocupadas] = await Promise.all([
    leerAgenda(medicoId),
    db.doc(`feriados/${fecha}`).get(),
    db.collection('ocupacion').where('medicoId', '==', medicoId).where('fecha', '==', fecha).get(),
  ]);
  return evaluarDisponibilidad({
    agenda,
    fecha,
    feriado: feriado.exists ? { motivo: String(feriado.data()!.motivo ?? 'Feriado') } : null,
    ocupadas: new Set(ocupadas.docs.map((o) => String(o.data().hora))),
    ahora: ahoraLocal(),
  });
});

/**
 * Reserva un turno. Todo ocurre en una transacción que bloquea el horario
 * (colección "ocupacion"), así dos personas nunca pueden reservar el mismo horario.
 */
export const reservarTurno = onCall(async (req) => {
  const u = llamante(req);
  exigirRol(u, ROLES);
  const d = (req.data ?? {}) as Record<string, unknown>;

  const medicoId = texto(d.medicoId, 'profesional', { max: 60 });
  const fecha = validarFecha(d.fecha);
  if (!esHoraValida(d.hora)) throw new HttpsError('invalid-argument', 'La hora no es válida.');
  const hora = d.hora;
  const motivo = texto(d.motivo, 'motivo', { max: 60 });
  if (!(TIPOS_ESTUDIO as readonly string[]).includes(motivo)) throw new HttpsError('invalid-argument', 'El estudio o motivo no es válido.');
  const modalidadPago = d.modalidadPago as Modalidad;
  if (!MODALIDADES.includes(modalidadPago)) throw new HttpsError('invalid-argument', 'La modalidad de pago no es válida.');
  const obraSocialNombre = modalidadPago === 'Particular'
    ? 'Particular'
    : texto(d.obraSocial, 'obra social', { max: 80 });

  let dni: string;
  if (u.rol === 'PACIENTE') {
    if (!u.pacienteId) throw new HttpsError('failed-precondition', 'Tu cuenta no tiene una ficha de paciente asociada.');
    dni = u.pacienteId;
  } else {
    dni = dniValido(d.pacienteDni);
    if (u.rol === 'MEDICO' && medicoId !== u.medicoId) {
      throw new HttpsError('permission-denied', 'Solo podés asignar turnos en tu propia agenda.');
    }
  }

  const medicoSnap = await db.doc(`medicos/${medicoId}`).get();
  if (!medicoSnap.exists || medicoSnap.data()!.activo === false) throw new HttpsError('not-found', 'El profesional no está disponible.');
  const medico = medicoSnap.data()!;
  const agenda = await leerAgenda(medicoId);
  const ahora = ahoraLocal();

  const usuarioSnap = await db.doc(`usuarios/${u.uid}`).get();
  const creadoPorNombre = String(usuarioSnap.data()?.nombre ?? 'Sin nombre');

  const pacRef = db.doc(`pacientes/${dni}`);
  const lockRef = db.doc(`ocupacion/${idOcupacion(medicoId, fecha, hora)}`);
  const turnoRef = db.collection('turnos').doc();

  await db.runTransaction(async (tx) => {
    const [pacSnap, lockSnap, feriadoSnap, abiertos] = await Promise.all([
      tx.get(pacRef),
      tx.get(lockRef),
      tx.get(db.doc(`feriados/${fecha}`)),
      tx.get(db.collection('turnos').where('pacienteId', '==', dni).where('fecha', '>=', ahora.fecha)),
    ]);

    // Paciente: existente, o alta en el momento si lo carga el personal.
    let paciente: Record<string, unknown>;
    if (pacSnap.exists) {
      paciente = pacSnap.data()!;
      const asignados = Array.isArray(paciente.medicosIds) ? (paciente.medicosIds as string[]) : [];
      // Un médico no puede ganar acceso a la historia de un paciente ajeno sacándole un turno: eso lo hace recepción.
      if (u.rol === 'MEDICO' && !asignados.includes(medicoId)) {
        throw new HttpsError('permission-denied', 'Ese paciente todavía no está asignado a vos. Pedile a recepción que le dé el turno.');
      }
      // El profesional del turno pasa a ver la ficha y la historia de este paciente.
      if (!asignados.includes(medicoId)) tx.update(pacRef, { medicosIds: FieldValue.arrayUnion(medicoId) });
    } else {
      if (u.rol === 'PACIENTE') throw new HttpsError('failed-precondition', 'No encontramos tu ficha de paciente.');
      const nuevo = (d.pacienteNuevo ?? null) as Record<string, unknown> | null;
      if (!nuevo) throw new HttpsError('not-found', 'No hay ningún paciente con ese DNI. Cargá sus datos para darlo de alta.');
      const nombre = texto(nuevo.nombre, 'nombre del paciente', { min: 3, max: 120 });
      paciente = {
        dni,
        nombre,
        nombreNormalizado: normalizar(nombre),
        tokens: tokensBusqueda(nombre, dni),
        telefono: telefonoValido(nuevo.telefono),
        email: emailValido(nuevo.email, true),
        obraSocial: obraSocialNombre,
        provincia: texto(nuevo.provincia, 'provincia', { max: 60 }),
        ciudad: texto(nuevo.ciudad, 'localidad', { min: 2, max: 80 }),
        barrio: texto(nuevo.barrio, 'barrio', { opcional: true, max: 80 }),
        nroAfiliado: '',
        fechaNacimiento: '',
        medicoCabeceraId: '',
        medicosIds: [medicoId],
        creadoEn: FieldValue.serverTimestamp(),
      };
      tx.create(pacRef, paciente);
    }

    const disp = evaluarDisponibilidad({
      agenda,
      fecha,
      feriado: feriadoSnap.exists ? { motivo: String(feriadoSnap.data()!.motivo ?? 'Feriado') } : null,
      ocupadas: lockSnap.exists ? new Set([hora]) : new Set(),
      ahora,
    });
    if (!disp.slots.find((s) => s.hora === hora && s.disponible)) {
      throw new HttpsError('failed-precondition', disp.motivo || 'Ese horario ya no está disponible. Elegí otro.');
    }

    if (u.rol === 'PACIENTE') {
      const cantAbiertos = abiertos.docs.filter((t) => ESTADOS_ABIERTOS.includes(t.data().estado as EstadoTurno)).length;
      if (cantAbiertos >= MAX_TURNOS_ABIERTOS_PACIENTE) {
        throw new HttpsError('resource-exhausted', `Ya tenés ${cantAbiertos} turnos pendientes. Cancelá alguno o comunicate con recepción.`);
      }
    }

    const turno: TurnoDoc = {
      pacienteId: dni,
      pacienteUid: (paciente.uid as string) ?? null,
      pacienteNombre: String(paciente.nombre),
      pacienteDni: dni,
      pacienteTelefono: String(paciente.telefono ?? ''),
      pacienteEmail: String(paciente.email ?? ''),
      medicoId,
      medicoNombre: String(medico.nombre),
      especialidad: String(medico.especialidad ?? ''),
      fecha,
      hora,
      motivo,
      modalidadPago,
      obraSocialNombre,
      arancel: modalidadPago === 'Particular' ? Number(medico.valorConsulta) || 0 : 0,
      estado: 'PENDIENTE',
      creadoPorUid: u.uid,
      creadoPorNombre,
      creadoPorRol: u.rol,
      busqueda: `${normalizar(String(paciente.nombre))} ${dni}`,
      // Si el turno es para hoy o mañana, ya no hace falta el recordatorio de 24 hs.
      recordatorio24hEnviado: fecha <= sumarDias(ahora.fecha, 1),
    };
    tx.create(turnoRef, { ...turno, creadoEn: FieldValue.serverTimestamp() });
    tx.create(lockRef, { turnoId: turnoRef.id, medicoId, fecha, hora, creadoEn: FieldValue.serverTimestamp() });
  });

  return { ok: true, id: turnoRef.id };
});

/**
 * Los disparadores de Firestore deben correr en la misma región que la base de datos
 * (Consola de Firebase → Firestore → pestaña Uso/Ubicación). Se pide al hacer el deploy.
 */
const REGION_FIRESTORE = defineString('REGION_FIRESTORE', {
  description: 'Región de tu base Firestore, por ej. us-central1 (si es nam5), southamerica-east1, etc.',
});

/** Al cancelar un turno se libera el horario. Además, todo cambio de estado queda auditado. */
export const alActualizarTurno = onDocumentUpdated({ document: 'turnos/{turnoId}', region: REGION_FIRESTORE }, async (event) => {
  const antes = event.data?.before.data();
  const despues = event.data?.after.data();
  if (!antes || !despues || antes.estado === despues.estado) return;

  if (despues.estado === 'CANCELADO') {
    const lockRef = db.doc(`ocupacion/${idOcupacion(despues.medicoId, despues.fecha, despues.hora)}`);
    await db.runTransaction(async (tx) => {
      const lock = await tx.get(lockRef);
      if (lock.exists && lock.data()!.turnoId === event.params.turnoId) tx.delete(lockRef);
    });
  }
  await db.collection('auditoria').add({
    tipo: 'CAMBIO_ESTADO_TURNO',
    turnoId: event.params.turnoId,
    de: antes.estado,
    a: despues.estado,
    porUid: despues.actualizadoPor ?? null,
    en: FieldValue.serverTimestamp(),
  });
});

/** Cada hora: recordatorio por correo a quienes tienen turno mañana. */
export const recordatoriosTurnos = onSchedule(
  { schedule: 'every 60 minutes', timeZone: ZONA_HORARIA, region: REGION },
  async () => {
    if (!RECORDATORIOS_EMAIL.value()) return;
    const manana = sumarDias(ahoraLocal().fecha, 1);
    const snap = await db.collection('turnos').where('fecha', '==', manana).get();
    const batch = db.batch();
    let n = 0;
    for (const doc of snap.docs) {
      const t = doc.data() as TurnoDoc;
      if (t.recordatorio24hEnviado || !ESTADOS_ABIERTOS.includes(t.estado) || !t.pacienteEmail) continue;
      batch.set(db.collection('mail').doc(), {
        to: t.pacienteEmail,
        message: {
          subject: `Recordatorio: tenés turno mañana a las ${t.hora} hs`,
          text:
            `Hola ${t.pacienteNombre}, te recordamos tu turno de ${t.motivo} con ${t.medicoNombre} ` +
            `mañana a las ${t.hora} hs en CEMECARD, Centro Médico Cardiológico (Jujuy 364, Formosa Capital).\n\n` +
            'Si no podés asistir, cancelalo desde tu portal para liberar el horario.',
        },
      });
      batch.update(doc.ref, { recordatorio24hEnviado: true });
      if (++n >= 200) break;
    }
    if (n > 0) await batch.commit();
  },
);
