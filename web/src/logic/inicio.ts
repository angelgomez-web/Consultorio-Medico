import { horariosOfrecidos, type Agenda } from './agenda';
import { diaSemana, sumarDias } from './fechas';

/** Lo mínimo de un turno que usa el Inicio. */
export interface TurnoInicio {
  id: string;
  fecha: string;
  hora: string;
  estado: string;
  medicoId: string;
  aparato?: number;
  devuelveFecha?: string;
  devuelveHora?: string;
}

/** Minutos de espera después de la hora del turno antes de pedir que se cierre. */
export const MINUTOS_PARA_CERRAR = 15;

export const minutosDe = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** Turnos que todavía esperan al paciente (no atendidos, ausentes ni cancelados). */
export const estaAbierto = (estado: string) => estado === 'PENDIENTE' || estado === 'CONFIRMADO' || estado === 'EN_ESPERA';

/** El lunes de la semana de `fecha`. */
export function lunesDe(fecha: string): string {
  return sumarDias(fecha, -((diaSemana(fecha) + 6) % 7));
}

/** Próximo turno: solo los que todavía no empezaron (hora futura) y siguen abiertos. */
export function proximoTurno<T extends TurnoInicio>(turnosHoy: T[], ahora: number): T | null {
  return turnosHoy.filter((t) => estaAbierto(t.estado) && minutosDe(t.hora) >= ahora)
    .sort((a, b) => a.hora.localeCompare(b.hora))[0] ?? null;
}

/**
 * Turnos de hoy cuya hora ya pasó (con un margen) y siguen Pendiente o Confirmado:
 * nadie marcó si el paciente vino. Los que están en sala de espera no cuentan (el paciente está).
 */
export function turnosSinCerrar<T extends TurnoInicio>(turnosHoy: T[], ahora: number): T[] {
  return turnosHoy.filter((t) => (t.estado === 'PENDIENTE' || t.estado === 'CONFIRMADO') && minutosDe(t.hora) + MINUTOS_PARA_CERRAR < ahora);
}

/** Turnos (sin cancelados) de cada día de la semana, de lunes a domingo. */
export function turnosDeLaSemana(turnos: TurnoInicio[], lunes: string): { fecha: string; cantidad: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const fecha = sumarDias(lunes, i);
    return { fecha, cantidad: turnos.filter((t) => t.fecha === fecha && t.estado !== 'CANCELADO').length };
  });
}

/** Ocupación de la semana: turnos reservados sobre los horarios que ofrecen las agendas. */
export function ocupacionDeLaSemana(turnos: TurnoInicio[], agendas: Map<string, Agenda>, feriados: ReadonlySet<string>, lunes: string) {
  let ofrecidos = 0;
  for (const agenda of agendas.values()) {
    for (let i = 0; i < 7; i++) {
      const f = sumarDias(lunes, i);
      ofrecidos += horariosOfrecidos(agenda, f, feriados.has(f)).length;
    }
  }
  const domingo = sumarDias(lunes, 6);
  const agendados = turnos.filter((t) => t.fecha >= lunes && t.fecha <= domingo && t.estado !== 'CANCELADO' && agendas.has(t.medicoId)).length;
  return { ofrecidos, agendados, porcentaje: ofrecidos > 0 ? Math.round((agendados / ofrecidos) * 100) : null };
}

/** Holter / MAPA colocados que todavía no se devolvieron (devolución hoy o más adelante). */
export function aparatosPrestados<T extends TurnoInicio>(turnos: T[], hoy: string): T[] {
  return turnos
    .filter((t) => typeof t.aparato === 'number' && t.estado === 'ATENDIDO' && !!t.devuelveFecha && t.devuelveFecha >= hoy)
    .sort((a, b) => `${a.devuelveFecha} ${a.devuelveHora ?? ''}`.localeCompare(`${b.devuelveFecha} ${b.devuelveHora ?? ''}`));
}
