/**
 * Pruebas de las reglas de seguridad de Firestore contra el emulador (versión sin servidor).
 * Cada prueba se hace pasar por un rol e intenta algo permitido o prohibido.
 * Correr con: npm test (desde esta carpeta). Necesita Java 25.
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  arrayUnion, count, getAggregateFromServer, sum, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cemecard',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => { await env?.cleanup(); });

// ---------- Personas de prueba (el rol sale de usuarios/{uid}, no del token) ----------
const anonimo = () => env.unauthenticatedContext();
const cuenta = (uid: string, email: string, verificado = true) => env.authenticatedContext(uid, { email, email_verified: verificado });
const sinRol = () => cuenta('uid-nuevo', 'nuevo@test.com');
const paciente = () => cuenta('uid-pac', 'ana@test.com');
const otroPaciente = () => cuenta('uid-pac2', 'beto@test.com');
const medico = () => cuenta('uid-med', 'sosa@test.com');
const otroMedico = () => cuenta('uid-med2', 'otro@test.com');
const recepcion = () => cuenta('uid-rec', 'rec@test.com');
const admin = () => cuenta('uid-adm', 'adm@test.com');
const desactivado = () => cuenta('uid-baja', 'baja@test.com');
const rolInventado = () => cuenta('uid-hack', 'hack@test.com');

/** Un lunes dentro de 2 a 3 semanas (para que la prueba no "venza"). */
function proximoLunes(): string {
  const d = new Date(Date.now() + 14 * 86_400_000);
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const LUNES = proximoLunes();
const masDias = (fecha: string, n: number) => new Date(Date.parse(fecha) + n * 86_400_000).toISOString().slice(0, 10);

const turnoBase = {
  medicoId: 'sosa', pacienteId: '11111111', pacienteUid: 'uid-pac', fecha: '2026-12-28', hora: '09:00', estado: 'PENDIENTE',
};

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const perfil = (uid: string, datos: Record<string, unknown>) => setDoc(doc(db, `usuarios/${uid}`), { telefono: '', activo: true, ...datos });
    await perfil('uid-pac', { nombre: 'Ana', rol: 'PACIENTE', pacienteId: '11111111' });
    await perfil('uid-pac2', { nombre: 'Beto', rol: 'PACIENTE', pacienteId: '22222222' });
    await perfil('uid-med', { nombre: 'Dra. Sosa', rol: 'MEDICO', medicoId: 'sosa' });
    await perfil('uid-med2', { nombre: 'Dr. Otro', rol: 'MEDICO', medicoId: 'm2' });
    await perfil('uid-rec', { nombre: 'Recepción', rol: 'RECEPCIONISTA' });
    await perfil('uid-adm', { nombre: 'Admin', rol: 'ADMIN' });
    await perfil('uid-baja', { nombre: 'Ex recepción', rol: 'RECEPCIONISTA', activo: false });
    await perfil('uid-hack', { nombre: 'Hack', rol: 'SUPERADMIN' });
    await setDoc(doc(db, 'configuracion/inicial'), { adminEmail: 'Jefe@Test.com' });
    await setDoc(doc(db, 'pacientes/11111111'), { dni: '11111111', nombre: 'Ana', uid: 'uid-pac', telefono: '', medicosIds: ['sosa'], nombreNormalizado: 'ana' });
    await setDoc(doc(db, 'pacientes/22222222'), { dni: '22222222', nombre: 'Beto', uid: 'uid-pac2', telefono: '', medicosIds: ['m2'], nombreNormalizado: 'beto' });
    // Cargado por recepción, sin cuenta todavía
    await setDoc(doc(db, 'pacientes/33333333'), { dni: '33333333', nombre: 'Carla', email: 'carla@test.com', telefono: '', medicosIds: [] });
    await setDoc(doc(db, 'medicos/sosa'), { nombre: 'Dra. Sosa', especialidad: 'Cardiología', activo: true, uid: 'uid-med', valorConsulta: 18000 });
    await setDoc(doc(db, 'medicos/m2'), { nombre: 'Dr. Otro', especialidad: 'Cardiología', activo: false, uid: 'uid-med2' });
    const agenda = {
      diasSemana: [1, 2, 3, 4, 5], duracionTurno: 30, fechasBloqueadas: [],
      manana: true, mananaInicio: '08:00', mananaFin: '12:00', tarde: true, tardeInicio: '17:00', tardeFin: '21:00',
      franjasPorDia: { 5: { manana: true, mananaInicio: '08:00', mananaFin: '12:00', tarde: true, tardeInicio: '17:00', tardeFin: '18:00' } },
    };
    await setDoc(doc(db, 'agendas/sosa'), { medicoId: 'sosa', ...agenda });
    await setDoc(doc(db, 'equipos/holter'), { cantidad: 2 });
    await setDoc(doc(db, 'equipos/agenda'), { inicio: '08:15', fin: '12:00', intervalo: 15 });
    await setDoc(doc(db, 'agendas/m2'), { medicoId: 'm2', ...agenda });
    await setDoc(doc(db, 'turnos/t1'), turnoBase);
    await setDoc(doc(db, 'turnos/t2'), { ...turnoBase, medicoId: 'm2', pacienteId: '22222222', pacienteUid: 'uid-pac2' });
    await setDoc(doc(db, 'ocupacion/sosa_2026-12-28_0900'), { turnoId: 't1', medicoId: 'sosa', fecha: '2026-12-28', hora: '09:00' });
    await setDoc(doc(db, 'historias/11111111'), { pacienteId: '11111111', antecedentes: 'HTA' });
    await setDoc(doc(db, 'historias/11111111/evoluciones/e1'), { texto: 'Control', profesionalUid: 'uid-med' });
    await setDoc(doc(db, 'estudios/s1'), { pacienteId: '11111111', pacienteUid: 'uid-pac', estado: 'INDICADO', medicosIds: ['sosa'], fecha: '2026-12-01' });
    await setDoc(doc(db, 'documentos/d1'), { pacienteId: '11111111', pacienteUid: 'uid-pac', medicoUid: 'uid-med', tipo: 'receta', texto: 'x', fecha: '2026-12-01' });
    await setDoc(doc(db, 'auditoria/a1'), { accion: 'x' });
    await setDoc(doc(db, 'clinica_usuarios/viejo'), { password: '1234' });
  });
});

// ---------- Reserva de turnos (igual que lo hace la app: turno + candado en una sola escritura) ----------
interface Reserva {
  db: Firestore;
  uid: string;
  rol: string;
  creadoPorNombre: string;
  pacienteId?: string;
  pacienteNombre?: string;
  pacienteUid?: string | null;
  medicoId?: string;
  fecha?: string;
  hora?: string;
  modalidadPago?: string;
  arancel?: number;
  extra?: Record<string, unknown>;
  sumarMedico?: boolean;
  sinCandado?: boolean;
  pacienteNuevo?: Record<string, unknown>;
  /** Holter con este número de aparato (toma también su candado). */
  aparato?: number;
  sinCandadoAparato?: boolean;
}
function reservar(r: Reserva) {
  const medicoId = r.medicoId ?? 'sosa';
  const fecha = r.fecha ?? LUNES;
  const hora = r.hora ?? '09:00';
  const pacienteId = r.pacienteId ?? '11111111';
  const modalidadPago = r.modalidadPago ?? 'Obra Social';
  const turnoRef = doc(collection(r.db, 'turnos'));
  const b = writeBatch(r.db);
  if (r.pacienteNuevo) b.set(doc(r.db, `pacientes/${pacienteId}`), r.pacienteNuevo);
  if (r.sumarMedico) b.update(doc(r.db, `pacientes/${pacienteId}`), { medicosIds: arrayUnion(medicoId) });
  b.set(turnoRef, {
    pacienteId, pacienteDni: pacienteId, pacienteUid: r.pacienteUid === undefined ? 'uid-pac' : r.pacienteUid,
    pacienteNombre: r.pacienteNombre ?? 'Ana', pacienteTelefono: '', pacienteEmail: '',
    medicoId, medicoNombre: medicoId === 'sosa' ? 'Dra. Sosa' : 'Dr. Otro', especialidad: 'Cardiología',
    fecha, hora, motivo: r.aparato === undefined ? 'Consulta' : 'Holter', modalidadPago,
    ...(r.aparato === undefined ? {} : { aparato: r.aparato }),
    obraSocialNombre: modalidadPago === 'Particular' ? 'Particular' : 'IOSFA',
    arancel: r.arancel ?? (modalidadPago === 'Particular' ? 18000 : 0),
    estado: 'PENDIENTE', creadoPorUid: r.uid, creadoPorNombre: r.creadoPorNombre, creadoPorRol: r.rol,
    busqueda: 'ana 11111111', recordatorio24hEnviado: false, creadoEn: serverTimestamp(),
    ...r.extra,
  });
  if (!r.sinCandado && r.aparato === undefined) {
    b.set(doc(r.db, `ocupacion/${medicoId}_${fecha}_${hora.replace(':', '')}`), {
      turnoId: turnoRef.id, medicoId, fecha, hora, creadoEn: serverTimestamp(),
    });
  }
  // Holter/MAPA: candado del horario de colocación (no de la agenda del médico)
  if (!r.sinCandado && r.aparato !== undefined) {
    b.set(doc(r.db, `colocaciones/${fecha}_${hora.replace(':', '')}`), { turnoId: turnoRef.id, fecha, hora, creadoEn: serverTimestamp() });
  }
  if (r.aparato !== undefined && !r.sinCandadoAparato) {
    b.set(doc(r.db, `aparatos/holter_${fecha}_${r.aparato}`), { tipo: 'holter', fecha, hora, numero: r.aparato, turnoId: turnoRef.id, creadoEn: serverTimestamp() });
  }
  return b.commit();
}
const comoPaciente = (extra: Partial<Reserva> = {}) =>
  reservar({ db: paciente().firestore(), uid: 'uid-pac', rol: 'PACIENTE', creadoPorNombre: 'Ana', ...extra });
