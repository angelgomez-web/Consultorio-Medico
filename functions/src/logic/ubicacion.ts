import { normalizar } from './dominio.js';

// La misma lista está en web/src/config/ubicacion.ts (sugerencias del formulario).
export const CIUDAD_CAPITAL = 'Formosa (Capital)';
export const PROVINCIA_LOCAL = 'Formosa';

const LOCALIDADES_FORMOSA = [
  CIUDAD_CAPITAL, 'Clorinda', 'Pirané', 'El Colorado', 'Las Lomitas', 'Ibarreta', 'Laguna Blanca',
  'Comandante Fontana', 'Ingeniero Juárez', 'General Belgrano', 'Herradura', 'Palo Santo', 'Villa Dos Trece',
  'Estanislao del Campo', 'Laguna Yema', 'Misión Laishí', 'Riacho He-Hé', 'Gran Guardia', 'San Martín Dos',
  'Mayor Villafañe', 'Pozo del Tigre', 'El Espinillo', 'Laguna Naick Neck', 'Villa Escolar', 'Tres Lagunas',
  'Siete Palmas', 'San Hilario', 'Subteniente Perín', 'Bartolomé de las Casas', 'Pozo de Maza',
  'General Mosconi', 'Buena Vista', 'Colonia Pastoril', 'Villa General Güemes', 'Fortín Lugones',
];

const clave = (s: string) => normalizar(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const CONOCIDAS = new Map(LOCALIDADES_FORMOSA.map((l) => [clave(l), l]));
const ALIAS_CAPITAL = new Set(['formosa', 'formosa capital', 'capital', 'fsa', 'fsa capital', 'ciudad de formosa', 'formosa ciudad']);

/** Escribe "Así Cada Palabra" sin tocar las tildes. */
function tituloPropio(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, l: string) => sep + l.toUpperCase());
}

/**
 * Nombre único para agrupar: "formosa capital", "Fsa" y "FORMOSA" cuentan como "Formosa (Capital)";
 * "clorinda " como "Clorinda". Lo que no se reconoce se agrupa por su forma normalizada.
 */
export function localidadCanonica(ciudad: string | undefined, provincia: string | undefined): string | null {
  const c = clave(ciudad ?? '');
  if (!c) return null;
  const prov = clave(provincia ?? '');
  const esLocal = !prov || prov === clave(PROVINCIA_LOCAL);
  if (esLocal && ALIAS_CAPITAL.has(c)) return CIUDAD_CAPITAL;
  if (esLocal && CONOCIDAS.has(c)) return CONOCIDAS.get(c)!;
  return tituloPropio(ciudad!);
}

export interface UbicacionPaciente {
  ciudad?: string;
  barrio?: string;
  provincia?: string;
}

export interface Geografia {
  /** Pacientes distintos con turnos en el período. */
  pacientes: number;
  /** De esos, cuántos no tienen la localidad cargada. */
  sinDato: number;
  porLocalidad: { nombre: string; provincia: string; pacientes: number }[];
  porProvincia: { nombre: string; pacientes: number }[];
  /** Solo de quienes viven en la capital y tienen el barrio cargado. */
  barriosCapital: { nombre: string; pacientes: number }[];
  capitalSinBarrio: number;
}

export function calcularGeografia(pacientes: UbicacionPaciente[]): Geografia {
  const loc = new Map<string, { provincia: string; pacientes: number }>();
  const prov = new Map<string, number>();
  const barrios = new Map<string, number>();
  let sinDato = 0;
  let capitalSinBarrio = 0;
  for (const p of pacientes) {
    const nombre = localidadCanonica(p.ciudad, p.provincia);
    if (!nombre) { sinDato++; continue; }
    const provincia = p.provincia?.trim() || PROVINCIA_LOCAL;
    const k = `${nombre}|${provincia}`;
    const actual = loc.get(k) ?? { provincia, pacientes: 0 };
    actual.pacientes++;
    loc.set(k, actual);
    prov.set(provincia, (prov.get(provincia) ?? 0) + 1);
    if (nombre === CIUDAD_CAPITAL) {
      const b = p.barrio?.trim();
      if (b) barrios.set(tituloPropio(b), (barrios.get(tituloPropio(b)) ?? 0) + 1);
      else capitalSinBarrio++;
    }
  }
  const desc = <T extends { pacientes: number; nombre: string }>(a: T, b: T) => b.pacientes - a.pacientes || a.nombre.localeCompare(b.nombre);
  return {
    pacientes: pacientes.length,
    sinDato,
    porLocalidad: [...loc].map(([k, v]) => ({ nombre: k.split('|')[0], ...v })).sort(desc),
    porProvincia: [...prov].map(([nombre, pacientes]) => ({ nombre, pacientes })).sort(desc),
    barriosCapital: [...barrios].map(([nombre, pacientes]) => ({ nombre, pacientes })).sort(desc),
    capitalSinBarrio,
  };
}
