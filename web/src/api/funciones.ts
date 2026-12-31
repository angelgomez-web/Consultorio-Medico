/**
 * Operaciones que antes hacía el servidor (Cloud Functions) y ahora corren en el navegador,
 * porque el proyecto está en el plan gratuito (Spark). La seguridad NO depende de este código:
 * cada escritura la validan las reglas de Firestore (firestore.rules), probadas en pruebas-reglas/.
 * Acá solo se arma la escritura correcta y se dan mensajes claros.
 */
import { deleteApp, FirebaseError, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator, createUserWithEmailAndPassword, inMemoryPersistence, initializeAuth, signOut, updateProfile,
} from 'firebase/auth';
import {
  arrayUnion, collection, doc, getCountFromServer, getDoc, getDocs, limit, query, runTransaction,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, type QueryConstraint,
} from 'firebase/firestore';
import { contextoAparatos, cambiarEstadoTurno, obtenerUsuario, perfilActual, vincularEstudioConTurno } from './datos';
import { auth, configFirebase, db, usarEmuladores } from '../lib/firebase';
import { normalizar, soloDigitos, tokensBusqueda } from '../lib/texto';
import { agendaPorDefecto, CUPOS_PAMI_POR_FRANJA, evaluarDisponibilidad, franjaDeHora, horariosOfrecidos, idOcupacion, type Agenda } from '../logic/agenda';
import { AGENDA_APARATOS_POR_DEFECTO, aparatoDelMotivo, APARATOS_POR_DEFECTO, idColocacion, type AgendaAparatos, ESTADOS_ABIERTOS, MODALIDADES, NOMBRE_APARATO, type TipoAparato, ROLES_PERSONAL, TIPOS_ESTUDIO, type EstadoTurno, type Modalidad } from '../logic/dominio';
import { aparatosDelDia, elegirAparato, primerHorarioAparato, type AparatoDelDia } from '../logic/aparatos';
import { calcularEstadisticas, periodoAnterior, type ResultadoEstadisticas as ResultadoCalculo, type TurnoParaEstadistica } from '../logic/estadisticas';
import { ahoraLocal, aMinutos, deMinutos, diaSemana, diasEntre, esFechaValida, esHoraValida, sumarDias } from '../logic/fechas';
import { calcularGeografia, type UbicacionPaciente } from '../logic/ubicacion';
import type { Disponibilidad, Turno, Usuario } from '../types';
import { leerTelemedicina, nuevaSalaVideo, telemedicinaDisponible } from '../lib/telemedicina';

export interface DatosRegistroPaciente {
  nombre: string;
  dni: string;
  telefono: string;
  obraSocial: string;
  nroAfiliado: string;
  medicoCabeceraId: string;
  /** Médico de cabecera escrito a mano (puede ser de otro consultorio). */
  medicoCabecera?: string;
  direccion?: string;
  fotoPerfil: string;
  provincia: string;
  ciudad: string;
  barrio: string;
}

export interface DatosReserva {
  medicoId: string;
  fecha: string;
  hora: string;
  motivo: string;
  modalidadPago: 'Obra Social' | 'Particular';
  obraSocial: string;
  /** Solo personal: DNI del paciente. */
  pacienteDni?: string;
  /** Solo personal: datos para dar de alta al paciente si no existe. */
  pacienteNuevo?: { nombre: string; telefono: string; email: string; direccion?: string; provincia?: string; ciudad?: string; barrio?: string };
  /** Estudio pedido por el médico al que corresponde este turno (sale de las tareas de secretaría). */
  estudioId?: string;
  /** Turno que se reprograma. */
  reprogramadoDe?: string;
}

/** Turno pedido desde la página, sin cuenta. */
export interface DatosReservaWeb {
  medicoId: string;
  fecha: string;
  hora: string;
  motivo: string;
  /** 'Particular' o el nombre de la obra social. */
  obraSocial: string;
  nombre: string;
  dni: string;
  telefono: string;
  /** Consulta online: particular, con el profesional y el precio de los ajustes de telemedicina. */
  online?: boolean;
}

/** Horarios para la página: si es PAMI, solo los de las franjas que todavía tienen cupo. */
export interface DisponibilidadWeb extends Disponibilidad {
  /** Hay horarios libres, pero no para PAMI (se ofrece atenderse como particular). */
  sinCupoPami: boolean;
}

export interface AparatosDelDia {
  tipo: TipoAparato;
  nombre: string;
  cantidad: number;
  /** Aparatos libres ese día y desde qué hora se puede dar cada uno. */
  aparatos: AparatoDelDia[];
  libres: number;
  /** Primer horario posible (null = sin restricción; undefined = no queda ninguno). */
  desde: string | null | undefined;
}

export interface DatosUsuarioPersonal {
  email: string;
  password: string;
  nombre: string;
  telefono: string;
  rol: 'MEDICO' | 'RECEPCIONISTA' | 'ADMIN';
  medico?: { medicoId?: string; especialidad?: string; matricula?: string; consultorio?: string; valorConsulta?: number };
}

export type { Desglose, Resumen } from '../logic/estadisticas';

/** ¿De dónde son los pacientes del período? (pacientes distintos, no turnos) */
export interface Geografia {
  pacientes: number;
  sinDato: number;
  porLocalidad: { nombre: string; provincia: string; pacientes: number }[];
  porProvincia: { nombre: string; pacientes: number }[];
  barriosCapital: { nombre: string; pacientes: number }[];
  capitalSinBarrio: number;
}

export type ResultadoEstadisticas = ResultadoCalculo & {
  geografia: Geografia;
  /** Pacientes del período: con ficha nueva (creada en el período) o que ya venían. */
  pacientes: { nuevos: number; vuelven: number; listaNuevos: { dni: string; nombre: string; alta: string }[] };
  estudiosPendientes: number;
  alcance: 'medico' | 'clinica';
};


// ---------------- Utilidades ----------------
const MAX_TURNOS_ABIERTOS_PACIENTE = 5;

const esDenegado = (e: unknown) => e instanceof FirebaseError && (e.code === 'permission-denied' || e.code === 'firestore/permission-denied');

function falla(mensaje: string): never {
  throw new Error(mensaje);
}

function texto(valor: unknown, campo: string, opts: { min?: number; max?: number; opcional?: boolean } = {}): string {
  const { min = 1, max = 200, opcional = false } = opts;
  const limpio = typeof valor === 'string' ? valor.trim() : '';
  if (!limpio) return opcional ? '' : falla(`Falta completar: ${campo}.`);
  if (limpio.length < min) falla(`El campo "${campo}" es demasiado corto.`);
  if (limpio.length > max) falla(`El campo "${campo}" es demasiado largo.`);
  return limpio;
}

function dniValido(valor: unknown): string {
  const dni = soloDigitos(String(valor ?? ''));
  if (!/^\d{6,9}$/.test(dni)) falla('El DNI debe tener entre 6 y 9 números, sin puntos.');
  return dni;
}

function telefonoValido(valor: unknown, opcional = false): string {
  const tel = String(valor ?? '').replace(/[^\d+]/g, '');
  if (!tel && opcional) return '';
  if (tel.replace(/\D/g, '').length < 8) falla('El teléfono no es válido.');
  return tel;
}