const comoRecepcion = (extra: Partial<Reserva> = {}) =>
  reservar({ db: recepcion().firestore(), uid: 'uid-rec', rol: 'RECEPCIONISTA', creadoPorNombre: 'Recepción', ...extra });

describe('sin iniciar sesión', () => {
  it('no ve datos de pacientes, turnos, historias ni usuarios', async () => {
    const db = anonimo().firestore();
    await assertFails(getDoc(doc(db, 'pacientes/11111111')));
    await assertFails(getDoc(doc(db, 'turnos/t1')));
    await assertFails(getDoc(doc(db, 'historias/11111111')));
    await assertFails(getDoc(doc(db, 'usuarios/uid-pac')));
    await assertFails(getDoc(doc(db, 'estudios/s1')));
    await assertFails(getDoc(doc(db, 'documentos/d1')));
    await assertFails(getDoc(doc(db, 'configuracion/inicial')));
  });
  it('sí ve la lista de profesionales y feriados (página pública)', async () => {
    const db = anonimo().firestore();
    await assertSucceeds(getDoc(doc(db, 'medicos/sosa')));
    await assertSucceeds(getDocs(collection(db, 'feriados')));
  });
  it('no puede escribir nada', async () => {
    const db = anonimo().firestore();
    await assertFails(setDoc(doc(db, 'medicos/falso'), { nombre: 'Falso' }));
    await assertFails(setDoc(doc(db, 'feriados/2026-12-31'), { motivo: 'x' }));
  });
  it('la app vieja (clinica_*) queda cerrada', async () => {
    await assertFails(getDoc(doc(anonimo().firestore(), 'clinica_usuarios/viejo')));
    await assertFails(getDoc(doc(admin().firestore(), 'clinica_usuarios/viejo')));
  });
});

describe('cuentas y roles', () => {
  it('nadie puede darse un rol de personal ni cambiarse el rol', async () => {
    const perfilBase = { nombre: 'Yo', email: 'nuevo@test.com', activo: true, telefono: '', fotoPerfil: '', creadoEn: serverTimestamp() };
    await assertFails(setDoc(doc(sinRol().firestore(), 'usuarios/uid-nuevo'), { ...perfilBase, rol: 'ADMIN' }));
    await assertFails(setDoc(doc(sinRol().firestore(), 'usuarios/uid-nuevo'), { ...perfilBase, rol: 'MEDICO', medicoId: 'sosa' }));
    await assertFails(updateDoc(doc(paciente().firestore(), 'usuarios/uid-pac'), { rol: 'ADMIN' }));
    await assertFails(updateDoc(doc(medico().firestore(), 'usuarios/uid-med'), { medicoId: 'm2' }));
    await assertFails(updateDoc(doc(desactivado().firestore(), 'usuarios/uid-baja'), { activo: true }));
  });
  it('cada uno edita solo su teléfono/foto, y no el de otro', async () => {
    await assertSucceeds(updateDoc(doc(paciente().firestore(), 'usuarios/uid-pac'), { telefono: '3704000000' }));
    await assertFails(updateDoc(doc(otroPaciente().firestore(), 'usuarios/uid-pac'), { telefono: '1' }));
  });
  it('un rol inventado no da acceso a nada', async () => {
    const db = rolInventado().firestore();
    await assertFails(getDoc(doc(db, 'pacientes/11111111')));
    await assertFails(getDoc(doc(db, 'historias/11111111')));
    await assertFails(getDocs(collection(db, 'turnos')));
    await assertFails(setDoc(doc(db, 'agendas/sosa'), { medicoId: 'sosa' }));
  });
  it('un usuario desactivado no ve nada', async () => {
    const db = desactivado().firestore();
    await assertFails(getDoc(doc(db, 'pacientes/11111111')));
    await assertFails(getDocs(collection(db, 'turnos')));
  });
  it('el primer administrador: solo el correo de configuracion/inicial, verificado', async () => {
    const perfil = { nombre: 'Jefe', email: 'jefe@test.com', rol: 'ADMIN', telefono: '', fotoPerfil: '', activo: true, creadoEn: serverTimestamp() };
    await assertFails(setDoc(doc(cuenta('uid-j', 'jefe@test.com', false).firestore(), 'usuarios/uid-j'), perfil));
    await assertFails(setDoc(doc(cuenta('uid-x', 'otro@test.com').firestore(), 'usuarios/uid-x'), { ...perfil, email: 'otro@test.com' }));
    await assertSucceeds(setDoc(doc(cuenta('uid-j', 'jefe@test.com').firestore(), 'usuarios/uid-j'), perfil));
  });
  it('el administrador da de alta al equipo y lo desactiva; recepción no', async () => {
    const nuevo = { nombre: 'Nueva', email: 'n@test.com', rol: 'RECEPCIONISTA', telefono: '', fotoPerfil: '', activo: true, creadoEn: serverTimestamp() };
    await assertFails(setDoc(doc(recepcion().firestore(), 'usuarios/uid-n'), nuevo));
    await assertSucceeds(setDoc(doc(admin().firestore(), 'usuarios/uid-n'), nuevo));
    await assertFails(setDoc(doc(admin().firestore(), 'usuarios/uid-m'), { ...nuevo, rol: 'MEDICO', medicoId: 'noexiste' }));
    await assertFails(setDoc(doc(admin().firestore(), 'usuarios/uid-p'), { ...nuevo, rol: 'PACIENTE' }));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'usuarios/uid-rec'), { activo: false }));
    await assertFails(updateDoc(doc(admin().firestore(), 'usuarios/uid-adm'), { activo: false }));
    await assertFails(updateDoc(doc(admin().firestore(), 'usuarios/uid-pac'), { activo: false }));
  });
});

describe('registro de pacientes desde el portal', () => {
  const perfilPac = (dni: string, email: string) => ({
    nombre: 'Nuevo', email, rol: 'PACIENTE', pacienteId: dni, telefono: '', fotoPerfil: '', activo: true, creadoEn: serverTimestamp(),
  });
  it('crea su ficha y su perfil juntos, con su correo verificado', async () => {
    const db = sinRol().firestore();
    const b = writeBatch(db);
    b.set(doc(db, 'pacientes/44444444'), { dni: '44444444', nombre: 'Nuevo', email: 'nuevo@test.com', uid: 'uid-nuevo', medicosIds: ['sosa'] });
    b.set(doc(db, 'usuarios/uid-nuevo'), perfilPac('44444444', 'nuevo@test.com'));
    await assertSucceeds(b.commit());
  });
  it('sin verificar el correo, no', async () => {
    const db = cuenta('uid-nuevo', 'nuevo@test.com', false).firestore();
    const b = writeBatch(db);
    b.set(doc(db, 'pacientes/44444444'), { dni: '44444444', nombre: 'Nuevo', email: 'nuevo@test.com', uid: 'uid-nuevo' });
    b.set(doc(db, 'usuarios/uid-nuevo'), perfilPac('44444444', 'nuevo@test.com'));
    await assertFails(b.commit());
  });
  it('no puede apropiarse de la ficha de otro (DNI ajeno)', async () => {
    const db = sinRol().firestore();
    const b = writeBatch(db);
    b.update(doc(db, 'pacientes/11111111'), { uid: 'uid-nuevo' });
    b.set(doc(db, 'usuarios/uid-nuevo'), perfilPac('11111111', 'nuevo@test.com'));
    await assertFails(b.commit());
    // Ni con un perfil que apunte a un DNI que no es suyo
    await assertFails(setDoc(doc(db, 'usuarios/uid-nuevo'), perfilPac('11111111', 'nuevo@test.com')));
  });
  it('se vincula a la ficha que cargó recepción solo si el correo coincide', async () => {
    const carla = cuenta('uid-carla', 'Carla@Test.com').firestore();
    const b = writeBatch(carla);
    b.update(doc(carla, 'pacientes/33333333'), { uid: 'uid-carla', medicosIds: arrayUnion('sosa') });
    b.set(doc(carla, 'usuarios/uid-carla'), perfilPac('33333333', 'carla@test.com'));
    await assertSucceeds(b.commit());

    const intruso = sinRol().firestore();
    const b2 = writeBatch(intruso);
    b2.update(doc(intruso, 'pacientes/33333333'), { uid: 'uid-nuevo' });
    b2.set(doc(intruso, 'usuarios/uid-nuevo'), perfilPac('33333333', 'nuevo@test.com'));
    await assertFails(b2.commit());
  });
});

describe('pacientes', () => {
  it('un paciente ve su ficha pero no la de otro', async () => {
    await assertSucceeds(getDoc(doc(paciente().firestore(), 'pacientes/11111111')));
    await assertFails(getDoc(doc(paciente().firestore(), 'pacientes/22222222')));
  });
  it('un paciente no puede listar a todos los pacientes', async () => {
    await assertFails(getDocs(collection(paciente().firestore(), 'pacientes')));
  });
  it('un paciente actualiza su teléfono, pero no su DNI, su cuenta ni quita médicos', async () => {
    const db = paciente().firestore();
    await assertSucceeds(updateDoc(doc(db, 'pacientes/11111111'), { telefono: '3704111111' }));
    await assertFails(updateDoc(doc(db, 'pacientes/11111111'), { dni: '99999999' }));
    await assertFails(updateDoc(doc(db, 'pacientes/11111111'), { uid: 'uid-pac2' }));
    await assertFails(updateDoc(doc(db, 'pacientes/11111111'), { medicosIds: [] }));
    await assertFails(updateDoc(doc(db, 'pacientes/11111111'), { medicosIds: ['sosa', 'a', 'b'] }));
  });
  it('recepción carga un paciente nuevo, pero no puede vincularlo a una cuenta', async () => {
    const db = recepcion().firestore();
    await assertSucceeds(setDoc(doc(db, 'pacientes/55555555'), { dni: '55555555', nombre: 'Eva' }));
    await assertFails(setDoc(doc(db, 'pacientes/66666666'), { dni: '66666666', nombre: 'Dani', uid: 'uid-pac' }));
  });
  it('nadie borra pacientes, ni administración', async () => {
    await assertFails(deleteDoc(doc(recepcion().firestore(), 'pacientes/22222222')));
    await assertFails(deleteDoc(doc(admin().firestore(), 'pacientes/22222222')));
  });
});

