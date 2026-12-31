import { horariosOfrecidos, type Agenda } from './agenda';
import { ESTADOS_ABIERTOS, type EstadoTurno } from './dominio';
import { ahoraLocal, diaSemana, diasEntre, sumarDias } from './fechas';

/** Campos del turno que usan las estadísticas. */
export interface TurnoParaEstadistica {
  fecha: string;
  hora: string;
  estado: EstadoTurno;
  medicoId: string;
  motivo: string;
  modalidadPago: string;
  obraSocialNombre: string;
  arancel: number;
  creadoPorRol: string;
  pacienteId: string;
  cobrado?: boolean;
  montoCobrado?: number;
  medioPago?: string;
  medicoNombre?: string;
  /** Cuándo se sacó el turno (para medir cuánto esperó el paciente). */
  creadoEn?: { toDate(): Date } | null;
}

/**
 * Definiciones (las mismas que se muestran en pantalla):
 * - agendados: turnos reservados que no se cancelaron.
 * - atendidos: el paciente vino y fue atendido.
 * - ausentes: el paciente no vino y no avisó.
 * - sinCerrar: turnos de días ya pasados que siguen como pendientes/confirmados/en espera,
 *   o sea que nadie registró si el paciente vino o no.
 * - tasaAusentismo: ausentes / (atendidos + ausentes). Solo cuenta turnos cerrados.
 * - tasaCancelacion: cancelados / todos los turnos reservados en el período.
 * - cobradoParticular: lo que se registró como cobrado en los turnos (botón Atender → Cobrado).
 * - aCobrar: turnos particulares atendidos que todavía no se marcaron como cobrados (valor del arancel).
 */
export interface Resumen {
  total: number;
  agendados: number;
  atendidos: number;
  ausentes: number;
  cancelados: number;
  sinCerrar: number;
  tasaAusentismo: number | null;
  /** atendidos / (atendidos + ausentes): de los turnos ya cerrados, cuántos vinieron. */
  tasaAsistencia: number | null;
  tasaCancelacion: number | null;
  cobradoParticular: number;
  cobros: number;
  aCobrar: number;
  sinCobrar: number;
  pacientesUnicos: number;
}

export interface ResultadoEstadisticas {
  desde: string;
  hasta: string;
  resumen: Resumen;
  anterior: Resumen & { desde: string; hasta: string };
  granularidad: 'dia' | 'mes';
  /** Una fila por día o por mes. agendados = atendidos + ausentes + pendientes (los cancelados van aparte). */
  evolucion: ({ periodo: string } & Desglose)[];
  ocupacion: { medicoId: string; nombre: string; ofrecidos: number; agendados: number; porcentaje: number | null }[];
  /** Ocupación de todas las agendas juntas, en el período y en el anterior. */
  ocupacionTotal: { ofrecidos: number; agendados: number; porcentaje: number | null; anterior: number | null };
  /** Turnos por tipo de estudio, con el mismo desglose por estado. */
  porEstudio: ({ nombre: string } & Desglose)[];
  /** Turnos reservados (sin cancelados) de cada estudio en cada período de `evolucion`, en el mismo orden. */
  estudiosPorPeriodo: { nombre: string; valores: number[]; total: number }[];
  /** Por obra social (o Particular), con el desglose: los pendientes son los que faltan atender. */
  porCobertura: ({ nombre: string; pacientes: number; estudios: number } & Desglose)[];
  /** estudios: turnos atendidos que no son consulta. */
  porProfesional: ({ medicoId: string; nombre: string; recaudado: number; estudios: number; tasaAusentismo: number | null } & Desglose)[];
  /** Atendidos de cada profesional en cada período de `evolucion`, en el mismo orden. */
  evolucionPorProfesional: { medicoId: string; nombre: string; valores: number[] }[];
  /** Lo cobrado por tipo de estudio. */
  recaudadoPorEstudio: { nombre: string; monto: number; cantidad: number }[];
  /** Días entre que se pidió el turno y la fecha del turno. */
  demora: { promedio: number | null; anterior: number | null; tramos: { nombre: string; cantidad: number }[] };
  caja: {
    porMedio: { medio: string; monto: number; cantidad: number }[];
    /** Lo cobrado en cada período de `evolucion`, en el mismo orden. */
    porPeriodo: number[];
    /** Lo cobrado en cada mes que toca el período (AAAA-MM). */
    porMes: { mes: string; monto: number }[];
  };
  porDiaSemana: { dia: string; cantidad: number }[];
  porHora: { hora: string; cantidad: number }[];
  porOrigen: { origen: string; cantidad: number }[];
}

