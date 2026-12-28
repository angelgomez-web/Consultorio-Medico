export const ROLES = ['PACIENTE', 'MEDICO', 'RECEPCIONISTA', 'ADMIN'] as const;
export type Rol = (typeof ROLES)[number];
export const ROLES_PERSONAL: readonly Rol[] = ['MEDICO', 'RECEPCIONISTA', 'ADMIN'];

export const ESTADOS_TURNO = ['PENDIENTE', 'CONFIRMADO', 'EN_ESPERA', 'ATENDIDO', 'AUSENTE', 'CANCELADO'] as const;
export type EstadoTurno = (typeof ESTADOS_TURNO)[number];
/** Turnos que todavía ocupan un lugar en la agenda y esperan al paciente. */
export const ESTADOS_ABIERTOS: readonly EstadoTurno[] = ['PENDIENTE', 'CONFIRMADO', 'EN_ESPERA'];

export const TIPOS_ESTUDIO = [
  'Consulta',
  'Riesgo Quirúrgico',
  'ECG',
  'EcoDoppler',
  'Vasos del Cuello',
  'Eco de Miembros Inferiores',
  'Ecodoppler de Arteria Subclavia',
  'Doppler de Miembros Inferiores',
  'Doppler de Miembros Superiores',
  'Holter',
  'Presurometría',
  'Ergometría',
] as const;

/** Estudios que usan un aparato que el paciente se lleva 24 hs (hay pocos). */
export const TIPOS_APARATO = ['holter', 'presurometria'] as const;
export type TipoAparato = (typeof TIPOS_APARATO)[number];
export const NOMBRE_APARATO: Record<TipoAparato, string> = { holter: 'Holter', presurometria: 'MAPA (Presurometría)' };
/** Horario de colocación de Holter/MAPA (lo hace recepción; no ocupa la agenda del médico). */
export interface AgendaAparatos { inicio: string; fin: string; intervalo: number }
export const AGENDA_APARATOS_POR_DEFECTO: AgendaAparatos = { inicio: '08:15', fin: '12:00', intervalo: 15 };
export const INTERVALOS_APARATOS = [10, 15, 20, 30] as const;
export function idColocacion(fecha: string, hora: string): string {
  return `${fecha}_${hora.replace(':', '')}`;
}
/** Aparatos de cada tipo si todavía no se configuró la cantidad. */
export const APARATOS_POR_DEFECTO = 2;
export function aparatoDelMotivo(motivo: string): TipoAparato | null {
  return motivo === 'Holter' ? 'holter' : motivo === 'Presurometría' ? 'presurometria' : null;
}

export const MODALIDADES = ['Obra Social', 'Particular'] as const;
export type Modalidad = (typeof MODALIDADES)[number];

export interface TurnoDoc {
  pacienteId: string;
  pacienteUid: string | null;
  pacienteNombre: string;
  pacienteDni: string;
  pacienteTelefono: string;
  pacienteEmail: string;
  medicoId: string;
  medicoNombre: string;
  especialidad: string;
  fecha: string;
  hora: string;
  motivo: string;
  modalidadPago: Modalidad;
  obraSocialNombre: string;
  arancel: number;
  estado: EstadoTurno;
  creadoPorUid: string;
  creadoPorNombre: string;
  creadoPorRol: Rol;
  busqueda: string;
  recordatorio24hEnviado: boolean;
}

/** Texto en minúsculas y sin acentos, para buscar sin importar cómo se escribió. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Prefijos de cada palabra del nombre (mín. 2 letras) + el DNI,
 * para buscar pacientes en Firestore con "array-contains".
 * "Carlos Gómez" → ca, car, carl, carlo, carlos, go, gom, gome, gomez
 */
export function tokensBusqueda(nombre: string, dni: string): string[] {
  const tokens = new Set<string>();
  for (const palabra of normalizar(nombre).split(' ')) {
    for (let i = 2; i <= Math.min(palabra.length, 15); i++) tokens.add(palabra.slice(0, i));
  }
  if (dni) tokens.add(dni);
  return [...tokens];
}
