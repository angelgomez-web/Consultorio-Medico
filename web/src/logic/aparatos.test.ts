import { describe, expect, it } from 'vitest';
import { aparatosDelDia, devolucionPorDefecto, elegirAparato, primerHorarioAparato } from './aparatos';

const sinFeriados = () => false;
// 2026-12-21 es lunes
const LUN = '2026-12-21', MAR = '2026-12-22', MIE = '2026-12-23', VIE = '2026-12-25', LUN2 = '2026-12-28';

describe('devolución del aparato', () => {
  it('al día siguiente a la misma hora', () => {
    expect(devolucionPorDefecto(MAR, '10:00', '08:15', sinFeriados)).toEqual({ fecha: MIE, hora: '10:00' });
  });
  it('si se coloca el viernes, el lunes a las 08:15', () => {
    expect(devolucionPorDefecto(VIE, '11:30', '08:15', sinFeriados)).toEqual({ fecha: LUN2, hora: '08:15' });
  });
  it('si el día siguiente es feriado, el próximo día hábil a las 08:15', () => {
    const feriado = (f: string) => f === MIE;
    expect(devolucionPorDefecto(MAR, '09:00', '08:15', feriado)).toEqual({ fecha: '2026-12-24', hora: '08:15' });
  });
});

describe('aparatos libres', () => {
  it('el que vuelve se puede dar a la misma hora (vienen los dos juntos), no antes', () => {
    const libres = aparatosDelDia(1, MIE, [{ numero: 0, fecha: MAR, hora: '10:00' }], '08:15', sinFeriados);
    expect(libres).toEqual([{ numero: 0, desde: '10:00' }]);
    expect(elegirAparato(libres, '09:45')).toBeNull();
    expect(elegirAparato(libres, '10:00')).toBe(0);
  });
  it('los del viernes no están el fin de semana y vuelven el lunes 08:15', () => {
    const usos = [{ numero: 0, fecha: VIE, hora: '11:30' }];
    expect(aparatosDelDia(1, LUN2, usos, '08:15', sinFeriados)).toEqual([{ numero: 0, desde: '08:15' }]);
    expect(primerHorarioAparato(aparatosDelDia(1, LUN2, usos, '08:15', sinFeriados))).toBe('08:15');
  });
  it('si recepción cambió la devolución, manda esa', () => {
    const usos = [{ numero: 0, fecha: MAR, hora: '10:00', devuelveFecha: '2026-12-24', devuelveHora: '09:00' }];
    expect(aparatosDelDia(1, MIE, usos, '08:15', sinFeriados)).toEqual([]); // todavía afuera
    expect(aparatosDelDia(1, '2026-12-24', usos, '08:15', sinFeriados)).toEqual([{ numero: 0, desde: '09:00' }]);
  });
  it('uno por día, y sin uso previo está libre todo el día', () => {
    const usos = [{ numero: 0, fecha: LUN, hora: '08:15' }];
    expect(aparatosDelDia(2, LUN, usos, '08:15', sinFeriados)).toEqual([{ numero: 1, desde: null }]);
  });
});
