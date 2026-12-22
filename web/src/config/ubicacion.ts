// Ubicaciones para saber de dónde son los pacientes.
// La misma lista está en functions/src/logic/ubicacion.ts (el servidor la usa para agrupar).

export const CIUDAD_CAPITAL = 'Formosa (Capital)';
export const PROVINCIA_LOCAL = 'Formosa';

export const PROVINCIAS = [
  'Formosa', 'Chaco', 'Corrientes', 'Misiones', 'Salta', 'Santiago del Estero', 'Jujuy', 'Tucumán',
  'Santa Fe', 'Córdoba', 'Entre Ríos', 'Buenos Aires', 'Ciudad Autónoma de Buenos Aires', 'Catamarca',
  'La Rioja', 'San Juan', 'San Luis', 'Mendoza', 'La Pampa', 'Neuquén', 'Río Negro', 'Chubut',
  'Santa Cruz', 'Tierra del Fuego', 'Paraguay', 'Otro país',
];

export const LOCALIDADES_FORMOSA = [
  CIUDAD_CAPITAL, 'Clorinda', 'Pirané', 'El Colorado', 'Las Lomitas', 'Ibarreta', 'Laguna Blanca',
  'Comandante Fontana', 'Ingeniero Juárez', 'General Belgrano', 'Herradura', 'Palo Santo', 'Villa Dos Trece',
  'Estanislao del Campo', 'Laguna Yema', 'Misión Laishí', 'Riacho He-Hé', 'Gran Guardia', 'San Martín Dos',
  'Mayor Villafañe', 'Pozo del Tigre', 'El Espinillo', 'Laguna Naick Neck', 'Villa Escolar', 'Tres Lagunas',
  'Siete Palmas', 'San Hilario', 'Subteniente Perín', 'Bartolomé de las Casas', 'Pozo de Maza',
  'General Mosconi', 'Buena Vista', 'Colonia Pastoril', 'Villa General Güemes', 'Fortín Lugones',
];

export interface Ubicacion {
  provincia: string;
  ciudad: string;
  barrio: string;
  /** Calle y número. */
  direccion?: string;
}

export const UBICACION_INICIAL: Ubicacion = { provincia: PROVINCIA_LOCAL, ciudad: '', barrio: '', direccion: '' };

export const esCapital = (ciudad: string) => /^\s*(formosa( \(?capital\)?)?|capital|fsa\.?( capital)?)\s*$/i.test(ciudad);
