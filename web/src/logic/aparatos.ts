/**
 * Holter y MAPA: cada aparato se coloca a un paciente y vuelve a las 24 hs, a la misma hora.
 * Al día siguiente ese aparato recién se puede dar desde esa hora + 15 minutos (el tiempo de retirarlo).
 * Lógica pura (sin Firebase) para poder probarla.
 */
import { aMinutos, deMinutos, diaSemana, sumarDias } from './fechas';

export const MARGEN_RETIRO_MIN = 15;

export interface UsoAparato {
  numero: number;
  fecha: string;
  /** Hora del turno en que se colocó (los registros viejos pueden no tenerla). */
  hora?: string;
}

export interface AparatoDelDia {
  numero: number;
  /** Primer horario en que se puede colocar ese día; null = desde el primer turno. */
  desde: string | null;
}

/** Días anteriores de los que puede estar volviendo un aparato: el día anterior; los lunes, desde el viernes. */
export function diasAnteriores(fecha: string): string[] {
  return diaSemana(fecha) === 1 ? [sumarDias(fecha, -3), sumarDias(fecha, -2), sumarDias(fecha, -1)] : [sumarDias(fecha, -1)];
}

/** Aparatos libres ese día y desde qué hora se puede dar cada uno. */
export function aparatosDelDia(cantidad: number, fecha: string, usos: UsoAparato[]): AparatoDelDia[] {
  const anteriores = new Set(diasAnteriores(fecha));
  const res: AparatoDelDia[] = [];
  for (let n = 0; n < cantidad; n++) {
    if (usos.some((u) => u.numero === n && u.fecha === fecha)) continue; // ya se coloca ese día
    const previo = usos
      .filter((u) => u.numero === n && anteriores.has(u.fecha) && u.hora)
      .sort((a, b) => `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`))[0];
    res.push({ numero: n, desde: previo?.hora ? deMinutos(aMinutos(previo.hora) + MARGEN_RETIRO_MIN) : null });
  }
  return res;
}

const minutosDesde = (a: AparatoDelDia) => (a.desde ? aMinutos(a.desde) : -1);

/** Primer horario posible del día: null = sin restricción; undefined = no queda ningún aparato. */
export function primerHorarioAparato(libres: AparatoDelDia[]): string | null | undefined {
  if (!libres.length) return undefined;
  const min = Math.min(...libres.map(minutosDesde));
  return min < 0 ? null : deMinutos(min);
}

/**
 * Qué aparato usar a esa hora: de los que ya volvieron, el que vuelve más tarde
 * (así los que están libres temprano quedan para los turnos temprano). null si ninguno sirve.
 */
export function elegirAparato(libres: AparatoDelDia[], hora: string): number | null {
  const sirven = libres.filter((a) => minutosDesde(a) <= aMinutos(hora));
  if (!sirven.length) return null;
  return sirven.sort((a, b) => minutosDesde(b) - minutosDesde(a))[0].numero;
}
