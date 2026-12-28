/**
 * Holter y MAPA: cada aparato se coloca a un paciente y lo devuelve al día siguiente, a la misma hora.
 * Ese mismo horario se le puede dar al paciente nuevo: vienen los dos juntos, se le retira al que
 * devuelve y se le coloca al nuevo. Antes de esa hora el aparato no está.
 * Sábados, domingos y feriados no se retiran aparatos: lo colocado un viernes (o antes de un feriado)
 * se devuelve el próximo día hábil al primer horario de colocación (08:15).
 * Recepción puede cambiar la devolución al colocarlo; la que guarde manda sobre la calculada.
 * Lógica pura (sin Firebase) para poder probarla.
 */
import { diaSemana, sumarDias } from './fechas';

/** Hasta cuántos días atrás puede estar afuera un aparato (fines de semana largos). */
export const DIAS_HACIA_ATRAS = 10;

export interface UsoAparato {
  numero: number;
  fecha: string;
  /** Hora del turno en que se colocó (los registros viejos pueden no tenerla). */
  hora?: string;
  /** Devolución guardada por recepción al colocarlo (si no, se calcula). */
  devuelveFecha?: string;
  devuelveHora?: string;
}

export interface AparatoDelDia {
  numero: number;
  /** Primer horario en que se puede colocar ese día; null = desde el primer turno. */
  desde: string | null;
}

export interface Devolucion { fecha: string; hora: string }

/** Lunes a viernes y no feriado. */
export function esDiaHabil(fecha: string, esFeriado: (f: string) => boolean): boolean {
  const ds = diaSemana(fecha);
  return ds >= 1 && ds <= 5 && !esFeriado(fecha);
}

/**
 * Cuándo se devuelve: al día siguiente a la misma hora; si el día siguiente no es hábil
 * (viernes, víspera de feriado), el próximo día hábil al primer horario de colocación.
 */
export function devolucionPorDefecto(fecha: string, hora: string, inicio: string, esFeriado: (f: string) => boolean): Devolucion {
  let f = sumarDias(fecha, 1);
  if (esDiaHabil(f, esFeriado)) return { fecha: f, hora };
  for (let i = 0; i < 30 && !esDiaHabil(f, esFeriado); i++) f = sumarDias(f, 1);
  return { fecha: f, hora: inicio };
}

/** La devolución que vale para ese uso: la guardada o la calculada. */
export function devolucionDe(u: UsoAparato, inicio: string, esFeriado: (f: string) => boolean): Devolucion {
  if (u.devuelveFecha && u.devuelveHora) return { fecha: u.devuelveFecha, hora: u.devuelveHora };
  return devolucionPorDefecto(u.fecha, u.hora ?? inicio, inicio, esFeriado);
}

/** Aparatos libres ese día y desde qué hora se puede dar cada uno. */
export function aparatosDelDia(cantidad: number, fecha: string, usos: UsoAparato[], inicio: string, esFeriado: (f: string) => boolean): AparatoDelDia[] {
  const res: AparatoDelDia[] = [];
  for (let n = 0; n < cantidad; n++) {
    if (usos.some((u) => u.numero === n && u.fecha === fecha)) continue; // ya se coloca ese día
    // El último uso anterior de ese aparato: ¿ya volvió, vuelve hoy o sigue afuera?
    const previo = usos
      .filter((u) => u.numero === n && u.fecha < fecha)
      .sort((a, b) => `${b.fecha} ${b.hora ?? ''}`.localeCompare(`${a.fecha} ${a.hora ?? ''}`))[0];
    if (!previo) { res.push({ numero: n, desde: null }); continue; }
    const dev = devolucionDe(previo, inicio, esFeriado);
    if (dev.fecha > fecha) continue; // todavía lo tiene el paciente anterior
    res.push({ numero: n, desde: dev.fecha === fecha && previo.hora ? dev.hora : null });
  }
  return res;
}

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const minutosDesde = (a: AparatoDelDia) => (a.desde ? minutos(a.desde) : -1);

/** Primer horario posible del día: null = sin restricción; undefined = no queda ningún aparato. */
export function primerHorarioAparato(libres: AparatoDelDia[]): string | null | undefined {
  if (!libres.length) return undefined;
  const conHora = libres.map((a) => a.desde);
  if (conHora.some((d) => d === null)) return null;
  return (conHora as string[]).sort()[0];
}

/**
 * Qué aparato usar a esa hora: de los que ya volvieron, el que vuelve más tarde
 * (así los que están libres temprano quedan para los turnos temprano). null si ninguno sirve.
 */
export function elegirAparato(libres: AparatoDelDia[], hora: string): number | null {
  const sirven = libres.filter((a) => minutosDesde(a) <= minutos(hora));
  if (!sirven.length) return null;
  return sirven.sort((a, b) => minutosDesde(b) - minutosDesde(a))[0].numero;
}