describe('reserva de turnos (sin servidor)', () => {
  it('un paciente reserva un horario libre de la agenda', async () => {
    await assertSucceeds(comoPaciente());
  });
  it('el mismo horario no se puede reservar dos veces', async () => {
    await assertSucceeds(comoPaciente());
    await assertFails(comoRecepcion({ pacienteId: '33333333', pacienteNombre: 'Carla', pacienteUid: null, sumarMedico: true }));
  });
  it('sin tomar el candado del horario, no', async () => {
    await assertFails(comoPaciente({ sinCandado: true }));
  });
  it('fuera de la agenda: hora que no corresponde, fin de semana, viernes a la noche, pasado', async () => {
    await assertFails(comoPaciente({ hora: '09:10' })); // no cae en el paso de 30 min
    await assertFails(comoPaciente({ hora: '03:00' })); // de madrugada
    await assertFails(comoPaciente({ hora: '11:45' })); // terminaría después de las 12
    await assertSucceeds(comoPaciente({ hora: '20:30' })); // último del lunes
    await assertFails(comoPaciente({ fecha: masDias(LUNES, 5) })); // sábado
    await assertFails(comoPaciente({ fecha: masDias(LUNES, 4), hora: '19:00' })); // el viernes termina 18 hs
    await assertSucceeds(comoPaciente({ fecha: masDias(LUNES, 4), hora: '17:30' }));
    await assertFails(comoPaciente({ fecha: '2026-01-05' })); // ya pasó
  });
  it('feriados no', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `feriados/${LUNES}`), { fecha: LUNES, motivo: 'Feriado' });
    });
    await assertFails(comoPaciente());
  });
  it('un paciente no reserva a nombre de otro ni inventa datos', async () => {
    await assertFails(comoPaciente({ pacienteId: '22222222', pacienteNombre: 'Beto', pacienteUid: 'uid-pac2' }));
    await assertFails(comoPaciente({ pacienteNombre: 'Otro nombre' }));
    await assertFails(comoPaciente({ modalidadPago: 'Particular', arancel: 0 })); // arancel falso
    await assertFails(comoPaciente({ extra: { estado: 'ATENDIDO' } }));
    await assertFails(comoPaciente({ extra: { creadoPorRol: 'ADMIN' } }));
    await assertFails(comoPaciente({ extra: { motivo: 'Cualquier cosa' } }));
  });
  it('con un profesional nuevo, el paciente lo suma a su lista en la misma reserva', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'medicos/m2'), { activo: true });
    });
    await assertFails(comoPaciente({ medicoId: 'm2' }));
    await assertSucceeds(comoPaciente({ medicoId: 'm2', sumarMedico: true }));
  });
  it('con un profesional inactivo, no', async () => {
    await assertFails(comoPaciente({ medicoId: 'm2', sumarMedico: true }));
  });
  it('un médico no gana acceso a un paciente ajeno sacándole un turno', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'medicos/m2'), { activo: true });
    });
    const db = otroMedico().firestore();
    await assertFails(reservar({ db, uid: 'uid-med2', rol: 'MEDICO', creadoPorNombre: 'Dr. Otro', medicoId: 'm2', sumarMedico: true }));
    await assertFails(reservar({ db, uid: 'uid-med2', rol: 'MEDICO', creadoPorNombre: 'Dr. Otro', medicoId: 'sosa' }));
  });
  it('el médico da turno en su agenda a su paciente', async () => {
    await assertSucceeds(reservar({ db: medico().firestore(), uid: 'uid-med', rol: 'MEDICO', creadoPorNombre: 'Dra. Sosa' }));
  });
  it('recepción da turno y da de alta al paciente en la misma operación', async () => {
    await assertSucceeds(comoRecepcion({
      pacienteId: '77777777', pacienteNombre: 'Gabi', pacienteUid: null,
      pacienteNuevo: { dni: '77777777', nombre: 'Gabi', medicosIds: ['sosa'] },
    }));
  });
  it('el candado solo se libera si el turno queda cancelado', async () => {
    const db = recepcion().firestore();
    await assertFails(deleteDoc(doc(db, 'ocupacion/sosa_2026-12-28_0900')));
    const b = writeBatch(db);
    b.update(doc(db, 'turnos/t1'), { estado: 'CANCELADO', actualizadoPor: 'uid-rec', actualizadoEn: serverTimestamp() });
    b.delete(doc(db, 'ocupacion/sosa_2026-12-28_0900'));
    b.set(doc(db, 'auditoria/x1'), { tipo: 'CAMBIO_ESTADO_TURNO', turnoId: 't1', de: 'PENDIENTE', a: 'CANCELADO', porUid: 'uid-rec', en: serverTimestamp() });
    await assertSucceeds(b.commit());
  });
  it('la auditoría tiene que coincidir con el cambio real', async () => {
    const db = recepcion().firestore();
    await assertFails(setDoc(doc(db, 'auditoria/x2'), { tipo: 'CAMBIO_ESTADO_TURNO', turnoId: 't1', de: 'PENDIENTE', a: 'ATENDIDO', porUid: 'uid-rec', en: serverTimestamp() }));
  });
});

describe('sin borrados: turnos', () => {
  it('nadie borra un turno, ni administración: se cancela', async () => {
    await comoRecepcion({ hora: '11:00' });
    const t = await getDocs(query(collection(admin().firestore(), 'turnos'), where('hora', '==', '11:00')));
    const id = t.docs[0].id;
    await assertFails(deleteDoc(doc(recepcion().firestore(), `turnos/${id}`)));
    await assertFails(deleteDoc(doc(admin().firestore(), `turnos/${id}`)));
  });
});

describe('cambio de cobertura con solicitud', () => {
  const pedido = (uid: string) => ({
    tipo: 'CAMBIO_COBERTURA', turnoId: 't1', pacienteNombre: 'Ana', pacienteDni: '11111111', fecha: '2030-01-07', hora: '09:00',
    medicoNombre: 'Dra. Sosa', de: 'Particular', a: 'Obra social: PAMI', obraSocialNueva: 'PAMI', motivo: 'Trajo el carnet',
    pedidoPorUid: uid, pedidoPorNombre: 'Recepción', estado: 'PENDIENTE', creadoEn: serverTimestamp(),
  });
  it('recepción pide el cambio; no puede cambiar la cobertura del turno ella misma', async () => {
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'solicitudes/s1'), pedido('uid-rec')));
    await assertFails(setDoc(doc(recepcion().firestore(), 'solicitudes/s2'), { ...pedido('uid-rec'), estado: 'APROBADA' }));
    await assertFails(setDoc(doc(medico().firestore(), 'solicitudes/s3'), pedido('uid-med')));
    await assertFails(updateDoc(doc(recepcion().firestore(), 'turnos/t1'), { modalidadPago: 'Obra Social', obraSocialNombre: 'PAMI', arancel: 0, actualizadoPor: 'uid-rec' }));
  });
  it('administración aprueba y cambia la cobertura', async () => {
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'solicitudes/s1'), pedido('uid-rec')));
    await assertFails(updateDoc(doc(recepcion().firestore(), 'solicitudes/s1'), { estado: 'APROBADA', resueltoPorUid: 'uid-rec' }));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'solicitudes/s1'), { estado: 'APROBADA', resueltoPorUid: 'uid-adm' }));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'turnos/t1'), { modalidadPago: 'Obra Social', obraSocialNombre: 'PAMI', arancel: 0, actualizadoPor: 'uid-adm' }));
    await assertFails(updateDoc(doc(admin().firestore(), 'turnos/t1'), { modalidadPago: 'Particular', obraSocialNombre: 'PAMI', arancel: 0, actualizadoPor: 'uid-adm' }));
  });
});

describe('sin borrados: estudios se anulan', () => {
  const anular = (uid: string) => ({ estado: 'ANULADO', anuladoMotivo: 'Pedido por error', anuladoPorUid: uid, anuladoPorNombre: 'X' });
  it('nadie borra un estudio ni su archivo', async () => {
    await assertFails(deleteDoc(doc(recepcion().firestore(), 'estudios/s1')));
    await assertFails(deleteDoc(doc(admin().firestore(), 'estudios/s1')));
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'estudios/s1/partes/1_0'), { datos: 'x' }); });
    await assertFails(deleteDoc(doc(admin().firestore(), 'estudios/s1/partes/1_0')));
  });
  it('recepción anula uno pedido, con motivo; sin motivo no', async () => {
    await assertFails(updateDoc(doc(recepcion().firestore(), 'estudios/s1'), { estado: 'ANULADO', anuladoPorUid: 'uid-rec' }));
    await assertSucceeds(updateDoc(doc(recepcion().firestore(), 'estudios/s1'), anular('uid-rec')));
    // Anulado no vuelve atrás
    await assertFails(updateDoc(doc(recepcion().firestore(), 'estudios/s1'), { estado: 'INDICADO' }));
  });
  it('uno informado solo lo anula administración', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'estudios/s9'), { pacienteId: '11111111', pacienteUid: 'uid-pac', estado: 'INFORMADO', medicosIds: ['sosa'], fecha: '2026-12-01' });
    });
    await assertFails(updateDoc(doc(recepcion().firestore(), 'estudios/s9'), anular('uid-rec')));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'estudios/s9'), anular('uid-adm')));
  });
});

