import {
  addDoc, collection, deleteDoc, doc, documentId, getDoc, getDocs, limit, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, startAfter, updateDoc, where, writeBatch,
  type DocumentData, type QueryConstraint, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type { EstadoEstudio, EstadoTurno, MedioPago, TipoDocumento } from '../config/constants';
import { auth, db } from '../lib/firebase';
import { idOcupacion } from '../logic/agenda';
import { AGENDA_APARATOS_POR_DEFECTO, aparatoDelMotivo, APARATOS_POR_DEFECTO, idColocacion, TIPOS_APARATO, type AgendaAparatos, type TipoAparato } from '../logic/dominio';
import { diasAnteriores, type UsoAparato } from '../logic/aparatos';
import type { DatosArchivo } from '../lib/archivoEstudio';
import { hoyLocal } from '../lib/fechas';
import { normalizar, soloDigitos, tokensBusqueda } from '../lib/texto';
import type {
  Agenda, DocumentoClinico, Estudio, Evolucion, Feriado, HistoriaClinica, Medico, Paciente, Solicitud, Turno, Usuario,
} from '../types';

function conId<T>(d: QueryDocumentSnapshot<DocumentData>): T {
  return { id: d.id, ...d.data() } as T;
}

// ---------------- Usuarios ----------------
export async function obtenerUsuario(uid: string): Promise<Usuario | null> {
  const snap = await getDoc(doc(db, 'usuarios', uid));
  return snap.exists() ? ({ uid, ...snap.data() } as Usuario) : null;
}

/**
 * Perfil de quien usa la app, leído una sola vez y guardado en memoria: lo consultan casi
 * todos los listados (para saber si es médico o paciente) y no hace falta ir al servidor cada vez.
 */
let perfilEnMemoria: { uid: string; perfil: Promise<Usuario | null> } | null = null;

export function perfilActual(uid: string): Promise<Usuario | null> {
  if (!perfilEnMemoria || perfilEnMemoria.uid !== uid) {
    const perfil = obtenerUsuario(uid);
    perfilEnMemoria = { uid, perfil };
    perfil.catch(() => { perfilEnMemoria = null; });
  }
  return perfilEnMemoria.perfil;
}

/** Descarta el perfil guardado (al cerrar sesión, registrarse o cambiar datos). */
export function olvidarPerfil(): void {
  perfilEnMemoria = null;
}

export async function actualizarMiPerfil(uid: string, cambios: Partial<Pick<Usuario, 'nombre' | 'telefono' | 'fotoPerfil' | 'firmaDigital'>>) {
  await updateDoc(doc(db, 'usuarios', uid), { ...cambios, actualizadoEn: serverTimestamp() });
}

export async function listarEquipo(): Promise<Usuario[]> {
  const snap = await getDocs(query(collection(db, 'usuarios'), where('rol', 'in', ['MEDICO', 'RECEPCIONISTA', 'ADMIN'])));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as Usuario).sort((a, b) => a.nombre.localeCompare(b.nombre));
}

