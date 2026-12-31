import { diaSemana, sumarDias } from './fechas';

/**
 * Estadísticas en una sola pantalla: cada bloque elige su propio período.
 * Todo se calcula con los turnos del período (sin cancelar nada ni tocar la base).
 */

export interface TurnoEstadistica {
  id: string;
  fecha: string;
  hora: string;
  estado: string;
  motivo: string;
  pacienteId: string;
  pacienteNombre: string;
  modalidadPago: string;
  obraSocialNombre: string;
  medicoNombre?: string;
  cobrado?: boolean;
  montoCobrado?: number;
}

export interface Rango { desde: string; hasta: string }

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const primerDia = (f: string) => `${f.slice(0, 7)}-01`;
function ultimoDia(f: string): string {
  const [a, m] = f.split('-').map(Number);
  const siguiente = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, '0')}-01`;
  return sumarDias(siguiente, -1);
}
/** El primer día del mes que está `n` meses antes que el de `f`. */
function mesesAtras(f: string, n: number): string {
  const [a, m] = f.split('-').map(Number);
  const total = a * 12 + (m - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`;
}
const lunesDe = (f: string) => sumarDias(f, -((diaSemana(f) + 6) % 7));

// ---------- Períodos de cada bloque ----------

export const OPCIONES_NUMEROS = ['hoy', 'semana', 'mes', 'anio'] as const;
export type OpcionNumeros = (typeof OPCIONES_NUMEROS)[number];
export const TEXTO_NUMEROS: Record<OpcionNumeros, string> = { hoy: 'Hoy', semana: 'Esta semana', mes: 'Este mes', anio: 'Este año' };

export function rangoNumeros(op: OpcionNumeros, hoy: string): Rango {
  if (op === 'hoy') return { desde: hoy, hasta: hoy };
  if (op === 'semana') { const l = lunesDe(hoy); return { desde: l, hasta: sumarDias(l, 6) }; }
  if (op === 'mes') return { desde: primerDia(hoy), hasta: ultimoDia(hoy) };
  return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: `${hoy.slice(0, 4)}-12-31` };
}

export const OPCIONES_BARRAS = ['dia', 'semana', 'mes'] as const;
export type OpcionBarras = (typeof OPCIONES_BARRAS)[number];
export const TEXTO_BARRAS: Record<OpcionBarras, string> = { dia: 'Por día (últimos 14)', semana: 'Por semana (últimas 8)', mes: 'Por mes (últimos 6)' };

export interface Tramo extends Rango { clave: string; etiqueta: string }

/** Los tramos de las barras (14 días, 8 semanas o 6 meses), del más viejo al actual. */
export function tramosBarras(op: OpcionBarras, hoy: string): Tramo[] {
  if (op === 'dia') {
    return Array.from({ length: 14 }, (_, i) => {
      const f = sumarDias(hoy, i - 13);
      return { clave: f, desde: f, hasta: f, etiqueta: `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}` };
    });
  }
  if (op === 'semana') {
    const lunes = lunesDe(hoy);
    return Array.from({ length: 8 }, (_, i) => {
      const d = sumarDias(lunes, (i - 7) * 7);
      return { clave: d, desde: d, hasta: sumarDias(d, 6), etiqueta: `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}` };
    });
  }
  return Array.from({ length: 6 }, (_, i) => {
    const d = mesesAtras(hoy, 5 - i);
    return { clave: d.slice(0, 7), desde: d, hasta: ultimoDia(d), etiqueta: MESES_CORTOS[Number(d.slice(5, 7)) - 1] };
  });
}

export const OPCIONES_RANKING = ['mes', 'tres', 'anio'] as const;
export type OpcionRanking = (typeof OPCIONES_RANKING)[number];
export const TEXTO_RANKING: Record<OpcionRanking, string> = { mes: 'Este mes', tres: 'Últimos 3 meses', anio: 'Este año' };

export function rangoRanking(op: OpcionRanking, hoy: string): Rango {
  if (op === 'mes') return { desde: primerDia(hoy), hasta: ultimoDia(hoy) };
  if (op === 'tres') return { desde: mesesAtras(hoy, 2), hasta: ultimoDia(hoy) };
  return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: `${hoy.slice(0, 4)}-12-31` };
}