describe('sin borrados: pacientes se archivan', () => {
  const archivo = { archivado: true, archivadoMotivo: 'Paciente de prueba', archivadoPorUid: 'uid-adm', archivadoPorNombre: 'Adm' };
  it('nadie borra pacientes, historias ni cuentas de paciente', async () => {
    await assertFails(deleteDoc(doc(admin().firestore(), 'pacientes/11111111')));
    await assertFails(deleteDoc(doc(admin().firestore(), 'historias/11111111')));
    await assertFails(deleteDoc(doc(admin().firestore(), 'usuarios/uid-pac')));
  });
  it('solo administración archiva y restaura', async () => {
    await assertFails(updateDoc(doc(recepcion().firestore(), 'pacientes/11111111'), archivo));
    await assertFails(updateDoc(doc(medico().firestore(), 'pacientes/11111111'), archivo));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'pacientes/11111111'), archivo));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'pacientes/11111111'), { archivado: false }));
  });
  it('peso y altura ya no se guardan en los datos personales', async () => {
    await assertFails(updateDoc(doc(recepcion().firestore(), 'pacientes/11111111'), { peso: '80' }));
    await assertFails(updateDoc(doc(medico().firestore(), 'pacientes/11111111'), { altura: '170' }));
  });
});

describe('mediciones (peso y altura) en la historia clínica', () => {
  const med = (uid: string, extra: Record<string, unknown> = {}) => ({ peso: 82.5, altura: 175, fecha: '2026-12-20', autorUid: uid, autorNombre: 'Dra. Sosa', creadoEn: serverTimestamp(), ...extra });
  it('el médico del paciente agrega; recepción y otro médico no', async () => {
    await assertSucceeds(setDoc(doc(medico().firestore(), 'historias/11111111/mediciones/m1'), med('uid-med')));
    await assertFails(setDoc(doc(recepcion().firestore(), 'historias/11111111/mediciones/m2'), med('uid-rec')));
    await assertFails(setDoc(doc(otroMedico().firestore(), 'historias/11111111/mediciones/m3'), med('uid-med2')));
  });
  it('el paciente y otro médico no las leen; recepción, el médico y administración sí', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'historias/11111111/mediciones/m1'), med('uid-med')); });
    await assertSucceeds(getDoc(doc(recepcion().firestore(), 'historias/11111111/mediciones/m1')));
    await assertFails(getDoc(doc(otroMedico().firestore(), 'historias/11111111/mediciones/m1')));
    await assertFails(getDoc(doc(paciente().firestore(), 'historias/11111111/mediciones/m1')));
    await assertSucceeds(getDoc(doc(medico().firestore(), 'historias/11111111/mediciones/m1')));
    await assertSucceeds(getDoc(doc(admin().firestore(), 'historias/11111111/mediciones/m1')));
  });
  it('no se editan ni se borran; valores absurdos o a nombre de otro no', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'historias/11111111/mediciones/m1'), med('uid-med')); });
    await assertFails(updateDoc(doc(medico().firestore(), 'historias/11111111/mediciones/m1'), { peso: 70 }));
    await assertFails(deleteDoc(doc(admin().firestore(), 'historias/11111111/mediciones/m1')));
    await assertFails(setDoc(doc(medico().firestore(), 'historias/11111111/mediciones/m4'), med('uid-med', { peso: 900 })));
    await assertFails(setDoc(doc(medico().firestore(), 'historias/11111111/mediciones/m5'), med('uid-med2')));
    await assertFails(setDoc(doc(medico().firestore(), 'historias/11111111/mediciones/m6'), med('uid-med', { fecha: null })));
  });
  it('administración migra las de la ficha vieja sin fecha', async () => {
    await assertSucceeds(setDoc(doc(admin().firestore(), 'historias/11111111/mediciones/m7'), med('uid-adm', { fecha: null, origen: 'ficha' })));
  });
});

describe('cambiar el rol de una cuenta', () => {
  it('administración pasa una cuenta de paciente a recepcionista; nadie más puede', async () => {
    await assertFails(updateDoc(doc(recepcion().firestore(), 'usuarios/uid-pac'), { rol: 'RECEPCIONISTA' }));
    await assertFails(updateDoc(doc(paciente().firestore(), 'usuarios/uid-pac'), { rol: 'RECEPCIONISTA' }));
    await assertFails(updateDoc(doc(admin().firestore(), 'usuarios/uid-pac'), { rol: 'DUEÑO' }));
    await assertFails(updateDoc(doc(admin().firestore(), 'usuarios/uid-pac'), { rol: 'RECEPCIONISTA', email: 'x@x.com' }));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'usuarios/uid-pac'), { rol: 'RECEPCIONISTA', actualizadoPor: 'uid-adm' }));
  });
  it('a médico solo con un profesional que existe; no a sí mismo', async () => {
    await assertFails(updateDoc(doc(admin().firestore(), 'usuarios/uid-rec'), { rol: 'MEDICO' }));
    await assertFails(updateDoc(doc(admin().firestore(), 'usuarios/uid-rec'), { rol: 'MEDICO', medicoId: 'nadie' }));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'usuarios/uid-rec'), { rol: 'MEDICO', medicoId: 'm2' }));
    await assertFails(updateDoc(doc(admin().firestore(), 'usuarios/uid-adm'), { rol: 'RECEPCIONISTA' }));
    // Recepción no tiene ficha: no puede pasar a paciente
    await assertFails(updateDoc(doc(admin().firestore(), 'usuarios/uid-baja'), { rol: 'PACIENTE' }));
  });
});

describe('aparatos de Holter y MAPA', () => {
  it('recepción cambia la cantidad de aparatos; el médico y el paciente no', async () => {
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'equipos/holter'), { cantidad: 3 }));
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'equipos/agenda'), { inicio: '08:15', fin: '11:00', intervalo: 15 }));
    await assertFails(setDoc(doc(recepcion().firestore(), 'equipos/agenda'), { inicio: '8', fin: '11:00', intervalo: 15 }));
    await assertFails(setDoc(doc(medico().firestore(), 'equipos/agenda'), { inicio: '08:15', fin: '11:00', intervalo: 15 }));
    await assertFails(setDoc(doc(medico().firestore(), 'equipos/holter'), { cantidad: 9 }));
    await assertFails(setDoc(doc(paciente().firestore(), 'equipos/presurometria'), { cantidad: 1 }));
    await assertFails(setDoc(doc(recepcion().firestore(), 'equipos/ecografo'), { cantidad: 1 }));
  });
  it('con 2 Holter, se dan 2 por día y el tercero no', async () => {
    await assertSucceeds(comoRecepcion({ hora: '09:00', aparato: 0 }));
    await assertSucceeds(comoRecepcion({ hora: '09:30', aparato: 1 }));
    await assertFails(comoRecepcion({ hora: '10:00', aparato: 1 }));
    await assertFails(comoRecepcion({ hora: '10:00', aparato: 2 }));
    // 08:15 vale para aparatos (aunque no esté en la grilla de la doctora); 08:20 no
    await assertSucceeds(comoRecepcion({ hora: '08:15', aparato: 1, fecha: masDias(LUNES, 1) }));
    await assertFails(comoRecepcion({ hora: '08:20', aparato: 0, fecha: masDias(LUNES, 1) }));
    // Holter y MAPA no a la misma hora: el horario de colocación ya está tomado
    await assertFails(comoRecepcion({ hora: '08:15', aparato: 0, fecha: masDias(LUNES, 1) }));
    // Sin tomar un aparato, un Holter no se puede dar
    await assertFails(comoRecepcion({ hora: '10:30', extra: { motivo: 'Holter' } }));
  });
  it('un turno puede vincular el estudio pedido y el turno que reprograma', async () => {
    await assertSucceeds(comoRecepcion({ extra: { estudioId: 'e1', reprogramadoDe: 't1' } }));
    await assertFails(comoRecepcion({ hora: '09:30', extra: { estudioId: 123 } }));
  });
});

