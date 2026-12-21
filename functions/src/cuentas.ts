import { FieldValue } from 'firebase-admin/firestore';
import { defineString } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { agendaPorDefecto } from './logic/agenda.js';
import { normalizar, tokensBusqueda, type Rol } from './logic/dominio.js';
import { auth, db, dniValido, emailValido, exigirRol, fotoValida, llamante, telefonoValido, texto } from './comun.js';

/**
 * Correo de quien será el primer Administrador. Se pide al hacer el deploy
 * (queda guardado en functions/.env.<proyecto>, que no se sube a git).
 */
const ADMIN_INICIAL_EMAIL = defineString('ADMIN_INICIAL_EMAIL', {
  description: 'Correo de la persona que será el primer Administrador del sistema',
});

/** Copia el uid del paciente en sus turnos, estudios y documentos ya existentes. */
async function vincularRegistrosExistentes(dni: string, uid: string): Promise<void> {
  const writer = db.bulkWriter();
  for (const coleccion of ['turnos', 'estudios', 'documentos']) {
    const snap = await db.collection(coleccion).where('pacienteId', '==', dni).get();
    snap.docs.forEach((d) => writer.update(d.ref, { pacienteUid: uid }));
  }
  await writer.close();
}

/**
 * Completa el alta de un paciente que ya creó su cuenta (email y contraseña) y verificó su correo.
 * Crea su ficha, o la vincula si la clínica ya lo tenía cargado con el mismo DNI y correo.
 */
export const registrarPaciente = onCall(async (req) => {
  const u = llamante(req);
  if (u.rol) throw new HttpsError('already-exists', 'Tu cuenta ya está registrada.');
  if (!u.email || !u.emailVerificado) {
    throw new HttpsError('failed-precondition', 'Primero confirmá tu correo con el enlace que te enviamos.');
  }
  const d = (req.data ?? {}) as Record<string, unknown>;
  const dni = dniValido(d.dni);
  const nombre = texto(d.nombre, 'nombre', { min: 3, max: 120 });
  const telefono = telefonoValido(d.telefono);
  const obraSocial = texto(d.obraSocial, 'obraSocial', { opcional: true, max: 80 }) || 'Particular';
  const nroAfiliado = texto(d.nroAfiliado, 'nroAfiliado', { opcional: true, max: 40 });
  const medicoCabeceraId = texto(d.medicoCabeceraId, 'medicoCabeceraId', { opcional: true, max: 60 });
  const fotoPerfil = fotoValida(d.fotoPerfil);
  const provincia = texto(d.provincia, 'provincia', { max: 60 });
  const ciudad = texto(d.ciudad, 'localidad', { min: 2, max: 80 });
  const barrio = texto(d.barrio, 'barrio', { opcional: true, max: 80 });
  const email = u.email;

  const pacRef = db.doc(`pacientes/${dni}`);
  const usuarioRef = db.doc(`usuarios/${u.uid}`);
  let vinculado = false;

  await db.runTransaction(async (tx) => {
    const pac = await tx.get(pacRef);
    if (pac.exists) {
      const datos = pac.data()!;
      if (datos.uid && datos.uid !== u.uid) {
        throw new HttpsError('already-exists', 'Ya existe una cuenta del portal para ese DNI. Si no la creaste vos, comunicate con recepción.');
      }
      // Solo vinculamos si el correo cargado por la clínica coincide: evita que alguien
      // que conoce un DNI ajeno acceda a la información de otra persona.
      if (!datos.email || String(datos.email).toLowerCase() !== email) {
        throw new HttpsError(
          'failed-precondition',
          'Ese DNI ya está registrado en la clínica con otro correo (o sin correo). Pedile a recepción que cargue tu correo actual y volvé a intentarlo.',
        );
      }
      vinculado = true;
      tx.update(pacRef, {
        uid: u.uid,
        telefono: datos.telefono || telefono,
        obraSocial: datos.obraSocial && datos.obraSocial !== 'Particular' ? datos.obraSocial : obraSocial,
        nroAfiliado: datos.nroAfiliado || nroAfiliado,
        medicoCabeceraId: datos.medicoCabeceraId || medicoCabeceraId,
        ...(medicoCabeceraId ? { medicosIds: FieldValue.arrayUnion(medicoCabeceraId) } : {}),
        provincia: datos.provincia || provincia,
        ciudad: datos.ciudad || ciudad,
        barrio: datos.barrio || barrio,
        actualizadoEn: FieldValue.serverTimestamp(),
      });
    } else {
      tx.create(pacRef, {
        dni,
        nombre,
        nombreNormalizado: normalizar(nombre),
        tokens: tokensBusqueda(nombre, dni),
        telefono,
        email,
        obraSocial,
        nroAfiliado,
        medicoCabeceraId,
        medicosIds: medicoCabeceraId ? [medicoCabeceraId] : [],
        provincia,
        ciudad,
        barrio,
        fechaNacimiento: '',
        uid: u.uid,
        creadoEn: FieldValue.serverTimestamp(),
      });
    }
    tx.set(usuarioRef, {
      nombre,
      email,
      rol: 'PACIENTE',
      pacienteId: dni,
      telefono,
      fotoPerfil,
      activo: true,
      creadoEn: FieldValue.serverTimestamp(),
    });
  });

  await auth.setCustomUserClaims(u.uid, { rol: 'PACIENTE', pacienteId: dni });
  if (vinculado) await vincularRegistrosExistentes(dni, u.uid);
  return { ok: true, vinculado };
});

