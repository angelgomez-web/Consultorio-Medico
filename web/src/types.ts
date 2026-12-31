import type { Timestamp } from 'firebase/firestore';
import type { EstadoEstudio, EstadoTurno, MedioPago, Rol, TipoDocumento } from './config/constants';

export interface Usuario {
  uid: string;
  nombre: string;
  email: string;
  rol: Rol;
  telefono?: string;
  fotoPerfil?: string;
  firmaDigital?: string;
  medicoId?: string | null;
  pacienteId?: string;
  activo?: boolean;
}

export interface Paciente {
  id: string; // = DNI
  dni: string;
  nombre: string;
  telefono: string;
  email: string;
  fechaNacimiento?: string;
  obraSocial: string;
  nroAfiliado?: string;
  medicoCabeceraId?: string;
  /** Médico de cabecera escrito a mano (puede ser de otro consultorio). */
  medicoCabecera?: string;
  /** Calle y número. */
  direccion?: string;
  /** Profesionales que atienden al paciente: solo ellos ven su ficha, historia, estudios y documentos. */
  medicosIds?: string[];
  /** Viejo: ahora van en la historia clínica (mediciones). Se migran con migrarPesoAltura. */
  peso?: string;
  altura?: string;
  barrio?: string;
  archivado?: boolean;
  archivadoMotivo?: string;
  archivadoPorNombre?: string;
  archivadoEn?: Timestamp | null;
  ciudad?: string;
  provincia?: string;
  uid?: string | null;
}

export interface Medico {
  id: string;
  nombre: string;
  especialidad: string;
  matricula?: string;
  consultorio?: string;
  valorConsulta: number;
  uid?: string | null;
  activo?: boolean;
  /** Si aparece en la página pública, en "Nuestros profesionales". */
  mostrarEnWeb?: boolean;
  /** Foto de perfil (imagen chica, guardada como data URL). */
  foto?: string;
}


export interface Franjas {
  manana: boolean;
  mananaInicio: string;
  mananaFin: string;
  tarde: boolean;
  tardeInicio: string;
  tardeFin: string;
}

export interface Agenda extends Franjas {
  medicoId: string;
  diasSemana: number[];
  /** Horario distinto para algún día de la semana (clave "0".."6"). Los demás usan las franjas generales. */
  franjasPorDia?: Partial<Record<string, Franjas>>;
  duracionTurno: number;
  fechasBloqueadas: string[];
}

export interface Feriado {
  id: string;
  fecha: string;
  motivo: string;
}

export interface Turno {
  id: string;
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
  modalidadPago: 'Obra Social' | 'Particular';
  obraSocialNombre: string;
  arancel: number;
  estado: EstadoTurno;
  creadoPorNombre: string;
  creadoPorRol: Rol;
  busqueda: string;
  /** Indicaciones / notas de la atención. */
  notas?: string;
  cobrado?: boolean;
  montoCobrado?: number;
  medioPago?: MedioPago;
  /** Concepto del cobro (Consulta, Plus, Copago u Otro). */
  cobroTipo?: 'Consulta' | 'Plus' | 'Copago' | 'Otro';
  /** Observaciones del cobro (opcional). */
  cobroNota?: string;
  cobradoPor?: string;
  cobradoEn?: Timestamp | null;
  /** Estudio pedido por el médico al que corresponde este turno. */
  estudioId?: string;
  /** Turno anterior, si este es una reprogramación. */
  reprogramadoDe?: string;
  /** Holter / MAPA: número de aparato asignado ese día (0, 1, ...). */
  aparato?: number;
  creadoEn?: Timestamp;
  /** Holter / MAPA: cuándo devuelve el aparato (se guarda al colocarlo). */
  devuelveFecha?: string;
  devuelveHora?: string;
  /** 'WEB': lo pidió el paciente desde la página, sin cuenta. */
  origen?: 'WEB';
  /** Cupo PAMI que ocupa ('M_1'..'T_3'). */
  cupoPami?: string;
  /** Consulta online (telemedicina) y su sala de videollamada de Jitsi. */
  online?: boolean;
  salaVideo?: string;
}