/** Cómo terminaron los turnos de un grupo. agendados = atendidos + ausentes + pendientes. */
export interface Desglose {
  agendados: number;
  atendidos: number;
  ausentes: number;
  /** Todavía abiertos: por atender (hoy o a futuro) o sin cerrar (días pasados). */
  pendientes: number;
  cancelados: number;
}

const desgloseVacio = (): Desglose => ({ agendados: 0, atendidos: 0, ausentes: 0, pendientes: 0, cancelados: 0 });

function sumarAlDesglose(d: Desglose, estado: EstadoTurno): void {
  if (estado === 'CANCELADO') {
    d.cancelados++;
    return;
  }
  d.agendados++;
  if (estado === 'ATENDIDO') d.atendidos++;
  else if (estado === 'AUSENTE') d.ausentes++;
  else d.pendientes++;
}

/** Particular, o el nombre de la obra social. */
export function nombreCobertura(t: { modalidadPago: string; obraSocialNombre: string }): string {
  return t.modalidadPago === 'Particular' ? 'Particular' : t.obraSocialNombre || 'Sin especificar';
}

/** Agrupa los turnos por una clave y cuenta cómo terminaron los de cada grupo. */
export function desglosarPor<T extends { estado: EstadoTurno }>(turnos: T[], claveDe: (t: T) => string): ({ nombre: string } & Desglose)[] {
  const m = new Map<string, Desglose>();
  for (const t of turnos) {
    const k = claveDe(t);
    let d = m.get(k);
    if (!d) { d = desgloseVacio(); m.set(k, d); }
    sumarAlDesglose(d, t.estado);
  }
  return [...m].map(([nombre, d]) => ({ nombre, ...d }));
}

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function porcentaje(parte: number, total: number): number | null {
  return total > 0 ? Math.round((parte / total) * 1000) / 10 : null;
}

export function calcularResumen(turnos: TurnoParaEstadistica[], hoy: string): Resumen {
  let atendidos = 0, ausentes = 0, cancelados = 0, sinCerrar = 0, cobrado = 0, cobros = 0, aCobrar = 0, sinCobrar = 0;
  const pacientes = new Set<string>();
  for (const t of turnos) {
    if (t.cobrado && t.estado !== 'CANCELADO') {
      cobrado += Number(t.montoCobrado) || 0;
      cobros++;
    }
    if (t.estado === 'ATENDIDO') {
      atendidos++;
      pacientes.add(t.pacienteId);
      if (t.modalidadPago === 'Particular' && !t.cobrado) {
        aCobrar += Number(t.arancel) || 0;
        sinCobrar++;
      }
    } else if (t.estado === 'AUSENTE') ausentes++;
    else if (t.estado === 'CANCELADO') cancelados++;
    else if (ESTADOS_ABIERTOS.includes(t.estado) && t.fecha < hoy) sinCerrar++;
  }
  return {
    total: turnos.length,
    agendados: turnos.length - cancelados,
    atendidos,
    ausentes,
    cancelados,
    sinCerrar,
    tasaAusentismo: porcentaje(ausentes, atendidos + ausentes),
    tasaAsistencia: porcentaje(atendidos, atendidos + ausentes),
    tasaCancelacion: porcentaje(cancelados, turnos.length),
    cobradoParticular: cobrado,
    cobros,
    aCobrar,
    sinCobrar,
    pacientesUnicos: pacientes.size,
  };
}

