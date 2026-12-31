import { describe, expect, it } from 'vitest';
import {
  atendidosEnElTiempo, estudiosRealizados, periodoAnterior, rangoNumeros, recortarAnterior, textoComparacion, type TurnoEstadistica,
} from './estadisticasSimples';

const t = (p: Partial<TurnoEstadistica>): TurnoEstadistica => ({
  id: 'x', fecha: '2026-12-10', hora: '09:00', estado: 'ATENDIDO', motivo: 'ECG', pacienteId: '1', pacienteNombre: 'Prueba',
  modalidadPago: 'Obra Social', obraSocialNombre: 'OSDE', ...p,
});

describe('período anterior (mismo tramo)', () => {
  it('hoy se compara con ayer', () => {
    expect(periodoAnterior('hoy', '2026-12-01')).toEqual({ desde: '2026-11-30', hasta: '2026-11-30' });
  });
  it('semana: de lunes al mismo día de la semana pasada', () => {
    // 31/12/2026 es jueves; el lunes es 28/12
    expect(periodoAnterior('semana', '2026-12-31')).toEqual({ desde: '2026-12-21', hasta: '2026-12-24' });
    // domingo: la semana va de lunes a domingo
    expect(periodoAnterior('semana', '2027-01-03')).toEqual({ desde: '2026-12-21', hasta: '2026-12-27' });
  });
  it('mes: si el mes pasado es más corto, llega a su último día', () => {
    expect(periodoAnterior('mes', '2026-12-31')).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
    expect(periodoAnterior('mes', '2027-03-30')).toEqual({ desde: '2027-02-01', hasta: '2027-02-28' });
    expect(periodoAnterior('mes', '2027-01-15')).toEqual({ desde: '2026-12-01', hasta: '2026-12-15' });
  });
  it('año: hasta el mismo día del año pasado (29/2 → 28/2)', () => {
    expect(periodoAnterior('anio', '2026-12-31')).toEqual({ desde: '2025-01-01', hasta: '2025-12-31' });
    expect(periodoAnterior('anio', '2028-02-29')).toEqual({ desde: '2027-01-01', hasta: '2027-02-28' });
  });
  it('"hoy" contra ayer solo hasta la hora actual', () => {
    const r = recortarAnterior([t({ hora: '09:00' }), t({ hora: '10:30' }), t({ hora: '17:00' })], 'hoy', 10 * 60 + 30);
    expect(r.map((x) => x.hora)).toEqual(['09:00', '10:30']);
    expect(recortarAnterior([t({ hora: '17:00' })], 'mes', 0)).toHaveLength(1);
  });
});

describe('textos y conteos', () => {
  it('comparación en palabras', () => {
    expect(textoComparacion(20, 8, 'mes')).toBe('12 más que el mes pasado');
    expect(textoComparacion(2, 5, 'hoy')).toBe('3 menos que ayer');
    expect(textoComparacion(4, 4, 'semana')).toBe('Igual que la semana pasada');
  });
  it('estudios realizados: atendidos que no son consulta', () => {
    expect(estudiosRealizados([t({}), t({ motivo: 'Consulta' }), t({ estado: 'AUSENTE' }), t({ motivo: '' })])).toHaveLength(1);
  });
  it('la línea cubre todo el período y cuenta solo atendidos', () => {
    const mes = atendidosEnElTiempo([t({ fecha: '2026-12-10' }), t({ fecha: '2026-12-10', estado: 'AUSENTE' })], 'mes', rangoNumeros('mes', '2026-12-31'));
    expect(mes).toHaveLength(31);
    expect(mes[9]).toMatchObject({ etiqueta: '10', valor: 1 });
    const anio = atendidosEnElTiempo([t({ fecha: '2026-03-02' })], 'anio', rangoNumeros('anio', '2026-12-31'));
    expect(anio).toHaveLength(12);
    expect(anio[2].valor).toBe(1);
    const semana = atendidosEnElTiempo([], 'semana', rangoNumeros('semana', '2026-12-31'));
    expect(semana.map((d) => d.etiqueta)).toEqual(['Lun 28', 'Mar 29', 'Mié 30', 'Jue 31', 'Vie 1', 'Sáb 2', 'Dom 3']);
    const hoy = atendidosEnElTiempo([t({ hora: '21:15' })], 'hoy', rangoNumeros('hoy', '2026-12-10'));
    expect(hoy[0].etiqueta).toBe('08 h');
    expect(hoy[hoy.length - 1]).toMatchObject({ etiqueta: '21 h', valor: 1 });
  });
});