/** Pedido de recepción a administración (p. ej. pasar un turno de particular a obra social). */
export interface Solicitud {
  id: string;
  tipo: 'CAMBIO_COBERTURA';
  turnoId: string;
  pacienteNombre: string;
  pacienteDni: string;
  fecha: string;
  hora: string;
  medicoNombre: string;
  /** Cobertura actual y pedida, en texto ("Particular", "Obra social: PAMI"). */
  de: string;
  a: string;
  /** Obra social pedida, o 'Particular'. */
  obraSocialNueva: string;
  motivo: string;
  pedidoPorUid: string;
  pedidoPorNombre: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
  creadoEn?: Timestamp | null;
  resueltoPorNombre?: string;
  respuesta?: string;
}

export interface Estudio {
  id: string;
  pacienteId: string;
  pacienteUid: string | null;
  pacienteNombre: string;
  /** Médicos del paciente al crear el estudio (las reglas lo usan para que cada médico vea los suyos). */
  medicosIds?: string[];
  pacienteTelefono?: string;
  pacienteEmail?: string;
  tipo: string;
  titulo: string;
  fecha: string;
  estado: EstadoEstudio;
  informe: string;
  /** ¿Por qué se hace el estudio? (opcional) */
  motivo?: string;
  /** Médico que lo solicitó (opcional) */
  solicitante?: string;
  /** Medicación que toma el paciente al pedirlo (útil en Holter y MAPA) */
  medicacion?: string;
  /** Diagnóstico (ej.: hipertensión), sobre todo en MAPA */
  diagnostico?: string;
  /** Holter: modelo de marcapasos, si tiene */
  marcapasos?: string;
  /** Médico de cabecera del paciente al pedirlo */
  medicoCabecera?: string;
  archivoNombre?: string;
  archivoTipo?: string;
  archivoTamano?: number;
  archivoPartes?: number;
  archivoVersion?: number;
  profesional: string;
  creadoPorUid: string;
  realizadoEn?: Timestamp | null;
  informadoEn?: Timestamp | null;
  /** El médico lo pidió y secretaría todavía tiene que darle turno. */
  pendienteDeTurno?: boolean;
  turnoId?: string;
  turnoFecha?: string;
  anuladoMotivo?: string;
  anuladoPorNombre?: string;
  /** "Borrado": no se ve más en las listas (queda guardado por ley; administración lo puede ver). */
  borrado?: boolean;
  borradoPorNombre?: string;
  /** Se le entregó el informe al paciente (en mano, WhatsApp, correo o portal). */
  entregado?: boolean;
  entregadoComo?: string;
  entregadoPorNombre?: string;
  entregadoEn?: Timestamp | null;
}

export interface HistoriaClinica {
  pacienteId: string;
  antecedentes: string;
  alergias: string;
  medicacionActual: string;
  /** Pacientes de PAMI: lo clínico del modelo de historia clínica de PAMI (enfermedad actual, diagnósticos, etc.). */
  pami?: Record<string, string>;
}

export interface Evolucion {
  id: string;
  texto: string;
  profesional: string;
  profesionalUid: string;
  fecha: string;
  creadoEn?: Timestamp;
}

export interface DocumentoClinico {
  id: string;
  tipo: TipoDocumento;
  pacienteId: string;
  pacienteUid: string | null;
  pacienteNombre: string;
  pacienteDni: string;
  texto: string;
  fecha: string;
  medicoUid: string;
  medicoNombre: string;
  medicoMatricula?: string;
  firmaDigital?: string;
  /** Si la emitió recepción o administración a nombre de un médico. */
  emitidoPorNombre?: string;
  medicoId?: string;
}

export interface Slot {
  hora: string;
  disponible: boolean;
  estadoTexto: string;
}

export interface Disponibilidad {
  ok: boolean;
  motivo: string;
  slots: Slot[];
}