/** El período anterior de la misma duración, para comparar (ej.: diciembre → noviembre). */
export function periodoAnterior(desde: string, hasta: string): { desde: string; hasta: string } {
  const dias = diasEntre(desde, hasta) + 1;
  return { desde: sumarDias(desde, -dias), hasta: sumarDias(desde, -1) };
}

/** Días promedio entre que se pidió el turno y la fecha del turno (null si no hay datos). */
function promedioDemora(turnos: TurnoParaEstadistica[]): number | null {
  let suma = 0, n = 0;
  for (const t of turnos) {
    const creado = t.creadoEn?.toDate?.();
    if (!creado) continue;
    suma += Math.max(0, diasEntre(ahoraLocal(creado).fecha, t.fecha));
    n++;
  }
  return n ? Math.round((suma / n) * 10) / 10 : null;
}

function ordenarDesc<T extends { cantidad: number }>(lista: T[]): T[] {
  return lista.sort((a, b) => b.cantidad - a.cantidad);
}

function contar<K extends string>(items: K[]): Map<K, number> {
  const m = new Map<K, number>();
  for (const k of items) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

export function calcularEstadisticas(params: {
  turnos: TurnoParaEstadistica[];
  turnosAnteriores: TurnoParaEstadistica[];
  medicos: { id: string; nombre: string }[];
  agendas: Map<string, Agenda>;
  feriados: ReadonlySet<string>;
  desde: string;
  hasta: string;
  hoy: string;
}): ResultadoEstadisticas {
  const { turnos, turnosAnteriores, medicos, agendas, feriados, desde, hasta, hoy } = params;
  const noCancelados = turnos.filter((t) => t.estado !== 'CANCELADO');

  // Evolución: por día si el período es corto, por mes si es largo.
  const dias = diasEntre(desde, hasta) + 1;
  const granularidad = dias <= 62 ? 'dia' : 'mes';
  const clave = (fecha: string) => (granularidad === 'dia' ? fecha : fecha.slice(0, 7));
  const evolucionMap = new Map<string, Desglose>();
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    if (!evolucionMap.has(clave(f))) evolucionMap.set(clave(f), desgloseVacio());
  }
  const periodos = [...evolucionMap.keys()];

  // Por estudio: el mismo desglose, y además cuántos hubo en cada período.
  const estudiosMap = new Map<string, { desglose: Desglose; porPeriodo: Map<string, number> }>();
  for (const t of turnos) {
    const fila = evolucionMap.get(clave(t.fecha));
    if (!fila) continue;
    sumarAlDesglose(fila, t.estado);
    const nombre = t.motivo || 'Consulta';
    let e = estudiosMap.get(nombre);
    if (!e) {
      e = { desglose: desgloseVacio(), porPeriodo: new Map() };
      estudiosMap.set(nombre, e);
    }
    sumarAlDesglose(e.desglose, t.estado);
    if (t.estado !== 'CANCELADO') e.porPeriodo.set(clave(t.fecha), (e.porPeriodo.get(clave(t.fecha)) ?? 0) + 1);
  }
  const porEstudio = [...estudiosMap]
    .map(([nombre, e]) => ({ nombre, ...e.desglose }))
    .sort((a, b) => b.agendados - a.agendados || b.cancelados - a.cancelados);
  const estudiosPorPeriodo = porEstudio
    .filter((e) => e.agendados > 0)
    .map((e) => ({
      nombre: e.nombre,
      valores: periodos.map((p) => estudiosMap.get(e.nombre)!.porPeriodo.get(p) ?? 0),
      total: e.agendados,
    }));

  // Ocupación: turnos reservados sobre los horarios que la agenda de cada profesional ofrece.
  const agendadosPorMedico = contar(noCancelados.map((t) => t.medicoId));
  const ocupacion = medicos.map((m) => {
    const agenda = agendas.get(m.id);
    let ofrecidos = 0;
    if (agenda) {
      for (let f = desde; f <= hasta; f = sumarDias(f, 1)) ofrecidos += horariosOfrecidos(agenda, f, feriados.has(f)).length;
    }
    const agendados = agendadosPorMedico.get(m.id) ?? 0;
    return { medicoId: m.id, nombre: m.nombre, ofrecidos, agendados, porcentaje: porcentaje(agendados, ofrecidos) };
  }).sort((a, b) => (b.porcentaje ?? -1) - (a.porcentaje ?? -1));
  const ant = periodoAnterior(desde, hasta);
  const ofrecidosEn = (d: string, h: string) => {
    let n = 0;
    for (const m of medicos) {
      const agenda = agendas.get(m.id);
      if (!agenda) continue;
      for (let f = d; f <= h; f = sumarDias(f, 1)) n += horariosOfrecidos(agenda, f, feriados.has(f)).length;
    }
    return n;
  };
  const ofrecidosTotal = ocupacion.reduce((s, o) => s + o.ofrecidos, 0);
  const agendadosTotal = ocupacion.reduce((s, o) => s + o.agendados, 0);
  const agendadosAntes = turnosAnteriores.filter((t) => t.estado !== 'CANCELADO' && agendas.has(t.medicoId)).length;
  const ocupacionTotal = {
    ofrecidos: ofrecidosTotal,
    agendados: agendadosTotal,
    porcentaje: porcentaje(agendadosTotal, ofrecidosTotal),
    anterior: porcentaje(agendadosAntes, ofrecidosEn(ant.desde, ant.hasta)),
  };

  const esEstudio = (t: TurnoParaEstadistica) => !!t.motivo && t.motivo !== 'Consulta';
  const pacientesCob = new Map<string, Set<string>>();
  const estudiosCob = new Map<string, number>();
  for (const t of noCancelados) {
    const k = nombreCobertura(t);
    if (!pacientesCob.has(k)) pacientesCob.set(k, new Set());
    if (t.pacienteId) pacientesCob.get(k)!.add(t.pacienteId);
    if (t.estado === 'ATENDIDO' && esEstudio(t)) estudiosCob.set(k, (estudiosCob.get(k) ?? 0) + 1);
  }
  const porCobertura = desglosarPor(turnos, nombreCobertura)
    .map((c) => ({ ...c, pacientes: pacientesCob.get(c.nombre)?.size ?? 0, estudios: estudiosCob.get(c.nombre) ?? 0 }))
    .filter((c) => c.agendados > 0)
    .sort((a, b) => b.pendientes - a.pendientes || b.agendados - a.agendados);

  const nombres = new Map(medicos.map((m) => [m.id, m.nombre]));
  const recaudadoPorMedico = new Map<string, number>();
  const porMedio = new Map<string, { monto: number; cantidad: number }>();
  const cajaPorPeriodo = new Map<string, number>();
  const cajaPorMes = new Map<string, number>();
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) if (!cajaPorMes.has(f.slice(0, 7))) cajaPorMes.set(f.slice(0, 7), 0);
  for (const t of turnos) {
    if (!t.cobrado || t.estado === 'CANCELADO') continue;
    const monto = Number(t.montoCobrado) || 0;
    recaudadoPorMedico.set(t.medicoId, (recaudadoPorMedico.get(t.medicoId) ?? 0) + monto);
    const m = porMedio.get(t.medioPago || 'Otro') ?? { monto: 0, cantidad: 0 };
    m.monto += monto;
    m.cantidad++;
    porMedio.set(t.medioPago || 'Otro', m);
    cajaPorPeriodo.set(clave(t.fecha), (cajaPorPeriodo.get(clave(t.fecha)) ?? 0) + monto);
    cajaPorMes.set(t.fecha.slice(0, 7), (cajaPorMes.get(t.fecha.slice(0, 7)) ?? 0) + monto);
  }
  const cajaEstudio = new Map<string, { monto: number; cantidad: number }>();
  for (const t of turnos) {
    if (!t.cobrado || t.estado === 'CANCELADO') continue;
    const e = cajaEstudio.get(t.motivo || 'Consulta') ?? { monto: 0, cantidad: 0 };
    e.monto += Number(t.montoCobrado) || 0;
    e.cantidad++;
    cajaEstudio.set(t.motivo || 'Consulta', e);
  }
  const recaudadoPorEstudio = [...cajaEstudio].map(([nombre, v]) => ({ nombre, ...v })).sort((a, b) => b.monto - a.monto);

  const TRAMOS = ['El mismo día', '1 a 3 días', '4 a 7 días', '8 a 14 días', 'Más de 14 días'];
  const tramos = TRAMOS.map((nombre) => ({ nombre, cantidad: 0 }));
  for (const t of noCancelados) {
    const creado = t.creadoEn?.toDate?.();
    if (!creado) continue;
    const dias = Math.max(0, diasEntre(ahoraLocal(creado).fecha, t.fecha));
    tramos[dias === 0 ? 0 : dias <= 3 ? 1 : dias <= 7 ? 2 : dias <= 14 ? 3 : 4].cantidad++;
  }
  const demora = { promedio: promedioDemora(noCancelados), anterior: promedioDemora(turnosAnteriores.filter((t) => t.estado !== 'CANCELADO')), tramos };

  const porProfesional = desglosarPor(turnos, (t) => t.medicoId)
    .map((d) => ({
      ...d,
      medicoId: d.nombre,
      nombre: nombres.get(d.nombre) ?? turnos.find((t) => t.medicoId === d.nombre)?.medicoNombre ?? d.nombre,
      recaudado: recaudadoPorMedico.get(d.nombre) ?? 0,
      estudios: noCancelados.filter((t) => t.medicoId === d.nombre && t.estado === 'ATENDIDO' && esEstudio(t)).length,
      tasaAusentismo: porcentaje(d.ausentes, d.atendidos + d.ausentes),
    }))
    .filter((d) => d.agendados + d.cancelados > 0)
    .sort((a, b) => b.agendados - a.agendados);

  const evolucionPorProfesional = porProfesional.map((p) => ({
    medicoId: p.medicoId,
    nombre: p.nombre,
    valores: periodos.map((per) => turnos.filter((t) => t.medicoId === p.medicoId && t.estado === 'ATENDIDO' && clave(t.fecha) === per).length),
  }));

  const diaCount = contar(noCancelados.map((t) => String(diaSemana(t.fecha))));
  // Lunes primero; domingo al final.
  const porDiaSemana = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ dia: DIAS[d], cantidad: diaCount.get(String(d)) ?? 0 }));

  const horaCount = contar(noCancelados.map((t) => t.hora.slice(0, 2)));
  const porHora = [...horaCount.keys()].sort().map((h) => ({ hora: `${h} hs`, cantidad: horaCount.get(h) ?? 0 }));

  const etiquetaOrigen = (rol: string) =>
    rol === 'PACIENTE' ? 'Portal web (el paciente)' : rol === 'MEDICO' ? 'Médico' : 'Recepción / Administración';
  const porOrigen = ordenarDesc([...contar(noCancelados.map((t) => etiquetaOrigen(t.creadoPorRol)))].map(([origen, cantidad]) => ({ origen, cantidad })));

  return {
    desde,
    hasta,
    resumen: calcularResumen(turnos, hoy),
    anterior: { ...calcularResumen(turnosAnteriores, hoy), ...ant },
    granularidad,
    evolucion: [...evolucionMap].map(([periodo, v]) => ({ periodo, ...v })),
    ocupacion,
    ocupacionTotal,
    porEstudio,
    estudiosPorPeriodo,
    porCobertura,
    porProfesional,
    evolucionPorProfesional,
    recaudadoPorEstudio,
    demora,
    caja: {
      porMedio: [...porMedio].map(([medio, v]) => ({ medio, ...v })).sort((a, b) => b.monto - a.monto),
      porPeriodo: periodos.map((p) => cajaPorPeriodo.get(p) ?? 0),
      porMes: [...cajaPorMes].map(([mes, monto]) => ({ mes, monto })),
    },
    porDiaSemana,
    porHora,
    porOrigen,
  };
}