describe('turnos', () => {
  it('un paciente ve sus turnos, no los de otro', async () => {
    const db = paciente().firestore();
    await assertSucceeds(getDoc(doc(db, 'turnos/t1')));
    await assertFails(getDoc(doc(db, 'turnos/t2')));
    await assertSucceeds(getDocs(query(collection(db, 'turnos'), where('pacienteId', '==', '11111111'))));
    await assertFails(getDocs(collection(db, 'turnos')));
  });
  it('un paciente cancela su turno, pero no puede marcarlo atendido ni cambiar la hora', async () => {
    const db = paciente().firestore();
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { estado: 'ATENDIDO', actualizadoPor: 'uid-pac' }));
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { hora: '10:00', actualizadoPor: 'uid-pac' }));
    await assertFails(updateDoc(doc(otroPaciente().firestore(), 'turnos/t1'), { estado: 'CANCELADO', actualizadoPor: 'uid-pac2' }));
    await assertSucceeds(updateDoc(doc(db, 'turnos/t1'), { estado: 'CANCELADO', actualizadoPor: 'uid-pac', actualizadoEn: serverTimestamp() }));
  });
  it('un médico ve y gestiona solo sus turnos', async () => {
    const db = medico().firestore();
    await assertSucceeds(getDoc(doc(db, 'turnos/t1')));
    await assertFails(getDoc(doc(db, 'turnos/t2')));
    await assertSucceeds(getDocs(query(collection(db, 'turnos'), where('medicoId', '==', 'sosa'))));
    await assertFails(getDocs(query(collection(db, 'turnos'), where('medicoId', '==', 'm2'))));
    await assertSucceeds(updateDoc(doc(db, 'turnos/t1'), { estado: 'ATENDIDO', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t2'), { estado: 'ATENDIDO', actualizadoPor: 'uid-med' }));
  });
  it('nadie se hace pasar por otro al actualizar un turno', async () => {
    await assertFails(updateDoc(doc(recepcion().firestore(), 'turnos/t1'), { estado: 'CONFIRMADO', actualizadoPor: 'uid-med' }));
  });
  it('la médica registra el cobro a su nombre, con monto y medio de pago válidos', async () => {
    const db = medico().firestore();
    const cobro = { cobrado: true, montoCobrado: 25000, medioPago: 'Efectivo', cobradoEn: serverTimestamp() };
    await assertSucceeds(updateDoc(doc(db, 'turnos/t1'), { estado: 'ATENDIDO', ...cobro, cobradoPor: 'uid-med', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { montoCobrado: 30000, cobradoPor: 'uid-rec', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { montoCobrado: -5, cobradoPor: 'uid-med', actualizadoPor: 'uid-med' }));
    // Concepto y observaciones del cobro: valores conocidos y texto corto.
    await assertSucceeds(updateDoc(doc(db, 'turnos/t1'), { cobroTipo: 'Copago', cobroNota: 'Pagó la mitad', cobradoPor: 'uid-med', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { cobroTipo: 'Regalo', cobradoPor: 'uid-med', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { cobroNota: 'x'.repeat(301), cobradoPor: 'uid-med', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { cobroNota: 'otra persona', cobradoPor: 'uid-rec', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { medioPago: 'Bitcoin', cobradoPor: 'uid-med', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { arancel: 1, cobradoPor: 'uid-med', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(db, 'turnos/t2'), { ...cobro, cobradoPor: 'uid-med', actualizadoPor: 'uid-med' }));
    await assertFails(updateDoc(doc(paciente().firestore(), 'turnos/t1'), { ...cobro, cobradoPor: 'uid-pac', actualizadoPor: 'uid-pac' }));
    await assertSucceeds(updateDoc(doc(recepcion().firestore(), 'turnos/t1'), { cobrado: false, cobradoPor: 'uid-rec', actualizadoPor: 'uid-rec' }));
  });
});

describe('horarios (agendas)', () => {
  it('cualquiera ve los horarios (también sin cuenta, para sacar turno), pero un médico no los modifica', async () => {
    const db = medico().firestore();
    await assertSucceeds(getDoc(doc(db, 'agendas/sosa')));
    await assertSucceeds(getDoc(doc(paciente().firestore(), 'agendas/sosa')));
    await assertSucceeds(getDoc(doc(anonimo().firestore(), 'agendas/sosa')));
    await assertFails(updateDoc(doc(anonimo().firestore(), 'agendas/sosa'), { duracionTurno: 10 }));
    await assertFails(updateDoc(doc(db, 'agendas/sosa'), { duracionTurno: 10 }));
  });
  it('recepción modifica todos los horarios', async () => {
    const db = recepcion().firestore();
    await assertSucceeds(updateDoc(doc(db, 'agendas/m2'), { duracionTurno: 20 }));
    await assertFails(updateDoc(doc(db, 'agendas/m2'), { duracionTurno: 7 }));
  });
});

describe('profesionales', () => {
  it('solo administración borra un profesional y su agenda', async () => {
    await assertFails(deleteDoc(doc(recepcion().firestore(), 'agendas/sosa')));
    await assertFails(deleteDoc(doc(medico().firestore(), 'medicos/sosa')));
    await assertSucceeds(deleteDoc(doc(admin().firestore(), 'agendas/sosa')));
    await assertSucceeds(deleteDoc(doc(admin().firestore(), 'medicos/sosa')));
  });
  it('un médico no puede activarse solo ni ponerse en la página', async () => {
    await assertFails(updateDoc(doc(otroMedico().firestore(), 'medicos/m2'), { activo: true }));
    await assertFails(updateDoc(doc(otroMedico().firestore(), 'medicos/m2'), { mostrarEnWeb: true }));
    await assertFails(updateDoc(doc(recepcion().firestore(), 'medicos/m2'), { activo: true }));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'medicos/m2'), { activo: true, mostrarEnWeb: true }));
  });
});

describe('información clínica', () => {
  it('el paciente no lee su historia clínica; recepción, el médico y administración sí (recepción no escribe)', async () => {
    await assertFails(getDoc(doc(paciente().firestore(), 'historias/11111111')));
    await assertFails(getDoc(doc(otroMedico().firestore(), 'historias/11111111')));
    await assertSucceeds(getDoc(doc(recepcion().firestore(), 'historias/11111111')));
    await assertSucceeds(getDocs(collection(recepcion().firestore(), 'historias/11111111/evoluciones')));
    await assertFails(setDoc(doc(recepcion().firestore(), 'historias/11111111'), { pacienteId: '11111111', alergias: 'x' }, { merge: true }));
    await assertSucceeds(getDoc(doc(medico().firestore(), 'historias/11111111')));
    await assertSucceeds(getDoc(doc(admin().firestore(), 'historias/11111111')));
  });
  it('las evoluciones no se editan ni se borran, ni siquiera el administrador', async () => {
    await assertFails(updateDoc(doc(medico().firestore(), 'historias/11111111/evoluciones/e1'), { texto: 'cambiado' }));
    await assertFails(deleteDoc(doc(admin().firestore(), 'historias/11111111/evoluciones/e1')));
  });
  it('un médico no firma una evolución a nombre de otro', async () => {
    await assertFails(setDoc(doc(medico().firestore(), 'historias/11111111/evoluciones/e2'), {
      texto: 'x', profesionalUid: 'uid-med2', creadoEn: serverTimestamp(),
    }));
    await assertSucceeds(setDoc(doc(medico().firestore(), 'historias/11111111/evoluciones/e3'), {
      texto: 'Control normal', profesionalUid: 'uid-med', creadoEn: serverTimestamp(),
    }));
  });
  it('recetas: solo las emite un médico a su nombre; el paciente ve solo las suyas', async () => {
    const receta = { pacienteId: '11111111', pacienteUid: 'uid-pac', tipo: 'receta', texto: 'x', creadoEn: serverTimestamp() };
    await assertFails(setDoc(doc(paciente().firestore(), 'documentos/d2'), { ...receta, medicoUid: 'uid-pac' }));
    await assertFails(setDoc(doc(medico().firestore(), 'documentos/d3'), { ...receta, medicoUid: 'uid-med2' }));
    await assertSucceeds(setDoc(doc(medico().firestore(), 'documentos/d4'), { ...receta, medicoUid: 'uid-med' }));
    await assertSucceeds(getDoc(doc(paciente().firestore(), 'documentos/d1')));
    await assertFails(getDoc(doc(otroPaciente().firestore(), 'documentos/d1')));
    await assertFails(updateDoc(doc(medico().firestore(), 'documentos/d1'), { texto: 'otro' }));
  });
  it('recetas: recepción la emite a nombre de un médico (queda registrado quién la cargó) y la puede ver', async () => {
    const receta = { pacienteId: '11111111', pacienteUid: 'uid-pac', tipo: 'receta', texto: 'x', creadoEn: serverTimestamp(), medicoId: 'm1', emitidoPorNombre: 'Recepción' };
    await assertFails(setDoc(doc(recepcion().firestore(), 'documentos/r1'), { ...receta, medicoUid: 'uid-med' }));
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'documentos/r2'), { ...receta, medicoUid: 'uid-rec' }));
    await assertSucceeds(getDoc(doc(recepcion().firestore(), 'documentos/d1')));
  });
  it('planillas guardadas: recepción y el médico las crean y corrigen; no se borran', async () => {
    const p = { modelo: 'interconsulta', valores: { nombre: 'X', conclusion: 'Normal' }, fecha: '2026-12-28', autorNombre: 'Rec', creadoEn: serverTimestamp() };
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'historias/11111111/planillas/p1'), { ...p, autorUid: 'uid-rec' }));
    await assertFails(setDoc(doc(recepcion().firestore(), 'historias/11111111/planillas/p2'), { ...p, autorUid: 'uid-med' }));
    await assertFails(setDoc(doc(recepcion().firestore(), 'historias/11111111/planillas/p3'), { ...p, autorUid: 'uid-rec', modelo: 'otra' }));
    await assertSucceeds(setDoc(doc(medico().firestore(), 'historias/11111111/planillas/p4'), { ...p, autorUid: 'uid-med', modelo: 'riesgo' }));
    await assertSucceeds(updateDoc(doc(medico().firestore(), 'historias/11111111/planillas/p1'), {
      valores: { nombre: 'X', conclusion: 'Corregida' }, fecha: '2026-12-28', actualizadoPorUid: 'uid-med', actualizadoPorNombre: 'Dra', actualizadoEn: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(recepcion().firestore(), 'historias/11111111/planillas/p1'), { autorUid: 'uid-rec2' }));
    await assertFails(deleteDoc(doc(recepcion().firestore(), 'historias/11111111/planillas/p1')));
    await assertFails(getDoc(doc(paciente().firestore(), 'historias/11111111/planillas/p1')));
  });
  it('planillas guardadas: médico, recepción y administrador las "borran" (quedan anuladas, no se eliminan)', async () => {
    const p = { modelo: 'interconsulta', valores: { nombre: 'X' }, fecha: '2026-12-28', autorNombre: 'Rec', creadoEn: serverTimestamp() };
    const anular = (uid: string) => ({ anulada: true, anuladaPorUid: uid, anuladaPorNombre: 'Alguien', anuladaEn: serverTimestamp() });
    for (const [i, quien, uid] of [[1, recepcion, 'uid-rec'], [2, medico, 'uid-med'], [3, admin, 'uid-adm']] as const) {
      await assertSucceeds(setDoc(doc(recepcion().firestore(), `historias/11111111/planillas/b${i}`), { ...p, autorUid: 'uid-rec' }));
      await assertSucceeds(updateDoc(doc(quien().firestore(), `historias/11111111/planillas/b${i}`), anular(uid)));
    }
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'historias/11111111/planillas/b4'), { ...p, autorUid: 'uid-rec' }));
    await assertFails(updateDoc(doc(recepcion().firestore(), 'historias/11111111/planillas/b4'), anular('uid-med')));
    await assertFails(updateDoc(doc(recepcion().firestore(), 'historias/11111111/planillas/b4'), { ...anular('uid-rec'), anulada: false }));
    await assertFails(updateDoc(doc(paciente().firestore(), 'historias/11111111/planillas/b4'), anular('uid-pac')));
    await assertFails(deleteDoc(doc(admin().firestore(), 'historias/11111111/planillas/b4')));
  });
  it('historia PAMI: solo sus campos y textos acotados', async () => {
    const h = { pacienteId: '11111111', antecedentes: '', alergias: '', medicacionActual: '' };
    await assertSucceeds(setDoc(doc(medico().firestore(), 'historias/11111111'), { ...h, pami: { enfermedad: 'Disnea', internacion: 'NO' } }));
    await assertFails(setDoc(doc(medico().firestore(), 'historias/11111111'), { ...h, pami: { otraCosa: 'x' } }));
    await assertFails(setDoc(doc(medico().firestore(), 'historias/11111111'), { ...h, pami: { enfermedad: 'x'.repeat(2001) } }));
  });
  it('un paciente ve sus estudios y no los de otro', async () => {
    await assertSucceeds(getDoc(doc(paciente().firestore(), 'estudios/s1')));
    await assertSucceeds(getDocs(query(collection(paciente().firestore(), 'estudios'), where('pacienteId', '==', '11111111'))));
    await assertFails(getDoc(doc(otroPaciente().firestore(), 'estudios/s1')));
  });
});

