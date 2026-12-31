/**
 * Estadísticas de estudios. Cada estudio está en UNA sola etapa, así nunca se cuenta dos veces:
 * - indicado: pedido, todavía no se hizo.
 * - sinInforme: realizado, falta el informe.
 * - porEntregar: informado, falta entregárselo al paciente.
 * - entregado: informado y entregado.
 * Los anulados y borrados quedan aparte y no suman en ninguna etapa.
 * "Realizados" = sinInforme + porEntregar + entregado; "Informados" = porEntregar + entregado.
 */

export interface EstudioParaEstadistica {
  id: string;
  tipo: string;
  fecha: string;
  estado: string;
  pacienteNombre: string;
  profesional?: string;
  medicosIds?: string[];
  entregado?: boolean;
  borrado?: boolean;
  realizadoEn?: { toMillis(): number } | null;
  informadoEn?: { toMillis(): number } | null;
}

export type Etapa = 'indicado' | 'sinInforme' | 'porEntregar' | 'entregado';
export const ETAPAS: Etapa[] = ['indicado', 'sinInforme', 'porEntregar', 'entregado'];
export const NOMBRE_ETAPA: Record<Etapa, string> = {
  indicado: 'Pendientes de realizar',
  sinInforme: 'Realizados sin informe',
  porEntregar: 'Informados sin entregar',
  entregado: 'Entregados',
};

export type ConteoEtapas = Record<Etapa, number>;
const vacio = (): ConteoEtapas => ({ indicado: 0, sinInforme: 0, porEntregar: 0, entregado: 0 });

/** Horas sin informe para que un estudio realizado cuente como atrasado. */
export const HORAS_SIN_INFORME = 48;
/** Días sin entregar para que un informe cuente como atrasado. */
export const DIAS_SIN_ENTREGAR = 7;

export function etapaDe(e: EstudioParaEstadistica): Etapa | null {
  if (e.borrado || e.estado === 'ANULADO') return null;
  if (e.estado === 'INDICADO') return 'indicado';
  if (e.estado === 'REALIZADO') return 'sinInforme';
  if (e.estado === 'INFORMADO') return e.entregado ? 'entregado' : 'porEntregar';
  return null;
}

export interface Atrasado {
  id: string;
  tipo: string;
  pacienteNombre: string;
  fecha: string;
  motivo: 'sinInforme' | 'porEntregar';
  /** Horas (sin informe) o días (sin entregar) de demora. */
  demora: number;
}

export interface ResultadoEstudios {
  total: ConteoEtapas;
  anulados: number;
  porTipo: ({ nombre: string; total: number } & ConteoEtapas)[];
  porProfesional: ({ nombre: string; total: number } & ConteoEtapas)[];
  /** Estudios de cada mes (AAAA-MM) según su fecha, por etapa. */
  porMes: ({ mes: string } & ConteoEtapas)[];
}

/** Quién hizo o pidió el estudio: el profesional cargado o, si el paciente tiene uno solo, ese. */
function profesionalDe(e: EstudioParaEstadistica, nombres: Map<string, string>): string {
  if (e.profesional?.trim()) return e.profesional.trim();
  if (e.medicosIds?.length === 1) return nombres.get(e.medicosIds[0]) ?? 'Sin especificar';
  return 'Sin especificar';
}

function agrupar(estudios: EstudioParaEstadistica[], clave: (e: EstudioParaEstadistica) => string) {
  const m = new Map<string, ConteoEtapas>();
  for (const e of estudios) {
    const etapa = etapaDe(e);
    if (!etapa) continue;
    const k = clave(e);
    if (!m.has(k)) m.set(k, vacio());
    m.get(k)![etapa]++;
  }
  return [...m].map(([nombre, c]) => ({ nombre, total: ETAPAS.reduce((s, x) => s + c[x], 0), ...c })).sort((a, b) => b.total - a.total);
}

export function calcularEstudios(estudios: EstudioParaEstadistica[], desde: string, hasta: string, nombres: Map<string, string>): ResultadoEstudios {
  const delPeriodo = estudios.filter((e) => e.fecha >= desde && e.fecha <= hasta && !e.borrado);
  const total = vacio();
  let anulados = 0;
  for (const e of delPeriodo) {
    const etapa = etapaDe(e);
    if (etapa) total[etapa]++;
    else if (e.estado === 'ANULADO') anulados++;
  }
  const meses = new Map<string, ConteoEtapas>();
  for (let m = desde.slice(0, 7); m <= hasta.slice(0, 7); m = siguienteMes(m)) meses.set(m, vacio());
  for (const e of delPeriodo) {
    const etapa = etapaDe(e);
    const fila = meses.get(e.fecha.slice(0, 7));
    if (etapa && fila) fila[etapa]++;
  }
  return {
    total,
    anulados,
    porTipo: agrupar(delPeriodo, (e) => e.tipo || 'Otro'),
    porProfesional: agrupar(delPeriodo, (e) => profesionalDe(e, nombres)),
    porMes: [...meses].map(([mes, c]) => ({ mes, ...c })),
  };
}

/** Informes atrasados al día de hoy (de cualquier fecha): realizados sin informe y informados sin entregar. */
export function informesAtrasados(estudios: EstudioParaEstadistica[], ahora: number): Atrasado[] {
  const lista: Atrasado[] = [];
  for (const e of estudios) {
    const etapa = etapaDe(e);
    if (etapa === 'sinInforme') {
      const base = e.realizadoEn?.toMillis?.() ?? Date.parse(`${e.fecha}T09:00:00-03:00`);
      const horas = Math.floor((ahora - base) / 3_600_000);
      if (horas >= HORAS_SIN_INFORME) lista.push({ id: e.id, tipo: e.tipo, pacienteNombre: e.pacienteNombre, fecha: e.fecha, motivo: 'sinInforme', demora: horas });
    } else if (etapa === 'porEntregar') {
      const base = e.informadoEn?.toMillis?.() ?? Date.parse(`${e.fecha}T09:00:00-03:00`);
      const dias = Math.floor((ahora - base) / 86_400_000);
      if (dias >= DIAS_SIN_ENTREGAR) lista.push({ id: e.id, tipo: e.tipo, pacienteNombre: e.pacienteNombre, fecha: e.fecha, motivo: 'porEntregar', demora: dias });
    }
  }
  // Primero los sin informe (bloquean al paciente), y dentro de cada grupo los más demorados.
  return lista.sort((a, b) => (a.motivo === b.motivo ? b.demora - a.demora : a.motivo === 'sinInforme' ? -1 : 1));
}

function siguienteMes(m: string): string {
  const [a, mm] = m.split('-').map(Number);
  return mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, '0')}`;
}
