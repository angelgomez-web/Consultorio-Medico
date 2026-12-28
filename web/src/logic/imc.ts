/**
 * Índice de masa corporal (IMC = peso en kg / altura en m²) y su clasificación (OMS).
 * Es orientativo: no distingue músculo de grasa.
 */
export interface ClaseImc { texto: string; nivel: 'bajo' | 'normal' | 'sobrepeso' | 'obesidad'; detalle: string }

export function calcularImc(peso?: number, alturaCm?: number): number | null {
  if (!peso || !alturaCm) return null;
  const m = alturaCm / 100;
  return Math.round((peso / (m * m)) * 10) / 10;
}

export function clasificarImc(imc: number): ClaseImc {
  if (imc < 18.5) return { texto: 'Bajo peso', nivel: 'bajo', detalle: 'Por debajo de 18,5: puede indicar desnutrición u otro problema de salud.' };
  if (imc < 25) return { texto: 'Peso normal', nivel: 'normal', detalle: 'Entre 18,5 y 24,9: rango saludable.' };
  if (imc < 30) return { texto: 'Sobrepeso', nivel: 'sobrepeso', detalle: 'Entre 25 y 29,9: más riesgo de diabetes tipo 2 e hipertensión.' };
  if (imc < 35) return { texto: 'Obesidad grado 1', nivel: 'obesidad', detalle: 'Entre 30 y 34,9.' };
  if (imc < 40) return { texto: 'Obesidad grado 2', nivel: 'obesidad', detalle: 'Entre 35 y 39,9.' };
  return { texto: 'Obesidad grado 3', nivel: 'obesidad', detalle: '40 o más.' };
}

export const formatoImc = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