describe('cada médico ve solo a sus pacientes', () => {
  it('ficha: la Dra. Sosa ve a su paciente y no al del otro médico', async () => {
    await assertSucceeds(getDoc(doc(medico().firestore(), 'pacientes/11111111')));
    await assertFails(getDoc(doc(medico().firestore(), 'pacientes/22222222')));
    await assertFails(getDoc(doc(otroMedico().firestore(), 'pacientes/11111111')));
  });
  it('listado: solo puede pedir "mis pacientes", no todos ni los de otro', async () => {
    const db = medico().firestore();
    await assertSucceeds(getDocs(query(collection(db, 'pacientes'), where('medicosIds', 'array-contains', 'sosa'))));
    await assertFails(getDocs(collection(db, 'pacientes')));
    await assertFails(getDocs(query(collection(db, 'pacientes'), where('medicosIds', 'array-contains', 'm2'))));
  });
  it('historia clínica y evoluciones: solo quien atiende al paciente', async () => {
    await assertSucceeds(getDoc(doc(medico().firestore(), 'historias/11111111')));
    await assertFails(getDoc(doc(otroMedico().firestore(), 'historias/11111111')));
    await assertFails(getDocs(collection(otroMedico().firestore(), 'historias/11111111/evoluciones')));
    await assertFails(setDoc(doc(otroMedico().firestore(), 'historias/11111111'), { pacienteId: '11111111', antecedentes: 'x' }));
    await assertFails(setDoc(doc(otroMedico().firestore(), 'historias/11111111/evoluciones/z'), {
      texto: 'x', profesionalUid: 'uid-med2', creadoEn: serverTimestamp(),
    }));
  });
  it('estudios: por paciente y en "mis estudios", nunca los de otro médico', async () => {
    const sosa = medico().firestore();
    const otro = otroMedico().firestore();
    await assertSucceeds(getDoc(doc(sosa, 'estudios/s1')));
    await assertFails(getDoc(doc(otro, 'estudios/s1')));
    await assertSucceeds(getDocs(query(collection(sosa, 'estudios'), where('pacienteId', '==', '11111111'))));
    await assertFails(getDocs(query(collection(otro, 'estudios'), where('pacienteId', '==', '11111111'))));
    await assertSucceeds(getDocs(query(collection(sosa, 'estudios'), where('medicosIds', 'array-contains', 'sosa'))));
    await assertFails(getDocs(collection(otro, 'estudios')));
  });
  it('recetas: las del paciente las ve quien lo atiende; el otro médico no', async () => {
    await assertSucceeds(getDocs(query(collection(medico().firestore(), 'documentos'), where('pacienteId', '==', '11111111'))));
    await assertSucceeds(getDocs(query(collection(medico().firestore(), 'documentos'), where('medicoUid', '==', 'uid-med'))));
    await assertFails(getDoc(doc(otroMedico().firestore(), 'documentos/d1')));
    await assertFails(getDocs(collection(otroMedico().firestore(), 'documentos')));
    await assertFails(setDoc(doc(otroMedico().firestore(), 'documentos/z'), {
      pacienteId: '11111111', pacienteUid: 'uid-pac', medicoUid: 'uid-med2', tipo: 'receta', texto: 'x', creadoEn: serverTimestamp(),
    }));
  });
  it('un médico no se asigna pacientes ajenos ni suma a otro médico a los suyos', async () => {
    await assertFails(updateDoc(doc(otroMedico().firestore(), 'pacientes/11111111'), { medicosIds: ['sosa', 'm2'] }));
    await assertFails(updateDoc(doc(medico().firestore(), 'pacientes/11111111'), { medicosIds: ['sosa', 'm2'] }));
    await assertSucceeds(updateDoc(doc(medico().firestore(), 'pacientes/11111111'), { telefono: '3704222222' }));
    await assertSucceeds(updateDoc(doc(recepcion().firestore(), 'pacientes/11111111'), { medicosIds: ['sosa', 'm2'] }));
  });
  it('un médico da de alta un paciente nuevo solo asignado a sí mismo', async () => {
    await assertSucceeds(setDoc(doc(medico().firestore(), 'pacientes/55555555'), { dni: '55555555', nombre: 'Eva', medicosIds: ['sosa'] }));
    await assertFails(setDoc(doc(medico().firestore(), 'pacientes/66666666'), { dni: '66666666', nombre: 'Fede', medicosIds: ['m2'] }));
    await assertFails(setDoc(doc(medico().firestore(), 'pacientes/77777777'), { dni: '77777777', nombre: 'Gabi' }));
    await assertFails(setDoc(doc(otroMedico().firestore(), 'pacientes/11111111'), { dni: '11111111', nombre: 'X', medicosIds: ['m2'] }));
  });
  it('un estudio nuevo copia los médicos del paciente (no se puede esconder ni regalar)', async () => {
    const base = { pacienteId: '11111111', pacienteUid: 'uid-pac', estado: 'INDICADO', creadoPorUid: 'uid-rec', titulo: 'Eco' };
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'estudios/n1'), { ...base, medicosIds: ['sosa'] }));
    await assertFails(setDoc(doc(recepcion().firestore(), 'estudios/n2'), { ...base, medicosIds: ['sosa', 'm2'] }));
    await assertFails(setDoc(doc(otroMedico().firestore(), 'estudios/n3'), { ...base, creadoPorUid: 'uid-med2', medicosIds: ['sosa'] }));
  });
});

describe('colecciones cerradas', () => {
  it('una colección que no está en las reglas queda cerrada, incluso para el administrador', async () => {
    await assertFails(getDoc(doc(admin().firestore(), 'cualquiera/x')));
    await assertFails(setDoc(doc(admin().firestore(), 'invitaciones/x'), { estado: 'PENDIENTE' }));
    await assertFails(setDoc(doc(admin().firestore(), 'configuracion/inicial'), { adminEmail: 'yo@test.com' }));
  });
  it('la auditoría no se inventa, no se edita ni se borra', async () => {
    await assertFails(setDoc(doc(admin().firestore(), 'auditoria/a2'), { accion: 'x' }));
    await assertFails(deleteDoc(doc(admin().firestore(), 'auditoria/a1')));
    await assertFails(getDocs(collection(admin().firestore(), 'mail')));
  });
});

describe('archivos de estudios (guardados en Firestore)', () => {
  const parte = { datos: 'JVBERi0xLjQK' };
  it('lo sube quien atiende al paciente o recepción; no otro médico ni el paciente', async () => {
    await assertSucceeds(setDoc(doc(medico().firestore(), 'estudios/s1/partes/1700000000000_0'), parte));
    await assertSucceeds(setDoc(doc(recepcion().firestore(), 'estudios/s1/partes/1700000000001_0'), parte));
    await assertFails(setDoc(doc(otroMedico().firestore(), 'estudios/s1/partes/1700000000002_0'), parte));
    await assertFails(setDoc(doc(paciente().firestore(), 'estudios/s1/partes/1700000000003_0'), parte));
  });
  it('lo ven el paciente y su médico; no otro paciente, otro médico ni anónimos', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'estudios/s1/partes/1_0'), parte);
    });
    await assertSucceeds(getDoc(doc(paciente().firestore(), 'estudios/s1/partes/1_0')));
    await assertSucceeds(getDoc(doc(medico().firestore(), 'estudios/s1/partes/1_0')));
    await assertFails(getDoc(doc(otroPaciente().firestore(), 'estudios/s1/partes/1_0')));
    await assertFails(getDoc(doc(otroMedico().firestore(), 'estudios/s1/partes/1_0')));
    await assertFails(getDoc(doc(anonimo().firestore(), 'estudios/s1/partes/1_0')));
  });
  it('no se pisa ni se agregan campos raros', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'estudios/s1/partes/1_0'), parte);
    });
    await assertFails(setDoc(doc(medico().firestore(), 'estudios/s1/partes/1_0'), { datos: 'otro' }));
    await assertFails(setDoc(doc(medico().firestore(), 'estudios/s1/partes/2_0'), { datos: 'x', virus: true }));
    await assertFails(setDoc(doc(medico().firestore(), 'estudios/s1/partes/cualquiera'), parte));
  });
});