/**
 * Convierte en Administrador a la persona configurada en ADMIN_INICIAL_EMAIL,
 * solo si todavía no hay ningún administrador. Sirve una única vez para arrancar.
 */
export const activarAdminInicial = onCall(async (req) => {
  const u = llamante(req);
  const esperado = ADMIN_INICIAL_EMAIL.value().trim().toLowerCase();
  if (!esperado || u.email !== esperado) throw new HttpsError('permission-denied', 'Esta cuenta no está habilitada como administrador inicial.');
  if (!u.emailVerificado) throw new HttpsError('failed-precondition', 'Primero confirmá tu correo con el enlace que te enviamos.');
  if (u.rol) throw new HttpsError('already-exists', 'Tu cuenta ya tiene un rol asignado.');

  const existentes = await db.collection('usuarios').where('rol', '==', 'ADMIN').limit(1).get();
  if (!existentes.empty) throw new HttpsError('already-exists', 'Ya hay un administrador. Pedile que te cree el usuario.');

  const nombre = texto((req.data as Record<string, unknown>)?.nombre, 'nombre', { min: 3, max: 120 });
  await db.doc(`usuarios/${u.uid}`).set({
    nombre, email: u.email, rol: 'ADMIN', telefono: '', fotoPerfil: '', activo: true, creadoEn: FieldValue.serverTimestamp(),
  });
  await auth.setCustomUserClaims(u.uid, { rol: 'ADMIN' });
  return { ok: true };
});

const ROLES_CREABLES: readonly Rol[] = ['MEDICO', 'RECEPCIONISTA', 'ADMIN'];

/** El administrador da de alta a alguien del equipo (médico, recepción u otro administrador). */
export const crearUsuarioPersonal = onCall(async (req) => {
  const u = llamante(req);
  exigirRol(u, ['ADMIN']);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const email = emailValido(d.email);
  const nombre = texto(d.nombre, 'nombre', { min: 3, max: 120 });
  const telefono = telefonoValido(d.telefono, true);
  const password = texto(d.password, 'contraseña', { min: 8, max: 100 });
  const rol = d.rol as Rol;
  if (!ROLES_CREABLES.includes(rol)) throw new HttpsError('invalid-argument', 'El rol no es válido.');

  // Para médicos: vincular a un profesional existente o crear uno nuevo.
  let medicoId: string | null = null;
  let medicoNuevo: Record<string, unknown> | null = null;
  if (rol === 'MEDICO') {
    const m = (d.medico ?? {}) as Record<string, unknown>;
    if (m.medicoId) {
      medicoId = texto(m.medicoId, 'profesional', { max: 60 });
      const snap = await db.doc(`medicos/${medicoId}`).get();
      if (!snap.exists) throw new HttpsError('not-found', 'El profesional elegido no existe.');
      if (snap.data()!.uid) throw new HttpsError('already-exists', 'Ese profesional ya tiene un usuario asignado.');
    } else {
      medicoNuevo = {
        nombre,
        especialidad: texto(m.especialidad, 'especialidad', { max: 80 }),
        matricula: texto(m.matricula, 'matrícula', { opcional: true, max: 40 }),
        consultorio: texto(m.consultorio, 'consultorio', { opcional: true, max: 80 }),
        valorConsulta: Math.max(0, Math.round(Number(m.valorConsulta) || 0)),
        activo: true,
      };
    }
  }

  let creado;
  try {
    creado = await auth.createUser({ email, password, displayName: nombre });
  } catch (e) {
    if ((e as { code?: string }).code === 'auth/email-already-exists') {
      throw new HttpsError('already-exists', 'Ya existe una cuenta con ese correo.');
    }
    throw e;
  }

  const batch = db.batch();
  if (medicoNuevo) {
    const ref = db.collection('medicos').doc();
    medicoId = ref.id;
    batch.set(ref, { ...medicoNuevo, uid: creado.uid });
    batch.set(db.doc(`agendas/${ref.id}`), agendaPorDefecto(ref.id));
  } else if (medicoId) {
    batch.update(db.doc(`medicos/${medicoId}`), { uid: creado.uid });
  }
  batch.set(db.doc(`usuarios/${creado.uid}`), {
    nombre, email, rol, telefono, fotoPerfil: '', medicoId, activo: true, creadoEn: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  await auth.setCustomUserClaims(creado.uid, medicoId ? { rol, medicoId } : { rol });
  return { ok: true, uid: creado.uid };
});

/** Activa o desactiva el acceso de alguien del equipo. */
export const cambiarAccesoUsuario = onCall(async (req) => {
  const u = llamante(req);
  exigirRol(u, ['ADMIN']);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const uid = texto(d.uid, 'uid', { max: 128 });
  const activo = d.activo === true;
  if (uid === u.uid) throw new HttpsError('failed-precondition', 'No podés desactivar tu propio usuario.');
  const ref = db.doc(`usuarios/${uid}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'El usuario no existe.');
  if (snap.data()!.rol === 'PACIENTE') throw new HttpsError('failed-precondition', 'Desde acá solo se gestiona el equipo.');
  await auth.updateUser(uid, { disabled: !activo });
  if (!activo) await auth.revokeRefreshTokens(uid);
  await ref.update({ activo, actualizadoEn: FieldValue.serverTimestamp() });
  return { ok: true };
});