/** "30 de diciembre", "1 al 31 de diciembre", "1 de octubre al 31 de diciembre", o con años si cambian. */
export function textoRango({ desde, hasta }: Rango): string {
  const d = Number(desde.slice(8, 10)), h = Number(hasta.slice(8, 10));
  const md = MESES[Number(desde.slice(5, 7)) - 1], mh = MESES[Number(hasta.slice(5, 7)) - 1];
  if (desde === hasta) return `${d} de ${md}`;
  if (desde.slice(0, 7) === hasta.slice(0, 7)) return `${d} al ${h} de ${mh}`;
  if (desde.slice(0, 4) === hasta.slice(0, 4)) return `${d} de ${md} al ${h} de ${mh}`;
  return `${d} de ${md} de ${desde.slice(0, 4)} al ${h} de ${mh} de ${hasta.slice(0, 4)}`;
}

// ---------- Cálculos ----------

export const dentro = (t: { fecha: string }, r: Rango) => t.fecha >= r.desde && t.fecha <= r.hasta;
export const nombreCobertura = (t: TurnoEstadistica) => (t.modalidadPago === 'Particular' ? 'Particular' : t.obraSocialNombre || 'Sin especificar');
/** Cobro a particulares: turnos particulares marcados como cobrados. */
export const esCobroParticular = (t: TurnoEstadistica) => !!t.cobrado && t.estado !== 'CANCELADO' && t.modalidadPago === 'Particular';

export function numeros(turnos: TurnoEstadistica[]) {
  return {
    atendidos: turnos.filter((t) => t.estado === 'ATENDIDO'),
    cancelados: turnos.filter((t) => t.estado === 'CANCELADO'),
    ausentes: turnos.filter((t) => t.estado === 'AUSENTE'),
    cobros: turnos.filter(esCobroParticular),
  };
}