// ---------------- Profesionales ----------------
export async function listarMedicos(incluirInactivos = false): Promise<Medico[]> {
  const snap = await getDocs(collection(db, 'medicos'));
  return snap.docs
    .map((d) => conId<Medico>(d))
    .filter((m) => incluirInactivos || m.activo !== false)
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

/** Turnos de hoy en adelante que todavía no se atendieron ni se cancelaron. */
export async function turnosProximosDe(medicoId: string): Promise<number> {
  const hoy = hoyLocal();
  const snap = await getDocs(query(collection(db, 'turnos'), where('medicoId', '==', medicoId), limit(2000)));
  return snap.docs.filter((d) => {
    const t = d.data();
    return t.fecha >= hoy && ['PENDIENTE', 'CONFIRMADO', 'EN_ESPERA'].includes(t.estado);
  }).length;
}

function avisoTurnosProximos(n: number, accion: string): string {
  return `Tiene ${n} turno${n === 1 ? '' : 's'} de hoy en adelante. Antes de ${accion}, reprogramalos a otro profesional o cancelalos desde el Turnero avisando a cada paciente.`;
}

export async function guardarMedico(m: Medico): Promise<void> {
  if (m.activo === false) {
    const antes = await getDoc(doc(db, 'medicos', m.id));
    if (antes.data()?.activo !== false) {
      const n = await turnosProximosDe(m.id);
      if (n > 0) throw new Error(avisoTurnosProximos(n, 'desactivarlo'));
    }
  }
  const { id, ...datos } = m;
  await setDoc(doc(db, 'medicos', id), datos, { merge: true });
}

export async function crearMedico(m: Omit<Medico, 'id'>): Promise<string> {
  // El profesional nace con una agenda guardada, así ya se le pueden dar turnos.
  const ref = doc(collection(db, 'medicos'));
  const b = writeBatch(db);
  b.set(ref, { ...m, uid: null, activo: true });
  b.set(doc(db, 'agendas', ref.id), agendaPorDefecto(ref.id));
  await b.commit();
  return ref.id;
}

// ---------------- Horarios ----------------
export function agendaPorDefecto(medicoId: string): Agenda {
  return {
    medicoId, diasSemana: [1, 2, 3, 4, 5], manana: true, mananaInicio: '08:00', mananaFin: '12:00',
    tarde: true, tardeInicio: '14:00', tardeFin: '18:00', duracionTurno: 30, fechasBloqueadas: [],
  };
}

export async function obtenerAgenda(medicoId: string): Promise<Agenda> {
  const snap = await getDoc(doc(db, 'agendas', medicoId));
  return { ...agendaPorDefecto(medicoId), ...(snap.exists() ? (snap.data() as Partial<Agenda>) : {}) };
}

export async function guardarAgenda(agenda: Agenda): Promise<void> {
  await setDoc(doc(db, 'agendas', agenda.medicoId), agenda);
}

// ---------------- Feriados ----------------
export async function listarFeriados(): Promise<Feriado[]> {
  const snap = await getDocs(collection(db, 'feriados'));
  return snap.docs.map((d) => conId<Feriado>(d)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export async function agregarFeriado(fecha: string, motivo: string): Promise<void> {
  await setDoc(doc(db, 'feriados', fecha), { fecha, motivo });
}

export async function quitarFeriado(fecha: string): Promise<void> {
  await deleteDoc(doc(db, 'feriados', fecha));
}

// ---------------- Alcance del médico ----------------
/**
 * Si quien usa la app es un MÉDICO, devuelve su medicoId: las consultas de pacientes, estudios y
 * documentos se limitan a los pacientes que atiende (las reglas de Firestore rechazan el resto).
 * Recepción y administración: null (ven todo).
 */
async function medicoActual(): Promise<string | null> {
  const u = auth.currentUser;
  if (!u) return null;
  const perfil = await perfilActual(u.uid);
  return perfil?.rol === 'MEDICO' && typeof perfil.medicoId === 'string' ? perfil.medicoId : null;
}

/** DNI del paciente con sesión iniciada (de su perfil). */
async function pacienteDeLaCuenta(uid: string): Promise<string> {
  const perfil = await perfilActual(uid);
  if (!perfil?.pacienteId) throw new Error('Tu cuenta no tiene una ficha de paciente asociada.');
  return perfil.pacienteId;
}

const esPermisoDenegado = (e: unknown) => (e as { code?: string })?.code === 'permission-denied';

/** Todos los pacientes que atiende un médico (para buscar entre ellos sin depender de índices extra). */
async function pacientesDelMedico(medicoId: string): Promise<(Paciente & { tokens?: string[] })[]> {
  const snap = await getDocs(query(
    collection(db, 'pacientes'), where('medicosIds', 'array-contains', medicoId), orderBy('nombreNormalizado'), limit(2000),
  ));
  return snap.docs.map((d) => conId<Paciente & { tokens?: string[] }>(d));
}

// ---------------- Pacientes ----------------
export async function obtenerPaciente(dni: string): Promise<Paciente | null> {
  try {
    const snap = await getDoc(doc(db, 'pacientes', dni));
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as Paciente) : null;
  } catch (e) {
    // Un médico no puede ver pacientes que no atiende: para él, es como si no existieran.
    if (esPermisoDenegado(e) && (await medicoActual())) return null;
    throw e;
  }
}

/** Busca por DNI (o parte del DNI) o por nombre/apellido (o el comienzo de ellos). */
export async function buscarPacientes(texto: string): Promise<Paciente[]> {
  const q = texto.trim();
  if (!q) return [];
  const medicoId = await medicoActual();
  if (medicoId) {
    const palabras = normalizar(q).split(' ').filter(Boolean);
    return (await pacientesDelMedico(medicoId))
      .filter((p) => (/^\d+$/.test(q) ? p.dni.startsWith(q) : palabras.every((w) => (p.tokens ?? []).some((t) => t.startsWith(w.slice(0, 15))))))
      .slice(0, 25);
  }
  if (/^\d+$/.test(q)) {
    const snap = await getDocs(query(
      collection(db, 'pacientes'),
      where(documentId(), '>=', q), where(documentId(), '<=', q + '\uf8ff'), limit(25),
    ));
    return snap.docs.map((d) => conId<Paciente>(d));
  }
  const palabras = normalizar(q).split(' ').filter((p) => p.length >= 2);
  if (palabras.length === 0) return [];
  // Firestore filtra por la palabra más larga; el resto se filtra acá.
  const principal = palabras.reduce((a, b) => (b.length > a.length ? b : a)).slice(0, 15);
  const snap = await getDocs(query(
    collection(db, 'pacientes'), where('tokens', 'array-contains', principal), orderBy('nombreNormalizado'), limit(100),
  ));
  return snap.docs
    .map((d) => conId<Paciente & { tokens: string[] }>(d))
    .filter((p) => palabras.every((w) => p.tokens.includes(w.slice(0, 15))))
    .slice(0, 25);
}

export interface PaginaPacientes {
  pacientes: Paciente[];
  ultimo: QueryDocumentSnapshot<DocumentData> | null;
  hayMas: boolean;
}

export async function listarPacientesPagina(despuesDe: QueryDocumentSnapshot<DocumentData> | null, tam = 25): Promise<PaginaPacientes> {
  const restricciones: QueryConstraint[] = [orderBy('nombreNormalizado'), limit(tam + 1)];
  if (despuesDe) restricciones.splice(1, 0, startAfter(despuesDe));
  const medicoId = await medicoActual();
  if (medicoId) restricciones.unshift(where('medicosIds', 'array-contains', medicoId));
  const snap = await getDocs(query(collection(db, 'pacientes'), ...restricciones));
  const docs = snap.docs.slice(0, tam);
  return { pacientes: docs.map((d) => conId<Paciente>(d)), ultimo: docs.at(-1) ?? null, hayMas: snap.docs.length > tam };
}

type DatosPaciente = Omit<Paciente, 'id' | 'uid'>;

function camposBusqueda(nombre: string, dni: string) {
  return { nombreNormalizado: normalizar(nombre), tokens: tokensBusqueda(nombre, dni) };
}

export async function crearPaciente(p: DatosPaciente): Promise<Paciente> {
  const dni = soloDigitos(p.dni);
  if (!/^\d{6,9}$/.test(dni)) throw new Error('El DNI debe tener entre 6 y 9 números, sin puntos.');
  const ref = doc(db, 'pacientes', dni);
  let existe = false;
  try {
    existe = (await getDoc(ref)).exists();
  } catch (e) {
    // Un médico no ve pacientes ajenos: si el DNI ya existe, lo avisa el intento de alta.
    if (!esPermisoDenegado(e)) throw e;
  }
  if (existe) throw new Error('Ya hay un paciente registrado con ese DNI.');
  // Si lo da de alta un médico, queda asignado a él (las reglas lo exigen).
  const medicoId = await medicoActual();
  const datos = {
    ...p, dni, email: p.email.trim().toLowerCase(), ...camposBusqueda(p.nombre, dni),
    ...(medicoId ? { medicosIds: [medicoId] } : {}),
    creadoEn: serverTimestamp(),
  };
  try {
    await setDoc(ref, datos);
  } catch (e) {
    if (esPermisoDenegado(e)) throw new Error('Ese DNI ya está registrado en el centro. Pedile a recepción que te asigne al paciente.');
    throw e;
  }
  return { id: dni, ...p, dni };
}

export async function actualizarPaciente(dni: string, cambios: Partial<DatosPaciente>): Promise<void> {
  const extra = cambios.nombre ? camposBusqueda(cambios.nombre, dni) : {};
  const { dni: _dni, ...resto } = cambios;
  void _dni; // el DNI no se modifica
  await updateDoc(doc(db, 'pacientes', dni), { ...resto, ...extra, actualizadoEn: serverTimestamp() });
}

// ---------------- Turnos ----------------
/** Escucha en tiempo real los turnos de un rango de fechas (opcionalmente de un profesional). */
/** Los turnos de un día (una sola lectura), por ejemplo para el cierre de caja. */
export async function turnosDelDia(fecha: string, medicoId?: string | null): Promise<Turno[]> {
  // Sin orderBy en la consulta (evita un índice extra): se ordena acá.
  const filtros: QueryConstraint[] = [where('fecha', '==', fecha)];
  if (medicoId) filtros.unshift(where('medicoId', '==', medicoId));
  const snap = await getDocs(query(collection(db, 'turnos'), ...filtros));
  return snap.docs.map((d) => conId<Turno>(d)).sort((a, b) => a.hora.localeCompare(b.hora));
}

export function suscribirTurnos(
  params: { desde: string; hasta: string; medicoId?: string | null },
  alCambiar: (turnos: Turno[], truncado: boolean) => void,
  alFallar: (e: Error) => void,
): () => void {
  const MAX = 2000;
  const filtros: QueryConstraint[] = [
    where('fecha', '>=', params.desde), where('fecha', '<=', params.hasta), orderBy('fecha'), orderBy('hora'), limit(MAX),
  ];
  if (params.medicoId) filtros.unshift(where('medicoId', '==', params.medicoId));
  return onSnapshot(
    query(collection(db, 'turnos'), ...filtros),
    (snap) => alCambiar(snap.docs.map((d) => conId<Turno>(d)), snap.size >= MAX),
    alFallar,
  );
}

export async function turnosDelPacienteLogueado(uid: string): Promise<Turno[]> {
  const dni = await pacienteDeLaCuenta(uid);
  const snap = await getDocs(query(collection(db, 'turnos'), where('pacienteId', '==', dni), orderBy('fecha', 'desc'), limit(100)));
  return snap.docs.map((d) => conId<Turno>(d));
}

/** Historial de turnos de un paciente. Un médico solo puede pedir los de su propia agenda. */
export async function turnosDePaciente(dni: string, medicoId?: string | null): Promise<Turno[]> {
  const filtros: QueryConstraint[] = [where('pacienteId', '==', dni), orderBy('fecha', 'desc'), limit(100)];
  if (medicoId) filtros.unshift(where('medicoId', '==', medicoId));
  const snap = await getDocs(query(collection(db, 'turnos'), ...filtros));
  return snap.docs.map((d) => conId<Turno>(d));
}

/**
 * Cambia el estado de un turno. En la misma escritura deja constancia en la auditoría y,
 * si se cancela, libera el horario para que otra persona lo pueda reservar.
 */
/** Al cancelar: libera el horario y, si era Holter/MAPA, el aparato de ese día. */
async function liberarCandados(b: ReturnType<typeof writeBatch>, id: string, t: Turno): Promise<void> {
  const refs = [doc(db, 'ocupacion', idOcupacion(t.medicoId, t.fecha, t.hora)), doc(db, 'colocaciones', idColocacion(t.fecha, t.hora))];
  const tipo = aparatoDelMotivo(t.motivo);
  if (tipo && typeof t.aparato === 'number') refs.push(doc(db, 'aparatos', `${tipo}_${t.fecha}_${t.aparato}`));
  const snaps = await Promise.all(refs.map((r) => getDoc(r).catch(() => null)));
  snaps.forEach((c, i) => { if (c?.exists() && c.data().turnoId === id) b.delete(refs[i]); });
}

export async function cambiarEstadoTurno(id: string, estado: EstadoTurno, uid: string): Promise<void> {
  const ref = doc(db, 'turnos', id);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('El turno ya no existe.');
  const t = snap.data() as Turno;
  if (t.estado === estado) return;
  const b = writeBatch(db);
  b.update(ref, {
    estado,
    actualizadoPor: uid,
    actualizadoEn: serverTimestamp(),
    ...(estado === 'CANCELADO' ? { canceladoEn: serverTimestamp() } : {}),
  });
  b.set(doc(collection(db, 'auditoria')), {
    tipo: 'CAMBIO_ESTADO_TURNO', turnoId: id, de: t.estado, a: estado, porUid: uid, en: serverTimestamp(),
  });
  if (estado === 'CANCELADO') await liberarCandados(b, id, t);
  await b.commit();
}

/**
 * Solo administración: borra un turno (p. ej. cargado por error) y libera su horario y su aparato.
 * Si venía de un estudio pedido y no se atendió, el pedido vuelve a la lista de secretaría.
 */
export async function borrarTurno(id: string): Promise<void> {
  const ref = doc(db, 'turnos', id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const t = snap.data() as Turno;
  const b = writeBatch(db);
  b.delete(ref);
  const candados = [doc(db, 'ocupacion', idOcupacion(t.medicoId, t.fecha, t.hora)), doc(db, 'colocaciones', idColocacion(t.fecha, t.hora))];
  const tipo = aparatoDelMotivo(t.motivo);
  if (tipo && typeof t.aparato === 'number') candados.push(doc(db, 'aparatos', `${tipo}_${t.fecha}_${t.aparato}`));
  const snaps = await Promise.all(candados.map((r) => getDoc(r).catch(() => null)));
  snaps.forEach((c, i) => { if (c?.exists() && c.data().turnoId === id) b.delete(candados[i]); });
  if (t.estudioId && t.estado !== 'ATENDIDO') {
    const est = await getDoc(doc(db, 'estudios', t.estudioId)).catch(() => null);
    if (est?.exists() && est.data().turnoId === id && est.data().estado === 'INDICADO') b.update(est.ref, { pendienteDeTurno: true });
  }
  await b.commit();
}

/** Quién puede borrar un estudio: administración siempre; recepción si todavía no está informado. */
export function puedeBorrarEstudio(rol: string, e: { estado: string }): boolean {
  return rol === 'ADMIN' || (rol === 'RECEPCIONISTA' && e.estado !== 'INFORMADO');
}

/** Administración (o recepción si no está informado): borra un estudio y su archivo (los pedazos guardados en la base). */
export async function borrarEstudio(id: string): Promise<void> {
  const partes = await getDocs(collection(db, 'estudios', id, 'partes'));
  for (let i = 0; i < partes.docs.length; i += 400) {
    const b = writeBatch(db);
    partes.docs.slice(i, i + 400).forEach((p) => b.delete(p.ref));
    await b.commit();
  }
  await deleteDoc(doc(db, 'estudios', id));
}

/**
 * Solo administración: borra un paciente cargado por error con sus turnos y estudios.
 * Si ya tiene evoluciones en la historia clínica o documentos emitidos (recetas, certificados),
 * NO se borra: la Ley 26.529 obliga a conservar la historia clínica (mínimo 10 años).
 */
export async function borrarPaciente(dni: string, alAvanzar?: (texto: string) => void): Promise<void> {
  const [evol, docs] = await Promise.all([
    getDocs(query(collection(db, 'historias', dni, 'evoluciones'), limit(1))),
    getDocs(query(collection(db, 'documentos'), where('pacienteId', '==', dni), limit(1))),
  ]);
  if (!evol.empty || !docs.empty) {
    throw new Error('Este paciente ya tiene historia clínica (evoluciones) o documentos emitidos. Por ley (26.529) la historia clínica se conserva al menos 10 años: no se puede borrar. Si ya no se atiende, dejalo como está.');
  }
  const [turnos, estudios, cuentas] = await Promise.all([
    getDocs(query(collection(db, 'turnos'), where('pacienteId', '==', dni))),
    getDocs(query(collection(db, 'estudios'), where('pacienteId', '==', dni))),
    getDocs(query(collection(db, 'usuarios'), where('pacienteId', '==', dni))),
  ]);
  let n = 0;
  for (const t of turnos.docs) {
    alAvanzar?.(`Borrando turnos (${++n} de ${turnos.size})…`);
    await borrarTurno(t.id);
  }
  n = 0;
  for (const e of estudios.docs) {
    alAvanzar?.(`Borrando estudios (${++n} de ${estudios.size})…`);
    await borrarEstudio(e.id);
  }
  alAvanzar?.('Borrando la ficha…');
  const b = writeBatch(db);
  b.delete(doc(db, 'historias', dni));
  cuentas.docs.filter((c) => c.data().rol === 'PACIENTE').forEach((c) => b.delete(c.ref));
  b.delete(doc(db, 'pacientes', dni));
  await b.commit();
}

// ---------------- Solicitudes a administración ----------------
const textoCobertura = (obraSocial: string) => (obraSocial === 'Particular' ? 'Particular' : `Obra social: ${obraSocial}`);

/** Recepción pide pasar un turno a otra cobertura. Lo aprueba (y aplica) administración. */
export async function solicitarCambioCobertura(t: Turno, obraSocialNueva: string, motivo: string, quien: { uid: string; nombre: string }): Promise<void> {
  const actual = t.modalidadPago === 'Particular' ? 'Particular' : t.obraSocialNombre;
  if (actual === obraSocialNueva) throw new Error('Elegí una cobertura distinta a la actual.');
  await addDoc(collection(db, 'solicitudes'), {
    tipo: 'CAMBIO_COBERTURA', turnoId: t.id, pacienteNombre: t.pacienteNombre, pacienteDni: t.pacienteDni,
    fecha: t.fecha, hora: t.hora, medicoNombre: t.medicoNombre,
    de: textoCobertura(actual), a: textoCobertura(obraSocialNueva), obraSocialNueva,
    motivo: motivo.trim().slice(0, 500), pedidoPorUid: quien.uid, pedidoPorNombre: quien.nombre,
    estado: 'PENDIENTE', creadoEn: serverTimestamp(),
  });
}

export async function solicitudesPendientes(): Promise<Solicitud[]> {
  const snap = await getDocs(query(collection(db, 'solicitudes'), where('estado', '==', 'PENDIENTE'), limit(100)));
  return snap.docs.map((d) => conId<Solicitud>(d)).sort((a, b) => (a.creadoEn?.toMillis() ?? 0) - (b.creadoEn?.toMillis() ?? 0));
}

/** Solo administración: cambia la cobertura del turno (el arancel particular sale del profesional). */
export async function cambiarCoberturaTurno(turnoId: string, obraSocialNueva: string, uid: string, b?: ReturnType<typeof writeBatch>): Promise<void> {
  const t = await getDoc(doc(db, 'turnos', turnoId));
  if (!t.exists()) throw new Error('El turno ya no existe.');
  const particular = obraSocialNueva === 'Particular';
  let arancel = 0;
  if (particular) {
    const m = await getDoc(doc(db, 'medicos', String(t.data().medicoId)));
    arancel = typeof m.data()?.valorConsulta === 'number' ? m.data()!.valorConsulta : 0;
  }
  const lote = b ?? writeBatch(db);
  lote.update(t.ref, {
    modalidadPago: particular ? 'Particular' : 'Obra Social', obraSocialNombre: obraSocialNueva, arancel,
    actualizadoPor: uid, actualizadoEn: serverTimestamp(),
  });
  if (!b) await lote.commit();
}

export async function resolverSolicitud(s: Solicitud, aprobar: boolean, quien: { uid: string; nombre: string }, respuesta = ''): Promise<void> {
  const b = writeBatch(db);
  if (aprobar) await cambiarCoberturaTurno(s.turnoId, s.obraSocialNueva, quien.uid, b);
  b.update(doc(db, 'solicitudes', s.id), {
    estado: aprobar ? 'APROBADA' : 'RECHAZADA', resueltoPorUid: quien.uid, resueltoPorNombre: quien.nombre,
    resueltoEn: serverTimestamp(), respuesta: respuesta.trim().slice(0, 500),
  });
  await b.commit();
}

export interface DatosAtencion {
  estado: EstadoTurno;
  notas: string;
  /** null = no cobrado. */
  cobro: { monto: number; medioPago: MedioPago } | null;
}

/**
 * Guarda la atención de un turno (estado, indicaciones y cobro) en una sola escritura.
 * Si cambia el estado deja constancia en la auditoría y, si se cancela, libera el horario.
 */
export async function guardarAtencionTurno(id: string, datos: DatosAtencion, uid: string): Promise<void> {
  const ref = doc(db, 'turnos', id);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('El turno ya no existe.');
  const t = snap.data() as Turno;
  if (t.estado === 'CANCELADO') throw new Error('El turno está cancelado y no se puede modificar.');
  const cambios: Record<string, unknown> = {};
  if (datos.estado !== t.estado) {
    cambios.estado = datos.estado;
    if (datos.estado === 'CANCELADO') cambios.canceladoEn = serverTimestamp();
  }
  if (datos.notas !== (t.notas ?? '')) cambios.notas = datos.notas;
  if (datos.cobro) {
    if (!t.cobrado || t.montoCobrado !== datos.cobro.monto || t.medioPago !== datos.cobro.medioPago) {
      Object.assign(cambios, {
        cobrado: true, montoCobrado: datos.cobro.monto, medioPago: datos.cobro.medioPago, cobradoPor: uid, cobradoEn: serverTimestamp(),
      });
    }
  } else if (t.cobrado) {
    Object.assign(cambios, { cobrado: false, cobradoPor: uid, cobradoEn: serverTimestamp() });
  }
  if (!Object.keys(cambios).length) return;
  const b = writeBatch(db);
  b.update(ref, { ...cambios, actualizadoPor: uid, actualizadoEn: serverTimestamp() });
  if (cambios.estado) {
    b.set(doc(collection(db, 'auditoria')), {
      tipo: 'CAMBIO_ESTADO_TURNO', turnoId: id, de: t.estado, a: datos.estado, porUid: uid, en: serverTimestamp(),
    });
    if (datos.estado === 'CANCELADO') await liberarCandados(b, id, t);
  }
  await b.commit();
}

/**
 * Borra un profesional y su agenda. Solo si nunca tuvo turnos, pacientes ni usuario:
 * si ya tiene historia, se desactiva (así no se pierden los registros).
 */
export async function borrarMedico(id: string): Promise<void> {
  const m = await getDoc(doc(db, 'medicos', id));
  if (!m.exists()) return;
  const proximos = await turnosProximosDe(id);
  if (proximos > 0) throw new Error(avisoTurnosProximos(proximos, 'borrarlo'));
  if (m.data().uid) throw new Error('Tiene un usuario vinculado. Desactivá el usuario y el profesional en lugar de borrarlo.');
  const [turnos, pacientes] = await Promise.all([
    getDocs(query(collection(db, 'turnos'), where('medicoId', '==', id), limit(1))),
    getDocs(query(collection(db, 'pacientes'), where('medicosIds', 'array-contains', id), limit(1))),
  ]);
  if (!turnos.empty || !pacientes.empty) {
    throw new Error('Este profesional ya tiene turnos o pacientes. Para no perder esos registros, desactivalo (Editar → Inactivo) en lugar de borrarlo.');
  }
  const b = writeBatch(db);
  b.delete(doc(db, 'agendas', id));
  b.delete(doc(db, 'medicos', id));
  await b.commit();
}

// ---------------- Estudios ----------------
export async function estudiosDelPacienteLogueado(uid: string): Promise<Estudio[]> {
  const dni = await pacienteDeLaCuenta(uid);
  const snap = await getDocs(query(collection(db, 'estudios'), where('pacienteId', '==', dni), orderBy('fecha', 'desc'), limit(100)));
  return snap.docs.map((d) => conId<Estudio>(d));
}

export async function estudiosDePaciente(dni: string): Promise<Estudio[]> {
  const snap = await getDocs(query(collection(db, 'estudios'), where('pacienteId', '==', dni), orderBy('fecha', 'desc'), limit(100)));
  return snap.docs.map((d) => conId<Estudio>(d));
}

export async function estudiosRecientes(cantidad = 50): Promise<Estudio[]> {
  const medicoId = await medicoActual();
  const filtros: QueryConstraint[] = [orderBy('fecha', 'desc'), limit(cantidad)];
  if (medicoId) filtros.unshift(where('medicosIds', 'array-contains', medicoId));
  const snap = await getDocs(query(collection(db, 'estudios'), ...filtros));
  return snap.docs.map((d) => conId<Estudio>(d));
}

export async function estudiosPendientes(): Promise<Estudio[]> {
  const medicoId = await medicoActual();
  const filtros: QueryConstraint[] = [where('estado', 'in', ['INDICADO', 'REALIZADO']), orderBy('fecha', 'desc'), limit(200)];
  if (medicoId) filtros.unshift(where('medicosIds', 'array-contains', medicoId));
  const snap = await getDocs(query(collection(db, 'estudios'), ...filtros));
  return snap.docs.map((d) => conId<Estudio>(d));
}

export async function crearEstudio(params: {
  paciente: Paciente;
  tipo: string;
  titulo: string;
  motivo?: string;
  solicitante?: string;
  medicacion?: string;
  medicoCabecera?: string;
  fecha: string;
  estado: EstadoEstudio;
  informe: string;
  profesional: string;
  creadoPorUid: string;
  /** Pedido por el médico para que secretaría le dé turno. */
  pendienteDeTurno?: boolean;
}): Promise<string> {
  const { paciente } = params;
  // Copia de quiénes atienden al paciente, leída en el momento (las reglas exigen que coincida)
  const ficha = await getDoc(doc(db, 'pacientes', paciente.dni));
  const medicosIds = (ficha.data()?.medicosIds as string[] | undefined) ?? [];
  const r = await addDoc(collection(db, 'estudios'), {
    pacienteId: paciente.dni,
    pacienteUid: paciente.uid ?? null,
    pacienteNombre: paciente.nombre,
    pacienteTelefono: paciente.telefono ?? '',
    pacienteEmail: paciente.email ?? '',
    medicosIds,
    tipo: params.tipo,
    titulo: params.titulo,
    motivo: params.motivo?.trim() ?? '',
    solicitante: params.solicitante?.trim() ?? '',
    ...(params.medicacion?.trim() ? { medicacion: params.medicacion.trim() } : {}),
    ...(params.medicoCabecera?.trim() ? { medicoCabecera: params.medicoCabecera.trim() } : {}),
    fecha: params.fecha,
    estado: params.estado,
    informe: params.informe,
    profesional: params.profesional,
    creadoPorUid: params.creadoPorUid,
    realizadoEn: params.estado === 'INDICADO' ? null : serverTimestamp(),
    informadoEn: params.estado === 'INFORMADO' ? serverTimestamp() : null,
    ...(params.pendienteDeTurno ? { pendienteDeTurno: true } : {}),
    creadoEn: serverTimestamp(),
  });
  return r.id;
}

// ---------------- Estudios pedidos: tarea de secretaría ----------------
/** Estudios que pidió el médico y todavía no tienen turno (más viejos primero). */
export async function estudiosParaDarTurno(): Promise<Estudio[]> {
  const snap = await getDocs(query(collection(db, 'estudios'), where('pendienteDeTurno', '==', true), limit(100)));
  return snap.docs.map((d) => conId<Estudio>(d)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Se le dio turno al estudio pedido: sale de la lista de tareas. */
export async function vincularEstudioConTurno(estudioId: string, turnoId: string, turnoFecha: string): Promise<void> {
  await updateDoc(doc(db, 'estudios', estudioId), { pendienteDeTurno: false, turnoId, turnoFecha });
}

/** Sacar de la lista sin turno (por ejemplo, se lo hace en otro lado). */
export async function descartarPedidoDeTurno(estudioId: string): Promise<void> {
  await updateDoc(doc(db, 'estudios', estudioId), { pendienteDeTurno: false });
}

// ---------------- Aparatos (Holter / MAPA) ----------------
export type Equipos = Record<TipoAparato, number>;

export async function obtenerEquipos(): Promise<Equipos> {
  const snaps = await Promise.all(TIPOS_APARATO.map((t) => getDoc(doc(db, 'equipos', t))));
  const r = {} as Equipos;
  TIPOS_APARATO.forEach((t, i) => {
    const c = snaps[i].data()?.cantidad;
    r[t] = typeof c === 'number' ? c : APARATOS_POR_DEFECTO;
  });
  return r;
}

export async function obtenerAgendaAparatos(): Promise<AgendaAparatos> {
  const s = await getDoc(doc(db, 'equipos', 'agenda'));
  return { ...AGENDA_APARATOS_POR_DEFECTO, ...(s.data() as Partial<AgendaAparatos> | undefined) };
}

export async function guardarAgendaAparatos(a: AgendaAparatos, uid: string): Promise<void> {
  await setDoc(doc(db, 'equipos', 'agenda'), { inicio: a.inicio, fin: a.fin, intervalo: a.intervalo, actualizadoEn: serverTimestamp(), actualizadoPor: uid });
}

export async function guardarEquipo(tipo: TipoAparato, cantidad: number, uid: string): Promise<void> {
  await setDoc(doc(db, 'equipos', tipo), { cantidad: Math.max(0, Math.min(20, Math.round(cantidad))), actualizadoEn: serverTimestamp(), actualizadoPor: uid });
}

/** Aparatos tomados ese día y los que pueden estar volviendo de días anteriores (con la hora en que se colocaron). */
export async function aparatosUsados(tipo: TipoAparato, fecha: string): Promise<UsoAparato[]> {
  const fechas = [fecha, ...diasAnteriores(fecha)];
  const snaps = await Promise.all(fechas.map((f) => getDocs(query(collection(db, 'aparatos'), where('tipo', '==', tipo), where('fecha', '==', f)))));
  return snaps.flatMap((s) => s.docs.map((d) => ({
    numero: Number(d.data().numero), fecha: String(d.data().fecha), hora: typeof d.data().hora === 'string' ? d.data().hora : undefined,
  })));
}

/** Avanza el estado de un estudio. Opcional: el informe escrito y/o los datos del archivo subido. */
export async function avanzarEstudio(id: string, estado: EstadoEstudio, informe?: string, archivo?: DatosArchivo | null): Promise<void> {
  await updateDoc(doc(db, 'estudios', id), {
    estado,
    ...(informe !== undefined ? { informe } : {}),
    ...(archivo ?? {}),
    ...(estado === 'REALIZADO' ? { realizadoEn: serverTimestamp() } : {}),
    ...(estado === 'INFORMADO' ? { informadoEn: serverTimestamp() } : {}),
  });
}

// ---------------- Historias clínicas ----------------
export async function obtenerHistoria(dni: string): Promise<HistoriaClinica> {
  const snap = await getDoc(doc(db, 'historias', dni));
  return { pacienteId: dni, antecedentes: '', alergias: '', medicacionActual: '', ...(snap.exists() ? snap.data() : {}) } as HistoriaClinica;
}

export async function guardarHistoria(h: HistoriaClinica): Promise<void> {
  await setDoc(doc(db, 'historias', h.pacienteId), { ...h, actualizadoEn: serverTimestamp() }, { merge: true });
}

export async function listarEvoluciones(dni: string): Promise<Evolucion[]> {
  const snap = await getDocs(query(collection(db, 'historias', dni, 'evoluciones'), orderBy('creadoEn', 'desc'), limit(200)));
  return snap.docs.map((d) => conId<Evolucion>(d));
}

export async function agregarEvolucion(dni: string, texto: string, profesional: string, profesionalUid: string): Promise<void> {
  await addDoc(collection(db, 'historias', dni, 'evoluciones'), {
    texto, profesional, profesionalUid, fecha: hoyLocal(), creadoEn: serverTimestamp(),
  });
}

// ---------------- Documentos clínicos ----------------
export async function documentosDelPacienteLogueado(uid: string): Promise<DocumentoClinico[]> {
  const dni = await pacienteDeLaCuenta(uid);
  const snap = await getDocs(query(collection(db, 'documentos'), where('pacienteId', '==', dni), orderBy('fecha', 'desc'), limit(100)));
  return snap.docs.map((d) => conId<DocumentoClinico>(d));
}

export async function documentosDePaciente(dni: string): Promise<DocumentoClinico[]> {
  const snap = await getDocs(query(collection(db, 'documentos'), where('pacienteId', '==', dni), orderBy('fecha', 'desc'), limit(100)));
  return snap.docs.map((d) => conId<DocumentoClinico>(d));
}

export async function documentosRecientes(cantidad = 30): Promise<DocumentoClinico[]> {
  // Un médico ve los que firmó él; administración, todos.
  const filtros: QueryConstraint[] = [orderBy('fecha', 'desc'), limit(cantidad)];
  if ((await medicoActual()) && auth.currentUser) filtros.unshift(where('medicoUid', '==', auth.currentUser.uid));
  const snap = await getDocs(query(collection(db, 'documentos'), ...filtros));
  return snap.docs.map((d) => conId<DocumentoClinico>(d));
}

export async function emitirDocumento(params: {
  paciente: Paciente;
  tipo: TipoDocumento;
  texto: string;
  medico: Usuario;
  matricula: string;
}): Promise<DocumentoClinico> {
  const { paciente, medico } = params;
  const datos = {
    tipo: params.tipo,
    pacienteId: paciente.dni,
    pacienteUid: paciente.uid ?? null,
    pacienteNombre: paciente.nombre,
    pacienteDni: paciente.dni,
    texto: params.texto,
    fecha: hoyLocal(),
    medicoUid: medico.uid,
    medicoNombre: medico.nombre,
    medicoMatricula: params.matricula,
    firmaDigital: medico.firmaDigital ?? '',
  };
  const r = await addDoc(collection(db, 'documentos'), { ...datos, creadoEn: serverTimestamp() });
  return { id: r.id, ...datos };
}
