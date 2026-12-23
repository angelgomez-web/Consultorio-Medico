import { aMinutos, deMinutos, diaSemana, type AhoraLocal } from './fechas';

export const DURACIONES_PERMITIDAS = [10, 15, 20, 30, 45, 60] as const;

/** Franjas de atención de un día. */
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
  /** 0 = domingo ... 6 = sábado */
  diasSemana: number[];
  /**
   * Horario distinto para algún día de la semana (clave "0".."6"), p. ej. el viernes
   * termina más temprano. Los días que no figuran usan las franjas generales.
   */
  franjasPorDia?: Partial<Record<string, Franjas>>;
  duracionTurno: number;
  /** Fechas puntuales en las que el profesional no atiende (licencias, congresos). */
  fechasBloqueadas: string[];
}

export function agendaPorDefecto(medicoId: string): Agenda {
  return {
    medicoId,
    diasSemana: [1, 2, 3, 4, 5],
    manana: true,
    mananaInicio: '08:00',
    mananaFin: '12:00',
    tarde: true,
    tardeInicio: '14:00',
    tardeFin: '18:00',
    duracionTurno: 30,
    fechasBloqueadas: [],
  };
}

/**
 * Horarios de inicio de turno dentro de una franja.
 * El último turno debe TERMINAR antes o justo al cierre de la franja:
 * franja 08:00–12:00 con turnos de 30 min → 08:00 ... 11:30.
 */
export function generarRangoHoras(inicio: string, fin: string, duracion: number): string[] {
  const paso = Math.max(10, Math.floor(duracion) || 30);
  const desde = aMinutos(inicio);
  const hasta = aMinutos(fin);
  const horas: string[] = [];
  for (let m = desde; m + paso <= hasta; m += paso) horas.push(deMinutos(m));
  return horas;
}

/** Las franjas que valen para un día de la semana (0 = domingo): las propias del día o las generales. */
export function franjasDelDia(a: Agenda, dia: number): Franjas {
  return a.franjasPorDia?.[String(dia)] ?? a;
}

function validarFranjas(a: Franjas): string | null {
  if (a.manana && aMinutos(a.mananaInicio) >= aMinutos(a.mananaFin)) {
    return 'En el turno mañana, la hora de inicio debe ser anterior a la de fin.';
  }
  if (a.tarde && aMinutos(a.tardeInicio) >= aMinutos(a.tardeFin)) {
    return 'En el turno tarde, la hora de inicio debe ser anterior a la de fin.';
  }
  if (a.manana && a.tarde && aMinutos(a.mananaFin) > aMinutos(a.tardeInicio)) {
    return 'El turno mañana no puede terminar después de que empieza el turno tarde.';
  }
  return null;
}

const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Devuelve un mensaje de error si la agenda no es coherente, o null si está bien. */
export function validarAgenda(a: Agenda): string | null {
  if (!DURACIONES_PERMITIDAS.includes(a.duracionTurno as (typeof DURACIONES_PERMITIDAS)[number])) {
    return 'La duración del turno no es válida.';
  }
  if (a.diasSemana.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return 'Hay días de la semana inválidos.';
  const general = validarFranjas(a);
  if (general) return general;
  for (const [dia, fr] of Object.entries(a.franjasPorDia ?? {})) {
    const n = Number(dia);
    if (!Number.isInteger(n) || n < 0 || n > 6) return 'Hay un horario especial para un día inválido.';
    const error = fr && validarFranjas(fr);
    if (error) return `El ${NOMBRE_DIA[n]}: ${error.charAt(0).toLowerCase()}${error.slice(1)}`;
  }
  return null;
}

/** Todos los horarios que el profesional ofrece ese día según su agenda (sin mirar ocupación). */
export function horariosOfrecidos(agenda: Agenda, fecha: string, esFeriado: boolean): string[] {
  if (esFeriado) return [];
  if (agenda.fechasBloqueadas.includes(fecha)) return [];
  const dia = diaSemana(fecha);
  if (!agenda.diasSemana.includes(dia)) return [];
  const fr = franjasDelDia(agenda, dia);
  const horas: string[] = [];
  if (fr.manana) horas.push(...generarRangoHoras(fr.mananaInicio, fr.mananaFin, agenda.duracionTurno));
  if (fr.tarde) horas.push(...generarRangoHoras(fr.tardeInicio, fr.tardeFin, agenda.duracionTurno));
  return horas;
}

export interface Slot {
  hora: string;
  disponible: boolean;
  estadoTexto: 'Disponible' | 'Ocupado' | 'Horario pasado';
}

export interface Disponibilidad {
  ok: boolean;
  motivo: string;
  slots: Slot[];
}

export function evaluarDisponibilidad(params: {
  agenda: Agenda;
  fecha: string;
  feriado: { motivo: string } | null;
  ocupadas: ReadonlySet<string>;
  ahora: AhoraLocal;
}): Disponibilidad {
  const { agenda, fecha, feriado, ocupadas, ahora } = params;
  if (fecha < ahora.fecha) return { ok: false, motivo: 'No se pueden reservar fechas anteriores a hoy.', slots: [] };
  if (feriado) return { ok: false, motivo: `Clínica cerrada: ${feriado.motivo}`, slots: [] };
  if (agenda.fechasBloqueadas.includes(fecha)) {
    return { ok: false, motivo: 'El profesional no atiende en esta fecha (licencia o bloqueo).', slots: [] };
  }
  if (!agenda.diasSemana.includes(diaSemana(fecha))) {
    return { ok: false, motivo: 'El profesional no atiende este día de la semana.', slots: [] };
  }
  const horas = horariosOfrecidos(agenda, fecha, false);
  if (horas.length === 0) return { ok: false, motivo: 'El profesional no tiene turnos habilitados.', slots: [] };

  const slots: Slot[] = horas.map((hora) => {
    if (fecha === ahora.fecha && aMinutos(hora) <= ahora.minutos) {
      return { hora, disponible: false, estadoTexto: 'Horario pasado' };
    }
    if (ocupadas.has(hora)) return { hora, disponible: false, estadoTexto: 'Ocupado' };
    return { hora, disponible: true, estadoTexto: 'Disponible' };
  });
  const hayLibres = slots.some((s) => s.disponible);
  return { ok: hayLibres, motivo: hayLibres ? '' : 'No quedan horarios disponibles para esta fecha.', slots };
}

/** Franja del horario según la agenda del profesional: 'M' (mañana) o 'T' (tarde). Igual que en las reglas. */
export function franjaDeHora(agenda: Agenda, fecha: string, hora: string): 'M' | 'T' {
  const fr = franjasDelDia(agenda, diaSemana(fecha));
  return fr.manana && generarRangoHoras(fr.mananaInicio, fr.mananaFin, agenda.duracionTurno).includes(hora) ? 'M' : 'T';
}

/** Cupos PAMI por profesional, día y franja (los cuentan las reglas: M_1..M_3 y T_1..T_3). */
export const CUPOS_PAMI_POR_FRANJA = 3;

export function idOcupacion(medicoId: string, fecha: string, hora: string): string {
  return `${medicoId}_${fecha}_${hora.replace(':', '')}`;
}