/** Pacientes distintos atendidos en el período (con la fecha de su primera atención en él). */
export function pacientesAtendidos(turnos: TurnoEstadistica[]): { id: string; nombre: string; fecha: string }[] {
  const m = new Map<string, { id: string; nombre: string; fecha: string }>();
  for (const t of turnos) {
    if (t.estado !== 'ATENDIDO' || !t.pacienteId) continue;
    const previo = m.get(t.pacienteId);
    if (!previo || t.fecha < previo.fecha) m.set(t.pacienteId, { id: t.pacienteId, nombre: t.pacienteNombre, fecha: t.fecha });
  }
  return [...m.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Pacientes distintos atendidos en cada tramo. */
export function atendidosPorTramo(turnos: TurnoEstadistica[], tramos: Tramo[]) {
  return tramos.map((tr) => ({ ...tr, pacientes: pacientesAtendidos(turnos.filter((t) => dentro(t, tr))) }));
}

/** Coberturas ordenadas por pacientes distintos atendidos (Particular incluido). */
export function rankingCoberturas(turnos: TurnoEstadistica[]) {
  const m = new Map<string, Map<string, { id: string; nombre: string; fecha: string }>>();
  for (const t of turnos) {
    if (t.estado !== 'ATENDIDO' || !t.pacienteId) continue;
    const k = nombreCobertura(t);
    if (!m.has(k)) m.set(k, new Map());
    const p = m.get(k)!;
    if (!p.has(t.pacienteId)) p.set(t.pacienteId, { id: t.pacienteId, nombre: t.pacienteNombre, fecha: t.fecha });
  }
  return [...m].map(([nombre, p]) => ({ nombre, cantidad: p.size, pacientes: [...p.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) }))
    .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Los estudios más hechos (turnos atendidos que no son consulta), de mayor a menor. */
export function estudiosMasHechos(turnos: TurnoEstadistica[], cuantos = 5) {
  const m = new Map<string, TurnoEstadistica[]>();
  for (const t of turnos) {
    if (t.estado !== 'ATENDIDO' || !t.motivo || t.motivo === 'Consulta') continue;
    if (!m.has(t.motivo)) m.set(t.motivo, []);
    m.get(t.motivo)!.push(t);
  }
  return [...m].map(([nombre, lista]) => ({ nombre, cantidad: lista.length, turnos: lista }))
    .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, cuantos);
}

// ---------- Pantalla con un solo período ----------

export const PERIODOS = OPCIONES_NUMEROS;
export type Periodo = OpcionNumeros;
export const TEXTO_PERIODO: Record<Periodo, string> = { hoy: 'Hoy', semana: 'Semana', mes: 'Mes', anio: 'Año' };
const TEXTO_ANTERIOR: Record<Periodo, string> = { hoy: 'ayer', semana: 'la semana pasada', mes: 'el mes pasado', anio: 'el año pasado' };

/** Mismo día del mes (o el último, si ese mes es más corto) en el mes que empieza en `primero`. */
function mismoDiaEn(primero: string, dia: number): string {
  const ultimo = ultimoDia(primero);
  return dia > Number(ultimo.slice(8, 10)) ? ultimo : `${primero.slice(0, 8)}${String(dia).padStart(2, '0')}`;
}

/**
 * El mismo tramo del período anterior, hasta el día equivalente a hoy, para comparar parejo:
 * hoy → ayer (hasta esta hora); semana → lunes a mismo día de la semana pasada;
 * mes → 1 al mismo día del mes pasado; año → 1/1 al mismo día del año pasado.
 */
export function periodoAnterior(p: Periodo, hoy: string): Rango {
  if (p === 'hoy') { const ayer = sumarDias(hoy, -1); return { desde: ayer, hasta: ayer }; }
  if (p === 'semana') return { desde: sumarDias(lunesDe(hoy), -7), hasta: sumarDias(hoy, -7) };
  const dia = Number(hoy.slice(8, 10));
  if (p === 'mes') { const primero = mesesAtras(hoy, 1); return { desde: primero, hasta: mismoDiaEn(primero, dia) }; }
  const anio = Number(hoy.slice(0, 4)) - 1;
  return { desde: `${anio}-01-01`, hasta: mismoDiaEn(`${anio}-${hoy.slice(5, 7)}-01`, dia) };
}

/** Los turnos del período anterior que entran en la comparación (si es "hoy", solo hasta la hora actual). */
export function recortarAnterior<T extends { hora: string }>(turnos: T[], p: Periodo, minutosAhora: number): T[] {
  if (p !== 'hoy') return turnos;
  const tope = `${String(Math.floor(minutosAhora / 60)).padStart(2, '0')}:${String(minutosAhora % 60).padStart(2, '0')}`;
  return turnos.filter((t) => t.hora <= tope);
}

/** "12 más que el mes pasado", "3 menos que ayer", "Igual que la semana pasada". */
export function textoComparacion(actual: number, anterior: number, p: Periodo): string {
  const dif = actual - anterior;
  if (dif === 0) return `Igual que ${TEXTO_ANTERIOR[p]}`;
  return `${Math.abs(dif)} ${dif > 0 ? 'más' : 'menos'} que ${TEXTO_ANTERIOR[p]}`;
}

/** Estudios realizados: turnos atendidos que no son consulta. */
export const estudiosRealizados = (turnos: TurnoEstadistica[]) => turnos.filter((t) => t.estado === 'ATENDIDO' && !!t.motivo && t.motivo !== 'Consulta');

/**
 * Turnos atendidos en el tiempo: por hora (hoy), por día (semana y mes) o por mes (año).
 * El eje cubre todo el período aunque haya tramos en cero.
 */
export function atendidosEnElTiempo(turnos: TurnoEstadistica[], p: Periodo, r: Rango): { clave: string; etiqueta: string; valor: number }[] {
  const atendidos = turnos.filter((t) => t.estado === 'ATENDIDO');
  if (p === 'hoy') {
    const horas = turnos.filter((t) => t.estado !== 'CANCELADO').map((t) => Number(t.hora.slice(0, 2))).filter((h) => !Number.isNaN(h));
    const desde = Math.min(8, ...horas), hasta = Math.max(19, ...horas);
    return Array.from({ length: hasta - desde + 1 }, (_, i) => {
      const h = String(desde + i).padStart(2, '0');
      return { clave: h, etiqueta: `${h} h`, valor: atendidos.filter((t) => t.hora.slice(0, 2) === h).length };
    });
  }
  if (p === 'anio') {
    return MESES_CORTOS.map((m, i) => {
      const clave = `${r.desde.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`;
      return { clave, etiqueta: m, valor: atendidos.filter((t) => t.fecha.startsWith(clave)).length };
    });
  }
  const dias: { clave: string; etiqueta: string; valor: number }[] = [];
  for (let f = r.desde; f <= r.hasta; f = sumarDias(f, 1)) {
    dias.push({ clave: f, etiqueta: p === 'semana' ? `${['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][diaSemana(f)]} ${Number(f.slice(8, 10))}` : String(Number(f.slice(8, 10))), valor: atendidos.filter((t) => t.fecha === f).length });
  }
  return dias;
}