function emailValido(valor: unknown, opcional = false): string {
  const email = String(valor ?? '').trim().toLowerCase();
  if (!email && opcional) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) falla('El correo electrónico no es válido.');
  return email;
}

/** Quién está usando la app, con su perfil (rol) leído de Firestore. */
async function sesion(): Promise<{ uid: string; perfil: Usuario }> {
  const u = auth.currentUser;
  if (!u) falla('Tenés que iniciar sesión.');
  // El perfil ya está en memoria desde el ingreso: no hace falta volver a pedirlo.
  const perfil = await perfilActual(u.uid);
  if (!perfil || perfil.activo === false) falla('Tu usuario no tiene permisos para esta acción.');
  return { uid: u.uid, perfil };
}

async function exigirRol(roles: readonly string[]) {
  const s = await sesion();
  if (!roles.includes(s.perfil.rol)) falla('No tenés permiso para realizar esta acción.');
  return s;
}

/** Cuenta con el correo confirmado y el token al día (las reglas leen email_verified del token). */
async function cuentaVerificada() {
  const u = auth.currentUser;
  if (!u) falla('Tenés que iniciar sesión.');
  await u.reload();
  if (!u.emailVerified || !u.email) falla('Primero confirmá tu correo con el enlace que te enviamos.');
  await u.getIdToken(true);
  return { uid: u.uid, email: u.email.toLowerCase() };
}

// ---------------- Cuentas ----------------
async function registrarPaciente(d: DatosRegistroPaciente): Promise<{ ok: boolean; vinculado: boolean }> {
  const { uid, email } = await cuentaVerificada();
  if (await obtenerUsuario(uid)) falla('Tu cuenta ya está registrada.');
  const dni = dniValido(d.dni);
  const nombre = texto(d.nombre, 'nombre', { min: 3, max: 120 });
  const telefono = telefonoValido(d.telefono);
  const cabecera = texto(d.medicoCabeceraId, 'profesional', { opcional: true, max: 60 });
  if (d.fotoPerfil && (!d.fotoPerfil.startsWith('data:image/') || d.fotoPerfil.length > 200_000)) {
    falla('La foto de perfil no es válida o es demasiado grande.');
  }
  const perfil = {
    nombre, email, rol: 'PACIENTE', pacienteId: dni, telefono, fotoPerfil: d.fotoPerfil || '', activo: true, creadoEn: serverTimestamp(),
    // Constancia de que aceptó la política de privacidad (casilla obligatoria al registrarse).
    privacidadAceptadaEn: serverTimestamp(),
  };
  const pacRef = doc(db, 'pacientes', dni);
  const usuarioRef = doc(db, 'usuarios', uid);

  // 1) Ficha nueva. Si el DNI ya existe, las reglas lo rechazan y probamos vincularla.
  try {
    const b = writeBatch(db);
    b.set(pacRef, {
      dni, nombre, nombreNormalizado: normalizar(nombre), tokens: tokensBusqueda(nombre, dni),
      telefono, email,
      obraSocial: texto(d.obraSocial, 'obra social', { opcional: true, max: 80 }) || 'Particular',
      nroAfiliado: texto(d.nroAfiliado, 'número de afiliado', { opcional: true, max: 40 }),
      medicoCabeceraId: cabecera, medicosIds: cabecera ? [cabecera] : [],
      medicoCabecera: texto(d.medicoCabecera, 'médico de cabecera', { opcional: true, max: 120 }),
      direccion: texto(d.direccion, 'dirección', { opcional: true, max: 120 }),
      provincia: texto(d.provincia, 'provincia', { max: 60 }),
      ciudad: texto(d.ciudad, 'localidad', { min: 2, max: 80 }),
      barrio: texto(d.barrio, 'barrio', { opcional: true, max: 80 }),
      fechaNacimiento: '', uid, creadoEn: serverTimestamp(),
    });
    b.set(usuarioRef, perfil);
    await b.commit();
    return { ok: true, vinculado: false };
  } catch (e) {
    if (!esDenegado(e)) throw e;
  }

  // 2) La clínica ya lo tenía cargado: se vincula solo si el correo de la ficha es el mismo.
  try {
    const b = writeBatch(db);
    b.update(pacRef, { uid, ...(cabecera ? { medicosIds: arrayUnion(cabecera) } : {}), actualizadoEn: serverTimestamp() });
    b.set(usuarioRef, perfil);
    await b.commit();
    return { ok: true, vinculado: true };
  } catch (e) {
    if (esDenegado(e)) {
      falla('Ese DNI ya está registrado en la clínica con otro correo (o sin correo). Pedile a recepción que cargue tu correo actual y volvé a intentarlo.');
    }
    throw e;
  }
}

async function activarAdminInicial({ nombre }: { nombre: string }): Promise<{ ok: boolean }> {
  const { uid, email } = await cuentaVerificada();
  if (await obtenerUsuario(uid)) falla('Tu cuenta ya tiene un rol asignado.');
  try {
    await setDoc(doc(db, 'usuarios', uid), {
      nombre: texto(nombre, 'nombre', { min: 3, max: 120 }), email, rol: 'ADMIN', telefono: '', fotoPerfil: '', activo: true, creadoEn: serverTimestamp(),
    });
  } catch (e) {
    if (esDenegado(e)) falla('Esta cuenta no está habilitada como administrador inicial.');
    throw e;
  }
  return { ok: true };
}

/** Crea la cuenta con una "segunda sesión" aparte, así el administrador no pierde la suya. */
async function crearCuentaAparte(email: string, password: string, nombre: string): Promise<string> {
  const app = initializeApp(configFirebase, `altas-${Date.now()}`);
  try {
    const authAparte = initializeAuth(app, { persistence: inMemoryPersistence });
    if (usarEmuladores) connectAuthEmulator(authAparte, 'http://127.0.0.1:9099', { disableWarnings: true });
    const cred = await createUserWithEmailAndPassword(authAparte, email, password);
    await updateProfile(cred.user, { displayName: nombre });
    await signOut(authAparte);
    return cred.user.uid;
  } catch (e) {
    if (e instanceof FirebaseError && e.code === 'auth/email-already-in-use') falla('Ya existe una cuenta con ese correo.');
    throw e;
  } finally {
    await deleteApp(app);
  }
}