// ---------- Turnos desde la página, sin cuenta ----------
interface ReservaWeb {
  db?: Firestore;
  dni?: string;
  hora?: string;
  obraSocial?: string;
  motivo?: string;
  arancel?: number;
  cupo?: string | null;
  sinReserva?: boolean;
  hasta?: Date;
  extra?: Record<string, unknown>;
  /** Holter con este número de aparato (horario de colocación, no de la agenda). */
  aparato?: number;
  fecha?: string;
  /** No pasa por el contador de pedidos seguidos. */
  sinRitmo?: boolean;
}
async function reservarWeb(r: ReservaWeb = {}) {
  const db = r.db ?? anonimo().firestore();
  const dni = r.dni ?? '44444444';
  const hora = r.hora ?? '09:30';
  const fecha = r.fecha ?? LUNES;
  const ritmoRef = doc(db, 'ritmoWeb/actual');
  const ritmo = await getDoc(ritmoRef);
  const obraSocial = r.obraSocial ?? 'OSDE';
  const particular = obraSocial === 'Particular';
  const turnoRef = doc(collection(db, 'turnos'));
  const b = writeBatch(db);
  const cupo = r.cupo === undefined ? (obraSocial === 'PAMI' ? 'M_1' : null) : r.cupo;
  b.set(turnoRef, {
    pacienteId: dni, pacienteDni: dni, pacienteUid: null, pacienteNombre: 'Dora Web', pacienteTelefono: '3704123456', pacienteEmail: '',
    medicoId: 'sosa', medicoNombre: 'Dra. Sosa', especialidad: 'Cardiología', fecha, hora, motivo: r.motivo ?? (r.aparato === undefined ? 'Consulta' : 'Holter'),
    ...(r.aparato === undefined ? {} : { aparato: r.aparato }),
    modalidadPago: particular ? 'Particular' : 'Obra Social', obraSocialNombre: obraSocial,
    arancel: r.arancel ?? (particular ? 18000 : 0), estado: 'PENDIENTE',
    creadoPorNombre: 'Página web', creadoPorRol: 'WEB', origen: 'WEB',
    busqueda: `dora web ${dni}`, recordatorio24hEnviado: false, creadoEn: serverTimestamp(),
    ...(cupo ? { cupoPami: cupo } : {}),
    ...r.extra,
  });
  if (r.aparato === undefined) {
    b.set(doc(db, `ocupacion/sosa_${fecha}_${hora.replace(':', '')}`), { turnoId: turnoRef.id, medicoId: 'sosa', fecha, hora, creadoEn: serverTimestamp() });
  } else {
    b.set(doc(db, `colocaciones/${fecha}_${hora.replace(':', '')}`), { turnoId: turnoRef.id, fecha, hora, creadoEn: serverTimestamp() });
    b.set(doc(db, `aparatos/holter_${fecha}_${r.aparato}`), { tipo: 'holter', fecha, hora, numero: r.aparato, turnoId: turnoRef.id, creadoEn: serverTimestamp() });
  }
  if (!r.sinRitmo) {
    const d = ritmo.data();
    b.set(ritmoRef, d ? { ventana: d.ventana, cantidad: d.cantidad + 1, ultimoTurno: turnoRef.id } : { ventana: serverTimestamp(), cantidad: 1, ultimoTurno: turnoRef.id });
  }
  if (!r.sinReserva) {
    const [y, m, d] = fecha.split('-').map(Number);
    b.set(doc(db, `reservasWeb/${dni}`), { turnoId: turnoRef.id, hasta: r.hasta ?? new Date(Date.UTC(y, m - 1, d) + 27 * 3600_000), creadoEn: serverTimestamp() });
  }
  if (cupo) b.set(doc(db, `cuposPami/sosa_${fecha}_${cupo}`), { turnoId: turnoRef.id, medicoId: 'sosa', fecha, cupo, creadoEn: serverTimestamp() });
  return b.commit();
}

describe('turnos desde la página (sin cuenta)', () => {
  it('sin cuenta se ven los horarios libres pero no los datos', async () => {
    const db = anonimo().firestore();
    await assertSucceeds(getDoc(doc(db, 'agendas/sosa')));
    await assertSucceeds(getDocs(query(collection(db, 'ocupacion'), where('medicoId', '==', 'sosa'))));
    await assertFails(getDoc(doc(db, 'reservasWeb/11111111')));
  });
  it('reserva un horario libre sin cuenta', async () => {
    await assertSucceeds(reservarWeb());
  });
  it('el mismo horario no dos veces, y un solo turno por DNI a la vez', async () => {
    await assertSucceeds(reservarWeb());
    await assertFails(reservarWeb({ dni: '55555555' }));
    await assertFails(reservarWeb({ hora: '10:00' }));
    await assertSucceeds(reservarWeb({ dni: '55555555', hora: '10:00' }));
  });
  it('sin la reserva por DNI, no; y la reserva vence con el día del turno (no antes)', async () => {
    await assertFails(reservarWeb({ sinReserva: true }));
    await assertFails(reservarWeb({ hasta: new Date(Date.now() + 365 * 86_400_000) }));
  });
  it('no inventa datos: personal, arancel, Holter, cuenta de otro', async () => {
    await assertFails(reservarWeb({ extra: { creadoPorRol: 'RECEPCIONISTA' } }));
    await assertFails(reservarWeb({ obraSocial: 'Particular', arancel: 1 }));
    await assertFails(reservarWeb({ motivo: 'Holter' })); // sin aparato ni horario de colocación
    await assertFails(reservarWeb({ extra: { pacienteUid: 'uid-pac' } }));
    await assertFails(reservarWeb({ extra: { estado: 'ATENDIDO' } }));
    await assertFails(reservarWeb({ hora: '09:15' }));
  });
  it('particular queda con el valor de la consulta', async () => {
    await assertSucceeds(reservarWeb({ obraSocial: 'Particular' }));
  });
  it('Holter desde la página: con un aparato libre y en el horario de colocación', async () => {
    await assertSucceeds(reservarWeb({ aparato: 0, hora: '08:15' }));
    // mismo aparato el mismo día, no; otro horario de colocación con el otro aparato, sí
    await assertFails(reservarWeb({ aparato: 0, hora: '08:30', dni: '55555555' }));
    await assertSucceeds(reservarWeb({ aparato: 1, hora: '08:30', dni: '55555555' }));
    // no hay un tercero, ni fuera de la grilla de colocación, ni sin tomar aparato
    await assertFails(reservarWeb({ aparato: 2, hora: '08:45', dni: '66666666' }));
    await assertFails(reservarWeb({ aparato: 0, hora: '08:20', dni: '66666666', fecha: masDias(LUNES, 1) }));
    await assertFails(reservarWeb({ motivo: 'Holter', hora: '08:45', dni: '66666666', fecha: masDias(LUNES, 1) }));
    // los aparatos y horarios de colocación se ven sin cuenta (no tienen datos personales)
    const db = anonimo().firestore();
    await assertSucceeds(getDocs(query(collection(db, 'aparatos'), where('fecha', '>=', LUNES))));
    await assertSucceeds(getDocs(query(collection(db, 'colocaciones'), where('fecha', '==', LUNES))));
    await assertSucceeds(getDoc(doc(db, 'equipos/holter')));
  });
  it('freno: como mucho 6 turnos cada 10 minutos desde la página', async () => {
    for (let i = 0; i < 6; i++) {
      await assertSucceeds(reservarWeb({ dni: `7000000${i}`, hora: ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30'][i], obraSocial: 'OSDE' }));
    }
    await assertFails(reservarWeb({ dni: '70000009', hora: '11:00' }));
    // ni salteando el contador, ni volviéndolo a 1
    await assertFails(reservarWeb({ dni: '70000009', hora: '11:00', sinRitmo: true }));
    const db = anonimo().firestore();
    await assertFails(setDoc(doc(db, 'ritmoWeb/actual'), { ventana: serverTimestamp(), cantidad: 1, ultimoTurno: 'x' }));
  });
  it('al colocar el Holter se anota cuándo lo devuelve (en el turno y en el aparato)', async () => {
    await assertSucceeds(comoRecepcion({ hora: '09:00', aparato: 0, fecha: masDias(LUNES, 4) }));
    const db = recepcion().firestore();
    const t = (await getDocs(query(collection(db, 'turnos'), where('motivo', '==', 'Holter')))).docs[0];
    const ap = doc(db, `aparatos/holter_${masDias(LUNES, 4)}_0`);
    const lunes = masDias(LUNES, 7);
    const mal = writeBatch(db);
    mal.update(t.ref, { estado: 'ATENDIDO', devuelveFecha: lunes, devuelveHora: '8:15', actualizadoPor: 'uid-rec', actualizadoEn: serverTimestamp() });
    await assertFails(mal.commit());
    // el aparato no puede decir otra cosa que el turno
    const distinto = writeBatch(db);
    distinto.update(t.ref, { estado: 'ATENDIDO', devuelveFecha: lunes, devuelveHora: '08:15', actualizadoPor: 'uid-rec', actualizadoEn: serverTimestamp() });
    distinto.update(ap, { devuelveFecha: lunes, devuelveHora: '09:00' });
    await assertFails(distinto.commit());
    const b = writeBatch(db);
    b.update(t.ref, { estado: 'ATENDIDO', devuelveFecha: lunes, devuelveHora: '08:15', actualizadoPor: 'uid-rec', actualizadoEn: serverTimestamp() });
    b.update(ap, { devuelveFecha: lunes, devuelveHora: '08:15' });
    await assertSucceeds(b.commit());
    // un turno sin aparato no lleva devolución
    await assertFails(updateDoc(doc(db, 'turnos/t1'), { devuelveFecha: lunes, devuelveHora: '08:15', actualizadoPor: 'uid-rec' }));
  });
  it('PAMI: 3 cupos a la mañana y 3 a la tarde', async () => {
    await assertSucceeds(reservarWeb({ obraSocial: 'PAMI', dni: '60000001', hora: '08:00', cupo: 'M_1' }));
    await assertSucceeds(reservarWeb({ obraSocial: 'PAMI', dni: '60000002', hora: '08:30', cupo: 'M_2' }));
    await assertSucceeds(reservarWeb({ obraSocial: 'PAMI', dni: '60000003', hora: '10:00', cupo: 'M_3' }));
    // El cuarto de la mañana no entra: ni repitiendo un cupo, ni con un cupo de la tarde, ni sin cupo
    await assertFails(reservarWeb({ obraSocial: 'PAMI', dni: '60000004', hora: '10:30', cupo: 'M_1' }));
    await assertFails(reservarWeb({ obraSocial: 'PAMI', dni: '60000004', hora: '10:30', cupo: 'T_1' }));
    await assertFails(reservarWeb({ obraSocial: 'PAMI', dni: '60000004', hora: '10:30', cupo: null }));
    await assertFails(reservarWeb({ obraSocial: 'PAMI', dni: '60000004', hora: '10:30', cupo: 'M_4' }));
    // A la tarde sí; y como particular a la mañana también
    await assertSucceeds(reservarWeb({ obraSocial: 'PAMI', dni: '60000004', hora: '17:00', cupo: 'T_1' }));
    await assertSucceeds(reservarWeb({ obraSocial: 'Particular', dni: '60000005', hora: '10:30' }));
  });
  it('recepción cancela: se liberan el horario, el cupo y la reserva por DNI', async () => {
    await assertSucceeds(reservarWeb({ obraSocial: 'PAMI' }));
    const db = recepcion().firestore();
    const t = (await getDocs(query(collection(db, 'turnos'), where('pacienteId', '==', '44444444')))).docs[0];
    const b = writeBatch(db);
    b.update(t.ref, { estado: 'CANCELADO', actualizadoPor: 'uid-rec', actualizadoEn: serverTimestamp() });
    b.delete(doc(db, `ocupacion/sosa_${LUNES}_0930`));
    b.delete(doc(db, `cuposPami/sosa_${LUNES}_M_1`));
    b.delete(doc(db, 'reservasWeb/44444444'));
    await assertSucceeds(b.commit());
    await assertSucceeds(reservarWeb({ obraSocial: 'PAMI' }));
  });
  it('sin cuenta no se borra ni se cambia un cupo', async () => {
    await assertSucceeds(reservarWeb({ obraSocial: 'PAMI' }));
    await assertFails(deleteDoc(doc(anonimo().firestore(), `cuposPami/sosa_${LUNES}_M_1`)));
    await assertFails(deleteDoc(doc(anonimo().firestore(), 'reservasWeb/44444444')));
  });
  it('recepción da un turno PAMI tomando un cupo', async () => {
    await assertSucceeds(reservarWeb({ obraSocial: 'PAMI', dni: '60000001', hora: '08:00', cupo: 'M_1' }));
    const db = recepcion().firestore();
    const turnoRef = doc(collection(db, 'turnos'));
    const b = writeBatch(db);
    b.set(turnoRef, {
      pacienteId: '11111111', pacienteDni: '11111111', pacienteUid: 'uid-pac', pacienteNombre: 'Ana', pacienteTelefono: '', pacienteEmail: '',
      medicoId: 'sosa', medicoNombre: 'Dra. Sosa', especialidad: 'Cardiología', fecha: LUNES, hora: '11:00', motivo: 'Consulta',
      modalidadPago: 'Obra Social', obraSocialNombre: 'PAMI', arancel: 0, estado: 'PENDIENTE',
      creadoPorUid: 'uid-rec', creadoPorNombre: 'Recepción', creadoPorRol: 'RECEPCIONISTA',
      busqueda: 'ana 11111111', recordatorio24hEnviado: false, creadoEn: serverTimestamp(), cupoPami: 'M_2',
    });
    b.set(doc(db, `ocupacion/sosa_${LUNES}_1100`), { turnoId: turnoRef.id, medicoId: 'sosa', fecha: LUNES, hora: '11:00', creadoEn: serverTimestamp() });
    b.set(doc(db, `cuposPami/sosa_${LUNES}_M_2`), { turnoId: turnoRef.id, medicoId: 'sosa', fecha: LUNES, cupo: 'M_2', creadoEn: serverTimestamp() });
    await assertSucceeds(b.commit());
  });
});

describe('telemedicina (consulta online desde la página)', () => {
  const tele = (datos: Record<string, unknown>) => env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'ajustesPublicos/telemedicina'), { activa: true, precio: 30000, linkPago: 'https://mpago.la/x', alias: 'cemecard', medicoId: 'sosa', ...datos }));
  const online = (extra: Record<string, unknown> = {}, r: ReservaWeb = {}) => reservarWeb({
    obraSocial: 'Particular', arancel: 30000, ...r,
    extra: { online: true, salaVideo: 'CEMECARD-AbCdEfGh23456789', ...extra },
  });
  it('activa y con link de pago: se reserva particular al precio de los ajustes', async () => {
    await tele({});
    await assertSucceeds(online());
  });
  it('desactivada o sin link de pago, no', async () => {
    await tele({ activa: false });
    await assertFails(online());
    await tele({ linkPago: '' });
    await assertFails(online());
  });
  it('no se cambia el precio, la obra social, la sala ni el estudio', async () => {
    await tele({});
    await assertFails(online({}, { arancel: 18000 }));
    await assertFails(online({}, { obraSocial: 'OSDE', arancel: 0 }));
    await assertFails(online({ salaVideo: 'sala-facil' }));
    await assertFails(online({}, { motivo: 'ECG' }));
    await assertFails(reservarWeb({ extra: { salaVideo: 'CEMECARD-AbCdEfGh23456789' } }));
  });
  it('solo administración cambia los ajustes; cualquiera los lee', async () => {
    await assertSucceeds(getDoc(doc(anonimo().firestore(), 'ajustesPublicos/telemedicina')));
    const datos = { activa: true, precio: 30000, linkPago: 'https://mpago.la/x', alias: 'cemecard', medicoId: 'sosa', actualizadoEn: serverTimestamp() };
    await assertFails(setDoc(doc(anonimo().firestore(), 'ajustesPublicos/telemedicina'), { ...datos, actualizadoPor: 'x' }));
    await assertFails(setDoc(doc(recepcion().firestore(), 'ajustesPublicos/telemedicina'), { ...datos, actualizadoPor: 'uid-rec' }));
    await assertFails(setDoc(doc(admin().firestore(), 'ajustesPublicos/telemedicina'), { ...datos, linkPago: 'javascript:alert(1)', actualizadoPor: 'uid-adm' }));
    await assertSucceeds(setDoc(doc(admin().firestore(), 'ajustesPublicos/telemedicina'), { ...datos, actualizadoPor: 'uid-adm' }));
  });
});

describe('espacio de los informes', () => {
  it('administración suma el tamaño de los archivos; sin cuenta no', async () => {
    const q = (db: Firestore) => getAggregateFromServer(query(collection(db, 'estudios'), where('archivoTamano', '>', 0)), { n: count(), total: sum('archivoTamano') });
    await assertSucceeds(q(admin().firestore()));
    await assertFails(q(anonimo().firestore()));
  });
});

describe('estudios: modificar y "borrar" (se oculta, no se elimina)', () => {
  const marca = (uid: string) => ({ borrado: true, borradoPorUid: uid, borradoPorNombre: 'X', borradoEn: serverTimestamp() });
  it('recepción corrige datos y borra uno no informado (queda anulado y oculto)', async () => {
    const db = recepcion().firestore();
    await assertSucceeds(updateDoc(doc(db, 'estudios/s1'), { motivo: 'Palpitaciones', fecha: '2026-12-02', tipo: 'Holter', titulo: 'Holter' }));
    await assertSucceeds(updateDoc(doc(db, 'estudios/s1'), {
      estado: 'ANULADO', anuladoMotivo: 'Borrado', anuladoPorUid: 'uid-rec', anuladoPorNombre: 'Rec', anuladoEn: serverTimestamp(), ...marca('uid-rec'),
    }));
    await assertFails(deleteDoc(doc(db, 'estudios/s1')));
  });
  it('uno ya anulado se puede borrar, pero no tocar nada más', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'estudios/s1'), { estado: 'ANULADO', anuladoMotivo: 'ERROR' });
    });
    const db = recepcion().firestore();
    await assertFails(updateDoc(doc(db, 'estudios/s1'), { ...marca('uid-rec'), motivo: 'otro' }));
    await assertFails(updateDoc(doc(db, 'estudios/s1'), marca('uid-otro')));
    await assertFails(updateDoc(doc(paciente().firestore(), 'estudios/s1'), marca('uid-pac')));
    await assertSucceeds(updateDoc(doc(db, 'estudios/s1'), marca('uid-rec')));
  });
  it('uno informado: recepción no lo borra, administración sí', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'estudios/s1'), { estado: 'INFORMADO' });
    });
    const borrar = (uid: string) => ({ estado: 'ANULADO', anuladoMotivo: 'Borrado', anuladoPorUid: uid, anuladoPorNombre: 'X', anuladoEn: serverTimestamp(), ...marca(uid) });
    await assertFails(updateDoc(doc(recepcion().firestore(), 'estudios/s1'), borrar('uid-rec')));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'estudios/s1'), borrar('uid-adm')));
  });
});

describe('fotos de la página', () => {
  const foto = (uid: string) => ({ datos: 'abc', tipo: 'image/jpeg', pie: 'Congreso', orden: 0, posicion: 'center', creadoEn: serverTimestamp(), creadoPor: uid });
  it('las ve cualquiera; solo administración sube, cambia y quita', async () => {
    await assertSucceeds(setDoc(doc(admin().firestore(), 'galeria/f1'), foto('uid-adm')));
    await assertSucceeds(getDocs(collection(anonimo().firestore(), 'galeria')));
    await assertFails(setDoc(doc(recepcion().firestore(), 'galeria/f2'), foto('uid-rec')));
    await assertFails(setDoc(doc(anonimo().firestore(), 'galeria/f3'), foto('x')));
    await assertFails(setDoc(doc(admin().firestore(), 'galeria/f4'), { ...foto('uid-adm'), virus: true }));
    await assertSucceeds(updateDoc(doc(admin().firestore(), 'galeria/f1'), { pie: 'Otro', orden: 2 }));
    await assertFails(updateDoc(doc(admin().firestore(), 'galeria/f1'), { datos: 'xyz' }));
    await assertFails(deleteDoc(doc(recepcion().firestore(), 'galeria/f1')));
    await assertSucceeds(deleteDoc(doc(admin().firestore(), 'galeria/f1')));
    await assertSucceeds(setDoc(doc(admin().firestore(), 'ajustesPublicos/galeria'), { propias: true, actualizadoEn: serverTimestamp(), actualizadoPor: 'uid-adm' }));
    await assertFails(setDoc(doc(recepcion().firestore(), 'ajustesPublicos/galeria'), { propias: false, actualizadoEn: serverTimestamp(), actualizadoPor: 'uid-rec' }));
  });
});