async function crearUsuarioPersonal(d: DatosUsuarioPersonal): Promise<{ ok: boolean; uid: string }> {
  await exigirRol(['ADMIN']);
  const email = emailValido(d.email);
  const nombre = texto(d.nombre, 'nombre', { min: 3, max: 120 });
  const telefono = telefonoValido(d.telefono, true);
  const password = texto(d.password, 'contraseña', { min: 8, max: 100 });
  if (!['MEDICO', 'RECEPCIONISTA', 'ADMIN'].includes(d.rol)) falla('El rol no es válido.');

  // Médicos: vincular a un profesional existente o crear uno nuevo.
  let medicoId: string | null = null;
  let medicoNuevo: Record<string, unknown> | null = null;
  if (d.rol === 'MEDICO') {
    const m = d.medico ?? {};
    if (m.medicoId) {
      medicoId = m.medicoId;
      const snap = await getDoc(doc(db, 'medicos', medicoId));
      if (!snap.exists()) falla('El profesional elegido no existe.');
      if (snap.data().uid) falla('Ese profesional ya tiene un usuario asignado.');
    } else {
      medicoId = doc(collection(db, 'medicos')).id;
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

  const uid = await crearCuentaAparte(email, password, nombre);
  const b = writeBatch(db);
  if (medicoId && medicoNuevo) {
    b.set(doc(db, 'medicos', medicoId), { ...medicoNuevo, uid });
    b.set(doc(db, 'agendas', medicoId), agendaPorDefecto(medicoId));
  } else if (medicoId) {
    b.update(doc(db, 'medicos', medicoId), { uid });
  }
  b.set(doc(db, 'usuarios', uid), {
    nombre, email, rol: d.rol, telefono, fotoPerfil: '', medicoId, activo: true, creadoEn: serverTimestamp(),
  });
  try {
    await b.commit();
  } catch (e) {
    throw new Error(`Se creó la cuenta de ${email}, pero no se pudo guardar su perfil (${(e as Error).message}). Volvé a intentarlo o avisá al soporte.`);
  }
  return { ok: true, uid };
}

/** Desactivar quita todo el acceso a los datos al instante (las reglas lo miran en cada lectura). */
async function cambiarAccesoUsuario({ uid, activo }: { uid: string; activo: boolean }): Promise<{ ok: boolean }> {
  const s = await exigirRol(['ADMIN']);
  if (uid === s.uid) falla('No podés desactivar tu propio usuario.');
  await updateDoc(doc(db, 'usuarios', uid), { activo, actualizadoEn: serverTimestamp() });
  return { ok: true };
}

/** Busca cuentas por DNI (las de pacientes) o por correo. Solo administración. */
async function buscarCuentas(textoBusqueda: string): Promise<Usuario[]> {
  await exigirRol(['ADMIN']);
  const t = textoBusqueda.trim();
  const dni = soloDigitos(t);
  const consultas = t.includes('@')
    ? [query(collection(db, 'usuarios'), where('email', '==', t.toLowerCase()), limit(10)), query(collection(db, 'usuarios'), where('email', '==', t), limit(10))]
    : dni.length >= 6 ? [query(collection(db, 'usuarios'), where('pacienteId', '==', dni), limit(10))] : [];
  if (!consultas.length) falla('Escribí un DNI (solo números) o un correo completo.');
  const snaps = await Promise.all(consultas.map((q) => getDocs(q)));
  const vistos = new Map<string, Usuario>();
  snaps.forEach((sn) => sn.docs.forEach((d) => vistos.set(d.id, { ...(d.data() as Omit<Usuario, 'uid'>), uid: d.id })));
  return [...vistos.values()];
}

/**
 * Cambia el rol de otra cuenta (p. ej. el secretario que se registró como paciente pasa a Recepción).
 * Si pasa a médico, queda vinculado al profesional elegido; si deja de serlo, el profesional queda libre.
 */
async function cambiarRolUsuario({ uid, rol, medicoId }: { uid: string; rol: Usuario['rol']; medicoId?: string }): Promise<{ ok: boolean }> {
  const s = await exigirRol(['ADMIN']);
  if (uid === s.uid) falla('No podés cambiar tu propio rol.');
  if (!['PACIENTE', 'MEDICO', 'RECEPCIONISTA', 'ADMIN'].includes(rol)) falla('El rol no es válido.');
  const ref = doc(db, 'usuarios', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) falla('La cuenta ya no existe.');
  const actual = snap.data() as Usuario;
  if (rol === 'PACIENTE' && !actual.pacienteId) falla('Esta cuenta no tiene datos de paciente: no puede pasar a paciente.');
  const b = writeBatch(db);
  let nuevoMedico: string | null = null;
  if (rol === 'MEDICO') {
    nuevoMedico = texto(medicoId, 'profesional', { max: 60 });
    const m = await getDoc(doc(db, 'medicos', nuevoMedico));
    if (!m.exists()) falla('El profesional elegido no existe.');
    if (m.data().uid && m.data().uid !== uid) falla('Ese profesional ya tiene otro usuario vinculado.');
    b.update(m.ref, { uid });
  }
  // Si era médico de otro profesional, ese profesional queda sin usuario.
  if (actual.medicoId && actual.medicoId !== nuevoMedico) {
    const viejo = await getDoc(doc(db, 'medicos', actual.medicoId));
    if (viejo.exists() && viejo.data().uid === uid) b.update(viejo.ref, { uid: null });
  }
  b.update(ref, { rol, medicoId: nuevoMedico, actualizadoEn: serverTimestamp(), actualizadoPor: s.uid });
  await b.commit();
  return { ok: true };
}

// ---------------- Turnos ----------------
/**
 * Holter / MAPA: los coloca recepción en su propio horario (de lunes a viernes, por la mañana,
 * cada 15 min por defecto). Holter y MAPA comparten la grilla: uno por horario.
 */
async function horariosAparatos(fecha: string): Promise<Disponibilidad> {
  if (!esFechaValida(fecha)) falla('La fecha no es válida.');
  const [cfgSnap, feriado, tomadas] = await Promise.all([
    getDoc(doc(db, 'equipos', 'agenda')),
    getDoc(doc(db, 'feriados', fecha)),
    getDocs(query(collection(db, 'colocaciones'), where('fecha', '==', fecha))),
  ]);
  const cfg = { ...AGENDA_APARATOS_POR_DEFECTO, ...(cfgSnap.data() as Partial<AgendaAparatos> | undefined) };
  const ahora = ahoraLocal();
  if (fecha < ahora.fecha) return { ok: false, motivo: 'No se pueden reservar fechas anteriores a hoy.', slots: [] };
  if (feriado.exists()) return { ok: false, motivo: `Clínica cerrada: ${String(feriado.data().motivo ?? 'Feriado')}`, slots: [] };
  const ds = diaSemana(fecha);
  if (ds < 1 || ds > 5) return { ok: false, motivo: 'Holter y MAPA se colocan de lunes a viernes.', slots: [] };
  const ocupadas = new Set(tomadas.docs.map((d) => String(d.data().hora)));
  const slots: Disponibilidad['slots'] = [];
  for (let m = aMinutos(cfg.inicio); m < aMinutos(cfg.fin); m += cfg.intervalo) {
    const hora = deMinutos(m);
    if (fecha === ahora.fecha && m <= ahora.minutos) slots.push({ hora, disponible: false, estadoTexto: 'Horario pasado' });
    else if (ocupadas.has(hora)) slots.push({ hora, disponible: false, estadoTexto: 'Ocupado' });
    else slots.push({ hora, disponible: true, estadoTexto: 'Disponible' });
  }
  const hay = slots.some((s) => s.disponible);
  return { ok: hay, motivo: hay ? '' : 'No quedan horarios de colocación ese día.', slots };
}

async function horariosDisponibles({ medicoId, fecha, motivo = '' }: { medicoId: string; fecha: string; motivo?: string }): Promise<Disponibilidad> {
  if (aparatoDelMotivo(motivo)) return horariosAparatos(fecha);
  if (!esFechaValida(fecha)) falla('La fecha no es válida.');
  const [agendaSnap, feriado, ocupadas] = await Promise.all([
    getDoc(doc(db, 'agendas', medicoId)),
    getDoc(doc(db, 'feriados', fecha)),
    getDocs(query(collection(db, 'ocupacion'), where('medicoId', '==', medicoId), where('fecha', '==', fecha))),
  ]);
  // Sin horarios guardados no se puede reservar (las reglas validan contra la agenda guardada).
  if (!agendaSnap.exists()) return { ok: false, motivo: 'Este profesional todavía no tiene horarios guardados. Configuralos en Horarios y guardá.', slots: [] };
  return evaluarDisponibilidad({
    agenda: { ...agendaPorDefecto(medicoId), ...(agendaSnap.data() as Partial<Agenda>) },
    fecha,
    feriado: feriado.exists() ? { motivo: String(feriado.data().motivo ?? 'Feriado') } : null,
    ocupadas: new Set(ocupadas.docs.map((o) => String(o.data().hora))),
    ahora: ahoraLocal(),
  });
}

/** Holter / MAPA: cuántos aparatos hay y cuántos quedan libres ese día. null si el estudio no usa aparato. */
async function aparatosLibres({ motivo, fecha }: { motivo: string; fecha: string }): Promise<AparatosDelDia | null> {
  const tipo = aparatoDelMotivo(motivo);
  if (!tipo || !esFechaValida(fecha)) return null;
  const [eq, ctx] = await Promise.all([getDoc(doc(db, 'equipos', tipo)), contextoAparatos(tipo, fecha)]);
  const c = eq.data()?.cantidad;
  const cantidad = typeof c === 'number' ? c : APARATOS_POR_DEFECTO;
  const aparatos = aparatosDelDia(cantidad, fecha, ctx.usos, ctx.inicio, ctx.esFeriado);
  return { tipo, nombre: NOMBRE_APARATO[tipo], cantidad, aparatos, libres: aparatos.length, desde: primerHorarioAparato(aparatos) };
}

// ---------------- Cupos PAMI ----------------
async function leerAgenda(medicoId: string): Promise<Agenda> {
  const snap = await getDoc(doc(db, 'agendas', medicoId));
  return { ...agendaPorDefecto(medicoId), ...(snap.data() as Partial<Agenda> | undefined) };
}

/** Cupos PAMI ya tomados ese día con ese profesional ('M_1', 'T_2', ...). */
async function cuposPamiTomados(medicoId: string, fecha: string): Promise<Set<string>> {
  const snap = await getDocs(query(collection(db, 'cuposPami'), where('medicoId', '==', medicoId), where('fecha', '==', fecha)));
  return new Set(snap.docs.map((c) => String(c.data().cupo)));
}

/** El primer cupo libre de la franja de ese horario, o null si ya se usaron los 3. */
function cupoLibre(agenda: Agenda, fecha: string, hora: string, tomados: Set<string>): string | null {
  const franja = franjaDeHora(agenda, fecha, hora);
  for (let n = 1; n <= CUPOS_PAMI_POR_FRANJA; n++) if (!tomados.has(`${franja}_${n}`)) return `${franja}_${n}`;
  return null;
}

async function reservarTurno(d: DatosReserva): Promise<{ ok: boolean; id: string }> {
  const { uid, perfil } = await sesion();
  const rol = perfil.rol;
  const medicoId = texto(d.medicoId, 'profesional', { max: 60 });
  if (!esFechaValida(d.fecha)) falla('La fecha no es válida.');
  if (!esHoraValida(d.hora)) falla('La hora no es válida.');
  const { fecha, hora } = d;
  if (!(TIPOS_ESTUDIO as readonly string[]).includes(d.motivo)) falla('El estudio o motivo no es válido.');
  if (!MODALIDADES.includes(d.modalidadPago as Modalidad)) falla('La modalidad de pago no es válida.');
  const obraSocialNombre = d.modalidadPago === 'Particular' ? 'Particular' : texto(d.obraSocial, 'obra social', { max: 80 });

  let dni: string;
  if (rol === 'PACIENTE') {
    dni = perfil.pacienteId || falla('Tu cuenta no tiene datos de paciente asociados.');
  } else {
    dni = dniValido(d.pacienteDni);
    if (rol === 'MEDICO' && medicoId !== perfil.medicoId) falla('Solo podés asignar turnos en tu propia agenda.');
  }

  // Todas las lecturas previas a la vez (antes iban una detrás de otra y se sumaban las demoras).
  const pacRef = doc(db, 'pacientes', dni);
  const [medicoSnap, disp, pacienteLeido, mios] = await Promise.all([
    getDoc(doc(db, 'medicos', medicoId)),
    horariosDisponibles({ medicoId, fecha, motivo: d.motivo }),
    getDoc(pacRef).then(
      (snap) => (snap.exists() ? snap.data() : null),
      (e) => {
        // Un médico no ve pacientes que no atiende (ni sabe si existen)
        if (esDenegado(e) && rol === 'MEDICO') return null;
        throw e;
      },
    ),
    rol === 'PACIENTE'
      ? getDocs(query(collection(db, 'turnos'), where('pacienteId', '==', dni), where('fecha', '>=', ahoraLocal().fecha)))
      : Promise.resolve(null),
  ]);
  if (!medicoSnap.exists() || medicoSnap.data().activo === false) falla('El profesional no está disponible.');
  const medico = medicoSnap.data();
  if (!disp.slots.find((s) => s.hora === hora && s.disponible)) falla(disp.motivo || 'Ese horario ya no está disponible. Elegí otro.');

  // Holter / MAPA: hay pocos aparatos y cada uno se coloca una vez por día (se retira a las 24 hs).
  const tipoAparato = aparatoDelMotivo(d.motivo);
  let aparato: number | null = null;
  if (tipoAparato) {
    const equipoRef = doc(db, 'equipos', tipoAparato);
    const [eq, ctx] = await Promise.all([getDoc(equipoRef), contextoAparatos(tipoAparato, fecha)]);
    const agendaRef = doc(db, 'equipos', 'agenda');
    const agendaAparatos = await getDoc(agendaRef);
    if (!eq.exists() || !agendaAparatos.exists()) {
      // La primera vez se guardan los valores por defecto (las reglas los necesitan para validar).
      if (rol !== 'ADMIN' && rol !== 'RECEPCIONISTA') falla('Para este estudio pedí el turno a recepción.');
      if (!eq.exists()) await setDoc(equipoRef, { cantidad: APARATOS_POR_DEFECTO, actualizadoEn: serverTimestamp(), actualizadoPor: uid });
      if (!agendaAparatos.exists()) await setDoc(agendaRef, { ...AGENDA_APARATOS_POR_DEFECTO, actualizadoEn: serverTimestamp(), actualizadoPor: uid });
    }
    const cantidad = eq.exists() ? Number(eq.data().cantidad) : APARATOS_POR_DEFECTO;
    const libres = aparatosDelDia(cantidad, fecha, ctx.usos, ctx.inicio, ctx.esFeriado);
    if (!libres.length) {
      falla(cantidad === 0
        ? `No hay aparatos de ${NOMBRE_APARATO[tipoAparato]} disponibles (están todos fuera de servicio).`
        : `Ese día ya están ocupados los ${cantidad} aparatos de ${NOMBRE_APARATO[tipoAparato]}. Elegí otro día.`);
    }
    // El aparato vuelve con el paciente anterior (al día siguiente a la misma hora; los del viernes, el lunes 08:15).
    aparato = elegirAparato(libres, hora);
    if (aparato === null) {
      falla(`A esa hora todavía no volvió ningún ${NOMBRE_APARATO[tipoAparato]}. El primer horario posible es a las ${primerHorarioAparato(libres)} hs.`);
    }
  }
  const estudioId = d.estudioId ? texto(d.estudioId, 'estudio', { max: 40 }) : '';
  const reprogramadoDe = d.reprogramadoDe ? texto(d.reprogramadoDe, 'turno anterior', { max: 40 }) : '';
  const paciente: Record<string, unknown> | null = pacienteLeido;

  if (rol === 'PACIENTE' && mios) {
    if (!paciente) falla('No encontramos tus datos de paciente.');
    const abiertos = mios.docs.filter((t) => ESTADOS_ABIERTOS.includes(t.data().estado as EstadoTurno)).length;
    if (abiertos >= MAX_TURNOS_ABIERTOS_PACIENTE) {
      falla(`Ya tenés ${abiertos} turnos pendientes. Cancelá alguno o comunicate con recepción.`);
    }
  }

  let nuevo: Record<string, unknown> | null = null;
  if (!paciente) {
    if (!d.pacienteNuevo) falla('No hay ningún paciente con ese DNI. Cargá sus datos para darlo de alta.');
    const n = d.pacienteNuevo;
    const nombre = texto(n.nombre, 'nombre del paciente', { min: 3, max: 120 });
    nuevo = {
      dni, nombre, nombreNormalizado: normalizar(nombre), tokens: tokensBusqueda(nombre, dni),
      telefono: telefonoValido(n.telefono), email: emailValido(n.email, true), obraSocial: obraSocialNombre,
      // El domicilio se completa después, al atender o en la ficha (dar un turno tiene que ser rápido).
      provincia: texto(n.provincia, 'provincia', { opcional: true, max: 60 }), ciudad: texto(n.ciudad, 'localidad', { opcional: true, min: 2, max: 80 }),
      barrio: texto(n.barrio, 'barrio', { opcional: true, max: 80 }),
      direccion: texto(n.direccion, 'dirección', { opcional: true, max: 120 }),
      nroAfiliado: '', fechaNacimiento: '', medicoCabeceraId: '', medicosIds: [medicoId], creadoEn: serverTimestamp(),
    };
  }
  const datosPac = paciente ?? nuevo!;
  const asignados = Array.isArray(datosPac.medicosIds) ? (datosPac.medicosIds as string[]) : [];
  if (paciente && rol === 'MEDICO' && !asignados.includes(medicoId)) {
    falla('Ese paciente todavía no está asignado a vos. Pedile a recepción que le dé el turno.');
  }

  // PAMI: el turno ocupa uno de los cupos de su franja si queda alguno (recepción puede pasarse del cupo).
  let cupoPami: string | null = null;
  if (obraSocialNombre === 'PAMI' && !tipoAparato) {
    const [agenda, tomados] = await Promise.all([leerAgenda(medicoId), cuposPamiTomados(medicoId, fecha)]);
    cupoPami = cupoLibre(agenda, fecha, hora, tomados);
  }
  const cupoRef = cupoPami ? doc(db, 'cuposPami', `${medicoId}_${fecha}_${cupoPami}`) : null;

  const turnoRef = doc(collection(db, 'turnos'));
  // Holter/MAPA: candado del horario de colocación; el resto, de la agenda del médico.
  const candadoRef = tipoAparato ? doc(db, 'colocaciones', idColocacion(fecha, hora)) : doc(db, 'ocupacion', idOcupacion(medicoId, fecha, hora));
  const nombrePac = String(datosPac.nombre);
  const aparatoRef = tipoAparato && aparato !== null ? doc(db, 'aparatos', `${tipoAparato}_${fecha}_${aparato}`) : null;
  try {
    await runTransaction(db, async (tx) => {
      if ((await tx.get(candadoRef)).exists()) falla('Ese horario se acaba de ocupar. Elegí otro.');
      if (aparatoRef && (await tx.get(aparatoRef)).exists()) falla('Ese aparato se acaba de asignar a otro paciente. Probá de nuevo.');
      if (cupoRef && (await tx.get(cupoRef)).exists()) falla('Justo se tomó otro turno PAMI. Probá de nuevo.');
      if (nuevo) tx.set(pacRef, nuevo);
      // El profesional del turno pasa a ver la ficha y la historia de este paciente.
      else if (!asignados.includes(medicoId)) tx.update(pacRef, { medicosIds: arrayUnion(medicoId) });
      tx.set(turnoRef, {
        pacienteId: dni,
        pacienteUid: (datosPac.uid as string | undefined) ?? null,
        pacienteNombre: nombrePac,
        pacienteDni: dni,
        pacienteTelefono: String(datosPac.telefono ?? ''),
        pacienteEmail: String(datosPac.email ?? ''),
        medicoId,
        medicoNombre: String(medico.nombre),
        especialidad: String(medico.especialidad ?? ''),
        fecha,
        hora,
        motivo: d.motivo,
        modalidadPago: d.modalidadPago,
        obraSocialNombre,
        arancel: d.modalidadPago === 'Particular' ? (typeof medico.valorConsulta === 'number' ? medico.valorConsulta : 0) : 0,
        estado: 'PENDIENTE',
        creadoPorUid: uid,
        creadoPorNombre: perfil.nombre,
        creadoPorRol: rol,
        busqueda: `${normalizar(nombrePac)} ${dni}`.slice(0, 200),
        recordatorio24hEnviado: fecha <= sumarDias(ahoraLocal().fecha, 1),
        creadoEn: serverTimestamp(),
        ...(aparato !== null ? { aparato } : {}),
        ...(estudioId ? { estudioId } : {}),
        ...(reprogramadoDe ? { reprogramadoDe } : {}),
        ...(cupoPami ? { cupoPami } : {}),
      });
      if (cupoRef) tx.set(cupoRef, { turnoId: turnoRef.id, medicoId, fecha, cupo: cupoPami, creadoEn: serverTimestamp() });
      if (aparatoRef) tx.set(aparatoRef, { tipo: tipoAparato, fecha, hora, numero: aparato, turnoId: turnoRef.id, creadoEn: serverTimestamp() });
      tx.set(candadoRef, tipoAparato
        ? { turnoId: turnoRef.id, fecha, hora, creadoEn: serverTimestamp() }
        : { turnoId: turnoRef.id, medicoId, fecha, hora, creadoEn: serverTimestamp() });
    });
  } catch (e) {
    if (esDenegado(e)) {
      if (rol === 'MEDICO' && nuevo) falla('Ese DNI ya está registrado en el centro. Pedile a recepción que te asigne al paciente.');
      falla('No se pudo reservar: ese horario ya no está disponible o algún dato no es válido. Actualizá y probá de nuevo.');
    }
    throw e;
  }
  // El estudio pedido ya tiene turno: sale de las tareas de secretaría.
  if (estudioId) await vincularEstudioConTurno(estudioId, turnoRef.id, fecha).catch(() => undefined);
  return { ok: true, id: turnoRef.id };
}

// ---------------- Turnos desde la página (sin cuenta) ----------------
/** Holter / MAPA desde la página: horarios de colocación en que además hay un aparato libre a esa hora. */
async function disponibilidadAparatoWeb(tipo: TipoAparato, fecha: string): Promise<DisponibilidadWeb & { libres: AparatoDelDia[] }> {
  const [disp, eq, cfg, ctx] = await Promise.all([
    horariosAparatos(fecha),
    getDoc(doc(db, 'equipos', tipo)),
    getDoc(doc(db, 'equipos', 'agenda')),
    contextoAparatos(tipo, fecha),
  ]);
  if (!eq.exists() || !cfg.exists()) return { ok: false, motivo: 'Para este estudio pedí el turno por WhatsApp.', slots: [], sinCupoPami: false, libres: [] };
  const libres = aparatosDelDia(Number(eq.data().cantidad), fecha, ctx.usos, ctx.inicio, ctx.esFeriado);
  if (!disp.ok) return { ...disp, sinCupoPami: false, libres };
  const slots = disp.slots.map((s) => (s.disponible && elegirAparato(libres, s.hora) === null ? { ...s, disponible: false, estadoTexto: 'Sin aparato' } : s));
  const hay = slots.some((s) => s.disponible);
  return { ok: hay, motivo: hay ? '' : 'No hay disponibilidad ese día.', slots, sinCupoPami: false, libres };
}

async function disponibilidadWeb({ medicoId, fecha, obraSocial, motivo = '' }: { medicoId: string; fecha: string; obraSocial: string; motivo?: string }): Promise<DisponibilidadWeb> {
  const tipoAparato = aparatoDelMotivo(motivo);
  if (tipoAparato) return disponibilidadAparatoWeb(tipoAparato, fecha);
  const disp = await horariosDisponibles({ medicoId, fecha });
  if (obraSocial !== 'PAMI' || !disp.ok) return { ...disp, sinCupoPami: false };
  const [agenda, tomados] = await Promise.all([leerAgenda(medicoId), cuposPamiTomados(medicoId, fecha)]);
  const slots = disp.slots.filter((s) => cupoLibre(agenda, fecha, s.hora, tomados) !== null);
  const hay = slots.some((s) => s.disponible);
  // No se dice que es por el cupo: solo que no hay disponibilidad ese día.
  return { ok: hay, motivo: hay ? '' : 'No hay disponibilidad ese día.', slots, sinCupoPami: !hay };
}

/** Los próximos días en que atiende el profesional (según su agenda, sin feriados ni bloqueos). */
async function proximosDiasDeAtencion(medicoId: string, cantidad = 12): Promise<string[]> {
  const hoy = ahoraLocal().fecha;
  const [agSnap, feriados] = await Promise.all([
    getDoc(doc(db, 'agendas', medicoId)),
    getDocs(query(collection(db, 'feriados'), where('fecha', '>=', hoy), where('fecha', '<=', sumarDias(hoy, 90)))),
  ]);
  if (!agSnap.exists()) return [];
  const agenda = { ...agendaPorDefecto(medicoId), ...(agSnap.data() as Partial<Agenda>) };
  const cerrados = new Set(feriados.docs.map((f) => f.id));
  const dias: string[] = [];
  for (let i = 0; i <= 90 && dias.length < cantidad; i++) {
    const f = sumarDias(hoy, i);
    if (horariosOfrecidos(agenda, f, cerrados.has(f)).length) dias.push(f);
  }
  return dias;
}

/** Holter / MAPA: los próximos días de colocación (lunes a viernes, sin feriados). */
async function proximosDiasDeAparatos(cantidad = 12): Promise<string[]> {
  const hoy = ahoraLocal().fecha;
  const feriados = await getDocs(query(collection(db, 'feriados'), where('fecha', '>=', hoy), where('fecha', '<=', sumarDias(hoy, 60))));
  const cerrados = new Set(feriados.docs.map((f) => f.id));
  const dias: string[] = [];
  for (let i = 0; i <= 60 && dias.length < cantidad; i++) {
    const f = sumarDias(hoy, i);
    const ds = diaSemana(f);
    if (ds >= 1 && ds <= 5 && !cerrados.has(f)) dias.push(f);
  }
  return dias;
}

/** Turnos web cada 10 minutos (entre todos): más que eso, la página frena (las reglas también). */
export const LIMITE_TURNOS_WEB = 6;
const VENTANA_WEB_MS = 10 * 60_000;

async function reservarTurnoWeb(d: DatosReservaWeb): Promise<{ ok: boolean; id: string; salaVideo?: string }> {
  // Consulta online: siempre particular, con quien la atiende y al precio de los ajustes.
  const tele = d.online ? await leerTelemedicina() : null;
  if (d.online && !telemedicinaDisponible(tele)) falla('Las consultas online no están disponibles en este momento.');
  if (tele) d = { ...d, medicoId: tele.medicoId, motivo: 'Consulta', obraSocial: 'Particular' };
  const salaVideo = tele ? nuevaSalaVideo() : '';
  const medicoId = texto(d.medicoId, 'profesional', { max: 60 });
  if (!esFechaValida(d.fecha)) falla('La fecha no es válida.');
  if (!esHoraValida(d.hora)) falla('Elegí un horario.');
  const { fecha, hora } = d;
  if (!(TIPOS_ESTUDIO as readonly string[]).includes(d.motivo)) falla('Elegí qué necesitás.');
  const tipoAparato = tele ? null : aparatoDelMotivo(d.motivo);
  const nombre = texto(d.nombre, 'nombre y apellido', { min: 3, max: 120 });
  const dni = dniValido(d.dni);
  const telefono = telefonoValido(d.telefono);
  const obraSocialNombre = texto(d.obraSocial, 'obra social', { max: 80 });
  const particular = obraSocialNombre === 'Particular';

  const [medicoSnap, disp] = await Promise.all([
    getDoc(doc(db, 'medicos', medicoId)),
    disponibilidadWeb({ medicoId, fecha, obraSocial: obraSocialNombre, motivo: d.motivo }),
  ]);
  if (!medicoSnap.exists() || medicoSnap.data().activo === false) falla('El profesional no está disponible.');
  const medico = medicoSnap.data();
  if (!disp.slots.find((s) => s.hora === hora && s.disponible)) falla(disp.motivo || 'Ese horario ya no está disponible. Elegí otro.');

  // Holter / MAPA: el aparato que corresponde a esa hora (el que vuelve más tarde de los que ya volvieron).
  let aparato: number | null = null;
  if (tipoAparato) {
    aparato = elegirAparato((disp as DisponibilidadWeb & { libres?: AparatoDelDia[] }).libres ?? [], hora);
    if (aparato === null) falla('Ese horario ya no está disponible. Elegí otro.');
  }

  let cupoPami: string | null = null;
  if (obraSocialNombre === 'PAMI' && !tipoAparato) {
    const [agenda, tomados] = await Promise.all([leerAgenda(medicoId), cuposPamiTomados(medicoId, fecha)]);
    cupoPami = cupoLibre(agenda, fecha, hora, tomados) ?? falla('No hay disponibilidad ese día.');
  }

  const turnoRef = doc(collection(db, 'turnos'));
  const candadoRef = tipoAparato ? doc(db, 'colocaciones', idColocacion(fecha, hora)) : doc(db, 'ocupacion', idOcupacion(medicoId, fecha, hora));
  const aparatoRef = tipoAparato && aparato !== null ? doc(db, 'aparatos', `${tipoAparato}_${fecha}_${aparato}`) : null;
  const cupoRef = cupoPami ? doc(db, 'cuposPami', `${medicoId}_${fecha}_${cupoPami}`) : null;
  const ritmoRef = doc(db, 'ritmoWeb', 'actual');
  const [y, m, dd] = fecha.split('-').map(Number);
  // Vence al terminar el día del turno (medianoche de Argentina = 03:00 UTC del día siguiente).
  const hasta = Timestamp.fromMillis(Date.UTC(y, m - 1, dd) + 27 * 3600_000);
  try {
    await runTransaction(db, async (tx) => {
      if ((await tx.get(candadoRef)).exists()) falla('Ese horario se acaba de ocupar. Elegí otro.');
      if (cupoRef && (await tx.get(cupoRef)).exists()) falla('Ese horario se acaba de ocupar. Elegí otro.');
      if (aparatoRef && (await tx.get(aparatoRef)).exists()) falla('Ese horario se acaba de ocupar. Elegí otro.');
      // Freno: si se están pidiendo muchos turnos seguidos, se espera unos minutos.
      const ritmo = await tx.get(ritmoRef);
      const ventana = ritmo.exists() ? (ritmo.data().ventana as Timestamp | undefined)?.toMillis() ?? 0 : 0;
      const cantidad = ritmo.exists() ? Number(ritmo.data().cantidad) || 0 : 0;
      const enVentana = ritmo.exists() && Date.now() < ventana + VENTANA_WEB_MS;
      if (enVentana && cantidad >= LIMITE_TURNOS_WEB) {
        falla('En este momento hay muchos pedidos de turnos. Probá de nuevo en unos minutos o escribinos por WhatsApp.');
      }
      tx.set(ritmoRef, enVentana
        ? { ventana: ritmo.data()!.ventana, cantidad: cantidad + 1, ultimoTurno: turnoRef.id }
        : { ventana: serverTimestamp(), cantidad: 1, ultimoTurno: turnoRef.id });
      tx.set(turnoRef, {
        pacienteId: dni,
        pacienteUid: null,
        pacienteNombre: nombre,
        pacienteDni: dni,
        pacienteTelefono: telefono,
        pacienteEmail: '',
        medicoId,
        medicoNombre: String(medico.nombre),
        especialidad: String(medico.especialidad ?? ''),
        fecha,
        hora,
        motivo: d.motivo,
        modalidadPago: particular ? 'Particular' : 'Obra Social',
        obraSocialNombre,
        arancel: tele ? tele.precio : particular ? (typeof medico.valorConsulta === 'number' ? medico.valorConsulta : 0) : 0,
        estado: 'PENDIENTE',
        creadoPorNombre: 'Página web',
        creadoPorRol: 'WEB',
        origen: 'WEB',
        busqueda: `${normalizar(nombre)} ${dni}`.slice(0, 200),
        recordatorio24hEnviado: fecha <= sumarDias(ahoraLocal().fecha, 1),
        creadoEn: serverTimestamp(),
        ...(cupoPami ? { cupoPami } : {}),
        ...(tele ? { online: true, salaVideo } : {}),
        ...(aparato !== null ? { aparato } : {}),
      });
      tx.set(candadoRef, tipoAparato
        ? { turnoId: turnoRef.id, fecha, hora, creadoEn: serverTimestamp() }
        : { turnoId: turnoRef.id, medicoId, fecha, hora, creadoEn: serverTimestamp() });
      if (aparatoRef) tx.set(aparatoRef, { tipo: tipoAparato, fecha, hora, numero: aparato, turnoId: turnoRef.id, creadoEn: serverTimestamp() });
      tx.set(doc(db, 'reservasWeb', dni), { turnoId: turnoRef.id, hasta, creadoEn: serverTimestamp() });
      if (cupoRef) tx.set(cupoRef, { turnoId: turnoRef.id, medicoId, fecha, cupo: cupoPami, creadoEn: serverTimestamp() });
    });
  } catch (e) {
    if (esDenegado(e)) {
      falla('No pudimos reservar el turno. Si ya pediste uno con este DNI, para cambiarlo o pedir otro escribinos por WhatsApp.');
    }
    throw e;
  }
  return { ok: true, id: turnoRef.id, ...(salaVideo ? { salaVideo } : {}) };
}

/**
 * Reprogramar: se da un turno nuevo con los mismos datos (profesional, estudio, cobertura)
 * y recién entonces se cancela el anterior, así nunca queda el paciente sin turno.
 */
async function reprogramarTurno({ turnoId, fecha, hora }: { turnoId: string; fecha: string; hora: string }): Promise<{ ok: boolean; id: string }> {
  const { uid } = await sesion();
  const snap = await getDoc(doc(db, 'turnos', turnoId));
  if (!snap.exists()) falla('El turno ya no existe.');
  const t = { id: snap.id, ...snap.data() } as Turno;
  if (!ESTADOS_ABIERTOS.includes(t.estado as EstadoTurno)) falla('Solo se pueden reprogramar turnos que todavía no se atendieron ni se cancelaron.');
  if (t.fecha === fecha && t.hora === hora) falla('Elegí un día u horario distinto al actual.');
  const r = await reservarTurno({
    medicoId: t.medicoId, fecha, hora, motivo: t.motivo,
    modalidadPago: t.modalidadPago as Modalidad, obraSocial: t.obraSocialNombre,
    pacienteDni: t.pacienteId, reprogramadoDe: t.id, estudioId: t.estudioId,
  });
  await cambiarEstadoTurno(t.id, 'CANCELADO', uid);
  return r;
}

// ---------------- Estadísticas ----------------
async function estadisticas(d: { desde: string; hasta: string; medicoId?: string }): Promise<ResultadoEstadisticas> {
  const { perfil } = await exigirRol(ROLES_PERSONAL);
  if (!esFechaValida(d.desde) || !esFechaValida(d.hasta) || d.desde > d.hasta) falla('El período no es válido.');
  const { desde, hasta } = d;
  if (diasEntre(desde, hasta) > 366) falla('El período puede ser de hasta un año.');
  let medicoId = d.medicoId || null;
  if (perfil.rol === 'MEDICO') medicoId = perfil.medicoId || falla('Tu usuario no está vinculado a un profesional.');

  const ant = periodoAnterior(desde, hasta);
  const filtros: QueryConstraint[] = [where('fecha', '>=', ant.desde), where('fecha', '<=', hasta)];
  if (medicoId) filtros.unshift(where('medicoId', '==', medicoId));
  const pendientes: QueryConstraint[] = [where('estado', 'in', ['INDICADO', 'REALIZADO'])];
  if (perfil.rol === 'MEDICO') pendientes.unshift(where('medicosIds', 'array-contains', medicoId));

  const [turnosSnap, medicosSnap, agendasSnap, feriadosSnap, pendientesSnap] = await Promise.all([
    getDocs(query(collection(db, 'turnos'), ...filtros)),
    getDocs(collection(db, 'medicos')),
    getDocs(collection(db, 'agendas')),
    getDocs(collection(db, 'feriados')),
    getCountFromServer(query(collection(db, 'estudios'), ...pendientes)),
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
  const ids = [...new Set(todos.filter((t) => t.fecha >= desde && t.estado !== 'CANCELADO' && t.pacienteId).map((t) => t.pacienteId))];
  const ubicaciones: UbicacionPaciente[] = [];
  let nuevos = 0, vuelven = 0;
  const listaNuevos: { dni: string; nombre: string; alta: string }[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const lote = await Promise.all(ids.slice(i, i + 50).map((id) => getDoc(doc(db, 'pacientes', id)).catch(() => null)));
    for (const p of lote) {
      const datos = p?.data();
      if (!datos) continue;
      ubicaciones.push({ ciudad: datos.ciudad, barrio: datos.barrio, provincia: datos.provincia } as UbicacionPaciente);
      const alta = (datos.creadoEn as { toDate?: () => Date } | undefined)?.toDate?.();
      if (alta && ahoraLocal(alta).fecha >= desde) {
        nuevos++;
        listaNuevos.push({ dni: p!.id, nombre: String(datos.nombre ?? ''), alta: ahoraLocal(alta).fecha });
      }
      else vuelven++;
    }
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
  return {
    ...resultado,
    geografia: calcularGeografia(ubicaciones),
    pacientes: { nuevos, vuelven, listaNuevos: listaNuevos.sort((a, b) => b.alta.localeCompare(a.alta)) },
    estudiosPendientes: pendientesSnap.data().count,
    alcance: medicoId ? 'medico' : 'clinica',
  } as ResultadoEstadisticas;
}

// ---------------- Mantenimiento (administración) ----------------
/**
 * Profesionales con los que arranca el sistema. Por ahora la Dra. Sosa es la única cardióloga.
 * El id 'sosa' es el que usa la web (DRA_SOSA.medicoId) para "Sacar turno con la Dra. Sosa".
 * Consultorio y valor de consulta: a confirmar por la clínica (se editan desde Equipo).
 */
const MEDICOS_INICIALES: { id: string; datos: Record<string, unknown>; agenda: Partial<Agenda> }[] = [
  {
    id: 'sosa',
    datos: {
      nombre: 'Dra. Gladys Haydee Sosa', especialidad: 'Cardiología', matricula: 'M.N. 67843 · M.P. 527',
      consultorio: 'Consultorio 1', valorConsulta: 18000,
    },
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

async function sembrarDatosIniciales(): Promise<{ medicosCreados: number; feriadosCreados: number }> {
  await exigirRol(['ADMIN']);
  const [medicos, feriados] = await Promise.all([
    getDocs(query(collection(db, 'medicos'), limit(1))),
    getDocs(query(collection(db, 'feriados'), limit(1))),
  ]);
  const b = writeBatch(db);
  let medicosCreados = 0;
  let feriadosCreados = 0;
  if (medicos.empty) {
    for (const m of MEDICOS_INICIALES) {
      b.set(doc(db, 'medicos', m.id), { ...m.datos, uid: null, activo: true });
      b.set(doc(db, 'agendas', m.id), { ...agendaPorDefecto(m.id), ...m.agenda, medicoId: m.id });
      medicosCreados++;
    }
  }
  if (feriados.empty) {
    for (const f of FERIADOS_INICIALES) {
      b.set(doc(db, 'feriados', f.fecha), f);
      feriadosCreados++;
    }
  }
  await b.commit();
  return { medicosCreados, feriadosCreados };
}

/** Escribe en lotes de 400 (Firestore admite hasta 500 operaciones por escritura). */
async function enLotes(operaciones: ((b: ReturnType<typeof writeBatch>) => void)[]) {
  for (let i = 0; i < operaciones.length; i += 400) {
    const b = writeBatch(db);
    operaciones.slice(i, i + 400).forEach((op) => op(b));
    await b.commit();
  }
}

/**
 * Recalcula qué profesionales atienden a cada paciente a partir de sus turnos no cancelados,
 * y copia esa lista a sus estudios. Solo agrega: nunca le quita a un médico un paciente asignado a mano.
 */
async function recalcularAsignaciones(): Promise<{ pacientes: number; estudios: number }> {
  await exigirRol(['ADMIN']);
  const [turnos, fichas] = await Promise.all([getDocs(collection(db, 'turnos')), getDocs(collection(db, 'pacientes'))]);
  const asignados = new Map(fichas.docs.map((p) => [p.id, new Set<string>((p.data().medicosIds as string[] | undefined) ?? [])]));
  const cambiados = new Set<string>();
  for (const t of turnos.docs) {
    const { pacienteId, medicoId, estado } = t.data() as { pacienteId?: string; medicoId?: string; estado?: string };
    const lista = pacienteId ? asignados.get(pacienteId) : undefined;
    if (!lista || !medicoId || estado === 'CANCELADO' || lista.has(medicoId)) continue;
    lista.add(medicoId);
    cambiados.add(pacienteId!);
  }
  await enLotes([...cambiados].map((dni) => (b) => b.update(doc(db, 'pacientes', dni), { medicosIds: [...asignados.get(dni)!] })));

  const estudios = await getDocs(collection(db, 'estudios'));
  const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
  for (const e of estudios.docs) {
    const lista = asignados.get(String(e.data().pacienteId));
    if (!lista) continue;
    const nueva = [...lista];
    const actual = (e.data().medicosIds as string[] | undefined) ?? [];
    if (actual.length === nueva.length && actual.every((x, i) => x === nueva[i])) continue;
    ops.push((b) => b.update(e.ref, { medicosIds: nueva }));
  }
  await enLotes(ops);
  return { pacientes: cambiados.size, estudios: ops.length };
}

/** Los pacientes que no tienen ningún médico asignado pasan a ser de ese médico. */
async function asignarPacientesSinMedico(medicoId: string): Promise<{ pacientes: number }> {
  await exigirRol(['ADMIN']);
  const fichas = await getDocs(collection(db, 'pacientes'));
  const sin = fichas.docs.filter((p) => ((p.data().medicosIds as string[] | undefined) ?? []).length === 0);
  await enLotes(sin.map((p) => (b) => b.update(p.ref, { medicosIds: [medicoId] })));
  return { pacientes: sin.length };
}

export const Funciones = {
  asignarPacientesSinMedico,
  registrarPaciente,
  activarAdminInicial,
  crearUsuarioPersonal,
  cambiarAccesoUsuario,
  buscarCuentas,
  cambiarRolUsuario,
  horariosDisponibles,
  reservarTurno,
  disponibilidadWeb,
  proximosDiasDeAtencion,
  proximosDiasDeAparatos,
  reservarTurnoWeb,
  reprogramarTurno,
  aparatosLibres,
  estadisticas,
  sembrarDatosIniciales,
  recalcularAsignaciones,
};
